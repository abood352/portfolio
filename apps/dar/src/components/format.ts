import type { Lang } from '@pf/core/format';

/** Short price for map pins and chips: 1.25M / 1.25 م, 85K / 85 ألف. */
export function compactPrice(n: number, lang: Lang) {
  if (n >= 1e6) {
    const v = (n / 1e6).toFixed(n >= 1e7 ? 1 : 2).replace(/\.?0+$/, '');
    return lang === 'ar' ? `${v} م` : `${v}M`;
  }
  const v = Math.round(n / 1e3);
  return lang === 'ar' ? `${v} ألف` : `${v}K`;
}

/** Arabic number agreement: 1, 2, 3 to 10, 11 and up. */
export function arCount(n: number, one: string, two: string, few: string, many: string) {
  if (n === 1) return one;
  if (n === 2) return two;
  const r = n % 100;
  return `${n.toLocaleString('en-US')} ${r >= 3 && r <= 10 ? few : many}`;
}

export const yearsLabel = (n: number, lang: Lang) => (lang === 'ar' ? arCount(n, 'سنة واحدة', 'سنتان', 'سنوات', 'سنة') : `${n} ${n === 1 ? 'year' : 'years'}`);
export const bedsLabel = (n: number, lang: Lang) => (lang === 'ar' ? arCount(n, 'غرفة واحدة', 'غرفتان', 'غرف', 'غرفة') : `${n} ${n === 1 ? 'bed' : 'beds'}`);
export const propsLabel = (n: number, lang: Lang) => (lang === 'ar' ? arCount(n, 'عقار واحد', 'عقاران', 'عقارات', 'عقار') : `${n} ${n === 1 ? 'property' : 'properties'}`);

/** Downloads rows as a UTF-8 CSV that spreadsheet apps read in Arabic. */
export function downloadCsv(name: string, rows: (string | number)[][]) {
  const cell = (v: string | number) => {
    const s = String(v);
    return `"${(/^[=+\-@]/.test(s) ? "'" + s : s).replace(/"/g, '""')}"`;
  };
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\uFEFF' + rows.map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** +9665xxxxxxxx shown the local way, 05xxxxxxxx. */
export const localPhone = (p: string) => p.replace(/^\+966/, '0');

/** Rows bucketed by their date, keeping the incoming order. */
export function groupByDate<T extends { date: string }>(rows: T[]): [string, T[]][] {
  const out = new Map<string, T[]>();
  for (const r of rows) out.set(r.date, [...(out.get(r.date) ?? []), r]);
  return [...out];
}
