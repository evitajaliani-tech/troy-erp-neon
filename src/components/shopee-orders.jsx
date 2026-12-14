'use client';
import {useEffect,useRef,useState} from 'react';
import ShopeeUpload from './shopee-upload.jsx';
import ShopeeOrderDetail from './shopee-order-detail.jsx';
const nfmt=v=>Number(v||0).toLocaleString('id-ID');
const rupiah=v=>v==null?'—':new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0}).format(Number(v));
const nowMonth=()=>{
  const x=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit'}).formatToParts(new Date());
  return x.find(a=>a.type==='year').value+'-'+x.find(a=>a.type==='month').value;
};
function Status({value}){
  const s=String(value||'—'),low=s.toLowerCase();
  const color=low.includes('batal')||low.includes('cancel')?'red':low.includes('selesai')||low.includes('completed')?'green':low.includes('return')||low.includes('refund')?'orange':'slate';
  return <span className={'sh-status sh-status-'+color}>{s}</span>;
}
export default function ShopeeOrders(){
  const [month,setMonth]=useState(nowMonth);
  const [status,setStatus]=useState('');
  const [cancellationReason,setCancellationReason]=useState('');
  const [searchInput,setSearchInput]=useState('');
  const [search,setSearch]=useState('');
  const [page,setPage]=useState(1);
  const [refresh,setRefresh]=useState(0);
  const [data,setData]=useState(null);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [expanded,setExpanded]=useState(null);
  const requestRef=useRef(0);
  useEffect(()=>{
    const controller=new AbortController(),requestId=++requestRef.current;
    setLoading(true);setError('');setExpanded(null);
    const qs=new URLSearchParams({month,status,cancellation_reason:cancellationReason,search,page:String(page)});
    fetch('/api/shopee/orders?'+qs.toString(),{signal:controller.signal,cache:'no-store'})
      .then(async r=>{
        const body=await r.json().catch(()=>({error:'Respons server tidak valid'}));
        if(!r.ok)throw Error(body.error||'HTTP '+r.status);
        return body;
      })
      .then(v=>{if(requestRef.current===requestId)setData(v)})
      .catch(e=>{if(e.name!=='AbortError'&&requestRef.current===requestId){setData(null);setError(e.message||'Gagal memuat pesanan')}})
      .finally(()=>{if(requestRef.current===requestId)setLoading(false)});
    return()=>controller.abort();
  },[month,status,cancellationReason,search,page,refresh]);
  function applySearch(event){event.preventDefault();setPage(1);setSearch(searchInput.trim());}
  function reset(){setPage(1);setStatus('');setCancellationReason('');setSearch('');setSearchInput('');}
  function changePeriod(nextMonth){setPage(1);setCancellationReason('');setStatus('');setMonth(nextMonth);}
  const stats=data?.summary;
  const currYear=month.slice(0,4),currMonth=month.slice(5,7);
  const months=Array.from({length:12},(_,i)=>({
    value:String(i+1).padStart(2,'0'),
    label:new Intl.DateTimeFormat('id-ID',{month:'long',timeZone:'Asia/Jakarta'}).format(new Date(Date.UTC(2026,i,1)))
  }));
  const ready=Boolean(data?.configured);
  return <div className="sh-orders-layout">
    <div className="sh-header">
      <div><div className="sh-breadcrumb">SALES / MARKETPLACE ORDERS / SHOPEE ID</div>
        <div className="sh-headerline"><h1>Shopee Indonesia</h1><span className="sh-market-chip">Shopee ID</span></div>
        <p>Master pesanan berdasarkan bulan pesanan dibuat, termasuk harga sebelum dan sesudah diskon.</p>
      </div>
      <button type="button" className="sh-button sh-outline" onClick={()=>setRefresh(v=>v+1)} disabled={loading}>↻ &nbsp;Muat Ulang</button>
    </div>
    <section className="sh-overview">
      <div className="sh-metric"><span>Jumlah Pesanan</span><strong>{ready?nfmt(stats?.orders):'—'}</strong><small>Nomor pesanan unik</small></div>
      <div className="sh-metric"><span>Status Selesai</span><strong>{ready?nfmt(stats?.source_finished):'—'}</strong><small>Berdasarkan status Shopee</small></div>
      <div className="sh-metric"><span>Pesanan Batal</span><strong>{ready?nfmt(stats?.cancelled):'—'}</strong><small>Pesanan dibatalkan</small></div>
      <div className="sh-metric"><span>Total Unit Pesanan</span><strong>{ready?nfmt(stats?.total_units):'—'}</strong><small>Kuantitas bruto semua status</small></div>
      <div className="sh-metric"><span>Unit Retur</span><strong>{ready?nfmt(stats?.returned_units):'—'}</strong><small>Returned quantity</small></div>
    </section>
    <ShopeeUpload available={ready} onImported={()=>{setRefresh(v=>v+1);setPage(1)}}/>
    <section className="sh-orders-panel">
      <div className="sh-panel-top">
        <div><h2>Daftar Pesanan Shopee ID</h2><p>Harga pada tabel adalah jumlah seluruh produk dalam pesanan (harga satuan × Qty). Total Keseluruhan tersedia pada detail.</p></div>
        <div className="sh-month-filter">
          <label htmlFor="sh-month">Bulan</label>
          <select id="sh-month" value={currMonth} onChange={e=>changePeriod(currYear+'-'+e.target.value)}>
            {months.map(x=><option key={x.value} value={x.value}>{x.label}</option>)}
          </select>
          <label htmlFor="sh-year">Tahun</label>
          <select id="sh-year" value={currYear} onChange={e=>changePeriod(e.target.value+'-'+currMonth)}>
            {Array.from({length:8},(_,i)=>2024+i).map(y=><option key={y} value={y}>{y}</option>)}
          </select>
        </div>
      </div>
      <div className="sh-controls">
        <form className="sh-search-form" onSubmit={applySearch}>
          <input type="search" value={searchInput} onChange={e=>setSearchInput(e.target.value)} placeholder="Cari nomor pesanan atau resi..." aria-label="Cari pesanan"/>
          <button type="submit" className="sh-button sh-primary">Cari</button>
        </form>
        <label className="sh-status-filter">Status
          <select value={status} onChange={e=>{setPage(1);setStatus(e.target.value)}}>
            <option value="">Semua status</option>
            {(data?.statuses||[]).map(s=><option key={s} value={s}>{s}</option>)}
          </select>
        </label>
        <label className="sh-status-filter sh-cancellation-filter" htmlFor="sh-cancellation-reason">Alasan Pembatalan
          <select id="sh-cancellation-reason" value={cancellationReason} title={cancellationReason||'Semua Alasan Pembatalan'} onChange={e=>{setPage(1);setCancellationReason(e.target.value)}}>
            <option value="">Semua Alasan Pembatalan</option>
            {(data?.cancellationReasons||[]).map(reason=><option key={reason} value={reason}>{reason}</option>)}
          </select>
        </label>
        {(status||cancellationReason||search)&&<button type="button" className="sh-button sh-minimal" onClick={reset}>Reset Filter</button>}
      </div>
      {error&&<div className="sh-alert warning" role="alert"><b>Data belum dapat ditampilkan.</b> {error}</div>}
      <div className="sh-table-scroll sh-orders-scroll">
        <table className="sh-data-table">
          <thead><tr>
            <th>Tanggal Pesanan</th><th>No. Pesanan</th><th>Status Shopee</th><th>No. Resi</th>
            <th className="sh-center">Baris</th><th className="sh-center">Qty</th><th className="sh-center">Retur</th>
            <th className="sh-number" title="Jumlah seluruh Harga Awal produk dikalikan Qty">Harga Awal</th>
            <th className="sh-number" title="Jumlah seluruh Harga Setelah Diskon produk dikalikan Qty, sebelum voucher tingkat pesanan">Harga Setelah Diskon</th>
            <th className="sh-center">Detail</th>
          </tr></thead>
          <tbody>
            {loading?<tr><td colSpan={10} className="sh-empty-cell"><div className="sh-empty-title">Memuat daftar pesanan...</div></td></tr>:
            (data?.rows?.length?data.rows.flatMap(row=>[
              <tr key={row.order_no} className={expanded===row.order_no?'sh-row-active':''}>
                <td className="sh-no-wrap">{row.ordered_at?row.ordered_at.slice(0,16):'—'}</td>
                <td className="sh-order-id">{row.order_no}</td>
                <td><Status value={row.source_status}/></td>
                <td className="sh-tracking">{row.tracking_no||'—'}</td>
                <td className="sh-center">{nfmt(row.line_count)}</td>
                <td className="sh-center">{nfmt(row.units)}</td>
                <td className="sh-center">{nfmt(row.returned_units)}</td>
                <td className="sh-number">{rupiah(row.initial_total)}</td>
                <td className="sh-number">{rupiah(row.discounted_total)}</td>
                <td className="sh-center">
                  <button type="button" className="sh-details-button" aria-expanded={expanded===row.order_no} onClick={()=>setExpanded(x=>x===row.order_no?null:row.order_no)}>{expanded===row.order_no?'Tutup':'Lihat'}</button>
                </td>
              </tr>,
              ...(expanded===row.order_no?[<tr key={row.order_no+'-detail'} className="sh-detail-row"><td colSpan={10}><ShopeeOrderDetail orderNo={row.order_no}/></td></tr>]:[])
            ]):<tr><td colSpan={10} className="sh-empty-cell">
              <div className="sh-empty-icon">▤</div>
              <strong className="sh-empty-title">{error?'Belum dapat membaca Neon':search||status||cancellationReason?'Tidak ada pesanan sesuai filter':'Belum ada pesanan pada bulan ini'}</strong>
              <p>{error?'Periksa koneksi database dan muat ulang.':search||status||cancellationReason?'Coba ubah kata kunci, status, atau alasan pembatalan.':'Gunakan panel Upload Master Excel di atas untuk mengisi data Shopee ID.'}</p>
            </td></tr>)}
          </tbody>
        </table>
      </div>
      <div className="sh-table-footer">
        <div>{ready?'Menampilkan '+(data.total?((page-1)*15+1):0)+'–'+Math.min(page*15,data.total||0)+' dari '+nfmt(data.total)+' pesanan':'Data belum terhubung ke Neon'}</div>
        <div className="sh-pagination">
          <button type="button" disabled={loading||!ready||page<=1} onClick={()=>setPage(v=>Math.max(1,v-1))}>‹ Sebelumnya</button>
          <span>Halaman {page} / {data?.pages||1}</span>
          <button type="button" disabled={loading||!ready||page>=(data?.pages||1)} onClick={()=>setPage(v=>v+1)}>Berikutnya ›</button>
        </div>
      </div>
    </section>
  </div>;
}