'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import {useSearchParams} from 'next/navigation';
import MarketplaceChoice,{SHOPEE,TIKTOK} from './marketplace-choice.jsx';

const loading=()=> <p role="status">Memuat formulir unggahan...</p>;
const ShopeeMyOrders=dynamic(()=>import('./shopee-export-upload.jsx'),{loading});
const MY='shopee-my',SG='shopee-sg';
const ShopeeOrders=dynamic(()=>import('./shopee-upload.jsx'),{loading});
const CombinedOrders=dynamic(()=>import('./market-upload.jsx'),{loading});
const ShopeeIncome=dynamic(()=>import('./shopee-income-upload.jsx'),{loading});
const CombinedIncome=dynamic(()=>import('./tt-tp-income-upload.jsx'),{loading});

function ShopeeOrderForm({onBusyChange}){
 const [ready,setReady]=useState(false),[error,setError]=useState(''),[retry,setRetry]=useState(0);
 useEffect(()=>{
  const controller=new AbortController();
  setError('');
  fetch('/api/shopee/orders',{cache:'no-store',signal:controller.signal})
   .then(async res=>{
    const body=await res.json();
    if(!res.ok||!body.configured)throw Error(body.error||'Master pesanan belum tersedia.');
    if(!controller.signal.aborted)setReady(true);
   }).catch(e=>{if(!controller.signal.aborted)setError(e.message)});
  return ()=>controller.abort();
 },[retry]);
 if(error)return <div role="alert" className="sh-alert warning">{error} <button type="button" className="sh-button sh-outline" onClick={()=>setRetry(n=>n+1)}>Coba lagi</button></div>;
 if(!ready)return <p role="status">Memeriksa akses master pesanan...</p>;
 return <div className="sh-orders-layout"><ShopeeOrders available={ready} initialOpen onBusyChange={onBusyChange}/></div>;
}

export default function UploadWorkspace({kind}){
 const params=useSearchParams();
 const orders=kind==='orders';
 const market=params.get('marketplace')===TIKTOK?TIKTOK:params.get('marketplace')===SG?SG:orders&&params.get('marketplace')===MY?MY:SHOPEE;
 const [busy,setBusy]=useState(false);
 // Preserve selected files and pending previews separately when switching marketplace.
 const [visited,setVisited]=useState([market]);
 function choose(next){
  if(busy||next===market)return;
  setVisited(old=>old.includes(next)?old:[...old,next]);
  const url=new URL(window.location.href);
  url.searchParams.set('marketplace',next);
  window.history.replaceState(null,'',url.pathname+url.search);
 }
 return <div className="upload-workspace">
  <div className="upload-heading">
   <h1>{orders?'Upload Master Pesanan':'Upload Master Pencairan'}</h1>
   {orders?<Link className="erp-btn erp-btn-secondary" href={'/sales/marketplace-orders/'+market}>Daftar Pesanan</Link>:
    market===SHOPEE&&<Link className="erp-btn erp-btn-secondary" href="/finance/marketplace-finance/mapping">Master Mapping Pencairan</Link>}
  </div>
  <div className="upload-toolbar">
   {orders?<label className="market-choice">Marketplace<select value={market} disabled={busy} onChange={e=>choose(e.target.value)}><option value={SHOPEE}>Shopee ID</option><option value={MY}>Shopee MY</option><option value={SG}>Shopee SG</option><option value={TIKTOK}>TikTok &amp; Tokopedia</option></select></label>:<label className="market-choice">Marketplace<select value={market} disabled={busy} onChange={e=>choose(e.target.value)}><option value={SHOPEE}>Shopee ID</option><option value={SG}>Shopee SG</option><option value={TIKTOK}>TikTok &amp; Tokopedia</option></select></label>}
   {(market===MY||market===SG)?<Link href='/upload/balance-konversi-shopee'>Upload Master Balance Konversi Shopee Flexi</Link>:<Link href={'/upload/master-'+(orders?'pencairan':'pesanan')+'?marketplace='+market}>{orders?'Upload Master Pencairan':'Upload Master Pesanan'}</Link>}
  </div>
  {(market===SHOPEE||visited.includes(SHOPEE))&&<div hidden={market!==SHOPEE}>
   {orders?<ShopeeOrderForm onBusyChange={setBusy}/>:<ShopeeIncome onBusyChange={setBusy}/>}
  </div>}
  {orders&&(market===MY||visited.includes(MY))&&<div hidden={market!==MY}><ShopeeMyOrders kind="orders" onBusyChange={setBusy}/></div>}
  {(market===SG||visited.includes(SG))&&<div hidden={market!==SG}><ShopeeMyOrders kind={orders?'orders':'income'} market="SG" onBusyChange={setBusy}/></div>}
  {(market===TIKTOK||visited.includes(TIKTOK))&&<div hidden={market!==TIKTOK}>
   {orders?<div className="mp-merged mp-import-shell"><CombinedOrders initialOpen onBusyChange={setBusy}/></div>:<CombinedIncome onBusyChange={setBusy}/>}
  </div>}
 </div>;
}

