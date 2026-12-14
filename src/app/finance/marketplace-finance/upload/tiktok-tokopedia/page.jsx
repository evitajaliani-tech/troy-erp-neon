import AppShell from '../../../../../components/erp-shell.jsx';
import TikTokTokopediaIncomeUpload from '../../../../../components/tt-tp-income-upload.jsx';
import '../../../../../components/shopee-income-upload.css';
import '../../../../../components/tt-tp-income-upload.css';

export const metadata={title:'Upload Pencairan TikTok & Tokopedia | TROY ERP'};
export default function Page(){
 return <AppShell crumbs={[
  {label:'Finance',href:'/finance'},
  {label:'Marketplace Finance',href:'/finance/marketplace-finance'},
  {label:'Upload Pencairan TikTok & Tokopedia'}
 ]}>
   <TikTokTokopediaIncomeUpload/>
 </AppShell>;
}
