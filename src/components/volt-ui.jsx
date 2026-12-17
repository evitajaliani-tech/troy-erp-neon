const paths={
 dashboard:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
 sales:'M2 3h3l3 13h11l3-10H6 M10 20a1 1 0 1 1-2 0 1 1 0 1 1 2 0 M20 20a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
 wallet:'M20 8H5a2 2 0 0 1 0-4h13v4 M3 6v12a2 2 0 0 0 2 2h15V8 M21 12h-5a2 2 0 0 0 0 4h5z',
 upload:'M7 18H6a5 5 0 0 1-.5-10A7 7 0 0 1 19 9.5a4.4 4.4 0 0 1-1 8.5h-1 M12 21V10m-4 4 4-4 4 4',
 menu:'M4 4h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1M9 4v16 M14 9l3 3-3 3',
 search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5 5',
 exit:'M10 4H4v16h6 M9 12h13m-5-5 5 5-5 5',
 down:'M6 9l6 6 6-6',arrow:'M5 12h14m-6-6 6 6-6 6',open:'M6 18 18 6M7 6h11v11',
 bag:'M4 8h16l1 13H3z M8 10V7a4 4 0 0 1 8 0v3',
 bank:'M2 8 12 3l10 5H2M5 11v7m5-7v7m4-7v7m5-7v7M3 21h18',
 download:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
 x:'M6 6l12 12M6 18 18 6'
};
export function Icon({name,size=19}){
 return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]}/></svg>
}
export function Brand(){
 return <div className="volt-brand"><img src="/volt/troy.webp" alt="TROY" width="104" height="28"/><span>ERP</span></div>
}
