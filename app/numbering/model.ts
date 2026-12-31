export function financialYear(date: string) {
  return Number(date.slice(0, 4)) - (Number(date.slice(5, 7)) < 4 ? 1 : 0);
}

export function yearLabel(year: number) {
  return `${year}-${String(year + 1).slice(-2)}`;
}

export function serialLabel(series: string, serial: number, year: number) {
  return `${series === "challan" ? "DC/" : ""}${serial}/${yearLabel(year)}`;
}

export function maxSerial(series: string) {
  return series === "challan" ? 99999 : 99999999;
}
