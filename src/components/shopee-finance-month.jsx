'use client';

import { useEffect, useState } from 'react';


const rupiah = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });
const money = (v) => rupiah.format(Number(v || 0));
const initialMonth = () => {
 const parts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit'}).formatToParts(new Date());
 return parts.find(p=>p.type==='year').value+'-'+parts.find(p=>p.type==='month').value;
};

const fields = [
  ['pendapatan_produk_bruto', 'Pendapatan Bruto'],
  ['refund_pembeli', 'Refund / Pengembalian'],
  ['penyesuaian_positif', 'Penyesuaian (+)'],
  ['penyesuaian_negatif', 'Penyesuaian (-)'],
  ['biaya_platform_total', 'Biaya Platform (Total)'],
  ['biaya_admin', '  Administrasi'],
  ['biaya_pembayaran', '  Pembayaran'],
  ['biaya_proses_pesanan', '  Proses Pesanan'],
  ['biaya_transaksi_platform', '  Transaksi'],
  ['biaya_layanan_total', 'Biaya Layanan (Total)'],
  ['biaya_layanan_promo_xtra', '  Promo XTRA'],
  ['biaya_layanan_ongkir_xtra', '  Ongkir XTRA'],
  ['biaya_lain_total', 'Biaya Lain'],
  ['kompensasi', 'Kompensasi'],
  ['dana_diterima_neto', 'Dana Diterima (Net)'],
];

const primary = new Set(['pendapatan_produk_bruto', 'refund_pembeli', 'penyesuaian_positif', 'penyesuaian_negatif', 'biaya_platform_total', 'biaya_layanan_total', 'biaya_lain_total', 'kompensasi', 'dana_diterima_neto']);


export default function ShopeeFinanceMonth({onSelect}) {
  const [month, setMonth] = useState(initialMonth);
  const [kind, setKind] = useState('orders');
  const [summary, setSummary] = useState(null);
  const [rows, setRows] = useState([]);
  const [offset, setOffset] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if(!month){setRows([]);setSummary(null);setBusy(false);return;}
    let active = true;
    const controller = new AbortController();
    const load = async () => {
      setBusy(true);
      setError('');
      try {
        const [overview, details] = await Promise.all([
          fetch('/api/finance/order-created?month=' + encodeURIComponent(month), { cache: 'no-store', signal: controller.signal }),
          fetch('/api/finance/order-created?month=' + encodeURIComponent(month) + '&kind=' + kind + '&limit=25&offset=' + offset, { cache: 'no-store', signal: controller.signal })
        ]);
        const [o, d] = await Promise.all([overview.json(), details.json()]);
        if (!overview.ok || !details.ok) throw new Error(o.error || d.error || 'Data tidak dapat dimuat.');
        if (!active) return;
        setSummary(o.summary);
        setRows(d.records || []);
      } catch (e) {
        if (!active || e.name === 'AbortError') return;
        setError(e.message || 'Terjadi kesalahan saat membaca database.');
        setSummary(null);
        setRows([]);
      } finally {
        if (active) setBusy(false);
      }
    };
    load();
    return () => { active = false; controller.abort(); };
  }, [month, kind, offset]);

  const changeKind = (v) => { setKind(v); setOffset(0); };
  const changeMonth = (v) => { setMonth(v); setOffset(0); };

  return <section className="ttc-section ttc-month">
   <div className="ttc-section-title">
    <h2>Telusuri pesanan per bulan</h2>
    <label>Bulan pesanan dibuat <input type="month" min="2026-01" value={month} onChange={e=>changeMonth(e.target.value)}/></label>
   </div>
   {summary&&!busy&&<details className="ttc-event">
    <summary className="ttc-event-head"><span className="ttc-expand-icon" aria-hidden="true">▸</span>
     <span className="ttc-event-name"><strong>Komponen pendapatan dan biaya bulan ini</strong></span>
     <strong className="ttc-event-net">{money(summary.dana_diterima_neto)}</strong>
    </summary>
    <div className="ttc-event-body">{fields.map(([key,label])=><div className={'ttc-line'+(primary.has(key)?' ttc-heading':' ttc-subline')} key={key}>
     <span>{label.trim()}</span><strong>{money(summary[key])}</strong>
    </div>)}</div>
   </details>}
   <nav className="ttc-tabs" aria-label="Jenis transaksi">
    {[['orders','Pesanan & Pencairan'],['adjustments','Penyesuaian'],['unmatched','Perlu Verifikasi']].map(([id,label])=>
     <button key={id} type="button" aria-pressed={kind===id} onClick={()=>changeKind(id)}>{label}</button>)}
   </nav>
   {kind==='unmatched'&&<p className="ttc-muted">Semua periode · Tanggal pesanan belum terverifikasi.</p>}
   {busy&&<p role="status">Memuat data...</p>}
   {error&&<p className="ttc-error" role="alert">{error}</p>}
   {!busy&&!error&&(!rows.length?<p className="ttc-muted">{month?'Tidak ada transaksi pada tampilan ini.':'Pilih bulan pesanan.'}</p>:<>
    <div className="ttc-month-scroll"><table>
     <thead><tr>{['No. Pesanan','Tanggal Pesanan','Tipe','Dana Neto','Refund','Admin','Layanan','Penyesuaian','Status'].map(k=><th key={k} scope="col">{k}</th>)}</tr></thead>
     <tbody>{rows.map(r=><tr key={r.source_row_id}>
      <td>{r.order_no?<button className="ttc-order-link" type="button" onClick={()=>onSelect(r.order_no)}>{r.order_no}</button>:'—'}</td>
      <td>{r.order_created_date?String(r.order_created_date).slice(0,10).split('-').reverse().join('/'):'Belum cocok'}</td>
      <td>{r.record_type==='ADJUSTMENT'?'Penyesuaian':'Pencairan'}</td>
      {[r.net_cash_effect,r.buyer_refund,r.fee_admin,r.fee_service_total,r.adjustment_net].map((n,i)=>
       <td key={i} className={Number(n)<0?'ttc-neg':''}>{n==null?'—':money(n)}</td>)}
      <td>{r.period_mapping_status}</td>
     </tr>)}</tbody>
    </table></div>
   </>)}
   <div className="ttc-pager">
    <button type="button" disabled={busy||!offset} onClick={()=>setOffset(n=>Math.max(0,n-25))}>Sebelumnya</button>
    <span>{rows.length?offset+1:0}–{offset+rows.length}</span>
    <button type="button" disabled={busy||rows.length<25} onClick={()=>setOffset(n=>n+25)}>Berikutnya</button>
   </div>
  </section>;
}
