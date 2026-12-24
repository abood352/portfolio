import { http, type Page, type Query } from '@pf/core/http';
import type { AgentStats, City, Listing, ListingInput, ListingQuery, ListingSummary, NafathStart, NafathStatus, PropertyType, Purpose, SavedSearch, User, Viewing } from './types';

/**
 * The service layer — the only file that knows endpoint paths.
 * Map positions are x/y map units in the mock; the real API takes lat/lng (docs/api-contract.md).
 */
export const toQuery = (q: ListingQuery): Query => ({
  city: q.city,
  purpose: q.purpose,
  type: q.type?.join(',') || undefined,
  district: q.district?.join(',') || undefined,
  minPrice: q.minPrice,
  maxPrice: q.maxPrice,
  beds: q.beds,
  baths: q.baths,
  minArea: q.minArea,
  maxArea: q.maxArea,
  features: q.features?.join(',') || undefined,
  sort: q.sort,
  bbox: q.bbox?.map(Math.round).join(','),
  page: q.page,
  limit: q.limit,
});

export type AgentListing = ListingSummary & { views: number; leads: number; adLicense: string };

export interface Pin {
  id: string;
  location: { x: number; y: number };
  price: number;
  purpose: Purpose;
  type: PropertyType;
}

export const api = {
  auth: {
    nafathStart: (nationalId: string) => http.post<NafathStart>('/auth/nafath/start', { nationalId }),
    nafathStatus: (requestId: string) => http.get<NafathStatus>(`/auth/nafath/${requestId}`),
    me: () => http.get<User>('/auth/me'),
    updateMe: (body: { name: string; phone: string }) => http.patch<User>('/auth/me', body),
    logout: () => http.post<null>('/auth/logout'),
  },
  market: {
    cities: () => http.get<City[]>('/cities'),
    listings: (q: ListingQuery) => http.get<Page<ListingSummary>>('/listings', toQuery(q)),
    pins: (q: ListingQuery) => http.get<Pin[]>('/listings/pins', toQuery({ ...q, bbox: undefined, page: undefined })),
    listing: (id: string) => http.get<Listing>(`/listings/${encodeURIComponent(id)}`),
    similar: (id: string) => http.get<ListingSummary[]>(`/listings/${id}/similar`),
    slots: (id: string, date: string) => http.get<{ slot: string; available: boolean }[]>(`/listings/${id}/slots`, { date }),
  },
  me: {
    favorites: () => http.get<ListingSummary[]>('/me/favorites'),
    like: (id: string) => http.put<string[]>(`/me/favorites/${id}`),
    unlike: (id: string) => http.del<string[]>(`/me/favorites/${id}`),
    searches: () => http.get<SavedSearch[]>('/me/searches'),
    saveSearch: (body: { name: string; query: ListingQuery; alerts: boolean }) => http.post<SavedSearch>('/me/searches', body),
    deleteSearch: (id: string) => http.del<null>(`/me/searches/${id}`),
    restoreSearch: (body: SavedSearch) => http.post<null>('/me/searches/restore', body),
    seenSearch: (id: string) => http.post<null>(`/me/searches/${id}/seen`),
  },
  viewings: {
    mine: () => http.get<Viewing[]>('/viewings'),
    book: (body: { listingId: string; date: string; slot: string; note?: string }) => http.post<Viewing>('/viewings', body),
    cancel: (id: string) => http.post<Viewing>(`/viewings/${id}/cancel`),
    acceptProposal: (id: string) => http.post<Viewing>(`/viewings/${id}/accept-proposal`),
  },
  agent: {
    listings: (page = 1) => http.get<Page<AgentListing> & { cleared: boolean }>('/agent/listings', { page }),
    exportListings: () => http.get<AgentListing[]>('/agent/export'),
    clearSample: () => http.post<null>('/agent/sample/clear'),
    restoreSample: () => http.post<null>('/agent/sample/restore'),
    remove: (id: string) => http.del<null>(`/agent/listings/${id}`),
    restore: (id: string) => http.post<null>(`/agent/listings/${id}/restore`),
    create: (body: ListingInput) => http.post<Listing>('/agent/listings', body),
    update: (id: string, body: { price?: number; status?: 'active' | 'sold' | 'rented'; featured?: boolean }) => http.patch<ListingSummary>(`/agent/listings/${id}`, body),
    leads: (status?: string) => http.get<Viewing[]>('/agent/leads', { status }),
    lead: (id: string, action: 'confirm' | 'propose' | 'decline' | 'done', body?: { date: string; slot: string }) => http.post<Viewing>(`/agent/leads/${id}/${action}`, body),
    stats: () => http.get<AgentStats>('/agent/stats'),
  },
};
