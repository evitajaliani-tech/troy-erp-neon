import {getPool} from '../../../../lib/db.js';
import {assertAdmin} from '../../../../lib/guards.js';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;
const send=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
export async function GET(req){
 const admin=await assertAdmin();if(admin.error)return admin.error;
 const sp=new URL(req.url).searchParams;
 const parts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit'}).formatToParts(new Date());
 const year=Number(sp.get('year')||parts.find(x=>x.type==='year').value);
 const month=Number(sp.get('month')||parts.find(x=>x.type==='month').value);
 if(!Number.isInteger(year)||year<2026||year>2100||!Number.isInteger(month)||month<1||month>12)
   return send({error:'Periode tidak valid.'},400);
 const start=year+'-'+String(month).padStart(2,'0')+'-01';
 const nextMonth=new Date(Date.UTC(year,month,1));
 const end=nextMonth.getUTCFullYear()+'-'+String(nextMonth.getUTCMonth()+1).padStart(2,'0')+'-01';
 const sql=`
 WITH orders AS (
   SELECT channel_code,COUNT(*)::bigint AS orders
   FROM erp.v_marketplace_orders_all
   WHERE order_created_at >= $1::timestamp AND order_created_at < $2::timestamp
   GROUP BY channel_code
 ),settlement AS (
   SELECT e.channel_code,COUNT(*)::bigint AS settlement_entries,
     COUNT(DISTINCT e.order_no)::bigint AS settled_orders,
     COALESCE(SUM(e.gross_income_amount),0)::numeric AS gross,
     COALESCE(SUM(e.refund_adjustment_amount),0)::numeric AS refunds,
     COALESCE(SUM(e.platform_fees_amount),0)::numeric AS platform_fees,
     COALESCE(SUM(e.released_net_amount),0)::numeric AS released_net
   FROM erp.marketplace_settlement_entries e
   JOIN erp.v_marketplace_orders_all o ON o.channel_code=e.channel_code AND o.order_no=e.order_no
   WHERE o.order_created_at >= $1::timestamp AND o.order_created_at < $2::timestamp
   GROUP BY e.channel_code
 )
 SELECT c.channel_code,c.display_name,TRIM(c.currency_code) AS currency_code,
   COALESCE(o.orders,0)::bigint AS orders,
   COALESCE(s.settlement_entries,0)::bigint AS settlement_entries,
   COALESCE(s.settled_orders,0)::bigint AS settled_orders,
   s.gross,s.refunds,s.platform_fees,s.released_net
 FROM erp.marketplace_channels c
 LEFT JOIN orders o ON o.channel_code=c.channel_code
 LEFT JOIN settlement s ON s.channel_code=c.channel_code
 WHERE c.channel_kind='marketplace' AND c.is_active=true
 ORDER BY CASE c.channel_code
 WHEN 'SHOPEE_ID' THEN 1 WHEN 'TIKTOK_ID' THEN 2 WHEN 'TOKOPEDIA' THEN 3
 WHEN 'SHOPEE_MY' THEN 4 WHEN 'SHOPEE_SG' THEN 5 ELSE 10 END
 `;
 try{
   const result=await getPool().query(sql,[start,end]);
   return send({period:start.slice(0,7),basis:'BULAN_PESANAN_DIBUAT',
     channels:result.rows.map(r=>({
       code:r.channel_code,name:r.display_name,currency:r.currency_code,
       orders:Number(r.orders||0),
       settlementEntries:Number(r.settlement_entries||0),
       settledOrders:Number(r.settled_orders||0),
       gross:r.gross===null?null:String(r.gross),
       refunds:r.refunds===null?null:String(r.refunds),
       fees:r.platform_fees===null?null:String(r.platform_fees),
       net:r.released_net===null?null:String(r.released_net)
     }))
   });
 }catch(error){console.error('marketplace-finance overview',error);return send({error:'Ringkasan keuangan belum dapat dimuat.'},500);}
}