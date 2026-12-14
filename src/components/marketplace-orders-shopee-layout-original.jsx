'use client';
import {useEffect,useState} from 'react';
import MarketUpload from './market-upload.jsx';

const number=value=>Number(value||0).toLocaleString('id-ID');
const rupiah=value=>value==null?'—':'Rp'+Number(value).toLocaleString('id-ID',{maximumFractionDigits:0});
const formatDate=value=>value?new Date(value).toLocaleString('id-ID',{timeZone:'Asia/Jakarta',day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}):'—';
const channelName=c=>c==='TIKTOK_ID'?'TikTok':'Tokopedia';
const monthNames=['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
const indicators=[
 ['orders','Jumlah Pesanan','Nomor pesanan unik'],
 ['completed','Status Selesai','Unit sesuai aturan Selesai'],
 ['cancelled','Pesanan Batal','Unit pembatalan'],
 ['units','Total Unit Pesanan','Kuantitas bruto semua status'],
 ['return_units','Unit Retur / Refund','Kuantitas jenis Return/Refund']
];
const paymentItems=[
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

function currentPeriod(){
 const tokens=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Jakarta',month:'2-digit',year:'numeric'}).formatToParts(new Date());
 return {
  year:Number(tokens.find(t=>t.type==='year').value),
  month:Number(tokens.find(t=>t.type==='month').value)
 };
}
function StatusIndicator({status,hasRefund}){
 const lower=String(status||'').toLowerCase();
 const state=lower.includes('batal')?'is-cancel':lower.includes('selesai')?'is-complete':'';
 return <div className="mp-compact-status">
  <span className={'mp-status-pill '+state}>{status||'—'}</span>
  {hasRefund?<span className="mp-refund-tag">Return / Refund</span>:null}
 </div>;
}
function OrderDetail({order,onClose}){
 const [data,setData]=useState(null),[loading,setLoading]=useState(true),[error,setError]=useState('');
 useEffect(()=>{
  let alive=true;const controller=new AbortController();
  setLoading(true);setError('');setData(null);
  const params=new URLSearchParams({channel:order.channel_code,orderNo:order.order_no});
  fetch('/api/marketplace/orders?'+params,{cache:'no-store',signal:controller.signal})
   .then(async r=>{const payload=await r.json();if(!r.ok)throw Error(payload.error||'Detail pesanan gagal dimuat.');return payload})
   .then(payload=>{if(alive)setData(payload)})
   .catch(e=>{if(alive&&e.name!=='AbortError')setError(e.message)})
   .finally(()=>{if(alive)setLoading(false)});
  return()=>{alive=false;controller.abort()};
 },[order]);
 const amount=data?.amounts;
 return <div className="mp-modal-backdrop" role="presentation" onClick={onClose}>
  <div className="mp-modal" role="dialog" aria-modal="true" aria-label="Detail pesanan" onClick={e=>e.stopPropagation()}>
   <div className="mp-modal-top">
    <div><strong>Detail Pesanan {order.order_no}</strong><small>{channelName(order.channel_code)}</small></div>
    <button type="button" className="mp-btn mp-outline" onClick={onClose}>Tutup</button>
   </div>
   {loading?<div className="mp-loading">Memuat detail...</div>:error?<div className="mp-alert error">{error}</div>:data?<div>
    <div className="mp-detail-grid">
     <div><small>Marketplace</small><strong>{channelName(order.channel_code)}</strong></div>
     <div><small>Status Pesanan</small><strong>{data.order.source_status||'—'}</strong></div>
     <div><small>Waktu Pesanan</small><strong>{formatDate(data.order.source_order_created_at)}</strong></div>
     <div><small>Total Pembayaran</small><strong>{rupiah(amount?.buyer_total_paid)}</strong></div>
    </div>
    {data.order.cancellation_reason?<div className="mp-detail-cancel-reason"><strong>Alasan Pembatalan</strong><span>{data.order.cancellation_reason}</span></div>:null}
    <h3>Produk dalam Pesanan</h3>
    <div className="mp-scroll"><table className="mp-table mp-merged-items">
     <thead><tr><th>Seller SKU</th><th>Produk</th><th>Variasi</th><th>Jenis Pengajuan</th><th>Qty</th><th>Retur</th><th>Harga Awal</th><th>Subtotal Sebelum Diskon</th><th>Diskon Penjual</th><th>Diskon Platform</th><th>Subtotal Setelah Diskon</th></tr></thead>
     <tbody>{(data.items||[]).map(item=><tr key={item.line_index}>
      <td>{item.seller_sku||'—'}</td><td>{item.product_name||'—'}</td><td>{item.variation_raw||'—'}</td>
      <td>{item.source_cancellation_return_type||'—'}</td>
      <td className="mp-num">{number(item.quantity)}</td><td className="mp-num">{number(item.returned_quantity)}</td>
      <td className="mp-amount">{rupiah(item.sku_unit_original_price)}</td>
      <td className="mp-amount">{rupiah(item.sku_subtotal_before_discount)}</td>
      <td className="mp-amount">{rupiah(item.sku_seller_discount)}</td>
      <td className="mp-amount">{rupiah(item.sku_platform_discount)}</td>
      <td className="mp-amount">{rupiah(item.sku_subtotal_after_discount)}</td>
     </tr>)}</tbody>
    </table></div>
    <h3>Rincian Total Pesanan</h3>
    {amount?<div className="mp-breakdown">
      {paymentItems.map(([label,key,negative])=><div key={key} className={key==='buyer_total_paid'?'mp-total':''}>
       <span>{label}</span><strong>{negative&&amount[key]!=null?'−':''}{rupiah(negative?Math.abs(Number(amount[key])):amount[key])}</strong>
      </div>)}
     </div>:<p>Rincian pembayaran belum tersedia.</p>}
    {(data.packages||[]).length?<div>
      <h3>Pengiriman</h3>
      <div className="mp-breakdown">{data.packages.map(pkg=><div key={pkg.package_key}><span>{pkg.shipping_provider_name||'Ekspedisi'}</span><strong>{pkg.tracking_id||'—'}</strong></div>)}</div>
     </div>:null}
    {(data.history||[]).length?<div><h3>Riwayat Status</h3><div className="mp-breakdown">{data.history.map((entry,index)=><div key={index}><span>{entry.old_status||'—'} → {entry.new_status}</span><small>{formatDate(entry.recorded_at)}</small></div>)}</div></div>:null}
    <p className="mp-help">Dana penghasilan dihitung menggunakan Master Penghasilan terpisah.</p>
   </div>:null}
  </div>
 </div>;
}

export default function TikTokTokopediaPage(){
 const [channel,setChannel]=useState('ALL');
 const [month,setMonth]=useState(()=>currentPeriod().month);
 const [year,setYear]=useState(()=>currentPeriod().year);
 const [status,setStatus]=useState('');
 const [reason,setReason]=useState('');
 const [draft,setDraft]=useState('');
 const [search,setSearch]=useState('');
 const [page,setPage]=useState(1);
 const [version,setVersion]=useState(0);
 const [data,setData]=useState(null);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState('');
 const [selected,setSelected]=useState(null);
 useEffect(()=>{
  const chosen=new URLSearchParams(window.location.search).get('channel');
  if(chosen==='TIKTOK_ID'||chosen==='TOKOPEDIA')setChannel(chosen);
 },[]);
 useEffect(()=>{
  let alive=true;const controller=new AbortController();
  setLoading(true);setError('');
  const query=new URLSearchParams({channel,monthNumber:String(month),year:String(year),status,reason,search,page:String(page)});
  fetch('/api/marketplace/combined-polished?'+query,{cache:'no-store',signal:controller.signal})
   .then(async r=>{const body=await r.json();if(!r.ok)throw Error(body.error||'Gagal memuat pesanan.');return body})
   .then(body=>{if(alive)setData(body)})
   .catch(e=>{if(alive&&e.name!=='AbortError')setError(e.message)})
   .finally(()=>{if(alive)setLoading(false)});
  return()=>{alive=false;controller.abort()};
 },[channel,month,year,status,reason,search,page,version]);
 const summary=data?.summary||{};
 const channelCounts=data?.channelCounts||{TIKTOK_ID:0,TOKOPEDIA:0};
 const results=Number(data?.total||0);
 const pages=Math.max(1,Math.ceil(results/15));
 const yearList=Array.from({length:Math.max(5,year-2025+2)},(_,index)=>2025+index);
 function reload(){setVersion(x=>x+1)}
 function applyChannel(next){
  setChannel(next);setStatus('');setReason('');setPage(1);
  const url=new URL(window.location.href);
  if(next==='ALL')url.searchParams.delete('channel');else url.searchParams.set('channel',next);
  window.history.replaceState(null,'',url.pathname+url.search);
 }
 return <div className="mp-layout mp-merged mp-closer-shopee mp-shopee-exact">
  <header className="mp-header mp-full-header">
   <div>
    <div className="mp-eyebrow">SALES / MARKETPLACE ORDERS / TIKTOK & TOKOPEDIA</div>
    <div className="mp-market-heading"><h1>TikTok & Tokopedia</h1><span className="mp-chip">TikTok & Tokopedia</span></div>
    <p>Master pesanan berdasarkan bulan pesanan dibuat, termasuk harga sebelum dan sesudah diskon.</p>
   </div>
   <button type="button" className="mp-btn mp-outline mp-reload-main" disabled={loading} onClick={reload}>
    <span aria-hidden="true">↻</span>{loading?'Memuat...':'Muat Ulang'}
   </button>
  </header>

  <div className="mp-sh-overview" aria-label="Ringkasan pesanan">
   {indicators.map(([key,label,hint])=><div key={key} className="mp-sh-metric"><span>{label}</span><strong>{number(summary[key])}</strong><small>{hint}</small></div>)}
  </div>

  <div className="mp-import-shell">
   <MarketUpload onSaved={()=>{setPage(1);reload()}}/>
  </div>

  <section className="mp-card mp-orders-list">
   <div className="mp-list-heading">
    <div className="mp-list-intro">
     <h2>Daftar Pesanan TikTok Tokopedia</h2>
     <p>Data master pesanan dipisahkan berdasarkan marketplace. Total pembayaran tersedia pada detail.</p>
    </div>
    <div className="mp-list-period" aria-label="Periode pesanan">
     <label htmlFor="mp-month">Bulan</label>
     <select id="mp-month" aria-label="Bulan Pesanan" value={month} onChange={e=>{setMonth(Number(e.target.value));setPage(1)}}>
      {monthNames.map((name,index)=><option key={name} value={index+1}>{name}</option>)}
     </select>
     <label htmlFor="mp-year">Tahun</label>
     <select id="mp-year" aria-label="Tahun Pesanan" value={year} onChange={e=>{setYear(Number(e.target.value));setPage(1)}}>
      {yearList.map(y=><option key={y} value={y}>{y}</option>)}
     </select>
    </div>
   </div>
   <div className="mp-list-controls">
    <form className="mp-find-form" onSubmit={e=>{e.preventDefault();setSearch(draft.trim());setPage(1)}}>
     <input aria-label="Cari nomor pesanan atau resi" value={draft} onChange={e=>setDraft(e.target.value)} placeholder="Cari nomor pesanan, SKU atau resi..."/>
     <button className="mp-btn mp-primary" type="submit">Cari</button>
    </form>
    <label className="mp-inline-field"><span>Status</span>
     <select aria-label="Status Pesanan" value={status} onChange={e=>{setStatus(e.target.value);setPage(1)}}>
      <option value="">Semua status</option>
      {(data?.statuses||[]).map(s=><option key={s.source_status} value={s.source_status}>{s.label||s.source_status} ({number(s.orders)})</option>)}
     </select>
    </label>
    <label className="mp-inline-field mp-reason-field"><span>Alasan Pembatalan</span>
     <select aria-label="Alasan Pembatalan" value={reason} onChange={e=>{setReason(e.target.value);setPage(1)}}>
      <option value="">Semua Alasan Pembatalan</option>
      {(data?.reasons||[]).map(r=><option key={r.reason} value={r.reason}>{r.reason} ({number(r.orders)})</option>)}
     </select>
    </label>
    <button className="mp-btn mp-outline mp-reset-filter" type="button" onClick={()=>{setStatus('');setReason('');setSearch('');setDraft('');setPage(1)}}>Reset</button>
   </div>

   <div className="mp-channel-filters" role="group" aria-label="Filter marketplace">
    <button type="button" aria-pressed={channel==='ALL'} className={channel==='ALL'?'selected':''} onClick={()=>applyChannel('ALL')}>
     <span>Semua</span><b>{number((channelCounts.TIKTOK_ID||0)+(channelCounts.TOKOPEDIA||0))}</b>
    </button>
    <button type="button" aria-pressed={channel==='TIKTOK_ID'} className={channel==='TIKTOK_ID'?'selected':''} onClick={()=>applyChannel('TIKTOK_ID')}>
     <span>TikTok</span><b>{number(channelCounts.TIKTOK_ID)}</b>
    </button>
    <button type="button" aria-pressed={channel==='TOKOPEDIA'} className={channel==='TOKOPEDIA'?'selected':''} onClick={()=>applyChannel('TOKOPEDIA')}>
     <span>Tokopedia</span><b>{number(channelCounts.TOKOPEDIA)}</b>
    </button>
    <span className="mp-channel-filter-caption">{number(results)} pesanan · {monthNames[month-1]} {year}</span>
   </div>

   {loading?<div className="mp-loading">Memuat data pesanan...</div>:error?<div className="mp-alert error" role="alert">{error}</div>:
    !data?.rows?.length?<div className="mp-empty">Tidak ada pesanan pada filter ini. Coba pilih periode lain atau gunakan Smart Import.</div>:
    <div className="mp-scroll"><table className="mp-table mp-merged-table">
     <thead><tr><th>Tanggal Pesanan</th><th>Marketplace</th><th>No. Pesanan</th><th>Status</th><th>No. Resi</th><th>SKU</th><th>Qty</th><th>Retur</th><th>Subtotal Setelah Diskon</th><th>Total Pembayaran</th><th>Detail</th></tr></thead>
     <tbody>{data.rows.map(o=><tr key={o.channel_code+o.order_no}>
      <td>{formatDate(o.source_order_created_at)}</td>
      <td><span className={'mp-market-label '+(o.channel_code==='TOKOPEDIA'?'tokopedia':'')}>{channelName(o.channel_code)}</span></td>
      <td className="mp-order">{o.order_no}</td>
      <td><StatusIndicator status={o.source_status} hasRefund={o.has_return_refund}/>{o.cancellation_reason?<small className="mp-case">{o.cancellation_reason}</small>:null}</td>
      <td className="mp-resi">{o.tracking_id||'—'}</td>
      <td className="mp-num">{number(o.lines)}</td>
      <td className="mp-num">{number(o.qty)}</td>
      <td className="mp-num">{number(o.returned)}</td>
      <td className="mp-amount">{rupiah(o.items_subtotal_after_discount)}</td>
      <td className="mp-amount">{rupiah(o.buyer_total_paid)}</td>
      <td><button type="button" className="mp-btn mp-outline mp-sm" onClick={()=>setSelected({channel_code:o.channel_code,order_no:o.order_no})}>Lihat</button></td>
     </tr>)}</tbody>
    </table></div>}
   <div className="mp-pagination">
    <span>Halaman {page} dari {pages}</span>
    <div><button className="mp-btn mp-outline" type="button" disabled={loading||page<=1} onClick={()=>setPage(x=>x-1)}>Sebelumnya</button>
     <button className="mp-btn mp-outline" type="button" disabled={loading||page>=pages} onClick={()=>setPage(x=>x+1)}>Berikutnya</button>
    </div>
   </div>
   <p className="mp-help">Unit Retur hanya menghitung SKU berjenis Return/Refund. Pengajuan tersebut dapat tetap memiliki status pesanan Selesai.</p>
  </section>
  {selected?<OrderDetail order={selected} onClose={()=>setSelected(null)}/>:null}
 </div>;
}
