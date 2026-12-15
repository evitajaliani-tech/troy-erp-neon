'use client';
import {useCallback,useEffect,useState} from 'react';
import {useSearchParams} from 'next/navigation';
const money=value=>'Rp'+Math.abs(Number(value||0)).toLocaleString('id-ID',{maximumFractionDigits:2});
const signed=value=>Number(value||0)<0?'-'+money(value):Number(value||0)>0?'+'+money(value):money(value);
const date=value=>{
 if(!value)return '—';
 const raw=String(value).slice(0,10).replaceAll('/','-');
 const parts=raw.split('-');
 if(parts.length!==3)return String(value);
 return parts[2]+'/'+parts[1]+'/'+parts[0];
};
const sum=(a,b)=>Number(a||0)+Number(b||0);
function Components({title,items,description}){
 if(!items?.length)return null;
 return <details className="ttc-subgroup">
  <summary>{title}<small>{items.length} komponen</small></summary>
  {description&&<p className="ttc-muted">{description}</p>}
  <div>{items.map(x=><div key={x.label} className="ttc-line"><span>{x.label}</span><span className={x.amount<0?'ttc-neg':'ttc-pos'}>{signed(x.amount)}</span></div>)}</div>
 </details>;
}
function EventDetail({event,index,prefix,defaultOpen=false}){
 return <details className="ttc-event" open={defaultOpen?true:undefined}>
  <summary className="ttc-event-head">
   <span className="ttc-expand-icon" aria-hidden="true">▸</span>
   <span className="ttc-event-name"><strong>{prefix} {index+1} · {event.label}</strong><small>{event.fileName||'Sumber Income'} · Waktu pembayaran sumber: {date(event.sourcePaymentDate)}</small></span>
   <strong className="ttc-event-net">{signed(event.net)}</strong>
  </summary>
  <div className="ttc-event-body">
   <div className="ttc-detail-meta">
    <div><span>ID Pesanan/Penyesuaian</span><strong>{event.sourceTransactionId||'—'}</strong></div>
    <div><span>Jenis transaksi sumber</span><strong>{event.transactionType||'—'}</strong></div>
    <div><span>Posisi sumber</span><strong>{event.sheetName} · baris {event.excelRowNumber}</strong></div>
    <div><span>Tanggal pada baris Income</span><strong>{date(event.orderSourceDate)}</strong></div>
   </div>
   <div className="ttc-line ttc-heading"><span>Total Pendapatan</span><strong>{signed(event.gross)}</strong></div>
   <Components title="Rincian Pendapatan / Refund" items={event.incomeComponents} description="Berisi subtotal dan komponen sumber yang tidak boleh dijumlahkan kembali dengan Total Pendapatan."/>
   <div className="ttc-line ttc-heading"><span>Total Biaya (neto)</span><strong>{signed(event.fees)}</strong></div>
   <Components title="Rincian Biaya Marketplace" items={event.feeComponents} description="Komisi, layanan, pajak, dan pengembalian komisi tetap menggunakan tanda positif/negatif dari Seller Center."/>
   <Components title="Rincian Ongkir" items={event.shippingComponents} description="Rincian ongkir merupakan anak dari komponen ongkir. Tidak ditambahkan lagi ke total biaya."/>
   {event.feeComponentDifference!==0&&<div className="ttc-line ttc-unmapped"><span>Komponen biaya lain / belum terurai dalam daftar</span><strong>{signed(event.feeComponentDifference)}</strong></div>}
   {event.adjustment!==0&&<div className="ttc-line"><span>Jumlah Penyesuaian</span><strong>{signed(event.adjustment)}</strong></div>}
   {event.refund!==0&&<div className="ttc-line"><span>Informasi pengembalian pembeli (tercakup dalam pendapatan/biaya)</span><strong>{signed(event.refund)}</strong></div>}
   <div className="ttc-line ttc-net"><span>Jumlah Penyelesaian Pembayaran</span><strong>{signed(event.net)}</strong></div>
   {!event.reconciled&&<p className="ttc-error">Nominal detail ini tidak seimbang dengan Total Pendapatan + Total Biaya + Penyesuaian.</p>}
  </div>
 </details>;
}
export default function TikTokTokopediaFinanceCorrections(){
 const params=useSearchParams();
 const fromUrl=params.get('orderNo');
 const initialOrder=/^\d{16,22}$/.test(fromUrl||'')?fromUrl:'587106139595637862';
 const initialChannel=['TIKTOK_ID','TOKOPEDIA'].includes(params.get('channel'))?params.get('channel'):'';
 const [typed,setTyped]=useState(initialOrder);
 const [channel,setChannel]=useState(initialChannel);
 const [query,setQuery]=useState({orderNo:initialOrder,channel:initialChannel});
 const [data,setData]=useState(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const fetchData=useCallback(async(controller)=>{
  setBusy(true);setError('');
  try{
   const response=await fetch('/api/finance/tt-tp-income-order?orderNo='+encodeURIComponent(query.orderNo)+'&channel='+encodeURIComponent(query.channel),{signal:controller.signal,cache:'no-store'});
   const json=await response.json();
   if(!response.ok)throw Error(json.error||'Data rincian tidak tersedia.');
   setData(json);
  }catch(err){if(err.name!=='AbortError'){setError(err.message||'Rincian gagal dimuat.');setData(null);}}
  finally{if(!controller.signal.aborted)setBusy(false);}
 },[query]);
 useEffect(()=>{const controller=new AbortController();fetchData(controller);return()=>controller.abort();},[fetchData]);
 function submit(e){e.preventDefault();const orderNo=typed.trim();if(!/^\d{16,22}$/.test(orderNo)){setError('Nomor pesanan harus terdiri dari 16–22 digit.');return;}setQuery({orderNo,channel});}
 return <div className="ttc-page">
  <header className="ttc-header">
   <div><p className="ttc-kicker">FINANCE / MARKETPLACE FINANCE / TIKTOK & TOKOPEDIA</p>
    <h1>Rincian Keuangan TikTok–Tokopedia</h1>
    <p>Satu nomor pesanan dapat mempunyai transaksi utama dan beberapa koreksi dari bulan Income berbeda.</p></div>
   <span className="ttc-source">Neon PostgreSQL · Data Income</span>
  </header>
  <form className="ttc-search" onSubmit={submit}>
   <label>Nomor Pesanan
    <input value={typed} onChange={e=>setTyped(e.target.value)} inputMode="numeric" placeholder="Cari 18 digit nomor pesanan" aria-label="Cari nomor pesanan"/>
   </label>
   <label>Channel
    <select value={channel} onChange={e=>setChannel(e.target.value)}>
     <option value="">TikTok & Tokopedia</option>
     <option value="TIKTOK_ID">TikTok</option>
     <option value="TOKOPEDIA">Tokopedia</option>
    </select>
   </label>
   <button type="submit" disabled={busy}>{busy?'Memeriksa...':'Cari Rincian'}</button>
  </form>
  {error&&<p role="alert" className="ttc-error">{error}</p>}
  {busy&&<p role="status" className="ttc-muted">Membaca transaksi Income dari Neon...</p>}
  {data&&!busy&&<>
   <section className="ttc-order-card">
    <div className="ttc-order-top"><div><small>Nomor pesanan terkait</small><h2>{data.orderNo}</h2></div><span className="ttc-chip">{data.channels?.map(c=>c==='TIKTOK_ID'?'TikTok':'Tokopedia').join(' & ')||'—'}</span></div>
    <div className="ttc-order-meta"><span>Tanggal pesanan asli <b>{date(data.originalOrderDate)}</b></span><span>Jumlah transaksi <b>{data.eventCount}</b></span><span>Koreksi <b>{data.correctionCount}</b></span><span>Status periode <b>{data.periodStatuses?.join(', ')||'—'}</b></span></div>
    <div className="ttc-totals">
     <div><small>Transaksi utama (net)</small><strong>{signed(data.primaryTotals.net)}</strong></div>
     <div><small>Total kumpulan koreksi (net)</small><strong>{signed(data.correctionTotals.net)}</strong></div>
     <div><small>Total dana penyelesaian</small><strong>{signed(data.totals.net)}</strong></div>
    </div>
    <p className="ttc-notice">Pratinjau rekonsiliasi dari file Income. Belum diposting ke Laba Rugi atau Buku Besar. Semua transaksi tetap dihitung satu kali per baris sumber.</p>
   </section>
   {!data.uniqueEvents&&<p role="alert" className="ttc-error">Ada posisi baris transaksi duplikat. Periksa sumber sebelum menggunakan total.</p>}
   {!data.allReconciled&&<p role="alert" className="ttc-error">Ada transaksi dengan komponen nominal belum cocok.</p>}
   <section className="ttc-section">
    <div className="ttc-section-title"><h2>Transaksi Utama</h2><span>{data.primary?.length||0} transaksi</span></div>
    {!data.primary?.length&&<p className="ttc-muted">Belum ada transaksi utama pada sumber Income.</p>}
    {data.primary?.map((event,i)=><EventDetail key={event.id} event={event} index={i} prefix="Transaksi" defaultOpen={i===0}/>)}
    <div className="ttc-group-sum"><span>Subtotal transaksi utama</span><strong>{signed(data.primaryTotals.net)}</strong></div>
   </section>
   <section className="ttc-section">
    <div className="ttc-section-title"><h2>Kumpulan Koreksi</h2><span>{data.correctionCount||0} transaksi</span></div>
    {!data.corrections?.length&&<p className="ttc-muted">Tidak ada koreksi tambahan pada file Income yang sudah diunggah.</p>}
    {data.corrections?.map((event,i)=><EventDetail key={event.id} event={event} index={i} prefix="Koreksi" defaultOpen={i===0}/>)}
    <div className="ttc-group-sum"><span>Subtotal seluruh koreksi</span><strong>{signed(data.correctionTotals.net)}</strong></div>
   </section>
   <div className="ttc-final"><span>Total dana diterima seluruh transaksi</span><strong>{signed(sum(data.primaryTotals.net,data.correctionTotals.net))}</strong></div>
  </>}
 </div>;
}
