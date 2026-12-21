import {test} from 'node:test';
import assert from 'node:assert/strict';
import {salesSummary,salesOrder,salesOrderItem} from '../lib/sales-order-redaction.mjs';

test('sales responses exclude settlement amounts and unrelated source fields',()=>{
 assert.deepEqual(salesSummary({category:'cancelled',units:2,net:90,fees:10}),{category:'cancelled',units:2});
 assert.deepEqual(salesOrder({order_no:'MY-123',initial_total:80,net:55,converted_idr:200}),{order_no:'MY-123',initial_total:80});
 assert.deepEqual(salesOrderItem({quantity:1,raw_details:{'Product Name':'T-shirt','Original Price':90,'Bank Account':'secret','Income':60}}),{quantity:1,raw_details:{'Product Name':'T-shirt','Original Price':90}});
});
