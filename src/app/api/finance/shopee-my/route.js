import {getPool} from '../../../../lib/db.js';
import {assertAdmin} from '../../../../lib/guards.js';

export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;

const base=`
 WITH item AS (
   SELECT order_no,COUNT(*)::int item_rows,SUM(quantity)::int units,
     SUM(returned_quantity)::int returned_units,
     COUNT(*) FILTER (WHERE lower(coalesce(return_status,'')) LIKE '%approved%')::int approved_rows
   FROM erp.shopee_my_order_items GROUP BY order_no
 ), income AS (
   SELECT order_no,COUNT(*)::int entries,MIN(released_at) first_released_at,
     MAX(released_at) last_released_at,
     SUM(gross_income_amount) gross,SUM(refund_adjustment_amount) refunds,
     SUM(platform_fees_amount) fees,SUM(released_net_amount) net,
     SUM(COALESCE((raw_details->>'shipping_net')::numeric,0)) shipping
   FROM erp.marketplace_settlement_entries WHERE channel_code='SHOPEE_MY'
   GROUP BY order_no
 ), data AS (
   SELECT o.order_no,o.source_status,o.source_substatus,o.cancellation_reason,
     o.source_order_created_at created_at,i.first_released_at,i.last_released_at,
     COALESCE(t.item_rows,0) item_rows,COALESCE(t.units,0) units,
     COALESCE(t.returned_units,0) returned_units,COALESCE(t.approved_rows,0) approved_rows,
     COALESCE(i.entries,0) entries,i.gross,i.refunds,i.fees,i.shipping,i.net,
     CASE WHEN o.source_status='SOURCE_MISSING' THEN 'missing_master'
       WHEN o.source_status='Cancelled' THEN 'cancelled'
       WHEN COALESCE(t.returned_units,0)>0 OR COALESCE(t.approved_rows,0)>0 THEN 'return_refund'
       WHEN o.source_status='Completed' AND i.entries>0 THEN 'completed_released'
       WHEN o.source_status='Completed' THEN 'awaiting_income'
       ELSE 'in_progress' END category
   FROM erp.marketplace_orders o
   LEFT JOIN item t ON t.order_no=o.order_no
   LEFT JOIN income i ON i.order_no=o.order_no
   WHERE o.channel_code='SHOPEE_MY'
     AND o.source_order_created_at >= $1::timestamp
     AND o.source_order_created_at < $2::timestamp
 )
`;
const summarySql=base+`
 SELECT category,COUNT(*)::int orders,SUM(item_rows)::int item_rows,
   SUM(units)::int units,SUM(returned_units)::int returned_units,
   SUM(entries)::int entries,COALESCE(SUM(gross),0) gross,
   COALESCE(SUM(refunds),0) refunds,COALESCE(SUM(fees),0) fees,
   COALESCE(SUM(shipping),0) shipping,COALESCE(SUM(net),0) net
 FROM data GROUP BY category ORDER BY category`;
const detailSql=base+`
 SELECT order_no,source_status,source_substatus,cancellation_reason,
   created_at,last_released_at,item_rows,units,returned_units,entries,
   gross,refunds,fees,shipping,net,category
 FROM data WHERE ($3::text='all' OR category=$3)
 ORDER BY created_at DESC,order_no DESC LIMIT 100 OFFSET $4::int`;
const countSql=base+` SELECT COUNT(*)::int total FROM data WHERE ($3::text='all' OR category=$3)`;
const allowed=new Set(['all','completed_released','return_refund','cancelled','awaiting_income','in_progress','missing_master']);
export async function GET(request){
 const admin=await assertAdmin();if(admin.error)return admin.error;
 const p=new URL(request.url).searchParams,year=Number(p.get('year')),month=Number(p.get('month'));
 if(!Number.isInteger(year)||year<2025||year>2100||!Number.isInteger(month)||month<1||month>12)
  return Response.json({error:'Bulan atau tahun tidak valid.'},{status:400});
 const start=`${year}-${String(month).padStart(2,'0')}-01`;
 const end=new Date(Date.UTC(year,month,1)).toISOString().slice(0,10);
 const category=allowed.has(p.get('category'))?p.get('category'):'all';
 const page=Math.max(1,Math.min(100000,Number.parseInt(p.get('page')||'1',10)||1));
 try{
  const pool=getPool();
  const [summary,details,count]=await Promise.all([
   pool.query(summarySql,[start,end]),
   pool.query(detailSql,[start,end,category,(page-1)*100]),
   pool.query(countSql,[start,end,category])
  ]);
  return Response.json({currency:'MYR',period:start.slice(0,7),summary:summary.rows,
   orders:details.rows,total:count.rows[0]?.total||0,page,pageSize:100},
   {headers:{'Cache-Control':'private, no-store'}});
 }catch(error){
  console.error('shopee-my finance',error?.code||error?.message);
  return Response.json({error:'Data Shopee MY belum dapat dimuat.'},{status:503});
 }
}
