import {FIRST_ORDER_YEAR, LAST_ORDER_YEAR} from './finance-order-month.mjs';

// Keep all dashboard queries on the same original-order month, even at year end.
export function incomePeriod(year,month){
 if(!Number.isInteger(year)||year<FIRST_ORDER_YEAR||year>LAST_ORDER_YEAR||
    !Number.isInteger(month)||month<1||month>12)return null;
 const first=(y,m)=>y+'-'+String(m).padStart(2,'0')+'-01';
 return {start:first(year,month),end:month===12?first(year+1,1):first(year,month+1)};
}

// The view applies its original 2026 cutoff before checking the order match.
// Resolve later years once, for both Marketplace Finance and Rincian Keuangan.
// A missing match must never add money to any summary or drill-down.
export const TT_INCOME_PERIOD_SQL=`(
 SELECT scoped.*,
        CASE WHEN is_eligible THEN 'ELIGIBLE_' || EXTRACT(YEAR FROM original_order_date)::int
             WHEN period_reporting_status='NEEDS_REVIEW' THEN 'NEEDS_REVIEW'
             ELSE 'PENDING_MASTER_SYNC'
        END AS order_period_status
 FROM (
   SELECT i.*,
          (i.period_reporting_status='ELIGIBLE_2026' OR
           (i.period_reporting_status='EXCLUDE_AFTER_2026' AND
            i.match_status IN ('MATCHED_MASTER','VERIFIED_EXTERNAL'))) IS TRUE AS is_eligible
   FROM erp.v_tt_tp_income_order_period_classification i
   WHERE i.resolved_channel IN ('TIKTOK_ID','TOKOPEDIA')
     AND NULLIF(BTRIM(i.order_no),'') IS NOT NULL
     AND i.original_order_date >= DATE '${FIRST_ORDER_YEAR}-01-01'
     AND i.period_reporting_status IN ('ELIGIBLE_2026','EXCLUDE_AFTER_2026','PENDING_MASTER_SYNC','NEEDS_REVIEW')
 ) scoped
)`;
