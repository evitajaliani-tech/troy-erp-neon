// Match the overview's order-created month. Seller Fee never becomes a payout.
export const shopeeOrderBreakdownSql = `
WITH events AS (
 SELECT r.order_no,r.order_created_date AS day,'ORDER' AS kind,r.signed_amount AS net,
        NULL::text AS reason
 FROM erp.shopee_id_income_import_rows r
 JOIN erp.shopee_id_income_uploads u ON u.upload_id=r.upload_id AND u.validation_status='VALIDATED'
 WHERE r.record_type='ORDER' AND r.order_created_date >= $1::date AND r.order_created_date < $2::date
   AND $3::text <> 'adjustments'
 UNION ALL
 SELECT NULLIF(BTRIM(d.order_no),''),d.order_created_date,'ADJUSTMENT',d.net_cash_effect,
        COALESCE(NULLIF(d.source_fields->>'adjustmentType',''),d.source_fields->>'adjustmentReason')
 FROM erp.v_shopee_id_finance_order_created_detail_v1 d
 WHERE d.record_type='ADJUSTMENT' AND d.order_created_date >= $1::date AND d.order_created_date < $2::date
   AND $3::text <> 'orders' AND NULLIF(BTRIM(d.order_no),'') IS NOT NULL
), income AS (
 SELECT order_no,MIN(day) AS day,COUNT(*)::int AS entries,
        COUNT(*) FILTER (WHERE kind='ADJUSTMENT')::int AS adjustments,
        STRING_AGG(DISTINCT reason,', ' ORDER BY reason) AS reason,SUM(net) AS net
 FROM events GROUP BY order_no
), base AS MATERIALIZED (
 SELECT COALESCE(m.order_no,i.order_no) AS order_no,
        CASE WHEN $3 IN ('orders','adjustments') THEN i.day ELSE m.ordered_at::date END AS day,
        -- Group return deadlines before counting, filtering and paging the orders.
        CASE WHEN BTRIM(m.source_status) ~* '^pesanan diterima([[:space:]]*,|$)'
             THEN 'Pesanan diterima'
             ELSE COALESCE(NULLIF(m.source_status,''),'Belum cocok Master') END AS status,
        m.cancellation_reason,m.cancellation_return_status,
        COALESCE(i.entries,0) AS entries,COALESCE(i.adjustments,0) AS adjustments,i.reason,i.net
 FROM (SELECT * FROM erp.shopee_id_orders WHERE $3 IN ('orders','adjustments')
       OR (ordered_at >= $1::timestamp AND ordered_at < $2::timestamp)) m
 FULL JOIN income i USING(order_no)
 WHERE CASE WHEN $3 IN ('orders','adjustments') THEN i.entries IS NOT NULL
            WHEN $3='completed' THEN LOWER(m.source_status)='selesai'
            WHEN $3='canceled' THEN LOWER(m.source_status)='batal'
            ELSE m.order_no IS NOT NULL END
), filtered AS MATERIALIZED (
 SELECT * FROM base WHERE ($4::text='' OR status=$4) AND ($5::text='' OR order_no ILIKE $5||'%')
)
SELECT (SELECT COUNT(*)::int FROM filtered) AS total,
 (SELECT COALESCE(jsonb_agg(s),'[]') FROM (
  SELECT status,COUNT(*)::int AS orders,SUM(entries)::int AS entries,SUM(net) AS net
  FROM base GROUP BY status ORDER BY orders DESC,status) s) AS statuses,
 (SELECT COALESCE(jsonb_agg(t),'[]') FROM (
  SELECT * FROM filtered ORDER BY day DESC,order_no DESC LIMIT 25 OFFSET $6) t) AS orders`;
