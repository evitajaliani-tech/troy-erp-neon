import {getPool} from '../../../lib/db.js';
import {assertAdmin} from '../../../lib/guards.js';
import {parseExportImport} from '../../../lib/shopee-export-import.mjs';
export const runtime='nodejs';
export const maxDuration=60;
const send=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
export async function POST(req){
 const admin=await assertAdmin();if(admin.error)return admin.error;
 let kind,mode,parsed;
 try{
  const form=await req.formData();kind=form.get('kind');mode=form.get('mode');const file=form.get('file');
  if(!['orders','balance'].includes(kind)||!['preview','import'].includes(mode)||!file||typeof file.arrayBuffer!=='function'||file.size>4000000)return send({error:'Pilih file Excel maksimal 4 MB.'},400);
  parsed=parseExportImport(Buffer.from(await file.arrayBuffer()),kind);
  if(parsed.rows.length>10000)return send({error:'Maksimal 10.000 pesanan/transaksi per file.'},400);
 }catch(e){return send({error:e.message||'File tidak dapat dibaca.'},400);}
 const pool=getPool();let db;
 try{
  db=await pool.connect();await db.query('BEGIN');
  // Serialize imports of the same source; replace only the orders explicitly in the file.
  await db.query('SELECT pg_advisory_xact_lock(hashtext($1))',['shopee-export-'+kind]);
  const rows=parsed.rows,ids=[...new Set(rows.map(r=>r.order_no))];
  const result=await db.query("SELECT order_no,source_status FROM erp.marketplace_orders WHERE channel_code IN ('SHOPEE_MY','SHOPEE_SG') AND order_no=ANY($1::text[])",[ids]);
  const old=new Map(result.rows.map(r=>[r.order_no,r.source_status]));
  let summary;
  if(kind==='balance'){
   const existing=await db.query("SELECT DISTINCT order_no FROM erp.marketplace_settlement_entries WHERE channel_code IN ('SHOPEE_MY','SHOPEE_SG') AND order_no=ANY($1::text[])",[ids]);
   const incomes=new Set(existing.rows.map(r=>r.order_no));
   summary={count:rows.length,orders:ids.length,matched:ids.filter(n=>incomes.has(n)&&old.has(n)).length,totalIdr:rows.reduce((s,r)=>s+r.amount_idr,0),examples:rows.slice(0,5).map(r=>({...r,match:incomes.has(r.order_no)&&old.has(r.order_no)?'Cocok':'Menunggu Income / master'}))};
   if(mode==='import')await db.query(`INSERT INTO erp.shopee_export_balance_conversions(channel_code,order_no,transaction_at,direction,amount_idr)
    SELECT channel_code,order_no,transaction_at,direction,amount_idr FROM jsonb_to_recordset($1::jsonb) AS x(channel_code text,order_no text,transaction_at timestamp,direction text,amount_idr numeric)
    ON CONFLICT(channel_code,order_no,transaction_at,direction) DO UPDATE SET amount_idr=EXCLUDED.amount_idr`,[JSON.stringify(rows)]);
  }else{
   summary={count:rows.length,items:rows.reduce((s,r)=>s+r.items.length,0),newOrders:ids.filter(n=>!old.has(n)||old.get(n)==='SOURCE_MISSING').length,changed:rows.filter(r=>old.has(r.order_no)&&old.get(r.order_no)!==r.status).length,examples:rows.slice(0,5).map(r=>({order_no:r.order_no,oldStatus:old.get(r.order_no)||'—',newStatus:r.status,items:r.items.length}))};
   if(mode==='import'){
    await db.query(`INSERT INTO erp.marketplace_orders(channel_code,order_no,source_status,source_order_created_at,source_order_paid_at,cancellation_reason,source_timezone,currency_code)
     SELECT 'SHOPEE_MY',order_no,status,created_at,paid_at,cancellation_reason,'Asia/Kuala_Lumpur','MYR' FROM jsonb_to_recordset($1::jsonb) AS x(order_no text,status text,created_at timestamp,paid_at timestamp,cancellation_reason text)
     ON CONFLICT(channel_code,order_no) DO UPDATE SET source_status=EXCLUDED.source_status,source_order_created_at=EXCLUDED.source_order_created_at,source_order_paid_at=EXCLUDED.source_order_paid_at,cancellation_reason=EXCLUDED.cancellation_reason,last_synced_at=now()`,[JSON.stringify(rows.map(({items,...r})=>r))]);
    await db.query("DELETE FROM erp.shopee_my_order_items WHERE channel_code='SHOPEE_MY' AND order_no=ANY($1::text[])",[ids]);
    const items=rows.flatMap(r=>r.items.map(i=>({...i,order_no:r.order_no})));
    await db.query(`INSERT INTO erp.shopee_my_order_items(channel_code,order_no,source_row_no,source_filename,quantity,returned_quantity,return_status,raw_details)
     SELECT 'SHOPEE_MY',order_no,source_row_no,'smart-import',quantity,returned_quantity,return_status,raw_details FROM jsonb_to_recordset($1::jsonb) AS x(order_no text,source_row_no integer,quantity integer,returned_quantity integer,return_status text,raw_details jsonb)`,[JSON.stringify(items)]);
   }
  }
  await db.query('COMMIT');return send({...summary,ignored:parsed.ignored,duplicates:parsed.duplicates,imported:mode==='import'});
 }catch(e){if(db)await db.query('ROLLBACK').catch(()=>{});console.error('shopee-export-import',e.code||e.message);return send({error:'Import tidak berhasil. Tidak ada perubahan parsial; silakan coba lagi.'},503);}
 finally{db?.release();}
}
