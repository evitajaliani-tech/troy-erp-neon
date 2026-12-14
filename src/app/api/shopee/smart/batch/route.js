import {getPool} from '../../../../../lib/db.js';
import {assertAdmin} from '../../../../../lib/guards.js';
import {createHash} from 'node:crypto';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const respond=(value,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store'}});
const originalPattern=/^Order\.all\.(\d{8})_(\d{8})(?:_part_(\d+)_of_(\d+))?\.xlsx$/i;
const validSha=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
function validate(manifest){
  if(!Array.isArray(manifest)||manifest.length<2||manifest.length>24)throw Error('Pilih 2–24 file part dari satu periode.');
  let group='',total=null,count=0;
  const seen=new Set();
  const parts=manifest.map(entry=>{
    if(!entry||typeof entry!=='object')throw Error('Data part tidak valid.');
    const name=String(entry.name||'').trim();
    const match=originalPattern.exec(name);
    if(!match||!match[3]||!match[4])throw Error('Semua file harus memiliki nama _part_N_of_M.xlsx');
    const period=match[1]+'_'+match[2],part=Number(match[3]),of=Number(match[4]);
    if(!group)group=period;
    if(period!==group)throw Error('Periode tanggal semua file part harus sama.');
    if(total===null)total=of;
    if(of!==total||of<2||of>24||part<1||part>of)throw Error('Jumlah part pada nama file tidak konsisten.');
    if(seen.has(part))throw Error('Part '+part+' dipilih lebih dari sekali.');
    seen.add(part);
    const sha256=String(entry.sha256||'').toLowerCase();
    const totalRows=Number(entry.totalRows);
    if(!validSha(sha256)||!Number.isSafeInteger(totalRows)||totalRows<1||totalRows>25000)throw Error('Ukuran, checksum atau baris file '+name+' tidak valid.');
    count+=totalRows;
    return {name,sha256,totalRows,part,of};
  }).sort((a,b)=>a.part-b.part);
  if(manifest.length!==total||parts.some((x,i)=>x.part!==i+1))throw Error('Belum lengkap. Pilih semua Part 1 sampai Part '+total+' sebelum lanjut.');
  if(count>100000)throw Error('Maksimal 100.000 baris per grup part; pecah ekspor ke periode yang lebih pendek.');
  const payload=parts.map(x=>({name:x.name,sha256:x.sha256,totalRows:x.totalRows}));
  const groupHash=createHash('sha256').update(JSON.stringify(payload)).digest('hex');
  const generatedName='Order.all.'+group+'.xlsx';
  return {parts,groupHash,generatedName,count};
}
export async function POST(request){
  const admin=await assertAdmin();
  if(admin.error)return admin.error;
  if(!process.env.DATABASE_URL)return respond({error:'Koneksi Neon belum tersedia.'},503);
  let body;
  try{body=await request.json()}catch{return respond({error:'Permintaan tidak valid.'},400)}
  if(body?.action!=='start-batch')return respond({error:'Aksi batch tidak dikenal.'},400);
  try{
    const batch=validate(body.parts);
    if(batch.groupHash!==body.combinedSha256)return respond({error:'Checksum gabungan tidak cocok.'},400);
    const db=getPool();
    const duplicate=await db.query("SELECT id FROM erp.shopee_id_import_files WHERE file_sha256=$1 AND import_status='imported' LIMIT 1",[batch.groupHash]);
    if(duplicate.rowCount)return respond({alreadyImported:true,message:'Gabungan seluruh file part yang sama sudah pernah disimpan. Gunakan ekspor terbaru untuk memperbarui status.'});
    const created=await db.query(
      "INSERT INTO erp.shopee_id_upload_jobs(uploaded_by,file_name,file_sha256,total_rows,chunk_size,status,source_part_manifest) VALUES($1,$2,$3,$4,200,'uploading',$5::jsonb) RETURNING id,chunk_size",
      [admin.email,batch.generatedName,batch.groupHash,batch.count,JSON.stringify(batch.parts)]
    );
    return respond({jobId:created.rows[0].id,chunkSize:created.rows[0].chunk_size,partCount:batch.parts.length,totalRows:batch.count});
  }catch(e){
    console.error('TROY_SMART_BATCH_START',e?.code||'validation',e?.message||'error');
    return respond({error:e?.message||'Tidak dapat memulai Smart Import Multi-Part.'},400);
  }
}
