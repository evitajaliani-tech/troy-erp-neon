
'use client';
import {useEffect,useState} from 'react';
import * as XLSX from 'xlsx';

const fmt=n=>Number(n||0).toLocaleString('id-ID');
const money=n=>'Rp'+fmt(n);
const required=['Summary','Seller Fee','Adjustment','Shipping Fee Discrepancy'];
const financeSheets=['Penghasilan - 1','Penghasilan - 2'];
const fieldIndexes={
  productGross:12, buyerRefund:13, shippingBuyer:14, shippingCourier:15,
  shippingCourierDiscount:16, shippingShopeeSubsidy:17, returnShipping:18, returnToSellerFee:19,
  returnShippingRefund:20, voucherSeller:21, coinSeller:22, shopeeProductDiscount:23,
  platformAdmin:24, platformProcessing:25, platformPayment:26, platformTransaction:27,
  servicePromoXtra:28, promoCampaign:29, promoAMS:30, promoAutomaticBalance:31,
  insurance:32, fbsFee:33, serviceShippingXtra:34, incomeTax:35, compensation:46
};
const num=v=>{
 if(typeof v==='number')return Number.isFinite(v)?v:0;
 if(typeof v==='string'){
   const clean=v.trim().replace(/^Rp\s*/i,'').replace(/\s/g,'');
   if(!clean||clean==='-')return 0;
   const normalized=clean.includes(',')?clean.replace(/\./g,'').replace(',','.'):clean;
   const n=Number(normalized);return Number.isFinite(n)?n:0;
 }
 return 0;
};
const dateValue=v=>{
 if(v instanceof Date)return v.toISOString().slice(0,10);
 if(typeof v==='number'){
   const d=XLSX.SSF.parse_date_code(v);
   if(d)return String(d.y).padStart(4,'0')+'-'+String(d.m).padStart(2,'0')+'-'+String(d.d).padStart(2,'0');
 }
 if(typeof v==='string'){
   const match=v.match(/^(\d{4})-(\d\d)-(\d\d)/);
   if(match)return match[0];
 }
 return '';
};
const text=v=>String(v===null||v===undefined?'':v).trim();
function rowsOf(sheet){
 return XLSX.utils.sheet_to_json(sheet,{header:1,defval:'',blankrows:true,raw:true});
}
function makeIncomeRow(sheet,i,r){
 const val=pos=>r[pos-1];
 const fields={};
 for(const [key,j] of Object.entries(fieldIndexes))fields[key]=num(val(j));
 fields.platformFee=fields.platformAdmin+fields.platformProcessing+fields.platformPayment+fields.platformTransaction;
 fields.serviceFee=fields.servicePromoXtra;
 fields.promotionFee=fields.promoCampaign+fields.promoAMS+fields.promoAutomaticBalance;
 fields.otherFee=fields.insurance+fields.fbsFee+fields.serviceShippingXtra;
 return {source_sheet:sheet,excel_row_number:i+1,record_type:'ORDER',
  order_no:text(val(3)),order_created_date:dateValue(val(7)),released_date:dateValue(val(8)),
  signed_amount:num(val(11)),fields:{
   ...fields,releaseMethod:text(val(9)),orderType:text(val(10)),
   paymentType:text(val(39)),buyerPaid:num(val(37))
  }};
}
function parseWorkbook(wb,fileName,hash){
 const names=wb.SheetNames;
 for(const name of [...required,...financeSheets]){
   if(!names.includes(name))throw Error('Sheet wajib tidak ditemukan: '+name);
 }
 const summary=rowsOf(wb.Sheets['Summary']);
 const summaryTotal=num(summary[46]?.[3]);
 const adjustmentSummary=rowsOf(wb.Sheets['Adjustment']);
 const adjustmentTotal=num(adjustmentSummary[7]?.[4]);
 const periodStart=dateValue(summary[6]?.[1]);
 const periodEnd=dateValue(summary[7]?.[1]);
 if(!periodStart||!periodEnd||periodEnd<periodStart)throw Error('Tanggal periode pada Summary tidak valid.');
 const output=[];const errors=[];let gross=0;let skuCount=0;let counts={ORDER:0,SELLER_FEE:0,ADJUSTMENT:0,SHIPPING_DISCREPANCY:0};
 const seen=new Map(),feeSeen=new Map(),orders={};
 for(const name of financeSheets){
   const rows=rowsOf(wb.Sheets[name]);
   if(text(rows[2]?.[2])!=='No. Pesanan'||text(rows[2]?.[10])!=='Total Penghasilan')
     throw Error('Struktur header penghasilan tidak sesuai: '+name);
   rows.forEach((r,i)=>{
     if(i<3)return;
     const kind=text(r[1]).toLowerCase();
     if(kind==='sku'){skuCount++;return;}
     if(kind!=='order')return;
     const item=makeIncomeRow(name,i,r);
     if(!item.order_no||!item.order_created_date||!item.released_date){
       errors.push(name+' baris '+(i+1)+': nomor pesanan/tanggal kosong.');return;
     }
     if(item.released_date<periodStart||item.released_date>periodEnd)
       errors.push(name+' baris '+(i+1)+': tanggal pencairan di luar periode.');
     if(seen.has(item.order_no))errors.push('Duplikat Order: '+item.order_no);
     seen.set(item.order_no,true);
     orders[item.order_no]=item;
     gross+=item.signed_amount;counts.ORDER++;
     output.push(item);
   });
 }
 const fees=rowsOf(wb.Sheets['Seller Fee']);
 if(text(fees[1]?.[1])!=='No. Pesanan')throw Error('Header Seller Fee tidak sesuai.');
 fees.forEach((r,i)=>{
   if(i<2||!text(r[1]))return;
   const id=text(r[1]);
   if(feeSeen.has(id))errors.push('Duplikat biaya penjual: '+id);
   feeSeen.set(id,true);
   counts.SELLER_FEE++;
   output.push({source_sheet:'Seller Fee',excel_row_number:i+1,record_type:'SELLER_FEE',
     order_no:id,order_created_date:'',released_date:'',signed_amount:0,
     fields:{
       platformFee:num(r[2]),shippingXtraFee:num(r[3]),serviceFee:num(r[4]),
       promotionFee:num(r[5]),otherFee:num(r[6])
     }});
 });
 const adjustments=rowsOf(wb.Sheets['Adjustment']);
 let adjTotal=0;
 adjustments.forEach((r,i)=>{
   if(i<16||!Number.isFinite(Number(r[0]))||!text(r[6]))return;
   const amount=num(r[4]);
   counts.ADJUSTMENT++;adjTotal+=amount;
   output.push({source_sheet:'Adjustment',excel_row_number:i+1,record_type:'ADJUSTMENT',
    order_no:text(r[6]),order_created_date:'',released_date:'',
    signed_amount:amount,
    fields:{adjustmentCreatedDate:dateValue(r[1]),adjustmentType:text(r[2]),
      adjustmentReason:text(r[3]),taxAdjustment:text(r[5]),relatedReleasedDate:dateValue(r[7])}});
 });
 const shipping=rowsOf(wb.Sheets['Shipping Fee Discrepancy']);
 shipping.forEach((r,i)=>{
   if(i<2||!text(r[0]))return;
   counts.SHIPPING_DISCREPANCY++;
   output.push({source_sheet:'Shipping Fee Discrepancy',excel_row_number:i+1,
     record_type:'SHIPPING_DISCREPANCY',order_no:text(r[0]),
     order_created_date:'',released_date:'',signed_amount:0,
     fields:{estimatedShipping:num(r[1]),actualShipping:num(r[2]),differenceReason:text(r[3])}});
 });
 let mismatchFees=0;
 for(const [no,item] of Object.entries(orders)){
   const fee=output.find(x=>x.record_type==='SELLER_FEE'&&x.order_no===no);
   if(!fee ||fee.fields.platformFee!==item.fields.platformFee||
     fee.fields.serviceFee!==item.fields.serviceFee||
     fee.fields.promotionFee!==item.fields.promotionFee||
     fee.fields.otherFee!==item.fields.otherFee)mismatchFees++;
 }
 if(Math.abs(gross-summaryTotal)>0.005)errors.push('Total Penghasilan tidak cocok dengan Summary.');
 if(Math.abs(adjTotal-adjustmentTotal)>0.005)errors.push('Adjustment tidak cocok dengan Summary Adjustment.');
 if(counts.ORDER!==counts.SELLER_FEE)errors.push('Jumlah Order dan Seller Fee tidak sama.');
 if(mismatchFees)errors.push(mismatchFees+' pesanan memiliki selisih Seller Fee.');
 const example=orders['260101T5WXS1NB']||null;
 return {
  fileName,hash,periodStart,periodEnd,summaryTotal,adjustmentTotal,
  orderCount:counts.ORDER,feeCount:counts.SELLER_FEE,adjustmentCount:counts.ADJUSTMENT,
  discrepancyCount:counts.SHIPPING_DISCREPANCY,skuCount,
  localIncomeTotal:gross,localAdjustmentTotal:adjTotal,mismatchFees,errors,
  example:example?{orderNo:example.order_no,created:example.order_created_date,
    released:example.released_date,net:example.signed_amount,
    productGross:example.fields.productGross,platformFee:example.fields.platformFee,
    serviceFee:example.fields.serviceFee,otherFee:example.fields.otherFee}:null,
  rows:output};
}
async function sha256(buffer){
 const bytes=await crypto.subtle.digest('SHA-256',buffer);
 return [...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,'0')).join('');
}
async function api(action,body={}){
 const r=await fetch('/api/finance/shopee-income-import',{method:'POST',cache:'no-store',
   headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...body})});
 let json={};try{json=await r.json()}catch{}
 if(!r.ok)throw Error(json.error||'Koneksi upload gagal');
 return json;
}
export default function ShopeeIncomeUpload(){
 const [preview,setPreview]=useState(null);
 const [busy,setBusy]=useState(false);
 const [progress,setProgress]=useState(0);
 const [phase,setPhase]=useState('');
 const [error,setError]=useState('');
 const [done,setDone]=useState(null);
 const [history,setHistory]=useState([]);
 async function historyLoad(){
  try{const r=await fetch('/api/finance/shopee-income-import',{cache:'no-store'});
    if(r.ok){const d=await r.json();setHistory(d.uploads||[]);}
  }catch{}
 }
 useEffect(()=>{historyLoad();},[]);
 async function handleFile(e){
  const file=e.target.files?.[0];
  setPreview(null);setDone(null);setError('');setProgress(0);
  if(!file)return;
  if(file.size>35*1024*1024){setError('File melebihi batas 35 MB.');return;}
  setBusy(true);setPhase('Membaca file dan memvalidasi semua sheet...');
  try{
   const buffer=await file.arrayBuffer();
   const hash=await sha256(buffer);
   const wb=XLSX.read(buffer,{type:'array',cellDates:false,raw:true});
   const result=parseWorkbook(wb,file.name,hash);
   setPreview(result);
   if(result.errors.length)setError('Ditemukan '+result.errors.length+' masalah. Penyimpanan dinonaktifkan hingga data benar.');
  }catch(ex){setError(ex.message||'File tidak dapat dibaca.');}
  finally{setBusy(false);setPhase('')}
 }
 async function save(){
  if(!preview||preview.errors.length||busy)return;
  setBusy(true);setError('');setDone(null);setProgress(0);
  try{
   setPhase('Membuat sesi upload aman...');
   const start=await api('start',{
      hash:preview.hash,fileName:preview.fileName,periodStart:preview.periodStart,periodEnd:preview.periodEnd,
      orderCount:preview.orderCount,feeCount:preview.feeCount,
      adjustmentCount:preview.adjustmentCount,discrepancyCount:preview.discrepancyCount,
      summaryTotal:preview.summaryTotal,adjustmentTotal:preview.adjustmentTotal
   });
   if(start.status==='VALIDATED'){
    setDone({status:'VALIDATED',validation:start.validation,duplicate:true});await historyLoad();return;
   }
   const chunks=Math.ceil(preview.rows.length/200);
   for(let i=0;i<chunks;i++){
     setPhase('Menyimpan batch '+(i+1)+' dari '+chunks+'...');
     await api('chunk',{uploadId:start.uploadId,rows:preview.rows.slice(i*200,(i+1)*200)});
     setProgress(Math.round(((i+1)/chunks)*100));
   }
   setPhase('Memverifikasi total penghasilan dan biaya...');
   const result=await api('finalize',{uploadId:start.uploadId});
   setDone(result);
   if(result.status!=='VALIDATED')setError('Data belum lolos validasi server. Periksa selisih sebelum digunakan sebagai laporan.');
   await historyLoad();
  }catch(e){setError(e.message||'Upload gagal. Anda dapat memilih file yang sama untuk melanjutkan.');}
  finally{setBusy(false);setPhase('');}
 }
 return <div className="iu-page">
  <div className="iu-heading">
   <div><p className="iu-eyebrow">FINANCE / MARKETPLACE FINANCE / SHOPEE ID</p>
    <h1>Upload Data Pencairan Shopee ID</h1>
    <p>Impor laporan <b>Income.sudah dilepas</b> Shopee Indonesia. Data harus tervalidasi sebelum dipakai untuk laporan keuangan.</p>
   </div><span className="iu-badge">Validasi sebelum laporan</span>
  </div>
  <section className="iu-card">
   <h2>1. Pilih File Excel Pencairan</h2>
   <p>Terima file Excel dengan enam sheet asli dari Shopee. Periode file adalah tanggal dana dilepaskan; laporan tetap memakai bulan pesanan dibuat.</p>
   <label className="iu-file">
    <span className="iu-file-symbol">⇧</span>
    <span>{busy&&phase?phase:'Pilih atau seret file .xlsx ke sini'}</span>
    <input aria-label="File Excel Pencairan Shopee ID" type="file" accept=".xlsx,.xls" onChange={handleFile} disabled={busy}/>
   </label>
   {busy&&<div className="iu-progress"><span style={{width:progress+'%'}}/></div>}
   {error&&<div role="alert" className="iu-error">{error}</div>}
  </section>
  {preview&&<section className="iu-card">
   <h2>2. Pratinjau dan Validasi</h2>
   <p><strong>{preview.fileName}</strong> · Periode dana dilepas {preview.periodStart} s.d. {preview.periodEnd}</p>
   <div className="iu-stat-grid">
    <div><span>Baris Order unik</span><strong>{fmt(preview.orderCount)}</strong></div>
    <div><span>Baris Seller Fee</span><strong>{fmt(preview.feeCount)}</strong></div>
    <div><span>Penyesuaian</span><strong>{fmt(preview.adjustmentCount)}</strong></div>
    <div><span>Selisih ongkir</span><strong>{fmt(preview.discrepancyCount)}</strong></div>
    <div><span>Baris SKU (tidak dihitung ulang)</span><strong>{fmt(preview.skuCount)}</strong></div>
    <div><span>Selisih Seller Fee</span><strong>{fmt(preview.mismatchFees)}</strong></div>
   </div>
   <div className="iu-values"><div><span>Total yang Dilepas (Summary)</span><strong>{money(preview.summaryTotal)}</strong></div>
    <div><span>Total Order hasil hitung</span><strong>{money(preview.localIncomeTotal)}</strong></div>
    <div><span>Penyesuaian (sheet Adjustment)</span><strong>{money(preview.localAdjustmentTotal)}</strong></div>
   </div>
   {preview.example&&<div className="iu-example">
    <h3>Contoh pesanan terverifikasi · {preview.example.orderNo}</h3>
    <p>Pesanan dibuat {preview.example.created} · Dana dilepas {preview.example.released}</p>
    <div className="iu-example-sum"><b>{money(preview.example.net)}</b><small>Net yang dilepas</small></div>
   </div>}
   <p className="iu-hint">Nomor pesanan menjadi kunci pencocokan. Seller Fee hanya dipakai untuk audit silang dan tidak dipotong dua kali. Adjustment disimpan terpisah untuk melacak kompensasi/retur lintas bulan.</p>
   <div className="iu-actions">
    <span className={preview.errors.length?'iu-pill iu-pill-error':'iu-pill iu-pill-ok'}>
      {preview.errors.length?preview.errors.length+' masalah ditemukan':'Pratinjau cocok — siap validasi server'}
    </span>
    <button disabled={busy||preview.errors.length>0} onClick={save} className="iu-submit">
     {busy?'Sedang menyimpan...':'Konfirmasi Upload & Validasi'}
    </button>
   </div>
  </section>}
  {done&&<section className="iu-card">
    <h2>Hasil Validasi Database</h2>
    <div className={done.status==='VALIDATED'?'iu-success':'iu-error'}>
      {done.status==='VALIDATED'
       ?done.duplicate?'File ini sudah tersimpan dan tervalidasi sebelumnya.':'Berhasil: seluruh baris tersimpan dan hasil perhitungan sesuai laporan Shopee.'
       :'Perlu peninjauan: data belum dapat menjadi dasar laporan.'}
    </div>
    {done.validation&&<p>Order {fmt(done.validation.orderRows)} · Seller Fee {fmt(done.validation.sellerFeeRows)}
     · Total Penghasilan {money(done.validation.sumOrderIncome)}</p>}
  </section>}
  <section className="iu-card">
   <h2>Riwayat Unggahan</h2>
   <div className="iu-table-wrap"><table className="iu-table"><thead><tr><th>Nama File</th><th>Periode Pencairan</th><th>Order</th><th>Nilai Net</th><th>Status</th></tr></thead><tbody>
    {history.length?history.map(r=><tr key={r.upload_id}><td>{r.file_name}</td><td>{String(r.release_period_start).slice(0,10)} — {String(r.release_period_end).slice(0,10)}</td><td>{fmt(r.expected_order_rows)}</td><td>{money(r.summary_released_net)}</td><td><b>{r.validation_status}</b></td></tr>)
    :<tr><td colSpan={5}>Belum ada file pencairan yang tersimpan.</td></tr>}
   </tbody></table></div>
  </section>
 </div>;
}