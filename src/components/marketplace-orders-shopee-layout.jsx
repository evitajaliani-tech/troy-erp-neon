'use client';
import {OrderHeader,OrdersFooter} from './orders-ui.jsx';
import {Fragment,useEffect,useState} from 'react';

const number=value=>Number(value||0).toLocaleString('id-ID');
const rupiah=value=>value==null?'—':'Rp'+Number(value).toLocaleString('id-ID',{maximumFractionDigits:0});
const formatDate=value=>value?new Date(value).toLocaleString('id-ID',{timeZone:'Asia/Jakarta',day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}):'—';
const channelName=c=>c==='TIKTOK_ID'?'TikTok':'Tokopedia';
const monthNames=['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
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
function StatusIndicator({status,hasRefund,returned,pending,review,rejected,qty}){
 const lower=String(status||'').toLowerCase();
 const state=lower.includes('batal')?'red':lower.includes('selesai')?'green':lower.includes('refund')?'orange':'slate';
 return <div className="mp-compact-status">
  <span className={'sh-status sh-status-'+state}>{status||'—'}</span>
  {returned>0&&<span className="sh-status sh-status-orange">{returned>=qty?'Retur Full':'Retur Sebagian'}</span>}
  {pending>0&&<span className="sh-status sh-status-orange">Pengembalian Dalam Proses</span>}
  {review>0&&<span className="sh-status sh-status-slate">Status pengajuan belum jelas</span>}
  {rejected&&<span className="sh-status sh-status-red">Pengajuan Gagal</span>}
  {hasRefund&&!returned&&!pending&&!review&&!rejected&&<span className="sh-status sh-status-slate">Return / Refund</span>}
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
 return <div className="combined-detail" role="region" aria-label="Detail pesanan">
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
      <td>{item.seller_sku||'—'}</td><td>{item.product_name||'—'}</td><td className="sh-center">{item.variation_raw||'—'}</td>
      <td>{item.source_cancellation_return_type||'—'}</td>
      <td className="mp-num">{number(item.quantity)}</td><td className="mp-num">{number(item.returned_quantity)}</td>
      <td className="mp-amount">{rupiah(item.sku_unit_original_price)}</td>
      <td className="mp-amount">{rupiah(item.sku_subtotal_before_discount)}</td>
      <td className="mp-amount">{rupiah(item.sku_seller_discount)}</td>
      <td className="mp-amount">{rupiah(item.sku_platform_discount)}</td>
      <td className="mp-amount">{rupiah(item.sku_subtotal_after_discount)}</td>
     </tr>)}</tbody>
    </table></div>
    {(data.returns||[]).length>0&&<><h3>Riwayat Pengajuan Return / Refund</h3><div className="mp-scroll"><table className="mp-table"><thead><tr><th>ID Pengajuan</th><th>Seller SKU</th><th>Jenis</th><th>Status Pengajuan</th><th>Sub Status</th><th>Qty Diajukan</th><th>Waktu Pengajuan</th><th>Alasan</th><th>Resi Kembali</th><th>Waktu Refund</th><th>Sengketa</th><th>Banding</th><th>Kompensasi</th></tr></thead><tbody>{data.returns.map(r=><tr key={r.return_order_id+'-'+r.sku_id}><td>{r.return_order_id}</td><td>{r.seller_sku||'—'}</td><td>{r.return_type||'—'}</td><td>{({'Completed':'Disetujui','Refund rejected':'Ditolak / Dibatalkan','In Process':'Dalam Proses','To Process':'Dalam Proses'})[r.return_status]||r.return_status||'Belum jelas'}</td><td>{r.return_substatus||'—'}</td><td className="sh-center">{number(r.return_quantity)}</td><td>{r.requested_at||'—'}</td><td>{r.return_reason||'—'}</td><td>{r.return_tracking_id||'—'}</td><td>{r.refund_at||'—'}</td><td>{r.dispute_status||'—'}</td><td>{r.appeal_status||'—'}</td><td>{r.compensation_status||'—'}{r.compensation_amount!=null?' · '+rupiah(r.compensation_amount):''}</td></tr>)}</tbody></table></div></>}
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
  setLoading(true);setError('');setSelected(null);
  const query=new URLSearchParams({channel,monthNumber:String(month),year:String(year),status,reason,search,page:String(page),compact:'1'});
  fetch('/api/marketplace/combined-polished?'+query,{cache:'no-store',signal:controller.signal})
   .then(async r=>{const body=await r.json();if(!r.ok)throw Error(body.error||'Gagal memuat pesanan.');return body})
   .then(body=>{if(alive)setData(body)})
   .catch(e=>{if(alive&&e.name!=='AbortError'){setError(e.message);setData(null)}})
   .finally(()=>{if(alive)setLoading(false)});
  return()=>{alive=false;controller.abort()};
 },[channel,month,year,status,reason,search,page,version]);
 const channelCounts=data?.channelCounts||{TIKTOK_ID:0,TOKOPEDIA:0};
 const channelTotal=code=>loading||!data?'—':number(code?channelCounts[code]:Number(channelCounts.TIKTOK_ID||0)+Number(channelCounts.TOKOPEDIA||0));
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
 return <div className="sh-orders-layout combined-orders">
  <OrderHeader month={month} year={year} channel={channel} reason={reason} revision={version} loading={loading} onReload={reload} periodControls={
      <div className="sh-month-filter" aria-label="Periode pesanan">
     <label htmlFor="mp-month">Bulan</label>
     <select id="mp-month" aria-label="Bulan Pesanan" value={month} onChange={e=>{setMonth(Number(e.target.value));setPage(1)}}>
      {monthNames.map((name,index)=><option key={name} value={index+1}>{name}</option>)}
     </select>
     <label htmlFor="mp-year">Tahun</label>
     <select id="mp-year" aria-label="Tahun Pesanan" value={year} onChange={e=>{setYear(Number(e.target.value));setPage(1)}}>
      {yearList.map(y=><option key={y} value={y}>{y}</option>)}
     </select>
    </div>
    }/>

  <section className="sh-orders-panel">
   <div className="sh-panel-top">
    <div className="mp-list-intro">
     <h2>Daftar Pesanan TikTok Tokopedia</h2>
     <p>Data master pesanan dipisahkan berdasarkan marketplace. Total pembayaran tersedia pada detail.</p>
    </div>
   </div>
   <div className="sh-controls">
    <form className="sh-search-form" onSubmit={e=>{e.preventDefault();setSearch(draft.trim());setPage(1)}}>
     <input type="search" aria-label="Cari nomor pesanan atau resi" value={draft} onChange={e=>setDraft(e.target.value)} placeholder="Cari nomor pesanan, SKU atau resi..."/>
     <button className="sh-button sh-primary" type="submit">Cari</button>
    </form>
    <label className="sh-status-filter"><span>Status</span>
     <select aria-label="Status Pesanan" value={status} onChange={e=>{setStatus(e.target.value);setPage(1)}}>
      <option value="">Semua status</option>
      {(data?.statuses||[]).map(s=><option key={s.source_status} value={s.source_status}>{s.label||s.source_status} ({number(s.orders)})</option>)}
     </select>
    </label>
    <label className="sh-status-filter sh-cancellation-filter"><span>Alasan Pembatalan</span>
     <select aria-label="Alasan Pembatalan" value={reason} onChange={e=>{setReason(e.target.value);setPage(1)}}>
      <option value="">Semua Alasan Pembatalan</option>
      {(data?.reasons||[]).map(r=><option key={r.reason} value={r.reason}>{r.reason} ({number(r.orders)})</option>)}
     </select>
    </label>
    {(status||reason||search||draft)&&<button className="sh-button sh-minimal" type="button" onClick={()=>{setStatus('');setReason('');setSearch('');setDraft('');setPage(1)}}>Reset Filter</button>}
   </div>

   <div className="order-channels" role="group" aria-label="Filter marketplace">
    <button type="button" aria-pressed={channel==='ALL'} className={channel==='ALL'?'selected':''} onClick={()=>applyChannel('ALL')}>
     <span>Semua</span><b>{channelTotal()}</b>
    </button>
    <button type="button" aria-pressed={channel==='TIKTOK_ID'} className={channel==='TIKTOK_ID'?'selected':''} onClick={()=>applyChannel('TIKTOK_ID')}>
     <span>TikTok</span><b>{channelTotal('TIKTOK_ID')}</b>
    </button>
    <button type="button" aria-pressed={channel==='TOKOPEDIA'} className={channel==='TOKOPEDIA'?'selected':''} onClick={()=>applyChannel('TOKOPEDIA')}>
     <span>Tokopedia</span><b>{channelTotal('TOKOPEDIA')}</b>
    </button>
    <span className="order-channel-caption">{loading||!data?'—':number(results)} pesanan · {monthNames[month-1]} {year}</span>
   </div>

   {error&&<div className="sh-alert warning" role="alert"><b>Data belum dapat ditampilkan.</b> {error}</div>}
   <div className="sh-table-scroll combined-scroll">
    <table className="sh-data-table combined-table" role="table">
     <thead><tr>
      <th>Tanggal Pesanan</th><th>Marketplace</th><th>No. Pesanan</th><th>Status</th><th>No. Resi</th>
      <th className="sh-center">SKU</th><th className="sh-center">Qty</th><th className="sh-center">Retur</th>
      <th className="sh-number">Subtotal Setelah Diskon</th><th className="sh-number">Total Pembayaran</th><th className="sh-center">Detail</th>
     </tr></thead>
     <tbody>{loading||!data?.rows?.length?
      <tr><td colSpan={11} className="sh-empty-cell"><strong className="sh-empty-title">
       {loading?'Memuat daftar pesanan...':error?'Data belum tersedia':'Tidak ada pesanan pada filter ini.'}
      </strong></td></tr>:
      data.rows.map(o=>{
       const open=selected?.order_no===o.order_no&&selected?.channel_code===o.channel_code;
       return <Fragment key={o.channel_code+o.order_no}>
        <tr className={open?'sh-row-active':''}>
         <td className="sh-no-wrap" data-label="Tanggal Pesanan">{formatDate(o.source_order_created_at)}</td>
         <td data-label="Marketplace"><span className={'mp-market-label '+(o.channel_code==='TOKOPEDIA'?'tokopedia':'')}>{channelName(o.channel_code)}</span></td>
         <td className="sh-order-id" data-label="No. Pesanan">{o.order_no}</td>
         <td className="combined-status" data-label="Status"><StatusIndicator status={o.source_status} hasRefund={o.has_return_refund} returned={o.returned} pending={o.pending_units} review={o.review_units} rejected={o.has_rejected} qty={o.qty}/>{o.cancellation_reason&&<small>{o.cancellation_reason}</small>}</td>
         <td className="sh-no-wrap" data-label="No. Resi">{o.tracking_id||'—'}</td>
         <td className="sh-center" data-label="SKU">{number(o.lines)}</td>
         <td className="sh-center" data-label="Qty">{number(o.qty)}</td>
         <td className="sh-center" data-label="Retur">{number(o.returned)}</td>
         <td className="sh-number" data-label="Subtotal Setelah Diskon">{rupiah(o.items_subtotal_after_discount)}</td>
         <td className="sh-number" data-label="Total Pembayaran">{rupiah(o.buyer_total_paid)}</td>
         <td className="sh-center" data-label="Detail"><button type="button" className="sh-details-button" aria-expanded={open}
          onClick={()=>setSelected(open?null:{channel_code:o.channel_code,order_no:o.order_no})}>{open?'Tutup':'Lihat'}</button></td>
        </tr>
        {open&&<tr className="sh-detail-row"><td colSpan={11}><OrderDetail order={selected} onClose={()=>setSelected(null)}/></td></tr>}
       </Fragment>;
      })}
     </tbody>
    </table>
   </div>
   <OrdersFooter loading={loading} ready={Boolean(data)&&!error} page={page} pages={pages} total={results} setPage={setPage}/>
   <p className="mp-help">Unit Retur mengikuti status pengajuan dari Master Return/Refund untuk SKU yang cocok. Pengajuan dalam proses tidak dihitung sebagai retur berhasil. Status asli marketplace tetap ditampilkan.</p>
  </section>
 </div>;
}
