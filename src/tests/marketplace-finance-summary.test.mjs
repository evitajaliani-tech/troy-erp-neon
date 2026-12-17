import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildShopeeMarketplaceFinance,buildTTMarketplaceFinance,groupFinanceByCurrency,hasIncome} from '../lib/marketplace-finance-summary.mjs';
import {makeComponents,shopeeFeeTotal} from '../lib/shopee-finance-summary-source.mjs';

test('Shopee use the same Income and adjustment logic as channel detail, including legacy shipping XTRA only once',()=>{
 const source={paidOrders:'3',netOrders:'100.25',productGross:150,buyerRefund:-10,platformFee:-20,serviceFee:-3,serviceShippingXtra:-4,shippingXtraResolved:-2,otherFee:-5,promotionFee:-3,incomeTax:-1};
 const c=makeComponents(source);
 assert.equal(shopeeFeeTotal(c),-34);
 const data=buildShopeeMarketplaceFinance(source,{jumlah_penyesuaian:'2',penyesuaian_neto:'-4.25'},10,c,shopeeFeeTotal(c));
 assert.equal(data.net,96);assert.equal(data.gross,150);assert.equal(data.refunds,-10);assert.equal(data.settlementEntries,5);
});
test('ALL: combine three IDR sources once, separate MYR and SGD, do not re-subtract TT refunds',()=>{
 const sh={code:'SHOPEE_ID',currency:'IDR',orders:10,settlementEntries:5,gross:150,refunds:-10,fees:-34,adjustment:-4.25,net:96};
 const tt={...buildTTMarketplaceFinance({settlement_entries:'3',settled_orders:'2',gross:'70.20',fees:'-15.20',refunds:'-12',adjustment:'0',net:'55'},'TIKTOK_ID',4),currency:'IDR'};
 const tp={...buildTTMarketplaceFinance({settlement_entries:'2',settled_orders:'1',gross:'30',fees:'-8',refunds:'-3',adjustment:'1',net:'23'},'TOKOPEDIA',2),currency:'IDR'};
 const my={currency:'MYR',orders:2,settlementEntries:1,gross:'25.10',refunds:0,fees:'-5.10',adjustment:null,net:'20'};
 const sg={currency:'SGD',orders:1,settlementEntries:0,gross:null,net:null};
 const [idr,ringgit,singapore]=groupFinanceByCurrency([sh,tt,tp,my,sg]);
 assert.equal(idr.currency,'IDR');assert.equal(idr.net,174);assert.equal(idr.orders,16);assert.equal(idr.settlementEntries,10);assert.equal(idr.gross,250.2);assert.equal(idr.refunds,-25);assert.equal(idr.availableChannels,3);
 assert.equal(ringgit.net,20);assert.equal(ringgit.adjustment,null);assert.equal(singapore.net,null);
});
test('no Income is unknown; a recorded zero net is a valid zero',()=>{
 const missing={...buildTTMarketplaceFinance(undefined,'TIKTOK_ID',5),currency:'IDR'};
 const recorded={...buildTTMarketplaceFinance({settlement_entries:1,net:0,gross:0,fees:0,refunds:0,adjustment:0},'TOKOPEDIA',2),currency:'IDR'};
 assert.equal(hasIncome(missing),false);assert.equal(groupFinanceByCurrency([missing])[0].net,null);
 assert.equal(hasIncome(recorded),true);const group=groupFinanceByCurrency([missing,recorded])[0];assert.equal(group.net,0);assert.equal(group.availableChannels,1);assert.equal(group.channelCount,2);
});
