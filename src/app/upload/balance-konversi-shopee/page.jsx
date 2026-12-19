import AppShell from '../../../components/erp-shell.jsx';
import ShopeeExportUpload from '../../../components/shopee-export-upload.jsx';
import '../../../components/shopee-orders.css';
import '../../../components/shopee-smart.css';
import '../../../components/shopee-multipart.css';
import '../../../components/upload-workspace.css';

export const metadata={title:'Balance Konversi Shopee Luar Negeri | TROY ERP'};
export default function Page(){
 return <AppShell crumbs={[{label:'Upload'},{label:'Balance Konversi Shopee Luar Negeri'}]}>
  <div className="upload-workspace">
   <div className="upload-heading"><h1>Balance Konversi Shopee Luar Negeri</h1></div>
   <ShopeeExportUpload/>
  </div>
 </AppShell>;
}
