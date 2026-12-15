import test from 'node:test';
import assert from 'node:assert/strict';
import {buildTTFinanceSourcePreview,getOrderId,detectTTChannel} from '../lib/tt-tp-finance-source.mjs';

const headers=['ID Pesanan/Penyesuaian','Jenis transaksi','ID pesanan terkait','Sumber pesanan','Jumlah penyelesaian pembayaran','Total Pendapatan','Total Biaya','Jumlah penyesuaian'];
const sheets=[
 {sheetName:'Detail pesanan',matrix:[
  headers,
  ['582355533458474676','Pesanan','', 'TikTok Shop','75','100','-25','0'],
  ['X-ADJUSTMENT','Penggantian Biaya Logistik','582355533458474676','TikTok Shop','10','0','0','10'],
  ['582342591871550878','Pesanan','','Tokopedia','50','60','-10','0']
 ]},
 {sheetName:'Laporan',matrix:[
  ['','Periode','','','','2026/01/01-2026/01/31'],
  ['','Jumlah penyelesaian pembayaran','','','','135']
 ]},
 {sheetName:'Riwayat penarikan',matrix:[['Jenis transaksi','ID referensi','Total'],['Withdrawal','9','-135']]},
 {sheetName:'Penjelasan tentang biaya',matrix:[['Nama','Penjelasan'],['Biaya','Penjelasan']]}
];

test('recognize full Indonesian Income export and exclude supporting sheets from transaction rows',()=>{
 const result=buildTTFinanceSourcePreview(sheets,'MIXED',{requireKnownIncome:true});
 assert.equal(result.sourceFormat,'TIKTOK_TOKOPEDIA_INCOME_ID');
 assert.equal(result.rows.length,3);
 assert.equal(result.totals.sheets,4);
 assert.equal(result.totals.tiktok,2);
 assert.equal(result.totals.tokopedia,1);
 assert.equal(result.settlementReview.net,135);
 assert.equal(result.settlementReview.reportNet,135);
 assert.equal(result.settlementReview.nonOrderTransactions,1);
 assert.equal(result.rows[1].orderNo,'582355533458474676');
});
test('reject wrong report reconciliation before staging',()=>{
 const wrong=structuredClone(sheets);
 wrong[1].matrix[1][5]='136';
 assert.throws(()=>buildTTFinanceSourcePreview(wrong,'MIXED',{requireKnownIncome:true}),/tidak cocok/);
});
test('reject unsupported generic source in the official Income upload',()=>{
 assert.throws(()=>buildTTFinanceSourcePreview([{sheetName:'Other',matrix:[['Order ID','Channel','Net'],['1','TikTok','100']]}],'MIXED',{requireKnownIncome:true}),/Format belum dikenali/);
});
test('19-digit adjustment linked order is a text identifier',()=>{
 assert.equal(getOrderId({'Jenis transaksi':'Kompensasi asuransi pengiriman','ID Pesanan/Penyesuaian':'ADJUSTMENT-ID','ID pesanan terkait':'582355533458474676'}),'582355533458474676');
 assert.equal(detectTTChannel({'Sumber pesanan':'TikTok Shop'}),'TIKTOK_ID');
});
