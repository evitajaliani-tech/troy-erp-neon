// Identity matches the existing conversion table primary key. Compare only stored
// financial data, not the filename, formatting, upload order, or ignored columns.
export const balanceSourceSql=`jsonb_to_recordset($1::jsonb) AS x(channel_code text,order_no text,transaction_at timestamp,direction text,amount_idr numeric)`;
export const balanceCompareSql=`
 SELECT x.channel_code,x.order_no,to_char(x.transaction_at,'YYYY-MM-DD HH24:MI:SS') transaction_at,
   x.direction,x.amount_idr,
   CASE WHEN b.order_no IS NULL THEN 'new'
        WHEN b.amount_idr IS DISTINCT FROM x.amount_idr THEN 'changed'
        ELSE 'unchanged' END AS action
 FROM ${balanceSourceSql}
 LEFT JOIN erp.shopee_export_balance_conversions b
 ON b.channel_code=x.channel_code AND b.order_no=x.order_no AND b.transaction_at=x.transaction_at AND b.direction=x.direction
 ORDER BY CASE WHEN b.order_no IS NULL THEN 0 WHEN b.amount_idr IS DISTINCT FROM x.amount_idr THEN 1 ELSE 2 END,
   x.transaction_at DESC,x.order_no,x.direction`;
export const balanceUpsertSql=`
 INSERT INTO erp.shopee_export_balance_conversions AS b(channel_code,order_no,transaction_at,direction,amount_idr)
 SELECT channel_code,order_no,transaction_at,direction,amount_idr FROM ${balanceSourceSql}
 ON CONFLICT(channel_code,order_no,transaction_at,direction) DO UPDATE SET amount_idr=EXCLUDED.amount_idr
 WHERE b.amount_idr IS DISTINCT FROM EXCLUDED.amount_idr`;
export function balanceChangeSummary(rows){
 const counts={newTransactions:0,changedTransactions:0,unchangedTransactions:0};
 for(const r of rows){
  if(r.action==='new')counts.newTransactions++;
  else if(r.action==='changed')counts.changedTransactions++;
  else counts.unchangedTransactions++;
 }
 return {...counts,noChanges:counts.newTransactions+counts.changedTransactions===0};
}
