'use client';
import {useEffect,useState,useRef} from 'react';
import Link from 'next/link';
import {Brand,Icon} from './volt-ui.jsx';
import FinanceNavigation,{financeLinks,uploadLinks} from './finance-navigation.jsx';
import {usePathname,useRouter} from 'next/navigation';
import {createAuthClient} from '@neon/auth/next';
const auth=createAuthClient();
export default function AppShell({children,crumbs=[]}){
 const router=useRouter(), pathname=usePathname();
 const [user,setUser]=useState(null),[loading,setLoading]=useState(true);
 const [collapsed,setCollapsed]=useState(false),[mobileOpen,setMobileOpen]=useState(false);
 const [expandedSales,setExpandedSales]=useState(pathname.startsWith('/sales')),[expandedOrders,setExpandedOrders]=useState(true);
 const [signup,setSignup]=useState(false),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[name,setName]=useState(''),[pending,setPending]=useState(false),[err,setErr]=useState('');
 useEffect(()=>{let alive=true;auth.getSession().then(result=>{if(alive)setUser(result?.data?.user||null)}).catch(()=>{}).finally(()=>{if(alive)setLoading(false)});return()=>{alive=false}},[]);
 async function submit(e){
   e.preventDefault();setPending(true);setErr('');
   try{
    const result=signup?await auth.signUp.email({email:email.trim(),password,name:name.trim()||email.split('@')[0]}):await auth.signIn.email({email:email.trim(),password});
    if(result?.error)throw Error(result.error.message||'Login gagal');
    const s=await auth.getSession();
    if(s?.data?.user){setUser(s.data.user);router.refresh();}
    else if(signup){router.push('/verifikasi-email');}
    else setErr('Email belum diverifikasi. Buka Verifikasi Email dan masukkan kode OTP.');
   }catch(error){setErr(error.message||'Tidak dapat masuk. Coba lagi.')}finally{setPending(false)}
 }
 async function signout(){try{await auth.signOut()}catch{}setUser(null);router.push('/')}
 if(loading)return <div className="erp-loading">Memeriksa sesi TROY ERP...</div>;
 if(!user)return <main className="loginpage"><form className="erp-login" onSubmit={submit}>
  <Brand/>
  <h1>{signup?'Daftar TROY ERP':'Selamat datang kembali'}</h1>
  <p>{signup?'Gunakan email kerja untuk membuat akun.':'Masuk untuk mengelola penjualan dan data marketplace.'}</p>
  {signup&&<label>Nama<input value={name} onChange={e=>setName(e.target.value)} required placeholder="Nama pengguna"/></label>}
  <label>Alamat email<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required placeholder="nama@perusahaan.com"/></label>
  <label>Password<input type="password" minLength={8} value={password} onChange={e=>setPassword(e.target.value)} required placeholder="Masukkan password"/></label>
  {err&&<p className="erp-message erp-message-error">{err}</p>}
  <button className="erp-btn erp-btn-primary" disabled={pending} type="submit">{pending?'Memproses...':signup?'Buat Akun':'Masuk'}</button>
  <button className="erp-link-button" type="button" onClick={()=>{setSignup(!signup);setErr('')}}>{signup?'Sudah punya akun? Masuk':'Belum punya akun? Daftar'}</button>
  <Link className="erp-verify-link" href="/verifikasi-email">Sudah menerima kode? Verifikasi email</Link>
 </form></main>;
 const inSales=pathname.startsWith('/sales'),inOrders=pathname.startsWith('/sales/marketplace-orders');
 return <div className={'erp-shell'+(collapsed?' volt-collapsed':'')+(mobileOpen?' volt-mobile-open':'')}>
 <aside className="erp-side">
  <div className="erp-side-header"><Link href="/"><Brand/></Link>
   <button className="volt-icon desktop-toggle" aria-label="Sembunyikan menu" onClick={()=>setCollapsed(true)}><Icon name="menu"/></button>
   <button className="volt-icon mobile-toggle" onClick={()=>setMobileOpen(v=>!v)} aria-expanded={mobileOpen} aria-label="Menu utama"><Icon name={mobileOpen?'x':'menu'}/></button></div>
  <nav className="erp-nav" aria-label="Menu utama">
   <div className="erp-menu-caption">MENU UTAMA</div>
   <Link href="/" className={'erp-nav-item '+(pathname==='/'?'is-active':'')}><span className="erp-nav-icon"><Icon name="dashboard"/></span>Dashboard</Link>
   <div className={'erp-nav-group '+(inSales?'is-group-active':'')}>
    <div className="erp-nav-heading">
     <Link href="/sales" className={'erp-nav-item erp-nav-parent '+(pathname==='/sales'?'is-active':inSales?'is-parent-active':'')}><span className="erp-nav-icon"><Icon name="sales"/></span>Sales</Link>
     <button type="button" aria-label={expandedSales?'Tutup Sales':'Buka Sales'} aria-expanded={expandedSales} className="erp-chevron" onClick={()=>setExpandedSales(v=>!v)}><Icon name="down" size={16}/></button>
    </div>
    {expandedSales&&<div className="erp-submenu">
     <div className="erp-nav-heading">
      <Link href="/sales/marketplace-orders" className={'erp-nav-item erp-nav-child '+(pathname==='/sales/marketplace-orders'?'is-active':inOrders?'is-parent-active':'')}>Marketplace Orders</Link>
      <button type="button" className="erp-chevron" aria-label="Tampilkan channel marketplace" aria-expanded={expandedOrders} onClick={()=>setExpandedOrders(v=>!v)}><Icon name="down" size={16}/></button>
     </div>
     {expandedOrders&&<div className="erp-deepmenu"><Link href="/sales/marketplace-orders/shopee-id" className={'erp-nav-item erp-nav-leaf '+(pathname.startsWith('/sales/marketplace-orders/shopee-id')?'is-active':'')}><span className="erp-nav-dot"/>Shopee ID</Link>
      <Link href="/sales/marketplace-orders/tiktok-tokopedia" className={'erp-nav-item erp-nav-leaf '+(pathname.endsWith('/tiktok-tokopedia')?'is-active':'')}><span className="erp-nav-dot"/>TikTok &amp; Tokopedia</Link></div>}
    </div>}
   </div>
   <FinanceNavigation/>
  </nav>
  <div className="erp-side-user"><span className="erp-avatar">{(user.name||user.email||'A').slice(0,1).toUpperCase()}</span><div className="erp-side-user-text"><b>{user.name||'Administrator'}</b><small title={user.email}>{user.email}</small></div><button type="button" onClick={signout} title="Keluar" className="erp-logout" aria-label="Keluar"><Icon name="exit"/></button></div>
 </aside>
 <div className="erp-main-wrap">
  <header className="erp-topbar">
   {collapsed&&<button className="volt-icon desktop-toggle" aria-label="Tampilkan menu" onClick={()=>setCollapsed(false)}><Icon name="menu"/></button>}
   <QuickMenu/>
   <details className="volt-upload"><summary><Icon name="upload"/>Upload Data<Icon name="down" size={15}/></summary>
    <div>{uploadLinks.map(([href,label])=><Link href={href} key={href}>{label}</Link>)}</div>
   </details>
  </header>
  {crumbs.length>0&&<div className="erp-breadcrumb"><Link href="/">TROY ERP</Link>{crumbs.map((item,i)=><span key={i}><span className="erp-path-separator">/</span>{item.href?<Link href={item.href}>{item.label}</Link>:<strong>{item.label}</strong>}</span>)}</div>}
  <main className="erp-main">{children}</main>
 </div>
 </div>;
}
const pages=[['/','Dashboard'],['/sales','Sales'],['/sales/marketplace-orders','Marketplace Orders'],
 ['/sales/marketplace-orders/shopee-id','Pesanan Shopee ID'],
 ['/sales/marketplace-orders/tiktok-tokopedia','Pesanan TikTok & Tokopedia'],
 ...financeLinks,...uploadLinks];
function QuickMenu(){
 const dialog=useRef(null);
 const [search,setSearch]=useState('');
 const matches=pages.filter(([,title])=>title.toLowerCase().includes(search.trim().toLowerCase()));
 useEffect(()=>{
  function shortcut(e){
   if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){
    e.preventDefault();
    if(!dialog.current.open)dialog.current.showModal();
   }
  }
  window.addEventListener('keydown',shortcut);
  return ()=>window.removeEventListener('keydown',shortcut);
 },[]);
 return <>
  <button className="volt-search" onClick={()=>dialog.current.showModal()}><Icon name="search"/>Cari menu<kbd>Ctrl K</kbd></button>
  <dialog ref={dialog} className="volt-dialog" aria-label="Cari menu" onClose={()=>setSearch('')}>
   <div><input type="search" aria-label="Nama menu" placeholder="Cari menu ERP…" autoFocus value={search} onChange={e=>setSearch(e.target.value)}/>
    <button className="volt-icon" aria-label="Tutup" onClick={()=>dialog.current.close()}><Icon name="x"/></button></div>
   {matches.map(([href,label])=><Link key={href} href={href} onClick={()=>dialog.current.close()}>{label}<Icon name="arrow" size={16}/></Link>)}
   {!matches.length&&<p>Menu tidak ditemukan.</p>}
  </dialog>
 </>
}
