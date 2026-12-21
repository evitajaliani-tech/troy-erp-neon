
import {getPool} from '../../../../lib/db.js';
import {assertMenuAccess} from '../../../../lib/guards.js';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
const key=value=>String(value||'').replace(/\s+/g,' ').trim().toLowerCase();
const groups=new Set(['METADATA','IDENTITY','SKU','DATE','NET','GROSS','REFUND','SHIPPING','VOUCHER','PLATFORM_FEE','SERVICE_FEE','PROMOTION_FEE','OTHER_FEE','SHIPPING_XTRA','TAX','COMPENSATION','UNMAPPED']);
const validDate=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v));
async function rules(pool,marketplace){const r=await pool.query("SELECT rule_id,marketplace,source_header,normalized_key,finance_group,record_kind,effective_from,effective_to,version_number,status,notes FROM erp.marketplace_finance_mapping_rules WHERE marketplace=$1 ORDER BY source_header_key,effective_from DESC,rule_id DESC",[marketplace]);return r.rows;}
function analyze(records,ruleList){
 // The current mapping version is applied at upload/recheck time, including historical Excel.
 const active=ruleList.filter(r=>r.record_kind==='ORDER'&&r.status==='ACTIVE');
 const map=new Map();for(const r of active){const k=key(r.source_header);if(!map.has(k))map.set(k,r);}
 const seen=new Map();
 for(const sheet of records){
   if(!sheet||typeof sheet.name!=='string'||!Array.isArray(sheet.headers))continue;
   for(const header of sheet.headers){
    const original=String(header||'').trim(),k=key(original);
    if(!k)continue;
    if(!seen.has(k))seen.set(k,{source_header:original,sheets:[],rule:map.get(k)||null});
    const item=seen.get(k);if(!item.sheets.includes(sheet.name))item.sheets.push(sheet.name);
   }
 }
 const items=[...seen.values()];
 return {status:items.every(i=>!!i.rule)?'PASS':'NEEDS_MAPPING',totalHeaders:items.length,mappedHeaders:items.filter(i=>i.rule).length,unknown:items.filter(i=>!i.rule).map(({source_header,sheets})=>({source_header,sheets})),mappings:items.filter(i=>i.rule).map(({source_header,sheets,rule})=>({source_header,sheets,normalized_key:rule.normalized_key,finance_group:rule.finance_group,rule_id:rule.rule_id}))};
}
export async function GET(request){
 const upload=new URL(request.url).searchParams.get('view')==='upload';
 const a=await assertMenuAccess([upload?'upload_income:shopee_id':'finance_mapping']);if(a.error)return a.error;
 try{
  const pool=getPool();
  const r=await rules(pool,'SHOPEE_ID');
  if(upload)return reply({marketplace:'SHOPEE_ID',rules:r});
  const reviews=await pool.query("SELECT review_id,source_header,source_sheet,first_seen_date,sample_amount,review_status,created_at,note FROM erp.marketplace_finance_mapping_reviews WHERE marketplace='SHOPEE_ID' ORDER BY created_at DESC LIMIT 100");
  return reply({marketplace:'SHOPEE_ID',rules:r,reviews:reviews.rows});
 }catch(e){console.error('Mapping GET',e);return reply({error:'Aturan mapping belum dapat dimuat.'},500);}
}
export async function POST(request){
 const a=await assertMenuAccess(['finance_mapping']);if(a.error)return a.error;
 let body;try{body=await request.json();}catch{return reply({error:'JSON tidak valid'},400);}
 const pool=getPool();
 try{
  if(body.action==='analyze'){
   if(!validDate(body.period)||!Array.isArray(body.sheets)||body.sheets.length>30)return reply({error:'Tanggal atau sheet tidak valid.'},400);
   if(body.sheets.some(s=>!Array.isArray(s.headers)||s.headers.length>150||s.headers.some(x=>typeof x!=='string'||x.length>300)))return reply({error:'Daftar header tidak valid.'},400);
   const r=await rules(pool,'SHOPEE_ID');
   return reply(analyze(body.sheets,r));
  }
  if(body.action==='create_rule'){
   const header=String(body.source_header||'').trim(),normalized=String(body.normalized_key||'').trim(),group=String(body.finance_group||'').trim(),start=body.effective_from;
   if(!header||header.length>250||!/^[a-z][a-z0-9_]{1,80}$/.test(normalized)||!groups.has(group)||!validDate(start))
    return reply({error:'Header, key, kelompok, atau tanggal tidak valid.'},400);
   const notes=String(body.notes||'').slice(0,1000);
   const prev=await pool.query("SELECT rule_id FROM erp.marketplace_finance_mapping_rules WHERE marketplace='SHOPEE_ID' AND record_kind='ORDER' AND source_header_key=$1 AND status='ACTIVE' AND effective_from <= $2::date AND (effective_to IS NULL OR effective_to >= $2::date)",[key(header),start]);
   if(prev.rowCount)return reply({error:'Header telah memiliki mapping aktif pada tanggal tersebut. Ubah tanggal awal versi baru atau nonaktifkan aturan lama terlebih dahulu.'},409);
   const version=(await pool.query("SELECT COALESCE(MAX(version_number),0)+1 AS next FROM erp.marketplace_finance_mapping_rules WHERE marketplace='SHOPEE_ID' AND record_kind='ORDER' AND source_header_key=$1",[key(header)])).rows[0].next;
   const r=await pool.query("INSERT INTO erp.marketplace_finance_mapping_rules(marketplace,source_header,normalized_key,finance_group,record_kind,effective_from,version_number,notes) VALUES('SHOPEE_ID',$1,$2,$3,'ORDER',$4::date,$5,$6) RETURNING rule_id,source_header,normalized_key,finance_group,effective_from",[header,normalized,group,start,version,notes]);
   await pool.query("UPDATE erp.marketplace_finance_mapping_reviews SET review_status='RESOLVED',reviewed_at=now(),resolved_rule_id=$2 WHERE marketplace='SHOPEE_ID' AND lower(btrim(regexp_replace(source_header, '[[:space:]]+', ' ', 'g')))=lower(btrim(regexp_replace($1, '[[:space:]]+', ' ', 'g'))) AND review_status='PENDING'",[header,r.rows[0].rule_id]);
   return reply({status:'CREATED',rule:r.rows[0]});
  }
  if(body.action==='review'){
   const names=Array.isArray(body.headers)?body.headers:[],sha=body.hash,period=body.period;
   if(!validDate(period)||!Array.isArray(names)||names.length>150||names.some(x=>typeof x!=='string'||x.length>250)||typeof sha!=='string'||!/^[0-9a-f]{64}$/.test(sha))return reply({error:'Data antrean tidak valid.'},400);
   for(const h of names){
     await pool.query("INSERT INTO erp.marketplace_finance_mapping_reviews(marketplace,file_sha256,file_name,source_sheet,source_header,first_seen_date,last_seen_date,occurrence_count) VALUES('SHOPEE_ID',$1,$2,$3,$4,$5::date,$5::date,1) ON CONFLICT(marketplace,file_sha256,source_sheet,source_header) DO UPDATE SET last_seen_date=EXCLUDED.last_seen_date,occurrence_count=erp.marketplace_finance_mapping_reviews.occurrence_count+1",[sha,String(body.fileName||'').slice(0,255),String(body.sourceSheet||'Penghasilan'),h,period]);
   }
   return reply({recorded:names.length});
  }
  return reply({error:'Aksi tidak dikenal.'},400);
 }catch(e){
   console.error('Mapping POST',e);
   return reply({error:e.code==='53100'?'Kapasitas database Neon sudah penuh. Mapping bisa dianalisis, tetapi aturan baru belum dapat disimpan sampai kapasitas diperluas.':'Mapping gagal diproses. Periksa data dan coba lagi.'},e.code==='53100'?507:500);
 }
}
