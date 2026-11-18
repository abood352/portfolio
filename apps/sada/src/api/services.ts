import { http, type Page, type Query } from '@pf/core/http';
import { syncServerClock } from '../lib/serverClock';
import type {
  Availability,
  BestBody,
  BestResult,
  Category,
  Checkins,
  DemoTickets,
  City,
  EventDetail,
  EventStatus,
  EventSummary,
  Hold,
  HoldBody,
  IncomingTransfer,
  Order,
  OrderBody,
  OrgEventRow,
  OrgSeatMap,
  OrgStats,
  QueueState,
  Quote,
  ScanBody,
  ScanOutcome,
  SectionSeats,
  Ticket,
  TicketWithQr,
  TransferView,
  User,
  Venue,
} from './types';

export interface EventQuery {
  city?: City;
  category?: Category;
  q?: string;
  /** today | tomorrow | week | YYYY-MM-DD */
  date?: string;
  priceMax?: number;
  status?: EventStatus;
  sort?: 'recommended' | 'date' | 'price';
  page?: number;
  limit?: number;
}

const toQuery = (q: EventQuery): Query => ({ ...q, q: q.q?.trim() || undefined });
const enc = encodeURIComponent;
const synced = <T extends { serverNow?: number }>(p: Promise<T>) => p.then((r) => (syncServerClock(r.serverNow), r));

/** The service layer: the only file that knows endpoint paths. */
export const api = {
  auth: {
    requestOtp: (phone: string) => http.post<{ requestId: string; expiresIn: number; devCode?: string; isNew: boolean }>('/auth/otp', { phone }),
    verify: (requestId: string, code: string, name?: string, idLast4?: string) => http.post<{ token: string; user: User }>('/auth/verify', { requestId, code, name, idLast4 }),
    me: () => http.get<User>('/auth/me'),
    logout: () => http.post<null>('/auth/logout'),
  },
  venues: {
    get: (id: string) => http.get<Venue>(`/venues/${enc(id)}`),
  },
  events: {
    list: (q: EventQuery) => http.get<Page<EventSummary>>('/events', toQuery(q)),
    featured: () => http.get<EventSummary[]>('/events/featured'),
    get: (idOrSlug: string) => http.get<EventDetail>(`/events/${enc(idOrSlug)}`),
    availability: (id: string, section?: string) => http.get<Availability>(`/events/${enc(id)}/availability`, { section }),
    seats: (id: string, section: string) => http.get<SectionSeats>(`/events/${enc(id)}/seats`, { section }),
    best: (id: string, body: BestBody) => http.post<BestResult>(`/events/${enc(id)}/best`, body),
    joinQueue: (id: string) => synced(http.post<QueueState>(`/events/${enc(id)}/queue/join`)),
    queue: (id: string) => synced(http.get<QueueState>(`/events/${enc(id)}/queue/me`)),
  },
  holds: {
    create: (body: HoldBody) => synced(http.post<Hold>('/holds', body)),
    get: (id: string) => synced(http.get<Hold>(`/holds/${enc(id)}`)),
    release: (id: string) => http.del<null>(`/holds/${enc(id)}`),
  },
  checkout: {
    quote: (holdId: string, promo?: string) => http.post<Quote>('/quote', { holdId, promo: promo?.trim() || undefined }),
    order: (body: OrderBody) => http.post<Order>('/orders', body),
  },
  orders: {
    list: () => http.get<Order[]>('/orders'),
    get: (id: string) => http.get<Order>(`/orders/${enc(id)}`),
    refund: (id: string) => http.post<Order>(`/orders/${enc(id)}/refund`),
  },
  tickets: {
    list: (status?: 'upcoming' | 'past') => http.get<Ticket[]>('/tickets', { status }),
    get: (id: string) => http.get<TicketWithQr>(`/tickets/${enc(id)}`),
    transfer: (id: string, body: { phone: string; name: string }) => http.post<TransferView>(`/tickets/${enc(id)}/transfer`, body),
  },
  transfers: {
    incoming: () => http.get<IncomingTransfer[]>('/transfers/incoming'),
    outgoing: () => http.get<TransferView[]>('/transfers/outgoing'),
    accept: (id: string) => http.post<Ticket>(`/transfers/${enc(id)}/accept`),
    decline: (id: string) => http.post<TransferView>(`/transfers/${enc(id)}/decline`),
    cancel: (id: string) => http.post<TransferView>(`/transfers/${enc(id)}/cancel`),
  },
  org: {
    events: () => http.get<OrgEventRow[]>('/org/events'),
    stats: (id: string) => http.get<OrgStats>(`/org/events/${enc(id)}/stats`),
    setStatus: (id: string, status: 'paused' | 'on_sale') => http.post<EventSummary>(`/org/events/${enc(id)}/status`, { status }),
    seatmap: (id: string) => http.get<OrgSeatMap>(`/org/events/${enc(id)}/seatmap`),
    scan: (body: ScanBody) => http.post<ScanOutcome>('/org/scan', body),
    demoTickets: (id: string) => http.get<DemoTickets>(`/org/events/${enc(id)}/demo-tickets`),
    checkins: (id: string) => http.get<Checkins>(`/org/events/${enc(id)}/checkins`),
  },
};
