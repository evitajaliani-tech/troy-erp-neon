'use client';
import {useState} from 'react';
import AppShell from '../../../../components/erp-shell.jsx';
import ShopeeMyFinance from '../../../../components/shopee-my-finance.jsx';
import '../../../../components/marketplace-finance.css';

const months=['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
export default function ShopeeMyOrders(){
 const [year,setYear]=useState(2026),[month,setMonth]=useState(11),[refresh,setRefresh]=useState(0);
 return <AppShell crumbs={[{label:'Sales',href:'/sales'},{label:'Marketplace Orders',href:'/sales/marketplace-orders'},{label:'Shopee MY'}]}>
  <div className="mf-page">
  <p>Sales / Marketplace Orders / Shopee Malaysia</p>
  <h1>Pesanan Shopee MY</h1>
  <div className="mf-toolbar">
   <label>Bulan pesanan <select value={month} onChange={e=>setMonth(Number(e.target.value))}>{months.map((m,i)=><option key={m} value={i+1}>{m}</option>)}</select></label>
   <label>Tahun <select value={year} onChange={e=>setYear(Number(e.target.value))}><option value={2025}>2025</option><option value={2026}>2026</option></select></label>
   <button type="button" onClick={()=>setRefresh(x=>x+1)}>Muat ulang</button>
  </div>
  <ShopeeMyFinance year={year} month={month} refresh={refresh} mode="orders"/>
  </div>
 </AppShell>;
}
