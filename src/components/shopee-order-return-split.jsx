'use client';
import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import ShopeeOrders from './shopee-orders.jsx';
import './shopee-processing.css';

const metrics=[
 {key:'units',title:'Total Unit Pesanan',hint:'Seluruh unit dari master pesanan'},
 {key:'completed',title:'Status Selesai',hint:'Unit selesai, tidak termasuk retur disetujui'},
 {key:'cancelled',title:'Pesanan Batal',hint:'Unit pesanan dibatalkan'},
 {key:'return_full',title:'Unit Retur / Refund Full',hint:'Seluruh unit pada Order ID diretur'},
 {key:'return_partial',title:'Unit Retur / Refund Sebagian',hint:'Sebagian unit pada Order ID diretur'},
 {key:'in_process',title:'Pengembalian Dalam Proses',hint:'Unit pengajuan yang belum diputuskan'}
];
const number=v=>Number(v||0).toLocaleString('id-ID');
const monthNames=['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
const monthPattern=/^20\d\d-(0[1-9]|1[0-2])$/;
function defaultPeriod(){
 const p=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit'}).formatToParts(new Date());
 return p.find(x=>x.type==='year').value+'-'+p.find(x=>x.type==='month').value;
}
function selectedFilters(root){
 const selects=Array.from(root.querySelectorAll('select'));
 const months=Array.from({length:12},(_,i)=>String(i+1).padStart(2,'0'));
 const monthSelect=selects.find(el=>{
  const values=Array.from(el.options).map(x=>x.value);
  return values.length===12&&values.every((value,i)=>value===months[i]);
 });
 const yearSelect=selects.find(el=>{
  const values=Array.from(el.options).map(x=>x.value);
  return values.length>=2&&values.every(v=>/^20\d\d$/.test(v));
 });
 const explicitValue=root.querySelector('input[type="month"]')?.value;
 const combined=monthSelect&&yearSelect?yearSelect.value+'-'+monthSelect.value:null;
 const period=monthPattern.test(String(combined||''))?combined:
  monthPattern.test(String(explicitValue||''))?explicitValue:defaultPeriod();
 const reason=selects.find(el=>{
  const label=(el.getAttribute('aria-label')||el.getAttribute('name')||el.closest('label')?.textContent||'').toLowerCase();
  return label.includes('alasan pembatalan')||label.includes('cancellation reason');
 })?.value||'';
 return {month:period,reason};
}
const same=(a,b)=>a?.month===b?.month&&a?.reason===b?.reason;
function periodLabel(period){
 if(!period)return 'bulan sebelumnya';
 const year=Number(period.slice(0,4)),month=Number(period.slice(5,7));
 return (monthNames[month-1]||'')+' '+year;
}
function Trend({metric,data}){
 const present=Number(data?.current?.[metric]?.value||0);
 const prior=Number(data?.previous?.[metric]?.value||0);
 if(!data?.previousHasOrders)return <span className="sh-return-trend neutral">— Belum ada data bulan sebelumnya</span>;
 const diff=present-prior;
 const cl=diff>0?'up':diff<0?'down':'neutral';
 const arrow=diff>0?'▲':diff<0?'▼':'—';
 const note=diff===0?'Sama dengan '+periodLabel(data.previousPeriod):
  prior===0?'Baru dibanding '+periodLabel(data.previousPeriod):
  (Math.abs(diff/prior*100)).toLocaleString('id-ID',{maximumFractionDigits:1})+'% vs '+periodLabel(data.previousPeriod);
 return <span className={'sh-return-trend '+cl} title={number(present)+' dibanding '+number(prior)+' pada '+periodLabel(data.previousPeriod)+'; selisih '+(diff>0?'+':'')+number(diff)}>
  <span aria-hidden="true">{arrow}</span>{note}
 </span>;
}
function MetricCard({metric,data}){
 const result=data.current[metric.key];
 const title=metric.key==='completed'
  ?'Hanya Order ID hasil akhir Selesai. Unit yang tidak diretur dalam pesanan Retur Sebagian tetap masuk Unit Selesai.'
  :'Jumlah Order ID unik sesuai kategori';
 return <div className="sh-metric sh-return-split-card">
  <span>{metric.title}</span>
  <strong>{number(result.value)}</strong>
  <small>{metric.hint}</small>
  <div className="sh-return-metric-foot">
   <span className="sh-return-orders" title={title}>{number(result.order_ids)} nomor pesanan</span>
   <Trend metric={metric.key} data={data}/>
  </div>
 </div>;
}
export default function ShopeeOrderReturnSplit(){
 const hostRef=useRef(null),[container,setContainer]=useState(null);
 const [selection,setSelection]=useState(()=>({month:defaultPeriod(),reason:''}));
 const [refresh,setRefresh]=useState(0),[data,setData]=useState(null);
 const [loading,setLoading]=useState(true),[error,setError]=useState('');
 useEffect(()=>{
  const host=hostRef.current;if(!host)return;
  let active=true,scheduled=false,lastTotals='';
  function refreshDOM(){
   if(!active)return;
   const overview=host.querySelector('.sh-overview');
   if(overview){
    let target=Array.from(overview.children).find(e=>e.classList?.contains('sh-return-slot'));
    if(!target){
     target=document.createElement('div');target.className='sh-return-slot';
     overview.appendChild(target);
    }
    setContainer(previous=>previous===target?previous:target);
    const originals=Array.from(overview.children).filter(e=>e.classList?.contains('sh-metric'));
    const totals=originals.map(e=>e.querySelector('strong')?.textContent||'').join('|');
    if(lastTotals && totals!==lastTotals)setRefresh(v=>v+1);
    lastTotals=totals;
   }
   const next=selectedFilters(host);
   setSelection(previous=>same(previous,next)?previous:next);
  }
  function schedule(){
   if(!active||scheduled)return;
   scheduled=true;
   queueMicrotask(()=>{scheduled=false;refreshDOM()});
  }
  const onChange=()=>setTimeout(schedule,0);
  const onClick=e=>{
   const text=e.target?.closest?.('button')?.textContent||'';
   if(/muat ulang/i.test(text))setRefresh(v=>v+1);
   setTimeout(schedule,0);
  };
  refreshDOM();
  const observer=new MutationObserver(schedule);
  observer.observe(host,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['value']});
  host.addEventListener('change',onChange,true);
  host.addEventListener('click',onClick,true);
  return()=>{
   active=false;observer.disconnect();
   host.removeEventListener('change',onChange,true);
   host.removeEventListener('click',onClick,true);
  };
 },[]);
 useEffect(()=>{
  let active=true;const ctrl=new AbortController();
  setLoading(true);setError('');setData(null);
  const p=new URLSearchParams({month:selection.month,cancellation_reason:selection.reason});
  fetch('/api/shopee/return-summary?'+p,{cache:'no-store',signal:ctrl.signal})
   .then(async res=>{const body=await res.json();if(!res.ok)throw Error(body.error||'Tidak dapat memuat ringkasan retur');return body})
   .then(body=>{if(active)setData(body)})
   .catch(err=>{if(active&&err.name!=='AbortError')setError(err.message)})
   .finally(()=>{if(active)setLoading(false)});
  return()=>{active=false;ctrl.abort()};
 },[selection,refresh]);
 const ready=Boolean(container?.isConnected&&data&&!loading&&!error);
 return <div ref={hostRef} className={'sh-return-dashboard-wrap'+(ready?' sh-return-ready':'')}>
  <ShopeeOrders/>
  {container?.isConnected&&ready?createPortal(
   metrics.map(metric=><MetricCard key={metric.key} metric={metric} data={data}/>),container
  ):null}
  {error?<div className="sh-return-summary-error" role="alert">Ringkasan retur sedang tidak tersedia. Ringkasan Shopee asli tetap ditampilkan. {error}</div>:null}
 </div>;
}
