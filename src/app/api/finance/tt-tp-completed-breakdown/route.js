import {getPool} from '../../../../lib/db.js';
import {assertAdmin} from '../../../../lib/guards.js';
import {TT_TP_SAMPLE_MASTER_SQL} from '../../../../lib/tt-tp-finance-samples.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private,no-store'}});
const KEYS=['NORMAL','SAMPLE','CORRECTION','ADJUSTMENT','RETURN_REFUND','REVIEW'];
export async function GET(req){
 const auth=await assertAdmin();if(auth.error)return auth.error;
 const p=new URL(req.url).searchParams;
 const year=Number(p.get('year')),month=Number(p.get('month')),offset=Number(p.get('offset')||0);
 const channel=p.get('channel')||'TIKTOK_TOKOPEDIA',category=p.get('category')||'ALL';
 const kind=p.get('kind')||'summary',prefix=(p.get('order')||'').trim();
 if(!Number.isInteger(year)||year<2026||year>2100||!Number.isInteger(month)||month<1||month>12
   ||!['TIKTOK_TOKOPEDIA','TIKTOK_ID','TOKOPEDIA'].includes(channel)
   ||!['ALL',...KEYS].includes(category)||!['summary','list'].includes(kind)
   ||!Number.isInteger(offset)||offset<0||offset>100000||!/^\d{0,22}$/.test(prefix))
  return reply({error:'Filter tidak valid.'},400);
 const start=year+'-'+String(month).padStart(2,'0')+'-01';
 const next=new Date(Date.UTC(year,month,1));
 const end=next.getUTCFullYear()+'-'+String(next.getUTCMonth()+1).padStart(2,'0')+'-01';
 // Disjoint order categories, never raw Income row counts. Master status Selesai only.
 // A return request without refund/returned quantity is not proven successful.
 const cte=`
 WITH completed AS MATERIALIZED (
 SELECT o.channel_code,o.order_no,o.source_order_created_at::date AS order_created_date,
 o.source_status,o.cancellation_return_type,
 ( ${TT_TP_SAMPLE_MASTER_SQL} ) AS is_sample,
 (COALESCE(o.cancellation_return_type,'') ~* '(return|refund)') AS has_return_request
 FROM erp.marketplace_orders o
 LEFT JOIN erp.marketplace_order_amounts a USING(channel_code,order_no)
 WHERE o.channel_code IN ('TIKTOK_ID','TOKOPEDIA')
  AND o.source_order_created_at >= $1::timestamp AND o.source_order_created_at < $2::timestamp
  AND LOWER(BTRIM(o.source_status))='selesai'
  AND ($3::text='TIKTOK_TOKOPEDIA' OR o.channel_code=$3)
 ), finance AS MATERIALIZED (
 SELECT v.resolved_channel AS channel_code,v.order_no,
 COUNT(*)::int AS income_rows,
 COUNT(*) FILTER(WHERE v.record_kind='ORDER' AND v.source_transaction_type='Pesanan')::int AS pesanan_rows,
 COUNT(*) FILTER(WHERE v.record_kind='ORDER_ADJUSTMENT')::int AS adjustment_rows,
 COUNT(*) FILTER(WHERE v.record_kind='ORDER' AND COALESCE(v.gross_amount,0)>0)::int AS revenue_rows,
 COUNT(*) FILTER(WHERE COALESCE(v.refund_amount,0)<>0)::int AS refund_rows,
 COALESCE(SUM(v.gross_amount),0)::numeric AS gross,
 COALESCE(SUM(v.fee_amount),0)::numeric AS fees,
 COALESCE(SUM(v.adjustment_amount),0)::numeric AS adjustments,
 COALESCE(SUM(v.net_amount),0)::numeric AS net,
 STRING_AGG(DISTINCT v.source_transaction_type,', ' ORDER BY v.source_transaction_type) AS transaction_types
 FROM erp.v_tt_tp_income_order_period_classification v
 JOIN completed m ON m.channel_code=v.resolved_channel AND m.order_no=v.order_no
 WHERE v.period_reporting_status='ELIGIBLE_2026'
  AND v.original_order_date >= $1::date AND v.original_order_date < $2::date
 GROUP BY 1,2
 ), returned AS MATERIALIZED (
 SELECT i.channel_code,i.order_no,
 SUM(GREATEST(COALESCE(i.returned_quantity,0),0))::int AS returned_qty
 FROM erp.marketplace_order_items i JOIN completed c USING(channel_code,order_no)
 WHERE COALESCE(i.returned_quantity,0)>0 GROUP BY 1,2
 ), signals AS MATERIALIZED (
 SELECT c.*,COALESCE(f.income_rows,0) AS income_rows,
 COALESCE(f.pesanan_rows,0) AS pesanan_rows,
 COALESCE(f.adjustment_rows,0) AS adjustment_rows,
 COALESCE(f.revenue_rows,0) AS revenue_rows,
 COALESCE(f.refund_rows,0) AS refund_rows,
 COALESCE(r.returned_qty,0) AS returned_qty,
 COALESCE(f.gross,0) AS gross,COALESCE(f.fees,0) AS fees,
 COALESCE(f.adjustments,0) AS adjustments,COALESCE(f.net,0) AS net,
 COALESCE(f.transaction_types,'') AS transaction_types,
 (COALESCE(f.refund_rows,0)>0 OR COALESCE(r.returned_qty,0)>0) AS confirmed_return,
 (COALESCE(f.pesanan_rows,0)>1) AS has_pesanan_corrections,
 (COALESCE(f.adjustment_rows,0)>0) AS has_adjustment
 FROM completed c LEFT JOIN finance f USING(channel_code,order_no)
 LEFT JOIN returned r USING(channel_code,order_no)
 ), classified AS MATERIALIZED (
 SELECT s.*,CASE
 WHEN income_rows=0 THEN 'REVIEW'
 WHEN confirmed_return THEN 'RETURN_REFUND'
 WHEN is_sample THEN 'SAMPLE'
 WHEN has_return_request THEN 'REVIEW'
 WHEN has_adjustment THEN 'ADJUSTMENT'
 WHEN has_pesanan_corrections THEN 'CORRECTION'
 WHEN revenue_rows>0 AND income_rows=1 THEN 'NORMAL'
 ELSE 'REVIEW' END AS category
 FROM signals s
 )`;
 try {
  if(kind==='summary'){
   const sql=cte+`
    SELECT category,COUNT(*)::int AS orders,
    COUNT(*) FILTER(WHERE has_pesanan_corrections)::int AS "withCorrections",
    COUNT(*) FILTER(WHERE has_adjustment)::int AS "withAdjustments",
    COUNT(*) FILTER(WHERE confirmed_return)::int AS "withConfirmedReturn",
    COALESCE(SUM(income_rows),0)::int AS "incomeRows",
    COALESCE(SUM(net),0)::numeric AS "netAmount"
    FROM classified GROUP BY category`;
   const {rows}=await getPool().query(sql,[start,end,channel]);
   const categories=Object.fromEntries(KEYS.map(k=>[k,{orders:0,withCorrections:0,withAdjustments:0,
     withConfirmedReturn:0,incomeRows:0,netAmount:0}]));
   for(const r of rows)categories[r.category]={
     orders:Number(r.orders||0),withCorrections:Number(r.withCorrections||0),
     withAdjustments:Number(r.withAdjustments||0),withConfirmedReturn:Number(r.withConfirmedReturn||0),
     incomeRows:Number(r.incomeRows||0),netAmount:Number(r.netAmount||0)};
   const totalCompleted=KEYS.reduce((n,k)=>n+categories[k].orders,0);
   return reply({period:start.slice(0,7),channel,basis:'BULAN_PESANAN_DIBUAT',totalCompleted,categories,
    signals:{withCorrections:KEYS.reduce((n,k)=>n+categories[k].withCorrections,0),
     withAdjustments:KEYS.reduce((n,k)=>n+categories[k].withAdjustments,0),
     withConfirmedReturn:KEYS.reduce((n,k)=>n+categories[k].withConfirmedReturn,0)},
    source:'MASTER_PESANAN_DAN_INCOME_TT_TP'});
  }
  const sql=cte+`
   , filtered AS MATERIALIZED (
    SELECT * FROM classified
    WHERE ($4::text='ALL' OR category=$4::text)
    AND ($5::text='' OR order_no LIKE $5::text||'%')
   )
   SELECT (SELECT COUNT(*)::int FROM filtered) AS total,
   (SELECT COALESCE(jsonb_agg(row_to_json(t)),'[]'::jsonb) FROM
    (SELECT channel_code,order_no,order_created_date,category,source_status,
     cancellation_return_type,is_sample,has_return_request,confirmed_return,
     returned_qty,income_rows,pesanan_rows,adjustment_rows,
     has_pesanan_corrections,has_adjustment,gross,fees,adjustments,net,transaction_types
     FROM filtered ORDER BY order_created_date DESC,order_no DESC,channel_code LIMIT 25 OFFSET $6) t) AS orders`;
  const {rows}=await getPool().query(sql,[start,end,channel,category,prefix,offset]);
  return reply({period:start.slice(0,7),channel,category,total:Number(rows[0]?.total||0),
   orders:rows[0]?.orders||[],limit:25,offset,source:'MASTER_PESANAN_DAN_INCOME_TT_TP'});
 }catch(e){
  console.error('TTTP completed classification',e?.code||e?.message);
  return reply({error:'Rincian kategori pesanan selesai belum dapat dimuat.'},503);
 }
}
