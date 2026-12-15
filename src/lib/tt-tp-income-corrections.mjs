import {buildTTFinanceComponentTree} from './tt-tp-finance-components.mjs';
// Read-only Income transaction grouping for TikTok + Tokopedia Marketplace Finance.
// Every workbook row remains a distinct financial event, even when IDs repeat.
const FEE_KEYS = [
 'Biaya komisi platform','Biaya layanan Mall','Ongkir','Komisi dinamis',
 'Biaya layanan Program Growth Xtra','Biaya pemrosesan pesanan','PPh Pasal 22 dipungut',
 'Deposit komisi afiliasi','Komisi Afiliasi','Pengembalian dana komisi afiliasi',
 'Komisi mitra afiliasi','Komisi Mitra TikTok Shop','Komisi Iklan Toko afiliasi',
 'Komisi iklan toko Mitra Afiliasi','Biaya Pembayaran','Biaya asuransi',
 'Biaya layanan pre-order','Biaya program PayLater','Biaya Dilayani Tokopedia',
 'Biaya penanganan Dilayani Tokopedia','Biaya layanan khusus platform',
 'Biaya layanan Khusus LIVE','Biaya layanan Program EAMS',
 'Biaya layanan Program Ongkos Kirim','Biaya layanan Program Ongkos Kirim Plus',
 'Biaya layanan Growth Xtra Program Super','Biaya layanan Brands Crazy Deal/Flash Sale',
 'Biaya layanan penginstalan','Biaya Pengoptimalan Penjualan Bersih (NSO)',
 'Biaya pemasaran Autopilot Bisnis AI','Biaya sumber daya campaign',
 'Biaya produk sesuai jarak dari Program Horison+',
 'Biaya pengiriman sesuai jarak dari Program Horison+',
 'Program layanan terkelola (Biaya per pesanan)',
 'Program layanan terkelola (Pajak penjualan)'
];
const SHIPPING_KEYS = [
 'Ongkir yang ditalangi penyedia jasa logistik',
 'Ongkir yang ditanggung platform','Ongkir yang ditanggung pembeli',
 'Diskon ongkir dari penjual','Subsidi ongkir','Biaya layanan logistik',
 'Pengembalian ongkir yang dibayar pembeli','Ongkir pesanan gagal kirim',
 'Ongkir pengembalian barang (yang ditanggung pembeli)',
 'Ongkir pengembalian barang karena kesalahan pembeli',
 'Ongkir penggantian (ditanggung pembeli)','Ongkir penukaran (ditanggung pembeli)'
];
const INCOME_KEYS = [
 'Subtotal sebelum diskon','Diskon penjual','Subtotal setelah diskon penjual',
 'Pengembalian dana pembeli','Total pengembalian dana setelah diskon'
];
export function ttMoney(value){
 const n=Number(value??0);
 if(!Number.isFinite(n))throw Error('Angka Income tidak valid.');
 return n;
}
function componentList(raw,keys){
 return keys.filter(k=>Object.prototype.hasOwnProperty.call(raw,k) && ttMoney(raw[k])!==0)
   .map(label=>({label,amount:ttMoney(raw[label])}));
}
export function classifyIncomeEvent(row){
 const gross=ttMoney(row.gross_amount);
 const fees=ttMoney(row.fee_amount);
 const adjustment=ttMoney(row.adjustment_amount);
 const refund=ttMoney(row.refund_amount);
 // Sample Gratis remains an original Pesanan financial event despite Rp0 revenue.
 if(row.record_kind==='ORDER' && row.is_sample_gratis===true)return 'PRIMARY';
 return row.record_kind==='ORDER_ADJUSTMENT' ||
   (gross===0 && (fees!==0 || adjustment!==0 || refund!==0))
   ? 'CORRECTION' : 'PRIMARY';
}
export function buildIncomeFinanceEvent(row){
 const raw=row.raw_cells||{};
 const gross=ttMoney(row.gross_amount),fees=ttMoney(row.fee_amount);
 const adjustment=ttMoney(row.adjustment_amount),net=ttMoney(row.net_amount);
 const refund=ttMoney(row.refund_amount);
 const group=classifyIncomeEvent(row);
 const feeComponents=componentList(raw,FEE_KEYS);
 const feeComponentDifference=fees-feeComponents.reduce((sum,c)=>sum+c.amount,0);
 const affiliateCorrection=ttMoney(raw['Komisi Afiliasi'])!==0 &&
   ttMoney(raw['Pengembalian dana komisi afiliasi'])!==0;
 const label=row.record_kind==='ORDER' && row.is_sample_gratis===true
  ? 'Pesanan Sample Gratis'
  : group==='CORRECTION'
  ? row.record_kind==='ORDER_ADJUSTMENT'
    ? (row.source_transaction_type||'Penyesuaian Terkait Pesanan')
    : affiliateCorrection?'Koreksi Komisi Afiliasi':'Koreksi Komponen Keuangan'
  : gross>0?'Transaksi Utama':gross<0?'Pengembalian / Penyelesaian':'Transaksi Pesanan';
 return {
   id:String(row.upload_id)+':'+String(row.sheet_name)+':'+String(row.excel_row_number),
   uploadId:String(row.upload_id),sheetName:String(row.sheet_name),
   excelRowNumber:Number(row.excel_row_number),
   sourceTransactionId:row.source_transaction_id||null,
   transactionType:row.source_transaction_type||null,
   orderNo:row.order_no,channel:row.source_channel,
   group,label,
   orderSourceDate:raw['Waktu pemesanan']||null,
   sourcePaymentDate:raw['Waktu pembayaran pesanan']||null,
   fileName:row.file_name||null,
   uploadStatus:row.upload_status||null,
   gross,fees,adjustment,refund,net,
   componentTree:buildTTFinanceComponentTree({gross,fees,adjustments:adjustment,net,components:raw}),
   incomeComponents:componentList(raw,INCOME_KEYS),
   feeComponents,shippingComponents:componentList(raw,SHIPPING_KEYS),
   feeComponentDifference:Math.abs(feeComponentDifference)<0.01?0:feeComponentDifference,
   reconciled:Math.abs(net-gross-fees-adjustment)<0.011
 };
}
function addTotals(events){
 return events.reduce((s,e)=>({
   gross:s.gross+e.gross,fees:s.fees+e.fees,adjustment:s.adjustment+e.adjustment,
   refund:s.refund+e.refund,net:s.net+e.net
 }),{gross:0,fees:0,adjustment:0,refund:0,net:0});
}
export function groupIncomeFinanceEvents(rows){
 if(!Array.isArray(rows))throw Error('Baris Income harus berupa array.');
 const events=rows.map(buildIncomeFinanceEvent).sort((a,b)=>
   String(a.sourcePaymentDate||'').localeCompare(String(b.sourcePaymentDate||'')) ||
   String(a.fileName||'').localeCompare(String(b.fileName||'')) ||
   a.excelRowNumber-b.excelRowNumber
 );
 const primary=events.filter(e=>e.group==='PRIMARY');
 const corrections=events.filter(e=>e.group==='CORRECTION');
 return {
   primary,corrections,
   primaryTotals:addTotals(primary),
   correctionTotals:addTotals(corrections),
   totals:addTotals(events),
   eventCount:events.length,
   correctionCount:corrections.length,
   allReconciled:events.every(e=>e.reconciled),
   uniqueEvents:new Set(events.map(e=>e.id)).size===events.length
 };
}
