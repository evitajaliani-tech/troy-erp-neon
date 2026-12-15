'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import TikTokFinanceComponentTree from './tt-tp-finance-component-tree.jsx';
const format=n=>Number(n||0).toLocaleString('id-ID');
const rupiah=n=>(Number(n||0)<0?'-':'')+'Rp'+Math.abs(Number(n||0)).toLocaleString('id-ID',{maximumFractionDigits:2});
const labelChannel=c=>c==='TOKOPEDIA'?'Tokopedia':c==='TIKTOK_ID'?'TikTok':'TikTok & Tokopedia';
export default function TikTokTokopediaFinanceOverview({year,month,channel,refresh}){
 const [data,setData]=useState(null),[error,setError]=useState(''),[loading,setLoading]=useState(true),[offset,setOffset]=useState(0);
 useEffect(()=>setOffset(0),[year,month,channel]);
 useEffect(()=>{
  const controller=new AbortController();
  setLoading(true);setError('');
  const params=new URLSearchParams({year:String(year),month:String(month),channel,offset:String(offset)});
  fetch('/api/finance/tt-tp-income-overview?'+params.toString(),{cache:'no-store',signal:controller.signal})
   .then(async r=>{const x=await r.json();if(!r.ok)throw Error(x.error||'Data Income gagal dimuat.');return x;})
   .then(setData).catch(e=>{if(e.name!=='AbortError'){setError(e.message);setData(null);}})
   .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
  return ()=>controller.abort();
 },[year,month,channel,refresh,offset]);
 const totals=data?.totals||{};
 const pending=data?.pending||{};
 const rows=data?.orders||[];
 const balance=Number(totals.gross||0)+Number(totals.fees||0)+Number(totals.adjustments||0)-Number(totals.net||0);
 return <div className="tt-overview">
  <div className="mf-facts">
   <div><span>Dasar pelaporan</span><strong>Bulan Pesanan Dibuat</strong></div>
   <div><span>Channel</span><strong>{labelChannel(channel)}</strong></div>
   <div><span>Pesanan dengan Income cocok</span><strong>{loading?'…':format(totals.order_count)}</strong></div>
   <div><span>Baris transaksi Income cocok</span><strong>{loading?'…':format(totals.transaction_count)}</strong></div>
  </div>
  <div className="mf-section-title"><div><h2>Ringkasan Keuangan TikTok–Tokopedia</h2>
   <p>Sumber: Income Neon yang sudah cocok dengan Master Pesanan. Setiap transaksi koreksi dihitung satu kali.</p></div></div>
  {error&&<div role="alert" className="mf-error">{error}</div>}
  <div className="mf-metrics">
   {[
    ['Total Pendapatan',totals.gross,'Komponen Total Pendapatan pada Income'],
    ['Total Biaya (neto)',totals.fees,'Sudah termasuk komisi serta koreksi biaya'],
    ['Penyesuaian (+/-)',totals.adjustments,'Penyesuaian terkait pesanan'],
    ['Dana Diterima (net)',totals.net,'Jumlah Penyelesaian Pembayaran']
   ].map(([label,value,sub])=><article className="mf-metric" key={label}><span>{label}</span>
    <strong>{loading?'…':rupiah(value)}</strong><small>{sub}</small></article>)}
  </div>
  <section className="mf-panel" style={{marginBottom:20}}>
   <div className="mf-panel-top"><h2>Komponen Keuangan TikTok–Tokopedia</h2>
    <p>Rincian dari Income Seller Center, termasuk subkomponen diskon, ongkir, komisi, program layanan, dan pajak. Klik kategori untuk membuka detail.</p></div>
   <div style={{padding:'0 20px 18px'}}>
    {loading?<p className="ttc-muted">Memuat komponen keuangan...</p>
    :data?.componentTree?<TikTokFinanceComponentTree tree={data.componentTree}/>
    :<p className="ttc-muted">Komponen keuangan belum tersedia pada periode ini.</p>}
   </div>
  </section>
  <section className="mf-panel" style={{marginBottom:20}}>
   <div className="mf-panel-top"><h2>Rincian Koreksi & Rekonsiliasi</h2>
    <p>Total seluruh transaksi tetap sesuai sumber Income. Koreksi afiliasi dapat menaikkan atau menurunkan biaya.</p></div>
   <div className="mf-facts" style={{padding:'0 20px',marginBottom:18}}>
    <div><span>Baris kumpulan koreksi</span><strong>{loading?'…':format(totals.correction_count)}</strong></div>
    <div><span>Total koreksi (dana net)</span><strong>{loading?'…':rupiah(totals.correction_net)}</strong></div>
    <div><span>Refund pembeli (informasi)</span><strong>{loading?'…':rupiah(totals.refund_info)}</strong></div>
    <div><span>Selisih rekonsiliasi</span><strong>{loading?'…':rupiah(balance)}</strong></div>
   </div>
   <div className="mf-panel-foot">Refund pembeli sudah tercakup dalam Pendapatan/Biaya sumber Income dan tidak dikurangkan lagi. Koreksi biaya tetap tersimpan per baris, termasuk pada bulan pencairan berbeda. Data ini adalah pratinjau keuangan, belum diposting ke Laba Rugi atau Buku Besar.</div>
  </section>
  <section className="mf-panel" style={{marginBottom:20}}>
   <div className="mf-panel-top"><div><h2>Sinkronisasi Master Pesanan</h2>
    <p>Data Income yang tanggal pesanannya sudah 2026 tetapi belum cocok ke master.</p></div></div>
   <div style={{padding:'0 20px 20px'}}><b>{loading?'…':format(pending.rows)} baris menunggu sinkronisasi</b>
    <p style={{fontSize:12,color:'#77899b',marginTop:8}}>Dana bersih tertahan dari ringkasan: {loading?'…':rupiah(pending.net)}. Transaksi tidak dihapus dan dapat masuk setelah Master Pesanan diperbarui.</p></div>
  </section>
  <section className="mf-panel">
   <div className="mf-panel-top"><div><h2>Daftar Pesanan & Kumpulan Koreksi</h2>
    <p>Klik nomor pesanan untuk membuka transaksi utama, kumpulan koreksi, dan detail komponen biaya.</p></div></div>
   <div className="mf-table-wrap"><table className="mf-table">
    <thead><tr><th>Nomor Pesanan</th><th>Channel</th><th>Tanggal Pesanan</th><th>Transaksi</th><th>Koreksi</th><th>Total Koreksi</th><th>Dana Diterima</th></tr></thead>
    <tbody>
     {loading?<tr><td colSpan="7" className="mf-center">Memuat rincian dari Neon...</td></tr>
      :error?<tr><td colSpan="7" className="mf-center">Rincian gagal dimuat.</td></tr>
      :rows.length===0?<tr><td colSpan="7" className="mf-center">Belum ada Income yang cocok untuk periode ini.</td></tr>
      :rows.map(item=><tr key={item.channel_code+':'+item.order_no}>
       <td><Link href={'/finance/marketplace-finance/tiktok-tokopedia?orderNo='+encodeURIComponent(item.order_no)+'&channel='+encodeURIComponent(item.channel_code)} style={{fontWeight:800,color:'#275c94',textDecoration:'underline'}}>{item.order_no}</Link></td>
       <td>{labelChannel(item.channel_code)}</td>
       <td>{String(item.order_created_date||'').slice(0,10)}</td>
       <td>{format(item.transaction_count)}</td><td>{format(item.correction_count)}</td>
       <td>{rupiah(item.correction_net)}</td><td><b>{rupiah(item.net)}</b></td>
      </tr>)}
    </tbody>
   </table></div>
   <div className="mf-panel-foot" style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12}}>
    <button type="button" onClick={()=>setOffset(Math.max(0,offset-25))} disabled={loading||offset===0}>Sebelumnya</button>
    <span>{rows.length?offset+1:0}–{offset+rows.length} dari {format(totals.order_count)} pesanan</span>
    <button type="button" onClick={()=>setOffset(offset+25)} disabled={loading||offset+25>=Number(totals.order_count||0)}>Berikutnya</button>
   </div>
  </section>
  <p style={{fontSize:11,color:'#8695a9',marginTop:13}}>Hanya data periode ELIGIBLE_2026 yang masuk ringkasan. Pesanan dibuat pada 2025 dan transaksi non-pesanan tidak digabungkan ke pendapatan bulan pesanan 2026.</p>
 </div>;
}
