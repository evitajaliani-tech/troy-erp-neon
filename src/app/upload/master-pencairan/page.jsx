import {Suspense} from 'react';
import AppShell from '../../../components/erp-shell.jsx';
import UploadWorkspace from '../../../components/upload-workspace.jsx';
import '../../../components/shopee-income-upload.css';
import '../../../components/tt-tp-income-upload.css';
import '../../../components/upload-workspace.css';

export const metadata={title:'Upload Master Pencairan | TROY ERP'};
export default function Page(){
 return <AppShell crumbs={[{label:'Upload'},{label:'Upload Master Pencairan'}]}>
  <Suspense fallback={<p>Memuat pilihan marketplace...</p>}><UploadWorkspace kind="income"/></Suspense>
 </AppShell>;
}
