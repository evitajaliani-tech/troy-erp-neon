'use client';
import {useEffect,useMemo,useState} from 'react';
import Link from 'next/link';

const labels={
 completed_released:'Selesai, dana dilepas',return_refund:'Retur / refund',
 cancelled:'Dibatalkan (ada/tiada arus dana)',awaiting_income:'Selesai, belum ada pencairan',
 in_progress:'Dalam proses',missing_master:'Master pesanan belum tersedia'
};
const amount=v=>v==null?'—':new Intl.NumberFormat('ms-MY',{style:'currency',currency:'MYR'}).format(Number(v));
const count=v=>Number(v||0).toLocaleString('id-ID');
const date=v=>v?String(v).slice(0,10):'—';
export default function ShopeeMyFinance({year,month,refresh=0,mode='finance'}){
 const [category,setCategory]=useState('all'),[page,setPage]=useState(1);
 const [data,setData]=useState(null),[loading,setLoading]=useState(true),[error,setError]=useState('');
 useEffect(()=>{setPage(1);setCategory('all');},[year,month]);
 useEffect(()=>{
  const controller=new AbortController();
  setLoading(true);setError('');
  const query=new URLSearchParams({year:String(year),month:String(month),category,page:String(page)});
  fetch('/api/finance/shopee-my?'+query,{cache:'no-store',signal:controller.signal})
   .then(async response=>{const body=await response.json();if(!response.ok)throw Error(body.error);return body;})
   .then(body=>{if(!controller.signal.aborted)setData(body)})
   .catch(e=>{if(e.name!=='AbortError'&&!controller.signal.aborted)setError(e.message||'Gagal memuat data.');})
   .finally(()=>{if(!controller.signal.aborted)setLoading(false)});
  return ()=>controller.abort();
 },[year,month,category,page,refresh]);
 const totals=useMemo(()=>Object.fromEntries(['orders','item_rows','units','returned_units','entries','gross','refunds','fees','shipping','net']
  .map(key=>[key,(data?.summary||[]).reduce((sum,row)=>sum+Number(row[key]||0),0)])),[data]);
 const setFilter=value=>{setCategory(value);setPage(1)};
 return <section className="my-finance">
  <div className="mf-section-title"><div><h2>Shopee Malaysia · {mode==='orders'?'Daftar Pesanan':'Keuangan'}</h2>
   <p>Ringkasan berdasarkan bulan pesanan dibuat. Semua angka dalam MYR; kurs rupiah menunggu file konversi.</p></div>
   {mode==='finance'&&<Link href="/sales/marketplace-orders/shopee-my">Daftar pesanan Shopee MY</Link>}
  </div>
  {error&&<div role="alert" className="mf-error">{error}</div>}
  <div className="mf-metrics mf-all-metrics">
   {[
    ['Pesanan',count(totals.orders)],['Unit pesanan',count(totals.units)],
    ['Pendapatan setelah promosi penjual',amount(totals.gross)],
    ['Refund',amount(totals.refunds)],['Biaya marketplace',amount(totals.fees-totals.shipping)],
    ['Ongkir neto',amount(totals.shipping)],['Dana diterima',amount(totals.net)]
   ].map(([name,value])=><article className="mf-metric" key={name}><span>{name}</span><strong>{loading?'…':value}</strong></article>)}
  </div>
  <p>Rumus pencairan: pendapatan setelah promosi + refund + biaya marketplace + ongkir neto = dana diterima. Pesanan batal dengan pencairan tetap masuk rekonsiliasi, tetapi dipisah dari penjualan selesai normal.</p>
  <div className="mf-table-wrap"><table className="mf-table"><thead><tr><th>Kelompok</th><th>Pesanan</th><th>Unit</th><th>Baris pencairan</th><th>Dana diterima (MYR)</th></tr></thead>
   <tbody>{(data?.summary||[]).map(row=><tr key={row.category}><td><button type="button" onClick={()=>setFilter(row.category)}>{labels[row.category]||row.category}</button></td>
    <td>{count(row.orders)}</td><td>{count(row.units)}</td><td>{count(row.entries)}</td><td className="mf-amount">{amount(row.net)}</td></tr>)}</tbody></table></div>
  <div className="mf-section-title"><div><h2>Rincian pesanan</h2><p>{count(data?.total)} pesanan pada filter ini · 100 per halaman.</p></div>
   <label>Kelompok <select value={category} onChange={e=>setFilter(e.target.value)}>
    <option value="all">Semua</option>{Object.entries(labels).map(([key,value])=><option key={key} value={key}>{value}</option>)}
   </select></label>
  </div>
  <div className="mf-table-wrap"><table className="mf-table"><thead><tr><th>Nomor pesanan</th><th>Dibuat</th><th>Status</th><th>Unit</th><th>Retur</th><th>Dana dilepas</th><th>Refund</th><th>Dana diterima (MYR)</th></tr></thead>
   <tbody>{loading?<tr><td colSpan={8}>Memuat…</td></tr>:(data?.orders||[]).length===0?<tr><td colSpan={8}>Belum ada pesanan.</td></tr>:
    data.orders.map(row=><tr key={row.order_no}><td>{row.order_no}</td><td>{date(row.created_at)}</td>
     <td>{labels[row.category]||row.source_status}{row.cancellation_reason&&<small style={{display:'block'}}>{row.cancellation_reason}</small>}</td>
     <td>{count(row.units)}</td><td>{count(row.returned_units)}</td><td>{date(row.last_released_at)}</td>
     <td className="mf-amount" style={Number(row.refunds)<0?{color:'var(--v-red,#dc2626)'}:{}}>{amount(row.refunds)}</td>
     <td className="mf-amount" style={Number(row.net)<0?{color:'var(--v-red,#dc2626)'}:{}}>{amount(row.net)}</td></tr>)}</tbody></table></div>
  <div className="mf-panel-foot">
   <button type="button" disabled={loading||page<=1} onClick={()=>setPage(x=>x-1)}>Sebelumnya</button>
   <span> Halaman {page} </span>
   <button type="button" disabled={loading||page*100>=Number(data?.total||0)} onClick={()=>setPage(x=>x+1)}>Berikutnya</button>
  </div>
 </section>;
}
