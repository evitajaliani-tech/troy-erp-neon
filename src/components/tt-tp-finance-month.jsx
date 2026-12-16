'use client';
import {useEffect,useState} from 'react';
import {money,OrderCounts,MonthHeading,MonthSummary,MonthTabs,MonthPager} from './finance-month-controls.jsx';
import FinanceComponentTree from './tt-tp-finance-component-tree.jsx';

const channels={TIKTOK_ID:'TikTok',TOKOPEDIA:'Tokopedia'};
const pending={
 PENDING_MASTER_SYNC:'Belum cocok dengan master',
 NEEDS_REVIEW:'Perlu verifikasi'
};
const columns=['No. Pesanan','Tanggal Pesanan','Channel','Jenis Transaksi','Baris','Dana Neto','Total Pendapatan','Total Biaya','Penyesuaian','Status'];

async function readMonth(params,signal){
 const response=await fetch('/api/finance/tt-tp-income-month?'+new URLSearchParams(params),{cache:'no-store',signal});
 const data=await response.json();
 if(!response.ok||!Array.isArray(data.records))throw Error(data.error||'Data Income belum dapat dimuat.');
 return data;
}

function IncomeTable({data,onSelect}){
 return <>
  <OrderCounts orders={data.total} entries={data.entries}/>
  <div className="ttc-month-scroll">
   <table className="ttc-income-table" aria-label="Transaksi Income TikTok dan Tokopedia">
    <thead><tr>{columns.map(label=><th key={label} scope="col">{label}</th>)}</tr></thead>
    <tbody>{data.records.map(r=><tr key={r.channel_code+':'+r.order_no}>
     <td>{r.order_no?<button className="ttc-order-link" type="button" onClick={()=>onSelect(r.order_no,r.channel_code)}>{r.order_no}</button>:'—'}</td>
     <td>{r.order_created_date?r.order_created_date.split('-').reverse().join('/'):'Belum diketahui'}</td>
     <td>{channels[r.channel_code]||'—'}</td>
     <td>{r.source_transaction_type||'—'}</td>
     <td className="ttc-count">{r.entry_count}</td>
     {[r.net,r.gross,r.fees,r.adjustments].map((n,i)=>
      <td key={i} className={Number(n)<0?'ttc-neg':''}>{n==null?'—':money(n)}</td>)}
     <td>{pending[r.period_reporting_status]||r.status||'—'}</td>
    </tr>)}</tbody>
   </table>
  </div>
 </>;
}

export default function TTFinanceMonth({channel,onSelect,onFilter,period}){
 const {month,kind,offset,valid}=period;
 const [result,setResult]=useState(null);
 const scope=month+':'+channel,requestKey=scope+':'+kind+':'+offset;
 useEffect(()=>{
  if(!valid)return;
  const controller=new AbortController();
  readMonth({month,channel,kind,offset},controller.signal)
   .then(data=>{if(!controller.signal.aborted)setResult({scope,requestKey,data});})
   .catch(e=>{if(!controller.signal.aborted)setResult({scope,requestKey,error:e.message});});
  return ()=>controller.abort();
 },[scope,requestKey,month,channel,kind,offset,valid]);
 const monthly=result?.scope===scope?result.data:null;
 const active=result?.requestKey===requestKey?result:null;
 const data=active?.data,busy=valid&&!active;
 return <section className="ttc-section ttc-month">
  <MonthHeading month={month} onChange={value=>onFilter({month:value,offset:0})}/>
  {monthly?.summary?.entries>0&&<MonthSummary key={scope} net={monthly.summary.net}>
   <OrderCounts orders={monthly.summary.orders} entries={monthly.summary.entries}/>
   <FinanceComponentTree tree={monthly.componentTree}/>
  </MonthSummary>}
  <MonthTabs kind={kind} onChange={value=>onFilter({kind:value,offset:0})}/>
  {kind==='unmatched'&&<p className="ttc-muted">Hanya pesanan yang dibuat pada bulan terpilih dan belum cocok dengan master. Nilainya belum masuk total bulanan.</p>}
  {!valid&&<p className="ttc-muted">Pilih bulan pesanan mulai Januari 2026.</p>}
  {busy&&<p role="status">Memuat data...</p>}
  {active?.error&&<p role="alert" className="ttc-error">{active.error}</p>}
  {data&&(data.records.length?<IncomeTable data={data} onSelect={onSelect}/>:<p className="ttc-muted">{kind==='unmatched'?'Tidak ada pesanan yang perlu diverifikasi pada bulan ini.':'Tidak ada transaksi pada tampilan ini.'}</p>)}
  <MonthPager busy={busy} offset={offset} count={data?.records.length||0} total={data?.total||0} onChange={value=>onFilter({offset:value})}/>
 </section>;
}
