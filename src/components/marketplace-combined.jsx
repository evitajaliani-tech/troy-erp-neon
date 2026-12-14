'use client';
import {useEffect,useState} from 'react';
import MarketUpload from './market-upload.jsx';

const fmt=x=>Number(x||0).toLocaleString('id-ID');
const rupiah=x=>x==null?'—':'Rp'+Number(x).toLocaleString('id-ID',{maximumFractionDigits:0});
const date=x=>x?new Date(x).toLocaleString('id-ID',{timeZone:'Asia/Jakarta',day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}):'—';
const channelTitle=x=>x==='TIKTOK_ID'?'TikTok':'Tokopedia';
const monthNames=['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
function nowJakarta(){
 const p=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit'}).formatToParts(new Date());
 return {year:Number(p.find(x=>x.type==='year').value),month:Number(p.find(x=>x.type==='month').value)};
}
function Status({text}){
 const lower=String(text||'').toLowerCase();
 const variant=lower.includes('batal')||lower.includes('cancel')?'is-cancel':lower.includes('selesai')||lower.includes('completed')?'is-complete':'';
 return <span className={'mp-status-pill '+variant}>{text||'—'}</span>;
}
export default function CombinedMarketOrders(){
 const [channel,setChannel]=useState('ALL');
 const [year,setYear]=useState(()=>nowJakarta().year);
 const [month,setMonth]=useState(()=>nowJakarta().month);
 const [status,setStatus]=useState('');
 const [reason,setReason]=useState('');
 const [searchInput,setSearchInput]=useState('');
 const [search,setSearch]=useState('');
 const [page,setPage]=useState(1);
 const [refresh,setRefresh]=useState(0);
 const [data,setData]=useState(null);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState('');
 const [selected,setSelected]=useState(null);
 const [detail,setDetail]=useState(null);
 const [detailLoading,setDetailLoading]=useState(false);
 useEffect(()=>{
  const c=new URLSearchParams(window.location.search).get('channel');
  if(c==='TIKTOK_ID'||c==='TOKOPEDIA')setChannel(c);
 },[]);
 useEffect(()=>{
  let active=true;const ctrl=new AbortController();
  setLoading(true);setError('');
  const query=new URLSearchParams({channel,year:String(year),monthNumber:String(month),status,reason,search,page:String(page)});
  fetch('/api/marketplace/combined?'+query,{cache:'no-store',signal:ctrl.signal})
   .then(async r=>{const j=await r.json();if(!r.ok)throw Error(j.error||'Gagal memuat data pesanan.');return j})
   .then(j=>{if(active)setData(j)})
   .catch(e=>{if(active&&e.name!=='AbortError')setError(e.message)})
   .finally(()=>{if(active)setLoading(false)});
  return()=>{active=false;ctrl.abort()};
 },[channel,year,month,status,reason,search,page,refresh]);
 useEffect(()=>{
  if(!selected)return;
  let active=true;const ctrl=new AbortController();
  setDetail(null);setDetailLoading(true);
  const q=new URLSearchParams({channel:selected.channel_code,orderNo:selected.order_no});
  fetch('/api/marketplace/orders?'+q,{cache:'no-store',signal:ctrl.signal})
   .then(async r=>{const j=await r.json();if(!r.ok)throw Error(j.error||'Detail gagal dimuat.');return j})
   .then(j=>{if(active)setDetail(j)})
   .catch(e=>{if(active&&e.name!=='AbortError')setDetail({error:e.message})})
   .finally(()=>{if(active)setDetailLoading(false)});
  return()=>{active=false;ctrl.abort()};
 },[selected,refresh]);
 function setMarket(next){
  setChannel(next);setStatus('');setReason('');setPage(1);
  const url=new URL(window.location.href);
  if(next==='ALL')url.searchParams.delete('channel');else url.searchParams.set('channel',next);
  window.history.replaceState(null,'',url.pathname+url.search);
 }
 const counts=data?.channelCounts||{};
 const total=Number(data?.total||0);
 const metrics=data?.summary||{};
 const lastPage=Math.max(1,Math.ceil(total/15));
 const amount=detail?.amounts||null;
 const years=Array.from({length:Math.max(4,year-2025+2)},(_,i)=>2025+i);
 return <div className="mp-layout mp-merged">
  <div className="mp-header">
   <div><div className="mp-eyebrow">SALES / MARKETPLACE ORDERS</div><h1>TikTok & Tokopedia</h1><p>Master pesanan Seller Center TikTok Shop by Tokopedia. Data terpisah per channel dengan tampilan seragam Shopee ID.</p></div>
   <span className="mp-chip">TikTok & Tokopedia</span>
  </div>
  <div className="mp-sh-overview" aria-label="Ringkasan pesanan">
   {[
    ['Jumlah Pesanan',metrics.orders,'Nomor pesanan unik'],
    ['Status Selesai',metrics.completed,'Pesanan dengan status Selesai'],
    ['Pesanan Batal',metrics.cancelled,'Pesanan berstatus Dibatalkan'],
    ['Total Unit Pesanan',metrics.units,'Jumlah kuantitas SKU'],
    ['Unit Retur',metrics.return_units,'Kuantitas retur sesuai master']
   ].map(([label,value,description])=><div className="mp-sh-metric" key={label}><span>{label}</span><strong>{fmt(value)}</strong><small>{description}</small></div>)}
  </div>
  <MarketUpload onSaved={()=>{setPage(1);setRefresh(x=>x+1)}}/>
  <section className="mp-card">
   <div className="mp-section-heading"><div><strong>Daftar Pesanan</strong><p>Filter pesanan berdasarkan channel, bulan, tahun, status, dan alasan pembatalan.</p></div></div>
   <div className="mp-merged-tabs" role="group" aria-label="Filter Channel">
    <button type="button" className={channel==='ALL'?'selected':''} onClick={()=>setMarket('ALL')}>Semua <b>{fmt((counts.TIKTOK_ID||0)+(counts.TOKOPEDIA||0))}</b></button>
    <button type="button" className={channel==='TIKTOK_ID'?'selected':''} onClick={()=>setMarket('TIKTOK_ID')}>TikTok <b>{fmt(counts.TIKTOK_ID)}</b></button>
    <button type="button" className={channel==='TOKOPEDIA'?'selected':''} onClick={()=>setMarket('TOKOPEDIA')}>Tokopedia <b>{fmt(counts.TOKOPEDIA)}</b></button>
   </div>
   <div className="mp-filters mp-sh-filters">
    <label>Bulan
     <select aria-label="Bulan Pesanan" value={month} onChange={e=>{setMonth(Number(e.target.value));setPage(1)}}>{monthNames.map((n,i)=><option key={n} value={i+1}>{n}</option>)}</select>
    </label>
    <label>Tahun
     <select aria-label="Tahun Pesanan" value={year} onChange={e=>{setYear(Number(e.target.value));setPage(1)}}>{years.map(y=><option value={y} key={y}>{y}</option>)}</select>
    </label>
    <label>Status Pesanan
     <select aria-label="Status Pesanan" value={status} onChange={e=>{setStatus(e.target.value);setPage(1)}}><option value="">Semua Status</option>{(data?.statuses||[]).map(s=><option key={s.source_status} value={s.source_status}>{s.source_status} ({fmt(s.orders)})</option>)}</select>
    </label>
    <label>Alasan Pembatalan
     <select aria-label="Alasan Pembatalan" value={reason} onChange={e=>{setReason(e.target.value);setPage(1)}}><option value="">Semua Alasan</option>{(data?.reasons||[]).map(r=><option key={r.reason} value={r.reason}>{r.reason} ({fmt(r.orders)})</option>)}</select>
    </label>
    <form onSubmit={e=>{e.preventDefault();setSearch(searchInput.trim());setPage(1)}}>
     <label>Cari Pesanan / SKU / Resi<input value={searchInput} onChange={e=>setSearchInput(e.target.value)} placeholder="Nomor pesanan, SKU, produk, resi"/></label>
     <button type="submit" className="mp-btn mp-primary">Cari</button>
    </form>
    <button type="button" className="mp-btn mp-outline" onClick={()=>{setStatus('');setReason('');setSearch('');setSearchInput('');setPage(1)}}>Reset</button>
   </div>
   <div className="mp-merged-total"><strong>{fmt(total)} pesanan</strong><span> · {channel==='ALL'?'Semua Channel':channelTitle(channel)} · {monthNames[month-1]} {year}</span></div>
   {loading?<div className="mp-loading">Memuat pesanan...</div>:error?<div className="mp-alert error" role="alert">{error}</div>:!data?.rows?.length?<div className="mp-empty">Belum ada pesanan yang cocok. Periksa filter atau upload master pesanan pada Smart Import di atas.</div>:
    <div className="mp-scroll"><table className="mp-table mp-merged-table">
     <thead><tr><th>Tanggal Pesanan</th><th>Channel</th><th>No. Pesanan</th><th>Status</th><th>No. Resi</th><th>Baris</th><th>Qty</th><th>Retur*</th><th>Subtotal Setelah Diskon</th><th>Total Pembayaran</th><th>Detail</th></tr></thead>
     <tbody>{data.rows.map(row=><tr key={row.channel_code+row.order_no}>
      <td>{date(row.source_order_created_at)}</td>
      <td><span className={'mp-market-label '+(row.channel_code==='TOKOPEDIA'?'tokopedia':'')}>{channelTitle(row.channel_code)}</span></td>
      <td className="mp-order">{row.order_no}</td>
      <td><Status text={row.source_status}/>{row.cancellation_reason&&<small className="mp-case" title={row.cancellation_reason}>{row.cancellation_reason}</small>}</td>
      <td className="mp-resi">{row.tracking_id||'—'}</td>
      <td className="mp-num">{fmt(row.lines)}</td><td className="mp-num">{fmt(row.qty)}</td><td className="mp-num">{fmt(row.returned)}</td>
      <td className="mp-amount">{rupiah(row.items_subtotal_after_discount)}</td>
      <td className="mp-amount">{rupiah(row.buyer_total_paid)}</td>
      <td><button className="mp-btn mp-outline mp-sm" type="button" onClick={()=>setSelected({channel_code:row.channel_code,order_no:row.order_no})}>Lihat</button></td>
     </tr>)}</tbody>
    </table></div>}
   <div className="mp-pagination"><span>Halaman {page} dari {lastPage}</span><div>
     <button className="mp-btn mp-outline" disabled={loading||page<=1} onClick={()=>setPage(n=>Math.max(1,n-1))}>Sebelumnya</button>
     <button className="mp-btn mp-outline" disabled={loading||page>=lastPage} onClick={()=>setPage(n=>n+1)}>Berikutnya</button>
   </div></div>
   <p className="mp-help">* Qty retur berasal dari kolom sumber “Sku Quantity of return”, yang dapat mencakup pesanan batal. Belum tentu barang kembali secara fisik. Dana penjual memakai Master Penghasilan terpisah.</p>
  </section>
  {selected&&<div className="mp-modal-backdrop" role="presentation" onClick={()=>setSelected(null)}><div className="mp-modal" role="dialog" aria-modal="true" aria-label="Detail Pesanan" onClick={e=>e.stopPropagation()}>
    <div className="mp-modal-top"><div><strong>Detail Pesanan {selected.order_no}</strong><small>{channelTitle(selected.channel_code)}</small></div><button type="button" className="mp-btn mp-outline" onClick={()=>setSelected(null)}>Tutup</button></div>
    {detailLoading?<div className="mp-loading">Memuat detail...</div>:detail?.error?<div className="mp-alert error">{detail.error}</div>:detail&&<>
     <div className="mp-detail-grid">
      <div><small>Channel</small><strong>{channelTitle(detail.order.channel_code)}</strong></div>
      <div><small>Status</small><strong>{detail.order.source_status}</strong></div>
      <div><small>Waktu Pesanan</small><strong>{date(detail.order.source_order_created_at)}</strong></div>
      <div><small>Total Pembayaran</small><strong>{rupiah(amount?.buyer_total_paid)}</strong></div>
     </div>
     {detail.order.cancellation_reason&&<div className="mp-detail-cancel-reason"><strong>Alasan Pembatalan</strong><span>{detail.order.cancellation_reason}</span></div>}
     <h3>Produk dalam Pesanan</h3>
     <div className="mp-scroll"><table className="mp-table mp-merged-items"><thead><tr><th>Seller SKU</th><th>Nama Produk</th><th>Variasi</th><th>Qty</th><th>Retur*</th><th>Harga Awal</th><th>Subtotal Sebelum Diskon</th><th>Diskon Penjual</th><th>Diskon Platform</th><th>Subtotal Setelah Diskon</th></tr></thead>
      <tbody>{detail.items.map(i=><tr key={i.line_index}><td>{i.seller_sku||'—'}</td><td>{i.product_name}</td><td>{i.variation_raw||'—'}</td><td className="mp-num">{fmt(i.quantity)}</td><td className="mp-num">{fmt(i.returned_quantity)}</td><td className="mp-amount">{rupiah(i.sku_unit_original_price)}</td><td className="mp-amount">{rupiah(i.sku_subtotal_before_discount)}</td><td className="mp-amount">{rupiah(i.sku_seller_discount)}</td><td className="mp-amount">{rupiah(i.sku_platform_discount)}</td><td className="mp-amount">{rupiah(i.sku_subtotal_after_discount)}</td></tr>)}</tbody>
     </table></div>
     <h3>Rincian Total Pesanan</h3>
     {amount?<div className="mp-breakdown">{[
      ['Subtotal sebelum diskon',amount.items_subtotal_before_discount],
      ['Diskon produk penjual',amount.seller_product_discount,true],
      ['Diskon produk platform',amount.platform_product_discount,true],
      ['Subtotal produk setelah diskon',amount.items_subtotal_after_discount],
      ['Ongkir sebelum diskon',amount.original_shipping_fee],
      ['Diskon ongkir penjual',amount.shipping_seller_discount,true],
      ['Diskon ongkir platform',amount.shipping_platform_discount,true],
      ['Ongkir setelah diskon',amount.shipping_after_discount],
      ['Biaya penanganan',amount.buyer_handling_fee],
      ['Biaya layanan aplikasi',amount.buyer_service_fee],
      ['Asuransi pengiriman',amount.buyer_shipping_insurance],
      ['Asuransi produk',amount.buyer_item_insurance],
      ['Total pembayaran pembeli',amount.buyer_total_paid]
     ].map(([label,value,subtract])=><div key={label} className={label==='Total pembayaran pembeli'?'mp-total':''}><span>{label}</span><strong>{subtract&&value!=null?'−':''}{rupiah(subtract?Math.abs(Number(value)):value)}</strong></div>)}</div>:<p>Rincian pembayaran belum tersedia.</p>}
     {detail.packages?.length>0&&<><h3>Pengiriman</h3><div className="mp-breakdown">{detail.packages.map(pkg=><div key={pkg.package_key}><span>{pkg.shipping_provider_name||'Ekspedisi'} – {pkg.delivery_option||'Pengiriman'}</span><strong>{pkg.tracking_id||'—'}</strong></div>)}</div></>}
     {detail.history?.length>0&&<><h3>Riwayat Status</h3><div className="mp-breakdown">{detail.history.map((h,i)=><div key={i}><span>{h.old_status||'—'} → {h.new_status}</span><small>{date(h.recorded_at)}</small></div>)}</div></>}
     <p className="mp-help">Rincian berdasarkan master pesanan. Penghasilan bersih akan menggunakan master lain.</p>
    </>}
   </div></div>}
 </div>;
}