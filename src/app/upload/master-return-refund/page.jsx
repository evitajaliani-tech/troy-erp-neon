import AppShell from '../../../components/erp-shell.jsx';
import ReturnUpload from '../../../components/tt-tp-return-upload.jsx';
import '../../../components/shopee-orders.css';
import '../../../components/upload-workspace.css';
import '../../../components/tt-tp-return-upload.css';
export const metadata={title:'Upload Master Return/Refund TikTok & Tokopedia | TROY ERP'};
export default function Page(){return <AppShell crumbs={[{label:'Upload'},{label:'Upload Master Return/Refund'}]}><ReturnUpload/></AppShell>}
