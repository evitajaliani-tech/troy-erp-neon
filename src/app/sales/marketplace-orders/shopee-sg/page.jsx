import AppShell from '../../../../components/erp-shell.jsx';
import ShopeeSgOrders from '../../../../components/shopee-sg-orders.jsx';
import '../../../../components/shopee-orders.css';
import '../../../../components/shopee-detail.css';
import '../../../../components/shopee-cancellation.css';
import '../../../../components/shopee-cancellation-filter.css';
import '../../../../components/shopee-smart.css';
import '../../../../components/shopee-multipart.css';
import '../../../../components/shopee-wide.css';
import '../../../../components/shopee-status-wrap.css';
import '../../../../components/shopee-table-proportions.css';
import '../../../../components/shopee-conflict-confirm.css';
import '../../../../components/orders-ui.css';
import '../../../../components/shopee-id-finance.css';
export const metadata={title:'Shopee SG | TROY ERP'};
export default function ShopeeSgPage(){
 return <AppShell crumbs={[{label:'Sales',href:'/sales'},{label:'Marketplace Orders',href:'/sales/marketplace-orders'},{label:'Shopee SG'}]}><ShopeeSgOrders/></AppShell>;
}
