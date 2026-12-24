import { signMockToken } from '@pf/core/auth';
import { createDb, newId, type MockDb } from '@pf/core/db';
import { createMockServer, fail, paginate, q1, qAll, type MockRequest } from '@pf/core/mock';
import { invalidate } from '@pf/core/react/query';
import { addDays, diffDays, isDate, isWeekendNight, nightPrice, nightsOf, priceStay, refundFor, today, VAT } from '../api/stay';
import type { ExternalBooking } from '../api/services';
import type { Amenity, Booking, CalendarDay, Category, Destination, HostStats, HostUnit, Payment, Quote, Unit, UnitSummary, User } from '../api/types';
import { bookingCode, demoAccounts, destinations, seed, SEED_VERSION, type Db, type DbUnit } from './seed';

/**
 * Nuzul's simulated backend — same routes, rules and error codes as docs/api-contract.md.
 * Availability is computed from bookings (pending + confirmed hold dates) and host blocks;
 * prices come from weekday / weekend rates, peak dates and the host's per-date overrides.
 */
let db: MockDb<Db>;

export async function createNuzulServer() {
  db = createDb<Db>('nuzul', SEED_VERSION, seed);
  db.onExternalChange(() => invalidate(''));
  return createMockServer(routes);
}

export function resetNuzulDb() {
  db?.reset();
}

export { demoAccounts };

const AUTH = { auth: true as const };
const HOST = { auth: ['host'] as string[] };
const HOLDS: Booking['status'][] = ['pending', 'confirmed'];
const COUPONS: Record<string, (subtotal: number) => number> = {
  NUZUL50: () => 50,
  SUMMER10: (s) => Math.min(300, Math.round(s * 0.1)),
};

const cityName = (id: string) => destinations.find((d) => d.id === id)!.name;
const hostOf = (u: DbUnit) => db.data.hosts.find((h) => h.id === u.hostId)!;
const publicUser = ({ hostId: _h, ...u }: Db['users'][number]): User => u;

/** confirmed stays that have ended become completed on read */
function settle() {
  const t = today();
  if (db.data.bookings.some((b) => b.status === 'confirmed' && b.checkOut <= t)) db.commit((d) => d.bookings.forEach((b) => b.status === 'confirmed' && b.checkOut <= t && (b.status = 'completed')));
}

function takenNights(unitId: string, exceptBooking?: string) {
  const m = new Map<string, string>();
  for (const b of db.data.bookings) if (b.unit.id === unitId && HOLDS.includes(b.status) && b.id !== exceptBooking) nightsOf(b.checkIn, b.checkOut).forEach((n) => m.set(n, b.id));
  return m;
}

function isFree(u: DbUnit, checkIn: string, checkOut: string) {
  const taken = takenNights(u.id);
  return nightsOf(checkIn, checkOut).every((n) => !taken.has(n) && !u.blocked.includes(n));
}

function stayNights(u: DbUnit, checkIn: string, checkOut: string) {
  return nightsOf(checkIn, checkOut).map((date) => ({ date, price: nightPrice(u, date, u.custom[date]), weekend: isWeekendNight(date) }));
}

function fromPrice(u: DbUnit) {
  const t = today();
  return Math.min(...Array.from({ length: 30 }, (_, i) => nightPrice(u, addDays(t, i), u.custom[addDays(t, i)])));
}

function summary(u: DbUnit, userId?: string, stay?: { checkIn: string; checkOut: string }): UnitSummary {
  const host = hostOf(u);
  const ns = stay ? stayNights(u, stay.checkIn, stay.checkOut) : null;
  const fp = fromPrice(u);
  const badges: UnitSummary['badges'] = [];
  if (host.superhost) badges.push('superhost');
  if (Date.now() - Date.parse(u.createdAt) < 30 * 864e5) badges.push('new');
  if (fp < u.weekday) badges.push('deal');
  return {
    id: u.id,
    slug: u.slug,
    title: u.title,
    category: u.category,
    city: u.city,
    cityName: cityName(u.city),
    area: u.area,
    rating: u.rating,
    reviews: u.reviews,
    guests: u.guests,
    bedrooms: u.bedrooms,
    pool: u.pool,
    audience: u.audience,
    instantBook: u.instantBook,
    fromPrice: fp,
    weekday: u.weekday,
    weekend: u.weekend,
    stayTotal: ns ? ns.reduce((s, n) => s + n.price, 0) + u.cleaningFee : null,
    palette: u.palette,
    badges,
    favorite: !!userId && (db.data.favorites[userId] ?? []).includes(u.id),
  };
}

function detail(u: DbUnit, userId?: string): Unit {
  const { hostId: _h, custom: _c, blocked: _b, createdAt: _d, ...rest } = u;
  return { ...summary(u, userId), ...rest, host: hostOf(u), area: u.area, cityName: cityName(u.city) };
}

function unitBy(idOrSlug: string) {
  return db.data.units.find((u) => u.id === idOrSlug || u.slug === idOrSlug) ?? fail(404, 'UNIT_NOT_FOUND', 'This place is no longer listed');
}

function readStay(q: Record<string, unknown>, required: boolean) {
  const checkIn = q1(q.checkIn as string);
  const checkOut = q1(q.checkOut as string);
  if (!checkIn && !checkOut && !required) return null;
  const details: Record<string, string> = {};
  if (!isDate(checkIn)) details.checkIn = 'REQUIRED';
  if (!isDate(checkOut)) details.checkOut = 'REQUIRED';
  if (Object.keys(details).length) fail(422, 'VALIDATION', 'Pick your dates', details);
  if (checkIn! < today()) fail(422, 'VALIDATION', 'Check-in is in the past', { checkIn: 'RANGE' });
  const n = diffDays(checkIn!, checkOut!);
  if (n < 1 || n > 30) fail(422, 'VALIDATION', 'Stays are 1 to 30 nights', { checkOut: 'RANGE' });
  return { checkIn: checkIn!, checkOut: checkOut! };
}

function quote(u: DbUnit, checkIn: string, checkOut: string, guests: number, couponCode?: string): Quote {
  const nights = stayNights(u, checkIn, checkOut);
  const sub = nights.reduce((s, n) => s + n.price, 0);
  const code = couponCode?.trim().toUpperCase();
  if (code && !COUPONS[code]) fail(422, 'COUPON_INVALID', 'Unknown code', { coupon: 'INVALID' });
  const couponAmount = code ? COUPONS[code](sub) : 0;
  const p = priceStay(nights, u.cleaningFee, couponAmount);
  return { unitId: u.id, checkIn, checkOut, guests, nights, subtotal: p.subtotal, discount: p.discount, coupon: code ? { code, amount: p.coupon } : null, cleaning: u.cleaningFee, vat: p.vat, total: p.total, deposit: u.deposit, instalment: p.instalment };
}

function calendar(u: DbUnit, from: string, to: string, hostView = false): CalendarDay[] {
  const taken = takenNights(u.id);
  const t = today();
  const days: CalendarDay[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const reason: CalendarDay['reason'] = d < t ? 'past' : u.blocked.includes(d) ? 'blocked' : taken.has(d) ? 'booked' : undefined;
    days.push({ date: d, price: nightPrice(u, d, u.custom[d]), available: !reason, ...(reason ? { reason } : {}), weekend: isWeekendNight(d), ...(u.custom[d] ? { custom: true } : {}), ...(hostView && taken.has(d) ? { bookingId: taken.get(d) } : {}) });
  }
  return days;
}

function readRange(q: Record<string, unknown>) {
  const from = q1(q.from as string) ?? today();
  const to = q1(q.to as string) ?? addDays(from, 61);
  if (!isDate(from) || !isDate(to) || to < from || diffDays(from, to) > 92) fail(422, 'VALIDATION', 'from/to: up to 92 days', { to: 'RANGE' });
  return { from, to };
}

function myBooking(userId: string, id: string) {
  settle();
  return db.data.bookings.find((b) => (b.id === id || b.code === id) && b.guest.id === userId) ?? fail(404, 'BOOKING_NOT_FOUND', 'Booking not found');
}

/** the access code is only revealed from 12:00 on the check-in day */
const visible = (b: Booking): Booking => ({ ...b, accessCode: b.status === 'confirmed' && Date.now() >= new Date(b.accessFrom).getTime() ? b.accessCode : null });

function hostUnits(userId: string) {
  const u = db.data.users.find((x) => x.id === userId)!;
  return db.data.units.filter((x) => x.hostId === u.hostId);
}
function hostUnit(userId: string, unitId: string) {
  return hostUnits(userId).find((u) => u.id === unitId) ?? fail(404, 'UNIT_NOT_FOUND', 'Not your unit');
}

const routes = {
  /* auth: phone + one-time code */
  'POST /auth/otp': ({ body }: MockRequest<{ phone: string }>) => {
    const phone = String(body?.phone ?? '').replace(/[\s-]/g, '').replace(/^(00966|966|\+966)/, '0');
    if (!/^05\d{8}$/.test(phone)) fail(422, 'VALIDATION', 'Saudi mobile required', { phone: 'INVALID' });
    const e164 = '+966' + phone.slice(1);
    const recent = db.data.otps.filter((o) => o.phone === e164 && o.expiresAt - 240_000 > Date.now());
    if (recent.length >= 3) fail(429, 'RATE_LIMITED', 'Too many codes requested, try again in a minute');
    const otp = { requestId: newId('otp_'), phone: e164, code: '1234', expiresAt: Date.now() + 300_000, attempts: 0 };
    db.commit((d) => {
      d.otps = d.otps.filter((o) => o.expiresAt > Date.now());
      d.otps.push(otp);
    });
    return { requestId: otp.requestId, expiresIn: 300, devCode: otp.code, isNew: !db.data.users.some((u) => u.phone === e164) };
  },
  'POST /auth/verify': ({ body }: MockRequest<{ requestId: string; code: string; name?: string }>) => {
    const otp = db.data.otps.find((o) => o.requestId === body?.requestId) ?? fail(404, 'OTP_NOT_FOUND', 'Request a new code');
    if (otp.expiresAt < Date.now()) fail(410, 'OTP_EXPIRED', 'Code expired');
    if (otp.attempts >= 5) fail(429, 'OTP_LOCKED', 'Too many attempts');
    if (otp.code !== String(body.code)) {
      db.commit(() => void otp.attempts++);
      fail(401, 'OTP_INVALID', 'Wrong code', { code: 'INVALID' });
    }
    let user = db.data.users.find((u) => u.phone === otp.phone);
    if (!user) {
      if (!body.name?.trim()) fail(422, 'VALIDATION', 'Name required for new accounts', { name: 'REQUIRED' });
      const u: Db['users'][number] = { id: newId('u-'), name: body.name!.trim(), phone: otp.phone, role: 'guest', hostId: null, createdAt: new Date().toISOString() };
      db.commit((d) => void d.users.push(u));
      user = u;
    }
    db.commit((d) => void (d.otps = d.otps.filter((o) => o.requestId !== otp.requestId)));
    return { token: signMockToken({ sub: user.id, role: user.role, name: user.name }), user: publicUser(user) };
  },
  'GET /auth/me': [({ user }: MockRequest) => publicUser(db.data.users.find((u) => u.id === user!.sub) ?? fail(401, 'UNAUTHENTICATED', 'Gone')), AUTH],
  'POST /auth/logout': [() => null, AUTH],

  /* discovery */
  'GET /destinations': (): Destination[] => destinations.map((d) => ({ id: d.id, name: d.name, blurb: d.blurb, count: db.data.units.filter((u) => u.city === d.id).length })),
  'GET /units': ({ query, user }: MockRequest) => {
    const stay = readStay(query, false);
    let list = db.data.units;
    const city = q1(query.city);
    if (city) list = list.filter((u) => u.city === city);
    const cats = qAll(query.category) as Category[];
    if (cats.length) list = list.filter((u) => cats.includes(u.category));
    const guests = Number(q1(query.guests)) || 0;
    if (guests) list = list.filter((u) => u.guests >= guests);
    if (q1(query.pool) === 'private') list = list.filter((u) => u.pool === 'private');
    const audience = q1(query.audience);
    if (audience === 'singles') list = list.filter((u) => u.audience !== 'families');
    if (audience === 'families') list = list.filter((u) => u.audience !== 'singles');
    const amenities = qAll(query.amenities) as Amenity[];
    if (amenities.length) list = list.filter((u) => amenities.every((a) => u.amenities.includes(a)));
    if (q1(query.instant) === 'true') list = list.filter((u) => u.instantBook);
    if (stay) list = list.filter((u) => isFree(u, stay.checkIn, stay.checkOut) && diffDays(stay.checkIn, stay.checkOut) >= u.rules.minNights);
    let items = list.map((u) => summary(u, user?.sub, stay ?? undefined));
    const max = Number(q1(query.maxPrice)) || 0;
    if (max) items = items.filter((u) => (stay ? u.stayTotal! / diffDays(stay.checkIn, stay.checkOut) : u.fromPrice) <= max);
    const sort = q1(query.sort) ?? 'recommended';
    const nightly = (u: UnitSummary) => (u.stayTotal ?? u.fromPrice);
    items.sort((a, b) =>
      sort === 'price_asc' ? nightly(a) - nightly(b) : sort === 'price_desc' ? nightly(b) - nightly(a) : sort === 'rating' ? (b.rating * b.reviews + 13.5) / (b.reviews + 3) - (a.rating * a.reviews + 13.5) / (a.reviews + 3) : b.rating * Math.log(b.reviews + 3) - a.rating * Math.log(a.reviews + 3),
    );
    return paginate(items, query, 12);
  },
  'GET /units/:id': ({ params, user }: MockRequest) => detail(unitBy(params.id), user?.sub),
  'GET /units/:id/calendar': ({ params, query }: MockRequest) => {
    const { from, to } = readRange(query);
    return calendar(unitBy(params.id), from, to);
  },
  'GET /units/:id/reviews': ({ params, query }: MockRequest) => {
    const u = unitBy(params.id);
    return paginate(
      db.data.reviews.filter((r) => r.unitId === u.id).sort((a, b) => b.at.localeCompare(a.at)).map(({ unitId: _u, ...r }) => r),
      query,
      4,
    );
  },
  'POST /quote': ({ body }: MockRequest<{ unitId: string; checkIn: string; checkOut: string; guests: number; coupon?: string }>) => {
    const u = unitBy(body?.unitId);
    const stay = readStay(body ?? {}, true)!;
    if (!isFree(u, stay.checkIn, stay.checkOut)) fail(409, 'DATES_TAKEN', 'Some of these nights are no longer available');
    if (diffDays(stay.checkIn, stay.checkOut) < u.rules.minNights) fail(422, 'VALIDATION', 'Minimum stay', { checkOut: 'MIN_NIGHTS' });
    const guests = Number(body.guests) || 1;
    if (guests > u.guests) fail(422, 'VALIDATION', 'Too many guests', { guests: 'RANGE' });
    return quote(u, stay.checkIn, stay.checkOut, guests, body.coupon);
  },

  /* favourites */
  'GET /me/favorites': [({ user }: MockRequest) => (db.data.favorites[user!.sub] ?? []).map((id) => db.data.units.find((u) => u.id === id)).filter(Boolean).map((u) => summary(u!, user!.sub)), AUTH],
  'PUT /me/favorites/:id': [({ user, params }: MockRequest) => (db.commit((d) => void ((d.favorites[user!.sub] ??= []).includes(params.id) || d.favorites[user!.sub].push(params.id))), db.data.favorites[user!.sub]), AUTH],
  'DELETE /me/favorites/:id': [({ user, params }: MockRequest) => (db.commit((d) => void (d.favorites[user!.sub] = (d.favorites[user!.sub] ?? []).filter((x) => x !== params.id))), db.data.favorites[user!.sub]), AUTH],

  /* bookings (guest) */
  'POST /bookings': [
    ({ user, body }: MockRequest<{ unitId: string; checkIn: string; checkOut: string; guests: number; coupon?: string; payment: Payment; note?: string }>) => {
      const u = unitBy(body?.unitId);
      const me = db.data.users.find((x) => x.id === user!.sub)!;
      if (me.hostId && me.hostId === u.hostId) fail(403, 'OWN_UNIT', 'Hosts cannot book their own place');
      if (!['mada', 'applepay', 'tabby'].includes(body.payment)) fail(422, 'VALIDATION', 'Payment method', { payment: 'REQUIRED' });
      const stay = readStay(body, true)!;
      const guests = Number(body.guests) || 1;
      if (guests > u.guests) fail(422, 'VALIDATION', 'Too many guests', { guests: 'RANGE' });
      if (diffDays(stay.checkIn, stay.checkOut) < u.rules.minNights) fail(422, 'VALIDATION', 'Minimum stay', { checkOut: 'MIN_NIGHTS' });
      if (!isFree(u, stay.checkIn, stay.checkOut)) fail(409, 'DATES_TAKEN', 'Some of these nights were just booked');
      const q = quote(u, stay.checkIn, stay.checkOut, guests, body.coupon);
      const code = db.data.seq;
      const b: Booking = {
        id: 'b' + code,
        code: bookingCode(code),
        unit: { id: u.id, slug: u.slug, title: u.title, category: u.category, cityName: cityName(u.city), area: u.area, palette: u.palette, checkInTime: u.rules.checkIn, checkOutTime: u.rules.checkOut, policy: u.policy, hostName: hostOf(u).name },
        guest: { id: me.id, name: me.name, phone: me.phone },
        checkIn: stay.checkIn,
        checkOut: stay.checkOut,
        guests,
        quote: q,
        payment: body.payment,
        note: body.note?.trim().slice(0, 300) ?? '',
        status: u.instantBook ? 'confirmed' : 'pending',
        accessCode: u.instantBook ? String(1000 + Math.floor(Math.random() * 9000)) : null,
        accessFrom: `${stay.checkIn}T12:00:00`,
        refund: null,
        review: null,
        createdAt: new Date().toISOString(),
      };
      db.commit((d) => {
        d.bookings.push(b);
        d.seq++;
      });
      return visible(b);
    },
    AUTH,
  ],
  'GET /bookings': [
    ({ user }: MockRequest) => {
      settle();
      return db.data.bookings.filter((b) => b.guest.id === user!.sub).sort((a, b) => a.checkIn.localeCompare(b.checkIn)).map(visible);
    },
    AUTH,
  ],
  'GET /bookings/:id': [({ user, params }: MockRequest) => visible(myBooking(user!.sub, params.id)), AUTH],
  'GET /bookings/:id/refund': [
    ({ user, params }: MockRequest) => {
      const b = myBooking(user!.sub, params.id);
      if (!HOLDS.includes(b.status)) fail(409, 'NOT_CANCELLABLE', 'Already closed');
      // a request the host hasn't accepted yet is always free to withdraw
      const amount = b.status === 'pending' ? b.quote.total : refundFor(b.unit.policy, b.checkIn, b.quote.total, Math.round(b.quote.cleaning * (1 + VAT)));
      return { amount, total: b.quote.total, policy: b.unit.policy };
    },
    AUTH,
  ],
  'POST /bookings/:id/cancel': [
    ({ user, params }: MockRequest) => {
      const b = myBooking(user!.sub, params.id);
      if (!HOLDS.includes(b.status)) fail(409, 'NOT_CANCELLABLE', 'Already closed');
      if (b.checkIn <= today() && b.status === 'confirmed' && new Date().getHours() >= 16) fail(409, 'STAY_STARTED', 'The stay has started');
      const amount = b.status === 'pending' ? b.quote.total : refundFor(b.unit.policy, b.checkIn, b.quote.total, Math.round(b.quote.cleaning * (1 + VAT)));
      db.commit(() => {
        b.status = 'cancelled';
        b.refund = amount;
      });
      return visible(b);
    },
    AUTH,
  ],
  'POST /bookings/:id/review': [
    ({ user, params, body }: MockRequest<{ rating: number; text: string }>) => {
      const b = myBooking(user!.sub, params.id);
      if (b.status !== 'completed') fail(409, 'NOT_COMPLETED', 'Review after your stay');
      if (b.review) fail(409, 'ALREADY_REVIEWED', 'Already reviewed');
      const rating = Math.round(Number(body?.rating));
      if (!(rating >= 1 && rating <= 5)) fail(422, 'VALIDATION', 'Rating 1–5', { rating: 'RANGE' });
      const text = String(body.text ?? '').trim();
      if (text.length < 10) fail(422, 'VALIDATION', 'Tell us a bit more', { text: 'TOO_SHORT' });
      const u = unitBy(b.unit.id);
      db.commit((d) => {
        b.review = { rating, text: text.slice(0, 600), at: new Date().toISOString() };
        d.reviews.push({ id: newId('rv'), unitId: u.id, name: b.guest.name.split(' ')[0], rating, text: { ar: text, en: text }, at: b.review.at, stay: { ar: 'إقامة موثّقة', en: 'Verified stay' } });
        u.rating = Math.round(((u.rating * u.reviews + rating) / (u.reviews + 1)) * 100) / 100;
        u.reviews++;
      });
      return visible(b);
    },
    AUTH,
  ],

  /* host */
  'GET /host/stats': [
    ({ user }: MockRequest): HostStats => {
      settle();
      const units = hostUnits(user!.sub);
      const ids = new Set(units.map((u) => u.id));
      const mine = db.data.bookings.filter((b) => ids.has(b.unit.id));
      const t = today();
      const month = t.slice(0, 7);
      const revenueOf = (m: string) => mine.filter((b) => ['confirmed', 'completed'].includes(b.status) && b.checkIn.startsWith(m)).reduce((s, b) => s + b.quote.total - b.quote.vat, 0);
      const prevMonth = (m: string) => {
        const [y, mm] = m.split('-').map(Number);
        return mm === 1 ? `${y - 1}-12` : `${y}-${String(mm - 1).padStart(2, '0')}`;
      };
      const months: string[] = [month];
      for (let i = 0; i < 5; i++) months.unshift(prevMonth(months[0]));
      const next30 = Array.from({ length: 30 }, (_, i) => addDays(t, i));
      const nightsBooked = units.reduce((s, u) => {
        const taken = takenNights(u.id);
        return s + next30.filter((n) => taken.has(n)).length;
      }, 0);
      return {
        revenueMonth: revenueOf(month),
        revenuePrev: revenueOf(prevMonth(month)),
        occupancy: units.length ? nightsBooked / (units.length * 30) : 0,
        nightsBooked,
        pending: mine.filter((b) => b.status === 'pending').length,
        rating: Math.round((units.reduce((s, u) => s + u.rating * u.reviews, 0) / Math.max(1, units.reduce((s, u) => s + u.reviews, 0))) * 100) / 100,
        upcoming: mine.filter((b) => b.status === 'confirmed' && b.checkIn >= t).sort((a, b) => a.checkIn.localeCompare(b.checkIn)).slice(0, 6),
        monthly: months.map((m) => ({ month: m, revenue: revenueOf(m) })),
      };
    },
    HOST,
  ],
  'GET /host/units': [
    ({ user }: MockRequest): HostUnit[] =>
      hostUnits(user!.sub).map((u) => {
        const taken = takenNights(u.id);
        const next = Array.from({ length: 30 }, (_, i) => addDays(today(), i));
        return { ...summary(u), cleaningFee: u.cleaningFee, occupancy30: next.filter((n) => taken.has(n)).length / 30 };
      }),
    HOST,
  ],
  'PATCH /host/units/:id': [
    ({ user, params, body }: MockRequest<{ weekday?: number; weekend?: number; cleaningFee?: number; instantBook?: boolean }>) => {
      const u = hostUnit(user!.sub, params.id);
      const d: Record<string, string> = {};
      for (const k of ['weekday', 'weekend', 'cleaningFee'] as const) if (body[k] !== undefined && !(Number(body[k]) >= (k === 'cleaningFee' ? 0 : 100) && Number(body[k]) <= 50_000)) d[k] = 'RANGE';
      if (body.weekday !== undefined && body.weekend !== undefined && Number(body.weekend) < Number(body.weekday)) d.weekend = 'BELOW_WEEKDAY';
      if (Object.keys(d).length) fail(422, 'VALIDATION', 'Invalid prices', d);
      db.commit(() => {
        if (body.weekday !== undefined) u.weekday = Number(body.weekday);
        if (body.weekend !== undefined) u.weekend = Number(body.weekend);
        if (body.cleaningFee !== undefined) u.cleaningFee = Number(body.cleaningFee);
        if (body.instantBook !== undefined) u.instantBook = !!body.instantBook;
      });
      return summary(u);
    },
    HOST,
  ],
  'GET /host/calendar/:unitId': [
    ({ user, params, query }: MockRequest) => {
      const u = hostUnit(user!.sub, params.unitId);
      const { from, to } = readRange(query);
      const days = calendar(u, from, to, true);
      const ids = new Set(days.map((d) => d.bookingId).filter(Boolean));
      return { days, bookings: db.data.bookings.filter((b) => ids.has(b.id)).map((b) => ({ id: b.id, code: b.code, guest: b.guest.name, checkIn: b.checkIn, checkOut: b.checkOut, status: b.status, total: b.quote.total })) };
    },
    HOST,
  ],
  'POST /host/calendar/:unitId': [
    ({ user, params, body }: MockRequest<{ dates: string[]; action: 'block' | 'unblock' | 'price' | 'reset'; price?: number }>) => {
      const u = hostUnit(user!.sub, params.unitId);
      const dates = (body?.dates ?? []).filter(isDate);
      if (!dates.length || dates.length > 92) fail(422, 'VALIDATION', 'Pick 1–92 dates', { dates: 'RANGE' });
      if (dates.some((d) => d < today())) fail(422, 'VALIDATION', 'Past dates', { dates: 'PAST' });
      const taken = takenNights(u.id);
      if (body.action === 'block' && dates.some((d) => taken.has(d))) fail(409, 'HAS_BOOKINGS', 'Some dates are booked');
      if (body.action === 'price' && !(Number(body.price) >= 100 && Number(body.price) <= 50_000)) fail(422, 'VALIDATION', 'Price', { price: 'RANGE' });
      db.commit(() => {
        for (const d of dates) {
          if (body.action === 'block' && !u.blocked.includes(d)) u.blocked.push(d);
          if (body.action === 'unblock') u.blocked = u.blocked.filter((x) => x !== d);
          if (body.action === 'price') u.custom[d] = Number(body.price);
          if (body.action === 'reset') delete u.custom[d];
        }
      });
      return calendar(u, dates.reduce((a, b) => (a < b ? a : b)), dates.reduce((a, b) => (a > b ? a : b)), true);
    },
    HOST,
  ],
  'GET /host/bookings': [
    ({ user, query }: MockRequest) => {
      settle();
      const ids = new Set(hostUnits(user!.sub).map((u) => u.id));
      const st = q1(query.status);
      const t = today();
      const list = db.data.bookings.filter((b) => ids.has(b.unit.id) && (st === 'upcoming' ? b.status === 'confirmed' && b.checkOut >= t : st === 'cancelled' ? b.status === 'cancelled' || b.status === 'declined' : st ? b.status === st : true));
      list.sort((a, b) => (st === 'completed' || st === 'cancelled' || !st ? b.checkIn.localeCompare(a.checkIn) : a.checkIn.localeCompare(b.checkIn)));
      return paginate(list, query, 10);
    },
    HOST,
  ],
  /* bookings taken by phone or WhatsApp: entered by the host, total includes VAT */
  'POST /host/external': [
    ({ user, body }: MockRequest<ExternalBooking>) => {
      const u = hostUnit(user!.sub, body?.unitId);
      const stay = readStay({ ...body }, true)!;
      const name = String(body.name ?? '').trim().slice(0, 80);
      const total = Math.round(Number(body.total));
      const paid = Math.round(Number(body.paid) || 0);
      const d: Record<string, string> = {};
      if (!name) d.name = 'REQUIRED';
      if (body.phone && !/^05\d{8}$/.test(body.phone)) d.phone = 'phone';
      if (!(total > 0 && total <= 500_000)) d.total = 'RANGE';
      if (!(paid >= 0 && paid <= total)) d.paid = 'RANGE';
      if (Object.keys(d).length) fail(422, 'VALIDATION', 'Check the booking', d);
      if (!isFree(u, stay.checkIn, stay.checkOut)) fail(409, 'DATES_TAKEN', 'Some of these nights are no longer available');
      const seq = db.data.seq;
      const vat = Math.round(total - total / (1 + VAT));
      const nights = stayNights(u, stay.checkIn, stay.checkOut);
      const b: Booking = {
        id: 'b' + seq,
        code: bookingCode(seq),
        unit: { id: u.id, slug: u.slug, title: u.title, category: u.category, cityName: cityName(u.city), area: u.area, palette: u.palette, checkInTime: u.rules.checkIn, checkOutTime: u.rules.checkOut, policy: u.policy, hostName: hostOf(u).name },
        guest: { id: 'ext-' + seq, name, phone: body.phone ? '+966' + body.phone.slice(1) : '' },
        checkIn: stay.checkIn,
        checkOut: stay.checkOut,
        guests: 0,
        quote: { unitId: u.id, checkIn: stay.checkIn, checkOut: stay.checkOut, guests: 0, nights, subtotal: total - vat, discount: 0, coupon: null, cleaning: 0, vat, total, deposit: u.deposit, instalment: Math.ceil(total / 4) },
        payment: 'mada',
        note: '',
        status: 'confirmed',
        accessCode: null,
        accessFrom: `${stay.checkIn}T12:00:00`,
        refund: null,
        review: null,
        createdAt: new Date().toISOString(),
        external: true,
        paid,
      };
      db.commit((data) => {
        data.bookings.push(b);
        data.seq++;
      });
      return b;
    },
    HOST,
  ],
  'DELETE /host/external/:id': [
    ({ user, params }: MockRequest) => {
      const ids = new Set(hostUnits(user!.sub).map((u) => u.id));
      const b = db.data.bookings.find((x) => x.id === params.id && x.external && ids.has(x.unit.id)) ?? fail(404, 'BOOKING_NOT_FOUND', 'Not found');
      db.commit((d) => void (d.bookings = d.bookings.filter((x) => x.id !== b.id)));
      return b;
    },
    HOST,
  ],
  /* undo of a delete */
  'PUT /host/external/:id': [
    ({ user, body }: MockRequest<Booking>) => {
      const u = hostUnit(user!.sub, body?.unit.id);
      if (db.data.bookings.some((x) => x.id === body.id)) return body;
      if (!isFree(u, body.checkIn, body.checkOut)) fail(409, 'DATES_TAKEN', 'Some of these nights are no longer available');
      db.commit((d) => void d.bookings.push(body));
      return body;
    },
    HOST,
  ],
  'POST /host/bookings/:id/:action': [
    ({ user, params }: MockRequest) => {
      const ids = new Set(hostUnits(user!.sub).map((u) => u.id));
      const b = db.data.bookings.find((x) => x.id === params.id && ids.has(x.unit.id)) ?? fail(404, 'BOOKING_NOT_FOUND', 'Not found');
      if (!['accept', 'decline'].includes(params.action)) fail(404, 'ROUTE_NOT_FOUND', 'Unknown action');
      if (b.status !== 'pending') fail(409, 'INVALID_TRANSITION', `Booking is ${b.status}`);
      db.commit(() => {
        if (params.action === 'accept') {
          b.status = 'confirmed';
          b.accessCode = String(1000 + Math.floor(Math.random() * 9000));
        } else {
          b.status = 'declined';
          b.refund = b.quote.total;
        }
      });
      return b;
    },
    HOST,
  ],
} as const;
