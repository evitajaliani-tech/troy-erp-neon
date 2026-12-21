import {getPool} from '../../../../lib/db.js';
import {assertMenuAccess} from '../../../../lib/guards.js';

export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;
const respond=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
const allowed=new Set(['ALL','SHOPEE_ID','TIKTOK_ID','TOKOPEDIA']);
const n=x=>Number(x||0);
export async function GET(request){
 const admin=await assertMenuAccess(['orders_tt_tp']);if(admin.error)return admin.error;
 const sp=new URL(request.url).searchParams;
 const channel=sp.get('channel')||'ALL';
 if(!allowed.has(channel))return respond({error:'Marketplace tidak valid.'},400);
 const dateparts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit'}).formatToParts(new Date());
 const year=Number(sp.get('year')||dateparts.find(p=>p.type==='year').value);
 const month=Number(sp.get('month')||dateparts.find(p=>p.type==='month').value);
 if(!Number.isInteger(year)||year<2020||year>2100||!Number.isInteger(month)||month<1||month>12)return respond({error:'Periode tidak valid.'},400);
 const start=year+'-'+String(month).padStart(2,'0')+'-01';
 const ending=new Date(Date.UTC(year,month,1));
 const end=ending.getUTCFullYear()+'-'+String(ending.getUTCMonth()+1).padStart(2,'0')+'-01';
 const params=[start,end],conditions=['created_at >= $1::timestamp','created_at < $2::timestamp'];
 if(channel!=='ALL'){params.push(channel);conditions.push('channel_code = $'+params.length)}
 const sql=[
  'SELECT COUNT(*) FILTER(WHERE success_return_units=total_units AND total_units>0 AND case_outcome=\'BERHASIL\')::bigint AS full_orders,',
  'COALESCE(SUM(success_return_units) FILTER(WHERE success_return_units=total_units AND total_units>0 AND case_outcome=\'BERHASIL\'),0)::bigint AS full_units,',
  'COUNT(*) FILTER(WHERE success_return_units>0 AND success_return_units<total_units AND case_outcome=\'BERHASIL\')::bigint AS partial_orders,',
  'COALESCE(SUM(success_return_units) FILTER(WHERE success_return_units>0 AND success_return_units<total_units AND case_outcome=\'BERHASIL\'),0)::bigint AS partial_units,',
  "COUNT(*) FILTER(WHERE has_pending_case)::bigint AS processing_orders,",
  "COUNT(*) FILTER(WHERE case_outcome='PERLU_VERIFIKASI')::bigint AS review_orders,",
  "COUNT(*) FILTER(WHERE case_outcome='GAGAL' AND dashboard_status='SELESAI')::bigint AS unsuccessful_returned_to_completed,",
  "COUNT(*) FILTER(WHERE case_outcome='GAGAL' AND dashboard_status<>'SELESAI')::bigint AS unsuccessful_not_completed,",
  "COUNT(*) FILTER(WHERE case_outcome='BERHASIL' AND (success_return_units<=0 OR success_return_units>total_units))::bigint AS invalid_success_orders",
  'FROM erp.v_marketplace_dashboard_classified_v2 WHERE '+conditions.join(' AND ')
 ].join(' ');
 try{
  const {rows}=await getPool().query(sql,params);
  const r=rows[0]||{};
  if(n(r.unsuccessful_not_completed)>0 || n(r.invalid_success_orders)>0){
   return respond({error:'Ada pengajuan yang belum cocok dengan aturan klasifikasi.'},409);
  }
  return respond({
   year,month,channel,period:start.slice(0,7),
   full:{orders:n(r.full_orders),units:n(r.full_units)},
   partial:{orders:n(r.partial_orders),units:n(r.partial_units)},
   in_process:{orders:n(r.processing_orders)},
   needs_review:{orders:n(r.review_orders)},
   basis:'SUCCESSFUL_RETURN_UNITS_FULL_OR_PARTIAL_BY_UNIQUE_ORDER_ID',
   rule:'UNSUCCESSFUL_APPLICATION_WITH_ORDER_STATUS_COMPLETED_REMAINS_SELESAI'
  });
 }catch(error){
  console.error('MARKETPLACE_RETURN_SPLIT_DASHBOARD',error?.code||'',error?.message||'');
  return respond({error:'Gagal menghitung pengajuan Return/Refund.'},500);
 }
}
