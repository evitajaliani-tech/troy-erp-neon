import test from 'node:test';
import assert from 'node:assert/strict';
import {combineFinanceIdr,convertedFinance} from '../lib/shopee-export-finance.mjs';
test('combined totals add actual net and only converted foreign components',()=>{
 const my={currency:'MYR',settlementEntries:251,gross:15389,net:10904,...convertedFinance({channel_code:'SHOPEE_MY',converted_idr:'45192322',gross_idr:'58111695',refunds_idr:null,fees_idr:'-12919373',rated_orders:'225',missing_component_rates:'26'})};
 const id={currency:'IDR',settlementEntries:100,gross:100000000,refunds:-100,fees:-2000000,adjustment:0,net:98000000};
 const sg={currency:'SGD',settlementEntries:0};
 const sum=combineFinanceIdr([id,my,sg]);
 assert.equal(sum.net,143192322);assert.equal(sum.gross,158111695);assert.equal(sum.refunds,-100);assert.equal(sum.missingComponentRates,26);assert.equal(sum.unavailableChannels,1);
});
test('missing FX stays null; no native currency added',()=>assert.equal(combineFinanceIdr([{currency:'MYR',settlementEntries:2,net:100,missingConversion:2}]).net,null));
test('zero actual IDR remains valid',()=>assert.equal(combineFinanceIdr([{currency:'MYR',settlementEntries:1,convertedIdr:0}]).net,0));
