'use client';
import {useEffect,useState} from 'react';
import MarketUpload from './market-upload.jsx';

const num=x=>Number(x||0).toLocaleString('id-ID');
const rupiah=x=>x==null?'—':'Rp'+Number(x).toLocaleString('id-ID',{maximumFractionDigits:0});
const date=x=>x?new Date(x).toLocaleString('id-ID',{timeZone:'Asia/Jakarta',day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}):'—';
const channelName=x=>x==='TIKTOK_ID'?'TikTok':'Tokopedia';
const monthNames=['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
const cardDefs=[['orders','Jumlah Pesanan','Order ID unik'],['completed','Status Selesai','Unit selesai'],['cancelled','Pesanan Batal','Unit batal'],['units','Total Unit Pesanan','Jumlah Qty SKU'],['return_units','Unit Retur / Refund','Unit Return/Refund']];
const moneyFields=[
 ['Subtotal sebelum diskon','items_subtotal_before_discount'],
 ['Diskon produk penjual','seller_product_discount',true],
 ['Diskon produk platform','platform_product_discount',true],
 ['Subtotal setelah diskon','items_subtotal_after_discount'],
 ['Ongkir sebelum diskon','original_shipping_fee'],
 ['Diskon ongkir penjual','shipping_seller_discount',true],
 ['Diskon ongkir platform','shipping_platform_discount',true],
 ['Ongkir setelah diskon','shipping_after_discount'],
 ['Biaya penanganan','buyer_handling_fee'],
 ['Biaya layanan aplikasi','buyer_service_fee'],
 ['Asuransi pengiriman','buyer_shipping_insurance'],
 ['Asuransi produk','buyer_item_insurance'],
 ['Total pembayaran pembeli','buyer_total_paid']
];
function periodNow(){
 const data=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit'}).formatToParts(new Date());
 return {year:Number(data.find(p=>p.type==='year').value),month:Number(data.find(p=>p.type==='month').value)};
}
function Detail({record,onClose}){
 const [data,setData]=useState(null),[loading,setLoading]=useState(true),[error,setError]=useState('');
 useEffect(()=>{
  let alive=true;const ctrl=new AbortController();
  setLoading(true);setError('');setData(null);
  fetch('/api/marketplace/orders?'+new URLSearchParams({channel:record.channel_code,orderNo:record.order_no}),{cache:'no-store',signal:ctrl.signal})
   .then(async r=>{const j=await r.json();if(!r.ok)throw Error(j.error||'Gagal memuat rincian.');return j})
   .then(j=>{if(alive)setData(j)})
   .catch(e=>{if(alive&&e.name!=='AbortError')setError(e.message)})
   .finally(()=>{if(alive)setLoading(false)});
  return()=>{alive=false;ctrl.abort()};
 },[record]);
 const amount=data?.amounts;
 return <div className="mp-modal-backdrop" role="presentation" onClick={onClose}>
  <div className="mp-modal" role="dialog" aria-modal="true" aria-label="Detail pesanan" onClick={e=>e.stopPropagation()}>
   <div className="mp-modal-top">
    <div><strong>Detail Pesanan {record.order_no}</strong><small>{channelName(record.channel_code)}</small></div>
    <button type="button" className="mp-btn mp-outline" onClick={onClose}>Tutup</button>
   </div>
   {loading?<div className="mp-loading">Memuat detail...</div>:error?<div className="mp-alert error">{error}</div>:data?<div>
    <div className="mp-detail-grid">
     <div><small>Marketplace</small><strong>{channelName(record.channel_code)}</strong></div>
     <div><small>Status Pesanan</small><strong>{data.order.source_status}</strong></div>
     <div><small>Waktu Pesanan</small><strong>{date(data.order.source_order_created_at)}</strong></div>
     <div><small>Total Pembayaran</small><strong>{rupiah(amount?.buyer_total_paid)}</strong></div>
    </div>
    {data.order.cancellation_reason?<div className="mp-detail-cancel-reason"><strong>Alasan Pembatalan</strong><span>{data.order.cancellation_reason}</span></div>:null}
    <h3>Produk dalam Pesanan</h3>
    <div className="mp-scroll"><table className="mp-table mp-merged-items">
     <thead><tr><th>Seller SKU</th><th>Produk</th><th>Variasi</th><th>Jenis Pengajuan</th><th>Qty</th><th>Retur</th><th>Harga Awal</th><th>Subtotal Sebelum Diskon</th><th>Diskon Penjual</th><th>Diskon Platform</th><th>Subtotal Setelah Diskon</th></tr></thead>
     <tbody>{data.items.map(i=><tr key={i.line_index}>
      <td>{i.seller_sku||'—'}</td><td>{i.product_name}</td><td>{i.variation_raw||'—'}</td>
      <td>{i.source_cancellation_return_type||'—'}</td>
      <td className="mp-num">{num(i.quantity)}</td><td className="mp-num">{num(i.returned_quantity)}</td>
      <td className="mp-amount">{rupiah(i.sku_unit_original_price)}</td>
      <td className="mp-amount">{rupiah(i.sku_subtotal_before_discount)}</td>
      <td className="mp-amount">{rupiah(i.sku_seller_discount)}</td>
      <td className="mp-amount">{rupiah(i.sku_platform_discount)}</td>
      <td className="mp-amount">{rupiah(i.sku_subtotal_after_discount)}</td>
     </tr>)}</tbody>
    </table></div>
    <h3>Rincian Total Pesanan</h3>
    {amount?<div className="mp-breakdown">{moneyFields.map(([label,key,negative])=><div key={key} className={key==='buyer_total_paid'?'mp-total':''}>
      <span>{label}</span><strong>{negative&&amount[key]!=null?'−':''}{rupiah(negative?Math.abs(Number(amount[key])):amount[key])}</strong>
    </div>)}</div>:<p>Rincian pembayaran belum tersedia.</p>}
    {data.packages?.length?<div><h3>Pengiriman</h3><div className="mp-breakdown">{data.packages.map(pkg=><div key={pkg.package_key}><span>{pkg.shipping_provider_name||'Ekspedisi'}</span><strong>{pkg.tracking_id||'—'}</strong></div>)}</div></div>:null}
    <p className="mp-help">Dana penghasilan dihitung dari master penghasilan terpisah.</p>
   </div>:null}
  </div>
 </div>;
}
export default function TikTokTokopediaPage(){
 const [channel,setChannel]=useState('ALL');
 const [month,setMonth]=useState(()=>periodNow().month);
 const [year,setYear]=useState(()=>periodNow().year);
 const [status,setStatus]=useState('');
 const [reason,setReason]=useState('');
 const [draft,setDraft]=useState('');
 const [search,setSearch]=useState('');
 const [page,setPage]=useState(1);
 const [refresh,setRefresh]=useState(0);
 const [data,setData]=useState(null);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState('');
 const [selected,setSelected]=useState(null);
 useEffect(()=>{
  const c=new URLSearchParams(window.location.search).get('channel');
  if(c==='TIKTOK_ID'||c==='TOKOPEDIA')setChannel(c);
 },[]);
 useEffect(()=>{
  let active=true;const ctrl=new AbortController();
  setLoading(true);setError('');
  const params=new URLSearchParams({channel,monthNumber:String(month),year:String(year),status,reason,search,page:String(page)});
  fetch('/api/marketplace/combined-polished?'+params.toString(),{cache:'no-store',signal:ctrl.signal})
   .then(async r=>{const j=await r.json();if(!r.ok)throw Error(j.error||'Gagal memuat data.');return j})
   .then(j=>{if(active)setData(j)})
   .catch(e=>{if(active&&e.name!=='AbortError')setError(e.message)})
   .finally(()=>{if(active)setLoading(false)});
  return()=>{active=false;ctrl.abort()};
 },[channel,month,year,status,reason,search,page,refresh]);
 function selectChannel(c){
  setChannel(c);setStatus('');setReason('');setPage(1);
  const u=new URL(window.location.href);
  if(c==='ALL')u.searchParams.delete('channel');else u.searchParams.set('channel',c);
  window.history.replaceState(null,'',u.pathname+u.search);
 }
 function reload(){setRefresh(x=>x+1)}
 const counts=data?.channelCounts||{};
 const summary=data?.summary||{};
 const total=Number(data?.total||0);
 const pages=Math.max(1,Math.ceil(total/15));
 const years=Array.from({length:Math.max(5,year-2025+2)},(_,i)=>2025+i);
 return <div className="mp-layout mp-merged mp-closer-shopee">
  <header className="mp-header mp-full-header">
   <div><div className="mp-eyebrow">SALES / MARKETPLACE ORDERS</div>
    <div className="mp-market-heading"><h1>TikTok & Tokopedia</h1><span className="mp-chip">TikTok & Tokopedia</span></div>
    <p>Satu Seller Center, satu Master Pesanan, dengan filter marketplace.</p>
   </div>
   <button className="mp-btn mp-outline mp-reload-main" type="button" onClick={reload} disabled={loading}><span aria-hidden="true">↻</span>{loading?'Memuat...':'Muat Ulang'}</button>
  </header>
  <div className="mp-sh-overview">
   {cardDefs.map(([key,label,hint])=><div key={key} className="mp-sh-metric"><span>{label}</span><strong>{num(summary[key])}</strong><small>{hint}</small></div>)}
  </div>
  <div className="mp-import-shell"><MarketUpload onSaved={()=>{setPage(1);reload()}}/></div>
  <section className="mp-card mp-orders-list">
   <div className="mp-section-heading mp-flat-heading">
    <div><h2>Daftar Pesanan TikTok Tokopedia</h2><p>Filter channel, periode, status pesanan, dan alasan pembatalan.</p></div>
    <button type="button" className="mp-btn mp-outline" onClick={reload} disabled={loading}><span aria-hidden="true">↻</span>{loading?'Memuat...':'Muat Ulang'}</button>
   </div>
   <div className="mp-merged-tabs" role="group" aria-label="Filter Channel">
    <button className={channel==='ALL'?'selected':''} onClick={()=>selectChannel('ALL')}>Semua <b>{num((counts.TIKTOK_ID||0)+(counts.TOKOPEDIA||0))}</b></button>
    <button className={channel==='TIKTOK_ID'?'selected':''} onClick={()=>selectChannel('TIKTOK_ID')}>TikTok <b>{num(counts.TIKTOK_ID)}</b></button>
    <button className={channel==='TOKOPEDIA'?'selected':''} onClick={()=>selectChannel('TOKOPEDIA')}>Tokopedia <b>{num(counts.TOKOPEDIA)}</b></button>
   </div>
   <div className="mp-filters mp-sh-filters">
    <label>Bulan<select aria-label="Bulan Pesanan" value={month} onChange={e=>{setMonth(Number(e.target.value));setPage(1)}}>{monthNames.map((m,i)=><option key={m} value={i+1}>{m}</option>)}</select></label>
    <label>Tahun<select aria-label="Tahun Pesanan" value={year} onChange={e=>{setYear(Number(e.target.value));setPage(1)}}>{years.map(y=><option key={y} value={y}>{y}</option>)}</select></label>
    <label>Status Pesanan<select aria-label="Status Pesanan" value={status} onChange={e=>{setStatus(e.target.value);setPage(1)}}><option value="">Semua Status</option>{(data?.statuses||[]).map(s=><option key={s.source_status} value={s.source_status}>{s.label||s.source_status} ({num(s.orders)})</option>)}</select></label>
    <label>Alasan Pembatalan<select aria-label="Alasan Pembatalan" value={reason} onChange={e=>{setReason(e.target.value);setPage(1)}}><option value="">Semua Alasan</option>{(data?.reasons||[]).map(r=><option key={r.reason} value={r.reason}>{r.reason} ({num(r.orders)})</option>)}</select></label>
    <form onSubmit={e=>{e.preventDefault();setSearch(draft.trim());setPage(1)}}><label>Cari Pesanan / SKU / Resi<input value={draft} onChange={e=>setDraft(e.target.value)} placeholder="Order ID, SKU, resi"/></label><button type="submit" className="mp-btn mp-primary">Cari</button></form>
    <button className="mp-btn mp-outline" type="button" onClick={()=>{setStatus('');setReason('');setSearch('');setDraft('');setPage(1)}}>Reset</button>
   </div>
   <div className="mp-merged-total"><strong>{num(total)} pesanan</strong><span> · {channel==='ALL'?'Semua Channel':channelName(channel)} · {monthNames[month-1]} {year}</span></div>
   {loading?<div className="mp-loading">Memuat data pesanan...</div>:error?<div className="mp-alert error">{error}</div>:!data?.rows?.length?<div className="mp-empty">Belum ada pesanan sesuai filter. Silakan gunakan Smart Import jika data belum tersedia.</div>:
    <div className="mp-scroll"><table className="mp-table mp-merged-table">
     <thead><tr><th>Tanggal Pesanan</th><th>Marketplace</th><th>No. Pesanan</th><th>Status</th><th>No. Resi</th><th>SKU</th><th>Qty</th><th>Retur</th><th>Subtotal Setelah Diskon</th><th>Total Pembayaran</th><th>Detail</th></tr></thead>
     <tbody>{data.rows.map(o=><tr key={o.channel_code+o.order_no}>
      <td>{date(o.source_order_created_at)}</td>
      <td><span className={'mp-market-label '+(o.channel_code==='TOKOPEDIA'?'tokopedia':'')}>{channelName(o.channel_code)}</span></td>
      <td className="mp-order">{o.order_no}</td>
      <td><div className="mp-compact-status"><span className={'mp-status-pill '+(String(o.source_status).toLowerCase().includes('batal')?'is-cancel':String(o.source_status).toLowerCase().includes('selesai')?'is-complete':'')}>{o.source_status}</span>{o.has_return_refund?<span className="mp-refund-tag">Return / Refund</span>:null}</div>{o.cancellation_reason?<small className="mp-case">{o.cancellation_reason}</small>:null}</td>
      <td className="mp-resi">{o.tracking_id||'—'}</td><td className="mp-num">{num(o.lines)}</td><td className="mp-num">{num(o.qty)}</td><td className="mp-num">{num(o.returned)}</td>
      <td className="mp-amount">{rupiah(o.items_subtotal_after_discount)}</td><td className="mp-amount">{rupiah(o.buyer_total_paid)}</td>
      <td><button className="mp-btn mp-outline mp-sm" type="button" onClick={()=>setSelected({channel_code:o.channel_code,order_no:o.order_no})}>Lihat</button></td>
     </tr>)}</tbody>
    </table></div>}
   <div className="mp-pagination"><span>Halaman {page} dari {pages}</span><div>
    <button className="mp-btn mp-outline" disabled={loading||page<=1} onClick={()=>setPage(x=>x-1)}>Sebelumnya</button>
    <button className="mp-btn mp-outline" disabled={loading||page>=pages} onClick={()=>setPage(x=>x+1)}>Berikutnya</button>
   </div></div>
   <p className="mp-help">Unit Retur hanya menghitung SKU berjenis Return/Refund. Pengajuan Return/Refund tetap dapat berstatus Selesai.</p>
  </section>
  {selected?<Detail record={selected} onClose={()=>setSelected(null)}/>:null}
 </div>;
}
