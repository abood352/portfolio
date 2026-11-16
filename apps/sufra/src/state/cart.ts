import type { CartLine, L } from '../api/types';
import { persisted } from './store';

/**
 * One restaurant per basket (like every delivery app): adding from another restaurant
 * asks before replacing. Prices are always re-quoted by the API.
 */
interface State {
  restaurantId: string | null;
  restaurantSlug: string | null;
  restaurantName: L | null;
  lines: CartLine[];
  coupon: string;
  tip: number;
}
const empty: State = { restaurantId: null, restaurantSlug: null, restaurantName: null, lines: [], coupon: '', tip: 0 };
const store = persisted<State>('sufra-cart', empty);

export const lineKey = (itemId: string, selections: Record<string, string[]>, note?: string) =>
  itemId + '|' + Object.entries(selections).sort().map(([g, o]) => `${g}:${[...o].sort().join('+')}`).join(';') + (note ? `|${note}` : '');

export const cart = {
  /** returns false when the basket holds another restaurant's items (caller asks to replace) */
  add(rest: { id: string; slug: string; name: L }, line: Omit<CartLine, 'key'>, replace = false) {
    const s = store.get();
    if (s.restaurantId && s.restaurantId !== rest.id && s.lines.length && !replace) return false;
    const base = s.restaurantId === rest.id ? s.lines : [];
    const key = lineKey(line.itemId, line.selections, line.note);
    const existing = base.find((l) => l.key === key);
    const lines = existing ? base.map((l) => (l.key === key ? { ...l, qty: Math.min(20, l.qty + line.qty) } : l)) : [...base, { ...line, key }];
    store.set({ restaurantId: rest.id, restaurantSlug: rest.slug, restaurantName: rest.name, lines, ...(s.restaurantId !== rest.id ? { coupon: '', tip: 0 } : {}) });
    return true;
  },
  setQty(key: string, qty: number) {
    const s = store.get();
    const lines = qty <= 0 ? s.lines.filter((l) => l.key !== key) : s.lines.map((l) => (l.key === key ? { ...l, qty: Math.min(20, qty) } : l));
    store.set(lines.length ? { lines } : empty);
  },
  setCoupon: (coupon: string) => store.set({ coupon }),
  setTip: (tip: number) => store.set({ tip }),
  clear: () => store.set(empty),
  get: store.get,
};

export const useCart = store.use;
export const cartCount = (s: State) => s.lines.reduce((n, l) => n + l.qty, 0);
