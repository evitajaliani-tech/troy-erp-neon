import {getPool} from '../../../../lib/db.js';
import {assertAdmin} from '../../../../lib/guards.js';
import * as XLSX from 'xlsx';

export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;
const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
const knownSuccess=["permintaan disetujui","masalah diselesaikan"];
const knownProcess=["pengembalian sedang diproses","pengembalian diproses","permintaan menunggu"];
const knownRejected=["ditolak","permintaan ditolak","pengajuan ditolak","tidak disetujui","gagal"];
export async function GET(request){
 const admin=await assertAdmin();if(admin.error)return admin.error;
 const q=new URL(request.url).searchParams;
 const period=(q.get('month')||'').trim();
 const reason=(q.get('cancellation_reason')||'').trim().slice(0,300);
 const mode=q.get('status')==='in_process'?'in_process':'needs_verification';
 if(!/^20\d\d-(0[1-9]|1[0-2])$/.test(period))return json({error:'Bulan/Tahun tidak valid.'},400);
 const year=Number(period.slice(0,4)),month=Number(period.slice(5,7));
 const next=new Date(Date.UTC(year,month,1));
 const from=period+'-01',to=next.getUTCFullYear()+'-'+String(next.getUTCMonth()+1).padStart(2,'0')+'-01';
 const args=[from,to];
 const normalized="LOWER(BTRIM(COALESCE(NULLIF(BTRIM(i.source_return_status),''),NULLIF(BTRIM(o.cancellation_return_status),''),'')))";
 const inProcess=knownProcess.map(s=>"'"+s+"'").join(',');
 const approved=knownSuccess.map(s=>"'"+s+"'").join(',');
 const rejected=knownRejected.map(s=>"'"+s+"'").join(',');
 const clauses=[
  'o.ordered_at >= $1::timestamp',
  'o.ordered_at < $2::timestamp',
  'i.returned_quantity > 0',
  mode==='in_process'?normalized+' IN ('+inProcess+')':normalized+' NOT IN ('+approved+','+inProcess+','+rejected+')'
 ];
 if(reason){args.push(reason);clauses.push('o.cancellation_reason = $'+args.length)}
 const sql=[
  'SELECT o.order_no,',
  "TO_CHAR(o.ordered_at,'YYYY-MM-DD HH24:MI:SS') AS order_date,",
  'o.source_status,o.cancellation_return_status,o.tracking_no,o.cancellation_reason,',
  'i.line_index,i.reference_sku,i.parent_sku,i.product_name,i.variation_raw,',
  'i.quantity,i.returned_quantity,i.source_return_status',
  'FROM erp.shopee_id_orders o JOIN erp.shopee_id_order_items i ON i.order_no=o.order_no',
  'WHERE '+clauses.join(' AND '),
  'ORDER BY o.ordered_at,o.order_no,i.line_index'
 ].join(' ');
 try{
  const {rows}=await getPool().query(sql,args);
  if(!rows.length)return json({error:'Tidak ada pengajuan retur untuk diunduh pada periode ini.'},404);
  const headers=[
   'No. Pesanan / Order ID','Tanggal Pesanan','Status Shopee','No. Resi',
   'Status Pengajuan Pesanan','Baris SKU','SKU Referensi','SKU Induk','Nama Produk',
   'Variasi','Qty Pesanan SKU','Qty Pengembalian','Status Pengajuan SKU',
   'Alasan Pembatalan','Klasifikasi ERP'
  ];
  const text=v=>v==null?'':String(v);
  const rowsData=rows.map(r=>[
   text(r.order_no),text(r.order_date),text(r.source_status),text(r.tracking_no),
   text(r.cancellation_return_status||'(kosong)'),Number(r.line_index||0),
   text(r.reference_sku),text(r.parent_sku),text(r.product_name),text(r.variation_raw),
   Number(r.quantity||0),Number(r.returned_quantity||0),
   text(r.source_return_status||'(kosong)'),text(r.cancellation_reason),
   mode==='in_process'?'Pengembalian Dalam Proses':'Perlu Verifikasi'
  ]);
  const sheet=XLSX.utils.aoa_to_sheet([headers,...rowsData]);
  for(let i=0;i<rowsData.length;i++){
   for(const col of ['A','D']){
    const key=col+String(i+2);
    if(sheet[key]){sheet[key].t='s';sheet[key].v=text(sheet[key].v);sheet[key].z='@';delete sheet[key].f;}
   }
  }
  sheet['!cols']=[{wch:25},{wch:21},{wch:23},{wch:26},{wch:25},{wch:13},{wch:23},{wch:21},{wch:54},{wch:21},{wch:19},{wch:19},{wch:28},{wch:38},{wch:26}];
  sheet['!autofilter']={ref:'A1:O'+(rowsData.length+1)};
  const book=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book,sheet,mode==='in_process'?'Dalam Proses':'Perlu Verifikasi');
  const buffer=XLSX.write(book,{bookType:'xlsx',type:'buffer',compression:true});
  const file=mode==='in_process'?'Shopee_ID_Pengembalian_Dalam_Proses_':'Shopee_ID_Retur_Perlu_Verifikasi_';
  return new Response(buffer,{status:200,headers:{
   'Content-Type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
   'Content-Disposition':'attachment; filename="'+file+period+'.xlsx"',
   'Cache-Control':'private, no-store, max-age=0',
   'X-Content-Type-Options':'nosniff'
  }});
 }catch(error){
  console.error('SHOPEE_RETURN_STATUS_EXPORT',error?.code||'',error?.message||'');
  return json({error:'Gagal menyiapkan file Excel pengajuan retur.'},500);
 }
}
