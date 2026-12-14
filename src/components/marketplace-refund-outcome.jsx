'use client';
import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import Dashboard from './marketplace-dashboard-v2.jsx';
import './marketplace-refund-outcome.css';

const ORIGINAL=[
 'Pengajuan Return / Refund',
 'Pengajuan Berhasil',
 'Pengajuan Gagal',
 'Dalam Proses',
 'Perlu Verifikasi'
];
const number=n=>Number(n||0).toLocaleString('id-ID');
function jakarta(){
 const parts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit'}).formatToParts(new Date());
 return {year:Number(parts.find(p=>p.type==='year').value),month:Number(parts.find(p=>p.type==='month').value),channel:'ALL'};
}
function filters(root){
 const controls=Array.from(root.querySelectorAll('select'));
 const channel=controls.find(el=>{
  const values=Array.from(el.options).map(x=>x.value);
  return values.includes('ALL')&&values.includes('SHOPEE_ID')&&values.includes('TIKTOK_ID')&&values.includes('TOKOPEDIA');
 });
 const month=controls.find(el=>{
  const values=Array.from(el.options).map(x=>x.value);
  return values.length===12&&values.every((v,i)=>v===String(i+1));
 });
 const year=controls.find(el=>{
  const values=Array.from(el.options).map(x=>x.value);
  return values.length>=2&&values.every(v=>/^20\d\d$/.test(v));
 });
 const d=jakarta();
 return {
  channel:channel?.value||'ALL',
  month:month?Number(month.value):d.month,
  year:year?Number(year.value):d.year
 };
}
function equal(a,b){return a?.channel===b?.channel&&a?.month===b?.month&&a?.year===b?.year}
function findCaseGrid(root){
 const leaves=Array.from(root.querySelectorAll('*'))
  .filter(el=>el.children.length===0 && el.textContent?.trim()==='Pengajuan Gagal');
 for(const leaf of leaves){
  let ancestor=leaf.parentElement;
  for(let step=0;ancestor&&ancestor!==root&&step<7;step++,ancestor=ancestor.parentElement){
   const children=Array.from(ancestor.children).filter(el=>!el.classList.contains('dmb-return-split-slot'));
   const selected=ORIGINAL.map(label=>children.find(el=>el.textContent?.trim().startsWith(label)));
   const distinct=new Set(selected.filter(Boolean));
   if(children.length>=5 && distinct.size>=5)return ancestor;
  }
 }
 return null;
}
function findOldExplanation(root){
 const prefix='TikTok/Tokopedia: Return/Refund dengan Sku Quantity of return = 0';
 return Array.from(root.querySelectorAll('p,small,div'))
  .filter(el=>el.textContent?.trim().startsWith(prefix)&&el.textContent.trim().length<600)
  .sort((a,b)=>a.textContent.length-b.textContent.length)[0]||null;
}
function CaseCard({title,metric,subtitle}){
 return <div className="dmb-return-split-case">
  <span className="dmb-return-split-title">{title}</span>
  <strong className="dmb-return-split-value">{metric?.orders==null?'—':number(metric.orders)}</strong>
  <span className="dmb-return-split-detail">
   {metric?.units!=null?number(metric.units)+' unit berhasil diretur':subtitle}
  </span>
 </div>;
}
export default function MarketplaceRefundOutcome(){
 const rootRef=useRef(null);
 const [slot,setSlot]=useState(null);
 const [selection,setSelection]=useState(()=>jakarta());
 const [refresh,setRefresh]=useState(0);
 const [data,setData]=useState(null);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState('');
 useEffect(()=>{
  const root=rootRef.current;if(!root)return;
  let active=true,scheduled=false;
  function scan(){
   if(!active)return;
   const grid=findCaseGrid(root);
   if(grid){
    if(!grid.classList.contains('dmb-return-split-grid'))grid.classList.add('dmb-return-split-grid');
    let target=Array.from(grid.children).find(el=>el.classList.contains('dmb-return-split-slot'));
    if(!target){
     target=document.createElement('div');
     target.className='dmb-return-split-slot';
     grid.appendChild(target);
    }
    setSlot(prev=>prev===target?prev:target);
   }else setSlot(prev=>prev?.isConnected?prev:null);
   const oldNote=findOldExplanation(root);
   if(oldNote){
    oldNote.classList.add('dmb-return-split-old-note');
    if(!oldNote.parentElement?.querySelector('.dmb-return-split-new-note')){
     const note=document.createElement('p');
     note.className='dmb-return-split-new-note';
     note.textContent='Pengajuan tanpa unit retur berhasil tetap masuk status Selesai jika status akhir pesanannya Selesai. Retur berhasil dipisah menjadi Full dan Sebagian sesuai jumlah unit; pengajuan Dalam Proses dan Perlu Verifikasi tetap terpisah.';
     oldNote.insertAdjacentElement('afterend',note);
    }
   }
   const next=filters(root);
   setSelection(prev=>equal(prev,next)?prev:next);
  }
  function schedule(){
   if(!active||scheduled)return;
   scheduled=true;queueMicrotask(()=>{scheduled=false;scan()});
  }
  function onClick(e){
   const button=e.target?.closest?.('button');
   if(button&&/muat ulang/i.test(button.textContent||''))setRefresh(v=>v+1);
   setTimeout(schedule,0);
  }
  const onChange=()=>setTimeout(schedule,0);
  scan();
  const observer=new MutationObserver(schedule);
  observer.observe(root,{childList:true,subtree:true});
  root.addEventListener('change',onChange,true);
  root.addEventListener('click',onClick,true);
  return()=>{
   active=false;observer.disconnect();
   root.removeEventListener('change',onChange,true);
   root.removeEventListener('click',onClick,true);
  };
 },[]);
 useEffect(()=>{
  let active=true;
  const ctrl=new AbortController();
  setData(null);setLoading(true);setError('');
  const params=new URLSearchParams({channel:selection.channel,year:String(selection.year),month:String(selection.month)});
  fetch('/api/marketplace/return-split?'+params.toString(),{cache:'no-store',signal:ctrl.signal})
   .then(async response=>{const payload=await response.json();if(!response.ok)throw Error(payload.error||'Gagal membaca pembagian retur.');return payload})
   .then(payload=>{if(active)setData(payload)})
   .catch(err=>{if(active&&err.name!=='AbortError')setError(err.message)})
   .finally(()=>{if(active)setLoading(false)});
  return()=>{active=false;ctrl.abort()};
 },[selection,refresh]);
 const metrics=loading||error?null:data;
 return <div ref={rootRef} className="dmb-return-split-wrap">
  <Dashboard/>
  {slot?.isConnected?createPortal(
   <>
    <CaseCard title="Retur / Refund Full" metric={metrics?.full} subtitle="Memuat jumlah pesanan..."/>
    <CaseCard title="Retur / Refund Sebagian" metric={metrics?.partial} subtitle="Memuat jumlah pesanan..."/>
    <CaseCard title="Dalam Proses" metric={metrics?.in_process} subtitle="Pengajuan yang belum diputuskan"/>
    <CaseCard title="Perlu Verifikasi" metric={metrics?.needs_review} subtitle="Kasus yang belum jelas"/>
    {error?<div className="dmb-return-split-error" role="alert">{error}</div>:null}
   </>,slot):null}
 </div>;
}
