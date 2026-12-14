import AppShell from '../../../../components/erp-shell.jsx';
import TikTokTokopediaPage from '../../../../components/marketplace-orders-shopee-layout.jsx';
import '../../../../components/marketplace.css';
import '../../../../components/marketplace-combined.css';
import '../../../../components/marketplace-shopee-theme.css';
import '../../../../components/marketplace-dashboard-summary.css';
import '../../../../components/marketplace-polished.css';
import '../../../../components/marketplace-heading-correction.css';
import '../../../../components/marketplace-shopee-alignment.css';
import '../../../../components/marketplace-typography-shopee.css';
export const metadata={title:'TikTok & Tokopedia | TROY ERP'};
export default function Page(){
 return <AppShell crumbs={[{label:'Sales',href:'/sales'},{label:'Marketplace Orders',href:'/sales/marketplace-orders'},{label:'TikTok & Tokopedia'}]}>
  <TikTokTokopediaPage/>
 </AppShell>;
}