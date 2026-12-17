import * as XLSX from 'xlsx';
import {getPool} from '../../../../lib/db.js';
import {refreshMarketplaceSummary} from '../../../../lib/marketplace-summary.mjs';
import {assertAdmin} from '../../../../lib/guards.js';
import {parseReturnSheet,parseMalformedReturnXml,exportTimestamp,summarizeReturnRows} from '../../../../lib/tt-tp-return-parser.mjs';
import {recordSQL,insertSQL} from '../../../../lib/tt-tp-return-storage.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;
const send=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
export async function POST(request){
 const admin=await assertAdmin();if(admin.error)return admin.error;
 let form,rows,exported,file;
 try{
  form=await request.formData();file=form.get('file');
  if(!file||typeof file.arrayBuffer!=='function'||!String(file.name).toLowerCase().endsWith('.xlsx'))throw Error('Pilih file Excel .xlsx Return/Refund.');
  if(file.size>3.5*1024*1024)throw Error('File maksimal 3,5 MB. Bagi periode export menjadi beberapa file.');
  exported=exportTimestamp(form.get('exportedAt'));
  const workbook=XLSX.read(Buffer.from(await file.arrayBuffer()),{type:'buffer',cellDates:false,bookFiles:true});
  if(!workbook.SheetNames.length)throw Error('Sheet tidak ditemukan.');
  const malformed=Object.entries(workbook.files||{}).filter(([path])=>/^\/?xl\/worksheets\/sheet\d+\.xml$/.test(path)).map(([,entry])=>entry?.content==null?'':typeof entry.content==='string'?entry.content:Buffer.from(entry.content).toString('utf8')).find(xml=>/<dimension\s+ref="A1"\s*\/?\s*>/.test(xml)&&xml.includes('Return Order ID'));
  rows=malformed?parseMalformedReturnXml(malformed):parseReturnSheet(workbook.Sheets[workbook.SheetNames[0]]);
 }catch(e){return send({error:e.message||'File tidak valid.'},400);}
 const action=form.get('action');if(!['preview','commit'].includes(action))return send({error:'Aksi tidak valid.'},400);
 const db=getPool(),payload=JSON.stringify(rows),summary=summarizeReturnRows(rows);
 try{
  const match=await db.query('WITH f AS (SELECT * FROM '+recordSQL+'), o AS (SELECT DISTINCT order_no FROM f) SELECT COUNT(*)::int AS orders,COUNT(*) FILTER(WHERE EXISTS(SELECT 1 FROM erp.marketplace_orders m WHERE m.order_no=o.order_no AND m.channel_code IN (\'TIKTOK_ID\',\'TOKOPEDIA\')))::int AS matched FROM o',[payload]);
  const conflicts=await db.query('WITH f AS (SELECT * FROM '+recordSQL+') SELECT COUNT(*) FILTER(WHERE t.return_order_id IS NULL)::int AS new_rows,COUNT(*) FILTER(WHERE t.return_order_id IS NOT NULL AND t.source_exported_at>$2::timestamp)::int AS newer_rows,COUNT(*) FILTER(WHERE t.return_order_id IS NOT NULL AND t.source_exported_at<=$2::timestamp)::int AS existing_rows FROM f LEFT JOIN erp.tt_tp_return_cases t USING(return_order_id,sku_id)',[payload,exported]);
  const info={...summary,matchedOrders:match.rows[0].matched,unmatchedOrders:match.rows[0].orders-match.rows[0].matched,...conflicts.rows[0]};
  if(action==='preview')return send({preview:info});
  const result=await db.query(insertSQL,[payload,String(file.name).slice(0,255),exported]);
  const reporting=await refreshMarketplaceSummary(db);
  return send({saved:true,summary:info,written:result.rowCount,reportingUpdated:reporting.refreshed});
 }catch(e){console.error('TT_TP_RETURN_IMPORT',e.code||'',e.message||'');return send({error:'Gagal menyimpan Master Return/Refund. Periksa konfigurasi database.'},500);}
}
