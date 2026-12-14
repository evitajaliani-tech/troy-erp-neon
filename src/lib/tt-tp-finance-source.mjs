// TikTok + Tokopedia combined Seller Center: lossless source staging helpers.
// This module intentionally performs no revenue/fee/net accounting classification.
const key=value=>String(value??'').normalize('NFKC').toLowerCase().replace(/[^a-z0-9]/g,'');
const orderKeys=new Set(['orderid','orderno','ordernumber','nomorpesanan','relatedorderid','relatedorderno','associatedorderid','associatedorderno','linkedorderid']);
const channelKeys=new Set(['purchasechannel','orderchannel','saleschannel','channel','marketplace','platform']);
const sourceHeaderHints=/order|pesanan|transaction|transaksi|settlement|payout|penghasilan|pendapatan|amount|jumlah|nominal|net|income|revenue|refund|return|fee|biaya|komisi|tanggal|date|time|waktu|payment|pembayaran|wallet|saldo|adjustment|penyesuaian|sumber/i;

export const normalizeTTHeader=key;

export function getOrderId(cells={}){
 for(const [name,value] of Object.entries(cells)){
   if(!orderKeys.has(key(name)) || value==null || String(value).trim()==='')continue;
   if(typeof value==='number' && !Number.isSafeInteger(value))
     throw Error('Kolom nomor pesanan disimpan sebagai angka Excel yang tidak presisi. Ekspor ulang sebagai teks.');
   const order=String(value).trim();
   if(/^\d+(?:\.\d+)?e[+-]?\d+$/i.test(order))
     throw Error('Nomor pesanan berbentuk notasi ilmiah. Ekspor ulang sebagai teks agar digit tidak berubah.');
   if(order.length>120)throw Error('Nomor pesanan terlalu panjang.');
   return order;
 }
 return null;
}
export function detectTTChannel(cells={},scope='MIXED'){
 const channels=new Set();
 for(const [name,value] of Object.entries(cells)){
   if(!channelKeys.has(key(name)))continue;
   const v=key(value);
   if(v==='tokopedia' || v==='tokopediaid')channels.add('TOKOPEDIA');
   if(['tiktok','tiktokshop','tiktokshopid','tiktokid','aplikasitiktok'].includes(v))channels.add('TIKTOK_ID');
 }
 if(channels.size>1)throw Error('Satu baris mempunyai penanda channel yang bertentangan.');
 const channel=[...channels][0]||null;
 if(scope!=='MIXED' && channel && scope!==channel)
   throw Error('Channel dalam file bertentangan dengan pilihan sumber. Gunakan Gabungan atau pilih channel yang tepat.');
 return channel || (scope==='MIXED'?null:scope);
}

export function findTTHeaderRow(matrix=[]){
 let bestIndex=-1,bestScore=-1;
 for(let i=0;i<Math.min(30,matrix.length);i++){
   const values=(matrix[i]||[]).map(v=>String(v??'').trim()).filter(Boolean);
   if(values.length<3)continue;
   const unique=new Set(values.map(key));
   if(unique.size<Math.max(3,Math.floor(values.length*.7)))continue;
   const hint=values.filter(v=>sourceHeaderHints.test(v)).length;
   const looksText=values.filter(v=>/[a-zA-Z]/.test(v)).length;
   const score=hint*4+looksText/values.length-i*.05;
   if(score>bestScore){bestScore=score;bestIndex=i;}
 }
 return bestIndex;
}

export function parseTTFinanceMatrix(matrix,sheetName,scope='MIXED'){
 if(!Array.isArray(matrix)||matrix.length===0)return null;
 const headerIndex=findTTHeaderRow(matrix);
 if(headerIndex<0)return null;
 const rawHeaders=(matrix[headerIndex]||[]).map(x=>String(x??'').trim());
 const headers=[],seen=new Map(),warnings=[];
 for(let i=0;i<rawHeaders.length;i++){
   const original=rawHeaders[i]||'Kolom '+(i+1)+' (tanpa header)';
   const found=seen.get(key(original))||0;
   seen.set(key(original),found+1);
   if(found)warnings.push('Header duplikat: '+original);
   headers.push(found?original+' ['+(found+1)+']':original);
 }
 const check=new Set(headers.map(key));
 // This is an OrderSKUList export, not an Income/Settlement source.
 if(check.has('orderstatus')&&check.has('skuid')&&check.has('skuquantityofreturn')){
   throw Error('File '+sheetName+' adalah ekspor pesanan OrderSKUList. Gunakan menu Sales → Marketplace Orders → TikTok Tokopedia untuk file ini.');
 }
 const result=[];
 for(let i=headerIndex+1;i<matrix.length;i++){
   const values=matrix[i]||[];
   if(!values.some(v=>v!=null&&String(v).trim()!==''))continue;
   const cells={};
   for(let j=0;j<headers.length;j++){
     const v=values[j];
     if(v==null||String(v)==='')continue;
     if(typeof v==='number'&&!Number.isFinite(v))throw Error('Nilai numerik tidak valid pada baris '+(i+1)+'.');
     cells[headers[j]]=typeof v==='object'?String(v):v;
   }
   // Client-side identity validation. The server repeats this check.
   const orderNo=getOrderId(cells);
   const sourceChannel=detectTTChannel(cells,scope);
   result.push({sheetName,rowNumber:i+1,cells,orderNo,sourceChannel});
 }
 if(!result.length)return null;
 return {
   sheetName,headerRow:headerIndex+1,headers,rowCount:result.length,
   warnings,rows:result
 };
}
export function buildTTFinanceSourcePreview(sheets,scope='MIXED'){
 if(!Array.isArray(sheets)||!sheets.length)throw Error('File tidak memiliki sheet yang dapat dibaca.');
 if(!['MIXED','TIKTOK_ID','TOKOPEDIA'].includes(scope))throw Error('Pilihan channel tidak valid.');
 const parsed=sheets.map(({sheetName,matrix})=>parseTTFinanceMatrix(matrix,sheetName,scope)).filter(Boolean);
 if(!parsed.length)throw Error('Tidak ditemukan tabel transaksi dengan header dan baris data. Pastikan file laporan pencairan, bukan ringkasan kosong.');
 const allRows=parsed.flatMap(x=>x.rows);
 if(allRows.length>200000)throw Error('File berisi lebih dari 200.000 baris. Pisahkan menjadi beberapa file.');
 return {
   manifest:parsed.map(({sheetName,headerRow,headers,rowCount,warnings})=>({sheetName,headerRow,headers,rowCount,warnings})),
   rows:allRows,
   totals:{
     rows:allRows.length,
     sheets:parsed.length,
     tiktok:allRows.filter(r=>r.sourceChannel==='TIKTOK_ID').length,
     tokopedia:allRows.filter(r=>r.sourceChannel==='TOKOPEDIA').length,
     unassigned:allRows.filter(r=>!r.sourceChannel).length,
     identifiedOrders:allRows.filter(r=>!!r.orderNo).length
   },
   sample:allRows.slice(0,5).map(({sheetName,rowNumber,orderNo,sourceChannel,cells})=>({
     sheetName,rowNumber,orderNo,sourceChannel,cells
   }))
 };
}
