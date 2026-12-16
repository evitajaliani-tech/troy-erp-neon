export const FIRST_ORDER_YEAR=2026;
export const LAST_ORDER_YEAR=2100;

// Always use the original order date, including for payouts in a later year.
export function validOrderMonth(value){
 return typeof value==='string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value)
   && value>=FIRST_ORDER_YEAR+'-01' && value<=LAST_ORDER_YEAR+'-12';
}

export const ORDER_MONTHS=['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];

export function initialMonth(date=new Date()){
 const parts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit'}).formatToParts(date);
 return parts.find(p=>p.type==='year').value+'-'+parts.find(p=>p.type==='month').value;
}

// Allow planning for next year and keep existing deep links to later months usable.
export function orderYears(currentYear,selectedYear=currentYear){
 const last=Math.min(LAST_ORDER_YEAR,Math.max(Number(currentYear)+1,Number(selectedYear)));
 return Array.from({length:last-FIRST_ORDER_YEAR+1},(_,i)=>last-i);
}
