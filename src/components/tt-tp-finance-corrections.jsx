'use client';
import {useEffect,useRef,useState} from 'react';
import {useSearchParams} from 'next/navigation';
import MarketplaceChoice,{SHOPEE,TIKTOK} from './marketplace-choice.jsx';
import FinanceComponentTree from './tt-tp-finance-component-tree.jsx';
import ShopeeFinanceMonth from './shopee-finance-month.jsx';
import TTFinanceMonth from './tt-tp-finance-month.jsx';

const money=value=>'Rp'+Math.abs(Number(value||0)).toLocaleString('id-ID',{maximumFractionDigits:2});
const signed=value=>Number(value)<0?'-'+money(value):Number(value)>0?'+'+money(value):money(value);
const date=value=>{
 if(!value)return '—';
 const raw=String(value).slice(0,10).replaceAll('/','-');
 return /^\d{4}-\d{2}-\d{2}$/.test(raw)?raw.split('-').reverse().join('/'):String(value);
};
function EventDetail({event,index,prefix,shopee}){
 const fields=shopee?[
  ['Jenis transaksi',event.transactionType],
  ['Tanggal pesanan',date(event.orderSourceDate)],
  ['Posisi sumber',event.sheetName+' · baris '+event.excelRowNumber],
  ['Tanggal dana dilepas',date(event.sourcePaymentDate)],
  ...(event.adjustmentDate?[['Tanggal penyesuaian',date(event.adjustmentDate)]]:[]),
  ...(event.reason?[['Alasan penyesuaian',event.reason]]:[])
 ]:[
  ['ID Pesanan/Penyesuaian',event.sourceTransactionId],
  ['Jenis transaksi sumber',event.transactionType],
  ['Posisi sumber',event.sheetName+' · baris '+event.excelRowNumber],
  ['Tanggal pada baris Income',date(event.orderSourceDate)]
 ];
 return <details className="ttc-event" open={index===0?true:undefined}>
  <summary className="ttc-event-head">
   <span className="ttc-expand-icon" aria-hidden="true">▸</span>
   <span className="ttc-event-name"><strong>{prefix} {index+1} · {event.label}</strong>
    <small>{event.fileName||'Sumber Income'}{event.sourcePaymentDate&&' · '+date(event.sourcePaymentDate)}</small>
   </span>
   <strong className="ttc-event-net">{signed(event.net)}</strong>
  </summary>
  <div className="ttc-event-body">
   <div className="ttc-detail-meta">{fields.map(([label,value])=><div key={label}><span>{label}</span><strong>{value||'—'}</strong></div>)}</div>
   <FinanceComponentTree tree={event.componentTree} heading={shopee?'Komponen Keuangan Shopee ID':'Detail Komponen Keuangan – Seller Center'}
      warning={shopee?'Selisih komponen terhadap neto sumber sebesar '+signed(event.gap)+'. Periksa file Penghasilan.':undefined}/>
   {event.recovered&&<p className="ttc-notice">Rincian Gratis Ongkir XTRA dilengkapi dari Seller Fee.</p>}
   {shopee&&event.compensation!==0&&<p className="ttc-notice">Kompensasi pada sumber {signed(event.compensation)}. Nilai ini sudah diperhitungkan dalam dana neto.</p>}
  </div>
 </details>;
}

function OrderResult({data,shopee}){
 const correction=shopee?'Penyesuaian':'Koreksi';
 const sections=[
  ['Transaksi Utama','Transaksi',data.primary,data.primaryTotals.net],
  [shopee?'Penyesuaian':'Kumpulan Koreksi',correction,data.corrections,data.correctionTotals.net]
 ];
 return <>
  <section className="ttc-order-card">
   <div className="ttc-order-top"><div><small>Nomor pesanan terkait</small><h2>{data.orderNo}</h2></div>
    <span className="ttc-chip">{shopee?'Shopee ID':data.channels?.map(c=>c==='TIKTOK_ID'?'TikTok':'Tokopedia').join(' & ')||'—'}</span>
   </div>
   <div className="ttc-order-meta">
    <span>Tanggal pesanan asli <b>{date(data.originalOrderDate)}</b></span>
    <span>Jumlah transaksi <b>{data.eventCount}</b></span>
    <span>{correction} <b>{data.correctionCount}</b></span>
    <span>Status periode <b>{data.periodStatuses?.join(', ')||'—'}</b></span>
   </div>
   <div className="ttc-totals">
    <div><small>Transaksi utama (net)</small><strong>{signed(data.primaryTotals.net)}</strong></div>
    <div><small>{shopee?'Total penyesuaian (net)':'Total kumpulan koreksi (net)'}</small><strong>{signed(data.correctionTotals.net)}</strong></div>
    <div><small>{shopee?'Total Penghasilan':'Total dana penyelesaian'}</small><strong>{signed(data.totals.net)}</strong></div>
   </div>
   {!shopee&&<p className="ttc-notice">Pratinjau dari file Income. Transaksi belum diposting ke Laba Rugi atau Buku Besar.</p>}
  </section>
  {!data.uniqueEvents&&<p role="alert" className="ttc-error">Ada posisi baris transaksi duplikat. Periksa sumber sebelum menggunakan total.</p>}
  {!data.allReconciled&&<p role="alert" className="ttc-error">Ada transaksi dengan komponen nominal belum cocok.</p>}
  {sections.map(([title,prefix,events,net])=><section className="ttc-section" key={title}>
   <div className="ttc-section-title"><h2>{title}</h2><span>{events.length} transaksi</span></div>
   {!events.length&&<p className="ttc-muted">Tidak ada {title.toLowerCase()} terkait pada file Income.</p>}
   {events.map((event,index)=><EventDetail key={event.id} event={event} index={index} prefix={prefix} shopee={shopee}/>)}
   <div className="ttc-group-sum"><span>Subtotal {title.toLowerCase()}</span><strong>{signed(net)}</strong></div>
  </section>)}
  <div className="ttc-final"><span>Total dana diterima seluruh transaksi</span><strong>{signed(data.totals.net)}</strong></div>
 </>;
}

function Lookup({shopee,orderNo,channel}){
 const [data,setData]=useState(null),[error,setError]=useState('');
 useEffect(()=>{
  const controller=new AbortController();
  const endpoint=shopee?'shopee-id-order':'tt-tp-income-order';
  const params=new URLSearchParams({orderNo});
  if(!shopee&&channel)params.set('channel',channel);
  fetch('/api/finance/'+endpoint+'?'+params,{signal:controller.signal,cache:'no-store'})
   .then(async r=>{const body=await r.json();if(!r.ok)throw Error(body.error||'Rincian gagal dimuat.');return body;})
   .then(body=>{if(!controller.signal.aborted)setData(body);})
   .catch(e=>{if(!controller.signal.aborted)setError(e.message);});
  return ()=>controller.abort();
 },[shopee,orderNo,channel]);
 if(error)return <p role="alert" className="ttc-error">{error}</p>;
 if(!data)return <p role="status" className="ttc-muted">Memuat transaksi...</p>;
 if(!data.eventCount)return <p role="status" className="ttc-section">Belum ada transaksi Income untuk pesanan {orderNo}. Periksa marketplace dan nomor pesanan.</p>;
 return <OrderResult data={data} shopee={shopee}/>;
}

export default function FinanceOrderDetail(){
 const params=useSearchParams();
 const market=params.get('marketplace')===TIKTOK?TIKTOK:SHOPEE;
 const shopee=market===SHOPEE;
 const orderNo=params.get('orderNo')||'';
 const channel=!shopee&&['TIKTOK_ID','TOKOPEDIA'].includes(params.get('channel'))?params.get('channel'):'';
 const [typed,setTyped]=useState(orderNo);
 const [error,setError]=useState(''),[retry,setRetry]=useState(0);
 const [browsed,setBrowsed]=useState(orderNo?null:market);
 const top=useRef(null);
 useEffect(()=>{
  setTyped(orderNo);setError('');
  if(!orderNo)setBrowsed(market);
 },[market,orderNo]);
 function filterIncome(changes){
  const p=new URLSearchParams(params.toString());
  for(const [key,value] of Object.entries(changes)){
   if(key!=='month'&&!value)p.delete(key);
   else p.set(key,String(value));
  }
  window.history.replaceState(null,'','/finance/rincian-keuangan?'+p);
 }
 function navigate(next,no='',scope=''){
  const p=new URLSearchParams({marketplace:next});
  if(next===TIKTOK&&market===next){
   for(const key of ['month','kind','offset'])if(params.has(key))p.set(key,params.get(key));
  }
  if(no)p.set('orderNo',no);
  if(scope)p.set('channel',scope);
  if(next===market&&no===orderNo&&scope===channel)setRetry(n=>n+1);
  else window.history.pushState(null,'','/finance/rincian-keuangan?'+p);
  setError('');setTyped(no);
 }
 function submit(e){
  e.preventDefault();
  const id=typed.trim().toUpperCase();
  if(shopee?!/^[A-Z0-9-]{8,50}$/.test(id):!/^\d{16,22}$/.test(id)){
   setError(shopee?'Masukkan nomor pesanan Shopee ID yang valid.':'Nomor pesanan TikTok atau Tokopedia harus terdiri dari 16–22 digit.');return;
  }
  navigate(market,id,channel);
 }
 function selectOrder(no){
  navigate(market,no,channel);
  top.current?.scrollIntoView({block:'start'});
 }
 return <div className="ttc-page" ref={top}>
  <header className="ttc-header">
   <div><h1>Rincian Keuangan {shopee?'Shopee ID':'TikTok–Tokopedia'}</h1>
    <p>{shopee?'Cari pencairan dan penyesuaian satu pesanan di seluruh periode penghasilan.':'Telusuri transaksi berdasarkan bulan pesanan dibuat atau cari nomor pesanan di seluruh periode Income.'}</p>
   </div>
  </header>
  <form className="ttc-search" onSubmit={submit}>
   <label>Nomor Pesanan
    <input value={typed} onChange={e=>setTyped(e.target.value)} inputMode={shopee?'text':'numeric'} maxLength={shopee?50:22}
     placeholder={shopee?'Masukkan nomor pesanan Shopee':'Masukkan nomor pesanan TikTok atau Tokopedia'} aria-label="Cari nomor pesanan" required/>
   </label>
   <MarketplaceChoice value={market} onChange={next=>navigate(next)}/>
   {!shopee&&<label>Channel dalam file
    <select value={channel} onChange={e=>filterIncome({channel:e.target.value,offset:0})}>
     <option value="">Semua channel</option><option value="TIKTOK_ID">TikTok</option><option value="TOKOPEDIA">Tokopedia</option>
    </select>
   </label>}
   <button type="submit">Cari Rincian</button>
  </form>
  {error&&<p role="alert" className="ttc-error">{error}</p>}
  {orderNo&&<button type="button" className="ttc-order-link ttc-back" onClick={()=>navigate(market,'',channel)}>Lihat daftar per bulan</button>}
  {orderNo&&<Lookup key={[market,orderNo,channel,retry].join(':')} orderNo={orderNo} channel={channel} shopee={shopee}/>}
  {(!orderNo||browsed===market)&&<div hidden={Boolean(orderNo)}>
   {shopee?<ShopeeFinanceMonth onSelect={selectOrder}/>:
    <TTFinanceMonth channel={channel} onSelect={selectOrder} onFilter={filterIncome}/>}
  </div>}
 </div>;
}
