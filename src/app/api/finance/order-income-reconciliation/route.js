import {getPool} from '../../../../lib/db.js';
import {assertAdmin} from '../../../../lib/guards.js';

export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;
const send=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private,no-store'}});
const CHANNELS=new Set(['SHOPEE_ID','TIKTOK_TOKOPEDIA','TIKTOK_ID','TOKOPEDIA']);
const STATUSES=new Set(['ALL','SELESAI','RETUR_REFUND','BATAL','PROSES']);
const MATCHES=new Set(['ALL','ADA_ORDER','HANYA_KOREKSI','INCOME_TANPA_ORDER','TIDAK_ADA_INCOME','SELESAI_TANPA_ORDER','PRIORITAS']);

const shopeeMaster=[
 "SELECT 'SHOPEE_ID'::text AS channel_code,o.order_no,o.ordered_at::date AS order_created_date,",
 " o.source_status AS master_status,",
 " NULLIF(BTRIM(o.cancellation_return_status),'') AS return_status,",
 " NULL::text AS cancellation_return_type",
 "FROM erp.shopee_id_orders o",
 "WHERE o.ordered_at >= $1::timestamp AND o.ordered_at < $2::timestamp"
].join('\n');
const shopeeIncome=[
 "SELECT 'SHOPEE_ID'::text AS channel_code, d.order_no,",
 " COUNT(*)::int AS income_rows,",
 " COUNT(*) FILTER (WHERE d.record_type='ORDER')::int AS order_rows,",
 " COUNT(*) FILTER (WHERE d.record_type='ADJUSTMENT')::int AS adjustment_rows,",
 " 0::int AS correction_rows,",
 " COALESCE(SUM(d.net_cash_effect),0)::numeric AS income_net",
 "FROM erp.v_shopee_id_finance_order_created_detail_v1 d",
 "WHERE d.order_created_date >= $1::date AND d.order_created_date < $2::date",
 "GROUP BY d.order_no"
].join('\n');
const tttpMaster=[
 "SELECT o.channel_code,o.order_no,o.source_order_created_at::date AS order_created_date,",
 " o.source_status AS master_status,NULL::text AS return_status,",
 " NULLIF(BTRIM(o.cancellation_return_type),'') AS cancellation_return_type",
 "FROM erp.marketplace_orders o",
 "WHERE o.channel_code IN ('TIKTOK_ID','TOKOPEDIA')",
 " AND o.source_order_created_at >= $1::timestamp",
 " AND o.source_order_created_at < $2::timestamp",
 " AND ($3::text='TIKTOK_TOKOPEDIA' OR o.channel_code=$3)"
].join('\n');
const tttpIncome=[
 "SELECT v.resolved_channel AS channel_code, v.order_no,",
 " COUNT(*)::int AS income_rows,",
 " COUNT(*) FILTER (WHERE v.record_kind='ORDER' AND COALESCE(v.gross_amount,0)<>0)::int AS order_rows,",
 " COUNT(*) FILTER (WHERE v.record_kind='ORDER_ADJUSTMENT')::int AS adjustment_rows,",
 " COUNT(*) FILTER (WHERE v.record_kind='ORDER' AND COALESCE(v.gross_amount,0)=0",
 " AND (COALESCE(v.fee_amount,0)<>0 OR COALESCE(v.adjustment_amount,0)<>0",
 " OR COALESCE(v.refund_amount,0)<>0))::int AS correction_rows,",
 " COALESCE(SUM(v.net_amount),0)::numeric AS income_net",
 "FROM erp.v_tt_tp_income_order_period_classification v",
 "WHERE v.period_reporting_status='ELIGIBLE_2026'",
 " AND v.original_order_date >= $1::date AND v.original_order_date < $2::date",
 " AND ($3::text='TIKTOK_TOKOPEDIA' OR v.resolved_channel=$3)",
 "GROUP BY v.resolved_channel,v.order_no"
].join('\n');

const classification=[
 "SELECT m.*,",
 " COALESCE(i.income_rows,0)::int AS income_rows,",
 " COALESCE(i.order_rows,0)::int AS order_rows,",
 " COALESCE(i.adjustment_rows,0)::int AS adjustment_rows,",
 " COALESCE(i.correction_rows,0)::int AS correction_rows,",
 " COALESCE(i.income_net,0)::numeric AS income_net,",
 " CASE",
 "  WHEN LOWER(BTRIM(m.master_status)) IN ('batal','dibatalkan') THEN 'BATAL'",
 "  WHEN LOWER(COALESCE(m.cancellation_return_type,''))='return/refund'",
 "   OR LOWER(COALESCE(m.return_status,'')) IN (",
 "    'permintaan disetujui','masalah diselesaikan','pengembalian sedang diproses',",
 "    'pengembalian diproses','permintaan menunggu','sedang divalidasi') THEN 'RETUR_REFUND'",
 "  WHEN LOWER(BTRIM(m.master_status))='selesai' THEN 'SELESAI'",
 "  ELSE 'PROSES' END AS status_group,",
 " CASE",
 "  WHEN COALESCE(i.order_rows,0)>0 THEN 'ADA_ORDER'",
 "  WHEN COALESCE(i.adjustment_rows,0)>0 OR COALESCE(i.correction_rows,0)>0 THEN 'HANYA_KOREKSI'",
 "  WHEN COALESCE(i.income_rows,0)>0 THEN 'INCOME_TANPA_ORDER'",
 "  ELSE 'TIDAK_ADA_INCOME' END AS income_group",
 "FROM master m LEFT JOIN income i ON i.order_no=m.order_no AND i.channel_code=m.channel_code"
].join('\n');

function buildSummaryQuery(channel){
 const isShopee=channel==='SHOPEE_ID';
 const master=isShopee?shopeeMaster:tttpMaster;
 const income=isShopee?shopeeIncome:tttpIncome;
 return [
  'WITH master AS MATERIALIZED (',master, '), income AS MATERIALIZED (',income,
  '), joined AS MATERIALIZED (',classification,
  '), filtered AS MATERIALIZED (',
  ' SELECT * FROM joined',
  " WHERE ($4::text='ALL' OR status_group=$4)",
  ' AND CASE $5::text',
  "   WHEN 'ALL' THEN true",
  "   WHEN 'ADA_ORDER' THEN income_group='ADA_ORDER'",
  "   WHEN 'HANYA_KOREKSI' THEN income_group='HANYA_KOREKSI'",
  "   WHEN 'INCOME_TANPA_ORDER' THEN income_group='INCOME_TANPA_ORDER'",
  "   WHEN 'TIDAK_ADA_INCOME' THEN income_group='TIDAK_ADA_INCOME'",
  "   WHEN 'SELESAI_TANPA_ORDER' THEN LOWER(BTRIM(master_status))='selesai' AND order_rows=0",
  "   WHEN 'PRIORITAS' THEN ((status_group IN ('SELESAI','RETUR_REFUND') AND order_rows=0)",
  "      OR (status_group='BATAL' AND income_rows>0))",
  '   ELSE false END',
  " AND ($6::text='' OR order_no ILIKE $6 || '%')",
  ')',
  'SELECT',
  ' (SELECT row_to_json(s) FROM (SELECT',
  '   COUNT(*)::int AS "masterOrders",',
  '   COUNT(*) FILTER (WHERE LOWER(BTRIM(master_status))=\'selesai\')::int AS "completedOrders",',
  '   COUNT(*) FILTER (WHERE status_group=\'RETUR_REFUND\')::int AS "returnRefundOrders",',
  '   COUNT(*) FILTER (WHERE status_group=\'BATAL\')::int AS "canceledOrders",',
  '   COUNT(*) FILTER (WHERE income_rows>0)::int AS "withIncome",',
  '   COUNT(*) FILTER (WHERE income_rows=0)::int AS "withoutIncome",',
  '   COUNT(*) FILTER (WHERE order_rows>0)::int AS "withOrder",',
  '   COUNT(*) FILTER (WHERE income_group=\'HANYA_KOREKSI\')::int AS "correctionsOnly",',
  '   COUNT(*) FILTER (WHERE income_group=\'INCOME_TANPA_ORDER\')::int AS "otherIncomeOnly",',
  '   COUNT(*) FILTER (WHERE LOWER(BTRIM(master_status))=\'selesai\' AND order_rows=0)::int AS "completedWithoutOrder",',
  '   COUNT(*) FILTER (WHERE LOWER(BTRIM(master_status))=\'selesai\' AND income_rows=0)::int AS "completedWithoutIncome",',
  '   COUNT(*) FILTER (WHERE status_group=\'RETUR_REFUND\' AND order_rows=0)::int AS "returnWithoutOrder",',
  '   COUNT(*) FILTER (WHERE status_group=\'BATAL\' AND income_rows>0)::int AS "cancelWithIncome",',
  '   COUNT(*) FILTER (WHERE status_group=\'PROSES\' AND income_rows=0)::int AS "processWithoutIncome",',
  '   COUNT(*) FILTER (WHERE (status_group IN (\'SELESAI\',\'RETUR_REFUND\') AND order_rows=0)',
  '      OR (status_group=\'BATAL\' AND income_rows>0))::int AS "needsReview"',
  '  FROM joined) s) AS summary,',
  ' (SELECT COUNT(*)::int FROM filtered) AS "filteredCount",',
  ' (SELECT COALESCE(jsonb_agg(row_to_json(x)),\'[]\'::jsonb)',
  '  FROM (SELECT channel_code,order_no,order_created_date,master_status,return_status,',
  '               cancellation_return_type,status_group,income_group,income_rows,',
  '               order_rows,adjustment_rows,correction_rows,income_net',
  '        FROM filtered ORDER BY order_created_date DESC,order_no DESC,channel_code',
  '        LIMIT 25 OFFSET $7) x) AS orders'
 ].join('\n');
}
const DETAIL_SHOPEE=[
 "SELECT d.source_row_id::text AS id,d.record_type AS record_kind,",
 " COALESCE(d.source_fields->>'adjustmentType',d.record_type) AS transaction_type,",
 " d.order_no,d.released_date::text AS source_payment_date,",
 " COALESCE(d.gross_product,0) AS gross,COALESCE(d.net_cash_effect,0) AS net,",
 " COALESCE(d.adjustment_net,0) AS adjustment,",
 " d.period_mapping_status AS mapping_status",
 "FROM erp.v_shopee_id_finance_order_created_detail_v1 d",
 "WHERE d.order_no=$1 AND d.order_created_date >= $2::date",
 " AND d.order_created_date < $3::date",
 "ORDER BY d.released_date NULLS LAST,d.source_row_id LIMIT 101"
].join('\n');
const DETAIL_TTTP=[
 "SELECT CONCAT(v.upload_id,':',v.sheet_name,':',v.excel_row_number) AS id,",
 " v.record_kind,",
 " CASE WHEN v.record_kind='ORDER' AND COALESCE(v.gross_amount,0)=0",
 "     AND (COALESCE(v.fee_amount,0)<>0 OR COALESCE(v.refund_amount,0)<>0",
 "          OR COALESCE(v.adjustment_amount,0)<>0) THEN 'Koreksi komponen'",
 "      ELSE v.source_transaction_type END AS transaction_type,",
 " v.order_no, r.raw_cells->>'Waktu pembayaran pesanan' AS source_payment_date,",
 " COALESCE(v.gross_amount,0) AS gross,COALESCE(v.net_amount,0) AS net,",
 " COALESCE(v.adjustment_amount,0) AS adjustment,",
 " v.period_reporting_status AS mapping_status",
 "FROM erp.v_tt_tp_income_order_period_classification v",
 "JOIN erp.tt_tp_finance_import_rows r USING(upload_id,sheet_name,excel_row_number)",
 "WHERE v.order_no=$1 AND v.original_order_date >= $2::date",
 " AND v.original_order_date < $3::date",
 " AND v.period_reporting_status='ELIGIBLE_2026'",
 " AND ($4::text='TIKTOK_TOKOPEDIA' OR v.resolved_channel=$4)",
 "ORDER BY source_payment_date,v.excel_row_number LIMIT 101"
].join('\n');

export async function GET(request){
 const gate=await assertAdmin();if(gate.error)return gate.error;
 const params=new URL(request.url).searchParams;
 const year=Number(params.get('year')),month=Number(params.get('month'));
 const channel=params.get('channel')||'TIKTOK_TOKOPEDIA';
 const status=params.get('status')||'ALL',income=params.get('income')||'ALL';
 const order=(params.get('order')||'').trim(),offset=Number(params.get('offset')||'0');
 const kind=params.get('kind')||'overview';
 if(!Number.isInteger(year)||year<2026||year>2100||!Number.isInteger(month)||month<1||month>12
   ||!CHANNELS.has(channel)||!STATUSES.has(status)||!MATCHES.has(income)
   ||!Number.isInteger(offset)||offset<0||offset>100000
   ||!['overview','detail'].includes(kind)||!/^[a-z0-9-]{0,30}$/i.test(order)){
  return send({error:'Filter rekonsiliasi tidak valid.'},400);
 }
 if(kind==='detail'&&!order)return send({error:'Nomor pesanan wajib diisi untuk membuka detail.'},400);
 const start=year+'-'+String(month).padStart(2,'0')+'-01';
 const next=new Date(Date.UTC(year,month,1));
 const end=next.getUTCFullYear()+'-'+String(next.getUTCMonth()+1).padStart(2,'0')+'-01';
 try{
  if(kind==='detail'){
   const shopee=channel==='SHOPEE_ID';
   const {rows}=await getPool().query(shopee?DETAIL_SHOPEE:DETAIL_TTTP,
     shopee?[order,start,end]:[order,start,end,channel]);
   if(rows.length>100)return send({error:'Lebih dari 100 transaksi untuk pesanan ini; perlu penelusuran khusus.'},409);
   return send({orderNo:order,channel,events:rows,originalMonth:start.slice(0,7),readOnly:true});
  }
  const sql=buildSummaryQuery(channel);
  const {rows}=await getPool().query(sql,[start,end,channel,status,income,order,offset]);
  return send({basis:'BULAN_PESANAN_DIBUAT',channel,period:start.slice(0,7),
    summary:rows[0]?.summary||null,filteredCount:rows[0]?.filteredCount||0,
    orders:rows[0]?.orders||[],status,income,offset,limit:25,
    note:'Pencocokan terhadap Income yang telah terimpor, bukan konfirmasi mutlak pembayaran.',
    readOnly:true});
 }catch(e){
  console.error('order income reconciliation',e?.code||e?.message);
  return send({error:'Rekonsiliasi pesanan dan Income belum dapat dimuat.'},503);
 }
}
