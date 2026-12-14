import './style.css';
import './marketplace-nav.css';
import './finance-nav.css';
import MarketplaceUploadNav from '../components/marketplace-upload-nav.jsx';
import FinanceNavigation from '../components/finance-navigation.jsx';
export const metadata={
 title:'TROY ERP | Marketplace Orders',
 description:'TROY ERP Neon - Marketplace Orders dan Marketplace Finance'
};
export default function Layout({children}){
 return <html lang="id"><body>
  {children}
  <MarketplaceUploadNav/>
  <FinanceNavigation/>
  <a href="/verifikasi-email" className="troy-verify-access">Sudah terima kode? Verifikasi email</a>
 </body></html>;
}