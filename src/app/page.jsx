import Link from 'next/link';
import AppShell from '../components/erp-shell.jsx';
export default function Dashboard(){
 return <AppShell><div className="erp-pageheading"><div><div className="erp-eyebrow">TROY COMPANY · ERP NEON</div><h1>Dashboard ERP</h1><p>Kelola penjualan dan operasional melalui sistem ERP baru yang terpisah dari sistem lama.</p></div></div>
 <div className="erp-dashboard-grid"><article className="erp-dashboard-feature"><span className="erp-feature-icon">▣</span><h2>Sales</h2><p>Marketplace Orders berisi master pesanan dari setiap channel. Mulai dengan Shopee Indonesia.</p><Link className="erp-btn erp-btn-primary erp-feature-link" href="/sales/marketplace-orders/shopee-id">Buka Shopee ID →</Link></article>
 <article className="erp-dashboard-feature erp-dashboard-muted"><span className="erp-feature-icon">⇧</span><h2>Upload Master</h2><p>Unggah master pesanan atau pencairan Shopee ID dan TikTok &amp; Tokopedia.</p><Link className="erp-btn erp-btn-secondary erp-feature-link" href="/upload/master-pesanan">Upload Master Pesanan →</Link> <Link className="erp-btn erp-btn-secondary erp-feature-link" href="/upload/master-pencairan">Upload Master Pencairan →</Link></article></div>
 </AppShell>;
}