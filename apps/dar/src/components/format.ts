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
