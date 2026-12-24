import { date as fmtDate, hijri, type Lang } from '@pf/core/format';
import { at, diffDays, parse, today } from '../api/clinic';

type T = (key: string, vars?: Record<string, string | number>) => string;

/** 12-hour clock with ص/م in Arabic and AM/PM in English. */
export function time12(hhmm: string, lang: Lang) {
  const [h, m] = hhmm.split(':').map(Number);
  const h12 = h % 12 || 12;
  const mm = String(m).padStart(2, '0');
  const suffix = lang === 'ar' ? (h < 12 ? 'ص' : 'م') : h < 12 ? 'AM' : 'PM';
  return `${h12}:${mm} ${suffix}`;
}

export const weekdayShort = (d: string, lang: Lang) => fmtDate(parse(d), lang, { weekday: 'short' });
export const dayNumber = (d: string, lang: Lang) => fmtDate(parse(d), lang, { day: 'numeric' });
export const hijriShort = (d: string, lang: Lang) => hijri(parse(d), lang, { day: 'numeric', month: 'short' });
export const hijriLong = (d: string, lang: Lang) => hijri(parse(d), lang, { day: 'numeric', month: 'long', year: 'numeric' });
export const dateLong = (d: string, lang: Lang) => fmtDate(parse(d), lang, { weekday: 'long', day: 'numeric', month: 'long' });
export const dateMedium = (d: string, lang: Lang) => fmtDate(parse(d), lang, { weekday: 'short', day: 'numeric', month: 'short' });

/** "اليوم" / "غدًا" / weekday + date */
export function dayLabel(d: string, lang: Lang, t: T) {
  const n = diffDays(today(), d);
  if (n === 0) return t('day.today');
  if (n === 1) return t('day.tomorrow');
  return dateMedium(d, lang);
}

/** "اليوم 4:20 م" */
export const whenLabel = (d: string, time: string, lang: Lang, t: T) => `${dayLabel(d, lang, t)} ${time12(time, lang)}`;

/** Countdown to an appointment date. */
export function countdown(d: string, t: T) {
  const n = diffDays(today(), d);
  if (n < 0) return '';
  if (n === 0) return t('appt.today');
  if (n === 1) return t('appt.tomorrow');
  return t('plural.inDays', { n });
}

export const ageOf = (birthYear: number) => new Date().getFullYear() - birthYear;

/** Initials for the monogram: first letters of the first name and the family name. */
export function initials(name: string) {
  const words = name
    .replace(/^(د\.|Dr\.?)\s*/i, '')
    .split(/\s+/)
    .map((w) => w.replace(/^ال/, ''))
    .filter(Boolean);
  const a = words[0]?.[0] ?? '';
  const b = words.length > 1 ? words[words.length - 1][0] : '';
  return (a + b).toUpperCase();
}

export const minutesUntil = (d: string, time: string, now = Date.now()) => Math.round((at(d, time).getTime() - now) / 60_000);

export const copyText = (text: string) =>
  navigator.clipboard?.writeText(text).then(
    () => true,
    () => false,
  ) ?? Promise.resolve(false);

export function downloadText(filename: string, text: string, mime: string) {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
