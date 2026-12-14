'use client';
import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import ShopeeUploadOriginal from './shopee-upload-original.jsx';
import './shopee-upload-preview-paging.css';

const PER_PAGE=5;
const formatCount=(v)=>Number(v||0).toLocaleString('id-ID');

export default function ShopeeUpload(props){
 const rootRef=useRef(null);
 const [preview,setPreview]=useState(null);
 const [page,setPage]=useState(1);
 const lastSignature=useRef('');
 useEffect(()=>{
  const root=rootRef.current;
  if(!root)return;
  let active=true;
  let syncPending=false;
  function sync(){
   if(!active)return;
   const source=root.querySelector('.sh-smart-examples .sh-table-scroll > table');
   const holder=source?.parentElement;
   if(!source||!holder){
    if(lastSignature.current!==''){
     lastSignature.current='';
     setPreview(null);
     setPage(1);
    }
    return;
   }
   // Do not modify the original table or the Smart Import engine. It remains
   // mounted and owned by React; the compact read-only view renders beside it.
   const rows=Array.from(source.querySelectorAll('tbody > tr')).map(tr=>{
    const values=Array.from(tr.querySelectorAll('td')).map(cell=>(cell.textContent||'').trim());
    return {
     orderNo:values[0]||'—',
     oldStatus:values[1]||'—',
     excelStatus:values[2]||'—',
     result:values[3]||'—'
    };
   });
   const signature=JSON.stringify(rows);
   if(signature===lastSignature.current)return;
   lastSignature.current=signature;
   setPreview({holder,rows});
   setPage(1);
  }
  function scheduleSync(){
   if(syncPending)return;
   syncPending=true;
   queueMicrotask(()=>{
    syncPending=false;
    sync();
   });
  }
  sync();
  const observer=new MutationObserver(scheduleSync);
  observer.observe(root,{subtree:true,childList:true,characterData:true});
  return()=>{active=false;observer.disconnect()};
 },[]);
 const total=preview?.rows?.length||0;
 const maxPage=Math.max(1,Math.ceil(total/PER_PAGE));
 const displayPage=Math.min(page,maxPage);
 const first=(displayPage-1)*PER_PAGE;
 const visibleRows=(preview?.rows||[]).slice(first,first+PER_PAGE);
 return <div ref={rootRef} className="sh-smart-compact-preview">
  <ShopeeUploadOriginal {...props}/>
  {preview?.holder && total>0?createPortal(
   <div className="sh-compact-preview-table">
    <table className="sh-data-table sh-compact-table" aria-label="Pratinjau status Shopee ID: lima pesanan per halaman">
     <thead><tr>
      <th>Channel</th>
      <th>Nomor Pesanan</th>
      <th>Status Lama</th>
      <th>Status Excel</th>
      <th>Hasil</th>
     </tr></thead>
     <tbody>{visibleRows.map((row,index)=><tr key={row.orderNo+'-'+(first+index)}>
      <td><span className="sh-preview-channel">Shopee ID</span></td>
      <td className="sh-preview-order">{row.orderNo}</td>
      <td className="sh-preview-status">{row.oldStatus}</td>
      <td className="sh-preview-status">{row.excelStatus}</td>
      <td><span className="sh-preview-result">{row.result}</span></td>
     </tr>)}</tbody>
    </table>
    <div className="sh-preview-pager">
     <span>Menampilkan {formatCount(first+1)}–{formatCount(Math.min(first+PER_PAGE,total))} dari {formatCount(total)} contoh</span>
     <div className="sh-preview-pager-actions">
      <button type="button" disabled={displayPage<=1} onClick={()=>setPage(n=>Math.max(1,n-1))}>Sebelumnya</button>
      <span>Halaman {displayPage} dari {maxPage}</span>
      <button type="button" disabled={displayPage>=maxPage} onClick={()=>setPage(n=>Math.min(maxPage,n+1))}>Berikutnya</button>
     </div>
    </div>
   </div>,preview.holder):null}
 </div>;
}