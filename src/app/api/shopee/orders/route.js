import {GET as legacyGET} from './legacy-shopee-orders.js';
import {getPool} from '../../../../lib/db.js';
import {assertMenuAccess} from '../../../../lib/guards.js';

export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;

const respond=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
const isDelivered=value=>/^pesanan diterima(?:\s*,|\s*$)/i.test(String(value||'').trim())||
 /^pesanan diterima\b/i.test(String(value||'').trim());
function simplifiedStatuses(values){
 const seen=new Set();
 const result=[];
 for(const v of (Array.isArray(values)?values:[])){
  const label=isDelivered(v)?'Pesanan diterima':String(v||'').trim();
  if(label && !seen.has(label.toLocaleLowerCase('id-ID'))){
   seen.add(label.toLocaleLowerCase('id-ID'));result.push(label);
  }
 }
 return result;
}
function buildRequest(request,updates){
 const url=new URL(request.url);
 for(const [key,value] of Object.entries(updates)){
  if(value===null)url.searchParams.delete(key);else url.searchParams.set(key,String(value));
 }
 return new Request(url,{method:'GET',headers:request.headers,cache:'no-store'});
}
async function readLegacy(request){
 const response=await legacyGET(request);
 const data=await response.json();
 return {status:response.status,data};
}
export async function GET(request){
 const sp=new URL(request.url).searchParams;
 if(sp.get('view')==='upload'){
  const auth=await assertMenuAccess(['upload_orders:shopee_id']);if(auth.error)return auth.error;
  try{await getPool().query('SELECT 1');return respond({configured:true});}
  catch{return respond({error:'Master pesanan belum tersedia.'},503);}
 }
 const status=(sp.get('status')||'').trim();
 const search=(sp.get('search')||'').trim().slice(0,80);
 const reason=(sp.get('cancellation_reason')||'').trim().slice(0,500);
 const delivered=isDelivered(status);
 // The existing endpoint remains the source for monthly KPI calculations and
 // the normal filtering path; only the delivered-status group and search use an
 // optimized query. Original marketplace statuses remain intact in Neon.
 if(!delivered&&!search){
  const old=await readLegacy(request);
  if(old.status!==200)return respond(old.data,old.status);
  return respond({...old.data,statuses:simplifiedStatuses(old.data.statuses)});
 }
 const admin=await assertMenuAccess(['orders_shopee_id']);
 if(admin.error)return admin.error;
 const now=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit'}).formatToParts(new Date());
 const fallback=now.find(x=>x.type==='year').value+'-'+now.find(x=>x.type==='month').value;
 const month=sp.get('month')||fallback;
 if(!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month))return respond({error:'Format bulan tidak valid.'},400);
 const year=Number(month.slice(0,4)),mm=Number(month.slice(5,7));
 const first=month+'-01',next=(mm===12?year+1:year)+'-'+String(mm===12?1:mm+1).padStart(2,'0')+'-01';
 const page=Math.max(1,Math.min(100000,parseInt(sp.get('page')||'1',10)||1));
 const pageSize=15;
 try{
  // Use the unchanged endpoint to preserve preexisting KPI and
  // cancellation-reason choices, without applying its literal status/date filter.
  const baseline=await readLegacy(buildRequest(request,{status:'',search:'',page:'1'}));
  if(baseline.status!==200)return respond(baseline.data,baseline.status);
  const db=getPool();
  const filter=['o.ordered_at >= $1::timestamp','o.ordered_at < $2::timestamp'];
  const args=[first,next];
  if(delivered)filter.push("LOWER(BTRIM(o.source_status)) LIKE 'pesanan diterima%'");
  else if(status){args.push(status);filter.push('o.source_status=$'+args.length);}
  if(reason){args.push(reason);filter.push('o.cancellation_reason=$'+args.length);}
  if(search){
   args.push('%'+search+'%');
   const x='$'+args.length;
   filter.push('(o.order_no ILIKE '+x+' OR o.tracking_no ILIKE '+x+')');
  }
  let where=filter.join(' AND ');
  let count=await db.query('SELECT COUNT(*)::int AS total FROM erp.shopee_id_orders o WHERE '+where,args);
  let crossMonth=false;
  if(search&&!count.rows[0].total){
   // Exact order IDs and tracking IDs should still be discoverable when the
   // selected month is different. Avoid broad full-history fuzzy scans.
   const exact=search.replace(/\s/g,'');
   if(/^[a-zA-Z0-9-]{10,40}$/.test(exact)){
    const alternate=['(o.order_no=$1 OR o.tracking_no=$1)'];
    const altArgs=[exact];
    if(delivered)alternate.push("LOWER(BTRIM(o.source_status)) LIKE 'pesanan diterima%'");
    else if(status){altArgs.push(status);alternate.push('o.source_status=$'+altArgs.length);}
    if(reason){altArgs.push(reason);alternate.push('o.cancellation_reason=$'+altArgs.length);}
    const altWhere=alternate.join(' AND ');
    const alternative=await db.query('SELECT COUNT(*)::int AS total FROM erp.shopee_id_orders o WHERE '+altWhere,altArgs);
    if(alternative.rows[0].total){
     count=alternative;where=altWhere;args.splice(0,args.length,...altArgs);crossMonth=true;
    }
   }
  }
  const sql=
   "SELECT o.order_no,TO_CHAR(o.ordered_at,'YYYY-MM-DD HH24:MI:SS') AS ordered_at,"+
   "o.source_status,o.tracking_no,COALESCE(s.item_lines,0)::int AS line_count,"+
   "COALESCE(s.total_units,0)::int AS units,COALESCE(s.returned_units,0)::int AS returned_units,"+
   "COALESCE(price.initial_total,0) AS initial_total,COALESCE(price.discounted_total,0) AS discounted_total "+
   "FROM (SELECT o.order_no,o.ordered_at,o.source_status,o.tracking_no "+
   "FROM erp.shopee_id_orders o WHERE "+where+
   " ORDER BY o.ordered_at,o.order_no LIMIT $"+(args.length+1)+" OFFSET $"+(args.length+2)+
   ") o LEFT JOIN erp.shopee_id_order_summary s ON s.order_no=o.order_no "+
   "LEFT JOIN LATERAL("+
   "SELECT SUM(COALESCE(i.initial_unit_price,0)*COALESCE(i.quantity,0))::numeric AS initial_total,"+
   "SUM(COALESCE(i.discounted_unit_price,0)*COALESCE(i.quantity,0))::numeric AS discounted_total "+
   "FROM erp.shopee_id_order_items i WHERE i.order_no=o.order_no"+
   ") price ON true ORDER BY o.ordered_at,o.order_no";
  const rows=await db.query(sql,[...args,pageSize,(page-1)*pageSize]);
  return respond({...baseline.data,configured:true,month,page,pageSize,total:count.rows[0].total,rows:rows.rows,
   statuses:simplifiedStatuses(baseline.data.statuses),crossMonthSearch:crossMonth});
 }catch(e){
  console.error('SHOPEE_STATUS_SEARCH_FIX',e?.code||'',e?.message||'');
  return respond({error:'Pencarian Shopee gagal dimuat. Silakan muat ulang.'},500);
 }
}
