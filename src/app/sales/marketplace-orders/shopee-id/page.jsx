import AppShell from '../../../../components/erp-shell.jsx';
import ShopeeOrderReturnSplit from '../../../../components/shopee-order-return-split.jsx';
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
import '../../../../components/shopee-return-split.css';
import '../../../../components/shopee-processing.css';
import '../../../../components/shopee-hide-review-notice.css';
import '../../../../components/shopee-no-download.css';
export const metadata={title:'Shopee ID | TROY ERP',description:'Smart Import, Retur Full, Retur Sebagian, dan Pengembalian Dalam Proses Shopee Indonesia'};
export default function ShopeeId(){
 return <AppShell crumbs={[{label:'Sales',href:'/sales'},{label:'Marketplace Orders',href:'/sales/marketplace-orders'},{label:'Shopee ID'}]}>
  <ShopeeOrderReturnSplit/>
 </AppShell>;
}