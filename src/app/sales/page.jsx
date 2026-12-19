import AppShell from '../../components/erp-shell.jsx';
import SalesDashboard from '../../components/sales-dashboard.jsx';
import '../../components/marketplace-finance.css';
import '../../components/sales-dashboard.css';
export const metadata={title:'Dashboard Sales | TROY ERP'};
export default function Sales(){return <AppShell crumbs={[{label:'Sales'}]}><SalesDashboard/></AppShell>}