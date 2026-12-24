import { http, type Page, type Query } from '@pf/core/http';
import type { Booking, CalendarDay, Destination, HostStats, HostUnit, Payment, Quote, Review, Unit, UnitQuery, UnitSummary, User } from './types';

/** The service layer — the only file that knows endpoint paths (docs/api-contract.md). */
export const toQuery = (q: UnitQuery): Query => ({
  city: q.city,
  category: q.category?.join(',') || undefined,
  checkIn: q.checkIn,
  checkOut: q.checkOut,
  guests: q.guests,
  pool: q.pool === 'private' ? 'private' : undefined,
  audience: q.audience,
  amenities: q.amenities?.join(',') || undefined,
  maxPrice: q.maxPrice,
  instant: q.instant ? 'true' : undefined,
  sort: q.sort,
  page: q.page,
  limit: q.limit,
});

export interface HostCalendar {
  days: CalendarDay[];
  bookings: { id: string; code: string; guest: string; checkIn: string; checkOut: string; status: Booking['status']; total: number }[];
}

export interface ExternalBooking {
  unitId: string;
  checkIn: string;
  checkOut: string;
  name: string;
  phone: string;
  total: number;
  paid: number;
}

export const api = {
  auth: {
    requestOtp: (phone: string) => http.post<{ requestId: string; expiresIn: number; devCode?: string; isNew: boolean }>('/auth/otp', { phone }),
    verify: (requestId: string, code: string, name?: string) => http.post<{ token: string; user: User }>('/auth/verify', { requestId, code, name }),
    me: () => http.get<User>('/auth/me'),
    logout: () => http.post<null>('/auth/logout'),
  },
  stays: {
    destinations: () => http.get<Destination[]>('/destinations'),
    units: (q: UnitQuery) => http.get<Page<UnitSummary>>('/units', toQuery(q)),
    unit: (id: string) => http.get<Unit>(`/units/${encodeURIComponent(id)}`),
    calendar: (id: string, from: string, to: string) => http.get<CalendarDay[]>(`/units/${id}/calendar`, { from, to }),
    reviews: (id: string, page = 1) => http.get<Page<Review>>(`/units/${id}/reviews`, { page }),
    quote: (body: { unitId: string; checkIn: string; checkOut: string; guests: number; coupon?: string }) => http.post<Quote>('/quote', body),
  },
  me: {
    favorites: () => http.get<UnitSummary[]>('/me/favorites'),
    like: (id: string) => http.put<string[]>(`/me/favorites/${id}`),
    unlike: (id: string) => http.del<string[]>(`/me/favorites/${id}`),
  },
  bookings: {
    create: (body: { unitId: string; checkIn: string; checkOut: string; guests: number; coupon?: string; payment: Payment; note?: string }) => http.post<Booking>('/bookings', body),
    mine: () => http.get<Booking[]>('/bookings'),
    get: (id: string) => http.get<Booking>(`/bookings/${encodeURIComponent(id)}`),
    refund: (id: string) => http.get<{ amount: number; total: number; policy: Unit['policy'] }>(`/bookings/${id}/refund`),
    cancel: (id: string) => http.post<Booking>(`/bookings/${id}/cancel`),
    review: (id: string, body: { rating: number; text: string }) => http.post<Booking>(`/bookings/${id}/review`, body),
  },
  host: {
    stats: () => http.get<HostStats>('/host/stats'),
    units: () => http.get<HostUnit[]>('/host/units'),
    updateUnit: (id: string, body: { weekday?: number; weekend?: number; cleaningFee?: number; instantBook?: boolean }) => http.patch<UnitSummary>(`/host/units/${id}`, body),
    calendar: (unitId: string, from: string, to: string) => http.get<HostCalendar>(`/host/calendar/${unitId}`, { from, to }),
    editCalendar: (unitId: string, body: { dates: string[]; action: 'block' | 'unblock' | 'price' | 'reset'; price?: number }) => http.post<CalendarDay[]>(`/host/calendar/${unitId}`, body),
    bookings: (status?: string, page = 1) => http.get<Page<Booking>>('/host/bookings', { status, page }),
    addExternal: (body: ExternalBooking) => http.post<Booking>('/host/external', body),
    removeExternal: (id: string) => http.del<Booking>(`/host/external/${id}`),
    restoreExternal: (b: Booking) => http.put<Booking>(`/host/external/${b.id}`, b),
    act: (id: string, action: 'accept' | 'decline') => http.post<Booking>(`/host/bookings/${id}/${action}`),
  },
};
