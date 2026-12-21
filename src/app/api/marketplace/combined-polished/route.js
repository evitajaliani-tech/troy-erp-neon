import {getPool} from '../../../../lib/db.js';
import {assertMenuAccess} from '../../../../lib/guards.js';

export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;

const answer=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
const validChannels=new Set(['ALL','TIKTOK_ID','TOKOPEDIA']);
// Push predicates into indexed master items and the report lookup. Correlating
// the aggregate/window view once per order forced repeated large scans.
const returnExists=a=>"(EXISTS (SELECT 1 FROM erp.tt_tp_return_cases rr JOIN erp.marketplace_order_items ri ON ri.order_no=rr.order_no AND ri.platform_sku_id=rr.sku_id WHERE rr.order_no="+a+".order_no AND ri.channel_code="+a+".channel_code) OR EXISTS (SELECT 1 FROM erp.v_marketplace_order_unit_classification rc WHERE rc.channel_code="+a+".channel_code AND rc.order_no="+a+".order_no AND lower(btrim(coalesce(rc.source_case_type,'')))='return/refund'))";
const pendingExists=a=>"EXISTS (SELECT 1 FROM erp.tt_tp_return_cases rr JOIN erp.marketplace_order_items ri ON ri.order_no=rr.order_no AND ri.platform_sku_id=rr.sku_id WHERE rr.order_no="+a+".order_no AND ri.channel_code="+a+".channel_code AND lower(btrim(coalesce(rr.return_status,''))) IN ('in process','to process') AND ri.quantity>COALESCE((SELECT SUM(q.return_quantity) FROM erp.tt_tp_return_cases q WHERE q.order_no=rr.order_no AND q.sku_id=rr.sku_id AND lower(btrim(coalesce(q.return_status,'')))='completed'),0))";

function jakartaPeriod(){
 const parts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit'}).formatToParts(new Date());
 return {year:Number(parts.find(x=>x.type==='year').value),month:Number(parts.find(x=>x.type==='month').value)};
}
export async function GET(request){
 const admin=await assertMenuAccess(['orders_tt_tp']);
 if(admin.error)return admin.error;
 const sp=new URL(request.url).searchParams;
 const channel=sp.get('channel')||'ALL';
 if(!validChannels.has(channel))return answer({error:'Filter channel tidak valid.'},400);
 const today=jakartaPeriod(),legacy=sp.get('month');
 let year=Number(sp.get('year')||today.year),month=Number(sp.get('monthNumber')||today.month);
 if(legacy&&/^20\d\d-(0[1-9]|1[0-2])$/.test(legacy)){year=Number(legacy.slice(0,4));month=Number(legacy.slice(5,7));}
 if(!Number.isInteger(year)||year<2020||year>2100||!Number.isInteger(month)||month<1||month>12){
  return answer({error:'Bulan atau tahun tidak valid.'},400);
 }
 const first=year+'-'+String(month).padStart(2,'0')+'-01';
 const next=(month===12?year+1:year)+'-'+String(month===12?1:month+1).padStart(2,'0')+'-01';
 const reason=(sp.get('reason')||'').trim().slice(0,300);
 const status=(sp.get('status')||'').trim().slice(0,120);
 const search=(sp.get('search')||'').trim().slice(0,100);
 const page=Math.max(1,Math.min(10000,parseInt(sp.get('page')||'1',10)||1));
 const pageSize=15;
 // The page loads period KPI separately. Keep the summary for legacy clients only.
 const compact=sp.get('compact')==='1';
 const scopeBase="o.channel_code IN ('TIKTOK_ID','TOKOPEDIA') AND o.source_order_created_at >= $1::timestamp AND o.source_order_created_at < $2::timestamp";
 const baseArgs=[first,next],scopedArgs=[first,next],scopeFilters=[scopeBase];
 if(channel!=='ALL'){scopedArgs.push(channel);scopeFilters.push('o.channel_code=$'+scopedArgs.length);}
 const reasonArgs=[...scopedArgs],reasonWhere=scopeFilters.join(' AND ');
 if(reason){scopedArgs.push(reason);scopeFilters.push('o.cancellation_reason=$'+scopedArgs.length);}
 const scopeWhere=scopeFilters.join(' AND ');
 const listArgs=[...scopedArgs],listFilters=[scopeWhere];
 if(status==='RETURN_REFUND'){
  // "Return / Refund" is a case type, not a marketplace Order Status.
  // Match at SKU source level, including rejected cases with return quantity 0.
  listFilters.push(returnExists('o'));
 } else if(status==='RETURN_IN_PROCESS'){
  listFilters.push(pendingExists('o'));
 } else if(status){
  listArgs.push(status);
  listFilters.push('o.source_status=$'+listArgs.length);
 }
 if(search){
  listArgs.push('%'+search+'%');
  const k='$'+listArgs.length;
  listFilters.push('(o.order_no ILIKE '+k+
   ' OR EXISTS(SELECT 1 FROM erp.marketplace_order_items i WHERE i.channel_code=o.channel_code AND i.order_no=o.order_no AND (i.seller_sku ILIKE '+k+' OR i.product_name ILIKE '+k+' OR i.platform_sku_id ILIKE '+k+'))'+
   ' OR EXISTS(SELECT 1 FROM erp.marketplace_order_packages pk WHERE pk.channel_code=o.channel_code AND pk.order_no=o.order_no AND pk.tracking_id ILIKE '+k+')'+
   ' OR EXISTS(SELECT 1 FROM erp.tt_tp_return_cases rr WHERE rr.order_no=o.order_no AND (rr.return_tracking_id ILIKE '+k+' OR rr.return_order_id ILIKE '+k+')))');
 }
 const where=listFilters.join(' AND ');
 const summarySQL=
  "WITH eligible AS (SELECT o.channel_code,o.order_no FROM erp.marketplace_orders o WHERE "+scopeWhere+"), classified AS ("+
  " SELECT c.source_quantity,c.finished_units,c.canceled_units,c.returned_units,c.unclassified_units,c.pure_finished_units,c.pending_units FROM erp.v_tt_tp_order_unit_effective c"+
  " JOIN eligible f ON f.channel_code=c.channel_code AND f.order_no=c.order_no)"+
  " SELECT (SELECT COUNT(*)::int FROM eligible) AS orders,"+
  " COALESCE(SUM(finished_units),0)::bigint AS completed,"+
  " COALESCE(SUM(canceled_units),0)::bigint AS cancelled,"+
  " COALESCE(SUM(source_quantity),0)::bigint AS units,"+
  " COALESCE(SUM(returned_units),0)::bigint AS return_units,"+
  " COALESCE(SUM(pure_finished_units),0)::bigint AS pure_finished_units,"+
  " COALESCE(SUM(pending_units),0)::bigint AS in_process,"+
  " COALESCE(SUM(unclassified_units),0)::bigint AS unclassified_units FROM classified";
 const listSQL=
  "SELECT o.channel_code,o.order_no,o.source_status,o.source_substatus,o.source_order_created_at,"+
  " o.cancellation_reason,o.cancellation_return_type,o.has_return_refund,"+
  " amt.buyer_total_paid,amt.items_subtotal_after_discount,pk.tracking_id,"+
  " qty.lines,qty.qty,qty.finished_units,qty.cancelled_units,qty.returned,qty.unclassified_units,qty.pending_units,qty.review_units,qty.has_rejected"+
  " FROM (SELECT o.channel_code,o.order_no,o.source_status,o.source_substatus,o.source_order_created_at,"+
  " o.cancellation_reason,o.cancellation_return_type,"+returnExists('o')+" AS has_return_refund"+
  " FROM erp.marketplace_orders o WHERE "+where+
  " ORDER BY o.source_order_created_at,o.channel_code,o.order_no LIMIT $"+(listArgs.length+1)+" OFFSET $"+(listArgs.length+2)+
  " ) o LEFT JOIN erp.marketplace_order_amounts amt ON amt.channel_code=o.channel_code AND amt.order_no=o.order_no"+
  " LEFT JOIN LATERAL(SELECT tracking_id FROM erp.marketplace_order_packages pp WHERE pp.channel_code=o.channel_code AND pp.order_no=o.order_no ORDER BY pp.package_key LIMIT 1) pk ON true"+
  " LEFT JOIN LATERAL(SELECT COUNT(*)::int AS lines,COALESCE(SUM(c.source_quantity),0)::int AS qty,"+
  " COALESCE(SUM(c.finished_units),0)::int AS finished_units,COALESCE(SUM(c.canceled_units),0)::int AS cancelled_units,"+
  " COALESCE(SUM(c.returned_units),0)::int AS returned,COALESCE(SUM(c.unclassified_units),0)::int AS unclassified_units,COALESCE(SUM(c.pending_units),0)::int AS pending_units,COALESCE(SUM(c.review_units),0)::int AS review_units,COALESCE(bool_or(c.has_rejected),false) AS has_rejected"+
  " FROM erp.v_tt_tp_order_unit_effective c WHERE c.channel_code=o.channel_code AND c.order_no=o.order_no) qty ON true"+
  " ORDER BY o.source_order_created_at,o.channel_code,o.order_no";
 try{
  const db=getPool();
  const [summary,channelStats,reasons,statuses,returnCount,total,rows]=await Promise.all([
   compact?Promise.resolve({rows:[null]}):db.query(summarySQL,scopedArgs),
   db.query("SELECT o.channel_code,COUNT(*)::int AS orders FROM erp.marketplace_orders o WHERE "+scopeBase+" GROUP BY o.channel_code ORDER BY o.channel_code",baseArgs),
   db.query("SELECT o.cancellation_reason AS reason,COUNT(*)::int AS orders FROM erp.marketplace_orders o WHERE "+reasonWhere+" AND o.cancellation_reason IS NOT NULL GROUP BY o.cancellation_reason ORDER BY orders DESC,o.cancellation_reason",reasonArgs),
   db.query("SELECT o.source_status,COUNT(*)::int AS orders FROM erp.marketplace_orders o WHERE "+scopeWhere+" GROUP BY o.source_status ORDER BY orders DESC,o.source_status",scopedArgs),
   db.query("SELECT COUNT(*) FILTER(WHERE "+returnExists('o')+")::int AS orders, COUNT(*) FILTER(WHERE "+pendingExists('o')+")::int AS pending FROM erp.marketplace_orders o WHERE "+scopeWhere,scopedArgs),
   db.query('SELECT COUNT(*)::int AS total FROM erp.marketplace_orders o WHERE '+where,listArgs),
   db.query(listSQL,[...listArgs,pageSize,(page-1)*pageSize])
  ]);
  const countByChannel={TIKTOK_ID:0,TOKOPEDIA:0};
  for(const c of channelStats.rows)countByChannel[c.channel_code]=c.orders;
  const statusOptions=[
   ...statuses.rows.map(r=>({...r,label:r.source_status})),
   {source_status:'RETURN_REFUND',label:'Return / Refund',orders:returnCount.rows[0].orders},
   {source_status:'RETURN_IN_PROCESS',label:'Pengembalian Dalam Proses',orders:returnCount.rows[0].pending}
  ];
  return answer({channel,year,monthNumber:month,month:first.slice(0,7),page,pageSize,
   total:total.rows[0].total,summary:summary.rows[0],channelCounts:countByChannel,
   reasons:reasons.rows,statuses:statusOptions,returnRefundOrders:returnCount.rows[0].orders,rows:rows.rows});
 }catch(error){
  console.error('TROY_MP_FILTERED_ORDERS',error?.code||'',error?.message||'');
  return answer({error:'Gagal memuat pesanan TikTok & Tokopedia.'},500);
 }
}
