
import AppShell from '../../../../../components/erp-shell.jsx';
import ShopeeIncomeUpload from '../../../../../components/shopee-income-upload.jsx';
import '../../../../../components/shopee-income-upload.css';
export const metadata={title:'Upload Pencairan Shopee ID | TROY ERP'};
export default function Page(){
 return <AppShell crumbs={[{label:'Finance',href:'/finance'},{label:'Marketplace Finance',href:'/finance/marketplace-finance'},{label:'Upload Pencairan Shopee ID'}]}>
  <ShopeeIncomeUpload/>
 </AppShell>;
}