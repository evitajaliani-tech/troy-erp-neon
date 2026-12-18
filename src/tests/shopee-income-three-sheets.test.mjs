import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import {parseShopeeIncomeWorkbook,readShopeeIncomeWorkbook} from '../components/shopee-income-parser.js';
import {validReceipt,validSourceRow,receiptMatchesUpload} from '../lib/shopee-income-settlement.mjs';

const header=['No. Pesanan','Lihat Berdasarkan','Waktu Pesanan Dibuat','Tanggal Dana Dilepaskan','Total Penghasilan','Harga Produk','Biaya Administrasi'];
function workbook(ignored=false) {
 const w=XLSX.utils.book_new();
 const add=(name,rows)=>XLSX.utils.book_append_sheet(w,XLSX.utils.aoa_to_sheet(rows),name);
 add('Penghasilan - 2',[header,['B','Pesanan','2026-11-30','2026-12-17','99.000','100.000','-1.000'],['B','SKU','','',500,500,0]]);
 add('Penghasilan',[header,['A','Order','2026-11-29','2026-12-02',0,50,-50],['C','Order','2026-12-01','2026-12-07',-250,0,-250]]);
 add('Adjustment',[['No.','No. Pesanan Terhubung','Tanggal Penyesuaian Dibuat','Biaya Penyesuaian','Alasan Penyesuaian'],[1,'A','2026-12-12',-25,'Retur']]);
 add('Shipping Fee Discrepancy',[['No. Pesanan','Estimasi Ongkos Kirim','Ongkos kirim yang dibayarkan ke jasa kirim','Alasan Perbedaan'],['A',100,160,'Berat']]);
 if(ignored){
  add('Summary',[['Dari','2030-01-01'],['Total yang Dilepas',99999999]]);
  add('Seller Fee - 1',[['No. Pesanan','Biaya Platform'],['PESANAN-LAIN',500]]);
 }
 return w;
}
function parse(w) {
 const bytes=XLSX.write(w,{type:'array',bookType:'xlsx'});
 const selected=readShopeeIncomeWorkbook(bytes);
 assert.ok(!Object.hasOwn(selected.Sheets,'Summary')&&!Object.hasOwn(selected.Sheets,'Seller Fee - 1'));
 return parseShopeeIncomeWorkbook(selected,'file.xlsx','a'.repeat(64));
}
test('with or without contradictory ignored sheets, the same three sources produce the same receipt',()=>{
 const p=parse(workbook());assert.deepEqual(parse(workbook(true)),p);
 assert.deepEqual(p.errors,[]);assert.equal(p.periodStart,'2026-12-02');assert.equal(p.periodEnd,'2026-12-17');
 assert.equal(p.orderCount,3);assert.equal(p.skuCount,1);assert.equal(p.orderNet,98750);
 assert.equal(p.adjustmentNet,-25);assert.equal(p.discrepancyCount,1);
 const shipping=p.rows.find(r=>r.record_type==='SHIPPING_DISCREPANCY');assert.equal(shipping.signed_amount,0);
 assert.equal(shipping.fields.actualShipping-shipping.fields.estimatedShipping,60);
 assert.ok(validReceipt(p));assert.ok(p.rows.every(validSourceRow));
 assert.ok(!validSourceRow({...shipping,source_sheet:'Seller Fee'}));
});
test('a missing optional sheet is empty; malformed or unbalanced ORDER data still fails',()=>{
 const w=workbook();w.SheetNames=['Penghasilan'];
 const p=parse(w);assert.deepEqual(p.errors,[]);assert.equal(p.adjustmentCount,0);assert.equal(p.discrepancyCount,0);
 w.Sheets.Penghasilan.E2={t:'n',v:12345};const bad=parse(w);
 assert.ok(bad.errors.some(s=>s.includes('rekonsiliasi')));assert.ok(!validSourceRow(bad.rows[0]));
});
test('validate the staged rows against the three parsed sources and detect an interrupted transfer',()=>{
 const receipt={orderRows:5188,distinctOrders:5188,adjustmentRows:18,shippingDiscrepancyRows:2,
  periodStart:'2026-12-01',periodEnd:'2026-12-17',sumOrderIncome:586517432,sumAdjustments:1409795,invalidOrders:0};
 const meta={expected_order_rows:5188,expected_adjustment_rows:18,expected_shipping_discrepancy_rows:2,
  period_start:receipt.periodStart,period_end:receipt.periodEnd,summary_released_net:586517432,summary_adjustment_total:1409795};
 assert.ok(receiptMatchesUpload(receipt,meta));
 assert.ok(!receiptMatchesUpload({...receipt,adjustmentRows:17},meta));
 assert.ok(!receiptMatchesUpload({...receipt,sumOrderIncome:586517431},meta));
});
