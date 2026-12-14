import {getPool} from '../../../lib/db.js';
import {assertAdmin} from '../../../lib/guards.js';
import {HEADERS} from '../../../lib/columns.js';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=300;
const reply=(payload,status=200)=>Response.json(payload,{status,headers:{'Cache-Control':'no-store'}});
const fail=(status,msg)=>reply({error:msg},status);
const str=x=>x==null?'':String(x).trim();
const col=k=>"'"+String(k).replaceAll("'","''")+"'";
const value=k=>"NULLIF(NULLIF(btrim(v->>"+col(k)+"),''),'-')";
const number=k=>"NULLIF(REPLACE(REPLACE(REGEXP_REPLACE("+value(k)+",'[^0-9,.-]','','g'),'.',''),',','.'),'')::numeric(18,2)";
const integer=k=>"NULLIF(REGEXP_REPLACE("+value(k)+",'[^0-9-]','','g'),'')::int";
const date=k=>value(k)+"::timestamp";
const nullable=k=>value(k);
function checkRow(row){
 const v=row?.values;
 if(!v||typeof v!=='object'||Array.isArray(v)||HEADERS.some(k=>!(k in v))||Object.keys(v).length!==HEADERS.length)throw Error('Struktur 50 kolom Shopee ID tidak cocok');
 if(!/^[a-zA-Z0-9-]{8,50}$/.test(str(v['No. Pesanan'])))throw Error('Nomor pesanan tidak valid');
 if(!str(v['Status Pesanan']))throw Error('Status pesanan kosong');
 if(!/^\d{4}-\d{2}-\d{2}/.test(str(v['Waktu Pesanan Dibuat'])))throw Error('Waktu pesanan dibuat tidak valid');
 const qty=Number(str(v['Jumlah']));
 if(!Number.isSafeInteger(qty)||qty<1)throw Error('Qty item tidak valid');
 const returned=Number(str(v['Returned quantity']||'0'));
 if(!Number.isSafeInteger(returned)||returned<0)throw Error('Qty retur tidak valid');
}
async function getJob(client,id,email){
 const r=await client.query('SELECT * FROM erp.shopee_id_upload_jobs WHERE id=$1 AND uploaded_by=$2 FOR UPDATE',[id,email]);
 if(!r.rows.length)throw Error('Sesi upload tidak ditemukan');
 if(r.rows[0].status!=='uploading')throw Error('Upload sudah selesai atau tidak aktif');
 return r.rows[0];
}
export async function GET(){
 const a=await assertAdmin();if(a.error)return a.error;
 try{
  const pool=getPool();
  const [stats,hist]=await Promise.all([
   pool.query("SELECT (SELECT COUNT(*) FROM erp.shopee_id_orders)::int orders, (SELECT COUNT(*) FROM erp.shopee_id_order_items)::int items, (SELECT COUNT(*) FROM erp.shopee_id_import_files WHERE import_status='imported')::int files"),
   pool.query('SELECT id,file_name,total_rows,status,created_at,completed_at,error_message FROM erp.shopee_id_upload_jobs ORDER BY created_at DESC LIMIT 25')
  ]);
  return reply({configured:true,stats:stats.rows[0],jobs:hist.rows});
 }catch(e){
  console.error('TROY_NEON_IMPORT_STATS',e?.code,e?.message);
  return fail(503,'Koneksi database Neon belum tersedia atau gagal. Periksa DATABASE_URL di Vercel.');
 }
}
export async function POST(req){
 const a=await assertAdmin();if(a.error)return a.error;
 let body;
 try{body=await req.json()}catch{return fail(400,'JSON tidak valid');}
 if(!['start','chunk','finish'].includes(body?.action))return fail(400,'Aksi impor tidak valid');
 let pool;
 try{pool=getPool()}catch{return fail(503,'DATABASE_URL belum dikonfigurasi di Vercel.');}
 if(body.action==='start'){
  const name=str(body.fileName),hash=str(body.hash).toLowerCase();
  const rows=Number(body.totalRows),chunkSize=Number(body.chunkSize);
  if(!/^Order\.all\.\d{8}_\d{8}(?:_part_\d+_of_\d+)?(?:\(\d+\))?\.xlsx$/i.test(name))
   return fail(400,'Nama file wajib sesuai master Order.all Shopee ID (mendukung part).');
  if(!/^[0-9a-f]{64}$/.test(hash))return fail(400,'Checksum file tidak valid');
  if(!Number.isSafeInteger(rows)||rows<1||rows>100000||!Number.isInteger(chunkSize)||chunkSize<1||chunkSize>500)
   return fail(400,'Jumlah baris/ukuran chunk tidak valid');
  try{
   const existing=await pool.query("SELECT file_name FROM erp.shopee_id_import_files WHERE file_sha256=$1 AND import_status='imported'",[hash]);
   if(existing.rowCount)return reply({duplicate:true,file:existing.rows[0].file_name});
   const job=await pool.query('INSERT INTO erp.shopee_id_upload_jobs(uploaded_by,file_name,file_sha256,total_rows,chunk_size) VALUES($1,$2,$3,$4,$5) RETURNING id',[a.email,name,hash,rows,chunkSize]);
   return reply({jobId:job.rows[0].id});
  }catch(e){console.error('TROY_IMPORT_START',e?.code,e?.message);return fail(503,'Tidak dapat memulai upload di Neon.');}
 }
 if(body.action==='chunk'){
  const id=str(body.jobId),idx=Number(body.index),rows=body.rows;
  if(!/^[0-9a-f-]{36}$/i.test(id)||!Number.isSafeInteger(idx)||idx<0||!Array.isArray(rows)||!rows.length||rows.length>500)
   return fail(400,'Chunk upload tidak valid');
  try{
   for(const row of rows)checkRow(row);
   const client=await pool.connect();
   try{
    await client.query('BEGIN');
    const job=await getJob(client,id,a.email);
    const max=Math.ceil(job.total_rows/job.chunk_size);
    if(idx>=max || rows.length>job.chunk_size || rows.length!==Math.min(job.chunk_size,job.total_rows-idx*job.chunk_size) || rows.some((r,i)=>r.rowNumber!==idx*job.chunk_size+i+2))
     throw Error('Urutan atau jumlah baris pada chunk tidak sesuai');
    await client.query("INSERT INTO erp.shopee_id_upload_chunks(job_id,chunk_index,rows) VALUES($1,$2,$3::jsonb) ON CONFLICT(job_id,chunk_index) DO UPDATE SET rows=excluded.rows",[id,idx,JSON.stringify(rows)]);
    await client.query('COMMIT');
    return reply({uploaded:rows.length,index:idx});
   }catch(e){await client.query('ROLLBACK');throw e}finally{client.release()}
  }catch(e){console.error('TROY_IMPORT_CHUNK',e?.code,e?.message);return fail(400,e.message?.slice(0,160)||'Chunk tidak dapat diterima');}
 }
 if(body.action==='finish'){
  const id=str(body.jobId);
  if(!/^[0-9a-f-]{36}$/i.test(id))return fail(400,'Identitas upload tidak valid');
  const client=await pool.connect().catch(()=>null);
  if(!client)return fail(503,'Koneksi Neon tidak tersedia.');
  try{
   await client.query('BEGIN');
   await client.query("SELECT pg_advisory_xact_lock(hashtext('troy_erp_shopee_id_import'))");
   const job=await getJob(client,id,a.email);
   const chunks=await client.query('SELECT COUNT(*)::int AS chunks,COALESCE(SUM(jsonb_array_length(rows)),0)::int AS rows FROM erp.shopee_id_upload_chunks WHERE job_id=$1',[id]);
   if(chunks.rows[0].chunks!==Math.ceil(job.total_rows/job.chunk_size)||chunks.rows[0].rows!==job.total_rows)throw Error('Upload belum lengkap');
   const dup=await client.query("SELECT id FROM erp.shopee_id_import_files WHERE file_sha256=$1 AND import_status='imported'",[job.file_sha256]);
   if(dup.rowCount){
    await client.query("UPDATE erp.shopee_id_upload_jobs SET status='imported',import_file_id=$2,completed_at=now() WHERE id=$1",[id,dup.rows[0].id]);
    await client.query("DELETE FROM erp.shopee_id_upload_chunks WHERE job_id=$1",[id]);
    await client.query('COMMIT');return reply({done:true,duplicate:true,rows:job.total_rows});
   }
   await client.query("CREATE TEMP TABLE shopee_import_data ON COMMIT DROP AS SELECT (j.entry->>'rowNumber')::int AS rn,j.entry->'values' AS v FROM erp.shopee_id_upload_chunks c CROSS JOIN LATERAL jsonb_array_elements(c.rows) AS j(entry) WHERE c.job_id=$1",[id]);
   const validation=await client.query("SELECT COUNT(*)::int AS lines,COUNT(DISTINCT rn)::int AS distinct_rows, MIN(rn) AS min_row,MAX(rn) AS max_row,COUNT(DISTINCT v->>'No. Pesanan')::int AS orders,MIN("+date('Waktu Pesanan Dibuat')+")::date AS first_date,MAX("+date('Waktu Pesanan Dibuat')+")::date AS last_date FROM shopee_import_data");
   const meta=validation.rows[0];
   if(meta.lines!==job.total_rows||meta.distinct_rows!==job.total_rows||meta.min_row!==2||meta.max_row!==job.total_rows+1||!meta.orders||!meta.first_date)
    throw Error('File tidak lengkap atau nomor baris ganda');
   const bad=await client.query("SELECT COUNT(*)::int AS count FROM shopee_import_data WHERE COALESCE("+nullable('No. Pesanan')+",'')='' OR COALESCE("+nullable('Status Pesanan')+",'')='' OR COALESCE("+integer('Jumlah')+",0)<=0");
   if(bad.rows[0].count)throw Error('Ada '+bad.rows[0].count+' baris dengan nomor pesanan/status/qty tidak valid');
   const headers=await client.query("SELECT COUNT(*)::int AS count FROM shopee_import_data s CROSS JOIN erp.shopee_id_excel_column_map m WHERE NOT s.v ? m.source_header");
   if(headers.rows[0].count)throw Error('Terdapat kolom yang tidak sesuai mapping Excel 50 kolom');
   const orderMismatch=await client.query("SELECT COUNT(*)::int AS count FROM (SELECT v->>'No. Pesanan' AS order_no FROM shopee_import_data GROUP BY v->>'No. Pesanan' HAVING COUNT(DISTINCT v->>'Status Pesanan')>1 OR COUNT(DISTINCT v->>'Waktu Pesanan Dibuat')>1 OR COUNT(DISTINCT COALESCE(v->>'Total Pembayaran',''))>1) x");
   if(orderMismatch.rows[0].count)throw Error('Pesanan multi-item memiliki informasi header tidak konsisten');
   const matches=job.file_name.match(/(\d{8})_(\d{8})/),part=job.file_name.match(/part_(\d+)_of_(\d+)/i);
   const first=matches?matches[1].slice(0,4)+'-'+matches[1].slice(4,6)+'-'+matches[1].slice(6,8):meta.first_date;
   const last=matches?matches[2].slice(0,4)+'-'+matches[2].slice(4,6)+'-'+matches[2].slice(6,8):meta.last_date;
   const exportGroup=matches?matches[0]:job.file_sha256;
   const partNo=part?Number(part[1]):null,partTotal=part?Number(part[2]):null;
   if(part && (partNo<1||partTotal<1||partNo>partTotal))throw Error('Nomor part tidak valid');
   const overlaps=await client.query("SELECT COUNT(DISTINCT o.order_no)::int AS count FROM shopee_import_data s JOIN erp.shopee_id_orders o ON o.order_no=s.v->>'No. Pesanan' JOIN erp.shopee_id_import_files f ON f.id=o.last_import_file_id WHERE f.export_group_key=$1 AND COALESCE(f.part_no,0)<>COALESCE($2::smallint,0)",[exportGroup,partNo]);
   if(overlaps.rows[0].count)throw Error('Nomor pesanan ditemukan pada part lain dari ekspor yang sama');
   const inserted=await client.query("INSERT INTO erp.shopee_id_import_files(file_name,file_sha256,export_period_start,export_period_end,excel_sheet,source_line_count,source_order_count,import_status,part_no,part_total,export_group_key,validated_at) VALUES($1,$2,$3::date,$4::date,'orders',$5,$6,'validated',$7,$8,$9,now()) RETURNING id",[job.file_name,job.file_sha256,first,last,meta.lines,meta.orders,partNo,partTotal,exportGroup]);
   const fid=inserted.rows[0].id;
   await client.query("INSERT INTO erp.shopee_id_import_rows(import_file_id,excel_row_number,order_no,original_columns) SELECT $1,rn,v->>'No. Pesanan',v FROM shopee_import_data",[fid]);
   await client.query("INSERT INTO erp.shopee_id_order_status_history(order_no,old_status,new_status,import_file_id) SELECT o.order_no,o.source_status,s.v->>'Status Pesanan',$1 FROM erp.shopee_id_orders o JOIN (SELECT DISTINCT ON(v->>'No. Pesanan') v FROM shopee_import_data ORDER BY v->>'No. Pesanan',rn DESC) s ON s.v->>'No. Pesanan'=o.order_no WHERE o.source_status IS DISTINCT FROM s.v->>'Status Pesanan'",[fid]);
   const orderFields=['order_no','source_status','cancellation_reason','tracking_no','shipping_option','pickup_option','ship_before','shipping_arranged_at','ordered_at','paid_at','completed_at','order_type','payment_method','source_total_product_count','total_weight_raw','last_import_file_id','last_synced_at'];
   const orderValues=[nullable('No. Pesanan'),nullable('Status Pesanan'),nullable('Alasan Pembatalan'),nullable('No. Resi'),nullable('Opsi Pengiriman'),nullable('Antar ke counter/ pick-up'),date('Pesanan Harus Dikirimkan Sebelum (Menghindari keterlambatan)'),date('Waktu Pengiriman Diatur'),date('Waktu Pesanan Dibuat'),date('Waktu Pembayaran Dilakukan'),date('Waktu Pesanan Selesai'),nullable('Tipe Pesanan'),nullable('Metode Pembayaran'),integer('Jumlah Produk di Pesan'),nullable('Total Berat'),'$1','now()'];
   await client.query("INSERT INTO erp.shopee_id_orders("+orderFields.join(',')+") SELECT DISTINCT ON(v->>'No. Pesanan') "+orderValues.join(',')+" FROM shopee_import_data ORDER BY v->>'No. Pesanan',rn DESC ON CONFLICT(order_no) DO UPDATE SET "+orderFields.slice(1).map(k=>k+'=excluded.'+k).join(','),[fid]);
   await client.query("DELETE FROM erp.shopee_id_order_items WHERE order_no IN (SELECT DISTINCT v->>'No. Pesanan' FROM shopee_import_data)");
   const itemFields=['order_no','line_index','source_file_id','source_excel_row','parent_sku','reference_sku','product_name','variation_raw','normalized_size','source_return_status','quantity','returned_quantity','initial_unit_price','discounted_unit_price','line_subtotal','line_discount','seller_discount','shopee_discount','product_weight','source_row_fingerprint','updated_at'];
   const itemValues=[nullable('No. Pesanan'),"ROW_NUMBER() OVER (PARTITION BY v->>'No. Pesanan' ORDER BY rn)",'$1','rn',nullable('SKU Induk'),nullable('Nomor Referensi SKU'),"COALESCE("+nullable('Nama Produk')+",'[Nama produk kosong]')",nullable('Nama Variasi'),"erp.shopee_normalize_size("+nullable('Nama Variasi')+")",nullable('Status Pembatalan/ Pengembalian'),integer('Jumlah'),"COALESCE("+integer('Returned quantity')+",0)",number('Harga Awal'),number('Harga Setelah Diskon'),number('Subtotal Pesanan'),number('Total Diskon'),number('Diskon Dari Penjual'),number('Diskon Dari Shopee'),nullable('Berat Produk'),'md5(v::text)','now()'];
   await client.query('INSERT INTO erp.shopee_id_order_items('+itemFields.join(',')+') SELECT '+itemValues.join(',')+' FROM shopee_import_data',[fid]);
   const amountFields=['order_no','seller_voucher_amount','coin_cashback_amount','marketplace_voucher_amount','bundle_discount_flag_raw','bundle_marketplace_discount_amount','bundle_seller_discount_amount','shopee_coin_discount_amount','credit_card_discount_amount','buyer_shipping_paid_amount','estimated_shipping_deduction_amount','return_shipping_amount','marketplace_total_payment_amount','estimated_shipping_cost_amount','last_import_file_id','updated_at'];
   const amountValues=[nullable('No. Pesanan'),number('Voucher Ditanggung Penjual'),number('Cashback Koin'),number('Voucher Ditanggung Shopee'),nullable('Paket Diskon'),number('Paket Diskon (Diskon dari Shopee)'),number('Paket Diskon (Diskon dari Penjual)'),number('Potongan Koin Shopee'),number('Diskon Kartu Kredit'),number('Ongkos Kirim Dibayar oleh Pembeli'),number('Estimasi Potongan Biaya Pengiriman'),number('Ongkos Kirim Pengembalian Barang'),number('Total Pembayaran'),number('Perkiraan Ongkos Kirim'),'$1','now()'];
   await client.query('INSERT INTO erp.shopee_id_order_amounts('+amountFields.join(',')+') SELECT DISTINCT ON (v->>\'No. Pesanan\') '+amountValues.join(',')+" FROM shopee_import_data ORDER BY v->>'No. Pesanan',rn DESC ON CONFLICT(order_no) DO UPDATE SET "+amountFields.slice(1).map(k=>k+'=excluded.'+k).join(','),[fid]);
   const recipientFields=['order_no','buyer_note','order_note_raw','buyer_username','recipient_name','recipient_phone','shipping_address','city_district','province','last_import_file_id','updated_at'];
   const recipientValues=[nullable('No. Pesanan'),nullable('Catatan dari Pembeli'),nullable('Catatan'),nullable('Username (Pembeli)'),nullable('Nama Penerima'),nullable('No. Telepon'),nullable('Alamat Pengiriman'),nullable('Kota/Kabupaten'),nullable('Provinsi'),'$1','now()'];
   await client.query('INSERT INTO erp.shopee_id_order_recipients('+recipientFields.join(',')+') SELECT DISTINCT ON (v->>\'No. Pesanan\') '+recipientValues.join(',')+" FROM shopee_import_data ORDER BY v->>'No. Pesanan',rn DESC ON CONFLICT(order_no) DO UPDATE SET "+recipientFields.slice(1).map(k=>k+'=excluded.'+k).join(','),[fid]);
   await client.query("UPDATE erp.shopee_id_import_files SET import_status='imported',completed_at=now() WHERE id=$1",[fid]);
   await client.query("UPDATE erp.shopee_id_upload_jobs SET status='imported',import_file_id=$2,completed_at=now() WHERE id=$1",[id,fid]);
   await client.query('DELETE FROM erp.shopee_id_upload_chunks WHERE job_id=$1',[id]);
   await client.query('COMMIT');
   return reply({done:true,orders:meta.orders,rows:meta.lines,file:job.file_name});
  }catch(e){
   await client.query('ROLLBACK').catch(()=>{});
   console.error('TROY_IMPORT_FINISH',e?.code,e?.message);
   if(e?.message && /^(File |Upload |Nomor |Terdapat |Pesanan |Ada |Identitas )/.test(e.message))return fail(400,e.message.slice(0,180));
   return fail(500,'Impor belum berhasil. Data tidak disimpan sebagian; periksa format file atau log server.');
  }finally{client.release()}
 }
}