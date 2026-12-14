
import {getPool} from '../../../../lib/db.js';
import {assertAdmin} from '../../../../lib/guards.js';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;
const send=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
const RECORD_TYPES=['ORDER','SELLER_FEE','ADJUSTMENT','SHIPPING_DISCREPANCY'];
// Sheet numbers are variable and must not be hardcoded.
const VALID_SHEETS = {
 ORDER: /^Penghasilan(?:\s*[-–]\s*\d+)?$/i,
 SELLER_FEE: /^Seller Fee(?:\s*[-–]\s*\d+)?$/i,
 ADJUSTMENT: /^Adjustment$/i,
 SHIPPING_DISCREPANCY: /^Shipping Fee Discrepancy$/i
};
const digits=n=>Number.isInteger(n)&&n>=0&&n<=100000;
const validDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s));
const validHash=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);

export async function GET(){
 const a=await assertAdmin();if(a.error)return a.error;
 try{
  const {rows}=await getPool().query(
   "SELECT upload_id,file_name,release_period_start,release_period_end,validation_status,expected_order_rows,summary_released_net,validation_result,created_at FROM erp.shopee_id_income_uploads ORDER BY created_at DESC LIMIT 12");
  return send({uploads:rows});
 }catch(e){console.error('Shopee income list',e);return send({error:'Tidak dapat memuat riwayat upload.'},500)}
}
export async function POST(request){
 const a=await assertAdmin();if(a.error)return a.error;
 let b;try{b=await request.json()}catch{return send({error:'Format permintaan tidak valid.'},400)}
 const pool=getPool();
 try{
  if(b.action==='start'){
   if(!validHash(b.hash)||!b.fileName||String(b.fileName).length>255||!validDate(b.periodStart)||!validDate(b.periodEnd)||b.periodEnd<b.periodStart)
    return send({error:'Nama file, hash, atau periode tidak valid.'},400);
   const counts=[b.orderCount,b.feeCount,b.adjustmentCount,b.discrepancyCount].map(Number);
   if(!counts.every(digits)||counts[0]===0||!Number.isFinite(Number(b.summaryTotal))||!Number.isFinite(Number(b.adjustmentTotal)))
    return send({error:'Ringkasan Excel tidak valid.'},400);
   await pool.query(
    "INSERT INTO erp.shopee_id_income_uploads (file_sha256,file_name,release_period_start,release_period_end,expected_order_rows,expected_seller_fee_rows,expected_adjustment_rows,expected_shipping_discrepancy_rows,summary_released_net,summary_adjustment_total) VALUES ($1,$2,$3::date,$4::date,$5,$6,$7,$8,$9,$10) ON CONFLICT (file_sha256) DO NOTHING",
    [b.hash,b.fileName,b.periodStart,b.periodEnd,...counts,Number(b.summaryTotal),Number(b.adjustmentTotal)]);
   const r=await pool.query("SELECT upload_id,validation_status,validation_result FROM erp.shopee_id_income_uploads WHERE file_sha256=$1",[b.hash]);
   return send({uploadId:r.rows[0].upload_id,status:r.rows[0].validation_status,validation:r.rows[0].validation_result});
  }
  if(b.action==='chunk'){
   if(typeof b.uploadId!=='string'||!Array.isArray(b.rows)||b.rows.length<1||b.rows.length>300) return send({error:'Batch tidak valid (maksimal 300 baris).'},400);
   for(const r of b.rows){
    if(!RECORD_TYPES.includes(r.record_type)||!VALID_SHEETS[r.record_type].test(r.source_sheet)||
      !Number.isInteger(r.excel_row_number)||r.excel_row_number<1||
      typeof r.order_no!=='string'||r.order_no.length>90||
      !Number.isFinite(Number(r.signed_amount))||
      (r.order_created_date&&!validDate(r.order_created_date))||
      (r.released_date&&!validDate(r.released_date))||
      !r.fields||typeof r.fields!=='object'||Array.isArray(r.fields))
       return send({error:'Ada baris upload dengan kolom atau angka tidak valid.'},400);
   }
   const batch=await pool.query("SELECT validation_status FROM erp.shopee_id_income_uploads WHERE upload_id=$1::uuid",[b.uploadId]);
   if(!batch.rowCount)return send({error:'Upload tidak ditemukan.'},404);
   if(batch.rows[0].validation_status==='VALIDATED')return send({error:'File ini sudah tervalidasi; tidak dapat ditimpa.'},409);
   const insert=[
    "INSERT INTO erp.shopee_id_income_import_rows",
    "(upload_id,source_sheet,excel_row_number,record_type,order_no,order_created_date,released_date,signed_amount,fields)",
    "SELECT $1::uuid,x.source_sheet,x.excel_row_number,x.record_type,NULLIF(x.order_no,''),",
    "NULLIF(x.order_created_date,'')::date,NULLIF(x.released_date,'')::date,x.signed_amount,x.fields",
    "FROM jsonb_to_recordset($2::jsonb) AS x",
    "(source_sheet text, excel_row_number integer, record_type text, order_no text,",
    "order_created_date text, released_date text, signed_amount numeric, fields jsonb)",
    "ON CONFLICT(upload_id,source_sheet,excel_row_number) DO NOTHING"
   ].join(' ');
   const result=await pool.query(insert,[b.uploadId,JSON.stringify(b.rows)]);
   return send({stored:result.rowCount||0});
  }
  if(b.action==='finalize'){
   if(typeof b.uploadId!=='string')return send({error:'ID upload tidak valid.'},400);
   const batch=await pool.query("SELECT * FROM erp.shopee_id_income_uploads WHERE upload_id=$1::uuid",[b.uploadId]);
   if(!batch.rowCount)return send({error:'Upload tidak ditemukan.'},404);
   const u=batch.rows[0];
   if(u.validation_status==='VALIDATED')return send({status:'VALIDATED',validation:u.validation_result});
   const aggSql=[
    "SELECT COUNT(*) FILTER(WHERE record_type='ORDER')::int AS orders,",
    "COUNT(*) FILTER(WHERE record_type='SELLER_FEE')::int AS fees,",
    "COUNT(*) FILTER(WHERE record_type='ADJUSTMENT')::int AS adjustments,",
    "COUNT(*) FILTER(WHERE record_type='SHIPPING_DISCREPANCY')::int AS shipping,",
    "COUNT(DISTINCT order_no) FILTER(WHERE record_type='ORDER')::int AS distinct_orders,",
    "COALESCE(SUM(signed_amount) FILTER(WHERE record_type='ORDER'),0)::numeric AS income_total,",
    "COALESCE(SUM(signed_amount) FILTER(WHERE record_type='ADJUSTMENT'),0)::numeric AS adjustment_total,",
    "COUNT(*) FILTER(WHERE record_type='ORDER' AND",
    "(order_created_date IS NULL OR released_date IS NULL OR released_date < $2::date OR released_date > $3::date))::int AS invalid_dates",
    "FROM erp.shopee_id_income_import_rows WHERE upload_id=$1::uuid"
   ].join(' ');
   const stats=(await pool.query(aggSql,[b.uploadId,u.release_period_start,u.release_period_end])).rows[0];
   const feesSql=[
    "SELECT COUNT(*)::int AS issues FROM erp.shopee_id_income_import_rows o",
    "LEFT JOIN erp.shopee_id_income_import_rows f ON f.upload_id=o.upload_id AND f.record_type='SELLER_FEE' AND f.order_no=o.order_no",
    "WHERE o.upload_id=$1::uuid AND o.record_type='ORDER' AND (f.row_id IS NULL OR",
    "COALESCE((o.fields->>'platformFee')::numeric,0)<>COALESCE((f.fields->>'platformFee')::numeric,0) OR",
    "COALESCE((o.fields->>'serviceFee')::numeric,0)<>COALESCE((f.fields->>'serviceFee')::numeric,0) OR",
    "COALESCE((o.fields->>'promotionFee')::numeric,0)<>COALESCE((f.fields->>'promotionFee')::numeric,0) OR",
    "COALESCE((o.fields->>'otherFee')::numeric,0)<>COALESCE((f.fields->>'otherFee')::numeric,0))"
   ].join(' ');
   const feeIssues=Number(u.expected_seller_fee_rows)>0
     ? Number((await pool.query(feesSql,[b.uploadId])).rows[0].issues)
     : 0; // Seller Fee absent/incomplete: ORDER remains the authoritative expense source.
   const check={
    orderRows:Number(stats.orders),sellerFeeRows:Number(stats.fees),
    adjustmentRows:Number(stats.adjustments),shippingDiscrepancyRows:Number(stats.shipping),
    distinctOrders:Number(stats.distinct_orders),sumOrderIncome:Number(stats.income_total),
    sumAdjustments:Number(stats.adjustment_total),invalidDates:Number(stats.invalid_dates),
    mismatchedSellerFees:feeIssues,sellerFeeVerification:Number(u.expected_seller_fee_rows)>0?'CROSS_CHECKED':'NOT_PROVIDED'
   };
   const complete=
    check.orderRows===u.expected_order_rows &&
    check.sellerFeeRows===u.expected_seller_fee_rows &&
    check.adjustmentRows===u.expected_adjustment_rows &&
    check.shippingDiscrepancyRows===u.expected_shipping_discrepancy_rows &&
    check.distinctOrders<=check.orderRows && check.distinctOrders>0 &&
    Math.abs(check.sumOrderIncome-Number(u.summary_released_net))<0.005 &&
    Math.abs(check.sumAdjustments-Number(u.summary_adjustment_total))<0.005 &&
    check.invalidDates===0 && check.mismatchedSellerFees===0;
   const status=complete?'VALIDATED':'NEEDS_REVIEW';
   await pool.query("UPDATE erp.shopee_id_income_uploads SET validation_status=$2,validation_result=$3::jsonb,validated_at=CASE WHEN $2='VALIDATED' THEN now() ELSE NULL END WHERE upload_id=$1::uuid AND validation_status<>'VALIDATED'",
    [b.uploadId,status,JSON.stringify(check)]);
   return send({status,validation:check});
  }
  return send({error:'Aksi tidak dikenal.'},400);
 }catch(e){
  console.error('Shopee income upload',e);
  return send({error:'Gagal memproses upload. Periksa format file dan coba lagi.'},500);
 }
}