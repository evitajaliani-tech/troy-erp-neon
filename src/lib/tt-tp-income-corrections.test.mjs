import test from 'node:test';
import assert from 'node:assert/strict';
import {groupIncomeFinanceEvents,buildIncomeFinanceEvent} from './tt-tp-income-corrections.mjs';

const row=(file,rowNo,gross,fees,net,raw)=>({
 upload_id:file,sheet_name:'Detail pesanan',excel_row_number:rowNo,
 order_no:'587106139595637862',source_channel:'TOKOPEDIA',
 source_transaction_id:'587106139595637862',
 source_transaction_type:'Pesanan',record_kind:'ORDER',
 gross_amount:String(gross),fee_amount:String(fees),
 adjustment_amount:'0',refund_amount:'0',net_amount:String(net),
 file_name:file==='nov'?'NOVEMBER 26.xlsx':'DESEMBER 1-14 26.xlsx',
 upload_status:'NEEDS_MAPPING',raw_cells:raw
});

const base=row('nov',2014,719400,-160241,559159,{
 'Waktu pemesanan':'2026/11/11','Waktu pembayaran pesanan':'2026/11/14',
 'Biaya komisi platform':'-42738','Biaya layanan Mall':'-12949',
 'Ongkir':'-1090','Deposit komisi afiliasi':'-12290',
 'Komisi dinamis':'-57552','Biaya layanan Program Growth Xtra':'-28776',
 'Biaya pemrosesan pesanan':'-1250','PPh Pasal 22 dipungut':'-3596',
 'Ongkir yang ditalangi penyedia jasa logistik':'-44000',
 'Ongkir yang ditanggung platform':'44000'
});
const novCorrection=row('nov',2013,0,1010,1010,{
 'Waktu pembayaran pesanan':'2026/11/14','Komisi Afiliasi':'-4043',
 'Pengembalian dana komisi afiliasi':'5053'
});
const decCorrection=row('dec',129,0,1206,1206,{
 'Waktu pembayaran pesanan':'2026/12/14','Komisi Afiliasi':'-6031',
 'Pengembalian dana komisi afiliasi':'7237'
});
test('one Tokopedia order with the SAME source transaction ID retains all three events',()=>{
 const result=groupIncomeFinanceEvents([base,novCorrection,decCorrection]);
 assert.equal(result.eventCount,3);
 assert.equal(result.correctionCount,2);
 assert.equal(result.uniqueEvents,true);
 assert.equal(new Set([...result.primary,...result.corrections].map(e=>e.sourceTransactionId)).size,1);
 assert.equal(result.primaryTotals.net,559159);
 assert.equal(result.correctionTotals.net,2216);
 assert.equal(result.totals.net,561375);
 assert.equal(result.totals.gross,719400);
 assert.equal(result.totals.fees,-158025);
 assert.equal(result.allReconciled,true);
});
test('fee component breakdown is explanatory, shipping subcomponents not double-counted',()=>{
 const e=buildIncomeFinanceEvent(base);
 assert.equal(e.feeComponents.reduce((a,x)=>a+x.amount,0),-160241);
 assert.equal(e.feeComponentDifference,0);
 assert.equal(e.shippingComponents.length,2);
});
test('correction commission and refund are distinct fee components',()=>{
 const e=buildIncomeFinanceEvent(novCorrection);
 assert.equal(e.group,'CORRECTION');
 assert.equal(e.label,'Koreksi Komisi Afiliasi');
 assert.deepEqual(e.feeComponents.map(x=>x.amount),[-4043,5053]);
 assert.equal(e.feeComponentDifference,0);
});
test('order adjustments are corrections even with nonzero adjustment',()=>{
 const a={...base,record_kind:'ORDER_ADJUSTMENT',
  source_transaction_type:'Penggantian Biaya Logistik',
  gross_amount:'0',fee_amount:'0',adjustment_amount:'125000',net_amount:'125000'};
 const e=buildIncomeFinanceEvent(a);
 assert.equal(e.group,'CORRECTION');
 assert.equal(e.label,'Penggantian Biaya Logistik');
 assert.equal(e.reconciled,true);
});
test('buyer refund is NOT re-added to payout formula',()=>{
 const a={...base,net_amount:'-89580',gross_amount:'-99499',
   fee_amount:'9919',refund_amount:'-99499'};
 const e=buildIncomeFinanceEvent(a);
 assert.equal(e.reconciled,true);
 assert.equal(e.refund,-99499);
 assert.equal(e.group,'PRIMARY');
});
test('same order and same source row twice is detectable, not silently deduplicated',()=>{
 const r=groupIncomeFinanceEvents([novCorrection,novCorrection]);
 assert.equal(r.uniqueEvents,false);
});

test('original Pesanan sample gratis stays PRIMARY, despite Rp0 gross and negative shipping cost',()=>{
 const sample={...base,record_kind:'ORDER',source_transaction_type:'Pesanan',
  is_sample_gratis:true,gross_amount:'0',fee_amount:'-29990',
  adjustment_amount:'0',refund_amount:'0',net_amount:'-29990',
  raw_cells:{'Ongkir':'-29990','Ongkir yang ditalangi penyedia jasa logistik':'-29000','Biaya layanan logistik':'-990'}};
 const result=groupIncomeFinanceEvents([sample]);
 assert.equal(result.primary.length,1);
 assert.equal(result.corrections.length,0);
 assert.equal(result.primary[0].label,'Pesanan Sample Gratis');
 assert.equal(result.primary[0].transactionType,'Pesanan');
 assert.equal(result.totals.net,-29990);
 assert.equal(result.allReconciled,true);
});
