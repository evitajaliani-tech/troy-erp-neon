'use client';
import {useEffect,useState} from 'react';
import AppShell from '../../components/erp-shell.jsx';
import {ACCOUNT_PERMISSIONS} from '../../lib/account-permissions.mjs';
import './akun.css';

const PARENTS=[['Dashboard',['dashboard']],['Sales',['sales_dashboard','orders_dashboard','orders_shopee_id','orders_shopee_my','orders_shopee_sg','orders_tt_tp']],['Finance',['finance_dashboard','marketplace_finance','finance_details','finance_mapping']],['Upload',['upload_orders','upload_returns','upload_income','upload_conversion']]];
const blank=()=>({email:'',name:'',active:true,permissions:[]});
export default function AccountsPage(){
 const [items,setItems]=useState([]),[owner,setOwner]=useState(''),[form,setForm]=useState(blank),[editing,setEditing]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
 const [createLogin,setCreateLogin]=useState(true),[password,setPassword]=useState('');
 async function load(){
  const response=await fetch('/api/accounts',{cache:'no-store'});const body=await response.json();
  if(!response.ok)throw Error(body.error||'Gagal memuat akun');setItems(body.accounts);setOwner(body.superAdmin);
 }
 useEffect(()=>{load().catch(e=>setError(e.message))},[]);
 function edit(account){setPassword('');setForm({email:account.email,name:account.display_name,active:account.active,permissions:account.permissions||[]});setEditing(true);setMessage('');setError('')}
 function toggle(key){setForm(f=>({...f,permissions:f.permissions.includes(key)?f.permissions.filter(k=>k!==key):[...f.permissions,key]}))}
 function selectGroup(keys,checked){setForm(f=>({...f,permissions:checked?[...new Set([...f.permissions,...keys])]:f.permissions.filter(k=>!keys.includes(k))}))}
 async function resetPassword(){
  if(password.length<8||password.length>128){setError('Password baru harus 8–128 karakter.');return}
  if(!window.confirm('Ubah password untuk '+form.email+'? Sesi login sebelumnya akan dikeluarkan.'))return;
  setBusy(true);setError('');setMessage('');
  try{const response=await fetch('/api/accounts',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:form.email,password})});const body=await response.json();if(!response.ok)throw Error(body.error||'Password belum dapat diubah.');setPassword('');setMessage('Password sub admin berhasil diubah.')}
  catch(e){setError(e.message)}finally{setBusy(false)}
 }
 async function removeAccount(account){
  if(!window.confirm('Hapus permanen akun '+account.email+'? Akun login dan akses ERP akan dihapus. Tindakan ini tidak dapat dibatalkan.'))return;
  setBusy(true);setError('');setMessage('');
  try{const response=await fetch('/api/accounts',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:account.email})});const body=await response.json();if(!response.ok)throw Error(body.error||'Akun belum dapat dihapus.');await load();if(form.email===account.email){setForm(blank());setEditing(false);setPassword('')}setMessage('Akun sub admin berhasil dihapus permanen.')}
  catch(e){setError(e.message);await load().catch(()=>{})}finally{setBusy(false)}
 }
 async function save(e){
  e.preventDefault();setBusy(true);setError('');setMessage('');
  try{const creating=!editing&&createLogin;const response=await fetch('/api/accounts',{method:creating?'POST':'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(creating?{...form,password}:form)});const body=await response.json();if(!response.ok)throw Error(body.error||'Gagal menyimpan akun');await load();setForm(blank());setPassword('');setEditing(false);setMessage(creating?'Akun dibuat. Pengguna perlu memverifikasi email sebelum masuk.':'Akses akun disimpan.')}
  catch(error){setError(error.message)}finally{setBusy(false)}
 }
 return <AppShell><div className="mf-page"><div className="mf-heading"><div><p className="mf-kicker">PENGATURAN</p><h1>Manajemen Akun</h1><p>Atur email dan akses setiap menu.</p></div></div>
 {error&&<p role="alert" className="mf-error">{error}</p>}{message&&<p role="status">{message}</p>}
 <section className="mf-d-panel"><h2>Super Admin</h2><p>{owner||'—'} · akses seluruh menu dan pengaturan akun</p></section>
 <section className="mf-d-panel account-list"><div className="account-list-head"><div><h2>Sub Admin</h2><p>Kelola akun dan akses masing-masing admin.</p></div><span>{items.length} akun</span></div>{items.length===0?<p className="account-empty">Belum ada sub admin. Tambahkan akun melalui formulir di bawah.</p>:<div className="mf-table-wrap"><table className="mf-table account-table"><thead><tr><th>Nama</th><th>Email</th><th>Status</th><th>Password</th><th>Akses</th><th>Tindakan</th></tr></thead><tbody>{items.map(a=><tr key={a.email}><td><div className="account-person"><span className="account-initial">{(a.display_name||a.email||'?').slice(0,1).toUpperCase()}</span><b>{a.display_name||'Belum ada nama'}</b></div></td><td>{a.email}</td><td><span className={'account-status '+(a.active?'is-active':'is-inactive')}>{a.active?'Aktif':'Nonaktif'}</span></td><td><span className="account-password">Tidak ditampilkan</span><small>Password tidak dapat dilihat kembali.</small></td><td><b>{a.permissions?.length||0} izin</b><small>Menu dan marketplace</small></td><td><button type="button" className="account-edit" onClick={()=>{edit(a);document.getElementById('account-editor')?.scrollIntoView({behavior:'smooth',block:'start'})}}>Edit akun</button> <button type="button" disabled={busy} className="account-delete" onClick={()=>removeAccount(a)}>Hapus</button><details className="account-detail"><summary>Rincian akses</summary><div className="account-detail-panel">{PARENTS.map(([parent,groups])=><section key={parent}><strong>{parent}</strong>{groups.map(group=>{const options=ACCOUNT_PERMISSIONS.filter(p=>p.group===group);if(!options.length)return null;const count=options.filter(p=>a.permissions?.includes(p.key)).length;return <div className="account-detail-row" key={group}><span>{options[0].label.split(' — ')[0]} <small>{count}/{options.length} izin</small></span><button type="button" onClick={()=>{edit(a);requestAnimationFrame(()=>document.getElementById('account-group-'+group)?.scrollIntoView({behavior:'smooth',block:'center'}))}}>Edit</button></div>})}</section>)}</div></details></td></tr>)}</tbody></table></div>}</section>
 <section id="account-editor" className="mf-d-panel"><h2>Tambah / Ubah Sub Admin</h2><form onSubmit={save}>
 <p><label>Nama <input maxLength={120} value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></label></p>
 <p><label>Email <input type="email" required readOnly={editing} value={form.email} onChange={e=>setForm({...form,email:e.target.value})}/></label></p>
 {!editing&&<><p><label><input type="checkbox" checked={createLogin} onChange={e=>{setCreateLogin(e.target.checked);setPassword('')}}/> Buat akun login baru</label></p>{createLogin&&<p><label>Password awal <input type="password" required minLength={8} maxLength={128} autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)}/></label></p>}</>}
 {editing&&<div className="account-password-editor"><label>Password baru <input type="password" minLength={8} maxLength={128} autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Isi untuk mengubah password"/></label><button type="button" disabled={busy||!password} onClick={resetPassword}>Ubah password</button><small>Password lama tidak dapat dilihat kembali. Password diubah secara terpisah dari akses.</small></div>}
 <p><label><input type="checkbox" checked={form.active} onChange={e=>setForm({...form,active:e.target.checked})}/> Akun aktif</label></p>
 <fieldset className="account-access"><legend>Akses menu</legend><div className="account-access-top"><p>Pilih akses hingga submenu dan marketplace.</p><label><input type="checkbox" checked={ACCOUNT_PERMISSIONS.every(p=>form.permissions.includes(p.key))} onChange={e=>selectGroup(ACCOUNT_PERMISSIONS.map(p=>p.key),e.target.checked)}/> Pilih semua akses</label></div>
 {PARENTS.map(([parent,groups])=>{const permissions=ACCOUNT_PERMISSIONS.filter(p=>groups.includes(p.group));return <section className="account-parent" key={parent}><div className="account-parent-header"><strong>{parent}</strong><label><input type="checkbox" checked={permissions.every(p=>form.permissions.includes(p.key))} onChange={e=>selectGroup(permissions.map(p=>p.key),e.target.checked)}/> Pilih semua {parent}</label></div><div className="account-submenus">{groups.map(group=>{const options=permissions.filter(p=>p.group===group);if(!options.length)return null;const title=options[0].label.split(' — ')[0];return <div className="account-submenu" id={"account-group-"+group} key={group}><div className="account-submenu-header"><b>{title}</b>{options.length>1&&<label><input type="checkbox" checked={options.every(p=>form.permissions.includes(p.key))} onChange={e=>selectGroup(options.map(p=>p.key),e.target.checked)}/> Pilih semua</label>}</div><div className="account-permission-grid">{options.map(option=><label key={option.key}><input type="checkbox" checked={form.permissions.includes(option.key)} onChange={()=>toggle(option.key)}/>{option.label.includes(' — ')?option.label.split(' — ')[1]:option.label}</label>)}</div></div>})}</div></section>})}</fieldset>
 <p><button disabled={busy} type="submit">{busy?'Menyimpan…':'Simpan akses'}</button> <button type="button" onClick={()=>{setForm(blank());setEditing(false)}}>Bersihkan</button></p>
 </form></section></div></AppShell>;
}
