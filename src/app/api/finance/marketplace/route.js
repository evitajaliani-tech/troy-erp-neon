import {foreignFinanceCtes,convertedFinance} from '../../../../lib/shopee-export-finance.mjs';
import {getPool} from '../../../../lib/db.js';
import {getAuthorizedAccount} from '../../../../lib/guards.js';
import {permittedChannels} from '../../../../lib/account-authorization.mjs';
import {incomePeriod,TT_INCOME_PERIOD_SQL} from '../../../../lib/tt-tp-income-period.mjs';
import {sumSql,makeComponents,shopeeFeeTotal,legacyFeeJoin} from '../../../../lib/shopee-finance-summary-source.mjs';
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
 ),${foreignFinanceCtes},export_master AS (
 SELECT o.channel_code,COUNT(*) FILTER(WHERE NOT EXISTS(SELECT 1 FROM erp.marketplace_settlement_entries e WHERE e.channel_code=o.channel_code AND e.order_no=o.order_no))::int AS without_income
 FROM erp.marketplace_orders o
 WHERE o.channel_code IN ('SHOPEE_MY','SHOPEE_SG') AND o.source_status<>'SOURCE_MISSING'
 AND o.source_order_created_at >= $1::timestamp AND o.source_order_created_at < $2::timestamp
 GROUP BY o.channel_code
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
   s.gross,s.refunds,s.platform_fees,s.released_net,fx.converted_idr,fx.converted_orders,fx.nonzero_orders,fx.matched_nonzero_orders,fx.missing_conversion,fx.rated_orders,fx.missing_component_rates,
   fx.gross_idr,fx.refunds_idr,fx.fees_idr,fx.shipping_idr,fx.admin_idr,fx.adjustment_idr,
   fx.gross_native,fx.refunds_native,fx.fees_native,fx.adjustment_native,COALESCE(em.without_income,0) AS without_income
 FROM erp.marketplace_channels c
 LEFT JOIN orders o ON o.channel_code=c.channel_code
 LEFT JOIN settlement s ON s.channel_code=c.channel_code
 LEFT JOIN export_fx fx ON fx.channel_code=c.channel_code
 LEFT JOIN export_master em ON em.channel_code=c.channel_code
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
// Net-only series uses the same eligibility, date basis and FX matching as the overview.
const historySql=`
 WITH id_orders AS (
 SELECT date_trunc('month',r.order_created_date)::date period, SUM(r.signed_amount) net,COUNT(*) entries
 FROM erp.shopee_id_income_import_rows r
 JOIN erp.shopee_id_income_uploads u ON u.upload_id=r.upload_id AND u.validation_status='VALIDATED'
 ${legacyFeeJoin}
 WHERE r.record_type='ORDER' AND r.order_created_date >= $1::date AND r.order_created_date < $2::date GROUP BY 1
 ), id_adjustments AS (
 SELECT bulan_pesanan_dibuat::date period, SUM(penyesuaian_neto) net,SUM(jumlah_penyesuaian) entries
 FROM erp.v_shopee_id_finance_order_created_monthly_v1 WHERE channel_code='SHOPEE_ID'
 AND bulan_pesanan_dibuat >= $1::date AND bulan_pesanan_dibuat < $2::date GROUP BY 1
 ), id_net AS (
 SELECT period,'SHOPEE_ID'::text channel_code,SUM(net) net_idr,SUM(entries) entries,0::bigint missing
 FROM (SELECT * FROM id_orders UNION ALL SELECT * FROM id_adjustments) b GROUP BY period HAVING SUM(entries)>0
 ), tt_net AS (
 SELECT date_trunc('month',v.original_order_date)::date period,resolved_channel channel_code,
 SUM(net_amount) net_idr,COUNT(*) entries,0::bigint missing
 FROM ${TT_INCOME_PERIOD_SQL} v WHERE v.is_eligible AND v.original_order_date >= $1::date AND v.original_order_date < $2::date GROUP BY 1,2
 ), export_income AS (
 SELECT date_trunc('month',o.source_order_created_at)::date period,e.channel_code,e.order_no,
 SUM(e.released_net_amount) net,COUNT(*) entries
 FROM erp.marketplace_settlement_entries e
 JOIN erp.marketplace_orders o ON o.channel_code=e.channel_code AND o.order_no=e.order_no
 WHERE e.channel_code IN ('SHOPEE_MY','SHOPEE_SG') AND o.source_order_created_at >= $1::timestamp AND o.source_order_created_at < $2::timestamp GROUP BY 1,2,3
 ), export_balance AS (
 SELECT b.channel_code,b.order_no,SUM(b.amount_idr) idr
 FROM erp.shopee_export_balance_conversions b JOIN export_income i USING(channel_code,order_no) GROUP BY 1,2
 ), export_net AS (
 SELECT period,i.channel_code,CASE WHEN COUNT(*) FILTER(WHERE net<>0 OR idr<>0)=0 THEN 0 ELSE SUM(idr) END net_idr,
 SUM(entries) entries,COUNT(*) FILTER(WHERE net<>0 AND idr IS NULL) missing FROM export_income i LEFT JOIN export_balance b USING(channel_code,order_no) GROUP BY 1,2
 )
 SELECT to_char(period,'YYYY-MM') period,channel_code,net_idr,entries,missing FROM (
 SELECT * FROM id_net UNION ALL SELECT * FROM tt_net UNION ALL SELECT * FROM export_net
 ) combined ORDER BY 1,2`;
export async function GET(req){
 const admin=await getAuthorizedAccount();if(admin.error)return admin.error;
 const sp=new URL(req.url).searchParams;
 const view=sp.get('view');
 const visibleChannels=permittedChannels(admin,view==='home'?'dashboard':view==='dashboard'?'finance_dashboard':'marketplace_finance');
 if(!visibleChannels.length)return send({error:'Akun tidak memiliki akses untuk Finance ini.'},403);
 const parts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit'}).formatToParts(new Date());
 const year=Number(sp.get('year')||parts.find(x=>x.type==='year').value);
 const month=Number(sp.get('month')||parts.find(x=>x.type==='month').value);
 const period=incomePeriod(year,month);
 if(!period)return send({error:'Periode tidak valid.'},400);
 const {start,end}=period;
 // Read only. If a source fails, do not return a misleading partial total.
 try{
   const pool=getPool();
   const historyStart=new Date(Date.UTC(year,month-6,1)).toISOString().slice(0,10);
   const trendStart=historyStart<'2026-01-01'?'2026-01-01':historyStart;
   const [channelData,shopeeData,shopeeMonth,ttData,trendData]=await Promise.all([
    pool.query(channelsSql,[start,end]),
    pool.query(sumSql,[start,end]),
    pool.query("SELECT jumlah_penyesuaian,penyesuaian_neto FROM erp.v_shopee_id_finance_order_created_monthly_v1 WHERE bulan_pesanan_dibuat=$1::date AND channel_code='SHOPEE_ID'",[start]),
    pool.query(ttSql,[start,end]),
    sp.get('history')==='1'?pool.query(historySql,[trendStart,end]).catch(error=>{console.error('marketplace-finance trend',error?.code||error?.message);return null;}):Promise.resolve(null)
   ]);
   const shopee=shopeeData.rows[0]||{};
   const components=makeComponents(shopee);
   const tt=new Map(ttData.rows.map(row=>[row.channel_code,row]));
   const channels=channelData.rows.filter(r=>visibleChannels.includes(r.channel_code)).map(r=>{
     const common={code:r.channel_code,name:r.display_name,currency:r.currency_code};
     if(r.channel_code==='SHOPEE_ID')return {...common,...buildShopeeMarketplaceFinance(shopee,shopeeMonth.rows[0],r.orders,components,shopeeFeeTotal(components))};
     if(ttCodes.has(r.channel_code))return {...common,...buildTTMarketplaceFinance(tt.get(r.channel_code),r.channel_code,r.orders)};
     return {...common,orders:Number(r.orders||0),settlementEntries:Number(r.settlement_entries||0),
       settledOrders:Number(r.settled_orders||0),masterWithoutIncome:Number(r.without_income||0),
       gross:['SHOPEE_MY','SHOPEE_SG'].includes(r.channel_code)?r.gross_native:r.gross,refunds:['SHOPEE_MY','SHOPEE_SG'].includes(r.channel_code)?r.refunds_native:r.refunds,fees:['SHOPEE_MY','SHOPEE_SG'].includes(r.channel_code)?r.fees_native:r.platform_fees,net:r.released_net,
       ...convertedFinance(r),
       adjustment:['SHOPEE_MY','SHOPEE_SG'].includes(r.channel_code)?r.adjustment_native:null,
       source:['SHOPEE_MY','SHOPEE_SG'].includes(r.channel_code)?r.channel_code+'_INCOME':'MARKETPLACE_SETTLEMENT',
       refundIsInformational:!['SHOPEE_MY','SHOPEE_SG'].includes(r.channel_code)};
   });
   if(view==='home')return send({channels:channels.map(c=>({code:c.code,
    gross:c.currency==='IDR'?c.gross:(c.missingComponentRates>0?null:c.convertedComponents?.gross),
    net:c.currency==='IDR'?c.net:(c.missingConversion>0?null:c.convertedIdr)}))});
   return send({period:start.slice(0,7),basis:'BULAN_PESANAN_DIBUAT',channels,history:trendData?.rows.filter(r=>visibleChannels.includes(r.channel_code))||null,historyError:sp.get('history')==='1'&&!trendData});
 }catch(error){console.error('marketplace-finance overview',error?.code||error?.message);return send({error:'Ringkasan seluruh marketplace belum dapat dimuat. Silakan muat ulang.'},503);}
}

