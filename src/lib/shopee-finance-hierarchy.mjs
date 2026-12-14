// Finance presentation mapping for Shopee Indonesia.
// This does not change source rows or settlement amounts. Values are signed IDR.
// Original imports define otherFee = insurance + fbsFee + serviceShippingXtra.
// Legacy Gratis Ongkir XTRA must be moved out of 'Biaya Lainnya' for display,
// while remaining exactly once in the net-settlement bridge.
const amount = (source, key) => Number(source?.[key] || 0);
const total = (...values) => values.reduce((sum, v) => sum + Number(v || 0), 0);
const meaningful = value => Math.abs(value) >= 0.005;
const row = (label, value, children = []) => ({label, amount: Number(value || 0), children});

export function normalizeShopeeXtra(c = {}) {
  const legacy = amount(c, 'serviceShippingXtra'); // included within otherFee
  const standalone = amount(c, 'shippingXtraResolved');
  const xtraTotal = total(legacy, standalone);
  const otherTotal = total(amount(c, 'otherFee'), -legacy);

  const named = [
    row('Biaya Gratis Ongkir XTRA - Ukuran Biasa (Kategori F)',amount(c,'shippingXtraRegularF')),
    row('Biaya Gratis Ongkir XTRA - Ukuran Biasa (Kategori G)',amount(c,'shippingXtraRegularG')),
    row('Biaya Gratis Ongkir XTRA - Ukuran Biasa (Kategori H)',amount(c,'shippingXtraRegularH')),
    row('Biaya Layanan Gratis Ongkir XTRA (Kategori F)',amount(c,'shippingXtraServiceF')),
    row('Biaya Layanan Gratis Ongkir XTRA (Kategori G)',amount(c,'shippingXtraServiceG')),
    row('Biaya Layanan Gratis Ongkir XTRA (Kategori H)',amount(c,'shippingXtraServiceH'))
  ].filter(item => meaningful(item.amount));

  const categoryTotal = named.reduce((sum, item) => sum + item.amount, 0);
  const withoutCategory = total(xtraTotal,-categoryTotal);

  // If the source does not specify F/G/H, show only the parent XTRA amount.
  // For mixed file formats, the remaining portion is explicitly unattributed.
  const xtraChildren = named.length ? [
    ...named,
    ...(meaningful(withoutCategory) ? [row('Biaya Gratis Ongkir XTRA (tanpa rincian kategori)',withoutCategory)] : [])
  ] : [];

  return {legacy,standalone,xtraTotal,otherTotal,withoutCategory,xtraChildren};
}

export function buildShopeeFinanceHierarchy(c = {}, adjustments = {}) {
  const xtra = normalizeShopeeXtra(c);
  const get = key => amount(c,key);
  const adjustment = Number(adjustments.net || 0);
  const positive = Number(adjustments.positive || 0);
  const negative = Number(adjustments.negative || 0);
  const make = (id,label,value,category,children,note='') => ({
    id,label,amount:value,category,children,note
  });
  const shipping = total(get('shippingBuyer'),get('shippingCourier'),get('shippingShopeeSubsidy'),get('shippingCourierDiscount'));
  const voucher = total(get('voucherSeller'),get('coinSeller'),get('shopeeProductDiscount'));
  const otherItemized = total(get('insurance'),get('fbsFee'));
  const otherUnspecified = total(xtra.otherTotal,-otherItemized);
  const serviceUnspecified = total(get('serviceFee'),-get('servicePromoXtra'),-get('platformTransaction'));
  const promotionUnspecified = total(get('promotionFee'),-get('promoAMS'),-get('promoCampaign'),-get('promoAutomaticBalance'));
  const taxUnspecified = total(get('incomeTax'),-get('incomeTax')); // only PPh22 is mapped
  const refund = total(get('buyerRefund'),get('returnShipping'),get('returnShippingRefund'),get('returnToSellerFee'));

  const groups=[
    make('product','Subtotal Pesanan',get('productGross'),'orders',[
      row('Harga Produk',get('productGross'))
    ]),
    make('shipping','Subtotal Ongkos Kirim',shipping,'orders',[
      row('Ongkos Dibayar Pembeli',get('shippingBuyer')),
      row('Ongkos Kirim yang Dibayarkan ke Jasa Kirim',get('shippingCourier')),
      row('Potongan Ongkos Kirim dari Shopee',get('shippingShopeeSubsidy')),
      row('Diskon Ongkos Kirim Kurir',get('shippingCourierDiscount'))
    ]),
    make('voucher','Voucher & Subsidi',voucher,'orders',[
      row('Voucher Toko yang Ditanggung Penjual',get('voucherSeller')),
      row('Koin yang Ditanggung Penjual',get('coinSeller')),
      row('Diskon Produk dari Shopee',get('shopeeProductDiscount'))
    ]),
    make('platform','Biaya Platform',get('platformFee'),'platform',[
      row('Biaya Administrasi (termasuk PPN sesuai tarif)',get('platformAdmin')),
      row('Biaya Proses Pesanan',get('platformProcessing')),
      row('Biaya Pembayaran',get('platformPayment')),
      ...(get('platformExtra') ? [row('Biaya Platform Lainnya',get('platformExtra'))] : [])
    ]),
    make('shipping_xtra','Biaya Gratis Ongkir XTRA',xtra.xtraTotal,'shipping_xtra',xtra.xtraChildren,
      xtra.xtraChildren.length===0 && meaningful(xtra.xtraTotal)
      ? 'Rincian kategori F/G/H belum tersedia atau masih menunggu mapping dari sumber asli.'
      : 'Ditampilkan tersendiri, termasuk nominal dari format file lama.'
    ),
    make('other','Biaya Lainnya',total(xtra.otherTotal,get('serviceFee')),'other',[
      row('Biaya Layanan',get('serviceFee'),[
        row('Biaya Transaksi',get('platformTransaction')),
        row('Biaya Layanan Promo XTRA',get('servicePromoXtra')),
        ...(meaningful(serviceUnspecified) ? [row('Biaya Layanan Lainnya',serviceUnspecified)] : [])
      ]),
      row('Premi (Biaya Program Hemat Biaya Kirim)',get('insurance')),
      row('FBS Fee',get('fbsFee')),
      ...(meaningful(otherUnspecified) ? [row('Biaya Lainnya (belum dirinci)',otherUnspecified)] : [])
    ],'Promo XTRA di bawah Biaya Layanan; XTRA ongkir dari format lama dipisah agar tidak terhitung ganda.'),
    make('promotion','Biaya Promosi Shopee',get('promotionFee'),'promotion',[
      row('Biaya Komisi AMS',get('promoAMS')),
      row('Biaya Kampanye',get('promoCampaign')),
      row('Biaya Isi Saldo Otomatis',get('promoAutomaticBalance')),
      ...(meaningful(promotionUnspecified) ? [row('Biaya Promosi Lainnya',promotionUnspecified)] : [])
    ]),
    make('tax','Pajak',get('incomeTax'),'tax',[
      row('PPh 22',get('incomeTax')),
      ...(meaningful(taxUnspecified) ? [row('Pajak Lainnya',taxUnspecified)] : [])
    ]),
    make('refund','Refund & Pengembalian',refund,'refund',[
      row('Pengembalian Dana ke Pembeli',get('buyerRefund')),
      row('Biaya Pengiriman Retur',get('returnShipping')),
      row('Refund Biaya Pengiriman Retur',get('returnShippingRefund')),
      row('Biaya Pengiriman Kembali ke Penjual',get('returnToSellerFee'))
    ])
  ];
  if (meaningful(adjustment)) {
    groups.push(make('adjustments','Penyesuaian',adjustment,'adjustments',[
      ...(meaningful(positive) ? [row('Penyesuaian Positif',positive)] : []),
      ...(meaningful(negative) ? [row('Penyesuaian Negatif',negative)] : []),
      ...(!meaningful(positive) && !meaningful(negative) ? [row('Penyesuaian Terverifikasi',adjustment)] : [])
    ]));
  }
  return groups;
}

/**
 * Ten summary tiles for Rincian Pencairan & Potongan Shopee ID.
 * Parent category amounts come from the same hierarchy as the detailed
 * receipt; the final net amount is the actual validated settlement, not
 * the sum of overlapping subcomponents.
 */
export function buildShopeeFinanceParentCards(groups = [], releasedNet = 0) {
  const requestedParents = [
    ['product','Subtotal Pesanan'],
    ['shipping','Subtotal Ongkos Kirim'],
    ['voucher','Voucher & Subsidi'],
    ['platform','Biaya Platform'],
    ['shipping_xtra','Biaya Gratis Ongkir XTRA'],
    ['other','Biaya Lainnya'],
    ['promotion','Biaya Promosi Shopee'],
    ['tax','Pajak'],
    ['refund','Refund & Pengembalian']
  ];
  const amountsById = new Map(groups.map(group=>[group.id,Number(group.amount || 0)]));
  return [
    ...requestedParents.map(([id,label])=>({id,label,amount:amountsById.get(id)||0})),
    {id:'total',label:'Total Penghasilan',amount:Number(releasedNet || 0)}
  ];
}
