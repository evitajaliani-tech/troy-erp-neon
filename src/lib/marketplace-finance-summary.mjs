// No mixing currencies and no treating missing Income rows as zero.
const moneyKeys=['gross','refunds','fees','adjustment','net'];
const count=value=>Number(value||0);
const cents=value=>Math.round(Number(value)*100);
export const hasIncome=row=>Boolean(row&&row.settlementEntries>0);
export function groupFinanceByCurrency(channels=[]){
 const groups=new Map();
 for(const row of channels){
   const code=row.currency;
   if(!code)continue;
   if(!groups.has(code))groups.set(code,{currency:code,channels:[],orders:0,settlementEntries:0});
   const group=groups.get(code);
   group.channels.push(row);group.orders+=count(row.orders);group.settlementEntries+=count(row.settlementEntries);
 }
 return [...groups.values()].map(group=>{
   const available=group.channels.filter(hasIncome);
   const totals=Object.fromEntries(moneyKeys.map(key=>[key,available.length&&available.every(row=>row[key]!=null&&Number.isFinite(Number(row[key])))?available.reduce((total,row)=>total+cents(row[key]),0)/100:null]));
   return {...group,...totals,availableChannels:available.length,channelCount:group.channels.length};
 }).sort((a,b)=>a.currency==='IDR'?-1:b.currency==='IDR'?1:a.currency.localeCompare(b.currency));
}
export function buildShopeeMarketplaceFinance(row={},monthly={},masterOrders=0,components={},feeTotal=0){
 const settlementEntries=count(row.paidOrders)+count(monthly.jumlah_penyesuaian);
 return {code:'SHOPEE_ID',orders:count(masterOrders),settlementEntries,settledOrders:null,
  gross: settlementEntries?count(components.productGross):null,
  refunds: settlementEntries?count(components.buyerRefund):null,
  fees: settlementEntries?feeTotal:null,adjustment: settlementEntries?count(monthly.penyesuaian_neto):null,
  net: settlementEntries?(cents(count(row.netOrders))+cents(count(monthly.penyesuaian_neto)))/100:null,
  source:'SHOPEE_INCOME',refundIsInformational:false};
}
export function buildTTMarketplaceFinance(row={},code,masterOrders=0){
 const settlementEntries=count(row.settlement_entries);
 return {code,orders:count(masterOrders),settlementEntries,settledOrders:count(row.settled_orders),
  gross:settlementEntries?count(row.gross):null,refunds:settlementEntries?count(row.refunds):null,
  fees:settlementEntries?count(row.fees):null,adjustment:settlementEntries?count(row.adjustment):null,
  net:settlementEntries?count(row.net):null,source:'TT_TP_INCOME',refundIsInformational:true};
}

/** Group the single TikTok–Tokopedia seller center for presentation only.
 * Keep source attribution and the original per-channel data untouched. */
export function groupFinanceSellerCenters(channels=[]){
 const tt=channels.filter(r=>['TIKTOK_ID','TOKOPEDIA'].includes(r.code));
 if(!tt.length)return channels;
 const active=tt.filter(hasIncome);
 const sumKey=key=>tt.reduce((sum,r)=>sum+count(r[key]),0);
 const amounts=Object.fromEntries(moneyKeys.map(key=>{
  const values=active.map(r=>r[key]).filter(v=>v!=null&&Number.isFinite(Number(v)));
  return [key,values.length?values.reduce((n,v)=>n+cents(v),0)/100:null];
 }));
 const combined={code:'TIKTOK_TOKOPEDIA',name:'TikTok & Tokopedia',currency:'IDR',
  orders:sumKey('orders'),settlementEntries:sumKey('settlementEntries'),settledOrders:sumKey('settledOrders'),
  ...amounts,source:'TT_TP_INCOME',refundIsInformational:true};
 return [...channels.filter(r=>!['TIKTOK_ID','TOKOPEDIA'].includes(r.code)),combined];
}
