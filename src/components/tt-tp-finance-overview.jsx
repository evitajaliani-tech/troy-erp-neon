'use client';
import {Fragment,useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import TikTokFinanceComponentTree from './tt-tp-finance-component-tree.jsx';
import OrderBreakdown from './tt-tp-order-breakdown.jsx';
import CompletedIncomeBreakdown from './tt-tp-completed-breakdown.jsx';
const rupiah=n=>new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0}).format(Number(n||0));
const angka=n=>Number(n||0).toLocaleString('id-ID');
const tanggal=x=>x?String(x).slice(0,10).split('-').reverse().join('/'):'—';
const MONTHS=['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
const labelChannel=c=>c==='TOKOPEDIA'?'Tokopedia':c==='TIKTOK_ID'?'TikTok':'TikTok & Tokopedia';
const CATEGORIES=[
 ['all','Semua transaksi'],['corrections','Kumpulan Koreksi'],
 ['platform','Komisi platform'],['mall','Biaya layanan Mall'],
 ['shipping','Ongkir'],['dynamic','Komisi dinamis'],['growth','Growth Xtra'],
 ['affiliate','Komisi & koreksi afiliasi'],['processing','Biaya pemrosesan'],
 ['tax','PPh Pasal 22'],['refund','Refund / pengembalian'],
 ['adjustments','Penyesuaian']
];
const CATEGORY_FOR_KEY={
 'Biaya komisi platform':'platform','Biaya layanan Mall':'mall','Ongkir':'shipping',
 'Komisi dinamis':'dynamic','Biaya layanan Program Growth Xtra':'growth',
 'Biaya pemrosesan pesanan':'processing','PPh Pasal 22 dipungut':'tax',
 'Deposit komisi afiliasi':'affiliate','Komisi Afiliasi':'affiliate',
 'Pengembalian dana komisi afiliasi':'affiliate'
};
const receiptId=key=>'sf-tt-receipt-'+encodeURIComponent(key);
function Card({label,amount,kind='',sub='',onClick}) {
 return <button type="button" onClick={onClick} className={'sf-card sf-tt-card-link '+kind} title={'Lihat komponen '+label}><span>{label}</span><strong>{rupiah(amount)}</strong>{sub&&<small>{sub}</small>}</button>;
}
const negative=n=>Number(n)<0?' sf-negative':'';
function ReceiptLine({item,level=1}){
 return <Fragment><div id={receiptId(item.key)} className={'sf-receipt-row sf-receipt-child'+(level>1?' sf-receipt-grandchild':'')}>
  <span className="sf-receipt-label">{item.label}</span><span className={'sf-receipt-value'+negative(item.amount)}>{item.amount==null?'—':rupiah(item.amount)}</span>
 </div>{(item.children||[]).map((child,i)=><ReceiptLine key={child.key+':'+i} item={child} level={level+1}/>)}</Fragment>;
}
function ReceiptGroup({node,expanded,onToggle,onFilter}){
 const hasChildren=Boolean(node.children?.length);
 const category=CATEGORY_FOR_KEY[node.key]||(node.key==='Jumlah penyesuaian'?'adjustments':node.key==='Informasi diskon & pengembalian'?'refund':'all');
 return <div className="sf-receipt-group">
  <div id={receiptId(node.key)} className="sf-receipt-row sf-receipt-parent">
   <div className="sf-receipt-heading">
    {hasChildren?<button type="button" className="sf-receipt-fold" aria-label={(expanded?'Tutup':'Buka')+' rincian '+node.label} aria-expanded={expanded} onClick={()=>onToggle(node.key)}>{expanded?'−':'+'}</button>:<span className="sf-receipt-fold-placeholder"/>}
    <button type="button" className="sf-receipt-title" onClick={()=>onFilter(category)} title={'Telusuri pesanan: '+node.label}>{node.label}</button>
   </div>
   <strong className={'sf-receipt-value'+negative(node.amount)}>{node.amount==null?'—':rupiah(node.amount)}</strong>
  </div>
  {hasChildren&&<div hidden={!expanded}>
   {node.children.map((item,i)=><ReceiptLine key={item.key+':'+i} item={item}/>)}
  </div>}
 </div>;
}
function EventReceipt({event,index,prefix}){
 return <details className="sf-tt-event" open={index===0}>
  <summary><strong>{prefix} {index+1} · {event.transactionType||event.label}</strong><span>{rupiah(event.net)}</span></summary>
  <p className="sf-tt-event-meta">Jenis transaksi asli: {event.transactionType||'Tidak diketahui'} · Waktu pembayaran: {tanggal(event.sourcePaymentDate)} · ID sumber: {event.sourceTransactionId||'—'} · {event.fileName||'Income Excel'} · baris {event.excelRowNumber}</p>
  <TikTokFinanceComponentTree tree={event.componentTree}/>
 </details>;
}
function OrderDetails({data,loading,error,orderNo,channel,ym}){
 if(loading)return <p className="sf-loading">Memuat rincian {orderNo}...</p>;
 if(error)return <p className="mf-error" role="alert">{error}</p>;
 if(!data)return null;
 return <div className="sf-tt-inline-detail">
  <div className="sf-tt-detail-title"><b>Detail Transaksi & Kumpulan Koreksi</b>
    <Link href={'/finance/rincian-keuangan?marketplace=tiktok-tokopedia&orderNo='+encodeURIComponent(orderNo)+'&channel='+encodeURIComponent(channel)+'&month='+ym}>Lihat halaman lengkap</Link></div>
  <div className="sf-tt-detail-facts">
   <span>Transaksi utama <b>{rupiah(data.primaryTotals?.net)}</b></span>
   <span>Kumpulan koreksi <b>{rupiah(data.correctionTotals?.net)}</b></span>
   <span>Total dana diterima <b>{rupiah(data.totals?.net)}</b></span>
  </div>
  <div className="sf-tt-event-columns">
   <div><h4>Transaksi Utama ({data.primary?.length||0})</h4>{(data.primary||[]).map((event,i)=><EventReceipt key={event.id} event={event} index={i} prefix="Transaksi"/>)}</div>
   <div><h4>Kumpulan Koreksi ({data.corrections?.length||0})</h4>{(data.corrections||[]).map((event,i)=><EventReceipt key={event.id} event={event} index={i} prefix="Koreksi"/>)}{!data.corrections?.length&&<p className="sf-tt-empty">Belum ada koreksi pada file Income.</p>}</div>
  </div>
  <p className="sf-footer">Setiap baris Income tetap dipertahankan meski ID transaksi sama. Koreksi pada bulan pencairan berbeda mengikuti tanggal pesanan asli. Angka belum diposting ke Buku Besar.</p>
 </div>;
}
export default function TikTokTokopediaFinanceOverview({year,month,channel,refresh=0}){
 const ym=String(year)+'-'+String(month).padStart(2,'0');
 const [summary,setSummary]=useState(null),[loading,setLoading]=useState(true),[error,setError]=useState('');
 const [category,setCategory]=useState('all'),[query,setQuery]=useState(''),[appliedQuery,setAppliedQuery]=useState('');
 const [transactionType,setTransactionType]=useState(''),[sample,setSample]=useState('ALL');
 const [offset,setOffset]=useState(0),[rows,setRows]=useState([]),[count,setCount]=useState(0);
 const [listOpen,setListOpen]=useState(false),[listLoading,setListLoading]=useState(false),[listError,setListError]=useState('');
 const [expanded,setExpanded]=useState(null),[orderCache,setOrderCache]=useState({}),[orderLoading,setOrderLoading]=useState(false),[orderError,setOrderError]=useState('');
 const [orderSection,setOrderSection]=useState(null),[receiptTarget,setReceiptTarget]=useState(null);
 const [hideComponents,setHideComponents]=useState(false),[collapsedGroups,setCollapsedGroups]=useState({});
 useEffect(()=>{
  const controller=new AbortController();setLoading(true);setError('');setSummary(null);
  const p=new URLSearchParams({year:String(year),month:String(month),channel,offset:'0'});
  fetch('/api/finance/tt-tp-income-overview?'+p.toString(),{cache:'no-store',signal:controller.signal})
   .then(async res=>{const body=await res.json();if(!res.ok)throw Error(body.error||'Ringkasan gagal dimuat');return body;})
   .then(setSummary).catch(e=>{if(e.name!=='AbortError')setError(e.message);})
   .finally(()=>{if(!controller.signal.aborted)setLoading(false)});
  return ()=>controller.abort();
 },[year,month,channel,refresh]);
 useEffect(()=>{setOffset(0);setExpanded(null);setOrderCache({});},[ym,channel]);
 useEffect(()=>{
  if(!listOpen)return;
  const controller=new AbortController();setListLoading(true);setListError('');
  const p=new URLSearchParams({year:String(year),month:String(month),channel,offset:String(offset),category,order:appliedQuery,transactionType,sample});
  fetch('/api/finance/tt-tp-income-entries?'+p.toString(),{cache:'no-store',signal:controller.signal})
   .then(async res=>{const body=await res.json();if(!res.ok)throw Error(body.error||'Daftar transaksi gagal dimuat.');return body;})
   .then(body=>{setRows(body.orders||[]);setCount(body.total||0)})
   .catch(e=>{if(e.name!=='AbortError'){setListError(e.message);setRows([]);setCount(0);}})
   .finally(()=>{if(!controller.signal.aborted)setListLoading(false)});
  return ()=>controller.abort();
 },[year,month,channel,offset,category,appliedQuery,transactionType,sample,listOpen,refresh]);
 const orderKey=expanded?channel+':'+expanded:null;
 useEffect(()=>{
  if(!expanded||!orderKey||orderCache[orderKey])return;
  const controller=new AbortController();setOrderLoading(true);setOrderError('');
  const p=new URLSearchParams({orderNo:expanded,month:ym,channel:channel==='TIKTOK_TOKOPEDIA'?'':channel});
  fetch('/api/finance/tt-tp-income-order?'+p.toString(),{cache:'no-store',signal:controller.signal})
   .then(async res=>{const body=await res.json();if(!res.ok)throw Error(body.error||'Detail gagal dimuat.');return body;})
   .then(body=>setOrderCache(old=>({...old,[orderKey]:body})))
   .catch(e=>{if(e.name!=='AbortError')setOrderError(e.message);})
   .finally(()=>{if(!controller.signal.aborted)setOrderLoading(false)});
  return ()=>controller.abort();
 },[expanded,orderKey,orderCache,channel]);
 const t=summary?.totals||{};
 const pending=summary?.pending||{};
 const receipt=summary?.componentTree?.sections||[];
 const groups=useMemo(()=>receipt.filter(node=>!node.final).map(node=>{
  if(node.key!=='Total Biaya')return node;
  // Keep zero-valued summary targets navigable without changing financial totals.
  const children=[...(node.children||[])];
  for(const key of ['Biaya komisi platform','Biaya layanan Mall','Ongkir','Komisi dinamis','Biaya layanan Program Growth Xtra','Biaya pemrosesan pesanan','PPh Pasal 22 dipungut']){
   if(!children.some(c=>c.key===key))children.push({key,label:key,amount:0,children:[]});
  }
  return {...node,children};
 }),[receipt]);
 const types=summary?.transactionTypes||[];
 const sampleData=summary?.samples||{};
 const typeNet=types.reduce((sum,item)=>sum+Number(item.netAmount||0),0);
 const typeRows=types.reduce((total,item)=>total+Number(item.entryCount||0),0);
 const cards=[
  ['Total Pendapatan',t.gross,''],['Komisi platform',summary?.components?.['Biaya komisi platform'],'sf-cost'],
  ['Biaya layanan Mall',summary?.components?.['Biaya layanan Mall'],'sf-cost'],
  ['Ongkir',summary?.components?.Ongkir,'sf-cost'],
  ['Komisi dinamis',summary?.components?.['Komisi dinamis'],'sf-cost'],
  ['Growth Xtra',summary?.components?.['Biaya layanan Program Growth Xtra'],'sf-cost'],
  ['Biaya pemrosesan',summary?.components?.['Biaya pemrosesan pesanan'],'sf-cost'],
  ['PPh Pasal 22',summary?.components?.['PPh Pasal 22 dipungut'],'sf-cost'],
  ['Total Biaya (neto)',t.fees,'sf-cost'],
  ['Dana Diterima (Net)',t.net,'sf-net']
 ];
 const targets=['Total Pendapatan','Biaya komisi platform','Biaya layanan Mall','Ongkir','Komisi dinamis','Biaya layanan Program Growth Xtra','Biaya pemrosesan pesanan','PPh Pasal 22 dipungut','Total Biaya','Jumlah penyelesaian pembayaran'];
 function jumpToReceipt(key){
  setHideComponents(false);
  setCollapsedGroups(old=>({...old,'Total Pendapatan':false,'Total Biaya':false}));
  setReceiptTarget({key});
 }
 useEffect(()=>{
  if(!receiptTarget)return;
  const el=document.getElementById(receiptId(receiptTarget.key));
  if(!el)return;
  el.classList.remove('sf-tt-highlight');
  void el.offsetWidth;
  el.classList.add('sf-tt-highlight');
  el.scrollIntoView({behavior:'smooth',block:'center'});
  const timer=setTimeout(()=>el.classList.remove('sf-tt-highlight'),2800);
  return ()=>{clearTimeout(timer);el.classList.remove('sf-tt-highlight');};
 },[receiptTarget]);
 function openList(nextCategory){
  setListOpen(true);setCategory(nextCategory);setOffset(0);setExpanded(null);
  if(typeof document!=='undefined')requestAnimationFrame(()=>document.getElementById('sf-tt-transactions')?.scrollIntoView({behavior:'smooth',block:'start'}));
 }
 function setFilter(next){setCategory(next);setOffset(0);setExpanded(null);}
 return <div className="sf-page sf-tt-page">
  <div className="sf-head"><div>
   <p className="sf-eyebrow">TIKTOK & TOKOPEDIA · LAPORAN KHUSUS</p>
   <h2>Rincian Pencairan & Potongan TikTok–Tokopedia</h2>
   <p>Dasar periode: <b>bulan pesanan dibuat</b>. Koreksi pencairan dari bulan berikutnya tetap mengikuti pesanan asal. Tampilan mengikuti Shopee Indonesia.</p>
   </div><span className="sf-chip">IDR · {labelChannel(channel)} · {MONTHS[month-1]} {year}</span></div>
  {loading&&<p className="sf-loading" role="status">Memuat komponen TikTok–Tokopedia...</p>}
  {error&&<p className="mf-error" role="alert">{error}</p>}
  {!loading&&!error&&summary&&<Fragment>
   <div className="sf-summary sf-parent-summary" aria-label="Ringkasan komponen induk TikTok–Tokopedia">
    {cards.map(([label,amount,kind],i)=><Card key={label} label={label} amount={amount} kind={kind} onClick={()=>jumpToReceipt(targets[i])} sub={label==='Dana Diterima (Net)'?'Jumlah Penyelesaian Pembayaran':''}/>)}
   </div>
   <section className="sf-section sf-tt-order-accordion" aria-label="Rincian Pesanan">
    <div className="sf-section-head"><div><h3>Rincian Pesanan</h3><p>Pilih kategori untuk melihat nomor pesanan. Sample dan penyesuaian dapat termasuk dalam status Selesai; kategori status dan kondisi tidak dijumlahkan.</p></div></div>
    {[
     ['master','Pesanan di master',summary.counts?.masterOrders],
     ['completed','Pesanan Selesai',summary.counts?.masterCompleted],
     ['canceled','Pesanan Batal',summary.counts?.masterCanceled],
     ['sample','Sample Gratis',summary.counts?.sampleOrders],
     ['adjustment','Pesanan dengan Penyesuaian',summary.counts?.adjustmentOrders]
    ].map(([key,label,count])=><div className="sf-tt-accordion-item" key={key}>
     <button type="button" className="sf-tt-accordion-toggle" aria-expanded={orderSection===key} aria-controls={'sf-tt-order-panel-'+key} onClick={()=>setOrderSection(old=>old===key?null:key)}>
      <span>{label}</span><strong>{angka(count)}</strong><span aria-hidden="true">{orderSection===key?'−':'+'}</span>
     </button>
     {orderSection===key&&<div id={'sf-tt-order-panel-'+key} className="sf-tt-accordion-panel">
      {key==='completed'?<CompletedIncomeBreakdown embedded year={year} month={month} channel={channel} refresh={refresh}/>:<>
       {key==='sample'&&(<section className="sf-tt-samples" aria-label="Identifikasi sample gratis TikTok Tokopedia">
    <div className="sf-section-head"><div><p>Kandidat dari Master: Normal or Pre-order kosong, Payment Method kosong, dan nilai barang serta total pembayaran Rp0. Pesanan dibatalkan dikecualikan.</p></div>
     <button type="button" className="sf-secondary-button" onClick={()=>{setSample("SAMPLE");setTransactionType("");openList("all");}}>Lihat Sample Gratis</button></div>
    <div className="sf-tt-sample-grid">
     <div><span>Sample Gratis</span><strong>{angka(sampleData.sampleOrders)}</strong></div>
     <div><span>Berstatus Selesai</span><strong>{angka(sampleData.sampleCompleted)}</strong></div>
     <div><span>Hanya ongkir (terverifikasi Income)</span><strong>{angka(sampleData.verifiedShippingOnly)}</strong></div>
     <div><span>Belum ada pasangan Income</span><strong>{angka(sampleData.sampleWithoutIncome)}</strong></div>
     <div><span>Total ongkir sample</span><strong>{rupiah(sampleData.sampleShipping)}</strong></div>
    </div>
    <p className="sf-receipt-caption sf-tt-sample-note">Total ongkir mencakup komponen biaya layanan logistik yang sudah menjadi bagian Ongkir, bukan biaya tambahan. Sample tanpa Income atau dengan pola biaya berbeda tetap dapat ditelusuri.</p>
   </section>)}
       <OrderBreakdown key={ym+':'+channel+':'+key} year={year} month={month} channel={channel} refresh={refresh} mode={key}/>
      </>}
     </div>}
    </div>)}
   </section>
   <section className="sf-section sf-tt-types" aria-label="Jenis transaksi Income TikTok Tokopedia">
    <div className="sf-section-head"><div><h3>Jenis Transaksi — Sesuai File Income</h3>
      <p>Satu pesanan bisa muncul dalam beberapa jenis transaksi. Jumlah ID unik per jenis tidak dapat dijumlahkan.</p></div></div>
    <div className="sf-tt-type-table-wrap"><table className="sf-table sf-tt-type-table" aria-label="Jenis transaksi sesuai file Income">
     <colgroup><col/><col style={{width:'14%'}}/><col style={{width:'17%'}}/><col style={{width:'21%'}}/><col style={{width:'17%'}}/></colgroup>
     <thead><tr>{['Jenis Transaksi','Baris Income','ID Pesanan Unik','Dana neto','Detail'].map(h=><th key={h} scope="col">{h}</th>)}</tr></thead>
     <tbody>{types.map(item=><tr key={item.transactionType}>
      <td><strong>{item.transactionType}</strong></td><td>{angka(item.entryCount)}</td><td>{angka(item.uniqueOrders)}</td>
      <td className={negative(item.netAmount)}>{rupiah(item.netAmount)}</td>
      <td><button type="button" className="sf-detail-button" onClick={()=>{setTransactionType(item.transactionType);setSample("ALL");openList("all");}}>Lihat pesanan</button></td></tr>)}
      {!types.length&&<tr><td colSpan={5} className="sf-empty">Belum ada jenis transaksi untuk periode ini.</td></tr>}</tbody>
     {types.length>0&&<tfoot><tr><th scope="row">Jumlah baris seluruh jenis</th><td>{angka(typeRows)}</td><td>—</td><td className={negative(typeNet)}>{rupiah(typeNet)}</td><td>—</td></tr></tfoot>}
    </table></div>
   </section>
   <section className="sf-section sf-component-section">
    <div className="sf-section-head"><div><h3>Komponen Keuangan Khusus TikTok–Tokopedia</h3>
      <p>Susunan sama seperti Shopee Indonesia. Klik +/− untuk membuka rincian komisi, diskon, ongkir, pajak, dan koreksi. Nama komponen dapat digunakan untuk menelusuri transaksi.</p></div>
      <button type="button" className="sf-receipt-master-toggle" onClick={()=>setHideComponents(x=>!x)} aria-expanded={!hideComponents} aria-controls="sf-tt-component-receipt">
       <span className="sf-receipt-toggle-symbol" aria-hidden="true">{hideComponents?'＋':'−'}</span>
       {hideComponents?'Tampilkan rincian':'Hide rincian'}
      </button>
    </div>
    <div id="sf-tt-component-receipt" className="sf-receipt" hidden={hideComponents}>
     <div className="sf-receipt-content">
      {groups.map(group=><ReceiptGroup key={group.key} node={group} expanded={!collapsedGroups[group.key]}
        onToggle={key=>setCollapsedGroups(old=>({...old,[key]:!old[key]}))}
        onFilter={openList}/>)}
      <div id={receiptId("Jumlah penyelesaian pembayaran")} className="sf-receipt-total"><span>Jumlah Penyelesaian Pembayaran</span><strong>{rupiah(t.net)}</strong></div>
     </div>
     <p className="sf-receipt-caption">Total Biaya merupakan angka neto dari Income. Rincian ongkir adalah anak biaya Ongkir; pengembalian komisi afiliasi dihitung sebagai koreksi biaya, bukan pendapatan produk tambahan. Nilai selisih akan ditampilkan jika ada komponen yang belum terpetakan.</p>
    </div>
   </section>
   <section id="sf-tt-transactions" className="sf-section sf-transactions">
    <div className="sf-section-head"><div><h3>Telusuri Transaksi per Nomor Pesanan</h3>
     <p>Tampilan tabel mengikuti Shopee ID, dengan kolom khusus TikTok–Tokopedia serta Kumpulan Koreksi per pesanan.</p></div>
     <button type="button" className="sf-secondary-button" onClick={()=>setListOpen(x=>!x)}>{listOpen?'Tutup transaksi':'Buka daftar transaksi'}</button>
    </div>
    {Number(pending.rows||0)>0&&<p className="sf-notice">{angka(pending.rows)} baris Income menunggu sinkronisasi Master, dengan dana bersih {rupiah(pending.net)} yang belum masuk ringkasan. Pesanan 2025 tetap dikecualikan.</p>}
    {listOpen&&<Fragment>
     <div className="sf-filters">
      <label>Jenis transaksi Income<select value={transactionType} onChange={e=>{setTransactionType(e.target.value);setOffset(0);setExpanded(null);}}>
       <option value="">Semua jenis transaksi</option>{types.map(item=><option key={item.transactionType} value={item.transactionType}>{item.transactionType}</option>)}
      </select></label>
      <label>Klasifikasi Pesanan<select value={sample} onChange={e=>{setSample(e.target.value);setOffset(0);setExpanded(null);}}>
       <option value="ALL">Semua pesanan</option><option value="SAMPLE">Sample Gratis</option>
      </select></label>
      <label>Komponen keuangan<select value={category} onChange={e=>setFilter(e.target.value)}>
       {CATEGORIES.map(([key,label])=><option key={key} value={key}>{label}</option>)}
      </select></label>
      <form className="sf-search" onSubmit={e=>{e.preventDefault();setAppliedQuery(query.trim());setOffset(0);setExpanded(null)}}>
       <label htmlFor="sf-tt-order">Nomor pesanan</label><div><input id="sf-tt-order" inputMode="numeric" placeholder="Cari nomor pesanan..." value={query} onChange={e=>setQuery(e.target.value)}/>
        <button type="submit">Cari</button></div>
      </form>
     </div>
     {listError&&<p className="mf-error" role="alert">{listError}</p>}
     {listLoading&&<p className="sf-loading">Mengambil transaksi dari Neon...</p>}
     <div className="sf-table-scroll">
      <table className="sf-table sf-tt-table">
       <thead><tr>{['Nomor Pesanan','Tanggal Pesanan','Marketplace','Klasifikasi','Jenis transaksi Income','Transaksi','Koreksi','Total Pendapatan','Komisi Platform','Mall','Ongkir','Komisi Dinamis','Growth Xtra','Afiliasi (net)','PPh 22','Total Biaya','Dana Net','Detail'].map(k=><th key={k}>{k}</th>)}</tr></thead>
       <tbody>
        {!rows.length&&!listLoading?<tr><td colSpan={18} className="sf-empty">Tidak ada pesanan untuk filter yang dipilih.</td></tr>:
         rows.map(r=><Fragment key={r.channel_code+':'+r.order_no}>
          <tr>
           <td className="sf-order-no">{r.order_no}</td>
           <td>{tanggal(r.order_created_date)}</td>
           <td>{labelChannel(r.channel_code)}</td><td>{Number(r.is_sample)>0?<span className="sf-type">Sample Gratis</span>:"Normal / Lainnya"}</td><td>{r.source_transaction_types||'—'}</td>
           <td>{angka(r.transaction_count)}</td><td>{angka(r.correction_count)}</td>
           {[r.gross,r.platform,r.mall,r.shipping,r.dynamic,r.growth,r.affiliate,r.tax,r.fees,r.net].map((n,i)=>
            <td key={i} className={'sf-num'+(i===9?' sf-net-td':'')+negative(n)}>{rupiah(n)}</td>)}
           <td><button type="button" className="sf-detail-button" aria-expanded={expanded===r.order_no} onClick={()=>{setExpanded(old=>old===r.order_no?null:r.order_no);setOrderError('')}}>{expanded===r.order_no?'Tutup':'Buka'}</button></td>
          </tr>
          {expanded===r.order_no&&<tr><td colSpan={18} className="sf-details-cell">
            <OrderDetails ym={ym} orderNo={r.order_no} channel={r.channel_code} data={orderCache[orderKey]} loading={orderLoading&&!orderCache[orderKey]} error={orderError}/>
          </td></tr>}
         </Fragment>)}
       </tbody>
      </table>
     </div>
     <div className="sf-pagination">
      <span>{count===0?'0':angka(offset+1)}–{angka(Math.min(offset+25,count))} dari {angka(count)} pesanan</span>
      <div><button type="button" disabled={offset===0||listLoading} onClick={()=>setOffset(Math.max(0,offset-25))}>Sebelumnya</button>
       <button type="button" disabled={offset+25>=count||listLoading} onClick={()=>setOffset(x=>x+25)}>Berikutnya</button></div>
     </div>
    </Fragment>}
   </section>
   <p className="sf-footer">Sumber: Income TikTok–Tokopedia Neon. Ringkasan hanya memakai pesanan yang sudah cocok Master untuk tahun 2026. Data koreksi disimpan per baris; laporan ini belum diposting ke Laba Rugi atau Buku Besar.</p>
  </Fragment>}
 </div>;
}


