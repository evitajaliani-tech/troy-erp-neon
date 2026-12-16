// Same reporting range as Marketplace Finance. Never use a payout date or an ID prefix.
export function validOrderMonth(value){
 return typeof value==='string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value)
   && value>='2026-01' && value<='2100-12';
}
