import AppShell from '../../../components/erp-shell.jsx';
import ShopeeExportUpload from '../../../components/shopee-export-upload.jsx';
import '../../../components/shopee-orders.css';
import '../../../components/shopee-smart.css';
import '../../../components/shopee-multipart.css';
import '../../../components/upload-workspace.css';

export const metadata={title:'Upload Master Balance Konversi Shopee Flexi | TROY ERP'};
export default function Page(){
 return <AppShell crumbs={[{label:'Upload'},{label:'Upload Master Balance Konversi Shopee Flexi'}]}>
  <div className="upload-workspace">
   <div className="upload-heading"><h1>Upload Master Balance Konversi Shopee Flexi</h1></div>
   <ShopeeExportUpload/>
  </div>
 </AppShell>;
}
