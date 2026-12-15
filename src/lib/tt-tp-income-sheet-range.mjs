// TikTok/Tokopedia Income XLSX can declare A1:X19 while storing thousands
// of populated rows and columns beyond X. SheetJS sheet_to_json trusts !ref.
const ADDRESS = /^([A-Z]{1,3})([1-9][0-9]{0,6})$/;
function parseCellAddress(address) {
  const match = ADDRESS.exec(address);
  if (!match) return null;
  let col = 0;
  for (const character of match[1]) col = col * 26 + character.charCodeAt(0) - 64;
  return { r: Number(match[2]) - 1, c: col - 1 };
}
function columnName(index) {
  let value = index + 1;
  let name = '';
  while (value > 0) {
    value -= 1;
    name = String.fromCharCode(65 + value % 26) + name;
    value = Math.floor(value / 26);
  }
  return name;
}
function cellName(row, col) { return columnName(col) + String(row + 1); }
function rangeOfRef(ref) {
  if (!ref || typeof ref !== 'string') return null;
  const parts = ref.split(':');
  if (parts.length > 2) return null;
  const a = parseCellAddress(parts[0]);
  const b = parseCellAddress(parts[1] || parts[0]);
  if (!a || !b) return null;
  return {minRow: Math.min(a.r,b.r), minCol: Math.min(a.c,b.c),
          maxRow: Math.max(a.r,b.r), maxCol: Math.max(a.c,b.c)};
}
export function recoverTTIncomeWorksheetRange(sheet) {
  if (!sheet || typeof sheet !== 'object' || Array.isArray(sheet)) return {changed:false};
  const before = typeof sheet['!ref'] === 'string' ? sheet['!ref'] : null;
  const declared = rangeOfRef(before);
  let minRow = declared?.minRow ?? Infinity;
  let minCol = declared?.minCol ?? Infinity;
  let maxRow = declared?.maxRow ?? -1;
  let maxCol = declared?.maxCol ?? -1;
  let cellCount = 0;
  for (const address of Object.keys(sheet)) {
    if (address.charCodeAt(0) === 33 || sheet[address] == null) continue;
    const cell = parseCellAddress(address);
    if (!cell) continue;
    cellCount++;
    minRow = Math.min(minRow,cell.r); maxRow = Math.max(maxRow,cell.r);
    minCol = Math.min(minCol,cell.c); maxCol = Math.max(maxCol,cell.c);
  }
  if (!cellCount) return {changed:false,before,after:before,cellCount};
  // Avoid generating extremely large matrices from malformed workbook ranges.
  if (maxRow >= 200001 || maxCol >= 180)
    throw Error('Data Excel melebihi 200.000 baris atau 180 kolom. Periksa dan pisahkan ekspor.');
  const after = cellName(minRow,minCol) + ':' + cellName(maxRow,maxCol);
  const changed = after !== before;
  if (changed) sheet['!ref'] = after;
  return {changed,before,after,cellCount};
}
