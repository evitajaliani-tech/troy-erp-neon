import {getPool} from '../../../../lib/db.js';
import {assertAdmin} from '../../../../lib/guards.js';
import {incomePeriod,TT_INCOME_PERIOD_SQL} from '../../../../lib/tt-tp-income-period.mjs';
import {sumSql,makeComponents,shopeeFeeTotal} from '../../../../lib/shopee-finance-summary-source.mjs';
import {buildShopeeMarketplaceFinance,buildTTMarketplaceFinance} from '../../../../lib/marketplace-finance-summary.mjs';

export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;
const send=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
const ttCodes=new Set(['TIKTOK_ID','TOKOPEDIA']);
const channelsSql=`
 WITH orders AS (
   SELECT 'SHOPEE_ID'::text AS channel_code,COUNT(*)::bigint AS orders
   FROM erp.shopee_id_orders WHERE ordered_at >= $1::timestamp AND ordered_at < $2::timestamp
   UNION ALL
   SELECT channel_code,COUNT(*)::bigint AS orders
   FROM erp.marketplace_orders
   WHERE source_order_created_at >= $1::timestamp AND source_order_created_at < $2::timestamp
     AND channel_code <> 'SHOPEE_ID'
   GROUP BY channel_code
 ),conversion AS (
   SELECT channel_code,order_no,SUM(amount_idr) AS idr FROM erp.shopee_export_balance_conversions GROUP BY channel_code,order_no
 ),foreign_income AS (
   SELECT e.channel_code,e.order_no,SUM(e.released_net_amount) AS net
   FROM erp.marketplace_settlement_entries e JOIN erp.marketplace_orders o USING(channel_code,order_no)
   WHERE e.channel_code IN ('SHOPEE_MY','SHOPEE_SG') AND o.source_order_created_at >= $1::timestamp AND o.source_order_created_at < $2::timestamp
   GROUP BY e.channel_code,e.order_no
 ),fx AS (
   SELECT f.channel_code,SUM(c.idr) AS converted_idr,COUNT(*) FILTER (WHERE c.idr IS NOT NULL) AS converted_orders,
     COUNT(*) FILTER (WHERE c.idr IS NULL AND f.net<>0) AS missing_conversion
   FROM foreign_income f LEFT JOIN conversion c USING(channel_code,order_no) GROUP BY f.channel_code
 ),settlement AS (
   SELECT e.channel_code,COUNT(*)::bigint AS settlement_entries,
     COUNT(DISTINCT e.order_no)::bigint AS settled_orders,
     COALESCE(SUM(e.gross_income_amount),0)::numeric AS gross,
     COALESCE(SUM(e.refund_adjustment_amount),0)::numeric AS refunds,
     COALESCE(SUM(e.platform_fees_amount),0)::numeric AS platform_fees,
     COALESCE(SUM(e.released_net_amount),0)::numeric AS released_net
   FROM erp.marketplace_settlement_entries e
   JOIN erp.marketplace_orders o ON o.channel_code=e.channel_code AND o.order_no=e.order_no
   WHERE e.channel_code NOT IN ('SHOPEE_ID','TIKTOK_ID','TOKOPEDIA')
     AND o.source_order_created_at >= $1::timestamp AND o.source_order_created_at < $2::timestamp
   GROUP BY e.channel_code
 )
 SELECT c.channel_code,c.display_name,TRIM(c.currency_code) AS currency_code,
   COALESCE(o.orders,0)::bigint AS orders,
   COALESCE(s.settlement_entries,0)::bigint AS settlement_entries,
   COALESCE(s.settled_orders,0)::bigint AS settled_orders,
   s.gross,s.refunds,s.platform_fees,s.released_net,fx.converted_idr,fx.converted_orders,fx.missing_conversion
 FROM erp.marketplace_channels c
 LEFT JOIN orders o ON o.channel_code=c.channel_code
 LEFT JOIN settlement s ON s.channel_code=c.channel_code
 LEFT JOIN fx ON fx.channel_code=c.channel_code
 WHERE c.channel_kind='marketplace' AND c.is_active=true
 ORDER BY CASE c.channel_code
 WHEN 'SHOPEE_ID' THEN 1 WHEN 'TIKTOK_ID' THEN 2 WHEN 'TOKOPEDIA' THEN 3
 WHEN 'SHOPEE_MY' THEN 4 WHEN 'SHOPEE_SG' THEN 5 ELSE 10 END
`;
// Same eligible Income rows and original-order date as the dedicated TT/TP page.
// Sum each row once; never add a combined seller-center row to the channel totals.
const ttSql=`
 SELECT resolved_channel AS channel_code,COUNT(*)::bigint AS settlement_entries,
   COUNT(DISTINCT order_no)::bigint AS settled_orders,
   COALESCE(SUM(gross_amount),0)::numeric AS gross,
   COALESCE(SUM(refund_amount),0)::numeric AS refunds,
   COALESCE(SUM(fee_amount),0)::numeric AS fees,
   COALESCE(SUM(adjustment_amount),0)::numeric AS adjustment,
   COALESCE(SUM(net_amount),0)::numeric AS net
 FROM ${TT_INCOME_PERIOD_SQL} v
 WHERE v.is_eligible AND v.original_order_date >= $1::date AND v.original_order_date < $2::date
 GROUP BY resolved_channel
`;
export async function GET(req){
 const admin=await assertAdmin();if(admin.error)return admin.error;
 const sp=new URL(req.url).searchParams;
 const parts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit'}).formatToParts(new Date());
 const year=Number(sp.get('year')||parts.find(x=>x.type==='year').value);
 const month=Number(sp.get('month')||parts.find(x=>x.type==='month').value);
 const period=incomePeriod(year,month);
 if(!period)return send({error:'Periode tidak valid.'},400);
 const {start,end}=period;
 // Read only. If a source fails, do not return a misleading partial total.
 try{
   const pool=getPool();
   const [channelData,shopeeData,shopeeMonth,ttData]=await Promise.all([
    pool.query(channelsSql,[start,end]),
    pool.query(sumSql,[start,end]),
    pool.query("SELECT jumlah_penyesuaian,penyesuaian_neto FROM erp.v_shopee_id_finance_order_created_monthly_v1 WHERE bulan_pesanan_dibuat=$1::date AND channel_code='SHOPEE_ID'",[start]),
    pool.query(ttSql,[start,end])
   ]);
   const shopee=shopeeData.rows[0]||{};
   const components=makeComponents(shopee);
   const tt=new Map(ttData.rows.map(row=>[row.channel_code,row]));
   const channels=channelData.rows.map(r=>{
     const common={code:r.channel_code,name:r.display_name,currency:r.currency_code};
     if(r.channel_code==='SHOPEE_ID')return {...common,...buildShopeeMarketplaceFinance(shopee,shopeeMonth.rows[0],r.orders,components,shopeeFeeTotal(components))};
     if(ttCodes.has(r.channel_code))return {...common,...buildTTMarketplaceFinance(tt.get(r.channel_code),r.channel_code,r.orders)};
     return {...common,orders:Number(r.orders||0),settlementEntries:Number(r.settlement_entries||0),
       settledOrders:Number(r.settled_orders||0),
       gross:r.gross,refunds:r.refunds,fees:r.platform_fees,net:r.released_net,
       convertedIdr:r.converted_idr,convertedOrders:Number(r.converted_orders||0),missingConversion:Number(r.missing_conversion||0),
       adjustment:r.channel_code==='SHOPEE_MY'&&Number(r.settlement_entries)>0?0:null,
       source:r.channel_code==='SHOPEE_MY'?'SHOPEE_MY_INCOME':'MARKETPLACE_SETTLEMENT',
       refundIsInformational:r.channel_code!=='SHOPEE_MY'};
   });
   return send({period:start.slice(0,7),basis:'BULAN_PESANAN_DIBUAT',channels});
 }catch(error){console.error('marketplace-finance overview',error?.code||error?.message);return send({error:'Ringkasan seluruh marketplace belum dapat dimuat. Silakan muat ulang.'},503);}
}

