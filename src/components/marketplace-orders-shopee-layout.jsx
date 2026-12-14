'use client';
import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import OriginalOrders from './marketplace-orders-shopee-layout-original.jsx';
import './marketplace-return-split-cards.css';
const cards=[
 {key:'units',name:'Total Unit Pesanan',hint:'Kuantitas bruto seluruh status'},
 {key:'completed',name:'Status Selesai',hint:'Unit yang selesai, dihitung per SKU'},
 {key:'cancelled',name:'Pesanan Batal',hint:'Unit yang dibatalkan'},
 {key:'return_full',name:'Unit Retur / Refund Full',hint:'Seluruh unit pesanan diretur'},
 {key:'return_partial',name:'Unit Retur / Refund Sebagian',hint:'Sebagian unit pesanan diretur'}
];
const fmt=x=>Number(x||0).toLocaleString('id-ID');
const months=['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
function jakarta(){
 const p=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit'}).formatToParts(new Date());
 return {month:Number(p.find(x=>x.type==='month').value),year:Number(p.find(x=>x.type==='year').value)};
}
function currentFilters(root){
 const d=jakarta();
 const pressed=root.querySelector('.mp-channel-filters button[aria-pressed="true"]');
 const txt=(pressed?.textContent||'Semua').toLowerCase();
 return {
  month:Number(root.querySelector('#mp-month')?.value||d.month),
  year:Number(root.querySelector('#mp-year')?.value||d.year),
  channel:txt.includes('tokopedia')?'TOKOPEDIA':txt.includes('tiktok')?'TIKTOK_ID':'ALL',
  reason:root.querySelector('select[aria-label="Alasan Pembatalan"]')?.value||''
 };
}
const equal=(a,b)=>a?.month===b?.month&&a?.year===b?.year&&a?.channel===b?.channel&&a?.reason===b?.reason;
function periodName(period){
 if(!period)return 'bulan lalu';
 const [y,m]=period.split('-').map(Number);
 return (months[m-1]||'')+' '+y;
}
function Trend({keyName,data}){
 const previous=Number(data?.previous?.[keyName]?.value||0);
 const current=Number(data?.current?.[keyName]?.value||0);
 if(!data?.previousHasOrders)return <span className="mp-split-change neutral">— Belum ada data bulan sebelumnya</span>;
 const change=current-previous;
 const direction=change>0?'up':change<0?'down':'flat';
 const arrow=change>0?'▲':change<0?'▼':'—';
 const label=change===0?'Sama dengan '+periodName(data.previousPeriod):
  previous===0?'Baru vs '+periodName(data.previousPeriod):
  Math.abs(change/previous*100).toLocaleString('id-ID',{maximumFractionDigits:1})+'% vs '+periodName(data.previousPeriod);
 return <span className={'mp-split-change '+direction} title={fmt(current)+' vs '+fmt(previous)+'; selisih '+(change>0?'+':'')+fmt(change)}>
  <span aria-hidden="true">{arrow}</span> {label}
 </span>;
}
function Card({metric,data,loading,error}){
 const stat=data?.current?.[metric.key];
 const count=loading||error||!stat?'—':fmt(stat.value);
 const orderIds=loading||error||!stat?'—':fmt(stat.order_ids);
 const tip=metric.key==='completed'?'Order ID hasil akhir Selesai; unit selesai dari pesanan retur sebagian tetap tercakup dalam nilai unit.':'Jumlah Order ID unik sesuai kategori ini.';
 return <div className="mp-sh-metric mp-split-card">
  <span>{metric.name}</span><strong>{count}</strong><small>{metric.hint}</small>
  <div className="mp-split-info">
   <span className="mp-split-orderids" title={tip}>{orderIds} nomor pesanan</span>
   {loading?<span className="mp-split-change neutral">Memuat perbandingan...</span>:
    error?<span className="mp-split-change neutral">Perbandingan belum tersedia</span>:
    <Trend keyName={metric.key} data={data}/>}
  </div>
 </div>;
}
export default function MarketplaceOrdersSplit(){
 const root=useRef(null),[slot,setSlot]=useState(null);
 const [selection,setSelection]=useState(()=>({...jakarta(),channel:'ALL',reason:''}));
 const [refresh,setRefresh]=useState(0),[data,setData]=useState(null);
 const [loading,setLoading]=useState(true),[error,setError]=useState('');
 useEffect(()=>{
  const host=root.current;if(!host)return;
  let alive=true,queued=false,previousTotals='';
  function sync(){
   if(!alive)return;
   const row=host.querySelector('.mp-sh-overview');
   if(row){
    let anchor=Array.from(row.children).find(el=>el.classList?.contains('mp-split-anchor'));
    if(!anchor){anchor=document.createElement('div');anchor.className='mp-split-anchor';row.appendChild(anchor)}
    setSlot(old=>old===anchor?old:anchor);
    const currentTotals=Array.from(row.children).filter(el=>el.classList?.contains('mp-sh-metric')).map(el=>el.querySelector('strong')?.textContent||'').join('|');
    if(previousTotals && currentTotals!==previousTotals)setRefresh(v=>v+1);
    previousTotals=currentTotals;
   }else setSlot(old=>old===null?old:null);
   const selected=currentFilters(host);
   setSelection(old=>equal(old,selected)?old:selected);
  }
  function schedule(){if(!alive||queued)return;queued=true;queueMicrotask(()=>{queued=false;sync()})}
  function onEvent(){setTimeout(schedule,0)}
  function onClick(e){if(e.target?.closest?.('.mp-reload-main'))setRefresh(v=>v+1);setTimeout(schedule,0)}
  sync();
  const observer=new MutationObserver(schedule);
  observer.observe(host,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['aria-pressed']});
  host.addEventListener('change',onEvent,true);host.addEventListener('click',onClick,true);
  return()=>{alive=false;observer.disconnect();host.removeEventListener('change',onEvent,true);host.removeEventListener('click',onClick,true)};
 },[]);
 useEffect(()=>{
  let active=true;const ctrl=new AbortController();
  setLoading(true);setError('');
  const p=new URLSearchParams({channel:selection.channel,year:String(selection.year),month:String(selection.month),reason:selection.reason});
  fetch('/api/marketplace/kpi-comparison?'+p,{cache:'no-store',signal:ctrl.signal})
   .then(async r=>{const j=await r.json();if(!r.ok)throw Error(j.error||'Gagal memuat metrik');return j})
   .then(j=>{if(active)setData(j)})
   .catch(e=>{if(active&&e.name!=='AbortError')setError(e.message)})
   .finally(()=>{if(active)setLoading(false)});
  return()=>{active=false;ctrl.abort()};
 },[selection,refresh]);
 return <div ref={root} className="mp-refund-split-root">
  <OriginalOrders/>
  {slot?.isConnected?createPortal(cards.map(metric=><Card key={metric.key} metric={metric} data={data} loading={loading} error={error}/>),slot):null}
 </div>;
}
