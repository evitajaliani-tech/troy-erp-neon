'use client';
import {useState} from 'react';
import Link from 'next/link';
const n=v=>Number(v||0).toLocaleString('id-ID');
function exportFromName(name){
 const m=name.match(/(20\d{2}-\d{2}-\d{2})[-_ ](\d{2})[_:-](\d{2})(?:[_:-](\d{2}))?/);
 return m?m[1]+'T'+m[2]+':'+m[3]+(m[4]?':'+m[4]:''):'';
}
export default function ReturnUpload(){
 const [file,setFile]=useState(null),[exportedAt,setExportedAt]=useState(''),[busy,setBusy]=useState(false),[preview,setPreview]=useState(null),[message,setMessage]=useState(''),[error,setError]=useState(''),[saved,setSaved]=useState(false);
 async function send(action){
  if(!file||!exportedAt||busy)return;
  setBusy(true);setError('');setMessage('');
  if(action==='preview'){setPreview(null);setSaved(false);}
  try{
   const form=new FormData();form.append('file',file);form.append('exportedAt',exportedAt);form.append('action',action);
   const r=await fetch('/api/marketplace/return-import',{method:'POST',body:form});
   const body=await r.json().catch(()=>({error:'Respons upload tidak valid.'}));if(!r.ok)throw Error(body.error||'Upload gagal.');
   if(action==='preview')setPreview(body.preview);
   else{setPreview(body.summary);setSaved(true);setMessage('Impor selesai. '+n(body.written)+' baris baru/diperbarui. Data lebih baru tetap dipertahankan.');}
  }catch(e){setError(e.message)}finally{setBusy(false)}
 }
 return <div className="upload-workspace">
  <div className="upload-heading"><h1>Upload Master Return/Refund</h1><Link className="erp-btn erp-btn-secondary" href="/sales/marketplace-orders/tiktok-tokopedia">Daftar Pesanan</Link></div>
  <div className="upload-toolbar"><strong>TikTok &amp; Tokopedia</strong><Link href="/upload/master-pesanan?marketplace=tiktok-tokopedia">Upload Master Pesanan</Link></div>
  <section className="sh-orders-panel rr-upload">
   <div className="sh-panel-top"><div><h2>Master Pengajuan Return / Refund</h2><p>Gunakan export “Pesanan yang Barang/Dananya Dikembalikan” dari Seller Center.</p></div></div>
   <div className="rr-inputs"><label>File Excel<input type="file" accept=".xlsx" disabled={busy} onChange={e=>{const f=e.target.files?.[0]||null;setFile(f);setExportedAt(f?exportFromName(f.name):'');setPreview(null);setSaved(false);setMessage('');setError('')}}/></label>
    <label>Tanggal export (WIB)<input type="datetime-local" step="1" value={exportedAt} disabled={busy} onChange={e=>{setExportedAt(e.target.value);setPreview(null);setSaved(false);setMessage('')}}/></label>
    <button type="button" className="sh-button sh-primary" disabled={!file||!exportedAt||busy} onClick={()=>send('preview')}>{busy?'Memproses…':'Periksa File'}</button></div>
   {error&&<div className="sh-alert error" role="alert">{error}</div>}{message&&<div className="sh-alert success" role="status">{message}</div>}
   {preview&&<div className="rr-preview">
    <div className="rr-stats">{[['Baris SKU',preview.rows],['ID Pengajuan',preview.cases],['Nomor Pesanan',preview.orders],['Cocok Master',preview.matchedOrders],['Belum Cocok',preview.unmatchedOrders],['Data lebih baru',preview.newer_rows]].map(([label,value])=><div key={label}><span>{label}</span><strong>{n(value)}</strong></div>)}</div>
    <div className="sh-table-scroll"><table className="sh-data-table rr-table"><thead><tr><th>Status Pengajuan</th><th className="sh-center">ID Pengajuan</th><th className="sh-center">Unit Diajukan</th></tr></thead><tbody>{preview.statuses.map(s=><tr key={s.status}><td>{s.status}</td><td className="sh-center">{n(s.cases)}</td><td className="sh-center">{n(s.units)}</td></tr>)}</tbody></table></div>
    <p className="rr-note">Pengajuan yang belum cocok tetap disimpan dan otomatis terhubung ketika Master Pesanan diimpor. File lama tidak menimpa versi yang lebih baru.</p>
    <button type="button" className="sh-button sh-primary" disabled={busy||saved} onClick={()=>send('commit')}>{saved?'Sudah diimpor':busy?'Menyimpan…':'Simpan Master Return/Refund'}</button>
   </div>}
  </section>
 </div>;
}
