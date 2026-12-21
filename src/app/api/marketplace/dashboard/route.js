import {getPool} from '../../../../lib/db.js';
import {getAuthorizedAccount} from '../../../../lib/guards.js';
import {permittedChannels} from '../../../../lib/account-authorization.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;
const send=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
const foreignSql=`
 WITH items AS (
 SELECT channel_code,order_no,quantity,returned_quantity,return_status,raw_details FROM erp.shopee_my_order_items
 UNION ALL SELECT channel_code,order_no,quantity,returned_quantity,return_status,raw_details FROM erp.shopee_sg_order_items
 ), totals AS (
 SELECT channel_code,order_no,SUM(quantity) units,SUM(returned_quantity) returned,
 SUM(COALESCE(NULLIF(raw_details->>'Product Subtotal','')::numeric,0)) product_value,
 bool_or(lower(coalesce(return_status,'')) LIKE '%approved%') approved,
 bool_or(lower(coalesce(return_status,'')) ~ 'process|pending') pending
 FROM items GROUP BY 1,2
 ), classified AS (
 SELECT o.channel_code,o.source_order_created_at created_at,t.units,t.returned,t.product_value,t.approved,t.pending,
 CASE WHEN o.source_status='Cancelled' THEN 'BATAL'
 WHEN t.returned>0 OR t.approved THEN 'RETURN_REFUND'
 WHEN o.source_status='Completed' AND EXISTS(SELECT 1 FROM erp.marketplace_settlement_entries e WHERE e.channel_code=o.channel_code AND e.order_no=o.order_no) THEN 'SELESAI'
 WHEN o.source_status LIKE 'Order Received%' OR o.source_status='Completed' THEN 'PESANAN_DITERIMA'
 WHEN o.source_status ILIKE '%unpaid%' THEN 'BELUM_BAYAR'
 WHEN o.source_status ILIKE '%ship%' AND o.source_status NOT ILIKE '%shipping%' THEN 'PERLU_DIKIRIM'
 ELSE 'SEDANG_DIKIRIM' END dashboard_status
 FROM erp.marketplace_orders o JOIN totals t USING(channel_code,order_no)
 WHERE o.channel_code IN ('SHOPEE_MY','SHOPEE_SG') AND o.channel_code=ANY($3::text[]) AND o.source_status<>'SOURCE_MISSING'
 AND o.source_order_created_at >= $1::timestamp AND o.source_order_created_at < $2::timestamp
 )
 SELECT to_char(date_trunc('month',created_at),'YYYY-MM') period,channel_code,dashboard_status,
 NULL::text case_outcome,COUNT(*)::int orders,SUM(units) units,
 SUM(CASE WHEN dashboard_status<>'BATAL' THEN returned ELSE 0 END) returned_units,
 SUM(product_value) product_value,SUM(CASE WHEN dashboard_status='SELESAI' THEN product_value ELSE 0 END) completed_value,
 COUNT(*) FILTER(WHERE approved OR pending OR (dashboard_status='RETURN_REFUND'))::int requests,
 COUNT(*) FILTER(WHERE dashboard_status='RETURN_REFUND' AND returned=units AND units>0)::int return_full,
 COUNT(*) FILTER(WHERE dashboard_status='RETURN_REFUND' AND returned>0 AND returned<units)::int return_partial,
 COUNT(*) FILTER(WHERE pending)::int pending_orders
 FROM classified GROUP BY 1,2,3,4`;
export async function GET(request){
 const admin=await getAuthorizedAccount();if(admin.error)return admin.error;
 const p=new URL(request.url).searchParams;
 const channels=permittedChannels(admin,p.get('view')==='home'?'dashboard':'orders_dashboard');
 if(!channels.length)return send({error:'Akun tidak memiliki akses untuk dashboard ini.'},403);
 const parts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit'}).formatToParts(new Date());
 const currentYear=Number(parts.find(x=>x.type==='year').value),currentMonth=Number(parts.find(x=>x.type==='month').value);
 const year=Number(p.get('year')||currentYear),month=Number(p.get('month')||currentMonth);
 if(!Number.isInteger(year)||year<2025||year>2100||!Number.isInteger(month)||month<1||month>12)return send({error:'Bulan/Tahun tidak valid.'},400);
 const start=new Date(Date.UTC(year,month-6,1)).toISOString().slice(0,10);
 const end=new Date(Date.UTC(year,month,1)).toISOString().slice(0,10);
 const sql="SELECT TO_CHAR(DATE_TRUNC('month',created_at),'YYYY-MM') AS period,channel_code, dashboard_status, case_outcome, "+
 "COUNT(*)::int AS orders, COALESCE(SUM(total_units),0)::bigint AS units,COALESCE(SUM(success_return_units),0)::bigint AS returned_units,"+
 "COALESCE(SUM(product_value),0)::numeric(20,2) AS product_value,"+
 "COALESCE(SUM(product_value) FILTER(WHERE dashboard_status='SELESAI'),0)::numeric(20,2) AS completed_value,"+
 "COUNT(*) FILTER(WHERE has_return_application)::int AS requests, "+
 "COUNT(*) FILTER(WHERE success_return_units=total_units AND total_units>0)::int AS return_full, "+
 "COUNT(*) FILTER(WHERE success_return_units>0 AND success_return_units<total_units)::int AS return_partial, "+
 "COUNT(*) FILTER(WHERE has_pending_case)::int AS pending_orders "+
 "FROM erp.v_marketplace_dashboard_classified_v2 WHERE channel_code IN ('SHOPEE_ID','TIKTOK_ID','TOKOPEDIA') AND channel_code=ANY($3::text[]) AND created_at >= $1::timestamp AND created_at < $2::timestamp "+
 "GROUP BY 1,2,3,4 ORDER BY 1,2,3,4";
 try{
  const db=getPool();
  const result=await db.query(sql,[start,end,channels]);
  const foreign=await db.query(foreignSql,[start,end,channels]);
  return send({year,month,rows:[...result.rows,...foreign.rows],metadata:{
   channels,
   currency:'IDR',periodBasis:'ORDER_CREATED_AT',ordersBasis:'UNIQUE_CHANNEL_ORDER_ID',
   outcomesBasis:'TT_TP_RETURN_REPORT_WITH_MASTER_FALLBACK_AND_SHOPEE_CASE_STATUS',
   hasSettlementData:false,
   note:'Berhasil adalah klasifikasi master/case, bukan verifikasi pencairan refund.'
  }});
 }catch(error){console.error('MP_DASHBOARD_V2',error?.code||'',error?.message||'');return send({error:'Gagal memuat dashboard gabungan dari Neon.'},500)}
}
