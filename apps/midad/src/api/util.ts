import { now } from './clock';

/**
 * Days are Riyadh calendar dates `YYYY-MM-DD` (UTC+3, no DST); the daily message quota resets at Riyadh midnight.
 * Instants are ISO strings (`...Z`).
 */
export const RIYADH_MS = 3 * 3600e3;
const DAY = 864e5;
const pad = (n: number) => String(n).padStart(2, '0');

/** the Riyadh calendar date of an instant (epoch ms) */
export const riyadhDate = (ms: number) => {
  const d = new Date(ms + RIYADH_MS);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
};
export const today = () => riyadhDate(now());
/** the instant (epoch ms) the next Riyadh day starts */
export const nextRiyadhMidnight = (ms: number) => Date.parse(`${riyadhDate(ms)}T00:00:00+03:00`) + DAY;
export const addDays = (date: string, n: number) => riyadhDate(Date.parse(`${date}T12:00:00+03:00`) + n * DAY);
