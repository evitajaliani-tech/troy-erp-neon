import test from 'node:test';
import assert from 'node:assert/strict';
import {recoverTTIncomeWorksheetRange} from './tt-tp-income-sheet-range.mjs';
test('corrects misleading A1:X19 extent from the January 2026 Income export',()=>{
 const sheet={'!ref':'A1:X19',A1:{v:'ID Pesanan/Penyesuaian'},X1:{v:'Total Biaya'},
   BY1:{v:'Sumber pesanan'},A3687:{v:'582355533458474676'},BY3687:{v:'Tokopedia'}};
 const info=recoverTTIncomeWorksheetRange(sheet);
 assert.equal(info.before,'A1:X19');
 assert.equal(info.after,'A1:BY3687');
 assert.equal(info.changed,true);
 assert.equal(sheet['!ref'],'A1:BY3687');
});
test('correct source range is preserved on repeated reads',()=>{
 const sheet={'!ref':'A1:CA4188',A1:{v:'ID'},CA4188:{v:'TikTok Shop'}};
 assert.equal(recoverTTIncomeWorksheetRange(sheet).changed,false);
 assert.equal(recoverTTIncomeWorksheetRange(sheet).changed,false);
});
test('supporting Laporan sheet is not modified unnecessarily',()=>{
 const sheet={'!ref':'A1:F32',B2:{v:'Periode'},F32:{v:100}};
 assert.equal(recoverTTIncomeWorksheetRange(sheet).changed,false);
});
test('column names beyond Z and extreme outlier handling',()=>{
 assert.equal(recoverTTIncomeWorksheetRange({'!ref':'A1:X19',A1:{v:1},CA25:{v:2}}).after,'A1:CA25');
 assert.throws(()=>recoverTTIncomeWorksheetRange({'!ref':'A1:X19',XFD1048576:{v:1}}),/200.000/);
});
