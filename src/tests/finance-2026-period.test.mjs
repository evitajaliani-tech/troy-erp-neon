import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const shopeeApi = readFileSync(new URL('../app/api/finance/shopee-id/route.js',import.meta.url),'utf8');
const marketplaceApi = readFileSync(new URL('../app/api/finance/marketplace/route.js',import.meta.url),'utf8');
const shopeeUi = readFileSync(new URL('../components/shopee-id-finance.jsx',import.meta.url),'utf8');
const marketplaceUi = readFileSync(new URL('../components/marketplace-finance.jsx',import.meta.url),'utf8');

const legacyOrderPattern = /^25(0[1-9]|1[0-2])[0-3][0-9]/;

test('2025 Shopee order numbers are treated as historical even if paid in 2026', () => {
  for(const order of ['251111FF76UX3R','251125P6J2ET5N','251207QG6TR3D2']){
    assert.equal(legacyOrderPattern.test(order),true);
  }
  for(const order of ['2603011EG43BAD','260201HPDM6JT6','271220ABCDEF00']){
    assert.equal(legacyOrderPattern.test(order),false);
  }
});

test('finance APIs reject report periods before January 2026',()=>{
  assert.match(shopeeApi,/if \(yy < 2026 \|\| yy > 2100\)/);
  assert.match(marketplaceApi,/year<2026\|\|year>2100/);
});

test('2025 adjustments are excluded from current unmatched alerts and results',()=>{
  assert.ok(shopeeApi.includes("d.order_no !~ '^25(0[1-9]|1[0-2])[0-3][0-9]'"));
  assert.ok(shopeeApi.includes("order_no !~ '^25(0[1-9]|1[0-2])[0-3][0-9]'"));
  assert.match(shopeeApi,/\? 'WHERE ' \+ FILTERS\.unmatched/);
  assert.ok(!shopeeApi.includes('DELETE FROM erp.shopee_id_income_import_rows'));
});

test('2025 is not offered in Marketplace Finance report year dropdown',()=>{
  assert.ok(marketplaceUi.includes('initial.year-2026+1'));
  assert.ok(!marketplaceUi.includes('initial.year-2025+1'));
});

test('unmatched review remains available if real 2026 cases occur',()=>{
  assert.match(shopeeUi,/key!=='unmatched'\|\|counts\.unmatchedAdjustmentsAllMonths>0/);
  assert.ok(shopeeUi.includes('Hanya penyesuaian 2026 dan setelahnya yang ditinjau'));
});
