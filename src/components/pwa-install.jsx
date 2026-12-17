'use client';
import {createContext,useContext,useEffect,useRef,useState} from 'react';
import {Icon} from './volt-ui.jsx';
const PwaContext=createContext(null);
export function PwaProvider({children}){
 const [deferred,setDeferred]=useState(null),[installed,setInstalled]=useState(false);
 const [platform,setPlatform]=useState('other'),[status,setStatus]=useState('');
 const dialog=useRef(null);
 useEffect(()=>{
  const media=window.matchMedia('(display-mode: standalone)');
  const detect=()=>setInstalled(media.matches||window.navigator.standalone===true);
  const handlePrompt=e=>{e.preventDefault();setDeferred(e)};
  const handleInstalled=()=>{setInstalled(true);setDeferred(null);setStatus('Aplikasi telah terpasang.');dialog.current?.close()};
  const ua=navigator.userAgent;
  setPlatform(/iPhone|iPad|iPod/i.test(ua)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)?'ios':/Android/i.test(ua)?'android':'other');
  detect();
  media.addEventListener?.('change',detect);
  window.addEventListener('beforeinstallprompt',handlePrompt);
  window.addEventListener('appinstalled',handleInstalled);
  if('serviceWorker' in navigator&&window.isSecureContext){
   navigator.serviceWorker.register('/sw.js',{scope:'/'}).catch(e=>console.warn('TROY PWA: service worker belum tersedia',e?.message||''));
  }
  return ()=>{media.removeEventListener?.('change',detect);window.removeEventListener('beforeinstallprompt',handlePrompt);window.removeEventListener('appinstalled',handleInstalled)};
 },[]);
 async function install(){
  if(!deferred)return;
  setStatus('');
  try{
   await deferred.prompt();
   const choice=await deferred.userChoice;
   setDeferred(null);
   if(choice.outcome==='accepted'){setStatus('Ikuti konfirmasi instalasi pada browser.');dialog.current?.close()}
   else setStatus('Instalasi dibatalkan. Gunakan menu browser jika ingin mencoba kembali.');
  }catch{setDeferred(null);setStatus('Gunakan menu browser untuk menambahkan aplikasi ke layar utama.')}
 }
 function open(){setStatus('');if(dialog.current&&!dialog.current.open)dialog.current.showModal()}
 return <PwaContext.Provider value={{installed,open}}>
  {children}
  <dialog ref={dialog} className="pwa-dialog" aria-labelledby="pwa-install-title" onClose={()=>setStatus('')}>
   <div className="pwa-dialog-header"><img src="/pwa/icon-192.png" alt="" width="55" height="55"/>
    <div><h2 id="pwa-install-title">Instal TROY ERP</h2><p>Tambahkan langsung ke layar utama perangkat.</p></div>
    <button type="button" className="volt-icon pwa-close" onClick={()=>dialog.current.close()} aria-label="Tutup panduan instalasi"><Icon name="x"/></button>
   </div>
   {deferred&&<button type="button" className="erp-btn erp-btn-primary pwa-primary" onClick={install}><Icon name="download"/>Instal aplikasi sekarang</button>}
   {status&&<p className="pwa-status" role="status">{status}</p>}
   <div className="pwa-platforms">
    <section className={'pwa-platform'+(platform==='android'?' is-device':'')}>
     <h3>Android</h3><ol><li>Buka TROY ERP menggunakan Chrome.</li><li>Ketuk menu ⋮, lalu pilih <b>Instal aplikasi</b> atau <b>Tambahkan ke layar utama</b>.</li><li>Konfirmasi instalasi.</li></ol>
    </section>
    <section className={'pwa-platform'+(platform==='ios'?' is-device':'')}>
     <h3>iPhone / iPad</h3><ol><li>Buka TROY ERP menggunakan Safari.</li><li>Ketuk ikon Bagikan, lalu <b>Tambah ke Layar Utama</b> (Add to Home Screen).</li><li>Aktifkan <b>Buka sebagai App Web</b> jika tersedia, lalu ketuk Tambah.</li></ol>
    </section>
    {platform==='other'&&<section className="pwa-platform"><h3>Desktop</h3><p>Gunakan pilihan instal aplikasi pada menu atau bilah alamat Chrome/Edge jika tersedia.</p></section>}
   </div>
   <p className="pwa-note">Data ERP tetap memerlukan koneksi internet. Tidak ada data transaksi yang disimpan untuk akses offline.</p>
  </dialog>
 </PwaContext.Provider>
}
export function InstallAppButton({className='',variant='top'}){
 const pwa=useContext(PwaContext);
 if(!pwa||pwa.installed)return null;
 return <button type="button" className={'pwa-install-button pwa-install-'+variant+' '+className} onClick={pwa.open} aria-label="Instal aplikasi TROY ERP" title="Instal aplikasi TROY ERP">
  <Icon name="download" size={19}/><span className="pwa-install-label">{variant==='top'?'Instal':'Instal aplikasi TROY ERP'}</span>
 </button>
}
