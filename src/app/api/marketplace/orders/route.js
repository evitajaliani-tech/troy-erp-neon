import {getPool} from '../../../../lib/db.js';
import {assertMenuAccess} from '../../../../lib/guards.js';
export const runtime='nodejs'; export const dynamic='force-dynamic';
const send=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
export async function GET(request){
 const admin=await assertMenuAccess(['orders_tt_tp']);if(admin.error)return admin.error;
 const p=new URL(request.url).searchParams,ch=p.get('channel');
 if(!['TIKTOK_ID','TOKOPEDIA'].includes(ch))return send({error:'Channel tidak valid'},400);
 const id=(p.get('orderNo')||'').trim();
 try{
  const db=getPool();
  if(id){
   if(!/^\d{15,22}$/.test(id))return send({error:'Nomor pesanan tidak valid'},400);
   const key=[ch,id];
   const [orders,items,amounts,packages,history,returns]=await Promise.all([
    db.query("SELECT * FROM erp.marketplace_orders WHERE channel_code=$1 AND order_no=$2",key),
    db.query("SELECT to_jsonb(i) || jsonb_build_object('returned_quantity',COALESCE(c.returned_units,0),'source_return_quantity',i.returned_quantity,'source_cancellation_return_type',c.source_case_type,'finished_units',COALESCE(c.finished_units,0),'cancelled_units',COALESCE(c.canceled_units,0),'unclassified_units',COALESCE(c.unclassified_units,0)) AS item FROM erp.marketplace_order_items i LEFT JOIN erp.v_tt_tp_order_unit_effective c ON c.channel_code=i.channel_code AND c.order_no=i.order_no AND c.line_index=i.line_index WHERE i.channel_code=$1 AND i.order_no=$2 ORDER BY i.line_index",key),
    db.query("SELECT * FROM erp.marketplace_order_amounts WHERE channel_code=$1 AND order_no=$2",key),
    db.query("SELECT * FROM erp.marketplace_order_packages WHERE channel_code=$1 AND order_no=$2 ORDER BY package_key",key),
    db.query("SELECT old_status,new_status,old_substatus,new_substatus,recorded_at,is_conflict_override FROM erp.marketplace_order_status_history WHERE channel_code=$1 AND order_no=$2 ORDER BY recorded_at DESC LIMIT 25",key),
    db.query("SELECT return_order_id,sku_id,seller_sku,return_type,return_status,return_substatus,requested_at::text AS requested_at,return_reason,return_quantity,return_tracking_id,refund_at::text AS refund_at,dispute_status,appeal_status,compensation_status,compensation_amount FROM erp.tt_tp_return_cases r WHERE r.order_no=$2 AND EXISTS(SELECT 1 FROM erp.marketplace_orders o WHERE o.channel_code=$1 AND o.order_no=r.order_no) ORDER BY requested_at DESC,return_order_id,sku_id",key)
   ]);
   if(!orders.rows.length)return send({error:'Pesanan tidak ditemukan'},404);
   return send({order:orders.rows[0],items:items.rows.map(x=>x.item),amounts:amounts.rows[0]||null,packages:packages.rows,history:history.rows,returns:returns.rows});
  }
  const now=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit'}).formatToParts(new Date());
  const fallback=now.find(x=>x.type==='year').value+'-'+now.find(x=>x.type==='month').value;
  const month=p.get('month')||fallback;
  if(!/^20\d\d-(0[1-9]|1[0-2])$/.test(month))return send({error:'Bulan tidak valid'},400);
  const year=Number(month.slice(0,4)),m=Number(month.slice(5));
  const first=month+'-01',next=(m===12?year+1:year)+'-'+String(m===12?1:m+1).padStart(2,'0')+'-01';
  const args=[ch,first,next],filter=['o.channel_code=$1','o.source_order_created_at>=$2::timestamp','o.source_order_created_at<$3::timestamp'];
  const status=(p.get('status')||'').slice(0,90),search=(p.get('search')||'').trim().slice(0,80);
  if(status){args.push(status);filter.push('o.source_status=$'+args.length)}
  if(search){args.push('%'+search+'%');const k='$'+args.length;filter.push('(o.order_no ILIKE '+k+' OR EXISTS(SELECT 1 FROM erp.marketplace_order_items it WHERE it.channel_code=o.channel_code AND it.order_no=o.order_no AND (it.seller_sku ILIKE '+k+' OR it.product_name ILIKE '+k+')))')}
  const page=Math.min(10000,Math.max(1,parseInt(p.get('page')||'1',10)||1)),pageSize=15,where=filter.join(' AND ');
  const [total,statuses,rows]=await Promise.all([
   db.query('SELECT COUNT(*)::int n FROM erp.marketplace_orders o WHERE '+where,args),
   db.query('SELECT source_status,COUNT(*)::int n FROM erp.marketplace_orders WHERE channel_code=$1 AND source_order_created_at>=$2::timestamp AND source_order_created_at<$3::timestamp GROUP BY source_status ORDER BY n DESC',[ch,first,next]),
   db.query("SELECT o.channel_code,o.order_no,o.source_status,o.source_substatus,o.cancellation_return_type,o.cancellation_reason,o.source_order_created_at,amt.buyer_total_paid,amt.items_subtotal_after_discount,amt.amount_reconciliation_status,pk.tracking_id,qty.qty,qty.lines,qty.returned FROM (SELECT o.channel_code,o.order_no,o.source_status,o.source_substatus,o.cancellation_return_type,o.cancellation_reason,o.source_order_created_at FROM erp.marketplace_orders o WHERE "+where+" ORDER BY o.source_order_created_at,o.order_no LIMIT "+pageSize+" OFFSET "+((page-1)*pageSize)+") o LEFT JOIN erp.marketplace_order_amounts amt ON amt.channel_code=o.channel_code AND amt.order_no=o.order_no LEFT JOIN LATERAL(SELECT tracking_id FROM erp.marketplace_order_packages p WHERE p.channel_code=o.channel_code AND p.order_no=o.order_no ORDER BY package_key LIMIT 1) pk ON true LEFT JOIN LATERAL(SELECT COUNT(*)::int lines,COALESCE(SUM(source_quantity),0)::int qty,COALESCE(SUM(returned_units),0)::int returned FROM erp.v_tt_tp_order_unit_effective c WHERE c.channel_code=o.channel_code AND c.order_no=o.order_no) qty ON true ORDER BY o.source_order_created_at,o.order_no",args)
  ]);
  return send({month,channel:ch,page,pageSize,total:total.rows[0].n,statuses:statuses.rows,rows:rows.rows});
 }catch(e){console.error('TROY_MP_ORDERS',e?.code||'',e?.message||'');return send({error:'Gagal memuat pesanan.'},500)}
}
