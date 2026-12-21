'use client';
import {useEffect,useState,useRef} from 'react';
import Link from 'next/link';
import {Brand,Icon} from './volt-ui.jsx';
import {InstallAppButton} from './pwa-install.jsx';
import FinanceNavigation,{financeLinks,uploadLinks} from './finance-navigation.jsx';
import {usePathname,useRouter} from 'next/navigation';
import {createAuthClient} from '@neon/auth/next';
import {mayViewPath} from '../lib/account-permissions.mjs';
import {AccountContext} from './account-context.jsx';
const auth=createAuthClient();
export default function AppShell({children,crumbs=[]}){
 const router=useRouter(), pathname=usePathname();
 const [user,setUser]=useState(null),[loading,setLoading]=useState(true);
 const [account,setAccount]=useState(null),[checkingAccess,setCheckingAccess]=useState(false),[accessError,setAccessError]=useState('');
 const [collapsed,setCollapsed]=useState(false),[mobileOpen,setMobileOpen]=useState(false);
 const drawerRef=useRef(null),menuTrigger=useRef(null),closeTrigger=useRef(null);
 const [expandedSales,setExpandedSales]=useState(pathname.startsWith('/sales')),[expandedOrders,setExpandedOrders]=useState(true);
 const [signup,setSignup]=useState(false),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[name,setName]=useState(''),[pending,setPending]=useState(false),[err,setErr]=useState('');
 useEffect(()=>{let alive=true;auth.getSession().then(result=>{if(alive)setUser(result?.data?.user||null)}).catch(()=>{}).finally(()=>{if(alive)setLoading(false)});return()=>{alive=false}},[]);
 useEffect(()=>{if(!user){setAccount(null);setCheckingAccess(false);return;}const controller=new AbortController();setAccount(null);setAccessError('');setCheckingAccess(true);fetch('/api/account/me',{cache:'no-store',signal:controller.signal}).then(async r=>{const body=await r.json();if(!r.ok)throw Error(body.error||'Akses akun belum tersedia.');return body}).then(setAccount).catch(e=>{if(e.name!=='AbortError')setAccessError(e.message)}).finally(()=>{if(!controller.signal.aborted)setCheckingAccess(false)});return()=>controller.abort()},[user]);
 useEffect(()=>{setMobileOpen(false)},[pathname]);
 function closeMobile(restore=false){setMobileOpen(false);if(restore)requestAnimationFrame(()=>menuTrigger.current?.focus())}
 useEffect(()=>{
  if(!mobileOpen)return;
  const media=window.matchMedia('(max-width: 900px)');
  const previous=document.body.style.overflow;
  document.body.style.overflow='hidden';
  closeTrigger.current?.focus();
  const resize=()=>{if(!media.matches)setMobileOpen(false)};
  const key=e=>{
   if(e.key==='Escape'){e.preventDefault();closeMobile(true)}
   if(e.key==='Tab'&&drawerRef.current){
    const items=Array.from(drawerRef.current.querySelectorAll('a[href],button:not([disabled])')).filter(el=>el.getClientRects().length>0&&getComputedStyle(el).visibility!=='hidden');
    const first=items[0],last=items[items.length-1];
    if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus()}
    else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus()}
   }
  };
  media.addEventListener?.('change',resize);window.addEventListener('keydown',key);
  return ()=>{document.body.style.overflow=previous;media.removeEventListener?.('change',resize);window.removeEventListener('keydown',key)};
 },[mobileOpen]);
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
  <InstallAppButton variant="login"/>
 </form></main>;
 if(checkingAccess||(!account&&!accessError))return <div className="erp-loading">Memeriksa akses akun...</div>;
 if(accessError)return <main className="loginpage"><div className="erp-login"><Brand/><h1>Akses belum tersedia</h1><p>{accessError}</p><button className="erp-btn erp-btn-primary" type="button" onClick={signout}>Keluar</button></div></main>;
 const inSales=pathname.startsWith('/sales'),inOrders=pathname.startsWith('/sales/marketplace-orders');
 const salesPaths=['/sales','/sales/marketplace-orders','/sales/marketplace-orders/shopee-id','/sales/marketplace-orders/shopee-my','/sales/marketplace-orders/shopee-sg','/sales/marketplace-orders/tiktok-tokopedia'];
 const firstSales=salesPaths.find(path=>mayViewPath(account,path));
 return <AccountContext.Provider value={account}><div className={'erp-shell'+(collapsed?' volt-collapsed':'')+(mobileOpen?' volt-mobile-open':'')}>
 <aside id="erp-mobile-menu" ref={drawerRef} className="erp-side" role={mobileOpen?'dialog':undefined} aria-modal={mobileOpen?true:undefined} aria-label="Menu TROY ERP">
  <div className="erp-side-header"><Link href="/" onClick={()=>closeMobile()}><Brand/></Link>
   <button className="volt-icon desktop-toggle" aria-label="Sembunyikan menu" onClick={()=>setCollapsed(true)}><Icon name="menu"/></button>
   <button ref={closeTrigger} type="button" className="volt-icon mobile-toggle mobile-drawer-close" onClick={()=>closeMobile(true)} aria-label="Tutup menu utama"><Icon name="x"/></button></div>
  <nav className="erp-nav" aria-label="Menu utama" onClick={e=>{if(e.target.closest?.('a[href]'))closeMobile()}}>
   <div className="erp-menu-caption">MENU UTAMA</div>
   {mayViewPath(account,'/')&&<Link href="/" className={'erp-nav-item '+(pathname==='/'?'is-active':'')}><span className="erp-nav-icon"><Icon name="dashboard"/></span>Dashboard</Link>}
   {firstSales&&<div className={'erp-nav-group '+(inSales?'is-group-active':'')}>
    <div className="erp-nav-heading">
     <Link href={firstSales} className={'erp-nav-item erp-nav-parent '+(pathname==='/sales'?'is-active':inSales?'is-parent-active':'')}><span className="erp-nav-icon"><Icon name="sales"/></span>Sales</Link>
     <button type="button" aria-label={expandedSales?'Tutup Sales':'Buka Sales'} aria-expanded={expandedSales} className="erp-chevron" onClick={()=>setExpandedSales(v=>!v)}><Icon name="down" size={16}/></button>
    </div>
    {expandedSales&&<div className="erp-submenu">
     <div className="erp-nav-heading">
      {mayViewPath(account,'/sales/marketplace-orders')&&<Link href="/sales/marketplace-orders" className={'erp-nav-item erp-nav-child '+(pathname==='/sales/marketplace-orders'?'is-active':inOrders?'is-parent-active':'')}>Marketplace Orders</Link>}
      <button type="button" className="erp-chevron" aria-label="Tampilkan channel marketplace" aria-expanded={expandedOrders} onClick={()=>setExpandedOrders(v=>!v)}><Icon name="down" size={16}/></button>
     </div>
     {expandedOrders&&<div className="erp-deepmenu">{mayViewPath(account,'/sales/marketplace-orders/shopee-id')&&<Link href="/sales/marketplace-orders/shopee-id" className={'erp-nav-item erp-nav-leaf '+(pathname.startsWith('/sales/marketplace-orders/shopee-id')?'is-active':'')}><span className="erp-nav-dot"/>Shopee ID</Link>}
      {mayViewPath(account,'/sales/marketplace-orders/shopee-my')&&<Link href="/sales/marketplace-orders/shopee-my" className={'erp-nav-item erp-nav-leaf '+(pathname.startsWith('/sales/marketplace-orders/shopee-my')?'is-active':'')}><span className="erp-nav-dot"/>Shopee MY</Link>}
      {mayViewPath(account,'/sales/marketplace-orders/shopee-sg')&&<Link href="/sales/marketplace-orders/shopee-sg" className={'erp-nav-item erp-nav-leaf '+(pathname.startsWith('/sales/marketplace-orders/shopee-sg')?'is-active':'')}><span className="erp-nav-dot"/>Shopee SG</Link>}
      {mayViewPath(account,'/sales/marketplace-orders/tiktok-tokopedia')&&<Link href="/sales/marketplace-orders/tiktok-tokopedia" className={'erp-nav-item erp-nav-leaf '+(pathname.endsWith('/tiktok-tokopedia')?'is-active':'')}><span className="erp-nav-dot"/>TikTok &amp; Tokopedia</Link>}</div>}
    </div>}
   </div>}
   <FinanceNavigation/>
   {account.superAdmin&&<Link href="/akun" className={'erp-nav-item '+(pathname==='/akun'?'is-active':'')}><span className="erp-nav-icon"><Icon name="dashboard"/></span>Manajemen Akun</Link>}
  </nav>
  <div className="erp-side-user"><span className="erp-avatar">{(user.name||user.email||'A').slice(0,1).toUpperCase()}</span><div className="erp-side-user-text"><b>{user.name||'Administrator'}</b><small title={user.email}>{user.email}</small></div><button type="button" onClick={signout} title="Keluar" className="erp-logout" aria-label="Keluar"><Icon name="exit"/></button></div>
 </aside>
 {mobileOpen&&<button type="button" tabIndex={-1} className="mobile-drawer-backdrop" aria-label="Tutup menu" onClick={()=>closeMobile(true)}/>}
 <div className="erp-main-wrap" inert={mobileOpen||undefined}>
  <header className="erp-topbar">
   <button ref={menuTrigger} type="button" className="volt-icon mobile-toggle mobile-nav-trigger" aria-label="Buka menu utama" aria-controls="erp-mobile-menu" aria-expanded={mobileOpen} onClick={()=>setMobileOpen(true)}><Icon name="menu" size={23}/></button>
   <Link className="mobile-brand" href="/" aria-label="TROY ERP"><Brand/></Link>
   {collapsed&&<button className="volt-icon desktop-toggle" aria-label="Tampilkan menu" onClick={()=>setCollapsed(false)}><Icon name="menu"/></button>}
   <QuickMenu account={account}/>
   <div className="erp-top-actions"><ChangePassword/><InstallAppButton/>
   <details className="volt-upload"><summary aria-label="Upload Data"><Icon name="upload"/><span className="volt-upload-label">Upload Data</span><Icon name="down" size={15}/></summary>
    <div>{uploadLinks.filter(([href])=>mayViewPath(account,href)).map(([href,label])=><Link href={href} key={href}>{label}</Link>)}</div>
   </details></div>
  </header>
  {crumbs.length>0&&<div className="erp-breadcrumb"><Link href="/">TROY ERP</Link>{crumbs.map((item,i)=><span key={i}><span className="erp-path-separator">/</span>{item.href?<Link href={item.href}>{item.label}</Link>:<strong>{item.label}</strong>}</span>)}</div>}
  <main className="erp-main">{mayViewPath(account,pathname)?children:<div role="alert" className="mf-d-panel"><h1>Menu tidak tersedia</h1><p>Akun kamu belum memiliki akses ke menu ini. Hubungi Super Admin untuk meminta akses.</p></div>}</main>
 </div>
 </div></AccountContext.Provider>;
}
function ChangePassword(){
 const [current,setCurrent]=useState(''),[next,setNext]=useState(''),[confirm,setConfirm]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 async function submit(e){e.preventDefault();setMessage('');if(next!==confirm){setMessage('Password baru dan konfirmasi belum sama.');return}setBusy(true);try{const result=await auth.changePassword({currentPassword:current,newPassword:next,revokeOtherSessions:true});if(result?.error)throw Error(result.error.message||'Password tidak dapat diubah.');setCurrent('');setNext('');setConfirm('');setMessage('Password berhasil diubah. Sesi lain telah dikeluarkan.')}catch(e){setMessage(e.message||'Password tidak dapat diubah.')}finally{setBusy(false)}}
 return <details className="volt-upload"><summary>Ubah Password</summary><div><form onSubmit={submit} style={{padding:'12px',minWidth:'260px',display:'grid',gap:'10px'}}><label>Password saat ini<input type="password" autoComplete="current-password" required value={current} onChange={e=>setCurrent(e.target.value)}/></label><label>Password baru<input type="password" autoComplete="new-password" required minLength={8} value={next} onChange={e=>setNext(e.target.value)}/></label><label>Konfirmasi password baru<input type="password" autoComplete="new-password" required minLength={8} value={confirm} onChange={e=>setConfirm(e.target.value)}/></label>{message&&<p role="status">{message}</p>}<button type="submit" disabled={busy}>{busy?'Menyimpan…':'Simpan password'}</button></form></div></details>;
}
const pages=[['/','Dashboard'],['/sales','Sales'],['/sales/marketplace-orders','Marketplace Orders'],
 ['/sales/marketplace-orders/shopee-id','Pesanan Shopee ID'],
 ['/sales/marketplace-orders/shopee-my','Pesanan Shopee MY'],
 ['/sales/marketplace-orders/shopee-sg','Pesanan Shopee SG'],
 ['/sales/marketplace-orders/tiktok-tokopedia','Pesanan TikTok & Tokopedia'],
 ['/finance','Finance'],...financeLinks,...uploadLinks];
function QuickMenu({account}){
 const dialog=useRef(null);
 const [search,setSearch]=useState('');
 const matches=pages.filter(([href,title])=>mayViewPath(account,href)&&title.toLowerCase().includes(search.trim().toLowerCase()));
 useEffect(()=>{
  function shortcut(e){
   if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){
    e.preventDefault();
    if(dialog.current&&!dialog.current.open&&!dialog.current.closest('[inert]'))dialog.current.showModal();
   }
  }
  window.addEventListener('keydown',shortcut);
  return ()=>window.removeEventListener('keydown',shortcut);
 },[]);
 return <>
  <button className="volt-search" aria-label="Cari menu" onClick={()=>dialog.current.showModal()}><Icon name="search"/><span className="volt-search-label">Cari menu</span><kbd>Ctrl K</kbd></button>
  <dialog ref={dialog} className="volt-dialog" aria-label="Cari menu" onClose={()=>setSearch('')}>
   <div><input type="search" aria-label="Nama menu" placeholder="Cari menu ERP…" autoFocus value={search} onChange={e=>setSearch(e.target.value)}/>
    <button className="volt-icon" aria-label="Tutup" onClick={()=>dialog.current.close()}><Icon name="x"/></button></div>
   {matches.map(([href,label])=><Link key={href} href={href} onClick={()=>dialog.current.close()}>{label}<Icon name="arrow" size={16}/></Link>)}
   {!matches.length&&<p>Menu tidak ditemukan.</p>}
  </dialog>
 </>
}
