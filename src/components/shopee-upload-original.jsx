'use client';
import {useEffect,useRef,useState} from 'react';
import {HEADERS} from '../lib/columns.js';
const fmt=v=>Number(v||0).toLocaleString('id-ID');
const clean=v=>String(v??'').trim();
const DATE_COLUMNS=new Set(['Waktu Pesanan Dibuat','Waktu Pembayaran Dilakukan','Waktu Pengiriman Diatur','Waktu Pesanan Selesai','Pesanan Harus Dikirimkan Sebelum (Menghindari keterlambatan)']);
const FILE_PATTERN=/^Order\.all\.(\d{8})_(\d{8})(?:_part_(\d+)_of_(\d+))?\.xlsx$/i;
function parseFileName(name){
 const match=FILE_PATTERN.exec(name);
 if(!match)throw Error('Nama file harus sesuai format Order.all.YYYYMMDD_YYYYMMDD[_part_N_of_M].xlsx');
 return {name,period:match[1]+'_'+match[2],part:match[3]?Number(match[3]):null,parts:match[4]?Number(match[4]):null};
}
function orderFiles(files){
 if(!files.length)throw Error('Pilih file Excel yang ingin diunggah.');
 if(files.length>24)throw Error('Maksimal 24 file dalam satu upload.');
 const selected=files.map(file=>({file,...parseFileName(file.name)}));
 if(selected.length===1&&!selected[0].part)return selected;
 if(selected.some(f=>!f.part||!f.parts))throw Error('Jangan mencampur file tanpa part dengan file Part 1/Part 2.');
 if(new Set(selected.map(f=>f.period)).size!==1)throw Error('Periode semua file part harus sama.');
 const count=selected[0].parts;
 if(count<2||count>24||selected.some(f=>f.parts!==count||f.part<1||f.part>count))throw Error('Informasi jumlah part pada nama file tidak konsisten.');
 selected.sort((a,b)=>a.part-b.part);
 if(selected.length!==count||selected.some((f,index)=>f.part!==index+1))throw Error('Part belum lengkap. Pilih seluruh Part 1 sampai Part '+count+' sekaligus.');
 return selected;
}
function dateText(value,XLSX){
 if(value==null||value===''||value==='-')return '';
 if(typeof value==='number'){
  const dt=XLSX.SSF.parse_date_code(value);if(!dt)return '';
  const ymd=[dt.y,String(dt.m).padStart(2,'0'),String(dt.d).padStart(2,'0')].join('-');
  const time=[dt.H||0,dt.M||0,Math.floor(dt.S||0)].map(v=>String(v).padStart(2,'0')).join(':');
  return ymd+' '+time;
 }
 const text=clean(value);
 if(/^\d{4}-\d{2}-\d{2}/.test(text))return text.replace('T',' ');
 const m=text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
 return m?m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0')+' '+(m[4]||'0').padStart(2,'0')+':'+(m[5]||'0').padStart(2,'0')+':'+(m[6]||'0').padStart(2,'0'):text;
}
async function digest(input){
 const result=await crypto.subtle.digest('SHA-256',input);
 return [...new Uint8Array(result)].map(v=>v.toString(16).padStart(2,'0')).join('');
}
async function decodeExcel(file){
 if(file.size>25*1024*1024)throw Error('File terlalu besar (>25 MB): '+file.name);
 const bytes=await file.arrayBuffer();
 const XLSX=await import('xlsx');
 const book=XLSX.read(bytes,{type:'array',cellDates:false});
 const sheet=book.Sheets[book.SheetNames.find(x=>x.toLowerCase()==='orders')||book.SheetNames[0]];
 if(!sheet)throw Error('Sheet Orders tidak ditemukan: '+file.name);
 const matrix=XLSX.utils.sheet_to_json(sheet,{header:1,defval:'',raw:true,blankrows:false});
 if(!matrix.length||matrix[0].length!==HEADERS.length||HEADERS.some((h,i)=>h!==clean(matrix[0][i])))throw Error('Header 50 kolom tidak sesuai: '+file.name);
 const rows=[];
 for(let index=1;index<matrix.length;index++){
  const cells=matrix[index];if(cells.every(v=>clean(v)===''))continue;
  const values={};
  for(let c=0;c<HEADERS.length;c++){
    const k=HEADERS[c];values[k]=DATE_COLUMNS.has(k)?dateText(cells[c],XLSX):clean(cells[c]);
  }
  if(!/^[A-Za-z0-9-]{8,50}$/.test(values['No. Pesanan']))throw Error('Nomor pesanan tidak valid di '+file.name+' baris '+(index+1));
  if(!values['Status Pesanan']||!/^\d{4}-\d{2}-\d{2}/.test(values['Waktu Pesanan Dibuat']))throw Error('Status atau tanggal tidak valid di '+file.name+' baris '+(index+1));
  const qty=Number(values['Jumlah']);
  if(!Number.isSafeInteger(qty)||qty<1)throw Error('Qty produk tidak valid di '+file.name+' baris '+(index+1));
  rows.push({values});
 }
 if(!rows.length||rows.length>25000)throw Error('File harus berisi 1–25.000 baris: '+file.name);
 return {rows,sha256:await digest(bytes)};
}
async function request(payload,url='/api/shopee/smart'){
 const res=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),cache:'no-store'});
 const data=await res.json().catch(()=>({error:'Respons server tidak valid'}));
 if(!res.ok)throw Error(data.error||'Smart Import gagal');
 return data;
}
export default function ShopeeUpload({available,onImported,initialOpen=false,onBusyChange}){
 const [open,setOpen]=useState(initialOpen);
 const [files,setFiles]=useState([]);
 const [busy,setBusy]=useState(false);
 const [progress,setProgress]=useState(0);
 const [phase,setPhase]=useState('');
 const [error,setError]=useState('');
 const [notice,setNotice]=useState('');
 const [preview,setPreview]=useState(null);
 const [done,setDone]=useState(null);
 const [jobId,setJobId]=useState('');
 const [fileMeta,setFileMeta]=useState([]);
 const [approveConflicts,setApproveConflicts]=useState(false);
 const picker=useRef(null);
 useEffect(()=>{onBusyChange?.(busy);},[busy,onBusyChange]);
 function clear(){
  setProgress(0);setPhase('');setError('');setNotice('');setPreview(null);
  setDone(null);setJobId('');setFileMeta([]);setApproveConflicts(false);
 }
 async function upload(){
  if(!files.length||busy||!available)return;
  clear();setBusy(true);
  try{
    const selected=orderFiles(files);
    setPhase('Memvalidasi '+selected.length+' file Excel');
    const decoded=[];
    for(let f=0;f<selected.length;f++){
      setPhase('Membaca '+selected[f].name+' ('+(f+1)+'/'+selected.length+')');
      const result=await decodeExcel(selected[f].file);
      decoded.push({...selected[f],...result});
    }
    const totalRows=decoded.reduce((sum,f)=>sum+f.rows.length,0);
    if(totalRows>100000)throw Error('Total seluruh part melebihi 100.000 baris. Gunakan periode lebih pendek.');
    const manifest=decoded.map(f=>({name:f.name,sha256:f.sha256,totalRows:f.rows.length}));
    setFileMeta(manifest);
    let started;
    if(decoded.length===1){
      started=await request({action:'start',fileName:decoded[0].name,sha256:decoded[0].sha256,totalRows});
    }else{
      const sha=await digest(new TextEncoder().encode(JSON.stringify(manifest)));
      started=await request({action:'start-batch',parts:manifest,combinedSha256:sha},'/api/shopee/smart/batch');
    }
    if(started.alreadyImported){setNotice(started.message);setPhase('File sudah pernah diimpor');return;}
    const current=started.jobId;setJobId(current);
    const combined=[];
    for(const f of decoded)for(const row of f.rows)combined.push({rowNumber:combined.length+2,values:row.values});
    const {chunkSize}=started;
    const batches=Math.ceil(combined.length/chunkSize);
    const received=new Set(started.received||[]);
    if(received.size)setNotice('Melanjutkan unggahan yang sama. '+received.size+' dari '+batches+' bagian sudah diterima.');
    setProgress(Math.round(received.size/batches*100));
    for(let batch=0;batch<batches;batch++){
      if(received.has(batch))continue;
      setPhase('Mengirim data ('+(received.size+1)+'/'+batches+' bagian transfer)');
      await request({action:'chunk',jobId:current,index:batch,rows:combined.slice(batch*chunkSize,(batch+1)*chunkSize)});
      received.add(batch);
      setProgress(Math.round(received.size/batches*100));
    }
    setPhase('Membandingkan '+fmt(totalRows)+' baris dengan Neon...');
    const compared=await request({action:'preview',jobId:current});
    setPreview(compared);setApproveConflicts(false);
    setPhase('Pratinjau siap — periksa sebelum menyimpan');
  }catch(e){setError(e.message||'Upload gagal');setPhase('Proses terhenti');}
  finally{setBusy(false);}
 }
 async function reloadPreview(){
  if(!jobId||busy)return;setBusy(true);setError('');setApproveConflicts(false);
  try{
    setPreview(await request({action:'preview',jobId}));
    setPhase('Pratinjau sudah diperbarui');
  }catch(e){setError(e.message||'Pratinjau gagal');}
  finally{setBusy(false);}
 }
 async function confirm(){
  if(!preview||!jobId||busy||Number(preview.summary.invalid||0)>0)return;
  if(preview.hasConflicts&&!approveConflicts)return;
  setBusy(true);setError('');setPhase('Menyimpan pembaruan dalam transaksi aman...');
  try{
    const result=await request({action:'confirm',jobId,previewVersion:preview.previewVersion,overrideConflicts:preview.hasConflicts,overrideAcknowledged:approveConflicts});
    setDone(result);setPreview(null);setApproveConflicts(false);
    setPhase('Semua pembaruan berhasil disimpan');onImported?.();
  }catch(e){setError(e.message||'Penyimpanan tidak berhasil');setPhase('Gagal mengonfirmasi. Data utama tidak berubah.');}
  finally{setBusy(false);}
 }
 const summary=preview?.summary;
 const invalid=Number(summary?.invalid||0)>0;
 const conflict=Number(summary?.conflict||0)>0;
 const canConfirm=!!preview&&!busy&&!invalid&&(!conflict||approveConflicts);
 return <section className="sh-smart-panel">
  <div className="sh-smart-top">
    <div><strong>Smart Import — Shopee Indonesia</strong><p>Pilih satu file Excel atau semua file Part 1, Part 2, dan seterusnya sekaligus. Pratinjau dan konfirmasi dilakukan bersama.</p></div>
    <button type="button" className="sh-button sh-outline" onClick={()=>setOpen(v=>!v)} aria-expanded={open}>{open?'Tutup Panel':'Buka Smart Import'}</button>
  </div>
  {open&&<div className="sh-smart-body">
    <div className="sh-smart-inputs">
      <input ref={picker} type="file" accept=".xlsx" multiple disabled={busy||!available} onChange={e=>{setFiles(Array.from(e.target.files||[]));clear()}} aria-label="Pilih satu atau beberapa file part Excel Shopee"/>
      <button type="button" className="sh-button sh-primary" disabled={busy||!available||!files.length} onClick={upload}>{busy?'Memproses...':'Upload & Pratinjau'}</button>
    </div>
    {files.length>0&&<div className="sh-multipart-selected"><strong>{files.length} file dipilih</strong><div>{files.map(file=><div key={file.name}>{file.name}</div>)}</div></div>}
    <div className="sh-smart-caption">File tunggal dan file multi-part tetap didukung. Untuk multi-part, pilih semua Part 1 sampai Part N sekaligus. File akan diperiksa sebelum proses impor.</div>
    {phase&&<div className="sh-smart-phase" role="status">{phase}{progress>0?' · '+progress+'%':''}</div>}
    {progress>0&&<progress className="sh-smart-progress" value={progress} max={100}/>}
    {notice&&<div className="sh-smart-note" role="status">{notice}</div>}
    {error&&<div className="sh-alert warning" role="alert">{error}</div>}
    {summary&&<div className="sh-smart-preview">
      <h3>Pratinjau Smart Import ({fileMeta.length} file)</h3>
      <div className="sh-smart-cards">
        {[['Pesanan baru',summary.new],['Perlu update',summary.changed],['Tidak berubah',summary.unchanged],['Konflik status',summary.conflict]].map(a=><div key={a[0]}><small>{a[0]}</small><strong>{fmt(a[1])}</strong></div>)}
      </div>
      {invalid&&<div className="sh-smart-conflict" role="alert"><strong>{fmt(summary.invalid)} konflik identitas.</strong> Tanggal pembuatan pesanan berbeda untuk nomor pesanan yang sama. Demi keamanan, file tidak dapat dikonfirmasi sampai datanya diperbaiki.</div>}
      {conflict&&<div className="sh-smart-conflict" role="status"><strong>{fmt(summary.conflict)} konflik status.</strong> Periksa status lama dan status dari Excel. Jika Anda sudah memastikan file terbaru benar, Anda dapat menyetujui pembaruan status tersebut. Persetujuan dan riwayat perubahan akan dicatat.</div>}
      {!!preview.changes?.length&&<div className="sh-smart-examples">
        <strong>Contoh perubahan dan konflik</strong>
        <div className="sh-table-scroll"><table className="sh-data-table">
          <thead><tr><th>Nomor Pesanan</th><th>Status Lama</th><th>Status Excel</th><th>Hasil</th></tr></thead>
          <tbody>{preview.changes.map(x=><tr key={x.order_no}><td>{x.order_no}</td><td>{x.old_status||'—'}</td><td>{x.new_status}</td><td>{x.action==='new'?'Baru':x.action==='changed'?'Update':x.action==='invalid'?'Tanggal pesanan berbeda':'Konflik status'}</td></tr>)}</tbody>
        </table></div>
      </div>}
      {conflict&&!invalid&&<label className="sh-smart-conflict-consent"><input type="checkbox" checked={approveConflicts} onChange={e=>setApproveConflicts(e.target.checked)} disabled={busy}/>
        <span><strong>Saya telah memeriksa konflik status dan menyetujui pembaruan menggunakan data Excel.</strong><small>Konflik status yang disetujui akan ditimpa, sedangkan nomor pesanan dan tanggal pembuatan tetap divalidasi.</small></span>
      </label>}
      <div className="sh-smart-actions">
        <button type="button" className="sh-button sh-outline" disabled={busy} onClick={reloadPreview}>Periksa Ulang</button>
        <button type="button" className="sh-button sh-primary" disabled={!canConfirm} onClick={confirm}>{conflict?'Konfirmasi Pembaruan Konflik':'Konfirmasi & Simpan Semua Part'}</button>
      </div>
      <p className="sh-smart-caption">Data utama hanya diperbarui sesudah konfirmasi. Jika terjadi kesalahan, seluruh transaksi dibatalkan. Riwayat status tetap dicatat.</p>
    </div>}
    {done&&<div className="sh-smart-success" role="status"><strong>Smart Import berhasil disimpan.</strong><p>{fmt(done.summary.new)} pesanan baru, {fmt(done.summary.changed)} diperbarui, {fmt(done.overriddenConflicts||0)} konflik disetujui, {fmt(done.summary.unchanged)} tidak berubah.</p></div>}
  </div>}
 </section>;
}