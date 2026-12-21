export const SHOPEE='shopee-id';
export const SHOPEE_SG='shopee-sg';
export const SHOPEE_MY='shopee-my';
export const TIKTOK='tiktok-tokopedia';

export default function MarketplaceChoice({value,onChange,disabled=false,includeShopeeMy=false,allowed=[SHOPEE,SHOPEE_MY,SHOPEE_SG,TIKTOK]}){
 return <label className="market-choice">Marketplace
  <select value={value} disabled={disabled} onChange={e=>onChange(e.target.value)}>
   {allowed.includes(SHOPEE)&&<option value={SHOPEE}>Shopee ID</option>}
   {includeShopeeMy&&allowed.includes(SHOPEE_MY)&&<option value={SHOPEE_MY}>Shopee MY</option>}
   {includeShopeeMy&&allowed.includes(SHOPEE_SG)&&<option value={SHOPEE_SG}>Shopee SG</option>}
   {allowed.includes(TIKTOK)&&<option value={TIKTOK}>TikTok &amp; Tokopedia</option>}
  </select>
 </label>;
}
