import {redirect} from 'next/navigation';

export default async function Page({searchParams}){
 const {month,orderNo,channel}=await searchParams;
 const params=new URLSearchParams({marketplace:'tiktok-tokopedia'});
 if(typeof month==='string')params.set('month',month);
 if(typeof orderNo==='string')params.set('orderNo',orderNo);
 if(channel==='TIKTOK_ID'||channel==='TOKOPEDIA')params.set('channel',channel);
 redirect('/finance/rincian-keuangan?'+params);
}
