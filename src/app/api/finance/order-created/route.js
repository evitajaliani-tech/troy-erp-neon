import { getPool } from '../../../../lib/db.js';
import { assertAdmin } from '../../../../lib/guards.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const badRequest = (message) =>
  Response.json({ error: message }, { status: 400, headers: { 'Cache-Control': 'no-store' } });

export async function GET(request) {
  const auth = await assertAdmin();
  if (auth.error) return auth.error;

  const { searchParams } = new URL(request.url);
  const month = searchParams.get('month');
  const kind = searchParams.get('kind') || 'summary';
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month || '')) {
    return badRequest('Parameter month wajib YYYY-MM.');
  }
  if (!['summary', 'orders', 'adjustments', 'unmatched'].includes(kind)) {
    return badRequest('Parameter kind tidak dikenal.');
  }

  const limit = Math.min(100, Math.max(1, Number.parseInt(searchParams.get('limit') || '25', 10) || 25));
  const offset = Math.min(100000, Math.max(0, Number.parseInt(searchParams.get('offset') || '0', 10) || 0));
  const start = month + '-01';
  const pool = getPool();

  try {
    if (kind === 'summary') {
      const { rows } = await pool.query(
        `SELECT * FROM erp.v_shopee_id_finance_order_created_monthly_v1
         WHERE bulan_pesanan_dibuat = $1::date AND channel_code = 'SHOPEE_ID'`,
        [start]
      );
      return Response.json({
        channel: 'SHOPEE_ID',
        periodBasis: 'ORDER_CREATED_DATE',
        month,
        summary: rows[0] || null
      }, { headers: { 'Cache-Control': 'private, no-store' } });
    }

    if (kind === 'unmatched') {
      const { rows } = await pool.query(
        `SELECT source_row_id, order_no, record_type, net_cash_effect,
                period_mapping_status
         FROM erp.v_shopee_id_finance_order_created_detail_v1
         WHERE order_created_date IS NULL
           AND period_mapping_status = 'PERLU_VERIFIKASI_TANGGAL_PESANAN'
         ORDER BY source_row_id
         LIMIT $1 OFFSET $2`,
        [limit, offset]
      );
      return Response.json({
        channel: 'SHOPEE_ID',
        periodBasis: 'ORDER_CREATED_DATE',
        records: rows,
        notice: 'Baris tanpa tanggal pesanan tidak boleh dimasukkan ke bulan pencairan.'
      }, { headers: { 'Cache-Control': 'private, no-store' } });
    }

    const recordType = kind === 'orders' ? 'ORDER' : 'ADJUSTMENT';
    const { rows } = await pool.query(
      `SELECT source_row_id, order_no, record_type, order_created_date,
              file_release_period, net_cash_effect, gross_product, buyer_refund,
              adjustment_net, fee_admin, fee_payment, fee_processing,
              fee_platform_total, fee_service_total, period_mapping_status
       FROM erp.v_shopee_id_finance_order_created_detail_v1
       WHERE order_created_date >= $1::date
         AND order_created_date < ($1::date + INTERVAL '1 month')
         AND record_type = $2
       ORDER BY order_created_date DESC, source_row_id DESC
       LIMIT $3 OFFSET $4`,
      [start, recordType, limit, offset]
    );
    return Response.json({
      channel: 'SHOPEE_ID',
      periodBasis: 'ORDER_CREATED_DATE',
      month,
      kind,
      limit,
      offset,
      records: rows
    }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('TROY_FINANCE_ORDER_CREATED_READ_FAILED', { code: error?.code || 'UNKNOWN' });
    return Response.json(
      { error: 'Rincian Finance belum dapat dimuat dari database.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
