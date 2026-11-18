import type { Group } from '../api/types';
import { persisted } from './store';

/**
 * The booking draft survives a reload: which event, the audience (family sections are only sold to families),
 * the seats picked so far and the active hold. A hold is only valid for 8 minutes server-side, so a stale
 * `holdId` is simply answered with 410 HOLD_EXPIRED and the screen starts over from the seat map.
 */
export interface CheckoutDraft {
  eventId: string | null;
  group: Group;
  /** seat refs picked on the map (`orc.F-14`) */
  seats: string[];
  /** standing-zone pick, when the venue has zones */
  ga: { sectionId: string; qty: number } | null;
  holdId: string | null;
  promo: string;
}

const EMPTY: CheckoutDraft = { eventId: null, group: 'adults', seats: [], ga: null, holdId: null, promo: '' };
const store = persisted<CheckoutDraft>('sada-checkout', EMPTY);

export const checkout = {
  get: store.get,
  set: (p: Partial<CheckoutDraft>) => store.set(p),
  clear: () => store.set(EMPTY),
};
export const useCheckout = store.use;
