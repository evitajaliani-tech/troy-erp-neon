import {normalizeAccountEmail,validatePermissions} from './account-permissions.mjs';

// Session identity, never a client-supplied email, is the source of authority.
export async function resolveAccountAccess(user,superAdminEmail,loadAccount){
 const email=normalizeAccountEmail(user?.email);
 if(!email||user?.emailVerified!==true)return null;
 const superEmail=normalizeAccountEmail(superAdminEmail);
 if(superEmail&&email===superEmail)return {email,active:true,superAdmin:true,permissions:[]};
 const row=await loadAccount(email);
 if(!row||row.active!==true)return null;
 const permissions=validatePermissions(row.permissions);
 if(permissions===null)return null;
 return {email,active:true,superAdmin:false,permissions};
}

export function allowedAny(account,permissions){
 return Boolean(account?.active&&(account.superAdmin||permissions.some(key=>account.permissions.includes(key))));
}

const channelCodes={shopee_id:['SHOPEE_ID'],shopee_my:['SHOPEE_MY'],shopee_sg:['SHOPEE_SG'],tt_tp:['TIKTOK_ID','TOKOPEDIA']};
export function permittedChannels(account,group){
 if(!account?.active)return [];
 return Object.entries(channelCodes).flatMap(([market,codes])=>
  account.superAdmin||account.permissions.includes(group+':'+market)?codes:[]);
}
