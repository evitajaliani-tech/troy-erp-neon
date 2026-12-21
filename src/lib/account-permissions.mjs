// Permissions are explicit; a parent page does not implicitly grant its children.
const markets=[['shopee_id','Shopee ID'],['shopee_my','Shopee MY'],['shopee_sg','Shopee SG'],['tt_tp','TikTok & Tokopedia']];
const menus=[
 ['dashboard','Dashboard Marketplace','/',markets],
 ['sales_dashboard','Dashboard Sales','/sales',markets],
 ['orders_dashboard','Dashboard Marketplace Orders','/sales/marketplace-orders',markets],
 ['orders_shopee_id','Pesanan Shopee ID','/sales/marketplace-orders/shopee-id'],
 ['orders_shopee_my','Pesanan Shopee MY','/sales/marketplace-orders/shopee-my'],
 ['orders_shopee_sg','Pesanan Shopee SG','/sales/marketplace-orders/shopee-sg'],
 ['orders_tt_tp','Pesanan TikTok & Tokopedia','/sales/marketplace-orders/tiktok-tokopedia'],
 ['finance_dashboard','Dashboard Finance','/finance',markets],
 ['marketplace_finance','Marketplace Finance','/finance/marketplace-finance',markets],
 ['finance_details','Rincian Keuangan','/finance/rincian-keuangan',markets],
 ['finance_mapping','Master Mapping Pencairan Shopee ID','/finance/marketplace-finance/mapping'],
 ['upload_orders','Upload Master Pesanan','/upload/master-pesanan',markets],
 ['upload_returns','Upload Master Return/Refund','/upload/master-return-refund',markets.filter(([id])=>id==='tt_tp')],
 ['upload_income','Upload Master Pencairan','/upload/master-pencairan',markets.filter(([id])=>id!=='shopee_my')],
 ['upload_conversion','Upload Balance Konversi Shopee Flexi','/upload/balance-konversi-shopee',markets.filter(([id])=>['shopee_my','shopee_sg'].includes(id))]
];
export const ACCOUNT_PERMISSIONS=Object.freeze(menus.flatMap(([group,label,path,channels])=>channels
 ?channels.map(([market,name])=>({key:group+':'+market,group,market,label:label+' — '+name,path}))
 :[{key:group,group,label,path}]));
const keys=new Set(ACCOUNT_PERMISSIONS.map(p=>p.key));
export function normalizeAccountEmail(value){
 const email=String(value||'').trim().toLowerCase();
 if(email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return null;
 return email;
}
export function validatePermissions(value){
 if(!Array.isArray(value)||value.some(p=>typeof p!=='string'||!keys.has(p)))return null;
 return [...new Set(value)];
}
export function hasPermission(account,key){
 return Boolean(account?.active&&(account.superAdmin||account.permissions?.includes(key)));
}

// Path checks are presentation only. Every data API must enforce authorization too.
export function permissionForPath(path){
 if(path==='/akun'||path.startsWith('/akun/'))return 'super_admin';
 if(path==='/sales/marketplace-orders/tiktok'||path==='/sales/marketplace-orders/tokopedia')return 'orders_tt_tp';
 if(path.startsWith('/finance/marketplace-finance/upload/'))return 'upload_income';
 const matches=ACCOUNT_PERMISSIONS.filter(p=>p.path==='/'?path==='/':path===p.path||path.startsWith(p.path+'/'));
 return matches.sort((a,b)=>b.path.length-a.path.length)[0]?.group||null;
}
export function mayViewPath(account,path){
 if(!account)return false;
 if(account.superAdmin)return true;
 const permission=permissionForPath(path);
 return permission!==null&&permission!=='super_admin'&&account.permissions?.some(key=>key===permission||key.startsWith(permission+':'));
}

const marketKeys={'shopee-id':'shopee_id','shopee-my':'shopee_my','shopee-sg':'shopee_sg','tiktok-tokopedia':'tt_tp'};
export function mayUseMarketplace(account,group,market){
 const key=marketKeys[market];
 return Boolean(key&&account&&(account.superAdmin||account.permissions?.includes(group+':'+key)));
}
export function mayUseChannel(account,group,code){
 const id={SHOPEE_ID:'shopee-id',SHOPEE_MY:'shopee-my',SHOPEE_SG:'shopee-sg',TIKTOK_TOKOPEDIA:'tiktok-tokopedia',TIKTOK_ID:'tiktok-tokopedia',TOKOPEDIA:'tiktok-tokopedia'}[code];
 return id?mayUseMarketplace(account,group,id):false;
}
