'use client';
import {Fragment,useEffect,useState} from 'react';
import Link from 'next/link';

const money=n=>Number(n||0).toLocaleString('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0});
const number=n=>Number(n||0).toLocaleString('id-ID');
const date=x=>x?String(x).slice(0,10).split('-').reverse().join('/'):'—';
const labels={
 NORMAL:['Selesai Normal','Satu transaksi utama; tidak ada indikasi retur atau koreksi.'],
 SAMPLE:['Selesai Sample Gratis','Produk dan total pembayaran Rp0; dikenakan biaya terkait sample.'],
 CORRECTION:['Selesai dengan Koreksi Income','Beberapa baris berjenis Pesanan untuk satu ID pesanan.'],
 ADJUSTMENT:['Selesai dengan Penyesuaian','Ada jenis transaksi penyesuaian resmi marketplace.'],
 RETURN_REFUND:['Selesai Retur / Refund','Didukung jumlah retur atau catatan refund dari Income.'],
 REVIEW:['Selesai Perlu Verifikasi','Income belum ada, bukti retur belum jelas, atau pola keuangan perlu ditelusuri.']
};
const keys=Object.keys(labels);
const channelName=c=>c==='TOKOPEDIA'?'Tokopedia':c==='TIKTOK_ID'?'TikTok':c;
function Tag({children}){return <span className="sf-type">{children}</span>;}
export default function CompletedIncomeBreakdown({year,month,channel,refresh=0,embedded=false}){
 const [open,setOpen]=useState(embedded);
 const [data,setData]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [chosen,setChosen]=useState(null),[offset,setOffset]=useState(0),[order,setOrder]=useState(''),[applied,setApplied]=useState('');
 const [details,setDetails]=useState(null),[detailBusy,setDetailBusy]=useState(false),[detailError,setDetailError]=useState('');
 const [expanded,setExpanded]=useState(null);
 useEffect(()=>{
  const controller=new AbortController();
  setBusy(true);setError('');setData(null);
  const search=new URLSearchParams({kind:'summary',year:String(year),month:String(month),channel});
  fetch('/api/finance/tt-tp-completed-breakdown?'+search,{signal:controller.signal,cache:'no-store'})
   .then(async r=>{const body=await r.json();if(!r.ok)throw Error(body.error||'Gagal mengambil kategori');return body;})
   .then(setData).catch(e=>{if(e.name!=='AbortError')setError(e.message||'Gagal mengambil kategori');})
   .finally(()=>{if(!controller.signal.aborted)setBusy(false);});
  return ()=>controller.abort();
 },[year,month,channel,refresh]);
 useEffect(()=>{setChosen(null);setDetails(null);setOrder('');setApplied('');setOffset(0);setExpanded(null);},[year,month,channel]);
 useEffect(()=>{
  if(!open||chosen==null)return;
  const controller=new AbortController();
  setDetailBusy(true);setDetailError('');
  const params=new URLSearchParams({kind:'list',year:String(year),month:String(month),channel,
   category:chosen,offset:String(offset),order:applied});
  fetch('/api/finance/tt-tp-completed-breakdown?'+params,{signal:controller.signal,cache:'no-store'})
   .then(async r=>{const body=await r.json();if(!r.ok)throw Error(body.error||'Gagal mengambil rincian');return body;})
   .then(setDetails).catch(e=>{if(e.name!=='AbortError'){setDetails(null);setDetailError(e.message||'Gagal mengambil rincian');}})
   .finally(()=>{if(!controller.signal.aborted)setDetailBusy(false);});
  return ()=>controller.abort();
 },[year,month,channel,refresh,open,chosen,offset,applied]);
 const cats=data?.categories||{};
 const count=keys.reduce((n,k)=>n+Number(cats[k]?.orders||0),0);
 function choose(k){setOpen(true);setChosen(k);setOffset(0);setDetails(null);setApplied('');setOrder('');setExpanded(null);}
 return <section className={embedded?"sf-completed-breakdown":"sf-section sf-completed-breakdown"} aria-label="Rincian Pesanan Selesai TikTok Tokopedia">
   <div className="sf-section-head">
    <div>{!embedded&&<h3>Rincian Pesanan Selesai</h3>}<p>Setiap nomor pesanan hanya dihitung satu kali dalam kategori utama. Koreksi dan penyesuaian tetap dapat muncul sebagai penanda tambahan.</p></div>
    {!embedded&&<button type="button" className="sf-secondary-button" onClick={()=>setOpen(v=>!v)} aria-expanded={open} aria-controls="sf-completed-details">
     {open?'Tutup rincian':'Buka rincian'}
    </button>}
   </div>
   {error&&<p className="mf-error" role="alert">{error}</p>}
   {busy&&<p className="sf-loading" role="status">Menghitung klasifikasi pesanan selesai...</p>}
   {data&&<Fragment>
    <div className="sf-completed-total">
     <div><span>Pesanan Selesai (unik)</span><strong>{number(data.totalCompleted)}</strong><small>Master Pesanan · {year}-{String(month).padStart(2,'0')}</small></div>
     <div><span>Hasil pengelompokan</span><strong>{number(count)}</strong><small>{count===Number(data.totalCompleted)?'Sesuai: tidak ada perhitungan ganda':'Jumlah kategori belum sesuai'}</small></div>
     <div><span>Penanda tambahan</span><strong>{number(data.signals?.withCorrections||0)} koreksi</strong><small>{number(data.signals?.withAdjustments||0)} penyesuaian resmi</small></div>
    </div>
    <div id="sf-completed-details" hidden={!open}>
     <div className="sf-completed-grid">
      {keys.map(k=><button type="button" key={k}
        className={'sf-completed-item'+(chosen===k?' is-selected':'')}
        onClick={()=>choose(k)} aria-pressed={chosen===k}>
        <span>{labels[k][0]}</span><strong>{number(cats[k]?.orders||0)}</strong>
        <small>{labels[k][1]}</small>
       </button>)}
     </div>
     <p className="sf-completed-footnote">Prioritas: Retur/Refund terkonfirmasi → Sample Gratis → penyesuaian resmi → koreksi baris Pesanan → normal. Pengajuan retur tanpa bukti aktual masuk Perlu Verifikasi. Pesanan dengan lebih dari satu kondisi tetap dihitung satu kali; penanda tambahannya tidak dijumlahkan.</p>
     {chosen&&<div className="sf-completed-results">
      <div className="sf-section-head"><div><h3>{labels[chosen][0]}</h3><p>{labels[chosen][1]}</p></div><Tag>{number(details?.total??cats[chosen]?.orders??0)} pesanan</Tag></div>
      <form className="sf-search sf-completed-search" onSubmit={e=>{e.preventDefault();setApplied(order.trim());setOffset(0);setExpanded(null);}}>
       <label htmlFor="sf-completed-search-order">Cari nomor pesanan</label>
       <div><input id="sf-completed-search-order" inputMode="numeric" value={order} onChange={e=>setOrder(e.target.value)} placeholder="Masukkan nomor pesanan..." />
        <button type="submit">Cari</button></div>
      </form>
      {detailBusy&&<p className="sf-loading">Memuat nomor pesanan...</p>}
      {detailError&&<p className="mf-error" role="alert">{detailError}</p>}
      {details&&!detailBusy&&<Fragment>
       <div className="sf-table-scroll"><table className="sf-table sf-completed-table">
        <thead><tr>{['Nomor pesanan','Tanggal dibuat','Channel','Baris Income','Jenis transaksi asli','Penanda tambahan','Pendapatan','Biaya','Penyesuaian','Dana neto','Rincian'].map(x=><th key={x}>{x}</th>)}</tr></thead>
        <tbody>{(details.orders||[]).length===0?<tr><td colSpan={11} className="sf-empty">Tidak ada nomor pesanan yang cocok.</td></tr>:
         details.orders.map(item=><Fragment key={item.channel_code+':'+item.order_no}><tr>
          <td className="sf-order-no">{item.order_no}</td><td>{date(item.order_created_date)}</td><td>{channelName(item.channel_code)}</td>
          <td>{number(item.income_rows)}</td><td>{item.transaction_types||'Tidak ada Income'}</td>
          <td>{item.has_pesanan_corrections&&<Tag>Ada Koreksi</Tag>} {item.has_adjustment&&<Tag>Ada Penyesuaian</Tag>} {item.is_sample&&<Tag>Sample</Tag>} {item.has_return_request&&<Tag>Pengajuan Retur</Tag>}</td>
          <td className={'sf-num'+(Number(item.gross)<0?' sf-negative':'')}>{money(item.gross)}</td><td className={'sf-num'+(Number(item.fees)<0?' sf-negative':'')}>{money(item.fees)}</td>
          <td className={'sf-num'+(Number(item.adjustments)<0?' sf-negative':'')}>{money(item.adjustments)}</td><td className={'sf-num'+(Number(item.net)<0?' sf-negative':'')}>{money(item.net)}</td>
          <td><button type="button" className="sf-detail-button" aria-expanded={expanded===item.order_no} onClick={()=>setExpanded(v=>v===item.order_no?null:item.order_no)}>{expanded===item.order_no?'Tutup':'Buka'}</button></td>
         </tr>
         {expanded===item.order_no&&<tr><td colSpan={11} className="sf-details-cell">
          <p><strong>Status Master:</strong> {item.source_status||'—'} · <strong>Pengajuan retur:</strong> {item.cancellation_return_type||'Tidak ada'} · <strong>Qty retur:</strong> {number(item.returned_qty)} · <strong>Baris jenis Pesanan:</strong> {number(item.pesanan_rows)} · <strong>Baris penyesuaian:</strong> {number(item.adjustment_rows)}</p>
          <Link href={'/finance/rincian-keuangan?marketplace=tiktok-tokopedia&orderNo='+encodeURIComponent(item.order_no)+'&channel='+encodeURIComponent(item.channel_code)+'&month='+year+'-'+String(month).padStart(2,'0')}>Lihat seluruh transaksi Income dan komponen keuangan</Link>
         </td></tr>}</Fragment>)}</tbody></table></div>
       <div className="sf-pagination"><span>{details.total?number(offset+1)+'–'+number(Math.min(offset+25,details.total)):'0'} dari {number(details.total)} pesanan</span>
        <div><button type="button" disabled={offset===0} onClick={()=>{setOffset(v=>Math.max(0,v-25));setExpanded(null);}}>Sebelumnya</button>
         <button type="button" disabled={offset+25>=details.total} onClick={()=>{setOffset(v=>v+25);setExpanded(null);}}>Berikutnya</button></div></div>
      </Fragment>}
     </div>}
    </div>
   </Fragment>}
 </section>;
}

