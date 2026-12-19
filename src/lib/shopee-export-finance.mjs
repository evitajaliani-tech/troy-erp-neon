// Shared per-order basis for MY/SG. Shopee MY cancelled orders are separated
// from product/refund/fees; only their net cash flow contributes as adjustment.
export const foreignFinanceCtes=`
 export_income AS (
  SELECT e.channel_code,e.order_no,
    (e.channel_code IN ('SHOPEE_MY','SHOPEE_SG') AND COALESCE(o.source_status,'')='Cancelled') is_cancelled,
    SUM(e.released_net_amount) net,SUM(e.gross_income_amount) gross,
    SUM(e.refund_adjustment_amount) refunds,SUM(e.platform_fees_amount) fees,
    SUM(COALESCE((e.raw_details->>'shipping_net')::numeric,0)) shipping
  FROM erp.marketplace_settlement_entries e
  JOIN erp.marketplace_orders o ON o.channel_code=e.channel_code AND o.order_no=e.order_no
  WHERE e.channel_code IN ('SHOPEE_MY','SHOPEE_SG')
   AND o.source_order_created_at >= $1::timestamp AND o.source_order_created_at < $2::timestamp
  GROUP BY e.channel_code,e.order_no,o.source_status
 ), export_balance AS (
  SELECT b.channel_code,b.order_no,SUM(b.amount_idr) idr
  FROM erp.shopee_export_balance_conversions b
  JOIN export_income i ON i.channel_code=b.channel_code AND i.order_no=b.order_no
  GROUP BY b.channel_code,b.order_no
 ), export_rates AS (
  SELECT i.*,b.idr,
   CASE WHEN i.net<>0 AND b.idr/NULLIF(i.net,0)>0 THEN b.idr/NULLIF(i.net,0) END rate,
   CASE WHEN NOT i.is_cancelled THEN 'regular'
     WHEN i.net>0 OR (i.net=0 AND b.idr>0) THEN 'positive'
     WHEN i.net<0 OR (i.net=0 AND b.idr<0) THEN 'negative'
     ELSE 'zero' END cancellation_kind
  FROM export_income i LEFT JOIN export_balance b USING(channel_code,order_no)
 ), export_fx AS (
  SELECT channel_code,
   CASE WHEN COUNT(*) FILTER (WHERE net<>0 OR idr<>0)=0 THEN 0 ELSE SUM(idr) END converted_idr,
   COUNT(*) FILTER (WHERE idr IS NOT NULL) converted_orders,
   COUNT(*) FILTER (WHERE net<>0) nonzero_orders,
   COUNT(*) FILTER (WHERE net<>0 AND idr IS NOT NULL) matched_nonzero_orders,
   COUNT(*) FILTER (WHERE idr IS NULL AND net<>0) missing_conversion,
   COUNT(*) FILTER (WHERE NOT is_cancelled AND rate IS NOT NULL) rated_orders,
   COUNT(*) FILTER (WHERE NOT is_cancelled AND rate IS NULL AND (net<>0 OR gross<>0 OR refunds<>0 OR fees<>0 OR shipping<>0)) missing_component_rates,
   COALESCE(SUM(gross) FILTER (WHERE NOT is_cancelled),0) gross_native,
   COALESCE(SUM(refunds) FILTER (WHERE NOT is_cancelled),0) refunds_native,
   COALESCE(SUM(fees) FILTER (WHERE NOT is_cancelled),0) fees_native,
   COALESCE(SUM(net) FILTER (WHERE is_cancelled),0) adjustment_native,
   CASE WHEN COUNT(*) FILTER (WHERE NOT is_cancelled AND (gross)<>0)=0 THEN 0
   WHEN COUNT(*) FILTER (WHERE NOT is_cancelled AND (gross)<>0 AND rate IS NOT NULL)=0 THEN NULL
   ELSE SUM((gross)*rate) FILTER (WHERE NOT is_cancelled) END gross_idr,
   CASE WHEN COUNT(*) FILTER (WHERE NOT is_cancelled AND (refunds)<>0)=0 THEN 0
   WHEN COUNT(*) FILTER (WHERE NOT is_cancelled AND (refunds)<>0 AND rate IS NOT NULL)=0 THEN NULL
   ELSE SUM((refunds)*rate) FILTER (WHERE NOT is_cancelled) END refunds_idr,
   CASE WHEN COUNT(*) FILTER (WHERE NOT is_cancelled AND (fees)<>0)=0 THEN 0
   WHEN COUNT(*) FILTER (WHERE NOT is_cancelled AND (fees)<>0 AND rate IS NOT NULL)=0 THEN NULL
   ELSE SUM((fees)*rate) FILTER (WHERE NOT is_cancelled) END fees_idr,
   CASE WHEN COUNT(*) FILTER (WHERE NOT is_cancelled AND (shipping)<>0)=0 THEN 0
   WHEN COUNT(*) FILTER (WHERE NOT is_cancelled AND (shipping)<>0 AND rate IS NOT NULL)=0 THEN NULL
   ELSE SUM((shipping)*rate) FILTER (WHERE NOT is_cancelled) END shipping_idr,
   CASE WHEN COUNT(*) FILTER (WHERE NOT is_cancelled AND (fees-shipping)<>0)=0 THEN 0
   WHEN COUNT(*) FILTER (WHERE NOT is_cancelled AND (fees-shipping)<>0 AND rate IS NOT NULL)=0 THEN NULL
   ELSE SUM((fees-shipping)*rate) FILTER (WHERE NOT is_cancelled) END admin_idr,
   CASE WHEN COUNT(*) FILTER (WHERE cancellation_kind IN ('positive','negative'))=0 THEN 0
    ELSE SUM(idr) FILTER (WHERE is_cancelled) END adjustment_idr,
   COUNT(*) FILTER (WHERE cancellation_kind='zero') cancel_zero_orders,
   COUNT(*) FILTER (WHERE cancellation_kind='positive') cancel_positive_orders,
   COUNT(*) FILTER (WHERE cancellation_kind='negative') cancel_negative_orders,
   COUNT(*) FILTER (WHERE cancellation_kind='positive' AND idr>0) compensation_matched,
   COUNT(*) FILTER (WHERE cancellation_kind='negative' AND idr<0) deduction_matched,
   COALESCE(SUM(net) FILTER (WHERE cancellation_kind='positive'),0) compensation_native,
   COALESCE(SUM(net) FILTER (WHERE cancellation_kind='negative'),0) deduction_native,
   CASE WHEN COUNT(*) FILTER (WHERE cancellation_kind='positive')=0 THEN 0 ELSE SUM(idr) FILTER (WHERE cancellation_kind='positive') END compensation_idr,
   CASE WHEN COUNT(*) FILTER (WHERE cancellation_kind='negative')=0 THEN 0 ELSE SUM(idr) FILTER (WHERE cancellation_kind='negative') END deduction_idr,
   COALESCE(SUM(gross) FILTER (WHERE cancellation_kind='zero'),0) cancelled_zero_gross,
   COALESCE(SUM(refunds) FILTER (WHERE cancellation_kind='zero'),0) cancelled_zero_refunds
  FROM export_rates GROUP BY channel_code
 )`;
export function convertedFinance(row={}){
 return {convertedIdr:row.converted_idr??null,convertedOrders:Number(row.converted_orders||0),
  nonzeroOrders:Number(row.nonzero_orders||0),matchedNonzeroOrders:Number(row.matched_nonzero_orders||0),
  missingConversion:Number(row.missing_conversion||0),ratedOrders:Number(row.rated_orders||0),
  missingComponentRates:Number(row.missing_component_rates||0),
  cancellation:{zeroOrders:Number(row.cancel_zero_orders||0),positiveOrders:Number(row.cancel_positive_orders||0),negativeOrders:Number(row.cancel_negative_orders||0),
   compensationMatched:Number(row.compensation_matched||0),deductionMatched:Number(row.deduction_matched||0),
   compensationNative:row.compensation_native??null,deductionNative:row.deduction_native??null,compensationIdr:row.compensation_idr??null,deductionIdr:row.deduction_idr??null,
   zeroGross:row.cancelled_zero_gross??null,zeroRefunds:row.cancelled_zero_refunds??null},
  convertedComponents:{gross:row.gross_idr??null,refunds:row.refunds_idr??null,fees:row.fees_idr??null,
   shipping:row.shipping_idr??null,admin:row.admin_idr??null,adjustment:['SHOPEE_MY','SHOPEE_SG'].includes(row.channel_code)?(row.adjustment_idr??null):null,net:row.converted_idr??null}};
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
