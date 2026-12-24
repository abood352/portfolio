/**
 * Wire types — the JSON shapes the API returns (mock and real). docs/api-contract.md is written from this file.
 * Dates are local Saudi dates `YYYY-MM-DD`; a "night" is named by the date it starts on.
 */
import type { Localized } from '@pf/core/react/i18n';
export type { Page } from '@pf/core/http';

export type L = Localized;
export type Category = 'chalet' | 'resthouse' | 'camp' | 'farm' | 'apartment';
export type Audience = 'families' | 'singles' | 'any';
export type Policy = 'flexible' | 'moderate' | 'strict';
export type Amenity =
  | 'privatePool'
  | 'heatedPool'
  | 'kidsPool'
  | 'football'
  | 'volleyball'
  | 'trampoline'
  | 'bbq'
  | 'firepit'
  | 'outdoorMajlis'
  | 'indoorMajlis'
  | 'womenSection'
  | 'kitchen'
  | 'wifi'
  | 'screen'
  | 'parking'
  | 'view';
export type Payment = 'mada' | 'applepay' | 'tabby';

export interface Destination {
  id: string;
  name: L;
  /** short mood line for the home page */
  blurb: L;
  count: number;
}

export interface HostCard {
  id: string;
  name: string;
  superhost: boolean;
  /** median minutes to answer a request */
  responseMins: number;
  joined: string;
}

export interface UnitSummary {
  id: string;
  slug: string;
  title: L;
  category: Category;
  city: string;
  cityName: L;
  area: L;
  rating: number;
  reviews: number;
  guests: number;
  bedrooms: number;
  pool: 'private' | 'shared' | null;
  audience: Audience;
  instantBook: boolean;
  /** cheapest night in the next 30 days */
  fromPrice: number;
  weekday: number;
  weekend: number;
  /** when the query had dates: nights × prices + cleaning (before VAT); null otherwise */
  stayTotal: number | null;
  palette: [string, string];
  badges: ('superhost' | 'new' | 'deal')[];
  favorite: boolean;
}

export interface Unit extends UnitSummary {
  description: L;
  beds: number;
  baths: number;
  amenities: Amenity[];
  rules: { checkIn: string; checkOut: string; minNights: number; events: boolean; pets: boolean };
  cleaningFee: number;
  /** refundable damage deposit (تأمين) held at check-in */
  deposit: number;
  policy: Policy;
  host: HostCard;
  ratingBreakdown: { cleanliness: number; accuracy: number; location: number; value: number };
  licence: string;
}

export interface CalendarDay {
  date: string;
  price: number;
  available: boolean;
  /** why a day is not available */
  reason?: 'booked' | 'blocked' | 'past';
  weekend: boolean;
  /** host set a custom price for this date */
  custom?: boolean;
  /** host view only */
  bookingId?: string;
}

export interface Quote {
  unitId: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  nights: { date: string; price: number; weekend: boolean }[];
  subtotal: number;
  /** 10% off 7+ nights */
  discount: number;
  coupon: { code: string; amount: number } | null;
  cleaning: number;
  vat: number;
  total: number;
  deposit: number;
  /** total in four Tabby instalments */
  instalment: number;
}

export type BookingStatus = 'pending' | 'confirmed' | 'declined' | 'cancelled' | 'completed';

export interface Booking {
  id: string;
  code: string;
  unit: Pick<UnitSummary, 'id' | 'slug' | 'title' | 'category' | 'cityName' | 'area' | 'palette'> & { checkInTime: string; checkOutTime: string; policy: Policy; hostName: string };
  guest: { id: string; name: string; phone: string };
  checkIn: string;
  checkOut: string;
  guests: number;
  quote: Quote;
  payment: Payment;
  note: string;
  status: BookingStatus;
  /** shown from 12:00 on the check-in day */
  accessCode: string | null;
  accessFrom: string;
  refund: number | null;
  review: { rating: number; text: string; at: string } | null;
  createdAt: string;
  /** taken outside the app (phone / WhatsApp) and entered by the host */
  external?: boolean;
  /** deposit (عربون) already received for an external booking */
  paid?: number;
}

export interface Review {
  id: string;
  name: string;
  rating: number;
  text: L;
  at: string;
  stay: L;
}

export interface User {
  id: string;
  name: string;
  phone: string;
  role: 'guest' | 'host';
  createdAt: string;
}

export interface UnitQuery {
  city?: string;
  category?: Category[];
  checkIn?: string;
  checkOut?: string;
  guests?: number;
  pool?: 'private' | 'any';
  audience?: Audience;
  amenities?: Amenity[];
  maxPrice?: number;
  instant?: boolean;
  sort?: 'recommended' | 'price_asc' | 'price_desc' | 'rating';
  page?: number;
  limit?: number;
}

export interface HostStats {
  revenueMonth: number;
  revenuePrev: number;
  occupancy: number;
  /** next 30 days */
  nightsBooked: number;
  pending: number;
  rating: number;
  upcoming: Booking[];
  monthly: { month: string; revenue: number }[];
}

export interface HostUnit extends UnitSummary {
  cleaningFee: number;
  occupancy30: number;
}
