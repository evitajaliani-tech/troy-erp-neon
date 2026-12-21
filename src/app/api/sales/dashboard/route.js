import {getPool} from '../../../../lib/db.js';
import {getAuthorizedAccount} from '../../../../lib/guards.js';
import {permittedChannels} from '../../../../lib/account-authorization.mjs';
import {incomePeriod,TT_INCOME_PERIOD_SQL} from '../../../../lib/tt-tp-income-period.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;
const send=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
const sql=`
WITH domestic AS MATERIALIZED (
 SELECT d.channel_code,d.order_no,d.created_at,d.total_units::bigint units,d.dashboard_status status,
 COALESCE(d.has_return_application,false) has_case,COALESCE(d.has_pending_case,false) pending,
 COALESCE(d.success_return_units,0)::bigint returned,COALESCE(d.case_outcome,'') outcome,
 COALESCE(s.order_type,m.order_type,'') order_type,
 COALESCE(s.cancellation_reason,m.cancellation_reason,'') cancel_reason,
 COALESCE(m.cancellation_return_type,'') cancel_type
 FROM erp.v_marketplace_dashboard_classified_v2 d
 LEFT JOIN erp.shopee_id_orders s ON d.channel_code='SHOPEE_ID' AND s.order_no=d.order_no
 LEFT JOIN erp.marketplace_orders m ON d.channel_code IN ('TIKTOK_ID','TOKOPEDIA') AND m.channel_code=d.channel_code AND m.order_no=d.order_no
 WHERE d.channel_code IN ('SHOPEE_ID','TIKTOK_ID','TOKOPEDIA') AND d.channel_code=ANY($5::text[]) AND d.created_at >= $1::timestamp AND d.created_at < $2::timestamp
), export_orders AS MATERIALIZED (
 SELECT channel_code,order_no,source_order_created_at created_at, source_status,COALESCE(order_type,'') order_type,COALESCE(cancellation_reason,'') cancel_reason,COALESCE(cancellation_return_type,'') cancel_type
 FROM erp.marketplace_orders WHERE channel_code IN ('SHOPEE_MY','SHOPEE_SG') AND channel_code=ANY($5::text[]) AND source_status<>'SOURCE_MISSING' AND source_order_created_at >= $1::timestamp AND source_order_created_at < $2::timestamp
), export_items AS MATERIALIZED (
 SELECT i.channel_code,i.order_no,i.quantity,i.returned_quantity,i.return_status,i.raw_details FROM erp.shopee_my_order_items i JOIN export_orders o USING(channel_code,order_no)
 UNION ALL SELECT i.channel_code,i.order_no,i.quantity,i.returned_quantity,i.return_status,i.raw_details FROM erp.shopee_sg_order_items i JOIN export_orders o USING(channel_code,order_no)
), export_totals AS (
 SELECT channel_code,order_no,SUM(quantity)::bigint units,SUM(COALESCE(returned_quantity,0))::bigint returned,
 bool_or(lower(coalesce(return_status,'')) LIKE '%approved%') approved,
 bool_or(lower(coalesce(return_status,'')) ~ 'process|pending|review') pending,
 bool_or(lower(coalesce(return_status,'')) ~ 'approved|process|pending|review|refund|return|reject') has_case
 FROM export_items GROUP BY 1,2
), id_income AS (
 SELECT 'SHOPEE_ID'::text channel_code,r.order_no, true paid,
 bool_or(COALESCE(NULLIF(r.fields->>'buyerRefund','')::numeric,0)<>0 OR COALESCE(NULLIF(r.fields->>'compensation','')::numeric,0)<>0) issue
 FROM erp.shopee_id_income_import_rows r JOIN erp.shopee_id_income_uploads u ON u.upload_id=r.upload_id AND u.validation_status='VALIDATED'
 WHERE r.record_type='ORDER' AND r.order_created_date >= $1::date AND r.order_created_date < $2::date GROUP BY r.order_no
), tt_income AS (
 SELECT resolved_channel channel_code,order_no,bool_or(record_kind='ORDER') paid,
 bool_or(COALESCE(refund_amount,0)<>0 OR (record_kind='ORDER_ADJUSTMENT' AND lower(coalesce(source_transaction_type,'')) ~ 'penggantian|kompensasi|refund|potongan dana')) issue
 FROM ${TT_INCOME_PERIOD_SQL} v WHERE v.is_eligible AND v.original_order_date >= $1::date AND v.original_order_date < $2::date GROUP BY 1,2
), export_income AS (
 SELECT e.channel_code,e.order_no,true paid,bool_or(COALESCE(e.refund_adjustment_amount,0)<>0) issue
 FROM erp.marketplace_settlement_entries e JOIN export_orders o USING(channel_code,order_no) GROUP BY 1,2
), payouts AS MATERIALIZED (SELECT * FROM id_income UNION ALL SELECT * FROM tt_income UNION ALL SELECT * FROM export_income),
base AS (
 SELECT * FROM domestic UNION ALL
 SELECT o.channel_code,o.order_no,o.created_at,t.units,
 CASE WHEN o.source_status='Cancelled' THEN 'BATAL'
 WHEN t.returned>0 OR t.approved THEN 'RETURN_REFUND'
 WHEN o.source_status='Completed' AND p.paid THEN 'SELESAI'
 WHEN o.source_status LIKE 'Order Received%' OR o.source_status='Completed' THEN 'PESANAN_DITERIMA'
 WHEN o.source_status ILIKE '%unpaid%' THEN 'BELUM_BAYAR'
 WHEN o.source_status ILIKE '%ship%' AND o.source_status NOT ILIKE '%shipping%' THEN 'PERLU_DIKIRIM'
 ELSE 'SEDANG_DIKIRIM' END status,
 t.has_case OR t.returned>0,t.pending,t.returned,CASE WHEN t.approved OR t.returned>0 THEN 'BERHASIL' WHEN t.pending THEN 'DALAM_PROSES' ELSE '' END,
 o.order_type,o.cancel_reason,o.cancel_type
 FROM export_orders o JOIN export_totals t USING(channel_code,order_no) LEFT JOIN payouts p USING(channel_code,order_no)
), classified AS MATERIALIZED (
 SELECT b.*,to_char(date_trunc('month',b.created_at),'YYYY-MM') period,
 (b.status='SELESAI' AND COALESCE(p.paid,false) AND NOT COALESCE(p.issue,false)
 AND NOT b.has_case AND NOT b.pending AND b.returned=0 AND b.outcome NOT IN ('BERHASIL','DALAM_PROSES','PERLU_VERIFIKASI')
 AND b.cancel_reason='' AND b.cancel_type='' AND lower(b.order_type) !~ 'sample|sampel') normal,
 COALESCE(p.paid,false) paid
 FROM base b LEFT JOIN payouts p USING(channel_code,order_no)
), summary AS (
 SELECT period,channel_code,status,COUNT(*)::int orders,SUM(units)::bigint units,
 COUNT(*) FILTER(WHERE normal)::int normal_orders,COALESCE(SUM(units) FILTER(WHERE normal),0)::bigint normal_units,
 COUNT(*) FILTER(WHERE status='SELESAI' AND NOT paid)::int completed_unpaid,
 COUNT(*) FILTER(WHERE returned>0 AND status<>'BATAL' AND returned>=units AND units>0)::int return_full,
 COUNT(*) FILTER(WHERE returned>0 AND status<>'BATAL' AND returned<units)::int return_partial,
 COUNT(*) FILTER(WHERE pending)::int pending,
 COUNT(*) FILTER(WHERE has_case OR pending OR status='RETURN_REFUND')::int requests,
 COALESCE(SUM(returned) FILTER(WHERE status<>'BATAL' AND outcome='BERHASIL'),0)::bigint returned_units
 FROM classified GROUP BY 1,2,3
), recent AS MATERIALIZED (SELECT * FROM classified WHERE created_at >= $3::timestamp),
raw_items AS (
 SELECT o.period,o.channel_code,o.order_no,o.status,o.normal,o.outcome, i.reference_sku sku,i.product_name,
 COALESCE(i.normalized_size,i.variation_raw) size_raw,i.quantity qty,COALESCE(i.returned_quantity,0) returned,NULL::text platform_sku
 FROM recent o JOIN erp.shopee_id_order_items i ON o.channel_code='SHOPEE_ID' AND i.order_no=o.order_no
 UNION ALL
 SELECT o.period,o.channel_code,o.order_no,o.status,o.normal,o.outcome,i.seller_sku,i.product_name,COALESCE(i.normalized_size,i.variation_raw),i.quantity,COALESCE(i.returned_quantity,0),i.platform_sku_id
 FROM recent o JOIN erp.marketplace_order_items i USING(channel_code,order_no) WHERE o.channel_code IN ('TIKTOK_ID','TOKOPEDIA')
 UNION ALL
 SELECT o.period,o.channel_code,o.order_no,o.status,o.normal,o.outcome,i.raw_details->>'SKU Reference No.',i.raw_details->>'Product Name',i.raw_details->>'Variation Name',i.quantity,COALESCE(i.returned_quantity,0),NULL::text
 FROM recent o JOIN export_items i USING(channel_code,order_no)
), item_by_sku AS (
 SELECT period,channel_code,order_no,status,normal,outcome,
 NULLIF(UPPER(regexp_replace(btrim(coalesce(sku,'')),'[[:space:]]+',' ','g')),'') sku,
 MAX(product_name) name,CASE WHEN upper(btrim(coalesce(size_raw,'')))='3L' THEN 'XXXL' WHEN upper(btrim(coalesce(size_raw,''))) IN ('S','M','L','XL','XXL','XXXL') THEN upper(btrim(size_raw)) ELSE NULLIF(upper(btrim(size_raw)),'') END size,
 platform_sku,SUM(qty)::bigint qty,SUM(returned)::bigint returned
 FROM raw_items GROUP BY period,channel_code,order_no,status,normal,outcome,7,9,platform_sku
), item_resolved AS (
 SELECT a.*,CASE WHEN a.status='BATAL' OR a.outcome<>'BERHASIL' THEN 0
 WHEN a.channel_code IN ('TIKTOK_ID','TOKOPEDIA') AND r.report_rows>0 THEN LEAST(a.qty,COALESCE(r.success_qty,0))
 ELSE LEAST(a.qty,a.returned) END returned_verified
 FROM item_by_sku a LEFT JOIN erp.v_tt_tp_return_case_sku r ON a.channel_code IN ('TIKTOK_ID','TOKOPEDIA') AND a.order_no=r.order_no AND a.platform_sku=r.sku_id
), products AS (
 SELECT sku,MAX(name) name,COALESCE(size,'Tidak tercatat') size,
 CASE WHEN sku IS NULL THEN channel_code ELSE '' END unknown_channel,
 CASE WHEN sku IS NULL THEN COALESCE(name,'Tidak tercatat') ELSE '' END unknown_name,
 SUM(qty) FILTER(WHERE period=to_char($4::date,'YYYY-MM')) ordered_units,
 SUM(qty) FILTER(WHERE period=to_char($4::date,'YYYY-MM') AND normal) normal_units,
 SUM(qty) FILTER(WHERE period=to_char($4::date,'YYYY-MM') AND status='BATAL') cancelled_units,
 SUM(returned_verified) FILTER(WHERE period=to_char($4::date,'YYYY-MM')) returned_units,
 SUM(qty) FILTER(WHERE period=to_char($3::date,'YYYY-MM') AND normal) prior_units
 FROM item_resolved GROUP BY sku,size,4,5
)
SELECT (SELECT coalesce(jsonb_agg(to_jsonb(summary)),'[]'::jsonb) FROM summary) summary,
 (SELECT coalesce(jsonb_agg(to_jsonb(products)),'[]'::jsonb) FROM products WHERE ordered_units IS NOT NULL OR prior_units IS NOT NULL) products`;
export async function GET(req){
 const admin=await getAuthorizedAccount();if(admin.error)return admin.error;
 const channels=permittedChannels(admin,'sales_dashboard');if(!channels.length)return send({error:'Akun tidak memiliki akses untuk Dashboard Sales.'},403);
 const sp=new URL(req.url).searchParams,year=Number(sp.get('year')),month=Number(sp.get('month'));
 const p=incomePeriod(year,month);if(!p)return send({error:'Periode tidak valid.'},400);
 const first=new Date(Date.UTC(year,month-6,1)).toISOString().slice(0,10),prior=new Date(Date.UTC(year,month-2,1)).toISOString().slice(0,10);
 const start=first<'2026-01-01'?'2026-01-01':first;
 try{
  const result=await getPool().query(sql,[start,p.end,prior,p.start,channels]);
  return send({period:p.start.slice(0,7),summary:result.rows[0]?.summary||[],products:result.rows[0]?.products||[]});
 }catch(error){console.error('SALES_DASHBOARD',error?.code||'',error?.message||'');return send({error:'Dashboard Sales belum dapat dimuat. Silakan muat ulang.'},503)}
}
