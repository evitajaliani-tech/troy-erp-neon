import {getPool} from '../../../lib/db.js';
import {assertAdmin} from '../../../lib/guards.js';
import {normalizeAccountEmail,validatePermissions} from '../../../lib/account-permissions.mjs';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const send=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});

// This endpoint remains restricted to the existing ERP_ADMIN_EMAIL guard.
export async function GET(){
 const admin=await assertAdmin();if(admin.error)return admin.error;
 try{
  const result=await getPool().query('SELECT email,display_name,active,permissions,created_at,updated_at FROM erp.account_access ORDER BY email');
  return send({superAdmin:admin.email,accounts:result.rows});
 }catch(e){console.error('ACCOUNT_LIST',e?.code||'');return send({error:'Daftar akun belum dapat dimuat.'},503)}
}

export async function PUT(req){
 const admin=await assertAdmin();if(admin.error)return admin.error;
 // This browser endpoint accepts requests only from its own origin.
 const origin=req.headers.get('origin');
 if(!origin||origin!==new URL(req.url).origin)return send({error:'Permintaan tidak diizinkan.'},403);
 let input;try{input=await req.json()}catch{return send({error:'Data akun tidak valid.'},400)}
 const email=normalizeAccountEmail(input?.email),permissions=validatePermissions(input?.permissions);
 const name=typeof input?.name==='string'?input.name.trim():'';
 if(!email||permissions===null||name.length>120||typeof input?.active!=='boolean')return send({error:'Data akun tidak valid.'},400);
 if(email===admin.email)return send({error:'Akun Super Admin tidak dapat diubah di sini.'},400);
 try{
  await getPool().query(`INSERT INTO erp.account_access(email,display_name,active,permissions,updated_by)
   VALUES ($1,$2,$3,$4,$5) ON CONFLICT(email) DO UPDATE SET display_name=EXCLUDED.display_name,
   active=EXCLUDED.active,permissions=EXCLUDED.permissions,updated_by=EXCLUDED.updated_by,updated_at=now()`,
   [email,name,input.active,permissions,admin.email]);
  return send({ok:true});
 }catch(e){console.error('ACCOUNT_SAVE',e?.code||'');return send({error:'Akun belum dapat disimpan.'},503)}
}
