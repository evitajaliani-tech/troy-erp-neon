import {getPool} from '../../../../lib/db.js';
import {assertMenuAccess} from '../../../../lib/guards.js';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const monthNow=()=>{
  const parts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit'}).formatToParts(new Date());
  return parts.find(x=>x.type==='year').value+'-'+parts.find(x=>x.type==='month').value;
};
const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});

export async function GET(request){
  const admin=await assertMenuAccess(['orders_shopee_id']);
  if(admin.error)return admin.error;
  const params=new URL(request.url).searchParams;
  const month=params.get('month')||monthNow();
  if(!/^(20\d\d)-(0[1-9]|1[0-2])$/.test(month))
    return json({error:'Bulan tidak valid. Gunakan YYYY-MM.'},400);
  const page=Math.min(100000,Math.max(1,Number.parseInt(params.get('page')||'1',10)||1));
  const limit=15;
  const compact=params.get('compact')==='1';
  const search=(params.get('search')||'').trim().slice(0,80);
  const status=(params.get('status')||'').trim().slice(0,80);
  const cancellationReason=(params.get('cancellation_reason')||'').trim().slice(0,500);
  const year=Number(month.slice(0,4)),mm=Number(month.slice(5,7));
  const from=month+'-01';
  const to=(mm===12?year+1:year)+'-'+String(mm===12?1:mm+1).padStart(2,'0')+'-01';
  if(!process.env.DATABASE_URL)return json({configured:false,error:'Koneksi Neon tidak tersedia.'},503);
  try{
    const db=getPool();
    const predicates=['o.ordered_at >= $1::timestamp','o.ordered_at < $2::timestamp'];
    const args=[from,to];
    if(status){
      args.push(status);
      predicates.push('o.source_status = $'+args.length);
    }
    if(cancellationReason){
      args.push(cancellationReason);
      predicates.push("NULLIF(BTRIM(o.cancellation_reason),'') = $"+args.length);
    }
    if(search){
      args.push('%'+search+'%');
      predicates.push("(o.order_no ILIKE $"+args.length+" OR COALESCE(o.tracking_no,'') ILIKE $"+args.length+")");
    }
    const where=' WHERE '+predicates.join(' AND ');
    const countSQL='SELECT COUNT(*)::integer AS total FROM erp.shopee_id_orders o'+where;
    const listSQL=
      "SELECT o.order_no,o.source_status,to_char(o.ordered_at,'YYYY-MM-DD HH24:MI:SS') AS ordered_at, "+
      "o.tracking_no,o.cancellation_reason, "+
      "COALESCE(items.line_count,0)::integer AS line_count, "+
      "COALESCE(items.units,0)::bigint AS units, "+
      "COALESCE(items.returned_units,0)::bigint AS returned_units, "+
      "COALESCE(items.initial_total,0)::numeric(18,2) AS initial_total, "+
      "COALESCE(items.discounted_total,0)::numeric(18,2) AS discounted_total "+
      "FROM erp.shopee_id_orders o "+
      "LEFT JOIN LATERAL (SELECT COUNT(*)::integer AS line_count, "+
      "COALESCE(SUM(quantity),0)::bigint AS units, "+
      "COALESCE(SUM(returned_quantity),0)::bigint AS returned_units, "+
      "COALESCE(SUM(initial_unit_price*quantity),0) AS initial_total, "+
      "COALESCE(SUM(discounted_unit_price*quantity),0) AS discounted_total "+
      "FROM erp.shopee_id_order_items WHERE order_no=o.order_no) items ON true "+
      where+" ORDER BY o.ordered_at ASC,o.order_no ASC LIMIT $"+(args.length+1)+" OFFSET $"+(args.length+2);
    const summarySQL=
      "SELECT COUNT(*)::integer AS orders, "+
      "COUNT(*) FILTER (WHERE LOWER(o.source_status)='selesai')::integer AS source_finished, "+
      "COUNT(*) FILTER (WHERE LOWER(o.source_status) IN ('batal','cancelled'))::integer AS cancelled, "+
      "COALESCE(SUM(item_agg.units),0)::bigint AS total_units, "+
      "COALESCE(SUM(item_agg.returned_units),0)::bigint AS returned_units "+
      "FROM erp.shopee_id_orders o LEFT JOIN LATERAL "+
      "(SELECT SUM(quantity) AS units,SUM(returned_quantity) AS returned_units "+
      "FROM erp.shopee_id_order_items WHERE order_no=o.order_no) item_agg ON true "+
      "WHERE o.ordered_at >= $1::timestamp AND o.ordered_at < $2::timestamp";
    const statusesSQL="SELECT DISTINCT source_status FROM erp.shopee_id_orders "+
      "WHERE ordered_at >= $1::timestamp AND ordered_at < $2::timestamp "+
      "AND source_status IS NOT NULL ORDER BY source_status";
    const reasonsSQL="SELECT DISTINCT BTRIM(cancellation_reason) AS cancellation_reason "+
      "FROM erp.shopee_id_orders "+
      "WHERE ordered_at >= $1::timestamp AND ordered_at < $2::timestamp "+
      "AND NULLIF(BTRIM(cancellation_reason),'') IS NOT NULL ORDER BY cancellation_reason";
    const [counts,rows,summary,statuses,reasons]=await Promise.all([
      db.query(countSQL,args),
      db.query(listSQL,[...args,limit,(page-1)*limit]),
      compact?Promise.resolve({rows:[null]}):db.query(summarySQL,[from,to]),
      db.query(statusesSQL,[from,to]),
      db.query(reasonsSQL,[from,to])
    ]);
    const total=counts.rows[0]?.total||0;
    return json({
      configured:true,month,page,limit,total,pages:Math.max(1,Math.ceil(total/limit)),
      rows:rows.rows,summary:summary.rows[0],
      statuses:statuses.rows.map(x=>x.source_status),
      cancellationReasons:reasons.rows.map(x=>x.cancellation_reason)
    });
  }catch(e){
    console.error('TROY_SHOPEE_ORDERS_LIST_ERROR',e?.code||'unknown',e?.message||'unknown');
    return json({configured:false,error:'Tidak dapat memuat pesanan dari Neon. Periksa koneksi atau log server.'},503);
  }
}
