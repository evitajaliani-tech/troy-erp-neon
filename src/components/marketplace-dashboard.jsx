'use client';
import {useEffect,useMemo,useState} from 'react';
import Link from 'next/link';

const channels=[
 {id:'ALL',name:'Semua Marketplace'},
 {id:'SHOPEE_ID',name:'Shopee ID',href:'/sales/marketplace-orders/shopee-id'},
 {id:'TIKTOK_ID',name:'TikTok',href:'/sales/marketplace-orders/tiktok-tokopedia?channel=TIKTOK_ID'},
 {id:'TOKOPEDIA',name:'Tokopedia',href:'/sales/marketplace-orders/tiktok-tokopedia?channel=TOKOPEDIA'}
];
const months=['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
const channelTitle=id=>channels.find(x=>x.id===id)?.name||id;
const nr=v=>Number(v||0).toLocaleString('id-ID');
const money=v=>'Rp'+Math.round(Number(v||0)).toLocaleString('id-ID');
const shortMoney=v=>{
 const n=Number(v||0);
 if(Math.abs(n)>=1000000000)return 'Rp'+(n/1000000000).toLocaleString('id-ID',{maximumFractionDigits:2})+' M';
 if(Math.abs(n)>=1000000)return 'Rp'+(n/1000000).toLocaleString('id-ID',{maximumFractionDigits:1})+' jt';
 return money(n);
};
function jakartaToday(){
 const parts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit'}).formatToParts(new Date());
 return {year:Number(parts.find(x=>x.type==='year').value),month:Number(parts.find(x=>x.type==='month').value)};
}
const keys=['orders','units','completed','cancelled','processing','returned','product_value','completed_value'];
function aggregate(rows){
 return rows.reduce((acc,row)=>{
  for(const key of keys)acc[key]+=Number(row[key]||0);
  return acc;
 },Object.fromEntries(keys.map(k=>[k,0])));
}
function fmtMonth(period){
 const [year,month]=period.split('-').map(Number);
 return months[month-1]?.slice(0,3)+' '+String(year).slice(2);
}
function BarTrend({rows,metric,selected}){
 const values=rows.map(x=>Number(x[metric]||0));
 const max=Math.max(1,...values);
 return <div className="market-trend-bars" role="img" aria-label={'Tren '+metric+' selama enam bulan'}>
  {rows.map((r,i)=><div className={'market-trend-col '+(r.period===selected?'active':'')} key={r.period}>
   <div className="market-trend-number">{metric.includes('value')?shortMoney(r[metric]):nr(r[metric])}</div>
   <div className="market-bar-space"><span style={{height:Math.max(3,values[i]/max*100)+'%'}}/></div>
   <small>{fmtMonth(r.period)}</small>
  </div>)}
 </div>;
}
export default function MarketplaceDashboard(){
 const now=jakartaToday();
 const [month,setMonth]=useState(now.month);
 const [year,setYear]=useState(now.year);
 const [channel,setChannel]=useState('ALL');
 const [refresh,setRefresh]=useState(0);
 const [data,setData]=useState(null);
 const [error,setError]=useState('');
 const [loading,setLoading]=useState(true);
 const [trendMetric,setTrendMetric]=useState('completed_value');
 useEffect(()=>{
  let alive=true;const controller=new AbortController();
  setLoading(true);setError('');
  fetch('/api/marketplace/dashboard?'+new URLSearchParams({year:String(year),month:String(month)}),{cache:'no-store',signal:controller.signal})
   .then(async r=>{const j=await r.json();if(!r.ok)throw Error(j.error||'Gagal memuat dashboard');return j})
   .then(j=>{if(alive)setData(j)})
   .catch(e=>{if(alive&&e.name!=='AbortError')setError(e.message)})
   .finally(()=>{if(alive)setLoading(false)});
  return()=>{alive=false;controller.abort()};
 },[year,month,refresh]);
 const period=year+'-'+String(month).padStart(2,'0');
 const scopeRows=useMemo(()=>data?.rows?.filter(r=>channel==='ALL'||r.channel===channel)||[],[data,channel]);
 const currentRows=scopeRows.filter(r=>r.period===period);
 const summary=aggregate(currentRows);
 const monthly=(data?.months||[]).map(p=>({period:p,...aggregate(scopeRows.filter(r=>r.period===p))}));
 const comparison=channels.slice(1).map(c=>({id:c.id,name:c.name,href:c.href,...aggregate((data?.rows||[]).filter(r=>r.period===period&&r.channel===c.id))}));
 const selectedComparison=comparison.filter(c=>channel==='ALL'||c.id===channel);
 const years=Array.from({length:Math.max(4,year-2025+2)},(_,i)=>2025+i);
 const allGood=summary.orders===summary.completed+summary.cancelled+summary.processing;
 const conversion=summary.orders?summary.completed/summary.orders*100:0;
 return <div className="md-layout">
  <header className="md-header">
   <div><div className="md-eyebrow">SALES / MARKETPLACE ORDERS</div>
    <h1>Dashboard Marketplace Orders</h1>
    <p>Ringkasan penjualan berdasarkan bulan pesanan dibuat, dari master marketplace di Neon.</p>
   </div>
   <button type="button" className="md-btn md-outline" disabled={loading} onClick={()=>setRefresh(x=>x+1)}>
    <span aria-hidden="true">↻</span> {loading?'Memuat...':'Muat Ulang'}
   </button>
  </header>
  <div className="md-toolbar">
   <label>Marketplace
    <select aria-label="Marketplace" value={channel} onChange={e=>setChannel(e.target.value)}>
     {channels.map(c=><option value={c.id} key={c.id}>{c.name}</option>)}
    </select>
   </label>
   <label>Bulan
    <select aria-label="Bulan" value={month} onChange={e=>setMonth(Number(e.target.value))}>
     {months.map((m,i)=><option key={m} value={i+1}>{m}</option>)}
    </select>
   </label>
   <label>Tahun
    <select aria-label="Tahun" value={year} onChange={e=>setYear(Number(e.target.value))}>
     {years.map(y=><option key={y} value={y}>{y}</option>)}
    </select>
   </label>
   <span className="md-period">{months[month-1]} {year} · {channelTitle(channel)}</span>
  </div>
  {error?<div className="md-error" role="alert">{error}<button type="button" onClick={()=>setRefresh(x=>x+1)}>Coba Muat Ulang</button></div>:null}
  {loading&&!data?<div className="md-loading">Memuat dashboard penjualan dari Neon...</div>:null}
  <div className="md-kpis">
   {[
    {label:'Nilai Produk (Semua Status)',value:money(summary.product_value),note:'Subtotal setelah diskon, termasuk pesanan batal',emphasis:true},
    {label:'Nilai Produk Pesanan Selesai',value:money(summary.completed_value),note:'Nilai produk dari pesanan berstatus Selesai'},
    {label:'Jumlah Pesanan',value:nr(summary.orders),note:'Nomor pesanan unik'},
    {label:'Pesanan Selesai',value:nr(summary.completed),note:'Jumlah order berstatus Selesai'},
    {label:'Pesanan Batal',value:nr(summary.cancelled),note:'Jumlah order batal'},
    {label:'Belum Selesai',value:nr(summary.processing),note:'Dikirim, perlu dikirim, diterima, dan status lainnya'},
    {label:'Total Unit Pesanan',value:nr(summary.units),note:'Total Quantity SKU'},
    {label:'Unit Retur / Refund',value:nr(summary.returned),note:'Menurut klasifikasi retur masing-masing channel'}
   ].map(k=><div className={'md-kpi '+(k.emphasis?'primary':'')} key={k.label}>
     <span>{k.label}</span><strong>{loading&&!data?'—':k.value}</strong><small>{k.note}</small>
    </div>)}
  </div>
  <div className="md-sections">
   <section className="md-panel">
    <div className="md-panel-head"><div><h2>Tren Penjualan 6 Bulan</h2><p>Termasuk bulan yang dipilih dan lima bulan sebelumnya.</p></div>
     <select aria-label="Metrik grafik" value={trendMetric} onChange={e=>setTrendMetric(e.target.value)}>
      <option value="completed_value">Nilai Produk Selesai</option>
      <option value="product_value">Nilai Produk Semua Status</option>
      <option value="orders">Jumlah Pesanan</option>
      <option value="units">Total Unit Pesanan</option>
     </select>
    </div>
    <BarTrend rows={monthly} metric={trendMetric} selected={period}/>
    <div className="md-legend"><span><i/> {channelTitle(channel)}</span><small>Angka berdasarkan periode pembuatan pesanan.</small></div>
   </section>
   <section className="md-panel">
    <div className="md-panel-head"><div><h2>Status Pesanan</h2><p>Rekap nomor pesanan unik pada periode terpilih.</p></div></div>
    <div className="md-status-donut" style={{'--completed':(conversion||0)+'%'}}>
     <div><strong>{conversion.toLocaleString('id-ID',{maximumFractionDigits:1})}%</strong><span>Selesai</span></div>
    </div>
    <div className="md-status-list">
     <div><span><i className="completed"/> Selesai</span><b>{nr(summary.completed)}</b></div>
     <div><span><i className="cancelled"/> Batal</span><b>{nr(summary.cancelled)}</b></div>
     <div><span><i className="processing"/> Belum Selesai</span><b>{nr(summary.processing)}</b></div>
    </div>
    <small className="md-status-hint">{allGood?'Jumlah kategori status sama dengan total pesanan.':'Periksa kategori status sumber.'}</small>
   </section>
  </div>
  <section className="md-panel">
   <div className="md-panel-head"><div><h2>Perbandingan Marketplace</h2><p>Angka nilai produk dihitung sekali per nomor pesanan, bukan per baris SKU.</p></div></div>
   <div className="md-table-scroll"><table className="md-table">
    <thead><tr><th>Marketplace</th><th>Jumlah Pesanan</th><th>Selesai</th><th>Batal</th><th>Belum Selesai</th><th>Total Unit</th><th>Unit Retur</th><th>Nilai Produk</th><th>Nilai Produk Selesai</th><th>Aksi</th></tr></thead>
    <tbody>{selectedComparison.map(r=><tr key={r.id}>
     <td><span className={'md-channel '+r.id.toLowerCase()}>{r.name}</span></td>
     <td className="num">{nr(r.orders)}</td><td className="num">{nr(r.completed)}</td><td className="num">{nr(r.cancelled)}</td>
     <td className="num">{nr(r.processing)}</td><td className="num">{nr(r.units)}</td><td className="num">{nr(r.returned)}</td>
     <td className="amount">{money(r.product_value)}</td><td className="amount">{money(r.completed_value)}</td>
     <td><Link className="md-text-link" href={r.href}>Lihat Pesanan</Link></td>
    </tr>)}
    {channel==='ALL'?<tr className="md-total-row"><td>Semua Marketplace</td>
     <td className="num">{nr(summary.orders)}</td><td className="num">{nr(summary.completed)}</td><td className="num">{nr(summary.cancelled)}</td>
     <td className="num">{nr(summary.processing)}</td><td className="num">{nr(summary.units)}</td><td className="num">{nr(summary.returned)}</td>
     <td className="amount">{money(summary.product_value)}</td><td className="amount">{money(summary.completed_value)}</td><td>—</td>
    </tr>:null}
    </tbody>
   </table></div>
  </section>
  <section className="md-panel">
   <div className="md-panel-head"><div><h2>Master Pesanan & Smart Import</h2><p>Upload tetap di menu masing-masing Seller Center.</p></div></div>
   <div className="md-links">
    <Link href="/sales/marketplace-orders/shopee-id"><strong>Shopee Indonesia</strong><span>Smart Import dan rincian pesanan Shopee ID</span><b>Buka Marketplace →</b></Link>
    <Link href="/sales/marketplace-orders/tiktok-tokopedia"><strong>TikTok & Tokopedia</strong><span>Satu master, dua channel; import dan filter pesanan</span><b>Buka Marketplace →</b></Link>
   </div>
  </section>
  <p className="md-disclaimer">**Dasar laporan:** Semua nominal adalah nilai produk setelah diskon, bukan pembayaran pembeli, pendapatan yang sudah dicairkan, atau laba. Nilai “Semua Status” mencakup pesanan yang dibatalkan sehingga bukan omzet terealisasi. Pesanan selesai didasarkan pada status master saat ini; kasus retur/kompensasi perlu pemeriksaan terpisah. Shopee MY dan SG belum tercakup karena belum ada master pada ERP Neon ini. Data bersumber dari Shopee ID, TikTok, dan Tokopedia.</p>
 </div>;
}
