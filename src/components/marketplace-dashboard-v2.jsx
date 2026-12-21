'use client';
import {useEffect,useMemo,useState} from 'react';
import {useAccount} from './account-context.jsx';
import {mayUseChannel} from '../lib/account-permissions.mjs';
const monthNames=['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
const CHANNELS=[['ALL','Semua Marketplace'],['SHOPEE_ID','Shopee ID'],['TIKTOK_ID','TikTok'],['TOKOPEDIA','Tokopedia'],['SHOPEE_MY','Shopee MY'],['SHOPEE_SG','Shopee SG']];
const STATES=[['BELUM_BAYAR','Belum Bayar'],['PERLU_DIKIRIM','Perlu Dikirim'],['SEDANG_DIKIRIM','Sedang Dikirim'],['TELAH_DIKIRIM','Telah Dikirim'],['PESANAN_DITERIMA','Pesanan Diterima'],['SELESAI','Selesai'],['RETURN_REFUND','Return / Refund'],['BATAL','Batal']];
const CASES=[['requests','Pengajuan Return / Refund'],['return_full','Retur / Refund Full'],['return_partial','Retur / Refund Sebagian'],['pending_orders','Dalam Proses'],['PERLU_VERIFIKASI','Perlu Verifikasi']];
const fmt=n=>Number(n||0).toLocaleString('id-ID');
const rp=n=>'Rp'+Math.round(Number(n||0)).toLocaleString('id-ID');
const ym=(y,m)=>y+'-'+String(m).padStart(2,'0');
function now(){const f=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit'}).formatToParts(new Date());return {year:Number(f.find(x=>x.type==='year').value),month:Number(f.find(x=>x.type==='month').value)}}
const foreign=id=>id==='SHOPEE_MY'||id==='SHOPEE_SG';
const localMoney=(n,id)=>foreign(id)?Intl.NumberFormat('id-ID',{style:'currency',currency:id==='SHOPEE_MY'?'MYR':'SGD'}).format(Number(n||0)):rp(n);
function stats(rows){const v={orders:0,units:0,returned_units:0,product_value:0,completed_value:0,requests:0};
 for(const r of rows){for(const k of Object.keys(v))v[k]+=Number(r[k]||0)}return v}
function Graph({points}){
 const max=Math.max(1,...points.map(p=>p.completed_value));
 return <div className="dmb-chart" role="img" aria-label="Grafik nilai produk pesanan selesai enam bulan">
 {points.map(p=><div className="dmb-bar-wrap" key={p.period}><span className="dmb-bar-value">{p.completed_value>=1e9?(p.completed_value/1e9).toFixed(1)+' M':p.completed_value>=1e6?(p.completed_value/1e6).toFixed(1)+' jt':fmt(p.completed_value)}</span><div className="dmb-bar-area"><div className="dmb-bar" style={{height:Math.max(2,p.completed_value/max*100)+'%'}}/></div><span>{monthNames[Number(p.period.slice(5))-1].slice(0,3)} {p.period.slice(2,4)}</span></div>)}
 </div>
}
export default function Dashboard(){
 const account=useAccount();
 const visibleChannels=CHANNELS.filter(([id])=>id==='ALL'||mayUseChannel(account,'orders_dashboard',id));
 const [year,setYear]=useState(()=>now().year),[month,setMonth]=useState(()=>now().month);
 const [channel,setChannel]=useState('ALL'),[version,setVersion]=useState(0),[data,setData]=useState(null),[error,setError]=useState(''),[loading,setLoading]=useState(true);
 useEffect(()=>{const controller=new AbortController();let alive=true;setLoading(true);setError('');
 fetch('/api/marketplace/dashboard?'+new URLSearchParams({year:String(year),month:String(month)}),{signal:controller.signal,cache:'no-store'})
 .then(async r=>{const j=await r.json();if(!r.ok)throw Error(j.error||'Gagal memuat dashboard');return j})
 .then(j=>{if(alive)setData(j)}).catch(e=>{if(alive&&e.name!=='AbortError')setError(e.message)}).finally(()=>{if(alive)setLoading(false)});
 return()=>{alive=false;controller.abort()}},[year,month,version]);
 const period=ym(year,month);
 const rows=useMemo(()=>data?.rows?.filter(r=>channel==='ALL'||r.channel_code===channel)||[],[data,channel]);
 const current=rows.filter(r=>r.period===period);
 const summary=stats(current);
 const monetaryRows=channel==='ALL'?rows.filter(r=>!foreign(r.channel_code)):rows;
 const moneySummary=stats(monetaryRows.filter(r=>r.period===period));
 const groupCounts=Object.fromEntries(STATES.map(([key])=>[key,current.filter(r=>r.dashboard_status===key).reduce((s,r)=>s+Number(r.orders),0)]));
 const caseCounts=Object.fromEntries(CASES.map(([key])=>[key,current.reduce((s,r)=>s+Number(['requests','return_full','return_partial','pending_orders'].includes(key)?r[key]||0:r.case_outcome===key?r.orders:0),0)]));
 const months=Array.from({length:6},(_,i)=>{const d=new Date(Date.UTC(year,month-6+i,1));return ym(d.getUTCFullYear(),d.getUTCMonth()+1)});
 const chart=months.map(period=>({period,...stats(monetaryRows.filter(r=>r.period===period))}));
 const compared=visibleChannels.slice(1).filter(([id])=>channel==='ALL'||id===channel).map(([id,name])=>{const r=current.filter(row=>row.channel_code===id),s=stats(r);return {id,name,...s,finished:r.filter(a=>a.dashboard_status==='SELESAI').reduce((n,a)=>n+Number(a.orders),0),returnedOrders:r.filter(a=>a.dashboard_status==='RETURN_REFUND').reduce((n,a)=>n+Number(a.orders),0)}});
 const years=Array.from({length:Math.max(4,year-2025+2)},(_,i)=>2025+i);
 return <div className="dmb">
 <header className="dmb-header"><div><div className="dmb-eyebrow">SALES / MARKETPLACE ORDERS</div><h1>Dashboard Marketplace Orders</h1><p>Status pesanan gabungan seluruh marketplace · Berdasarkan tanggal pesanan dibuat</p></div><button className="dmb-button" disabled={loading} onClick={()=>setVersion(n=>n+1)} type="button">↻ {loading?'Memuat...':'Muat Ulang'}</button></header>
 <section className="dmb-filter"><label>Marketplace<select value={channel} onChange={e=>setChannel(e.target.value)}>{visibleChannels.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label><label>Bulan<select value={month} onChange={e=>setMonth(Number(e.target.value))}>{monthNames.map((name,i)=><option key={name} value={i+1}>{name}</option>)}</select></label><label>Tahun<select value={year} onChange={e=>setYear(Number(e.target.value))}>{years.map(y=><option key={y} value={y}>{y}</option>)}</select></label><span>{monthNames[month-1]} {year}</span></section>
 {error?<div className="dmb-error" role="alert">{error}</div>:null}
 <section className="dmb-status-grid">{STATES.map(([key,label])=><article key={key} className={'dmb-status dmb-status-'+key.toLowerCase()}><span>{label}</span><strong>{loading&&!data?'—':fmt(groupCounts[key])}</strong><small>Pesanan unik</small></article>)}</section>
 <section className="dmb-panel"><div className="dmb-panel-header"><h2>Pengajuan Return / Refund</h2><p>Pengajuan dan hasilnya dipisahkan dari status pengiriman</p></div><div className="dmb-case-grid">{CASES.map(([key,label])=><div key={key}><span>{label}</span><strong>{loading&&!data?'—':fmt(caseCounts[key])}</strong></div>)}</div><p className="dmb-help">Pengajuan TikTok–Tokopedia mengikuti Master Return/Refund pada SKU yang cocok, dengan data Master Pesanan sebagai cadangan untuk pengajuan yang belum memiliki laporan. Pengajuan yang berhasil dan masih dalam proses dapat muncul bersamaan pada satu pesanan. Status pengiriman tetap dipertahankan.</p></section>
 <section className="dmb-top-metrics">
 <article><span>Jumlah Pesanan</span><strong>{fmt(summary.orders)}</strong></article>
 <article><span>Total Unit Pesanan</span><strong>{fmt(summary.units)}</strong></article>
 <article><span>Unit Return / Refund Berhasil</span><strong>{fmt(summary.returned_units)}</strong></article>
 <article><span>Nilai Produk Semua Status</span><strong>{localMoney(moneySummary.product_value,channel)}</strong></article>
 <article><span>Nilai Produk Pesanan Selesai</span><strong>{localMoney(moneySummary.completed_value,channel)}</strong></article>
 </section>
 <section className="dmb-panel"><div className="dmb-panel-header"><h2>Tren Produk Selesai — 6 Bulan</h2><p>Subtotal produk setelah diskon, bukan dana pencairan. {channel==='ALL'?'Grafik IDR hanya marketplace Indonesia.':foreign(channel)?'Mata uang asli.':'IDR.'}</p></div><Graph points={chart}/></section>
 <section className="dmb-panel"><div className="dmb-panel-header"><h2>Perbandingan Marketplace</h2><p>Setiap Order ID hanya dihitung sekali pada satu hasil akhir</p></div><div className="dmb-scroll"><table className="dmb-table"><thead><tr><th>Marketplace</th><th>Jumlah Pesanan</th><th>Selesai</th><th>Return/Refund</th><th>Unit Pesanan</th><th>Unit Retur Berhasil</th><th>Nilai Produk</th><th>Nilai Produk Selesai</th></tr></thead><tbody>{compared.map(r=><tr key={r.id}><td>{r.name}</td><td>{fmt(r.orders)}</td><td>{fmt(r.finished)}</td><td>{fmt(r.returnedOrders)}</td><td>{fmt(r.units)}</td><td>{fmt(r.returned_units)}</td><td>{localMoney(r.product_value,r.id)}</td><td>{localMoney(r.completed_value,r.id)}</td></tr>)}</tbody></table></div></section>
 <p className="dmb-help">Sumber: master Shopee ID, TikTok, dan Tokopedia di Neon. Nilai Produk Semua Status termasuk pesanan batal, sehingga bukan omzet final; nilai produk selesai belum disesuaikan dengan data pencairan. Jumlah pesanan dan unit mencakup MY dan SG jika master tersedia. Pada Semua Marketplace, nilai produk hanya IDR; nilai MYR/SGD ditampilkan terpisah pada tabel agar mata uang tidak tercampur. Hasil Return/Refund mengikuti klasifikasi data master; bukan konfirmasi dana refund diterima.</p>
 </div>
}
