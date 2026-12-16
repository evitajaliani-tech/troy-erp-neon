// The reporting view applies a 2026 cutoff before it checks the order match.
// For later years, apply the same match rule in both the list and the order lookup.
export const TT_INCOME_PERIOD_SQL=`(
 SELECT i.*,
        CASE WHEN i.period_reporting_status <> 'EXCLUDE_AFTER_2026' THEN i.period_reporting_status
             WHEN i.match_status IN ('MATCHED_MASTER','VERIFIED_EXTERNAL')
               THEN 'ELIGIBLE_' || EXTRACT(YEAR FROM i.original_order_date)::int
             ELSE 'PENDING_MASTER_SYNC'
        END AS order_period_status
 FROM erp.v_tt_tp_income_order_period_classification i
 WHERE i.resolved_channel IN ('TIKTOK_ID','TOKOPEDIA')
   AND NULLIF(BTRIM(i.order_no),'') IS NOT NULL
   AND i.original_order_date >= DATE '2026-01-01'
   AND i.period_reporting_status IN ('ELIGIBLE_2026','EXCLUDE_AFTER_2026','PENDING_MASTER_SYNC','NEEDS_REVIEW')
)`;
