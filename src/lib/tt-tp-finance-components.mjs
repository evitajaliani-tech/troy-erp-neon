// Source-of-truth hierarchy for the TikTok/Tokopedia Income "Detail penyelesaian pembayaran".
// All labels correspond to actual Excel columns; subtotal nodes are explanatory.
// Only Total Pendapatan + Total Biaya + Jumlah penyesuaian form the net payout.
export const TT_TOP_LEVEL_FEE_KEYS=[
  'Biaya komisi platform','Biaya layanan Mall','Ongkir',
  'Deposit komisi afiliasi','Komisi dinamis','Biaya layanan Program Growth Xtra',
  'Biaya pemrosesan pesanan','PPh Pasal 22 dipungut',
  'Komisi Afiliasi','Pengembalian dana komisi afiliasi',
  'Komisi mitra afiliasi','Komisi Mitra TikTok Shop','Komisi Iklan Toko afiliasi',
  'Komisi iklan toko Mitra Afiliasi','Biaya Pembayaran','Biaya asuransi',
  'Penggantian biaya asuransi','Biaya layanan pre-order','Biaya program PayLater',
  'Biaya Dilayani Tokopedia','Biaya penanganan Dilayani Tokopedia',
  'Biaya layanan khusus platform','Biaya layanan Khusus LIVE',
  'Biaya layanan Program EAMS','Biaya layanan Program Ongkos Kirim',
  'Biaya layanan Program Ongkos Kirim Plus','Biaya layanan Growth Xtra Program Super',
  'Biaya layanan Brands Crazy Deal/Flash Sale','Biaya layanan penginstalan',
  'Biaya Pengoptimalan Penjualan Bersih (NSO)',
  'Biaya pemasaran Autopilot Bisnis AI','Biaya sumber daya campaign',
  'Biaya produk sesuai jarak dari Program Horison+',
  'Biaya pengiriman sesuai jarak dari Program Horison+',
  'Program layanan terkelola (Biaya per pesanan)',
  'Program layanan terkelola (Pajak penjualan)',
  'Credit card installment - Handling fee',
  'Pajak penjualan atas voucher GMV Max'
];
export const TT_ONGKIR_DETAIL_KEYS=[
  'Ongkir yang ditalangi penyedia jasa logistik',
  'Ongkir yang ditanggung platform','Ongkir yang ditanggung pembeli',
  'Diskon ongkir dari penjual','Subsidi ongkir','Biaya layanan logistik',
  'Pengembalian ongkir yang dibayar pembeli','Ongkir pesanan gagal kirim',
  'Ongkir pengembalian barang (yang ditanggung pembeli)',
  'Ongkir pengembalian barang karena kesalahan pembeli',
  'Ongkir penggantian (ditanggung pembeli)','Ongkir penukaran (ditanggung pembeli)'
];
export const TT_PENDAPATAN_DETAIL_KEYS=[
  'Subtotal sebelum diskon','Diskon penjual','Subtotal setelah diskon penjual'
];
export const TT_REFUND_INFO_KEYS=[
  'Pengembalian dana pembeli','Total pengembalian dana sebelum diskon',
  'Total pengembalian dana setelah diskon',
  'Pengembalian dana diskon penjual','Pengembalian dana diskon platform',
  'Pengembalian dana diskon voucher yang ditanggung penjual',
  'Pengembalian dana diskon voucher yang ditanggung platform',
  'Diskon platform','Diskon voucher yang ditanggung penjual',
  'Diskon voucher yang ditanggung platform'
];
export const TT_FINANCE_COMPONENT_KEYS=[...new Set([
  ...TT_TOP_LEVEL_FEE_KEYS,...TT_ONGKIR_DETAIL_KEYS,
  ...TT_PENDAPATAN_DETAIL_KEYS,...TT_REFUND_INFO_KEYS,
  'Berat paket yang bisa dikenai biaya'
])];

// Do not infer unavailable commission discounts from the net platform fee.
const COMMISSION_NOTE='Income hanya menyediakan biaya komisi platform neto. Biaya komisi sebelum diskon dan Diskon Komisi Platform belum tersedia terpisah di file sumber.';
const SHIPPING_NOTE='Rincian ongkir merupakan anak dari Ongkir. Jangan menjumlahkan ulang ke Total Biaya.';
const REVENUE_NOTE='Subtotal sebelum diskon dan diskon penjual adalah rincian pembentuk subtotal, bukan tambahan ke Total Pendapatan.';
const REFUND_NOTE='Nilai diskon dan refund ini adalah informasi sumber, bukan tambahan atau pengurangan baru pada dana neto.';

const toNumber=x=>{
  if(x===null||x===undefined||x==='')return 0;
  const n=Number(x);
  return Number.isFinite(n)?n:0;
};
const item=(key,amount,children=[],options={})=>({key,label:key,amount,children,...options});
const finite=(n)=>Number.isFinite(n)&&Math.abs(n)>0.000001;
function detailRows(components,keys,{showZeros=false}={}){
  return keys.filter(key=>Object.prototype.hasOwnProperty.call(components,key))
    .map(key=>item(key,toNumber(components[key])))
    .filter(row=>showZeros||finite(row.amount));
}
export function buildTTFinanceComponentTree({gross=0,fees=0,adjustments=0,net=0,components={}}={}){
 const c=components&&typeof components==='object'?components:{};
 const revenueChildren=[];
 const after=toNumber(c['Subtotal setelah diskon penjual']);
 const before=toNumber(c['Subtotal sebelum diskon']);
 const discount=toNumber(c['Diskon penjual']);
 if(finite(after)||finite(before)||finite(discount)){
   const underlying=detailRows(c,['Subtotal sebelum diskon','Diskon penjual']);
   revenueChildren.push(item('Subtotal setelah diskon penjual',after,underlying,{note:REVENUE_NOTE}));
 }
 const feeChildren=[];
 for(const key of TT_TOP_LEVEL_FEE_KEYS){
   const amount=toNumber(c[key]);
   if(!finite(amount))continue;
   if(key==='Biaya komisi platform')feeChildren.push(item(key,amount,[],{note:COMMISSION_NOTE}));
   else if(key==='Ongkir'){
     feeChildren.push(item(key,amount,detailRows(c,TT_ONGKIR_DETAIL_KEYS),{
       note:SHIPPING_NOTE,
       weightGrams:finite(toNumber(c['Berat paket yang bisa dikenai biaya']))?toNumber(c['Berat paket yang bisa dikenai biaya']):null
     }));
   } else feeChildren.push(item(key,amount));
 }
 const mappedFeeTotal=feeChildren.reduce((sum,row)=>sum+row.amount,0);
 const feeDifference=toNumber(fees)-mappedFeeTotal;
 if(Math.abs(feeDifference)>0.011){
   feeChildren.push(item('Komponen biaya belum terpetakan',feeDifference,[],{
     warning:true,note:'Selisih antara Total Biaya sumber Income dan jumlah komponen yang sudah dapat diuraikan. Bukan biaya tambahan.'
   }));
 }
 const info=detailRows(c,TT_REFUND_INFO_KEYS);
 const result=[
   item('Total Pendapatan',toNumber(gross),revenueChildren),
   item('Total Biaya',toNumber(fees),feeChildren),
 ];
 if(finite(toNumber(adjustments)))result.push(item('Jumlah penyesuaian',toNumber(adjustments)));
 if(info.length)result.push(item('Informasi diskon & pengembalian',null,info,{informational:true,note:REFUND_NOTE}));
 result.push(item('Jumlah penyelesaian pembayaran',toNumber(net),[],{final:true}));
 return {sections:result,mappedFeeTotal,feeDifference,
   reconciled:Math.abs(toNumber(gross)+toNumber(fees)+toNumber(adjustments)-toNumber(net))<0.011};
}
