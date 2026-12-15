import test from 'node:test';
import assert from 'node:assert/strict';
import {TT_FINANCE_COMPONENT_KEYS,buildTTFinanceComponentTree} from './tt-tp-finance-components.mjs';
test('TikTok screenshot: gross, seller discount and fees match while shipping is nested',()=>{
 const c={
  'Subtotal sebelum diskon':1487900,'Diskon penjual':-773400,'Subtotal setelah diskon penjual':714500,
  'Biaya komisi platform':-46751,'Biaya layanan Mall':-12861,'Ongkir':-1620,
  'Ongkir yang ditalangi penyedia jasa logistik':-43500,'Ongkir yang ditanggung platform':43500,
  'Ongkir yang ditanggung pembeli':0,'Biaya layanan logistik':-1620,
  'Berat paket yang bisa dikenai biaya':2400,
  'Komisi dinamis':-57160,'Biaya layanan Program Growth Xtra':-28580,
  'Biaya pemrosesan pesanan':-1250,'PPh Pasal 22 dipungut':-3572,
  'Diskon platform':88140
 };
 const result=buildTTFinanceComponentTree({gross:714500,fees:-151794,adjustments:0,net:562706,components:c});
 assert.equal(result.reconciled,true);
 assert.equal(result.feeDifference,0);
 assert.equal(result.sections[0].children[0].children.reduce((a,b)=>a+b.amount,0),714500);
 const shipping=result.sections[1].children.find(x=>x.key==='Ongkir');
 assert.equal(shipping.amount,-1620);
 assert.equal(shipping.children.reduce((a,b)=>a+b.amount,0),-1620);
 assert.equal(shipping.weightGrams,2400);
 assert.ok(result.sections.find(x=>x.informational));
 assert.equal(result.sections.at(-1).amount,562706);
});
test('Tokopedia screenshot: deposit commission included exactly once',()=>{
 const c={
  'Subtotal sebelum diskon':1487900,'Diskon penjual':-768500,'Subtotal setelah diskon penjual':719400,
  'Biaya komisi platform':-42738,'Biaya layanan Mall':-12949,'Ongkir':-1090,
  'Ongkir yang ditalangi penyedia jasa logistik':-44000,'Ongkir yang ditanggung platform':44000,
  'Biaya layanan logistik':-1090,'Deposit komisi afiliasi':-12290,
  'Komisi dinamis':-57552,'Biaya layanan Program Growth Xtra':-28776,
  'Biaya pemrosesan pesanan':-1250,'PPh Pasal 22 dipungut':-3596
 };
 const result=buildTTFinanceComponentTree({gross:719400,fees:-160241,net:559159,components:c});
 assert.equal(result.feeDifference,0);
 assert.equal(result.reconciled,true);
 assert.equal(result.sections[1].children.filter(x=>x.key==='Deposit komisi afiliasi').length,1);
});
test('affiliate corrections: negative commission plus positive reversal produce positive fees',()=>{
 const result=buildTTFinanceComponentTree({gross:0,fees:1010,net:1010,components:{
  'Komisi Afiliasi':-4043,'Pengembalian dana komisi afiliasi':5053
 }});
 assert.equal(result.reconciled,true);
 assert.equal(result.feeDifference,0);
 assert.equal(result.sections[1].children.length,2);
 assert.equal(result.sections.at(-1).amount,1010);
});
test('missing fee sources are visibly flagged, not fabricated',()=>{
 const result=buildTTFinanceComponentTree({gross:1000,fees:-100,net:900,components:{'Biaya komisi platform':-65}});
 assert.equal(result.feeDifference,-35);
 assert.equal(result.sections[1].children.at(-1).warning,true);
 assert.match(result.sections[1].children[0].note,/belum tersedia/);
});
test('component source key lists contain tax and affiliate corrections, no duplicate keys',()=>{
 assert.equal(new Set(TT_FINANCE_COMPONENT_KEYS).size,TT_FINANCE_COMPONENT_KEYS.length);
 assert.ok(TT_FINANCE_COMPONENT_KEYS.includes('PPh Pasal 22 dipungut'));
 assert.ok(TT_FINANCE_COMPONENT_KEYS.includes('Pengembalian dana komisi afiliasi'));
});
