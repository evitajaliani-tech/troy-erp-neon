import {getPool} from '../../../../lib/db.js';
import {assertMenuAccess} from '../../../../lib/guards.js';
import {detectTTChannel,getFinanceIdentity,parseTTMoney,normalizeTTHeader} from '../../../../lib/tt-tp-finance-source.mjs';

export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private,no-store'}});
const validUuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(v);
const scopes=new Set(['MIXED','TIKTOK_ID','TOKOPEDIA']);
const nameOk=s=>typeof s==='string'&&s.length>0&&s.length<=180&&!/[\x00-\x1f]/.test(s);
const headerOk=s=>typeof s==='string'&&s.trim().length>0&&s.length<=320&&!s.includes('\0');
const rowPayloadLimit=1400000;

function checkManifest(manifest,expectedRows){
 if(!Array.isArray(manifest)||!manifest.length||manifest.length>40)throw Error('Jumlah sheet tidak valid.');
 const names=new Set();
 let sum=0;
 for(const m of manifest){
   if(!m||!nameOk(m.sheetName)||names.has(m.sheetName))throw Error('Nama sheet duplikat atau tidak valid.');
   names.add(m.sheetName);
   if(!Number.isInteger(m.headerRow)||m.headerRow<1||m.headerRow>40)throw Error('Baris header tidak valid.');
   if(!Number.isInteger(m.rowCount)||m.rowCount<1||m.rowCount>200000)throw Error('Jumlah baris sheet tidak valid.');
   if(!Array.isArray(m.headers)||m.headers.length<3||m.headers.length>180||m.headers.some(h=>!headerOk(h)))throw Error('Header file tidak valid.');
   if(new Set(m.headers.map(normalizeTTHeader)).size!==m.headers.length)throw Error('Header duplikat tidak bisa disimpan.');
   sum+=m.rowCount;
 }
 if(sum!==expectedRows||sum>200000)throw Error('Total baris file tidak cocok dengan jumlah sheet.');
 return manifest;
}
async function getUpload(pool,uploadId){
 const {rows}=await pool.query('SELECT * FROM erp.tt_tp_finance_uploads WHERE upload_id=$1',[uploadId]);
 return rows[0]||null;
}
export async function GET(){
 const auth=await assertMenuAccess(['upload_income:tt_tp']);if(auth.error)return auth.error;
 try{
   const {rows}=await getPool().query(`
     SELECT u.upload_id,u.file_name,u.source_scope,u.upload_status,u.expected_rows,
       u.created_at,u.finalized_at,u.channel_summary,u.sheet_manifest,
       (SELECT count(*)::int FROM erp.tt_tp_finance_import_rows r WHERE r.upload_id=u.upload_id) AS stored_rows
     FROM erp.tt_tp_finance_uploads u
     ORDER BY u.created_at DESC LIMIT 35
   `);
   return reply({uploads:rows,source:'TIKTOK_TOKOPEDIA_ID',readyForReporting:false});
 }catch(e){console.error('tt-tp finance uploads list',e?.code||e?.message);return reply({error:'Riwayat upload pencairan belum bisa dimuat.'},503);}
}

export async function POST(request){
 const auth=await assertMenuAccess(['upload_income:tt_tp']);if(auth.error)return auth.error;
 let body;
 try{body=await request.json();}catch{return reply({error:'Format permintaan tidak valid.'},400);}
 const pool=getPool(),action=body?.action;
 try{
 if(action==='start'){
   const {hash,fileName,fileSize,sourceScope,manifest,expectedRows}=body;
   if(!/^[a-f0-9]{64}$/.test(hash||'')||!nameOk(fileName)||!Number.isInteger(fileSize)||fileSize<1||fileSize>60*1024*1024) return reply({error:'Identitas atau ukuran file tidak valid.'},400);
   if(!scopes.has(sourceScope))return reply({error:'Pilihan channel tidak valid.'},400);
   checkManifest(manifest,expectedRows);
   await pool.query(`
     INSERT INTO erp.tt_tp_finance_uploads
       (file_sha256,file_name,file_size_bytes,source_scope,sheet_manifest,expected_rows,uploaded_by)
     VALUES($1,$2,$3,$4,$5::jsonb,$6,$7)
     ON CONFLICT(file_sha256) DO NOTHING
   `,[hash,fileName,fileSize,sourceScope,JSON.stringify(manifest),expectedRows,auth.email]);
   const {rows}=await pool.query('SELECT upload_id,upload_status,expected_rows,source_scope FROM erp.tt_tp_finance_uploads WHERE file_sha256=$1',[hash]);
   const u=rows[0];
   if(!u)return reply({error:'Gagal membuat sesi upload.'},503);
   if(Number(u.expected_rows)!==expectedRows||u.source_scope!==sourceScope)
     return reply({error:'File identik sudah memiliki konfigurasi upload berbeda. Gunakan pengaturan channel awalnya.'},409);
   return reply({uploadId:u.upload_id,status:u.upload_status,duplicate:u.upload_status==='NEEDS_MAPPING',expectedRows:Number(u.expected_rows),readyForReporting:false});
 }
 if(action==='chunk'){
   const {uploadId,rows}=body;
   if(!validUuid(uploadId)||!Array.isArray(rows)||rows.length<1||rows.length>120)
     return reply({error:'Batch atau upload ID tidak valid.'},400);
   if(JSON.stringify(rows).length>rowPayloadLimit)
     return reply({error:'Batch terlalu besar. Kurangi jumlah baris per batch.'},413);
   const upload=await getUpload(pool,uploadId);
   if(!upload)return reply({error:'Sesi upload tidak ditemukan.'},404);
   if(upload.upload_status!=='STAGING')return reply({error:'File sudah tersimpan. Data tidak boleh diubah tanpa versi file baru.'},409);
   const sheetMap=new Map(upload.sheet_manifest.map(x=>[x.sheetName,x]));
   const normalized=[],seen=new Set();
   for(const row of rows){
     if(!row||typeof row.sheetName!=='string'||!Number.isInteger(row.rowNumber)||row.rowNumber<1||!row.cells||typeof row.cells!=='object'||Array.isArray(row.cells))
       return reply({error:'Format baris sumber tidak valid.'},400);
     const sheet=sheetMap.get(row.sheetName);
     if(!sheet||row.rowNumber<=sheet.headerRow||row.rowNumber>400000)
       return reply({error:'Baris tidak cocok dengan manifest sheet.'},400);
     const id=row.sheetName+':'+row.rowNumber;
     if(seen.has(id))return reply({error:'Batch berisi duplikat posisi baris.'},400);
     seen.add(id);
     const keys=Object.keys(row.cells);
     if(keys.length>180||JSON.stringify(row.cells).length>100000||keys.some(k=>!sheet.headers.includes(k)))
       return reply({error:'Kolom sumber tidak cocok dengan header.'},400);
     let identity,sourceChannel;
     try{identity=getFinanceIdentity(row.cells);sourceChannel=detectTTChannel(row.cells,upload.source_scope);}
     catch(e){return reply({error:'Sheet '+row.sheetName+' baris '+row.rowNumber+': '+e.message},400);}
     const gross=parseTTMoney(row.cells['Total Pendapatan']);
     const fees=parseTTMoney(row.cells['Total Biaya']);
     const adjustment=parseTTMoney(row.cells['Jumlah penyesuaian']);
     const refund=parseTTMoney(row.cells['Total pengembalian dana setelah diskon']);
     const net=parseTTMoney(row.cells['Jumlah penyelesaian pembayaran']);
     if([gross,fees,adjustment,refund,net].some(x=>!Number.isFinite(x))||Math.abs(net-gross-fees-adjustment)>0.01)
       return reply({error:'Sheet '+row.sheetName+' baris '+row.rowNumber+': nominal tidak cocok.'},400);
     normalized.push({sheetName:row.sheetName,rowNumber:row.rowNumber,cells:row.cells,sourceChannel,...identity,gross,fees,adjustment,refund,net});
   }
   const {rowCount}=await (async()=>{
     const result=await pool.query(`
       INSERT INTO erp.tt_tp_finance_import_rows
         (upload_id,sheet_name,excel_row_number,order_no,source_channel,raw_cells,
          source_transaction_id,related_order_no,source_transaction_type,record_kind,
          gross_amount,fee_amount,adjustment_amount,refund_amount,net_amount)
       SELECT $1::uuid,s."sheetName",s."rowNumber",s."orderNo",s."sourceChannel",s.cells,
          s."transactionId",s."relatedOrderNo",s."transactionType",s."recordKind",
          s.gross,s.fees,s.adjustment,s.refund,s.net
       FROM jsonb_to_recordset($2::jsonb) AS s(
         "sheetName" text,"rowNumber" integer,cells jsonb,"orderNo" text,"sourceChannel" text,
         "transactionId" text,"relatedOrderNo" text,"transactionType" text,"recordKind" text,
         gross numeric,fees numeric,adjustment numeric,refund numeric,net numeric)
       ON CONFLICT(upload_id,sheet_name,excel_row_number) DO NOTHING
     `,[uploadId,JSON.stringify(normalized)]);
     return result;
   })();
   return reply({status:'STAGING',inserted:rowCount});
 }
 if(action==='finalize'){
   if(!validUuid(body.uploadId))return reply({error:'Upload ID tidak valid.'},400);
   const client=await pool.connect();
   try{
     await client.query('BEGIN');
     const {rows}=await client.query('SELECT * FROM erp.tt_tp_finance_uploads WHERE upload_id=$1 FOR UPDATE',[body.uploadId]);
     const u=rows[0];
     if(!u){await client.query('ROLLBACK');return reply({error:'Sesi upload tidak ditemukan.'},404);}
     if(u.upload_status==='NEEDS_MAPPING'){await client.query('COMMIT');return reply({status:u.upload_status,readyForReporting:false,channelSummary:u.channel_summary});}
     // Unambiguous existing master orders can identify their channel without
     // assuming which marketplace owns a shared Seller Center transaction.
     await client.query(`
       UPDATE erp.tt_tp_finance_import_rows r
       SET source_channel=m.channel_code
       FROM (
         SELECT order_no,MIN(channel_code) AS channel_code
         FROM erp.marketplace_orders
         WHERE channel_code IN ('TIKTOK_ID','TOKOPEDIA')
         GROUP BY order_no
         HAVING COUNT(DISTINCT channel_code)=1
       ) m
       WHERE r.upload_id=$1 AND r.source_channel IS NULL AND r.order_no=m.order_no
     `,[body.uploadId]);
     const {rows:stats}=await client.query(`
       SELECT count(*)::int AS n,
         count(*) FILTER(WHERE source_channel='TIKTOK_ID')::int AS tiktok,
         count(*) FILTER(WHERE source_channel='TOKOPEDIA')::int AS tokopedia,
         count(*) FILTER(WHERE source_channel IS NULL)::int AS unresolved,
         count(*) FILTER(WHERE order_no IS NOT NULL)::int AS with_order,
         count(*) FILTER(WHERE record_kind='ORDER')::int AS order_rows,
         count(*) FILTER(WHERE record_kind='ORDER_ADJUSTMENT')::int AS order_adjustments,
         count(*) FILTER(WHERE record_kind='NON_ORDER')::int AS non_order,
         count(*) FILTER(WHERE record_kind='UNRESOLVED')::int AS needs_review
       FROM erp.tt_tp_finance_import_rows WHERE upload_id=$1
     `,[body.uploadId]);
     if(stats[0].n!==u.expected_rows){await client.query('ROLLBACK');return reply({error:'Data belum lengkap: '+stats[0].n+' dari '+u.expected_rows+' baris. Lanjutkan upload.'},409);}
     const {rows:perSheet}=await client.query(`
       SELECT sheet_name,count(*)::int AS rows FROM erp.tt_tp_finance_import_rows
       WHERE upload_id=$1 GROUP BY sheet_name
     `,[body.uploadId]);
     const counts=new Map(perSheet.map(x=>[x.sheet_name,x.rows]));
     for(const sheet of u.sheet_manifest){
       if(counts.get(sheet.sheetName)!==sheet.rowCount){await client.query('ROLLBACK');return reply({error:'Jumlah baris sheet '+sheet.sheetName+' belum cocok.'},409);}
     }
     const {rows:matched}=await client.query(`
       SELECT COUNT(*)::int AS n FROM erp.tt_tp_finance_import_rows r
       JOIN erp.marketplace_orders o ON o.channel_code=r.source_channel AND o.order_no=r.order_no
       WHERE r.upload_id=$1
     `,[body.uploadId]);
     const {rows:statusRows}=await client.query(`
       SELECT match_status,COUNT(*)::int AS row_count,COALESCE(SUM(net_amount),0)::numeric AS net_amount
       FROM erp.v_tt_tp_income_mapping_v1 WHERE upload_id=$1
       GROUP BY match_status
     `,[body.uploadId]);
     const statusBreakdown=Object.fromEntries(statusRows.map(x=>[x.match_status,{
       rows:Number(x.row_count),netAmount:String(x.net_amount)
     }]));
     const channelSummary={...stats[0],matchedOrderRows:matched[0].n,statusBreakdown};
     const {rows:incomplete}=await client.query(`
       SELECT count(*)::int AS missing FROM erp.tt_tp_finance_import_rows
       WHERE upload_id=$1 AND (record_kind IS NULL OR source_transaction_id IS NULL OR net_amount IS NULL)
     `,[body.uploadId]);
     if(incomplete[0].missing>0){await client.query('ROLLBACK');
       return reply({error:'Terdapat baris mapping belum lengkap. Periksa file dan ulangi upload.'},409);}
     const headerReview={
       requiresMapping:true,
       message:'File sumber tersimpan dan klasifikasi ID terkait sudah dihitung. Data belum diposting ke laporan; periksa status cocok master, di luar periode, non-pesanan, dan belum cocok master.',
       sheets:u.sheet_manifest.map(s=>({sheetName:s.sheetName,headers:s.headers,headerRow:s.headerRow,rowCount:s.rowCount}))
     };
     await client.query(`
       UPDATE erp.tt_tp_finance_uploads SET upload_status='NEEDS_MAPPING',
       channel_summary=$2::jsonb,header_review=$3::jsonb,finalized_at=now()
       WHERE upload_id=$1
     `,[body.uploadId,JSON.stringify(channelSummary),JSON.stringify(headerReview)]);
     await client.query('COMMIT');
     return reply({status:'NEEDS_MAPPING',readyForReporting:false,channelSummary,expectedRows:u.expected_rows});
   }catch(e){await client.query('ROLLBACK');throw e;}
   finally{client.release();}
 }
 return reply({error:'Aksi upload tidak dikenal.'},400);
 }catch(e){console.error('tt-tp finance import',action,e?.code||e?.message);return reply({error:'Gagal memproses upload pencairan. Periksa file dan koneksi lalu coba kembali.'},503);}
}
