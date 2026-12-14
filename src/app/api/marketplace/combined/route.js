import {getPool} from '../../../../lib/db.js';
import {assertAdmin} from '../../../../lib/guards.js';
export const runtime='nodejs'; export const dynamic='force-dynamic'; export const maxDuration=60;
const send=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
const allowed=new Set(['ALL','TIKTOK_ID','TOKOPEDIA']);
function jakartaMonth(){
 const f=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit'}).formatToParts(new Date());
 return {year:Number(f.find(x=>x.type==='year').value),month:Number(f.find(x=>x.type==='month').value)};
}
export async function GET(req){
 const admin=await assertAdmin();if(admin.error)return admin.error;
 const sp=new URL(req.url).searchParams;
 const channel=sp.get('channel')||'ALL';if(!allowed.has(channel))return send({error:'Channel tidak valid'},400);
 const now=jakartaMonth(),legacy=sp.get('month');
 let year=Number(sp.get('year')||now.year),month=Number(sp.get('monthNumber')||now.month);
 if(legacy&&/^20\d\d-(0[1-9]|1[0-2])$/.test(legacy)){year=Number(legacy.slice(0,4));month=Number(legacy.slice(5));}
 if(!Number.isInteger(year)||year<2020||year>2100||!Number.isInteger(month)||month<1||month>12)return send({error:'Bulan atau tahun tidak valid'},400);
 const first=year+'-'+String(month).padStart(2,'0')+'-01',next=(month===12?year+1:year)+'-'+String(month===12?1:month+1).padStart(2,'0')+'-01';
 const reason=(sp.get('reason')||'').trim().slice(0,300),status=(sp.get('status')||'').trim().slice(0,120),search=(sp.get('search')||'').trim().slice(0,100);
 const page=Math.min(10000,Math.max(1,parseInt(sp.get('page')||'1',10)||1)),pageSize=15;
 const core="o.channel_code IN ('TIKTOK_ID','TOKOPEDIA') AND o.source_order_created_at >= $1::timestamp AND o.source_order_created_at < $2::timestamp";
 const args=[first,next],filters=[core];
 if(channel!=='ALL'){args.push(channel);filters.push('o.channel_code=$'+args.length)}
 const reasonArgs=[...args],reasonWhere=filters.join(' AND ');
 if(reason){args.push(reason);filters.push('o.cancellation_reason=$'+args.length)}
 const scopeWhere=filters.join(' AND ');
 const listArgs=[...args],listWhere=[scopeWhere];
 if(status){listArgs.push(status);listWhere.push('o.source_status=$'+listArgs.length)}
 if(search){
  listArgs.push('%'+search+'%');const k='$'+listArgs.length;
  listWhere.push('(o.order_no ILIKE '+k+' OR EXISTS(SELECT 1 FROM erp.marketplace_order_items i WHERE i.channel_code=o.channel_code AND i.order_no=o.order_no AND (i.seller_sku ILIKE '+k+' OR i.product_name ILIKE '+k+' OR i.platform_sku_id ILIKE '+k+')) OR EXISTS(SELECT 1 FROM erp.marketplace_order_packages pk WHERE pk.channel_code=o.channel_code AND pk.order_no=o.order_no AND pk.tracking_id ILIKE '+k+'))');
 }
 const where=listWhere.join(' AND ');
 const summarySQL=
  "WITH filtered AS (SELECT o.channel_code,o.order_no FROM erp.marketplace_orders o WHERE "+scopeWhere+"), classified AS ("+
  " SELECT c.channel_code,c.order_no,c.source_quantity,c.finished_units,c.canceled_units,c.returned_units,c.unclassified_units,c.pure_finished_units"+
  " FROM erp.v_marketplace_order_unit_classification c JOIN filtered f ON f.channel_code=c.channel_code AND f.order_no=c.order_no)"+
  " SELECT (SELECT COUNT(*)::integer FROM filtered) AS orders,"+
  " COALESCE(SUM(finished_units),0)::bigint AS completed,"+
  " COALESCE(SUM(canceled_units),0)::bigint AS cancelled,"+
  " COALESCE(SUM(source_quantity),0)::bigint AS units,"+
  " COALESCE(SUM(returned_units),0)::bigint AS return_units,"+
  " COALESCE(SUM(pure_finished_units),0)::bigint AS pure_finished_units,"+
  " COALESCE(SUM(unclassified_units),0)::bigint AS unclassified_units FROM classified";
 const listSQL=
  "SELECT o.channel_code,o.order_no,o.source_status,o.source_substatus,o.source_order_created_at,o.cancellation_reason,o.cancellation_return_type,amt.buyer_total_paid,amt.items_subtotal_after_discount,pk.tracking_id,"+
  " qty.lines,qty.qty,qty.finished_units,qty.cancelled_units,qty.returned,qty.unclassified_units FROM ("+
  " SELECT o.channel_code,o.order_no,o.source_status,o.source_substatus,o.source_order_created_at,o.cancellation_reason,o.cancellation_return_type"+
  " FROM erp.marketplace_orders o WHERE "+where+
  " ORDER BY o.source_order_created_at,o.channel_code,o.order_no LIMIT $"+(listArgs.length+1)+" OFFSET $"+(listArgs.length+2)+
  ") o LEFT JOIN erp.marketplace_order_amounts amt ON amt.channel_code=o.channel_code AND amt.order_no=o.order_no"+
  " LEFT JOIN LATERAL(SELECT tracking_id FROM erp.marketplace_order_packages p WHERE p.channel_code=o.channel_code AND p.order_no=o.order_no ORDER BY p.package_key LIMIT 1) pk ON true"+
  " LEFT JOIN LATERAL(SELECT COUNT(*)::int AS lines,COALESCE(SUM(c.source_quantity),0)::int AS qty,COALESCE(SUM(c.finished_units),0)::int AS finished_units,COALESCE(SUM(c.canceled_units),0)::int AS cancelled_units,COALESCE(SUM(c.returned_units),0)::int AS returned,COALESCE(SUM(c.unclassified_units),0)::int AS unclassified_units FROM erp.v_marketplace_order_unit_classification c WHERE c.channel_code=o.channel_code AND c.order_no=o.order_no) qty ON true"+
  " ORDER BY o.source_order_created_at,o.channel_code,o.order_no";
 try{
  const db=getPool();
  const [summary,channelCounts,reasons,statuses,total,rows]=await Promise.all([
   db.query(summarySQL,args),
   db.query("SELECT o.channel_code,COUNT(*)::int AS orders FROM erp.marketplace_orders o WHERE "+core+" GROUP BY o.channel_code",[first,next]),
   db.query("SELECT o.cancellation_reason AS reason,COUNT(*)::int AS orders FROM erp.marketplace_orders o WHERE "+reasonWhere+" AND o.cancellation_reason IS NOT NULL GROUP BY o.cancellation_reason ORDER BY orders DESC,o.cancellation_reason",reasonArgs),
   db.query("SELECT o.source_status,COUNT(*)::int AS orders FROM erp.marketplace_orders o WHERE "+scopeWhere+" GROUP BY o.source_status ORDER BY orders DESC,o.source_status",args),
   db.query("SELECT COUNT(*)::int AS total FROM erp.marketplace_orders o WHERE "+where,listArgs),
   db.query(listSQL,[...listArgs,pageSize,(page-1)*pageSize])
  ]);
  const counts={TIKTOK_ID:0,TOKOPEDIA:0};for(const c of channelCounts.rows)counts[c.channel_code]=c.orders;
  return send({channel,year,monthNumber:month,month:first.slice(0,7),page,pageSize,
   total:total.rows[0].total,summary:summary.rows[0],channelCounts:counts,
   reasons:reasons.rows,statuses:statuses.rows,rows:rows.rows});
 }catch(e){console.error('TROY_MP_UNIT_CLASSIFICATION',e?.code||'',e?.message||'');return send({error:'Gagal membaca perhitungan unit pesanan.'},500)}
}
