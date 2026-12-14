import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const component=readFileSync(new URL('../components/shopee-id-finance.jsx',import.meta.url),'utf8');

test('Shopee Finance no longer displays the redundant reconciliation section',()=>{
 assert.ok(!component.includes('Rekonsiliasi ke Dana Diterima (Net)'));
 assert.ok(!component.includes('sf-reconcile'));
});

test('A real remaining discrepancy must still trigger a visible warning',()=>{
 assert.match(component,/\{Math\.abs\(t\.gap\)>0\.009&&<div className="sf-warning" role="alert">/);
 assert.ok(component.includes('Telusuri nomor pesanan'));
});

test('Shopee Finance still shows income components and net totals',()=>{
 assert.ok(component.includes('Komponen Keuangan Khusus Shopee ID'));
 assert.ok(component.includes('Total Penghasilan'));
 assert.ok(component.includes('Dana Diterima (Net)'));
});
