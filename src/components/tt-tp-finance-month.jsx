'use client';
import {useEffect,useState} from 'react';
import {useSearchParams} from 'next/navigation';
import {initialMonth,money,MonthHeading,MonthSummary,MonthTabs,MonthPager} from './finance-month-controls.jsx';
import FinanceComponentTree from './tt-tp-finance-component-tree.jsx';

const channels={TIKTOK_ID:'TikTok',TOKOPEDIA:'Tokopedia'};
const pending={
 NEEDS_ORDER_DATE_VERIFICATION:'Tanggal belum terverifikasi',
 PENDING_MASTER_SYNC:'Belum cocok dengan master',
 NEEDS_REVIEW:'Perlu verifikasi'
};
const columns=['No. Pesanan','Tanggal Pesanan','Channel','Jenis Transaksi','Dana Neto','Total Pendapatan','Total Biaya','Penyesuaian','Status'];
const format=n=>Number(n).toLocaleString('id-ID');

async function readMonth(params,signal){
 const response=await fetch('/api/finance/tt-tp-income-month?'+new URLSearchParams(params),{cache:'no-store',signal});
 const data=await response.json();
 if(!response.ok||!Array.isArray(data.records))throw Error(data.error||'Data Income belum dapat dimuat.');
 return data;
}

function IncomeTable({data,onSelect}){
 return <>
  <p className="ttc-muted">{format(data.total)} baris Income · {format(data.unique_orders)} pesanan unik</p>
  <div className="ttc-month-scroll">
   <table className="ttc-income-table" aria-label="Transaksi Income TikTok dan Tokopedia">
    <thead><tr>{columns.map(label=><th key={label} scope="col">{label}</th>)}</tr></thead>
    <tbody>{data.records.map(r=><tr key={[r.upload_id,r.sheet_name,r.excel_row_number].join(':')}>
     <td>{r.order_no?<button className="ttc-order-link" type="button" onClick={()=>onSelect(r.order_no)}>{r.order_no}</button>:'—'}</td>
     <td>{r.order_created_date?r.order_created_date.split('-').reverse().join('/'):'Belum diketahui'}</td>
     <td>{channels[r.channel_code]||'—'}</td>
     <td>{r.source_transaction_type||'—'}</td>
     {[r.net,r.gross,r.fees,r.adjustments].map((n,i)=>
      <td key={i} className={Number(n)<0?'ttc-neg':''}>{n==null?'—':money(n)}</td>)}
     <td>{pending[r.period_reporting_status]||r.status||'—'}</td>
    </tr>)}</tbody>
   </table>
  </div>
 </>;
}

export default function TTFinanceMonth({channel,onSelect,onFilter}){
 const params=useSearchParams();
 const [currentMonth]=useState(initialMonth);
 const month=params.get('month')??currentMonth;
 const kind=['adjustments','unmatched'].includes(params.get('kind'))?params.get('kind'):'orders';
 const page=Number(params.get('offset'));
 const offset=Number.isInteger(page)&&page>=0&&page<=100000&&page%25===0?page:0;
 const [result,setResult]=useState(null);
 const scope=month+':'+channel,requestKey=scope+':'+kind+':'+offset;
 const valid=/^\d{4}-(0[1-9]|1[0-2])$/.test(month)&&month>='2026-01'&&month<='2100-12';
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
  {monthly?.summary.entries>0&&<MonthSummary key={scope} net={monthly.summary.net}>
   <p className="ttc-muted">{format(monthly.summary.orders)} pesanan unik · {format(monthly.summary.entries)} baris Income</p>
   <FinanceComponentTree tree={monthly.componentTree}/>
  </MonthSummary>}
  <MonthTabs kind={kind} onChange={value=>onFilter({kind:value,offset:0})}/>
  {kind==='unmatched'&&<p className="ttc-muted">Transaksi tanpa tanggal pesanan muncul di semua bulan. Baris yang perlu verifikasi tidak masuk total bulanan.</p>}
  {!valid&&<p className="ttc-muted">Pilih bulan pesanan mulai Januari 2026.</p>}
  {busy&&<p role="status">Memuat data...</p>}
  {active?.error&&<p role="alert" className="ttc-error">{active.error}</p>}
  {data&&(data.records.length?<IncomeTable data={data} onSelect={onSelect}/>:<p className="ttc-muted">Tidak ada transaksi pada tampilan ini.</p>)}
  <MonthPager busy={busy} offset={offset} count={data?.records.length||0} total={data?.total||0} onChange={value=>onFilter({offset:value})}/>
 </section>;
}
