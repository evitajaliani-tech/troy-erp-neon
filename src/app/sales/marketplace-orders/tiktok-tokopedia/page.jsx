import AppShell from '../../../../components/erp-shell.jsx';
import TikTokTokopediaPage from '../../../../components/marketplace-orders-shopee-layout.jsx';
import '../../../../components/marketplace.css';
import '../../../../components/marketplace-combined.css';
import '../../../../components/marketplace-shopee-theme.css';
import '../../../../components/shopee-orders.css';
import '../../../../components/shopee-cancellation-filter.css';
import '../../../../components/shopee-wide.css';
import '../../../../components/orders-ui.css';
export const metadata={title:'TikTok & Tokopedia | TROY ERP'};
export default function Page(){
 return <AppShell crumbs={[{label:'Sales',href:'/sales'},{label:'Marketplace Orders',href:'/sales/marketplace-orders'},{label:'TikTok & Tokopedia'}]}>
  <TikTokTokopediaPage/>
 </AppShell>;
}
