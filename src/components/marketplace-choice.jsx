export const SHOPEE='shopee-id';
export const SHOPEE_SG='shopee-sg';
export const SHOPEE_MY='shopee-my';
export const TIKTOK='tiktok-tokopedia';

export default function MarketplaceChoice({value,onChange,disabled=false,includeShopeeMy=false}){
 return <label className="market-choice">Marketplace
  <select value={value} disabled={disabled} onChange={e=>onChange(e.target.value)}>
   <option value={SHOPEE}>Shopee ID</option>
   {includeShopeeMy&&<><option value={SHOPEE_MY}>Shopee MY</option><option value={SHOPEE_SG}>Shopee SG</option></>}
   <option value={TIKTOK}>TikTok &amp; Tokopedia</option>
  </select>
 </label>;
}
