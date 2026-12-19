'use client';
import {useState} from 'react';
import './shopee-export-upload.css';

const fmt=n=>Number(n||0).toLocaleString('id-ID');
const money=n=>Number(n||0).toLocaleString('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0});
const channelName=r=>r.order_no?.startsWith('SG-')?'Shopee SG':'Shopee MY';
const orderResult=r=>r.oldStatus==='—'||r.oldStatus==='SOURCE_MISSING'?'Baru':r.oldStatus===r.newStatus?'Status sama':'Update';

export default function ShopeeExportUpload({kind='balance',market='MY',onBusyChange}){
 const [file,setFile]=useState(null),[result,setResult]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[open,setOpen]=useState(true);
 const balance=kind==='balance',income=kind==='income',name=market==='SG'?'Shopee Singapore':'Shopee Malaysia';
 async function run(mode){
  if(!file||busy)return;
  setBusy(true);onBusyChange?.(true);setError('');
  try{
   const form=new FormData();form.set('file',file);form.set('kind',kind);form.set('market',market);form.set('mode',mode);
   const res=await fetch('/api/shopee-export-import',{method:'POST',body:form});const body=await res.json();if(!res.ok)throw Error(body.error||'Import gagal.');
   setResult(body);
  }catch(e){setError(e.message);if(mode==='preview')setResult(null);}
  finally{setBusy(false);onBusyChange?.(false);}
 }
 const cards=result?(balance?[
  ['Transaksi konversi',fmt(result.count)],['Pesanan cocok',fmt(result.matched)],['Menunggu pencocokan',fmt(result.orders-result.matched)],['Total konversi (IDR)',money(result.totalIdr)]
 ]:income?[
  ['Transaksi Income',fmt(result.count)],['Pesanan unik',fmt(result.orders)],['Master cocok',fmt(result.matched)],['Total Income (SGD)',Number(result.totalNative||0).toLocaleString('en-SG',{style:'currency',currency:'SGD'})]
 ]:[
  ['Jumlah pesanan',fmt(result.count)],['Pesanan baru',fmt(result.newOrders)],['Perubahan status',fmt(result.changed)],['Baris produk',fmt(result.items)]
 ]):[];
 return <div className="sh-orders-layout"><section className="sh-smart-panel sh-export-panel">
  <div className="sh-smart-top">
   <div><strong>{balance?'Smart Import — Balance Konversi Shopee Flexi':'Smart Import — '+name+(income?' Income':'')}</strong><p>{balance?'Upload laporan saldo Shopee (IDR) untuk mencocokkan penghasilan pesanan Shopee MY dan SG.':'Pilih file Excel '+(income?'Income ':'Order.all ')+name+'. Pratinjau dan konfirmasi dilakukan sebelum memperbarui data.'}</p></div>
   <button type="button" className="sh-button sh-outline" disabled={busy} onClick={()=>setOpen(v=>!v)} aria-expanded={open}>{open?'Tutup Panel':'Buka Smart Import'}</button>
  </div>
  {open&&<div className="sh-smart-body">
   <div className="sh-smart-inputs">
    <input type="file" accept=".xlsx,.xls" disabled={busy} aria-label={balance?'Pilih file Excel Balance Konversi Shopee Flexi':'Pilih file Excel '+name} onChange={e=>{setFile(e.target.files?.[0]||null);setResult(null);setError('');}}/>
    <button type="button" className="sh-button sh-primary" disabled={!file||busy} onClick={()=>run('preview')}>{busy?'Memproses...':'Upload & Pratinjau'}</button>
   </div>
   {file&&<div className="sh-multipart-selected"><strong>1 file dipilih</strong><div><div>{file.name}</div></div></div>}
   <div className="sh-smart-caption">{balance?'Hanya transaksi penghasilan ekspor MY/SG yang selesai disimpan. File dengan isi yang sama akan terdeteksi; saldo akhir dan informasi lain diabaikan.':'File tunggal didukung. Pesanan dengan nomor yang sama dapat diperbarui. Data utama hanya berubah setelah konfirmasi.'} Maksimal 4 MB per file.</div>
   {busy&&<div role="status" className="sh-smart-phase">Memproses file Excel...</div>}
   {error&&<div role="alert" className="sh-alert warning">{error}</div>}
   {result&&<div className="sh-smart-preview" aria-live="polite">
    <h3>{result.imported?'Ringkasan Hasil Import':'Pratinjau Smart Import (1 file)'}</h3>
    <div className="sh-smart-cards">{cards.map(([label,value])=><div key={label}><small>{label}</small><strong>{value}</strong></div>)}</div>
    {balance&&<>
     <div className="sh-smart-cards">
      {[['Transaksi baru',result.newTransactions],['Nominal berubah',result.changedTransactions],['Tidak berubah',result.unchangedTransactions]].map(([label,value])=><div key={label}><small>{label}</small><strong>{fmt(value)}</strong></div>)}
     </div>
     {result.noChanges&&<div className="sh-smart-conflict" role="alert"><strong>Data dalam file sudah pernah diupload — tidak ada perubahan data.</strong> Seluruh transaksi yang diperlukan sudah sama dengan database. Tidak perlu mengunggah atau menyimpan ulang.</div>}
    </>}
    {balance&&<div className="sh-smart-note">{fmt(result.ignored)} baris diabaikan · {fmt(result.duplicates)} duplikat dalam file. {fmt(result.orders)} nomor pesanan unik.</div>}
    {!balance&&!income&&result.changed>0&&<div className="sh-smart-conflict" role="status"><strong>{fmt(result.changed)} perubahan status terdeteksi.</strong> Periksa data Excel sebelum mengonfirmasi pembaruan.</div>}
    {!!result.examples?.length&&<div className="sh-smart-examples"><strong>{balance?'Contoh pencocokan konversi':income?'Contoh transaksi Income':'Contoh status pesanan'}</strong>
     <div className="sh-table-scroll"><table className="sh-data-table sh-export-table">
      <thead><tr><th>Channel</th><th>Nomor Pesanan</th>{income?<><th>Tanggal Cair</th><th>Jumlah (SGD)</th></>:balance?<><th>Tanggal Transaksi</th><th>Jumlah (IDR)</th></>:<><th>Status Lama</th><th>Status Excel</th></>}<th>Hasil</th></tr></thead>
      <tbody>{result.examples.map((r,i)=><tr key={r.order_no+'-'+i}><td><span className="sh-export-channel">{channelName(r)}</span></td><td className="sh-export-order">{r.order_no}</td>{income?<><td>{r.released_at}</td><td>{Number(r.net).toLocaleString('en-SG',{style:'currency',currency:'SGD'})}</td><td>{r.match}</td></>:balance?<><td>{r.transaction_at}</td><td className={'sh-export-amount'+(r.amount_idr<0?' sh-export-negative':'')}>{money(r.amount_idr)}</td><td><span className={'sh-export-result'+(r.match==='Cocok'?' is-ok':' is-waiting')}>{r.match}</span><div className="sh-smart-caption">{r.action==='new'?'Baru':r.action==='changed'?'Nominal berubah':'Tidak berubah'}</div></td></>:<><td>{r.oldStatus}</td><td>{r.newStatus}</td><td><span className="sh-export-result">{orderResult(r)}</span></td></>}</tr>)}</tbody>
     </table></div>
     <div className="sh-smart-caption">Menampilkan {fmt(result.examples.length)} contoh.</div>
    </div>}
    {!result.imported&&!result.noChanges&&<><div className="sh-smart-actions">
      <button type="button" className="sh-button sh-outline" disabled={busy} onClick={()=>run('preview')}>Periksa Ulang</button>
      <button type="button" className="sh-button sh-primary" disabled={busy} onClick={()=>run('import')}>Konfirmasi & Simpan</button>
     </div><p className="sh-smart-caption">Data hanya disimpan setelah konfirmasi. Upload ulang tidak menggandakan data.</p></>}
   </div>}
   {result?.imported&&<div className="sh-smart-success" role="status"><strong>Smart Import berhasil disimpan.</strong><p>{balance?fmt(result.writtenCount)+' transaksi baru/diperbarui, '+fmt(result.unchangedTransactions)+' tidak berubah. Total konversi dalam file: '+money(result.totalIdr)+'.':income?fmt(result.count)+' transaksi Income disimpan.':fmt(result.count)+' pesanan dan '+fmt(result.items)+' baris produk disimpan.'}</p></div>}
  </div>}
 </section></div>;
}
