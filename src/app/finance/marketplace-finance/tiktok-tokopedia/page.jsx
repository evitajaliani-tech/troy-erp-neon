import AppShell from '../../../../components/erp-shell.jsx';
import {Suspense} from 'react';
import TikTokTokopediaFinanceCorrections from '../../../../components/tt-tp-finance-corrections.jsx';
import '../../../../components/tt-tp-finance-corrections.css';
import '../../../../components/tt-tp-finance-component-tree.css';
export const metadata={title:'Rincian & Kumpulan Koreksi TikTok Tokopedia | TROY ERP'};
export default function Page(){
 return <AppShell crumbs={[
  {label:'Finance',href:'/finance'},
  {label:'Marketplace Finance',href:'/finance/marketplace-finance'},
  {label:'TikTok & Tokopedia – Kumpulan Koreksi'}
 ]}><Suspense fallback={<p>Memuat rincian TikTok–Tokopedia...</p>}><TikTokTokopediaFinanceCorrections/></Suspense></AppShell>;
}
