import {getPool} from '../../../../lib/db.js';
import {assertAdmin} from '../../../../lib/guards.js';
import {TT_TP_SAMPLE_MASTER_SQL} from '../../../../lib/tt-tp-finance-samples.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;
const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private,no-store'}});
export async function GET(req){
 const auth=await assertAdmin();if(auth.error)return auth.error;
 const p=new URL(req.url).searchParams;
 const year=Number(p.get('year')),month=Number(p.get('month')),offset=Number(p.get('offset')||0);
 const channel=p.get('channel')||'TIKTOK_TOKOPEDIA',mode=p.get('mode')||'master';
 const status=p.get('status')||'',search=(p.get('order')||'').trim();
 if(!Number.isInteger(year)||year<2026||year>2100||!Number.isInteger(month)||month<1||month>12||
  !['TIKTOK_TOKOPEDIA','TIKTOK_ID','TOKOPEDIA'].includes(channel)||
  !['master','canceled','sample','adjustment'].includes(mode)||!Number.isInteger(offset)||offset<0||offset>100000||
  !/^\d{0,22}$/.test(search)||status.length>120)return reply({error:'Filter tidak valid.'},400);
 const start=year+'-'+String(month).padStart(2,'0')+'-01';
 const next=new Date(Date.UTC(year,month,1));
 const end=next.getUTCFullYear()+'-'+String(next.getUTCMonth()+1).padStart(2,'0')+'-01';
 // Preserve the exact overview predicates. Adjustment totals include only official adjustment rows.
 const sql=`
 WITH master AS MATERIALIZED (
 SELECT o.channel_code,o.order_no,o.source_order_created_at::date AS order_created_date,
  COALESCE(NULLIF(BTRIM(o.source_status),''),'Status tidak diketahui') AS source_status,
  (${TT_TP_SAMPLE_MASTER_SQL}) AS is_sample
 FROM erp.marketplace_orders o LEFT JOIN erp.marketplace_order_amounts a USING(channel_code,order_no)
 WHERE o.channel_code IN ('TIKTOK_ID','TOKOPEDIA')
 AND o.source_order_created_at >= $1::timestamp AND o.source_order_created_at < $2::timestamp
 AND ($3::text='TIKTOK_TOKOPEDIA' OR o.channel_code=$3)
 ), income AS MATERIALIZED (
 SELECT v.resolved_channel AS channel_code,v.order_no,MIN(v.original_order_date) AS order_created_date,
  COUNT(*)::int AS income_rows,
  STRING_AGG(DISTINCT COALESCE(NULLIF(BTRIM(v.source_transaction_type),''),'Tidak diketahui'),', ' ORDER BY COALESCE(NULLIF(BTRIM(v.source_transaction_type),''),'Tidak diketahui')) AS transaction_types,
  COALESCE(SUM(v.gross_amount),0)::numeric AS gross,
  COALESCE(SUM(v.net_amount),0)::numeric AS net,
  SUM(CASE WHEN r.raw_cells->>'Ongkir' ~ '^-?[0-9]+([.][0-9]+)?$' THEN (r.raw_cells->>'Ongkir')::numeric ELSE 0 END)::numeric AS shipping,
  COALESCE(SUM(v.refund_amount),0)::numeric AS refund,
  COALESCE(SUM(v.adjustment_amount),0)::numeric AS adjustment
 FROM erp.v_tt_tp_income_order_period_classification v
 LEFT JOIN erp.tt_tp_finance_import_rows r USING(upload_id,sheet_name,excel_row_number)
 WHERE v.period_reporting_status='ELIGIBLE_2026'
 AND v.original_order_date >= $1::date AND v.original_order_date < $2::date
 AND ($3::text='TIKTOK_TOKOPEDIA' OR v.resolved_channel=$3)
 AND NULLIF(BTRIM(v.order_no),'') IS NOT NULL
 AND ($4::text<>'adjustment' OR v.record_kind='ORDER_ADJUSTMENT')
 GROUP BY 1,2
 ), base AS MATERIALIZED (
 SELECT m.channel_code,m.order_no,m.order_created_date,m.source_status,
  m.is_sample,COALESCE(i.income_rows,0) AS income_rows,i.transaction_types,i.gross,i.net,i.shipping,
  CASE WHEN i.income_rows IS NULL THEN 'Belum ada Income'
       WHEN m.is_sample AND i.gross=0 AND i.net=i.shipping AND i.refund=0 AND i.adjustment=0 AND i.shipping<0 THEN 'Hanya ongkir'
       WHEN m.is_sample THEN 'Pola biaya lain' ELSE 'Ada Income' END AS finance_status
 FROM master m LEFT JOIN income i USING(channel_code,order_no)
 WHERE $4::text<>'adjustment' AND ($4::text<>'canceled' OR LOWER(m.source_status) IN ('batal','dibatalkan'))
 AND ($4::text<>'sample' OR m.is_sample)
 UNION ALL
 SELECT i.channel_code,i.order_no,i.order_created_date,
  COALESCE(NULLIF(BTRIM(o.source_status),''),'Belum cocok Master'),false,i.income_rows,i.transaction_types,i.gross,i.net,i.shipping,'Penyesuaian'
 FROM income i LEFT JOIN erp.marketplace_orders o USING(channel_code,order_no)
 WHERE $4::text='adjustment'
 ), filtered AS MATERIALIZED (
 SELECT * FROM base WHERE ($5::text='' OR source_status=$5) AND ($6::text='' OR order_no LIKE $6||'%')
 )
 SELECT (SELECT COUNT(*)::int FROM filtered) AS total,
 (SELECT COALESCE(jsonb_agg(row_to_json(s)),'[]'::jsonb) FROM (
 SELECT source_status,COUNT(*)::int AS orders,COALESCE(SUM(income_rows),0)::int AS income_rows,SUM(net) AS net
 FROM base GROUP BY 1 ORDER BY orders DESC,source_status
 ) s) AS statuses,
 (SELECT COALESCE(jsonb_agg(row_to_json(t)),'[]'::jsonb) FROM (
 SELECT * FROM filtered ORDER BY order_created_date DESC,order_no DESC,channel_code LIMIT 25 OFFSET $7
 ) t) AS orders`;
 try{
  const {rows}=await getPool().query(sql,[start,end,channel,mode,status,search,offset]);
  return reply({...rows[0],limit:25,offset});
 }catch(e){
  console.error('TTTP order breakdown',e?.code||e?.message);
  return reply({error:'Rincian pesanan belum dapat dimuat.'},503);
 }
}
