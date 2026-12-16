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
    <thead><tr>{columns.map(label=><th key={label} scope="col"
     aria-sort={label==='Tanggal Pesanan'?'ascending':undefined}>{label}</th>)}</tr></thead>
    <tbody>{data.records.map(r=><tr key={r.channel_code+':'+r.order_no}>
     <td>{r.order_no?<button className="ttc-order-link" type="button" onClick={()=>onSelect(r.order_no,r.channel_code)}>{r.order_no}</button>:'—'}</td>
     <td>{r.order_created_date?<time dateTime={r.order_created_date+(r.order_created_time?'T'+r.order_created_time:'')}>
      {r.order_created_date.split('-').reverse().join('/')}
      {r.order_created_time&&<span className="ttc-order-time"> {r.order_created_time.slice(0,8)}</span>}
     </time>:'Belum diketahui'}</td>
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

export default function TTFinanceMonth({onSelect,onFilter,period}){
 const {month,kind,offset,valid}=period;
 const [result,setResult]=useState(null);
 const requestKey=month+':'+kind+':'+offset;
 useEffect(()=>{
  if(!valid)return;
  const controller=new AbortController();
  readMonth({month,kind,offset},controller.signal)
   .then(data=>{if(!controller.signal.aborted)setResult({month,requestKey,data});})
   .catch(e=>{if(!controller.signal.aborted)setResult({month,requestKey,error:e.message});});
  return ()=>controller.abort();
 },[requestKey,month,kind,offset,valid]);
 const monthly=result?.month===month?result.data:null;
 const active=result?.requestKey===requestKey?result:null;
 const data=active?.data,busy=valid&&!active;
 return <section className="ttc-section ttc-month">
  <MonthHeading month={month} onChange={value=>onFilter({month:value,offset:0})}/>
  {monthly?.summary?.entries>0&&<MonthSummary key={month} net={monthly.summary.net}>
   <OrderCounts orders={monthly.summary.orders} entries={monthly.summary.entries}/>
   <FinanceComponentTree tree={monthly.componentTree}/>
  </MonthSummary>}
  <MonthTabs kind={kind} ordersLabel="Pesanan" onChange={value=>onFilter({kind:value,offset:0})}/>
  {kind==='unmatched'&&<p className="ttc-muted">Hanya pesanan yang dibuat pada bulan terpilih dan belum cocok dengan master. Nilainya belum masuk total bulanan.</p>}
  {!valid&&<p className="ttc-muted">Pilih bulan pesanan mulai Januari 2026.</p>}
  {busy&&<p role="status">Memuat data...</p>}
  {active?.error&&<p role="alert" className="ttc-error">{active.error}</p>}
  {data&&(data.records.length?<IncomeTable data={data} onSelect={onSelect}/>:<p className="ttc-muted">{kind==='unmatched'?'Tidak ada pesanan yang perlu diverifikasi pada bulan ini.':'Tidak ada transaksi pada tampilan ini.'}</p>)}
  <MonthPager busy={busy} offset={offset} count={data?.records.length||0} total={data?.total||0} onChange={value=>onFilter({offset:value})}/>
 </section>;
}
