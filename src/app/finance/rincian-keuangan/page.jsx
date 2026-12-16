import {Suspense} from 'react';
import AppShell from '../../../components/erp-shell.jsx';
import FinanceOrderDetail from '../../../components/tt-tp-finance-corrections.jsx';
import '../../../components/tt-tp-finance-corrections.css';
import '../../../components/tt-tp-finance-component-tree.css';

export const metadata={title:'Rincian Keuangan | TROY ERP'};
export default function Page(){
 return <AppShell crumbs={[{label:'Finance',href:'/finance'},{label:'Rincian Keuangan'}]}>
  <Suspense fallback={<p>Memuat rincian keuangan...</p>}><FinanceOrderDetail/></Suspense>
 </AppShell>;
}
