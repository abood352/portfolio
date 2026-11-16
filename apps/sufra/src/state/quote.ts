import { useQuery } from '@pf/core/react/query';
import { useRef } from 'react';
import { api } from '../api/services';
import type { PaymentMethod, Quote } from '../api/types';
import { useCart } from './cart';
import { useWhere } from './where';

/** Live server quote for the basket; the last quote stays on screen while a new one loads. */
export function useQuote(payment?: PaymentMethod) {
  const c = useCart();
  const w = useWhere();
  const body = c.restaurantId && c.lines.length ? { restaurantId: c.restaurantId, items: c.lines, coupon: c.coupon || undefined, tip: c.tip, payment, addressId: w.addressId ?? undefined } : null;
  const q = useQuery(body ? `quote:${JSON.stringify(body)}` : null, () => api.cart.quote(body!), { staleMs: 15_000 });
  const last = useRef<Quote | undefined>(undefined);
  if (q.data) last.current = q.data;
  if (!body) last.current = undefined;
  return { quote: q.data ?? last.current, updating: q.status === 'loading' && !!last.current, loading: q.status === 'loading' && !last.current && !!body, error: q.status === 'error' ? q.error : undefined, refetch: q.refetch };
}
