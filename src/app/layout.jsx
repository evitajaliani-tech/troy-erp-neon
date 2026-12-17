import './style.css';
import './finance-nav.css';
import './volt.css';
import './responsive.css';
import {PwaProvider} from '../components/pwa-install.jsx';
export const metadata={
 title:'TROY ERP | Dashboard Marketplace',
 description:'TROY ERP Neon - Marketplace Orders dan Marketplace Finance',
 applicationName:'TROY ERP',
 icons:{icon:[{url:'/pwa/icon-192.png',sizes:'192x192',type:'image/png'},{url:'/pwa/icon-512.png',sizes:'512x512',type:'image/png'}],apple:[{url:'/pwa/apple-touch-icon.png',sizes:'180x180',type:'image/png'}]},
 appleWebApp:{capable:true,title:'TROY ERP',statusBarStyle:'black-translucent'}
};
export const viewport={width:'device-width',initialScale:1,viewportFit:'cover',themeColor:'#131416'};
export default function Layout({children}){
 return <html lang="id"><body>
  <PwaProvider>{children}</PwaProvider>
 </body></html>;
}
