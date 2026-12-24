import { signMockToken } from '@pf/core/auth';
import { createDb, newId, type MockDb } from '@pf/core/db';
import { createMockServer, fail, paginate, q1, type MockRequest } from '@pf/core/mock';
import { invalidate } from '@pf/core/react/query';
import { bitCount, bitGet, bitSet, emptyBits } from '../api/bits';
import { eventTiers, holdLines, priceOf, venueOf, type EventRecord } from '../api/catalog';
import { now } from '../api/clock';
import { HOLD_MINUTES, promoDiscount, REFUND_CUTOFF_HOURS, SERVICE_FEE_PCT, totals, VAT_PCT } from '../api/pricing';
import { qrFor, QR_WINDOW_MS, qrSecondsLeft, parseQr, verifyQr } from '../api/qr';
import { bestAvailable, missingCompanions, orphanSeats, type Inventory } from '../api/seats';
import type {
  Availability,
  BestBody,
  BestResult,
  Checkins,
  DemoTickets,
  DemoTicket,
  EventDetail,
  EventStatus,
  EventSummary,
  GaPick,
  Group,
  Hold,
  HoldBody,
  HoldWarning,
  IncomingTransfer,
  Order,
  OrgEventRow,
  OrgSeatMap,
  OrgStats,
  Quote,
  QueueState,
  ScanBody,
  ScanLog,
  ScanOutcome,
  SeatState,
  SectionSeats,
  Ticket,
  TicketWithQr,
  TransferView,
  User,
} from '../api/types';
import { addDays, normalize, riyadhDate, round2, today } from '../api/util';
import { getVenue, locateSeat, rowStarts, sectionOf, seatRef, type Section, type Venue } from '../api/venues';
import { demoAccounts, makeCode, ORGANIZERS, recordSale, seed, SEED_VERSION, type Db, type DbHold, type DbOrder, type DbTicket, type DbTransfer, type DbUser, type EventInv } from './seed';

/**
 * Sada's simulated backend, same conventions as the other apps: `fail(status, CODE, message, details)` for errors,
 * phone + one-time code (1234) for sign-in, `auth` role arrays per route (`fan`, `organizer`).
 *
 * Time is `now()` from api/clock (so a script can fast-forward). Holds expire lazily: every read ignores holds past
 * their expiry and every write sweeps them, so a seat is free again the moment its hold lapses.
 *
 * The database is refreshed when the day changes (`refreshDemo`): events, demo accounts and their orders are rebuilt
 * relative to the new day while visitor-created accounts, orders, tickets and transfers are kept.
 */
let db: MockDb<Db>;

export async function createSadaServer() {
  db = createDb<Db>('sada', SEED_VERSION, seed);
  refreshDemo();
  db.onExternalChange(() => invalidate(''));
  return createMockServer(routes);
}

export function resetSadaDb() {
  db?.reset();
}

export { demoAccounts };

const isDemoId = (id: string) => id.startsWith('u-demo') || id.startsWith('u-seed');

/** Rebuilds the demo for a new day, keeping what visitors created (see the header comment). */
function refreshDemo() {
  if (db.data.seededOn === today()) return;
  const fresh = seed();
  const old = db.data;
  const visitors = new Set(old.users.filter((u) => !isDemoId(u.id)).map((u) => u.id));
  const keepTickets = old.tickets.filter((t) => visitors.has(t.ownerId) || visitors.has(old.orders.find((o) => o.id === t.orderId)?.userId ?? ''));
  const ticketIds = new Set(keepTickets.map((t) => t.id));
  const keepOrders = old.orders.filter((o) => visitors.has(o.userId) || o.ticketIds.some((id) => ticketIds.has(id)));
  const orderIds = new Set(keepOrders.map((o) => o.id));
  const keepTransfers = old.transfers.filter((t) => ticketIds.has(t.ticketId) && (visitors.has(t.fromUserId) || t.status === 'pending'));
  fresh.users.push(...old.users.filter((u) => visitors.has(u.id)));
  fresh.tickets = fresh.tickets.filter((t) => !ticketIds.has(t.id)).concat(keepTickets);
  fresh.orders = fresh.orders.filter((o) => !orderIds.has(o.id)).concat(keepOrders);
  fresh.transfers = fresh.transfers.filter((t) => !keepTransfers.some((k) => k.id === t.id)).concat(keepTransfers);
  fresh.holds = old.holds.filter((h) => visitors.has(h.userId) && h.expiresAt > now() && fresh.events.some((e) => e.id === h.eventId));
  fresh.queue = old.queue.filter((q) => visitors.has(q.userId) && fresh.events.some((e) => e.id === q.eventId));
  fresh.seq = Math.max(fresh.seq, old.seq);
  // the kept sales occupy their seats again (the pre-sale itself is deterministic, so they never collide with it)
  for (const t of keepTickets) {
    if (t.status === 'refunded') continue;
    const ev = fresh.events.find((e) => e.id === t.eventId);
    if (!ev) continue;
    const venue = venueOf(ev);
    const inv = (fresh.inv[ev.id] ??= { sold: {}, ga: {} });
    if (t.seat) {
      const loc = locateSeat(venue, t.seat);
      if (loc) inv.sold[loc.section.id] = bitSet(inv.sold[loc.section.id] ?? emptyBits(loc.section.capacity), loc.idx, true);
    } else inv.ga[t.sectionId] = (inv.ga[t.sectionId] ?? 0) + 1;
  }
  db.commit((d) => Object.assign(d, fresh));
}

const AUTH = { auth: true as const };
const FAN = { auth: ['fan'] as string[] };
const ORG = { auth: ['organizer'] as string[] };

const nowIso = () => new Date(now()).toISOString();
const userOf = (req: MockRequest) => db.data.users.find((u) => u.id === req.user!.sub) ?? fail(401, 'UNAUTHENTICATED', 'Gone');
const publicUser = ({ ...u }: DbUser): User => ({ ...u, organizerName: ORGANIZERS.find((o) => o.id === u.organizerId)?.name });

/* ───────── events & inventory ───────── */

const EMPTY_INV: EventInv = { sold: {}, ga: {} };
const invOf = (eventId: string) => db.data.inv[eventId] ?? EMPTY_INV;
const eventRec = (key: string) => db.data.events.find((e) => e.id === key || e.slug === key) ?? fail(404, 'EVENT_NOT_FOUND', 'No such event');
const endsAt = (ev: EventRecord) => new Date(ev.startsAt).getTime() + ev.durationMin * 60e3;
/** tickets one person may own for a single event, across orders */
const MAX_PER_USER_EVENT = 12;
const isPast = (ev: EventRecord) => endsAt(ev) < now();
const activeHolds = (eventId: string) => db.data.holds.filter((h) => h.eventId === eventId && h.expiresAt > now());

/** drops lapsed holds (writes call this first; reads simply ignore them via activeHolds) */
function sweep() {
  if (db.data.holds.some((h) => h.expiresAt <= now())) db.commit((d) => void (d.holds = d.holds.filter((h) => h.expiresAt > now())));
}

const sectionSold = (inv: EventInv, sec: Section) => (sec.kind === 'ga' ? (inv.ga[sec.id] ?? 0) : bitCount(inv.sold[sec.id] ?? ''));
const capacityOf = (ev: EventRecord, venue: Venue) => venue.sections.filter((s) => priceOf(ev, s) > 0).reduce((a, s) => a + s.capacity, 0);
const soldOf = (ev: EventRecord, venue: Venue) => venue.sections.reduce((a, s) => a + sectionSold(invOf(ev.id), s), 0);

/** the effective status: coming_soon opens by itself, and a sold-out house reads as sold out */
function statusOf(ev: EventRecord, venue = venueOf(ev)): EventStatus {
  if (ev.status === 'coming_soon') return now() >= Date.parse(ev.onSaleAt) ? 'on_sale' : 'coming_soon';
  if (ev.status === 'on_sale' && soldOf(ev, venue) >= capacityOf(ev, venue)) return 'sold_out';
  return ev.status;
}

interface EventInventory extends Inventory {
  /** held standing places of a zone (other buyers' holds only when `forUser` was given) */
  gaHeld(sectionId: string): number;
  heldCount(sectionId: string): number;
}

/**
 * Seat state for one event. With `forUser`, that user's own hold is shown as `m` (mine); with `ignoreMine` it is
 * treated as free instead, which is how a re-hold sees the world (the new hold replaces the old one).
 */
function inventoryOf(ev: EventRecord, forUser?: string, ignoreMine = false): EventInventory {
  const venue = venueOf(ev);
  const inv = invOf(ev.id);
  const held = new Map<string, Map<number, string>>();
  const gaHeld = new Map<string, number>();
  for (const h of activeHolds(ev.id)) {
    if (ignoreMine && h.userId === forUser) continue;
    for (const ref of h.seats) {
      const loc = locateSeat(venue, ref);
      if (!loc) continue;
      if (!held.has(loc.section.id)) held.set(loc.section.id, new Map());
      held.get(loc.section.id)!.set(loc.idx, h.userId);
    }
    if (h.ga) gaHeld.set(h.ga.sectionId, (gaHeld.get(h.ga.sectionId) ?? 0) + h.ga.qty);
  }
  return {
    state(sectionId, idx): SeatState {
      if (bitGet(inv.sold[sectionId] ?? '', idx)) return 's';
      const by = held.get(sectionId)?.get(idx);
      return by ? (by === forUser ? 'm' : 'h') : 'f';
    },
    gaHeld: (id) => gaHeld.get(id) ?? 0,
    heldCount: (id) => held.get(id)?.size ?? 0,
  };
}

const freeIn = (ev: EventRecord, sec: Section, inv: EventInventory) => Math.max(0, sec.capacity - sectionSold(invOf(ev.id), sec) - (sec.kind === 'ga' ? inv.gaHeld(sec.id) : inv.heldCount(sec.id)));

const venueRef = (v: Venue) => ({ id: v.id, name: v.name, city: v.city, kind: v.kind });

function summary(ev: EventRecord): EventSummary {
  const venue = venueOf(ev);
  const cap = capacityOf(ev, venue);
  const prices = ev.prices.filter((x) => x > 0);
  return {
    id: ev.id,
    slug: ev.slug,
    title: ev.title,
    category: ev.category,
    city: venue.city,
    venue: venueRef(venue),
    startsAt: ev.startsAt,
    doorsAt: ev.doorsAt,
    durationMin: ev.durationMin,
    performers: ev.performers,
    ageRule: ev.ageRule,
    status: statusOf(ev, venue),
    ended: isPast(ev),
    onSaleAt: ev.onSaleAt,
    hot: ev.hot,
    palette: ev.palette,
    minPrice: prices.length ? Math.min(...prices) : 0,
    freeShare: cap ? round2(Math.max(0, cap - soldOf(ev, venue)) / cap) : 0,
  };
}

function detail(ev: EventRecord): EventDetail {
  const venue = venueOf(ev);
  const inv = inventoryOf(ev);
  return {
    ...summary(ev),
    description: ev.description,
    languages: ev.languages,
    maxPerOrder: ev.maxPerOrder,
    serviceFeePct: ev.serviceFeePct,
    vatPct: VAT_PCT,
    pricesIncludeVat: true,
    refundCutoffHours: REFUND_CUTOFF_HOURS,
    organizerName: ORGANIZERS.find((o) => o.id === ev.organizerId)!.name,
    tiers: eventTiers(ev, venue).map((t) => ({ ...t, free: t.sections.reduce((a, id) => a + freeIn(ev, sectionOf(venue, id)!, inv), 0) })),
  };
}

/* ───────── holds ───────── */

const holdsView = (h: DbHold, warnings: HoldWarning[] = []): Hold => {
  const ev = eventRec(h.eventId);
  const lines = holdLines(ev, h.seats, h.ga);
  return { id: h.id, eventId: h.eventId, seats: h.seats, ga: h.ga, group: h.group, expiresAt: h.expiresAt, createdAt: h.createdAt, lines, subtotal: round2(lines.reduce((a, l) => a + l.amount, 0)), warnings, serverNow: now() };
};

function ownHold(req: MockRequest, id: string): DbHold {
  const h = db.data.holds.find((x) => x.id === id);
  if (h && h.userId !== req.user!.sub) return fail(404, 'HOLD_NOT_FOUND', 'No such hold');
  if (!h || h.expiresAt <= now()) return fail(410, 'HOLD_EXPIRED', 'This hold has expired');
  if (h.userId !== req.user!.sub) return fail(404, 'HOLD_NOT_FOUND', 'No such hold');
  return h;
}

/* ───────── queue ───────── */

const QUEUE_RATE = 400; // positions per minute
const QUEUE_WINDOW_MS = 10 * 60e3;

function queueState(q: { ticket: number; joinedAt: number; startPos: number }): QueueState {
  const elapsed = now() - q.joinedAt;
  const position = Math.max(0, q.startPos - Math.floor((elapsed * QUEUE_RATE) / 60e3));
  const readyAt = q.joinedAt + Math.ceil((q.startPos / QUEUE_RATE) * 60e3);
  const ready = position === 0;
  const expired = ready && now() > readyAt + QUEUE_WINDOW_MS;
  return {
    ticket: q.ticket,
    position,
    etaSeconds: Math.ceil((position / QUEUE_RATE) * 60),
    status: expired ? 'expired' : ready ? 'ready' : 'waiting',
    readyUntil: ready ? readyAt + QUEUE_WINDOW_MS : undefined,
    serverNow: now(),
  };
}
const queueOf = (eventId: string, userId: string) => db.data.queue.find((q) => q.eventId === eventId && q.userId === userId);

/* ───────── tickets, orders, transfers ───────── */

const ticketRec = (id: string) => db.data.tickets.find((t) => t.id === id) ?? fail(404, 'TICKET_NOT_FOUND', 'No such ticket');

function transferView(t: DbTransfer): TransferView {
  return { id: t.id, ticketId: t.ticketId, status: t.status, toName: t.toName, toPhone: t.toPhone, fromName: db.data.users.find((u) => u.id === t.fromUserId)?.name ?? '', createdAt: t.createdAt };
}
const pendingTransfer = (ticketId: string) => db.data.transfers.find((t) => t.ticketId === ticketId && t.status === 'pending');

function ticketView(t: DbTicket): Ticket {
  const ev = eventRec(t.eventId);
  const venue = venueOf(ev);
  const sec = sectionOf(venue, t.sectionId)!;
  const loc = t.seat ? locateSeat(venue, t.seat) : null;
  const pend = pendingTransfer(t.id);
  return {
    id: t.id,
    code: t.code,
    orderId: t.orderId,
    event: summary(ev),
    seat: loc ? { ref: t.seat!, sectionId: sec.id, sectionName: sec.name, row: loc.row, n: loc.n } : null,
    sectionId: sec.id,
    sectionName: sec.name,
    tierId: t.tierId,
    gate: sec.gate,
    holderName: t.holderName,
    status: t.status,
    usedAt: t.usedAt,
    price: t.price,
    transferredFrom: t.transferredFrom,
    transfer: pend ? transferView(pend) : undefined,
  };
}

const refundUntilMs = (ev: EventRecord) => new Date(ev.startsAt).getTime() - REFUND_CUTOFF_HOURS * 3600e3;
const transferredAway = (o: DbOrder) => db.data.tickets.some((t) => o.ticketIds.includes(t.id) && t.ownerId !== o.userId);

function orderView(o: DbOrder): Order {
  const ev = eventRec(o.eventId);
  const tickets = o.ticketIds.map((id) => db.data.tickets.find((t) => t.id === id)!).filter(Boolean);
  const { ticketIds: _t, userId: _u, eventId: _e, ...rest } = o;
  return {
    ...rest,
    event: summary(ev),
    tickets: tickets.map(ticketView),
    refundable: o.status === 'paid' && !transferredAway(o) && !tickets.some((t) => t.status === 'used') ? (ev.status === 'cancelled' || now() <= refundUntilMs(ev)) : false,
    refundUntil: new Date(refundUntilMs(ev)).toISOString(),
  };
}

/* ───────── routes ───────── */

const phoneOf = (raw: unknown) => {
  const phone = String(raw ?? '').replace(/[\s-]/g, '').replace(/^(00966|966|\+966)/, '0');
  return /^05\d{8}$/.test(phone) ? '+966' + phone.slice(1) : null;
};

const routes = {
  /* auth: phone + one-time code */
  'POST /auth/otp': ({ body }: MockRequest<{ phone: string }>) => {
    const e164 = phoneOf(body?.phone) ?? fail(422, 'VALIDATION', 'Saudi mobile required', { phone: 'INVALID' });
    const recent = db.data.otps.filter((o) => o.phone === e164 && o.expiresAt - 240_000 > now());
    if (recent.length >= 3) fail(429, 'RATE_LIMITED', 'Too many codes requested, try again in a minute');
    const otp = { requestId: newId('otp_'), phone: e164, code: '1234', expiresAt: now() + 300_000, attempts: 0 };
    db.commit((d) => {
      d.otps = d.otps.filter((o) => o.expiresAt > now());
      d.otps.push(otp);
    });
    return { requestId: otp.requestId, expiresIn: 300, devCode: otp.code, isNew: !db.data.users.some((u) => u.phone === e164) };
  },
  'POST /auth/verify': ({ body }: MockRequest<{ requestId: string; code: string; name?: string; idLast4?: string }>) => {
    const otp = db.data.otps.find((o) => o.requestId === body?.requestId) ?? fail(404, 'OTP_NOT_FOUND', 'Request a new code');
    if (otp.expiresAt < now()) fail(410, 'OTP_EXPIRED', 'Code expired');
    if (otp.attempts >= 5) fail(429, 'OTP_LOCKED', 'Too many attempts');
    if (otp.code !== String(body.code)) {
      db.commit(() => void otp.attempts++);
      fail(401, 'OTP_INVALID', 'Wrong code', { code: 'INVALID' });
    }
    let user = db.data.users.find((u) => u.phone === otp.phone);
    if (!user) {
      if (!body.name?.trim()) fail(422, 'VALIDATION', 'Name required for new accounts', { name: 'REQUIRED' });
      if (body.idLast4 && !/^\d{4}$/.test(body.idLast4)) fail(422, 'VALIDATION', 'The last 4 digits of the national ID', { idLast4: 'INVALID' });
      const u: DbUser = { id: newId('u-'), name: body.name!.trim(), phone: otp.phone, role: 'fan', organizerId: null, idLast4: body.idLast4 || undefined, createdAt: nowIso() };
      db.commit((d) => void d.users.push(u));
      user = u;
    }
    db.commit((d) => void (d.otps = d.otps.filter((o) => o.requestId !== otp.requestId)));
    return { token: signMockToken({ sub: user.id, role: user.role, name: user.name }), user: publicUser(user) };
  },
  'GET /auth/me': [(req: MockRequest) => publicUser(userOf(req)), AUTH],
  'POST /auth/logout': [() => null, AUTH],

  /* venues */
  'GET /venues/:id': ({ params }: MockRequest) => getVenue(params.id) ?? fail(404, 'VENUE_NOT_FOUND', 'No such venue'),

  /* events */
  'GET /events/featured': () => {
    const list = db.data.events.filter((e) => !isPast(e) && statusOf(e) === 'on_sale');
    const hot = list.filter((e) => e.hot);
    const soon = [...list].sort((a, b) => a.startsAt.localeCompare(b.startsAt)).filter((e) => !e.hot);
    return [...hot, ...soon].slice(0, 5).map(summary);
  },
  'GET /events': ({ query }: MockRequest) => {
    const city = q1(query.city);
    const category = q1(query.category);
    const date = q1(query.date);
    const status = q1(query.status);
    const priceMax = Number(q1(query.priceMax)) || 0;
    const tokens = normalize(q1(query.q) ?? '').split(' ').filter(Boolean);
    const td = today();
    let items = db.data.events.filter((e) => (['true', '1'].includes(q1(query.past) ?? '') ? isPast(e) : !isPast(e))).map((e) => ({ e, s: summary(e) }));
    items = items.filter(({ e, s }) => {
      if (city && s.city !== city) return false;
      if (category && s.category !== category) return false;
      if (status && s.status !== status) return false;
      if (priceMax && !(s.minPrice > 0 && s.minPrice <= priceMax)) return false;
      if (date) {
        const day = riyadhDate(Date.parse(e.startsAt));
        if (date === 'today' && day !== td) return false;
        if (date === 'tomorrow' && day !== addDays(td, 1)) return false;
        if (date === 'week' && !(day >= td && day <= addDays(td, 7))) return false;
        if (/^\d{4}-\d{2}-\d{2}$/.test(date) && day !== date) return false;
      }
      if (tokens.length) {
        const hay = normalize([s.title.ar, s.title.en, s.venue.name.ar, s.venue.name.en, s.city, ...s.performers.flatMap((p) => [p.ar, p.en])].join(' '));
        if (!tokens.every((t) => hay.includes(t))) return false;
      }
      return true;
    });
    const sort = q1(query.sort) ?? 'recommended';
    const rank = (s: EventSummary) => ({ on_sale: 0, paused: 1, coming_soon: 1, sold_out: 2, cancelled: 3 })[s.status];
    items.sort((a, b) =>
      sort === 'price' ? a.s.minPrice - b.s.minPrice || a.s.startsAt.localeCompare(b.s.startsAt)
      : sort === 'date' ? a.s.startsAt.localeCompare(b.s.startsAt)
      : rank(a.s) - rank(b.s) || Number(b.s.hot) - Number(a.s.hot) || a.s.startsAt.localeCompare(b.s.startsAt),
    );
    return paginate(items.map((i) => i.s), query, 12);
  },
  'GET /events/:id': ({ params }: MockRequest) => detail(eventRec(params.id)),
  'GET /events/:id/availability': ({ params, query }: MockRequest) => {
    const ev = eventRec(params.id);
    const venue = venueOf(ev);
    const inv = inventoryOf(ev);
    const sections = venue.sections.filter((s) => priceOf(ev, s) > 0).map((s) => ({ id: s.id, capacity: s.capacity, free: freeIn(ev, s, inv) }));
    const out: Availability = {
      eventId: ev.id,
      total: { capacity: sections.reduce((a, s) => a + s.capacity, 0), free: sections.reduce((a, s) => a + s.free, 0) },
      sections,
      tiers: eventTiers(ev, venue).map((t) => ({ id: t.id, capacity: t.capacity, free: sections.filter((s) => t.sections.includes(s.id)).reduce((a, s) => a + s.free, 0) })),
    };
    const sid = q1(query.section);
    if (sid) {
      const sec = sectionOf(venue, sid) ?? fail(404, 'SECTION_NOT_FOUND', 'No such section');
      out.rows = sec.rows.map((r, i) => {
        const base = rowStarts(sec)[i];
        let free = 0;
        for (let k = 0; k < r.seats; k++) if (inv.state(sec.id, base + k) === 'f') free++;
        return { label: r.label, seats: r.seats, free };
      });
    }
    return out;
  },
  'GET /events/:id/seats': ({ params, query, user }: MockRequest) => {
    const ev = eventRec(params.id);
    const venue = venueOf(ev);
    const sec = sectionOf(venue, q1(query.section) ?? '') ?? fail(404, 'SECTION_NOT_FOUND', 'No such section');
    const inv = inventoryOf(ev, user?.sub);
    let states = '';
    if (sec.kind === 'seats') for (let i = 0; i < sec.capacity; i++) states += inv.state(sec.id, i);
    return { eventId: ev.id, sectionId: sec.id, states } satisfies SectionSeats;
  },

  /* virtual queue (hot events) */
  'POST /events/:id/queue/join': [
    ({ params, user }: MockRequest) => {
      const ev = eventRec(params.id);
      if (!ev.hot) fail(409, 'QUEUE_NOT_NEEDED', 'This event has no queue');
      if (isPast(ev)) fail(409, 'EVENT_PAST', 'The event has ended');
      if (statusOf(ev) !== 'on_sale') fail(409, 'NOT_ON_SALE', 'Sales are not open');
      const mine = queueOf(ev.id, user!.sub);
      if (mine && queueState(mine).status !== 'expired') return queueState(mine);
      const ticket = Math.max(18399, ...db.data.queue.map((q) => q.ticket)) + 1;
      const entry = { eventId: ev.id, userId: user!.sub, ticket, joinedAt: now(), startPos: 1800 + ((ticket * 131) % 900) };
      db.commit((d) => {
        d.queue = d.queue.filter((q) => !(q.eventId === ev.id && q.userId === user!.sub));
        d.queue.push(entry);
      });
      return queueState(entry);
    },
    FAN,
  ],
  'GET /events/:id/queue/me': [
    ({ params, user }: MockRequest) => {
      const ev = eventRec(params.id);
      const mine = queueOf(ev.id, user!.sub) ?? fail(404, 'NOT_IN_QUEUE', 'Join the queue first');
      return queueState(mine);
    },
    FAN,
  ],

  /* best available */
  'POST /events/:id/best': [
    ({ params, body, user }: MockRequest<BestBody>) => {
      const ev = eventRec(params.id);
      const venue = venueOf(ev);
      if (isPast(ev)) fail(409, 'EVENT_PAST', 'The event has ended');
      if (statusOf(ev, venue) !== 'on_sale') fail(409, 'NOT_ON_SALE', 'Sales are not open');
      const count = Number(body?.count);
      if (!Number.isInteger(count) || count < 1) fail(422, 'VALIDATION', 'How many seats?', { count: 'INVALID' });
      if (count > ev.maxPerOrder) fail(422, 'MAX_SEATS', `At most ${ev.maxPerOrder} per order`, { max: String(ev.maxPerOrder) });
      const group: Group = body.group === 'families' ? 'families' : 'adults';
      const tiers = eventTiers(ev, venue);
      let sections = venue.sections.filter((s) => priceOf(ev, s) > 0);
      if (body.tierId) {
        const t = tiers.find((x) => x.id === body.tierId) ?? fail(422, 'VALIDATION', 'Unknown price class', { tierId: 'INVALID' });
        sections = sections.filter((s) => t.sections.includes(s.id));
      }
      if (body.sectionId) {
        const s = sections.find((x) => x.id === body.sectionId) ?? fail(422, 'VALIDATION', 'Unknown section', { sectionId: 'INVALID' });
        sections = [s];
      }
      const inv = inventoryOf(ev, user!.sub, true);
      const seatedSections = sections.filter((s) => s.kind === 'seats');
      const result = (sectionId: string, seats: string[], ga: GaPick | null, split: boolean): BestResult => {
        const lines = holdLines(ev, seats, ga);
        return { seats, ga, split, sectionId, tierId: lines[0].tierId, price: round2(lines.reduce((a, l) => a + l.amount, 0)) };
      };
      if (seatedSections.length) {
        const pick = bestAvailable(venue, seatedSections, inv, count, group, !!body.accessible);
        if (!pick) return fail(409, 'NO_ADJACENT_SEATS', 'No seats together for this group', { count: String(count) });
        return result(pick.sectionId, pick.seats, null, pick.split);
      }
      const zone = sections
        .filter((s) => s.kind === 'ga' && (s.audience !== 'families' || group === 'families') && freeIn(ev, s, inv) >= count)
        .sort((a, b) => (group === 'families' ? Number(b.audience === 'families') - Number(a.audience === 'families') : 0) || a.rank - b.rank)[0];
      if (!zone) fail(409, 'NO_ADJACENT_SEATS', 'Not enough places left', { count: String(count) });
      return result(zone.id, [], { sectionId: zone.id, qty: count }, false);
    },
    FAN,
  ],

  /* holds */
  'POST /holds': [
    ({ body, user }: MockRequest<HoldBody>) => {
      sweep();
      const ev = eventRec(String(body?.eventId));
      const venue = venueOf(ev);
      if (isPast(ev)) fail(409, 'EVENT_PAST', 'The event has ended');
      if (statusOf(ev, venue) !== 'on_sale') fail(409, 'NOT_ON_SALE', 'Sales are not open for this event', { status: statusOf(ev, venue) });
      if (ev.hot) {
        const q = queueOf(ev.id, user!.sub);
        if (!q || queueState(q).status !== 'ready') fail(403, 'QUEUE_REQUIRED', 'Join the queue and wait for your turn');
      }
      const group: Group = body.group === 'families' ? 'families' : 'adults';
      const seats = Array.isArray(body.seats) ? body.seats : [];
      if (!seats.every((s) => typeof s === 'string')) fail(422, 'VALIDATION', 'Invalid seats', { seats: 'INVALID' });
      const ga = body.ga ?? null;
      if (seats.length && ga) fail(422, 'VALIDATION', 'Choose seats or a standing zone, not both', { seats: 'MIXED' });
      const count = ga ? Number(ga.qty) : seats.length;
      if (!Number.isInteger(count) || count < 1) fail(422, 'VALIDATION', 'Choose at least one seat', { seats: 'REQUIRED' });
      if (count > ev.maxPerOrder) fail(422, 'MAX_SEATS', `At most ${ev.maxPerOrder} per order`, { max: String(ev.maxPerOrder) });
      // a new hold replaces the user's old one, so only tickets already bought count towards the per-event cap
      const bought = db.data.orders.filter((o) => o.userId === user!.sub && o.eventId === ev.id && o.status !== 'refunded').reduce((n, o) => n + o.ticketIds.length, 0);
      if (bought + count > MAX_PER_USER_EVENT) fail(422, 'MAX_SEATS', `At most ${MAX_PER_USER_EVENT} per person for one event`, { max: String(MAX_PER_USER_EVENT), limit: String(MAX_PER_USER_EVENT), owned: String(bought) });
      if (new Set(seats).size !== seats.length) fail(422, 'VALIDATION', 'A seat was chosen twice', { seats: 'DUPLICATE' });

      const inv = inventoryOf(ev, user!.sub, true);
      const familySection = (sec: Section) => {
        if (sec.audience === 'families' && group !== 'families') fail(422, 'FAMILY_ONLY', 'This section is for families only', { group: 'FAMILIES_REQUIRED', section: sec.id });
      };
      const warnings: HoldWarning[] = [];
      if (ga) {
        const sec = sectionOf(venue, ga.sectionId);
        if (!sec || sec.kind !== 'ga' || priceOf(ev, sec) <= 0) fail(422, 'INVALID_SEAT', 'Not a standing zone of this venue', { sectionId: String(ga.sectionId) });
        familySection(sec!);
        if (freeIn(ev, sec!, inv) < count) fail(409, 'ZONE_FULL', 'Not enough places left in this zone', { taken: sec!.id });
      } else {
        const located = seats.map((ref) => locateSeat(venue, ref) ?? fail(422, 'INVALID_SEAT', 'This seat is not in the event\'s venue', { seat: ref }));
        located.forEach((l) => {
          if (priceOf(ev, l.section) <= 0) fail(422, 'INVALID_SEAT', 'This seat is not on sale', { seat: seatRef(l.section.id, l.row, l.n) });
          familySection(l.section);
        });
        const lonely = missingCompanions(venue, seats);
        if (lonely.length) fail(422, 'NEEDS_COMPANION', 'A wheelchair space needs a companion seat next to it in the same booking', { seat: lonely.join(',') });
        const taken = located.filter((l) => inv.state(l.section.id, l.idx) !== 'f').map((l) => seatRef(l.section.id, l.row, l.n));
        if (taken.length) fail(409, 'SEAT_TAKEN', 'Some of these seats were just taken', { taken: taken.join(',') });
        const orphans = orphanSeats(venue, inv, seats);
        if (orphans.length) warnings.push({ code: 'ORPHAN_SEAT', seats: orphans });
      }
      const hold: DbHold = { id: newId('h-'), eventId: ev.id, userId: user!.sub, seats: ga ? [] : seats, ga: ga ? { sectionId: ga.sectionId, qty: count } : null, group, createdAt: now(), expiresAt: now() + HOLD_MINUTES * 60e3 };
      db.commit((d) => {
        d.holds = d.holds.filter((h) => !(h.userId === user!.sub && h.eventId === ev.id));
        d.holds.push(hold);
      });
      return holdsView(hold, warnings);
    },
    FAN,
  ],
  'GET /holds/:id': [(req: MockRequest) => holdsView(ownHold(req, req.params.id)), FAN],
  'DELETE /holds/:id': [
    (req: MockRequest) => {
      sweep();
      const h = ownHold(req, req.params.id);
      db.commit((d) => void (d.holds = d.holds.filter((x) => x.id !== h.id)));
      return null;
    },
    FAN,
  ],

  /* quote & checkout */
  'POST /quote': [
    (req: MockRequest<{ holdId: string; promo?: string }>) => {
      sweep();
      const h = ownHold(req, String(req.body?.holdId));
      const ev = eventRec(h.eventId);
      const lines = holdLines(ev, h.seats, h.ga);
      const subtotal = round2(lines.reduce((a, l) => a + l.amount, 0));
      let discount = 0;
      let promo: string | null = null;
      if (req.body.promo?.trim()) {
        const r = promoDiscount(req.body.promo, subtotal, ev.category);
        if (!r.ok) fail(422, 'PROMO_INVALID', 'This promo code cannot be used', { promo: r.reason });
        else {
          discount = r.discount;
          promo = r.code;
        }
      }
      const q: Quote = { holdId: h.id, promo, lines, ...totals(subtotal, discount), feePct: SERVICE_FEE_PCT, vatPct: VAT_PCT };
      return q;
    },
    FAN,
  ],
  'POST /orders': [
    (req: MockRequest<{ holdId: string; holders: { name: string; idLast4: string }[]; payment: string; promo?: string; contactPhone: string }>) => {
      sweep();
      const { body } = req;
      const h = ownHold(req, String(body?.holdId));
      const ev = eventRec(h.eventId);
      const count = h.ga ? h.ga.qty : h.seats.length;
      const errors: Record<string, string> = {};
      const holders = Array.isArray(body.holders) ? body.holders : [];
      if (holders.length !== count) errors.holders = 'COUNT';
      else if (holders.some((x) => typeof x?.name !== 'string' || x.name.trim().length < 2)) errors.holders = 'NAME_REQUIRED';
      else if (holders.some((x) => !/^\d{4}$/.test(String(x.idLast4 ?? '')))) errors.holders = 'ID_REQUIRED';
      if (!['mada', 'applepay', 'visa'].includes(body.payment)) errors.payment = 'INVALID';
      const phone = phoneOf(body.contactPhone);
      if (!phone) errors.contactPhone = 'INVALID';
      if (Object.keys(errors).length) fail(422, 'VALIDATION', 'Check the highlighted fields', errors);
      if (isPast(ev)) fail(409, 'EVENT_PAST', 'The event has ended');
      if (statusOf(ev) !== 'on_sale') fail(409, 'NOT_ON_SALE', 'Sales are not open for this event');
      const lines = holdLines(ev, h.seats, h.ga);
      const subtotal = round2(lines.reduce((a, l) => a + l.amount, 0));
      if (body.promo?.trim()) {
        const r = promoDiscount(body.promo, subtotal, ev.category);
        if (!r.ok) fail(422, 'PROMO_INVALID', 'This promo code cannot be used', { promo: r.reason });
      }
      let created!: DbOrder;
      db.commit((d) => {
        created = recordSale(d, {
          userId: req.user!.sub,
          eventId: ev.id,
          seats: h.seats,
          ga: h.ga,
          group: h.group,
          holders: holders.map((x) => ({ name: x.name.trim(), idLast4: x.idLast4 })),
          payment: body.payment as DbOrder['payment'],
          promo: body.promo?.trim() || null,
          contactPhone: phone!,
          createdAt: nowIso(),
          newId: (kind) => newId(kind === 'order' ? 'o-' : 'tk-'),
          newCode: () => makeCode(Math.random),
        });
        d.holds = d.holds.filter((x) => x.id !== h.id);
      });
      return orderView(created);
    },
    FAN,
  ],

  /* my orders & tickets */
  'GET /orders': [(req: MockRequest) => db.data.orders.filter((o) => o.userId === req.user!.sub).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(orderView), FAN],
  'GET /orders/:id': [
    (req: MockRequest) => {
      const o = db.data.orders.find((x) => (x.id === req.params.id || x.code === req.params.id) && x.userId === req.user!.sub) ?? fail(404, 'ORDER_NOT_FOUND', 'No such order');
      return orderView(o);
    },
    FAN,
  ],
  'POST /orders/:id/refund': [
    (req: MockRequest) => {
      const o = db.data.orders.find((x) => (x.id === req.params.id || x.code === req.params.id) && x.userId === req.user!.sub) ?? fail(404, 'ORDER_NOT_FOUND', 'No such order');
      const ev = eventRec(o.eventId);
      if (o.status === 'refunded') fail(409, 'ALREADY_REFUNDED', 'This order was already refunded');
      if (transferredAway(o)) fail(409, 'TICKET_TRANSFERRED', 'A ticket of this order was transferred, so it cannot be refunded');
      const tickets = db.data.tickets.filter((t) => o.ticketIds.includes(t.id));
      if (tickets.some((t) => t.status === 'used')) fail(409, 'REFUND_CLOSED', 'A ticket was already used');
      const cancelled = ev.status === 'cancelled';
      if (!cancelled && now() > refundUntilMs(ev)) fail(409, 'REFUND_CLOSED', `Refunds close ${REFUND_CUTOFF_HOURS} hours before the start`);
      const venue = venueOf(ev);
      db.commit((d) => {
        const inv = (d.inv[ev.id] ??= { sold: {}, ga: {} });
        for (const t of d.tickets.filter((x) => o.ticketIds.includes(x.id))) {
          t.status = 'refunded';
          if (t.seat) {
            const loc = locateSeat(venue, t.seat)!;
            inv.sold[loc.section.id] = bitSet(inv.sold[loc.section.id] ?? emptyBits(loc.section.capacity), loc.idx, false);
          } else inv.ga[t.sectionId] = Math.max(0, (inv.ga[t.sectionId] ?? 0) - 1);
          d.transfers.filter((x) => x.ticketId === t.id && x.status === 'pending').forEach((x) => (x.status = 'cancelled'));
        }
        const mine = d.orders.find((x) => x.id === o.id)!;
        mine.status = 'refunded';
        // tickets come back in full (net of promo); the service fee and its VAT are not refundable
        // a cancelled event refunds everything the buyer paid, service fee included
        mine.refund = cancelled ? { amount: o.total, at: nowIso(), reason: 'event_cancelled' } : { amount: round2(o.subtotal - o.discount), at: nowIso() };
      });
      return orderView(db.data.orders.find((x) => x.id === o.id)!);
    },
    FAN,
  ],
  'GET /tickets': [
    ({ query, user }: MockRequest) => {
      const status = q1(query.status);
      const mine = db.data.tickets.filter((t) => t.ownerId === user!.sub);
      const live = (t: DbTicket) => t.status !== 'refunded' && !isPast(eventRec(t.eventId));
      return mine
        .filter((t) => !status || (status === 'upcoming' ? live(t) : !live(t)))
        .map(ticketView)
        .sort((a, b) => (status === 'past' ? b.event.startsAt.localeCompare(a.event.startsAt) : a.event.startsAt.localeCompare(b.event.startsAt)));
    },
    FAN,
  ],
  'GET /tickets/:id': [
    ({ params, user }: MockRequest) => {
      const t = ticketRec(params.id);
      if (t.ownerId !== user!.sub) fail(404, 'TICKET_NOT_FOUND', 'No such ticket');
      const t0 = now();
      const out: TicketWithQr = { ...ticketView(t), qr: { payload: qrFor(t, t0), windowSeconds: QR_WINDOW_MS / 1000, secondsLeft: qrSecondsLeft(t0), expiresAt: (Math.floor(t0 / QR_WINDOW_MS) + 1) * QR_WINDOW_MS } };
      return out;
    },
    FAN,
  ],

  /* transfers */
  'POST /tickets/:id/transfer': [
    ({ params, body, user }: MockRequest<{ phone: string; name: string }>) => {
      const t = ticketRec(params.id);
      if (t.ownerId !== user!.sub) fail(404, 'TICKET_NOT_FOUND', 'No such ticket');
      const me = db.data.users.find((u) => u.id === user!.sub)!;
      const phone = phoneOf(body?.phone) ?? fail(422, 'VALIDATION', 'Saudi mobile required', { phone: 'INVALID' });
      if (!body.name?.trim() || body.name.trim().length < 2) fail(422, 'VALIDATION', 'Name required', { name: 'REQUIRED' });
      if (phone === me.phone) fail(422, 'SELF_TRANSFER', 'You cannot send a ticket to yourself', { phone: 'SELF' });
      if (t.status !== 'valid') fail(409, 'TICKET_NOT_VALID', 'Only a valid ticket can be transferred');
      if (isPast(eventRec(t.eventId))) fail(409, 'EVENT_PAST', 'The event has ended');
      if (pendingTransfer(t.id)) fail(409, 'TRANSFER_PENDING', 'This ticket already has a pending transfer');
      const tr: DbTransfer = { id: newId('tr-'), ticketId: t.id, fromUserId: me.id, toPhone: phone, toName: body.name.trim(), status: 'pending', createdAt: nowIso() };
      db.commit((d) => void d.transfers.push(tr));
      return transferView(tr);
    },
    FAN,
  ],
  'GET /transfers/incoming': [
    ({ user }: MockRequest) => {
      const me = db.data.users.find((u) => u.id === user!.sub)!;
      return db.data.transfers
        .filter((t) => t.status === 'pending' && t.toPhone === me.phone)
        .map((t): IncomingTransfer => ({ ...transferView(t), ticket: ticketView(ticketRec(t.ticketId)) }));
    },
    FAN,
  ],
  'GET /transfers/outgoing': [
    ({ user }: MockRequest) => db.data.transfers.filter((t) => t.fromUserId === user!.sub && t.status === 'pending').map(transferView),
    FAN,
  ],
  'POST /transfers/:id/accept': [
    ({ params, user }: MockRequest) => {
      const me = db.data.users.find((u) => u.id === user!.sub)!;
      const tr = db.data.transfers.find((t) => t.id === params.id && t.toPhone === me.phone) ?? fail(404, 'TRANSFER_NOT_FOUND', 'No such transfer');
      if (tr.status !== 'pending') fail(409, 'TRANSFER_CLOSED', 'This transfer is no longer open');
      const t = ticketRec(tr.ticketId);
      if (t.status !== 'valid' || isPast(eventRec(t.eventId))) fail(409, 'TICKET_NOT_VALID', 'This ticket can no longer be transferred');
      const fromName = db.data.users.find((u) => u.id === tr.fromUserId)?.name ?? '';
      db.commit((d) => {
        const rec = d.tickets.find((x) => x.id === t.id)!;
        rec.ownerId = me.id;
        rec.holderName = tr.toName;
        rec.idLast4 = me.idLast4 ?? rec.idLast4;
        rec.transferredFrom = fromName;
        rec.code = makeCode(Math.random); // the sender's QR stops verifying
        d.transfers.find((x) => x.id === tr.id)!.status = 'accepted';
      });
      return ticketView(ticketRec(t.id));
    },
    FAN,
  ],
  'POST /transfers/:id/decline': [
    ({ params, user }: MockRequest) => {
      const me = db.data.users.find((u) => u.id === user!.sub)!;
      const tr = db.data.transfers.find((t) => t.id === params.id && t.toPhone === me.phone) ?? fail(404, 'TRANSFER_NOT_FOUND', 'No such transfer');
      if (tr.status !== 'pending') fail(409, 'TRANSFER_CLOSED', 'This transfer is no longer open');
      db.commit(() => void (tr.status = 'declined'));
      return transferView(tr);
    },
    FAN,
  ],
  'POST /transfers/:id/cancel': [
    ({ params, user }: MockRequest) => {
      const tr = db.data.transfers.find((t) => t.id === params.id && t.fromUserId === user!.sub) ?? fail(404, 'TRANSFER_NOT_FOUND', 'No such transfer');
      if (tr.status !== 'pending') fail(409, 'TRANSFER_CLOSED', 'This transfer is no longer open');
      db.commit(() => void (tr.status = 'cancelled'));
      return transferView(tr);
    },
    FAN,
  ],

  /* organizer */
  'GET /org/events': [
    (req: MockRequest) => {
      const org = userOf(req).organizerId;
      return db.data.events
        .filter((e) => e.organizerId === org)
        .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
        .map((e): OrgEventRow => {
          const s = orgStats(e);
          return { ...summary(e), capacity: s.capacity, sold: s.sold, revenue: s.revenue };
        });
    },
    ORG,
  ],
  'GET /org/events/:id/stats': [(req: MockRequest) => orgStats(orgEvent(req, req.params.id)), ORG],
  'POST /org/events/:id/status': [
    ({ params, body, user }: MockRequest<{ status: EventStatus }>) => {
      const ev = orgEvent({ user } as MockRequest, params.id);
      if (body?.status !== 'paused' && body?.status !== 'on_sale') fail(422, 'VALIDATION', 'Status must be paused or on_sale', { status: 'INVALID' });
      if (isPast(ev)) fail(409, 'EVENT_PAST', 'The event has ended');
      if (ev.status !== 'on_sale' && ev.status !== 'paused') fail(409, 'INVALID_STATUS', `Sales of an event that is ${ev.status} cannot be paused or resumed`, { status: ev.status });
      db.commit(() => void (ev.status = body.status));
      return summary(ev);
    },
    ORG,
  ],
  'GET /org/events/:id/seatmap': [
    (req: MockRequest) => {
      const ev = orgEvent(req, req.params.id);
      const venue = venueOf(ev);
      const inv = inventoryOf(ev);
      const used = db.data.tickets.filter((t) => t.eventId === ev.id && t.status === 'used' && t.seat);
      const out: OrgSeatMap = { eventId: ev.id, sections: {}, ga: {} };
      for (const sec of venue.sections) {
        if (sec.kind === 'ga') {
          out.sections[sec.id] = '';
          out.ga[sec.id] = { capacity: sec.capacity, sold: sectionSold(invOf(ev.id), sec), held: inv.gaHeld(sec.id) };
          continue;
        }
        const chars: string[] = [];
        for (let i = 0; i < sec.capacity; i++) chars.push(inv.state(sec.id, i));
        for (const t of used) {
          const loc = locateSeat(venue, t.seat!);
          if (loc && loc.section.id === sec.id) chars[loc.idx] = 'u';
        }
        out.sections[sec.id] = chars.join('');
      }
      return out;
    },
    ORG,
  ],
  'POST /org/scan': [
    (req: MockRequest<ScanBody>) => {
      const { body } = req;
      const ev = orgEvent(req, String(body?.eventId));
      const venue = venueOf(ev);
      if (!venue.gates.includes(String(body.gate))) fail(422, 'VALIDATION', 'Unknown gate', { gate: 'INVALID' });
      if (ev.status === 'cancelled') fail(409, 'EVENT_CANCELLED', 'This event was cancelled');
      if (!body.payload && !body.code) fail(422, 'VALIDATION', 'Scan a QR or type the ticket code', { payload: 'REQUIRED' });

      const t0 = now();
      let ticket: DbTicket | undefined;
      let result: ScanOutcome['result'] | null = null;
      let qrExpired = false;
      if (body.payload) {
        const parsed = parseQr(body.payload);
        ticket = parsed ? db.data.tickets.find((t) => t.id === parsed.ticketId) : undefined;
        if (!ticket) result = 'invalid';
        else {
          const v = verifyQr(body.payload, ticket, t0);
          if (v === 'invalid') result = 'invalid';
          else if (v === 'expired') qrExpired = true; // decided below, once refunded / already used had their say
        }
      } else {
        const code = String(body.code).trim().toUpperCase();
        ticket = db.data.tickets.find((t) => t.code === code);
        if (!ticket) result = 'invalid';
      }
      if (!result && ticket) {
        if (ticket.eventId !== ev.id) result = 'wrong_event';
        else if (ticket.status === 'refunded') result = 'refunded';
        else if (ticket.status === 'used') result = 'already_used';
        else if (qrExpired) result = 'expired_qr';
        else if (sectionOf(venue, ticket.sectionId)!.gate !== body.gate) result = 'wrong_gate';
        else result = 'valid';
      }
      const outcome = result!;
      const sec = ticket && ticket.eventId === ev.id ? sectionOf(venue, ticket.sectionId) : undefined;
      db.commit((d) => {
        if (outcome === 'valid') {
          const rec = d.tickets.find((x) => x.id === ticket!.id)!;
          rec.status = 'used';
          rec.usedAt = new Date(t0).toISOString();
        }
        const log: ScanLog = { id: newId('sc-'), eventId: ev.id, gate: body.gate, at: new Date(t0).toISOString(), result: outcome, code: ticket?.code, holderName: ticket && ticket.eventId === ev.id ? ticket.holderName : undefined, sectionId: sec?.id };
        d.scans.push(log);
        if (d.scans.length > 400) d.scans = d.scans.slice(-400);
      });
      const out: ScanOutcome = { result: outcome };
      if (ticket && sec)
        out.ticket = { id: ticket.id, code: ticket.code, holderName: ticket.holderName, seat: ticket.seat, sectionId: sec.id, sectionName: sec.name, gate: sec.gate, usedAt: db.data.tickets.find((x) => x.id === ticket!.id)!.usedAt };
      return out;
    },
    ORG,
  ],
  'GET /org/events/:id/demo-tickets': [
    (req: MockRequest) => {
      const ev = orgEvent(req, req.params.id);
      const venue = venueOf(ev);
      const view = (t: DbTicket): DemoTicket => ({ id: t.id, code: t.code, eventId: t.eventId, status: t.status, gate: sectionOf(venue, t.sectionId)?.gate ?? sectionOf(venueOf(eventRec(t.eventId)), t.sectionId)!.gate, sectionId: t.sectionId, seat: t.seat });
      const out: DemoTickets = {
        tickets: db.data.tickets.filter((t) => t.eventId === ev.id).slice(0, 60).map(view),
        other: (() => {
          const own = new Set(db.data.events.filter((e) => e.organizerId === ev.organizerId).map((e) => e.id));
          const o = db.data.tickets.find((t) => t.eventId !== ev.id && own.has(t.eventId) && t.status === 'valid');
          return o ? view(o) : null;
        })(),
      };
      return out;
    },
    ORG,
  ],
  'GET /org/events/:id/checkins': [
    (req: MockRequest) => {
      const ev = orgEvent(req, req.params.id);
      const venue = venueOf(ev);
      // nobody is inside before the doors open: the seeded history counts only from then on
      const doors = Date.parse(ev.doorsAt);
      const logs = db.data.scans.filter((s) => s.eventId === ev.id && (!s.id.startsWith('sc-seed') || Date.parse(s.at) >= doors));
      const base = now() >= doors ? (db.data.checkinBase[ev.id] ?? {}) : {};
      const byGate = venue.gates.map((gate) => ({ gate, count: (base[gate] ?? 0) + logs.filter((s) => s.gate === gate && s.result === 'valid').length }));
      const out: Checkins = {
        eventId: ev.id,
        total: byGate.reduce((a, g) => a + g.count, 0),
        sold: soldOf(ev, venue),
        byGate,
        last: logs.slice(-20).reverse(),
      };
      return out;
    },
    ORG,
  ],
} as const;

/* ───────── organizer helpers ───────── */

function orgEvent(req: MockRequest, id: string): EventRecord {
  const ev = eventRec(id);
  const me = db.data.users.find((u) => u.id === req.user!.sub);
  if (!me || ev.organizerId !== me.organizerId) fail(404, 'EVENT_NOT_FOUND', 'No such event');
  return ev;
}

function orgStats(ev: EventRecord): OrgStats {
  const venue = venueOf(ev);
  const inv = invOf(ev.id);
  const live = inventoryOf(ev);
  const sections = venue.sections.filter((s) => priceOf(ev, s) > 0);
  const bySection = sections.map((s) => ({ sectionId: s.id, capacity: s.capacity, sold: sectionSold(inv, s) }));
  const td = today();
  const days = Array.from({ length: 14 }, (_, i) => addDays(td, i - 13));
  const orderTickets = new Map<string, number>();
  for (const o of db.data.orders) if (o.eventId === ev.id && o.status !== 'refunded') orderTickets.set(riyadhDate(Date.parse(o.createdAt)), (orderTickets.get(riyadhDate(Date.parse(o.createdAt))) ?? 0) + o.ticketIds.length);
  return {
    eventId: ev.id,
    status: statusOf(ev, venue),
    capacity: bySection.reduce((a, s) => a + s.capacity, 0),
    sold: bySection.reduce((a, s) => a + s.sold, 0),
    held: sections.reduce((a, s) => a + (s.kind === 'ga' ? live.gaHeld(s.id) : live.heldCount(s.id)), 0),
    revenue: round2(sections.reduce((a, s) => a + sectionSold(inv, s) * priceOf(ev, s), 0)),
    bySection,
    byDay: days.map((date, i) => ({ date, sold: (ev.presoldByDay[i] ?? 0) + (orderTickets.get(date) ?? 0) })),
    byTier: eventTiers(ev, venue).map((t) => {
      const secs = sections.filter((s) => t.sections.includes(s.id));
      const sold = secs.reduce((a, s) => a + sectionSold(inv, s), 0);
      return { tierId: t.id, capacity: t.capacity, sold, revenue: round2(sold * t.price) };
    }),
  };
}

