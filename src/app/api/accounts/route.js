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

async function findAuthUser(auth,email){
 const result=await auth.admin.listUsers({query:{filterField:'email',filterValue:email,filterOperator:'eq',limit:2}});
 if(result?.error||!Array.isArray(result?.data?.users))throw Error('AUTH_LOOKUP_FAILED');
 const matches=result.data.users.filter(user=>normalizeAccountEmail(user.email)===email);
 if(matches.length>1)throw Error('AUTH_LOOKUP_AMBIGUOUS');
 const user=matches[0]||null;
 if(user&&(!user.id||typeof user.role!=='string'||!user.role.trim()||user.role.split(',').some(x=>x.trim().toLowerCase().includes('admin'))))throw Error('AUTH_PROTECTED');
 return user;
}

export async function PATCH(req){
 const admin=await assertAdmin();if(admin.error)return admin.error;
 if(req.headers.get('origin')!==new URL(req.url).origin)return send({error:'Permintaan tidak diizinkan.'},403);
 let input;try{input=await req.json()}catch{return send({error:'Data akun tidak valid.'},400)}
 const email=normalizeAccountEmail(input?.email),password=input?.password;
 if(!email||email===admin.email||typeof password!=='string'||password.length<8||password.length>128)return send({error:'Data akun atau password tidak valid.'},400);
 try{
  const pool=getPool(),existing=await pool.query('SELECT 1 FROM erp.account_access WHERE email=$1',[email]);
  if(!existing.rowCount)return send({error:'Sub admin tidak ditemukan.'},404);
  const auth=getAuth(),user=await findAuthUser(auth,email);
  if(!user)return send({error:'Akun login belum tersedia untuk email ini.'},404);
  const changed=await auth.admin.setUserPassword({userId:user.id,newPassword:password});
  if(changed?.error||!changed?.data)return send({error:'Password belum dapat diubah.'},503);
  const revoked=await auth.admin.revokeUserSessions({userId:user.id});
  if(revoked?.error||!revoked?.data)return send({error:'Password telah diubah, tetapi sesi lama belum dapat dikeluarkan. Nonaktifkan akses sampai sesi lama ditangani.'},503);
  return send({ok:true});
 }catch(e){console.error('ACCOUNT_PASSWORD',e?.code||e?.message||'unknown');return send({error:'Password belum dapat diubah.'},503)}
}

export async function DELETE(req){
 const admin=await assertAdmin();if(admin.error)return admin.error;
 if(req.headers.get('origin')!==new URL(req.url).origin)return send({error:'Permintaan tidak diizinkan.'},403);
 let input;try{input=await req.json()}catch{return send({error:'Data akun tidak valid.'},400)}
 const email=normalizeAccountEmail(input?.email);
 if(!email||email===admin.email)return send({error:'Akun tidak dapat dihapus.'},400);
 try{
  const pool=getPool(),existing=await pool.query('SELECT 1 FROM erp.account_access WHERE email=$1',[email]);
  if(!existing.rowCount)return send({error:'Sub admin tidak ditemukan.'},404);
  const auth=getAuth(),user=await findAuthUser(auth,email);
  await pool.query('UPDATE erp.account_access SET active=false,updated_at=now(),updated_by=$2 WHERE email=$1',[email,admin.email]);
  if(user){const removed=await auth.admin.removeUser({userId:user.id});if(removed?.error||!removed?.data)return send({error:'Akses telah dinonaktifkan, tetapi akun login belum berhasil dihapus.'},503);}
  await pool.query('DELETE FROM erp.account_access WHERE email=$1',[email]);
  return send({ok:true});
 }catch(e){console.error('ACCOUNT_DELETE',e?.code||e?.message||'unknown');return send({error:'Akun belum berhasil dihapus. Periksa status akses sebelum mencoba lagi.'},503)}
}
