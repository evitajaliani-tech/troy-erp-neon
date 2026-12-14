'use client';
import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import OriginalOrders from './marketplace-orders-shopee-layout-original.jsx';
import './marketplace-metric-comparison.css';

const metrics=['orders','completed','cancelled','units','return_units'];
const fmt=x=>Number(x||0).toLocaleString('id-ID');
function jakarta(){
 const p=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit'}).formatToParts(new Date());
 return {month:Number(p.find(x=>x.type==='month').value),year:Number(p.find(x=>x.type==='year').value)};
}
function readSelection(root){
 const d=jakarta();
 const active=Array.from(root.querySelectorAll('.mp-channel-filters button')).find(b=>b.getAttribute('aria-pressed')==='true');
 const label=(active?.textContent||'Semua').toLowerCase();
 return {
  month:Number(root.querySelector('#mp-month')?.value||d.month),
  year:Number(root.querySelector('#mp-year')?.value||d.year),
  channel:label.includes('tokopedia')?'TOKOPEDIA':label.includes('tiktok')?'TIKTOK_ID':'ALL',
  reason:root.querySelector('select[aria-label="Alasan Pembatalan"]')?.value||''
 };
}
function same(a,b){return a?.month===b?.month&&a?.year===b?.year&&a?.channel===b?.channel&&a?.reason===b?.reason}
function MonthDetail({metric,data,loading,error}){
 const item=data?.current?.[metric],prior=data?.previous?.[metric];
 const current=Number(item?.value||0),previous=Number(prior?.value||0);
 const change=current-previous;
 const found=data?.previousHasOrders===true;
 const direction=found?(change>0?'up':change<0?'down':'flat'):'neutral';
 let arrow=found?(change>0?'▲':change<0?'▼':'—'):'—';
 let desc='Data bulan sebelumnya belum tersedia';
 if(loading){arrow='…';desc='Memuat perbandingan'}
 else if(error){desc='Perbandingan tidak tersedia'}
 else if(found){
  const period=data.previousPeriod||'bulan lalu';
  if(change===0)desc='Sama dengan '+period;
  else if(previous===0)desc='Perubahan dari 0 pada '+period;
  else desc=(Math.abs(change/previous)*100).toLocaleString('id-ID',{maximumFractionDigits:1})+'% vs '+period;
 }
 const tooltip=fmt(current)+' dibanding '+fmt(previous)+' bulan sebelumnya; selisih '+(change>0?'+':'')+fmt(change);
 return <div className="mp-mom-info">
  <span className="mp-mom-orders" title="Jumlah Order ID unik pada kategori kartu ini">
   {loading||error||item==null?'—':fmt(item.order_ids)} nomor pesanan
  </span>
  <span className={'mp-mom-change '+direction} title={tooltip}>
   <span className="mp-mom-arrow" aria-hidden="true">{arrow}</span>{desc}
  </span>
 </div>;
}
export default function MarketplaceWithComparison(){
 const root=useRef(null);
 const [anchors,setAnchors]=useState([]);
 const [selection,setSelection]=useState(()=>({...jakarta(),channel:'ALL',reason:''}));
 const [data,setData]=useState(null);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState('');
 useEffect(()=>{
  const host=root.current;if(!host)return;
  let active=true,queued=false;
  function update(){
   if(!active)return;
   const selected=readSelection(host);
   setSelection(old=>same(old,selected)?old:selected);
   const cards=Array.from(host.querySelectorAll('.mp-sh-overview .mp-sh-metric')).slice(0,5);
   const next=cards.map(card=>{
    let anchor=Array.from(card.children).find(e=>e.classList?.contains('mp-mom-anchor'));
    if(!anchor){
     anchor=document.createElement('div');
     anchor.className='mp-mom-anchor';
     card.appendChild(anchor);
    }
    return anchor;
   });
   setAnchors(old=>old.length===next.length&&old.every((el,i)=>el===next[i])?old:next);
  }
  function queue(){
   if(queued)return;queued=true;queueMicrotask(()=>{queued=false;update()});
  }
  const changed=()=>setTimeout(queue,0);
  update();
  const observer=new MutationObserver(queue);
  observer.observe(host,{childList:true,subtree:true,attributes:true,attributeFilter:['aria-pressed']});
  host.addEventListener('change',changed,true);
  host.addEventListener('click',changed,true);
  return()=>{
   active=false;observer.disconnect();
   host.removeEventListener('change',changed,true);
   host.removeEventListener('click',changed,true);
  };
 },[]);
 useEffect(()=>{
  let alive=true;const ctrl=new AbortController();
  setLoading(true);setError('');
  const params=new URLSearchParams({year:String(selection.year),month:String(selection.month),channel:selection.channel,reason:selection.reason});
  fetch('/api/marketplace/kpi-comparison?'+params,{cache:'no-store',signal:ctrl.signal})
   .then(async r=>{const j=await r.json();if(!r.ok)throw Error(j.error||'Gagal memuat KPI');return j})
   .then(j=>{if(alive)setData(j)})
   .catch(e=>{if(alive&&e.name!=='AbortError')setError(e.message)})
   .finally(()=>{if(alive)setLoading(false)});
  return()=>{alive=false;ctrl.abort()};
 },[selection]);
 return <div ref={root} className="mp-mom-root">
  <OriginalOrders/>
  {anchors.map((anchor,i)=>anchor?.isConnected?createPortal(
   <MonthDetail metric={metrics[i]} data={data} loading={loading} error={error}/>,anchor,metrics[i]
  ):null)}
 </div>;
}
