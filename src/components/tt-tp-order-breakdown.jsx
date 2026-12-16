'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
const num=n=>Number(n||0).toLocaleString('id-ID');
const money=n=>n==null?'—':Number(n).toLocaleString('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0});
const date=x=>x?String(x).slice(0,10).split('-').reverse().join('/'):'—';
const channelName=c=>c==='TIKTOK_ID'?'TikTok':c==='TOKOPEDIA'?'Tokopedia':c;
export default function OrderBreakdown({year,month,channel,refresh,mode}){
 const [status,setStatus]=useState(''),[query,setQuery]=useState(''),[search,setSearch]=useState(''),[offset,setOffset]=useState(0);
 const [data,setData]=useState(null),[busy,setBusy]=useState(true),[error,setError]=useState('');
 const adjustment=mode==='adjustment',sample=mode==='sample';
 useEffect(()=>{
  const controller=new AbortController();setBusy(true);setError('');
  const params=new URLSearchParams({year:String(year),month:String(month),channel,mode,status,order:search,offset:String(offset)});
  fetch('/api/finance/tt-tp-order-breakdown?'+params,{signal:controller.signal,cache:'no-store'})
   .then(async r=>{const body=await r.json();if(!r.ok)throw Error(body.error||'Rincian gagal dimuat');return body;})
   .then(setData).catch(e=>{if(e.name!=='AbortError'){setError(e.message);setData(null);}})
   .finally(()=>{if(!controller.signal.aborted)setBusy(false);});
  return ()=>controller.abort();
 },[year,month,channel,refresh,mode,status,search,offset]);
 const statuses=data?.statuses||[];
 const columns=['Nomor pesanan','Tanggal pesanan','Marketplace','Status Master','Jenis transaksi Income','Baris Income',...(sample?['Verifikasi sample','Ongkir']:[]),...(adjustment?[]:['Pendapatan']),adjustment?'Dana neto penyesuaian':'Dana neto','Detail'];
 return <div className="sf-tt-order-breakdown">
  <p className="sf-completed-footnote">{adjustment?'Penyesuaian resmi dari Income (ORDER_ADJUSTMENT), lintas status Master. Nilai neto hanya dari baris penyesuaian, bukan seluruh transaksi pesanan. Termasuk pesanan Selesai dan Dibatalkan; jangan menjumlahkan kategori ini dengan kategori status.':'Satu baris per nomor pesanan di Master. Data Income mengikuti bulan pesanan dibuat; tanda — berarti belum memiliki Income.'}</p>
  {statuses.length>0&&<div className="sf-tt-status-grid">
   <button type="button" aria-pressed={!status} onClick={()=>{setStatus('');setOffset(0)}}><span>Semua status</span><strong>{num(statuses.reduce((n,s)=>n+Number(s.orders),0))}</strong>{adjustment&&<small>{num(statuses.reduce((n,s)=>n+Number(s.income_rows),0))} baris · {money(statuses.reduce((n,s)=>n+Number(s.net||0),0))}</small>}</button>
   {statuses.map(s=><button key={s.source_status} type="button" aria-pressed={status===s.source_status} onClick={()=>{setStatus(s.source_status);setOffset(0)}}><span>{s.source_status}</span><strong>{num(s.orders)}</strong>{adjustment&&<small>{num(s.income_rows)} baris · {money(s.net)}</small>}</button>)}
  </div>}
  <div className="sf-filters"><label>Status Master<select value={status} onChange={e=>{setStatus(e.target.value);setOffset(0)}}><option value="">Semua status</option>{statuses.map(s=><option key={s.source_status}>{s.source_status}</option>)}</select></label>
   <form className="sf-search" onSubmit={e=>{e.preventDefault();setSearch(query.trim());setOffset(0)}}>
    <label htmlFor="sf-tt-breakdown-search">Nomor pesanan</label><div><input id="sf-tt-breakdown-search" inputMode="numeric" pattern="[0-9]{0,22}" maxLength={22} value={query} onChange={e=>setQuery(e.target.value)} placeholder="Cari nomor pesanan..."/><button type="submit">Cari</button></div>
   </form></div>
  {error&&<p className="mf-error" role="alert">{error}</p>}
  {busy&&<p className="sf-loading" role="status">Memuat rincian pesanan...</p>}
  {!busy&&data&&<>
   <div className="sf-table-scroll"><table className="sf-table sf-tt-order-breakdown-table">
    <thead><tr>{columns.map((c,i)=><th key={c} className={i===0||i===4?'sf-left':(c==='Ongkir'||c==='Pendapatan'||c.startsWith('Dana neto'))?'sf-num':'sf-center'}>{c}</th>)}</tr></thead>
    <tbody>{!data.orders?.length?<tr><td colSpan={columns.length} className="sf-empty">Tidak ada pesanan yang cocok.</td></tr>:data.orders.map(r=><tr key={r.channel_code+':'+r.order_no}>
     <td className="sf-order-no sf-left">{r.order_no}</td><td className="sf-center">{date(r.order_created_date)}</td><td className="sf-center">{channelName(r.channel_code)}</td><td className="sf-center">{r.source_status}</td>
     <td className="sf-left">{r.transaction_types||'Belum ada Income'}</td><td className="sf-center">{num(r.income_rows)}</td>
     {sample&&<><td className="sf-center">{r.finance_status}</td><td className={'sf-num'+(Number(r.shipping)<0?' sf-negative':'')}>{money(r.shipping)}</td></>}
     {!adjustment&&<td className={'sf-num'+(Number(r.gross)<0?' sf-negative':'')}>{money(r.gross)}</td>}
     <td className={'sf-num'+(Number(r.net)<0?' sf-negative':'')}>{money(r.net)}</td>
     <td className="sf-center">{r.income_rows>0?<Link className="sf-detail-button" href={'/finance/rincian-keuangan?marketplace=tiktok-tokopedia&orderNo='+encodeURIComponent(r.order_no)+'&channel='+encodeURIComponent(r.channel_code)+'&month='+year+'-'+String(month).padStart(2,'0')+(adjustment?'&kind=adjustments':'')}>Lihat Income</Link>:'—'}</td>
    </tr>)}</tbody>
   </table></div>
   <div className="sf-pagination"><span>{data.total?num(offset+1)+'–'+num(Math.min(offset+25,data.total)):'0'} dari {num(data.total)} pesanan</span><div><button type="button" disabled={!offset} onClick={()=>setOffset(v=>Math.max(0,v-25))}>Sebelumnya</button><button type="button" disabled={offset+25>=data.total} onClick={()=>setOffset(v=>v+25)}>Berikutnya</button></div></div>
  </>}
 </div>;
}
