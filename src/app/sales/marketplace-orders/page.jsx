import AppShell from '../../../components/erp-shell.jsx';
import Dashboard from '../../../components/marketplace-refund-outcome.jsx';
import '../../../components/marketplace-dashboard-v2.css';
export const metadata={title:'Dashboard Marketplace Orders | TROY ERP'};
export default function Page(){return <AppShell crumbs={[{label:'Sales',href:'/sales'},{label:'Marketplace Orders'}]}><Dashboard/></AppShell>}