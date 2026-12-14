'use client';

import { Fragment, useEffect, useMemo, useState } from 'react';

const rupiah = n => new Intl.NumberFormat('id-ID', {
  style:'currency',currency:'IDR',maximumFractionDigits:0
}).format(Number(n||0));
const angka = n => new Intl.NumberFormat('id-ID').format(Number(n||0));
const tanggal = s => s ? String(s).slice(0,10).split('-').reverse().join('/') : '—';
const value = (c,k) => Number(c?.[k] || 0);
const sum = (...xs) => xs.reduce((a,b)=>a+Number(b||0),0);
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

const componentGroups = c => {
 const unitemizedXtra = sum(
   c.shippingXtraResolved,
   -value(c,'shippingXtraServiceF'),
   -value(c,'shippingXtraServiceG'),
   -value(c,'shippingXtraServiceH'),
   -value(c,'shippingXtraRegularF'),
   -value(c,'shippingXtraRegularG'),
   -value(c,'shippingXtraRegularH')
 );
 return [
  {
   id:'platform',title:'Biaya Platform',note:'Potongan platform Shopee. Empat baris di bawah merupakan rincian dari total ini.',
   total:value(c,'platformFee'),category:'platform',rows:[
    ['Administrasi (termasuk PPN pada tarif)',value(c,'platformAdmin')],
    ['Pembayaran',value(c,'platformPayment')],
    ['Proses Pesanan',value(c,'platformProcessing')],
    ['Transaksi',value(c,'platformTransaction')]
   ]
  },
  {
   id:'service',title:'Biaya Layanan',note:'Promo XTRA dan layanan lain yang termasuk dalam biaya layanan.',
   total:value(c,'serviceFee'),category:'service',rows:[
    ['Promo XTRA',value(c,'servicePromoXtra')],
    ['Layanan lain (jika ada)',sum(c.serviceFee,-value(c,'servicePromoXtra'))]
   ]
  },
  {
   id:'shipping_xtra',title:'Gratis Ongkir XTRA',note:'Dibaca dari Penghasilan; jika kosong, dilengkapi dari Seller Fee pada nomor pesanan yang sama.',
   total:value(c,'shippingXtraResolved'),category:'shipping_xtra',rows:[
    ['XTRA kategori F (layanan)',value(c,'shippingXtraServiceF')],
    ['XTRA kategori G (layanan)',value(c,'shippingXtraServiceG')],
    ['XTRA kategori H (layanan)',value(c,'shippingXtraServiceH')],
    ['XTRA kategori F (ukuran biasa)',value(c,'shippingXtraRegularF')],
    ['XTRA kategori G (ukuran biasa)',value(c,'shippingXtraRegularG')],
    ['XTRA kategori H (ukuran biasa)',value(c,'shippingXtraRegularH')],
    ['Tidak dirinci per kategori',unitemizedXtra]
   ]
  },
  {
   id:'promotion',title:'Promosi & Iklan Shopee',note:'Biaya komisi AMS dan promosi marketplace; bukan biaya Facebook Ads.',
   total:value(c,'promotionFee'),category:'promotion',rows:[
    ['Komisi AMS',value(c,'promoAMS')],
    ['Biaya kampanye',value(c,'promoCampaign')],
    ['Isi saldo otomatis',value(c,'promoAutomaticBalance')]
   ]
  },
  {
   id:'other',title:'Biaya Lainnya & Pajak',note:'Premi dan biaya layanan ongkir XTRA masuk ke total Biaya Lainnya; PPh 22 ditampilkan terpisah.',
   total:sum(c.otherFee,c.incomeTax),category:'other',rows:[
    ['Biaya Lainnya (total)',value(c,'otherFee'),true],
    ['  Premi',value(c,'insurance')],
    ['  FBS Fee',value(c,'fbsFee')],
    ['  Layanan Gratis Ongkir XTRA',value(c,'serviceShippingXtra')],
    ['PPh 22',value(c,'incomeTax'),true]
   ]
  },
  {
   id:'refund',title:'Refund & Pengembalian',note:'Hanya pengembalian yang tercatat dalam pelepasan dana. Pesanan Batal tidak otomatis dimasukkan sebagai refund.',
   total:sum(c.buyerRefund,c.returnShipping,c.returnShippingRefund,c.returnToSellerFee),category:'refund',rows:[
    ['Refund pembeli',value(c,'buyerRefund')],
    ['Ongkir pengembalian',value(c,'returnShipping')],
    ['Refund ongkir pengembalian',value(c,'returnShippingRefund')],
    ['Ongkir kembali ke penjual',value(c,'returnToSellerFee')]
   ]
  },
  {
   id:'vouchers',title:'Diskon Produk & Voucher',note:'Voucher/koin ditanggung penjual serta diskon yang ditanggung Shopee.',
   total:sum(c.voucherSeller,c.coinSeller,c.shopeeProductDiscount),category:'orders',rows:[
    ['Voucher ditanggung penjual',value(c,'voucherSeller')],
    ['Koin ditanggung penjual',value(c,'coinSeller')],
    ['Diskon produk dari Shopee',value(c,'shopeeProductDiscount')]
   ]
  },
  {
   id:'shipping',title:'Ongkir & Subsidi',note:'Biaya kurir dan subsidi Shopee dihitung terpisah dari Gratis Ongkir XTRA.',
   total:sum(c.shippingBuyer,c.shippingCourier,c.shippingShopeeSubsidy,c.shippingCourierDiscount),category:'orders',rows:[
    ['Ongkir dibayar pembeli',value(c,'shippingBuyer')],
    ['Ongkir ke kurir',value(c,'shippingCourier')],
    ['Subsidi ongkir Shopee',value(c,'shippingShopeeSubsidy')],
    ['Diskon biaya kurir',value(c,'shippingCourierDiscount')]
   ]
  }
 ];
};

function Card({label,amount,sub,kind}) {
 return <article className={'sf-card '+(kind||'')}>
  <span>{label}</span>
  <strong>{rupiah(amount)}</strong>
  <small>{sub}</small>
 </article>;
}

function Group({group,onDetail}) {
 return <details className="sf-group" open={group.id==='platform'||group.id==='shipping_xtra'}>
   <summary><div><strong>{group.title}</strong><span>{group.note}</span></div>
     <b className={group.total<0?'sf-negative':'sf-positive'}>{rupiah(group.total)}</b></summary>
   <div className="sf-group-body">
    {group.rows.filter(row=>Math.abs(row[1])>0.005 || group.rows.length<4).map(([label,amount,emphasis],i)=>
      <div key={i} className={'sf-group-line '+(emphasis?'sf-strong':'')+(label.startsWith('  ')?' sf-indent':'')}>
       <span>{label.trim()}</span><strong>{rupiah(amount)}</strong>
      </div>)}
    <button type="button" className="sf-link-button" onClick={()=>onDetail(group.category)}>
      Telusuri nomor pesanan →
    </button>
   </div>
  </details>;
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
 const bridge=summary?.bridge||[];
 const groups=useMemo(()=>componentGroups(c),[summary]);
 const openList=(type)=>{
  setDetailActive(true);setCategory(type);setOffset(0);
  if(typeof document!=='undefined')requestAnimationFrame(()=>document.getElementById('sf-transactions')?.scrollIntoView({behavior:'smooth',block:'start'}));
 };

 return <div className="sf-page">
  <div className="sf-head">
   <div><p className="sf-eyebrow">SHOPEE INDONESIA · LAPORAN KHUSUS</p>
    <h2>Rincian Pencairan & Potongan Shopee ID</h2>
    <p>Dasar periode: <b>tanggal pesanan dibuat</b>. Pencairan bulan berikutnya tetap masuk ke bulan pesanan asal.</p></div>
   <span className="sf-chip">IDR · {MONTHS[month-1]} {year}</span>
  </div>
  {loading&&<p className="sf-loading" role="status">Memuat rincian komponen Shopee ID...</p>}
  {error&&<p className="mf-error" role="alert">{error}</p>}
  {!loading&&!error&&summary&&<>
   {counts.paidOrders===0&&<p className="sf-notice">Belum ada data pelepasan dana yang cocok dengan pesanan pada periode ini. Pesanan yang belum cair tidak dianggap bernilai nol.</p>}
   <div className="sf-summary">
    <Card label="Pendapatan Produk Bruto" amount={t.gross} sub="Nilai bruto sesuai sumber Penghasilan" />
    <Card label="Refund Pembeli" amount={t.refund} sub="Terpisah dari pesanan Batal" kind="sf-refund"/>
    <Card label="Biaya Shopee & PPh" amount={t.feeTotal} sub="Platform, layanan, XTRA, promosi, biaya lain & PPh" kind="sf-cost"/>
    <Card label="Dana Diterima (Net)" amount={t.net} sub="ORDER + penyesuaian yang cocok ke bulan pesanan" kind="sf-net"/>
   </div>
   <div className="sf-stats">
    <div><span>Pesanan di master</span><strong>{angka(counts.masterOrders)}</strong></div>
    <div><span>Pesanan Selesai</span><strong>{angka(counts.masterCompleted)}</strong></div>
    <div><span>Pesanan Batal</span><strong>{angka(counts.masterCanceled)}</strong></div>
    <div><span>Pencairan ORDER</span><strong>{angka(counts.paidOrders)}</strong></div>
    <div><span>Baris penyesuaian</span><strong>{angka(counts.adjustmentEntries)}</strong></div>
   </div>
   <div className="sf-info-row">
    <div className="sf-info"><b>Penyesuaian net</b><strong>{rupiah(t.adjustment)}</strong>
     <small>Penyesuaian positif/negatif dari file pencairan, dikembalikan ke bulan pesanan.</small></div>
    <div className="sf-info"><b>Kompensasi (informasi sumber)</b><strong>{rupiah(t.compensationMemo)}</strong>
     <small>Ditampilkan untuk audit; tidak ditambahkan lagi ke total net karena net mengikuti pelepasan asli.</small></div>
   </div>
   {Math.abs(t.gap)>0.009&&<div className="sf-warning" role="status">
    <b>Selisih rekonsiliasi {rupiah(t.gap)}</b>
    <p>Ada komponen pada file pencairan yang belum dapat dipastikan kategorinya. Selisih tidak dipaksa masuk sebagai biaya tertentu; periksa per nomor pesanan.</p>
    <button type="button" className="sf-link-button" onClick={()=>openList('all')}>Periksa transaksi</button>
   </div>}
   {counts.shippingXtraRecoveredRows>0&&<p className="sf-notice">
    Sebanyak <b>{angka(counts.shippingXtraRecoveredRows)}</b> baris biaya Gratis Ongkir XTRA dilengkapi dari sheet Seller Fee yang cocok dengan pesanan. Baris Seller Fee tidak dihitung sebagai pencairan tambahan.
   </p>}
   <section className="sf-section">
    <div className="sf-section-head"><div><h3>Komponen Keuangan Khusus Shopee ID</h3>
      <p>Rincian disusun mengikuti kategori asli Shopee. Klik kelompok untuk melihat subbiaya.</p></div>
    </div>
    <div className="sf-groups">{groups.map(g=><Group key={g.id} group={g} onDetail={openList}/>)}</div>
   </section>
   <section className="sf-section sf-reconcile">
    <div className="sf-section-head"><div><h3>Rekonsiliasi ke Dana Diterima (Net)</h3>
      <p>Hanya baris utama yang dijumlahkan. Subkategori biaya dan kompensasi informatif tidak dihitung dua kali.</p></div>
      <span className={Math.abs(t.gap)<0.01?'sf-pill-ok':'sf-pill-warn'}>{Math.abs(t.gap)<0.01?'Sesuai':'Perlu penelusuran'}</span>
    </div>
    <div className="sf-bridge">
     {bridge.filter(item=>Math.abs(item.amount)>0.005).map(item=><div key={item.key} className="sf-bridge-line">
      <span>{item.label}</span><strong className={item.amount<0?'sf-negative':'sf-positive'}>{rupiah(item.amount)}</strong>
     </div>)}
     {Math.abs(t.gap)>0.009&&<div className="sf-bridge-line sf-bridge-diff"><span>Selisih belum terpetakan (bukan biaya terkonfirmasi)</span><strong>{rupiah(t.gap)}</strong></div>}
     <div className="sf-bridge-final"><b>Dana Diterima (Net)</b><strong>{rupiah(t.net)}</strong></div>
    </div>
   </section>
   <section id="sf-transactions" className="sf-section sf-transactions">
    <div className="sf-section-head"><div><h3>Telusuri Transaksi per Nomor Pesanan</h3>
       <p>Rincian bersumber dari file Penghasilan, dengan Seller Fee hanya sebagai sumber pengecekan biaya.</p></div>
     <button type="button" className="sf-secondary-button" onClick={()=>setDetailActive(x=>!x)}>{detailActive?'Tutup transaksi':'Buka daftar transaksi'}</button>
    </div>
    {counts.unmatchedAdjustmentsAllMonths>0&&<p className="sf-notice">
      <b>{angka(counts.unmatchedAdjustmentsAllMonths)} baris penyesuaian</b> belum memiliki tanggal pesanan yang dapat diverifikasi. Jumlah ini lintas bulan dan tidak dimasukkan ke angka bulan terpilih.
      <button type="button" className="sf-inline-button" onClick={()=>openList('unmatched')}>Lihat daftar</button>
    </p>}
    {detailActive&&<>
     <div className="sf-filters">
      <label>Jenis potongan / transaksi
       <select value={category} onChange={e=>{setCategory(e.target.value);setOffset(0)}}>
        {categoryItems.map(([key,label])=><option key={key} value={key}>{label}</option>)}
       </select>
      </label>
      <form onSubmit={e=>{e.preventDefault();setAppliedQuery(query.trim());setOffset(0)}} className="sf-search">
       <label htmlFor="sf-order-filter">Nomor pesanan</label>
       <div><input id="sf-order-filter" placeholder="Cari nomor pesanan..." value={query} onChange={e=>setQuery(e.target.value)}/>
        <button type="submit">Cari</button></div>
      </form>
     </div>
     {category==='unmatched'&&<p className="sf-warning">Daftar ini lintas bulan karena tanggal pesanan belum ditemukan. Data tidak dimasukkan ke salah satu bulan secara paksa.</p>}
     {detailError&&<p className="mf-error" role="alert">{detailError}</p>}
     {detailLoading&&<p className="sf-loading" role="status">Mengambil transaksi...</p>}
     <div className="sf-table-scroll">
      <table className="sf-table">
       <thead><tr><th>Nomor Pesanan</th><th>Tanggal Pesanan</th><th>Pencairan</th><th>Jenis</th><th>Pendapatan Bruto</th><th>Biaya Platform</th><th>Promo XTRA</th><th>Ongkir XTRA</th><th>Refund</th><th>Dana Net</th><th>Detail</th></tr></thead>
       <tbody>{rows.length===0&&!detailLoading?<tr><td colSpan={11} className="sf-empty">Tidak ada transaksi untuk filter ini.</td></tr>:rows.map(r=><Fragment key={r.id}>
        <tr key={r.id}>
         <td className="sf-order-no">{r.orderNo||'—'}</td>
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
