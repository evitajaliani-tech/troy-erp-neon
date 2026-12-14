-- TikTok + Tokopedia finance source import: source preservation and mapping review ONLY.
-- Deliberately separate from marketplace order imports and financial settlement totals.
-- Source files must be mapped and reconciled before they affect financial reports.
CREATE TABLE IF NOT EXISTS erp.tt_tp_finance_uploads (
 upload_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 seller_center_code text NOT NULL DEFAULT 'TIKTOK_TOKOPEDIA_ID' CHECK(seller_center_code='TIKTOK_TOKOPEDIA_ID'),
 file_sha256 text NOT NULL UNIQUE CHECK(file_sha256 ~ '^[0-9a-f]{64}$'),
 file_name text NOT NULL,
 file_size_bytes bigint NOT NULL CHECK(file_size_bytes > 0 AND file_size_bytes <= 62914560),
 source_scope text NOT NULL CHECK(source_scope IN ('MIXED','TIKTOK_ID','TOKOPEDIA')),
 sheet_manifest jsonb NOT NULL,
 expected_rows integer NOT NULL CHECK(expected_rows BETWEEN 1 AND 200000),
 upload_status text NOT NULL DEFAULT 'STAGING' CHECK(upload_status IN ('STAGING','NEEDS_MAPPING')),
 channel_summary jsonb NOT NULL DEFAULT '{}'::jsonb,
 header_review jsonb NOT NULL DEFAULT '{}'::jsonb,
 uploaded_by text,
 created_at timestamptz NOT NULL DEFAULT now(),
 finalized_at timestamptz
);
CREATE TABLE IF NOT EXISTS erp.tt_tp_finance_import_rows (
 upload_id uuid NOT NULL REFERENCES erp.tt_tp_finance_uploads(upload_id) ON DELETE RESTRICT,
 sheet_name text NOT NULL,
 excel_row_number integer NOT NULL CHECK (excel_row_number > 0),
 order_no text,
 source_channel text CHECK(source_channel IN ('TIKTOK_ID','TOKOPEDIA')),
 raw_cells jsonb NOT NULL,
 inserted_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(upload_id,sheet_name,excel_row_number)
);
CREATE INDEX IF NOT EXISTS tt_tp_finance_rows_order_idx
 ON erp.tt_tp_finance_import_rows(order_no) WHERE order_no IS NOT NULL;
CREATE INDEX IF NOT EXISTS tt_tp_finance_rows_channel_idx
 ON erp.tt_tp_finance_import_rows(source_channel);
CREATE INDEX IF NOT EXISTS tt_tp_finance_uploads_recent_idx
 ON erp.tt_tp_finance_uploads(created_at DESC);
