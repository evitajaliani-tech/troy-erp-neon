-- Shopee MY orders are keyed by MY-<Shopee Order ID> in erp.marketplace_orders.
-- Income is stored in erp.marketplace_settlement_entries with currency MYR.
-- This table retains row-level quantity and return status for partial returns.
CREATE TABLE IF NOT EXISTS erp.shopee_my_order_items (
  channel_code text NOT NULL DEFAULT 'SHOPEE_MY' CHECK (channel_code='SHOPEE_MY'),
  order_no text NOT NULL,
  source_row_no integer NOT NULL,
  source_filename text NOT NULL,
  quantity integer NOT NULL DEFAULT 0,
  returned_quantity integer NOT NULL DEFAULT 0,
  return_status text,
  raw_details jsonb NOT NULL,
  PRIMARY KEY (order_no,source_filename,source_row_no),
  FOREIGN KEY (channel_code,order_no)
    REFERENCES erp.marketplace_orders(channel_code,order_no)
);
