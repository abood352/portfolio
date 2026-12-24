import { signMockToken } from '@pf/core/auth';
import { createDb, newId, type MockDb } from '@pf/core/db';
import { createMockServer, fail, paginate, q1, qAll, type MockRequest } from '@pf/core/mock';
import { invalidate } from '@pf/core/react/query';
import { deliveryTerms, isOpen, route, routeLength, MAP } from '../api/geo';
import type { Address, FoodArt, MenuItem, Order, OrderStatus, PartnerStats, Point, Quote, QuoteRequest, Restaurant, RestaurantSummary, User } from '../api/types';
import { couriers, cuisines, demoAccounts, groups, seed, SEED_VERSION, SPEED, type Db, type DbItem, type DbRestaurant } from './seed';

/**
 * Sufra's simulated backend. Same routes, rules and error codes as docs/api-contract.md.
 * Orders move through their lifecycle on a compressed clock (SPEED× real time): the
 * restaurant accepts (or its tablet auto-accepts), the kitchen prepares, a courier picks up
 * and rides the street route. Another tab (the partner dashboard) sees changes live via the
 * storage event — the mock equivalent of the WebSocket channel in production.
 */
const SERVICE_FEE = 2;
const MIN_ORDER = { 1: 15, 2: 25, 3: 40 } as const;
const PICKUP_MIN = 3;
const DEFAULT_LOC: Point = { x: 540, y: 470 };

let db: MockDb<Db>;

export async function createSufraServer() {
  db = createDb<Db>('sufra', SEED_VERSION, seed);
  // another tab wrote (e.g. the restaurant accepted an order): refetch whatever is on screen
  db.onExternalChange(() => invalidate(''));
  return createMockServer(routes);
}

export function resetSufraDb() {
  db?.reset();
}

/* ───────── helpers ───────── */

const cuisineOf = (id: string) => cuisines.find((c) => c.id === id)!;
const minOrder = (r: DbRestaurant) => MIN_ORDER[r.priceLevel];

function locationFrom(query: MockRequest['query'], user: MockRequest['user']): Point {
  const x = Number(q1(query.x));
  const y = Number(q1(query.y));
  if (Number.isFinite(x) && Number.isFinite(y) && q1(query.x) !== undefined) return { x, y };
  const id = q1(query.addressId);
  const addr = user && id ? db.data.addresses[user.sub]?.find((a) => a.id === id) : undefined;
  return addr?.location ?? DEFAULT_LOC;
}

function opensAt(r: DbRestaurant) {
  return isOpen(r.hours) ? null : r.hours[0];
}

function summary(r: DbRestaurant, at: Point, userId?: string): RestaurantSummary {
  const t = deliveryTerms(r.location, at, r.prep, r.tags.includes('free_delivery'));
  return {
    id: r.id,
    slug: r.slug,
    name: r.name,
    tagline: r.tagline,
    cuisine: r.cuisine,
    cuisineName: cuisineOf(r.cuisine).name,
    rating: r.rating,
    reviews: r.reviews,
    priceLevel: r.priceLevel,
    eta: t.eta,
    deliveryFee: t.fee,
    minOrder: minOrder(r),
    distanceKm: t.km,
    open: isOpen(r.hours) && !r.paused,
    opensAt: r.paused ? null : opensAt(r),
    tags: r.tags,
    offer: r.offer,
    colors: r.colors,
    art: cuisineOf(r.cuisine).art as FoodArt,
    location: r.location,
    favorite: !!userId && (db.data.favorites[userId] ?? []).includes(r.id),
  };
}

function toItem(i: DbItem): MenuItem {
  return {
    id: i.id,
    name: i.name,
    desc: i.desc,
    price: i.price,
    art: i.art,
    category: i.category,
    popular: i.popular,
    available: i.available,
    groups: i.groups.map((g) => ({ id: g, ...groups[g] })),
  };
}

const norm = (s: string) => s.toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[ًٌٍَُِّْ]/g, '');

/* ───────── pricing ───────── */

function quote(req: QuoteRequest, userId: string | null, at: Point): Quote {
  const rest = db.data.restaurants.find((r) => r.id === req.restaurantId) ?? fail(404, 'RESTAURANT_NOT_FOUND', 'Restaurant not found');
  const issues: Quote['issues'] = [];
  const lines: Quote['lines'] = [];
  for (const line of req.items ?? []) {
    const item = db.data.items.find((i) => i.id === line.itemId && i.restaurantId === rest.id);
    if (!item) {
      issues.push({ key: line.key, code: 'UNAVAILABLE' });
      continue;
    }
    let extra = 0;
    let validOptions = true;
    const optionNames: Quote['lines'][number]['optionNames'] = [];
    for (const gid of item.groups) {
      const g = groups[gid];
      const picked = line.selections?.[gid] ?? [];
      if (picked.length < g.min || picked.length > g.max) validOptions = false;
      for (const oid of picked) {
        const o = g.options.find((x) => x.id === oid);
        if (!o) validOptions = false;
        else {
          extra += o.price;
          optionNames.push(o.name);
        }
      }
    }
    if (!validOptions) issues.push({ key: line.key, code: 'INVALID_OPTIONS' });
    if (!item.available) issues.push({ key: line.key, code: 'UNAVAILABLE' });
    const qty = Math.max(1, Math.min(20, Math.floor(line.qty)));
    lines.push({ ...line, qty, name: item.name, art: item.art, unitPrice: item.price + extra, lineTotal: (item.price + extra) * qty, optionNames, available: item.available });
  }
  const open = isOpen(rest.hours) && !rest.paused;
  if (!open) issues.push({ key: '*', code: 'CLOSED' });
  const subtotal = lines.reduce((s, l) => s + l.lineTotal, 0);
  const terms = deliveryTerms(rest.location, at, rest.prep, rest.tags.includes('free_delivery'));
  let deliveryFee = terms.fee;
  let discount = 0;
  // restaurant offers apply by themselves, on top of a code
  if (rest.id === 'r2') discount = +(lines.filter((l) => l.itemId === 'r2-mandi').reduce((s, l) => s + l.lineTotal, 0) * 0.15).toFixed(2);
  if (rest.id === 'r5' && subtotal > 50) {
    const wraps = lines.filter((l) => l.art === 'wrap').map((l) => l.unitPrice);
    if (wraps.length) discount = Math.min(...wraps);
  }
  let coupon: Quote['coupon'] = null;
  let couponError: string | null = null;
  const code = req.coupon?.trim().toUpperCase();
  if (code) {
    if (code === 'SUFRA20') {
      if (subtotal < 40) couponError = 'COUPON_MIN_SUBTOTAL';
      else {
        discount += Math.min(25, +(subtotal * 0.2).toFixed(2));
        coupon = { code, label: { ar: 'خصم 20% حتى 25 ر.س', en: '20% off, up to SAR 25' } };
      }
    } else if (code === 'FREEDEL') {
      deliveryFee = 0;
      coupon = { code, label: { ar: 'توصيل مجاني', en: 'Free delivery' } };
    } else couponError = 'COUPON_INVALID';
  }
  if (rest.id === 'r10' && userId && !db.data.orders.some((o) => o.userId === userId && o.restaurant.id === 'r10')) deliveryFee = 0;
  const tip = Math.max(0, Math.min(50, Math.round(req.tip ?? 0)));
  const serviceFee = lines.length ? SERVICE_FEE : 0;
  const taxable = Math.max(0, subtotal - discount + deliveryFee + serviceFee);
  const total = +(taxable + tip).toFixed(2);
  return {
    restaurantId: rest.id,
    lines,
    subtotal,
    deliveryFee: lines.length ? deliveryFee : 0,
    serviceFee,
    discount,
    tip,
    total,
    vat: +(taxable - taxable / 1.15).toFixed(2),
    minOrder: minOrder(rest),
    belowMinimum: subtotal < minOrder(rest),
    coupon,
    couponError,
    eta: terms.eta,
    issues,
  };
}

/* ───────── the order clock ───────── */

const ms = (iso?: string) => (iso ? Date.parse(iso) : NaN);
const at = (t: number) => new Date(t).toISOString();

/** Advances an order to wherever its clock says it should be now, filling in projected times. */
function simulate(o: Order, now = Date.now()) {
  if (o.speed === 1 || o.status === 'delivered' || o.status === 'cancelled' || o.status === 'rejected') return false;
  const rest = db.data.restaurants.find((r) => r.id === o.restaurant.id)!;
  const before = o.status;
  const t = o.timeline;
  if (!t.accepted) {
    const auto = ms(t.placed) + rest.autoAcceptSec * 1000;
    if (now < auto) {
      o.etaAt = at(now + ((o.prepMinutes + PICKUP_MIN + travelMinutes(o)) * 60000) / o.speed);
      return false;
    }
    t.accepted = t.preparing = at(auto);
  }
  const ready = t.ready ? ms(t.ready) : ms(t.preparing) + (o.prepMinutes * 60000) / o.speed;
  const pick = t.picked_up ? ms(t.picked_up) : ready + (PICKUP_MIN * 60000) / o.speed;
  const deliver = pick + (travelMinutes(o) * 60000) / o.speed;
  if (!o.courier) o.courier = couriers[parseInt(o.number.slice(-1), 10) % couriers.length];
  if (now >= ready && !t.ready) t.ready = at(ready);
  if (now >= pick && !t.picked_up) t.picked_up = at(pick);
  if (now >= deliver && !t.delivered) t.delivered = at(deliver);
  o.status = t.delivered ? 'delivered' : t.picked_up ? 'picked_up' : t.ready ? 'ready' : 'preparing';
  o.etaAt = at(deliver);
  if (o.status === 'delivered' && o.payment.method === 'cash') o.payment.status = 'paid';
  return o.status !== before;
}

function travelMinutes(o: Order) {
  return Math.round(6 + routeLength(o.route) * MAP.kmPerUnit * 2.4);
}

/** Run the clock on every order a request touches; persist only when something moved. */
function tick(list: Order[]) {
  let moved = false;
  for (const o of list) if (simulate(o)) moved = true;
  if (moved) db.commit(() => {});
}

/* ───────── routes ───────── */

const AUTH = { auth: true as const };
const PARTNER = { auth: ['partner'] as string[] };

function publicUser(u: User) {
  return u;
}

function partnerRestaurant(userId: string) {
  const u = db.data.users.find((x) => x.id === userId)!;
  return db.data.restaurants.find((r) => r.id === u.restaurantId) ?? fail(403, 'NO_RESTAURANT', 'Account is not linked to a restaurant');
}

const routes = {
  /* auth: phone + one-time code, the norm for Saudi delivery apps */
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
      user = { id: newId('u-'), name: body.name!.trim(), phone: otp.phone, role: 'customer', restaurantId: null, createdAt: new Date().toISOString() };
      const u = user;
      db.commit((d) => void d.users.push(u));
    }
    db.commit((d) => void (d.otps = d.otps.filter((o) => o.requestId !== otp.requestId)));
    return { token: signMockToken({ sub: user.id, role: user.role, name: user.name }), user: publicUser(user) };
  },
  'GET /auth/me': [({ user }: MockRequest) => db.data.users.find((u) => u.id === user!.sub) ?? fail(401, 'UNAUTHENTICATED', 'Gone'), AUTH],
  'POST /auth/logout': [() => null, AUTH],

  /* discovery */
  'GET /cuisines': () => cuisines.map((c) => ({ id: c.id, name: c.name, art: c.art, count: db.data.restaurants.filter((r) => r.cuisine === c.id).length })),
  'GET /restaurants': ({ query, user }: MockRequest) => {
    const loc = locationFrom(query, user);
    let list = db.data.restaurants.map((r) => summary(r, loc, user?.sub));
    const cuisine = q1(query.cuisine);
    if (cuisine) list = list.filter((r) => r.cuisine === cuisine);
    const filters = qAll(query.filter);
    if (filters.includes('free_delivery')) list = list.filter((r) => r.deliveryFee === 0);
    if (filters.includes('offer')) list = list.filter((r) => r.tags.includes('offer'));
    if (filters.includes('top_rated')) list = list.filter((r) => r.rating >= 4.7);
    if (filters.includes('open')) list = list.filter((r) => r.open);
    const sort = q1(query.sort) ?? 'recommended';
    list.sort((a, b) => {
      if (a.open !== b.open) return a.open ? -1 : 1;
      if (sort === 'rating') return b.rating - a.rating;
      if (sort === 'eta') return a.eta[0] - b.eta[0];
      if (sort === 'fee') return a.deliveryFee - b.deliveryFee;
      return b.rating * Math.log(b.reviews) - b.distanceKm * 0.6 - (a.rating * Math.log(a.reviews) - a.distanceKm * 0.6);
    });
    return paginate(list, query, 20);
  },
  'GET /restaurants/:slug': ({ params, query, user }: MockRequest) => {
    const r = db.data.restaurants.find((x) => x.slug === params.slug || x.id === params.slug) ?? fail(404, 'RESTAURANT_NOT_FOUND', 'Restaurant not found');
    const c = cuisineOf(r.cuisine);
    const result: Restaurant = {
      ...summary(r, locationFrom(query, user), user?.sub),
      hours: r.hours,
      categories: (r.cats ?? c.cats).map(([id, ar, en]) => ({ id, name: { ar, en } })),
      menu: db.data.items.filter((i) => i.restaurantId === r.id).map(toItem),
    };
    return result;
  },
  'GET /search': ({ query, user }: MockRequest) => {
    const q = norm(q1(query.q) ?? '');
    if (q.length < 2) return { restaurants: [], dishes: [] };
    const loc = locationFrom(query, user);
    const restaurants = db.data.restaurants.filter((r) => norm(`${r.name.ar} ${r.name.en} ${cuisineOf(r.cuisine).name.ar} ${cuisineOf(r.cuisine).name.en}`).includes(q)).map((r) => summary(r, loc, user?.sub));
    const dishes = db.data.items
      .filter((i) => norm(`${i.name.ar} ${i.name.en} ${i.desc.ar} ${i.desc.en}`).includes(q))
      .slice(0, 24)
      .map((i) => ({ item: toItem(i), restaurant: summary(db.data.restaurants.find((r) => r.id === i.restaurantId)!, loc, user?.sub) }));
    return { restaurants, dishes };
  },

  /* account */
  'GET /me/favorites': [({ user, query }: MockRequest) => (db.data.favorites[user!.sub] ?? []).map((id) => summary(db.data.restaurants.find((r) => r.id === id)!, locationFrom(query, user), user!.sub)), AUTH],
  'PUT /me/favorites/:id': [({ user, params }: MockRequest) => (db.commit((d) => void ((d.favorites[user!.sub] ??= []).includes(params.id) || d.favorites[user!.sub].push(params.id))), db.data.favorites[user!.sub]), AUTH],
  'DELETE /me/favorites/:id': [({ user, params }: MockRequest) => (db.commit((d) => void (d.favorites[user!.sub] = (d.favorites[user!.sub] ?? []).filter((x) => x !== params.id))), db.data.favorites[user!.sub]), AUTH],
  'GET /me/addresses': [({ user }: MockRequest) => db.data.addresses[user!.sub] ?? [], AUTH],
  'POST /me/addresses': [
    ({ user, body }: MockRequest<Omit<Address, 'id'>>) => {
      const details: Record<string, string> = {};
      if (!body.label?.trim()) details.label = 'REQUIRED';
      if (!body.district?.trim()) details.district = 'REQUIRED';
      if (!body.location || body.location.x < 0 || body.location.x > MAP.w || body.location.y < 0 || body.location.y > MAP.h) details.location = 'OUT_OF_ZONE';
      if (Object.keys(details).length) fail(422, 'VALIDATION', 'Invalid address', details);
      const a: Address = { ...body, id: newId('ad-') };
      db.commit((d) => void (d.addresses[user!.sub] ??= []).push(a));
      return a;
    },
    AUTH,
  ],
  'DELETE /me/addresses/:id': [({ user, params }: MockRequest) => void db.commit((d) => void (d.addresses[user!.sub] = (d.addresses[user!.sub] ?? []).filter((a) => a.id !== params.id))), AUTH],

  /* cart & orders */
  'POST /cart/quote': ({ body, user }: MockRequest<QuoteRequest>) => {
    const addr = user && body.addressId ? db.data.addresses[user.sub]?.find((a) => a.id === body.addressId) : undefined;
    return quote(body, user?.sub ?? null, addr?.location ?? DEFAULT_LOC);
  },
  'POST /orders': [
    ({ body, user }: MockRequest<QuoteRequest & { addressId: string; payment: 'card' | 'applepay' | 'cash' }>) => {
      const addr = db.data.addresses[user!.sub]?.find((a) => a.id === body.addressId) ?? fail(422, 'VALIDATION', 'Choose a delivery address', { addressId: 'REQUIRED' });
      const q = quote(body, user!.sub, addr.location);
      if (!q.lines.length) fail(422, 'CART_EMPTY', 'Cart is empty');
      if (q.issues.some((i) => i.code === 'CLOSED')) fail(409, 'RESTAURANT_CLOSED', 'The restaurant is not taking orders right now');
      if (q.issues.length) fail(409, 'ITEMS_CHANGED', 'Some items are unavailable', Object.fromEntries(q.issues.map((i) => [i.key, i.code])));
      if (q.belowMinimum) fail(422, 'BELOW_MINIMUM', `Minimum order is ${q.minOrder}`);
      if (body.coupon && q.couponError) fail(422, q.couponError, 'Coupon cannot be applied');
      if (!['card', 'applepay', 'cash'].includes(body.payment)) fail(422, 'VALIDATION', 'Payment method', { payment: 'INVALID' });
      const rest = db.data.restaurants.find((r) => r.id === q.restaurantId)!;
      const now = Date.now();
      const order: Order = {
        id: 'o' + db.data.seq,
        number: 'SF-' + db.data.seq,
        userId: user!.sub,
        customer: { name: db.data.users.find((u) => u.id === user!.sub)!.name, phone: db.data.users.find((u) => u.id === user!.sub)!.phone },
        restaurant: { id: rest.id, slug: rest.slug, name: rest.name, colors: rest.colors, art: cuisineOf(rest.cuisine).art as FoodArt, location: rest.location },
        address: addr,
        lines: q.lines,
        totals: { subtotal: q.subtotal, deliveryFee: q.deliveryFee, serviceFee: q.serviceFee, discount: q.discount, tip: q.tip, total: q.total, vat: q.vat },
        payment: { method: body.payment, status: body.payment === 'cash' ? 'pending' : 'paid' },
        status: 'placed',
        timeline: { placed: at(now) },
        etaAt: at(now),
        prepMinutes: rest.prep,
        courier: null,
        route: route(rest.location, addr.location),
        rating: null,
        rejectReason: null,
        createdAt: at(now),
        speed: SPEED,
      };
      simulate(order, now);
      db.commit((d) => {
        d.seq++;
        d.orders.unshift(order);
      });
      return order;
    },
    AUTH,
  ],
  'GET /orders': [
    ({ user, query }: MockRequest) => {
      const mine = db.data.orders.filter((o) => o.userId === user!.sub);
      tick(mine);
      return paginate(mine, query, 10);
    },
    AUTH,
  ],
  'GET /orders/:id': [
    ({ user, params }: MockRequest) => {
      const o = db.data.orders.find((x) => (x.id === params.id || x.number === params.id) && (x.userId === user!.sub || (user!.role === 'partner' && x.restaurant.id === db.data.users.find((u) => u.id === user!.sub)?.restaurantId))) ?? fail(404, 'ORDER_NOT_FOUND', 'Order not found');
      tick([o]);
      return o;
    },
    AUTH,
  ],
  'POST /orders/:id/cancel': [
    ({ user, params }: MockRequest) => {
      const o = db.data.orders.find((x) => x.id === params.id && x.userId === user!.sub) ?? fail(404, 'ORDER_NOT_FOUND', 'Order not found');
      tick([o]);
      if (o.status !== 'placed') fail(409, 'NOT_CANCELLABLE', 'The restaurant already started your order');
      db.commit(() => {
        o.status = 'cancelled';
        o.timeline.cancelled = at(Date.now());
        if (o.payment.status === 'paid') o.payment.status = 'refunded';
      });
      return o;
    },
    AUTH,
  ],
  'POST /orders/:id/rate': [
    ({ user, params, body }: MockRequest<{ restaurant: number; courier: number; comment?: string }>) => {
      const o = db.data.orders.find((x) => x.id === params.id && x.userId === user!.sub) ?? fail(404, 'ORDER_NOT_FOUND', 'Order not found');
      if (o.status !== 'delivered') fail(409, 'NOT_DELIVERED', 'Rate after delivery');
      if (![body.restaurant, body.courier].every((n) => n >= 1 && n <= 5)) fail(422, 'VALIDATION', 'Ratings 1-5', { restaurant: 'RANGE' });
      db.commit(() => void (o.rating = { restaurant: Math.round(body.restaurant), courier: Math.round(body.courier), comment: body.comment?.trim() ?? '' }));
      return o;
    },
    AUTH,
  ],

  /* partner (restaurant) */
  'GET /partner/orders': [
    ({ user, query }: MockRequest) => {
      const rest = partnerRestaurant(user!.sub);
      const list = db.data.orders.filter((o) => o.restaurant.id === rest.id);
      tick(list);
      const scope = q1(query.scope) ?? 'active';
      const active: OrderStatus[] = ['placed', 'accepted', 'preparing', 'ready', 'picked_up'];
      const filtered = scope === 'active' ? list.filter((o) => active.includes(o.status)) : list.filter((o) => !active.includes(o.status));
      return paginate(filtered, query, scope === 'active' ? 50 : 15);
    },
    PARTNER,
  ],
  'POST /partner/orders/:id/accept': [
    ({ user, params, body }: MockRequest<{ prepMinutes: number }>) => {
      const rest = partnerRestaurant(user!.sub);
      const o = db.data.orders.find((x) => x.id === params.id && x.restaurant.id === rest.id) ?? fail(404, 'ORDER_NOT_FOUND', 'Order not found');
      tick([o]);
      if (o.status !== 'placed') fail(409, 'INVALID_TRANSITION', 'Order is no longer waiting');
      const prep = Math.max(5, Math.min(60, Math.round(body?.prepMinutes ?? rest.prep)));
      db.commit(() => {
        o.timeline.accepted = o.timeline.preparing = at(Date.now());
        o.prepMinutes = prep;
        o.status = 'preparing';
        o.speed = SPEED; // a seeded order starts moving once accepted
        simulate(o);
      });
      return o;
    },
    PARTNER,
  ],
  'POST /partner/orders/:id/reject': [
    ({ user, params, body }: MockRequest<{ reason: string }>) => {
      const rest = partnerRestaurant(user!.sub);
      const o = db.data.orders.find((x) => x.id === params.id && x.restaurant.id === rest.id) ?? fail(404, 'ORDER_NOT_FOUND', 'Order not found');
      tick([o]);
      if (o.status !== 'placed') fail(409, 'INVALID_TRANSITION', 'Order is no longer waiting');
      if (!['busy', 'closing', 'item_unavailable'].includes(body?.reason)) fail(422, 'VALIDATION', 'Reason', { reason: 'INVALID' });
      db.commit(() => {
        o.status = 'rejected';
        o.timeline.rejected = at(Date.now());
        o.rejectReason = body.reason;
        if (o.payment.status === 'paid') o.payment.status = 'refunded';
      });
      return o;
    },
    PARTNER,
  ],
  'POST /partner/orders/:id/ready': [
    ({ user, params }: MockRequest) => {
      const rest = partnerRestaurant(user!.sub);
      const o = db.data.orders.find((x) => x.id === params.id && x.restaurant.id === rest.id) ?? fail(404, 'ORDER_NOT_FOUND', 'Order not found');
      tick([o]);
      if (o.status !== 'preparing') fail(409, 'INVALID_TRANSITION', 'Only orders being prepared can be marked ready');
      db.commit(() => {
        o.timeline.ready = at(Date.now());
        o.speed = SPEED;
        simulate(o);
      });
      return o;
    },
    PARTNER,
  ],
  'GET /partner/restaurant': [({ user }: MockRequest) => summary(partnerRestaurant(user!.sub), DEFAULT_LOC), PARTNER],
  'PATCH /partner/restaurant': [
    ({ user, body }: MockRequest<{ paused: boolean }>) => {
      const rest = partnerRestaurant(user!.sub);
      db.commit(() => void (rest.paused = !!body.paused));
      return summary(rest, DEFAULT_LOC);
    },
    PARTNER,
  ],
  'GET /partner/menu': [({ user }: MockRequest) => db.data.items.filter((i) => i.restaurantId === partnerRestaurant(user!.sub).id).map(toItem), PARTNER],
  'PATCH /partner/menu/:itemId': [
    ({ user, params, body }: MockRequest<{ available?: boolean; price?: number }>) => {
      const rest = partnerRestaurant(user!.sub);
      const item = db.data.items.find((i) => i.id === params.itemId && i.restaurantId === rest.id) ?? fail(404, 'ITEM_NOT_FOUND', 'Item not found');
      if (body.price !== undefined && !(body.price > 0 && body.price < 1000)) fail(422, 'VALIDATION', 'Price', { price: 'RANGE' });
      db.commit(() => {
        if (body.available !== undefined) item.available = body.available;
        if (body.price !== undefined) item.price = Math.round(body.price * 100) / 100;
      });
      return toItem(item);
    },
    PARTNER,
  ],
  'POST /partner/menu/import': [
    ({ user, body }: MockRequest<{ name: string; items: { name: string; price: number; category: string }[] }>) => {
      const rest = partnerRestaurant(user!.sub);
      const rows = (body?.items ?? []).filter((x) => x.name?.trim() && x.price > 0 && x.price < 1000);
      if (!rows.length) fail(422, 'VALIDATION', 'No items', { items: 'REQUIRED' });
      const cats = [...new Set(rows.map((x) => x.category.trim()))];
      db.commit((d) => {
        const name = body.name?.trim();
        if (name) rest.name = { ar: name, en: name };
        rest.cats = cats.map((c, i) => [`c${i}`, c, c]);
        d.items = d.items.filter((i) => i.restaurantId !== rest.id).concat(
          rows.map((x, n) => ({ id: `${rest.id}-own-${n}`, restaurantId: rest.id, name: { ar: x.name.trim(), en: x.name.trim() }, desc: { ar: '', en: '' }, price: Math.round(x.price * 100) / 100, art: 'bowl' as FoodArt, category: `c${cats.indexOf(x.category.trim())}`, popular: false, available: true, groups: [] })),
        );
        d.orders = d.orders.filter((o) => o.restaurant.id !== rest.id);
      });
      return summary(rest, DEFAULT_LOC);
    },
    PARTNER,
  ],
  'POST /partner/menu/restore': [
    ({ user }: MockRequest) => {
      const { id } = partnerRestaurant(user!.sub);
      const fresh = seed();
      db.commit((d) => {
        d.restaurants = d.restaurants.map((r) => (r.id === id ? fresh.restaurants.find((x) => x.id === id)! : r));
        d.items = d.items.filter((i) => i.restaurantId !== id).concat(fresh.items.filter((i) => i.restaurantId === id));
        d.orders = d.orders.filter((o) => o.restaurant.id !== id).concat(fresh.orders.filter((o) => o.restaurant.id === id)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        d.seq = Math.max(d.seq, fresh.seq);
      });
      return summary(partnerRestaurant(user!.sub), DEFAULT_LOC);
    },
    PARTNER,
  ],
  'GET /partner/stats': [
    ({ user }: MockRequest) => {
      const rest = partnerRestaurant(user!.sub);
      const midnight = new Date();
      midnight.setHours(0, 0, 0, 0);
      const today = db.data.orders.filter((o) => o.restaurant.id === rest.id && Date.parse(o.createdAt) >= midnight.getTime() && o.status !== 'rejected' && o.status !== 'cancelled');
      tick(today);
      const preps = today.filter((o) => o.timeline.accepted && o.timeline.ready).map((o) => ((Date.parse(o.timeline.ready!) - Date.parse(o.timeline.accepted!)) * o.speed) / 60000);
      const qty = new Map<string, number>();
      today.forEach((o) => o.lines.forEach((l) => qty.set(l.itemId, (qty.get(l.itemId) ?? 0) + l.qty)));
      const rated = db.data.orders.filter((o) => o.restaurant.id === rest.id && o.rating);
      const stats: PartnerStats = {
        today: {
          revenue: +today.reduce((s, o) => s + o.totals.subtotal - o.totals.discount, 0).toFixed(2),
          orders: today.length,
          avgPrep: preps.length ? Math.round(preps.reduce((a, b) => a + b, 0) / preps.length) : rest.prep,
          rating: rated.length ? Math.round((rated.reduce((s, o) => s + o.rating!.restaurant, 0) / rated.length) * 10) / 10 : rest.rating,
        },
        hourly: Array.from({ length: 24 }, (_, h) => ({ hour: h, orders: today.filter((o) => new Date(o.createdAt).getHours() === h).length })),
        top: [...qty.entries()]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 5)
          .map(([itemId, n]) => {
            const it = db.data.items.find((i) => i.id === itemId)!;
            return { itemId, name: it.name, art: it.art, qty: n };
          }),
      };
      return stats;
    },
    PARTNER,
  ],
} as const;

export { demoAccounts };
