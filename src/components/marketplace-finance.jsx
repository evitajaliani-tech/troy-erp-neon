'use client';
import {useEffect,useMemo,useState} from 'react';
import ShopeeIdFinance from './shopee-id-finance.jsx';
import TikTokTokopediaFinanceOverview from './tt-tp-finance-overview.jsx';
import OrderIncomeReconciliation from './order-income-reconciliation.jsx';

const MONTHS=['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
const OPTIONS=[
 ['ALL','Semua marketplace'],
 ['SHOPEE_ID','Shopee Indonesia'],
 ['TIKTOK_TOKOPEDIA','TikTok & Tokopedia'],
 ['TIKTOK_ID','TikTok'],
 ['TOKOPEDIA','Tokopedia'],
 ['SHOPEE_MY','Shopee Malaysia'],
 ['SHOPEE_SG','Shopee Singapore']
];
const monthNow=()=>{
 const p=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit'}).formatToParts(new Date());
 return {year:Number(p.find(x=>x.type==='year').value),month:Number(p.find(x=>x.type==='month').value)};
};
const initial=monthNow();
const fmt=n=>Number(n||0).toLocaleString('id-ID');
function money(n,currency){
 if(n==null)return '—';
 try{return new Intl.NumberFormat('id-ID',{style:'currency',currency:currency||'IDR',maximumFractionDigits:2}).format(Number(n));}
 catch{return String(n);}
}
function Metric({label,value,sub}){
 return <article className="mf-metric"><span>{label}</span><strong>{value}</strong><small>{sub}</small></article>;
}
export default function MarketplaceFinance(){
 const [year,setYear]=useState(initial.year);
 const [month,setMonth]=useState(initial.month);
 const [channel,setChannel]=useState('TIKTOK_TOKOPEDIA');
 const [refresh,setRefresh]=useState(0);
 const [loading,setLoading]=useState(true);
 const [data,setData]=useState(null);
 const [error,setError]=useState('');
 useEffect(()=>{
   if(channel==='SHOPEE_ID'||channel==='TIKTOK_ID'||channel==='TOKOPEDIA'||channel==='TIKTOK_TOKOPEDIA'){setLoading(false);setError('');setData(null);return;}
   const controller=new AbortController();
   setLoading(true);setError('');
   fetch('/api/finance/marketplace?year='+year+'&month='+month,{signal:controller.signal,cache:'no-store'})
    .then(async r=>{const body=await r.json();if(!r.ok)throw Error(body.error||'Data gagal dimuat');return body;})
    .then(body=>setData(body))
    .catch(e=>{if(e.name!=='AbortError'){setError(e.message||'Data gagal dimuat.');setData(null);}})
    .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
   return ()=>controller.abort();
 },[year,month,refresh,channel]);
 const channels=data?.channels||[];
 const shown=useMemo(()=>channel==='ALL'?channels:channels.filter(c=>c.code===channel),[channels,channel]);
 const totalOrders=shown.reduce((sum,c)=>sum+c.orders,0);
 const totalEntries=shown.reduce((sum,c)=>sum+c.settlementEntries,0);
 const chosen=channel==='ALL'?null:shown[0];
 const hasFinance=Boolean(chosen?.settlementEntries>0);
 const detailHint=channel==='ALL'
  ? 'Pilih marketplace agar mata uang tidak tercampur.'
  : hasFinance?'Dari data pelepasan dana marketplace yang telah diimpor.':'Menunggu data pencairan / settlement.';
 const years=Array.from({length:Math.max(1,initial.year-2026+1)},(_,i)=>initial.year-i);
 const values=[
  ['Pendapatan Bruto','gross'],
  ['Refund / Pengembalian / Penyesuaian','refunds'],
  ['Biaya Admin + Layanan','fees'],
  ['Dana Diterima (net)','net']
 ];
 return <div className="mf-page">
   <div className="mf-heading">
     <div><p className="mf-kicker">FINANCE / MARKETPLACE</p><h1>Marketplace Finance</h1>
     <p>Ringkasan pendapatan dan pencairan marketplace berdasarkan bulan pesanan dibuat.</p></div>
     <span className="mf-source-pill">Neon PostgreSQL</span>
   </div>
   <section className="mf-toolbar" aria-label="Filter Marketplace Finance">
     <label>Marketplace
       <select value={channel} onChange={e=>setChannel(e.target.value)}>
         {OPTIONS.map(([key,label])=><option key={key} value={key}>{label}</option>)}
       </select>
     </label>
     <label>Bulan pesanan
       <select value={month} onChange={e=>setMonth(Number(e.target.value))}>
         {MONTHS.map((name,i)=><option key={i} value={i+1}>{name}</option>)}
       </select>
     </label>
     <label>Tahun
       <select value={year} onChange={e=>setYear(Number(e.target.value))}>
         {years.map(y=><option key={y} value={y}>{y}</option>)}
       </select>
     </label>
     <button type="button" className="mf-refresh" onClick={()=>setRefresh(x=>x+1)} disabled={loading}>
       {loading?'Memuat...':'Muat ulang'}
     </button>
   </section>
   {error&&<div role="alert" className="mf-error">{error}</div>}
   {channel==='SHOPEE_ID' ? <ShopeeIdFinance year={year} month={month} refresh={refresh}/> : ['TIKTOK_ID','TOKOPEDIA','TIKTOK_TOKOPEDIA'].includes(channel) ? <TikTokTokopediaFinanceOverview year={year} month={month} channel={channel} refresh={refresh}/> : <>
   <div className="mf-facts">
     <div><span>Basis laporan</span><strong>Bulan Pesanan Dibuat</strong></div>
     <div><span>Periode</span><strong>{MONTHS[month-1]} {year}</strong></div>
     <div><span>Pesanan pada master</span><strong>{loading?'Memuat...':error?'—':fmt(totalOrders)}</strong></div>
     <div><span>Baris pencairan tercatat</span><strong>{loading?'Memuat...':error?'—':fmt(totalEntries)}</strong></div>
   </div>
   <div className="mf-section-title"><div><h2>Ringkasan Keuangan</h2><p>{detailHint}</p></div></div>
   <div className="mf-metrics">
     {values.map(([label,key])=><Metric key={key} label={label}
       value={loading?'…':hasFinance?money(chosen[key],chosen.currency):'—'}
       sub={hasFinance?'Sumber: pelepasan dana / settlement':detailHint}/>)}
   </div>
   <section className="mf-panel">
     <div className="mf-panel-top"><div><h2>Kelengkapan Sumber Data</h2>
      <p>Status master pesanan dan data pencairan untuk periode terpilih.</p></div></div>
     <div className="mf-table-wrap">
       <table className="mf-table">
         <thead><tr><th>Marketplace</th><th>Mata uang</th><th>Pesanan</th><th>Baris pencairan</th><th>Status data pencairan</th></tr></thead>
         <tbody>
           {loading?<tr><td colSpan="5" className="mf-center">Mengambil data dari Neon...</td></tr>
           :error?<tr><td colSpan="5" className="mf-center">Data belum dapat ditampilkan.</td></tr>
           :shown.length===0?<tr><td colSpan="5" className="mf-center">Tidak ada marketplace tersedia.</td></tr>
           :shown.map(item=><tr key={item.code}><td><b>{item.name}</b><small>{item.code}</small></td>
             <td>{item.currency}</td><td>{fmt(item.orders)}</td><td>{fmt(item.settlementEntries)}</td>
             <td><span className={'mf-status '+(item.settlementEntries?'mf-ready':'mf-waiting')}>
               {item.settlementEntries?'Ada data pencairan':'Menunggu impor pencairan'}
             </span></td></tr>)}
         </tbody>
       </table>
     </div>
     <div className="mf-panel-foot">Data pencairan dikelompokkan berdasarkan bulan pesanan dibuat, bukan bulan dana dilepas. Tanggal pencairan tetap menjadi atribut transaksi untuk rekonsiliasi.</div>
   </section>
   <section className="mf-next">
     <h2>Struktur Marketplace Finance</h2>
     <p>Halaman ini menjadi dasar untuk rincian pendapatan bruto, refund, biaya marketplace, dana diterima bersih, saldo belum cair, dan rekonsiliasi per nomor pesanan.</p>
     <p>Nominal dari master pesanan tidak dianggap sebagai dana diterima sampai ada data settlement yang cocok. Pembatalan pesanan juga tetap terpisah dari refund.</p>
   </section>
   </>}
   {['SHOPEE_ID','TIKTOK_ID','TOKOPEDIA','TIKTOK_TOKOPEDIA'].includes(channel)&&
     <OrderIncomeReconciliation year={year} month={month} channel={channel} refresh={refresh}/>}
 </div>;
}