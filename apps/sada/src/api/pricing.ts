import { round2 } from './util';

/**
 * Pricing rules (pure, shared by the mock server and the checkout screens).
 *
 * Ticket prices are shown VAT-INCLUSIVE: the 15% VAT is already inside the displayed price (`vatIncluded` below only
 * reports how much of the subtotal it is). The service fee is 5% of the ticket subtotal and VAT (15%) is ADDED on
 * top of the fee. Promo codes discount the ticket subtotal; the fee is computed on the full subtotal. On a refund
 * the tickets are returned in full (net of any promo) and the service fee is not refundable.
 */
export const SERVICE_FEE_PCT = 5;
export const VAT_PCT = 15;
export const MAX_PER_ORDER = 6;
export const HOLD_MINUTES = 8;
export const REFUND_CUTOFF_HOURS = 48;

export type PromoCode = 'SADA10' | 'FAN25';
export const PROMOS: Record<PromoCode, { category?: string }> = {
  SADA10: {},
  /** football only */
  FAN25: { category: 'football' },
};

export type PromoCheck = { ok: true; code: PromoCode; discount: number } | { ok: false; reason: 'UNKNOWN' | 'WRONG_CATEGORY' };

/** SADA10: 10% of the subtotal up to SAR 150. FAN25: SAR 25 off per order, football only. */
export function promoDiscount(code: string | null | undefined, subtotal: number, category: string): PromoCheck {
  const c = String(code ?? '').trim().toUpperCase() as PromoCode;
  const p = PROMOS[c];
  if (!p) return { ok: false, reason: 'UNKNOWN' };
  if (p.category && p.category !== category) return { ok: false, reason: 'WRONG_CATEGORY' };
  const raw = c === 'SADA10' ? Math.min(150, subtotal * 0.1) : 25;
  return { ok: true, code: c, discount: round2(Math.min(raw, subtotal)) };
}

export interface Totals {
  subtotal: number;
  fee: number;
  feeVat: number;
  discount: number;
  total: number;
  /** the VAT already contained in the (discounted) ticket prices, for the receipt */
  vatIncluded: number;
}

export function totals(subtotal: number, discount = 0): Totals {
  const fee = round2((subtotal * SERVICE_FEE_PCT) / 100);
  const feeVat = round2((fee * VAT_PCT) / 100);
  const net = round2(subtotal - discount);
  return { subtotal: round2(subtotal), fee, feeVat, discount, total: round2(net + fee + feeVat), vatIncluded: round2((net * VAT_PCT) / (100 + VAT_PCT)) };
}
