import {getPool} from '../../../../lib/db.js';
import {assertMenuAccess} from '../../../../lib/guards.js';
import {incomeSheetType} from '../../../../lib/shopee-income-sources.mjs';
import {reconcileShopeeIncomeRow} from '../../../../lib/shopee-income-column-mapping.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;
const send=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const uuid=v=>typeof v==='string'&&/^[a-f0-9-]{36}$/i.test(v);
const day=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v);
const VERSION='SHOPEE_ID_INCOME_V2_20261214';
const components=[
 'productGross','buyerRefund','shippingBuyer','shippingCourier','shippingCourierDiscount',
 'shippingShopeeSubsidy','returnShipping','returnToSellerFee','returnShippingRefund',
 'voucherSeller','coinSeller','shopeeProductDiscount','platformAdmin','platformProcessing',
 'platformPayment','platformTransaction','platformFee','servicePromoXtra','serviceFee',
 'promoCampaign','promoAMS','promoAutomaticBalance','promotionFee','insurance','fbsFee',
 'serviceShippingXtra','otherFee','shippingXtraServiceF','shippingXtraServiceG',
 'shippingXtraServiceH','shippingXtraRegularF','shippingXtraRegularG','shippingXtraRegularH',
 'shippingXtraFee','incomeTax','platformExtra','serviceExtra','promotionExtra','otherExtra',
 'shippingXtraExtra','taxExtra','shippingExtra','voucherExtra','productExtra','refundExtra'
];
function feeFields(source){
 if(source.mappingVersion!==VERSION||!Array.isArray(source.extraFeeComponents)||source.extraFeeComponents.length>100||
    source.unmappedFeeComponents?.length)throw Error('Versi mapping tidak sesuai atau ada biaya yang belum dipetakan.');
 const out={mappingVersion:VERSION,mappingReconciliationGap:Number(source.mappingReconciliationGap||0),
  extraFeeComponents:source.extraFeeComponents,unmappedFeeComponents:[],
  sourceFeeComponents:source.sourceFeeComponents||{}};
 if(Math.abs(out.mappingReconciliationGap)>0.01)throw Error('Selisih rekonsiliasi pada baris Excel tidak nol.');
 for(const key of components){if(source[key]===undefined)continue;const n=Number(source[key]);if(!Number.isFinite(n)||Math.abs(n)>1e12)throw Error('Komponen biaya tidak valid.');out[key]=n;}
 return out;
}
export async function POST(request){
 const admin=await assertMenuAccess(['upload_income:shopee_id']);if(admin.error)return admin.error;
 let b;try{b=await request.json()}catch{return send({error:'JSON tidak valid.'},400)}
 const pool=getPool();
 try{
  if(b.action==='prepare'){
   if(!hex(b.hash)||!Number.isInteger(b.orderCount)||b.orderCount<1||!Number.isFinite(b.orderNet))return send({error:'Hash atau jumlah pesanan tidak valid.'},400);
   const x=await pool.query(`SELECT u.upload_id,u.expected_order_rows,u.validation_status,
     COALESCE((u.validation_result->>'sumOrderIncome')::numeric,
       (SELECT SUM(r.signed_amount) FROM erp.shopee_id_income_import_rows r
        WHERE r.upload_id=u.upload_id AND r.record_type='ORDER')) AS order_net,
     COALESCE((u.validation_result->>'postedOrderRows')::int,u.expected_order_rows) AS owned_orders,
     ARRAY(SELECT s.key FROM jsonb_object_keys(COALESCE(u.validation_result->'coveredSources','{}'::jsonb)) AS s(key)) AS covered
     FROM erp.shopee_id_income_uploads u WHERE u.file_sha256=$1`,[b.hash]);
   if(!x.rowCount||x.rows[0].validation_status!=='VALIDATED')return send({error:'File lama tidak ditemukan sebagai impor tervalidasi.'},409);
   const f=x.rows[0];
   if(Number(f.expected_order_rows)!==b.orderCount||f.order_net==null||Math.abs(Number(f.order_net)-b.orderNet)>=0.005)
    return send({error:'Jumlah transaksi atau total Penghasilan berbeda dari impor tersimpan.'},409);
   return send({status:'READY_FOR_REPAIR',uploadId:f.upload_id,expectedRows:Number(f.owned_orders),coveredOrders:f.covered});
  }
  if(b.action==='repair_chunk'){
   if(!uuid(b.uploadId)||!Array.isArray(b.rows)||b.rows.length<1||b.rows.length>200)return send({error:'Batch tidak valid.'},400);
   const rows=[];const seen=new Set();
   for(const item of b.rows){
    if(item.record_type!=='ORDER'||!/^[a-z0-9-]{5,90}$/i.test(item.order_no||'')||
      incomeSheetType(item.source_sheet)!=='ORDER'||
      !Number.isInteger(item.excel_row_number)||item.excel_row_number<1||
      !day(item.order_created_date)||!day(item.released_date)||
      !Number.isFinite(Number(item.signed_amount)))return send({error:'Identitas transaksi tidak valid.'},400);
    const key=item.source_sheet+'|'+item.excel_row_number;
    if(seen.has(key))return send({error:'Baris Excel duplikat dalam batch.'},400);
    seen.add(key);
    const validated=feeFields(item.fields||{});
    const reconciliation=reconcileShopeeIncomeRow(validated,item.signed_amount);
    if(!reconciliation.balanced||Math.abs(reconciliation.gap-validated.mappingReconciliationGap)>0.01)
      return send({error:'Rincian biaya belum cocok dengan dana net dari sumber; perbaiki mapping terlebih dahulu.'},409);
    rows.push({...item,fields:validated});
   }
   const client=await pool.connect();
   try{
    await client.query('BEGIN');
    const x=await client.query([
      "WITH source AS (SELECT * FROM jsonb_to_recordset($2::jsonb) AS x(",
      "source_sheet text,excel_row_number integer,record_type text,order_no text,",
      "order_created_date date,released_date date,signed_amount numeric,fields jsonb)),",
      "matched AS (SELECT r.row_id,x.fields FROM erp.shopee_id_income_import_rows r",
      "JOIN source x ON r.source_sheet=x.source_sheet AND r.excel_row_number=x.excel_row_number",
      "AND r.record_type=x.record_type AND r.order_no=x.order_no",
      "AND r.order_created_date=x.order_created_date AND r.released_date=x.released_date",
      "AND r.signed_amount=x.signed_amount WHERE r.upload_id=$1::uuid AND r.record_type='ORDER')",
      "UPDATE erp.shopee_id_income_import_rows r",
      "SET fields=(CASE WHEN r.fields ? 'mappingOriginalFieldsV1' THEN r.fields",
      "ELSE r.fields || jsonb_build_object('mappingOriginalFieldsV1',r.fields) END) || matched.fields",
      "FROM matched WHERE r.row_id=matched.row_id RETURNING r.row_id"
    ].join(' '),[b.uploadId,JSON.stringify(rows)]);
    if(x.rowCount!==rows.length){await client.query('ROLLBACK');return send({error:'Ada nomor pesanan, tanggal, baris Excel atau dana net yang berbeda dari impor lama; seluruh batch dibatalkan.',matched:x.rowCount,expected:rows.length},409);}
    await client.query('COMMIT');
    return send({status:'REPAIRED',updated:x.rowCount});
   }catch(e){await client.query('ROLLBACK');throw e}finally{client.release()}
  }
  if(b.action==='verify'){
   if(!uuid(b.uploadId))return send({error:'ID unggahan tidak valid.'},400);
   const data=await pool.query("SELECT COALESCE((validation_result->>'postedOrderRows')::integer,expected_order_rows) AS expected_order_rows FROM erp.shopee_id_income_uploads WHERE upload_id=$1::uuid AND validation_status='VALIDATED'",[b.uploadId]);
   if(!data.rowCount)return send({error:'Unggahan tervalidasi tidak ditemukan.'},404);
   const x=await pool.query(
    "SELECT COUNT(*)::bigint AS repaired,COALESCE(SUM((fields->>'mappingReconciliationGap')::numeric),0) AS gap FROM erp.shopee_id_income_import_rows WHERE upload_id=$1::uuid AND record_type='ORDER' AND fields->>'mappingVersion'=$2",
    [b.uploadId,VERSION]);
   const expected=Number(data.rows[0].expected_order_rows),repaired=Number(x.rows[0].repaired),gap=Number(x.rows[0].gap);
   return send({status:repaired===expected&&Math.abs(gap)<0.01?'VERIFIED':'PARTIAL',expected,repaired,gap,mappingVersion:VERSION});
  }
  return send({error:'Aksi tidak dikenal.'},400);
 }catch(e){console.error('SHOPEE_INCOME_REPAIR_FAILED',{code:e.code||'UNKNOWN'});return send({error:'Perbaikan data lama gagal; periksa nomor pesanan dan komponen.'},503)}
}
