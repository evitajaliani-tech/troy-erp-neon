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

const style=readFileSync(new URL('../components/shopee-id-finance.css',import.meta.url),'utf8');

test('Two optional Shopee finance info cards are removed only from the screen',()=>{
 assert.ok(!component.includes('className="sf-info-row"'));
 assert.ok(!component.includes('<b>Penyesuaian net</b>'));
 assert.ok(!component.includes('<b>Kompensasi (informasi sumber)</b>'));
 // Details are still passed through into the financial hierarchy and net amount.
 assert.ok(component.includes('buildShopeeFinanceHierarchy(c,{net:t.adjustment'));
 assert.ok(component.includes('buildShopeeFinanceParentCards(groups,t.net)'));
});

test('Main receipt has a working button to hide and redisplay all details',()=>{
 assert.ok(component.includes('const [hideComponents,setHideComponents]=useState(false)'));
 assert.ok(component.includes("onClick={()=>setHideComponents(x=>!x)}"));
 assert.ok(component.includes('aria-expanded={!hideComponents}'));
 assert.ok(component.includes('aria-controls="sf-component-receipt"'));
 assert.ok(component.includes('id="sf-component-receipt" hidden={hideComponents}'));
 assert.ok(component.includes("hideComponents?'Tampilkan rincian':'Hide rincian'"));
 assert.ok(style.includes('.sf-receipt[hidden]'));
});

test('Each cost category can independently collapse and expand its children',()=>{
 assert.ok(component.includes('const [collapsedGroups,setCollapsedGroups]=useState({})'));
 assert.ok(component.includes('onToggle(group.id)'));
 assert.ok(component.includes("id={'sf-subitems-'+group.id} hidden={!expanded}"));
 assert.ok(component.includes('aria-expanded={expanded}'));
 assert.ok(component.includes('setCollapsedGroups(previous=>({...previous,[id]:!previous[id]}))'));
});

test('Receipt uses right-aligned group labels and consistent IDR total column',()=>{
 assert.ok(style.includes('width:100%;max-width:100%;min-width:0'));
 assert.ok(style.includes('margin-left:0;margin-right:0;box-sizing:border-box'));
 assert.ok(style.includes('justify-content:flex-end'));
 assert.ok(style.includes('text-align:right'));
 assert.ok(style.includes('font-variant-numeric:tabular-nums'));
 assert.ok(component.includes('sf-receipt-total'));
});

test('Top summary now renders ten exact parent cards rather than old mixed metric cards',()=>{
 assert.ok(component.includes('className="sf-summary sf-parent-summary"'));
 assert.ok(component.includes('parentCards.map(item=><Card key={item.id}'));
 assert.ok(!component.includes('<Card label="Pendapatan Produk Bruto"'));
 assert.ok(!component.includes('<Card label="Refund Pembeli"'));
 assert.ok(!component.includes('<Card label="Biaya Shopee & PPh"'));
 assert.ok(style.includes('grid-template-columns:repeat(5,minmax(0,1fr))'));
 assert.ok(style.includes('.sf-parent-summary .sf-card.sf-net'));
});
