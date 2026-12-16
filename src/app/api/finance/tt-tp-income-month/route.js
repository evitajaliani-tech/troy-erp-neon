import {getPool} from '../../../../lib/db.js';
import {assertAdmin} from '../../../../lib/guards.js';
import {TT_FINANCE_COMPONENT_KEYS,buildTTFinanceComponentTree} from '../../../../lib/tt-tp-finance-components.mjs';
import {validOrderMonth} from '../../../../lib/finance-order-month.mjs';

export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;
const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
const limit=25;

// Use the same original order date and eligibility as Marketplace Finance.
// Sum every Income event, then paginate order numbers within the selected month.
// Undated rows cannot be assigned to a month, including on the review tab.
const monthSql=`
 WITH scoped AS MATERIALIZED (
   SELECT v.upload_id,v.sheet_name,v.excel_row_number,v.order_no,
          v.resolved_channel AS channel_code,v.original_order_date AS order_created_date,
          v.source_transaction_type,v.period_reporting_status,
          v.gross_amount AS gross,v.fee_amount AS fees,v.adjustment_amount AS adjustments,
          v.net_amount AS net,
          CASE WHEN v.period_reporting_status <> 'ELIGIBLE_2026' THEN 'unmatched'
               WHEN v.record_kind='ORDER_ADJUSTMENT' THEN 'adjustments'
               ELSE 'orders' END AS kind
   FROM erp.v_tt_tp_income_order_period_classification v
   WHERE ($2::text='' OR v.resolved_channel=$2)
     AND v.resolved_channel IN ('TIKTOK_ID','TOKOPEDIA')
     AND NULLIF(BTRIM(v.order_no),'') IS NOT NULL
     AND v.period_reporting_status IN ('ELIGIBLE_2026','PENDING_MASTER_SYNC','NEEDS_REVIEW')
     AND v.original_order_date >= $1::date
     AND v.original_order_date < $1::date + INTERVAL '1 month'
 ), by_order AS MATERIALIZED (
   SELECT channel_code,order_no,MIN(order_created_date) AS order_created_date,
          STRING_AGG(DISTINCT source_transaction_type,', ' ORDER BY source_transaction_type) AS source_transaction_type,
          MIN(period_reporting_status) AS period_reporting_status, COUNT(*)::int AS entry_count,
          SUM(gross) AS gross,SUM(fees) AS fees,SUM(adjustments) AS adjustments,SUM(net) AS net
   FROM scoped WHERE kind=$3 GROUP BY channel_code,order_no
 ), page AS (
   SELECT * FROM by_order ORDER BY order_created_date DESC,order_no DESC,channel_code
   LIMIT $4 OFFSET $5
 )
 SELECT
   (SELECT row_to_json(s) FROM (
      SELECT COUNT(*)::int AS entries,COUNT(DISTINCT (channel_code,order_no))::int AS orders,
             COALESCE(SUM(gross),0) AS gross,COALESCE(SUM(fees),0) AS fees,
             COALESCE(SUM(adjustments),0) AS adjustments,COALESCE(SUM(net),0) AS net
      FROM scoped WHERE kind <> 'unmatched'
   ) s) AS summary,
   (SELECT COALESCE(jsonb_object_agg(c.key,c.amount),'{}'::jsonb) FROM (
      SELECT kv.key,SUM(CASE WHEN kv.value ~ '^-?[0-9]+([.][0-9]+)?$' THEN kv.value::numeric ELSE 0 END) AS amount
      FROM scoped s JOIN erp.tt_tp_finance_import_rows r USING(upload_id,sheet_name,excel_row_number)
      CROSS JOIN LATERAL jsonb_each_text(r.raw_cells) kv(key,value)
      WHERE s.kind <> 'unmatched' AND kv.key=ANY($6::text[])
      GROUP BY kv.key
   ) c) AS components,
   (SELECT COUNT(*)::int FROM by_order) AS total,
   (SELECT COALESCE(SUM(entry_count),0)::int FROM by_order) AS entries,
   (SELECT COALESCE(jsonb_agg(to_jsonb(p) || jsonb_build_object('status',o.source_status)
      ORDER BY p.order_created_date DESC,p.order_no DESC,p.channel_code),'[]'::jsonb)
    FROM page p LEFT JOIN erp.marketplace_orders o USING(channel_code,order_no)) AS records
`;

export async function GET(request){
 const auth=await assertAdmin();
 if(auth.error)return auth.error;
 const p=new URL(request.url).searchParams;
 const month=p.get('month')||'',channel=p.get('channel')||'',kind=p.get('kind')||'orders';
 const offset=Number(p.get('offset')||'0');
 if(!validOrderMonth(month)||
    !['','TIKTOK_ID','TOKOPEDIA'].includes(channel)||!['orders','adjustments','unmatched'].includes(kind)||
    !Number.isInteger(offset)||offset<0||offset>100000){
  return reply({error:'Bulan, channel, atau halaman transaksi tidak valid.'},400);
 }
 try{
  const {rows}=await getPool().query(monthSql,[month+'-01',channel,kind,limit,offset,TT_FINANCE_COMPONENT_KEYS]);
  const {components,summary,...page}=rows[0];
  const componentTree=buildTTFinanceComponentTree({...summary,components});
  return reply({month,channel,kind,limit,offset,basis:'BULAN_PESANAN_DIBUAT',summary,componentTree,...page});
 }catch(e){
  console.error('TT_TP_INCOME_MONTH_FAILED',e?.code||'UNKNOWN');
  return reply({error:'Daftar transaksi TikTok–Tokopedia belum dapat dimuat.'},503);
 }
}
