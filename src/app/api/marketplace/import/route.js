import {getPool} from '../../../../lib/db.js';
import {refreshMarketplaceSummary} from '../../../../lib/marketplace-summary.mjs';
import {assertAdmin} from '../../../../lib/guards.js';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=300;
const out=(x,s=200)=>Response.json(x,{status:s,headers:{'Cache-Control':'no-store'}});
const q=k=>"'"+k.replaceAll("'","''")+"'";
const v=(k,a='s')=>a+".v->>"+q(k);
const nm=(k,a='s')=>"NULLIF("+v(k,a)+",'')::numeric(18,2)";
const date=(k,a='s')=>"CASE WHEN "+v(k,a)+"~'^\\d\\d/\\d\\d/\\d{4}' THEN to_timestamp("+v(k,a)+",'DD/MM/YYYY HH24:MI:SS')::timestamp ELSE NULL END";
const ch=a=>"CASE "+a+".v->>'Purchase Channel' WHEN 'Aplikasi TikTok' THEN 'TIKTOK_ID' WHEN 'Tokopedia' THEN 'TOKOPEDIA' END";
const sig=a=>"jsonb_build_array("+["SKU ID","Seller SKU","Product Name","Variation","Quantity","Sku Quantity of return","SKU Unit Original Price","SKU Subtotal Before Discount","SKU Platform Discount","SKU Seller Discount","SKU Subtotal After Discount"].map(k=>v(k,a)).join(",")+")";
async function stage(c,b){
 const chunks=(await c.query("SELECT COUNT(*)::int n,COALESCE(SUM(jsonb_array_length(rows)),0)::int rows FROM erp.marketplace_upload_chunks WHERE batch_id=$1",[b.batch_id])).rows[0];
 if(chunks.n!==Math.ceil(b.source_row_count/b.upload_chunk_size)||chunks.rows!==b.source_row_count)throw Error('Bagian upload belum lengkap.');
 await c.query("CREATE TEMP TABLE mp_src ON COMMIT DROP AS SELECT (x.row->>'rowNumber')::int rn,(x.row->>'fileId')::uuid fid,x.row->'values' AS v,x.row->'values'->>'Order ID' order_no,x.row->'values'->>'SKU ID' sku_id,"+ch('z')+" AS channel_code FROM erp.marketplace_upload_chunks up CROSS JOIN LATERAL jsonb_array_elements(up.rows) x(row) CROSS JOIN LATERAL(SELECT x.row->'values' v) z WHERE up.batch_id=$1",[b.batch_id]);
 const valid=(await c.query("SELECT COUNT(*)::int n,COUNT(DISTINCT (s.fid,s.rn))::int unique_rows,COUNT(DISTINCT(s.channel_code,s.order_no,s.sku_id))::int unique_skus,COUNT(*) FILTER(WHERE f.file_id IS NULL OR s.channel_code IS NULL)::int invalid FROM mp_src s LEFT JOIN erp.marketplace_import_files f ON f.file_id=s.fid AND f.batch_id=$1",[b.batch_id])).rows[0];
 if(valid.n!==b.source_row_count||valid.unique_rows!==valid.n||valid.unique_skus!==valid.n||valid.invalid)throw Error('Data tidak konsisten: ada file, baris atau SKU ID duplikat.');
 await c.query("CREATE TEMP TABLE mp_group ON COMMIT DROP AS SELECT s.channel_code,s.order_no,MIN(s.fid::text)::uuid fid,(jsonb_agg(s.v ORDER BY s.sku_id)->0) AS v,COUNT(*)::int lines,COUNT(DISTINCT s.v->>'Order Status')::int status_count,COUNT(DISTINCT s.v->>'Created Time')::int created_count,COUNT(DISTINCT s.v->>'Order Amount')::int paid_count,md5(jsonb_agg("+sig('s')+" ORDER BY s.sku_id)::text) item_hash FROM mp_src s GROUP BY s.channel_code,s.order_no");
 const bad=(await c.query("SELECT order_no FROM mp_group WHERE status_count<>1 OR created_count<>1 OR paid_count>1 LIMIT 1")).rows[0];
 if(bad)throw Error('Dalam satu pesanan terdapat status, waktu atau total berbeda: '+bad.order_no);
 await c.query("CREATE TEMP TABLE mp_class ON COMMIT DROP AS SELECT g.*,o.source_status old_status,o.last_synced_at old_sync,oldi.hash old_hash,CASE WHEN o.order_no IS NULL THEN 'new' WHEN o.source_order_created_at IS DISTINCT FROM ("+date('Created Time','g')+") THEN 'invalid' WHEN (lower(o.source_status)='selesai' AND lower(g.v->>'Order Status')<>'selesai') OR (lower(o.source_status)='dibatalkan' AND lower(g.v->>'Order Status')<>'dibatalkan') THEN 'conflict' WHEN o.source_status IS DISTINCT FROM g.v->>'Order Status' OR o.source_substatus IS DISTINCT FROM g.v->>'Order Substatus' OR o.cancellation_return_type IS DISTINCT FROM g.v->>'Cancelation/Return Type' OR oldi.hash IS DISTINCT FROM g.item_hash OR coalesce(a.buyer_total_paid,0) IS DISTINCT FROM coalesce("+nm('Order Amount','g')+",0) THEN 'changed' ELSE 'unchanged' END action FROM mp_group g LEFT JOIN erp.marketplace_orders o ON o.channel_code=g.channel_code AND o.order_no=g.order_no LEFT JOIN erp.marketplace_order_amounts a ON a.channel_code=g.channel_code AND a.order_no=g.order_no LEFT JOIN LATERAL(SELECT md5(jsonb_agg("+sig('z')+" ORDER BY i.platform_sku_id)::text) hash FROM erp.marketplace_order_items i JOIN erp.marketplace_import_rows r ON r.file_id=i.source_file_id AND r.excel_row_number=i.source_excel_row_number CROSS JOIN LATERAL(SELECT r.raw_cells v) z WHERE i.channel_code=g.channel_code AND i.order_no=g.order_no) oldi ON true");
 const summary=(await c.query("SELECT COUNT(*)::int total,COUNT(*) FILTER(WHERE action='new')::int new,COUNT(*) FILTER(WHERE action='changed')::int changed,COUNT(*) FILTER(WHERE action='unchanged')::int unchanged,COUNT(*) FILTER(WHERE action='conflict')::int conflict,COUNT(*) FILTER(WHERE action='invalid')::int invalid,COUNT(*) FILTER(WHERE channel_code='TIKTOK_ID')::int tiktok,COUNT(*) FILTER(WHERE channel_code='TOKOPEDIA')::int tokopedia FROM mp_class")).rows[0];
 const sample=(await c.query("SELECT channel_code,order_no,old_status,v->>'Order Status' new_status,action FROM mp_class WHERE action<>'unchanged' ORDER BY CASE action WHEN 'invalid' THEN 0 WHEN 'conflict' THEN 1 WHEN 'changed' THEN 2 ELSE 3 END,order_no LIMIT 40")).rows;
 const fingerprint=(await c.query("SELECT md5(coalesce(string_agg(channel_code||order_no||coalesce(old_status,'')||coalesce(old_hash,'')||coalesce(old_sync::text,'')||item_hash||action,'|' ORDER BY channel_code,order_no),'')) hash FROM mp_class")).rows[0].hash;
 return {summary,sample,fingerprint};
}
async function commit(c,b,admin,override){
 await c.query("INSERT INTO erp.marketplace_import_rows(file_id,excel_row_number,channel_code,order_no,external_sku_id,raw_cells,source_row_hash) SELECT fid,rn,channel_code,order_no,sku_id,v,md5(v::text) FROM mp_src");
 await c.query("INSERT INTO erp.marketplace_orders(channel_code,order_no,source_status,source_substatus,cancellation_return_type,order_type,source_order_created_at,source_order_paid_at,source_cancelled_at,source_payment_method,source_invoice_no,first_import_file_id,last_import_file_id) SELECT g.channel_code,g.order_no,"+v('Order Status','g')+","+v('Order Substatus','g')+","+v('Cancelation/Return Type','g')+","+v('Normal or Pre-order','g')+","+date('Created Time','g')+","+date('Paid Time','g')+","+date('Cancelled Time','g')+","+v('Payment Method','g')+","+v('Tokopedia Invoice Number','g')+",g.fid,g.fid FROM mp_class g WHERE action IN ('new','changed') ON CONFLICT(channel_code,order_no) DO UPDATE SET source_status=EXCLUDED.source_status,source_substatus=EXCLUDED.source_substatus,cancellation_return_type=EXCLUDED.cancellation_return_type,source_order_paid_at=EXCLUDED.source_order_paid_at,source_cancelled_at=EXCLUDED.source_cancelled_at,source_payment_method=EXCLUDED.source_payment_method,last_import_file_id=EXCLUDED.last_import_file_id,last_synced_at=now()");
 await c.query("INSERT INTO erp.marketplace_order_status_history(channel_code,order_no,old_status,new_status,import_file_id,changed_by,is_conflict_override) SELECT g.channel_code,g.order_no,g.old_status,"+v('Order Status','g')+",g.fid,$1,$2 FROM mp_class g WHERE action='changed' AND g.old_status IS DISTINCT FROM "+v('Order Status','g'),[admin,override]);
 await c.query("DELETE FROM erp.marketplace_order_items i USING mp_class g WHERE i.channel_code=g.channel_code AND i.order_no=g.order_no AND g.action='changed' AND g.old_hash IS DISTINCT FROM g.item_hash");
 const itemColumns=['channel_code','order_no','line_index','platform_sku_id','seller_sku','product_name','variation_raw','normalized_size','quantity','returned_quantity','sku_unit_original_price','sku_subtotal_before_discount','sku_platform_discount','sku_seller_discount','sku_subtotal_after_discount','weight_kg','package_id_source','order_channel','creator_handle','source_file_id','source_excel_row_number','source_row_hash'];
 const sz="CASE WHEN upper("+v('Variation')+")='3L' THEN 'XXXL' WHEN upper("+v('Variation')+") IN ('S','M','L','XL','XXL','XXXL') THEN upper("+v('Variation')+") ELSE NULL END";
 const itemVals=['s.channel_code','s.order_no','row_number() OVER(PARTITION BY s.channel_code,s.order_no ORDER BY s.sku_id)','s.sku_id',v('Seller SKU'),"coalesce("+v('Product Name')+",'Tanpa nama')",v('Variation'),sz,nm('Quantity'),"coalesce("+nm('Sku Quantity of return')+",0)",nm('SKU Unit Original Price'),nm('SKU Subtotal Before Discount'),nm('SKU Platform Discount'),nm('SKU Seller Discount'),nm('SKU Subtotal After Discount'),nm('Weight(kg)'),v('Package ID'),v('Order Channel'),v('Creator Handle'),'s.fid','s.rn','md5(s.v::text)'];
 await c.query("INSERT INTO erp.marketplace_order_items("+itemColumns.join(',')+") SELECT "+itemVals.join(',')+" FROM mp_src s JOIN mp_class g USING(channel_code,order_no) WHERE g.action='new' OR (g.action='changed' AND g.old_hash IS DISTINCT FROM g.item_hash)");
 const amounts=[['items_subtotal_before_discount','sum(coalesce('+nm('SKU Subtotal Before Discount')+',0))'],['seller_product_discount','sum(coalesce('+nm('SKU Seller Discount')+',0))'],['platform_product_discount','sum(coalesce('+nm('SKU Platform Discount')+',0))'],['items_subtotal_after_discount','sum(coalesce('+nm('SKU Subtotal After Discount')+',0))'],['original_shipping_fee','max('+nm('Original Shipping Fee')+')'],['shipping_seller_discount','max('+nm('Shipping Fee Seller Discount')+')'],['shipping_platform_discount','max('+nm('Shipping Fee Platform Discount')+')'],['shipping_after_discount','max('+nm('Shipping Fee After Discount')+')'],['buyer_handling_fee','max('+nm('Handling Fee')+')'],['buyer_service_fee','sum(coalesce('+nm('Buyer Service Fee')+',0))'],['buyer_shipping_insurance','sum(coalesce('+nm('Shipping Insurance')+',0))'],['buyer_item_insurance','sum(coalesce('+nm('Item Insurance')+',0))'],['buyer_total_paid','max('+nm('Order Amount')+')'],['reported_order_refund_amount','CASE WHEN COUNT(DISTINCT '+nm('Order Refund Amount')+')>1 THEN NULL ELSE max('+nm('Order Refund Amount')+') END'],['amount_reconciliation_status',"CASE WHEN COUNT(DISTINCT "+nm('Order Refund Amount')+")>1 THEN 'ambiguous' ELSE 'unverified' END"],['last_import_file_id','min(s.fid::text)::uuid']];
 await c.query("INSERT INTO erp.marketplace_order_amounts(channel_code,order_no,"+amounts.map(x=>x[0]).join(',')+") SELECT g.channel_code,g.order_no,"+amounts.map(x=>x[1]).join(',')+" FROM mp_src s JOIN mp_class g USING(channel_code,order_no) WHERE g.action IN ('new','changed') GROUP BY g.channel_code,g.order_no ON CONFLICT(channel_code,order_no) DO UPDATE SET "+amounts.map(x=>x[0]+'=EXCLUDED.'+x[0]).join(','));
 const pkgKey="coalesce("+v('Package ID')+","+v('Tracking ID')+",'MAIN')";
 await c.query("INSERT INTO erp.marketplace_order_packages(channel_code,order_no,package_key,package_id_source,tracking_id,delivery_option,shipping_provider_name,fulfillment_type,warehouse_name,rts_at,shipped_at,delivered_at,last_import_file_id) SELECT DISTINCT ON(g.channel_code,g.order_no,"+pkgKey+") g.channel_code,g.order_no,"+pkgKey+","+v('Package ID')+","+v('Tracking ID')+","+v('Delivery Option')+","+v('Shipping Provider Name')+","+v('Fulfillment Type')+","+v('Warehouse Name')+","+date('RTS Time','s')+","+date('Shipped Time','s')+","+date('Delivered Time','s')+",s.fid FROM mp_src s JOIN mp_class g USING(channel_code,order_no) WHERE g.action IN ('new','changed') ORDER BY g.channel_code,g.order_no,"+pkgKey+",s.rn ON CONFLICT(channel_code,order_no,package_key) DO UPDATE SET tracking_id=EXCLUDED.tracking_id,shipping_provider_name=EXCLUDED.shipping_provider_name,delivered_at=EXCLUDED.delivered_at");
 await c.query("UPDATE erp.marketplace_import_files SET file_status='imported',validated_at=now() WHERE batch_id=$1",[b.batch_id]);
 await c.query("UPDATE erp.marketplace_import_batches SET import_status='imported',committed_at=now(),conflict_override_by=$2,conflict_override_at=CASE WHEN $2::text IS NULL THEN NULL ELSE now() END WHERE batch_id=$1",[b.batch_id,override?admin:null]);
 await c.query("DELETE FROM erp.marketplace_upload_chunks WHERE batch_id=$1",[b.batch_id]);
}
export async function POST(req){
 const admin=await assertAdmin();if(admin.error)return admin.error;
 let body;try{body=await req.json()}catch{return out({error:'JSON tidak valid'},400)}
 try{
 const db=getPool(),act=String(body.action||'');
 if(act==='start'){
 const files=body.files;
 if(!Array.isArray(files)||!files.length||files.length>24)throw Error('Pilih 1–24 file Excel.');
 let total=0;const seen=new Set();
 for(const f of files){
 if(!f||typeof f.name!=='string'||!f.name.toLowerCase().endsWith('.xlsx')||f.name.length>190||seen.has(f.name)||!/^[a-f0-9]{64}$/i.test(f.sha256)||!Number.isInteger(f.rows)||f.rows<1||f.rows>25000)throw Error('Nama, checksum atau jumlah baris file tidak valid/duplikat.');
 seen.add(f.name);total+=f.rows;
 }
 if(total>100000)throw Error('Batas 100.000 baris per grup file.');
 const exists=(await db.query("SELECT COUNT(DISTINCT sha256)::int n FROM erp.marketplace_import_files WHERE sha256=ANY($1::text[]) AND file_status='imported'",[files.map(f=>f.sha256.toLowerCase())])).rows[0].n;
 if(exists===files.length)return out({alreadyImported:true,message:'File identik sudah tersimpan. Gunakan export terbaru.'});
 const c=await db.connect();
 try{await c.query('BEGIN');
 const b=(await c.query("INSERT INTO erp.marketplace_import_batches(seller_center_code,data_type,expected_file_count,source_row_count,batch_checksum,uploaded_by) VALUES('TIKTOK_TOKOPEDIA_ID','orders',$1,$2,$3,$4) RETURNING batch_id,upload_chunk_size",[files.length,total,body.hash||null,admin.email])).rows[0];
 const assigned=[];
 for(const f of files){const m=/part[_ -]?(\d+)[_ ]of[_ -]?(\d+)/i.exec(f.name);
 const id=(await c.query("INSERT INTO erp.marketplace_import_files(batch_id,layout_code,source_filename,sha256,sheet_name,part_number,total_parts,source_row_count) VALUES($1,'TIKTOK_TOKOPEDIA_ORDERS_V1',$2,$3,'OrderSKUList',$4,$5,$6) RETURNING file_id",[b.batch_id,f.name,f.sha256.toLowerCase(),m?+m[1]:null,m?+m[2]:null,f.rows])).rows[0].file_id;
 assigned.push({name:f.name,fileId:id});}
 await c.query('COMMIT');return out({batchId:b.batch_id,chunkSize:b.upload_chunk_size,files:assigned});
 }catch(e){await c.query('ROLLBACK').catch(()=>{});throw e}finally{c.release()}
 }
 if(!/^[a-f0-9-]{36}$/i.test(String(body.batchId||'')))throw Error('Sesi upload tidak valid.');
 if(act==='chunk'){
 const b=(await db.query("SELECT batch_id,import_status,source_row_count,upload_chunk_size FROM erp.marketplace_import_batches WHERE batch_id=$1 AND uploaded_by=$2",[body.batchId,admin.email])).rows[0];
 if(!b||b.import_status!=='uploading')throw Error('Sesi upload tidak aktif.');
 const ix=Number(body.index),rows=body.rows;
 if(!Number.isInteger(ix)||ix<0||ix>=Math.ceil(b.source_row_count/b.upload_chunk_size)||!Array.isArray(rows)||rows.length<1||rows.length>b.upload_chunk_size)throw Error('Chunk tidak valid.');
 for(const r of rows){const v=r?.values;if(!v||Object.keys(v).length!==65||!['Aplikasi TikTok','Tokopedia'].includes(v['Purchase Channel'])||!/^\d{15,22}$/.test(v['Order ID'])||!/^\d{10,22}$/.test(v['SKU ID'])||!Number.isInteger(r.rowNumber)||r.rowNumber<3||!/^[a-f0-9-]{36}$/i.test(r.fileId))throw Error('Data baris Excel tidak valid.');}
 const saved=await db.query(`
  WITH active AS (
   SELECT batch_id FROM erp.marketplace_import_batches
   WHERE batch_id=$1 AND uploaded_by=$2 AND import_status='uploading' FOR UPDATE
  )
  INSERT INTO erp.marketplace_upload_chunks(batch_id,chunk_index,rows)
  SELECT batch_id,$3,$4::jsonb FROM active
  ON CONFLICT(batch_id,chunk_index) DO UPDATE SET rows=EXCLUDED.rows`,
  [b.batch_id,admin.email,ix,JSON.stringify(rows)]);
 if(!saved.rowCount)return out({error:'Sesi upload sudah tidak aktif.'},409);
 return out({received:true,index:ix});
 }
 if(act==='preview'||act==='confirm'){
 const c=await db.connect();
 try{
 await c.query('BEGIN');await c.query("SET LOCAL statement_timeout='240s'");
 const b=(await c.query("SELECT * FROM erp.marketplace_import_batches WHERE batch_id=$1 AND uploaded_by=$2 FOR UPDATE",[body.batchId,admin.email])).rows[0];
 if(!b||!['uploading','previewed'].includes(b.import_status))throw Error('Batch tidak aktif.');
 const p=await stage(c,b);
 if(act==='preview'){
 await c.query("UPDATE erp.marketplace_import_batches SET import_status='previewed',preview_summary=$2::jsonb,preview_fingerprint=$3 WHERE batch_id=$1",[b.batch_id,JSON.stringify(p.summary),p.fingerprint]);
 await c.query('COMMIT');return out({summary:p.summary,examples:p.sample});}
 if(b.import_status!=='previewed'||b.preview_fingerprint!==p.fingerprint)throw Error('Pratinjau berubah. Klik Periksa Ulang.');
 if(p.summary.invalid)throw Error('Ada '+p.summary.invalid+' pesanan dengan tanggal berbeda; tidak boleh ditimpa.');
 const override=body.overrideConflicts===true&&body.acknowledged===true;
 if(p.summary.conflict&&!override)throw Error('Ada konflik status. Periksa dan centang persetujuan.');
 if(override)await c.query("UPDATE mp_class SET action='changed' WHERE action='conflict'");
 await commit(c,b,admin.email,override);
 await c.query('COMMIT');const reporting=await refreshMarketplaceSummary(db,c);return out({saved:true,summary:p.summary,reportingUpdated:reporting.refreshed});
 }catch(e){await c.query('ROLLBACK').catch(()=>{});throw e}finally{c.release()}
 }
 return out({error:'Aksi tidak dikenal'},400);
 }catch(e){console.error('TROY_MP_IMPORT',e.code||'',e.message);return out({error:e.message||'Import gagal'},400)}
}
