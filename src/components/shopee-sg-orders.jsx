'use client';
import {useEffect,useState} from 'react';
import {MY_CATEGORIES,myMoney,myNumber} from './shopee-sg-finance.jsx';
import ShopeeSgSalesOrderDetail from './shopee-sg-sales-order-detail.jsx';
const months=['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
const initial=()=>{
 const parts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit'}).formatToParts(new Date());
 return [Number(parts.find(x=>x.type==='year').value),Number(parts.find(x=>x.type==='month').value)];
};
const date=s=>s?String(s).slice(0,16).replace('T',' '):'—';
function Status({value,category}){
 const color=category==='cancelled'?'red':category==='return_refund'?'orange':category==='completed_released'?'green':'slate';
 return <span className={'sh-status sh-status-'+color}>{MY_CATEGORIES[category]||value||'—'}</span>;
}
export default function ShopeeSgOrders(){
 const [initialYear,initialMonth]=initial();
 const [year,setYear]=useState(initialYear),[month,setMonth]=useState(initialMonth);
 const [category,setCategory]=useState('all'),[searchInput,setSearchInput]=useState(''),[search,setSearch]=useState('');
 const [page,setPage]=useState(1),[refresh,setRefresh]=useState(0);
 const [data,setData]=useState(null),[loading,setLoading]=useState(true),[error,setError]=useState(''),[expanded,setExpanded]=useState(null);
 useEffect(()=>{setPage(1);setCategory('all');setSearch('');setSearchInput('');setExpanded(null)},[year,month]);
 useEffect(()=>{
  const controller=new AbortController();setLoading(true);setError('');setExpanded(null);
  const q=new URLSearchParams({view:'orders',year:String(year),month:String(month),category,page:String(page),pageSize:'15',search});
  fetch('/api/finance/shopee-sg?'+q,{signal:controller.signal,cache:'no-store'})
   .then(async r=>{const v=await r.json();if(!r.ok)throw Error(v.error);return v})
   .then(setData).catch(e=>{if(e.name!=='AbortError'){setError(e.message||'Gagal memuat pesanan.');setData(null)}})
   .finally(()=>{if(!controller.signal.aborted)setLoading(false)});
  return()=>controller.abort();
 },[year,month,category,page,search,refresh]);
 const totals=Object.fromEntries(['orders','units','returned_units','entries'].map(k=>[k,(data?.summary||[]).reduce((n,r)=>n+Number(r[k]||0),0)]));
 const byCategory=Object.fromEntries((data?.summary||[]).map(x=>[x.category,x]));
 const cards=[
  ['Total Unit Pesanan',totals.units,(data?.summary||[]).reduce((n,r)=>n+Number(r.master_orders||0),0),'Seluruh unit dari master pesanan'],
  ['Status Selesai',Number(byCategory.completed_released?.units||0)+Math.max(0,Number(byCategory.return_refund?.units||0)-Number(byCategory.return_refund?.returned_units||0)),Number(byCategory.completed_released?.orders||0)+Number(byCategory.return_refund?.return_partial_orders||0),'Unit tidak diretur pada pesanan yang sudah cair'],
  ['Pesanan Batal',Number(byCategory.cancelled?.units||0),Number(byCategory.cancelled?.orders||0),'Arus dana dari pembatalan dipisah'],
  ['Unit Retur / Refund Full',Number(byCategory.return_refund?.return_full_units||0),Number(byCategory.return_refund?.return_full_orders||0),'Seluruh unit pesanan diretur'],
  ['Unit Retur / Refund Sebagian',Number(byCategory.return_refund?.return_partial_units||0),Number(byCategory.return_refund?.return_partial_orders||0),'Sebagian unit pesanan diretur'],
  ['Dalam Proses',Number(byCategory.in_progress?.units||0),Number(byCategory.in_progress?.orders||0),'Menunggu status akhir']
 ];
 const applySearch=e=>{e.preventDefault();setPage(1);setSearch(searchInput.trim())};
 return <div className="sh-orders-layout">
  <header className="sh-header order-page-header"><div className="sh-breadcrumb">SALES / MARKETPLACE ORDERS / SHOPEE MY</div>
   <div className="order-header-row"><div className="sh-headerline"><h1>Shopee Singapore</h1><span className="sh-market-chip">Shopee SG</span></div>
    <div className="order-header-actions"><div className="sh-month-filter"><label htmlFor="my-month">Bulan</label>
     <select id="my-month" value={month} onChange={e=>setMonth(Number(e.target.value))}>{months.map((m,i)=><option key={m} value={i+1}>{m}</option>)}</select>
     <label htmlFor="my-year">Tahun</label><select id="my-year" value={year} onChange={e=>setYear(Number(e.target.value))}>{Array.from({length:8},(_,i)=>2025+i).map(y=><option key={y} value={y}>{y}</option>)}</select></div>
     <button type="button" className="sh-button sh-outline" disabled={loading} onClick={()=>setRefresh(x=>x+1)}>↻ Muat Ulang</button></div></div>
   <p>Master pesanan berdasarkan bulan pesanan dibuat. Harga dalam SGD, tanpa konversi rupiah.</p>
  </header>
  <section className="sh-overview order-overview" aria-label="Ringkasan pesanan Shopee SG">
   {cards.map(([label,value,orders,hint])=><div className="sh-metric" key={label}><span>{label}</span><strong>{loading&&!data?'—':myNumber(value)}</strong><small>{hint}</small><div className="order-comparison"><span>{myNumber(orders)} nomor pesanan</span></div></div>)}
  </section>
  <section className="sh-orders-panel"><div className="sh-panel-top"><div><h2>Daftar Pesanan Shopee SG</h2><p>Harga Awal adalah jumlah harga produk × Qty. Harga Setelah Diskon adalah jumlah subtotal produk, sebelum voucher tingkat pesanan.</p></div></div>
   <div className="sh-controls"><form className="sh-search-form" onSubmit={applySearch}><input type="search" value={searchInput} onChange={e=>setSearchInput(e.target.value)} placeholder="Cari nomor pesanan SG-..." aria-label="Cari pesanan"/><button type="submit" className="sh-button sh-primary">Cari</button></form>
    <label className="sh-status-filter">Status <select value={category} onChange={e=>{setPage(1);setCategory(e.target.value)}}><option value="all">Semua status</option>{Object.entries(MY_CATEGORIES).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
    {(category!=='all'||search)&&<button type="button" className="sh-button sh-minimal" onClick={()=>{setCategory('all');setSearch('');setSearchInput('');setPage(1)}}>Reset Filter</button>}</div>
   {error&&<div className="sh-alert warning" role="alert">Data belum dapat ditampilkan. {error}</div>}
   <div className="sh-table-scroll sh-orders-scroll"><table className="sh-data-table"><thead><tr><th>Tanggal Pesanan</th><th>No. Pesanan</th><th>Status Shopee SG</th><th>Dana Dilepas</th><th className="sh-center">Baris</th><th className="sh-center">Qty</th><th className="sh-center">Retur</th><th className="sh-number">Harga Awal</th><th className="sh-number">Harga Setelah Diskon</th><th className="sh-center">Detail</th></tr></thead><tbody>
    {loading?<tr><td colSpan={10} className="sh-empty-cell">Memuat daftar pesanan…</td></tr>:(data?.orders||[]).length===0?<tr><td colSpan={10} className="sh-empty-cell">{error?'Periksa koneksi database dan muat ulang.':'Tidak ada pesanan sesuai bulan dan filter.'}</td></tr>:
     data.orders.flatMap(r=>[<tr key={r.order_no} className={expanded===r.order_no?'sh-row-active':''}><td className="sh-no-wrap">{date(r.created_at)}</td><td className="sh-order-id">{r.order_no}</td><td><Status value={r.source_status} category={r.category}/></td><td>{date(r.last_released_at).slice(0,10)}</td><td className="sh-center">{myNumber(r.item_rows)}</td><td className="sh-center">{myNumber(r.units)}</td><td className="sh-center">{myNumber(r.returned_units)}</td><td className="sh-number">{myMoney(r.initial_total)}</td><td className="sh-number">{myMoney(r.discounted_total)}</td><td className="sh-center"><button type="button" className="sh-details-button" aria-expanded={expanded===r.order_no} onClick={()=>setExpanded(x=>x===r.order_no?null:r.order_no)}>{expanded===r.order_no?'Tutup':'Lihat'}</button></td></tr>,
      ...(expanded===r.order_no?[<tr key={r.order_no+'-detail'} className="sh-detail-row"><td colSpan={10}><ShopeeSgSalesOrderDetail orderNo={r.order_no} year={year} month={month}/></td></tr>]:[])])}
   </tbody></table></div>
   <div className="sh-table-footer"><div>Menampilkan {myNumber(data?.total?((page-1)*15+1):0)}–{myNumber(Math.min(page*15,Number(data?.total||0)))} dari {myNumber(data?.total)} pesanan</div><div className="sh-pagination"><button disabled={loading||page<=1} onClick={()=>setPage(x=>x-1)}>‹ Sebelumnya</button><span>Halaman {page} / {Math.max(1,Math.ceil(Number(data?.total||0)/15))}</span><button disabled={loading||page*15>=Number(data?.total||0)} onClick={()=>setPage(x=>x+1)}>Berikutnya ›</button></div></div>
  </section>
 </div>;
}
