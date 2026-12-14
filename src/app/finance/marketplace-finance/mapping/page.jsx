import AppShell from '../../../../components/erp-shell.jsx';
import MappingManager from '../../../../components/shopee-mapping-manager.jsx';
export const metadata={title:'Dynamic Mapping Pencairan Shopee ID | TROY ERP'};
export default function Page(){return <AppShell crumbs={[{label:'Finance',href:'/finance'},{label:'Marketplace Finance',href:'/finance/marketplace-finance'},{label:'Dynamic Mapping'}]}><MappingManager/></AppShell>}