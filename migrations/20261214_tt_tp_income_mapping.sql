-- Staged migration: TT/TP Income event-level mapping. Apply BEFORE deploying importer.
-- Additive: preserves raw_cells, rows and all existing reconciliation data.
ALTER TABLE erp.tt_tp_finance_import_rows
  ADD COLUMN IF NOT EXISTS source_transaction_id text,
  ADD COLUMN IF NOT EXISTS related_order_no text,
  ADD COLUMN IF NOT EXISTS source_transaction_type text,
  ADD COLUMN IF NOT EXISTS record_kind text,
  ADD COLUMN IF NOT EXISTS gross_amount numeric(20,2),
  ADD COLUMN IF NOT EXISTS fee_amount numeric(20,2),
  ADD COLUMN IF NOT EXISTS adjustment_amount numeric(20,2),
  ADD COLUMN IF NOT EXISTS refund_amount numeric(20,2),
  ADD COLUMN IF NOT EXISTS net_amount numeric(20,2);
ALTER TABLE erp.tt_tp_finance_import_rows
  ADD CONSTRAINT tt_tp_finance_record_kind_check
  CHECK (record_kind IS NULL OR record_kind IN ('ORDER','ORDER_ADJUSTMENT','NON_ORDER','UNRESOLVED'));
CREATE INDEX IF NOT EXISTS tt_tp_finance_rows_record_kind_idx
 ON erp.tt_tp_finance_import_rows(record_kind);
CREATE INDEX IF NOT EXISTS tt_tp_finance_rows_related_order_idx
 ON erp.tt_tp_finance_import_rows(source_channel,order_no) WHERE order_no IS NOT NULL;
CREATE TABLE IF NOT EXISTS erp.tt_tp_income_verified_order_dates (
  channel_code text NOT NULL REFERENCES erp.marketplace_channels(channel_code),
  order_no text NOT NULL,
  order_created_at timestamp without time zone NOT NULL,
  verified_source text NOT NULL,
  verification_note text,
  verified_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(channel_code,order_no)
);
CREATE OR REPLACE VIEW erp.v_tt_tp_income_mapping_v1 AS
WITH master_channel AS (
 SELECT order_no,COUNT(DISTINCT channel_code)::int AS n_channels,
        CASE WHEN COUNT(DISTINCT channel_code)=1 THEN MAX(channel_code) END AS unique_channel
 FROM erp.marketplace_orders
 WHERE channel_code IN ('TIKTOK_ID','TOKOPEDIA')
 GROUP BY order_no
), external_channel AS (
 SELECT order_no,COUNT(DISTINCT channel_code)::int AS n_channels,
        CASE WHEN COUNT(DISTINCT channel_code)=1 THEN MAX(channel_code) END AS unique_channel
 FROM erp.tt_tp_income_verified_order_dates
 GROUP BY order_no
)
SELECT r.upload_id,r.sheet_name,r.excel_row_number,
       r.source_transaction_id,r.related_order_no,r.order_no,
       r.source_transaction_type,r.record_kind,r.source_channel,
       COALESCE(r.source_channel,mc.unique_channel,ec.unique_channel) AS resolved_channel,
       COALESCE(m.source_order_created_at,ex.order_created_at) AS order_created_at,
       date_trunc('month',COALESCE(m.source_order_created_at,ex.order_created_at))::date AS order_created_month,
       CASE
         WHEN r.record_kind='NON_ORDER' THEN 'NON_ORDER'
         WHEN r.record_kind='UNRESOLVED' OR r.order_no IS NULL THEN 'NEEDS_REVIEW'
         WHEN r.source_channel IS NULL AND COALESCE(mc.n_channels,0)>1 THEN 'AMBIGUOUS_CHANNEL'
         WHEN r.source_channel IS NOT NULL AND mc.unique_channel IS NOT NULL AND r.source_channel<>mc.unique_channel THEN 'CHANNEL_MISMATCH'
         WHEN m.order_no IS NOT NULL THEN 'MATCHED_MASTER'
         WHEN ex.order_no IS NOT NULL AND ex.order_created_at<'2026-01-01'::date THEN 'OUTSIDE_MASTER_PERIOD'
         WHEN ex.order_no IS NOT NULL THEN 'VERIFIED_EXTERNAL'
         ELSE 'NOT_FOUND_MASTER'
       END AS match_status,
       r.gross_amount,r.refund_amount,r.fee_amount,r.adjustment_amount,r.net_amount
FROM erp.tt_tp_finance_import_rows r
LEFT JOIN master_channel mc ON mc.order_no=r.order_no
LEFT JOIN external_channel ec ON ec.order_no=r.order_no
LEFT JOIN erp.marketplace_orders m
 ON m.order_no=r.order_no AND m.channel_code=COALESCE(r.source_channel,mc.unique_channel,ec.unique_channel)
LEFT JOIN erp.tt_tp_income_verified_order_dates ex
 ON ex.order_no=r.order_no AND ex.channel_code=COALESCE(r.source_channel,mc.unique_channel,ec.unique_channel);
