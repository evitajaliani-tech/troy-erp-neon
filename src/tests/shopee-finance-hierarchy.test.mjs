import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeShopeeXtra, buildShopeeFinanceHierarchy, buildShopeeFinanceParentCards } from '../lib/shopee-finance-hierarchy.mjs';

const get = (groups, id) => {
  const group=groups.find(g=>g.id===id);
  assert.ok(group, 'Missing group: '+id);
  return group;
};

test('January old file format moves Gratis Ongkir XTRA from Other Fees to its own group',()=>{
  const source={
    productGross:98900,
    platformFee:-12753, platformAdmin:-9741,platformProcessing:-1250,platformPayment:-1762,
    serviceFee:-4406,servicePromoXtra:-4406,
    otherFee:-5415,insurance:-520,serviceShippingXtra:-4895,
    shippingXtraResolved:0,incomeTax:-490
  };
  const normalized=normalizeShopeeXtra(source);
  assert.equal(normalized.xtraTotal,-4895);
  assert.equal(normalized.otherTotal,-520);
  assert.equal(normalized.xtraChildren.length,0,'Do not invent F/G/H children for old data');
  assert.equal(normalized.xtraTotal+normalized.otherTotal,source.otherFee+source.shippingXtraResolved);
  const groups=buildShopeeFinanceHierarchy(source);
  assert.equal(get(groups,'shipping_xtra').amount,-4895);
  assert.equal(get(groups,'shipping_xtra').children.length,0);
  assert.equal(get(groups,'other').amount,-4926); // Promo XTRA -4406 plus insurance -520
  assert.equal(get(groups,'other').children.find(x=>x.label==='Premi (Biaya Program Hemat Biaya Kirim)')?.amount,-520);
  const biayaLayanan=get(groups,'other').children.find(x=>x.label==='Biaya Layanan');
  assert.equal(biayaLayanan?.children.find(x=>x.label==='Biaya Layanan Promo XTRA')?.amount,-4406);
  assert.equal(get(groups,'tax').children.find(x=>x.label==='PPh 22')?.amount,-490);
});

test('New Shopee format displays XTRA category F as a direct child',()=>{
  const source={otherFee:-350,insurance:-350,shippingXtraResolved:-4895,shippingXtraRegularF:-4895};
  const groups=buildShopeeFinanceHierarchy(source);
  const xtra=get(groups,'shipping_xtra');
  assert.equal(xtra.amount,-4895);
  assert.equal(xtra.children.length,1);
  assert.match(xtra.children[0].label,/Kategori F/);
  assert.equal(xtra.children[0].amount,-4895);
});

test('Mixed old and new months do not show duplicate XTRA deductions',()=>{
  const source={
    otherFee:-5245,insurance:-350,serviceShippingXtra:-4895,
    shippingXtraResolved:-2500,shippingXtraServiceF:-2500
  };
  const xtra=normalizeShopeeXtra(source);
  assert.equal(xtra.xtraTotal,-7395);
  assert.equal(xtra.otherTotal,-350);
  assert.equal(xtra.xtraChildren.reduce((sum,c)=>sum+c.amount,0),xtra.xtraTotal);
  assert.equal(xtra.xtraChildren.find(c=>c.label.includes('tanpa rincian kategori'))?.amount,-4895);
  assert.equal(xtra.xtraTotal+xtra.otherTotal,source.otherFee+source.shippingXtraResolved);
});

test('All parent amounts reconcile with their immediate child lines',()=>{
  const c={
    productGross:98900,shippingBuyer:0,shippingCourier:-3500,shippingShopeeSubsidy:3500,
    voucherSeller:-1000,platformFee:-12753,platformAdmin:-9741,
    platformPayment:-1762,platformProcessing:-1250,
    otherFee:-5415,insurance:-520,serviceShippingXtra:-4895,
    serviceFee:-4406,servicePromoXtra:-4406,
    incomeTax:-490,promotionFee:-650,promoAMS:-650,
    buyerRefund:0,shippingXtraResolved:0
  };
  const groups=buildShopeeFinanceHierarchy(c);
  for (const group of groups) {
    if(group.children.length===0){
      // Old Shopee files show the XTRA total without an invented F/G/H child.
      assert.equal(group.id,'shipping_xtra');
      continue;
    }
    assert.equal(
      group.children.reduce((sum,x)=>sum+x.amount,0),
      group.amount,
      'Child total differs from group '+group.label
    );
  }
});

test('Ten Shopee summary tiles match the parent hierarchy in the requested exact order',()=>{
  const source={
    productGross:1000,shippingBuyer:0,shippingCourier:-50,shippingShopeeSubsidy:50,
    voucherSeller:-20,platformFee:-100,platformAdmin:-100,
    shippingXtraResolved:-40,serviceFee:-10,servicePromoXtra:-10,
    otherFee:-5,insurance:-5,promotionFee:-5,promoAMS:-5,
    incomeTax:-2,buyerRefund:-30
  };
  const groups=buildShopeeFinanceHierarchy(source,{net:15,positive:15});
  const net=groups.reduce((sum,g)=>sum+g.amount,0);
  const tiles=buildShopeeFinanceParentCards(groups,net);
  assert.deepEqual(tiles.map(x=>x.label),[
    'Subtotal Pesanan','Subtotal Ongkos Kirim','Voucher & Subsidi',
    'Biaya Platform','Biaya Gratis Ongkir XTRA','Biaya Lainnya',
    'Biaya Promosi Shopee','Pajak','Refund & Pengembalian','Total Penghasilan'
  ]);
  assert.equal(tiles.length,10);
  assert.equal(tiles.find(x=>x.id==='shipping_xtra').amount,-40);
  assert.equal(tiles.find(x=>x.id==='other').amount,-15);
  assert.equal(tiles.find(x=>x.id==='refund').amount,-30);
  assert.equal(tiles.at(-1).amount,net);
  assert.ok(!tiles.some(x=>x.id==='adjustments'),'Adjustment remains in validated net and detailed receipt, but is not an extra tile');
  assert.equal(tiles.filter(x=>x.id==='total').length,1,'Net is shown only once');
});
