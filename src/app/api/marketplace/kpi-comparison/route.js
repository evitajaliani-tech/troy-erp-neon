import {getPool} from '../../../../lib/db.js';
import {readMonthlyKpi} from '../../../../lib/marketplace-summary.mjs';
import {assertAdmin} from '../../../../lib/guards.js';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;
const send=(x,status=200)=>Response.json(x,{status,headers:{'Cache-Control':'no-store'}});
const allowed=new Set(['ALL','TIKTOK_ID','TOKOPEDIA']);
const num=x=>Number(x||0);
const empty=()=>({orders:{value:0,order_ids:0},units:{value:0,order_ids:0},completed:{value:0,order_ids:0},cancelled:{value:0,order_ids:0},return_full:{value:0,order_ids:0},return_partial:{value:0,order_ids:0},return_units:{value:0,order_ids:0},in_process:{value:0,order_ids:0}});
const mkdate=(y,m)=>y+'-'+String(m).padStart(2,'0')+'-01';
export async function GET(request){
 const admin=await assertAdmin();if(admin.error)return admin.error;
 const sp=new URL(request.url).searchParams;
 const channel=sp.get('channel')||'ALL';if(!allowed.has(channel))return send({error:'Marketplace tidak valid.'},400);
 const now=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit'}).formatToParts(new Date());
 const year=Number(sp.get('year')||now.find(x=>x.type==='year').value);
 const month=Number(sp.get('month')||now.find(x=>x.type==='month').value);
 const reason=(sp.get('reason')||'').trim().slice(0,300);
 if(!Number.isInteger(year)||year<2020||year>2100||!Number.isInteger(month)||month<1||month>12)return send({error:'Bulan/Tahun tidak valid.'},400);
 const previous=new Date(Date.UTC(year,month-2,1)),next=new Date(Date.UTC(year,month,1));
 const previousStart=mkdate(previous.getUTCFullYear(),previous.getUTCMonth()+1);
 const currentStart=mkdate(year,month);
 const end=mkdate(next.getUTCFullYear(),next.getUTCMonth()+1);
 const args=[previousStart,end,currentStart];
 const conditions=["o.channel_code IN ('TIKTOK_ID','TOKOPEDIA')","o.source_order_created_at >= $1::timestamp","o.source_order_created_at < $2::timestamp"];
 if(channel!=='ALL'){args.push(channel);conditions.push('o.channel_code=$'+args.length)}
 if(reason){args.push(reason);conditions.push('o.cancellation_reason=$'+args.length)}
 const sql=[
 "WITH orders AS (",
 "SELECT o.channel_code,o.order_no,",
 "CASE WHEN o.source_order_created_at>=$3::timestamp THEN 'current' ELSE 'previous' END period",
 "FROM erp.marketplace_orders o WHERE "+conditions.join(' AND ')+"),",
 "per_order AS (SELECT x.period,x.channel_code,x.order_no,",
 "COALESCE(SUM(c.source_quantity),0)::bigint units,",
 "COALESCE(SUM(c.finished_units),0)::bigint completed,",
 "COALESCE(SUM(c.canceled_units),0)::bigint cancelled,",
 "COALESCE(SUM(c.returned_units),0)::bigint returns,COALESCE(SUM(c.pending_units),0)::bigint pending",
 "FROM orders x LEFT JOIN LATERAL (",
 "SELECT source_quantity,finished_units,canceled_units,returned_units,pending_units",
 "FROM erp.v_tt_tp_order_unit_effective c WHERE c.channel_code=x.channel_code AND c.order_no=x.order_no OFFSET 0",
 ") c ON true",
 "GROUP BY x.period,x.channel_code,x.order_no)",
 "SELECT period,COUNT(*)::bigint orders,",
 "COALESCE(SUM(units),0)::bigint units,COUNT(*) FILTER(WHERE units>0)::bigint unit_order_ids,",
 "COALESCE(SUM(completed),0)::bigint completed,",
 "COUNT(*) FILTER(WHERE completed>0 AND cancelled=0 AND returns=0 AND pending=0)::bigint completed_order_ids,",
 "COALESCE(SUM(cancelled),0)::bigint cancelled,",
 "COUNT(*) FILTER(WHERE cancelled>0 AND returns=0)::bigint cancelled_order_ids,",
 "COALESCE(SUM(returns),0)::bigint return_units,",
 "COALESCE(SUM(pending),0)::bigint in_process,COUNT(*) FILTER(WHERE pending>0)::bigint pending_order_ids,",
 "COALESCE(SUM(returns) FILTER(WHERE returns=units AND units>0),0)::bigint return_full,",
 "COUNT(*) FILTER(WHERE returns=units AND units>0)::bigint full_order_ids,",
 "COALESCE(SUM(returns) FILTER(WHERE returns>0 AND returns<units),0)::bigint return_partial,",
 "COUNT(*) FILTER(WHERE returns>0 AND returns<units)::bigint partial_order_ids,",
 "COUNT(*) FILTER(WHERE returns>units)::bigint invalid_orders",
 "FROM per_order GROUP BY period"
 ].join(' ');
 try{
  const db=getPool();
  const rows=await readMonthlyKpi(db,{from:previousStart,to:end,current:currentStart,channels:channel==='ALL'?['TIKTOK_ID','TOKOPEDIA']:[channel],reason})??(await db.query(sql,args)).rows;
  const result={current:empty(),previous:empty()};
  for(const r of rows){
   const v=result[r.period];if(!v)continue;
   if(num(r.invalid_orders)>0||num(r.return_full)+num(r.return_partial)!==num(r.return_units)){
    return send({error:'Data Return/Refund membutuhkan verifikasi kuantitas.'},409);
   }
   v.orders={value:num(r.orders),order_ids:num(r.orders)};
   v.units={value:num(r.units),order_ids:num(r.unit_order_ids)};
   v.completed={value:num(r.completed),order_ids:num(r.completed_order_ids)};
   v.cancelled={value:num(r.cancelled),order_ids:num(r.cancelled_order_ids)};
   v.return_full={value:num(r.return_full),order_ids:num(r.full_order_ids)};
   v.return_partial={value:num(r.return_partial),order_ids:num(r.partial_order_ids)};
   v.return_units={value:num(r.return_units),order_ids:num(r.full_order_ids)+num(r.partial_order_ids)};
   v.in_process={value:num(r.in_process),order_ids:num(r.pending_order_ids)};
  }
  return send({year,month,channel,reason,currentPeriod:currentStart.slice(0,7),
   previousPeriod:previousStart.slice(0,7),previousHasOrders:result.previous.orders.value>0,
   current:result.current,previous:result.previous,basis:'ORDER_ID_FULL_VS_PARTIAL;UNITS_PER_SKU'});
 }catch(error){console.error('KPI_REFUND_SPLIT',error?.code||'',error?.message||'');return send({error:'Gagal memuat perbandingan unit.'},500)}
}
