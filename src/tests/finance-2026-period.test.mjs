import test from 'node:test';
import {orderYears,initialMonth,validOrderMonth} from '../lib/finance-order-month.mjs';
import {incomePeriod} from '../lib/tt-tp-income-period.mjs';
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
  assert.match(marketplaceApi,/incomePeriod\(year,month\)/);
  assert.match(marketplaceApi,/if\(!period\)return/);
  assert.equal(incomePeriod(2025,12),null);
});

test('2025 adjustments are excluded from current unmatched alerts and results',()=>{
  assert.ok(shopeeApi.includes("d.order_no !~ '^25(0[1-9]|1[0-2])[0-3][0-9]'"));
  assert.ok(shopeeApi.includes("order_no !~ '^25(0[1-9]|1[0-2])[0-3][0-9]'"));
  assert.match(shopeeApi,/\? 'WHERE ' \+ FILTERS\.unmatched/);
  assert.ok(!shopeeApi.includes('DELETE FROM erp.shopee_id_income_import_rows'));
});

test('Finance and order details both offer the next year, starting at January 2026',()=>{
  const detail=readFileSync(new URL('../components/finance-month-controls.jsx',import.meta.url),'utf8');
  for(const ui of [marketplaceUi,detail])assert.match(ui,/orderYears\(currentYear,year\)/);
  assert.deepEqual(orderYears(2026),[2027,2026]);
  assert.deepEqual(orderYears(2027),[2028,2027,2026]);
  assert.deepEqual(orderYears('2026','2029'),[2029,2028,2027,2026]);
  assert.equal(orderYears(2100)[0],2100);
  assert.equal(initialMonth(new Date('2026-12-31T16:59:59Z')),'2026-12');
  assert.equal(initialMonth(new Date('2026-12-31T17:00:00Z')),'2027-01');
});

test('Seller Center reports and order details accept the same reporting months',()=>{
  for(const year of [2025,2026,2027,2028,2100,2101]){
    for(const month of [0,1,2,10,12,13]){
      const iso=year+'-'+String(month).padStart(2,'0');
      assert.equal(Boolean(incomePeriod(year,month)),validOrderMonth(iso));
    }
  }
  assert.equal(incomePeriod(2026,2.5),null);
  assert.equal(incomePeriod(NaN,1),null);
  assert.deepEqual(incomePeriod(2026,12),{start:'2026-12-01',end:'2027-01-01'});
  assert.deepEqual(incomePeriod(2027,1),{start:'2027-01-01',end:'2027-02-01'});
  assert.deepEqual(incomePeriod(2028,2),{start:'2028-02-01',end:'2028-03-01'});
});

test('All six Seller Center reports use the shared decision for original order dates',()=>{
  for(const route of ['income-overview','income-entries','order-breakdown','completed-breakdown','income-month','income-order']){
    const code=readFileSync(new URL('../app/api/finance/tt-tp-'+route+'/route.js',import.meta.url),'utf8');
    assert.ok(code.includes('TT_INCOME_PERIOD_SQL'),route);
    assert.doesNotMatch(code,/ELIGIBLE_2026|EXCLUDE_AFTER_2026|v_tt_tp_income_order_period_classification/);
    assert.match(code,/original_order_date/);
    if(route!=='income-order')assert.match(code,/v\.is_eligible/);
  }
});

test('unmatched review remains available if real 2026 cases occur',()=>{
  assert.match(shopeeUi,/key!=='unmatched'\|\|counts\.unmatchedAdjustmentsAllMonths>0/);
  assert.ok(shopeeUi.includes('Hanya penyesuaian 2026 dan setelahnya yang ditinjau'));
});
