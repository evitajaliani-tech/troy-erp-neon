'use client';
import {useState} from 'react';
import Link from 'next/link';
import {createAuthClient} from '@neon/auth/next';
const authClient = createAuthClient();

const css = {
 page:{minHeight:'100vh',padding:'26px 16px',background:'var(--v-hover)',display:'flex',alignItems:'center',justifyContent:'center',color:'var(--v-text)'},
 card:{width:'min(470px,100%)',padding:'34px',borderRadius:'18px',background:'var(--v-panel)',boxShadow:'0 20px 56px #14244016',border:'1px solid var(--v-line)'},
 back:{fontSize:'13px',textDecoration:'none',color:'var(--v-soft)',display:'inline-block',marginBottom:20},
 brand:{fontSize:26,letterSpacing:'1px',fontWeight:900,color:'var(--v-text)',marginBottom:22},
 tag:{display:'inline-block',fontSize:11,fontWeight:700,color:'var(--v-green)',background:'var(--v-green-bg)',padding:'7px 10px',borderRadius:30,marginBottom:12},
 title:{fontWeight:750,fontSize:26,letterSpacing:'-.6px',margin:'0 0 10px'},
 sub:{fontSize:14,color:'var(--v-muted)',lineHeight:1.65,margin:'0 0 26px'},
 label:{display:'block',fontSize:13,fontWeight:650,color:'var(--v-soft)',marginBottom:7},
 input:{display:'block',width:'100%',border:'1px solid var(--v-line)',borderRadius:9,padding:'13px 14px',fontSize:15,color:'var(--v-text)',background:'var(--v-panel)',marginBottom:19},
 otp:{display:'block',width:'100%',border:'1px solid var(--v-edge)',borderRadius:9,padding:'13px 14px',fontSize:22,fontWeight:750,letterSpacing:9,textAlign:'center',color:'var(--v-text)',background:'var(--v-panel)',marginBottom:19,fontVariantNumeric:'tabular-nums'},
 btn:{width:'100%',background:'var(--v-lime)',color:'var(--v-ink)',padding:'14px 18px',border:0,borderRadius:9,fontWeight:700,marginTop:4,cursor:'pointer'},
 second:{padding:'9px 0',border:0,background:'none',color:'var(--v-purple)',fontWeight:650,cursor:'pointer',textDecoration:'underline'},
 note:{fontSize:13,padding:'12px 14px',borderRadius:8,marginBottom:16,background:'var(--v-raised)',color:'var(--v-soft)',lineHeight:1.6},
 error:{fontSize:13,padding:'12px 14px',borderRadius:8,marginBottom:16,background:'var(--v-red-bg)',color:'var(--v-red)',lineHeight:1.6},
 success:{fontSize:14,padding:'14px 16px',borderRadius:8,marginBottom:16,background:'var(--v-green-bg)',color:'var(--v-green)',lineHeight:1.6}
};

export default function VerifyEmail(){
 const [email,setEmail]=useState('');
 const [otp,setOtp]=useState('');
 const [busy,setBusy]=useState(false);
 const [sending,setSending]=useState(false);
 const [error,setError]=useState('');
 const [note,setNote]=useState('');
 const [verified,setVerified]=useState(false);
 const [hasSession,setHasSession]=useState(false);
 async function verify(e){
   e.preventDefault();
   if(busy||verified)return;
   setBusy(true);setError('');setNote('');
   try{
     const eAddress=email.trim().toLowerCase();
     if(!/^\S+@\S+\.\S+$/.test(eAddress))throw new Error('Masukkan email yang didaftarkan.');
     if(!/^\d{6}$/.test(otp.trim()))throw new Error('Masukkan kode verifikasi 6 digit dari email.');
     const response=await authClient.emailOtp.verifyEmail({email:eAddress,otp:otp.trim()});
     if(response?.error)throw new Error(response.error.message||'Kode verifikasi tidak cocok.');
     setVerified(true);setOtp('');
     try{const session=await authClient.getSession();setHasSession(Boolean(session?.data?.user));}catch{}
   }catch(e){
     setError(e?.message||'Gagal memverifikasi email. Periksa kode atau kirim ulang.');
   }finally{setBusy(false);}
 }
 async function resend(){
   if(sending||busy)return;
   setSending(true);setError('');setNote('');
   try{
     const eAddress=email.trim().toLowerCase();
     if(!/^\S+@\S+\.\S+$/.test(eAddress))throw new Error('Isi email yang benar untuk menerima kode baru.');
     const response=await authClient.emailOtp.sendVerificationOtp({email:eAddress,type:'email-verification'});
     if(response?.error)throw new Error(response.error.message||'Tidak bisa mengirim ulang kode.');
     setOtp('');setNote('Kode baru telah diminta. Periksa kotak masuk dan spam. Gunakan kode terbaru.');
   }catch(e){setError(e?.message||'Gagal mengirim ulang kode.');}
   finally{setSending(false);}
 }
 return <main className="volt-auth" style={css.page}>
 <section className="volt-verify" style={css.card}>
   <Link href="/" style={css.back}>← Kembali ke login</Link>
   <div className="volt-brand"><img src="/volt/troy.webp" alt="TROY"/> <span>ERP</span></div>
   <span style={css.tag}>Keamanan Akun</span>
   <h1 style={css.title}>Verifikasi email</h1>
   <p style={css.sub}>Masukkan kode 6 digit yang dikirimkan ke email setelah pendaftaran. Email dari Neon Auth berisi <b>kode OTP</b>, bukan tautan verifikasi.</p>
   {verified
   ? <div>
      <div role="status" style={css.success}>✓ Email berhasil diverifikasi! {hasSession?'Sesi login sudah aktif.':'Silakan masuk menggunakan email dan password yang tadi dibuat.'}</div>
      <a href="/" style={{...css.btn,display:'block',textDecoration:'none',textAlign:'center'}}> {hasSession?'Buka Dashboard ERP':'Masuk ke TROY ERP'} </a>
     </div>
   : <form onSubmit={verify}>
      <label htmlFor="verification-email" style={css.label}>Email yang didaftarkan</label>
      <input id="verification-email" type="email" autoComplete="email" required placeholder="nama@email.com" value={email} onChange={e=>setEmail(e.target.value)} style={css.input}/>
      <label htmlFor="verification-code" style={css.label}>Kode verifikasi dari email</label>
      <input id="verification-code" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required placeholder="000000" value={otp} onChange={e=>setOtp(e.target.value.replace(/\D/g,'').slice(0,6))} style={css.otp} aria-describedby="verify-hint"/>
      <p id="verify-hint" style={{fontSize:12,color:'var(--v-muted)',marginTop:-7,marginBottom:18}}>Kode hanya berlaku sementara. Jangan bagikan kode kepada siapa pun.</p>
      {error&&<div role="alert" style={css.error}>{error}</div>}
      {note&&<div role="status" style={css.note}>{note}</div>}
      <button type="submit" disabled={busy||sending} style={{...css.btn,opacity:busy||sending?0.6:1}}>{busy?'Memverifikasi...':'Verifikasi & Aktifkan Akun'}</button>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginTop:17,gap:12}}>
        <span style={{fontSize:12,color:'var(--v-muted)'}}>Belum menerima kode?</span>
        <button type="button" onClick={resend} disabled={busy||sending} style={{...css.second,opacity:sending?0.5:1}}>{sending?'Mengirim...':'Kirim ulang kode'}</button>
      </div>
     </form>}
  </section>
 </main>
}