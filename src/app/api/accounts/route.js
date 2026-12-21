import {getPool} from '../../../lib/db.js';
import {assertAdmin} from '../../../lib/guards.js';
import {getAuth} from '../../../lib/auth.js';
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

export async function POST(req){
 const admin=await assertAdmin();if(admin.error)return admin.error;
 if(req.headers.get('origin')!==new URL(req.url).origin)return send({error:'Permintaan tidak diizinkan.'},403);
 let input;try{input=await req.json()}catch{return send({error:'Data akun tidak valid.'},400)}
 const email=normalizeAccountEmail(input?.email),permissions=validatePermissions(input?.permissions);
 const name=typeof input?.name==='string'?input.name.trim():'';
 const password=input?.password;
 if(!email||!name||name.length>120||typeof password!=='string'||password.length<8||password.length>128||permissions===null||typeof input?.active!=='boolean')return send({error:'Data akun tidak valid.'},400);
 if(email===admin.email)return send({error:'Akun Super Admin tidak dapat dibuat ulang.'},400);
 try{
  const pool=getPool();
  const existing=await pool.query('SELECT 1 FROM erp.account_access WHERE email=$1',[email]);
  if(existing.rowCount)return send({error:'Email sudah ada dalam daftar akses.'},409);
  const result=await getAuth().admin.createUser({email,password,name,role:'user'});
  if(result?.error||!result?.data?.user?.id)return send({error:'Akun login tidak dapat dibuat. Periksa email atau hubungi administrator.'},400);
  try{await pool.query('INSERT INTO erp.account_access(email,display_name,active,permissions,updated_by) VALUES ($1,$2,$3,$4,$5)',[email,name,input.active,permissions,admin.email]);}
  catch(e){console.error('ACCOUNT_ACCESS_CREATE',e?.code||'');return send({error:'Akun login dibuat, tetapi akses belum tersimpan. Tambahkan email tersebut ke daftar akses.'},503)}
  return send({ok:true});
 }catch(e){console.error('ACCOUNT_CREATE',e?.code||e?.name||'unknown');return send({error:'Akun login belum dapat dibuat.'},503)}
}
