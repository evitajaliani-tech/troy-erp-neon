import {incomeSheetType,isIncomeDate} from './shopee-income-sources.mjs';
import {reconcileShopeeIncomeRow} from './shopee-income-column-mapping.mjs';

export const SOURCE_POLICY='SHOPEE_THREE_SHEETS';
export function validReceipt(b) {
 const counts=[b.orderCount,b.adjustmentCount,b.discrepancyCount];
 return typeof b.hash==='string' && /^[a-f0-9]{64}$/.test(b.hash) &&
   typeof b.fileName==='string' && b.fileName.length>0 && b.fileName.length<=255 &&
   isIncomeDate(b.periodStart) && isIncomeDate(b.periodEnd) && b.periodStart<=b.periodEnd &&
   counts.every(v=>Number.isInteger(v)&&v>=0&&v<=100000) && b.orderCount>0 &&
   Number.isFinite(b.orderNet) && Number.isFinite(b.adjustmentNet);
}

export function validSourceRow(r) {
 if(!r || typeof r.record_type!=='string' || incomeSheetType(r.source_sheet)!==r.record_type ||
    !Number.isInteger(r.excel_row_number)||r.excel_row_number<1 ||
    typeof r.order_no!=='string'||r.order_no.length>90 || !Number.isFinite(r.signed_amount) ||
    (r.order_created_date&&!isIncomeDate(r.order_created_date)) || (r.released_date&&!isIncomeDate(r.released_date)) ||
    !r.fields||typeof r.fields!=='object'||Array.isArray(r.fields))return false;
 if(r.record_type==='ORDER')return !!r.order_no.trim() && isIncomeDate(r.order_created_date) && isIncomeDate(r.released_date) &&
   Number.isFinite(r.fields.productGross) && !r.fields.unmappedFeeComponents?.length &&
   reconcileShopeeIncomeRow(r.fields,r.signed_amount).balanced;
 if(r.record_type==='SHIPPING_DISCREPANCY')return !!r.order_no.trim() && r.signed_amount===0;
 return true;
}

// The old column names are retained for existing readers. For a receipt with
// sourcePolicy, the expected net and dates come exclusively from accepted rows.
export const startSql=`
 INSERT INTO erp.shopee_id_income_uploads AS u
 (file_sha256,file_name,release_period_start,release_period_end,expected_order_rows,
  expected_adjustment_rows,expected_shipping_discrepancy_rows,summary_released_net,
  summary_adjustment_total,validation_result)
 VALUES ($1,$2,$3::date,$4::date,$5,$6,$7,$8,$9,jsonb_build_object('sourcePolicy',$10::text))
 ON CONFLICT (file_sha256) DO UPDATE SET
   release_period_start=EXCLUDED.release_period_start,release_period_end=EXCLUDED.release_period_end,
   expected_order_rows=EXCLUDED.expected_order_rows,expected_adjustment_rows=EXCLUDED.expected_adjustment_rows,
   expected_shipping_discrepancy_rows=EXCLUDED.expected_shipping_discrepancy_rows,expected_seller_fee_rows=0,
   summary_released_net=EXCLUDED.summary_released_net,summary_adjustment_total=EXCLUDED.summary_adjustment_total,
   validation_result=EXCLUDED.validation_result,validation_status='STAGING'
 WHERE u.validation_status<>'VALIDATED' AND u.validation_result->>'outcome' IS DISTINCT FROM 'ALREADY_RECORDED'`;

export const receiptStatsSql=`
 SELECT COUNT(*) FILTER(WHERE record_type='ORDER')::int AS "orderRows",
   COUNT(*) FILTER(WHERE record_type='ADJUSTMENT')::int AS "adjustmentRows",
   COUNT(*) FILTER(WHERE record_type='SHIPPING_DISCREPANCY')::int AS "shippingDiscrepancyRows",
   COUNT(DISTINCT order_no) FILTER(WHERE record_type='ORDER')::int AS "distinctOrders",
   COALESCE(SUM(signed_amount) FILTER(WHERE record_type='ORDER'),0)::text AS "sumOrderIncome",
   COALESCE(SUM(signed_amount) FILTER(WHERE record_type='ADJUSTMENT'),0)::text AS "sumAdjustments",
   MIN(released_date) FILTER(WHERE record_type='ORDER')::text AS "periodStart",
   MAX(released_date) FILTER(WHERE record_type='ORDER')::text AS "periodEnd",
   COUNT(*) FILTER(WHERE record_type='ORDER' AND
    (NULLIF(btrim(order_no),'') IS NULL OR order_created_date IS NULL OR released_date IS NULL))::int AS "invalidOrders"
 FROM erp.shopee_id_income_import_rows WHERE upload_id=$1::uuid
   AND record_type IN ('ORDER','ADJUSTMENT','SHIPPING_DISCREPANCY')`;

export function receiptMatchesUpload(check,upload) {
 return check.orderRows===upload.expected_order_rows && check.distinctOrders>0 &&
   check.adjustmentRows===upload.expected_adjustment_rows &&
   check.shippingDiscrepancyRows===upload.expected_shipping_discrepancy_rows &&
   check.periodStart===upload.period_start && check.periodEnd===upload.period_end &&
   Math.abs(Number(check.sumOrderIncome)-Number(upload.summary_released_net))<0.005 &&
   Math.abs(Number(check.sumAdjustments)-Number(upload.summary_adjustment_total))<0.005 &&
   check.invalidOrders===0;
}

// A later export may repeat part of an earlier release. Match ORDER by its
// release event; memos also need the original adjustment or shipping details.
// Pair repeated identical memos one-to-one, preserving their multiplicity.
const identity=`record_type,order_no,order_created_date,released_date,signed_amount,
 CASE WHEN record_type='ORDER' THEN '{}'::jsonb ELSE fields END`;
export const coveredRowsSql=`
 WITH incoming AS MATERIALIZED (
  SELECT row_id,source_sheet,excel_row_number,record_type,
    jsonb_build_array(${identity}) AS event_key,
    row_number() OVER (PARTITION BY ${identity} ORDER BY excel_row_number,row_id) AS repetition
  FROM erp.shopee_id_income_import_rows WHERE upload_id=$1::uuid
   AND record_type IN ('ORDER','ADJUSTMENT','SHIPPING_DISCREPANCY')
 ), previous AS (
  SELECT r.row_id,r.upload_id,r.record_type,r.order_no,r.order_created_date,r.released_date,r.signed_amount,r.fields
  FROM erp.shopee_id_income_import_rows r JOIN erp.shopee_id_income_uploads u USING(upload_id)
  WHERE u.validation_status='VALIDATED' AND r.record_type IN ('ORDER','ADJUSTMENT','SHIPPING_DISCREPANCY')
   AND (r.order_no IN (SELECT order_no FROM erp.shopee_id_income_import_rows WHERE upload_id=$1::uuid)
        OR (r.order_no IS NULL AND r.record_type='ADJUSTMENT'))
 ), ranked AS (
  SELECT row_id, jsonb_build_array(${identity}) AS event_key,
    row_number() OVER (PARTITION BY ${identity} ORDER BY row_id) AS repetition
  FROM previous
 )
 SELECT i.row_id::text AS id, i.source_sheet AS sheet,i.excel_row_number AS line,i.record_type AS kind,
   p.row_id::text AS canonical FROM incoming i JOIN ranked p USING(event_key,repetition)`;
