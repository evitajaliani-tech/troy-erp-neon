import * as XLSX from 'xlsx';
const clean=v=>String(v??'').trim();
const number=(v)=>{const n=Number(clean(v).replaceAll(',',''));if(!Number.isFinite(n))throw Error('Nominal/kuantitas tidak valid.');return n;};
function date(v){
 if(typeof v==='number'){const d=XLSX.SSF.parse_date_code(v);if(d)return [d.y,String(d.m).padStart(2,'0'),String(d.d).padStart(2,'0')].join('-')+' '+[d.H,d.M,d.S].map(n=>String(n).padStart(2,'0')).join(':');}
 const s=clean(v);if(/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?$/.test(s))return s.replace('T',' ');throw Error('Tanggal transaksi/pesanan tidak valid.');
}
function rowsFor(book,required,preferred){
 for(const name of preferred?[preferred]:book.SheetNames){
  if(!book.Sheets[name])continue;
  const rows=XLSX.utils.sheet_to_json(book.Sheets[name],{header:1,defval:'',raw:true,blankrows:true});
  const i=rows.findIndex((r,i)=>i<40&&required.every(k=>r.map(clean).includes(k)));
  if(i<0)continue;
  const header=rows[i].map(clean);
  return rows.slice(i+1).filter(r=>r.some(v=>clean(v))).map(r=>Object.fromEntries(header.map((k,j)=>[k,r[j]??''])));
 }
 throw Error('Format Excel tidak sesuai. Periksa jenis file dan judul kolom.');
}
const orderKeys=['Order ID','Order Status','Cancel reason','Return / Refund Status','Tracking Number*','Shipping Option','Shipment Method','Estimated Ship Out Date','Ship Time','Order Creation Date','Order Paid Time','Order Complete Time','Parent SKU Reference No.','Product Name','SKU Reference No.','Variation Name','Original Price','Deal Price','Quantity','Returned quantity','Product Subtotal','Seller Rebate','Seller Discount','Shopee Rebate','No of product in order','Discount Voucher Amount Sponsored by Seller','Coin Cashback Voucher Amount Sponsored by Seller','Discount Voucher Amount Sponsored by Shopee','Shopee Bundle Discount','Seller Bundle Discount','Coin Cashback Voucher Amount Sponsored by Shopee','Credit Card Discount Total','Total Amount','Buyer Paid Shipping Fee','Shipping Rebate Estimate','Reverse Shipping Fee','Transaction Fee','Commission Fee','Service Fee','Grand Total','Estimated Shipping Fee'];
export function parseExportImport(buffer,kind){
 const book=XLSX.read(buffer,{type:'buffer',cellDates:false});
 if(kind==='balance'){
  const rows=rowsFor(book,['Tanggal Transaksi','Tipe Transaksi','Deskripsi','No. Pesanan','Jenis Transaksi','Jumlah','Status'],'Transaction Report');
  const unique=new Map();let ignored=0;
  for(const r of rows){
   const no=clean(r['No. Pesanan']).toUpperCase();
   if(!/^(MY|SG)-[A-Z0-9]{10,30}$/.test(no)||clean(r['Tipe Transaksi'])!=='Program Ekspor Shopee FLEXI'||clean(r.Deskripsi)!=='Penghasilan untuk Pesanan Toko Ekspor Shopee FLEXI'||clean(r.Status)!=='Transaksi Selesai'){ignored++;continue;}
   const direction=clean(r['Jenis Transaksi'])==='Transaksi Masuk'?'IN':clean(r['Jenis Transaksi'])==='Transaksi Keluar'?'OUT':null;
   if(!direction)throw Error('Jenis transaksi konversi tidak dikenal.');
   if(!clean(r.Jumlah))throw Error('Jumlah konversi kosong.');
   const amount=number(r.Jumlah);if(!Number.isSafeInteger(amount)||(direction==='IN'&&amount<0))throw Error('Jumlah rupiah tidak valid.');
   const row={channel_code:no.startsWith('MY-')?'SHOPEE_MY':'SHOPEE_SG',order_no:no,transaction_at:date(r['Tanggal Transaksi']),direction,amount_idr:direction==='OUT'?-Math.abs(amount):amount};
   const key=[no,row.transaction_at,direction].join('|');if(unique.has(key)&&unique.get(key).amount_idr!==row.amount_idr)throw Error('Terdapat transaksi dengan identitas sama tetapi jumlah berbeda.');
   unique.set(key,row);
  }
  if(!unique.size)throw Error('Tidak ada transaksi konversi MY/SG yang memenuhi kriteria.');
  return {rows:[...unique.values()],ignored,duplicates:rows.length-ignored-unique.size};
 }
 if(kind!=='orders')throw Error('Jenis import tidak valid.');
 const rows=rowsFor(book,['Order ID','Order Status','Order Creation Date','Product Name','Quantity','Returned quantity','Country','Original Price','Product Subtotal']);
 const groups=new Map();
 for(const r of rows){
  const no=clean(r['Order ID']).toUpperCase().replace(/^MY-/,'');
  if(!/^[A-Z0-9]{10,30}$/.test(no)||!['MY','BN'].includes(clean(r.Country)))throw Error('File bukan master pesanan Shopee Malaysia atau nomor pesanan tidak valid.');
  const order_no='MY-'+no,status=clean(r['Order Status']),created_at=date(r['Order Creation Date']);
  if(!status)throw Error('Status pesanan kosong.');
  const quantity=number(r.Quantity),returned_quantity=number(r['Returned quantity']);
  if(!Number.isSafeInteger(quantity)||!Number.isSafeInteger(returned_quantity)||quantity<0||returned_quantity<0||returned_quantity>quantity)throw Error('Kuantitas tidak valid.');
  for(const k of ['Original Price','Deal Price','Product Subtotal'])if(clean(r[k]))number(r[k]);
  const existing=groups.get(order_no);
  if(existing&&(existing.status!==status||existing.created_at!==created_at))throw Error('Status/tanggal berbeda dalam nomor pesanan yang sama: '+order_no);
  const group=existing||{order_no,status,created_at,paid_at:!['','-'].includes(clean(r['Order Paid Time']))?date(r['Order Paid Time']):null,cancellation_reason:clean(r['Cancel reason'])||null,items:[]};
  const raw_details=Object.fromEntries(orderKeys.filter(k=>Object.hasOwn(r,k)).map(k=>[k,clean(r[k])]));
  group.items.push({source_row_no:group.items.length+1,quantity,returned_quantity,return_status:clean(r['Return / Refund Status'])||null,raw_details});groups.set(order_no,group);
 }
 if(!groups.size)throw Error('Tidak ada pesanan.');
 return {rows:[...groups.values()],ignored:0,duplicates:0};
}
