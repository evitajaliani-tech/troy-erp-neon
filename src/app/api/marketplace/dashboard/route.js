import {getPool} from '../../../../lib/db.js';
import {readMonthlyDashboard} from '../../../../lib/marketplace-summary.mjs';
import {assertAdmin} from '../../../../lib/guards.js';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;
const send=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
export async function GET(request){
 const admin=await assertAdmin();if(admin.error)return admin.error;
 const p=new URL(request.url).searchParams;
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
 "FROM erp.v_marketplace_dashboard_classified_v2 WHERE created_at >= $1::timestamp AND created_at < $2::timestamp "+
 "GROUP BY 1,2,3,4 ORDER BY 1,2,3,4";
 try{
  const db=getPool();
  const rows=await readMonthlyDashboard(db,{from:start,to:end})??(await db.query(sql,[start,end])).rows;
  return send({year,month,rows,metadata:{
   channels:['SHOPEE_ID','TIKTOK_ID','TOKOPEDIA'],
   currency:'IDR',periodBasis:'ORDER_CREATED_AT',ordersBasis:'UNIQUE_CHANNEL_ORDER_ID',
   outcomesBasis:'TT_TP_RETURN_REPORT_WITH_MASTER_FALLBACK_AND_SHOPEE_CASE_STATUS',
   hasSettlementData:false,
   note:'Berhasil adalah klasifikasi master/case, bukan verifikasi pencairan refund.'
  }});
 }catch(error){console.error('MP_DASHBOARD_V2',error?.code||'',error?.message||'');return send({error:'Gagal memuat dashboard gabungan dari Neon.'},500)}
}
