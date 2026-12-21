import {getPool} from '../../../../../lib/db.js';
import {assertMenuAccess} from '../../../../../lib/guards.js';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(_request,context){
  const admin=await assertMenuAccess(['orders_shopee_id']);
  if(admin.error)return admin.error;
  const {orderNo}=await context.params;
  if(!/^[A-Za-z0-9-]{8,50}$/.test(orderNo))
    return Response.json({error:'Nomor pesanan tidak valid.'},{status:400});
  if(!process.env.DATABASE_URL)
    return Response.json({error:'Koneksi Neon belum aktif.'},{status:503});
  try{
    const db=getPool();
    const [order,items,amounts]=await Promise.all([
      db.query(
        "SELECT order_no,source_status,cancellation_reason,tracking_no, "+
        "to_char(ordered_at,'YYYY-MM-DD HH24:MI:SS') AS ordered_at, "+
        "to_char(completed_at,'YYYY-MM-DD HH24:MI:SS') AS completed_at, "+
        "shipping_option,source_total_product_count "+
        "FROM erp.shopee_id_orders WHERE order_no=$1",[orderNo]),
      db.query(
        "SELECT line_index,parent_sku,reference_sku,product_name,variation_raw,normalized_size, "+
        "quantity,returned_quantity,initial_unit_price,discounted_unit_price,line_subtotal,source_return_status "+
        "FROM erp.shopee_id_order_items WHERE order_no=$1 ORDER BY line_index ASC",[orderNo]),
      db.query(
        "SELECT marketplace_total_payment_amount,estimated_shipping_cost_amount, "+
        "seller_voucher_amount,marketplace_voucher_amount "+
        "FROM erp.shopee_id_order_amounts WHERE order_no=$1",[orderNo])
    ]);
    if(!order.rows.length)return Response.json({error:'Pesanan tidak ditemukan.'},{status:404});
    return Response.json({order:order.rows[0],items:items.rows,amounts:amounts.rows[0]||null},{headers:{'Cache-Control':'no-store'}});
  }catch(e){
    console.error('TROY_SHOPEE_ORDER_DETAIL_ERROR',e?.code||'unknown',e?.message||'unknown');
    return Response.json({error:'Gagal mengambil detail pesanan.'},{status:503});
  }
}