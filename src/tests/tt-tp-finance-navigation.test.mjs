import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const navigation=read('components/finance-navigation.jsx');

test('Finance links to the report, details and mapping. Upload has its own group',()=>{
 const finance=navigation.slice(navigation.indexOf('const financeLinks'),navigation.indexOf('const uploadLinks'));
 const upload=navigation.slice(navigation.indexOf('const uploadLinks'));
 assert.match(finance,/Marketplace Finance[\s\S]+Rincian Keuangan[\s\S]+Master Mapping Pencairan/);
 assert.doesNotMatch(finance,/\/upload\//);
 assert.match(upload,/\/upload\/master-pesanan/);
 assert.match(upload,/\/upload\/master-pencairan/);
 assert.match(navigation,/aria-current=\{path===url\?'page'/);
});

test('Upload Master Pencairan keeps separate Shopee ID and Seller Center forms',()=>{
 const workspace=read('components/upload-workspace.jsx');
 const market=read('components/marketplace-choice.jsx');
 assert.ok(read('app/upload/master-pencairan/page.jsx').includes('<UploadWorkspace kind="income"'));
 assert.ok(workspace.includes('<MarketplaceChoice value={market}'));
 for(const [id,component] of [['SHOPEE','ShopeeIncome'],['TIKTOK','CombinedIncome']]){
  assert.ok(market.includes('<option value={'+id+'}'));
  assert.ok(workspace.includes('hidden={market!=='+id+'}'));
  assert.ok(workspace.includes('<'+component+' '));
 }
});

test('Old payout bookmarks redirect to the matching marketplace without embedding a second form',()=>{
 const header=read('app/finance/marketplace-finance/page.jsx');
 for(const market of ['shopee-id','tiktok-tokopedia']){
  const oldPath='/finance/marketplace-finance/upload/'+market;
  assert.ok(read('app'+oldPath+'/page.jsx').includes("redirect('/upload/master-pencairan?marketplace="+market+"')"));
  assert.ok(!header.includes(oldPath));
 }
});

test('Shopee imports use the same preview and confirmation process for single files and parts',()=>{
 const legacy=read('app/api/shopee/route.js');
 const uploader=read('components/shopee-upload-original.jsx');
 const smart=read('app/api/shopee/smart/route.js');
 assert.match(legacy,/export async function GET/);
 assert.match(legacy,/fail\(410,/);
 assert.doesNotMatch(legacy,/\b(?:INSERT INTO|DELETE FROM|UPDATE erp\.)/i);
 assert.ok(uploader.includes("'/api/shopee/smart'"));
 assert.ok(uploader.includes("'/api/shopee/smart/batch'"));
 assert.ok(smart.includes("action==='preview'"));
 assert.ok(smart.includes("action==='confirm'"));
 assert.ok(smart.includes('saved.snapshot_hash!==preview.snapshot_hash'));
});
