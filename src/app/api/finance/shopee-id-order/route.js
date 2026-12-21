import {getPool} from '../../../../lib/db.js';
import {assertMenuAccess} from '../../../../lib/guards.js';
import {shopeeIncomeOrderSql,groupShopeeIncome} from '../../../../lib/shopee-id-income-order.mjs';
import {validOrderMonth} from '../../../../lib/finance-order-month.mjs';

export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;
const send=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});

export async function GET(request){
 const auth=await assertMenuAccess(['finance_details:shopee_id']);
 if(auth.error)return auth.error;
 const params=new URL(request.url).searchParams;
 const orderNo=(params.get('orderNo')||'').trim().toUpperCase();
 const month=params.get('month');
 if(month!==null&&!validOrderMonth(month))return send({error:'Bulan pesanan tidak valid.'},400);
 if(!/^[A-Z0-9-]{8,50}$/.test(orderNo))return send({error:'Nomor pesanan Shopee ID tidak valid.'},400);
 try{
  const {rows}=await getPool().query(shopeeIncomeOrderSql,[orderNo,month?month+'-01':null]);
  if(rows.length>500)return send({error:'Ada lebih dari 500 transaksi. Periksa melalui laporan bulanan.'},409);
  return send(groupShopeeIncome(orderNo,rows));
 }catch(error){
  console.error('SHOPEE_INCOME_ORDER_FAILED',error?.code||'UNKNOWN');
  return send({error:'Rincian penghasilan Shopee ID belum dapat dimuat.'},503);
 }
}
