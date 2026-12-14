import cfg from './next-base-config.mjs';
import fs from 'node:fs';
const apply=(file,before,after)=>{
 let code=fs.readFileSync(file,'utf8');
 if(!code.includes(before))throw new Error('Mapping patch not found in '+file+': '+before.slice(0,85));
 code=code.replace(before,after);
 fs.writeFileSync(file,code);
};
const p='components/shopee-income-parser.js';
apply(p," const summary=sheetRows(wb.Sheets[summaryName]);"," const mappingSheets=[];\n const summary=sheetRows(wb.Sheets[summaryName]);");
apply(p,"   const head=rows[h];\n   const indexes={","   const head=rows[h];\n   mappingSheets.push({name,headers:head.map(x=>String(x==null?'':x).trim()).filter(Boolean)});\n   const indexes={");
apply(p,"duplicateOrderCount,incomeSheets:incomeNames,sellerSheets:sellerNames,sellerFeeComplete,errors,warnings,","duplicateOrderCount,incomeSheets:incomeNames,sellerSheets:sellerNames,sellerFeeComplete,mappingSheets,errors,warnings,");
const ui='components/shopee-income-upload.jsx';
apply(ui,"      hash:preview.hash,fileName:preview.fileName,periodStart:preview.periodStart,periodEnd:preview.periodEnd,",
"      hash:preview.hash,fileName:preview.fileName,periodStart:preview.periodStart,periodEnd:preview.periodEnd,mappingSheets:preview.mappingSheets,");
apply(ui,"    <p>Impor laporan <b>Income.sudah dilepas</b> Shopee Indonesia. Data harus tervalidasi sebelum dipakai untuk laporan keuangan.</p>",
"    <p>Impor laporan <b>Income.sudah dilepas</b> Shopee Indonesia. Data harus tervalidasi sebelum dipakai untuk laporan keuangan.</p><p><a href='/finance/marketplace-finance/mapping' style={{color:'#147c86',fontWeight:700}}>Kelola Master Mapping Pencairan</a> · Header baru harus dipetakan sebelum upload.</p>");
const api='app/api/finance/shopee-income-import/route.js';
const helper=String.raw