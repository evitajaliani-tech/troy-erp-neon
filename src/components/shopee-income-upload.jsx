'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {normalizeShopeeHeader} from '../lib/shopee-income-column-mapping.mjs';
import * as XLSX from 'xlsx';
import {parseShopeeIncomeWorkbook} from './shopee-income-parser.js';

const fmt=n=>Number(n||0).toLocaleString('id-ID');
const money=n=>'Rp'+fmt(n);
const financeGroups={
 PLATFORM_FEE:'platform',SERVICE_FEE:'service',SHIPPING_XTRA:'shipping_xtra',
 PROMOTION_FEE:'promotion',OTHER_FEE:'other',TAX:'tax',SHIPPING:'shipping',
 VOUCHER:'voucher',GROSS:'product',REFUND:'refund'
};
const ruleLookup=rules=>{
 const active=(rules||[]).filter(x=>x.status==='ACTIVE'&&x.record_kind==='ORDER')
   .sort((a,b)=>Number(b.version_number)-Number(a.version_number));
 const output={};
 for(const rule of active){
   const key=normalizeShopeeHeader(rule.source_header);
   if(!Object.hasOwn(output,key)&&financeGroups[rule.finance_group])output[key]=financeGroups[rule.finance_group];
 }
 return output;
};
async function sha256(buffer){
 const bytes=await crypto.subtle.digest('SHA-256',buffer);
 return [...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,'0')).join('');
}
async function apiRepair(action,body={}){
 const r=await fetch('/api/finance/shopee-income-repair',{method:'POST',cache:'no-store',
   headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...body})});
 let data={};try{data=await r.json()}catch{}
 if(!r.ok)throw Error(data.error||'Perbaikan historis gagal.');
 return data;
}

async function api(action,body={}){
 const r=await fetch('/api/finance/shopee-income-import',{method:'POST',cache:'no-store',
   headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...body})});
 let json={};try{json=await r.json()}catch{}
 if(!r.ok)throw Error(json.error||'Koneksi upload gagal');
 return json;
}
export default function ShopeeIncomeUpload(){
 const [preview,setPreview]=useState(null);
 const [busy,setBusy]=useState(false);
 const [progress,setProgress]=useState(0);
 const [phase,setPhase]=useState('');
 const [error,setError]=useState('');
 const [done,setDone]=useState(null);
 const [history,setHistory]=useState([]);
 const [savedRules,setSavedRules]=useState([]);
 async function historyLoad(){
  try{const r=await fetch('/api/finance/shopee-income-import',{cache:'no-store'});
    if(r.ok){const d=await r.json();setHistory(d.uploads||[]);}
  }catch{}
 }
 useEffect(()=>{historyLoad();fetch('/api/finance/mapping',{cache:'no-store'})
  .then(r=>r.ok?r.json():{rules:[]}).then(d=>setSavedRules(d.rules||[])).catch(()=>{});},[]);
 async function handleFile(e){
  const file=e.target.files?.[0];
  setPreview(null);setDone(null);setError('');setProgress(0);
  if(!file)return;
  if(file.size>60*1024*1024){setError('File melebihi batas 60 MB.');return;}
  setBusy(true);setPhase('Membaca file dan memvalidasi semua sheet...');
  try{
   const buffer=await file.arrayBuffer();
   const hash=await sha256(buffer);
   const wb=XLSX.read(buffer,{type:'array',cellDates:false,raw:true});
   const mappingResponse=await fetch('/api/finance/mapping',{cache:'no-store'});
   if(!mappingResponse.ok)throw Error('Master Mapping belum bisa dimuat. Jangan upload sebelum mapping aktif terverifikasi.');
   const mappingData=await mappingResponse.json();
   setSavedRules(mappingData.rules||[]);
   const result=parseShopeeIncomeWorkbook(wb,file.name,hash,ruleLookup(mappingData.rules||[]));
   setPreview(result);
   if(result.errors.length)setError('Ditemukan '+result.errors.length+' masalah: '+result.errors.slice(0,5).join(' | '));
  }catch(ex){setError(ex.message||'File tidak dapat dibaca.');}
  finally{setBusy(false);setPhase('')}
 }
 async function save(){
  if(!preview||preview.errors.length||busy)return;
  setBusy(true);setError('');setDone(null);setProgress(0);
  try{
   setPhase('Membuat sesi upload aman...');
   const start=await api('start',{
      hash:preview.hash,fileName:preview.fileName,periodStart:preview.periodStart,periodEnd:preview.periodEnd,
      orderCount:preview.orderCount,feeCount:preview.feeCount,
      adjustmentCount:preview.adjustmentCount,discrepancyCount:preview.discrepancyCount,
      summaryTotal:preview.summaryTotal,adjustmentTotal:preview.adjustmentTotal
   });
   if(start.status==='VALIDATED'){
    setPhase('File lama ditemukan. Memeriksa kecocokan data sumber...');
    const ready=await apiRepair('prepare',{
      hash:preview.hash,orderCount:preview.orderCount,orderNet:preview.summaryTotal
    });
    const originalRows=preview.rows.filter(row=>row.record_type==='ORDER');
    if(originalRows.length!==ready.expectedRows)
      throw Error('Jumlah transaksi Order dari Excel tidak cocok dengan impor tersimpan.');
    const steps=Math.ceil(originalRows.length/200);
    for(let i=0;i<steps;i++){
      setPhase('Memperbaiki mapping transaksi '+(i+1)+' dari '+steps+'...');
      await apiRepair('repair_chunk',{uploadId:ready.uploadId,rows:originalRows.slice(i*200,(i+1)*200)});
      setProgress(Math.round((i+1)/steps*100));
    }
    const verify=await apiRepair('verify',{uploadId:ready.uploadId});
    if(verify.status!=='VERIFIED')throw Error('Perbaikan belum lengkap: '+verify.repaired+' dari '+verify.expected+' pesanan. Silakan pilih file yang sama untuk melanjutkan.');
    setDone({status:'VALIDATED',repaired:true,validation:start.validation,repairedRows:verify.repaired});
    await historyLoad();return;
   }
   const chunks=Math.ceil(preview.rows.length/200);
   for(let i=0;i<chunks;i++){
     setPhase('Menyimpan batch '+(i+1)+' dari '+chunks+'...');
     await api('chunk',{uploadId:start.uploadId,rows:preview.rows.slice(i*200,(i+1)*200)});
     setProgress(Math.round(((i+1)/chunks)*100));
   }
   setPhase('Memverifikasi total penghasilan dan biaya...');
   const result=await api('finalize',{uploadId:start.uploadId});
   setDone(result);
   if(result.status!=='VALIDATED')setError('Data belum lolos validasi server. Periksa selisih sebelum digunakan sebagai laporan.');
   await historyLoad();
  }catch(e){setError(e.message||'Upload gagal. Anda dapat memilih file yang sama untuk melanjutkan.');}
  finally{setBusy(false);setPhase('');}
 }
 return <div className="iu-page">
  <div className="iu-heading">
   <div><p className="iu-eyebrow">FINANCE / MARKETPLACE FINANCE / SHOPEE ID</p>
    <h1>Upload Data Pencairan Shopee ID</h1>
    <p>Impor laporan <b>Income.sudah dilepas</b> Shopee Indonesia. Data harus tervalidasi sebelum dipakai untuk laporan keuangan.</p>
   </div><span className="iu-badge">Validasi sebelum laporan</span>
  </div>
  <section className="iu-card">
   <h2>1. Pilih File Excel Pencairan</h2>
   <p>Terima file Excel laporan penghasilan Shopee ID dengan jumlah sheet berapa pun. Periode file adalah tanggal dana dilepaskan; laporan tetap memakai bulan pesanan dibuat.</p>
   <label className="iu-file">
    <span className="iu-file-symbol">⇧</span>
    <span>{busy&&phase?phase:'Pilih atau seret file .xlsx ke sini'}</span>
    <input aria-label="File Excel Pencairan Shopee ID" type="file" accept=".xlsx,.xls" onChange={handleFile} disabled={busy}/>
   </label>
   {busy&&<div className="iu-progress"><span style={{width:progress+'%'}}/></div>}
   {error&&<div role="alert" className="iu-error">{error}</div>}
  </section>
  {preview&&<section className="iu-card">
   <h2>2. Pratinjau dan Validasi</h2>
   <p><strong>{preview.fileName}</strong> · Periode dana dilepas {preview.periodStart} s.d. {preview.periodEnd}</p>
   <div className="iu-hint"><b>Mapping Income: {preview.mappingVersion||'belum terdeteksi'}</b>. Kolom dibaca berdasarkan judul, bukan urutan/posisi. {preview.incomeSheets?.length||0} sheet Penghasilan ditemukan.</div>
   {preview.mappingSheets?.length>0&&<div className="iu-hint">
      <b>Hasil deteksi struktur: </b>{preview.mappingSheets.map(m=>m.sheet+' ('+m.recognized+' komponen dikenali)').join(' · ')}
   </div>}
   {preview.feeMappingReview?.length>0&&<div className="iu-hint">
     <b>Komponen tambahan / format baru:</b>
     <table style={{width:'100%',borderCollapse:'collapse',marginTop:9,fontSize:12}}>
       <thead><tr><th style={{textAlign:'left'}}>Judul di Excel</th><th>Kelompok otomatis</th><th>Jumlah baris</th><th style={{textAlign:'right'}}>Total</th><th>Status</th></tr></thead>
       <tbody>{preview.feeMappingReview.map((row,i)=><tr key={i}>
         <td>{row.header}</td><td>{row.group}</td><td style={{textAlign:'center'}}>{fmt(row.orders)}</td>
         <td style={{textAlign:'right'}}>{money(row.total)}</td><td>{row.status==='NEEDS_MAPPING'?'PERLU MAPPING':'Terdeteksi'}</td>
       </tr>)}</tbody>
     </table>
   </div>}
   {preview.feeMappingReview?.some(x=>x.status==='NEEDS_MAPPING')&&
      <p className="iu-hint"><Link href="/finance/marketplace-finance/mapping" style={{color:'#28628d',fontWeight:800}}>
       Atur kategori kolom baru di Master Mapping Shopee ID
      </Link>. Setelah disimpan, pilih ulang file Excel untuk menerapkan aturan.</p>}
   {preview.unreconciledRows>0&&<div className="iu-error">
    Rekonsiliasi belum cocok: {fmt(preview.unreconciledRows)} transaksi, selisih {money(preview.unreconciledTotal)}. Konfirmasi impor dinonaktifkan sampai mapping diperbaiki.
   </div>}
   {preview.warnings?.length>0&&<div className="iu-hint"><b>Catatan pemeriksaan:</b> {preview.warnings.slice(0,6).join(' • ')}</div>}
   <div className="iu-stat-grid">
    <div><span>Baris Order unik</span><strong>{fmt(preview.orderCount)}</strong></div>
    <div><span>Baris Seller Fee</span><strong>{fmt(preview.feeCount)}</strong></div>
    <div><span>Penyesuaian</span><strong>{fmt(preview.adjustmentCount)}</strong></div>
    <div><span>Selisih ongkir</span><strong>{fmt(preview.discrepancyCount)}</strong></div>
    <div><span>Baris SKU (tidak dihitung ulang)</span><strong>{fmt(preview.skuCount)}</strong></div>
    <div><span>Selisih Seller Fee</span><strong>{fmt(preview.mismatchFees)}</strong></div>
   </div>
   <div className="iu-values"><div><span>Total yang Dilepas (Summary)</span><strong>{money(preview.summaryTotal)}</strong></div>
    <div><span>Total Order hasil hitung</span><strong>{money(preview.localIncomeTotal)}</strong></div>
    <div><span>Penyesuaian (sheet Adjustment)</span><strong>{money(preview.localAdjustmentTotal)}</strong></div>
   </div>
   {preview.example&&<div className="iu-example">
    <h3>Contoh pesanan terverifikasi · {preview.example.orderNo}</h3>
    <p>Pesanan dibuat {preview.example.created} · Dana dilepas {preview.example.released}</p>
    <div className="iu-example-sum"><b>{money(preview.example.net)}</b><small>Net yang dilepas</small></div>
   </div>}
   <p className="iu-hint">Nomor pesanan menjadi kunci pencocokan. Seller Fee hanya dipakai untuk audit silang dan tidak dipotong dua kali. Adjustment disimpan terpisah untuk melacak kompensasi/retur lintas bulan.</p>
   <div className="iu-actions">
    <span className={preview.errors.length?'iu-pill iu-pill-error':'iu-pill iu-pill-ok'}>
      {preview.errors.length?preview.errors.length+' masalah ditemukan':'Pratinjau cocok — siap validasi server'}
    </span>
    <button disabled={busy||preview.errors.length>0} onClick={save} className="iu-submit">
     {busy?'Sedang memproses...':'Konfirmasi Upload / Perbaiki Mapping Lama'}
    </button>
   </div>
  </section>}
  {done&&<section className="iu-card">
    <h2>Hasil Validasi Database</h2>
    <div className={done.status==='VALIDATED'?'iu-success':'iu-error'}>
      {done.status==='VALIDATED'
       ?done.repaired?'Berhasil: mapping '+fmt(done.repairedRows)+' baris Order lama diperbarui; nominal dana bersih tidak diubah.':done.duplicate?'File ini sudah tersimpan dan tervalidasi sebelumnya.':'Berhasil: seluruh baris tersimpan dan hasil perhitungan sesuai laporan Shopee.'
       :'Perlu peninjauan: data belum dapat menjadi dasar laporan.'}
    </div>
    {done.validation&&<p>Order {fmt(done.validation.orderRows)} · Seller Fee {fmt(done.validation.sellerFeeRows)}
     · Total Penghasilan {money(done.validation.sumOrderIncome)}</p>}
  </section>}
  <section className="iu-card">
   <h2>Riwayat Unggahan</h2>
   <div className="iu-table-wrap"><table className="iu-table"><thead><tr><th>Nama File</th><th>Periode Pencairan</th><th>Order</th><th>Nilai Net</th><th>Status</th></tr></thead><tbody>
    {history.length?history.map(r=><tr key={r.upload_id}><td>{r.file_name}</td><td>{String(r.release_period_start).slice(0,10)} — {String(r.release_period_end).slice(0,10)}</td><td>{fmt(r.expected_order_rows)}</td><td>{money(r.summary_released_net)}</td><td><b>{r.validation_status}</b></td></tr>)
    :<tr><td colSpan={5}>Belum ada file pencairan yang tersimpan.</td></tr>}
   </tbody></table></div>
  </section>
 </div>;
}