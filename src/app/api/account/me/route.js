import {getAuthorizedAccount} from '../../../../lib/guards.js';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(){
 const account=await getAuthorizedAccount();
 if(account.error)return account.error;
 return Response.json({email:account.email,superAdmin:account.superAdmin,permissions:account.permissions},{headers:{'Cache-Control':'private, no-store'}});
}
