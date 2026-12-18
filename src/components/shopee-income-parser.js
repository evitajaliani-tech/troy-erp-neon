
import * as XLSX from 'xlsx';
import { incomeSheetType,isIncomeDate } from '../lib/shopee-income-sources.mjs';
import { buildShopeeColumnMapping,extractShopeeIncomeFields,reconcileShopeeIncomeRow,shopeeIncomeNumber as num,SHOPEE_INCOME_MAPPING_VERSION } from '../lib/shopee-income-column-mapping.mjs';

const label=value=>String(value==null?'':value).toLowerCase().replace(/\s+/g,' ').trim();
const value=value=>String(value==null?'':value).trim();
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
const record=(sheet,rowIndex,source,mapping,indexes)=>{
 const at=n=>n>=0?source[n]:'';
 const fields=extractShopeeIncomeFields(source,mapping);
 fields.releaseMethod=value(at(indexes.releaseMethod));
 fields.orderType=value(at(indexes.orderType));
 fields.paymentType=value(at(indexes.paymentType));
 fields.buyerPaid=num(at(indexes.buyerPaid));
 const net=num(at(indexes.income));
 const check=reconcileShopeeIncomeRow(fields,net);
 fields.mappingReconciliationGap=check.gap;
 return {
   source_sheet:sheet,excel_row_number:rowIndex+1,record_type:'ORDER',
   order_no:value(at(indexes.order)),order_created_date:dateValue(at(indexes.created)),
   released_date:dateValue(at(indexes.released)),
   signed_amount:net,fields
 };
};
export function readShopeeIncomeWorkbook(buffer) {
 const names=XLSX.read(buffer,{type:'array',bookSheets:true}).SheetNames;
 const sheets=names.filter(name=>incomeSheetType(name));
 return XLSX.read(buffer,{type:'array',cellDates:false,raw:true,sheets});
}

export function parseShopeeIncomeWorkbook(wb,fileName,hash,customMappings={}){
 const available=wb.SheetNames||[];
 const sheetsOfType=type=>available.filter(name=>incomeSheetType(name)===type);
 const incomeNames=sheetsOfType('ORDER');
 if(!incomeNames.length)throw Error('Tidak ada sheet Penghasilan. Periksa file yang dipilih.');
 const errors=[],warnings=[],out=[],orderEvents=new Map(),seenEvents=new Set();
 const counts={ORDER:0,ADJUSTMENT:0,SHIPPING_DISCREPANCY:0};
 let orderNet=0,skuCount=0,periodStart='',periodEnd='',example;
 const mappingSheets=[];
 const unmappedFees=new Map();
 let unreconciledRows=0;
 let unreconciledTotal=0;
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
      released:index(head,[/^tanggal dana dilepaskan$/,/^waktu dana dilepaskan$/]),
      releaseMethod:index(head,[/^metode pelepasan dana$/]),
      orderType:index(head,[/^tipe pesanan$/]),
      paymentType:index(head,[/^metode pembayaran pembeli$/]),
      buyerPaid:index(head,[/^jumlah dibayar pembeli$/])
   };
   if(['order','kind','income','created','released'].some(k=>indexes[k]<0)){
     errors.push('Sheet '+name+': kolom tanggal, tipe baris, nomor pesanan, atau total penghasilan tidak lengkap.');continue;
   }
   const mapping=buildShopeeColumnMapping(head,rows[h-1]||[],rows[h-2]||[],customMappings);
   mappingSheets.push({sheet:name,version:mapping.version,recognized:Object.keys(mapping.locations).length,
     newColumns:mapping.extras.map(x=>({header:x.header,group:x.group,status:x.status})),
     missingRequired:mapping.missingRequired,duplicateColumns:mapping.duplicates});
   if(mapping.missingRequired.length)errors.push(name+': kolom dasar tidak ditemukan: '+mapping.missingRequired.join(', '));
   if(mapping.duplicates.length)errors.push(name+': nama kolom penting duplikat: '+mapping.duplicates.map(x=>x.field).join(', '));
   for(let i=h+1;i<rows.length;i++){
     const r=rows[i]||[];
     const kind=label(r[indexes.kind]);
     if(kind==='sku'){skuCount++;continue;}
     if(kind!=='order'&&kind!=='pesanan')continue;
     const item=record(name,i,r,mapping,indexes);
     for(const extra of item.fields.extraFeeComponents||[]){
       const key=extra.header+'|'+extra.group;
       const previous=unmappedFees.get(key)||{header:extra.header,group:extra.group,status:extra.status,total:0,orders:0};
       previous.total+=extra.amount;previous.orders++;
       unmappedFees.set(key,previous);
     }
     if(Math.abs(item.fields.mappingReconciliationGap)>0.01){
       unreconciledRows++;unreconciledTotal+=item.fields.mappingReconciliationGap;
       if(unreconciledRows<=8)errors.push(name+', baris '+(i+1)+', pesanan '+item.order_no+': selisih rekonsiliasi '+item.fields.mappingReconciliationGap+'; periksa mapping biaya.');
     }
     if(!item.order_no||!isIncomeDate(item.order_created_date)||!isIncomeDate(item.released_date)){
        errors.push('Sheet '+name+', baris '+(i+1)+': No. Pesanan atau tanggal tidak valid.');continue;
     }
     if(!periodStart||item.released_date<periodStart)periodStart=item.released_date;
     if(!periodEnd||item.released_date>periodEnd)periodEnd=item.released_date;
     const fingerprint=[item.order_no,item.order_created_date,item.released_date,item.signed_amount].join('|');
     if(seenEvents.has(fingerprint)){
       errors.push('Order yang sama memiliki transaksi identik lebih dari sekali: '+item.order_no);
     }
     seenEvents.add(fingerprint);
     orderEvents.set(item.order_no,(orderEvents.get(item.order_no)||0)+1);
     if(item.order_no==='260101T5WXS1NB')example=item;
     out.push(item);counts.ORDER++;orderNet+=item.signed_amount;
   }
 }
 if(counts.ORDER===0)errors.push('Tidak ada transaksi Order yang dapat dibaca.');
 const adjustmentNames=sheetsOfType('ADJUSTMENT');
 let adjTotal=0;
 for(const adjName of adjustmentNames){
   const rows=sheetRows(wb.Sheets[adjName]);
   const printedTotal=point(rows,/^total penyesuaian$/);
   let sheetTotal=0;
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
       if(keys.serial>=0 ? !/^\d+$/.test(serial) : !isIncomeDate(dateValue(row[keys.created])))continue;
       const money=num(row[keys.amount]),order=keys.order>=0?value(row[keys.order]):'';
       out.push({source_sheet:adjName,excel_row_number:i+1,
         record_type:'ADJUSTMENT',order_no:order,
         order_created_date:'',released_date:'',signed_amount:money,
         fields:{adjustmentCreatedDate:dateValue(row[keys.created]),
           adjustmentType:value(row[keys.type]),adjustmentReason:value(row[keys.reason]),
           taxAdjustment:value(row[keys.tax]),relatedReleasedDate:dateValue(row[keys.released])}});
       counts.ADJUSTMENT++;sheetTotal+=money;
     }
   }
   if(printedTotal!==null&&Math.abs(sheetTotal-printedTotal)>0.005){
     errors.push(adjName+': total rincian penyesuaian '+sheetTotal+' berbeda dari Total Penyesuaian '+printedTotal+'.');
   }
   adjTotal+=sheetTotal;
 }
 const shippingNames=sheetsOfType('SHIPPING_DISCREPANCY');
 for(const shipName of shippingNames){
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
     if(!no||/^(total|subtotal|jumlah)$/i.test(no))continue;
     out.push({source_sheet:shipName,excel_row_number:i+1,
       record_type:'SHIPPING_DISCREPANCY',order_no:no,
       order_created_date:'',released_date:'',signed_amount:0,
       fields:{estimatedShipping:num(row[k.estimated]),actualShipping:num(row[k.actual]),differenceReason:value(row[k.reason])}});
     counts.SHIPPING_DISCREPANCY++;
   }
  }else warnings.push('Shipping Fee Discrepancy tidak memiliki header yang dikenal; sheet tidak dihitung.');
 }
 if(unreconciledRows>0)errors.push(unreconciledRows+' transaksi tidak dapat direkonsiliasi; total selisih '+Math.round(unreconciledTotal)+' — perbaiki mapping sebelum upload.');
 if([...unmappedFees.values()].some(f=>f.status==='NEEDS_MAPPING'))errors.push('Ada kolom biaya baru yang belum memiliki kelompok. Pilih mapping kategori sebelum menyimpan data.');
 const duplicateOrderCount=[...orderEvents.values()].filter(n=>n>1).length;
 if(duplicateOrderCount)warnings.push(duplicateOrderCount+' nomor pesanan memiliki beberapa transaksi pelepasan dana; akan disimpan per transaksi.');
 return {
  fileName,hash,periodStart,periodEnd,
  mappingVersion:SHOPEE_INCOME_MAPPING_VERSION,mappingSheets,feeMappingReview:[...unmappedFees.values()],
  unreconciledRows,unreconciledTotal,
  orderCount:counts.ORDER,
  adjustmentCount:counts.ADJUSTMENT,discrepancyCount:counts.SHIPPING_DISCREPANCY,
  skuCount,orderNet,adjustmentNet:adjTotal,
  duplicateOrderCount,incomeSheets:incomeNames,errors,warnings,
  example:example?{orderNo:example.order_no,created:example.order_created_date,
   released:example.released_date,net:example.signed_amount,
   productGross:example.fields.productGross,platformFee:example.fields.platformFee,
   serviceFee:example.fields.serviceFee,otherFee:example.fields.otherFee}:null,
  rows:out
 };
}
