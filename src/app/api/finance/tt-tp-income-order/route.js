import {TT_TP_SAMPLE_MASTER_SQL} from '../../../../lib/tt-tp-finance-samples.mjs';
import {getPool} from '../../../../lib/db.js';
import {assertAdmin} from '../../../../lib/guards.js';
import {groupIncomeFinanceEvents} from '../../../../lib/tt-tp-income-corrections.mjs';
import {validOrderMonth} from '../../../../lib/finance-order-month.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;
const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private,no-store'}});
const channels=new Set(['TIKTOK_ID','TOKOPEDIA']);
export async function GET(request){
 const auth=await assertAdmin();if(auth.error)return auth.error;
 const params=new URL(request.url).searchParams;
 const orderNo=String(params.get('orderNo')||'').trim();
 const channel=String(params.get('channel')||'').trim();
 const month=params.get('month');
 if(month!==null&&!validOrderMonth(month))return reply({error:'Bulan pesanan tidak valid.'},400);
 if(!/^\d{16,22}$/.test(orderNo))return reply({error:'Masukkan nomor pesanan TikTok atau Tokopedia yang valid (16–22 digit).'},400);
 if(channel && !channels.has(channel))return reply({error:'Channel tidak valid.'},400);
 try{
  const {rows}=await getPool().query(`
   SELECT r.upload_id,r.sheet_name,r.excel_row_number,r.order_no,v.resolved_channel AS source_channel,
          r.source_transaction_id,r.related_order_no,r.source_transaction_type,r.record_kind,
          r.gross_amount,r.fee_amount,r.adjustment_amount,r.refund_amount,r.net_amount,r.raw_cells,
          u.file_name,u.upload_status,
          v.original_order_date::text AS original_order_date,v.original_date_source,v.period_reporting_status,
          v.master_or_verified_created_at::time::text AS original_order_time,
          v.include_in_order_month_2026,
          CASE WHEN ${TT_TP_SAMPLE_MASTER_SQL} THEN true ELSE false END AS is_sample_gratis
   FROM erp.tt_tp_finance_import_rows r
   JOIN erp.tt_tp_finance_uploads u ON u.upload_id=r.upload_id
   JOIN erp.v_tt_tp_income_order_period_classification v
     ON v.upload_id=r.upload_id AND v.sheet_name=r.sheet_name
       AND v.excel_row_number=r.excel_row_number
   LEFT JOIN erp.marketplace_orders o ON o.channel_code=v.resolved_channel AND o.order_no=r.order_no
   LEFT JOIN erp.marketplace_order_amounts a ON a.channel_code=o.channel_code AND a.order_no=o.order_no
   WHERE r.order_no=$1 AND v.order_no=$1 AND v.resolved_channel IN ('TIKTOK_ID','TOKOPEDIA')
     AND ($2::text='' OR v.resolved_channel=$2)
     AND v.period_reporting_status IN ('ELIGIBLE_2026','PENDING_MASTER_SYNC','NEEDS_REVIEW')
     AND v.original_order_date >= DATE '2026-01-01'
     AND ($3::date IS NULL OR (v.original_order_date >= $3::date
          AND v.original_order_date < $3::date + INTERVAL '1 month'))
   ORDER BY r.raw_cells->>'Waktu pembayaran pesanan',u.file_name,r.excel_row_number
   LIMIT 501
  `,[orderNo,channel,month?month+'-01':null]);
  if(rows.length>500)return reply({error:'Pesanan memiliki lebih dari 500 transaksi. Gunakan pemeriksaan data khusus.'},409);
  const result=groupIncomeFinanceEvents(rows);
  const statuses=[...new Set(rows.map(row=>row.period_reporting_status||'NEEDS_MAPPING'))];
  return reply({orderNo,channels:[...new Set(rows.map(row=>row.source_channel))],
    originalOrderDate:rows[0]?.original_order_date||null,
    originalOrderTime:rows[0]?.original_order_time||null,
    originalDateSource:rows[0]?.original_date_source||null,
    periodStatuses:statuses,
    stagingOnly:true,postingStatus:'BELUM_DIPOSTING',...result});
 }catch(e){console.error('tt-tp correction details',e?.code||e?.message);return reply({error:'Rincian Income TikTok–Tokopedia belum dapat dimuat.'},503);}
}
