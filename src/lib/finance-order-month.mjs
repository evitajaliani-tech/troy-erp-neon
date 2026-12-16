export const FIRST_ORDER_YEAR=2026;
export const LAST_ORDER_YEAR=2100;

// Always use the original order date, including for payouts in a later year.
export function validOrderMonth(value){
 return typeof value==='string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value)
   && value>=FIRST_ORDER_YEAR+'-01' && value<=LAST_ORDER_YEAR+'-12';
}
