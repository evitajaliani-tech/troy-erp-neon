import {startShopeeUpload} from '../../../../lib/shopee-upload-session.mjs';
import {getPool} from '../../../../lib/db.js';
import {refreshMarketplaceSummary} from '../../../../lib/marketplace-summary.mjs';
import {assertAdmin} from '../../../../lib/guards.js';
import {HEADERS} from '../../../../lib/columns.js';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=300;
const send=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
const trim=x=>String(x??'').trim();
const q=x=>"'"+x.replaceAll("'","''")+"'";
const val=(key,alias='g')=>"NULLIF(NULLIF(BTRIM("+alias+".v->>"+q(key)+"),''),'-')";
const n=(key,alias='g')=>"NULLIF(REPLACE(REPLACE(REGEXP_REPLACE("+val(key,alias)+",'[^0-9,.-]','','g'),'.',''),',','.'),'')::numeric(18,2)";
const i=(key,alias='g')=>"NULLIF(REGEXP_REPLACE("+val(key,alias)+",'[^0-9-]','','g'),'')::integer";
const t=(key,alias='g')=>val(key,alias)+"::timestamp";
const productKeys=['SKU Induk','Nama Produk','Nomor Referensi SKU','Nama Variasi','Harga Awal','Harga Setelah Diskon','Jumlah','Returned quantity','Subtotal Pesanan','Total Diskon','Diskon Dari Penjual','Diskon Dari Shopee','Berat Produk','Status Pembatalan/ Pengembalian','Paket Diskon','Paket Diskon (Diskon dari Shopee)','Paket Diskon (Diskon dari Penjual)','Potongan Koin Shopee','Diskon Kartu Kredit'];
const productSignature=alias=>'jsonb_build_array('+productKeys.map(k=>alias+'->>'+q(k)).join(',')+')';
function rank(alias){
 const x='LOWER('+alias+'.source_status)';
 // A submitted cancellation is not a final cancellation; an order can legitimately resume shipping.
 return "CASE WHEN "+x+" LIKE '%pembatalan diajukan%' OR "+x+" LIKE '%pengajuan pembatalan%' OR "+x+" LIKE '%cancel request%' THEN 3 WHEN "+x+" LIKE '%batal%' OR "+x+" LIKE '%cancelled%' OR "+x+" LIKE '%canceled%' THEN 7 WHEN "+x+" LIKE '%selesai%' OR "+x+" LIKE '%completed%' THEN 6 WHEN "+x+" LIKE '%pesanan diterima%' OR "+x+" LIKE '%delivered%' THEN 5 WHEN "+x+" LIKE '%telah dikirim%' OR "+x+" LIKE '%sedang dikirim%' OR "+x+" LIKE '%shipped%' THEN 4 WHEN "+x+" LIKE '%perlu dikirim%' THEN 2 ELSE 1 END";
}
function parseName(name){
 const x=name.match(/^Order\.all\.(\d{8})_(\d{8})(?:_part_(\d+)_of_(\d+))?\.xlsx$/i);
 if(!x)throw Error('Nama file harus sesuai format Order.all.YYYYMMDD_YYYYMMDD[_part_N_of_M].xlsx');
 return {from:x[1].slice(0,4)+'-'+x[1].slice(4,6)+'-'+x[1].slice(6),to:x[2].slice(0,4)+'-'+x[2].slice(4,6)+'-'+x[2].slice(6),part:x[3]?Number(x[3]):null,parts:x[4]?Number(x[4]):null};
}
function validateRow(row){
 const v=row?.values;
 if(!Number.isInteger(row?.rowNumber)||row.rowNumber<2||!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length!==HEADERS.length||HEADERS.some(k=>!(k in v)))throw Error('Format Excel Shopee ID 50 kolom tidak cocok.');
 if(!/^[A-Za-z0-9-]{8,50}$/.test(trim(v['No. Pesanan'])))throw Error('Nomor pesanan tidak valid pada baris '+row.rowNumber);
 if(!trim(v['Status Pesanan'])||!/^\d{4}-\d{2}-\d{2}/.test(trim(v['Waktu Pesanan Dibuat'])))throw Error('Status atau tanggal pesanan tidak valid pada baris '+row.rowNumber);
 const qty=Number(trim(v['Jumlah'])),returned=Number(trim(v['Returned quantity'])||0);
 if(!Number.isSafeInteger(qty)||qty<1||!Number.isSafeInteger(returned)||returned<0)throw Error('Jumlah atau retur tidak valid pada baris '+row.rowNumber);
}
async function prepare(client,job){
 const expected=Math.ceil(job.total_rows/job.chunk_size);
 const chunks=(await client.query("SELECT COUNT(*)::integer AS n,COALESCE(SUM(jsonb_array_length(rows)),0)::integer AS rows,MIN(chunk_index) AS min,MAX(chunk_index) AS max FROM erp.shopee_id_upload_chunks WHERE job_id=$1",[job.id])).rows[0];
 if(chunks.n!==expected||chunks.rows!==job.total_rows||chunks.min!==0||chunks.max!==expected-1)throw Error('Upload file belum lengkap: '+chunks.n+'/'+expected+' bagian diterima.');
 await client.query("CREATE TEMP TABLE si_source ON COMMIT DROP AS SELECT (r.val->>'rowNumber')::integer AS rn,r.val->'values' AS v,r.val->'values'->>'No. Pesanan' AS order_no FROM erp.shopee_id_upload_chunks c CROSS JOIN LATERAL jsonb_array_elements(c.rows) AS r(val) WHERE c.job_id=$1",[job.id]);
 const rows=(await client.query("SELECT COUNT(*)::integer AS n,COUNT(DISTINCT rn)::integer AS unique_rows,COUNT(*) FILTER (WHERE order_no IS NULL OR BTRIM(order_no)='')::integer AS missing FROM si_source")).rows[0];
 if(rows.n!==job.total_rows||rows.unique_rows!==job.total_rows||rows.missing)throw Error('Nomor baris atau nomor pesanan tidak lengkap.');
 await client.query("CREATE TEMP TABLE si_group ON COMMIT DROP AS SELECT order_no,COUNT(*)::integer AS lines,(jsonb_agg(v ORDER BY rn)->0) AS v,MAX(v->>'Status Pesanan') AS source_status,COUNT(DISTINCT v->>'Status Pesanan')::integer AS statuses,md5(jsonb_agg("+productSignature('v')+" ORDER BY rn)::text) AS items_hash FROM si_source GROUP BY order_no");
 const mismatch=(await client.query("SELECT order_no FROM si_group WHERE statuses<>1 LIMIT 1")).rows[0];
 if(mismatch)throw Error('Status tidak konsisten dalam pesanan '+mismatch.order_no);
 const oldRank=rank('o'),newRank=rank('g');
 const regression="(("+oldRank+"=7 AND "+newRank+"<>7) OR ("+oldRank+"=6 AND "+newRank+"<>6) OR ("+newRank+"<"+oldRank+"))";
 const diff=[
 "o.source_status IS DISTINCT FROM g.source_status",
 "o.tracking_no IS DISTINCT FROM "+val('No. Resi'),
 "o.cancellation_reason IS DISTINCT FROM "+val('Alasan Pembatalan'),
 "o.completed_at IS DISTINCT FROM COALESCE("+t('Waktu Pesanan Selesai')+",o.completed_at)",
 "o.shipping_arranged_at IS DISTINCT FROM COALESCE("+t('Waktu Pengiriman Diatur')+",o.shipping_arranged_at)",
 "oi.items_hash IS DISTINCT FROM g.items_hash",
 "COALESCE(am.seller_voucher_amount,0) IS DISTINCT FROM COALESCE("+n('Voucher Ditanggung Penjual')+",0)",
 "COALESCE(am.marketplace_voucher_amount,0) IS DISTINCT FROM COALESCE("+n('Voucher Ditanggung Shopee')+",0)",
 "COALESCE(am.marketplace_total_payment_amount,0) IS DISTINCT FROM COALESCE("+n('Total Pembayaran')+",0)"
 ];
 const sql="CREATE TEMP TABLE si_class ON COMMIT DROP AS SELECT g.order_no,g.v,g.lines,g.source_status,g.items_hash,o.source_status AS old_status,o.ordered_at AS old_ordered,o.last_synced_at AS old_synced,oi.items_hash AS old_items_hash,(o.order_no IS NOT NULL AND oi.items_hash IS DISTINCT FROM g.items_hash) AS items_changed,CASE WHEN o.order_no IS NULL THEN 'new' WHEN o.ordered_at IS DISTINCT FROM ("+t('Waktu Pesanan Dibuat')+") THEN 'invalid' WHEN "+regression+" THEN 'conflict' WHEN "+diff.join(' OR ')+" THEN 'changed' ELSE 'unchanged' END AS action FROM si_group g LEFT JOIN erp.shopee_id_orders o ON o.order_no=g.order_no LEFT JOIN erp.shopee_id_order_amounts am ON am.order_no=g.order_no LEFT JOIN LATERAL (SELECT md5(jsonb_agg("+productSignature('ir.original_columns')+" ORDER BY it.line_index)::text) AS items_hash FROM erp.shopee_id_order_items it JOIN erp.shopee_id_import_rows ir ON ir.import_file_id=it.source_file_id AND ir.excel_row_number=it.source_excel_row WHERE it.order_no=g.order_no) oi ON true";
 await client.query(sql);
 const summary=(await client.query("SELECT COUNT(*)::integer AS total,COUNT(*) FILTER(WHERE action='new')::integer AS new,COUNT(*) FILTER(WHERE action='changed')::integer AS changed,COUNT(*) FILTER(WHERE action='unchanged')::integer AS unchanged,COUNT(*) FILTER(WHERE action='conflict')::integer AS conflict,COUNT(*) FILTER(WHERE action='invalid')::integer AS invalid,COALESCE(SUM(lines),0)::integer AS source_rows FROM si_class")).rows[0];
 const sample=(await client.query("SELECT order_no,old_status,source_status AS new_status,action,items_changed FROM si_class WHERE action<>'unchanged' ORDER BY CASE action WHEN 'invalid' THEN 0 WHEN 'conflict' THEN 1 WHEN 'changed' THEN 2 ELSE 3 END,order_no LIMIT 35")).rows;
 const hashes=(await client.query("SELECT md5(COALESCE(string_agg(order_no||':'||COALESCE(old_status,'')||':'||COALESCE(old_items_hash,'')||':'||action||':'||COALESCE(old_synced::text,''),'|' ORDER BY order_no),'')) AS snapshot_hash,md5(COALESCE(string_agg(order_no||':'||items_hash||':'||source_status,'|' ORDER BY order_no),'')) AS source_hash FROM si_class")).rows[0];
 return {summary,sample,...hashes};
}
async function apply(client,job,preview,approvedBy){
 const meta=parseName(job.file_name);
 const fileId=(await client.query("INSERT INTO erp.shopee_id_import_files(file_name,file_sha256,export_period_start,export_period_end,excel_sheet,source_line_count,source_order_count,import_status,part_no,part_total,export_group_key,validated_at) VALUES($1,$2,$3,$4,'orders',$5,$6,'validated',$7,$8,$9,now()) RETURNING id",[job.file_name,job.file_sha256,meta.from,meta.to,job.total_rows,preview.summary.total,meta.part,meta.parts,meta.from+'_'+meta.to])).rows[0].id;
 await client.query("INSERT INTO erp.shopee_id_import_rows(import_file_id,excel_row_number,order_no,original_columns) SELECT $1,rn,order_no,v FROM si_source",[fileId]);
 const order=[
 ['order_no','g.order_no'],['source_status',val('Status Pesanan')],['cancellation_reason',val('Alasan Pembatalan')],['cancellation_return_status',val('Status Pembatalan/ Pengembalian')],['tracking_no',val('No. Resi')],['shipping_option',val('Opsi Pengiriman')],['pickup_option',val('Antar ke counter/ pick-up')],['ship_before',t('Pesanan Harus Dikirimkan Sebelum (Menghindari keterlambatan)')],['shipping_arranged_at',t('Waktu Pengiriman Diatur')],['ordered_at',t('Waktu Pesanan Dibuat')],['paid_at',t('Waktu Pembayaran Dilakukan')],['completed_at',t('Waktu Pesanan Selesai')],['order_type',val('Tipe Pesanan')],['payment_method',val('Metode Pembayaran')],['total_payment',n('Total Pembayaran')],['estimated_shipping_cost',n('Perkiraan Ongkos Kirim')],['buyer_shipping_fee',n('Ongkos Kirim Dibayar oleh Pembeli')],['estimated_shipping_deduction',n('Estimasi Potongan Biaya Pengiriman')],['return_shipping_fee',n('Ongkos Kirim Pengembalian Barang')],['seller_voucher',n('Voucher Ditanggung Penjual')],['shopee_voucher',n('Voucher Ditanggung Shopee')],['cashback_coins',n('Cashback Koin')],['source_total_product_count',i('Jumlah Produk di Pesan')],['total_weight_raw',val('Total Berat')],['last_import_file_id','$1'],['last_synced_at','now()']
 ];
 const names=order.map(x=>x[0]);
 const updates=names.filter(x=>!['order_no','ordered_at'].includes(x)).map(x=>x+'='+(['source_status','cancellation_reason','cancellation_return_status','last_import_file_id','last_synced_at'].includes(x)?'EXCLUDED.'+x:'COALESCE(EXCLUDED.'+x+',erp.shopee_id_orders.'+x+')'));
 await client.query("INSERT INTO erp.shopee_id_orders("+names.join(',')+") SELECT "+order.map(x=>x[1]).join(',')+" FROM si_class g WHERE g.action IN ('new','changed') ON CONFLICT(order_no) DO UPDATE SET "+updates.join(','),[fileId]);
 await client.query("INSERT INTO erp.shopee_id_order_status_history(order_no,old_status,new_status,import_file_id) SELECT order_no,old_status,source_status,$1 FROM si_class WHERE action='changed' AND old_status IS DISTINCT FROM source_status",[fileId]);
 await client.query("DELETE FROM erp.shopee_id_order_items it USING si_class c WHERE it.order_no=c.order_no AND c.action='changed' AND c.items_changed");
 const items=[
 ['order_no','s.order_no'],['line_index','ROW_NUMBER() OVER(PARTITION BY s.order_no ORDER BY s.rn)'],['source_file_id','$1'],['source_excel_row','s.rn'],['parent_sku',val('SKU Induk','s')],['reference_sku',val('Nomor Referensi SKU','s')],['product_name',val('Nama Produk','s')],['variation_raw',val('Nama Variasi','s')],['normalized_size','erp.shopee_normalize_size('+val('Nama Variasi','s')+')'],['source_return_status',val('Status Pembatalan/ Pengembalian','s')],['quantity',i('Jumlah','s')],['returned_quantity','COALESCE('+i('Returned quantity','s')+',0)'],['initial_unit_price',n('Harga Awal','s')],['discounted_unit_price',n('Harga Setelah Diskon','s')],['line_subtotal',n('Subtotal Pesanan','s')],['line_discount',n('Total Diskon','s')],['seller_discount',n('Diskon Dari Penjual','s')],['shopee_discount',n('Diskon Dari Shopee','s')],['product_weight',val('Berat Produk','s')],['total_weight',val('Total Berat','s')],['package_discount_flag',val('Paket Diskon','s')],['package_discount_shopee',n('Paket Diskon (Diskon dari Shopee)','s')],['package_discount_seller',n('Paket Diskon (Diskon dari Penjual)','s')],['shopee_coin_discount',n('Potongan Koin Shopee','s')],['credit_card_discount',n('Diskon Kartu Kredit','s')],['source_row_fingerprint','md5(s.v::text)']
 ];
 await client.query("INSERT INTO erp.shopee_id_order_items("+items.map(x=>x[0]).join(',')+") SELECT "+items.map(x=>x[1]).join(',')+" FROM si_source s JOIN si_class g ON g.order_no=s.order_no WHERE g.action='new' OR (g.action='changed' AND g.items_changed)",[fileId]);
 const amounts=[['order_no','g.order_no'],['seller_voucher_amount',n('Voucher Ditanggung Penjual')],['coin_cashback_amount',n('Cashback Koin')],['marketplace_voucher_amount',n('Voucher Ditanggung Shopee')],['bundle_discount_flag_raw',val('Paket Diskon')],['bundle_marketplace_discount_amount',n('Paket Diskon (Diskon dari Shopee)')],['bundle_seller_discount_amount',n('Paket Diskon (Diskon dari Penjual)')],['shopee_coin_discount_amount',n('Potongan Koin Shopee')],['credit_card_discount_amount',n('Diskon Kartu Kredit')],['buyer_shipping_paid_amount',n('Ongkos Kirim Dibayar oleh Pembeli')],['estimated_shipping_deduction_amount',n('Estimasi Potongan Biaya Pengiriman')],['return_shipping_amount',n('Ongkos Kirim Pengembalian Barang')],['marketplace_total_payment_amount',n('Total Pembayaran')],['estimated_shipping_cost_amount',n('Perkiraan Ongkos Kirim')],['last_import_file_id','$1'],['updated_at','now()']];
 await client.query("INSERT INTO erp.shopee_id_order_amounts("+amounts.map(x=>x[0]).join(',')+") SELECT "+amounts.map(x=>x[1]).join(',')+" FROM si_class g WHERE g.action IN ('new','changed') ON CONFLICT(order_no) DO UPDATE SET "+amounts.map(x=>x[0]).filter(x=>x!=='order_no').map(x=>x+'=EXCLUDED.'+x).join(','),[fileId]);
 const rec=[['order_no','g.order_no'],['buyer_note',val('Catatan dari Pembeli')],['order_note_raw',val('Catatan')],['buyer_username',val('Username (Pembeli)')],['recipient_name',val('Nama Penerima')],['recipient_phone',val('No. Telepon')],['shipping_address',val('Alamat Pengiriman')],['city_district',val('Kota/Kabupaten')],['province',val('Provinsi')],['last_import_file_id','$1'],['updated_at','now()']];
 await client.query("INSERT INTO erp.shopee_id_order_recipients("+rec.map(x=>x[0]).join(',')+") SELECT "+rec.map(x=>x[1]).join(',')+" FROM si_class g WHERE g.action IN ('new','changed') ON CONFLICT(order_no) DO UPDATE SET "+rec.map(x=>x[0]).filter(x=>x!=='order_no').map(x=>x+'=COALESCE(EXCLUDED.'+x+',erp.shopee_id_order_recipients.'+x+')').join(','),[fileId]);
 await client.query("UPDATE erp.shopee_id_import_files SET import_status='imported',completed_at=now() WHERE id=$1",[fileId]);
 await client.query("UPDATE erp.shopee_id_upload_jobs SET status='imported',import_file_id=$2,completed_at=now() WHERE id=$1",[job.id,fileId]);
 await client.query("UPDATE erp.shopee_id_smart_previews SET confirmed_at=now(),import_file_id=$2,override_approved_by=$3,override_approved_at=CASE WHEN $3::text IS NOT NULL THEN now() ELSE NULL END,override_conflict_count=$4 WHERE job_id=$1",[job.id,fileId,approvedBy,preview.summary.conflict]);
 await client.query("DELETE FROM erp.shopee_id_upload_chunks WHERE job_id=$1",[job.id]);
 return fileId;
}
export async function POST(request){
 const admin=await assertAdmin();
 if(admin.error)return admin.error;
 if(!process.env.DATABASE_URL)return send({error:'Koneksi Neon belum tersedia.'},503);
 let body;
 try{body=await request.json()}catch{return send({error:'Format JSON tidak valid.'},400)}
 const action=trim(body?.action);
 try{
  const pool=getPool();
  if(action==='start'){
   const fileName=trim(body.fileName),sha=trim(body.sha256).toLowerCase(),total=Number(body.totalRows);
   parseName(fileName);
   if(!/^[a-f0-9]{64}$/.test(sha))throw Error('SHA256 file tidak valid.');
   if(!Number.isSafeInteger(total)||total<1||total>25000)throw Error('File harus berisi 1–25.000 baris, gunakan part untuk file lebih besar.');
   return send(await startShopeeUpload(pool,{owner:admin.email,fileName,sha,total}));
  }
  if(!/^[0-9a-f-]{36}$/i.test(trim(body.jobId)))throw Error('Sesi upload tidak valid.');
  if(action==='chunk'){
   const job=(await pool.query("SELECT total_rows,chunk_size,status FROM erp.shopee_id_upload_jobs WHERE id=$1 AND uploaded_by=$2",[body.jobId,admin.email])).rows[0];
   if(!job||job.status!=='uploading')throw Error('Sesi upload tidak aktif.');
   const idx=Number(body.index),rows=body.rows;
   if(!Number.isInteger(idx)||idx<0||idx>=Math.ceil(job.total_rows/job.chunk_size)||!Array.isArray(rows)||!rows.length||rows.length>job.chunk_size)throw Error('Jumlah atau indeks part tidak valid.');
   rows.forEach(validateRow);
   if(rows.some((r,k)=>r.rowNumber!==2+idx*job.chunk_size+k))throw Error('Nomor baris chunk tidak berurutan.');
   // Serialize late retries against preview/confirmation on the same job.
   const saved=await pool.query(`
    WITH active AS (
     SELECT id FROM erp.shopee_id_upload_jobs
     WHERE id=$1 AND uploaded_by=$2 AND status='uploading' FOR UPDATE
    )
    INSERT INTO erp.shopee_id_upload_chunks(job_id,chunk_index,rows)
    SELECT id,$3,$4::jsonb FROM active
    ON CONFLICT(job_id,chunk_index) DO UPDATE SET rows=EXCLUDED.rows`,
    [body.jobId,admin.email,idx,JSON.stringify(rows)]);
   if(!saved.rowCount)return send({error:'Sesi upload sudah tidak aktif.'},409);
   return send({received:true,index:idx});
  }
  if(action==='preview'||action==='confirm'){
   const client=await pool.connect();
   try{
    await client.query('BEGIN');
    await client.query("SET LOCAL statement_timeout='240s'");
    const j=(await client.query("SELECT * FROM erp.shopee_id_upload_jobs WHERE id=$1 AND uploaded_by=$2 FOR UPDATE",[body.jobId,admin.email])).rows[0];
    if(!j||j.status!=='uploading')throw Error('Sesi upload tidak ditemukan atau sudah diimpor.');
    const preview=await prepare(client,j);
    if(action==='preview'){
      const {rows:[stamp]}=await client.query("INSERT INTO erp.shopee_id_smart_previews(job_id,snapshot_hash,source_hash,summary,changes_sample) VALUES($1,$2,$3,$4::jsonb,$5::jsonb) ON CONFLICT(job_id) DO UPDATE SET snapshot_hash=EXCLUDED.snapshot_hash,source_hash=EXCLUDED.source_hash,summary=EXCLUDED.summary,changes_sample=EXCLUDED.changes_sample,created_at=now(),confirmed_at=NULL,import_file_id=NULL,override_approved_by=NULL,override_approved_at=NULL,override_conflict_count=0 RETURNING extract(epoch from created_at)::text AS version",[j.id,preview.snapshot_hash,preview.source_hash,JSON.stringify(preview.summary),JSON.stringify(preview.sample)]);
      await client.query('COMMIT');
      return send({previewReady:true,previewVersion:stamp.version,summary:preview.summary,changes:preview.sample,hasConflicts:preview.summary.conflict>0,hasInvalid:preview.summary.invalid>0});
    }
    const saved=(await client.query("SELECT snapshot_hash,source_hash,extract(epoch from created_at)::text AS version FROM erp.shopee_id_smart_previews WHERE job_id=$1 FOR UPDATE",[j.id])).rows[0];
    if(!saved)throw Error('Jalankan Pratinjau sebelum mengonfirmasi.');
    if(saved.version!==body.previewVersion){
     const e=Error('Pratinjau sudah diperbarui. Klik Periksa Ulang sebelum menyimpan.');
     e.status=409;throw e;
    }
    if(saved.snapshot_hash!==preview.snapshot_hash||saved.source_hash!==preview.source_hash){const e=Error('Data pesanan berubah sejak pratinjau. Klik Periksa Ulang.');e.status=409;throw e}
    if(preview.summary.invalid>0){const e=Error('Terdapat '+preview.summary.invalid+' nomor pesanan dengan tanggal pembuatan berbeda. Konflik identitas tidak boleh ditimpa.');e.status=409;throw e}
    const force=body.overrideConflicts===true&&body.overrideAcknowledged===true;
    if(preview.summary.conflict>0&&!force){const e=Error('Ada '+preview.summary.conflict+' konflik status. Centang persetujuan override untuk mengonfirmasi, atau periksa ulang.');e.status=409;throw e}
    if(preview.summary.conflict>0&&force){
       await client.query("UPDATE si_class SET action='changed' WHERE action='conflict'");
    }
    const fileId=await apply(client,j,preview,force&&preview.summary.conflict>0?admin.email:null);
    await client.query('COMMIT');
    const reporting=await refreshMarketplaceSummary(pool,client);
    return send({saved:true,importFileId:fileId,summary:preview.summary,overriddenConflicts:force?preview.summary.conflict:0,reportingUpdated:reporting.refreshed});
   }catch(e){try{await client.query('ROLLBACK')}catch{}throw e}
   finally{client.release()}
  }
  return send({error:'Aksi Smart Import tidak dikenal'},400);
 }catch(e){
  console.error('TROY_SMART_IMPORT',action,e?.code||'unknown',e?.message||'unknown');
  return send({error:e?.message||'Smart Import gagal tanpa mengubah data utama'},e?.status||400);
 }
}
