import {getPool} from '../../../../lib/db.js';
import {assertMenuAccess} from '../../../../lib/guards.js';
import {
 SOURCE_POLICY,validReceipt,validSourceRow,startSql,receiptStatsSql,receiptMatchesUpload,coveredRowsSql
} from '../../../../lib/shopee-income-settlement.mjs';

export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;
const send=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
const uuid=value=>typeof value==='string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);

export async function GET(){
 const a=await assertMenuAccess(['upload_income:shopee_id']);if(a.error)return a.error;
 try{
  const {rows}=await getPool().query(`
    SELECT upload_id,file_name,release_period_start::text,release_period_end::text,
     COALESCE(validation_result->>'outcome',validation_status) AS validation_status,expected_order_rows,
     COALESCE((validation_result->>'sumOrderIncome')::numeric,
       CASE WHEN validation_result->>'sourcePolicy'=$1 THEN summary_released_net END) AS order_net
    FROM erp.shopee_id_income_uploads ORDER BY created_at DESC LIMIT 12`,[SOURCE_POLICY]);
  return send({uploads:rows});
 }catch(e){console.error('Shopee income list',e.code);return send({error:'Tidak dapat memuat riwayat upload.'},500)}
}

const insertRowsSql=`
 INSERT INTO erp.shopee_id_income_import_rows AS r
 (upload_id,source_sheet,excel_row_number,record_type,order_no,order_created_date,released_date,signed_amount,fields)
 SELECT $1::uuid,x.source_sheet,x.excel_row_number,x.record_type,NULLIF(x.order_no,''),
    NULLIF(x.order_created_date,'')::date,NULLIF(x.released_date,'')::date,x.signed_amount,x.fields
 FROM jsonb_to_recordset($2::jsonb) AS x(source_sheet text,excel_row_number integer,record_type text,
    order_no text,order_created_date text,released_date text,signed_amount numeric,fields jsonb)
 ON CONFLICT(upload_id,source_sheet,excel_row_number) DO UPDATE SET
   record_type=EXCLUDED.record_type,order_no=EXCLUDED.order_no,order_created_date=EXCLUDED.order_created_date,
   released_date=EXCLUDED.released_date,signed_amount=EXCLUDED.signed_amount,fields=EXCLUDED.fields`;

async function finalize(client,upload){
 const id=upload.upload_id;
 const check=(await client.query(receiptStatsSql,[id])).rows[0];
 check.sumOrderIncome=Number(check.sumOrderIncome);
 check.sumAdjustments=Number(check.sumAdjustments);
 check.sourcePolicy=SOURCE_POLICY;
 let status='NEEDS_REVIEW';
 let coveredSources={};
 if(receiptMatchesUpload(check,upload)){
  // Every receipt is locked before this shared finalization lock. Under READ
  // COMMITTED the next query sees the preceding receipt's posted transactions.
  await client.query("SELECT pg_advisory_xact_lock(hashtext('erp.shopee_id_income.finalize'))");
  const covered=(await client.query(coveredRowsSql,[id])).rows;
  check.coveredRows=covered.length;
  if(covered.length===check.orderRows+check.adjustmentRows+check.shippingDiscrepancyRows){
   check.outcome='ALREADY_RECORDED'; // Keep the complete staging audit outside the ledger.
  }else{
   status='VALIDATED';
   if(covered.length){
    // Keep the source coordinates and canonical row ID of each prior posting.
    // Only redundant staging copies are removed, in the transaction that posts the remainder.
    coveredSources=Object.fromEntries(covered.map(r=>[r.sheet+'|'+r.line,r.canonical]));
    await client.query('DELETE FROM erp.shopee_id_income_import_rows WHERE upload_id=$1::uuid AND row_id=ANY($2::bigint[])',
      [id,covered.map(r=>r.id)]);
   }
   check.postedOrderRows=check.orderRows-covered.filter(r=>r.kind==='ORDER').length;
  }
 }
 await client.query(`UPDATE erp.shopee_id_income_uploads SET validation_status=$2,
   validation_result=$3::jsonb || jsonb_build_object('coveredSources',$4::jsonb),
   validated_at=CASE WHEN $2='VALIDATED' THEN now() ELSE NULL END WHERE upload_id=$1::uuid`,
   [id,status,JSON.stringify(check),JSON.stringify(coveredSources)]);
 return send({status:check.outcome||status,validation:check});
}

export async function POST(request){
 const a=await assertMenuAccess(['upload_income:shopee_id']);if(a.error)return a.error;
 let b;try{b=await request.json()}catch{return send({error:'Format permintaan tidak valid.'},400)}
 if(!b||!['start','chunk','finalize'].includes(b.action))return send({error:'Aksi tidak dikenal.'},400);
 const pool=getPool();
 let client;
 try{
  if(b.action==='start'){
   if(!validReceipt(b))return send({error:'Data dari sheet Penghasilan belum lengkap. Muat ulang halaman dan pilih file kembali.'},400);
   await pool.query(startSql,[b.hash,b.fileName,b.periodStart,b.periodEnd,b.orderCount,b.adjustmentCount,
     b.discrepancyCount,b.orderNet,b.adjustmentNet,SOURCE_POLICY]);
   const {rows}=await pool.query(`SELECT upload_id AS "uploadId",
    COALESCE(validation_result->>'outcome',validation_status) AS status,validation_result-'coveredSources' AS validation
    FROM erp.shopee_id_income_uploads WHERE file_sha256=$1`,[b.hash]);
   return send(rows[0]);
  }
  if(!uuid(b.uploadId))return send({error:'ID upload tidak valid.'},400);
  if(b.action==='chunk' && (!Array.isArray(b.rows)||b.rows.length<1||b.rows.length>300||!b.rows.every(validSourceRow)))
   return send({error:'Periksa sumber sheet, tanggal, nomor pesanan, dan rincian nominal pada batch.'},400);
  client=await pool.connect();
  await client.query('BEGIN');
  const {rows}=await client.query(`SELECT upload_id,validation_status,validation_result-'coveredSources' AS validation_result,
    expected_order_rows,expected_adjustment_rows,expected_shipping_discrepancy_rows,summary_released_net,summary_adjustment_total,
    release_period_start::text AS period_start,release_period_end::text AS period_end
    FROM erp.shopee_id_income_uploads WHERE upload_id=$1::uuid FOR UPDATE`,[b.uploadId]);
  const u=rows[0];
  let response;
  if(!u)response=send({error:'Upload tidak ditemukan.'},404);
  else if(u.validation_status==='VALIDATED'||u.validation_result?.outcome==='ALREADY_RECORDED'){
   response=b.action==='finalize'?send({status:u.validation_result.outcome||u.validation_status,validation:u.validation_result}):
     send({error:'Unggahan ini sudah selesai diproses.'},409);
  }else if(u.validation_result?.sourcePolicy!==SOURCE_POLICY){
   response=send({error:'Pilih ulang file untuk melanjutkan dengan data dari Penghasilan.'},409);
  }else if(b.action==='chunk'){
   const result=await client.query(insertRowsSql,[b.uploadId,JSON.stringify(b.rows)]);
   response=send({stored:result.rowCount});
  }else response=await finalize(client,u);
  await client.query('COMMIT');
  return response;
 }catch(e){
  if(client)await client.query('ROLLBACK').catch(()=>{});
  console.error('Shopee income upload',e.code);
  return send({error:'Gagal memproses upload. Silakan pilih file yang sama untuk melanjutkan.'},500);
 }finally{client?.release();}
}
