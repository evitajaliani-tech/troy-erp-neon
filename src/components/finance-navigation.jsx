'use client';
import {Icon} from './volt-ui.jsx';
import {useState} from 'react';
import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {mayViewPath} from '../lib/account-permissions.mjs';
import {useAccount} from './account-context.jsx';

export const financeLinks=[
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
 const account=useAccount();
 links=links.filter(([url])=>mayViewPath(account,url));

 const active=links.some(([url])=>url===path);
 const [open,setOpen]=useState(active);
 if(!links.length)return null;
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

function FinanceGroup(){
 const path=usePathname();
 const account=useAccount();
 const links=financeLinks.filter(([url])=>mayViewPath(account,url));
 const canDashboard=mayViewPath(account,'/finance');
 const active=path==='/finance'||path.startsWith('/finance/');
 const [open,setOpen]=useState(active);
 if(!canDashboard&&!links.length)return null;
 return <section className="erp-finance-nav" aria-label="Finance">
  <div className="erp-nav-heading">
   <Link href={canDashboard?'/finance':links[0][0]} onClick={()=>setOpen(true)} aria-current={path==='/finance'?'page':undefined}
    className={'erp-nav-item erp-nav-parent '+(path==='/finance'?'is-active':active?'is-parent-active':'')}>
    <span className="erp-nav-icon" aria-hidden="true"><Icon name="wallet"/></span>Finance
   </Link>
   <button type="button" className="erp-chevron" aria-label={open?'Tutup menu Finance':'Buka menu Finance'} aria-expanded={open}
    onClick={()=>setOpen(v=>!v)}><Icon name="down" size={16}/></button>
  </div>
  {open&&links.map(([url,label])=><Link key={url} href={url}
    aria-current={path===url?'page':undefined}
    className={'erp-nav-item erp-nav-child erp-finance-child'+(path===url?' is-active':'')}>
    <span className="erp-finance-child-icon" aria-hidden="true">•</span><span>{label}</span>
  </Link>)}
 </section>;
}

export default function FinanceNavigation(){
 return <>
  <FinanceGroup/>
  <NavigationGroup name="Upload" icon="upload" links={uploadLinks}/>
 </>;
}
