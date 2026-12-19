import AppShell from '../../components/erp-shell.jsx';
import FinanceDashboard from '../../components/finance-dashboard.jsx';
import '../../components/marketplace-finance.css';
export const metadata={title:'Dashboard Finance | TROY ERP'};
export default function FinanceIndex(){
 return <AppShell crumbs={[{label:'Finance'}]}><FinanceDashboard/></AppShell>;
}