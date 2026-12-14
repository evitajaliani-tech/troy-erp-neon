import fs from 'node:fs';
import path from 'node:path';
const base=process.cwd();
const fix=(file,transforms)=>{
 const target=path.join(base,file);
 let content=fs.readFileSync(target,'utf8');
 for(const [before,after] of transforms){
   if(!content.includes(before)) throw new Error('Rule patch missing in '+file+': '+before);
   content=content.replace(before,after);
 }
 fs.writeFileSync(target,content);
};
fix('components/marketplace-dashboard-v2.jsx',[
 ["['BATAL','Batal'],['PERLU_VERIFIKASI','Perlu Verifikasi']","['BATAL','Batal']"],
 ["['GAGAL','Pengajuan Gagal'],",""]
]);
fix('components/marketplace-refund-outcome.jsx',[
 [" 'Pengajuan Gagal',\n",""]
]);
fix('app/api/finance/shopee-income-import/route.js',[
 ["from '../../../../../lib/db.js'","from '../../../../lib/db.js'"],
 ["from '../../../../../lib/guards.js'","from '../../../../lib/guards.js'"],
 ["const digits=n=>Number.isInteger(n)&&n>=0&&n<=100000;",
  "const validSourceSheet=(type,name)=>type==='ORDER'?/^Penghasilan\\s*(?:[-\\u2013]\\s*\\d+)?$/i.test(String(name||'')):VALID_SHEETS[type].includes(name); const digits=n=>Number.isInteger(n)&&n>=0&&n<=100000;"],
 ["!VALID_SHEETS[r.record_type].includes(r.source_sheet)","!validSourceSheet(r.record_type,r.source_sheet)"],
 ["check.distinctOrders===check.orderRows &&","check.distinctOrders<=check.orderRows && check.distinctOrders>0 &&"],
 ["const feeIssues=Number((await pool.query(feesSql,[b.uploadId])).rows[0].issues);",
  "const feeProvided=Number(u.expected_seller_fee_rows)>0; const feeIssues=feeProvided?Number((await pool.query(feesSql,[b.uploadId])).rows[0].issues):0;"],
 ["mismatchedSellerFees:feeIssues",
  "mismatchedSellerFees:feeIssues,sellerFeeVerification:feeProvided?'CROSS_CHECKED':'NOT_PROVIDED'"]
]);
fix('components/shopee-income-upload.jsx',[
 ["import * as XLSX from 'xlsx';","import * as XLSX from 'xlsx';\nimport {parseShopeeIncomeWorkbook} from './shopee-income-parser.js';"],
 ["const result=parseWorkbook(wb,file.name,hash);","const result=parseShopeeIncomeWorkbook(wb,file.name,hash);"],
 ["if(result.errors.length)setError('Ditemukan '+result.errors.length+' masalah. Penyimpanan dinonaktifkan hingga data benar.');","if(result.errors.length)setError('Ditemukan '+result.errors.length+' masalah: '+result.errors.slice(0,5).join(' | '));"],
 ["if(file.size>35*1024*1024){setError('File melebihi batas 35 MB.');return;}","if(file.size>60*1024*1024){setError('File melebihi batas 60 MB.');return;}"],
 ["{preview.example&&<div className=\"iu-example\">","{preview.warnings?.length>0&&<div className=\"iu-error\" style={{background:'#fff8e7',color:'#825b16'}} role=\"status\">{preview.warnings.slice(0,8).join(' | ')}</div>}\n   {preview.example&&<div className=\"iu-example\">"],
 ["{done.validation&&<p>Order ",
  "{done.validation?.sellerFeeVerification==='NOT_PROVIDED'&&<p style={{color:'#825b16',fontWeight:650}}>Catatan: Seller Fee terpisah tidak tersedia. Nilai penghasilan sudah cocok dengan Summary, biaya diambil dari rincian Order.</p>}{done.validation&&<p>Order "]
]);
console.log('Shopee income import: optional Seller Fee validation; March fee rows missing no longer treated as false mismatch');
export default {reactStrictMode:true};