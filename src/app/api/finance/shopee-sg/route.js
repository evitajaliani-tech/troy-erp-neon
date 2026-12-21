import {foreignFinanceCtes,convertedFinance} from '../../../../lib/shopee-export-finance.mjs';
import {getPool} from '../../../../lib/db.js';
import {assertMenuAccess} from '../../../../lib/guards.js';
import {salesSummary,salesOrder,salesOrderItem} from '../../../../lib/sales-order-redaction.mjs';

export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;

const base=`
 WITH item AS (
   SELECT order_no,COUNT(*)::int item_rows,SUM(quantity)::int units,
     SUM(returned_quantity)::int returned_units,
     SUM(COALESCE(NULLIF(raw_details->>'Original Price','')::numeric,0)*quantity) initial_total,
     SUM(NULLIF(raw_details->>'Product Subtotal','')::numeric) discounted_total,
     COUNT(*) FILTER (WHERE lower(coalesce(return_status,'')) LIKE '%approved%')::int approved_rows
   FROM erp.shopee_sg_order_items WHERE channel_code='SHOPEE_SG' GROUP BY order_no
 ), income AS (
   SELECT order_no,COUNT(*)::int entries,MIN(released_at) first_released_at,
     MAX(released_at) last_released_at,
     SUM(gross_income_amount) gross,SUM(refund_adjustment_amount) refunds,
     SUM(platform_fees_amount) fees,SUM(released_net_amount) net,
     SUM(COALESCE((raw_details->>'shipping_net')::numeric,0)) shipping
   FROM erp.marketplace_settlement_entries WHERE channel_code='SHOPEE_SG'
   GROUP BY order_no
 ), conversion AS (
   SELECT order_no,SUM(amount_idr) AS converted_idr FROM erp.shopee_export_balance_conversions WHERE channel_code='SHOPEE_SG' GROUP BY order_no
 ), data AS (
   SELECT o.order_no,o.source_status,o.source_substatus,o.cancellation_reason,
     o.source_order_created_at created_at,i.first_released_at,i.last_released_at,
     COALESCE(t.item_rows,0) item_rows,COALESCE(t.units,0) units,
     t.initial_total,t.discounted_total,
     COALESCE(t.returned_units,0) returned_units,COALESCE(t.approved_rows,0) approved_rows,
     COALESCE(i.entries,0) entries,i.gross,i.refunds,i.fees,i.shipping,i.net,
     CASE WHEN i.entries>0 THEN c.converted_idr END AS converted_idr,
     CASE WHEN o.source_status='Cancelled' AND i.entries>0 THEN CASE WHEN i.net>0 OR (i.net=0 AND c.converted_idr>0) THEN 'cancel_positive' WHEN i.net<0 OR (i.net=0 AND c.converted_idr<0) THEN 'cancel_negative' ELSE 'cancel_zero' END END AS finance_kind,
     CASE WHEN o.source_status='SOURCE_MISSING' THEN 'missing_master'
       WHEN o.source_status='Cancelled' THEN 'cancelled'
       WHEN COALESCE(t.returned_units,0)>0 OR COALESCE(t.approved_rows,0)>0 THEN 'return_refund'
       WHEN o.source_status='Completed' AND i.entries>0 THEN 'completed_released'
       WHEN o.source_status='Completed' THEN 'awaiting_income'
       ELSE 'in_progress' END category
   FROM erp.marketplace_orders o
   LEFT JOIN item t ON t.order_no=o.order_no
   LEFT JOIN income i ON i.order_no=o.order_no
   LEFT JOIN conversion c ON c.order_no=o.order_no
   WHERE o.channel_code='SHOPEE_SG'
     AND o.source_order_created_at >= $1::timestamp
     AND o.source_order_created_at < $2::timestamp
 )
`;
const summarySql=base+`
 SELECT category,COUNT(*)::int orders,SUM(item_rows)::int item_rows,
   COUNT(*) FILTER (WHERE source_status<>'SOURCE_MISSING')::int master_orders,
   COUNT(*) FILTER (WHERE source_status='Completed')::int master_completed,
   COUNT(*) FILTER (WHERE entries>0)::int paid_orders,
   COUNT(*) FILTER (WHERE finance_kind IN ('cancel_positive','cancel_negative'))::int adjustment_orders,
   SUM(units)::int units,SUM(returned_units)::int returned_units,
   SUM(CASE WHEN category='return_refund' AND units>0 AND returned_units>=units THEN returned_units ELSE 0 END)::int return_full_units,
   SUM(CASE WHEN category='return_refund' AND returned_units>0 AND returned_units<units THEN returned_units ELSE 0 END)::int return_partial_units,
   COUNT(*) FILTER (WHERE category='return_refund' AND units>0 AND returned_units>=units)::int return_full_orders,
   COUNT(*) FILTER (WHERE category='return_refund' AND returned_units>0 AND returned_units<units)::int return_partial_orders,
   SUM(entries)::int entries,COALESCE(SUM(gross),0) gross,
   COALESCE(SUM(refunds),0) refunds,COALESCE(SUM(fees),0) fees,
   COALESCE(SUM(shipping),0) shipping,COALESCE(SUM(net),0) net,
   CASE WHEN SUM(entries)>0 AND COUNT(*) FILTER (WHERE entries>0 AND (net<>0 OR converted_idr<>0))=0 THEN 0 ELSE SUM(converted_idr) END converted_idr,COUNT(*) FILTER (WHERE converted_idr IS NOT NULL)::int converted_orders,
   COUNT(*) FILTER (WHERE entries>0 AND net<>0 AND converted_idr IS NULL)::int missing_conversion
 FROM data GROUP BY category ORDER BY category`;
const detailSql=base+`
 SELECT order_no,source_status,source_substatus,cancellation_reason,
   created_at,last_released_at,item_rows,units,returned_units,initial_total,discounted_total,entries,
   gross,refunds,fees,shipping,net,CASE WHEN finance_kind='cancel_zero' THEN 0 ELSE converted_idr END AS converted_idr,category,finance_kind
 FROM data WHERE ($3::text='all' OR category=$3 OR finance_kind=$3 OR ($3='master' AND source_status<>'SOURCE_MISSING') OR ($3='completed_master' AND source_status='Completed') OR ($3='paid_orders' AND entries>0) OR ($3='adjustment_orders' AND finance_kind IN ('cancel_positive','cancel_negative')))
   AND ($5::text='' OR order_no ILIKE '%'||$5||'%' OR cancellation_reason ILIKE '%'||$5||'%')
 ORDER BY created_at DESC,order_no DESC LIMIT $6::int OFFSET $4::int`;
const countSql=base+` SELECT COUNT(*)::int total FROM data
 WHERE ($3::text='all' OR category=$3 OR finance_kind=$3 OR ($3='master' AND source_status<>'SOURCE_MISSING') OR ($3='completed_master' AND source_status='Completed') OR ($3='paid_orders' AND entries>0) OR ($3='adjustment_orders' AND finance_kind IN ('cancel_positive','cancel_negative')))
   AND ($4::text='' OR order_no ILIKE '%'||$4||'%' OR cancellation_reason ILIKE '%'||$4||'%')`;
const componentSql=`
 WITH ${foreignFinanceCtes}
 SELECT component.key label,SUM((component.value #>> '{}')::numeric) amount,
   SUM((component.value #>> '{}')::numeric*r.rate) amount_idr
 FROM erp.marketplace_settlement_entries e
 JOIN erp.marketplace_orders o ON o.channel_code=e.channel_code AND o.order_no=e.order_no
 LEFT JOIN export_rates r ON r.channel_code=e.channel_code AND r.order_no=e.order_no
 CROSS JOIN LATERAL jsonb_each(e.raw_details->'components') component
 WHERE e.channel_code='SHOPEE_SG' AND o.source_order_created_at >= $1::timestamp
   AND o.source_order_created_at < $2::timestamp
   AND NOT r.is_cancelled
   AND component.key = ANY($3::text[])
   AND jsonb_typeof(component.value)='number'
 GROUP BY component.key ORDER BY component.key`;
const fxSql=`WITH ${foreignFinanceCtes} SELECT * FROM export_fx WHERE channel_code='SHOPEE_SG'`;
const components=['Harga Asli Produk','Your Seller product promotion','Jumlah Pengembalian Dana ke Pembeli',
 'Diskon Produk dari Shopee','Voucher disponsor oleh Penjual','Voucher co-fund disponsor oleh Penjual',
 'Cashback Koin disponsori Penjual','Cashback Koin Co-fund disponsori Penjual',
 'Ongkir Dibayar Pembeli','Gratis Ongkir dari Shopee',
 'Ongkir yang Diteruskan oleh Shopee ke Jasa Kirim','Reverse Shipping Fee',
 'Kembali ke Biaya Pengiriman Pengirim',
 'Shipping Fee Saver Program Savings','Biaya Komisi AMS','Biaya Administrasi',
 'Logistics+: Overseas Return Service-Fail Delivery Scenario',
 'Logistics+: Overseas Return Service-Return Refund Scenario',
 'Service Fee (incl. GST)','Shipping Fee Saver Program Fee','本地化履约退货无忧服务费',
 'Transaction Fee','Seller PIT','Withholding Tax','Product Goods & Services Tax','Shipping Goods & Services Tax','Ads Escrow Top Up Fee'];
const orderDetailSql=`
 SELECT source_row_no,quantity,returned_quantity,return_status,raw_details
 FROM erp.shopee_sg_order_items WHERE order_no=$1 ORDER BY source_row_no`;
const orderHeaderSql=`SELECT source_status,cancellation_reason,source_order_created_at::text AS created_at FROM erp.marketplace_orders WHERE channel_code='SHOPEE_SG' AND order_no=$1`;
const incomeDetailSql=`
 SELECT released_at,gross_income_amount,refund_adjustment_amount,platform_fees_amount,
   released_net_amount,raw_details
 FROM erp.marketplace_settlement_entries
 WHERE channel_code='SHOPEE_SG' AND order_no=$1 ORDER BY released_at`;
const allowed=new Set(['all','completed_released','return_refund','cancelled','awaiting_income','in_progress','missing_master','cancel_zero','cancel_positive','cancel_negative','master','completed_master','paid_orders','adjustment_orders']);
export async function GET(request){
 const p=new URL(request.url).searchParams,salesView=p.get('view')==='orders';
 const financeScope=p.get('view')==='details'?'finance_details':'marketplace_finance';
 const admin=await assertMenuAccess([salesView?'orders_shopee_sg':financeScope+':shopee_sg']);if(admin.error)return admin.error;
 const year=Number(p.get('year')),month=Number(p.get('month'));
 if(!Number.isInteger(year)||year<2025||year>2100||!Number.isInteger(month)||month<1||month>12)
  return Response.json({error:'Bulan atau tahun tidak valid.'},{status:400});
 const start=`${year}-${String(month).padStart(2,'0')}-01`;
 const end=new Date(Date.UTC(year,month,1)).toISOString().slice(0,10);
 const category=allowed.has(p.get('category'))?p.get('category'):'all';
 const page=Math.max(1,Math.min(100000,Number.parseInt(p.get('page')||'1',10)||1));
 const pageSize=Math.max(1,Math.min(100,Number.parseInt(p.get('pageSize')||'25',10)||25));
 const search=String(p.get('search')||'').trim().slice(0,80);
 try{
  const pool=getPool();
  if(salesView){
   const categories=new Set(['all','completed_released','return_refund','cancelled','awaiting_income','in_progress','missing_master']);
   if(!categories.has(category))return Response.json({error:'Filter tidak valid.'},{status:400});
   if(p.get('orderNo')){
    const no=String(p.get('orderNo')).trim();
    if(!/^SG-[A-Z0-9]{10,30}$/.test(no))return Response.json({error:'Nomor pesanan tidak valid.'},{status:400});
    const [items,order]=await Promise.all([pool.query(orderDetailSql,[no]),pool.query(orderHeaderSql,[no])]);
    return Response.json({orderNo:no,order:order.rows[0]||null,items:items.rows.map(salesOrderItem)},{headers:{'Cache-Control':'private, no-store'}});
   }
   const [summary,details,count]=await Promise.all([pool.query(summarySql,[start,end]),pool.query(detailSql,[start,end,category,(page-1)*pageSize,search,pageSize]),pool.query(countSql,[start,end,category,search])]);
   return Response.json({summary:summary.rows.map(salesSummary),orders:details.rows.map(salesOrder),total:count.rows[0]?.total||0,page,pageSize},{headers:{'Cache-Control':'private, no-store'}});
  }
  if(p.get('orderNo')){
   const no=String(p.get('orderNo')).trim();
   if(!/^SG-[A-Z0-9]{10,30}$/.test(no))return Response.json({error:'Nomor pesanan tidak valid.'},{status:400});
   const [items,income,order,conversion]=await Promise.all([pool.query(orderDetailSql,[no]),pool.query(incomeDetailSql,[no]),pool.query(orderHeaderSql,[no]),pool.query("SELECT SUM(amount_idr) AS converted_idr FROM erp.shopee_export_balance_conversions WHERE channel_code='SHOPEE_SG' AND order_no=$1",[no])]);
   return Response.json({orderNo:no,order:order.rows[0]||null,items:items.rows,income:income.rows,converted_idr:income.rows.length?(conversion.rows[0]?.converted_idr??(order.rows[0]?.source_status==='Cancelled'&&income.rows.reduce((total,r)=>total+Math.round(Number(r.released_net_amount)*100),0)===0?0:null)):null},{headers:{'Cache-Control':'private, no-store'}});
  }
  // The accordion requires only a paged order list, not the finance aggregates.
  if(p.get('kind')==='breakdown'){
   const [details,count]=await Promise.all([pool.query(detailSql,[start,end,category,(page-1)*pageSize,search,pageSize]),pool.query(countSql,[start,end,category,search])]);
   return Response.json({orders:details.rows,total:count.rows[0]?.total||0,page,pageSize},{headers:{'Cache-Control':'private, no-store'}});
  }
  const [summary,details,count,componentRows,fx]=await Promise.all([
   pool.query(summarySql,[start,end]),
   pool.query(detailSql,[start,end,category,(page-1)*pageSize,search,pageSize]),
   pool.query(countSql,[start,end,category,search]),
   pool.query(componentSql,[start,end,components]),
   pool.query(fxSql,[start,end])
  ]);
  return Response.json({currency:'SGD',period:start.slice(0,7),summary:summary.rows,
   components:componentRows.rows,conversion:convertedFinance(fx.rows[0]),orders:details.rows,total:count.rows[0]?.total||0,page,pageSize},
   {headers:{'Cache-Control':'private, no-store'}});
 }catch(error){
  console.error('shopee-sg finance',error?.code||error?.message);
  return Response.json({error:'Data Shopee SG belum dapat dimuat.'},{status:503});
 }
}

