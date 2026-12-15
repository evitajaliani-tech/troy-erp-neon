import AppShell from '../../../components/erp-shell.jsx';
import MarketplaceFinance from '../../../components/marketplace-finance.jsx';
import Link from 'next/link';
import '../../../components/marketplace-finance.css';
import '../../../components/tt-tp-finance-component-tree.css';
import '../../../components/shopee-id-finance.css';
import '../../../components/order-income-reconciliation.css';
import '../../../components/tt-tp-finance-shopee-layout.css';
export const metadata={title:'Marketplace Finance | TROY ERP'};
export default function MarketplaceFinancePage(){
 return <AppShell crumbs={[{label:'Finance',href:'/finance'},{label:'Marketplace Finance'}]}>
   <div style={{display:'flex',justifyContent:'flex-end',gap:12,flexWrap:'wrap',marginBottom:14}}>
     <Link href="/finance/marketplace-finance/rincian" className="erp-btn erp-btn-secondary">Rincian Keuangan per Pesanan</Link>
     <Link href="/finance/marketplace-finance/tiktok-tokopedia" className="erp-btn erp-btn-secondary">Rincian & Kumpulan Koreksi TikTok Tokopedia</Link>
     <Link href="/finance/marketplace-finance/mapping" className="erp-btn erp-btn-secondary">Master Mapping Pencairan</Link>
     <Link href="/finance/marketplace-finance/upload/shopee-id" className="erp-btn erp-btn-secondary">Upload Pencairan Shopee ID</Link>
     <Link href="/finance/marketplace-finance/upload/tiktok-tokopedia" className="erp-btn erp-btn-secondary">Upload Pencairan TikTok & Tokopedia</Link>
   </div>
   <MarketplaceFinance/>
 </AppShell>;
}