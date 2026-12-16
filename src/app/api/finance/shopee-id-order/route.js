import {getPool} from '../../../../lib/db.js';
import {assertAdmin} from '../../../../lib/guards.js';
import {shopeeIncomeOrderSql,groupShopeeIncome} from '../../../../lib/shopee-id-income-order.mjs';

export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;
const send=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});

export async function GET(request){
 const auth=await assertAdmin();
 if(auth.error)return auth.error;
 const orderNo=(new URL(request.url).searchParams.get('orderNo')||'').trim().toUpperCase();
 if(!/^[A-Z0-9-]{8,50}$/.test(orderNo))return send({error:'Nomor pesanan Shopee ID tidak valid.'},400);
 try{
  const {rows}=await getPool().query(shopeeIncomeOrderSql,[orderNo]);
  if(rows.length>500)return send({error:'Ada lebih dari 500 transaksi. Periksa melalui laporan bulanan.'},409);
  return send(groupShopeeIncome(orderNo,rows));
 }catch(error){
  console.error('SHOPEE_INCOME_ORDER_FAILED',error?.code||'UNKNOWN');
  return send({error:'Rincian penghasilan Shopee ID belum dapat dimuat.'},503);
 }
}
