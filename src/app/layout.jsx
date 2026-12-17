import './style.css';
import './finance-nav.css';
import './volt.css';
export const metadata={
 title:'TROY ERP | Dashboard Marketplace',
 description:'TROY ERP Neon - Marketplace Orders dan Marketplace Finance'
};
export default function Layout({children}){
 return <html lang="id"><body>
  {children}
 </body></html>;
}
