import {getAuth} from '../../../lib/auth.js';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(){
  const checks={baseUrlConfigured:Boolean(process.env.NEON_AUTH_BASE_URL),secretConfigured:Boolean(process.env.NEON_AUTH_COOKIE_SECRET),authServer:null,authProxyMethods:[],sdkError:null};
  try {
    const h=getAuth().handler();
    checks.authProxyMethods=Object.keys(h);
  }catch(e){checks.sdkError={name:e?.name||'Error',message:e?.message||'unknown'};}
  try{
    const base=process.env.NEON_AUTH_BASE_URL;
    if(base){
      const r=await fetch(base.replace(/\/$/,'')+'/ok',{cache:'no-store',signal:AbortSignal.timeout(8000)});
      checks.authServer={status:r.status,ok:r.ok};
    }
  }catch(e){checks.authServer={networkError:e?.code||e?.cause?.code||e?.name||'unknown'};}
  return Response.json({checks},{status:200,headers:{'Cache-Control':'no-store'}});
}