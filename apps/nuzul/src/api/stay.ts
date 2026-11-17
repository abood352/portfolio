/**
 * Stay maths shared by the UI and the mock server (production: the API is the source of truth,
 * the UI uses these only to preview). Dates are local `YYYY-MM-DD` strings.
 *
 * - Weekend nights are Thursday and Friday (the Saudi weekend is Fri–Sat).
 * - Peak dates (National Day, Founding Day, Eid) use the weekend price + 20%.
 * - VAT 15% applies to nights and cleaning; the deposit is held, not charged.
 * - Cancellation: flexible = full refund until 24 h before check-in;
 *   moderate = full until 5 days before, 50% after; strict = 50% until 7 days before, nothing after.
 */
import type { Policy } from './types';

export const VAT = 0.15;
export const WEEKLY_DISCOUNT = 0.1;

const pad = (n: number) => String(n).padStart(2, '0');
export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parse = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};
export const today = () => iso(new Date());
export const addDays = (s: string, n: number) => {
  const d = parse(s);
  d.setDate(d.getDate() + n);
  return iso(d);
};
export const diffDays = (a: string, b: string) => Math.round((parse(b).getTime() - parse(a).getTime()) / 864e5);
export const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(parse(s).getTime());

/** every night of a stay: [checkIn, checkOut) */
export function nightsOf(checkIn: string, checkOut: string) {
  const out: string[] = [];
  for (let d = checkIn; d < checkOut; d = addDays(d, 1)) out.push(d);
  return out;
}

export const isWeekendNight = (s: string) => {
  const day = parse(s).getDay();
  return day === 4 || day === 5;
};

/** National Day (23 Sep), Founding Day (22 Feb) and approximate Eid windows for 2026–2027. */
const PEAK = new Set(['2026-09-22', '2026-09-23', '2027-02-21', '2027-02-22', '2027-03-09', '2027-03-10', '2027-03-11', '2027-03-12', '2027-05-15', '2027-05-16', '2027-05-17', '2027-05-18']);
export const isPeak = (s: string) => PEAK.has(s);

export function nightPrice(p: { weekday: number; weekend: number }, date: string, custom?: number) {
  if (custom) return custom;
  if (isPeak(date)) return Math.round((p.weekend * 1.2) / 10) * 10;
  return isWeekendNight(date) ? p.weekend : p.weekday;
}

export function priceStay(nights: { date: string; price: number }[], cleaning: number, couponAmount = 0) {
  const subtotal = nights.reduce((s, n) => s + n.price, 0);
  const discount = nights.length >= 7 ? Math.round(subtotal * WEEKLY_DISCOUNT) : 0;
  const coupon = Math.min(couponAmount, subtotal - discount);
  const taxable = subtotal - discount - coupon + cleaning;
  const vat = Math.round(taxable * VAT);
  const total = taxable + vat;
  return { subtotal, discount, coupon, vat, total, instalment: Math.ceil(total / 4) };
}

/** Refund for a cancellation `now` (ms) of a stay starting at `checkIn` 16:00 local. */
export function refundFor(policy: Policy, checkIn: string, total: number, cleaningWithVat: number, now = Date.now()) {
  const start = parse(checkIn);
  start.setHours(16, 0, 0, 0);
  const hours = (start.getTime() - now) / 36e5;
  if (hours <= 0) return 0;
  const nights = total - cleaningWithVat;
  let share = 0;
  if (policy === 'flexible') share = hours >= 24 ? 1 : 0;
  if (policy === 'moderate') share = hours >= 24 * 5 ? 1 : 0.5;
  if (policy === 'strict') share = hours >= 24 * 7 ? 0.5 : 0;
  // cleaning is always returned when cancelled before arrival
  return Math.round(nights * share + cleaningWithVat);
}
