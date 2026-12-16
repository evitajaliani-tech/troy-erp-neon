'use client';
import {useEffect,useState} from 'react';
const HDR=["Order ID","Order Status","Order Substatus","Cancelation/Return Type","Normal or Pre-order","SKU ID","Seller SKU","Product Name","Variation","Quantity","Sku Quantity of return","SKU Unit Original Price","SKU Subtotal Before Discount","SKU Platform Discount","SKU Seller Discount","SKU Subtotal After Discount","Shipping Fee After Discount","Original Shipping Fee","Shipping Fee Seller Discount","Shipping Fee Platform Discount","Distance Shipping Fee","Distance Fee","Order Refund Amount","Payment platform discount","Buyer Service Fee","Handling Fee","Shipping Insurance","Item Insurance","Order Amount","Created Time","Paid Time","RTS Time","Shipped Time","Delivered Time","Cancelled Time","Cancel By","Cancel Reason","Fulfillment Type","Warehouse Name","Tracking ID","Delivery Option","Shipping Provider Name","Buyer Message","Buyer Username","Recipient","Phone #","Zipcode","Country","Province","Regency and City","Districts","Villages","Detail Address","Additional address information","Payment Method","Weight(kg)","Product Category","Package ID","Purchase Channel","Seller Note","Checked Status","Checked Marked by","Tokopedia Invoice Number","Order Channel","Creator Handle"];
const fmt=n=>Number(n||0).toLocaleString('id-ID');
const str=v=>v==null?'':String(v).trim();
const ch=(purchase)=>purchase==='Aplikasi TikTok'?'TikTok':purchase==='Tokopedia'?'Tokopedia':'Lainnya';
function checkGroup(files){
 if(!files.length)throw Error('Pilih satu atau beberapa file Excel.');
 if(files.length>24)throw Error('Maksimal 24 file part sekaligus.');
 const seen=new Set();
 const parts=files.map(f=>{if(!f.name.toLowerCase().endsWith('.xlsx'))throw Error('Hanya Excel .xlsx yang diperbolehkan.');
 const match=f.name.match(/part[_ -]?(\d+)[_ ]of[_ -]?(\d+)/i);
 if(seen.has(f.name))throw Error('Ada nama file duplikat.');seen.add(f.name);
 return {file:f,part:match?+match[1]:null,count:match?+match[2]:null};});
 if(parts.some(x=>x.part!==null)){
  if(parts.some(x=>x.part===null))throw Error('Jangan mencampur file part dengan file tanpa nomor part.');
  const count=parts[0].count;
  if(count!==parts.length||parts.some(x=>x.count!==count)||new Set(parts.map(x=>x.part)).size!==count||parts.some(x=>x.part<1||x.part>count))throw Error('File part belum lengkap. Pilih seluruh part dari 1 sampai '+count+'.');
  parts.sort((a,b)=>a.part-b.part);
 }
 return parts;
}
async function scan(file){
 if(file.size>25*1024*1024)throw Error('File terlalu besar (>25 MB): '+file.name);
 const bytes=await file.arrayBuffer(),xlsx=await import('xlsx');
 const w=xlsx.read(bytes,{type:'array',cellDates:false});
 const sheet=w.Sheets['OrderSKUList'];
 if(!sheet)throw Error('Sheet OrderSKUList tidak ditemukan: '+file.name);
 const matrix=xlsx.utils.sheet_to_json(sheet,{header:1,defval:'',raw:false,blankrows:false});
 if(matrix.length<3||HDR.some((h,i)=>h!==str(matrix[0][i]))||matrix[0].length!==65)throw Error('Header Excel tidak sesuai 65 kolom master: '+file.name);
 const data=[];
 for(let i=2;i<matrix.length;i++){
  const cell=matrix[i];if(cell.every(x=>str(x)===''))continue;
  const obj={};HDR.forEach((h,j)=>obj[h]=str(cell[j]));
  if(!/^\d{15,22}$/.test(obj['Order ID']))throw Error('Order ID bukan angka teks 15–22 digit pada '+file.name+' baris '+(i+1));
  if(!/^\d{10,22}$/.test(obj['SKU ID']))throw Error('SKU ID tidak valid pada '+file.name+' baris '+(i+1));
  if(!['Aplikasi TikTok','Tokopedia'].includes(obj['Purchase Channel']))throw Error('Purchase Channel tidak valid pada '+file.name+' baris '+(i+1));
  if(!/^\d\d\/\d\d\/\d{4} \d\d:\d\d:\d\d$/.test(obj['Created Time']))throw Error('Format Created Time tidak cocok pada '+file.name+' baris '+(i+1));
  if(!Number.isInteger(+obj.Quantity)||+obj.Quantity<1)throw Error('Qty tidak valid pada '+file.name+' baris '+(i+1));
  data.push({rowNumber:i+1,values:obj});
 }
 if(!data.length||data.length>25000)throw Error('Setiap file harus memiliki 1–25.000 baris data.');
 const digest=await crypto.subtle.digest('SHA-256',bytes);
 const hash=[...new Uint8Array(digest)].map(v=>v.toString(16).padStart(2,'0')).join('');
 return {name:file.name,hash,rows:data,channels:[...new Set(data.map(x=>x.values['Purchase Channel']))]};
}
async function send(body){
 const response=await fetch('/api/marketplace/import',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store'});
 const data=await response.json().catch(()=>({error:'Server tidak memberi respons valid.'}));
 if(!response.ok)throw Error(data.error||'Proses impor tidak berhasil.');
 return data;
}
export default function MarketUpload({onSaved,initialOpen=false,onBusyChange}){
 const [open,setOpen]=useState(initialOpen),[files,setFiles]=useState([]),[progress,setProgress]=useState(0),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState(''),[batch,setBatch]=useState(null),[preview,setPreview]=useState(null),[confirmOverride,setConfirmOverride]=useState(false),[done,setDone]=useState(null);
 useEffect(()=>{onBusyChange?.(busy);},[busy,onBusyChange]);
 function clear(){setProgress(0);setMessage('');setError('');setBatch(null);setPreview(null);setConfirmOverride(false);setDone(null);}
 async function upload(){
  clear();setBusy(true);
  try{
   const selected=checkGroup(files);
   const decoded=[];
   for(let n=0;n<selected.length;n++){setMessage('Membaca file '+(n+1)+'/'+selected.length);decoded.push(await scan(selected[n].file));}
   const total=decoded.reduce((s,x)=>s+x.rows.length,0);
   if(total>100000)throw Error('Maksimum 100.000 baris per upload gabungan.');
   setMessage('Menyiapkan sesi upload');
   const started=await send({action:'start',files:decoded.map(x=>({name:x.name,sha256:x.hash,rows:x.rows.length}))});
   if(started.alreadyImported){setMessage(started.message);return;}
   const byName=new Map(started.files.map(x=>[x.name,x.fileId]));
   const rows=[];
   for(const f of decoded){const fileId=byName.get(f.name);if(!fileId)throw Error('Identitas file tidak cocok');for(const x of f.rows)rows.push({...x,fileId});}
   const chunk=started.chunkSize||150,parts=Math.ceil(rows.length/chunk);
   for(let idx=0;idx<parts;idx++){
    await send({action:'chunk',batchId:started.batchId,index:idx,rows:rows.slice(idx*chunk,(idx+1)*chunk)});
    setProgress(Math.round((idx+1)*100/parts));setMessage('Mengirim '+(idx+1)+'/'+parts+' bagian transfer');
   }
   setBatch({id:started.batchId,fileCount:decoded.length,rows:rows.length});
   setMessage('Membandingkan pesanan baru dan perubahan di Neon...');
   const p=await send({action:'preview',batchId:started.batchId});
   setPreview(p);setMessage('Pratinjau tersedia. Periksa sebelum konfirmasi.');
  }catch(e){setError(e.message||'Upload gagal');setMessage('Proses dihentikan');}
  finally{setBusy(false);}
 }
 async function recheck(){
  if(!batch||busy)return;setBusy(true);setError('');setConfirmOverride(false);
  try{setPreview(await send({action:'preview',batchId:batch.id}));setMessage('Pratinjau diperbarui');}catch(e){setError(e.message);}
  finally{setBusy(false);}
 }
 async function confirm(){
  if(!preview||busy||preview.summary.invalid||preview.summary.conflict&&!confirmOverride)return;
  setBusy(true);setError('');setMessage('Menyimpan seluruh part dalam transaksi...');
  try{
   const r=await send({action:'confirm',batchId:batch.id,overrideConflicts:confirmOverride,acknowledged:confirmOverride});
   setDone(r);setPreview(null);setMessage('Import berhasil');onSaved?.();
  }catch(e){setError(e.message||'Konfirmasi gagal');setMessage('Tidak ada transaksi parsial yang disimpan.');}
  finally{setBusy(false);}
 }
 const s=preview?.summary;
 return <section className="mp-card mp-upload">
  <div className="mp-section-heading"><div><strong>Smart Import — Seller Center TikTok & Tokopedia</strong><p>Format asli 65 kolom · OrderSKUList · 1 file atau beberapa part</p></div><button className="mp-btn mp-outline" onClick={()=>setOpen(x=>!x)}>{open?'Tutup Upload':'Buka Smart Import'}</button></div>
  {open&&<div className="mp-upload-content">
   <div className="mp-input-row"><input type="file" multiple accept=".xlsx" disabled={busy} onChange={e=>{setFiles(Array.from(e.target.files||[]));clear()}}/><button className="mp-btn mp-primary" disabled={!files.length||busy} onClick={upload}>{busy?'Memproses...':'Upload & Pratinjau'}</button></div>
   {!!files.length&&<div className="mp-files">{files.map(f=><span key={f.name}>{f.name}</span>)}</div>}
   <p className="mp-help">Anda dapat mengunggah master gabungan TikTok + Tokopedia dari satu Seller Center. Data akan dipisah otomatis berdasarkan <b>Purchase Channel</b>. Untuk file bernomor part, pilih seluruh part sekaligus.</p>
   {!!message&&<p className="mp-status" role="status">{message} {progress?progress+'%':''}</p>}
   {!!progress&&<progress max="100" value={progress} className="mp-progress"/>}
   {!!error&&<div className="mp-alert error" role="alert">{error}</div>}
   {s&&<div className="mp-preview"><strong>Pratinjau perubahan • {batch.fileCount} file, {fmt(batch.rows)} baris</strong><div className="mp-summary">
    {[['Pesanan baru',s.new],['Perlu update',s.changed],['Tidak berubah',s.unchanged],['Konflik',s.conflict],['TikTok',s.tiktok],['Tokopedia',s.tokopedia]].map(([name,value])=><div key={name}><small>{name}</small><b>{fmt(value)}</b></div>)}
   </div>
   {!!s.invalid&&<div className="mp-alert error">{fmt(s.invalid)} nomor pesanan memiliki tanggal yang berbeda dari database. File tidak dapat dikonfirmasi.</div>}
   {!!s.conflict&&<div className="mp-alert warn">Ada {fmt(s.conflict)} konflik status. Periksa sebelum melakukan override.</div>}
   {!!preview.examples?.length&&<div className="mp-scroll"><table className="mp-table"><thead><tr><th>Channel</th><th>Nomor Pesanan</th><th>Status Lama</th><th>Status Excel</th><th>Hasil</th></tr></thead><tbody>{preview.examples.map((x,i)=><tr key={x.channel_code+x.order_no+i}><td>{x.channel_code==='TIKTOK_ID'?'TikTok':'Tokopedia'}</td><td>{x.order_no}</td><td>{x.old_status||'—'}</td><td>{x.new_status}</td><td>{x.action}</td></tr>)}</tbody></table></div>}
   {!!s.conflict&&!s.invalid&&<label className="mp-consent"><input type="checkbox" checked={confirmOverride} onChange={e=>setConfirmOverride(e.target.checked)}/> Saya sudah memeriksa konflik dan menyetujui status dari master Excel.</label>}
   <div className="mp-actions"><button className="mp-btn mp-outline" disabled={busy} onClick={recheck}>Periksa Ulang</button><button className="mp-btn mp-primary" disabled={busy||!!s.invalid||!!s.conflict&&!confirmOverride} onClick={confirm}>Konfirmasi & Simpan ke Neon</button></div>
   <p className="mp-help">Total pembayaran pembeli tidak sama dengan penghasilan bersih penjual. Penghasilan akan memakai master terpisah.</p>
   </div>}
   {done&&<div className="mp-alert good"><strong>Import selesai.</strong> {fmt(done.summary.new)} pesanan baru dan {fmt(done.summary.changed)} pesanan diperbarui.</div>}
  </div>}
 </section>
}