import {getPool} from '../../../../lib/db.js';
import {readMonthlyKpi} from '../../../../lib/marketplace-summary.mjs';
import {assertAdmin} from '../../../../lib/guards.js';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;
const respond=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
const N=x=>Number(x||0);
const metric=()=>({value:0,order_ids:0});
const empty=()=>({
 orders:metric(),units:metric(),completed:metric(),cancelled:metric(),
 return_full:metric(),return_partial:metric(),in_process:metric(),
 needs_verification:{units:0,order_ids:0}
});
const date=(y,m)=>y+'-'+String(m).padStart(2,'0')+'-01';
function currentMonth(){
 const parts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit'}).formatToParts(new Date());
 return parts.find(x=>x.type==='year').value+'-'+parts.find(x=>x.type==='month').value;
}
export async function GET(request){
 const admin=await assertAdmin();if(admin.error)return admin.error;
 const params=new URL(request.url).searchParams;
 const period=(params.get('month')||currentMonth()).trim();
 const reason=(params.get('cancellation_reason')||'').trim().slice(0,300);
 if(!/^20\d\d-(0[1-9]|1[0-2])$/.test(period))return respond({error:'Bulan atau tahun tidak valid.'},400);
 const y=Number(period.slice(0,4)),m=Number(period.slice(5,7));
 const prev=new Date(Date.UTC(y,m-2,1)),next=new Date(Date.UTC(y,m,1));
 const previousStart=date(prev.getUTCFullYear(),prev.getUTCMonth()+1);
 const currentStart=date(y,m);
 const nextStart=date(next.getUTCFullYear(),next.getUTCMonth()+1);
 const args=[previousStart,nextStart,currentStart];
 const filters=["o.ordered_at >= $1::timestamp","o.ordered_at < $2::timestamp"];
 if(reason){args.push(reason);filters.push('o.cancellation_reason = $'+args.length);}
 const sql=[
  'WITH sku AS (',
   'SELECT o.order_no,o.source_status,o.ordered_at,i.quantity,i.returned_quantity,',
   "LOWER(BTRIM(COALESCE(NULLIF(BTRIM(i.source_return_status),''),NULLIF(BTRIM(o.cancellation_return_status),''),''))) AS case_status",
   'FROM erp.shopee_id_orders o',
   'LEFT JOIN erp.shopee_id_order_items i ON i.order_no=o.order_no',
   'WHERE '+filters.join(' AND '),
  '), per_order AS (',
   "SELECT CASE WHEN ordered_at >= $3::timestamp THEN 'current' ELSE 'previous' END AS period,",
   'order_no,source_status,COALESCE(SUM(quantity),0)::bigint AS units,',
   "COALESCE(SUM(CASE WHEN returned_quantity>0 AND case_status IN ('permintaan disetujui','masalah diselesaikan') THEN LEAST(returned_quantity,COALESCE(quantity,0)) ELSE 0 END),0)::bigint AS approved_units,",
   "COALESCE(SUM(CASE WHEN returned_quantity>0 AND case_status IN ('pengembalian sedang diproses','pengembalian diproses','permintaan menunggu') THEN LEAST(returned_quantity,COALESCE(quantity,0)) ELSE 0 END),0)::bigint AS processing_units,",
   "COALESCE(SUM(CASE WHEN returned_quantity>0 AND case_status NOT IN ('permintaan disetujui','masalah diselesaikan','pengembalian sedang diproses','pengembalian diproses','permintaan menunggu','ditolak','permintaan ditolak','pengajuan ditolak','tidak disetujui','gagal') THEN returned_quantity ELSE 0 END),0)::bigint AS unverified_units",
   'FROM sku GROUP BY 1,order_no,source_status',
  ') SELECT period,COUNT(*)::bigint AS orders,',
   'COALESCE(SUM(units),0)::bigint AS units,',
   'COUNT(*) FILTER(WHERE units>0)::bigint AS unit_order_ids,',
   "COALESCE(SUM(CASE WHEN LOWER(BTRIM(source_status))='selesai' THEN GREATEST(units-approved_units,0) ELSE 0 END),0)::bigint AS completed_units,",
   "COUNT(*) FILTER(WHERE LOWER(BTRIM(source_status))='selesai' AND approved_units=0 AND processing_units=0)::bigint AS completed_order_ids,",
   "COALESCE(SUM(CASE WHEN LOWER(BTRIM(source_status))='batal' THEN units ELSE 0 END),0)::bigint AS cancelled_units,",
   "COUNT(*) FILTER(WHERE LOWER(BTRIM(source_status))='batal' AND approved_units=0 AND processing_units=0)::bigint AS cancelled_order_ids,",
   'COALESCE(SUM(approved_units) FILTER(WHERE approved_units=units AND units>0),0)::bigint AS full_units,',
   'COUNT(*) FILTER(WHERE approved_units=units AND units>0)::bigint AS full_order_ids,',
   'COALESCE(SUM(approved_units) FILTER(WHERE approved_units>0 AND approved_units<units),0)::bigint AS partial_units,',
   'COUNT(*) FILTER(WHERE approved_units>0 AND approved_units<units)::bigint AS partial_order_ids,',
   'COALESCE(SUM(processing_units),0)::bigint AS processing_units,',
   'COUNT(*) FILTER(WHERE processing_units>0)::bigint AS processing_order_ids,',
   'COALESCE(SUM(unverified_units),0)::bigint AS unverified_units,',
   'COUNT(*) FILTER(WHERE unverified_units>0)::bigint AS unverified_order_ids,',
   'COUNT(*) FILTER(WHERE (approved_units+processing_units+unverified_units)>units)::bigint AS invalid_order_ids',
   'FROM per_order GROUP BY period ORDER BY period'
 ].join(' ');
 try{
  const db=getPool();
  const cached=await readMonthlyKpi(db,{from:previousStart,to:nextStart,current:currentStart,channels:['SHOPEE_ID'],reason});
  const rows=cached?cached.map(r=>({...r,completed_units:r.completed,cancelled_units:r.cancelled,full_units:r.return_full,partial_units:r.return_partial,processing_units:r.in_process,processing_order_ids:r.pending_order_ids,invalid_order_ids:r.invalid_orders})):(await db.query(sql,args)).rows;
  const periods={current:empty(),previous:empty()};
  for(const row of rows){
   const v=periods[row.period];if(!v)continue;
   if(N(row.invalid_order_ids)>0 || N(row.full_units)+N(row.partial_units)>N(row.units)){
    return respond({error:'Terdapat jumlah retur yang perlu diverifikasi.'},409);
   }
   v.orders={value:N(row.orders),order_ids:N(row.orders)};
   v.units={value:N(row.units),order_ids:N(row.unit_order_ids)};
   v.completed={value:N(row.completed_units),order_ids:N(row.completed_order_ids)};
   v.cancelled={value:N(row.cancelled_units),order_ids:N(row.cancelled_order_ids)};
   v.return_full={value:N(row.full_units),order_ids:N(row.full_order_ids)};
   v.return_partial={value:N(row.partial_units),order_ids:N(row.partial_order_ids)};
   v.in_process={value:N(row.processing_units),order_ids:N(row.processing_order_ids)};
   v.needs_verification={units:N(row.unverified_units),order_ids:N(row.unverified_order_ids)};
  }
  return respond({
   month:period,previousPeriod:previousStart.slice(0,7),cancellationReason:reason,
   previousHasOrders:periods.previous.orders.value>0,
   current:periods.current,previous:periods.previous,
   rule:'APPROVED_VS_PROCESSING_VS_UNKNOWN;ORDER_ID_UNIQUE;SKU_UNIT_COUNTS'
  });
 }catch(error){
  console.error('SHOPEE_RETURN_STATUS_SUMMARY',error?.code||'',error?.message||'');
  return respond({error:'Gagal memuat ringkasan status retur Shopee.'},500);
 }
}
