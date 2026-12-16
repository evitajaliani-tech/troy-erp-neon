'use client';
import {useEffect,useState} from 'react';

const number=n=>Number(n||0).toLocaleString('id-ID');
const money=n=>n==null?'—':Number(n).toLocaleString('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0});
const categories=[
 ['master','Pesanan di master','masterOrders'],
 ['completed','Pesanan Selesai','masterCompleted'],
 ['canceled','Pesanan Batal','masterCanceled'],
 ['orders','Pencairan ORDER','paidOrders'],
 ['adjustments','Pesanan dengan Penyesuaian','adjustmentOrders']
];

function OrderPanel({month,mode,onInspect}){
 const [query,setQuery]=useState('');
 const [filters,setFilters]=useState({status:'',order:'',offset:0});
 const [data,setData]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(true);
 const {status,offset}=filters;
 const payout=mode==='orders',adjusted=mode==='adjustments';
 const note=adjusted?'Jenis penyesuaian':mode==='canceled'?'Alasan pembatalan':'Status pembatalan / retur';
 useEffect(()=>{
  const controller=new AbortController();
  setBusy(true);setError('');
  const params=new URLSearchParams({month,kind:'breakdown',mode,...filters});
  fetch('/api/finance/shopee-id?'+params,{cache:'no-store',signal:controller.signal})
   .then(async res=>{const body=await res.json();if(!res.ok)throw Error(body.error||'Rincian gagal dimuat.');return body;})
   .then(body=>{if(!controller.signal.aborted)setData(body);})
   .catch(e=>{if(!controller.signal.aborted)setError(e.message);})
   .finally(()=>{if(!controller.signal.aborted)setBusy(false);});
  return ()=>controller.abort();
 },[month,mode,filters]);
 const statuses=data?.statuses||[];
 const total=data?.total||0;
 const selectStatus=value=>setFilters({...filters,status:value,offset:0});
 return <div className="si-panel">
  <p>{adjusted?'Pesanan lintas status. Dana neto hanya mencakup baris penyesuaian.':payout?'Jumlah pada judul menghitung baris ORDER. Tabel menggabungkan pencairan per nomor pesanan.':'Status mengikuti Master Shopee ID. Dana neto mencakup pencairan dan penyesuaian. Tanda — berarti belum ada transaksi.'}</p>
  {statuses.length>0&&<div className="si-status">
   <button type="button" aria-pressed={!status} onClick={()=>selectStatus('')}>Semua status <b>{number(statuses.reduce((n,s)=>n+s.orders,0))} pesanan</b></button>
   {statuses.map(s=><button type="button" key={s.status} aria-pressed={status===s.status} onClick={()=>selectStatus(s.status)}>
    {s.status} <b>{number(s.orders)} pesanan</b>{(adjusted||payout)&&<small>{number(s.entries)} baris · {money(s.net)}</small>}
   </button>)}
  </div>}
  <form className="sf-search" onSubmit={e=>{e.preventDefault();setFilters({...filters,order:query.trim(),offset:0})}}>
   <label htmlFor="si-order-search">Nomor pesanan</label>
   <div><input id="si-order-search" value={query} maxLength={60} onChange={e=>setQuery(e.target.value)} placeholder="Cari nomor pesanan Shopee"/><button type="submit">Cari</button></div>
  </form>
  {busy&&<p role="status">Memuat rincian pesanan...</p>}
  {error&&<p role="alert" className="mf-error">{error}</p>}
  {!busy&&!error&&data&&<>
   <div className="sf-table-scroll"><table className="sf-table si-orders">
    <thead><tr>{['Nomor pesanan','Tanggal pesanan','Status Master',note,adjusted?'Baris penyesuaian':payout?'Baris ORDER':'Baris Income',adjusted?'Neto penyesuaian':'Dana neto','Detail'].map(h=><th scope="col" key={h}>{h}</th>)}</tr></thead>
    <tbody>{data.orders.map(row=><tr key={row.order_no}>
     <td className="sf-order-no">{row.order_no||'—'}</td><td>{row.day?.slice(0,10).split('-').reverse().join('/')||'—'}</td><td>{row.status}</td>
     <td>{(adjusted?row.reason:mode==='canceled'?row.cancellation_reason:row.cancellation_return_status)||'—'}</td>
     <td>{number(row.entries)}</td><td className={row.net<0?'si-negative':''}>{money(row.net)}</td>
     <td>{row.entries>0&&row.order_no?<button type="button" className="sf-detail-button" onClick={()=>onInspect(adjusted||payout?mode:'all',row.order_no)}>Lihat transaksi</button>:'—'}</td>
    </tr>)}{!total&&<tr><td colSpan={7} className="sf-empty">Tidak ada pesanan yang cocok.</td></tr>}</tbody>
   </table></div>
   <div className="sf-pagination"><span>{total?number(offset+1)+'–'+number(Math.min(total,offset+25)):'0'} dari {number(total)} pesanan</span>
    <div><button type="button" disabled={!offset} onClick={()=>setFilters({...filters,offset:offset-25})}>Sebelumnya</button>
    <button type="button" disabled={offset+25>=total} onClick={()=>setFilters({...filters,offset:offset+25})}>Berikutnya</button></div>
   </div>
  </>}
 </div>;
}

export default function ShopeeOrderBreakdown({month,counts,onInspect}){
 const [active,setActive]=useState(null);
 return <section className="sf-section si-breakdown">
  <div className="sf-section-head"><div><h3>Rincian Pesanan</h3>
   <p>Pencairan dan penyesuaian dapat terjadi pada pesanan yang sama. Pilih kategori untuk melihat nomor pesanan.</p>
  </div></div>
  {categories.map(([key,label,field])=><div className="si-item" key={key}>
   <button type="button" className="si-toggle" aria-expanded={active===key} aria-controls={'si-panel-'+key} onClick={()=>setActive(active===key?null:key)}>
    <span>{label}</span><strong>{number(counts[field])}{key==='orders'&&<small> baris</small>}</strong><span aria-hidden="true">{active===key?'−':'+'}</span>
   </button>
   <div id={'si-panel-'+key} hidden={active!==key}>{active===key&&<OrderPanel month={month} mode={key} onInspect={onInspect}/>}</div>
  </div>)}
 </section>;
}
