'use client';
import {useEffect,useRef,useState} from 'react';
import {useSearchParams} from 'next/navigation';
import MarketplaceChoice,{SHOPEE,SHOPEE_MY,SHOPEE_SG,TIKTOK} from './marketplace-choice.jsx';
import FinanceComponentTree from './tt-tp-finance-component-tree.jsx';
import ShopeeSgFinanceMonth,{ShopeeSgFinanceLookup} from './shopee-sg-finance-month.jsx';
import ShopeeMyFinanceMonth,{ShopeeMyFinanceLookup} from './shopee-my-finance-month.jsx';
import ShopeeFinanceMonth from './shopee-finance-month.jsx';
import TTFinanceMonth from './tt-tp-finance-month.jsx';
import {initialMonth,OrderMonthInput} from './finance-month-controls.jsx';
import {validOrderMonth} from '../lib/finance-order-month.mjs';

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
    <span>Tanggal pesanan asli <b>{date(data.originalOrderDate)}{!shopee&&data.originalOrderTime&&' '+data.originalOrderTime.slice(0,8)}</b></span>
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

function Lookup({shopee,orderNo,channel,month,onLegacyMonth}){
 const [data,setData]=useState(null),[error,setError]=useState('');
 useEffect(()=>{
  const controller=new AbortController();
  const endpoint=shopee?'shopee-id-order':'tt-tp-income-order';
  const params=new URLSearchParams({orderNo});
  if(month)params.set('month',month);
  if(!shopee&&channel)params.set('channel',channel);
  fetch('/api/finance/'+endpoint+'?'+params,{signal:controller.signal,cache:'no-store'})
   .then(async r=>{const body=await r.json();if(!r.ok)throw Error(body.error||'Rincian gagal dimuat.');return body;})
   .then(body=>{
    if(controller.signal.aborted)return;
    const original=body.originalOrderDate?.slice(0,7);
    if(!month&&validOrderMonth(original))onLegacyMonth(original);
    setData(body);
   })
   .catch(e=>{if(!controller.signal.aborted)setError(e.message);});
  return ()=>controller.abort();
 },[shopee,orderNo,channel,month,onLegacyMonth]);
 if(error)return <p role="alert" className="ttc-error">{error}</p>;
 if(!data)return <p role="status" className="ttc-muted">Memuat transaksi...</p>;
 if(!data.eventCount)return <p role="status" className="ttc-section">Tidak ada transaksi untuk pesanan {orderNo}{month?' pada bulan pesanan yang dipilih':' dalam periode laporan'}. Periksa bulan pesanan dibuat, marketplace, dan nomor pesanan.</p>;
 return <OrderResult data={data} shopee={shopee}/>;
}

export default function FinanceOrderDetail(){
 const params=useSearchParams();
 const market=params.get('marketplace')===TIKTOK?TIKTOK:params.get('marketplace')===SHOPEE_MY?SHOPEE_MY:params.get('marketplace')===SHOPEE_SG?SHOPEE_SG:SHOPEE;
 const sg=market===SHOPEE_SG;
 const my=market===SHOPEE_MY||sg;
 const ExportLookup=sg?ShopeeSgFinanceLookup:ShopeeMyFinanceLookup;
 const ExportMonth=sg?ShopeeSgFinanceMonth:ShopeeMyFinanceMonth;
 const shopee=market===SHOPEE;
 const orderNo=params.get('orderNo')||'';
 // A channel on a specific order link identifies that row only. The list and
 // manual searches always cover both channels of the same Seller Center.
 const linkedChannel=params.get('orderChannel')||params.get('channel');
 const orderChannel=market===TIKTOK&&orderNo&&['TIKTOK_ID','TOKOPEDIA'].includes(linkedChannel)?linkedChannel:'';
 const [defaultMonth,setDefaultMonth]=useState(initialMonth);
 const month=params.get('month')??defaultMonth;
 const valid=validOrderMonth(month);
 const kind=['adjustments','unmatched'].includes(params.get('kind'))?params.get('kind'):'orders';
 const page=Number(params.get('offset'));
 const offset=Number.isInteger(page)&&page>=0&&page<=100000&&page%25===0?page:0;
 const period={month,kind,offset,valid};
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
  p.delete('channel');
  if(orderChannel)p.set('orderChannel',orderChannel);
  else p.delete('orderChannel');
  for(const [key,value] of Object.entries(changes)){
   if(key!=='month'&&!value)p.delete(key);
   else p.set(key,String(value));
  }
  setError('');
  window.history.replaceState(null,'','/finance/rincian-keuangan?'+p);
 }
 function navigate(next,no='',rowChannel=''){
  const p=new URLSearchParams({marketplace:next,month});
  if(next===market){
   if(kind!=='orders')p.set('kind',kind);
   if(offset)p.set('offset',String(offset));
  }
  if(no)p.set('orderNo',no);
  if(no&&rowChannel)p.set('orderChannel',rowChannel);
  if(next===market&&no===orderNo&&params.get('month')===month&&rowChannel===orderChannel)setRetry(n=>n+1);
  else window.history.pushState(null,'','/finance/rincian-keuangan?'+p);
  setError('');setTyped(no);
 }
 function submit(e){
  e.preventDefault();
  if(!valid){setError('Pilih bulan pesanan mulai Januari 2026.');return;}
  let id=typed.trim().toUpperCase();
  if(my){const prefix=sg?'SG-':'MY-';id=id.startsWith(prefix)?id:prefix+id;if(!/^(MY|SG)-[A-Z0-9]{10,30}$/.test(id)){setError('Masukkan nomor pesanan Shopee '+(sg?'SG':'MY')+' yang valid.');return;}navigate(market,id);return;}
  if(shopee?!/^[A-Z0-9-]{8,50}$/.test(id):!/^\d{16,22}$/.test(id)){
   setError(shopee?'Masukkan nomor pesanan Shopee ID yang valid.':'Nomor pesanan TikTok atau Tokopedia harus terdiri dari 16–22 digit.');return;
  }
  navigate(market,id);
 }
 function selectOrder(no,rowChannel){
  navigate(market,no,rowChannel);
  top.current?.scrollIntoView({block:'start'});
 }
 return <div className="ttc-page" ref={top}>
  <header className="ttc-header">
   <div><h1>Rincian Keuangan {my?(sg?'Shopee SG':'Shopee MY'):shopee?'Shopee ID':'TikTok–Tokopedia'}</h1>
    <p>Cari nomor pesanan sesuai bulan pesanan dibuat. Pencairan dan penyesuaian dari bulan lain tetap mengikuti pesanan asal.</p>
   </div>
  </header>
  <form className="ttc-search" onSubmit={submit}>
   <label>Nomor Pesanan
    <input value={typed} onChange={e=>setTyped(e.target.value)} inputMode={shopee||my?'text':'numeric'} maxLength={shopee||my?50:22}
     placeholder={my?('Masukkan nomor pesanan Shopee '+(sg?'SG':'MY')):shopee?'Masukkan nomor pesanan Shopee':'Masukkan nomor pesanan TikTok atau Tokopedia'} aria-label="Cari nomor pesanan" required/>
   </label>
   <MarketplaceChoice value={market} onChange={next=>navigate(next)} includeShopeeMy/>
   {orderNo&&<OrderMonthInput month={month} onChange={value=>filterIncome({month:value,offset:0})}/>}
   <button type="submit">Cari Rincian</button>
  </form>
  {error&&<p role="alert" className="ttc-error">{error}</p>}
  {orderNo&&<button type="button" className="ttc-order-link ttc-back" onClick={()=>navigate(market)}>Lihat daftar per bulan</button>}
  {orderNo&&!valid&&<p role="status" className="ttc-muted">Pilih bulan pesanan mulai Januari 2026.</p>}
  {orderNo&&valid&&(my?<ExportLookup key={[market,orderNo,params.get('month'),retry].join(':')} orderNo={orderNo} month={params.get('month')} fallbackMonth={month} onLegacyMonth={setDefaultMonth} onChangeMonth={value=>filterIncome({month:value,offset:0})}/>:<Lookup key={[market,orderNo,orderChannel,params.get('month'),retry].join(':')} orderNo={orderNo} channel={orderChannel} shopee={shopee} month={params.get('month')} onLegacyMonth={setDefaultMonth}/>)}
  {(!orderNo||browsed===market)&&<div hidden={Boolean(orderNo)}>
   {my?<ExportMonth key={market} period={period} onSelect={selectOrder} onFilter={filterIncome}/>:shopee?<ShopeeFinanceMonth period={period} onSelect={selectOrder} onFilter={filterIncome}/>:
    <TTFinanceMonth period={period} onSelect={selectOrder} onFilter={filterIncome}/>}
  </div>}
 </div>;
}
).test(id)){setError('Masukkan nomor pesanan Shopee MY yang valid.');return;}navigate(market,id);return;}
  if(shopee?!/^[A-Z0-9-]{8,50}$/.test(id):!/^\d{16,22}$/.test(id)){
   setError(shopee?'Masukkan nomor pesanan Shopee ID yang valid.':'Nomor pesanan TikTok atau Tokopedia harus terdiri dari 16–22 digit.');return;
  }
  navigate(market,id);
 }
 function selectOrder(no,rowChannel){
  navigate(market,no,rowChannel);
  top.current?.scrollIntoView({block:'start'});
 }
 return <div className="ttc-page" ref={top}>
  <header className="ttc-header">
   <div><h1>Rincian Keuangan {my?'Shopee MY':shopee?'Shopee ID':'TikTok–Tokopedia'}</h1>
    <p>Cari nomor pesanan sesuai bulan pesanan dibuat. Pencairan dan penyesuaian dari bulan lain tetap mengikuti pesanan asal.</p>
   </div>
  </header>
  <form className="ttc-search" onSubmit={submit}>
   <label>Nomor Pesanan
    <input value={typed} onChange={e=>setTyped(e.target.value)} inputMode={shopee||my?'text':'numeric'} maxLength={shopee||my?50:22}
     placeholder={my?'Masukkan nomor pesanan Shopee MY':shopee?'Masukkan nomor pesanan Shopee':'Masukkan nomor pesanan TikTok atau Tokopedia'} aria-label="Cari nomor pesanan" required/>
   </label>
   <MarketplaceChoice value={market} onChange={next=>navigate(next)} includeShopeeMy/>
   {orderNo&&<OrderMonthInput month={month} onChange={value=>filterIncome({month:value,offset:0})}/>}
   <button type="submit">Cari Rincian</button>
  </form>
  {error&&<p role="alert" className="ttc-error">{error}</p>}
  {orderNo&&<button type="button" className="ttc-order-link ttc-back" onClick={()=>navigate(market)}>Lihat daftar per bulan</button>}
  {orderNo&&!valid&&<p role="status" className="ttc-muted">Pilih bulan pesanan mulai Januari 2026.</p>}
  {orderNo&&valid&&(my?<ShopeeMyFinanceLookup key={[market,orderNo,params.get('month'),retry].join(':')} orderNo={orderNo} month={params.get('month')} fallbackMonth={month} onLegacyMonth={setDefaultMonth} onChangeMonth={value=>filterIncome({month:value,offset:0})}/>:<Lookup key={[market,orderNo,orderChannel,params.get('month'),retry].join(':')} orderNo={orderNo} channel={orderChannel} shopee={shopee} month={params.get('month')} onLegacyMonth={setDefaultMonth}/>)}
  {(!orderNo||browsed===market)&&<div hidden={Boolean(orderNo)}>
   {my?<ShopeeMyFinanceMonth period={period} onSelect={selectOrder} onFilter={filterIncome}/>:shopee?<ShopeeFinanceMonth period={period} onSelect={selectOrder} onFilter={filterIncome}/>:
    <TTFinanceMonth period={period} onSelect={selectOrder} onFilter={filterIncome}/>}
  </div>}
 </div>;
}
