// TikTok + Tokopedia combined Seller Center: lossless source staging helpers.
// This module intentionally performs no revenue/fee/net accounting classification.
const key=value=>String(value??'').normalize('NFKC').toLowerCase().replace(/[^a-z0-9]/g,'');
const orderKeys=new Set(['orderid','orderno','ordernumber','nomorpesanan','idpesananpenyesuaian','idpesananterkait','relatedorderid','relatedorderno','associatedorderid','associatedorderno','linkedorderid']);
const channelKeys=new Set(['purchasechannel','orderchannel','saleschannel','channel','marketplace','platform','sumberpesanan']);
const sourceHeaderHints=/order|pesanan|transaction|transaksi|settlement|payout|penghasilan|pendapatan|amount|jumlah|nominal|net|income|revenue|refund|return|fee|biaya|komisi|tanggal|date|time|waktu|payment|pembayaran|wallet|saldo|adjustment|penyesuaian|sumber/i;

export const normalizeTTHeader=key;

export function getOrderId(cells={}){
 const kind=key(Object.entries(cells).find(([name])=>key(name)==='jenistransaksi')?.[1]);
 // An adjustment identifier is not the original order number. Use its linked order.
 const isAdjustment=Boolean(kind)&&kind!=='pesanan'&&kind!=='order';
 const relatedKeys=new Set(['idpesananterkait','relatedorderid','relatedorderno','associatedorderid','associatedorderno','linkedorderid']);
 const allowed=isAdjustment?relatedKeys:orderKeys;
 for(const [name,value] of Object.entries(cells)){
   if(!allowed.has(key(name)) || value==null || String(value).trim()==='')continue;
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
// The known Indonesian Income export has one event-level detail tab plus supporting
// reports, bank withdrawals and fee definitions. These must never be summed as orders.
const asNumber=v=>{
 if(v===null||v===undefined||String(v).trim()==='')return 0;
 if(typeof v==='number')return Number.isFinite(v)?v:NaN;
 const t=String(v).trim().replace(/^rp\\s*/i,'').replace(/\\s/g,'');
 if(/^-?\\d+(?:\\.\\d+)?$/.test(t))return Number(t);
 if(/^-?\\d{1,3}(?:\\.\\d{3})+(?:,\\d+)?$/.test(t))return Number(t.replace(/\\./g,'').replace(',','.'));
 return NaN;
};
const normHeaderRow=row=>new Set((row||[]).map(normalizeTTHeader));
const isKnownIncomeDetail=sheet=>/^detail pesanan$/i.test(String(sheet.sheetName||'').trim()) &&
 (sheet.matrix||[]).slice(0,8).some(row=>{
   const fields=normHeaderRow(row);
   return fields.has('idpesananpenyesuaian')&&fields.has('jenistransaksi') &&
     fields.has('jumlahpenyelesaianpembayaran')&&fields.has('sumberpesanan');
 });
const reportMetric=(matrix,name)=>{
 for(const row of matrix||[]){
   const at=(row||[]).findIndex(v=>normalizeTTHeader(v)===normalizeTTHeader(name));
   if(at<0)continue;
   for(const v of (row||[]).slice(at+1)){
     const n=asNumber(v);
     if(Number.isFinite(n)&&v!==null&&String(v).trim()!=='')return n;
   }
 }
 return null;
};
export function buildTTFinanceSourcePreview(sheets,scope='MIXED',options={}){
 if(!Array.isArray(sheets)||!sheets.length)throw Error('File tidak memiliki sheet yang dapat dibaca.');
 if(!['MIXED','TIKTOK_ID','TOKOPEDIA'].includes(scope))throw Error('Pilihan channel tidak valid.');
 const knownDetail=sheets.filter(isKnownIncomeDetail);
 if(knownDetail.length>1)throw Error('Terdapat lebih dari satu sheet Detail pesanan yang tidak dapat dibedakan.');
 if(options.requireKnownIncome&&!knownDetail.length)
   throw Error('Format belum dikenali sebagai Income TikTok–Tokopedia. Jangan gunakan file pesanan/Onhold atau laporan lain pada menu pencairan.');
 const targeted=knownDetail.length?knownDetail:sheets;
 const parsed=targeted.map(({sheetName,matrix})=>parseTTFinanceMatrix(matrix,sheetName,scope)).filter(Boolean);
 if(!parsed.length)throw Error('Tidak ditemukan tabel transaksi dengan header dan baris data. Pastikan file laporan pencairan, bukan ringkasan kosong.');
 const allRows=parsed.flatMap(x=>x.rows);
 if(allRows.length>200000)throw Error('File berisi lebih dari 200.000 baris. Pisahkan menjadi beberapa file.');
 let settlementReview=null;
 if(knownDetail.length){
   const report=sheets.find(x=>/^laporan$/i.test(String(x.sheetName||'').trim()));
   if(!report)throw Error('Sheet Laporan tidak ditemukan. Ekspor ulang file Income lengkap dari Seller Center.');
   const reportNet=reportMetric(report.matrix,'Jumlah penyelesaian pembayaran');
   if(reportNet===null)throw Error('Total penyelesaian pembayaran di sheet Laporan tidak ditemukan.');
   const totals={net:0,revenue:0,fees:0,adjustments:0,nonOrderTransactions:0,unreconciledRows:0};
   for(const entry of allRows){
     const c=entry.cells;
     const values=['Jumlah penyelesaian pembayaran','Total Pendapatan','Total Biaya','Jumlah penyesuaian'].map(h=>asNumber(c[h]));
     if(values.some(n=>!Number.isFinite(n)))
       throw Error('Baris '+entry.rowNumber+' memiliki nilai uang yang tidak valid.');
     const [net,revenue,fees,adjustments]=values;
     totals.net+=net;totals.revenue+=revenue;totals.fees+=fees;totals.adjustments+=adjustments;
     if(Math.abs(net-revenue-fees-adjustments)>0.01)totals.unreconciledRows++;
     if(normalizeTTHeader(c['Jenis transaksi'])!=='pesanan')totals.nonOrderTransactions++;
   }
   if(totals.unreconciledRows)
     throw Error(totals.unreconciledRows+' baris detail tidak cocok: net ≠ pendapatan + biaya + penyesuaian.');
   if(Math.abs(totals.net-reportNet)>0.01)
     throw Error('Total Detail pesanan ('+totals.net+') tidak cocok dengan Laporan ('+reportNet+').');
   settlementReview={...totals,reportNet,period:reportMetric(report.matrix,'Periode')||null,
     supportingSheets:sheets.filter(s=>s!==knownDetail[0]).map(s=>s.sheetName)};
 }
 return {
   manifest:parsed.map(({sheetName,headerRow,headers,rowCount,warnings})=>({sheetName,headerRow,headers,rowCount,warnings})),
   rows:allRows,
   sourceFormat:knownDetail.length?'TIKTOK_TOKOPEDIA_INCOME_ID':'UNMAPPED_SOURCE',
   settlementReview,
   totals:{
     rows:allRows.length,
     sheets:sheets.length,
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
