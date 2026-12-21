'use client';
import {combineFinanceIdr} from '../lib/shopee-export-finance.mjs';
import {useEffect,useMemo,useState} from 'react';
import ShopeeIdFinance from './shopee-id-finance.jsx';
import ShopeeSgFinance from './shopee-sg-finance.jsx';
import ShopeeMyFinance from './shopee-my-finance.jsx';
import TikTokTokopediaFinanceOverview from './tt-tp-finance-overview.jsx';
import {initialMonth,orderYears,ORDER_MONTHS as MONTHS} from '../lib/finance-order-month.mjs';
import {groupFinanceByCurrency,hasIncome,groupFinanceSellerCenters} from '../lib/marketplace-finance-summary.mjs';
import {useAccount} from './account-context.jsx';
import {mayUseChannel} from '../lib/account-permissions.mjs';

const OPTIONS=[
 ['ALL','Semua marketplace'],
 ['SHOPEE_ID','Shopee Indonesia'],
 ['TIKTOK_TOKOPEDIA','TikTok & Tokopedia'],
 ['SHOPEE_MY','Shopee Malaysia'],
 ['SHOPEE_SG','Shopee Singapore']
];
const fmt=n=>Number(n||0).toLocaleString('id-ID');
function money(n,currency){
 if(n==null)return '—';
 try{return new Intl.NumberFormat('id-ID',{style:'currency',currency:currency||'IDR',minimumFractionDigits:0,maximumFractionDigits:currency==='IDR'?0:2}).format(Number(n));}
 catch{return String(n);}
}
function Metric({label,value,sub,net=false}){
 return <article className={'mf-metric'+(net?' mf-net-metric':'')}><span>{label}</span><strong>{value}</strong><small>{sub}</small></article>;
}
const financeColumns=[
 ['Pendapatan (Income)','gross'],['Refund / pengembalian','refunds'],
 ['Biaya marketplace (neto)','fees'],['Penyesuaian (neto)','adjustment'],
 ['Dana Diterima (Net)','net']
];
const currencyName=code=>({IDR:'Indonesia (IDR)',MYR:'Malaysia (MYR)',SGD:'Singapura (SGD)'})[code]||code;
const sourceName=code=>({SHOPEE_INCOME:'Income Shopee',SHOPEE_MY_INCOME:'Income Shopee MY',SHOPEE_SG_INCOME:'Income Shopee SG',TT_TP_INCOME:'Income TikTok–Tokopedia',MARKETPLACE_SETTLEMENT:'Settlement marketplace'})[code]||'Income';
const descriptions={
 gross:'Subtotal produk Shopee + Total Pendapatan TikTok–Tokopedia sesuai Income.',
 refunds:'Informasi refund dari sumber; bukan potongan ulang pada dana neto.',
 fees:'Biaya marketplace sesuai sumber Income / Settlement.',
 adjustment:'Penyesuaian terverifikasi, termasuk net kompensasi/potongan pembatalan Shopee MY/SG.',
 net:'Jumlah dana neto aktual dari file Income / Settlement.'
};
function CurrencySummary({group,loading,error}){
 const ready=group&&group.availableChannels>0;
 return <section className="mf-currency-summary" aria-label={'Ringkasan '+currencyName(group.currency)}>
  <div className="mf-section-title"><div><h2>{currencyName(group.currency)}</h2>
   <p>{loading?'Memuat data pencairan…':error?'Ringkasan belum dapat ditampilkan.':ready?group.availableChannels+' dari '+group.channelCount+' channel memiliki data pencairan.':'Belum ada data pencairan pada periode ini.'}</p></div></div>
  <div className="mf-metrics mf-all-metrics">
   {financeColumns.map(([label,key])=><Metric key={key} label={label} net={key==='net'}
    value={loading?'…':ready&&!error?money(group[key],group.currency):'—'}
    sub={descriptions[key]}/>)}
  </div>
 </section>;
}
export default function MarketplaceFinance({initialSelection={}}){
 const account=useAccount();
 const [currentYear,currentMonth]=initialMonth().split('-').map(Number);
 const [year,setYear]=useState(initialSelection.year||currentYear);
 const [month,setMonth]=useState(initialSelection.month||currentMonth);
 const [channel,setChannel]=useState(()=>{const selected=initialSelection.channel||'TIKTOK_TOKOPEDIA';return selected==='ALL'||mayUseChannel(account,'marketplace_finance',selected)?selected:'ALL'});
 const [refresh,setRefresh]=useState(0);
 const [loading,setLoading]=useState(true);
 const [data,setData]=useState(null);
 const [error,setError]=useState('');
 useEffect(()=>{
   if(channel!=='ALL'){setLoading(false);setError('');setData(null);return;}
   const controller=new AbortController();
   setLoading(true);setError('');setData(null);
   fetch('/api/finance/marketplace?year='+year+'&month='+month,{signal:controller.signal,cache:'no-store'})
    .then(async r=>{const body=await r.json();if(!r.ok)throw Error(body.error||'Data gagal dimuat');return body;})
    .then(body=>{if(!controller.signal.aborted)setData(body)})
    .catch(e=>{if(e.name!=='AbortError'){setError(e.message||'Data gagal dimuat.');setData(null);}})
    .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
   return ()=>controller.abort();
 },[year,month,refresh,channel]);
 const channels=data?.channels||[];
 const shown=useMemo(()=>channel==='ALL'?channels:channels.filter(c=>c.code===channel),[channels,channel]);
 const sellerCenters=useMemo(()=>groupFinanceSellerCenters(shown),[shown]);
 const totalOrders=shown.reduce((sum,c)=>sum+c.orders,0);
 const totalEntries=shown.reduce((sum,c)=>sum+c.settlementEntries,0);
 const groups=useMemo(()=>groupFinanceByCurrency(sellerCenters),[sellerCenters]);
 const visibleGroups=groups.filter(group=>group.currency==='IDR'||group.availableChannels>0||channel!=='ALL');
 const emptyGroups=groups.filter(group=>!visibleGroups.includes(group));
 const fallbackCurrency=channel==='SHOPEE_MY'?'MYR':channel==='SHOPEE_SG'?'SGD':'IDR';
 const summaries=visibleGroups.length?visibleGroups:[{currency:fallbackCurrency,availableChannels:0,channelCount:0}];
 const years=orderYears(currentYear,year);
 const idrRows=shown.filter(c=>c.currency==='IDR'&&hasIncome(c));
 const foreignRows=shown.filter(c=>['MYR','SGD'].includes(c.currency));
 const converted=foreignRows.reduce((sum,c)=>sum+Number(c.convertedIdr||0),0);
 const missing=foreignRows.reduce((sum,c)=>sum+Number(c.missingConversion||0),0);
 const combined=idrRows.reduce((sum,c)=>sum+Number(c.net||0),0)+converted;
 const hasCombined=idrRows.length>0||foreignRows.some(c=>c.convertedIdr!=null);
 const consolidated=useMemo(()=>combineFinanceIdr(shown),[shown]);
 return <div className="mf-page">
   <div className="mf-heading">
     <div><p className="mf-kicker">FINANCE / MARKETPLACE</p><h1>Marketplace Finance</h1>
     <p>Ringkasan pendapatan dan pencairan marketplace berdasarkan bulan pesanan dibuat.</p></div>
     <span className="mf-source-pill">Neon PostgreSQL</span>
   </div>
   <section className="mf-toolbar" aria-label="Filter Marketplace Finance">
     <label>Marketplace
       <select value={channel} onChange={e=>setChannel(e.target.value)}>
         {OPTIONS.filter(([key])=>key==='ALL'||mayUseChannel(account,'marketplace_finance',key)).map(([key,label])=><option key={key} value={key}>{label}</option>)}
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
   {channel==='SHOPEE_ID' ? <ShopeeIdFinance year={year} month={month} refresh={refresh}/> : channel==='SHOPEE_MY' ? <ShopeeMyFinance year={year} month={month} refresh={refresh}/> : channel==='SHOPEE_SG' ? <ShopeeSgFinance year={year} month={month} refresh={refresh}/> : ['TIKTOK_TOKOPEDIA','TIKTOK_ID','TOKOPEDIA'].includes(channel) ? <TikTokTokopediaFinanceOverview year={year} month={month} channel={channel} refresh={refresh}/> : <>
   <div className="mf-facts">
     <div><span>Basis laporan</span><strong>Bulan Pesanan Dibuat</strong></div>
     <div><span>Periode</span><strong>{MONTHS[month-1]} {year}</strong></div>
     <div><span>Pesanan pada master</span><strong>{loading?'Memuat...':error?'—':fmt(totalOrders)}</strong></div>
     <div><span>Baris pencairan tercatat</span><strong>{loading?'Memuat...':error?'—':fmt(totalEntries)}</strong></div>
   </div>
   <div className="mf-section-title"><div><h2>Ringkasan Keuangan {channel==='ALL'?'Semua Marketplace':''}</h2>
    <p>{channel==='ALL'?'Ringkasan rupiah gabungan berdasarkan Income dan Balance Shopee Flexi. Nilai mata uang asli tetap tersedia di bawah.':'Dana diterima mengikuti nilai neto sumber, bukan master pesanan.'}</p></div></div>
   {!loading&&!error&&data&&channel==='ALL'&&<section className="mf-currency-summary" aria-label="Ringkasan gabungan rupiah">
    <div className="mf-section-title"><div><h2>Semua Marketplace (IDR)</h2>
     <p>{consolidated.missingComponentRates?fmt(consolidated.missingComponentRates)+' pesanan luar negeri tanpa kurs efektif per komponen. Komponen rupiah hanya mencakup data yang dapat dikonversi.':'Komponen luar negeri menggunakan kurs efektif per pesanan.'} {consolidated.unavailableChannels?fmt(consolidated.unavailableChannels)+' channel belum memiliki data pencairan.':''}</p></div></div>
    <div className="mf-metrics mf-all-metrics">
     {financeColumns.map(([label,key])=><Metric key={key} label={label} net={key==='net'} value={money(consolidated[key],'IDR')} sub={key==='net'?(missing?fmt(missing)+' pesanan belum cocok Balance; total sementara.':'Dana net aktual IDR + Balance Flexi.'):key==='fees'?'Biaya marketplace termasuk ongkir neto.':'Nilai IDR dan ekuivalen pesanan dengan kurs efektif.'}/>)}
    </div>
   </section>}
   {!loading&&!error&&data&&channel==='SHOPEE_SG'&&<div className="mf-metrics mf-all-metrics">
    <Metric label="Dana Diterima Shopee SG (IDR)" value={hasCombined?money(combined,'IDR'):'—'} sub={missing?fmt(missing)+' pesanan belum memiliki konversi; total sementara.':'Nilai rupiah terverifikasi dari Balance Flexi.'} net/>
   </div>}
   {summaries.map(group=><CurrencySummary key={group.currency} group={group} loading={loading} error={error}/>)}
   {!loading&&!error&&emptyGroups.length>0&&<p className="mf-missing-currency">{emptyGroups.map(group=>currencyName(group.currency)).join(' dan ')}: belum ada data pencairan untuk periode ini. Tidak dimasukkan ke total rupiah.</p>}
   <section className="mf-panel">
     <div className="mf-panel-top"><div><h2>Rincian Keuangan per Marketplace</h2>
      <p>Setiap channel dihitung sekali sesuai file Income. TikTok dan Tokopedia berasal dari satu Seller Center.</p></div></div>
     <div className="mf-table-wrap">
       <table className="mf-table mf-finance-table">
         <thead><tr><th>Marketplace</th><th>Mata uang</th><th>Pesanan</th><th>Baris pencairan</th>
          {financeColumns.map(([label,key])=><th className="mf-amount" key={key}>{label}</th>)}<th>Status data</th></tr></thead>
         <tbody>
           {loading?<tr><td colSpan={10} className="mf-center">Mengambil data dari Neon...</td></tr>
           :error?<tr><td colSpan={10} className="mf-center">Data belum dapat ditampilkan.</td></tr>
           :shown.length===0?<tr><td colSpan={10} className="mf-center">Tidak ada marketplace tersedia.</td></tr>
           :sellerCenters.map(item=><tr key={item.code}><td><b>{item.name}</b><small>{sourceName(item.source)}</small></td>
            <td>{item.currency}</td><td>{fmt(item.orders)}</td><td>{fmt(item.settlementEntries)}</td>
            {financeColumns.map(([,key])=><td key={key} className={'mf-amount'+(key==='net'?' mf-net-cell':'')}>{hasIncome(item)?money(item[key],item.currency):'—'}{item.currency!=='IDR'&&item.convertedComponents?.[key]!=null&&<small>{money(item.convertedComponents[key],'IDR')} · {key==='net'?'aktual':'ekuivalen'}</small>}</td>)}
            <td><span className={'mf-status '+(hasIncome(item)?'mf-ready':'mf-waiting')}>{hasIncome(item)?'Ada data pencairan':'Menunggu impor pencairan'}</span></td></tr>)}
         </tbody>
         {!loading&&!error&&groups.length>0&&<tfoot>{groups.map(group=><tr key={group.currency}>
          <td>Total {group.currency}</td><td>{group.currency}</td><td>{fmt(group.orders)}</td><td>{fmt(group.settlementEntries)}</td>
          {financeColumns.map(([,key])=><td key={key} className={'mf-amount'+(key==='net'?' mf-net-cell':'')}>{money(group[key],group.currency)}</td>)}
          <td>{group.availableChannels}/{group.channelCount} channel</td>
         </tr>)}</tfoot>}
       </table>
     </div>
     <div className="mf-panel-foot">Data pencairan dikelompokkan berdasarkan bulan pesanan dibuat, bukan bulan dana dilepas. Tanggal pencairan tetap menjadi atribut transaksi untuk rekonsiliasi.</div>
   </section>
   <section className="mf-next">
     <h2>Dasar penghitungan</h2>
     <p>Untuk Shopee ID, pendapatan mengikuti subtotal produk bruto. Untuk TikTok–Tokopedia, Total Pendapatan telah memperhitungkan diskon dan refund. Nominal refund bersifat informasi dan tidak dikurangkan lagi dari dana neto. Komponen voucher, ongkir, dan biaya mengikuti rincian masing-masing marketplace. Shopee MY dan SG memisahkan pembatalan dari pendapatan, refund, serta biaya normal; arus dana pembatalan masuk penyesuaian neto.</p>
     <p>Transaksi yang belum cair atau belum cocok dengan syarat pelaporan tidak ditambahkan sebagai dana diterima. MYR dan SGD tetap ditampilkan dalam mata uang asli. Dana net IDR berasal dari Balance Shopee Flexi yang cocok dengan nomor pesanan. Ekuivalen rupiah komponen dihitung dari kurs efektif setiap pesanan dengan dana net nonnol; komponen tanpa kurs tidak dimasukkan.</p>
   </section>
   </>}
 </div>;
}

