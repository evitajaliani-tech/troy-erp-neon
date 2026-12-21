import {test,mock} from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

// Exercise the real API handler and guard with a fake session and fake database.
// This test never connects to production or creates a real account.
let sessionUser;
let writes=0;
let created=0;
let accountExists=false,authUsers=[],authFailure='',operations=[];
let granted=['orders_shopee_my'],accountActive=true,lastQuery;
let parsedRows=[];
const testPool={async query(sql,params){
 if(sql.includes('INSERT INTO erp.account_access')){writes++;return {rows:[]};}
 if(sql.includes('SELECT 1 FROM erp.account_access WHERE email='))return {rowCount:accountExists?1:0,rows:accountExists?[{}]:[]};
 if(sql.includes('UPDATE erp.account_access SET active=false')){operations.push('disable');return {rowCount:1,rows:[]};}
 if(sql.includes('DELETE FROM erp.account_access')){operations.push('delete-access');return {rowCount:1,rows:[]};}
 if(sql.includes('SELECT active,permissions FROM erp.account_access'))return {rows:[{active:accountActive,permissions:granted}]};
 if(sql.includes('WITH domestic AS MATERIALIZED')){lastQuery={sql,params};return {rows:[{summary:[{channel_code:'SHOPEE_MY'}],products:[]}]};}
 if(sql.includes('FROM erp.marketplace_channels c'))return {rows:[{channel_code:'SHOPEE_MY',display_name:'MY',currency_code:'MYR'},{channel_code:'SHOPEE_SG',display_name:'SG',currency_code:'SGD'}]};
 if(sql.includes('combined ORDER BY 1,2'))return {rows:[{channel_code:'SHOPEE_MY',net_idr:12},{channel_code:'SHOPEE_SG',net_idr:34}]};
 if(sql.includes('FROM erp.shopee_id_income_import_rows')||sql.includes('FROM erp.v_shopee_id_finance_order_created_monthly_v1')||sql.includes('FROM erp.v_tt_tp_income_order_period_classification'))return {rows:[]};
 if(sql.includes('FROM erp.shopee_id_orders')||sql.includes('FROM erp.v_shopee_id_finance_order_created_detail_v1'))return {rows:[]};
 if(sql.includes('FROM erp.shopee_my_order_items WHERE order_no=$1')||sql.includes('FROM erp.shopee_sg_order_items WHERE order_no=$1'))return {rows:[{quantity:1,raw_details:{'Product Name':'Test','Income':'private'}}]};
 if(sql.includes('SELECT source_status,cancellation_reason'))return {rows:[{source_status:'Completed'}]};
 if(sql.includes('GROUP BY category ORDER BY category'))return {rows:[{category:'completed_released',units:1,net:123}]};
 if(sql.includes('COUNT(*)::int total FROM data'))return {rows:[{total:1}]};
 if(sql.includes('SELECT order_no,source_status,source_substatus'))return {rows:[{order_no:'MY-1234567890',units:1,net:123,fees:8}]};
 throw Error('Unexpected test query');
}};
mock.module('../lib/auth.js',{namedExports:{getAuth:()=>({getSession:async()=>({data:{user:sessionUser}}),admin:{createUser:async()=>{created++;return {data:{user:{id:'test'}}}},listUsers:async()=>({data:{users:authUsers}}),setUserPassword:async()=>{operations.push('password');return authFailure==='password'?{error:{}}:{data:{status:true}}},revokeUserSessions:async()=>{operations.push('revoke');return authFailure==='revoke'?{error:{}}:{data:{status:true}}},removeUser:async()=>{operations.push('delete-login');return authFailure==='delete'?{error:{}}:{data:{success:true}}}}})}});
mock.module('../lib/db.js',{namedExports:{getPool:()=>testPool}});
mock.module('../lib/shopee-export-import.mjs',{namedExports:{parseExportImport:()=>({rows:parsedRows}),parseSgIncome:()=>({rows:parsedRows})}});
const {GET}=await import('../app/api/finance/shopee-my/route.js');
const {GET:GET_SG}=await import('../app/api/finance/shopee-sg/route.js');
const {PUT:saveAccount}=await import('../app/api/accounts/route.js');
const {POST:createAccount}=await import('../app/api/accounts/route.js');
const {PATCH:changeAccountPassword,DELETE:deleteAccount}=await import('../app/api/accounts/route.js');
const {GET:salesDashboard}=await import('../app/api/sales/dashboard/route.js');
const {GET:financeSummary}=await import('../app/api/finance/marketplace/route.js');
const {GET:shopeeFinance}=await import('../app/api/finance/shopee-id/route.js');
const {POST:exportUpload}=await import('../app/api/shopee-export-import/route.js');
const req=path=>new Request('https://example.test/api/finance/shopee-my?year=2026&month=2&'+path);

test('Shopee MY order access cannot obtain finance responses',async()=>{
 sessionUser={email:'staff@example.com',emailVerified:true};
 let r=await GET(req('view=orders'));assert.equal(r.status,200);
 let body=await r.json();assert.equal(body.summary[0].units,1);assert.equal('net' in body.summary[0],false);assert.equal('net' in body.orders[0],false);assert.equal('fees' in body.orders[0],false);
 r=await GET(req('view=orders&orderNo=MY-1234567890'));assert.equal(r.status,200);body=await r.json();assert.equal(body.items[0].raw_details['Product Name'],'Test');assert.equal('Income' in body.items[0].raw_details,false);assert.equal('income' in body,false);
 r=await GET(req('view=orders&category=cancel_positive'));assert.equal(r.status,400);
 r=await GET(req('kind=breakdown'));assert.equal(r.status,403);
 r=await GET_SG(new Request('https://example.test/api/finance/shopee-sg?year=2026&month=2&view=orders'));assert.equal(r.status,403);
 accountActive=false;r=await GET(req('view=orders'));assert.equal(r.status,403);accountActive=true;
 sessionUser={email:'staff@example.com',emailVerified:false};
 r=await GET(req('view=orders'));assert.equal(r.status,403);
});

test('sales dashboard sends only the account channel scope to the database',async()=>{
 sessionUser={email:'staff@example.com',emailVerified:true};granted=['sales_dashboard:shopee_my'];
 let r=await salesDashboard(new Request('https://example.test/api/sales/dashboard?year=2026&month=2'));
 assert.equal(r.status,200);assert.deepEqual(lastQuery.params[4],['SHOPEE_MY']);assert.equal((lastQuery.sql.match(/ANY\(\$5::text\[\]\)/g)||[]).length,2);
 granted=['orders_shopee_id'];r=await salesDashboard(new Request('https://example.test/api/sales/dashboard?year=2026&month=2'));assert.equal(r.status,403);
});
test('Shopee SG order access cannot obtain MY or unfiltered finance data',async()=>{
 sessionUser={email:'staff@example.com',emailVerified:true};granted=['orders_shopee_sg'];
 let r=await GET_SG(new Request('https://example.test/api/finance/shopee-sg?year=2026&month=2&view=orders'));assert.equal(r.status,200);
 const body=await r.json();assert.equal('net' in body.summary[0],false);assert.equal('fees' in body.orders[0],false);
 r=await GET(req('view=orders'));assert.equal(r.status,403);
 r=await GET_SG(new Request('https://example.test/api/finance/shopee-sg?year=2026&month=2'));assert.equal(r.status,403);
});
test('marketplace finance summary hides other channels and checks the menu scope',async()=>{
 sessionUser={email:'staff@example.com',emailVerified:true};granted=['marketplace_finance:shopee_my'];
 let r=await financeSummary(new Request('https://example.test/api/finance/marketplace?year=2026&month=2'));
 assert.equal(r.status,200);const body=await r.json();assert.deepEqual(body.channels.map(x=>x.code),['SHOPEE_MY']);
 r=await financeSummary(new Request('https://example.test/api/finance/marketplace?view=dashboard&year=2026&month=2'));assert.equal(r.status,403);
 granted=['dashboard:shopee_my'];r=await financeSummary(new Request('https://example.test/api/finance/marketplace?view=home&year=2026&month=2'));
 assert.equal(r.status,200);const home=await r.json();assert.deepEqual(home.channels.map(x=>x.code),['SHOPEE_MY']);assert.deepEqual(Object.keys(home.channels[0]).sort(),['code','gross','net']);
 r=await financeSummary(new Request('https://example.test/api/finance/marketplace?year=2026&month=2'));assert.equal(r.status,403);
 granted=['finance_dashboard:shopee_my'];r=await financeSummary(new Request('https://example.test/api/finance/marketplace?view=dashboard&history=1&year=2026&month=2'));
 assert.equal(r.status,200);const graph=await r.json();assert.deepEqual(graph.history.map(x=>x.channel_code),['SHOPEE_MY']);
});
test('main dashboard access cannot retrieve Shopee ID finance details',async()=>{
 sessionUser={email:'staff@example.com',emailVerified:true};granted=['dashboard:shopee_id'];
 let r=await shopeeFinance(new Request('https://example.test/api/finance/shopee-id?view=home&kind=summary&month=2026-02'));
 assert.equal(r.status,200);assert.deepEqual(Object.keys(await r.json()),['totals']);
 r=await shopeeFinance(new Request('https://example.test/api/finance/shopee-id?view=home&kind=entries&month=2026-02'));assert.equal(r.status,400);
 r=await shopeeFinance(new Request('https://example.test/api/finance/shopee-id?kind=summary&month=2026-02'));assert.equal(r.status,403);
});
test('upload cannot write another marketplace, including mixed balance files',async()=>{
 sessionUser={email:'staff@example.com',emailVerified:true};granted=['upload_conversion:shopee_my'];
 const form=new FormData();form.set('kind','balance');form.set('mode','import');form.set('file',new File(['test'],'test.xlsx'));
 parsedRows=[{channel_code:'SHOPEE_MY'},{channel_code:'SHOPEE_SG'}];
 let r=await exportUpload(new Request('https://example.test/api/shopee-export-import',{method:'POST',body:form}));assert.equal(r.status,403);
 const sg=new FormData();sg.set('kind','orders');sg.set('market','SG');sg.set('mode','import');sg.set('file',new File(['test'],'test.xlsx'));
 r=await exportUpload(new Request('https://example.test/api/shopee-export-import',{method:'POST',body:sg}));assert.equal(r.status,403);
});

test('only the configured super admin can save valid access permissions',async()=>{
 process.env.ERP_ADMIN_EMAIL='owner@example.com';
 const save=(body,origin='https://example.test')=>saveAccount(new Request('https://example.test/api/accounts',{method:'PUT',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)}));
 const valid={email:'staff@example.com',name:'Staff',active:true,permissions:['orders_shopee_my']};
 sessionUser={email:'staff@example.com',emailVerified:true};
 let r=await save(valid);assert.equal(r.status,403);assert.equal(writes,0);
 sessionUser={email:'owner@example.com',emailVerified:true};
 r=await save(valid,'https://attacker.test');assert.equal(r.status,403);assert.equal(writes,0);
 r=await save({...valid,permissions:['unknown']});assert.equal(r.status,400);assert.equal(writes,0);
 r=await save({...valid,email:'owner@example.com'});assert.equal(r.status,400);assert.equal(writes,0);
 sessionUser={email:'owner@example.com'};
 r=await save(valid);assert.equal(r.status,403);assert.equal(writes,0);
 sessionUser={email:'owner@example.com',emailVerified:true};
 r=await save(valid);assert.equal(r.status,200);assert.equal(writes,1);
});

test('only super admin can create login with initial password',async()=>{
 process.env.ERP_ADMIN_EMAIL='owner@example.com';const form={email:'new@example.com',name:'User',active:true,permissions:['orders_shopee_my'],password:'Example-password-42'};
 const call=()=>createAccount(new Request('https://example.test/api/accounts',{method:'POST',headers:{origin:'https://example.test','content-type':'application/json'},body:JSON.stringify(form)}));
 sessionUser={email:'staff@example.com',emailVerified:true};let r=await call();assert.equal(r.status,403);assert.equal(created,0);
 sessionUser={email:'owner@example.com',emailVerified:true};r=await call();assert.equal(r.status,200);assert.equal(created,1);
});

test('every protected API rejects an active account without permissions',async()=>{
 sessionUser={email:'unprivileged@example.com',emailVerified:true};granted=[];
 const apiRoot=fileURLToPath(new URL('../app/api/',import.meta.url));
 function walk(dir){return readdirSync(dir,{withFileTypes:true}).flatMap(entry=>entry.isDirectory()?walk(join(dir,entry.name)):entry.name==='route.js'?[join(dir,entry.name)]:[])}
 const excluded=new Set(['auth-health/route.js','auth/[...path]/route.js','db-health/route.js','account/me/route.js']);
 let checked=0;
 for(const file of walk(apiRoot)){
  const path=file.slice(apiRoot.length).replaceAll('\\','/');if(excluded.has(path))continue;
  const mod=await import(pathToFileURL(file).href);
  for(const method of ['GET','POST','PUT','PATCH','DELETE'])if(typeof mod[method]==='function'){
   const body=new FormData();body.set('kind','orders');body.set('market','MY');body.set('mode','preview');body.set('file',new File(['x'],'test.xlsx'));
   const url='https://example.test/api/'+path.replace('/route.js','').replace('[orderNo]','TEST')+'?year=2026&month=2';
   const request=new Request(url,{method,headers:{origin:'https://example.test'},...(method==='GET'?{}:{body})});
   const response=await mod[method](request,{params:Promise.resolve({orderNo:'TEST'})});
   assert.equal(response.status,403,method+' '+path+' unexpectedly allowed access');checked++;
  }
 }
 assert.ok(checked>=30,'expected all data endpoints to be checked');
});

test('a grant for one menu and marketplace cannot authorize another',async()=>{
 sessionUser={email:'staff@example.com',emailVerified:true};
 const cases=[
  {permission:'orders_shopee_my',file:'../app/api/shopee/orders/route.js',query:'month=2026-02'},
  {permission:'orders_shopee_my',file:'../app/api/marketplace/combined-polished/route.js',query:'year=2026&month=2'},
  {permission:'marketplace_finance:shopee_my',file:'../app/api/finance/shopee-sg/route.js',query:'year=2026&month=2'},
  {permission:'marketplace_finance:shopee_my',file:'../app/api/finance/shopee-id/route.js',query:'month=2026-02'},
  {permission:'finance_details:shopee_my',file:'../app/api/finance/tt-tp-income-month/route.js',query:'year=2026&month=2'},
  {permission:'upload_income:shopee_sg',file:'../app/api/finance/tt-tp-income-import/route.js',query:''},
  {permission:'orders_dashboard:shopee_my',file:'../app/api/marketplace/dashboard/route.js',query:'view=home&year=2026&month=2'}
 ];
 for(const c of cases){
  granted=[c.permission];const mod=await import(new URL(c.file,import.meta.url));
  const response=await mod.GET(new Request('https://example.test/api?'+c.query));
  assert.equal(response.status,403,c.permission+' incorrectly authorized '+c.file);
 }
});

test('password reset and permanent deletion require super admin and protect privileged users',async()=>{
 process.env.ERP_ADMIN_EMAIL='owner@example.com';accountExists=true;authUsers=[{id:'u1',email:'staff@example.com',role:'user'}];operations=[];authFailure='';
 const call=(method,email='staff@example.com')=>(method==='PATCH'?changeAccountPassword:deleteAccount)(new Request('https://example.test/api/accounts',{method,headers:{origin:'https://example.test','content-type':'application/json'},body:JSON.stringify({email,password:'example-password-42'})}));
 sessionUser={email:'staff@example.com',emailVerified:true};assert.equal((await call('DELETE')).status,403);assert.deepEqual(operations,[]);
 sessionUser={email:'owner@example.com',emailVerified:true};assert.equal((await call('DELETE','owner@example.com')).status,400);
 assert.equal((await call('PATCH')).status,200);assert.deepEqual(operations,['password','revoke']);
 operations=[];authFailure='delete';assert.equal((await call('DELETE')).status,503);assert.deepEqual(operations,['disable','delete-login']);
 operations=[];authFailure='';assert.equal((await call('DELETE')).status,200);assert.deepEqual(operations,['disable','delete-login','delete-access']);
 operations=[];authUsers=[{id:'u1',email:'staff@example.com',role:'admin'}];assert.equal((await call('DELETE')).status,503);assert.deepEqual(operations,[]);
});
