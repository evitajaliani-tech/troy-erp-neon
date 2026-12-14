import {getAuth} from './auth.js';
export async function assertAdmin() {
  let data;
  try { ({data} = await getAuth().getSession()); }
  catch(e){return {error:Response.json({error:e.message},{status:503})};}
  const user = data?.user;
  if (!user) return {error:Response.json({error:'Silakan masuk ke akun TROY ERP terlebih dahulu.'},{status:401})};
  if (!process.env.ERP_ADMIN_EMAIL || user.email?.toLowerCase()!==process.env.ERP_ADMIN_EMAIL.toLowerCase()) return {error:Response.json({error:'Akun ini bukan administrator impor.'},{status:403})};
  if (user.emailVerified===false) return {error:Response.json({error:'Email harus terverifikasi.'},{status:403})};
  return {email:user.email.toLowerCase()};
}