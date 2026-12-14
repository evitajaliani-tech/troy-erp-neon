
import * as XLSX from 'xlsx';

const label=value=>String(value==null?'':value).toLowerCase().replace(/\s+/g,' ').trim();
const value=value=>String(value==null?'':value).trim();
const num=v=>{
 if(typeof v==='number') return Number.isFinite(v)?v:0;
 if(typeof v!=='string')return 0;
 let s=v.trim().replace(/^rp\s*/i,'').replace(/\s/g,'').replace(/[()]/g,'');
 if(!s||s==='-')return 0;
 let negative=/^\(.*\)$/.test(v.trim())||v.trim().startsWith('-');
 s=s.replace(/^-/, '');
 if(s.includes(',')&&s.includes('.')){
   s=s.replace(/\./g,'').replace(',','.');
 }else if(s.includes(',')){
   const parts=s.split(',');
   s=parts.length===2&&parts[1].length<=2?s.replace(',','.'):s.replace(/,/g,'');
 }
 const n=Number(s);return Number.isFinite(n)?(negative?-n:n):0;
};
const dateValue=v=>{
 if(v instanceof Date&&Number.isFinite(v.valueOf()))return v.toISOString().slice(0,10);
 if(typeof v==='number'){
   const d=XLSX.SSF.parse_date_code(v);
   if(d&&d.y>2000&&d.y<2101)return d.y.toString().padStart(4,'0')+'-'+String(d.m).padStart(2,'0')+'-'+String(d.d).padStart(2,'0');
 }
 const s=value(v);
 if(!s)return '';
 let m=s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
 if(m)return m[1]+'-'+m[2].padStart(2,'0')+'-'+m[3].padStart(2,'0');
 m=s.match(/^(\d{1,2})[/](\d{1,2})[/](\d{4})/);
 if(m)return m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0');
 return '';
};
const sheetRows=sheet=>XLSX.utils.sheet_to_json(sheet,{header:1,defval:'',blankrows:true,raw:true});
const has=(text,test)=>test.test(label(text));
const headerIndex=(rows,fields,max=35)=>{
 for(let i=0;i<Math.min(max,rows.length);i++){
   const row=rows[i]||[];
   if(fields.every(test=>row.some(v=>test.test(label(v)))))return i;
 }
 return -1;
};
const index=(headers,patterns)=>{
 const h=headers.map(label);
 for(const pattern of patterns){
   const idx=h.findIndex(v=>pattern.test(v));if(idx>=0)return idx;
 }
 return -1;
};
const findLabel=(rows,test)=>{
 for(let i=0;i<Math.min(rows.length,120);i++){
   const row=rows[i]||[];
   for(let j=0;j<row.length;j++)if(test.test(label(row[j])))return {row,i,j};
 }
 return null;
};
const numericOnRow=(row,after=0)=>{
 for(let i=row.length-1;i>after;i--){
  const v=row[i];
  if(v==null||value(v)===''||value(v)==='-')continue;
  if(typeof v==='number'||/^-?(rp\s*)?[\d.,]+$/i.test(value(v)))return num(v);
 }
 return null;
};
const point=(rows,test)=>{
 const found=findLabel(rows,test);
 return found?numericOnRow(found.row,found.j):null;
};
const namedField={
 productGross:[/^harga produk$/],
 buyerRefund:[/^jumlah pengembalian dana ke pembeli$/],
 shippingBuyer:[/^ongkir dibayar pembeli$/],
 shippingCourier:[/^ongkos kirim yang dibayarkan ke jasa kirim$/],
 shippingCourierDiscount:[/^potongan ongkos kirim dari jasa kirim$/],
 shippingShopeeSubsidy:[/^gratis ongkir dari shopee$/],
 returnShipping:[/^ongkos kirim pengembalian barang$/],
 returnToSellerFee:[/^return to seller fee$/],
 returnShippingRefund:[/^pengembalian biaya kirim$/],
 voucherSeller:[/^voucher disponsor/],
 coinSeller:[/^cashback koin disponsor/],
 shopeeProductDiscount:[/^diskon produk dari shopee$/],
 platformAdmin:[/^biaya administrasi/],
 platformProcessing:[/^biaya proses pesanan$/],
 platformPayment:[/^biaya pembayaran$/],
 platformTransaction:[/^biaya transaksi$/],
 servicePromoXtra:[/^biaya layanan promo xtra$/],
 promoCampaign:[/^biaya kampanye$/],
 promoAMS:[/^biaya komisi ams$/],
 promoAutomaticBalance:[/^biaya isi saldo otomatis/],
 insurance:[/^premi$/],
 fbsFee:[/^fbs fee$/],
 serviceShippingXtra:[/^biaya layanan gratis ongkir xtra$/],
 shippingXtraServiceF:[/^biaya layanan gratis ongkir xtra \(kategori f\)$/],
 shippingXtraServiceG:[/^biaya layanan gratis ongkir xtra \(kategori g\)$/],
 shippingXtraServiceH:[/^biaya layanan gratis ongkir xtra \(kategori h\)$/],
 shippingXtraRegularF:[/^biaya gratis ongkir xtra - ukuran biasa \(kategori f\)$/],
 shippingXtraRegularG:[/^biaya gratis ongkir xtra - ukuran biasa \(kategori g\)$/],
 shippingXtraRegularH:[/^biaya gratis ongkir xtra - ukuran biasa \(kategori h\)$/],
 incomeTax:[/^pph ?22$/],
 compensation:[/^kompensasi$/]
};
const record=(sheet,rowIndex,source,headers,indexes)=>{
 const at=n=>n>=0?source[n]:'';
 const fields={};
 for(const [key,patterns] of Object.entries(namedField))fields[key]=num(source[index(headers,patterns)]);
 fields.platformFee=fields.platformAdmin+fields.platformProcessing+fields.platformPayment+fields.platformTransaction;
 fields.serviceFee=fields.servicePromoXtra;
 fields.promotionFee=fields.promoCampaign+fields.promoAMS+fields.promoAutomaticBalance;
 fields.otherFee=fields.insurance+fields.fbsFee+fields.serviceShippingXtra;
 fields.shippingXtraFee=fields.shippingXtraServiceF+fields.shippingXtraServiceG+fields.shippingXtraServiceH+fields.shippingXtraRegularF+fields.shippingXtraRegularG+fields.shippingXtraRegularH;
 fields.sourceFeeComponents={};
 headers.forEach((h,j)=>{if(/biaya|ongkir|premi|kompensasi|pengembalian|voucher|diskon|koin|pph/i.test(String(h))&&num(source[j])!==0)fields.sourceFeeComponents[String(h)]=num(source[j]);});
 fields.releaseMethod=value(at(index(headers,[/^metode pelepasan dana$/])));
 fields.orderType=value(at(index(headers,[/^tipe pesanan$/])));
 fields.paymentType=value(at(index(headers,[/^metode pembayaran pembeli$/])));
 fields.buyerPaid=num(at(index(headers,[/^jumlah dibayar pembeli$/])));
 return {
   source_sheet:sheet,excel_row_number:rowIndex+1,record_type:'ORDER',
   order_no:value(at(indexes.order)),order_created_date:dateValue(at(indexes.created)),
   released_date:dateValue(at(indexes.released)),
   signed_amount:num(at(indexes.income)),fields
 };
};
export function parseShopeeIncomeWorkbook(wb,fileName,hash){
 const available=wb.SheetNames||[];
 const summaryName=available.find(n=>label(n)==='summary');
 if(!summaryName)throw Error('Sheet Summary tidak ditemukan di Excel.');
 const incomeNames=available.filter(n=>/^penghasilan(?:\s*[-–]\s*\d+)?$/i.test(n.trim()));
 if(!incomeNames.length)throw Error('Tidak ada sheet Penghasilan. Periksa file yang dipilih.');
 const summary=sheetRows(wb.Sheets[summaryName]);
 const from=findLabel(summary,/^dari$/),to=findLabel(summary,/^ke$/);
 const periodStart=from?dateValue(from.row[from.j+1]):'';
 const periodEnd=to?dateValue(to.row[to.j+1]):'';
 const summaryTotal=point(summary,/total yang dilepas/);
 if(!periodStart||!periodEnd||periodEnd<periodStart)throw Error('Periode dari/ke pada Summary tidak dapat dibaca.');
 if(summaryTotal===null)throw Error('Total yang Dilepas pada Summary tidak ditemukan.');
 const errors=[],warnings=[],out=[],orderEvents=new Map(),seenEvents=new Set();
 const counts={ORDER:0,SELLER_FEE:0,ADJUSTMENT:0,SHIPPING_DISCREPANCY:0};
 let gross=0,skuCount=0;
 const ordersByNo=new Map();
 for(const name of incomeNames){
   const rows=sheetRows(wb.Sheets[name]);
   const h=headerIndex(rows,[/^no\.?\s*pesanan$/,/^total penghasilan$/,/^lihat berdasarkan$/]);
   if(h<0){errors.push('Sheet '+name+': header No. Pesanan / Total Penghasilan tidak ditemukan.');continue;}
   const head=rows[h];
   const indexes={
      order:index(head,[/^no\.?\s*pesanan$/]),
      kind:index(head,[/^lihat berdasarkan$/]),
      income:index(head,[/^total penghasilan$/]),
      created:index(head,[/^waktu pesanan dibuat$/,/^tanggal pesanan dibuat$/]),
      released:index(head,[/^tanggal dana dilepaskan$/,/^waktu dana dilepaskan$/])
   };
   if(Object.values(indexes).some(x=>x<0)){
     errors.push('Sheet '+name+': kolom tanggal, tipe baris, nomor pesanan, atau total penghasilan tidak lengkap.');continue;
   }
   for(let i=h+1;i<rows.length;i++){
     const r=rows[i]||[];
     const kind=label(r[indexes.kind]);
     if(kind==='sku'){skuCount++;continue;}
     if(kind!=='order'&&kind!=='pesanan')continue;
     const item=record(name,i,r,head,indexes);
     if(!item.order_no||!item.order_created_date||!item.released_date){
        errors.push('Sheet '+name+', baris '+(i+1)+': No. Pesanan / tanggal tidak lengkap.');continue;
     }
     if(item.released_date<periodStart||item.released_date>periodEnd){
        errors.push('Sheet '+name+', baris '+(i+1)+': tanggal dilepas '+item.released_date+' di luar periode '+periodStart+' sampai '+periodEnd+'.');
     }
     const fingerprint=[item.order_no,item.order_created_date,item.released_date,item.signed_amount].join('|');
     if(seenEvents.has(fingerprint)){
       errors.push('Order yang sama memiliki transaksi identik lebih dari sekali: '+item.order_no);
     }
     seenEvents.add(fingerprint);
     orderEvents.set(item.order_no,(orderEvents.get(item.order_no)||0)+1);
     ordersByNo.set(item.order_no,item);
     out.push(item);counts.ORDER++;gross+=item.signed_amount;
   }
 }
 if(counts.ORDER===0)errors.push('Tidak ada transaksi Order yang dapat dibaca.');
 const sellerNames=available.filter(n=>/^seller fee(?:\s*[-–]\s*\d+)?$/i.test(n.trim()));
 const feeName=sellerNames.length?sellerNames[0]:null, feeMap=new Map();
 let emptyFeeRows=0, duplicateFeeRows=0, conflictFeeRows=0, mismatchFees=0;
 for(const name of sellerNames){
   const rows=sheetRows(wb.Sheets[name]);
   const h=headerIndex(rows,[/^no\.?\s*pesanan$/,/^biaya platform$/]);
   if(h<0){errors.push(name+': header Seller Fee tidak ditemukan.');continue;}
   const head=rows[h],k=index(head,[/^no\.?\s*pesanan$/]);
   const cols={
     platformFee:index(head,[/^biaya platform$/]),
     shippingXtraFee:index(head,[/^biaya gratis ongkir xtra$/]),
     serviceFee:index(head,[/^biaya layanan$/]),
     promotionFee:index(head,[/^biaya promosi$/]),
     otherFee:index(head,[/^biaya lainnya$/])
   };
   if(Object.values(cols).some(v=>v<0)){errors.push(name+': lima kolom Seller Fee tidak lengkap.');continue;}
   for(let rowNum=h+1;rowNum<rows.length;rowNum++){
     const row=rows[rowNum]||[],id=value(row[k]);
     if(!id || /^(jumlah|total|subtotal)$/i.test(id))continue;
     const present=Object.values(cols).some(pos=>row[pos]!==''&&row[pos]!=null);
     if(!present){emptyFeeRows++;continue;}
     const fields={};for(const [key,pos] of Object.entries(cols))fields[key]=num(row[pos]);
     const previous=feeMap.get(id);
     if(previous){
       duplicateFeeRows++;
       if(Object.keys(fields).some(key=>Math.abs(fields[key]-previous.fields[key])>.005)){
         conflictFeeRows++;if(conflictFeeRows<=10)errors.push(name+': biaya duplikat tidak cocok untuk '+id);
       }
       continue;
     }
     feeMap.set(id,{source_sheet:name,excel_row_number:rowNum+1,record_type:'SELLER_FEE',
       order_no:id,order_created_date:'',released_date:'',signed_amount:0,fields});
   }
 }
 for(const [id,fee] of feeMap){
   const order=ordersByNo.get(id);
   if(!order){mismatchFees++;if(mismatchFees<=10)errors.push('Seller Fee tidak punya Order: '+id);continue;}
   if(['platformFee','shippingXtraFee','serviceFee','promotionFee','otherFee'].some(key=>Math.abs(Number(order.fields[key]||0)-Number(fee.fields[key]||0))>.005)){
     mismatchFees++;if(mismatchFees<=10)errors.push('Seller Fee berbeda dari rincian Order: '+id);
   }
 }
 const sellerFeeComplete=feeMap.size===counts.ORDER&&orderEvents.size===counts.ORDER&&mismatchFees===0&&conflictFeeRows===0;
 if(sellerFeeComplete){for(const fee of feeMap.values()){out.push(fee);counts.SELLER_FEE++;}}
 else if(sellerNames.length)warnings.push('Seller Fee lengkap untuk '+feeMap.size+' dari '+counts.ORDER+' Order; sumber utama biaya tetap Order.');
 if(emptyFeeRows)warnings.push(emptyFeeRows+' baris Seller Fee tidak mempunyai nominal.');
 if(duplicateFeeRows)warnings.push(duplicateFeeRows+' baris Seller Fee duplikat identik diabaikan.');
 if(!sellerNames.length)warnings.push('Seller Fee tidak ditemukan; rincian biaya mengacu pada Order.');
 const adjName=available.find(n=>label(n)==='adjustment');
 let adjustmentTotal=0,adjTotal=0;
 if(adjName){
   const rows=sheetRows(wb.Sheets[adjName]);
   const pointVal=point(rows,/^total penyesuaian$/);
   if(pointVal!==null)adjustmentTotal=pointVal;
   const h=headerIndex(rows,[/^biaya penyesuaian$/,/^tanggal penyesuaian dibuat$/]);
   if(h>=0){
     const head=rows[h],keys={
       serial:index(head,[/^no\.?$/]),
       order:index(head,[/^no\.?\s*pesanan terhubung$/]),
       amount:index(head,[/^biaya penyesuaian$/]),
       created:index(head,[/^tanggal penyesuaian dibuat$/]),
       type:index(head,[/^tipe penyesuaian/]),
       reason:index(head,[/^alasan penyesuaian$/]),
       tax:index(head,[/^penyesuaian pajak$/]),
       released:index(head,[/^tanggal dana dilepaskan$/])
     };
     for(let i=h+1;i<rows.length;i++){
       const row=rows[i]||[],serial=value(row[keys.serial]);
       if(!/^\d+$/.test(serial))continue;
       const money=num(row[keys.amount]),order=keys.order>=0?value(row[keys.order]):'';
       out.push({source_sheet:adjName,excel_row_number:i+1,
         record_type:'ADJUSTMENT',order_no:order,
         order_created_date:'',released_date:'',signed_amount:money,
         fields:{adjustmentCreatedDate:dateValue(row[keys.created]),
           adjustmentType:value(row[keys.type]),adjustmentReason:value(row[keys.reason]),
           taxAdjustment:value(row[keys.tax]),relatedReleasedDate:dateValue(row[keys.released])}});
       counts.ADJUSTMENT++;adjTotal+=money;
     }
   }else if(adjustmentTotal!==0)errors.push('Adjustment memiliki jumlah penyesuaian, tetapi rincian transaksinya tidak ditemukan.');
 }else warnings.push('Sheet Adjustment tidak tersedia; dianggap tidak ada penyesuaian pada file ini.');
 const shipName=available.find(n=>label(n)==='shipping fee discrepancy');
 if(shipName){
  const rows=sheetRows(wb.Sheets[shipName]);
  const h=headerIndex(rows,[/^no\.?\s*pesanan$/,/^estimasi ongkos kirim/]);
  if(h>=0){
   const head=rows[h],k={
      no:index(head,[/^no\.?\s*pesanan$/]),
      estimated:index(head,[/^estimasi ongkos kirim/]),
      actual:index(head,[/^ongkos kirim yang dibayarkan ke jasa kirim/]),
      reason:index(head,[/^alasan perbedaan/])
   };
   for(let i=h+1;i<rows.length;i++){
     const row=rows[i]||[],no=value(row[k.no]);
     if(!no)continue;
     out.push({source_sheet:shipName,excel_row_number:i+1,
       record_type:'SHIPPING_DISCREPANCY',order_no:no,
       order_created_date:'',released_date:'',signed_amount:0,
       fields:{estimatedShipping:num(row[k.estimated]),actualShipping:num(row[k.actual]),differenceReason:value(row[k.reason])}});
     counts.SHIPPING_DISCREPANCY++;
   }
  }else warnings.push('Shipping Fee Discrepancy tidak memiliki header yang dikenal; sheet tidak dihitung.');
 }
 if(Math.abs(gross-summaryTotal)>.005)warnings.push('Total Order '+gross.toLocaleString('id-ID')+' belum sesuai dengan Summary '+summaryTotal.toLocaleString('id-ID')+'.');
 if(Math.abs(adjTotal-adjustmentTotal)>.005)warnings.push('Total Adjustment belum sama dengan ringkasan ('+adjTotal+' vs '+adjustmentTotal+').');
 const duplicateOrderCount=[...orderEvents.values()].filter(n=>n>1).length;
 if(duplicateOrderCount)warnings.push(duplicateOrderCount+' nomor pesanan memiliki beberapa transaksi pelepasan dana; akan disimpan per transaksi.');
 const example=ordersByNo.get('260101T5WXS1NB');
 return {
  fileName,hash,periodStart,periodEnd,summaryTotal,adjustmentTotal,
  orderCount:counts.ORDER,feeCount:counts.SELLER_FEE,
  adjustmentCount:counts.ADJUSTMENT,discrepancyCount:counts.SHIPPING_DISCREPANCY,
  skuCount,localIncomeTotal:gross,localAdjustmentTotal:adjTotal,mismatchFees,
  duplicateOrderCount,incomeSheets:incomeNames,sellerSheets:sellerNames,sellerFeeComplete,errors,warnings,
  example:example?{orderNo:example.order_no,created:example.order_created_date,
   released:example.released_date,net:example.signed_amount,
   productGross:example.fields.productGross,platformFee:example.fields.platformFee,
   serviceFee:example.fields.serviceFee,otherFee:example.fields.otherFee}:null,
  rows:out
 };
}
