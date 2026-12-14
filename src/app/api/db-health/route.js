import { getPool } from '../../../lib/db.js';
export const runtime='nodejs';
export const dynamic='force-dynamic';
let recent=null;
export async function GET(){
 if(recent&&Date.now()-recent.at<30000)return Response.json(recent.value,{headers:{'Cache-Control':'private,no-store'}});
 const status={service:'troy-erp-neon',dbConnected:false,importsSchemaReady:false};
 try{
  const pool=getPool();
  const r=await pool.query("SELECT (SELECT COUNT(*)::integer FROM erp.shopee_id_excel_column_map) AS mapped, HAS_TABLE_PRIVILEGE(current_user,'erp.shopee_id_upload_jobs','INSERT') AS can_upload, HAS_TABLE_PRIVILEGE(current_user,'erp.shopee_id_orders','SELECT') AS can_read");
  status.dbConnected=true;
  status.importsSchemaReady=r.rows[0].mapped===50&&r.rows[0].can_upload===true&&r.rows[0].can_read===true;
 }catch(e){
  console.error('TROY_NEON_HEALTH_FAIL',{code:e?.code||'UNKNOWN',message:e?.message?.slice(0,190)});
 }
 recent={at:Date.now(),value:status};
 return Response.json(status,{status:status.dbConnected&&status.importsSchemaReady?200:503,headers:{'Cache-Control':'private,no-store'}});
}