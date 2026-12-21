import {getPool} from '../../../lib/db.js';
import {getAuthorizedAccount} from '../../../lib/guards.js';
import {allowedAny} from '../../../lib/account-authorization.mjs';
import {parseExportImport,parseSgIncome} from '../../../lib/shopee-export-import.mjs';
import {balanceCompareSql,balanceUpsertSql,balanceChangeSummary} from '../../../lib/shopee-balance-change.mjs';
export const runtime='nodejs';
export const maxDuration=60;
const send=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
export async function POST(req){
 const admin=await getAuthorizedAccount();if(admin.error)return admin.error;
 let kind,mode,parsed,market;
 try{
  const form=await req.formData();kind=form.get('kind');market=form.get('market')==='SG'?'SG':'MY';mode=form.get('mode');const file=form.get('file');
  if(!['orders','balance','income'].includes(kind)||!['preview','import'].includes(mode)||!file||typeof file.arrayBuffer!=='function'||file.size>4000000)return send({error:'Pilih file Excel maksimal 4 MB.'},400);
  if(kind!=='balance'&&!allowedAny(admin,[(kind==='orders'?'upload_orders:':'upload_income:')+(market==='SG'?'shopee_sg':'shopee_my')]))return send({error:'Akun tidak memiliki akses untuk upload marketplace ini.'},403);
  if(kind==='balance'&&!allowedAny(admin,['upload_conversion:shopee_my','upload_conversion:shopee_sg']))return send({error:'Akun tidak memiliki akses untuk upload balance.'},403);
  if(kind==='income'&&market!=='SG')return send({error:'Pilih Shopee SG.'},400);
  const buffer=Buffer.from(await file.arrayBuffer());parsed=kind==='income'?parseSgIncome(buffer):parseExportImport(buffer,kind,market);
  if(kind==='balance'&&parsed.rows.some(r=>!allowedAny(admin,['upload_conversion:'+(r.channel_code==='SHOPEE_MY'?'shopee_my':r.channel_code==='SHOPEE_SG'?'shopee_sg':'invalid')])))return send({error:'File berisi marketplace yang tidak diizinkan untuk akun ini.'},403);
  if(parsed.rows.length>10000)return send({error:'Maksimal 10.000 pesanan/transaksi per file.'},400);
 }catch(e){return send({error:e.message||'File tidak dapat dibaca.'},400);}
 const pool=getPool();let db;
 try{
  db=await pool.connect();await db.query('BEGIN');
  // Serialize imports of the same source; replace only the orders explicitly in the file.
  await db.query('SELECT pg_advisory_xact_lock(hashtext($1))',['shopee-export-'+(kind==='balance'?'balance':market)]);
  const channel=market==='SG'?'SHOPEE_SG':'SHOPEE_MY',timezone=market==='SG'?'Asia/Singapore':'Asia/Kuala_Lumpur',currency=market==='SG'?'SGD':'MYR',itemTable=market==='SG'?'erp.shopee_sg_order_items':'erp.shopee_my_order_items';
  const rows=parsed.rows,ids=[...new Set(rows.map(r=>r.order_no))];
  const result=await db.query("SELECT order_no,source_status FROM erp.marketplace_orders WHERE channel_code IN ('SHOPEE_MY','SHOPEE_SG') AND order_no=ANY($1::text[])",[ids]);
  const old=new Map(result.rows.map(r=>[r.order_no,r.source_status]));
  let summary;
  if(kind==='balance'){
   const existing=await db.query("SELECT DISTINCT order_no FROM erp.marketplace_settlement_entries WHERE channel_code IN ('SHOPEE_MY','SHOPEE_SG') AND order_no=ANY($1::text[])",[ids]);
   const incomes=new Set(existing.rows.map(r=>r.order_no));
   const payload=JSON.stringify(rows);
   // Both preview and import perform the same comparison inside the existing lock.
   const comparison=await db.query(balanceCompareSql,[payload]);
   const changes=balanceChangeSummary(comparison.rows);
   summary={count:rows.length,orders:ids.length,matched:ids.filter(n=>incomes.has(n)&&old.has(n)).length,totalIdr:rows.reduce((s,r)=>s+r.amount_idr,0),...changes,
    examples:comparison.rows.slice(0,5).map(r=>({...r,match:incomes.has(r.order_no)&&old.has(r.order_no)?'Cocok':'Menunggu Income / master'}))};
   if(mode==='import'&&!changes.noChanges){
    const saved=await db.query(balanceUpsertSql,[payload]);
    summary.writtenCount=saved.rowCount;
   }
  }else if(kind==='income'){
   const existing=await db.query("SELECT order_no,released_at::text AS released_at,COALESCE(adjustment_reference_id,'') AS reference FROM erp.marketplace_settlement_entries WHERE channel_code='SHOPEE_SG' AND source_entry_type='SHOPEE_SG_INCOME' AND order_no=ANY($1::text[])",[ids]);
   const key=r=>[r.order_no,String(r.released_at).slice(0,19),r.reference||''].join('|');
   const seen=new Set(existing.rows.map(key));
   summary={count:rows.length,orders:ids.length,matched:ids.filter(n=>old.has(n)&&old.get(n)!=='SOURCE_MISSING').length,newOrders:rows.filter(r=>!seen.has(key(r))).length,totalNative:rows.reduce((n,r)=>n+r.net,0),examples:rows.slice(0,5).map(r=>({...r,match:old.has(r.order_no)&&old.get(r.order_no)!=='SOURCE_MISSING'?'Cocok':'Master belum tersedia'}))};
   if(mode==='import'){
    const payload=JSON.stringify(rows);
    await db.query(`INSERT INTO erp.marketplace_orders(channel_code,order_no,source_status,source_order_created_at,source_timezone,currency_code)
     SELECT 'SHOPEE_SG',order_no,'SOURCE_MISSING',MIN(created_at),'Asia/Singapore','SGD' FROM jsonb_to_recordset($1::jsonb) AS x(order_no text,created_at timestamp) GROUP BY order_no ON CONFLICT(channel_code,order_no) DO NOTHING`,[payload]);
    await db.query(`DELETE FROM erp.marketplace_settlement_entries e USING jsonb_to_recordset($1::jsonb) AS x(order_no text,released_at timestamp,reference text) WHERE e.channel_code='SHOPEE_SG' AND e.source_entry_type='SHOPEE_SG_INCOME' AND e.order_no=x.order_no AND e.released_at=x.released_at AND COALESCE(e.adjustment_reference_id,'')=x.reference`,[payload]);
    await db.query(`INSERT INTO erp.marketplace_settlement_entries(seller_center_code,channel_code,order_no,adjustment_reference_id,source_entry_type,released_at,currency_code,gross_income_amount,refund_adjustment_amount,platform_fees_amount,released_net_amount,verification_status,raw_details)
     SELECT 'SHOPEE_SG','SHOPEE_SG',order_no,NULLIF(reference,''),'SHOPEE_SG_INCOME',released_at,'SGD',gross,refunds,fees,net,'needs_review',raw_details FROM jsonb_to_recordset($1::jsonb) AS x(order_no text,reference text,released_at timestamp,gross numeric,refunds numeric,fees numeric,net numeric,raw_details jsonb)`,[payload]);
   }
  }else{
   summary={count:rows.length,items:rows.reduce((s,r)=>s+r.items.length,0),newOrders:ids.filter(n=>!old.has(n)||old.get(n)==='SOURCE_MISSING').length,changed:rows.filter(r=>old.has(r.order_no)&&old.get(r.order_no)!==r.status).length,examples:rows.slice(0,5).map(r=>({order_no:r.order_no,oldStatus:old.get(r.order_no)||'—',newStatus:r.status,items:r.items.length}))};
   if(mode==='import'){
    await db.query(`INSERT INTO erp.marketplace_orders(channel_code,order_no,source_status,source_order_created_at,source_order_paid_at,cancellation_reason,source_timezone,currency_code)
     SELECT $2,order_no,status,created_at,paid_at,cancellation_reason,$3,$4 FROM jsonb_to_recordset($1::jsonb) AS x(order_no text,status text,created_at timestamp,paid_at timestamp,cancellation_reason text)
     ON CONFLICT(channel_code,order_no) DO UPDATE SET source_status=EXCLUDED.source_status,source_order_created_at=EXCLUDED.source_order_created_at,source_order_paid_at=EXCLUDED.source_order_paid_at,cancellation_reason=EXCLUDED.cancellation_reason,last_synced_at=now()`,[JSON.stringify(rows.map(({items,...r})=>r)),channel,timezone,currency]);
    await db.query(`DELETE FROM ${itemTable} WHERE channel_code=$2 AND order_no=ANY($1::text[])`,[ids,channel]);
    const items=rows.flatMap(r=>r.items.map(i=>({...i,order_no:r.order_no})));
    await db.query(`INSERT INTO ${itemTable}(channel_code,order_no,source_row_no,source_filename,quantity,returned_quantity,return_status,raw_details)
     SELECT $2,order_no,source_row_no,'smart-import',quantity,returned_quantity,return_status,raw_details FROM jsonb_to_recordset($1::jsonb) AS x(order_no text,source_row_no integer,quantity integer,returned_quantity integer,return_status text,raw_details jsonb)`,[JSON.stringify(items),channel]);
   }
  }
  await db.query('COMMIT');return send({...summary,ignored:parsed.ignored,duplicates:parsed.duplicates,imported:mode==='import'&&!summary.noChanges});
 }catch(e){if(db)await db.query('ROLLBACK').catch(()=>{});console.error('shopee-export-import',e.code||e.message);return send({error:'Import tidak berhasil. Tidak ada perubahan parsial; silakan coba lagi.'},503);}
 finally{db?.release();}
}
