import config from './next-prev-config.mjs';
import fs from 'node:fs';
const file='app/api/finance/shopee-income-import/route.js';
let source=fs.readFileSync(file,'utf8');
const old=':VALID_SHEETS[type].includes(name)';
if(!source.includes(old))throw new Error('Seller Fee validator not found');
source=source.replace(old,":type==='SELLER_FEE'?/^Seller Fee(?:\\s*[-–]\\s*\\d+)?$/i.test(String(name||'')):VALID_SHEETS[type].includes(name)");
fs.writeFileSync(file,source);
export default config;
