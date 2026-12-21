'use client';
import {useState,useEffect} from 'react';
import Link from 'next/link';
import AppShell from '../components/erp-shell.jsx';
import {Icon} from '../components/volt-ui.jsx';
import {useAccount} from '../components/account-context.jsx';
import {mayUseChannel} from '../lib/account-permissions.mjs';
import {initialMonth,orderYears,ORDER_MONTHS} from '../lib/finance-order-month.mjs';

const shops=[
 {name:'Shopee ID',key:'shopee',codes:['SHOPEE_ID'],slug:'shopee-id'},
 {name:'TikTok & Tokopedia',key:'combined',codes:['TIKTOK_ID','TOKOPEDIA'],slug:'tiktok-tokopedia'},
 {name:'Shopee MY',key:'my',codes:['SHOPEE_MY'],slug:'shopee-my'},
 {name:'Shopee SG',key:'sg',codes:['SHOPEE_SG'],slug:'shopee-sg'}
];
const format=n=>n==null?'—':Number(n).toLocaleString('id-ID',{maximumFractionDigits:0});
const money=n=>n==null?'—':'Rp'+format(n);
const pct=n=>n.toLocaleString('id-ID',{maximumFractionDigits:1})+'%';
const sum=(rows,key)=>rows.reduce((s,row)=>s+Number(row[key]||0),0);
const orderCount=(rows,...statuses)=>sum(statuses.length?rows.filter(r=>statuses.includes(r.dashboard_status)):rows,'orders');
function monthAt(period,offset){
 const [year,month]=period.split('-').map(Number);
 return new Date(Date.UTC(year,month-1+offset,1)).toISOString().slice(0,7);
}
function Chart({rows,period}){
 const months=Array.from({length:6},(_,i)=>{
  const ym=monthAt(period,i-5),entries=rows.filter(r=>r.period===ym);
  return {label:ORDER_MONTHS[Number(ym.slice(5))-1].slice(0,3)+' '+ym.slice(2,4),
   value:sum(entries,'product_value'),complete:sum(entries,'completed_value')};
 });
 const max=Math.max(...months.map(m=>Math.max(m.value,m.complete)),1);
 const unit=max>=1e9?1e9:max>=1e6?1e6:max>=1000?1000:1;
 const top=Math.ceil(max/unit/4)*4*unit;
 const x=i=>82+i*117,y=n=>181-164*n/top;
 const line=key=>months.map((m,i)=>(i?'L':'M')+x(i)+' '+y(m[key])).join(' ');
 return <section className="v-box v-graph">
  <div className="v-flex"><h2>Tren Nilai Produk Indonesia (IDR)</h2><div className="v-legend"><span>Semua pesanan</span><span>Pesanan selesai</span></div></div>
  <div className="v-scroll">
   <svg viewBox="0 0 708 218" role="img" aria-label="Nilai produk semua pesanan dan pesanan selesai selama enam bulan dalam rupiah">
    <defs><linearGradient id="area" x1="0" x2="0" y1="0" y2="1"><stop stopColor="var(--v-lime)" stopOpacity=".28"/><stop offset="100%" stopColor="var(--v-lime)" stopOpacity="0"/></linearGradient></defs>
    {[0,1,2,3,4].map(i=><g key={i}><path d={'M82 '+(181-i*41)+'H667'} stroke="var(--v-line)" strokeDasharray="4 4"/>
     <text x="69" y={185-i*41} textAnchor="end">{format(i*top/unit/4)}{i?({1000000000:' M',1000000:' jt',1000:' rb'}[unit]||''):''}</text></g>)}
    <path d={line('value')+'V181H82Z'} fill="url(#area)"/>
    {['value','complete'].map((key,k)=><g key={key} style={{color:k?'var(--v-purple)':'var(--v-lime)'}}>
     <path d={line(key)} fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round"/>
     {months.map((m,i)=><circle key={i} cx={x(i)} cy={y(m[key])} r="4.5" fill="currentColor" stroke="var(--v-panel)" strokeWidth="2"/>)}
    </g>)}
    {months.map((m,i)=><g key={m.label}><text x={x(i)} y="209" textAnchor="middle">{m.label}</text>
     <rect x={x(i)-39} width="78" height="205" fill="transparent"><title>{m.label+' · Semua '+money(m.value)+' · Selesai '+money(m.complete)}</title></rect></g>)}
   </svg>
  </div>
 </section>
}
function Overview(){
 const account=useAccount();
 const availableShops=shops.filter(s=>mayUseChannel(account,'dashboard',s.codes[0]));
 const [period,setPeriod]=useState(()=>initialMonth()),[shop,setShop]=useState('all');
 const [year,month]=period.split('-');
 const [result,setResult]=useState({}),[reload,setReload]=useState(0);
 useEffect(()=>{
  const controller=new AbortController();
  const urls={
   sales:'/api/marketplace/dashboard?view=home&year='+year+'&month='+Number(month),
   finance:'/api/finance/marketplace?view=home&year='+year+'&month='+Number(month)
  };
  setResult({});
  for(const [key,url] of Object.entries(urls)){
   fetch(url,{signal:controller.signal,cache:'no-store'}).then(async res=>{
    if(!res.ok)throw Error();
    const json=await res.json();
    return key==='sales'?json.rows:json.channels;
   }).catch(()=>null).then(data=>{
    if(!controller.signal.aborted)setResult(prev=>({...prev,period,[key]:data??null}));
   });
  }
  return ()=>controller.abort();
 },[period,month,year,reload]);
 const data=result.period===period?result:{};
 const selected=availableShops.filter(s=>shop==='all'||shop===s.key);
 const keys=['sales','finance'];
 const failed=keys.some(k=>data[k]===null),pending=keys.some(k=>data[k]===undefined);
 const financeFor=(s,key)=>{const values=(data.finance||[]).filter(c=>s.codes.includes(c.code));return values.length&&values.every(c=>c[key]!=null)?sum(values,key):null};
 const total=key=>selected.length&&selected.every(s=>financeFor(s,key)!=null)?selected.reduce((n,s)=>n+financeFor(s,key),0):null;
 const rows=(data.sales||[]).filter(r=>selected.some(s=>s.codes.includes(r.channel_code)));
 const current=rows.filter(r=>r.period===period);
 const previous=orderCount(rows.filter(r=>r.period===monthAt(period,-1)));
 const count=orderCount(current),done=orderCount(current,'SELESAI'),canceled=orderCount(current,'BATAL');
 const statuses=[['Selesai',done],['Status lainnya',count-done-canceled],['Batal',canceled]];
 const change=previous?(count/previous-1)*100:null;
 return <div className="volt-home" aria-busy={pending}>
  <div className="v-flex v-intro">
   <div><h1>Dashboard Marketplace</h1><p>Ringkasan berdasarkan bulan pesanan dibuat</p></div>
   <div className="v-filters">
    <select aria-label="Marketplace" value={shop} onChange={e=>setShop(e.target.value)}><option value="all">Semua Marketplace</option>{availableShops.map(s=><option key={s.key} value={s.key}>{s.name}</option>)}</select>
    <select aria-label="Bulan pesanan dibuat" value={month} onChange={e=>setPeriod(year+'-'+e.target.value)}>{ORDER_MONTHS.map((m,i)=><option key={m} value={String(i+1).padStart(2,'0')}>{m}</option>)}</select>
    <select aria-label="Tahun" value={year} onChange={e=>setPeriod(e.target.value+'-'+month)}>{orderYears(initialMonth().slice(0,4),year).map(y=><option key={y}>{y}</option>)}</select>
   </div>
  </div>
  {failed&&<div className="v-flex v-warn" role="alert">Sebagian data belum tersedia. Total yang belum lengkap ditandai dengan tanda pisah.<button onClick={()=>setReload(n=>n+1)}>Coba lagi</button></div>}
  <div className="v-kpis">
   <Link className="v-box v-hero" href="/finance/marketplace-finance"><span><Icon name="wallet"/>Pendapatan Bruto</span><strong>{money(total('gross'))}</strong><small>Marketplace Finance <Icon name="arrow" size={15}/></small></Link>
   <Link className="v-box" href="/finance/rincian-keuangan"><span><i><Icon name="bank"/></i>Dana Diterima<Icon name="open" size={16}/></span><strong>{money(total('net'))}</strong><small>Setelah potongan dan penyesuaian</small></Link>
   <Link className="v-box" href="/sales/marketplace-orders"><span><i><Icon name="bag"/></i>Total Pesanan<Icon name="open" size={16}/></span><strong>{data.sales?format(count):'—'}</strong>
    <small>{data.sales&&change!==null?<><b className={change<0?'negative':''}>{change>0?'+':''}{pct(change)}</b>vs bulan lalu</>:'Nomor pesanan unik'}</small></Link>
  </div>
  <div className="v-viz">
   {data.sales&&rows.some(r=>!['SHOPEE_MY','SHOPEE_SG'].includes(r.channel_code))?<Chart rows={rows.filter(r=>!['SHOPEE_MY','SHOPEE_SG'].includes(r.channel_code))} period={period}/>:<section className="v-box v-empty">{data.sales===null?'Grafik tidak tersedia':data.sales?'Grafik nilai produk tersedia untuk marketplace Indonesia (IDR).':'Memuat grafik…'}</section>}
   <section className="v-box v-status"><div className="v-flex"><h2>Status Pesanan</h2><Link href="/sales/marketplace-orders" aria-label="Buka Marketplace Orders"><Icon name="open"/></Link></div>
    {statuses.map(([name,num])=><div className="v-status-row" key={name}><div className="v-flex"><span>{name}</span><b>{data.sales?format(num):'—'}</b></div><div className="v-track"><div style={{width:(count?100*num/count:0)+'%'}}/></div></div>)}
    <div className="v-flex v-rate">Tingkat penyelesaian<b>{count?pct(100*done/count):'—'}</b></div>
   </section>
  </div>
  <section className="v-box v-market"><div className="v-flex"><h2>Performa Marketplace</h2><Link href="/finance/rincian-keuangan">Lihat rincian <Icon name="arrow" size={16}/></Link></div>
   <div className="v-scroll"><table><thead><tr>{['Marketplace','Pesanan','Selesai','Batal','Pendapatan Bruto','Dana Diterima'].map(t=><th key={t}>{t}</th>)}</tr></thead>
    <tbody>{selected.map(s=>{
     const r=current.filter(entry=>s.codes.includes(entry.channel_code));
     return <tr key={s.key}><td><Link href={'/sales/marketplace-orders/'+s.slug}><i className={s.key}>{s.key==='shopee'?'S':'♪'}</i>{s.name}<Icon name="open" size={14}/></Link></td>
      {['','SELESAI','BATAL'].map(k=><td key={k}>{data.sales?format(k?orderCount(r,k):orderCount(r)):'—'}</td>)}
      <td>{money(financeFor(s,'gross'))}</td><td>{money(financeFor(s,'net'))}</td></tr>;
    })}</tbody>
   </table></div>
  </section>
  <div className="v-footer"><small role="status">{pending?'Memuat data…':data.sales&&!count?'Belum ada pesanan pada periode ini.':'Sumber data · Marketplace Orders & Marketplace Finance'}</small>
   <Link href="/upload/master-pesanan">Upload Master Pesanan</Link><Link href="/upload/master-pencairan">Upload Master Pencairan</Link>
  </div>
 </div>
}
export default function Dashboard(){return <AppShell><Overview/></AppShell>}
