'use client';
import {useEffect,useState} from 'react';
import * as XLSX from 'xlsx';
import Link from 'next/link';
const groups=[
 ['METADATA','Metadata / Informasi'],['IDENTITY','Identitas'],['SKU','Detail SKU'],['DATE','Tanggal'],['NET','Dana Bersih'],['GROSS','Pendapatan Bruto'],['REFUND','Refund'],['SHIPPING','Pengiriman'],['VOUCHER','Voucher dan Cashback'],['PLATFORM_FEE','Biaya Platform'],['SERVICE_FEE','Biaya Layanan'],['PROMOTION_FEE','Biaya Promosi'],['OTHER_FEE','Biaya Lainnya'],['SHIPPING_XTRA','Gratis Ongkir XTRA'],['TAX','Pajak'],['COMPENSATION','Kompensasi'],['UNMAPPED','Belum Dipastikan']
];
const fmt=v=>Number(v||0).toLocaleString('id-ID');
async function request(action,payload={}){
 const r=await fetch('/api/finance/mapping',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...payload}),cache:'no-store'});
 const j=await r.json();if(!r.ok)throw Error(j.error||'Koneksi gagal');return j;
}
export default function ShopeeMappingManager(){
 const [rules,setRules]=useState([]),[reviews,setReviews]=useState([]),[busy,setBusy]=useState(false),[error,setError]=useState(''),[result,setResult]=useState(null),[period,setPeriod]=useState('2026-10-01');
 const [selected,setSelected]=useState(''),[group,setGroup]=useState('UNMAPPED'),[normalized,setNormalized]=useState(''),[note,setNote]=useState(''),[showAll,setShowAll]=useState(false);
 const [sheets,setSheets]=useState([]);
 async function refresh(){const r=await fetch('/api/finance/mapping',{cache:'no-store'});const j=await r.json();if(!r.ok)throw Error(j.error||'Gagal memuat mapping');setRules(j.rules||[]);setReviews(j.reviews||[]);}
 useEffect(()=>{refresh().catch(e=>setError(e.message));},[]);
 async function readFile(e){
  const f=e.target.files?.[0];if(!f)return;
  setResult(null);setError('');setBusy(true);
  try{
   const wb=XLSX.read(await f.arrayBuffer(),{type:'array'});
   const list=[];
   for(const name of wb.SheetNames.filter(n=>/^penghasilan(?:\s*[-–]\s*\d+)?$/i.test(n.trim()))){
    const rows=XLSX.utils.sheet_to_json(wb.Sheets[name],{header:1,defval:'',range:0});
    const header=rows.slice(0,35).find(row=>row.some(x=>String(x).trim()==='No. Pesanan')&&row.some(x=>String(x).trim()==='Total Penghasilan')&&row.some(x=>String(x).trim()==='Lihat berdasarkan'));
    if(!header)throw Error('Header Penghasilan tidak ditemukan di '+name);
    list.push({name,headers:header.map(x=>String(x||'').trim()).filter(Boolean)});
   }
   if(!list.length)throw Error('Sheet Penghasilan tidak ditemukan.');
   const match=f.name.match(/(\d{4})(\d{2})(\d{2})[_-](\d{4})(\d{2})(\d{2})/);
   const date=match?match[1]+'-'+match[2]+'-'+match[3]:period;
   setPeriod(date);setSheets(list);
   setResult(await request('analyze',{period:date,sheets:list}));
  }catch(err){setError(err.message);}finally{setBusy(false);}
 }
 async function analyze(){setBusy(true);setError('');try{setResult(await request('analyze',{period,sheets}));}catch(e){setError(e.message)}finally{setBusy(false)}}
 async function addRule(){
  if(!selected||!normalized.trim())return;
  setBusy(true);setError('');
  try{
   await request('create_rule',{source_header:selected,normalized_key:normalized.trim().toLowerCase(),finance_group:group,effective_from:period,notes:note});
   await refresh();await analyze();setSelected('');setNormalized('');setNote('');
  }catch(e){setError(e.message)}finally{setBusy(false)}
 }
 const active=rules.filter(x=>x.status==='ACTIVE');const pending=reviews.filter(x=>x.review_status==='PENDING');
 const rows=showAll?active:active.slice(0,20);
 return <div style={{maxWidth:1160,margin:'0 auto',padding:'12px 6px 60px',color:'var(--v-text)'}}>
  <p style={{fontSize:12,letterSpacing:1.3,fontWeight:700,color:'var(--v-soft)'}}>FINANCE / MASTER MAPPING PENCAIRAN</p>
  <h1 style={{fontSize:29,margin:'12px 0'}}>Master Mapping Pencairan Shopee ID</h1>
  <p style={{color:'var(--v-soft)',lineHeight:1.6}}>Mapping berversi yang mengikuti perubahan kolom Excel Shopee. Pratinjau tidak menyimpan pesanan ataupun mengubah transaksi yang sudah tervalidasi.</p>
  <p><Link href="/upload/master-pencairan?marketplace=shopee-id" style={{color:'var(--v-soft)'}}>Kembali ke Upload Pencairan Shopee ID</Link></p>
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(200px,1fr))',gap:12,margin:'20px 0'}}>
   {[['Aturan Aktif',fmt(active.length)],['Perlu Verifikasi',fmt(pending.length)],['Marketplace','Shopee Indonesia']].map(([k,v])=><div key={k} style={{border:'1px solid var(--v-line)',borderRadius:12,padding:18,background:'var(--v-panel)'}}><div style={{fontSize:12,color:'var(--v-muted)'}}>{k}</div><strong style={{fontSize:22}}>{v}</strong></div>)}
  </div>
  {error&&<div role="alert" style={{border:'1px solid var(--v-red-edge)',padding:14,borderRadius:8,background:'var(--v-red-bg)',color:'var(--v-red)',marginBottom:16}}>{error}</div>}
  <section style={{background:'var(--v-panel)',border:'1px solid var(--v-line)',borderRadius:12,padding:22,marginBottom:18}}>
   <h2 style={{fontSize:19,marginTop:0}}>Periksa perubahan format Excel</h2>
   <p style={{fontSize:14,color:'var(--v-soft)'}}>Pilih file .xlsx pencairan. Semua sheet Penghasilan diperiksa berdasarkan header asli, tanpa memproses nilai transaksi.</p>
   <input aria-label="Pilih Excel untuk deteksi mapping" type="file" accept=".xlsx,.xls" onChange={readFile} disabled={busy}/>
   <div style={{display:'flex',gap:12,alignItems:'center',flexWrap:'wrap',marginTop:18}}>
    <label>Mulai berlaku <input type="date" value={period} onChange={e=>setPeriod(e.target.value)} style={{marginLeft:10,padding:8,border:'1px solid var(--v-edge)',borderRadius:6}}/></label>
    <button disabled={!sheets.length||busy} onClick={analyze} style={{padding:'10px 15px',border:'1px solid var(--v-purple)',borderRadius:8,background:'var(--v-panel)',cursor:'pointer'}}>Periksa Ulang Mapping</button>
   </div>
   {result&&<div style={{marginTop:20}}>
    <p style={{fontWeight:700,color:result.status==='PASS'?'var(--v-green)':'var(--v-amber)'}}>{result.status==='PASS'?'Semua header sudah memiliki mapping':'Ada header baru yang perlu verifikasi'} · {fmt(result.mappedHeaders)}/{fmt(result.totalHeaders)} terpetakan · {sheets.length} sheet</p>
    {result.unknown.length>0&&<table style={{width:'100%',borderCollapse:'collapse',fontSize:13}}><thead><tr><th style={{textAlign:'left',padding:9}}>Header Baru</th><th style={{textAlign:'left',padding:9}}>Sheet</th><th style={{textAlign:'left',padding:9}}>Tindakan</th></tr></thead><tbody>{result.unknown.map(x=><tr key={x.source_header} style={{borderTop:'1px solid #e2e7ee'}}><td style={{padding:9}}>{x.source_header}</td><td style={{padding:9}}>{x.sheets.join(', ')}</td><td style={{padding:9}}><button onClick={()=>{setSelected(x.source_header);setNormalized(x.source_header.toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_+|_+$/g,'').slice(0,65))}} style={{cursor:'pointer',color:'var(--v-soft)'}}>Buat Mapping</button></td></tr>)}</tbody></table>}
   </div>}
  </section>
  <section style={{background:'var(--v-panel)',border:'1px solid var(--v-line)',borderRadius:12,padding:22,marginBottom:18}}>
   <h2 style={{fontSize:19,marginTop:0}}>Tambah aturan mapping berversi</h2>
   <p style={{fontSize:13,color:'var(--v-muted)'}}>Gunakan header persis dari Excel. Setiap perubahan memakai tanggal berlaku; aturan lama tidak ditimpa. Untuk kolom keuangan yang belum diketahui, jangan langsung pilih kelompok biaya.</p>
   <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(200px,1fr))',gap:12}}>
    <label>Header asli<input style={{width:'100%',padding:10,marginTop:6,border:'1px solid var(--v-edge)',borderRadius:8}} value={selected} onChange={e=>setSelected(e.target.value)} placeholder="Nama kolom Shopee"/></label>
    <label>Kode normalisasi<input style={{width:'100%',padding:10,marginTop:6,border:'1px solid var(--v-edge)',borderRadius:8}} value={normalized} onChange={e=>setNormalized(e.target.value)} placeholder="fee_program_baru"/></label>
    <label>Kelompok laporan<select value={group} onChange={e=>setGroup(e.target.value)} style={{width:'100%',padding:10,marginTop:6,border:'1px solid var(--v-edge)',borderRadius:8}}>{groups.map(([id,label])=><option value={id} key={id}>{label}</option>)}</select></label>
   </div>
   <label style={{display:'block',marginTop:12}}>Catatan verifikasi<input style={{width:'100%',padding:10,marginTop:6,border:'1px solid var(--v-edge)',borderRadius:8}} value={note} onChange={e=>setNote(e.target.value)} placeholder="Sumber program dan alasan pengelompokan"/></label>
   <button disabled={busy||!selected.trim()||!normalized.trim()||group==='UNMAPPED'} onClick={addRule} style={{background:'var(--v-lime)',color:'var(--v-ink)',border:0,borderRadius:8,padding:'11px 18px',marginTop:16,cursor:'pointer'}}>Simpan Aturan Baru</button>
  </section>
  <section style={{background:'var(--v-panel)',border:'1px solid var(--v-line)',borderRadius:12,padding:22}}>
   <h2 style={{fontSize:19,marginTop:0}}>Daftar aturan</h2>
   <div style={{overflowX:'auto'}}><table style={{borderCollapse:'collapse',width:'100%',fontSize:13}}><thead><tr>{['Header Asli','Kode ERP','Kelompok','Mulai Berlaku','Versi'].map(x=><th key={x} style={{textAlign:'left',padding:10,borderBottom:'2px solid #e2e7ee'}}>{x}</th>)}</tr></thead><tbody>{rows.map(r=><tr key={r.rule_id} style={{borderBottom:'1px solid #e2e7ee'}}><td style={{padding:10}}>{r.source_header}</td><td style={{padding:10}}>{r.normalized_key}</td><td style={{padding:10}}>{r.finance_group}</td><td style={{padding:10}}>{String(r.effective_from).slice(0,10)}</td><td style={{padding:10}}>{r.version_number}</td></tr>)}</tbody></table></div>
   {active.length>20&&<button onClick={()=>setShowAll(v=>!v)} style={{marginTop:14,padding:10,border:'1px solid var(--v-line)',borderRadius:8,background:'var(--v-panel)'}}>{showAll?'Tampilkan Ringkas':'Tampilkan Semua '+active.length+' Aturan'}</button>}
  </section>
 </div>;
}