import cfg from './next-validate-config.mjs';
import * as XLSX from 'xlsx';
import {parseShopeeIncomeWorkbook} from './components/shopee-income-parser.js';
const assert=(ok,msg)=>{if(!ok)throw new Error('Shopee parser regression FAILED: '+msg);};
function run(sheets,expected,desc){
 const wb=XLSX.utils.book_new();
 for(const [name,rows] of sheets)XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(rows),name);
 const p=parseShopeeIncomeWorkbook(wb,desc,'a'.repeat(64));
 assert(!p.errors.length,desc+' '+p.errors.slice(0,3).join('|'));
 assert(p.orderCount===expected.orders,desc+' count order');
 assert(p.feeCount===expected.fees,desc+' count seller fee');
 assert(p.summaryTotal===expected.net,desc+' summary');
 assert(p.rows.filter(x=>x.record_type==='ORDER').reduce((s,x)=>s+x.signed_amount,0)===expected.net,desc+' net sum');
 assert(p.rows.filter(x=>x.record_type==='ORDER').reduce((s,x)=>s+x.fields.shippingXtraFee,0)===expected.xtra,desc+' xtra sum');
 console.log('SHOPEE_REGRESSION_PASS',desc, 'order',p.orderCount,'fees',p.feeCount,'xtra',expected.xtra);
}
const summary=[['Dari','2026-05-01'],['Ke','2026-05-31'],['3. Total yang Dilepas',70]];
const header=['Lihat berdasarkan','No. Pesanan','Waktu Pesanan Dibuat','Tanggal Dana Dilepaskan','Total Penghasilan','Harga Produk','Biaya Administrasi (termasuk PPN 11%)','Biaya Layanan Promo XTRA','Biaya Layanan Gratis Ongkir XTRA (Kategori F)','Biaya Gratis Ongkir XTRA - Ukuran Biasa (Kategori F)'];
const income=[header,['Order','TEST260501001','2026-05-01','2026-05-03',70,100,-10,-5,-7,-8],['SKU','TEST260501001','2026-05-01','2026-05-03',70,100,-10,-5,-7,-8]];
const feeHeader=['No. Pesanan','Biaya Platform','Biaya Gratis Ongkir XTRA','Biaya Layanan','Biaya Promosi','Biaya Lainnya'];
const fee=[feeHeader,['TEST260501001',-10,-15,-5,0,0]];
run([['Summary',summary],['Penghasilan - 1',income],['Seller Fee',fee],['Seller Fee - 2',fee]],{orders:1,fees:1,net:70,xtra:-15},'duplicated-seller-fees-six-XTRA-categories');
run([['Summary',summary],['Penghasilan - 1',income],['Seller Fee',[feeHeader,['TEST260501001','','','','','']]]],{orders:1,fees:0,net:70,xtra:-15},'seller-fee-all-blank-but-order-complete');
run([['Summary',summary],['Penghasilan - 1',income]],{orders:1,fees:0,net:70,xtra:-15},'seller-fee-not-provided');
export default cfg;
