'use client';
import {Icon} from './volt-ui.jsx';
import {useState} from 'react';
import Link from 'next/link';
import {usePathname} from 'next/navigation';

export const financeLinks=[
 ['/finance','Dashboard Finance'],
 ['/finance/marketplace-finance','Marketplace Finance'],
 ['/finance/rincian-keuangan','Rincian Keuangan'],
 ['/finance/marketplace-finance/mapping','Master Mapping Pencairan']
];
export const uploadLinks=[
 ['/upload/master-pesanan','Upload Master Pesanan'],
 ['/upload/master-return-refund','Upload Master Return/Refund'],
 ['/upload/master-pencairan','Upload Master Pencairan'],
 ['/upload/balance-konversi-shopee','Upload Master Balance Konversi Shopee Flexi']
];

function NavigationGroup({name,icon,links}){
 const path=usePathname();

 const active=links.some(([url])=>url===path);
 const [open,setOpen]=useState(active);
 return <section className="erp-finance-nav" aria-label={name}>
  <button type="button" className={'erp-nav-item erp-finance-parent'+(active?' is-parent-active':'')}
    onClick={()=>setOpen(v=>!v)} aria-expanded={open}>
   <span className="erp-finance-icon" aria-hidden="true"><Icon name={icon}/></span>
   <span className="erp-finance-text">{name}</span>
   <span className={'erp-finance-chevron'+(open?' opened':'')} aria-hidden="true"><Icon name="down" size={16}/></span>
  </button>
  {open&&links.map(([url,label])=><Link key={url} href={url}
    aria-current={path===url?'page':undefined}
    className={'erp-nav-item erp-nav-child erp-finance-child'+(path===url?' is-active':'')}>
    <span className="erp-finance-child-icon" aria-hidden="true">•</span><span>{label}</span>
  </Link>)}
 </section>;
}

export default function FinanceNavigation(){
 return <>
  <NavigationGroup name="Finance" icon="wallet" links={financeLinks}/>
  <NavigationGroup name="Upload" icon="upload" links={uploadLinks}/>
 </>;
}
