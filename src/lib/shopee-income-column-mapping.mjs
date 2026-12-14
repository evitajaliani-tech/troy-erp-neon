/**
 * Shopee ID Income column mapping V2.
 * Headers, not column positions, are the source of truth. Keep the complete
 * financial component name so future Shopee fees cannot disappear silently.
 * No marketplace fee is inferred from percentages.
 */
export const SHOPEE_INCOME_MAPPING_VERSION = 'SHOPEE_ID_INCOME_V2_20261214';

export const normalizeShopeeHeader = input =>
  String(input == null ? '' : input).normalize('NFKC')
    .toLowerCase().replace(/[–—−]/g, '-')
    .replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();

const rules = {
  productGross: [/^harga produk$/, /^harga asli produk$/],
  buyerRefund: [/^jumlah pengembalian dana ke pembeli$/, /^refund ke pembeli$/],
  shippingBuyer: [/^ongkir dibayar pembeli$/, /^ongkos kirim dibayar pembeli$/],
  shippingCourier: [/^ongkos kirim yang dibayarkan ke jasa kirim$/, /^ongkir yang diteruskan oleh shopee ke jasa kirim$/],
  shippingCourierDiscount: [/^potongan ongkos kirim dari jasa kirim$/, /^diskon ongkir ditanggung jasa kirim$/],
  shippingShopeeSubsidy: [/^gratis ongkir dari shopee$/, /^subsidi ongkos kirim dari shopee$/],
  returnShipping: [/^ongkos kirim pengembalian barang$/],
  returnToSellerFee: [/^return to seller fee$/, /^biaya kirim kembali ke penjual$/],
  returnShippingRefund: [/^pengembalian biaya kirim$/],
  voucherSeller: [/^voucher disponsor oleh penjual$/, /^voucher toko yang ditanggung penjual/],
  coinSeller: [/^cashback koin disponsori penjual$/, /^koin ditanggung penjual$/],
  shopeeProductDiscount: [/^diskon produk dari shopee$/],
  platformAdmin: [/^biaya administrasi(?:\s*\(.*\))?$/, /^biaya admin(?:istrasi)? platform$/],
  platformProcessing: [/^biaya proses pesanan$/],
  platformPayment: [/^biaya pembayaran$/],
  platformTransaction: [/^biaya transaksi$/],
  servicePromoXtra: [/^biaya layanan promo xtra$/],
  promoCampaign: [/^biaya kampanye$/],
  promoAMS: [/^biaya komisi ams$/],
  promoAutomaticBalance: [/^biaya isi saldo otomatis/],
  insurance: [/^premi$/, /^biaya premi$/],
  fbsFee: [/^fbs fee$/],
  serviceShippingXtra: [/^biaya layanan gratis ongkir xtra$/],
  shippingXtraServiceF: [/^biaya layanan gratis ongkir xtra \(kategori f\)$/],
  shippingXtraServiceG: [/^biaya layanan gratis ongkir xtra \(kategori g\)$/],
  shippingXtraServiceH: [/^biaya layanan gratis ongkir xtra \(kategori h\)$/],
  shippingXtraRegularF: [/^biaya gratis ongkir xtra - ukuran biasa \(kategori f\)$/],
  shippingXtraRegularG: [/^biaya gratis ongkir xtra - ukuran biasa \(kategori g\)$/],
  shippingXtraRegularH: [/^biaya gratis ongkir xtra - ukuran biasa \(kategori h\)$/],
  incomeTax: [/^pph\s*22$/, /^pajak penghasilan \(pph 22\)$/],
  compensation: [/^kompensasi$/]
};

const groupRules = [
  ['platform', /^biaya platform$/],
  ['shipping_xtra', /^biaya gratis ongkir xtra$/],
  ['service', /^biaya layanan$/],
  ['promotion', /^biaya promosi$/],
  ['other', /^biaya lainnya$/],
  ['tax', /^pajak$/],
  ['shipping', /^subtotal ongkos kirim$/],
  ['voucher', /^voucher (dan|&) (subsidi|potongan harga)$/],
  ['product', /^subtotal pesanan$/],
  ['refund', /^refund(?: dan pengembalian)?$/]
];

const groupExtras = {
  platform: 'platformExtra',
  shipping_xtra: 'shippingXtraExtra',
  service: 'serviceExtra',
  promotion: 'promotionExtra',
  other: 'otherExtra',
  tax: 'taxExtra',
  shipping: 'shippingExtra',
  voucher: 'voucherExtra',
  product: 'productExtra',
  refund: 'refundExtra'
};

const inferFinancialGroup = heading => {
  if (/^biaya (administrasi|admin|pembayaran|proses pesanan)/.test(heading)) return 'platform';
  if (/ongkir xtra/.test(heading)) return 'shipping_xtra';
  if (/biaya (transaksi|layanan)/.test(heading)) return 'service';
  if (/biaya (komisi ams|kampanye|iklan|promosi)/.test(heading)) return 'promotion';
  if (/^(premi|fbs fee|biaya lainnya)/.test(heading)) return 'other';
  if (/^(pph|pajak )/.test(heading)) return 'tax';
  return null;
};

const populated = cell => cell != null && String(cell).trim() !== '' && String(cell).trim() !== '-';
export const shopeeIncomeNumber = value => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value !== 'string') return 0;
  let text = value.trim().replace(/^rp\s*/i, '').replace(/\s/g, '');
  if (!text || text === '-') return 0;
  const negative = /^\(.*\)$/.test(text) || text.startsWith('-');
  text = text.replace(/^\(/, '').replace(/\)$/, '').replace(/^-/, '');
  if (text.includes('.') && text.includes(',')) text = text.replace(/\./g, '').replace(',', '.');
  else if (text.includes(',')) {
    const parts = text.split(',');
    text = parts.length === 2 && parts[1].length <= 2 ? text.replace(',', '.') : text.replace(/,/g, '');
  } else if (/^\d{1,3}(?:\.\d{3})+$/.test(text)) text = text.replace(/\./g, '');
  const number = Number(text);
  return Number.isFinite(number) ? (negative ? -number : number) : 0;
};

function findIndex(headers, expressions) {
  return headers.findIndex(header => expressions.some(expr => expr.test(header)));
}

function groupName(label) {
  return groupRules.find(([,pattern]) => pattern.test(label))?.[0] || 'unclassified';
}

/**
 * leafHeaders is the actual header row (e.g. line 3);
 * groupHeaders is the subtotal row immediately above it (e.g. line 2).
 * markerHeaders includes major sections ("Buyer Info") to mark the end of
 * financial transaction columns.
 */
export function buildShopeeColumnMapping(leafHeaders, groupHeaders = [], markerHeaders = [], customMappings = {}) {
  if (!Array.isArray(leafHeaders)) throw Error('Header Income harus berupa array.');
  const normalized = leafHeaders.map(normalizeShopeeHeader);
  const locations = {};
  const duplicates = [];
  for (const [field, patterns] of Object.entries(rules)) {
    const matches = [];
    normalized.forEach((heading,i) => { if (patterns.some(pattern => pattern.test(heading))) matches.push(i); });
    if (matches.length > 1) duplicates.push({ field, columns: matches.map(i => i+1) });
    if (matches.length) locations[field] = matches[0];
  }
  const subtotalIndex = normalized.findIndex(v => v === 'total penghasilan');
  const buyerInfoIndex = markerHeaders.map(normalizeShopeeHeader)
    .findIndex(v => /^buyer info$|^informasi pembeli$/.test(v));
  const buyerLeafIndex = normalized.findIndex(h => /^username \(pembeli\)$|^informasi pembeli$|^buyer username$/.test(h));
  // Never silently skip extra fee columns when Shopee adds columns before buyer information.
  const financialEnd = buyerInfoIndex > subtotalIndex ? buyerInfoIndex :
    buyerLeafIndex > subtotalIndex ? buyerLeafIndex : normalized.length;
  // Only the indispensable gross field is mandatory: new fee types must be
  // captured through their header group rather than rejected as missing old keys.
  const required = ['productGross'];
  const missingRequired = required.filter(key => locations[key] == null);
  const covered = new Set(Object.values(locations));
  const sections = groupHeaders.map(normalizeShopeeHeader);
  const extras = [];
  let currentGroup = 'unclassified';
  for (let index = subtotalIndex + 1; index < financialEnd; index++) {
    const categoryLabel = sections[index] || '';
    if (categoryLabel) currentGroup = groupName(categoryLabel);
    const header = normalized[index];
    if (!header || covered.has(index)) continue;
    const customized = customMappings[header];
    const category = customized && Object.hasOwn(groupExtras,customized) ? customized :
      inferFinancialGroup(header) || currentGroup;
    const valueKey = groupExtras[category] || null;
    extras.push({
      column: index,
      header: String(leafHeaders[index]).trim(),
      group: category,
      valueKey,
      status: valueKey ? (customized ? 'MANUAL_MAPPING' : 'AUTO_GROUPED') : 'NEEDS_MAPPING'
    });
  }
  const otherCandidates = Object.keys(rules).filter(key => key === 'compensation');
  return {
    version: SHOPEE_INCOME_MAPPING_VERSION,
    locations,
    duplicates,
    missingRequired,
    extras,
    headerSnapshot: leafHeaders.map(x=>String(x ?? '')),
    majorHeaderSnapshot: groupHeaders.map(x=>String(x ?? '')),
    groupCount: groupHeaders.filter(populated).length,
    otherCandidates
  };
}

const valueAt = (row, index) => index == null || index < 0 ? 0 : shopeeIncomeNumber(row[index]);

export function extractShopeeIncomeFields(row, mapping) {
  const result = {};
  for (const key of Object.keys(rules)) result[key] = valueAt(row, mapping.locations[key]);
  const extras = [];
  for (const column of mapping.extras) {
    const amount = valueAt(row,column.column);
    if (!amount) continue;
    if (column.valueKey) result[column.valueKey] = (result[column.valueKey] || 0) + amount;
    extras.push({header:column.header,group:column.group,amount,status:column.status,column:column.column+1});
  }
  result.platformFee = result.platformAdmin + result.platformProcessing +
    result.platformPayment + (result.platformExtra || 0);
  // Shopee places Biaya Transaksi in the Biaya Layanan group (not platform).
  result.serviceFee = result.servicePromoXtra + result.platformTransaction + (result.serviceExtra || 0);
  result.promotionFee = result.promoCampaign + result.promoAMS +
    result.promoAutomaticBalance + (result.promotionExtra || 0);
  result.otherFee = result.insurance + result.fbsFee +
    result.serviceShippingXtra + (result.otherExtra || 0);
  result.shippingXtraFee = result.shippingXtraServiceF + result.shippingXtraServiceG +
    result.shippingXtraServiceH + result.shippingXtraRegularF + result.shippingXtraRegularG +
    result.shippingXtraRegularH + (result.shippingXtraExtra || 0);
  result.incomeTax += result.taxExtra || 0;
  result.productGross += result.productExtra || 0;
  result.shippingBuyer += result.shippingExtra || 0;
  result.voucherSeller += result.voucherExtra || 0;
  result.buyerRefund += result.refundExtra || 0;

  result.mappingVersion = mapping.version;
  result.extraFeeComponents = extras;
  result.unmappedFeeComponents = extras.filter(x=>x.status==='NEEDS_MAPPING');
  result.sourceFeeComponents = {};
  for (const [key,index] of Object.entries(mapping.locations)) {
    if (!/^(platform|service|shipping|promo|other|incomeTax|fbsFee|insurance|return|voucher|coin|buyerRefund|compensation)/.test(key)) continue;
    const amount=valueAt(row,index);
    if (amount) result.sourceFeeComponents[mapping.headerSnapshot[index]] = amount;
  }
  for (const x of extras) result.sourceFeeComponents[x.header] = x.amount;
  return result;
}

export function reconcileShopeeIncomeRow(fields, net) {
  const keys = [
    'productGross','buyerRefund','shippingBuyer','shippingCourier',
    'shippingCourierDiscount','shippingShopeeSubsidy','returnShipping',
    'returnToSellerFee','returnShippingRefund','voucherSeller','coinSeller',
    'shopeeProductDiscount','platformFee','shippingXtraFee','serviceFee',
    'promotionFee','otherFee','incomeTax'
  ];
  const reconstructed = keys.reduce((sum,key)=>sum+(Number(fields[key])||0),0);
  const gap = Math.round((Number(net)-reconstructed)*100)/100;
  return {reconstructed,gap,balanced:Math.abs(gap)<0.01};
}
