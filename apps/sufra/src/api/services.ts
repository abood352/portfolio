import { http, type Page } from '@pf/core/http';
import type { Address, AuthResponse, Cuisine, MenuItem, Order, OtpResponse, PartnerStats, Point, Quote, QuoteRequest, Restaurant, RestaurantSummary, User } from './types';

/**
 * The service layer — the only file that knows endpoint paths.
 * Location is sent as x/y map units in the mock; the real API takes lat/lng (see docs/api-contract.md).
 */
export interface Where {
  addressId?: string;
  at?: Point;
}
const loc = (w?: Where) => (w?.addressId ? { addressId: w.addressId } : w?.at ? { x: w.at.x, y: w.at.y } : {});

export interface RestaurantQuery extends Where {
  cuisine?: string;
  filter?: string[];
  sort?: 'recommended' | 'rating' | 'eta' | 'fee';
  page?: number;
}

export const api = {
  auth: {
    requestOtp: (phone: string) => http.post<OtpResponse>('/auth/otp', { phone }),
    verify: (requestId: string, code: string, name?: string) => http.post<AuthResponse>('/auth/verify', { requestId, code, name }),
    me: () => http.get<User>('/auth/me'),
    logout: () => http.post<null>('/auth/logout'),
  },
  discover: {
    cuisines: () => http.get<Cuisine[]>('/cuisines'),
    restaurants: (q: RestaurantQuery) => http.get<Page<RestaurantSummary>>('/restaurants', { cuisine: q.cuisine, filter: q.filter?.join(',') || undefined, sort: q.sort, page: q.page, ...loc(q) }),
    restaurant: (slug: string, w?: Where) => http.get<Restaurant>(`/restaurants/${encodeURIComponent(slug)}`, loc(w)),
    search: (q: string, w?: Where) => http.get<{ restaurants: RestaurantSummary[]; dishes: { item: MenuItem; restaurant: RestaurantSummary }[] }>('/search', { q, ...loc(w) }),
  },
  me: {
    favorites: (w?: Where) => http.get<RestaurantSummary[]>('/me/favorites', loc(w)),
    like: (id: string) => http.put<string[]>(`/me/favorites/${id}`),
    unlike: (id: string) => http.del<string[]>(`/me/favorites/${id}`),
    addresses: () => http.get<Address[]>('/me/addresses'),
    addAddress: (a: Omit<Address, 'id'>) => http.post<Address>('/me/addresses', a),
    removeAddress: (id: string) => http.del<null>(`/me/addresses/${id}`),
  },
  cart: {
    quote: (body: QuoteRequest) => http.post<Quote>('/cart/quote', body),
  },
  orders: {
    place: (body: QuoteRequest & { addressId: string; payment: 'card' | 'applepay' | 'cash' }) => http.post<Order>('/orders', body),
    mine: (page = 1) => http.get<Page<Order>>('/orders', { page }),
    get: (id: string) => http.get<Order>(`/orders/${encodeURIComponent(id)}`),
    cancel: (id: string) => http.post<Order>(`/orders/${id}/cancel`),
    rate: (id: string, body: { restaurant: number; courier: number; comment?: string }) => http.post<Order>(`/orders/${id}/rate`, body),
  },
  partner: {
    orders: (scope: 'active' | 'history', page = 1) => http.get<Page<Order>>('/partner/orders', { scope, page }),
    accept: (id: string, prepMinutes: number) => http.post<Order>(`/partner/orders/${id}/accept`, { prepMinutes }),
    reject: (id: string, reason: 'busy' | 'closing' | 'item_unavailable') => http.post<Order>(`/partner/orders/${id}/reject`, { reason }),
    ready: (id: string) => http.post<Order>(`/partner/orders/${id}/ready`),
    restaurant: () => http.get<RestaurantSummary>('/partner/restaurant'),
    setPaused: (paused: boolean) => http.patch<RestaurantSummary>('/partner/restaurant', { paused }),
    menu: () => http.get<MenuItem[]>('/partner/menu'),
    updateItem: (id: string, body: { available?: boolean; price?: number }) => http.patch<MenuItem>(`/partner/menu/${id}`, body),
    importMenu: (body: { name: string; items: { name: string; price: number; category: string }[] }) => http.post<RestaurantSummary>('/partner/menu/import', body),
    restoreMenu: () => http.post<RestaurantSummary>('/partner/menu/restore'),
    stats: () => http.get<PartnerStats>('/partner/stats'),
  },
};
