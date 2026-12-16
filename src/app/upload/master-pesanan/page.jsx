import {Suspense} from 'react';
import AppShell from '../../../components/erp-shell.jsx';
import UploadWorkspace from '../../../components/upload-workspace.jsx';
import '../../../components/shopee-orders.css';
import '../../../components/shopee-smart.css';
import '../../../components/shopee-multipart.css';
import '../../../components/shopee-conflict-confirm.css';
import '../../../components/marketplace.css';
import '../../../components/marketplace-combined.css';
import '../../../components/marketplace-shopee-theme.css';
import '../../../components/upload-workspace.css';

export const metadata={title:'Upload Master Pesanan | TROY ERP'};
export default function Page(){
 return <AppShell crumbs={[{label:'Upload'},{label:'Upload Master Pesanan'}]}>
  <Suspense fallback={<p>Memuat pilihan marketplace...</p>}><UploadWorkspace kind="orders"/></Suspense>
 </AppShell>;
}
