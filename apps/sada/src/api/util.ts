import { now } from './clock';

/**
 * Dates are local Saudi dates `YYYY-MM-DD` (Riyadh, UTC+3, no DST). Instants (event start, door time, order time)
 * are ISO strings with an explicit offset: `2026-11-18T21:30:00+03:00` for events, `...Z` for order timestamps.
 * Money is SAR with at most 2 decimals.
 */
export const RIYADH_MS = 3 * 3600e3;
const pad = (n: number) => String(n).padStart(2, '0');

export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parse = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};
/** the Riyadh calendar date of an instant (epoch ms) */
export const riyadhDate = (ms: number) => {
  const d = new Date(ms + RIYADH_MS);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
};
export const today = () => riyadhDate(now());
export const addDays = (s: string, n: number) => {
  const d = parse(s);
  d.setDate(d.getDate() + n);
  return iso(d);
};
export const diffDays = (a: string, b: string) => Math.round((parse(b).getTime() - parse(a).getTime()) / 864e5);
export const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(parse(s).getTime()) && iso(parse(s)) === s;
/** `2026-11-18` + 21:30 → `2026-11-18T21:30:00+03:00` */
export const atRiyadh = (date: string, h: number, m = 0) => `${date}T${pad(h)}:${pad(m)}:00+03:00`;
/** an epoch-ms instant as a Riyadh ISO string (minutes precision) */
export const riyadhIso = (ms: number) => {
  const d = new Date(ms + RIYADH_MS);
  return `${riyadhDate(ms)}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:00+03:00`;
};

export const round2 = (n: number) => Math.round(n * 100) / 100;

/** lower-case, no diacritics, unified alef / ya / ta marbuta: search is forgiving in Arabic */
export const normalize = (s: string) =>
  s
    .toLowerCase()
    .replace(/[ً-ٰٟـ]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim();
