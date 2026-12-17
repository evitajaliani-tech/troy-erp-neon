-- Return/refund report is independent of the master order import. IDs must stay text.
CREATE TABLE IF NOT EXISTS erp.tt_tp_return_cases (
 return_order_id text NOT NULL, order_no text NOT NULL, sku_id text NOT NULL,
 seller_sku text, product_name text, sku_name text, order_status text, order_substatus text,
 return_type text, requested_at timestamp NOT NULL, return_reason text,
 return_quantity integer NOT NULL CHECK (return_quantity > 0),
 return_unit_price numeric(20,2), return_tracking_id text, return_status text, return_substatus text,
 refund_at timestamp, dispute_status text, appeal_status text, compensation_status text,
 compensation_amount numeric(20,2), order_amount numeric(20,2),
 source_filename text NOT NULL, source_exported_at timestamp NOT NULL,
 imported_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (return_order_id,sku_id)
);
CREATE INDEX IF NOT EXISTS tt_tp_return_cases_order_sku_idx ON erp.tt_tp_return_cases(order_no,sku_id);
CREATE INDEX IF NOT EXISTS tt_tp_return_cases_status_idx ON erp.tt_tp_return_cases(return_status,requested_at);
-- Report statuses are authoritative for a matched SKU; no information in an older
-- master export is interpreted as pending. Legacy quantities remain a fallback
-- only for order/SKU pairs not covered by a return report.
CREATE OR REPLACE VIEW erp.v_tt_tp_return_case_sku AS
 SELECT order_no,sku_id,
 COUNT(*) AS report_rows,
 COALESCE(SUM(return_quantity) FILTER(WHERE lower(btrim(coalesce(return_status,'')))='completed'),0)::bigint AS success_qty,
 COALESCE(SUM(return_quantity) FILTER(WHERE lower(btrim(coalesce(return_status,''))) IN ('in process','to process')),0)::bigint AS pending_qty,
 COALESCE(SUM(return_quantity) FILTER(WHERE lower(btrim(coalesce(return_status,''))) NOT IN ('completed','in process','to process','refund rejected')),0)::bigint AS review_qty,
 bool_or(lower(btrim(coalesce(return_status,'')))='refund rejected') AS has_rejected
 FROM erp.tt_tp_return_cases GROUP BY order_no,sku_id;
-- Scope changes to Marketplace Orders, not Finance and settlement classification.
CREATE OR REPLACE VIEW erp.v_tt_tp_order_unit_effective AS
 WITH raw AS (
  SELECT c.*,r.report_rows,r.success_qty,r.pending_qty,r.review_qty,r.has_rejected,
   COALESCE(SUM(c.source_quantity) OVER(PARTITION BY c.channel_code,c.order_no,c.platform_sku_id ORDER BY c.line_index ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING),0)::bigint AS prior_qty
  FROM erp.v_marketplace_order_unit_classification c
  LEFT JOIN erp.v_tt_tp_return_case_sku r ON r.order_no=c.order_no AND r.sku_id=c.platform_sku_id
 ), allocated AS (
  SELECT raw.*,
   CASE WHEN report_rows IS NULL THEN returned_units
        ELSE LEAST(source_quantity,GREATEST(success_qty-prior_qty,0)) END::bigint AS confirmed_return,
   CASE WHEN report_rows IS NULL THEN 0
        ELSE LEAST(source_quantity,GREATEST(success_qty+pending_qty-prior_qty,0))-
             LEAST(source_quantity,GREATEST(success_qty-prior_qty,0)) END::bigint AS pending_return,
   CASE WHEN report_rows IS NULL THEN 0
        ELSE LEAST(source_quantity,GREATEST(success_qty+pending_qty+review_qty-prior_qty,0))-
             LEAST(source_quantity,GREATEST(success_qty+pending_qty-prior_qty,0)) END::bigint AS review_return
  FROM raw
 ), final AS (
  SELECT allocated.*,
   CASE WHEN report_rows IS NULL THEN finished_units
        WHEN lower(btrim(source_status))='selesai' THEN GREATEST(source_quantity-confirmed_return-pending_return-review_return,0)
        ELSE 0 END::bigint AS effective_finished,
   CASE WHEN report_rows IS NULL THEN canceled_units
        ELSE LEAST(canceled_units,GREATEST(source_quantity-confirmed_return-pending_return-review_return,0)) END::bigint AS effective_canceled
  FROM allocated
 )
 SELECT channel_code,order_no,line_index,platform_sku_id,seller_sku,ordered_at,source_status,source_substatus,
 source_quantity,source_return_quantity,source_case_type,raw_source_found,
 effective_finished AS finished_units,effective_canceled AS canceled_units,confirmed_return AS returned_units,
 source_quantity-effective_finished-effective_canceled-confirmed_return AS unclassified_units,
 CASE WHEN report_rows IS NULL THEN pure_finished_units ELSE 0 END::bigint AS pure_finished_units,
 pending_return AS pending_units,review_return AS review_units,
 report_rows IS NOT NULL AS has_report,COALESCE(has_rejected,false) AS has_rejected
 FROM final;
CREATE OR REPLACE VIEW erp.v_tt_tp_order_return_summary AS
 SELECT c.channel_code,c.order_no,
 COALESCE(SUM(c.source_quantity),0)::bigint AS total_units,
 COALESCE(SUM(c.returned_units),0)::bigint AS success_return_units,
 COALESCE(SUM(c.pending_units),0)::bigint AS pending_units,
 COALESCE(SUM(c.review_units),0)::bigint AS review_units,
 bool_or(c.has_report OR lower(btrim(coalesce(c.source_case_type,'')))='return/refund') AS has_case,
 bool_or(c.has_rejected) AS has_rejected
 FROM erp.v_tt_tp_order_unit_effective c GROUP BY c.channel_code,c.order_no;
-- Preserve Shopee classifications and operational mappings. TT/TP use the new
-- aggregate, so mixed successful and pending cases remain visible independently.
CREATE OR REPLACE VIEW erp.v_marketplace_dashboard_classified_v2 AS
 SELECT d.channel_code,d.order_no,d.created_at,d.source_status,d.source_substatus,d.total_units,d.product_value,d.operational_status,
 CASE WHEN d.channel_code='SHOPEE_ID' THEN d.has_return_application ELSE COALESCE(r.has_case,false) END AS has_return_application,
 CASE WHEN d.channel_code='SHOPEE_ID' THEN d.success_return_units ELSE COALESCE(r.success_return_units,0) END AS success_return_units,
 CASE WHEN d.channel_code='SHOPEE_ID' THEN d.case_outcome
      WHEN COALESCE(r.success_return_units,0)>0 THEN 'BERHASIL'
      WHEN COALESCE(r.pending_units,0)>0 THEN 'DALAM_PROSES'
      WHEN COALESCE(r.review_units,0)>0 THEN 'PERLU_VERIFIKASI'
      ELSE 'TIDAK_ADA' END AS case_outcome,
 CASE WHEN d.channel_code='SHOPEE_ID' THEN d.dashboard_status
      WHEN COALESCE(r.success_return_units,0)>0 THEN 'RETURN_REFUND'
      WHEN d.operational_status='BATAL' THEN 'BATAL'
      WHEN d.operational_status='SELESAI' AND COALESCE(r.pending_units,0)>0 THEN 'RETURN_REFUND'
      ELSE d.operational_status END AS dashboard_status,
 CASE WHEN d.channel_code='SHOPEE_ID' THEN d.case_outcome='DALAM_PROSES' ELSE COALESCE(r.pending_units,0)>0 END AS has_pending_case
 FROM erp.v_marketplace_dashboard_classified_v1 d
 LEFT JOIN erp.v_tt_tp_order_return_summary r ON r.channel_code=d.channel_code AND r.order_no=d.order_no;
