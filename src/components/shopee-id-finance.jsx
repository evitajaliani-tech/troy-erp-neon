'use client';

import Link from 'next/link';
import ShopeeOrderBreakdown from './shopee-id-order-breakdown.jsx';
import { Fragment, useEffect, useMemo, useState } from 'react';
import { buildShopeeFinanceHierarchy, buildShopeeFinanceParentCards } from '../lib/shopee-finance-hierarchy.mjs';

const rupiah = n => new Intl.NumberFormat('id-ID', {
  style:'currency',currency:'IDR',maximumFractionDigits:0
}).format(Number(n||0));
const angka = n => new Intl.NumberFormat('id-ID').format(Number(n||0));
const tanggal = s => s ? String(s).slice(0,10).split('-').reverse().join('/') : '—';
const MONTHS=['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];

const categoryItems=[
 ['all','Semua transaksi'],
 ['orders','Pencairan pesanan'],
 ['adjustments','Penyesuaian'],
 ['platform','Biaya platform'],
 ['service','Promo XTRA'],
 ['shipping_xtra','Gratis Ongkir XTRA'],
 ['promotion','Biaya promosi'],
 ['refund','Refund / retur'],
 ['other','Biaya lainnya'],
 ['tax','PPh 22'],
 ['unmatched','Perlu verifikasi tanggal']
];

function Card({label,amount,sub,kind,onClick}) {
 return <button type="button" onClick={onClick} title={'Lihat komponen '+label} className={'sf-card '+(kind||'')}>
  <span>{label}</span>
  <strong>{rupiah(amount)}</strong>
  {sub&&<small>{sub}</small>}
 </button>;
}

function ReceiptLine({line,depth=1}) {
 return <Fragment>
   <div className={'sf-receipt-row sf-receipt-child'+(depth>1?' sf-receipt-grandchild':'')+(Math.abs(line.amount)<0.005?' sf-receipt-zero':'')}>
     <span className="sf-receipt-label">{line.label}</span>
     <span className={'sf-receipt-value'+(line.amount<0?' sf-negative':'')}>{rupiah(line.amount)}</span>
   </div>
   {(line.children||[]).map((child,i)=><ReceiptLine key={i} line={child} depth={depth+1}/>)}
 </Fragment>;
}

function ReceiptGroup({group,onDetail,expanded,onToggle}) {
 const hasChildren=group.children.length>0;
 return <div className="sf-receipt-group">
   <div tabIndex={-1} id={'si-receipt-'+group.id} className="sf-receipt-row sf-receipt-parent">
     <div className="sf-receipt-heading">
       {hasChildren
         ? <button type="button" className="sf-receipt-fold" onClick={()=>onToggle(group.id)}
             aria-label={(expanded?'Sembunyikan':'Tampilkan')+' subbiaya '+group.label}
             aria-expanded={expanded} aria-controls={'sf-subitems-'+group.id}
             title={expanded?'Sembunyikan subbiaya':'Tampilkan subbiaya'}>
             <span aria-hidden="true">{expanded?'−':'+'}</span>
           </button>
         : <span className="sf-receipt-fold-placeholder" aria-hidden="true"/>}
       <button type="button" className="sf-receipt-title" onClick={()=>onDetail(group.category)}
         title={'Telusuri nomor pesanan: '+group.label} aria-label={'Telusuri nomor pesanan '+group.label}>
         {group.label}
       </button>
     </div>
     <strong className={'sf-receipt-value'+(group.amount<0?' sf-negative':'')}>{rupiah(group.amount)}</strong>
   </div>
   {hasChildren&&<div id={'sf-subitems-'+group.id} hidden={!expanded}>
     {group.children.map((line,i)=><ReceiptLine key={i} line={line}/>)}
   </div>}
 </div>;
}

function DetailLine({name,amount}) {
 return <div className="sf-detail-line"><span>{name}</span><b>{rupiah(amount)}</b></div>;
}

export default function ShopeeIdFinance({year,month,refresh=0}) {
 const ym=String(year)+'-'+String(month).padStart(2,'0');
 const [summary,setSummary]=useState(null);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState('');
 const [category,setCategory]=useState('all');
 const [query,setQuery]=useState('');
 const [appliedQuery,setAppliedQuery]=useState('');
 const [offset,setOffset]=useState(0);
 const [rows,setRows]=useState([]);
 const [count,setCount]=useState(0);
 const [detailLoading,setDetailLoading]=useState(false);
 const [detailError,setDetailError]=useState('');
 const [expanded,setExpanded]=useState(null);
 const [detailActive,setDetailActive]=useState(false);
 const [hideComponents,setHideComponents]=useState(false);
 const [collapsedGroups,setCollapsedGroups]=useState({});

 useEffect(()=>{
  const controller=new AbortController();
  setLoading(true);setError('');
  setSummary(null);
  fetch('/api/finance/shopee-id?month='+ym+'&kind=summary',{cache:'no-store',signal:controller.signal})
   .then(async r=>{const x=await r.json();if(!r.ok)throw new Error(x.error||'Rincian Shopee ID gagal dimuat.');return x;})
   .then(x=>setSummary(x))
   .catch(e=>{if(e.name!=='AbortError')setError(e.message||'Data belum dapat dimuat.');})
   .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
  return ()=>controller.abort();
 },[ym,refresh]);

 useEffect(()=>{
  if(!detailActive)return;
  const controller=new AbortController();
  setDetailLoading(true);setDetailError('');setExpanded(null);
  const sp=new URLSearchParams({month:ym,kind:'entries',category,order:appliedQuery,offset:String(offset),limit:'25'});
  fetch('/api/finance/shopee-id?'+sp.toString(),{cache:'no-store',signal:controller.signal})
   .then(async r=>{const x=await r.json();if(!r.ok)throw new Error(x.error||'Transaksi gagal dimuat.');return x;})
   .then(x=>{setRows(x.rows||[]);setCount(x.total||0);})
   .catch(e=>{if(e.name!=='AbortError'){setDetailError(e.message||'Transaksi belum tersedia.');setRows([]);setCount(0);}})
   .finally(()=>{if(!controller.signal.aborted)setDetailLoading(false);});
  return ()=>controller.abort();
 },[ym,category,appliedQuery,offset,refresh,detailActive]);

 const c=summary?.components||{};
 const t=summary?.totals||{};
 const counts=summary?.counts||{};
 const groups=useMemo(()=>buildShopeeFinanceHierarchy(c,{net:t.adjustment,positive:t.adjustmentPositive,negative:t.adjustmentNegative}),[summary]);
 const parentCards=useMemo(()=>buildShopeeFinanceParentCards(groups,t.net),[groups,t.net]);
 const [target,setTarget]=useState(null);
 function showComponent(id){
  setHideComponents(false);
  setCollapsedGroups(old=>({...old,[id]:false}));
  setTarget({id});
 }
 useEffect(()=>{
  if(!target)return;
  const el=document.getElementById('si-receipt-'+target.id);
  if(!el)return;
  el.focus({preventScroll:true});
  el.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'center'});
  el.classList.add('si-highlight');
  const timer=setTimeout(()=>el.classList.remove('si-highlight'),2800);
  return ()=>{clearTimeout(timer);el.classList.remove('si-highlight');};
 },[target]);
 const openList=(type)=>{
  setDetailActive(true);setCategory(type);setOffset(0);
  if(typeof document!=='undefined')requestAnimationFrame(()=>document.getElementById('sf-transactions')?.scrollIntoView({behavior:'smooth',block:'start'}));
 };

 return <div className="sf-page sf-shopee-id">
  <div className="sf-head">
   <div><p className="sf-eyebrow">SHOPEE INDONESIA · LAPORAN KHUSUS</p>
    <h2>Rincian Pencairan & Potongan Shopee ID</h2>
    <p>Dasar periode: <b>tanggal pesanan dibuat, mulai Januari 2026</b>. Pencairan bulan berikutnya tetap masuk ke bulan pesanan asal.</p></div>
   <span className="sf-chip">IDR · {MONTHS[month-1]} {year}</span>
  </div>
  {loading&&<p className="sf-loading" role="status">Memuat rincian komponen Shopee ID...</p>}
  {error&&<p className="mf-error" role="alert">{error}</p>}
  {!loading&&!error&&summary&&<>
   {counts.paidOrders===0&&<p className="sf-notice">Belum ada data pelepasan dana yang cocok dengan pesanan pada periode ini. Pesanan yang belum cair tidak dianggap bernilai nol.</p>}
   <div className="sf-summary sf-parent-summary" aria-label="Ringkasan 10 komponen induk pencairan Shopee ID">
    {parentCards.map(item=><Card key={item.id} onClick={()=>showComponent(item.id)} label={item.label} amount={item.amount}
      sub={item.id==='total'?'Dana Diterima (Net)':''}
      kind={item.id==='total'?'sf-net':item.amount<0?'sf-cost':''}/>)}
   </div>
   <ShopeeOrderBreakdown month={ym} counts={counts} onInspect={(type,order)=>{
    setQuery(order);setAppliedQuery(order);setExpanded(null);openList(type);
   }}/>
   {Math.abs(t.gap)>0.009&&<div className="sf-warning" role="alert">
    <b>Masih ada selisih biaya yang perlu diperiksa: {rupiah(t.gap)}</b>
    <p>Angka ini belum cocok dengan Dana Diterima Shopee. Dana net tetap mengikuti file asli; biaya yang belum terverifikasi tidak ditambahkan secara otomatis.</p>
    <button type="button" className="sf-link-button" onClick={()=>openList('all')}>Telusuri nomor pesanan</button>
   </div>}
   {counts.pendingXtraCategoryRows>0&&<p className="sf-notice" role="status">
    Total biaya Gratis Ongkir XTRA sudah sesuai file Income untuk <b>{angka(counts.pendingXtraCategoryRows)} pesanan</b>.
    Rincian kategori F/G/H masih memerlukan pemetaan dari kolom Excel asli dan belum dinyatakan final.
   </p>}
   {counts.shippingXtraRecoveredRows>0&&<p className="sf-notice">
    Sebanyak <b>{angka(counts.shippingXtraRecoveredRows)}</b> baris Gratis Ongkir XTRA berasal dari rincian Seller Fee pada unggahan lama yang sudah tervalidasi.
   </p>}
   <section className="sf-section sf-component-section">
    <div className="sf-section-head">
      <div><h3>Komponen Keuangan Khusus Shopee ID</h3>
        <p>Subtotal dan subbiaya tersusun rata kanan. Gunakan +/− untuk membuka atau menutup subbiaya; klik nama kategori untuk menelusuri pesanan.</p>
      </div>
      <button type="button" className="sf-receipt-master-toggle" onClick={()=>setHideComponents(x=>!x)}
        aria-expanded={!hideComponents} aria-controls="sf-component-receipt">
        <span className="sf-receipt-toggle-symbol" aria-hidden="true">{hideComponents?'＋':'−'}</span>
        {hideComponents?'Tampilkan rincian':'Hide rincian'}
      </button>
    </div>
    <div className="sf-receipt" id="sf-component-receipt" hidden={hideComponents}>
      <div className="sf-receipt-content">
        {groups.map(g=><ReceiptGroup key={g.id} group={g} onDetail={openList}
          expanded={!collapsedGroups[g.id]}
          onToggle={id=>setCollapsedGroups(previous=>({...previous,[id]:!previous[id]}))}/>)}
        <div tabIndex={-1} id="si-receipt-total" className="sf-receipt-total">
          <span>Total Penghasilan</span><strong className={t.net<0?'sf-negative':undefined}>{rupiah(t.net)}</strong>
        </div>
      </div>
      <p className="sf-receipt-caption">Baris kategori merupakan subtotal dari subbiayanya, bukan tambahan biaya. Gratis Ongkir XTRA format lama ditampilkan terpisah; rincian F/G/H yang belum terpetakan tetap diberi keterangan.</p>
    </div>
   </section>
   <section id="sf-transactions" className="sf-section sf-transactions">
    <div className="sf-section-head"><div><h3>Telusuri Transaksi per Nomor Pesanan</h3>
       <p>Dana cair dan biaya pesanan berasal dari Penghasilan. Penyesuaian berasal dari Adjustment.</p></div>
     <button type="button" className="sf-secondary-button" onClick={()=>setDetailActive(x=>!x)}>{detailActive?'Tutup transaksi':'Buka daftar transaksi'}</button>
    </div>
    {counts.unmatchedAdjustmentsAllMonths>0&&<p className="sf-notice">
      <b>{angka(counts.unmatchedAdjustmentsAllMonths)} baris penyesuaian tahun 2026 atau setelahnya</b> belum memiliki tanggal pesanan yang dapat diverifikasi. Data pesanan sebelum 2026 tidak termasuk laporan.
      <button type="button" className="sf-inline-button" onClick={()=>openList('unmatched')}>Lihat daftar</button>
    </p>}
    {detailActive&&<>
     <div className="sf-filters">
      <label>Jenis potongan / transaksi
       <select value={category} onChange={e=>{setCategory(e.target.value);setOffset(0)}}>
        {categoryItems.filter(([key])=>key!=='unmatched'||counts.unmatchedAdjustmentsAllMonths>0).map(([key,label])=><option key={key} value={key}>{label}</option>)}
       </select>
      </label>
      <form onSubmit={e=>{e.preventDefault();setAppliedQuery(query.trim());setOffset(0)}} className="sf-search">
       <label htmlFor="sf-order-filter">Nomor pesanan</label>
       <div><input id="sf-order-filter" placeholder="Cari nomor pesanan..." value={query} onChange={e=>setQuery(e.target.value)}/>
        <button type="submit">Cari</button></div>
      </form>
     </div>
     {category==='unmatched'&&<p className="sf-warning">Hanya penyesuaian 2026 dan setelahnya yang ditinjau. Data tahun 2025 dikecualikan dari laporan.</p>}
     {detailError&&<p className="mf-error" role="alert">{detailError}</p>}
     {detailLoading&&<p className="sf-loading" role="status">Mengambil transaksi...</p>}
     <div className="sf-table-scroll">
      <table className="sf-table si-transactions">
       <thead><tr><th>Nomor Pesanan</th><th>Tanggal Pesanan</th><th>Pencairan</th><th>Jenis</th><th>Pendapatan Bruto</th><th>Biaya Platform</th><th>Promo XTRA</th><th>Ongkir XTRA</th><th>Refund</th><th>Dana Net</th><th>Detail</th></tr></thead>
       <tbody>{rows.length===0&&!detailLoading?<tr><td colSpan={11} className="sf-empty">Tidak ada transaksi untuk filter ini.</td></tr>:rows.map(r=><Fragment key={r.id}>
        <tr key={r.id}>
         <td className="sf-order-no">{r.orderNo?<Link href={'/finance/rincian-keuangan?marketplace=shopee-id&orderNo='+encodeURIComponent(r.orderNo)+'&month='+ym+(category==='adjustments'?'&kind=adjustments':'')} title="Lihat rincian keuangan per pesanan" style={{textDecoration:'underline',textUnderlineOffset:3}}>{r.orderNo}</Link>:'—'}</td>
         <td>{tanggal(r.orderCreatedDate)}</td>
         <td>{tanggal(r.releasedDate)||'—'}</td>
         <td><span className="sf-type">{r.recordType==='ADJUSTMENT'?'Penyesuaian':'Pencairan'}</span></td>
         <td className="sf-num">{rupiah(r.gross)}</td>
         <td className="sf-num">{rupiah(r.platform)}</td>
         <td className="sf-num">{rupiah(r.service)}</td>
         <td className="sf-num">{rupiah(r.shippingXtra)}</td>
         <td className="sf-num">{rupiah(r.refund)}</td>
         <td className="sf-num sf-net-td">{rupiah(r.net)}</td>
         <td><button className="sf-detail-button" type="button" aria-expanded={expanded===r.id} onClick={()=>setExpanded(old=>old===r.id?null:r.id)}>{expanded===r.id?'Tutup':'Buka'}</button></td>
        </tr>
        {expanded===r.id&&<tr key={r.id+'-details'}><td colSpan={11} className="sf-details-cell"><div className="sf-details-content">
          <div><b>Komponen pencairan</b>
           <DetailLine name="Bruto produk" amount={r.gross}/>
           <DetailLine name="Refund pembeli" amount={r.refund}/>
           <DetailLine name="Voucher penjual" amount={r.voucher}/>
           <DetailLine name="Biaya platform" amount={r.platform}/>
           <DetailLine name="Biaya Promo XTRA" amount={r.service}/>
           <DetailLine name="Gratis Ongkir XTRA" amount={r.shippingXtra}/>
           <DetailLine name="Biaya promosi" amount={r.promotion}/>
           <DetailLine name="Biaya lainnya" amount={r.other}/>
           <DetailLine name="PPh 22" amount={r.tax}/>
           <DetailLine name="Ongkir (net)" amount={r.shippingNet}/>
           <DetailLine name="Penyesuaian" amount={r.adjustment}/>
          </div>
          <div><b>Status & sumber data</b>
           <p><strong>Status pencocokan: </strong>{r.mappingStatus}</p>
           <p><strong>Bulan file pencairan: </strong>{tanggal(r.fileReleasePeriod)}</p>
           <p><strong>Sumber biaya XTRA: </strong>{r.xtraSource||'Tidak ada potongan'}</p>
           {r.adjustmentType&&<p><strong>Jenis penyesuaian: </strong>{r.adjustmentType}</p>}
           {r.adjustmentReason&&<p><strong>Alasan penyesuaian: </strong>{r.adjustmentReason}</p>}
           {Math.abs(r.gap)>0.01&&<p className="sf-warning"><b>Selisih belum terpetakan: {rupiah(r.gap)}</b></p>}
           {r.compensation!==0&&<p>Kompensasi pada sumber: {rupiah(r.compensation)} (tidak ditambahkan ulang).</p>}
          </div>
        </div></td></tr>}
       </Fragment>)}</tbody>
      </table>
     </div>
     <div className="sf-pagination">
      <span>{count===0?'0':angka(offset+1)}–{angka(Math.min(offset+25,count))} dari {angka(count)} transaksi</span>
      <div><button type="button" disabled={offset===0||detailLoading} onClick={()=>setOffset(Math.max(0,offset-25))}>Sebelumnya</button>
      <button type="button" disabled={offset+25>=count||detailLoading} onClick={()=>setOffset(x=>x+25)}>Berikutnya</button></div>
     </div>
    </>}
   </section>
   <p className="sf-footer">Sumber: data impor Penghasilan Shopee ID yang sudah tervalidasi. Semua nominal mengikuti bulan pesanan dibuat. Perbedaan dengan bulan pencairan tidak mengubah pengelompokan periode.</p>
  </>}
 </div>;
}

