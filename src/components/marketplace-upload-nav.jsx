'use client';
import {useEffect,useState} from 'react';
import {createPortal} from 'react-dom';
import Link from 'next/link';
import {usePathname} from 'next/navigation';
const destination='/sales/marketplace-orders/tiktok-tokopedia';
export default function MarketplaceUploadNav(){
 const pathname=usePathname(),[target,setTarget]=useState(null);
 useEffect(()=>{
  let observer=null;
  function locate(){
   const shopee=document.querySelector('.erp-side a[href="/sales/marketplace-orders/shopee-id"]');
   if(shopee?.parentElement?.isConnected){
    setTarget(shopee.parentElement);
    observer?.disconnect();
   }else setTarget(null);
  }
  locate();
  if(!document.querySelector('.erp-side a[href="/sales/marketplace-orders/shopee-id"]')){
   observer=new MutationObserver(locate);
   observer.observe(document.body,{childList:true,subtree:true});
  }
  return()=>observer?.disconnect();
 },[pathname]);
 if(!target||!target.isConnected)return null;
 return createPortal(<Link href={destination} className={'erp-nav-item erp-nav-child erp-shared-upload-nav'+(pathname===destination?' is-active':'')}><span aria-hidden="true">▣</span><span>TikTok & Tokopedia</span></Link>,target);
}
