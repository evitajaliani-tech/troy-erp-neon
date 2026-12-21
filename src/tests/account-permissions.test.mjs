import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ACCOUNT_PERMISSIONS,normalizeAccountEmail,validatePermissions,hasPermission,mayViewPath} from '../lib/account-permissions.mjs';
import {resolveAccountAccess,allowedAny,permittedChannels} from '../lib/account-authorization.mjs';

test('email normalization and invalid values',()=>{
 assert.equal(normalizeAccountEmail(' Admin@Example.com '),'admin@example.com');
 assert.equal(normalizeAccountEmail('bad address'),null);
});
test('channel scopes are specific to each menu and TikTok Tokopedia stay combined',()=>{
 const account={active:true,permissions:['sales_dashboard:shopee_my','sales_dashboard:tt_tp','finance_dashboard:shopee_id']};
 assert.deepEqual(permittedChannels(account,'sales_dashboard'),['SHOPEE_MY','TIKTOK_ID','TOKOPEDIA']);
 assert.deepEqual(permittedChannels(account,'finance_dashboard'),['SHOPEE_ID']);
 assert.deepEqual(permittedChannels(account,'dashboard'),[]);
 assert.deepEqual(permittedChannels({active:false,superAdmin:true},'sales_dashboard'),[]);
});

test('authorization checks the verified session and the current account record',async()=>{
 const admin=await resolveAccountAccess({email:'EVITA@example.com',emailVerified:true},'evita@example.com',()=>{throw Error('super admin must not require a row')});
 assert.equal(admin.superAdmin,true);
 assert.equal(await resolveAccountAccess({email:'evita@example.com',emailVerified:false},'evita@example.com',()=>null),null);
 assert.equal(await resolveAccountAccess({email:'other@example.com',emailVerified:true},'evita@example.com',()=>null),null);
 assert.equal(await resolveAccountAccess({email:'other@example.com',emailVerified:true},'evita@example.com',()=>({active:false,permissions:['orders_shopee_id']})),null);
 const member=await resolveAccountAccess({email:'OTHER@example.com',emailVerified:true},'evita@example.com',email=>({active:email==='other@example.com',permissions:['orders_shopee_id']}));
 assert.equal(allowedAny(member,['orders_shopee_id']),true);
 assert.equal(allowedAny(member,['orders_shopee_my','finance_dashboard']),false);
 assert.equal(await resolveAccountAccess({email:'other@example.com',emailVerified:true},'evita@example.com',()=>({active:true,permissions:['bogus']})),null);
});
test('permissions must use known explicit menu keys',()=>{
 assert.equal(new Set(ACCOUNT_PERMISSIONS.map(p=>p.key)).size,ACCOUNT_PERMISSIONS.length);
 assert.deepEqual(validatePermissions(['orders_shopee_id','orders_shopee_id']),['orders_shopee_id']);
 assert.equal(validatePermissions(['orders_shopee_id','unknown']),null);
 assert.deepEqual(validatePermissions(['marketplace_finance:shopee_my','upload_income:shopee_sg']),['marketplace_finance:shopee_my','upload_income:shopee_sg']);
 assert.equal(validatePermissions(['marketplace_finance']),null);
 assert.equal(validatePermissions(['upload_income:shopee_my']),null);
});
test('inactive or unlisted accounts do not gain access',()=>{
 assert.equal(hasPermission(null,'orders_shopee_id'),false);
 assert.equal(hasPermission({active:false,superAdmin:true},'orders_shopee_id'),false);
 assert.equal(hasPermission({active:true,permissions:['orders_shopee_id']},'orders_shopee_my'),false);
 assert.equal(hasPermission({active:true,permissions:['orders_shopee_id']},'orders_shopee_id'),true);
 assert.equal(hasPermission({active:true,superAdmin:true},'orders_shopee_my'),true);
});
test('submenu path does not inherit permission from its parent',()=>{
 const account={permissions:['orders_shopee_my']};
 assert.equal(mayViewPath(account,'/sales/marketplace-orders/shopee-my'),true);
 assert.equal(mayViewPath(account,'/sales/marketplace-orders/shopee-sg'),false);
 assert.equal(mayViewPath(account,'/sales/marketplace-orders'),false);
 assert.equal(mayViewPath(account,'/akun'),false);
 assert.equal(mayViewPath({superAdmin:true},'/akun'),true);
 assert.equal(mayViewPath(account,'/unknown'),false);
 assert.equal(mayViewPath({permissions:['marketplace_finance:shopee_my']},'/finance/marketplace-finance'),true);
 assert.equal(mayViewPath({permissions:['marketplace_finance:shopee_my']},'/finance/marketplace-finance/mapping'),false);
});
