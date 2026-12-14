import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const navigation=readFileSync(new URL('../components/finance-navigation.jsx',import.meta.url),'utf8');
const page=readFileSync(new URL('../app/finance/marketplace-finance/upload/tiktok-tokopedia/page.jsx',import.meta.url),'utf8');
const header=readFileSync(new URL('../app/finance/marketplace-finance/page.jsx',import.meta.url),'utf8');

const sho='/finance/marketplace-finance/upload/shopee-id';
const tt='/finance/marketplace-finance/upload/tiktok-tokopedia';

test('Finance sidebar exposes both source payout uploads',()=>{
 assert.ok(navigation.includes('href="'+sho+'"'));
 assert.ok(navigation.includes('href="'+tt+'"'));
 assert.ok(navigation.includes('Upload Pencairan Shopee ID'));
 assert.ok(navigation.includes('Upload Pencairan TikTok &amp; Tokopedia'));
});

test('Shopee and TikTok Tokopedia sidebar links activate independently',()=>{
 assert.ok(navigation.includes("pathname?.startsWith('"+sho+"')?' is-active':'')"));
 assert.ok(navigation.includes("pathname?.startsWith('"+tt+"')?' is-active':'')"));
 assert.ok(!navigation.includes("pathname?.startsWith('/finance/marketplace-finance/upload')?' is-active':'')"));
 assert.ok(navigation.includes("pathname?.startsWith('"+tt+"')?'page':undefined"));
});

test('TikTok source upload page and Marketplace Finance quick access both exist',()=>{
 assert.ok(page.includes('TikTokTokopediaIncomeUpload'));
 assert.ok(header.includes('href="'+tt+'"'));
});
