// Shared per-order basis. Use actual Flexi net IDR; never apply an estimated
// exchange rate to an order without a usable matched net.
export const foreignFinanceCtes=`
 export_income AS (
  SELECT e.channel_code,e.order_no,SUM(e.released_net_amount) net,
    SUM(e.gross_income_amount) gross,SUM(e.refund_adjustment_amount) refunds,
    SUM(e.platform_fees_amount) fees,
    SUM(COALESCE((e.raw_details->>'shipping_net')::numeric,0)) shipping
  FROM erp.marketplace_settlement_entries e
  JOIN erp.marketplace_orders o ON o.channel_code=e.channel_code AND o.order_no=e.order_no
  WHERE e.channel_code IN ('SHOPEE_MY','SHOPEE_SG')
   AND o.source_order_created_at >= $1::timestamp AND o.source_order_created_at < $2::timestamp
  GROUP BY e.channel_code,e.order_no
 ), export_balance AS (
  SELECT b.channel_code,b.order_no,SUM(b.amount_idr) idr
  FROM erp.shopee_export_balance_conversions b
  JOIN export_income i ON i.channel_code=b.channel_code AND i.order_no=b.order_no
  GROUP BY b.channel_code,b.order_no
 ), export_rates AS (
  SELECT i.*,b.idr,
   CASE WHEN i.net<>0 AND b.idr/NULLIF(i.net,0)>0 THEN b.idr/NULLIF(i.net,0) END rate
  FROM export_income i LEFT JOIN export_balance b USING(channel_code,order_no)
 ), export_fx AS (
  SELECT channel_code,SUM(idr) converted_idr,
   COUNT(*) FILTER (WHERE idr IS NOT NULL) converted_orders,
   COUNT(*) FILTER (WHERE idr IS NULL AND net<>0) missing_conversion,
   COUNT(*) FILTER (WHERE rate IS NOT NULL) rated_orders,
   COUNT(*) FILTER (WHERE rate IS NULL AND (net<>0 OR gross<>0 OR refunds<>0 OR fees<>0 OR shipping<>0)) missing_component_rates,
   CASE WHEN COUNT(*) FILTER (WHERE (gross)<>0 AND rate IS NOT NULL)=0
    AND COUNT(*) FILTER (WHERE (gross)<>0 AND rate IS NULL)>0 THEN NULL ELSE SUM((gross)*rate) END gross_idr,
   CASE WHEN COUNT(*) FILTER (WHERE (refunds)<>0 AND rate IS NOT NULL)=0
    AND COUNT(*) FILTER (WHERE (refunds)<>0 AND rate IS NULL)>0 THEN NULL ELSE SUM((refunds)*rate) END refunds_idr,
   CASE WHEN COUNT(*) FILTER (WHERE (fees)<>0 AND rate IS NOT NULL)=0
    AND COUNT(*) FILTER (WHERE (fees)<>0 AND rate IS NULL)>0 THEN NULL ELSE SUM((fees)*rate) END fees_idr,
   CASE WHEN COUNT(*) FILTER (WHERE (shipping)<>0 AND rate IS NOT NULL)=0
    AND COUNT(*) FILTER (WHERE (shipping)<>0 AND rate IS NULL)>0 THEN NULL ELSE SUM((shipping)*rate) END shipping_idr,
   CASE WHEN COUNT(*) FILTER (WHERE (fees-shipping)<>0 AND rate IS NOT NULL)=0
    AND COUNT(*) FILTER (WHERE (fees-shipping)<>0 AND rate IS NULL)>0 THEN NULL ELSE SUM((fees-shipping)*rate) END admin_idr,
   SUM(net*rate) rated_net_idr
  FROM export_rates GROUP BY channel_code
 )`;
export function convertedFinance(row={}){
 return {convertedIdr:row.converted_idr??null,convertedOrders:Number(row.converted_orders||0),
  missingConversion:Number(row.missing_conversion||0),ratedOrders:Number(row.rated_orders||0),
  missingComponentRates:Number(row.missing_component_rates||0),
  convertedComponents:{gross:row.gross_idr??null,refunds:row.refunds_idr??null,fees:row.fees_idr??null,
   shipping:row.shipping_idr??null,admin:row.admin_idr??null,adjustment:row.channel_code==='SHOPEE_MY'&&row.rated_orders>0?0:null,net:row.converted_idr??null}};
}
export function combineFinanceIdr(channels=[]){
 const keys=['gross','refunds','fees','adjustment','net'];
 const active=channels.filter(c=>c.settlementEntries>0);
 const foreign=active.filter(c=>c.currency!=='IDR');
 const components=Object.fromEntries(keys.map(key=>{
  const values=active.map(c=>c.currency==='IDR'?c[key]:key==='net'?c.convertedIdr:c.convertedComponents?.[key]).filter(v=>v!=null&&Number.isFinite(Number(v)));
  return [key,values.length?values.reduce((a,v)=>a+Number(v),0):null];
 }));
 return {...components,missingConversion:foreign.reduce((n,c)=>n+Number(c.missingConversion||0),0),
  missingComponentRates:foreign.reduce((n,c)=>n+Number(c.missingComponentRates||0),0),
  unavailableChannels:channels.length-active.length};
}
