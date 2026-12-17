// Parse the actual cell coordinates. Some Seller Center exports declare !ref=A1
// and repeat <row> elements for each cell, so sheet_to_json alone can lose columns.
const required=['Return Order ID','Order ID','SKU ID','Return Quantity','Return Status','Return Sub Status','Time Requested','Return Type','Return Logistics Tracking ID'];
const clean=v=>String(v??'').trim();
const id=(cell,label,row)=>{
 if(cell?.t==='n'&&(!Number.isSafeInteger(cell.v)))throw Error('Baris '+row+': '+label+' harus berupa teks agar ID tidak terpotong.');
 const s=clean(cell?.v);
 if(!/^\d{10,30}$/.test(s))throw Error('Baris '+row+': '+label+' tidak valid.');
 return s;
};
export function dateText(value,label,row,optional=false){
 const s=clean(value);if(!s&&optional)return null;
 const m=s.match(/^(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2}):(\d{2})$/);
 if(!m)throw Error('Baris '+row+': format '+label+' tidak valid.');
 const [,d,mo,y,h,mi,se]=m;const iso=y+'-'+mo+'-'+d+'T'+h+':'+mi+':'+se;
 if(Number.isNaN(Date.parse(iso+'Z'))||new Date(iso+'Z').toISOString().slice(0,19)!==iso)throw Error('Baris '+row+': tanggal '+label+' tidak valid.');
 return iso.replace('T',' ');
}
function money(v,label,row){
 let s=clean(v);if(!s||s==='-')return null;
 if(typeof v==='number'){if(!Number.isFinite(v))throw Error('Baris '+row+': '+label+' tidak valid.');return String(v);}
 s=s.replace(/^(?:IDR|Rp)\s*/i,'').replace(/\s/g,'');
 if(/^[-+]?\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(s))s=s.replace(/\./g,'').replace(',','.');
 else if(/^[-+]?\d+(?:,\d{1,2})?$/.test(s))s=s.replace(',','.');
 if(!/^[-+]?\d+(?:\.\d{1,2})?$/.test(s))throw Error('Baris '+row+': '+label+' tidak valid.');
 return s;
}
export function parseReturnSheet(sheet){
 const rows=new Map();
 for(const [addr,cell] of Object.entries(sheet)){
  const m=addr.match(/^([A-Z]+)(\d+)$/);if(!m||!cell)continue;
  const n=Number(m[2]);if(n>50001)throw Error('Maksimum 50.000 baris per file.');if(!rows.has(n))rows.set(n,new Map());rows.get(n).set(m[1],cell);
 }
 const headers=new Map([...rows.get(1)||[]].map(([col,cell])=>[clean(cell.v),col]));
 const missing=required.filter(name=>!headers.has(name));if(missing.length)throw Error('Kolom wajib belum lengkap: '+missing.join(', '));
 const result=[],seen=new Set();for(const [n,row] of [...rows.entries()].sort((a,b)=>a[0]-b[0])){
  if(n===1||![...row.values()].some(c=>clean(c.v)))continue;
  const cell=name=>row.get(headers.get(name)),value=name=>clean(cell(name)?.v),nullable=name=>value(name)||null;
  const return_order_id=id(cell('Return Order ID'),'Return Order ID',n),order_no=id(cell('Order ID'),'Order ID',n),sku_id=id(cell('SKU ID'),'SKU ID',n);
  const key=return_order_id+'|'+sku_id;if(seen.has(key))throw Error('Baris '+n+': Return Order ID dan SKU ID duplikat.');seen.add(key);
  const qty=Number(value('Return Quantity'));if(!Number.isInteger(qty)||qty<1||qty>100000)throw Error('Baris '+n+': Return Quantity tidak valid.');
  result.push({return_order_id,order_no,sku_id,seller_sku:nullable('Seller SKU'),product_name:nullable('Product Name'),sku_name:nullable('SKU Name'),
   order_status:nullable('Order Status'),order_substatus:nullable('Order Substatus'),return_type:nullable('Return Type'),
   requested_at:dateText(value('Time Requested'),'Time Requested',n),return_reason:nullable('Return Reason'),return_quantity:qty,
   return_unit_price:money(cell('Return unit price')?.v,'Return unit price',n),return_tracking_id:nullable('Return Logistics Tracking ID'),
   return_status:nullable('Return Status'),return_substatus:nullable('Return Sub Status'),refund_at:dateText(value('Refund Time'),'Refund Time',n,true),
   dispute_status:nullable('Dispute Status'),appeal_status:nullable('Appeal Status'),compensation_status:nullable('Compensation Status'),
   compensation_amount:money(cell('Compensation Amount')?.v,'Compensation Amount',n),order_amount:money(cell('Order Amount')?.v,'Order Amount',n)});
 }
 if(!result.length)throw Error('File tidak berisi pengajuan.');return result;
}
export function exportTimestamp(value){
 const s=clean(value);if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(s))throw Error('Isi tanggal dan waktu export (WIB).');
 const iso=s.length===16?s+':00':s;if(Number.isNaN(Date.parse(iso+'Z'))||new Date(iso+'Z').toISOString().slice(0,19)!==iso)throw Error('Tanggal export tidak valid.');
 return iso.replace('T',' ');
}
export function summarizeReturnRows(rows){
 const ids=new Set(),orders=new Set(),statuses={};for(const r of rows){
  ids.add(r.return_order_id);orders.add(r.order_no);const s=r.return_status||'(Kosong)';
  if(!Object.hasOwn(statuses,s))Object.defineProperty(statuses,s,{value:{ids:new Set(),units:0},enumerable:true});
  statuses[s].ids.add(r.return_order_id);statuses[s].units+=r.return_quantity;
 }
 return {rows:rows.length,cases:ids.size,orders:orders.size,statuses:Object.entries(statuses).map(([status,x])=>({status,cases:x.ids.size,units:x.units}))};
}

const decodeXml=s=>s.replace(/&(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);/g,m=>{
 const map={'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'"};
 if(Object.hasOwn(map,m))return map[m];const num=m[2]==='x'?parseInt(m.slice(3,-1),16):Number(m.slice(2,-1));
 return String.fromCodePoint(num);
});
// Narrow fallback for the malformed "A1" Seller Center XML: all cells are
// declared as strings at explicit coordinates. Reject unexpected cell types.
export function parseMalformedReturnXml(xml){
 const data=xml.match(/<sheetData(?:\s[^>]*)?>([\s\S]*?)<\/sheetData>/)?.[1];
 if(!data||!xml.includes('Return Order ID'))throw Error('Sheet laporan pengembalian tidak ditemukan.');
 const cells={};
 for(const m of data.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)){
  const addr=m[1].match(/\br="([A-Z]+\d+)"/)?.[1],type=m[1].match(/\bt="([^"]+)"/)?.[1];if(!addr)continue;
  const val=(m[2]||'').match(/<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/)?.[1]??'';
  if(type!=='str'&&type!==undefined)throw Error('Format sel laporan tidak didukung pada '+addr+'.');
  cells[addr]={t:type==='str'?'s':'n',v:type==='str'?decodeXml(val):val?Number(val):''};
 }
 return parseReturnSheet(cells);
}
