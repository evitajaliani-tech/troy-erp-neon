'use client';
import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import MarketUploadOriginal from './market-upload-original.jsx';
import './market-upload-pagination.css';

const PAGE_SIZE=5;
const fmt=v=>Number(v||0).toLocaleString('id-ID');

// Display-only pagination for Smart Import "Contoh perubahan dan konflik".
// Keep the original uploader mounted, unmodified and responsible for validation,
// file transfer, preview conflicts and database commit.
export default function MarketUpload(props){
 const [snapshot,setSnapshot]=useState(null);
 const [page,setPage]=useState(1);
 const previous=useRef('');
 useEffect(()=>{
  const root=document.querySelector('.mp-import-shell .mp-upload')||
             document.querySelector('.mp-merged .mp-upload');
  if(!root)return;
  let active=true,pending=false;
  function sync(){
   if(!active)return;
   const original=root.querySelector('.mp-preview .mp-scroll > table');
   const holder=original?.parentElement;
   if(!original||!holder){
    if(previous.current!==''){
     previous.current='';
     setSnapshot(null);
     setPage(1);
    }
    return;
   }
   const header=Array.from(original.querySelectorAll('thead th')).map(el=>(el.textContent||'').trim().toLowerCase());
   // Only replace the known five-column example table. Other upload tables
   // (including detailed validations) are left as originally rendered.
   if(!header.includes('nomor pesanan') || !header.includes('status lama') || !header.includes('status excel'))return;
   const rows=Array.from(original.querySelectorAll('tbody > tr')).map(tr=>{
    const cells=Array.from(tr.querySelectorAll('td')).map(td=>(td.textContent||'').trim());
    const values=cells.length>=5?cells:['TikTok / Tokopedia',...cells];
    return {
     channel:values[0]||'—',
     orderNo:values[1]||'—',
     oldStatus:values[2]||'—',
     excelStatus:values[3]||'—',
     result:values[4]||'—'
    };
   });
   const signature=JSON.stringify(rows);
   if(signature===previous.current)return;
   previous.current=signature;
   setSnapshot({holder,rows});
   setPage(1);
  }
  function schedule(){
   if(pending)return;
   pending=true;
   queueMicrotask(()=>{pending=false;sync()});
  }
  sync();
  const observer=new MutationObserver(schedule);
  observer.observe(root,{subtree:true,childList:true,characterData:true});
  return()=>{active=false;observer.disconnect()};
 },[]);
 const length=snapshot?.rows?.length||0;
 const pages=Math.max(1,Math.ceil(length/PAGE_SIZE));
 const index=Math.min(page,pages);
 const start=(index-1)*PAGE_SIZE;
 const rows=(snapshot?.rows||[]).slice(start,start+PAGE_SIZE);
 return <>
  <MarketUploadOriginal {...props}/>
  {snapshot?.holder?.isConnected&&length>0?createPortal(
   <div className="mp-compact-example-preview">
    <table className="mp-table mp-compact-example-table" aria-label="Pratinjau Smart Import TikTok Tokopedia, lima pesanan per halaman">
     <thead><tr>
      <th>Channel</th><th>Nomor Pesanan</th><th>Status Lama</th><th>Status Excel</th><th>Hasil</th>
     </tr></thead>
     <tbody>{rows.map((r,i)=><tr key={r.channel+'-'+r.orderNo+'-'+(start+i)}>
      <td><span className={'mp-compact-channel '+(r.channel.toLowerCase().includes('tokopedia')?'is-tokopedia':'')}>{r.channel}</span></td>
      <td className="mp-compact-order">{r.orderNo}</td>
      <td>{r.oldStatus}</td>
      <td>{r.excelStatus}</td>
      <td><span className="mp-compact-outcome">{r.result}</span></td>
     </tr>)}</tbody>
    </table>
    <div className="mp-compact-example-pager">
     <span>Menampilkan {fmt(start+1)}–{fmt(Math.min(start+PAGE_SIZE,length))} dari {fmt(length)} contoh</span>
     <div className="mp-compact-example-pager-buttons">
      <button type="button" onClick={()=>setPage(n=>Math.max(1,n-1))} disabled={index===1}>Sebelumnya</button>
      <span>Halaman {index} dari {pages}</span>
      <button type="button" onClick={()=>setPage(n=>Math.min(pages,n+1))} disabled={index===pages}>Berikutnya</button>
     </div>
    </div>
   </div>,snapshot.holder
  ):null}
 </>;
}
