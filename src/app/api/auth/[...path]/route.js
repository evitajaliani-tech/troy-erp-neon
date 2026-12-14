import {getAuth} from '../../../../lib/auth.js';
export const runtime='nodejs';
async function delegate(request, context) {
  try {
    const handlers=getAuth().handler();
    const method=request.method.toUpperCase();
    if(typeof handlers[method]!=='function') {
      return Response.json({error:'Metode autentikasi tidak didukung.'},{status:405});
    }
    // Neon Auth route handler membutuhkan context.params dari Next.js.
    return await handlers[method](request,context);
  } catch(e) {
    console.error('TROY_AUTH_PROXY_ERROR',{name:e?.name,code:e?.code,message:e?.message,cause:e?.cause?.message});
    return Response.json({error:'Layanan login sedang bermasalah.',code:'AUTH_PROXY_ERROR'},{status:503});
  }
}
export {delegate as GET,delegate as POST,delegate as PUT,delegate as DELETE,delegate as PATCH};