import test from 'node:test';
import assert from 'node:assert/strict';
import {getFinanceIdentity,getOrderId,detectTTChannel,parseTTMoney,buildTTFinanceSourcePreview} from './tt-tp-finance-source.mjs';

test('ordinary order uses related ID and preserves transaction ID',()=>{
 const id=getFinanceIdentity({'ID Pesanan/Penyesuaian':'583682025137407835','Jenis transaksi':'Pesanan','ID pesanan terkait':'583682025137407835'});
 assert.deepEqual(id,{transactionId:'583682025137407835',relatedOrderNo:'583682025137407835',orderNo:'583682025137407835',transactionType:'Pesanan',recordKind:'ORDER'});
});
test('adjustment uses ID pesanan terkait, not adjustment ID',()=>{
 const cells={'ID Pesanan/Penyesuaian':'7685381256867792641','Jenis transaksi':'Penggantian Biaya Logistik','ID pesanan terkait':'581557347169306018'};
 assert.equal(getOrderId(cells),'581557347169306018');
 assert.equal(getFinanceIdentity(cells).recordKind,'ORDER_ADJUSTMENT');
});
test('campaign without related order is non-order, never maps the adjustment number',()=>{
 const cells={'ID Pesanan/Penyesuaian':'7624241736370652948','Jenis transaksi':'Biaya paket keuntungan pemasaran tambahan','ID pesanan terkait':'/\t','Sumber pesanan':''};
 const id=getFinanceIdentity(cells);
 assert.equal(id.recordKind,'NON_ORDER');assert.equal(id.orderNo,null);
 assert.equal(detectTTChannel(cells,'MIXED'),null);
});
test('unknown order missing identifier is for review, not non-order',()=>{
 const id=getFinanceIdentity({'ID Pesanan/Penyesuaian':'/','Jenis transaksi':'Pesanan','ID pesanan terkait':'/'});
 assert.equal(id.recordKind,'UNRESOLVED');assert.equal(id.orderNo,null);
});
test('refund and negative adjustment currency parse',()=>{
 assert.equal(parseTTMoney('-12.450.000'),-12450000);
 assert.equal(parseTTMoney('-182351'),-182351);
});
test('scientific notation and unsafe numeric IDs are rejected',()=>{
 assert.throws(()=>getFinanceIdentity({'ID Pesanan/Penyesuaian':5.836820251374078e17,'Jenis transaksi':'Pesanan'}),/tidak presisi/);
 assert.throws(()=>getFinanceIdentity({'ID Pesanan/Penyesuaian':'5.836820251374078e+17','Jenis transaksi':'Pesanan'}),/notasi ilmiah/);
});
test('sample preview separates order adjustment and non-order, reconciling original income',()=>{
 const headers=['ID Pesanan/Penyesuaian','Jenis transaksi','ID pesanan terkait','Sumber pesanan','Jumlah penyelesaian pembayaran','Total Pendapatan','Total Biaya','Jumlah penyesuaian'];
 const detail=[
  ['583682025137407835','Pesanan','583682025137407835','TikTok Shop',82053,114900,-32847,0],
  ['7633694544538568465','Penggantian Biaya Logistik','582796972122342818','TikTok Shop',374798,0,0,374798],
  ['7624241736370652948','Biaya paket keuntungan pemasaran tambahan','/\t','',-12450000,0,0,-12450000]
 ];
 const sum=detail.reduce((a,r)=>a+r[4],0);
 const source=buildTTFinanceSourcePreview([
 {sheetName:'Detail pesanan',matrix:[headers,...detail]},
 {sheetName:'Laporan',matrix:[[null,'Jumlah penyelesaian pembayaran',null,null,null,sum]]}
 ],'MIXED',{requireKnownIncome:true});
 assert.equal(source.totals.orderRows,1);
 assert.equal(source.totals.orderAdjustments,1);
 assert.equal(source.totals.nonOrder,1);
 assert.equal(source.totals.identifiedOrders,2);
 assert.equal(source.settlementReview.net,sum);
 assert.equal(source.rows[1].orderNo,'582796972122342818');
 assert.equal(source.rows[2].orderNo,null);
});
