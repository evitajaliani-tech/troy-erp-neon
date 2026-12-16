import {redirect} from 'next/navigation';

export default async function Page({searchParams}){
 const {orderNo}=await searchParams;
 const params=new URLSearchParams({marketplace:'shopee-id'});
 if(typeof orderNo==='string')params.set('orderNo',orderNo);
 redirect('/finance/rincian-keuangan?'+params);
}
