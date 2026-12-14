
'use client';
import {useEffect,useState} from 'react';
import {createPortal} from 'react-dom';
import Link from 'next/link';
import {usePathname} from 'next/navigation';

export default function FinanceNavigation(){
 const pathname=usePathname();
 const [host,setHost]=useState(null);
 const [open,setOpen]=useState(true);
 useEffect(()=>{
   const update=()=>{
     const el=document.querySelector('.erp-side .erp-nav');
     setHost(old=>old===el?old:el);
   };
   update();
   const observer=new MutationObserver(update);
   observer.observe(document.body,{childList:true,subtree:true});
   return()=>observer.disconnect();
 },[]);
 useEffect(()=>{if(pathname?.startsWith('/finance'))setOpen(true);},[pathname]);
 if(!host||!host.isConnected)return null;
 return createPortal(
 <section className="erp-finance-nav" aria-label="Finance">
   <button type="button" className={'erp-nav-item erp-finance-parent'+(pathname?.startsWith('/finance')?' is-parent-active':'')}
       onClick={()=>setOpen(v=>!v)} aria-expanded={open}>
     <span className="erp-finance-icon" aria-hidden="true">▣</span>
     <span className="erp-finance-text">Finance</span>
     <span className={'erp-finance-chevron'+(open?' opened':'')} aria-hidden="true">⌄</span>
   </button>
   {open&&<>
     <Link href="/finance/marketplace-finance"
       className={'erp-nav-item erp-nav-child erp-finance-child'+(pathname==='/finance/marketplace-finance'?' is-active':'')}>
       <span className="erp-finance-child-icon" aria-hidden="true">•</span><span>Marketplace Finance</span>
     </Link>
     <Link href="/finance/marketplace-finance/upload/shopee-id"
       aria-current={pathname?.startsWith('/finance/marketplace-finance/upload/shopee-id')?'page':undefined}
       className={'erp-nav-item erp-nav-child erp-finance-child'+(pathname?.startsWith('/finance/marketplace-finance/upload/shopee-id')?' is-active':'')}>
       <span className="erp-finance-child-icon" aria-hidden="true">↳</span><span>Upload Pencairan Shopee ID</span>
     </Link>
     <Link href="/finance/marketplace-finance/upload/tiktok-tokopedia"
       aria-current={pathname?.startsWith('/finance/marketplace-finance/upload/tiktok-tokopedia')?'page':undefined}
       className={'erp-nav-item erp-nav-child erp-finance-child'+(pathname?.startsWith('/finance/marketplace-finance/upload/tiktok-tokopedia')?' is-active':'')}>
       <span className="erp-finance-child-icon" aria-hidden="true">↳</span><span>Upload Pencairan TikTok &amp; Tokopedia</span>
     </Link>
   </>}
 </section>,host);
}