import {TT_TP_SAMPLE_MASTER_SQL} from '../../../../lib/tt-tp-finance-samples.mjs';
import {getPool} from '../../../../lib/db.js';
import {assertAdmin} from '../../../../lib/guards.js';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;
const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private,no-store'}});
const channels=new Set(['TIKTOK_TOKOPEDIA','TIKTOK_ID','TOKOPEDIA']);
const categories=new Set(['all','corrections','platform','mall','shipping','dynamic','growth','affiliate','processing','tax','refund','adjustments']);
const numFromSource=key=>{
 const quoted=key.replaceAll("'","''");
 const expression="r.raw_cells->>'"+quoted+"'";
 return "(CASE WHEN ("+expression+") ~ '^-?[0-9]+([.][0-9]+)?$' THEN ("+expression+")::numeric ELSE 0 END)";
};
const financialColumns={
 platform:numFromSource('Biaya komisi platform'),
 mall:numFromSource('Biaya layanan Mall'),
 shipping:numFromSource('Ongkir'),
 dynamic:numFromSource('Komisi dinamis'),
 growth:numFromSource('Biaya layanan Program Growth Xtra'),
 affiliate:'('+[
  'Deposit komisi afiliasi','Komisi Afiliasi','Pengembalian dana komisi afiliasi',
  'Komisi mitra afiliasi','Komisi Mitra TikTok Shop','Komisi Iklan Toko afiliasi',
  'Komisi iklan toko Mitra Afiliasi'].map(numFromSource).join(' + ')+')',
 processing:numFromSource('Biaya pemrosesan pesanan'),
 tax:numFromSource('PPh Pasal 22 dipungut')
};
export async function GET(request){
 const auth=await assertAdmin();if(auth.error)return auth.error;
 const params=new URL(request.url).searchParams;
 const year=Number(params.get('year')),month=Number(params.get('month'));
 const channel=params.get('channel')||'TIKTOK_TOKOPEDIA';
 const category=params.get('category')||'all';
 const transactionType=(params.get('transactionType')||'').trim();
 const sample=params.get('sample')||'ALL';
 const orderNo=(params.get('order')||'').trim();
 const offset=Number(params.get('offset')||'0');
 if(!Number.isInteger(year)||year<2026||year>2100||!Number.isInteger(month)||month<1||month>12
    ||!channels.has(channel)||!categories.has(category)||transactionType.length>120||!['ALL','SAMPLE'].includes(sample)||!/^\d{0,22}$/.test(orderNo)
    ||!Number.isInteger(offset)||offset<0||offset>100000){
  return reply({error:'Filter transaksi tidak valid.'},400);
 }
 const start=year+'-'+String(month).padStart(2,'0')+'-01';
 const next=new Date(Date.UTC(year,month,1));
 const end=next.getUTCFullYear()+'-'+String(next.getUTCMonth()+1).padStart(2,'0')+'-01';
 const amountSelect=Object.entries(financialColumns)
  .map(([key,sql])=>sql+' AS '+key).join(',\n         ');
 const amountSums=Object.keys(financialColumns)
  .map(key=>'SUM('+key+')::numeric AS '+key).join(',\n         ');
 const categoryCases=Object.keys(financialColumns)
  .map(key=>"WHEN '"+key+"' THEN "+key+"<>0").join('\n     ');
 // A financial event is an individual Income workbook row, not an order ID.
 const sql=[
 'WITH included AS MATERIALIZED (',
 ' SELECT v.order_no,v.resolved_channel AS channel_code,v.original_order_date,',
 "        COALESCE(NULLIF(BTRIM(v.source_transaction_type),''),'Tidak diketahui') AS source_transaction_type,",
 '        CASE WHEN '+TT_TP_SAMPLE_MASTER_SQL+' THEN 1 ELSE 0 END AS is_sample,',
 '        COALESCE(v.gross_amount,0) AS gross,COALESCE(v.fee_amount,0) AS fees,',
 '        COALESCE(v.adjustment_amount,0) AS adjustments,',
 '        COALESCE(v.refund_amount,0) AS refund_info,COALESCE(v.net_amount,0) AS net,',
 '        CASE WHEN v.record_kind=\'ORDER\' AND '+TT_TP_SAMPLE_MASTER_SQL+' THEN 0',
 "             WHEN v.record_kind='ORDER_ADJUSTMENT'",
 '           OR (COALESCE(v.gross_amount,0)=0 AND',
 '              (COALESCE(v.fee_amount,0)<>0 OR COALESCE(v.adjustment_amount,0)<>0',
 '               OR COALESCE(v.refund_amount,0)<>0)) THEN 1 ELSE 0 END AS is_correction,',
 '        '+amountSelect,
 ' FROM erp.v_tt_tp_income_order_period_classification v',
 ' JOIN erp.tt_tp_finance_import_rows r USING(upload_id,sheet_name,excel_row_number)',
 ' LEFT JOIN erp.marketplace_orders o ON o.channel_code=v.resolved_channel AND o.order_no=v.order_no',
 ' LEFT JOIN erp.marketplace_order_amounts a ON a.channel_code=o.channel_code AND a.order_no=o.order_no',
 " WHERE v.period_reporting_status='ELIGIBLE_2026'",
 '  AND v.original_order_date >= $1::date AND v.original_order_date < $2::date',
 "  AND ($3::text='TIKTOK_TOKOPEDIA' OR v.resolved_channel=$3)",
 "  AND ($7::text='' OR COALESCE(NULLIF(BTRIM(v.source_transaction_type),''),'Tidak diketahui')=$7)",
 '), by_order AS MATERIALIZED (',
 ' SELECT order_no,channel_code,MIN(original_order_date) AS order_created_date,',
 '        COUNT(*)::int AS transaction_count,SUM(is_correction)::int AS correction_count,',
 '        MAX(is_sample)::int AS is_sample,',
 "        STRING_AGG(DISTINCT source_transaction_type,', ' ORDER BY source_transaction_type) AS source_transaction_types,",
 '        SUM(gross)::numeric AS gross,SUM(fees)::numeric AS fees,',
 '        SUM(adjustments)::numeric AS adjustments,SUM(refund_info)::numeric AS refund_info,',
 '        SUM(net)::numeric AS net,',
 '        SUM(CASE WHEN is_correction=1 THEN net ELSE 0 END)::numeric AS correction_net,',
 '        SUM(CASE WHEN is_correction=0 THEN net ELSE 0 END)::numeric AS primary_net,',
 '        '+amountSums,
 ' FROM included GROUP BY order_no,channel_code',
 '), filtered AS MATERIALIZED (',
 ' SELECT * FROM by_order',
 " WHERE ($4::text='' OR order_no LIKE $4 || '%')",
 " AND ($8::text='ALL' OR ($8::text='SAMPLE' AND is_sample=1))",
 ' AND CASE $5::text',
 "     WHEN 'all' THEN true",
 "     WHEN 'corrections' THEN correction_count>0",
 "     WHEN 'refund' THEN refund_info<>0",
 "     WHEN 'adjustments' THEN adjustments<>0",
 '     '+categoryCases,
 '     ELSE false END',
 ')',
 'SELECT (SELECT COUNT(*)::int FROM filtered) AS total,',
 " (SELECT COALESCE(jsonb_agg(row_to_json(o)),'[]'::jsonb)",
 '  FROM (SELECT * FROM filtered',
 '   ORDER BY order_created_date DESC,order_no DESC,channel_code',
 '   LIMIT 25 OFFSET $6) o) AS orders'
 ].join('\n');
 try{
  const {rows}=await getPool().query(sql,[start,end,channel,orderNo,category,offset,transactionType,sample]);
  return reply({period:start.slice(0,7),channel,category,transactionType,sample,order:orderNo,
    offset,limit:25,total:Number(rows[0]?.total||0),orders:rows[0]?.orders||[],
    source:'INCOME_TIKTOK_TOKOPEDIA',basis:'BULAN_PESANAN_DIBUAT',stagingOnly:true});
 }catch(e){
  console.error('tt-tp finance entries',e?.code||e?.message);
  return reply({error:'Daftar transaksi TikTok–Tokopedia belum dapat dimuat.'},503);
 }
}
