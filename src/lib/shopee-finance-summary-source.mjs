import {normalizeShopeeXtra} from './shopee-finance-hierarchy.mjs';
// Historical receipts may have an audited XTRA detail from the legacy import.
export const legacyFeeJoin = `LEFT JOIN erp.shopee_id_income_import_rows sf
 ON NOT (u.validation_result ? 'sourcePolicy') AND sf.upload_id=r.upload_id
 AND sf.order_no=r.order_no AND sf.record_type='SELLER_FEE'`;
export const FIELD_NAMES = {
  productGross: 'productGross',
  buyerRefund: 'buyerRefund',
  voucherSeller: 'voucherSeller',
  coinSeller: 'coinSeller',
  shopeeProductDiscount: 'shopeeProductDiscount',
  platformFee: 'platformFee',
  platformAdmin: 'platformAdmin',
  platformPayment: 'platformPayment',
  platformProcessing: 'platformProcessing',
  platformTransaction: 'platformTransaction',
  serviceFee: 'serviceFee',
  servicePromoXtra: 'servicePromoXtra',
  promotionFee: 'promotionFee',
  promoAMS: 'promoAMS',
  promoCampaign: 'promoCampaign',
  promoAutomaticBalance: 'promoAutomaticBalance',
  otherFee: 'otherFee',
  insurance: 'insurance',
  fbsFee: 'fbsFee',
  serviceShippingXtra: 'serviceShippingXtra',
  shippingXtraFee: 'shippingXtraFee',
  shippingXtraServiceF: 'shippingXtraServiceF',
  shippingXtraServiceG: 'shippingXtraServiceG',
  shippingXtraServiceH: 'shippingXtraServiceH',
  shippingXtraRegularF: 'shippingXtraRegularF',
  shippingXtraRegularG: 'shippingXtraRegularG',
  shippingXtraRegularH: 'shippingXtraRegularH',
  shippingBuyer: 'shippingBuyer',
  shippingCourier: 'shippingCourier',
  shippingShopeeSubsidy: 'shippingShopeeSubsidy',
  shippingCourierDiscount: 'shippingCourierDiscount',
  returnShipping: 'returnShipping',
  returnShippingRefund: 'returnShippingRefund',
  returnToSellerFee: 'returnToSellerFee',
  incomeTax: 'incomeTax',
  compensation: 'compensation',
  buyerPaid: 'buyerPaid'
};

export const n = value => Number(value || 0);
const field = key => "COALESCE((r.fields->>'" + key + "')::numeric,0)";
export const xtraField = "COALESCE(NULLIF(" + field('shippingXtraFee') + ",0), (sf.fields->>'shippingXtraFee')::numeric,0)";
const sumFields = Object.entries(FIELD_NAMES).map(([alias, key]) =>
  'COALESCE(SUM(' + field(key) + '),0) AS "' + alias + '"'
).join(',\n');
export const sumSql = [
  'SELECT COUNT(*)::bigint AS "paidOrders", COALESCE(SUM(r.signed_amount),0) AS "netOrders",',
  sumFields + ',',
  'COALESCE(SUM(' + xtraField + '),0) AS "shippingXtraResolved",',
  "COUNT(*) FILTER (WHERE r.fields->>'shippingXtraCategorizationStatus'='XTRA_TOTAL_VERIFIED_CATEGORY_DETAIL_PENDING')::bigint AS \"pendingXtraCategoryRows\",",
  "COUNT(*) FILTER (WHERE " + field('shippingXtraFee') + ' = 0 AND ' +
      "COALESCE((sf.fields->>'shippingXtraFee')::numeric,0) <> 0)::bigint AS \"xtraFeeRecoveredRows\"",
  'FROM erp.shopee_id_income_import_rows r',
  "JOIN erp.shopee_id_income_uploads u ON u.upload_id=r.upload_id AND u.validation_status='VALIDATED'",
  legacyFeeJoin,
  "WHERE r.record_type='ORDER' AND r.order_created_date >= $1::date AND r.order_created_date < $2::date"
].join('\n');

export function makeComponents(row) {
  const components = {};
  for (const key of Object.keys(FIELD_NAMES)) components[key] = n(row?.[key]);
  components.shippingXtraResolved = n(row?.shippingXtraResolved);
  return components;
}

export function shopeeFeeTotal(c){
 const xtra=normalizeShopeeXtra(c);
 return c.platformFee+c.serviceFee+xtra.xtraTotal+c.promotionFee+xtra.otherTotal+c.incomeTax;
}
