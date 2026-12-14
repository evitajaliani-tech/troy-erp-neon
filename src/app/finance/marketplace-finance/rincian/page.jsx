'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

const rupiah = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });
const money = (v) => rupiah.format(Number(v || 0));
const initialMonth = () => new Date().toISOString().slice(0, 7);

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
const number = (v) => Number(v || 0);

export default function FinanceOrderCreatedDetail() {
  const [month, setMonth] = useState(initialMonth);
  const [kind, setKind] = useState('orders');
  const [summary, setSummary] = useState(null);
  const [rows, setRows] = useState([]);
  const [offset, setOffset] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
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

  return (
    <main style={{ padding: '24px', maxWidth: 1320, margin: 'auto', fontFamily: 'system-ui, sans-serif' }}>
      <p style={{ fontSize: 13 }}><Link href="/finance/marketplace-finance">Marketplace Finance</Link> / Rincian berdasarkan tanggal pesanan</p>
      <h1>Rincian Keuangan Marketplace</h1>
      <p style={{ color: '#64748b' }}>Shopee Indonesia · Periode berdasarkan <strong>Tanggal Pesanan Dibuat</strong>, bukan tanggal pencairan.</p>
      <label htmlFor="financeMonth">Bulan Pesanan Dibuat </label>
      <input id="financeMonth" type="month" value={month} onChange={e => changeMonth(e.target.value)} style={{ padding: 8, margin: '0 8px 16px' }} />
      {busy && <p role="status">Memuat data...</p>}
      {error && <p role="alert" style={{ color: '#b91c1c' }}>{error}</p>}
      {summary && <section aria-label="Rincian nominal" style={{ border: '1px solid #cbd5e1', borderRadius: 12, padding: 16, marginBottom: 24 }}>
        <h2>Komponen Pendapatan dan Biaya</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(200px, 1fr) minmax(130px, 200px)', gap: 8 }}>
          {fields.map(([key, title]) => (
            <div key={key} style={{ display: 'contents', fontWeight: primary.has(key) ? 700 : 400 }}>
              <div style={{ padding: '6px 0 6px ' + (title.startsWith('  ') ? 18 : 0) + 'px', borderBottom: '1px solid #e2e8f0' }}>{title.trimStart()}</div>
              <div style={{ padding: '6px 0', textAlign: 'right', borderBottom: '1px solid #e2e8f0', fontVariantNumeric: 'tabular-nums' }}>{money(summary[key])}</div>
            </div>
          ))}
        </div>
        <p style={{ color: '#64748b', fontSize: 13 }}>Baris subkategori merupakan rincian dari total kategori di atasnya. Jangan menjumlahkan total dan subkategori sekaligus.</p>
      </section>}
      {!busy && !summary && !error && <p>Belum ada pencairan yang dicocokkan untuk bulan ini. Pesanan belum cair harus diperiksa melalui master pesanan.</p>}
      <section>
        <h2>Penelusuran Transaksi</h2>
        <nav aria-label="Jenis transaksi" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {[
            ['orders', 'Pesanan & Pencairan'],
            ['adjustments', 'Penyesuaian'],
            ['unmatched', 'Perlu Verifikasi']
          ].map(([id, label]) =>
            <button key={id} type="button" aria-pressed={kind === id} onClick={() => changeKind(id)}
              style={{ cursor: 'pointer', borderRadius: 8, padding: 10, border: '1px solid #94a3b8', background: kind === id ? '#0f172a' : 'transparent', color: kind === id ? 'white' : 'inherit' }}>{label}</button>
          )}
        </nav>
        {kind === 'unmatched' && <p style={{ color: '#92400e' }}>Data yang belum dapat dicocokkan dengan tanggal pesanan ditampilkan secara terpisah, tanpa dipaksakan masuk bulan pencairan.</p>}
        <div style={{ overflowX: 'auto', marginTop: 14 }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead><tr>{['No. Pesanan', 'Tanggal Pesanan', 'Tipe', 'Dana Net', 'Refund', 'Admin', 'Layanan', 'Penyesuaian', 'Status'].map(k => <th key={k} style={{ padding: 9, textAlign: 'left', borderBottom: '2px solid #cbd5e1', whiteSpace: 'nowrap' }}>{k}</th>)}</tr></thead>
            <tbody>{rows.map(r => <tr key={r.source_row_id}>
              <td style={{ padding: 9, borderBottom: '1px solid #e2e8f0' }}>{r.order_no || '—'}</td>
              <td style={{ padding: 9, borderBottom: '1px solid #e2e8f0' }}>{r.order_created_date ? String(r.order_created_date).slice(0, 10) : 'Belum cocok'}</td>
              <td style={{ padding: 9, borderBottom: '1px solid #e2e8f0' }}>{r.record_type}</td>
              {[r.net_cash_effect,r.buyer_refund,r.fee_admin,r.fee_service_total,r.adjustment_net].map((v,i) => <td key={i} style={{ padding: 9, borderBottom: '1px solid #e2e8f0', whiteSpace: 'nowrap' }}>{money(v)}</td>)}
              <td style={{ padding: 9, borderBottom: '1px solid #e2e8f0' }}>{r.period_mapping_status}</td>
            </tr>)}</tbody>
          </table>
          {!busy && !rows.length && <p>Tidak ada transaksi pada tampilan ini.</p>}
        </div>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginTop: 12 }}>
          <button type="button" disabled={busy || offset === 0} onClick={() => setOffset(Math.max(0, offset - 25))}>Sebelumnya</button>
          <span>{rows.length ? offset + 1 : 0}–{offset + rows.length}</span>
          <button type="button" disabled={busy || rows.length < 25} onClick={() => setOffset(offset + 25)}>Berikutnya</button>
        </div>
      </section>
    </main>
  );
}
