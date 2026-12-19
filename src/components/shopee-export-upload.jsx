'use client';
import {useState} from 'react';
const money=n=>Number(n||0).toLocaleString('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0});
export default function ShopeeExportUpload({kind='balance',onBusyChange}){
 const [file,setFile]=useState(null),[result,setResult]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const balance=kind==='balance';
 async function run(mode){
  if(!file)return;
  setBusy(true);onBusyChange?.(true);setError('');
  try{
   const form=new FormData();form.set('file',file);form.set('kind',kind);form.set('mode',mode);
   const res=await fetch('/api/shopee-export-import',{method:'POST',body:form});const body=await res.json();if(!res.ok)throw Error(body.error||'Import gagal.');
   setResult(body);
  }catch(e){setError(e.message);if(mode==='preview')setResult(null);}
  finally{setBusy(false);onBusyChange?.(false);}
 }
 return <section className="sh-orders-layout" style={{padding:20,border:'1px solid #e2e8f0',borderRadius:12,background:'white'}}>
  <h2>{balance?'Balance Konversi Shopee Luar Negeri':'Smart Import — Shopee Malaysia'}</h2>
  <p>{balance?'Upload laporan saldo Shopee (IDR). Hanya penghasilan ekspor selesai MY/SG yang disimpan; saldo akhir dan informasi lain diabaikan.':'Upload file Order.all Shopee Malaysia. Pesanan lama dengan nomor yang sama diperbarui, termasuk status dan detail produk.'}</p>
  <label>File Excel <input type="file" accept=".xlsx,.xls" disabled={busy} onChange={e=>{setFile(e.target.files?.[0]||null);setResult(null);setError('');}}/></label>
  <div style={{display:'flex',gap:12,marginTop:12,flexWrap:'wrap'}}>
   <button className="erp-btn erp-btn-primary" disabled={!file||busy} onClick={()=>run('preview')}>{busy?'Memproses…':'Periksa File'}</button>
   {result&&!result.imported&&<button className="erp-btn erp-btn-primary" disabled={busy} onClick={()=>run('import')}>Konfirmasi Import</button>}
  </div>
  {error&&<p role="alert" style={{color:'#b91c1c'}}>{error}</p>}
  {result&&<div aria-live="polite" style={{marginTop:20}}>
   <h3>{result.imported?'Import berhasil':'Preview Smart Import'}</h3>
   <p>{result.count.toLocaleString('id-ID')} {balance?'transaksi':'pesanan'} · {balance?result.matched+' pesanan cocok / '+result.orders+' unik · '+money(result.totalIdr):result.items+' baris produk · '+result.newOrders+' baru · '+result.changed+' perubahan status'}</p>
   {balance&&<p>{result.ignored} baris diabaikan · {result.duplicates} duplikat dalam file · {result.orders-result.matched} menunggu pencocokan.</p>}
   <div style={{overflowX:'auto'}}><table className="sh-data-table" style={{width:'100%',textAlign:'left'}}><thead><tr><th>No. Pesanan</th>{balance?<><th>Tanggal Transaksi</th><th>Jumlah (IDR)</th><th>Hasil</th></>:<><th>Status Lama</th><th>Status Excel</th><th>Baris</th></>}</tr></thead><tbody>
    {result.examples.map((r,i)=><tr key={i}><td>{r.order_no}</td>{balance?<><td>{r.transaction_at}</td><td style={{color:r.amount_idr<0?'#b91c1c':undefined}}>{money(r.amount_idr)}</td><td>{r.match}</td></>:<><td>{r.oldStatus}</td><td>{r.newStatus}</td><td>{r.items}</td></>}</tr>)}
   </tbody></table></div>
  </div>}
 </section>;
}
