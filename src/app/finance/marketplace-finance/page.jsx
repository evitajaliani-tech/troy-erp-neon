import AppShell from '../../../components/erp-shell.jsx';
import MarketplaceFinance from '../../../components/marketplace-finance.jsx';
import '../../../components/marketplace-finance.css';
import '../../../components/tt-tp-finance-component-tree.css';
import '../../../components/shopee-id-finance.css';
import '../../../components/order-income-reconciliation.css';
import '../../../components/tt-tp-finance-shopee-layout.css';
export const metadata={title:'Marketplace Finance | TROY ERP'};
export default function MarketplaceFinancePage(){
 return <AppShell crumbs={[{label:'Finance',href:'/finance'},{label:'Marketplace Finance'}]}>
   <MarketplaceFinance/>
 </AppShell>;
}