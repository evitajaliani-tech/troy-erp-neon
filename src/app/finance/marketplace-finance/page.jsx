import AppShell from '../../../components/erp-shell.jsx';
import MarketplaceFinance from '../../../components/marketplace-finance.jsx';
import '../../../components/marketplace-finance.css';
import '../../../components/tt-tp-finance-component-tree.css';
import '../../../components/shopee-id-finance.css';
import '../../../components/tt-tp-finance-shopee-layout.css';
export const metadata={title:'Marketplace Finance | TROY ERP'};
export default async function MarketplaceFinancePage({searchParams}){
 const params=await searchParams||{};
 const allowed=['ALL','SHOPEE_ID','SHOPEE_MY','SHOPEE_SG','TIKTOK_TOKOPEDIA'];
 const channel=['TIKTOK_ID','TOKOPEDIA'].includes(params.channel)?'TIKTOK_TOKOPEDIA':allowed.includes(params.channel)?params.channel:undefined;
 const year=Number(params.year),month=Number(params.month);
 const initialSelection={channel,year:Number.isInteger(year)&&year>=2026&&year<=2100?year:undefined,month:Number.isInteger(month)&&month>=1&&month<=12?month:undefined};
 return <AppShell crumbs={[{label:'Finance',href:'/finance'},{label:'Marketplace Finance'}]}>
   <MarketplaceFinance key={JSON.stringify(initialSelection)} initialSelection={initialSelection}/>
 </AppShell>;
}