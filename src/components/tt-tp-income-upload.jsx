'use client';

import {useEffect,useState} from 'react';
import Link from 'next/link';
import * as XLSX from 'xlsx';
import {buildTTFinanceSourcePreview} from '../lib/tt-tp-finance-source.mjs';
import {recoverTTIncomeWorksheetRange} from '../lib/tt-tp-income-sheet-range.mjs';

const fmt=value=>Number(value||0).toLocaleString('id-ID');
const labels={MIXED:'Gabungan TikTok & Tokopedia',TIKTOK_ID:'TikTok saja',TOKOPEDIA:'Tokopedia saja'};
async function fileHash(buffer){
 const digest=await crypto.subtle.digest('SHA-256',buffer);
 return [...new Uint8Array(digest)].map(byte=>byte.toString(16).padStart(2,'0')).join('');
}
async function requestApi(action,body){
 const res=await fetch('/api/finance/tt-tp-income-import',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({action,...body})});
 let json={};try{json=await res.json()}catch{}
 if(!res.ok)throw Error(json.error||'Gagal terhubung ke server upload.');
 return json;
}

export default function TikTokTokopediaIncomeUpload(){
 const [sourceScope,setSourceScope]=useState('MIXED');
 const [preview,setPreview]=useState(null);
 const [history,setHistory]=useState([]);
 const [busy,setBusy]=useState(false);
 const [progress,setProgress]=useState(0);
 const [phase,setPhase]=useState('');
 const [error,setError]=useState('');
 const [completed,setCompleted]=useState(null);
 async function loadHistory(){
  try{const res=await fetch('/api/finance/tt-tp-income-import',{cache:'no-store'});
    if(!res.ok)throw Error('Riwayat belum tersedia.');
    const json=await res.json();
    setHistory(json.uploads||[]);
  }catch{}
 }
 useEffect(()=>{loadHistory();},[]);
 async function handleFile(event){
  const file=event.target.files?.[0];
  setPreview(null);setError('');setCompleted(null);setProgress(0);
  if(!file)return;
  if(!/\.(xlsx|xls|csv)$/i.test(file.name)){setError('Pilih file Excel (.xlsx / .xls) atau CSV (.csv).');return;}
  if(file.size>60*1024*1024){setError('File melebihi 60 MB. Pisahkan per periode atau beberapa part.');return;}
  setBusy(true);setPhase('Membaca sheet dan memeriksa struktur file...');
  try{
   const buffer=await file.arrayBuffer();
   const hash=await fileHash(buffer);
   const workbook=XLSX.read(buffer,{type:'array',cellDates:false,raw:true});
   if(workbook.SheetNames.length>40)throw Error('Terlalu banyak sheet dalam satu file.');
   const correctedRanges=[];
   const sheets=workbook.SheetNames.map(sheetName=>{
     const sheet=workbook.Sheets[sheetName];
     // Some official Income exports incorrectly declare A1:X19 despite
     // actually containing thousands of rows and columns through BY/CA.
     const range=recoverTTIncomeWorksheetRange(sheet);
     if(range.changed)correctedRanges.push({sheetName,before:range.before,after:range.after});
     return {
       sheetName,
       matrix:XLSX.utils.sheet_to_json(sheet,{header:1,defval:'',raw:true,blankrows:true})
     };
   });
   const data=buildTTFinanceSourcePreview(sheets,sourceScope,{requireKnownIncome:true});
   setPreview({...data,hash,fileName:file.name,fileSize:file.size,sourceScope,correctedRanges});
  }catch(e){setError(e.message||'File tidak dapat dibaca.');}
  finally{setBusy(false);setPhase('');}
 }
 async function save(){
  if(!preview||busy)return;
  setBusy(true);setError('');setCompleted(null);setProgress(0);
  try{
   setPhase('Membuka sesi upload...');
   const started=await requestApi('start',{
     hash:preview.hash,fileName:preview.fileName,fileSize:preview.fileSize,
     sourceScope:preview.sourceScope,manifest:preview.manifest,expectedRows:preview.totals.rows
   });
   if(started.duplicate){
     setCompleted({status:'NEEDS_MAPPING',duplicate:true,channelSummary:null});
     setProgress(100);await loadHistory();return;
   }
   let sent=0;
   while(sent<preview.rows.length){
     let take=Math.min(120,preview.rows.length-sent);
     let slice=preview.rows.slice(sent,sent+take);
     // Keep the request comfortably below serverless JSON payload limits.
     while(JSON.stringify(slice).length>900000&&take>1){
       take=Math.max(1,Math.floor(take/2));
       slice=preview.rows.slice(sent,sent+take);
     }
     setPhase('Menyimpan baris '+fmt(sent+1)+'–'+fmt(sent+take)+' dari '+fmt(preview.rows.length)+'...');
     await requestApi('chunk',{uploadId:started.uploadId,rows:slice.map(row=>({
       sheetName:row.sheetName,rowNumber:row.rowNumber,cells:row.cells
     }))});
     sent+=take;
     setProgress(Math.round(100*sent/preview.rows.length));
   }
   setPhase('Memverifikasi seluruh sheet dan jumlah baris...');
   const finalized=await requestApi('finalize',{uploadId:started.uploadId});
   if(finalized.status!=='NEEDS_MAPPING')throw Error('File belum selesai diverifikasi.');
   setCompleted(finalized);await loadHistory();
  }catch(e){setError(e.message||'Upload gagal. Pilih file yang sama untuk melanjutkan tanpa data ganda.');}
  finally{setBusy(false);setPhase('');}
 }
 return <div className="iu-page ttf-page">
  <div className="iu-heading">
   <div><p className="iu-eyebrow">FINANCE / MARKETPLACE FINANCE / TIKTOK & TOKOPEDIA</p>
    <h1>Upload Pencairan TikTok & Tokopedia</h1>
    <p>Impor sumber pencairan / settlement dari satu Seller Center TikTok–Tokopedia, tanpa mengubah data pesanan atau menghitung biaya dua kali.</p></div>
   <span className="iu-badge">Neon PostgreSQL · IDR</span>
  </div>
  <section className="iu-card">
   <h2>1. Pilih sumber dan file pencairan</h2>
   <p>File dari TikTok dan Tokopedia boleh memakai susunan kolom berbeda. Semua nama kolom dan nominal asli dipertahankan untuk proses mapping.</p>
   <label className="ttf-scope-label" htmlFor="ttf-scope">Channel dalam file</label>
   <select id="ttf-scope" className="ttf-select" value={sourceScope} disabled={busy}
    onChange={e=>{setSourceScope(e.target.value);setPreview(null);setCompleted(null);setError('');}}>
     {Object.entries(labels).map(([k,v])=><option key={k} value={k}>{v}</option>)}
   </select>
   <label className="iu-file" htmlFor="ttf-file">
     <span className="iu-file-symbol" aria-hidden="true">📄</span>
     <span>Pilih laporan pencairan (.xlsx, .xls atau .csv)</span>
     <input id="ttf-file" type="file" accept=".xlsx,.xls,.csv" disabled={busy} onChange={handleFile}/>
   </label>
   <p className="iu-hint">Maksimal 60 MB dan 200.000 baris per file. Jika jumlahnya lebih besar, unggah file per periode/part. File OrderSKUList untuk pesanan diupload melalui <Link href="/sales/marketplace-orders/tiktok-tokopedia">Marketplace Orders TikTok Tokopedia</Link>.</p>
  </section>
  {error&&<div className="iu-error" role="alert">{error}</div>}
  {preview&&<section className="iu-card">
    <h2>2. Pratinjau file sumber</h2>
    {preview.correctedRanges?.length>0&&<div className="iu-hint"><strong>Rentang Excel otomatis diperbaiki untuk pembacaan.</strong> Metadata file tidak sesuai dengan sel yang sebenarnya. {preview.correctedRanges.map(x=>x.sheetName+': '+(x.before||'kosong')+' → '+x.after).join(' · ')}. File sumber tidak diubah.</div>}
    <p>ID Pesanan/Penyesuaian dipertahankan sebagai ID transaksi; ID pesanan terkait menjadi relasi utama ke master. Transaksi tanpa hubungan pesanan dipisahkan. Semua data belum masuk laporan sampai mapping diverifikasi.</p>
    <div className="iu-stat-grid ttf-stats">
      <div><span>Total baris</span><strong>{fmt(preview.totals.rows)}</strong></div>
      <div><span>Jumlah sheet sumber</span><strong>{fmt(preview.totals.sheets)}</strong></div>
      <div><span>Baris teridentifikasi TikTok</span><strong>{fmt(preview.totals.tiktok)}</strong></div>
      <div><span>Baris teridentifikasi Tokopedia</span><strong>{fmt(preview.totals.tokopedia)}</strong></div>
      <div><span>Channel perlu mapping</span><strong>{fmt(preview.totals.unassigned)}</strong></div>
      <div><span>Baris terkait pesanan</span><strong>{fmt(preview.totals.identifiedOrders)}</strong></div>
      <div><span>Penyesuaian terkait pesanan</span><strong>{fmt(preview.totals.orderAdjustments)}</strong></div>
      <div><span>Transaksi non-pesanan</span><strong>{fmt(preview.totals.nonOrder)}</strong></div>
      <div><span>Identitas perlu ditinjau</span><strong>{fmt(preview.totals.unresolved)}</strong></div>
    </div>
    <div className="ttf-manifest">
      {preview.manifest.map(sheet=><div key={sheet.sheetName} className="ttf-sheet">
        <strong>{sheet.sheetName}</strong>
        <span>{fmt(sheet.rowCount)} baris · {sheet.headers.length} kolom · Header baris {sheet.headerRow}</span>
        <small>{sheet.headers.slice(0,12).join(' · ')}{sheet.headers.length>12?' · …':''}</small>
        {sheet.warnings.length>0&&<em>{sheet.warnings.join(' · ')}</em>}
      </div>)}
    </div>
    {preview.settlementReview&&<div className="iu-hint"><strong>Rekonsiliasi dengan sheet Laporan cocok.</strong> Dana settlement Rp{fmt(preview.settlementReview.net)} · Pendapatan Rp{fmt(preview.settlementReview.revenue)} · Biaya Rp{fmt(preview.settlementReview.fees)} · Penyesuaian Rp{fmt(preview.settlementReview.adjustments)}. Sheet pendukung tidak diperlakukan sebagai transaksi.</div>}
    <h3>Contoh 5 baris</h3>
    <div className="iu-table-wrap"><table className="iu-table">
      <thead><tr><th>Sheet</th><th>Baris</th><th>Channel</th><th>ID Transaksi</th><th>ID Pesanan Terkait</th><th>Klasifikasi</th></tr></thead>
      <tbody>{preview.sample.map(row=><tr key={row.sheetName+':'+row.rowNumber}>
        <td>{row.sheetName}</td><td>{row.rowNumber}</td>
        <td>{row.sourceChannel==='TIKTOK_ID'?'TikTok':row.sourceChannel==='TOKOPEDIA'?'Tokopedia':'Perlu mapping'}</td>
        <td className="ttf-id">{row.transactionId||'—'}</td>
        <td className="ttf-id">{row.orderNo||'—'}</td>
        <td className="ttf-source-data">{({ORDER:'Pesanan',ORDER_ADJUSTMENT:'Penyesuaian terkait pesanan',NON_ORDER:'Non-pesanan',UNRESOLVED:'Perlu ditinjau'})[row.recordKind]||'Perlu ditinjau'}</td>
      </tr>)}</tbody>
    </table></div>
    <div className="ttf-review-warning">Status setelah upload: <strong>PERLU MAPPING</strong>. Dana Diterima, refund, biaya admin, kompensasi dan penyesuaian belum akan diposting otomatis.</div>
    <div className="iu-actions">
      <span>{preview.fileName}</span>
      <button type="button" className="iu-submit" onClick={save} disabled={busy}>
        {busy?'Menyimpan...':'Simpan file ke Neon untuk mapping'}
      </button>
    </div>
  </section>}
  {busy&&<div className="iu-card" role="status">
    <strong>{phase||'Memproses...'}</strong>
    <div className="iu-progress"><span style={{width:progress+'%'}}/></div>
    <small>{progress}%</small>
  </div>}
  {completed&&<div className="ttf-success" role="status">
    <strong>{completed.duplicate?'File sudah pernah disimpan.':'File berhasil disimpan ke Neon.'}</strong>
    <p>Status: <b>Perlu Mapping</b>. File sumber telah disimpan, tetapi belum diposting ke Marketplace Finance atau Laba Rugi. {!completed.duplicate&&completed.channelSummary?('Baris tersimpan: '+fmt(completed.channelSummary.n)+'.'):''}</p>
    {completed.channelSummary?.statusBreakdown&&<div className="iu-table-wrap"><table className="iu-table"><thead><tr><th>Status pencocokan</th><th>Jumlah baris</th><th>Dana bersih (IDR)</th></tr></thead>
    <tbody>{Object.entries(completed.channelSummary.statusBreakdown).map(([status,data])=><tr key={status}><td>{({MATCHED_MASTER:'Cocok Master',OUTSIDE_MASTER_PERIOD:'Pesanan di luar periode master',VERIFIED_EXTERNAL:'Diverifikasi dari Seller Center',NON_ORDER:'Transaksi Non-Pesanan',NOT_FOUND_MASTER:'Belum Cocok Master',NEEDS_REVIEW:'Perlu Verifikasi',AMBIGUOUS_CHANNEL:'Channel ambigu',CHANNEL_MISMATCH:'Channel tidak sesuai master'})[status]||status}</td><td>{fmt(data.rows)}</td><td>Rp{fmt(data.netAmount)}</td></tr>)}</tbody></table></div>}
  </div>}
  <section className="iu-card">
   <div className="ttf-history-head"><div><h2>Riwayat upload pencairan</h2>
    <p>File disimpan sebagai sumber untuk mapping; tidak ada pemasukan otomatis sebelum validasi selesai.</p></div>
    <button className="sf-secondary-button" type="button" disabled={busy} onClick={loadHistory}>Muat ulang</button>
   </div>
   <div className="iu-table-wrap"><table className="iu-table">
    <thead><tr><th>File</th><th>Channel sumber</th><th>Baris</th><th>Tersimpan</th><th>Status</th><th>Tanggal upload</th></tr></thead>
    <tbody>{history.length?history.map(x=><tr key={x.upload_id}>
      <td className="ttf-file-name">{x.file_name}</td>
      <td>{labels[x.source_scope]||x.source_scope}</td>
      <td>{fmt(x.expected_rows)}</td><td>{fmt(x.stored_rows)}</td>
      <td><span className="ttf-status">{x.upload_status==='NEEDS_MAPPING'?'Perlu Mapping':'Dalam Proses'}</span></td>
      <td>{new Date(x.created_at).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})}</td>
    </tr>):<tr><td colSpan={6}>Belum ada file pencairan yang diunggah.</td></tr>}</tbody>
   </table></div>
  </section>
  <div className="ttf-footer-links"><Link href="/finance/marketplace-finance">Kembali ke Marketplace Finance</Link> · <Link href="/sales/marketplace-orders/tiktok-tokopedia">Upload Master Pesanan TikTok Tokopedia</Link></div>
 </div>;
}
