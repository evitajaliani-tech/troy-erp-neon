'use client';
import {useEffect,useMemo,useState} from 'react';

const currency=value=>value==null?'—':new Intl.NumberFormat('en-SG',{style:'currency',currency:'SGD',currencyDisplay:'code',minimumFractionDigits:2,maximumFractionDigits:2}).format(Number(value));
const formatNum=value=>Number(value||0).toLocaleString('id-ID');
const num=value=>Number.isFinite(Number(value))?Number(value):0;
function proportionalVoucher(lines,totalVoucher){
  const valid=(Array.isArray(lines)?lines:[]).map(x=>Math.max(0,Math.round(num(x.line_subtotal)*100)));
  const total=valid.reduce((n,x)=>n+x,0),voucher=Math.max(0,Math.round(num(totalVoucher)*100));
  if(!total||!voucher||!valid.length)return valid.map(()=>0);
  const amounts=valid.map(x=>voucher*x/total),result=amounts.map(x=>Math.floor(x));
  let remaining=voucher-result.reduce((a,b)=>a+b,0);
  const ranked=amounts.map((x,i)=>({i,remainder:x-result[i]})).sort((a,b)=>b.remainder-a.remainder||a.i-b.i);
  for(let j=0;j<remaining;j++)result[ranked[j%ranked.length].i]+=1;
  return result.map(x=>x/100);
}
export default function ShopeeSgSalesOrderDetail({orderNo,year,month}){
  const [data,setData]=useState(null),[error,setError]=useState(''),[loading,setLoading]=useState(true);
  useEffect(()=>{
    let mounted=true;const controller=new AbortController();
    setLoading(true);setError('');setData(null);
    fetch('/api/finance/shopee-sg?'+new URLSearchParams({view:'orders',orderNo,year:String(year),month:String(month)}),{cache:'no-store',signal:controller.signal})
      .then(async r=>{
        const body=await r.json().catch(()=>({error:'Respons server tidak valid'}));
        if(!r.ok)throw Error(body.error||'Tidak dapat memuat detail pesanan');
        return body;
      }).then(body=>{if(mounted)setData(body)})
      .catch(e=>{if(mounted&&e.name!=='AbortError')setError(e.message||'Gagal memuat data')})
      .finally(()=>{if(mounted)setLoading(false)});
    return()=>{mounted=false;controller.abort()};
  },[orderNo,year,month]);

  const items=useMemo(()=>(data?.items||[]).map(row=>{
    const raw=row.raw_details||{};
    return {line_index:row.source_row_no,reference_sku:raw['SKU Reference No.'],parent_sku:raw['Parent SKU Reference No.'],
      product_name:raw['Product Name'],variation_raw:raw['Variation Name'],quantity:row.quantity,returned_quantity:row.returned_quantity,
      initial_unit_price:raw['Original Price'],discounted_unit_price:raw['Deal Price'],line_subtotal:raw['Product Subtotal']};
  }),[data]);
  const source=data?.items?.[0]?.raw_details||{};
  const sellerVoucher=num(source['Discount Voucher Amount Sponsored by Seller']);
  const shopeeVoucher=num(source['Discount Voucher Amount Sponsored by Shopee']);
  const voucherAllocation=useMemo(()=>proportionalVoucher(items,sellerVoucher),[items,sellerVoucher]);
  const initialSubtotal=items.reduce((acc,item)=>acc+num(item.initial_unit_price)*num(item.quantity),0);
  const discountedSubtotal=items.reduce((acc,item)=>acc+num(item.discounted_unit_price)*num(item.quantity),0);
  const subtotal=items.reduce((acc,item)=>acc+num(item.line_subtotal),0);
  const totalQty=items.reduce((acc,item)=>acc+num(item.quantity),0);
  const totalReturned=items.reduce((acc,item)=>acc+num(item.returned_quantity),0);
  const netProducts=subtotal-sellerVoucher;
  const totalPayment=source['Total Amount'];
  if(loading)return <div className="sh-detail-loading">Memuat detail produk...</div>;
  if(error)return <div className="sh-alert error" role="alert">{error}</div>;
  if(!items.length)return <div className="sh-detail-loading">Master produk pesanan ini belum tersedia.</div>;
  const hasVoucher=sellerVoucher>0;
  const cancellationReason=typeof data?.order?.cancellation_reason==='string'?data.order.cancellation_reason.trim():'';
  const orderStatus=data?.order?.source_status||'—';
  const isCancelled=/batal|cancel/i.test(orderStatus);
  return <div className="sh-detail-content sh-voucher-detail">
    <div className="sh-detail-title">
      <div><strong>Detail Produk dalam Pesanan</strong><small>{items.length} baris produk · {formatNum(totalQty)} unit · Harga per unit sebelum dan sesudah diskon · SGD</small></div>
      {hasVoucher?<span className="sh-voucher-applied">Voucher Penjual Aktif</span>:null}
    </div>
    <div className="sh-table-scroll sh-voucher-scroll">
      <table className="sh-detail-table sh-voucher-table">
        <thead><tr>
          <th>No.</th><th>SKU Referensi</th><th>Nama Produk</th>
          <th className="sh-center">Variasi</th><th className="sh-center">Qty</th>
          <th className="sh-center">Retur</th>
          <th className="sh-number">Harga Awal</th>
          <th className="sh-number">Harga Setelah Diskon</th>
          <th className="sh-number">Subtotal Produk</th>
          {hasVoucher&&<><th className="sh-number">Subtotal Setelah Voucher*</th><th className="sh-number">Harga Efektif / Unit*</th></>}
        </tr></thead>
        <tbody>
          {items.map((item,i)=>{
            const allocation=voucherAllocation[i]||0;
            const lineNet=num(item.line_subtotal)-allocation;
            const effectivePrice=num(item.quantity)>0?lineNet/num(item.quantity):null;
            return <tr key={String(item.line_index)+'-'+i}>
              <td>{i+1}</td>
              <td className="sh-sku">{item.reference_sku||item.parent_sku||'—'}</td>
              <td className="sh-product-name">{item.product_name||'—'}</td>
              <td className="sh-center sh-variation-cell">{item.variation_raw||'—'}</td>
              <td className="sh-center">{formatNum(item.quantity)}</td>
              <td className="sh-center">{formatNum(item.returned_quantity)}</td>
              <td className="sh-number">{currency(item.initial_unit_price)}</td>
              <td className="sh-number">{currency(item.discounted_unit_price)}</td>
              <td className="sh-number">{currency(item.line_subtotal)}</td>
              {hasVoucher&&<><td className="sh-number sh-net-price">{currency(lineNet)}</td><td className="sh-number">{currency(effectivePrice)}</td></>}
            </tr>;
          })}
        </tbody>
        <tfoot><tr>
          <td colSpan={4} className="sh-total-label">TOTAL KESELURUHAN PRODUK</td>
          <td className="sh-center">{formatNum(totalQty)}</td>
          <td className="sh-center">{formatNum(totalReturned)}</td>
          <td className="sh-number">{currency(initialSubtotal)}</td>
          <td className="sh-number">{currency(discountedSubtotal)}</td>
          <td className="sh-number">{currency(subtotal)}</td>
          {hasVoucher&&<><td className="sh-number sh-net-price">{currency(netProducts)}</td><td></td></>}
        </tr></tfoot>
      </table>
    </div>
    <div className="sh-cancellation-finance">
      <section className="sh-cancellation-card" aria-label="Alasan Pembatalan">
        <div className="sh-cancellation-card-heading">
          <strong>Alasan Pembatalan</strong>
          {isCancelled?<span className="sh-cancellation-status">Pesanan Batal</span>:null}
        </div>
        <div className={'sh-cancellation-card-body '+(cancellationReason?'sh-has-reason':'sh-no-reason')}>
          {cancellationReason?<>
            <div className="sh-cancellation-reason-label">Keterangan dari master Shopee</div>
            <p>{cancellationReason}</p>
          </>:<div className="sh-cancellation-empty">
            <span className="sh-cancellation-empty-icon">—</span>
            <p>{isCancelled?'Alasan pembatalan belum tersedia di master Shopee.':'Tidak ada pembatalan untuk pesanan ini.'}</p>
          </div>}
        </div>
      </section>
      <div className="sh-order-totals">
        <div className="sh-order-totals-header"><strong>Rincian Total Pesanan</strong><span>Nilai dari master Shopee SG · SGD</span></div>
        <div className="sh-total-line"><span>Total Harga Awal Produk</span><strong>{currency(initialSubtotal)}</strong></div>
        <div className="sh-total-line"><span>Total Harga Setelah Diskon</span><strong>{currency(discountedSubtotal)}</strong></div>
        <div className="sh-total-line"><span>Subtotal Seluruh Produk</span><strong>{currency(subtotal)}</strong></div>
        <div className="sh-total-line"><span>Voucher Ditanggung Penjual</span><strong className="sh-negative">{sellerVoucher>0?'-'+currency(sellerVoucher):currency(0)}</strong></div>
        <div className="sh-total-line sh-after-voucher"><span>Total Produk Setelah Voucher Penjual</span><strong>{currency(netProducts)}</strong></div>
        {shopeeVoucher>0&&<div className="sh-total-line"><span>Voucher Ditanggung Shopee (informasi)</span><strong className="sh-negative">-{currency(shopeeVoucher)}</strong></div>}
        <div className="sh-grand-total"><div><strong>Total Keseluruhan</strong><small>Sesuai kolom Total Amount pada master Shopee SG; dapat mencakup ongkir.</small></div><strong>{currency(totalPayment)}</strong></div>
        {data?.income?.length>0&&<><div className="sh-total-line"><span>Penghasilan Pesanan (SGD)</span><strong>{currency(data.income.reduce((sum,r)=>sum+Number(r.released_net_amount||0),0))}</strong></div><div className="sh-total-line sh-after-voucher"><span>Penghasilan Pesanan (IDR)</span><strong>{data.converted_idr==null?'Belum ada konversi':Number(data.converted_idr).toLocaleString('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0})}</strong></div></>}
      </div>
    </div>
    {hasVoucher&&<p className="sh-voucher-disclaimer">*Subtotal setelah voucher dan harga efektif per produk menggunakan <b>estimasi pembagian voucher secara proporsional</b>. Master Shopee mencantumkan voucher penjual per pesanan, bukan per SKU. Nilai voucher asli tetap ditampilkan sekali pada Rincian Total Pesanan.</p>}
  </div>;
}
