import { getPool } from '../../../../lib/db.js';
import { assertMenuAccess } from '../../../../lib/guards.js';
import {validOrderMonth} from '../../../../lib/finance-order-month.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const badRequest = (message) =>
  Response.json({ error: message }, { status: 400, headers: { 'Cache-Control': 'no-store' } });

export async function GET(request) {
  const auth = await assertMenuAccess(['finance_details:shopee_id']);
  if (auth.error) return auth.error;

  const { searchParams } = new URL(request.url);
  const month = searchParams.get('month');
  const kind = searchParams.get('kind') || 'summary';
  if (!validOrderMonth(month)) {
    return badRequest('Pilih bulan pesanan mulai Januari 2026.');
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

    // The view resolves adjustments by their related order number. Its date
    // is the original order date, even for a release in a later month.
    // Verification flags a subset of the validated income, never extra cash.
    const { rows } = await pool.query(
      `WITH monthly AS (
         SELECT d.*, m.order_no IS NULL AS needs_review
         FROM erp.v_shopee_id_finance_order_created_detail_v1 d
         LEFT JOIN erp.shopee_id_orders m
           ON m.order_no=d.order_no AND m.ordered_at >= $1::timestamp
           AND m.ordered_at < $1::timestamp + INTERVAL '1 month'
         WHERE d.order_created_date >= $1::date
           AND d.order_created_date < $1::date + INTERVAL '1 month'
           AND NULLIF(BTRIM(d.order_no),'') IS NOT NULL
           AND d.record_type IN ('ORDER','ADJUSTMENT')
       ), by_order AS MATERIALIZED (
         SELECT order_no, MIN(order_created_date) AS order_created_date,
                COUNT(*)::int AS entry_count, SUM(net_cash_effect) AS net_cash_effect,
                SUM(buyer_refund) AS buyer_refund,SUM(fee_admin) AS fee_admin,
                SUM(fee_service_total) AS fee_service_total,SUM(adjustment_net) AS adjustment_net,
                CASE WHEN COUNT(DISTINCT record_type)>1 THEN 'BOTH' ELSE MIN(record_type) END AS record_type,
                CASE WHEN BOOL_OR(needs_review) THEN 'Belum cocok dengan master' ELSE 'TERCOCOKKAN' END AS period_mapping_status
         FROM monthly
         WHERE CASE $2::text WHEN 'unmatched' THEN needs_review
                            WHEN 'orders' THEN record_type='ORDER'
                            ELSE record_type='ADJUSTMENT' END
         GROUP BY order_no
       )
       SELECT COUNT(*)::int AS total, COALESCE(SUM(entry_count),0)::int AS entries,
              (SELECT COALESCE(jsonb_agg(p ORDER BY p.order_created_date DESC,p.order_no DESC),'[]'::jsonb)
               FROM (SELECT * FROM by_order ORDER BY order_created_date DESC,order_no DESC
                     LIMIT $3 OFFSET $4) p) AS records
       FROM by_order`,
      [start, kind, limit, offset]
    );
    return Response.json({
      channel: 'SHOPEE_ID', periodBasis: 'ORDER_CREATED_DATE',
      month, kind, limit, offset, ...rows[0]
    }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('TROY_FINANCE_ORDER_CREATED_READ_FAILED', { code: error?.code || 'UNKNOWN' });
    return Response.json(
      { error: 'Rincian Finance belum dapat dimuat dari database.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
