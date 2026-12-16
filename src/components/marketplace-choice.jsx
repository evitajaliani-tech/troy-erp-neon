export const SHOPEE='shopee-id';
export const TIKTOK='tiktok-tokopedia';

export default function MarketplaceChoice({value,onChange,disabled=false}){
 return <label className="market-choice">Marketplace
  <select value={value} disabled={disabled} onChange={e=>onChange(e.target.value)}>
   <option value={SHOPEE}>Shopee ID</option>
   <option value={TIKTOK}>TikTok &amp; Tokopedia</option>
  </select>
 </label>;
}
