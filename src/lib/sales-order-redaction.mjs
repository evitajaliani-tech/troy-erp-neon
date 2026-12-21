const pick=(row,keys)=>Object.fromEntries(keys.filter(key=>Object.hasOwn(row||{},key)).map(key=>[key,row[key]]));
const summaryKeys=['category','orders','item_rows','units','returned_units','return_full_units','return_partial_units','return_full_orders','return_partial_orders','entries'];
const orderKeys=['order_no','source_status','source_substatus','cancellation_reason','created_at','last_released_at','item_rows','units','returned_units','initial_total','discounted_total','category'];
const itemKeys=['source_row_no','quantity','returned_quantity','return_status'];
const rawKeys=['SKU Reference No.','Parent SKU Reference No.','Product Name','Variation Name','Original Price','Deal Price','Product Subtotal','Discount Voucher Amount Sponsored by Seller','Discount Voucher Amount Sponsored by Shopee','Total Amount'];
export const salesSummary=row=>pick(row,summaryKeys);
export const salesOrder=row=>pick(row,orderKeys);
export const salesOrderItem=row=>({...pick(row,itemKeys),raw_details:pick(row?.raw_details,rawKeys)});
