import { addDays, isDate, today } from '../api/stay';
import { persisted } from './store';

/**
 * The trip being planned (dates + guests) follows the visitor from search to a place and
 * to checkout, and survives a reload. URLs carry it too, so shared links open with the same dates.
 */
const store = persisted<{ checkIn: string | null; checkOut: string | null; guests: number }>('nuzul-trip', { checkIn: null, checkOut: null, guests: 2 });

export const trip = {
  get: store.get,
  set(p: { checkIn?: string | null; checkOut?: string | null; guests?: number }) {
    store.set(p);
  },
  clear: () => store.set({ checkIn: null, checkOut: null, guests: 2 }),
  /** stale dates (in the past) are dropped */
  valid() {
    const s = store.get();
    return s.checkIn && s.checkOut && isDate(s.checkIn) && s.checkIn >= today() && s.checkOut > s.checkIn ? { checkIn: s.checkIn, checkOut: s.checkOut } : null;
  },
};
export const useTrip = store.use;

/** The coming Thursday → Saturday, the default "this weekend" stay. */
export function thisWeekend() {
  let d = today();
  for (let i = 0; i < 7 && new Date(d + 'T12:00:00').getDay() !== 4; i++) d = addDays(d, 1);
  return { checkIn: d, checkOut: addDays(d, 2) };
}
