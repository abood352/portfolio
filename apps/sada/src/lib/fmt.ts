import { date as fmtDate, type Lang } from '@pf/core/format';
import type { ApiError } from '@pf/core/http';
import { diffDays, riyadhDate, today } from '../api/util';

export type T = (key: string, vars?: Record<string, string | number>) => string;

const TZ = 'Asia/Riyadh';
/** event instants are Riyadh wall-clock times whatever the visitor's timezone */
export const eventDate = (iso: string, lang: Lang, opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }) => fmtDate(iso, lang, { ...opts, timeZone: TZ });
export const eventTime = (iso: string, lang: Lang) => new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA-u-nu-latn' : 'en-GB', { hour: 'numeric', minute: '2-digit', timeZone: TZ }).format(new Date(iso));

/** "اليوم" / "غدًا" for near dates, the short date otherwise */
export function dayLabel(iso: string, lang: Lang, t: T) {
  const n = diffDays(today(), riyadhDate(new Date(iso).getTime()));
  if (n === 0) return t('day.today');
  if (n === 1) return t('day.tomorrow');
  return eventDate(iso, lang);
}

/** localized text for an API error; unknown codes fall back to a generic message */
export function errText(e: unknown, t: T) {
  const code = (e as ApiError)?.code;
  const key = `err.${code}`;
  const msg = code ? t(key) : key;
  return msg === key ? t('error.generic') : msg;
}

/** mm:ss for the hold countdown and the queue */
export const clock = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

const hijriFmt = (iso: string, lang: Lang) =>
  new Intl.DateTimeFormat(`${lang === 'ar' ? 'ar-SA' : 'en-SA'}-u-ca-islamic-umalqura-nu-latn`, { day: 'numeric', month: 'long', year: 'numeric', timeZone: TZ }).format(new Date(iso));
/** the Hijri date of an event instant (Riyadh calendar day), shown small beside the Gregorian one */
export const eventHijri = hijriFmt;
/** `الخميس 19 نوفمبر 2026` */
export const eventLong = (iso: string, lang: Lang) => eventDate(iso, lang, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
/** `Nov` and `19`, for the date badge on a card */
export const dayNum = (iso: string, lang: Lang) => eventDate(iso, lang, { day: 'numeric' });
export const monthShort = (iso: string, lang: Lang) => eventDate(iso, lang, { month: 'short' });
export const dateTime = (iso: string, lang: Lang) => `${eventDate(iso, lang)} · ${eventTime(iso, lang)}`;

/** h:mm:ss for long countdowns (doors open), m:ss under an hour */
export const hms = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
};
export const splitMs = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return { d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
};

/** the Arabic-aware localized name of a seat for labels: `F-14` */
export const seatName = (row: string, n: number) => `${row}-${n}`;

/** local helper: is the event over (client clock) */
export const eventEnded = (e: { startsAt: string; durationMin: number }, nowMs: number) => Date.parse(e.startsAt) + e.durationMin * 60e3 < nowMs;
