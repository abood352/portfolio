/**
 * Wire types: the JSON shapes the API returns (mock and real).
 * Instants are ISO strings with an offset (events carry +03:00, Riyadh); money is SAR with at most 2 decimals.
 * Seat refs are `<sectionId>.<row>-<n>` (see venues.ts).
 */
import type { Localized } from '@pf/core/react/i18n';
import type { City, PriceTier, Venue, VenueKind } from './venues';
export type { Page } from '@pf/core/http';
export type { City, PriceTier, Venue, VenueKind };

export type L = Localized;
export type Role = 'fan' | 'organizer';
export type Category = 'concert' | 'football' | 'comedy' | 'theatre' | 'family' | 'esports' | 'festival' | 'heritage';
export type EventStatus = 'on_sale' | 'sold_out' | 'coming_soon' | 'cancelled' | 'paused';
export type AgeRule = 'all' | '12+' | '18+';
/** who is buying: family sections only sell to `families` */
export type Group = 'adults' | 'families';
export type PayMethod = 'mada' | 'applepay' | 'visa';
/** f free, h held (by someone else), s sold, m held by me */
export type SeatState = 'f' | 'h' | 's' | 'm';

export interface User {
  id: string;
  name: string;
  phone: string;
  role: Role;
  /** the organizer company an organizer account belongs to */
  organizerId: string | null;
  organizerName?: L;
  idLast4?: string;
  createdAt: string;
}

/* ───────── events ───────── */

export interface VenueRef {
  id: string;
  name: L;
  city: City;
  kind: VenueKind;
}

export interface EventSummary {
  id: string;
  slug: string;
  title: L;
  category: Category;
  city: City;
  venue: VenueRef;
  startsAt: string;
  doorsAt: string;
  durationMin: number;
  performers: L[];
  ageRule: AgeRule;
  /** the effective status: coming_soon turns on_sale by itself at onSaleAt; sold_out when nothing is left */
  status: EventStatus;
  /** the event has already finished: nothing can be bought, whatever the status says */
  ended?: boolean;
  onSaleAt: string;
  /** a hot event sells through a virtual queue */
  hot: boolean;
  palette: [string, string];
  /** cheapest ticket, SAR (0 when nothing is priced) */
  minPrice: number;
  /** 0..1 share of capacity still free */
  freeShare: number;
}

export interface Tier {
  id: string;
  /** 1 = best; matches the `--tier-N` colour and Section.priceTier */
  n: PriceTier;
  name: L;
  /** SAR, VAT included */
  price: number;
  sections: string[];
  capacity: number;
  free: number;
}

export interface EventDetail extends EventSummary {
  description: L;
  languages: ('ar' | 'en')[];
  maxPerOrder: number;
  serviceFeePct: number;
  vatPct: number;
  /** ticket prices include VAT; the service fee has VAT added on top */
  pricesIncludeVat: true;
  tiers: Tier[];
  /** hours before the start until which a refund is possible */
  refundCutoffHours: number;
  organizerName: L;
}

export interface Availability {
  eventId: string;
  total: { capacity: number; free: number };
  sections: { id: string; capacity: number; free: number }[];
  tiers: { id: string; capacity: number; free: number }[];
  /** only with ?section= : free seats per row */
  rows?: { label: string; seats: number; free: number }[];
}

export interface SectionSeats {
  eventId: string;
  sectionId: string;
  /** one char per seat in the section's seat order (SeatState); empty for standing zones */
  states: string;
}

/* ───────── holds, quotes, best available ───────── */

export interface HoldWarning {
  code: 'ORPHAN_SEAT';
  seats: string[];
}
export interface GaPick {
  sectionId: string;
  qty: number;
}
export interface HoldBody {
  eventId: string;
  /** seat refs; empty for a standing-zone hold */
  seats: string[];
  ga?: GaPick | null;
  group: Group;
}
export interface HoldLine {
  tierId: string;
  tierName: L;
  count: number;
  unit: number;
  amount: number;
}
export interface Hold {
  id: string;
  eventId: string;
  seats: string[];
  ga: GaPick | null;
  group: Group;
  /** epoch ms */
  expiresAt: number;
  createdAt: number;
  lines: HoldLine[];
  subtotal: number;
  warnings: HoldWarning[];
  /** epoch ms on the server clock when the response was built (clients derive their clock offset from it) */
  serverNow: number;
}

export interface QuoteBody {
  holdId: string;
  promo?: string;
}
export interface Quote {
  holdId: string;
  promo: string | null;
  lines: HoldLine[];
  subtotal: number;
  fee: number;
  feeVat: number;
  discount: number;
  total: number;
  vatIncluded: number;
  feePct: number;
  vatPct: number;
}

export interface BestBody {
  count: number;
  tierId?: string;
  sectionId?: string;
  group: Group;
  accessible?: boolean;
}
export interface BestResult {
  seats: string[];
  ga: GaPick | null;
  /** the seats are in two neighbouring rows rather than one */
  split: boolean;
  tierId: string;
  sectionId: string;
  price: number;
}

/* ───────── orders & tickets ───────── */

export interface Holder {
  name: string;
  idLast4: string;
}
export interface OrderBody {
  holdId: string;
  holders: Holder[];
  payment: PayMethod;
  promo?: string;
  contactPhone: string;
}

export interface SeatInfo {
  ref: string;
  sectionId: string;
  sectionName: L;
  row: string;
  n: number;
}
export type TicketStatus = 'valid' | 'used' | 'refunded';
export interface TransferView {
  id: string;
  ticketId: string;
  status: 'pending' | 'accepted' | 'declined' | 'cancelled';
  toName: string;
  toPhone: string;
  fromName: string;
  createdAt: string;
}
export interface Ticket {
  id: string;
  code: string;
  orderId: string;
  event: EventSummary;
  /** null for standing zones */
  seat: SeatInfo | null;
  sectionId: string;
  sectionName: L;
  tierId: string;
  gate: string;
  holderName: string;
  status: TicketStatus;
  usedAt?: string;
  /** SAR price of this ticket (VAT included) */
  price: number;
  /** this ticket came to the user through a transfer */
  transferredFrom?: string;
  transfer?: TransferView;
}
export interface TicketWithQr extends Ticket {
  qr: { payload: string; windowSeconds: number; secondsLeft: number; expiresAt: number };
}

export interface Order {
  id: string;
  code: string;
  event: EventSummary;
  createdAt: string;
  status: 'paid' | 'refunded';
  group: Group;
  payment: PayMethod;
  promo: string | null;
  contactPhone: string;
  lines: HoldLine[];
  subtotal: number;
  fee: number;
  feeVat: number;
  discount: number;
  total: number;
  vatIncluded: number;
  tickets: Ticket[];
  /** `reason: 'event_cancelled'` means the full total (service fee included) was returned */
  refund: { amount: number; at: string; reason?: 'event_cancelled' } | null;
  /** can the order still be refunded right now, and until when (ISO) */
  refundable: boolean;
  refundUntil: string;
}

/* ───────── queue ───────── */

export interface QueueState {
  ticket: number;
  position: number;
  etaSeconds: number;
  status: 'waiting' | 'ready' | 'expired';
  /** epoch ms: the 10-minute window to start buying once ready */
  readyUntil?: number;
  /** epoch ms on the server clock when the response was built */
  serverNow: number;
}

/* ───────── organizer ───────── */

export interface OrgEventRow extends EventSummary {
  capacity: number;
  sold: number;
  revenue: number;
}
export interface OrgStats {
  eventId: string;
  status: EventStatus;
  capacity: number;
  sold: number;
  held: number;
  revenue: number;
  bySection: { sectionId: string; capacity: number; sold: number }[];
  /** last 14 days of sales, oldest first */
  byDay: { date: string; sold: number }[];
  byTier: { tierId: string; capacity: number; sold: number; revenue: number }[];
}
export interface OrgSeatMap {
  eventId: string;
  /** per section: one char per seat (f / h / s, or u for checked in); standing zones have an empty string */
  sections: Record<string, string>;
  ga: Record<string, { capacity: number; sold: number; held: number }>;
}
export type ScanResult = 'valid' | 'already_used' | 'wrong_gate' | 'wrong_event' | 'invalid' | 'expired_qr' | 'refunded';
export interface ScanBody {
  eventId: string;
  gate: string;
  payload?: string;
  code?: string;
}
export interface ScanLog {
  id: string;
  eventId: string;
  gate: string;
  at: string;
  result: ScanResult;
  code?: string;
  holderName?: string;
  sectionId?: string;
}
export interface ScanOutcome {
  result: ScanResult;
  ticket?: { id: string; code: string; holderName: string; seat: string | null; sectionId: string; sectionName: L; gate: string; usedAt?: string };
}
export interface Checkins {
  eventId: string;
  total: number;
  sold: number;
  byGate: { gate: string; count: number }[];
  last: ScanLog[];
}

export interface IncomingTransfer extends TransferView {
  ticket: Ticket;
}

/** Demo helper for the gate-scanner simulator: real tickets of the event (and one of another event) to "scan". */
export interface DemoTicket {
  id: string;
  code: string;
  eventId: string;
  status: TicketStatus;
  gate: string;
  sectionId: string;
  seat: string | null;
}
export interface DemoTickets {
  tickets: DemoTicket[];
  other: DemoTicket | null;
}
