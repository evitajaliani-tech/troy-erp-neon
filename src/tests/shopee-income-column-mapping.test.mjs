import test from 'node:test';
import assert from 'node:assert/strict';
import { buildShopeeColumnMapping,extractShopeeIncomeFields,reconcileShopeeIncomeRow,SHOPEE_INCOME_MAPPING_VERSION } from '../lib/shopee-income-column-mapping.mjs';

const groups = [];
const major = [];
const headers = new Array(55).fill('');
const row = new Array(55).fill('');
const header = (column,name,value) => { headers[column-1]=name;row[column-1]=value; };
major[37]='Buyer Info';
groups[10]='Total Penghasilan';
groups[11]='Subtotal Pesanan';
groups[13]='Subtotal Ongkos Kirim';
groups[20]='Voucher dan Potongan Harga';
groups[23]='Biaya Platform';
groups[26]='Biaya Gratis Ongkir XTRA';
groups[29]='Biaya Layanan';
groups[31]='Biaya Promosi';
groups[34]='Biaya Lainnya';
groups[36]='Pajak';
header(11,'Total Penghasilan',689668);
header(12,'Harga Produk',880800);
header(13,'Jumlah Pengembalian Dana ke Pembeli',0);
header(14,'Ongkir Dibayar Pembeli',18000);
header(15,'Ongkos Kirim yang Dibayarkan ke Jasa Kirim',-78000);
header(16,'Potongan Ongkos Kirim dari Jasa Kirim',0);
header(17,'Gratis Ongkir dari Shopee',60000);
header(18,'Ongkos Kirim Pengembalian Barang',0);
header(19,'Return to Seller Fee',0);
header(20,'Pengembalian Biaya Kirim',0);
header(21,'Voucher disponsor oleh Penjual',-3000);
header(22,'Cashback Koin disponsori Penjual',0);
header(23,'Diskon Produk dari Shopee',0);
header(24,'Biaya Administrasi (termasuk PPN 11%)',-87341);
header(25,'Biaya Proses Pesanan',-1250);
header(26,'Biaya Pembayaran',-15800);
header(27,'Biaya Layanan Gratis Ongkir XTRA (Kategori F)',-43890);
header(28,'Biaya Layanan Gratis Ongkir XTRA (Kategori G)',0);
header(29,'Biaya Layanan Gratis Ongkir XTRA (Kategori H)',0);
header(30,'Biaya Transaksi',0);
header(31,'Biaya Layanan Promo XTRA',-39501);
header(32,'Biaya Kampanye',0);
header(33,'Biaya Komisi AMS',0);
header(34,'Biaya Isi Saldo Otomatis (dari Penghasilan)',0);
header(35,'Premi',-350);
header(36,'FBS Fee',0);
header(37,'PPh 22',0);
header(48,'Kompensasi',0);

test('March 2026 source column F is mapped without hardcoded Excel indexes',()=>{
 const m=buildShopeeColumnMapping(headers,groups,major);
 const f=extractShopeeIncomeFields(row,m);
 assert.equal(m.version,SHOPEE_INCOME_MAPPING_VERSION);
 assert.deepEqual(m.missingRequired,[]);
 assert.deepEqual(m.duplicates,[]);
 assert.equal(f.shippingXtraServiceF,-43890);
 assert.equal(f.shippingXtraFee,-43890);
 assert.equal(f.platformFee,-104391);
 assert.equal(f.serviceFee,-39501);
 assert.equal(reconcileShopeeIncomeRow(f,689668).gap,0);
});

test('Fee mapping survives inserted columns and source worksheet order change',()=>{
 const h=headers.slice(),r=row.slice(),g=groups.slice(),m=major.slice();
 h.splice(23,0,'Biaya Administrasi Tambahan');r.splice(23,0,-1750);
 g.splice(23,0,'');m.splice(23,0,'');
 const x=buildShopeeColumnMapping(h,g,m);
 const f=extractShopeeIncomeFields(r,x);
 assert.equal(f.platformExtra,-1750);
 assert.equal(f.platformFee,-106141);
 assert.equal(f.extraFeeComponents[0].header,'Biaya Administrasi Tambahan');
 assert.equal(f.extraFeeComponents[0].group,'platform');
 assert.equal(reconcileShopeeIncomeRow(f,687918).gap,0);
});

test('Unknown financial group cannot silently disappear',()=>{
 const h=headers.slice(),r=row.slice(),g=groups.slice(),m=major.slice();
 h.splice(34,0,'Potongan Program Eksklusif Baru');r.splice(34,0,-2400);
 g.splice(34,0,'Program Baru');m.splice(34,0,'');
 const x=buildShopeeColumnMapping(h,g,m);
 const f=extractShopeeIncomeFields(r,x);
 assert.equal(f.unmappedFeeComponents.length,1);
 assert.equal(f.unmappedFeeComponents[0].amount,-2400);
 assert.equal(reconcileShopeeIncomeRow(f,687268).gap,-2400);
 const manually=buildShopeeColumnMapping(h,g,m,{'potongan program eksklusif baru':'promotion'});
 const corrected=extractShopeeIncomeFields(r,manually);
 assert.equal(corrected.promotionExtra,-2400);
 assert.equal(reconcileShopeeIncomeRow(corrected,687268).gap,0);
});

test('Legacy XTRA without categories is mapped separately',()=>{
 const h=headers.slice(),r=row.slice();
 h[26]='Biaya Layanan Gratis Ongkir XTRA';
 h[27]='';h[28]='';
 r[26]=-43890;r[27]=0;r[28]=0;
 const x=buildShopeeColumnMapping(h,groups,major);
 const f=extractShopeeIncomeFields(r,x);
 assert.equal(f.serviceShippingXtra,-43890);
 assert.equal(f.shippingXtraFee,0);
 assert.equal(f.otherFee,-44240);
 assert.equal(reconcileShopeeIncomeRow(f,689668).gap,0);
});

test('Renamed admin tax rate still maps correctly',()=>{
 const h=headers.slice();
 h[23]='Biaya Administrasi (termasuk PPN 12%)';
 const x=buildShopeeColumnMapping(h,groups,major);
 assert.equal(x.locations.platformAdmin,23);
});

test('Shopee Biaya Transaksi remains a service fee in newer formats',()=>{
 const h=headers.slice(),r=row.slice();
 h[29]='Biaya Transaksi';r[29]=-1250;
 const m=buildShopeeColumnMapping(h,groups,major);
 const f=extractShopeeIncomeFields(r,m);
 assert.equal(f.platformTransaction,-1250);
 assert.equal(f.platformFee,-104391);
 assert.equal(f.serviceFee,-40751);
 assert.equal(reconcileShopeeIncomeRow(f,688418).gap,0);
});
