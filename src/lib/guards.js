import {getAuth} from './auth.js';
import {getPool} from './db.js';
import {resolveAccountAccess,allowedAny} from './account-authorization.mjs';
export async function assertAdmin() {
  let data;
  try { ({data} = await getAuth().getSession()); }
  catch(e){return {error:Response.json({error:e.message},{status:503})};}
  const user = data?.user;
  if (!user) return {error:Response.json({error:'Silakan masuk ke akun TROY ERP terlebih dahulu.'},{status:401})};
  if (!process.env.ERP_ADMIN_EMAIL || user.email?.toLowerCase()!==process.env.ERP_ADMIN_EMAIL.toLowerCase()) return {error:Response.json({error:'Akun ini bukan administrator impor.'},{status:403})};
  if (user.emailVerified!==true) return {error:Response.json({error:'Email harus terverifikasi.'},{status:403})};
  return {email:user.email.toLowerCase()};
}

// Used by new endpoints only after their output is reviewed for the requested
// permission. Existing endpoints retain assertAdmin until that review is done.
export async function getAuthorizedAccount(){
 try{
  const {data}=await getAuth().getSession();
  if(!data?.user)return {error:Response.json({error:'Silakan masuk terlebih dahulu.'},{status:401})};
  const account=await resolveAccountAccess(data.user,process.env.ERP_ADMIN_EMAIL,async email=>{
   const result=await getPool().query('SELECT active,permissions FROM erp.account_access WHERE email=$1',[email]);
   return result.rows[0];
  });
  if(!account)return {error:Response.json({error:'Akun belum diaktifkan atau email belum terverifikasi.'},{status:403})};
  return account;
 }catch(e){console.error('ACCOUNT_AUTHORIZATION',e?.code||e?.name||'unknown');return {error:Response.json({error:'Pemeriksaan akses belum tersedia.'},{status:503})};}
}

export async function assertMenuAccess(permissions){
 const account=await getAuthorizedAccount();
 if(account.error)return account;
 if(!allowedAny(account,permissions))return {error:Response.json({error:'Akun tidak memiliki akses untuk menu ini.'},{status:403})};
 return account;
}
