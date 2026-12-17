// Single files and multi-part exports share one retry path. The lock only
// covers session selection, never Excel parsing or the transfer itself.
export async function startShopeeUpload(pool,{owner,fileName,sha,total,parts=null}){
 const client=await pool.connect();
 try{
  await client.query('BEGIN');
  await client.query("SELECT pg_advisory_xact_lock(hashtextextended('shopee-upload:' || $1::text,0))",[sha]);
  const {rows:[pending]}=await client.query(`
   SELECT id,chunk_size FROM erp.shopee_id_upload_jobs
   WHERE uploaded_by=$1 AND file_sha256=$2 AND status='uploading'
    AND import_file_id IS NULL AND completed_at IS NULL
    AND file_name=$3 AND total_rows=$4 AND source_part_manifest IS NOT DISTINCT FROM $5::jsonb
   ORDER BY created_at DESC,id LIMIT 1 FOR UPDATE`,
   [owner,sha,fileName,total,JSON.stringify(parts??[])]);

  // Check again after taking the row lock in case a confirmation just finished.
  const imported=await client.query(
   "SELECT 1 FROM erp.shopee_id_import_files WHERE file_sha256=$1 AND import_status='imported' LIMIT 1",[sha]);
  if(imported.rowCount){
   await client.query('COMMIT');
   return {alreadyImported:true,message:'File identik sudah pernah diimpor. Gunakan file ekspor terbaru untuk pembaruan.'};
  }
  const job=pending||(await client.query(`
   INSERT INTO erp.shopee_id_upload_jobs
    (uploaded_by,file_name,file_sha256,total_rows,chunk_size,status,source_part_manifest)
   VALUES ($1,$2,$3,$4,200,'uploading',$5::jsonb) RETURNING id,chunk_size`,
   [owner,fileName,sha,total,JSON.stringify(parts??[])])).rows[0];
  const received=pending?(await client.query(`
   SELECT chunk_index FROM erp.shopee_id_upload_chunks
   WHERE job_id=$1 AND chunk_index>=0 AND chunk_index*$2::int<$3::int
    AND jsonb_array_length(rows)=LEAST($2::int,$3::int-chunk_index*$2::int)
   ORDER BY chunk_index`,[job.id,job.chunk_size,total])).rows.map(r=>r.chunk_index):[];
  await client.query('COMMIT');
  return {jobId:job.id,chunkSize:job.chunk_size,received,
   ...(parts?{partCount:parts.length,totalRows:total}:{})};
 }catch(e){
  await client.query('ROLLBACK').catch(()=>{});
  throw e;
 }finally{
  client.release();
 }
}
