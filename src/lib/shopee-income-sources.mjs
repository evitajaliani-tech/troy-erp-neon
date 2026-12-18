// Shopee can split one source across several numbered tabs.
const sheetTypes = [
 ['ORDER', /^Penghasilan(?:\s*[-–]\s*\d+)?$/i],
 ['ADJUSTMENT', /^Adjustment(?:\s*[-–]\s*\d+)?$/i],
 ['SHIPPING_DISCREPANCY', /^Shipping Fee Discrepancy(?:\s*[-–]\s*\d+)?$/i]
];

export function incomeSheetType(name) {
 if (typeof name !== 'string') return null;
 return sheetTypes.find(([, pattern]) => pattern.test(name.trim()))?.[0] ?? null;
}

export function isIncomeDate(value) {
 if(typeof value!=='string' || !/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 const time=Date.parse(value);
 return Number.isFinite(time) && new Date(time).toISOString().slice(0,10)===value;
}
