'use client';
import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import ShopeeOrderReturnSplit from './shopee-order-return-split.jsx';
import './shopee-return-review-export.css';

const months=Array.from({length:12},(_,i)=>String(i+1).padStart(2,'0'));
function readFilters(root){
 const selects=Array.from(root?.querySelectorAll('select')||[]);
 const byOptions=(fn)=>selects.find(el=>fn(Array.from(el.options).map(x=>x.value),el));
 const monthSelect=byOptions(values=>values.length===12&&values.every((x,i)=>x===months[i]));
 const yearSelect=byOptions(values=>values.length>=2&&values.every(x=>/^20\d\d$/.test(x)));
 const reasonSelect=byOptions((values,el)=>/semua alasan pembatalan/i.test(el.options[0]?.textContent||''));
 const period=monthSelect&&yearSelect?yearSelect.value+'-'+monthSelect.value:null;
 return {
  month:/^20\d\d-(0[1-9]|1[0-2])$/.test(period||'')?period:null,
  reason:reasonSelect?.value||''
 };
}
export default function ShopeeOrdersWithReturnReviewExport(){
 const root=useRef(null);
 const [noticeTarget,setNoticeTarget]=useState(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 useEffect(()=>{
  const host=root.current;if(!host)return;
  let alive=true,queued=false;
  const sync=()=>{
   if(!alive)return;
   const notice=host.querySelector('.sh-return-review-note');
   if(!notice){setNoticeTarget(previous=>previous===null?previous:null);return;}
   let target=Array.from(notice.children).find(el=>el.classList?.contains('sh-review-export-slot'));
   if(!target){
    target=document.createElement('div');
    target.className='sh-review-export-slot';
    notice.appendChild(target);
   }
   setNoticeTarget(previous=>previous===target?previous:target);
  };
  const schedule=()=>{
   if(!alive||queued)return;
   queued=true;
   queueMicrotask(()=>{queued=false;sync()});
  };
  sync();
  const observer=new MutationObserver(schedule);
  observer.observe(host,{childList:true,subtree:true});
  return()=>{alive=false;observer.disconnect();};
 },[]);
 async function download(){
  if(busy)return;
  const filters=readFilters(root.current);
  if(!filters.month){
   setError('Filter bulan dan tahun Shopee tidak terbaca. Coba refresh halaman.');return;
  }
  setBusy(true);setError('');
  try{
   const params=new URLSearchParams({month:filters.month});
   if(filters.reason)params.set('cancellation_reason',filters.reason);
   const response=await fetch('/api/shopee/return-review-export?'+params.toString(),{
    method:'GET',cache:'no-store',credentials:'same-origin'
   });
   if(!response.ok){
    let message='Gagal mengunduh daftar retur perlu verifikasi.';
    try{const result=await response.json();if(result?.error)message=result.error}catch{}
    throw new Error(message);
   }
   const blob=await response.blob();
   if(!blob.size)throw new Error('File ekspor kosong.');
   const url=URL.createObjectURL(blob);
   const a=document.createElement('a');
   a.href=url;a.download='Shopee_ID_Retur_Perlu_Verifikasi_'+filters.month+'.xlsx';
   document.body.appendChild(a);a.click();a.remove();
   setTimeout(()=>URL.revokeObjectURL(url),5000);
  }catch(e){setError(e?.message||'Gagal mengunduh daftar retur.')}
  finally{setBusy(false)}
 }
 return <div ref={root} className="sh-review-export-root">
  <ShopeeOrderReturnSplit/>
  {noticeTarget?.isConnected?createPortal(
   <div className="sh-review-export-actions">
    <button type="button" className="sh-review-export-button" disabled={busy} onClick={download}>
     <span aria-hidden="true">↓</span>{busy?'Menyiapkan file...':'Download Daftar Perlu Verifikasi (Excel)'}
    </button>
    <span className="sh-review-export-caption">Per SKU bermasalah · No. Pesanan dan Resi dalam format Text · Mengikuti bulan dan filter</span>
    {error?<span role="alert" className="sh-review-export-error">{error}</span>:null}
   </div>,noticeTarget
  ):null}
 </div>;
}
