import {buildShopeeFinanceHierarchy} from './shopee-finance-hierarchy.mjs';

// One validated ORDER or ADJUSTMENT per source row, across all release periods.
// Previously validated receipts keep their historical XTRA detail.
export const shopeeIncomeOrderSql = `
 SELECT d.source_row_id::text AS id, d.record_type, d.order_created_date::text AS order_day,
        d.released_date::text AS released,
        CASE WHEN m.order_no IS NULL THEN 'Belum cocok dengan master' ELSE d.period_mapping_status END AS mapping,
        d.net_cash_effect AS net, d.source_fields AS fields, u.file_name,
        r.source_sheet, r.excel_row_number,
        CASE WHEN d.record_type='ORDER' THEN
         COALESCE(NULLIF((d.source_fields->>'shippingXtraFee')::numeric,0),
           (SELECT (sf.fields->>'shippingXtraFee')::numeric
            FROM erp.shopee_id_income_import_rows sf
            WHERE NOT (u.validation_result ? 'sourcePolicy') AND sf.upload_id=r.upload_id
              AND sf.order_no=r.order_no AND sf.record_type='SELLER_FEE'
            ORDER BY sf.excel_row_number, sf.row_id LIMIT 1),0)
        ELSE 0 END AS xtra
 FROM erp.v_shopee_id_finance_order_created_detail_v1 d
 JOIN erp.shopee_id_income_import_rows r ON r.row_id=d.source_row_id
 JOIN erp.shopee_id_income_uploads u ON u.upload_id=r.upload_id AND u.validation_status='VALIDATED'
 LEFT JOIN erp.shopee_id_orders m ON m.order_no=d.order_no
   AND date_trunc('month',m.ordered_at)=date_trunc('month',d.order_created_date::timestamp)
 WHERE d.order_no=$1 AND d.record_type IN ('ORDER','ADJUSTMENT')
   AND d.order_created_date >= DATE '2026-01-01'
   AND ($2::date IS NULL OR (d.order_created_date >= $2::date
        AND d.order_created_date < $2::date + INTERVAL '1 month'))
 ORDER BY COALESCE(d.released_date,d.file_release_period),u.file_name,r.excel_row_number,r.row_id
 LIMIT 501`;

const cents=n=>Math.round(Number(n)*100);
const totals=rows=>({net:rows.reduce((sum,row)=>sum+cents(row.net),0)/100});
function eventFromRow(row){
 const adjustment=row.record_type==='ADJUSTMENT';
 const net=Number(row.net);
 const f=row.fields||{};
 const groups=adjustment
  ? [{id:'adjustment',label:f.adjustmentType||'Penyesuaian',amount:net}]
  : buildShopeeFinanceHierarchy({...f,shippingXtraResolved:Number(row.xtra||0)});
 const gap=(cents(net)-groups.reduce((sum,group)=>sum+cents(group.amount),0))/100;
 const sections=groups.map(group=>({...group,key:group.id}));
 sections.push({key:'net',label:'Total Penghasilan',amount:net,final:true});
 const recovered=!adjustment&&!Number(f.shippingXtraFee||0)&&Number(row.xtra)!==0;
 return {
  id:String(row.id),label:adjustment?(f.adjustmentType||'Penyesuaian'):'Pencairan pesanan',
  transactionType:adjustment?'Penyesuaian':'Pencairan ORDER',
  fileName:row.file_name,sheetName:row.source_sheet,excelRowNumber:row.excel_row_number,
  sourcePaymentDate:row.released||f.relatedReleasedDate||null,orderSourceDate:row.order_day,
  adjustmentDate:adjustment?f.adjustmentCreatedDate:null,reason:adjustment?f.adjustmentReason:null,
  compensation:adjustment?0:Number(f.compensation||0),recovered,
  net,gap,reconciled:gap===0,componentTree:{sections,reconciled:gap===0}
 };
}
export function groupShopeeIncome(orderNo,rows){
 const primary=[],corrections=[];
 const events=rows.map(row=>{
  const event=eventFromRow(row);
  (row.record_type==='ORDER'?primary:corrections).push(event);
  return event;
 });
 return {
  orderNo,originalOrderDate:rows.find(r=>r.order_day)?.order_day||null,
  periodStatuses:[...new Set(rows.map(r=>r.mapping))],
  primary,corrections,primaryTotals:totals(primary),correctionTotals:totals(corrections),totals:totals(events),
  eventCount:events.length,correctionCount:corrections.length,allReconciled:events.every(e=>e.reconciled),
  uniqueEvents:new Set(events.map(e=>e.id)).size===events.length
 };
}
