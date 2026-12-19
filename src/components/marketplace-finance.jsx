'use client';
import {useEffect,useState,useRef} from 'react';
import {combineFinanceIdr} from '../lib/shopee-export-finance.mjs';
import ShopeeIdFinance from './shopee-id-finance.jsx';
import ShopeeSgFinance from './shopee-sg-finance.jsx';
import ShopeeMyFinance from './shopee-my-finance.jsx';
import TikTokTokopediaFinanceOverview from './tt-tp-finance-overview.jsx';
import {initialMonth,orderYears,ORDER_MONTHS as MONTHS} from '../lib/finance-order-month.mjs';

const OPTIONS=[['ALL','Semua Marketplace'],['SHOPEE_ID','Shopee ID'],['TIKTOK_TOKOPEDIA','TikTok & Tokopedia'],['TIKTOK_ID','TikTok'],['TOKOPEDIA','Tokopedia'],['SHOPEE_MY','Shopee MY'],['SHOPEE_SG','Shopee SG']];
const names=Object.fromEntries(OPTIONS);
const codes=['SHOPEE_ID','TIKTOK_ID','TOKOPEDIA','SHOPEE_MY','SHOPEE_SG'];
const colors={SHOPEE_ID:'#e77d47',TIKTOK_ID:'#a1a5b5',TOKOPEDIA:'#36b383',SHOPEE_MY:'#d1a06a',SHOPEE_SG:'#a68be6'};
const fmt=n=>Number(n||0).toLocaleString('id-ID');
const value=n=>n!=null&&Number.isFinite(Number(n))?Number(n):null;
const money=(n,c='IDR')=>value(n)==null?'—':new Intl.NumberFormat('id-ID',{style:'currency',currency:c,maximumFractionDigits:c==='IDR'?0:2,minimumFractionDigits:c==='IDR'?0:2}).format(Number(n));
const short=n=>value(n)==null?'—':Math.abs(n)>=1e9?(n<0?'-Rp':'Rp')+(Math.abs(n)/1e9).toLocaleString('id-ID',{maximumFractionDigits:2})+' M':Math.abs(n)>=1e6?(n<0?'-Rp':'Rp')+(Math.abs(n)/1e6).toLocaleString('id-ID',{maximumFractionDigits:1})+' jt':money(n);
const percent=n=>value(n)==null?'—':Number(n).toLocaleString('id-ID',{maximumFractionDigits:1})+'%';
const tone=n=>Number(n)<0?'mf-d-negative':'';
const scope=(rows,channel)=>channel==='ALL'?rows:channel==='TIKTOK_TOKOPEDIA'?rows.filter(r=>['TIKTOK_ID','TOKOPEDIA'].includes(r.code)):rows.filter(r=>r.code===channel);
const idr=(r,k)=>r.settlementEntries>0?value(r.currency==='IDR'?r[k]:k==='net'?r.convertedIdr:r.convertedComponents?.[k]):null;
const period=(year,month)=>year+'-'+String(month).padStart(2,'0');
const periods=(year,month)=>Array.from({length:6},(_,i)=>new Date(Date.UTC(year,month-6+i,1))).map(d=>period(d.getUTCFullYear(),d.getUTCMonth()+1)).filter(p=>p>='2026-01');
const periodLabel=p=>MONTHS[Number(p.slice(5))-1]+' '+p.slice(0,4);
const sum=(rows,key)=>rows.reduce((n,r)=>n+Number(r[key]||0),0);
function Metric({label,amount,sub,net=false,delta}){
 return <article className={'mf-d-metric'+(net?' mf-d-net':'')}><span>{label}</span><strong className={tone(amount)} title={money(amount)}>{money(amount)}</strong><small>{delta!=null&&<b className={delta>=0?'mf-d-positive':'mf-d-negative'}>{delta>=0?'▲ +':'▼ '}{percent(delta)} </b>}{sub}</small></article>;
}
function Trend({points,selected,channel,error,loading}){
 const nums=points.map(p=>p.net).filter(v=>v!=null);
 const rawMax=Math.max(1,...nums.map(Math.abs)),unit=Math.pow(10,Math.floor(Math.log10(rawMax/3))),step=Math.ceil(rawMax/3/unit)*unit;
 const top=Math.max(step,Math.ceil(Math.max(0,...nums)/step)*step),bottom=Math.min(0,Math.floor(Math.min(0,...nums)/step)*step),range=top-bottom;
 const ticks=Array.from({length:Math.round(range/step)+1},(_,i)=>top-i*step);
 const zero=top/range*100;
 return <section className="mf-d-panel"><div className="mf-d-panel-head"><div><h2>Tren Dana Diterima</h2><p>6 bulan terakhir · {names[channel]}</p></div><span>IDR</span></div>
 {loading?<div className="mf-d-empty">Memuat grafik…</div>:error?<div className="mf-d-empty">Grafik belum dapat dimuat. Silakan muat ulang.</div>:!nums.length?<div className="mf-d-empty">Belum ada data pencairan pada periode ini.</div>:<>
 <div className="mf-d-chart" role="img" aria-label={'Grafik dana diterima: '+points.map(p=>periodLabel(p.period)+' '+money(p.net)).join(', ')}>
 <div className="mf-d-axis">{ticks.map(v=><span key={v} style={{top:(top-v)/range*100+'%'}}>{v===0?'0':short(v).replace('Rp','')}</span>)}</div>
 <div className="mf-d-plot">{ticks.map(v=><i key={v} className={'mf-d-grid'+(v===0?' mf-d-base':'')} style={{top:(top-v)/range*100+'%'}}/>)}
 {points.map(p=>{const n=p.net,positive=n==null||n>=0;return <div className={'mf-d-barcol'+(p.period===selected?' is-active':'')} key={p.period}>
 {n!=null?<><div className={'mf-d-bar'+(!positive?' is-negative':'')} style={{top:positive?(top-n)/range*100+'%':zero+'%',height:Math.max(.5,Math.abs(n)/range*100)+'%'}} title={periodLabel(p.period)+': '+money(n)}/><span className="mf-d-barvalue" style={positive?{top:(top-n)/range*100+'%',transform:'translate(-50%,-105%)'}:{top:(top-n)/range*100+'%',transform:'translate(-50%,3px)'}}>{short(n).replace('Rp','')}{p.partial?'*':''}</span></>:<span className="mf-d-barvalue" style={{top:zero+'%'}}>—</span>}
 <span className="mf-d-month">{periodLabel(p.period).split(' ')[0].slice(0,3)} <small>{p.period.slice(2,4)}</small></span></div>})}
 </div></div>
 <p className="mf-d-caption">Bulan pesanan dibuat. {points.some(p=>p.partial)?'* Sebagian channel atau konversi belum tersedia.':''} Tanda — berarti belum ada nilai, bukan nol.</p></>}
 </section>;
}
function Ranking({rows,channel,onSelect,loading,month}){
 const known=rows.filter(r=>r.net!=null).sort((a,b)=>b.net-a.net),unknown=rows.filter(r=>r.net==null),total=known.reduce((a,r)=>a+r.net,0),max=Math.max(1,...known.map(r=>Math.abs(r.net)));
 return <section className="mf-d-panel"><div className="mf-d-panel-head"><div><h2>Peringkat Dana Diterima</h2><p>Kontribusi semua marketplace · {month}</p></div><span>IDR</span></div>
 {loading?<div className="mf-d-empty">Memuat peringkat…</div>:!known.length?<div className="mf-d-empty">Belum ada pencairan untuk diperingkat.</div>:<>
 <div className="mf-d-ranking">{known.map((r,i)=><button type="button" key={r.code} className={'mf-d-rank'+(channel===r.code?' is-selected':'')} aria-label={'Lihat '+names[r.code]} onClick={()=>onSelect(r.code)}><span className="mf-d-ranknum">{i+1}</span><span className="mf-d-rankbody"><span className="mf-d-ranklabel"><span>{names[r.code]} <small>{total>0?percent(r.net/total*100):'—'}</small></span><strong className={tone(r.net)}>{short(r.net)}</strong></span><span className="mf-d-track"><span style={{width:Math.abs(r.net)/max*100+'%',background:colors[r.code]}}/></span></span></button>)}</div>
 <p className="mf-d-caption">{known[0]?.net>0&&total>0?names[known[0].code]+' menyumbang '+percent(known[0].net/total*100)+' dari dana tercatat. ':''}{unknown.length?unknown.map(r=>names[r.code]).join(', ')+': belum ada nilai IDR.':''}</p></>}
 </section>;
}
function Composition({totals,shown,loading}){
 const {gross,net,fees,refunds,adjustment}=totals;
 const ratio=gross>0&&net!=null?net/gross*100:null;
 const info=shown.some(r=>r.refundIsInformational&&r.settlementEntries>0);
 const list=[['Dana diterima (net)',net,'var(--v-green)'],['Biaya marketplace (neto)',fees,'var(--v-amber)'],[info?'Refund / pengembalian (termasuk informasi)': 'Refund / pengembalian',refunds,'var(--v-red)'],['Penyesuaian neto',adjustment,'var(--v-purple)']];
 const max=Math.max(1,Math.abs(gross||0),...list.map(x=>Math.abs(x[1]||0)));
 return <section className="mf-d-panel"><div className="mf-d-panel-head"><div><h2>Komposisi Pendapatan</h2><p>Nilai dibandingkan pendapatan sesuai Income</p></div>{ratio!=null&&<strong className="mf-d-positive">{percent(ratio)} neto</strong>}</div>
 {loading?<div className="mf-d-empty">Memuat komponen…</div>:gross==null?<div className="mf-d-empty">Belum ada data pendapatan.</div>:<><div className="mf-d-composition">
 <div className="mf-d-bruto"><span>Pendapatan sesuai Income</span><strong>{money(gross)}</strong></div>
 {list.map(([label,v,color])=><div key={label} className="mf-d-comprow"><div><span>{label}</span><strong className={tone(v)}>{money(v)}</strong></div><div className="mf-d-track"><span style={{width:v==null?'0%':Math.abs(v)/max*100+'%',background:color}}/></div></div>)}</div>
 <p className="mf-d-caption">{info?'Refund TikTok–Tokopedia sudah tercakup dalam Total Pendapatan sumber dan tidak dipotong ulang. ':''}Bar menunjukkan besaran masing-masing komponen, bukan pembagian 100%.</p></>}
 </section>;
}
function Validation({channels,loading}){
 const foreign=channels.filter(r=>['MYR','SGD'].includes(r.currency));
 const n=sum(foreign,'nonzeroOrders'),matched=sum(foreign,'matchedNonzeroOrders'),missing=sum(foreign,'missingConversion'),rates=sum(foreign,'missingComponentRates'),without=sum(foreign,'masterWithoutIncome');
 const adjust=combineFinanceIdr(foreign).adjustment;
 return <section className="mf-d-panel"><div className="mf-d-panel-head"><div><h2>Validasi &amp; Konversi</h2><p>Balance Shopee Flexi · MY dan SG</p></div><span className={missing||rates?'mf-d-negative':'mf-d-positive'}>{loading?'…':n===0?'Belum ada data':missing||rates?'Perlu diperiksa':'Cocok'}</span></div>
 <div className="mf-d-cover"><strong className={missing?'mf-d-negative':'mf-d-positive'}>{loading||!n?'—':percent(matched/n*100)}</strong><span>{loading?'':fmt(matched)+' / '+fmt(n)+' pesanan net nonnol cocok'}</span></div>
 <div className="mf-d-track mf-d-health"><span style={{width:n?matched/n*100+'%':'0%',background:'var(--v-green)'}}/></div>
 <dl className="mf-d-validation"><div><dt>Belum cocok Balance</dt><dd className={missing?'mf-d-negative':''}>{loading?'…':fmt(missing)+' pesanan'}</dd></div><div><dt>Belum punya kurs komponen</dt><dd className={rates?'mf-d-negative':''}>{loading?'…':fmt(rates)+' pesanan'}</dd></div><div><dt>Master MY/SG tanpa Income</dt><dd>{loading?'…':fmt(without)+' pesanan'}</dd></div><div><dt>Arus pembatalan neto MY/SG</dt><dd className={tone(adjust)}>{loading?'…':money(adjust)}</dd></div></dl>
 <p className="mf-d-caption">Pencairan net nol tidak memerlukan kurs. Master tanpa Income belum dihitung sebagai dana diterima.</p></section>;
}
function DetailTable({rows,all,totals,loading,onSelect}){
 const keys=['gross','refunds','fees','adjustment','net'],labels=['Pendapatan','Refund','Biaya neto','Penyesuaian','Dana diterima'];
 const netAll=combineFinanceIdr(all).net;
 const sorted=[...rows].sort((a,b)=>(idr(b,'net')??-Infinity)-(idr(a,'net')??-Infinity));
 return <section className="mf-panel mf-d-table"><div className="mf-panel-top"><h2>Rincian Keuangan per Marketplace</h2><p>Nilai rupiah aktual atau ekuivalen per pesanan. Klik Lihat untuk membuka rincian khusus marketplace.</p></div><div className="mf-table-wrap"><table className="mf-table"><thead><tr><th>Marketplace</th>{labels.map(l=><th key={l}>{l}</th>)}<th>Kontribusi</th><th>Detail</th></tr></thead><tbody>{loading?<tr><td colSpan={8} className="mf-center">Memuat data pencairan…</td></tr>:!sorted.length?<tr><td colSpan={8} className="mf-center">Belum ada data.</td></tr>:sorted.map(r=><tr key={r.code}><td><b><i style={{background:colors[r.code]}}/>{names[r.code]||r.name}</b><small>{r.settlementEntries?fmt(r.settlementEntries)+' baris Income':'Belum ada Income'}</small></td>{keys.map(k=><td key={k} className={tone(idr(r,k))+(k==='net'?' mf-d-net-cell':'')}><strong>{money(idr(r,k))}</strong>{r.currency!=='IDR'&&r.settlementEntries>0&&r[k]!=null&&<small>{money(r[k],r.currency)}</small>}</td>)}<td>{netAll>0&&idr(r,'net')!=null?percent(idr(r,'net')/netAll*100):'—'}</td><td><button type="button" className="mf-d-detail" onClick={()=>onSelect(r.code,true)}>Lihat</button></td></tr>)}</tbody>{!loading&&sorted.length>0&&<tfoot><tr><td>Total pilihan (IDR)</td>{keys.map(k=><td key={k} className={tone(totals[k])+(k==='net'?' mf-d-net-cell':'')}>{money(totals[k])}</td>)}<td>{netAll>0&&totals.net!=null?percent(totals.net/netAll*100):'—'}</td><td/></tr></tfoot>}</table></div><div className="mf-panel-foot">Dana net luar negeri memakai nilai aktual Balance Flexi. Pendapatan dan biaya memakai ekuivalen kurs per pesanan. Nilai yang belum tersedia ditandai —.</div></section>;
}
export default function MarketplaceFinance(){
 const [currentYear,currentMonth]=initialMonth().split('-').map(Number);
 const [year,setYear]=useState(currentYear),[month,setMonth]=useState(currentMonth),[channel,setChannel]=useState('ALL'),[refresh,setRefresh]=useState(0);
 const [result,setResult]=useState(null),[loading,setLoading]=useState(true),[error,setError]=useState('');const detail=useRef(null);
 const selectedPeriod=period(year,month);
 useEffect(()=>{const controller=new AbortController();setLoading(true);setError('');setResult(null);
 fetch('/api/finance/marketplace?year='+year+'&month='+month+'&history=1',{signal:controller.signal,cache:'no-store'})
 .then(async r=>{const b=await r.json();if(!r.ok)throw Error(b.error||'Data gagal dimuat.');return b;})
 .then(b=>{if(!controller.signal.aborted)setResult(b)})
 .catch(e=>{if(!controller.signal.aborted)setError(e.message)})
 .finally(()=>{if(!controller.signal.aborted)setLoading(false)});
 return()=>controller.abort()},[year,month,refresh]);
 const data=result?.period===selectedPeriod?result:null;
 const all=(data?.channels||[]).filter(r=>codes.includes(r.code)),shown=scope(all,channel),totals=combineFinanceIdr(shown);
 const expected=channel==='ALL'?codes:channel==='TIKTOK_TOKOPEDIA'?['TIKTOK_ID','TOKOPEDIA']:[channel];
 const points=periods(year,month).map(p=>{const a=scope((data?.history||[]).filter(r=>r.period===p).map(r=>({...r,code:r.channel_code})),channel);let net=null;const vals=a.filter(r=>value(r.net_idr)!=null);if(vals.length)net=vals.reduce((n,r)=>n+Number(r.net_idr),0);
 if(p===selectedPeriod)net=totals.net;
 return {period:p,net,partial:p===selectedPeriod?shown.filter(r=>idr(r,'net')!=null).length<expected.length||totals.missingConversion>0:vals.length<expected.length||sum(a,'missing')>0};});
 const previous=points.at(-2),current=points.at(-1);
 const delta=previous?.net>0&&current?.net!=null&&!previous.partial&&!current.partial?(current.net-previous.net)/previous.net*100:null;
 const incomplete=totals.missingConversion>0||totals.missingComponentRates>0||totals.unavailableChannels>0;
 const ranking=all.map(r=>({...r,net:idr(r,'net')}));
 function choose(next,scroll=false){setChannel(next);if(scroll)setTimeout(()=>detail.current?.scrollIntoView({behavior:'smooth',block:'start'}),0)}
 return <div className="mf-page mf-dashboard">
 <div className="mf-heading"><div><p className="mf-kicker">FINANCE / MARKETPLACE</p><h1>Marketplace Finance</h1><p>Ringkasan dana diterima dan performa pencairan berdasarkan bulan pesanan dibuat.</p></div></div>
 <section className="mf-toolbar mf-d-toolbar" aria-label="Filter Marketplace Finance">
 <label>Marketplace<select value={channel} onChange={e=>choose(e.target.value)}>{OPTIONS.map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
 <label>Bulan pesanan dibuat<select value={month} onChange={e=>setMonth(Number(e.target.value))}>{MONTHS.map((name,i)=><option key={i} value={i+1}>{name}</option>)}</select></label>
 <label>Tahun<select value={year} onChange={e=>setYear(Number(e.target.value))}>{orderYears(currentYear,year).map(y=><option key={y} value={y}>{y}</option>)}</select></label><span className="mf-d-currency">Nilai ringkasan dalam IDR</span>
 <button type="button" className="mf-refresh" onClick={()=>setRefresh(n=>n+1)} disabled={loading}>{loading?'Memuat…':'↻ Muat ulang'}</button>
 </section>
 {error&&<div role="alert" className="mf-error">{error}</div>}
 {!loading&&!error&&incomplete&&<div className="mf-d-notice">Ringkasan berdasarkan data yang tersedia. {totals.unavailableChannels?fmt(totals.unavailableChannels)+' channel belum memiliki Income. ':''}{totals.missingConversion?fmt(totals.missingConversion)+' pesanan belum cocok Balance. ':''}{totals.missingComponentRates?fmt(totals.missingComponentRates)+' pesanan belum memiliki kurs komponen.':''}</div>}
 <div className="mf-d-metrics" aria-label="Ringkasan keuangan">
 <Metric label="Dana Diterima (Net)" amount={totals.net} net delta={delta} sub={loading?'Memuat…':delta!=null?'vs bulan sebelumnya':totals.net!=null?'Dana tercatat · perbandingan belum lengkap':'Belum ada Income'}/>
 <Metric label="Pendapatan (Income)" amount={totals.gross} sub="Pendapatan sesuai sumber"/>
 <Metric label="Biaya Marketplace (Neto)" amount={totals.fees} sub={totals.gross>0&&totals.fees!=null?percent(Math.abs(totals.fees)/totals.gross*100)+' dari pendapatan':'Biaya sesuai Income'}/>
 <Metric label="Refund / Pengembalian" amount={totals.refunds} sub={shown.some(r=>r.refundIsInformational&&r.settlementEntries>0)?'Termasuk refund informasional':'Refund aktual sesuai sumber'}/>
 </div>
 <div className="mf-d-panels"><Trend points={points} selected={selectedPeriod} channel={channel} loading={loading} error={data?.historyError||Boolean(error)}/><Ranking rows={ranking} channel={channel} onSelect={choose} loading={loading} month={MONTHS[month-1]}/></div>
 <div className="mf-d-panels"><Composition totals={totals} shown={shown} loading={loading}/><Validation channels={all} loading={loading}/></div>
 <DetailTable rows={shown} all={all} totals={totals} loading={loading} onSelect={choose}/>
 {channel!=='ALL'&&<div ref={detail} className="mf-d-detail-section" key={channel}>
 {channel==='SHOPEE_ID'?<ShopeeIdFinance year={year} month={month} refresh={refresh}/>:channel==='SHOPEE_MY'?<ShopeeMyFinance year={year} month={month} refresh={refresh}/>:channel==='SHOPEE_SG'?<ShopeeSgFinance year={year} month={month} refresh={refresh}/>:<TikTokTokopediaFinanceOverview year={year} month={month} channel={channel} refresh={refresh}/>}</div>}
 <div className="mf-d-caption mf-d-ending">Basis periode: {periodLabel(selectedPeriod)} · Bulan Pesanan Dibuat. TikTok dan Tokopedia berasal dari satu seller center tetapi tidak dihitung dua kali.</div>
 </div>;
}
