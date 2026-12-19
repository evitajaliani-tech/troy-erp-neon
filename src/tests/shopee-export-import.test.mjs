import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import {parseExportImport} from '../lib/shopee-export-import.mjs';
function file(rows,sheet){const book=XLSX.utils.book_new();XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet(rows),sheet);return XLSX.write(book,{type:'buffer',bookType:'xlsx'});}
const header=['Tanggal Transaksi','Tipe Transaksi','Deskripsi','No. Pesanan','Jenis Transaksi','Jumlah','Status','Saldo Akhir'];
const sample=(no,amount,direction='Transaksi Masuk')=>['2026-01-30 18:40:35','Program Ekspor Shopee FLEXI','Penghasilan untuk Pesanan Toko Ekspor Shopee FLEXI',no,direction,amount,'Transaksi Selesai',999999];
test('actual IDR, both prefixes, duplicates ignored, unrelated columns omitted',()=>{
 const a=sample('MY-260123R8ERNFNK',126301),b=sample('SG-260123R8ERNFNK',200000),c=sample('SG-260123R8ERNFNK',1000,'Transaksi Keluar');
 const v=parseExportImport(file([header,a,a,b,c,['','','','other']], 'Transaction Report'),'balance');
 assert.equal(v.rows.length,3);assert.equal(v.duplicates,1);assert.equal(v.ignored,1);assert.deepEqual(v.rows[0],{channel_code:'SHOPEE_MY',order_no:'MY-260123R8ERNFNK',transaction_at:'2026-01-30 18:40:35',direction:'IN',amount_idr:126301});
 assert.equal(v.rows[2].amount_idr,-1000);
});
test('reject conflicting same transaction',()=>assert.throws(()=>parseExportImport(file([header,sample('MY-260123R8ERNFNK',1),sample('MY-260123R8ERNFNK',2)],'Transaction Report'),'balance'),/identitas sama/));
