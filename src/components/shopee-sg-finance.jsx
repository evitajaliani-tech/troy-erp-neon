'use client';
const idr=n=>n==null?'—':Number(n).toLocaleString('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0});
import {useEffect,useMemo,useState} from 'react';
import Link from 'next/link';

const MONTHS=['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
export const MY_CATEGORIES={
 completed_released:'Selesai, dana dilepas',return_refund:'Retur / refund',
 cancelled:'Dibatalkan',awaiting_income:'Selesai, belum cair',
 in_progress:'Dalam proses',missing_master:'Master belum tersedia'
};
export const FINANCE_CATEGORIES={...MY_CATEGORIES,cancel_zero:'Pembatalan tanpa pencairan (S$0)',cancel_positive:'Pembatalan dengan pencairan / kompensasi',cancel_negative:'Potongan pembatalan aktual'};
export const myMoney=n=>n==null?'—':new Intl.NumberFormat('en-SG',{style:'currency',currency:'SGD',currencyDisplay:'code'}).format(Number(n));
export const myNumber=n=>Number(n||0).toLocaleString('id-ID');
const myDate=s=>s?String(s).slice(0,10).split('-').reverse().join('/'):'—';
export const groupDefinitions=[
 {id:'product',label:'Pendapatan Produk',keys:['Harga Asli Produk','Your Seller product promotion','Diskon Produk dari Shopee','Voucher disponsor oleh Penjual','Voucher co-fund disponsor oleh Penjual','Cashback Koin disponsori Penjual','Cashback Koin Co-fund disponsori Penjual']},
 {id:'refund',label:'Refund / Pengembalian Dana Aktual',keys:['Jumlah Pengembalian Dana ke Pembeli']},
 {id:'shipping',label:'Biaya Pengiriman (neto)',keys:['Ongkir Dibayar Pembeli','Gratis Ongkir dari Shopee','Ongkir yang Diteruskan oleh Shopee ke Jasa Kirim','Reverse Shipping Fee','Kembali ke Biaya Pengiriman Pengirim','Shipping Fee Saver Program Savings']},
 {id:'fees',label:'Biaya Admin, Layanan & Pajak',keys:['Biaya Komisi AMS','Biaya Administrasi','Logistics+: Overseas Return Service-Fail Delivery Scenario','Logistics+: Overseas Return Service-Return Refund Scenario','Service Fee (incl. GST)','Shipping Fee Saver Program Fee','本地化履约退货无忧服务费','Transaction Fee','Seller PIT','Withholding Tax','Product Goods & Services Tax','Shipping Goods & Services Tax','Ads Escrow Top Up Fee']}
];
const monetaryKeys=new Set(groupDefinitions.flatMap(group=>group.keys));
const monthLabel=(year,month)=>MONTHS[month-1]+' '+year;
function IdrNum({value}){return <span className={Number(value)<0?'sf-negative':''}>{idr(value)}</span>}
function Num({value}){return <span className={Number(value)<0?'sf-negative':''}>{myMoney(value)}</span>}
export function ShopeeSgOrderDetail({orderNo,year,month}){
 const [data,setData]=useState(null),[error,setError]=useState('');
 useEffect(()=>{
  const controller=new AbortController();
  const q=new URLSearchParams({orderNo,year:String(year),month:String(month)});
  fetch('/api/finance/shopee-sg?'+q,{signal:controller.signal,cache:'no-store'})
   .then(async r=>{const v=await r.json();if(!r.ok)throw Error(v.error);return v})
   .then(setData).catch(e=>{if(e.name!=='AbortError')setError(e.message||'Gagal memuat detail')});
  return()=>controller.abort();
 },[orderNo,year,month]);
 if(error)return <p role="alert" className="mf-error">{error}</p>;
 if(!data)return <p className="sf-loading">Memuat rincian pesanan…</p>;
 return <div className="sf-page sf-shopee-id si-panel">
  <p><b>{orderNo}</b> · {myNumber(data.items.length)} baris SKU · {myNumber(data.income.length)} pencairan</p>
  {data.items.length>0&&<div className="sf-table-scroll"><table className="sf-table"><thead><tr><th>SKU</th><th>Variasi</th><th>Qty</th><th>Retur</th><th>Voucher Penjual</th><th>Status retur</th></tr></thead><tbody>
   {data.items.map(r=><tr key={r.source_row_no}><td>{r.raw_details?.['SKU Reference No.']||'—'}</td><td>{r.raw_details?.['Variation Name']||'—'}</td><td>{myNumber(r.quantity)}</td><td>{myNumber(r.returned_quantity)}</td><td>{myMoney(r.raw_details?.['Discount Voucher Amount Sponsored by Seller'])}</td><td>{r.return_status||'—'}</td></tr>)}
  </tbody></table></div>}
  <p><strong>Penghasilan Pesanan (IDR):</strong> {idr(data.converted_idr)} {data.converted_idr!=null&&data.income.reduce((sum,r)=>sum+Number(r.released_net_amount||0),0)!==0&&<small> · Kurs efektif Rp {(Number(data.converted_idr)/data.income.reduce((sum,r)=>sum+Number(r.released_net_amount||0),0)).toLocaleString('id-ID',{maximumFractionDigits:2})}/S$</small>}</p>
  {data.income.map((r,i)=><div key={i} className="sf-receipt" style={{marginTop:12}}><div className="sf-receipt-content">
   <div className="sf-receipt-row sf-receipt-parent"><span>Dana dilepas {myDate(r.released_at)}</span><strong><Num value={r.released_net_amount}/></strong></div>
   {Object.entries(r.raw_details?.components||{}).filter(([k,v])=>monetaryKeys.has(k)&&Number(v)!==0&&typeof v==='number')
    .map(([k,v])=><div key={k} className="sf-receipt-row sf-receipt-child"><span>{k}</span><Num value={v}/></div>)}
  </div></div>)}
 </div>;
}
function MyOrderPanel({year,month,mode,refresh}){
 const [input,setInput]=useState(''),[search,setSearch]=useState(''),[page,setPage]=useState(1),[expanded,setExpanded]=useState(null);
 const [data,setData]=useState(null),[busy,setBusy]=useState(true),[error,setError]=useState('');
 useEffect(()=>{
  const controller=new AbortController();setBusy(true);setError('');setExpanded(null);
  const q=new URLSearchParams({year:String(year),month:String(month),category:mode,kind:'breakdown',page:String(page),pageSize:'25',search});
  fetch('/api/finance/shopee-sg?'+q,{cache:'no-store',signal:controller.signal})
   .then(async r=>{const body=await r.json();if(!r.ok)throw Error(body.error||'Rincian gagal dimuat.');return body;})
   .then(body=>{if(!controller.signal.aborted)setData(body)})
   .catch(e=>{if(!controller.signal.aborted)setError(e.message)})
   .finally(()=>{if(!controller.signal.aborted)setBusy(false)});
  return()=>controller.abort();
 },[year,month,mode,page,search,refresh]);
 const total=Number(data?.total||0);
 return <div className="si-panel">
  <p>{mode==='adjustment_orders'?'Pesanan batal dengan arus dana kompensasi atau potongan. Nominal IDR mengikuti Balance Flexi.':mode==='paid_orders'?'Pesanan unik dengan catatan Income, termasuk dana net S$0.':'Status mengikuti master Shopee SG. Tanda — berarti data belum tersedia.'}</p>
  <form className="sf-search" onSubmit={e=>{e.preventDefault();setPage(1);setSearch(input.trim());setExpanded(null)}}>
   <label htmlFor="my-breakdown-search">Nomor pesanan / alasan batal</label>
   <div><input id="my-breakdown-search" value={input} onChange={e=>setInput(e.target.value)} maxLength={80} placeholder="Cari nomor pesanan Shopee SG"/><button type="submit">Cari</button></div>
  </form>
  {busy&&<p role="status">Memuat rincian pesanan...</p>}
  {error&&<p role="alert" className="mf-error">{error}</p>}
  {!busy&&!error&&data&&<>
   <div className="sf-table-scroll"><table className="sf-table si-orders">
    <thead><tr>{['Nomor pesanan','Tanggal pesanan','Status Master','Status finansial / alasan batal','Baris Income','Dana neto (SGD)','Dana neto (IDR)','Detail'].map(h=><th scope="col" key={h}>{h}</th>)}</tr></thead>
    <tbody>{data.orders.flatMap(row=>[
     <tr key={row.order_no}><td className="sf-order-no">{row.order_no}</td><td>{myDate(row.created_at)}</td><td>{row.source_status==='SOURCE_MISSING'?'Master belum tersedia':row.source_status}</td>
      <td>{FINANCE_CATEGORIES[row.finance_kind]||MY_CATEGORIES[row.category]||'—'}{row.cancellation_reason&&<small style={{display:'block'}}>{row.cancellation_reason}</small>}</td>
      <td>{myNumber(row.entries)}</td><td className="sf-num"><Num value={row.net}/></td><td className="sf-num"><IdrNum value={row.converted_idr}/></td>
      <td><button type="button" className="sf-detail-button" aria-expanded={expanded===row.order_no} onClick={()=>setExpanded(x=>x===row.order_no?null:row.order_no)}>{expanded===row.order_no?'Tutup':'Lihat transaksi'}</button></td></tr>,
      ...(expanded===row.order_no?[<tr key={row.order_no+'-detail'}><td colSpan={8}><ShopeeSgOrderDetail orderNo={row.order_no} year={year} month={month}/></td></tr>]:[])
    ])}{!total&&<tr><td colSpan={8} className="sf-empty">Tidak ada pesanan yang cocok.</td></tr>}</tbody>
   </table></div>
   <div className="sf-pagination"><span>{total?myNumber((page-1)*25+1)+'–'+myNumber(Math.min(total,page*25)):'0'} dari {myNumber(total)} pesanan</span>
    <div><button type="button" disabled={page<=1} onClick={()=>setPage(p=>p-1)}>Sebelumnya</button><button type="button" disabled={page*25>=total} onClick={()=>setPage(p=>p+1)}>Berikutnya</button></div>
   </div>
  </>}
 </div>;
}
function MyOrderBreakdown({year,month,refresh,summary}){
 const [active,setActive]=useState(null);
 const sum=key=>(summary||[]).reduce((n,r)=>n+Number(r[key]||0),0);
 const count=key=>Number((summary||[]).find(r=>r.category===key)?.orders||0);
 const sections=[
  ['master','Pesanan di master',sum('master_orders')],
  ['completed_master','Pesanan Selesai',sum('master_completed')],
  ['cancelled','Pesanan Batal',count('cancelled')],
  ['return_refund','Retur / Refund (status master)',count('return_refund')],
  ['paid_orders','Pesanan dengan Pencairan',sum('paid_orders')],
  ['adjustment_orders','Pesanan dengan Penyesuaian',sum('adjustment_orders')],
  ['awaiting_income','Selesai, belum cair',count('awaiting_income')],
  ['in_progress','Dalam proses',count('in_progress')],
  ['missing_master','Master belum tersedia',count('missing_master')]
 ];
 return <section className="sf-section si-breakdown" aria-label="Rincian Pesanan">
  <div className="sf-section-head"><div><h3>Rincian Pesanan</h3><p>Pilih kategori untuk melihat nomor pesanan. Status master, pencairan, dan penyesuaian dapat mencakup pesanan yang sama; jumlah kategori tidak dijumlahkan.</p></div>
   <Link href="/sales/marketplace-orders/shopee-sg">Buka daftar pesanan →</Link></div>
  {sections.map(([key,label,total])=><div className="si-item" key={key}>
   <button type="button" className="si-toggle" aria-expanded={active===key} aria-controls={'my-order-panel-'+key} onClick={()=>setActive(old=>old===key?null:key)}>
    <span>{label}</span><strong>{summary?myNumber(total):'—'}</strong><span aria-hidden="true">{active===key?'−':'+'}</span>
   </button>
   <div id={'my-order-panel-'+key} hidden={active!==key}>{active===key&&<MyOrderPanel key={year+'-'+month+'-'+key} year={year} month={month} mode={key} refresh={refresh}/>}</div>
  </div>)}
 </section>;
}

export default function ShopeeSgFinance({year,month,refresh=0}){
 const [category,setCategory]=useState('all'),[page,setPage]=useState(1),[searchInput,setSearchInput]=useState(''),[search,setSearch]=useState('');
 const [data,setData]=useState(null),[loading,setLoading]=useState(true),[error,setError]=useState('');
 const [openGroups,setOpenGroups]=useState({product:true,refund:true,shipping:true,fees:true}),[showReceipt,setShowReceipt]=useState(true);
 const [showTransactions,setShowTransactions]=useState(false),[expanded,setExpanded]=useState(null);
 const [netTarget,setNetTarget]=useState(null);
 function showNetComponent(){setShowReceipt(true);setNetTarget({id:'my-receipt-total'});}
 useEffect(()=>{
  if(!netTarget)return;
  const el=document.getElementById(netTarget.id);if(!el)return;
  el.focus({preventScroll:true});
  el.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'center'});
  el.classList.add('si-highlight');
  const timer=setTimeout(()=>el.classList.remove('si-highlight'),2800);
  return()=>{clearTimeout(timer);el.classList.remove('si-highlight');};
 },[netTarget]);
 useEffect(()=>{setCategory('all');setPage(1);setSearch('');setSearchInput('');setExpanded(null)},[year,month]);
 useEffect(()=>{
  const controller=new AbortController();setLoading(true);setError('');
  const q=new URLSearchParams({year:String(year),month:String(month),category,page:String(page),pageSize:'25',search});
  fetch('/api/finance/shopee-sg?'+q,{cache:'no-store',signal:controller.signal})
   .then(async r=>{const v=await r.json();if(!r.ok)throw Error(v.error);return v})
   .then(setData).catch(e=>{if(e.name!=='AbortError')setError(e.message||'Data belum dapat dimuat.')})
   .finally(()=>{if(!controller.signal.aborted)setLoading(false)});
  return()=>controller.abort();
 },[year,month,category,page,search,refresh]);
 const totals=useMemo(()=>Object.fromEntries(['orders','units','returned_units','entries','gross','refunds','fees','shipping','net']
  .map(k=>[k,(data?.summary||[]).reduce((n,r)=>n+Number(r[k]||0),0)])),[data]);
 const components=useMemo(()=>new Map((data?.components||[]).map(x=>[x.label,x])),[data]);
 const conversion=data?.conversion||{};
 const converted=conversion.convertedComponents||{};
 const cancelled=conversion.cancellation||{};
 const cancelledCards=[
  {id:'cancel_zero',label:'Pembatalan tanpa pencairan',amount:cancelled.zeroOrders!=null?0:null,amountIdr:cancelled.zeroOrders!=null?0:null,count:cancelled.zeroOrders,sub:'Net S$0 · tidak memerlukan kurs'},
  {id:'cancel_positive',label:'Pencairan / Kompensasi Pembatalan',amount:cancelled.compensationNative,amountIdr:cancelled.compensationIdr,count:cancelled.positiveOrders,sub:myNumber(cancelled.compensationMatched)+' cocok Balance Flexi'},
  {id:'cancel_negative',label:'Potongan Pembatalan Aktual',amount:cancelled.deductionNative,amountIdr:cancelled.deductionIdr,count:cancelled.negativeOrders,sub:myNumber(cancelled.deductionMatched)+' cocok Balance Flexi'}
 ];
 const convertedKeys={product:'gross',refund:'refunds',shipping:'shipping',fees:'admin'};
 const groups=groupDefinitions.map(g=>({...g,children:g.keys.map(key=>({label:key,amount:Number(components.get(key)?.amount||0),amountIdr:components.get(key)?.amount_idr??null})).filter(x=>x.amount!==0||Number(x.amountIdr||0)!==0),amount:g.keys.reduce((n,k)=>n+Number(components.get(k)?.amount||0),0),amountIdr:converted[convertedKeys[g.id]]??null}));
 const conversionNote=conversion.ratedOrders?myNumber(conversion.ratedOrders)+' pesanan nonbatal memiliki kurs efektif.':'Belum tersedia kurs efektif.';
 const coverageNote=conversion.missingComponentRates?myNumber(conversion.missingComponentRates)+' pesanan nonbatal belum dapat dikonversi per komponen.':'';
 const netConversionNote=conversion.missingConversion?myNumber(conversion.missingConversion)+' pesanan dengan dana nonnol belum cocok Balance Flexi.':conversion.convertedIdr!=null?'Nilai aktual dari Balance Shopee Flexi.':'Belum ada nilai Balance Flexi.';
 const selectCategory=c=>{setCategory(c);setPage(1);setExpanded(null);setShowTransactions(true)};
 return <div className="sf-page sf-shopee-id">
  <div className="sf-head"><div><p className="sf-eyebrow">SHOPEE SINGAPORE · LAPORAN KHUSUS</p><h2>Rincian Pencairan & Potongan Shopee SG</h2>
   <p>Dasar periode: <b>bulan pesanan dibuat</b>. Tanggal dana dilepas tetap terlihat pada rincian transaksi. Nilai asli SGD dan ekuivalen rupiah berdasarkan Balance Shopee Flexi per nomor pesanan.</p></div>
   <span className="sf-chip">SGD · {monthLabel(year,month)}</span></div>
  {error&&<p className="mf-error" role="alert">{error}</p>}
  {loading&&!data&&<p className="sf-loading">Memuat rincian Shopee SG…</p>}
  <div className="sf-summary sf-parent-summary sf-my-summary" aria-label="Ringkasan pencairan Shopee SG">
   {groups.map(g=><button key={g.id} type="button" className={'sf-card '+(g.amount<0?'sf-cost':'')} onClick={()=>{setShowReceipt(true);setOpenGroups(x=>({...x,[g.id]:true}));document.getElementById('my-components')?.scrollIntoView({behavior:'smooth'})}}><span>{g.label}</span><strong><Num value={data?g.amount:null}/></strong><span className="sf-my-idr"><IdrNum value={g.amountIdr}/></span><small>{g.amountIdr==null&&g.amount!==0?'Konversi belum tersedia':'Ekuivalen IDR'} · Lihat rincian</small></button>)}
   {cancelledCards.map(g=><button key={g.id} type="button" className={'sf-card '+(Number(g.amount)<0?'sf-cost':'')} onClick={()=>{selectCategory(g.id);document.getElementById('my-transactions')?.scrollIntoView({behavior:'smooth'})}}><span>{g.label}</span><strong><Num value={g.amount}/></strong><span className="sf-my-idr"><IdrNum value={g.amountIdr}/></span><small>{myNumber(g.count)} pesanan · {g.sub}</small></button>)}
   <button type="button" className="sf-card sf-net" onClick={showNetComponent} aria-controls="my-components"><span>Dana Diterima (Net)</span><strong><Num value={data?totals.net:null}/></strong><span className="sf-my-idr"><IdrNum value={conversion.convertedIdr}/></span><small>{netConversionNote} · Lihat rincian</small></button>
  </div>
  {data&&<div className="sf-my-fx-note"><b>Konversi komponen:</b> {conversionNote} {coverageNote} Komponen pesanan batal dipisahkan dari pendapatan/refund dan biaya normal. Pembatalan net S$0 tidak membutuhkan konversi. Nilai kompensasi/potongan dan dana net IDR mengikuti nominal aktual Balance Flexi.</div>}
  <MyOrderBreakdown key={year+'-'+month} year={year} month={month} refresh={refresh} summary={data?.summary}/>
  <section id="my-components" className="sf-section sf-component-section"><div className="sf-section-head"><div><h3>Komponen Keuangan Khusus Shopee SG</h3><p>Klik +/− untuk membuka rincian setiap komponen. Angka negatif ditampilkan merah.</p></div>
   <button type="button" className="sf-receipt-master-toggle" onClick={()=>setShowReceipt(x=>!x)} aria-expanded={showReceipt}>{showReceipt?'Hide rincian':'Tampilkan rincian'}</button></div>
   {showReceipt&&<div className="sf-receipt"><div className="sf-receipt-content">
    {groups.map(g=><div key={g.id} className="sf-receipt-group"><div className="sf-receipt-row sf-receipt-parent"><div className="sf-receipt-heading"><button type="button" className="sf-receipt-fold" aria-expanded={!!openGroups[g.id]} onClick={()=>setOpenGroups(x=>({...x,[g.id]:!x[g.id]}))}>{openGroups[g.id]?'−':'+'}</button><span className="sf-receipt-title">{g.label}</span></div><strong className="sf-receipt-value"><Num value={g.amount}/><span className="sf-my-receipt-idr"><IdrNum value={g.amountIdr}/></span></strong></div>
     {openGroups[g.id]&&g.children.map(c=><div key={c.label} className="sf-receipt-row sf-receipt-child"><span className="sf-receipt-label">{c.label}</span><span className="sf-receipt-value"><Num value={c.amount}/><span className="sf-my-receipt-idr"><IdrNum value={c.amountIdr}/></span></span></div>)}</div>)}
    {cancelledCards.map(g=><div key={g.id} className="sf-receipt-row sf-receipt-parent"><div className="sf-receipt-heading"><span className="sf-receipt-title">{g.label} · {myNumber(g.count)} pesanan</span></div><strong className="sf-receipt-value"><Num value={g.amount}/><span className="sf-my-receipt-idr"><IdrNum value={g.amountIdr}/></span></strong></div>)}
    {cancelled.zeroOrders>0&&<p className="sf-receipt-caption">Pembatalan net S$0: pendapatan produk {myMoney(cancelled.zeroGross)} dan pembalikan dana {myMoney(cancelled.zeroRefunds)}. Keduanya tidak dimasukkan ke komponen normal.</p>}
    <div tabIndex={-1} id="my-receipt-total" className="sf-receipt-total"><span>Total Penghasilan</span><strong><Num value={totals.net}/><span className="sf-my-receipt-idr"><IdrNum value={conversion.convertedIdr}/></span></strong></div>
   </div><p className="sf-receipt-caption">Pendapatan produk + refund aktual + ongkir neto + biaya marketplace + pencairan/kompensasi pembatalan + potongan pembatalan = total penghasilan. Subkomponen merupakan rincian, bukan biaya tambahan. Ekuivalen IDR hanya mencakup pesanan dengan kurs efektif; total penghasilan IDR menggunakan nominal aktual.</p></div>}
  </section>
  <section id="my-transactions" className="sf-section sf-transactions"><div className="sf-section-head"><div><h3>Telusuri Transaksi per Nomor Pesanan</h3><p>Detail menampilkan SKU, retur per baris, komponen uang, dan tanggal dana dilepas.</p></div>
   <button type="button" className="sf-secondary-button" onClick={()=>setShowTransactions(x=>!x)}>{showTransactions?'Tutup transaksi':'Buka daftar transaksi'}</button></div>
   {showTransactions&&<><div className="sf-filters"><label>Jenis transaksi<select value={category} onChange={e=>selectCategory(e.target.value)}><option value="all">Semua transaksi</option>{Object.entries(FINANCE_CATEGORIES).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
    <form className="sf-search" onSubmit={e=>{e.preventDefault();setPage(1);setSearch(searchInput.trim())}}><label htmlFor="my-search">Nomor pesanan / alasan batal</label><div><input id="my-search" value={searchInput} onChange={e=>setSearchInput(e.target.value)} placeholder="Cari SG-..."/><button type="submit">Cari</button></div></form></div>
    <div className="sf-table-scroll"><table className="sf-table si-transactions"><thead><tr><th>Nomor Pesanan</th><th>Tanggal Pesanan</th><th>Jenis</th><th>Terakhir Cair</th><th>Pendapatan</th><th>Refund</th><th>Biaya & Ongkir</th><th>Dana Net (SGD)</th><th>Dana Net (IDR)</th><th>Detail</th></tr></thead><tbody>
     {loading?<tr><td colSpan={10} className="sf-empty">Memuat transaksi…</td></tr>:(data?.orders||[]).length===0?<tr><td colSpan={10} className="sf-empty">Tidak ada transaksi pada filter ini.</td></tr>:(data?.orders||[]).flatMap(r=>[
      <tr key={r.order_no}><td className="sf-order-no">{r.order_no}</td><td>{myDate(r.created_at)}</td><td><span className="sf-type">{FINANCE_CATEGORIES[r.finance_kind]||MY_CATEGORIES[r.category]||r.source_status}</span></td><td>{myDate(r.last_released_at)}</td><td className="sf-num"><Num value={r.gross}/></td><td className="sf-num"><Num value={r.refunds}/></td><td className="sf-num"><Num value={r.fees}/></td><td className="sf-num sf-net-td"><Num value={r.net}/></td><td className="sf-num"><IdrNum value={r.converted_idr}/></td><td><button className="sf-detail-button" onClick={()=>setExpanded(x=>x===r.order_no?null:r.order_no)}>{expanded===r.order_no?'Tutup':'Lihat'}</button></td></tr>,
      ...(expanded===r.order_no?[<tr key={r.order_no+'-details'}><td colSpan={10}><ShopeeSgOrderDetail orderNo={r.order_no} year={year} month={month}/></td></tr>]:[])
     ])}</tbody></table></div>
    <div className="sf-pagination"><button disabled={loading||page<=1} onClick={()=>setPage(x=>x-1)}>‹ Sebelumnya</button><span>Halaman {page} · {myNumber(data?.total)} pesanan</span><button disabled={loading||page*25>=Number(data?.total||0)} onClick={()=>setPage(x=>x+1)}>Berikutnya ›</button></div>
   </>}
  </section>
 </div>;
}

