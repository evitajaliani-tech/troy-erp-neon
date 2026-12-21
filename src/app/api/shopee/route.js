import {getPool} from '../../../lib/db.js';
import {assertMenuAccess} from '../../../lib/guards.js';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=300;
const reply=(payload,status=200)=>Response.json(payload,{status,headers:{'Cache-Control':'no-store'}});
const fail=(status,msg)=>reply({error:msg},status);
export async function GET(){
 const a=await assertMenuAccess(['upload_orders:shopee_id']);if(a.error)return a.error;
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

// The old finish action wrote directly to the master without a Smart Import preview.
// Keep the history endpoint and tell old clients how to start the current flow.
export async function POST(){
 const admin=await assertMenuAccess(['upload_orders:shopee_id']);
 if(admin.error)return admin.error;
 return fail(410,'Unggahan lama sudah dinonaktifkan. Gunakan Smart Import di Upload Master Pesanan untuk Shopee ID.');
}
