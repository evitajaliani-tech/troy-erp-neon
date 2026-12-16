'use client';

const rupiah=new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0});
export const money=value=>rupiah.format(Number(value||0));
export function initialMonth(){
 const parts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit'}).formatToParts(new Date());
 return parts.find(p=>p.type==='year').value+'-'+parts.find(p=>p.type==='month').value;
}

export function OrderMonthInput({month,onChange}){
 return <label>Bulan pesanan dibuat <input type="month" min="2026-01" value={month} onChange={e=>onChange(e.target.value)}/></label>;
}

export function MonthHeading({month,onChange}){
 return <div className="ttc-section-title">
  <h2>Telusuri pesanan per bulan</h2>
  <OrderMonthInput month={month} onChange={onChange}/>
 </div>;
}

export function MonthSummary({net,children}){
 return <details className="ttc-event">
  <summary className="ttc-event-head"><span className="ttc-expand-icon" aria-hidden="true">▸</span>
   <span className="ttc-event-name"><strong>Komponen pendapatan dan biaya bulan ini</strong></span>
   <strong className="ttc-event-net">{money(net)}</strong>
  </summary>
  <div className="ttc-event-body">{children}</div>
 </details>;
}

export function MonthTabs({kind,onChange,ordersLabel='Pesanan & Pencairan'}){
 return <nav className="ttc-tabs" aria-label="Jenis transaksi">
  {[['orders',ordersLabel],['adjustments','Penyesuaian'],['unmatched','Perlu Verifikasi']].map(([id,label])=>
   <button key={id} type="button" aria-pressed={kind===id} onClick={()=>onChange(id)}>{label}</button>)}
 </nav>;
}

export function OrderCounts({orders,entries}){
 return <p className="ttc-muted">{Number(orders).toLocaleString('id-ID')} pesanan unik · {Number(entries).toLocaleString('id-ID')} baris Income</p>;
}

export function MonthPager({busy,offset,count,total,onChange}){
 const format=n=>n.toLocaleString('id-ID');
 return <div className="ttc-pager">
  <button type="button" disabled={busy||!offset} onClick={()=>onChange(Math.max(0,offset-25))}>Sebelumnya</button>
  <span>{count?format(offset+1):0}–{count?format(offset+count):0}{total!=null?' dari '+format(total):''}</span>
  <button type="button" disabled={busy||(total==null?count<25:offset+count>=total)} onClick={()=>onChange(offset+25)}>Berikutnya</button>
 </div>;
}
