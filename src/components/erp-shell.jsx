'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import FinanceNavigation from './finance-navigation.jsx';
import {usePathname,useRouter} from 'next/navigation';
import {createAuthClient} from '@neon/auth/next';
const auth=createAuthClient();
export default function AppShell({children,crumbs=[]}){
 const router=useRouter(), pathname=usePathname();
 const [user,setUser]=useState(null),[loading,setLoading]=useState(true);
 const [expandedSales,setExpandedSales]=useState(true),[expandedOrders,setExpandedOrders]=useState(true);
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
  <div className="erp-brand erp-brand-dark">TROY <span>ERP</span></div>
  <div className="erp-tag">NEON EDITION</div>
  <h1>{signup?'Daftar TROY ERP':'Selamat datang kembali'}</h1>
  <p>Masuk untuk mengelola penjualan dan data marketplace.</p>
  {signup&&<label>Nama<input value={name} onChange={e=>setName(e.target.value)} required placeholder="Nama pengguna"/></label>}
  <label>Alamat email<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required placeholder="nama@perusahaan.com"/></label>
  <label>Password<input type="password" minLength={8} value={password} onChange={e=>setPassword(e.target.value)} required placeholder="Masukkan password"/></label>
  {err&&<p className="erp-message erp-message-error">{err}</p>}
  <button className="erp-btn erp-btn-primary" disabled={pending} type="submit">{pending?'Memproses...':signup?'Buat Akun':'Masuk'}</button>
  <button className="erp-link-button" type="button" onClick={()=>{setSignup(!signup);setErr('')}}>{signup?'Sudah punya akun? Masuk':'Belum punya akun? Daftar'}</button>
  <Link className="erp-verify-link" href="/verifikasi-email">Sudah menerima kode? Verifikasi email</Link>
 </form></main>;
 const inSales=pathname.startsWith('/sales'),inOrders=pathname.startsWith('/sales/marketplace-orders');
 return <div className="erp-shell">
 <aside className="erp-side">
  <div className="erp-side-header"><div className="erp-brand">TROY <span>ERP</span></div><small>BUSINESS MANAGEMENT</small></div>
  <nav className="erp-nav" aria-label="Menu utama">
   <div className="erp-menu-caption">MENU UTAMA</div>
   <Link href="/" className={'erp-nav-item '+(pathname==='/'?'is-active':'')}><span className="erp-nav-icon">▦</span>Dashboard</Link>
   <div className={'erp-nav-group '+(inSales?'is-group-active':'')}>
    <div className="erp-nav-heading">
     <Link href="/sales" className={'erp-nav-item erp-nav-parent '+(inSales?'is-parent-active':'')}><span className="erp-nav-icon">▣</span>Sales</Link>
     <button type="button" aria-label={expandedSales?'Tutup Sales':'Buka Sales'} aria-expanded={expandedSales} className="erp-chevron" onClick={()=>setExpandedSales(v=>!v)}>{expandedSales?'⌄':'›'}</button>
    </div>
    {expandedSales&&<div className="erp-submenu">
     <div className="erp-nav-heading">
      <Link href="/sales/marketplace-orders" className={'erp-nav-item erp-nav-child '+(inOrders?'is-parent-active':'')}>Marketplace Orders</Link>
      <button type="button" className="erp-chevron" aria-label="Tampilkan channel marketplace" aria-expanded={expandedOrders} onClick={()=>setExpandedOrders(v=>!v)}>{expandedOrders?'⌄':'›'}</button>
     </div>
     {expandedOrders&&<div className="erp-deepmenu"><Link href="/sales/marketplace-orders/shopee-id" className={'erp-nav-item erp-nav-leaf '+(pathname.startsWith('/sales/marketplace-orders/shopee-id')?'is-active':'')}><span className="erp-nav-dot"/>Shopee ID</Link></div>}
    </div>}
   </div>
   <FinanceNavigation/>
  </nav>
  <div className="erp-side-user"><span className="erp-avatar">{(user.name||user.email||'A').slice(0,1).toUpperCase()}</span><div className="erp-side-user-text"><b>{user.name||'Administrator'}</b><small title={user.email}>{user.email}</small></div><button type="button" onClick={signout} title="Keluar" className="erp-logout">↪</button></div>
 </aside>
 <div className="erp-main-wrap">
  <header className="erp-topbar"><div className="erp-breadcrumb"><Link href="/">TROY ERP</Link>{crumbs.map((item,i)=><span key={i}><span className="erp-path-separator">/</span>{item.href?<Link href={item.href}>{item.label}</Link>:<strong>{item.label}</strong>}</span>)}</div><div className="erp-top-user"><span className="erp-online"/>Neon PostgreSQL<span className="erp-top-avatar">{(user.name||user.email||'A').slice(0,1).toUpperCase()}</span></div></header>
  <main className="erp-main">{children}</main>
 </div>
 </div>;
}