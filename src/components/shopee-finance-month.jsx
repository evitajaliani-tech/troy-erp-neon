'use client';

import { useEffect, useState } from 'react';
import {money,OrderCounts,MonthHeading,MonthSummary,MonthTabs,MonthPager} from './finance-month-controls.jsx';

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


export default function ShopeeFinanceMonth({onSelect,onFilter,period}) {
  const {month,kind,offset,valid}=period;
  const [summary, setSummary] = useState(null);
  const [details, setDetails] = useState(null);
  const rows=details?.records||[];
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if(!valid){setDetails(null);setSummary(null);setBusy(false);setError('');return;}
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
        setDetails(d);
      } catch (e) {
        if (!active || e.name === 'AbortError') return;
        setError(e.message || 'Terjadi kesalahan saat membaca database.');
        setSummary(null);
        setDetails(null);
      } finally {
        if (active) setBusy(false);
      }
    };
    load();
    return () => { active = false; controller.abort(); };
  }, [month, kind, offset, valid]);

  return <section className="ttc-section ttc-month">
   <MonthHeading month={month} onChange={value=>onFilter({month:value,offset:0})}/>
   {summary&&!busy&&<MonthSummary net={summary.dana_diterima_neto}>
    {fields.map(([key,label])=><div className={'ttc-line'+(primary.has(key)?' ttc-heading':' ttc-subline')} key={key}>
     <span>{label.trim()}</span><strong>{money(summary[key])}</strong>
    </div>)}
   </MonthSummary>}
   <MonthTabs kind={kind} onChange={value=>onFilter({kind:value,offset:0})}/>
   {kind==='unmatched'&&<p className="ttc-muted">Hanya pesanan yang dibuat pada bulan terpilih dan belum cocok dengan master. Nominalnya sudah masuk penghasilan bulan ini.</p>}
   {busy&&<p role="status">Memuat data...</p>}
   {error&&<p className="ttc-error" role="alert">{error}</p>}
   {!busy&&!error&&(!rows.length?<p className="ttc-muted">{!valid?'Pilih bulan pesanan mulai Januari 2026.':kind==='unmatched'?'Tidak ada pesanan yang perlu diverifikasi pada bulan ini.':'Tidak ada transaksi pada tampilan ini.'}</p>:<>
    <OrderCounts orders={details.total} entries={details.entries}/>
    <div className="ttc-month-scroll"><table aria-label="Transaksi Income Shopee ID">
     <thead><tr>{['No. Pesanan','Tanggal Pesanan','Tipe','Baris','Dana Neto','Refund','Admin','Layanan','Penyesuaian','Status'].map(k=><th key={k} scope="col">{k}</th>)}</tr></thead>
     <tbody>{rows.map(r=><tr key={r.order_no}>
      <td>{r.order_no?<button className="ttc-order-link" type="button" onClick={()=>onSelect(r.order_no)}>{r.order_no}</button>:'—'}</td>
      <td>{r.order_created_date?String(r.order_created_date).slice(0,10).split('-').reverse().join('/'):'Belum cocok'}</td>
      <td>{r.record_type==='BOTH'?'Pencairan & Penyesuaian':r.record_type==='ADJUSTMENT'?'Penyesuaian':'Pencairan'}</td>
      <td className="ttc-count">{r.entry_count}</td>
      {[r.net_cash_effect,r.buyer_refund,r.fee_admin,r.fee_service_total,r.adjustment_net].map((n,i)=>
       <td key={i} className={Number(n)<0?'ttc-neg':''}>{n==null?'—':money(n)}</td>)}
      <td>{r.period_mapping_status}</td>
     </tr>)}</tbody>
    </table></div>
   </>)}
   <MonthPager busy={busy} offset={offset} count={rows.length} total={details?.total||0} onChange={value=>onFilter({offset:value})}/>
  </section>;
}
