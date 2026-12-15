import {TT_TP_SAMPLE_MASTER_SQL} from '../../../../lib/tt-tp-finance-samples.mjs';
import {TT_FINANCE_COMPONENT_KEYS,buildTTFinanceComponentTree} from '../../../../lib/tt-tp-finance-components.mjs';
import {getPool} from '../../../../lib/db.js';
import {assertAdmin} from '../../../../lib/guards.js';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;
const send=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private,no-store'}});
const allowed=new Set(['TIKTOK_TOKOPEDIA','TIKTOK_ID','TOKOPEDIA']);
export async function GET(req){
 const auth=await assertAdmin();if(auth.error)return auth.error;
 const sp=new URL(req.url).searchParams;
 const year=Number(sp.get('year')),month=Number(sp.get('month'));
 const channel=sp.get('channel')||'TIKTOK_TOKOPEDIA';
 const offset=Number(sp.get('offset')||'0');
 if(!Number.isInteger(year)||year<2026||year>2100||!Number.isInteger(month)||month<1||month>12
    ||!allowed.has(channel)||!Number.isInteger(offset)||offset<0||offset>100000)
   return send({error:'Periode, channel, atau halaman tidak valid.'},400);
 const start=year+'-'+String(month).padStart(2,'0')+'-01';
 const next=new Date(Date.UTC(year,month,1));
 const end=next.getUTCFullYear()+'-'+String(next.getUTCMonth()+1).padStart(2,'0')+'-01';
 // One Income Excel row = one financial event. Never group on source_transaction_id
 // alone: it repeats for the original order and later affiliate fee corrections.
 // Refund_info is diagnostic: it has already affected Total Pendapatan and must
 // never be subtracted again in the reconciliation equation.
 const sql=`
 WITH scoped AS MATERIALIZED (
  SELECT v.order_no,v.resolved_channel AS channel_code,v.original_order_date,
    v.record_kind,
    v.period_reporting_status,
    COALESCE(v.gross_amount,0) AS gross,
    COALESCE(v.fee_amount,0) AS fees,
    COALESCE(v.adjustment_amount,0) AS adjustments,
    COALESCE(v.refund_amount,0) AS refund_info,
    COALESCE(v.net_amount,0) AS net,
    CASE WHEN v.record_kind='ORDER_ADJUSTMENT'
       OR (COALESCE(v.gross_amount,0)=0 AND
         (COALESCE(v.fee_amount,0)<>0 OR COALESCE(v.adjustment_amount,0)<>0 OR COALESCE(v.refund_amount,0)<>0))
     THEN 1 ELSE 0 END AS is_correction
  FROM erp.v_tt_tp_income_order_period_classification v
  WHERE v.period_reporting_status IN ('ELIGIBLE_2026','PENDING_MASTER_SYNC')
    AND v.original_order_date >= $1::date AND v.original_order_date < $2::date
    AND ($3::text='TIKTOK_TOKOPEDIA' OR v.resolved_channel=$3)
 ),
 included AS (
  SELECT * FROM scoped WHERE period_reporting_status='ELIGIBLE_2026'
 ),
 by_order AS MATERIALIZED (
  SELECT order_no,channel_code,MIN(original_order_date) AS order_created_date,
    COUNT(*)::int AS transaction_count,SUM(is_correction)::int AS correction_count,
    SUM(gross)::numeric AS gross,SUM(fees)::numeric AS fees,
    SUM(adjustments)::numeric AS adjustments,SUM(refund_info)::numeric AS refund_info,
    SUM(net)::numeric AS net,
    SUM(CASE WHEN is_correction=1 THEN net ELSE 0 END)::numeric AS correction_net,
    SUM(CASE WHEN is_correction=0 THEN net ELSE 0 END)::numeric AS primary_net
  FROM included GROUP BY order_no,channel_code
 )
 SELECT
 (SELECT row_to_json(ic) FROM (
  SELECT COUNT(*) FILTER (WHERE record_kind='ORDER' AND gross<>0)::int AS "paidOrders",
         COUNT(*) FILTER (WHERE record_kind='ORDER_ADJUSTMENT')::int AS "adjustmentEntries",
         COUNT(DISTINCT NULLIF(BTRIM(order_no),'')) FILTER (WHERE record_kind='ORDER_ADJUSTMENT')::int AS "adjustmentOrders"
  FROM included
 ) ic) AS "incomeCounts",
 (SELECT row_to_json(t) FROM (
  SELECT COUNT(*)::int AS order_count,
    COALESCE(SUM(transaction_count),0)::int AS transaction_count,
    COALESCE(SUM(correction_count),0)::int AS correction_count,
    COALESCE(SUM(gross),0)::numeric AS gross,
    COALESCE(SUM(fees),0)::numeric AS fees,
    COALESCE(SUM(adjustments),0)::numeric AS adjustments,
    COALESCE(SUM(refund_info),0)::numeric AS refund_info,
    COALESCE(SUM(net),0)::numeric AS net,
    COALESCE(SUM(correction_net),0)::numeric AS correction_net
  FROM by_order
 ) t) AS totals,
 (SELECT row_to_json(p) FROM (
   SELECT COUNT(*)::int AS rows, COALESCE(SUM(net),0)::numeric AS net
   FROM scoped WHERE period_reporting_status='PENDING_MASTER_SYNC'
 ) p) AS pending,
 (SELECT COALESCE(jsonb_agg(row_to_json(o)),'[]'::jsonb)
  FROM (
   SELECT * FROM by_order
   ORDER BY order_created_date DESC,order_no DESC,channel_code
   LIMIT 25 OFFSET $4
  ) o) AS orders
 `;
 try{
  const masterSql=`
   SELECT COUNT(*)::int AS "masterOrders",
          COUNT(*) FILTER (WHERE LOWER(TRIM(source_status))='selesai')::int AS "masterCompleted",
          COUNT(*) FILTER (WHERE LOWER(TRIM(source_status)) IN ('batal','dibatalkan'))::int AS "masterCanceled"
   FROM erp.marketplace_orders
   WHERE channel_code IN ('TIKTOK_ID','TOKOPEDIA')
     AND source_order_created_at >= $1::timestamp
     AND source_order_created_at < $2::timestamp
     AND ($3::text='TIKTOK_TOKOPEDIA' OR channel_code=$3)
  `;
  const [{rows}, {rows:masterRows}]=await Promise.all([
    getPool().query(sql,[start,end,channel,offset]),
    getPool().query(masterSql,[start,end,channel])
  ]);
  const componentsSql=`
   SELECT c.key,COALESCE(SUM(
     CASE WHEN c.value ~ '^-?[0-9]+([.][0-9]+)?$'
       THEN c.value::numeric ELSE 0 END
   ),0)::numeric AS amount
   FROM erp.v_tt_tp_income_order_period_classification v
   JOIN erp.tt_tp_finance_import_rows r USING(upload_id,sheet_name,excel_row_number)
   CROSS JOIN LATERAL jsonb_each_text(r.raw_cells) c(key,value)
   WHERE v.period_reporting_status='ELIGIBLE_2026'
     AND v.original_order_date >= $1::date AND v.original_order_date < $2::date
     AND ($3::text='TIKTOK_TOKOPEDIA' OR v.resolved_channel=$3)
     AND c.key=ANY($4::text[])
   GROUP BY c.key
  `;
  // Source types are taken verbatim from "Jenis transaksi" in the Income workbook.
  // Count each source Excel row once; COUNT(DISTINCT channel/order) is a separate metric.
  const typesSql=`
   SELECT COALESCE(NULLIF(BTRIM(v.source_transaction_type),''),'Tidak diketahui') AS "transactionType",
          COUNT(*)::int AS "entryCount",
          COUNT(DISTINCT (v.resolved_channel,v.order_no))::int AS "uniqueOrders",
          COALESCE(SUM(v.net_amount),0)::numeric AS "netAmount",
          COALESCE(SUM(v.adjustment_amount),0)::numeric AS "adjustmentAmount"
   FROM erp.v_tt_tp_income_order_period_classification v
   WHERE v.period_reporting_status='ELIGIBLE_2026'
     AND v.original_order_date >= $1::date AND v.original_order_date < $2::date
     AND ($3::text='TIKTOK_TOKOPEDIA' OR v.resolved_channel=$3)
     AND NULLIF(BTRIM(v.order_no),'') IS NOT NULL
   GROUP BY 1 ORDER BY "entryCount" DESC,"transactionType"
  `;
  const sampleSql=`
   WITH sample_master AS MATERIALIZED (
    SELECT o.channel_code,o.order_no,o.source_status
    FROM erp.marketplace_orders o
    JOIN erp.marketplace_order_amounts a
      ON a.channel_code=o.channel_code AND a.order_no=o.order_no
    WHERE o.channel_code IN ('TIKTOK_ID','TOKOPEDIA')
      AND o.source_order_created_at >= $1::timestamp
      AND o.source_order_created_at < $2::timestamp
      AND ($3::text='TIKTOK_TOKOPEDIA' OR o.channel_code=$3)
      AND ${TT_TP_SAMPLE_MASTER_SQL}
   ), sample_income AS (
    SELECT v.resolved_channel AS channel_code,v.order_no,
           COUNT(*)::int AS entry_count,
           COALESCE(SUM(v.gross_amount),0)::numeric AS gross,
           COALESCE(SUM(v.net_amount),0)::numeric AS net,
           COALESCE(SUM(v.refund_amount),0)::numeric AS refund,
           COALESCE(SUM(v.adjustment_amount),0)::numeric AS adjustment,
           COALESCE(SUM(CASE WHEN r.raw_cells->>'Ongkir' ~ '^-?[0-9]+([.][0-9]+)?
  const totals=rows[0]?.totals||{};
  const componentTree=buildTTFinanceComponentTree({gross:totals.gross,fees:totals.fees,
    adjustments:totals.adjustments,net:totals.net,components});
  return send({period:start.slice(0,7),basis:'BULAN_PESANAN_DIBUAT',
   source:'INCOME_TIKTOK_TOKOPEDIA',readyForPosting:false,
   channel,offset,limit:25,
   totals,counts:{...(masterRows[0]||{}),...(rows[0]?.incomeCounts||{}),
     sampleOrders:Number(samples.sampleOrders||0),sampleCompleted:Number(samples.sampleCompleted||0)},
   samples,transactionTypes,
   pending:rows[0]?.pending||null,orders:rows[0]?.orders||[],components,componentTree});
 }catch(e){
  console.error('tt-tp marketplace finance overview',e?.code||e?.message);
  return send({error:'Ringkasan Income TikTok–Tokopedia belum dapat dimuat.'},503);
 }
}

                 THEN (r.raw_cells->>'Ongkir')::numeric ELSE 0 END),0)::numeric AS shipping
    FROM erp.v_tt_tp_income_order_period_classification v
    JOIN erp.tt_tp_finance_import_rows r USING(upload_id,sheet_name,excel_row_number)
    JOIN sample_master m ON m.channel_code=v.resolved_channel AND m.order_no=v.order_no
    WHERE v.period_reporting_status='ELIGIBLE_2026'
      AND v.original_order_date >= $1::date AND v.original_order_date < $2::date
    GROUP BY v.resolved_channel,v.order_no
   )
   SELECT COUNT(*)::int AS "sampleOrders",
          COUNT(*) FILTER (WHERE LOWER(BTRIM(m.source_status))='selesai')::int AS "sampleCompleted",
          COUNT(*) FILTER (WHERE i.entry_count IS NOT NULL)::int AS "sampleWithIncome",
          COUNT(*) FILTER (WHERE i.entry_count IS NULL)::int AS "sampleWithoutIncome",
          COUNT(*) FILTER (WHERE i.entry_count IS NOT NULL AND i.gross=0 AND i.net=i.shipping
             AND i.refund=0 AND i.adjustment=0 AND i.shipping<0)::int AS "verifiedShippingOnly",
          COUNT(*) FILTER (WHERE i.entry_count IS NOT NULL AND NOT (i.gross=0 AND i.net=i.shipping
             AND i.refund=0 AND i.adjustment=0 AND i.shipping<0))::int AS "otherFinancePattern",
          COALESCE(SUM(i.shipping),0)::numeric AS "sampleShipping",
          COALESCE(SUM(i.net),0)::numeric AS "sampleNet"
   FROM sample_master m LEFT JOIN sample_income i ON i.channel_code=m.channel_code AND i.order_no=m.order_no
  `;
  const [componentResult,typesResult,sampleResult]=await Promise.all([
    getPool().query(componentsSql,[start,end,channel,TT_FINANCE_COMPONENT_KEYS]),
    getPool().query(typesSql,[start,end,channel]),
    getPool().query(sampleSql,[start,end,channel])
  ]);
  const componentRows=componentResult.rows;
  const transactionTypes=typesResult.rows;
  const samples=sampleResult.rows[0]||{};
  const components=Object.fromEntries(componentRows.map(r=>[r.key,Number(r.amount)]));
  const totals=rows[0]?.totals||{};
  const componentTree=buildTTFinanceComponentTree({gross:totals.gross,fees:totals.fees,
    adjustments:totals.adjustments,net:totals.net,components});
  return send({period:start.slice(0,7),basis:'BULAN_PESANAN_DIBUAT',
   source:'INCOME_TIKTOK_TOKOPEDIA',readyForPosting:false,
   channel,offset,limit:25,
   totals,counts:{...(masterRows[0]||{}),...(rows[0]?.incomeCounts||{})},
   pending:rows[0]?.pending||null,orders:rows[0]?.orders||[],components,componentTree});
 }catch(e){
  console.error('tt-tp marketplace finance overview',e?.code||e?.message);
  return send({error:'Ringkasan Income TikTok–Tokopedia belum dapat dimuat.'},503);
 }
}
