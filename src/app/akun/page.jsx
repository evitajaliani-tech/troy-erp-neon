'use client';
import {useEffect,useState} from 'react';
import AppShell from '../../components/erp-shell.jsx';
import {ACCOUNT_PERMISSIONS} from '../../lib/account-permissions.mjs';

const blank=()=>({email:'',name:'',active:true,permissions:[]});
export default function AccountsPage(){
 const [items,setItems]=useState([]),[owner,setOwner]=useState(''),[form,setForm]=useState(blank),[editing,setEditing]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
 async function load(){
  const response=await fetch('/api/accounts',{cache:'no-store'});const body=await response.json();
  if(!response.ok)throw Error(body.error||'Gagal memuat akun');setItems(body.accounts);setOwner(body.superAdmin);
 }
 useEffect(()=>{load().catch(e=>setError(e.message))},[]);
 function edit(account){setForm({email:account.email,name:account.display_name,active:account.active,permissions:account.permissions||[]});setEditing(true);setMessage('');setError('')}
 function toggle(key){setForm(f=>({...f,permissions:f.permissions.includes(key)?f.permissions.filter(k=>k!==key):[...f.permissions,key]}))}
 async function save(e){
  e.preventDefault();setBusy(true);setError('');setMessage('');
  try{const response=await fetch('/api/accounts',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(form)});const body=await response.json();if(!response.ok)throw Error(body.error||'Gagal menyimpan akun');await load();setForm(blank());setEditing(false);setMessage('Akses akun disimpan. Pengguna harus membuat akun dan memverifikasi email yang didaftarkan.')}
  catch(error){setError(error.message)}finally{setBusy(false)}
 }
 return <AppShell><div className="mf-page"><div className="mf-heading"><div><p className="mf-kicker">PENGATURAN</p><h1>Manajemen Akun</h1><p>Atur email dan akses setiap menu.</p></div></div>
 {error&&<p role="alert" className="mf-error">{error}</p>}{message&&<p role="status">{message}</p>}
 <section className="mf-d-panel"><h2>Super Admin</h2><p>{owner||'—'} · akses seluruh menu dan pengaturan akun</p></section>
 <section className="mf-d-panel"><h2>Sub Admin</h2>{items.length===0?<p>Belum ada sub admin.</p>:<div className="mf-table-wrap"><table className="mf-table"><thead><tr><th>Nama</th><th>Email</th><th>Status</th><th>Akses</th><th/></tr></thead><tbody>{items.map(a=><tr key={a.email}><td>{a.display_name||'—'}</td><td>{a.email}</td><td>{a.active?'Aktif':'Nonaktif'}</td><td>{a.permissions?.length||0} menu</td><td><button type="button" onClick={()=>edit(a)}>Atur</button></td></tr>)}</tbody></table></div>}</section>
 <section className="mf-d-panel"><h2>Tambah / Ubah Sub Admin</h2><form onSubmit={save}>
 <p><label>Nama <input maxLength={120} value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></label></p>
 <p><label>Email <input type="email" required readOnly={editing} value={form.email} onChange={e=>setForm({...form,email:e.target.value})}/></label></p>
 <p><label><input type="checkbox" checked={form.active} onChange={e=>setForm({...form,active:e.target.checked})}/> Akun aktif</label></p>
 <fieldset><legend>Akses menu</legend>{ACCOUNT_PERMISSIONS.map(p=><p key={p.key}><label><input type="checkbox" checked={form.permissions.includes(p.key)} onChange={()=>toggle(p.key)}/> {p.label}</label></p>)}</fieldset>
 <p><button disabled={busy} type="submit">{busy?'Menyimpan…':'Simpan akses'}</button> <button type="button" onClick={()=>{setForm(blank());setEditing(false)}}>Bersihkan</button></p>
 </form></section></div></AppShell>;
}
