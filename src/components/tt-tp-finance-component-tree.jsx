'use client';
const idr=n=>{
 if(n===null||n===undefined)return '—';
 const value=Number(n||0);
 return (value<0?'-':'')+'Rp'+Math.abs(value).toLocaleString('id-ID',{maximumFractionDigits:2});
};
function Node({node,level=0,open=false}){
 const hasKids=Boolean(node.children?.length);
 const row=<div className={'ttfc-row'+(level===0?' ttfc-root':'')+(node.final?' ttfc-final':'')+(node.warning?' ttfc-warning':'')} style={{paddingLeft:Math.min(level*18+11,76)}}>
   <span className="ttfc-label">{node.label}{node.weightGrams? <small> (berat dikenai biaya: {Number(node.weightGrams).toLocaleString('id-ID')} g)</small>:null}</span>
   <strong>{idr(node.amount)}</strong>
 </div>;
 return <div className="ttfc-node">
  {hasKids ? <details open={open?true:undefined}><summary>{row}</summary>
    {node.note&&<p className="ttfc-note" style={{marginLeft:Math.min((level+1)*18+10,76)}}>{node.note}</p>}
    {node.children.map((child,i)=><Node key={child.key+':'+i} node={child} level={level+1}/>)}
   </details>
   :<>{row}{node.note&&<p className="ttfc-note" style={{marginLeft:Math.min((level+1)*18+10,76)}}>{node.note}</p>}</>}
 </div>;
}
export default function TikTokFinanceComponentTree({tree,expandAll=false,heading=null,warning}){
 if(!tree?.sections?.length)return null;
 return <div className="ttfc-tree">
  {heading&&<h3>{heading}</h3>}
  {tree.sections.map((n,i)=><Node key={n.key+':'+i} node={n} open={expandAll || i<2}/>)}
  {!tree.reconciled&&<p className="ttfc-warning-note">{warning||'Total Pendapatan + Total Biaya + Penyesuaian belum sama dengan Dana Diterima. Periksa sumber Income.'}</p>}
 </div>;
}
