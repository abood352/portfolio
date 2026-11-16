import { useSyncExternalStore } from 'react';
import type { CartLine } from '../api/types';

/**
 * The cart lives on the device (like most Saudi stores, it survives without an account);
 * prices, stock and totals are always re-quoted by the API (POST /cart/quote), never trusted locally.
 */
const KEY = 'raff-cart';
type State = { lines: CartLine[]; coupon: string; open: boolean; bump: number };

const SERVER_STATE: State = { lines: [], coupon: '', open: false, bump: 0 };
let state: State = SERVER_STATE;
try {
  const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null');
  if (saved?.lines) state = { ...state, lines: saved.lines, coupon: saved.coupon ?? '' };
} catch {
  /* ignore */
}

const listeners = new Set<() => void>();

// another tab changed the cart: adopt it
if (typeof window !== 'undefined')
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY || !e.newValue) return;
    try {
      const saved = JSON.parse(e.newValue);
      state = { ...state, lines: saved.lines ?? [], coupon: saved.coupon ?? '' };
      listeners.forEach((l) => l());
    } catch {
      /* ignore */
    }
  });
function set(patch: Partial<State>) {
  state = { ...state, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify({ lines: state.lines, coupon: state.coupon }));
  } catch {
    /* ignore */
  }
  listeners.forEach((l) => l());
}

export const cart = {
  add(productId: string, variantId: string, qty = 1) {
    const lines = [...state.lines];
    const at = lines.findIndex((l) => l.variantId === variantId);
    if (at >= 0) lines[at] = { ...lines[at], qty: Math.min(10, lines[at].qty + qty) };
    else lines.unshift({ productId, variantId, qty });
    set({ lines, bump: state.bump + 1 });
  },
  setQty(variantId: string, qty: number) {
    if (qty <= 0) return cart.remove(variantId);
    set({ lines: state.lines.map((l) => (l.variantId === variantId ? { ...l, qty: Math.min(10, qty) } : l)) });
  },
  remove(variantId: string) {
    const removed = state.lines.find((l) => l.variantId === variantId);
    const index = state.lines.findIndex((l) => l.variantId === variantId);
    set({ lines: state.lines.filter((l) => l.variantId !== variantId) });
    return () => {
      if (!removed) return;
      const lines = [...state.lines];
      lines.splice(index, 0, removed);
      set({ lines });
    };
  },
  setCoupon(coupon: string) {
    set({ coupon });
  },
  clear() {
    set({ lines: [], coupon: '' });
  },
  open() {
    if (!state.open) set({ open: true });
  },
  close() {
    // no-op when already closed: never rewrite storage on plain navigation
    if (state.open) set({ open: false });
  },
};

export function useCart() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => SERVER_STATE,
  );
}

export const cartCount = (s: State) => s.lines.reduce((n, l) => n + l.qty, 0);
