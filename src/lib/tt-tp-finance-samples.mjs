// Shared predicate for TikTok/Tokopedia free-sample candidates from the order master.
// SQL aliases MUST be o=erp.marketplace_orders and a=erp.marketplace_order_amounts.
// Match the source's two blank fields plus verified zero product/payment amounts.
// Cancelled orders remain in Batal rather than becoming completed samples.
export const TT_TP_SAMPLE_MASTER_SQL = [
  "COALESCE(BTRIM(o.order_type),'')=''",
  "COALESCE(BTRIM(o.source_payment_method),'')=''",
  "a.order_no IS NOT NULL",
  "COALESCE(a.items_subtotal_before_discount,0)=0",
  "COALESCE(a.items_subtotal_after_discount,0)=0",
  "COALESCE(a.buyer_total_paid,0)=0",
  "LOWER(COALESCE(BTRIM(o.source_status),'')) NOT IN ('batal','dibatalkan')"
].join(' AND ');
