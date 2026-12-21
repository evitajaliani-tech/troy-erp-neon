'use client';
import {useEffect,useState} from 'react';
import {MonthHeading,MonthTabs,MonthPager} from './finance-month-controls.jsx';
import {MY_CATEGORIES,FINANCE_CATEGORIES,groupDefinitions,myMoney,myNumber} from './shopee-my-finance.jsx';
import {validOrderMonth} from '../lib/finance-order-month.mjs';

const rupiah=n=>n==null?'—':Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0}).format(Number(n));
const date=v=>v?String(v).slice(0,10).split('-').reverse().join('/'):'—';
const sum=(rows,key)=>rows.reduce((n,r)=>n+Number(r[key]||0),0);
const neg=n=>Number(n)<0?'ttc-neg':'';
const keyNames={product:'gross',refund:'refunds',shipping:'shipping',fees:'admin'};
const modes={orders:'paid_orders',adjustments:'adjustment_orders',unmatched:'missing_master'};
function Amount({value,idrValue,idrOnly=false}){
 return <span className="ttc-my-money">{!idrOnly&&<span className={neg(value)}>{myMoney(value)}</span>}{(idrValue!==undefined||idrOnly)&&<span className={neg(idrValue)}>{rupiah(idrValue)}</span>}</span>;
}
function Line({label,value,idrValue,sub=false}){
 return <div className={'ttc-line'+(sub?' ttc-subline':' ttc-heading')}><span>{label}</span><strong><Amount value={value} idrValue={idrValue}/></strong></div>;
}
function MonthlySummary({data}){
 const summary=data.summary||[],fx=data.conversion||{},converted=fx.convertedComponents||{},cancel=fx.cancellation||{};
 const components=new Map((data.components||[]).map(r=>[r.label,r]));
 return <details className="ttc-event">
  <summary className="ttc-event-head"><span className="ttc-expand-icon" aria-hidden="true">▸</span><span className="ttc-event-name"><strong>Komponen pendapatan dan biaya bulan ini</strong></span><strong className="ttc-event-net"><Amount value={sum(summary,'net')} idrValue={fx.convertedIdr}/></strong></summary>
  <div className="ttc-event-body">
   <p className="ttc-muted">MYR asli dan ekuivalen IDR per pesanan. Net rupiah memakai Balance Shopee Flexi; pencairan pembatalan dipisahkan.</p>
   {groupDefinitions.map(g=><div key={g.id}>
    <Line label={g.label} value={g.keys.reduce((n,k)=>n+Number(components.get(k)?.amount||0),0)} idrValue={converted[keyNames[g.id]]}/>
    {g.keys.map(k=>components.get(k)).filter(r=>r&&Number(r.amount)!==0).map(r=><Line key={r.label} label={r.label} value={r.amount} idrValue={r.amount_idr} sub/>)}
   </div>)}
   <Line label={'Pembatalan tanpa pencairan ('+myNumber(cancel.zeroOrders)+' pesanan)'} value={0} idrValue={0}/>
   <Line label="Pencairan / Kompensasi Pembatalan" value={cancel.compensationNative} idrValue={cancel.compensationIdr}/>
   <Line label="Potongan Pembatalan Aktual" value={cancel.deductionNative} idrValue={cancel.deductionIdr}/>
   <Line label="Dana Diterima (Net)" value={sum(summary,'net')} idrValue={fx.convertedIdr}/>
   {(fx.missingConversion>0||fx.missingComponentRates>0)&&<p className="ttc-notice">{myNumber(fx.missingConversion)} pesanan belum cocok Balance; {myNumber(fx.missingComponentRates)} pesanan nonbatal belum memiliki kurs efektif. Nilai rupiah yang tersedia saja dijumlahkan.</p>}
  </div>
 </details>;
}
export default function ShopeeMyFinanceMonth({onSelect,onFilter,period}){
 const {month,kind,offset,valid}=period;
 const [result,setResult]=useState(null);
 const requestKey=month+':'+kind+':'+offset;
 useEffect(()=>{
  if(!valid)return;
  const controller=new AbortController();
  const [year,m]=month.split('-');
  const params=new URLSearchParams({view:'details',year,month:String(Number(m)),category:modes[kind]||'paid_orders',page:String(offset/25+1),pageSize:'25'});
  fetch('/api/finance/shopee-my?'+params,{cache:'no-store',signal:controller.signal})
   .then(async r=>{const b=await r.json();if(!r.ok)throw Error(b.error||'Data Shopee MY gagal dimuat.');return b;})
   .then(data=>{if(!controller.signal.aborted)setResult({requestKey,month,data})})
   .catch(e=>{if(!controller.signal.aborted)setResult({requestKey,month,error:e.message})});
  return()=>controller.abort();
 },[requestKey,month,kind,offset,valid]);
 const active=result?.requestKey===requestKey?result:null;
 const monthly=result?.month===month?result.data:null;
 const data=active?.data,busy=valid&&!active,rows=data?.orders||[];
 return <section className="ttc-section ttc-month">
  <MonthHeading month={month} onChange={value=>onFilter({month:value,offset:0})}/>
  {monthly?.summary?.some(r=>Number(r.entries)>0)&&<MonthlySummary key={month} data={monthly}/>}
  <MonthTabs kind={kind} onChange={value=>onFilter({kind:value,offset:0})}/>
  {kind==='adjustments'&&<p className="ttc-muted">Pembatalan dengan pencairan/kompensasi atau potongan aktual. Net RM0 tidak termasuk penyesuaian.</p>}
  {kind==='unmatched'&&<p className="ttc-muted">Pesanan Income yang belum memiliki pasangan master.</p>}
  {!valid&&<p className="ttc-muted">Pilih bulan pesanan mulai Januari 2026.</p>}
  {busy&&<p role="status">Memuat data Shopee MY...</p>}
  {active?.error&&<p className="ttc-error" role="alert">{active.error}</p>}
  {data&&(!rows.length?<p className="ttc-muted">Tidak ada transaksi pada tampilan ini.</p>:<>
   <p className="ttc-muted">{myNumber(data.total)} pesanan unik</p>
   <div className="ttc-month-scroll"><table className="ttc-income-table" aria-label="Transaksi Income Shopee MY">
    <thead><tr>{['No. Pesanan','Tanggal Pesanan','Status Master','Jenis transaksi','Baris','Pendapatan MYR','Refund MYR','Biaya & Ongkir MYR','Dana Net (MYR)','Dana Net (IDR)'].map(label=><th key={label} scope="col">{label}</th>)}</tr></thead>
    <tbody>{rows.map(r=><tr key={r.order_no}>
     <td><button type="button" className="ttc-order-link" onClick={()=>onSelect(r.order_no)}>{r.order_no}</button></td>
     <td>{date(r.created_at)}</td><td>{r.source_status==='SOURCE_MISSING'?'Master belum tersedia':r.source_status}</td>
     <td>{FINANCE_CATEGORIES[r.finance_kind]||MY_CATEGORIES[r.category]||'—'}</td><td className="ttc-count">{myNumber(r.entries)}</td>
     {[r.gross,r.refunds,r.fees,r.net].map((n,i)=><td key={i} className={neg(n)}>{myMoney(n)}</td>)}<td className={neg(r.converted_idr)}>{rupiah(r.converted_idr)}</td>
    </tr>)}</tbody>
   </table></div>
   <MonthPager busy={busy} offset={offset} count={rows.length} total={data.total} onChange={value=>onFilter({offset:value})}/>
  </>)}
 </section>;
}

function IncomeEvent({event,index}){
 const values=event.raw_details?.components||{};
 return <details className="ttc-event" open={index===0?true:undefined}>
  <summary className="ttc-event-head"><span className="ttc-expand-icon" aria-hidden="true">▸</span><span className="ttc-event-name"><strong>Transaksi {index+1} · Income Shopee MY</strong><small>Dana dilepas {date(event.released_at)}</small></span><strong className={'ttc-event-net '+neg(event.released_net_amount)}>{myMoney(event.released_net_amount)}</strong></summary>
  <div className="ttc-event-body">
   {groupDefinitions.map(g=><div key={g.id}>
    <Line label={g.label} value={g.keys.reduce((n,k)=>n+(typeof values[k]==='number'?values[k]:0),0)}/>
    {g.keys.filter(k=>typeof values[k]==='number'&&values[k]!==0).map(k=><Line key={k} label={k} value={values[k]} sub/>)}
   </div>)}
   <Line label="Total Penghasilan (Income)" value={event.released_net_amount}/>
  </div>
 </details>;
}
export function ShopeeMyFinanceLookup({orderNo,month,fallbackMonth,onLegacyMonth,onChangeMonth}){
 const id=String(orderNo||'').trim().toUpperCase();
 const normalized=id.startsWith('MY-')?id:'MY-'+id;
 const [result,setResult]=useState(null);
 const chosen=month||fallbackMonth;
 useEffect(()=>{
  if(!validOrderMonth(chosen))return;
  const controller=new AbortController();const [year,m]=chosen.split('-');
  fetch('/api/finance/shopee-my?'+new URLSearchParams({view:'details',orderNo:normalized,year,month:String(Number(m))}),{cache:'no-store',signal:controller.signal})
   .then(async r=>{const b=await r.json();if(!r.ok)throw Error(b.error||'Rincian gagal dimuat.');return b;})
   .then(data=>{if(!controller.signal.aborted){setResult({data});const original=data.order?.created_at?.slice(0,7);if(!month&&validOrderMonth(original))onLegacyMonth(original);}})
   .catch(e=>{if(!controller.signal.aborted)setResult({error:e.message})});
  return()=>controller.abort();
 },[normalized,chosen,month,onLegacyMonth]);
 if(result?.error)return <p className="ttc-error" role="alert">{result.error}</p>;
 if(!result)return <p className="ttc-muted" role="status">Memuat transaksi...</p>;
 const data=result.data,original=data.order?.created_at?.slice(0,7);
 if(!data.order)return <p className="ttc-muted" role="status">Pesanan {normalized} tidak ditemukan.</p>;
 if(month&&original&&month!==original)return <div className="ttc-section"><p>Pesanan {normalized} dibuat pada {original}, bukan bulan yang dipilih.</p>{validOrderMonth(original)&&<button type="button" className="ttc-order-link" onClick={()=>onChangeMonth(original)}>Buka periode {original}</button>}</div>;
 const events=data.income||[],net=events.length?sum(events,'released_net_amount'):null,converted=data.converted_idr;
 const cancelled=data.order.source_status==='Cancelled';
 const flow=!events.length?'Belum ada Income':cancelled?(net>0||Number(converted)>0?'Pencairan / kompensasi pembatalan':net<0||Number(converted)<0?'Potongan pembatalan aktual':'Pembatalan tanpa pencairan'):'Pencairan ORDER';
 return <>
  <section className="ttc-order-card">
   <div className="ttc-order-top"><div><small>Nomor pesanan terkait</small><h2>{normalized}</h2></div><span className="ttc-chip">Shopee MY</span></div>
   <div className="ttc-order-meta"><span>Tanggal pesanan <b>{date(data.order.created_at)}</b></span><span>Status master <b>{data.order.source_status==='SOURCE_MISSING'?'Master belum tersedia':data.order.source_status}</b></span><span>Jenis transaksi <b>{flow}</b></span><span>Jumlah transaksi <b>{myNumber(events.length)}</b></span></div>
   <div className="ttc-totals">
    <div><small>Penghasilan MYR (Income)</small><strong className={neg(net)}>{myMoney(net)}</strong></div>
    <div><small>Kurs efektif (IDR/MYR)</small><strong>{net&&converted!=null&&Number(converted)/net>0?rupiah(Number(converted)/net):'—'}</strong></div>
    <div><small>Penghasilan IDR (Balance Flexi)</small><strong className={neg(converted)}>{rupiah(converted)}</strong></div>
   </div>
   {cancelled&&<p className="ttc-notice">Arus dana pesanan batal dipisahkan dari pendapatan dan refund normal dalam Marketplace Finance.</p>}
   {events.length>0&&net!==0&&converted==null&&<p className="ttc-notice">Belum ada kecocokan Balance Shopee Flexi; penghasilan rupiah belum tersedia.</p>}
  </section>
  <section className="ttc-section"><div className="ttc-section-title"><h2>Transaksi Income Shopee MY</h2><span>{myNumber(events.length)} transaksi</span></div>
   {!events.length&&<p className="ttc-muted">Belum ada transaksi Income untuk pesanan ini.</p>}
   {events.map((event,index)=><IncomeEvent key={index} event={event} index={index}/>)}
  </section>
  <div className="ttc-final"><span>Total dana diterima seluruh transaksi</span><strong><Amount value={net} idrValue={converted}/></strong></div>
 </>;
}
