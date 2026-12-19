import test from 'node:test';
import assert from 'node:assert/strict';
import {balanceChangeSummary,balanceUpsertSql} from '../lib/shopee-balance-change.mjs';
test('identical balance rows require no write',()=>assert.deepEqual(balanceChangeSummary([{action:'unchanged'},{action:'unchanged'}]),{newTransactions:0,changedTransactions:0,unchangedTransactions:2,noChanges:true}));
test('new or changed rows require confirmation',()=>assert.deepEqual(balanceChangeSummary([{action:'new'},{action:'changed'},{action:'unchanged'}]),{newTransactions:1,changedTransactions:1,unchangedTransactions:1,noChanges:false}));
test('database upsert excludes unchanged amounts',()=>assert.match(balanceUpsertSql,/WHERE b\.amount_idr IS DISTINCT FROM EXCLUDED\.amount_idr/));
