'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';

const nf=x=>Number(x||0).toLocaleString('id-ID');
const money=x=>new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0}).format(Number(x||0));
const date=x=>x?String(x).slice(0,10).split('-').reverse().join('/'):'—';
const CHANNELS=[['TIKTOK_TOKOPEDIA','TikTok & Tokopedia'],['SHOPEE_ID','Shopee Indonesia'],['TIKTOK_ID','TikTok'],['TOKOPEDIA','Tokopedia']];
const STATUS=[['ALL','Semua status pesanan'],['SELESAI','Selesai'],['RETUR_REFUND','Retur / Refund'],['BATAL','Dibatalkan'],['PROSES','Masih berjalan']];
const INCOME=[['ALL','Semua pencocokan'],['SELESAI_TANPA_ORDER','Selesai tanpa pencairan ORDER'],['PRIORITAS','Perlu ditinjau'],['ADA_ORDER','Ada pencairan ORDER'],['HANYA_KOREKSI','Hanya koreksi / penyesuaian'],['INCOME_TANPA_ORDER','Income lain tanpa ORDER'],['TIDAK_ADA_INCOME','Belum ada Income']];
const INCOME_LABEL={ADA_ORDER:'Ada pencairan ORDER',HANYA_KOREKSI:'Hanya koreksi / penyesuaian',INCOME_TANPA_ORDER:'Income lain tanpa ORDER',TIDAK_ADA_INCOME:'Belum ada Income'};
const STATUS_LABEL={SELESAI:'Selesai',RETUR_REFUND:'Retur / Refund',BATAL:'Batal',PROSES:'Masih berjalan'};
function NumberCard({label,value,onClick,note,loading}){
 return <button type="button" className="or-card" onClick={onClick} title={note||'Tampilkan rincian'} disabled={loading}><span>{label}</span><strong>{loading?'…':nf(value)}</strong>{note&&<small>{note}</small>}</button>;
}
export default function OrderIncomeReconciliation({year:givenYear,month:givenMonth,channel:givenChannel,refresh=0}){
 const year=givenYear||2026,month=givenMonth||11;
 const [channel,setChannel]=useState(givenChannel||'TIKTOK_TOKOPEDIA');
 const [status,setStatus]=useState('ALL'),[income,setIncome]=useState('ALL');
 const [typed,setTyped]=useState(''),[order,setOrder]=useState(''),[offset,setOffset]=useState(0);
 const [data,setData]=useState(null),[loading,setLoading]=useState(true),[error,setError]=useState('');
 const [selected,setSelected]=useState(null),[detail,setDetail]=useState(null),[detailBusy,setDetailBusy]=useState(false),[detailError,setDetailError]=useState('');
 useEffect(()=>{if(givenChannel)setChannel(givenChannel);},[givenChannel]);
 useEffect(()=>{setOffset(0);setSelected(null)},[year,month,channel,status,income,order]);
 useEffect(()=>{
  const controller=new AbortController();setLoading(true);setError('');
  const p=new URLSearchParams({year:String(year),month:String(month),channel,status,income,order,offset:String(offset)});
  fetch('/api/finance/order-income-reconciliation?'+p,{cache:'no-store',signal:controller.signal})
   .then(async r=>{const body=await r.json();if(!r.ok)throw Error(body.error||'Gagal mengambil rekonsiliasi');return body;})
   .then(setData).catch(e=>{if(e.name!=='AbortError'){setData(null);setError(e.message)}})
   .finally(()=>{if(!controller.signal.aborted)setLoading(false)});
  return()=>controller.abort();
 },[year,month,channel,status,income,order,offset,refresh]);
 useEffect(()=>{
  if(!selected)return;
  const controller=new AbortController();setDetailBusy(true);setDetailError('');setDetail(null);
  const p=new URLSearchParams({year:String(year),month:String(month),channel:selected.channel_code,kind:'detail',order:selected.order_no});
  fetch('/api/finance/order-income-reconciliation?'+p,{cache:'no-store',signal:controller.signal})
   .then(async r=>{const body=await r.json();if(!r.ok)throw Error(body.error||'Rincian Income gagal dimuat');return body;})
   .then(setDetail).catch(e=>{if(e.name!=='AbortError')setDetailError(e.message)})
   .finally(()=>{if(!controller.signal.aborted)setDetailBusy(false)});
  return()=>controller.abort();
 },[selected,year,month]);
 const s=data?.summary||{};
 const f=(nextStatus,nextIncome)=>{setStatus(nextStatus);setIncome(nextIncome);setOffset(0)};
 const cards=[
  ['Pesanan di master',s.masterOrders,()=>f('ALL','ALL'),'Total pesanan dibuat pada periode ini'],
  ['Memiliki pasangan Income',s.withIncome,()=>f('ALL','ALL'),'Terdapat setidaknya satu baris Income'],
  ['Memiliki pencairan ORDER',s.withOrder,()=>f('ALL','ADA_ORDER'),'Pencairan utama, berdasarkan nomor pesanan unik'],
  ['Belum ada Income',s.withoutIncome,()=>f('ALL','TIDAK_ADA_INCOME'),'Tidak ditemukan pasangan file Income'],
  ['Selesai tanpa ORDER',s.completedWithoutOrder,()=>f('ALL','SELESAI_TANPA_ORDER'),'Perlu dilihat jenis transaksi lain'],
  ['Hanya koreksi / penyesuaian',s.correctionsOnly,()=>f('ALL','HANYA_KOREKSI'),'Income ada, pencairan ORDER tidak ada'],
  ['Retur / Refund',s.returnRefundOrders,()=>f('RETUR_REFUND','ALL'),'Berdasarkan status / pengajuan sumber'],
  ['Perlu ditinjau',s.needsReview,()=>f('ALL','PRIORITAS'),'Selesai/retur tanpa ORDER atau batal dengan Income']
 ];
 const rows=data?.orders||[];
 return <section className="or-page" id="order-income-reconciliation">
  <div className="or-header">
   <div><p className="sf-eyebrow">MARKETPLACE FINANCE / REKONSILIASI</p>
    <h2>Rekonsiliasi Pesanan vs Pencairan</h2>
    <p>Satu nomor pesanan dihitung sekali. Periksa seluruh pesanan berdasarkan <b>bulan pesanan dibuat</b>, lalu cocokkan dengan transaksi Income dari bulan pencairan mana pun.</p></div>
   <span className="sf-chip">Bulan pesanan · {String(month).padStart(2,'0')}/{year}</span>
  </div>
  {!givenChannel&&<div className="or-channel"><label>Marketplace
   <select value={channel} onChange={e=>setChannel(e.target.value)}>{CHANNELS.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label></div>}
  {error&&<p className="mf-error" role="alert">{error}</p>}
  {loading&&!data&&<p className="sf-loading">Mencocokkan nomor pesanan dengan seluruh Income yang telah terimpor...</p>}
  <div className="or-cards">
   {cards.map(([label,value,click,note])=><NumberCard key={label} label={label} value={value} loading={loading} onClick={click} note={note}/>)}
  </div>
  <p className="or-note">Catatan: <b>Ada Income</b> tidak otomatis berarti dana seluruhnya telah diterima. <b>Belum ada Income</b> tidak otomatis berarti dana seharusnya sudah cair—pesanan bisa masih diproses atau dibatalkan. Koreksi afiliasi dan penyesuaian tanpa pencairan utama ditandai terpisah.</p>
  <div className="or-filters">
   <label>Status pesanan<select value={status} onChange={e=>setStatus(e.target.value)}>{STATUS.map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></label>
   <label>Status pencairan<select value={income} onChange={e=>setIncome(e.target.value)}>{INCOME.map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></label>
   <form onSubmit={e=>{e.preventDefault();setOrder(typed.trim())}}><label htmlFor="or-search">Nomor pesanan</label>
    <div><input id="or-search" value={typed} onChange={e=>setTyped(e.target.value)} placeholder="Cari nomor pesanan" inputMode="text"/><button type="submit">Cari</button></div></form>
  </div>
  <div className="or-count">Hasil pencocokan: <b>{nf(data?.filteredCount)}</b> pesanan. {loading?'Memuat ulang…':''}</div>
  <div className="sf-table-scroll">
   <table className="sf-table or-table">
    <thead><tr><th>Nomor Pesanan</th><th>Marketplace</th><th>Tanggal Dibuat</th><th>Status Master</th><th>Return / Refund</th><th>Status Pasangan Income</th><th>Baris ORDER</th><th>Penyesuaian</th><th>Koreksi</th><th>Dana net dari Income</th><th>Detail</th></tr></thead>
    <tbody>
     {rows.length===0&&!loading?<tr><td colSpan={11} className="sf-empty">Tidak ada pesanan sesuai filter ini.</td></tr>:rows.map(r=><tr key={r.channel_code+':'+r.order_no}>
      <td className="sf-order-no">{r.order_no}</td>
      <td>{CHANNELS.find(x=>x[0]===r.channel_code)?.[1]||r.channel_code}</td><td>{date(r.order_created_date)}</td>
      <td><span className="sf-type">{STATUS_LABEL[r.status_group]||r.master_status}</span><small className="or-substatus">{r.master_status}</small></td>
      <td>{r.return_status||r.cancellation_return_type||'—'}</td>
      <td><span className={'or-tag '+(r.income_group==='ADA_ORDER'?'or-found':r.income_group==='TIDAK_ADA_INCOME'?'or-none':'or-partial')}>{INCOME_LABEL[r.income_group]||r.income_group}</span></td>
      <td className="sf-num">{nf(r.order_rows)}</td><td className="sf-num">{nf(r.adjustment_rows)}</td><td className="sf-num">{nf(r.correction_rows)}</td>
      <td className="sf-num sf-net-td">{money(r.income_net)}</td>
      <td><button type="button" className="sf-detail-button" onClick={()=>setSelected(old=>old?.order_no===r.order_no&&old?.channel_code===r.channel_code?null:r)}>{selected?.order_no===r.order_no&&selected?.channel_code===r.channel_code?'Tutup':'Buka'}</button></td>
     </tr>)}
    </tbody>
   </table>
  </div>
  {selected&&<div className="or-detail">
   <div className="or-detail-head"><b>Riwayat Income · {selected.order_no}</b><button type="button" className="sf-secondary-button" onClick={()=>setSelected(null)}>Tutup</button></div>
   <p>Master: <b>{selected.master_status}</b> · Pasangan: <b>{INCOME_LABEL[selected.income_group]}</b> · Total net dari Income: <b>{money(selected.income_net)}</b>.</p>
   {detailBusy&&<p className="sf-loading">Mengambil setiap transaksi Income...</p>}
   {detailError&&<p className="mf-error" role="alert">{detailError}</p>}
   {detail&&!detailBusy&&<div className="sf-table-scroll"><table className="sf-table or-details-table"><thead><tr><th>ID sumber</th><th>Jenis transaksi</th><th>Waktu pencairan</th><th>Pendapatan</th><th>Penyesuaian</th><th>Net</th></tr></thead>
    <tbody>{detail.events?.length?detail.events.map(e=><tr key={e.id}><td className="sf-order-no">{e.id}</td><td>{e.transaction_type||e.record_kind}</td><td>{date(e.source_payment_date)}</td><td className="sf-num">{money(e.gross)}</td><td className="sf-num">{money(e.adjustment)}</td><td className="sf-num">{money(e.net)}</td></tr>):<tr><td colSpan={6} className="sf-empty">Belum ada baris Income untuk pesanan ini pada data yang telah terimpor.</td></tr>}</tbody>
   </table></div>}
   {selected.channel_code!=='SHOPEE_ID'&&<p><Link href={'/finance/marketplace-finance/tiktok-tokopedia?orderNo='+encodeURIComponent(selected.order_no)+'&channel='+encodeURIComponent(selected.channel_code)}>Buka rincian keuangan dan seluruh komponen koreksi</Link></p>}
  </div>}
  <div className="sf-pagination"><span>{data?.filteredCount?nf(offset+1):'0'}–{nf(Math.min(offset+25,Number(data?.filteredCount||0)))} dari {nf(data?.filteredCount)} pesanan</span>
   <div><button type="button" disabled={offset===0||loading} onClick={()=>setOffset(x=>Math.max(0,x-25))}>Sebelumnya</button><button type="button" disabled={loading||offset+25>=Number(data?.filteredCount||0)} onClick={()=>setOffset(x=>x+25)}>Berikutnya</button></div></div>
  <p className="sf-footer">Status berdasarkan Master Pesanan terbaru; riwayat keuangan berdasarkan Income yang sudah diimpor dan cocok. Ini alat pemeriksaan—bukan posting Laba Rugi atau bukti mutlak pencairan dana. Data yang belum tercakup file Income perlu impor/sinkronisasi lebih lanjut.</p>
 </section>;
}
