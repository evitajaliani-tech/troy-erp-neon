import { shopeeOrderBreakdownSql } from '../../../../lib/shopee-id-order-breakdown.mjs';
import { getPool } from '../../../../lib/db.js';
import { assertAdmin } from '../../../../lib/guards.js';
import { normalizeShopeeXtra } from '../../../../lib/shopee-finance-hierarchy.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const send = (body, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });

const FIELD_NAMES = {
  productGross: 'productGross',
  buyerRefund: 'buyerRefund',
  voucherSeller: 'voucherSeller',
  coinSeller: 'coinSeller',
  shopeeProductDiscount: 'shopeeProductDiscount',
  platformFee: 'platformFee',
  platformAdmin: 'platformAdmin',
  platformPayment: 'platformPayment',
  platformProcessing: 'platformProcessing',
  platformTransaction: 'platformTransaction',
  serviceFee: 'serviceFee',
  servicePromoXtra: 'servicePromoXtra',
  promotionFee: 'promotionFee',
  promoAMS: 'promoAMS',
  promoCampaign: 'promoCampaign',
  promoAutomaticBalance: 'promoAutomaticBalance',
  otherFee: 'otherFee',
  insurance: 'insurance',
  fbsFee: 'fbsFee',
  serviceShippingXtra: 'serviceShippingXtra',
  shippingXtraFee: 'shippingXtraFee',
  shippingXtraServiceF: 'shippingXtraServiceF',
  shippingXtraServiceG: 'shippingXtraServiceG',
  shippingXtraServiceH: 'shippingXtraServiceH',
  shippingXtraRegularF: 'shippingXtraRegularF',
  shippingXtraRegularG: 'shippingXtraRegularG',
  shippingXtraRegularH: 'shippingXtraRegularH',
  shippingBuyer: 'shippingBuyer',
  shippingCourier: 'shippingCourier',
  shippingShopeeSubsidy: 'shippingShopeeSubsidy',
  shippingCourierDiscount: 'shippingCourierDiscount',
  returnShipping: 'returnShipping',
  returnShippingRefund: 'returnShippingRefund',
  returnToSellerFee: 'returnToSellerFee',
  incomeTax: 'incomeTax',
  compensation: 'compensation',
  buyerPaid: 'buyerPaid'
};

const n = value => Number(value || 0);
const field = key => "COALESCE((r.fields->>'" + key + "')::numeric,0)";
const xtraField = "COALESCE(NULLIF(" + field('shippingXtraFee') + ",0), (sf.fields->>'shippingXtraFee')::numeric,0)";
const sumFields = Object.entries(FIELD_NAMES).map(([alias, key]) =>
  'COALESCE(SUM(' + field(key) + '),0) AS "' + alias + '"'
).join(',\n');
const sumSql = [
  'SELECT COUNT(*)::bigint AS "paidOrders", COALESCE(SUM(r.signed_amount),0) AS "netOrders",',
  sumFields + ',',
  'COALESCE(SUM(' + xtraField + '),0) AS "shippingXtraResolved",',
  "COUNT(*) FILTER (WHERE r.fields->>'shippingXtraCategorizationStatus'='XTRA_TOTAL_VERIFIED_CATEGORY_DETAIL_PENDING')::bigint AS \"pendingXtraCategoryRows\",",
  "COUNT(*) FILTER (WHERE " + field('shippingXtraFee') + ' = 0 AND ' +
      "COALESCE((sf.fields->>'shippingXtraFee')::numeric,0) <> 0)::bigint AS \"xtraFeeRecoveredRows\"",
  'FROM erp.shopee_id_income_import_rows r',
  "JOIN erp.shopee_id_income_uploads u ON u.upload_id=r.upload_id AND u.validation_status='VALIDATED'",
  "LEFT JOIN erp.shopee_id_income_import_rows sf ON sf.upload_id=r.upload_id AND sf.order_no=r.order_no AND sf.record_type='SELLER_FEE'",
  "WHERE r.record_type='ORDER' AND r.order_created_date >= $1::date AND r.order_created_date < $2::date"
].join('\n');

const SELECT_DETAIL = [
  'SELECT d.source_row_id, d.order_no, d.record_type, d.order_created_date,',
  'd.released_date, d.file_release_period, d.net_cash_effect, d.period_mapping_status,',
  'd.source_fields, ' + xtraField + ' AS "shippingXtraResolved",',
  'COUNT(*) OVER()::bigint AS total_count',
  'FROM erp.v_shopee_id_finance_order_created_detail_v1 d',
  'JOIN erp.shopee_id_income_import_rows r ON r.row_id=d.source_row_id',
  "LEFT JOIN erp.shopee_id_income_import_rows sf ON sf.upload_id=r.upload_id AND sf.order_no=r.order_no AND sf.record_type='SELLER_FEE'"
].join('\n');

const FILTERS = {
  all: 'TRUE',
  orders: "d.record_type='ORDER'",
  adjustments: "d.record_type='ADJUSTMENT'",
  refund: '(d.buyer_refund <> 0 OR d.return_shipping <> 0 OR d.return_shipping_refund <> 0 OR d.return_to_seller_fee <> 0)',
  platform: 'd.fee_platform_total <> 0',
  service: 'd.fee_service_total <> 0',
  shipping_xtra: '(' + xtraField + ' <> 0 OR d.fee_shipping_xtra_service <> 0)',
  promotion: 'd.fee_promotion_total <> 0',
  tax: 'd.income_tax <> 0',
  other: 'd.fee_other_total <> 0',
  // Shopee order numbers begin with YYMMDD; 25* represents 2025 source orders.
  // Historical adjustments are retained in Neon but excluded from 2026+ review.
  unmatched: "d.record_type='ADJUSTMENT' AND d.order_created_date IS NULL AND (d.order_no IS NULL OR d.order_no !~ '^25(0[1-9]|1[0-2])[0-3][0-9]')"
};

function makeComponents(row) {
  const components = {};
  for (const key of Object.keys(FIELD_NAMES)) components[key] = n(row?.[key]);
  components.shippingXtraResolved = n(row?.shippingXtraResolved);
  return components;
}

function calculateBridge(components, adjustment) {
  const c = components;
  const xtra = normalizeShopeeXtra(c);
  const bridge = [
    { key: 'productGross', label: 'Pendapatan produk bruto', amount: c.productGross },
    { key: 'buyerRefund', label: 'Refund pembeli', amount: c.buyerRefund },
    { key: 'voucherSeller', label: 'Voucher ditanggung penjual', amount: c.voucherSeller },
    { key: 'coinSeller', label: 'Koin ditanggung penjual', amount: c.coinSeller },
    { key: 'shopeeProductDiscount', label: 'Diskon produk Shopee', amount: c.shopeeProductDiscount },
    { key: 'platformFee', label: 'Biaya platform', amount: c.platformFee },
    { key: 'serviceFee', label: 'Biaya layanan (Promo XTRA)', amount: c.serviceFee },
    { key: 'shippingXtraResolved', label: 'Biaya Gratis Ongkir XTRA', amount: xtra.xtraTotal },
    { key: 'promotionFee', label: 'Biaya promosi / AMS', amount: c.promotionFee },
    { key: 'otherFee', label: 'Biaya lainnya / premi', amount: xtra.otherTotal },
    { key: 'incomeTax', label: 'PPh 22', amount: c.incomeTax },
    { key: 'shippingBuyer', label: 'Ongkir dari pembeli', amount: c.shippingBuyer },
    { key: 'shippingCourier', label: 'Ongkir ke kurir', amount: c.shippingCourier },
    { key: 'shippingShopeeSubsidy', label: 'Subsidi ongkir Shopee', amount: c.shippingShopeeSubsidy },
    { key: 'shippingCourierDiscount', label: 'Diskon ongkir kurir', amount: c.shippingCourierDiscount },
    { key: 'returnShipping', label: 'Ongkir pengembalian', amount: c.returnShipping },
    { key: 'returnShippingRefund', label: 'Refund ongkir pengembalian', amount: c.returnShippingRefund },
    { key: 'returnToSellerFee', label: 'Biaya pengiriman kembali penjual', amount: c.returnToSellerFee },
    { key: 'adjustmentNet', label: 'Penyesuaian pencairan', amount: adjustment }
  ];
  return bridge;
}

function formatRow(row) {
  const f = row.source_fields || {};
  const c = {};
  for (const key of Object.keys(FIELD_NAMES)) c[key] = n(f[key]);
  c.shippingXtraResolved = n(row.shippingXtraResolved);
  const xtra = normalizeShopeeXtra(c);
  const adj = row.record_type === 'ADJUSTMENT' ? n(row.net_cash_effect) : 0;
  const calc = calculateBridge(c, adj).reduce((sum, item) => sum + item.amount, 0);
  return {
    id: String(row.source_row_id),
    orderNo: row.order_no || null,
    recordType: row.record_type,
    orderCreatedDate: row.order_created_date,
    releasedDate: row.released_date,
    fileReleasePeriod: row.file_release_period,
    mappingStatus: row.period_mapping_status,
    net: n(row.net_cash_effect),
    gross: c.productGross,
    refund: c.buyerRefund,
    platform: c.platformFee,
    service: c.serviceFee,
    shippingXtra: xtra.xtraTotal,
    shippingXtraLegacy: xtra.legacy,
    promotion: c.promotionFee,
    tax: c.incomeTax,
    other: xtra.otherTotal,
    voucher: c.voucherSeller,
    shippingNet: c.shippingBuyer + c.shippingCourier + c.shippingShopeeSubsidy + c.shippingCourierDiscount,
    adjustment: adj,
    compensation: c.compensation,
    gap: n(row.net_cash_effect) - calc,
    adjustmentType: row.record_type === 'ADJUSTMENT' ? (f.adjustmentType || null) : null,
    adjustmentReason: row.record_type === 'ADJUSTMENT' ? (f.adjustmentReason || null) : null,
    xtraSource: n(f.serviceShippingXtra) !== 0 ? 'Biaya Lainnya (format lama)' :
      (n(f.shippingXtraFee) !== 0 ? 'Penghasilan' :
      (n(row.shippingXtraResolved) !== 0 ? 'Seller Fee' : null))
  };
}

export async function GET(request) {
  const gate = await assertAdmin();
  if (gate.error) return gate.error;

  const sp = new URL(request.url).searchParams;
  const month = sp.get('month') || '';
  const kind = sp.get('kind') || 'summary';
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return send({ error: 'Bulan pesanan harus YYYY-MM.' },400);
  if (!['summary','entries','breakdown'].includes(kind)) return send({ error: 'Jenis permintaan tidak valid.' },400);
  const [yy,mm] = month.split('-').map(Number);
  if (yy < 2026 || yy > 2100) return send({ error: 'Tahun pesanan tidak valid.' },400);
  const start = month + '-01';
  const endDay = new Date(Date.UTC(yy,mm,1));
  const end = endDay.getUTCFullYear() + '-' + String(endDay.getUTCMonth()+1).padStart(2,'0') + '-01';
  const pool = getPool();

  try {
    if (kind === 'breakdown') {
      const mode = sp.get('mode');
      const status = sp.get('status') || '';
      const search = (sp.get('order') || '').trim();
      const offset = Number(sp.get('offset') || 0);
      if (!['master','completed','canceled','orders','adjustments'].includes(mode) ||
          !/^[a-z0-9-]{0,60}$/i.test(search) || status.length > 120 ||
          !Number.isInteger(offset) || offset < 0 || offset > 200000) {
        return send({error:'Filter rincian pesanan tidak valid.'},400);
      }
      const {rows} = await pool.query(shopeeOrderBreakdownSql,[start,end,mode,status,search,offset]);
      return send(rows[0]);
    }
    if (kind === 'entries') {
      const category = sp.get('category') || 'all';
      if (!Object.prototype.hasOwnProperty.call(FILTERS,category)) return send({ error: 'Kategori tidak dikenal.' },400);
      const q = (sp.get('order') || '').trim();
      if (q && !/^[a-z0-9-]{1,60}$/i.test(q)) return send({ error: 'Nomor pesanan tidak valid.' },400);
      const limit = Math.min(100,Math.max(1,Number.parseInt(sp.get('limit') || '25',10) || 25));
      const offset = Math.min(200000,Math.max(0,Number.parseInt(sp.get('offset') || '0',10) || 0));
      const where = category === 'unmatched'
        ? 'WHERE ' + FILTERS.unmatched
        : 'WHERE d.order_created_date >= $1::date AND d.order_created_date < $2::date AND ' + FILTERS[category];
      const sql = [
        SELECT_DETAIL, where, "AND ($3::text = '' OR d.order_no ILIKE $3 || '%')",
        'ORDER BY d.order_created_date DESC NULLS LAST, d.source_row_id DESC',
        'LIMIT $4 OFFSET $5'
      ].join('\n');
      const { rows } = await pool.query(sql,[start,end,q,limit,offset]);
      return send({
        channel: 'SHOPEE_ID', periodBasis: 'ORDER_CREATED_DATE', month, category,
        rows: rows.map(formatRow),
        total: rows.length ? n(rows[0].total_count) : 0, limit, offset,
        globalUnmatched: category === 'unmatched'
      });
    }

    const result = await Promise.all([
      pool.query(sumSql,[start,end]),
      pool.query(
        'SELECT * FROM erp.v_shopee_id_finance_order_created_monthly_v1 WHERE bulan_pesanan_dibuat=$1::date',[start]
      ),
      pool.query(
        "SELECT COUNT(*)::bigint AS total, COUNT(*) FILTER(WHERE LOWER(source_status)='selesai')::bigint AS completed, COUNT(*) FILTER(WHERE LOWER(source_status)='batal')::bigint AS canceled FROM erp.shopee_id_orders WHERE ordered_at >= $1::timestamp AND ordered_at < $2::timestamp",
        [start,end]
      ),
      pool.query(
        "SELECT COUNT(*)::bigint AS total FROM erp.v_shopee_id_finance_order_created_detail_v1 WHERE record_type='ADJUSTMENT' AND order_created_date IS NULL AND (order_no IS NULL OR order_no !~ '^25(0[1-9]|1[0-2])[0-3][0-9]')"
      ),
      // Count affected orders, not adjustment rows. Multiple financial
      // adjustments on one Shopee order count as one affected order.
      pool.query(
        "SELECT COUNT(DISTINCT NULLIF(BTRIM(order_no),''))::bigint AS total FROM erp.v_shopee_id_finance_order_created_detail_v1 WHERE record_type='ADJUSTMENT' AND order_created_date >= $1::date AND order_created_date < $2::date",
        [start,end]
      )
    ]);
    const [orderData, monthlyData, masterData, unmatchedData, adjustedOrdersData] = result.map(r => r.rows[0] || {});
    const c = makeComponents(orderData);
    const adjustmentNet = n(monthlyData.penyesuaian_neto);
    const rows = calculateBridge(c,adjustmentNet);
    const net = n(orderData.netOrders) + adjustmentNet;
    const calculated = rows.reduce((sum,line)=>sum+line.amount,0);
    const gap = Math.round((net - calculated) * 100) / 100;
    const normalizedXtra = normalizeShopeeXtra(c);
    const feeTotal =
      c.platformFee + c.serviceFee + normalizedXtra.xtraTotal + c.promotionFee + normalizedXtra.otherTotal + c.incomeTax;

    return send({
      channel: 'SHOPEE_ID',
      periodBasis: 'ORDER_CREATED_DATE',
      reportingStartDate: '2026-01-01',
      month,
      counts: {
        masterOrders: n(masterData.total), masterCompleted: n(masterData.completed),
        masterCanceled: n(masterData.canceled),
        paidOrders: n(orderData.paidOrders),
        adjustmentEntries: n(monthlyData.jumlah_penyesuaian),
        adjustmentOrders: n(adjustedOrdersData.total),
        unmatchedAdjustmentsAllMonths: n(unmatchedData.total),
        shippingXtraRecoveredRows: n(orderData.xtraFeeRecoveredRows),
        pendingXtraCategoryRows: n(orderData.pendingXtraCategoryRows)
      },
      totals: {
        gross: c.productGross, refund: c.buyerRefund,
        adjustment: adjustmentNet, net, feeTotal,
        compensationMemo: c.compensation,
        calculated, gap,
        adjustmentPositive: n(monthlyData.penyesuaian_positif),
        adjustmentNegative: n(monthlyData.penyesuaian_negatif),
        legacyShippingXtraReclassified: normalizedXtra.legacy
      },
      components: c,
      bridge: rows,
      reconciliation: {
        balanced: Math.abs(gap) < 0.01,
        unknownDifference: gap,
        detail: Math.abs(gap)<0.01 ? 'Seluruh komponen terpetakan.' :
          'Ada selisih pada data penghasilan yang belum dapat ditetapkan jenis potongannya. Jangan menganggap selisih sebagai biaya terverifikasi.'
      },
      meta: {
        source: 'Shopee ID Income (ORDER + ADJUSTMENT); Seller Fee untuk rincian XTRA saja',
        compensationCountedSeparately: false,
        settlementMonthUsedForGrouping: false,
        shippingXtraPresentation: 'LEGACY_OTHER_FEE_RECLASSIFIED_NO_DOUBLE_COUNT'
      }
    });
  } catch (error) {
    console.error('SHOPEE_ID_FINANCE_DETAIL_FAILED',{code:error?.code || 'UNKNOWN'});
    return send({ error: 'Rincian Shopee ID belum dapat dimuat. Periksa koneksi atau data sumber.' },503);
  }
}

