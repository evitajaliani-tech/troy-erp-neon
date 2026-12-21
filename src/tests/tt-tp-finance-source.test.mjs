import test from 'node:test';
import assert from 'node:assert/strict';
import {buildTTFinanceSourcePreview,detectTTChannel,getOrderId,normalizeTTHeader,parseTTFinanceMatrix} from '../lib/tt-tp-finance-source.mjs';
import {readFileSync} from 'node:fs';

test('mixed seller center preserves TikTok and Tokopedia identities separately',()=>{
  const sheet=parseTTFinanceMatrix([
    ['ID Pesanan/Penyesuaian','Jenis transaksi','Sumber pesanan','Jumlah penyelesaian pembayaran','Waktu pembayaran pesanan'],
    ['581940786739513053','Pesanan','Aplikasi TikTok',-120.5,'2026-02-09'],
    ['581605065230616559','Pesanan','Tokopedia',240.4,'2026-03-05'],
  ],'Detail pesanan');
  assert.equal(sheet.rowCount,2);
  assert.equal(sheet.rows[0].orderNo,'581940786739513053');
  assert.equal(sheet.rows[0].sourceChannel,'TIKTOK_ID');
  assert.equal(sheet.rows[1].sourceChannel,'TOKOPEDIA');
  assert.equal(sheet.rows[0].cells['Jumlah penyelesaian pembayaran'],-120.5);
});

test('unknown payout headers and unrecognized channels are preserved, not guessed',()=>{
  const preview=buildTTFinanceSourcePreview([{
    sheetName:'Payout',matrix:[
      ['Transaction ID','Adjustment Ref','Source Value','Other'],
      ['T-0005','A-001',-300,'Other Seller Center']
    ]
  }]);
  assert.equal(preview.totals.rows,1);
  assert.equal(preview.totals.identifiedOrders,0);
  assert.equal(preview.totals.unassigned,1);
  assert.equal(preview.rows[0].cells['Adjustment Ref'],'A-001');
});

test('per-file TikTok-only scope labels unknown channel but refuses contradicted Tokopedia rows',()=>{
  assert.equal(detectTTChannel({'Transaction ID':'x'},'TIKTOK_ID'),'TIKTOK_ID');
  assert.throws(()=>detectTTChannel({'Purchase Channel':'Tokopedia'},'TIKTOK_ID'),/bertentangan/);
});

test('long order identifiers must be exact text, never an unsafe Excel number',()=>{
  assert.equal(getOrderId({'Jenis transaksi':'Pesanan','ID Pesanan/Penyesuaian':'585441528312792522'}),'585441528312792522');
  assert.throws(()=>getOrderId({'Jenis transaksi':'Pesanan','ID Pesanan/Penyesuaian':585441528312792500}),/tidak presisi/);
  assert.throws(()=>getOrderId({'Jenis transaksi':'Pesanan','ID Pesanan/Penyesuaian':'5.854415283127925e+17'}),/notasi ilmiah/);
});

test('order SKU exports must use existing Sales importer, not payout importer',()=>{
  assert.throws(()=>parseTTFinanceMatrix([
    ['Order ID','Order Status','SKU ID','Sku Quantity of return','Order Amount'],
    ['585441528312792522','Selesai','883',0,100000]
  ],'OrderSKUList'),/OrderSKUList/);
});

test('unmapped columns and Shopee numbers remain raw without creating a TikTok order',()=>{
 const r=buildTTFinanceSourcePreview([{sheetName:'Settlement',matrix:[
   ['Order ID','Purchase Channel','Created Time','Net Settlement'],
   ['251111FF76UX3R','Tokopedia','2025-11-11',1000]
 ]}]);
 assert.equal(r.totals.rows,1);
 assert.equal(r.rows[0].cells['Order ID'],'251111FF76UX3R');
 assert.equal(r.rows[0].orderNo,null);
 assert.equal(r.rows[0].recordKind,'UNRESOLVED');
 assert.equal(r.totals.identifiedOrders,0);
 assert.equal(getOrderId({'Jenis transaksi':'Pesanan','ID Pesanan/Penyesuaian':'251111FF76UX3R'}),null);
});

test('header normalization, totals and preview are stable for multiple sheets',()=>{
 const p=buildTTFinanceSourcePreview([
  {sheetName:'Order',matrix:[['Order ID','Order Channel','Net Revenue'],['A','TikTok',120]]},
  {sheetName:'Refund',matrix:[['Order ID','Purchase Channel','Refund Amount'],['B','Tokopedia',-40]]}
 ]);
 assert.equal(p.totals.sheets,2);
 assert.equal(p.totals.tiktok,1);
 assert.equal(p.totals.tokopedia,1);
 assert.equal(p.sample.length,2);
 assert.equal(normalizeTTHeader('Order ID'),'orderid');
});

test('new payout stage requires TT/TP upload access and never posts unverified rows as settlement',()=>{
 const api=readFileSync(new URL('../app/api/finance/tt-tp-income-import/route.js',import.meta.url),'utf8');
 assert.ok(api.includes("assertMenuAccess(['upload_income:tt_tp'])"));
 assert.ok(api.includes('NEEDS_MAPPING'));
 assert.ok(api.includes('readyForReporting:false'));
 assert.ok(api.includes('ON CONFLICT(upload_id,sheet_name,excel_row_number) DO NOTHING'));
 assert.ok(!api.includes('INSERT INTO erp.marketplace_settlement_entries'));
 assert.ok(!api.includes('UPDATE erp.marketplace_orders SET'));
});
