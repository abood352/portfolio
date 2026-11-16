import { useQuery } from '@pf/core/react/query';
import { useRef } from 'react';
import type { PaymentMethod, Quote, ShippingMethod } from '../api/types';
import { api } from '../api/services';
import { useCart } from './cart';

/**
 * Live server quote for the current cart. While a new quote is in flight the previous
 * one stays on screen (dimmed), so totals never flash to a skeleton on each +/−.
 */
export function useQuote(opts: { shipping?: ShippingMethod; payment?: PaymentMethod; city?: string } = {}) {
  const { lines, coupon } = useCart();
  const key = lines.length ? `quote:${JSON.stringify([lines, coupon, opts.shipping, opts.payment, opts.city])}` : null;
  const q = useQuery(key, () => api.cart.quote({ items: lines, coupon: coupon || undefined, ...opts }), { staleMs: 15_000 });
  const last = useRef<Quote | undefined>(undefined);
  if (q.data) last.current = q.data;
  if (!lines.length) last.current = undefined;
  return {
    quote: q.data ?? last.current,
    updating: q.status === 'loading' && !!last.current,
    loading: q.status === 'loading' && !last.current && lines.length > 0,
    error: q.status === 'error' ? q.error : undefined,
    refetch: q.refetch,
    empty: lines.length === 0,
  };
}
