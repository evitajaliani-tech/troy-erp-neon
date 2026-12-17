'use client';
import {useEffect,useState} from 'react';
import {ORDER_MONTHS} from '../lib/finance-order-month.mjs';

const number=v=>Number(v||0).toLocaleString('id-ID');
const shared=[
 ['units','Total Unit Pesanan','Seluruh unit dari master pesanan'],
 ['completed','Status Selesai','Unit selesai, dihitung per SKU'],
 ['cancelled','Pesanan Batal','Unit pesanan dibatalkan'],
 ['return_full','Unit Retur / Refund Full','Seluruh unit pada Order ID diretur'],
 ['return_partial','Unit Retur / Refund Sebagian','Sebagian unit pada Order ID diretur']
];
const shopee=[...shared,['in_process','Pengembalian Dalam Proses','Unit pengajuan yang belum diputuskan']];

function Comparison({metric,data}){
 if(!data?.previousHasOrders)return <span>— Belum ada data bulan sebelumnya</span>;
 const now=Number(data.current[metric].value),prev=Number(data.previous[metric].value);
 const [year,month]=data.previousPeriod.split('-');
 const prior=ORDER_MONTHS[Number(month)-1].slice(0,3)+' '+year;
 const diff=now-prev;
 const label=!diff?'— Sama dengan '+prior:!prev?'Baru vs '+prior:
  Math.abs(diff/prev*100).toLocaleString('id-ID',{maximumFractionDigits:1})+'% vs '+prior;
 return <span className={diff>0?'up':diff<0?'down':''} title={number(now)+' dibanding '+number(prev)+' pada '+prior}>
  {diff>0?'▲ ':diff<0?'▼ ':''}{label}
 </span>;
}

function Summary({url,combined}){
 const [data,setData]=useState(null),[error,setError]=useState('');
 const metrics=combined?shared:shopee;
 useEffect(()=>{
  const controller=new AbortController();
  fetch(url,{cache:'no-store',signal:controller.signal})
   .then(async res=>{
    const body=await res.json();
    if(!res.ok||!body.current)throw Error(body.error||'Ringkasan tidak tersedia.');
    if(!controller.signal.aborted)setData(body);
   })
   .catch(e=>{if(!controller.signal.aborted)setError(e.message||'Gagal memuat ringkasan.')});
  return ()=>controller.abort();
 },[url]);
 const loading=!data&&!error;
 return <>
  <section className={'sh-overview order-overview'+(combined?' is-combined':'')} aria-busy={loading} aria-label="Ringkasan pesanan">
   {metrics.map(([key,title,hint])=>{
    const stat=data?.current?.[key];
    return <div className="sh-metric" key={key}>
     <span>{title}</span><strong>{stat?number(stat.value):'—'}</strong>
     <small>{key==='completed'&&!combined?'Unit selesai, tidak termasuk retur disetujui':hint}</small>
     <div className="order-comparison">
      <span title={key==='completed'?'Order ID hasil akhir Selesai. Unit yang tidak diretur pada pesanan Retur Sebagian tetap masuk Unit Selesai.':'Jumlah nomor pesanan unik sesuai kategori'}>
       {stat?number(stat.order_ids):'—'} nomor pesanan
      </span>
      {stat?<Comparison data={data} metric={key}/>:<span>{loading?'Memuat perbandingan…':'Perbandingan belum tersedia'}</span>}
     </div>
    </div>;
   })}
  </section>
  {error&&<div role="alert" className="sh-alert error">Ringkasan gagal dimuat. {error} Klik Muat Ulang untuk mencoba lagi.</div>}
 </>;
}

export function OrderHeader({month,year,channel,reason,revision,onReload,loading,periodControls}){
 const combined=Boolean(channel);
 const label=combined?'TikTok & Tokopedia':'Shopee ID';
 const url=combined?'/api/marketplace/kpi-comparison?'+new URLSearchParams({year,month,channel,reason}):
  '/api/shopee/return-summary?'+new URLSearchParams({month,cancellation_reason:reason});
 return <>
  <header className="sh-header order-page-header">
   <div className="sh-breadcrumb">SALES / MARKETPLACE ORDERS / {label.toUpperCase()}</div>
   <div className="order-header-row">
    <div className="sh-headerline"><h1>{combined?label:'Shopee Indonesia'}</h1><span className="sh-market-chip">{label}</span></div>
    <div className="order-header-actions">
     {periodControls}
     <button type="button" className="sh-button sh-outline" onClick={onReload} disabled={loading}><span aria-hidden="true">↻</span>Muat Ulang</button>
    </div>
   </div>
   <p>Master pesanan berdasarkan bulan pesanan dibuat, termasuk harga sebelum dan sesudah diskon.</p>
  </header>
  <Summary key={url+'#'+revision} url={url} combined={combined}/>
 </>;
}

export function OrdersFooter({loading,ready,total,page,pages,setPage}){
 return <div className="sh-table-footer">
  <div>{loading?'Memuat daftar pesanan…':ready?'Menampilkan '+number(total?((page-1)*15+1):0)+'–'+number(Math.min(page*15,total||0))+' dari '+number(total)+' pesanan':'Data belum tersedia'}</div>
  <div className="sh-pagination">
   <button type="button" disabled={loading||!ready||page<=1} onClick={()=>setPage(v=>Math.max(1,v-1))}>‹ Sebelumnya</button>
   <span>Halaman {page} / {loading?'—':pages||1}</span>
   <button type="button" disabled={loading||!ready||page>=(pages||1)} onClick={()=>setPage(v=>v+1)}>Berikutnya ›</button>
  </div>
 </div>;
}
