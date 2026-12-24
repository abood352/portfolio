import { signMockToken } from '@pf/core/auth';
import { createDb, newId, type MockDb } from '@pf/core/db';
import { createMockServer, fail, paginate, q1, qAll, type MockRequest } from '@pf/core/mock';
import type {
  AdminStats,
  Address,
  CheckoutRequest,
  Coupon,
  Customer,
  Order,
  OrderStatus,
  Product,
  ProductInput,
  Quote,
  QuoteRequest,
  StatsRange,
  User,
} from '../api/types';
import { artisans, categories, cities, colors, demoAccounts, hashPassword, seed, SEED_VERSION, type Db, type DbProduct } from './seed';

/**
 * Raff's simulated backend. Every route here is documented in docs/api-contract.md
 * with the same path, body and response; the business rules (stock, VAT, shipping,
 * coupons, order state machine) are the ones the real backend must enforce.
 */
const VAT = 0.15;
const FREE_SHIPPING_FROM = 300;
const SHIPPING_FEES = { standard: 25, express: 45, pickup: 0 } as const;
const COD_FEE = 15;

let db: MockDb<Db>;

export async function createRaffServer() {
  const [a, c] = await Promise.all([hashPassword(demoAccounts.admin.password), hashPassword(demoAccounts.customer.password)]);
  db = createDb<Db>('raff', SEED_VERSION, () => seed(a, c));
  return createMockServer(routes);
}

export function resetRaffDb() {
  db?.reset();
}

/* ───────── mapping DB rows to wire shapes ───────── */

function reviewStats(productId: string) {
  const list = db.data.reviews.filter((r) => r.productId === productId);
  const avg = list.length ? list.reduce((s, r) => s + r.rating, 0) / list.length : 0;
  return { rating: Math.round(avg * 10) / 10, reviewCount: list.length };
}

function toProduct(p: DbProduct): Product {
  const artisan = artisans.find((x) => x.id === p.artisanId)!;
  return {
    id: p.id,
    slug: p.slug,
    category: p.category,
    artisan,
    art: p.art,
    name: p.name,
    blurb: p.blurb,
    material: p.material,
    size: p.size,
    price: p.price,
    compareAt: p.compareAt,
    tags: p.tags,
    status: p.status,
    createdAt: p.createdAt,
    variants: p.variants.map((v) => ({ id: v.id, color: v.color, stock: v.stock, name: colors[v.color]?.name ?? { ar: v.color, en: v.color }, hex: colors[v.color]?.hex ?? '#999999' })),
    ...reviewStats(p.id),
  };
}

const publicUser = ({ passwordHash: _ignored, ...u }: Db['users'][number]): User => u;

const findProduct = (key: string) => db.data.products.find((p) => !p.deletedAt && (p.slug === key || p.id === key));
/** listed in the storefront */
const visible = (p: DbProduct) => p.status === 'active' && !p.deletedAt;

/* ───────── pricing: the single source of truth for totals ───────── */

function quote(req: QuoteRequest, userId: string | null): Quote {
  const issues: Quote['issues'] = [];
  const lines: Quote['lines'] = [];
  for (const item of req.items ?? []) {
    const p = db.data.products.find((x) => x.id === item.productId);
    const v = p?.variants.find((x) => x.id === item.variantId);
    if (!p || !v || !visible(p)) {
      issues.push({ variantId: item.variantId, code: 'UNAVAILABLE', available: 0 });
      continue;
    }
    const qty = Math.max(1, Math.min(10, Math.floor(item.qty)));
    if (v.stock === 0) issues.push({ variantId: v.id, code: 'OUT_OF_STOCK', available: 0 });
    else if (v.stock < qty) issues.push({ variantId: v.id, code: 'INSUFFICIENT_STOCK', available: v.stock });
    lines.push({
      productId: p.id,
      variantId: v.id,
      qty,
      slug: p.slug,
      name: p.name,
      art: p.art,
      variantName: colors[v.color].name,
      hex: colors[v.color].hex,
      unitPrice: p.price,
      lineTotal: p.price * qty,
      available: v.stock,
    });
  }
  const subtotal = lines.reduce((s, l) => s + l.lineTotal, 0);
  const method = req.shipping ?? 'standard';
  let shipping = method === 'standard' && subtotal >= FREE_SHIPPING_FROM ? 0 : SHIPPING_FEES[method];
  if (subtotal === 0) shipping = 0;

  let discount = 0;
  let coupon: Quote['coupon'] = null;
  let couponError: string | null = null;
  if (req.coupon) {
    const c = db.data.coupons.find((x) => x.code === req.coupon!.trim().toUpperCase());
    if (!c || !c.active || (c.expiresAt && new Date(c.expiresAt) < new Date())) couponError = 'COUPON_INVALID';
    else if (c.maxUses !== null && c.uses >= c.maxUses) couponError = 'COUPON_EXHAUSTED';
    else if (subtotal < c.minSubtotal) couponError = 'COUPON_MIN_SUBTOTAL';
    else if (c.code === 'WELCOME' && userId && db.data.orders.some((o) => o.userId === userId)) couponError = 'COUPON_FIRST_ORDER';
    else {
      coupon = { code: c.code, label: c.label };
      if (c.type === 'percent') discount = Math.round(subtotal * c.value) / 100;
      if (c.type === 'fixed') discount = Math.min(c.value, subtotal);
      if (c.type === 'shipping') shipping = 0;
    }
  }
  const codFee = req.payment === 'cod' ? COD_FEE : 0;
  const total = Math.max(0, +(subtotal - discount + shipping + codFee).toFixed(2));
  return { lines, subtotal, discount, shipping, codFee, total, vat: +(total - total / (1 + VAT)).toFixed(2), coupon, couponError, freeShippingFrom: FREE_SHIPPING_FROM, issues };
}

/* ───────── validation helpers ───────── */

function requireFields<T extends object>(body: T, fields: (keyof T)[]) {
  const details: Record<string, string> = {};
  for (const f of fields) if (!body?.[f] || String(body[f]).trim() === '') details[f as string] = 'REQUIRED';
  if (Object.keys(details).length) fail(422, 'VALIDATION', 'Missing required fields', details);
}

const emailOk = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

function sortProducts(list: DbProduct[], sort: string | undefined) {
  const s = [...list];
  switch (sort) {
    case 'price_asc':
      return s.sort((a, b) => a.price - b.price);
    case 'price_desc':
      return s.sort((a, b) => b.price - a.price);
    case 'newest':
      return s.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    case 'rating':
      return s.sort((a, b) => reviewStats(b.id).rating - reviewStats(a.id).rating);
    default:
      return s.sort((a, b) => b.sold - a.sold);
  }
}

const norm = (s: string) => s.toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[ًٌٍَُِّْ]/g, '');

function advance(order: Order, status: OrderStatus) {
  order.status = status;
  order.timeline.push({ status, at: new Date().toISOString() });
  if (status === 'shipped' && !order.trackingCode) order.trackingCode = 'SPL' + Math.floor(1e9 + Math.random() * 9e9);
}

const transitions: Record<OrderStatus, OrderStatus[]> = {
  pending_payment: ['cancelled'],
  paid: ['processing', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
};

function restock(order: Order) {
  for (const l of order.lines) {
    const v = db.data.products.find((p) => p.id === l.productId)?.variants.find((x) => x.id === l.variantId);
    if (v) v.stock += l.qty;
  }
}

/* ───────── stats ───────── */

function stats(range: StatsRange): AdminStats {
  const days = range === '7d' ? 7 : range === '90d' ? 90 : 30;
  const now = Date.now();
  const start = now - days * 86_400_000;
  const prevStart = start - days * 86_400_000;
  const live = db.data.orders.filter((o) => o.status !== 'cancelled' && o.status !== 'pending_payment');
  const cur = live.filter((o) => +new Date(o.createdAt) >= start);
  const prev = live.filter((o) => +new Date(o.createdAt) >= prevStart && +new Date(o.createdAt) < start);
  const sum = (l: Order[]) => l.reduce((s, o) => s + o.totals.total, 0);
  const uniq = (l: Order[]) => new Set(l.map((o) => o.userId ?? o.email)).size;
  const delta = (a: number, b: number) => (b === 0 ? 0 : (a - b) / b);

  const series: AdminStats['series'] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now - i * 86_400_000).toISOString().slice(0, 10);
    const dayOrders = cur.filter((o) => o.createdAt.slice(0, 10) === d);
    series.push({ date: d, revenue: Math.round(sum(dayOrders)), orders: dayOrders.length });
  }

  const units = new Map<string, { units: number; revenue: number }>();
  const byCat = new Map<string, number>();
  for (const o of cur)
    for (const l of o.lines) {
      const u = units.get(l.productId) ?? { units: 0, revenue: 0 };
      u.units += l.qty;
      u.revenue += l.lineTotal;
      units.set(l.productId, u);
      const cat = db.data.products.find((p) => p.id === l.productId)?.category ?? 'other';
      byCat.set(cat, (byCat.get(cat) ?? 0) + l.lineTotal);
    }
  const topProducts = [...units.entries()]
    .sort((a, b) => b[1].revenue - a[1].revenue)
    .slice(0, 5)
    .map(([id, u]) => {
      const p = db.data.products.find((x) => x.id === id)!;
      return { productId: id, slug: p.slug, name: p.name, art: p.art, hex: colors[p.variants[0].color].hex, ...u };
    });
  const lowStock = db.data.products
    .filter((p) => !p.deletedAt)
    .flatMap((p) => p.variants.filter((v) => v.stock <= 3).map((v) => ({ productId: p.id, slug: p.slug, name: p.name, variantId: v.id, variantName: colors[v.color].name, stock: v.stock })))
    .sort((a, b) => a.stock - b.stock)
    .slice(0, 8);
  const statusCounts = { pending_payment: 0, paid: 0, processing: 0, shipped: 0, delivered: 0, cancelled: 0 } as Record<OrderStatus, number>;
  db.data.orders.filter((o) => +new Date(o.createdAt) >= start).forEach((o) => statusCounts[o.status]++);

  const revenue = sum(cur);
  const aov = cur.length ? revenue / cur.length : 0;
  const prevAov = prev.length ? sum(prev) / prev.length : 0;
  return {
    range,
    revenue: Math.round(revenue),
    orders: cur.length,
    aov: Math.round(aov),
    customers: uniq(cur),
    deltas: { revenue: delta(revenue, sum(prev)), orders: delta(cur.length, prev.length), aov: delta(aov, prevAov), customers: delta(uniq(cur), uniq(prev)) },
    series,
    byCategory: [...byCat.entries()].map(([category, revenue]) => ({ category, revenue: Math.round(revenue) })).sort((a, b) => b.revenue - a.revenue),
    topProducts,
    lowStock,
    statusCounts,
  };
}

/* ───────── routes ───────── */

const ADMIN = { auth: ['admin'] as string[] };
const AUTH = { auth: true as const };

const routes = {
  /* auth */
  'POST /auth/register': async ({ body }: MockRequest<{ name: string; email: string; phone: string; password: string }>) => {
    requireFields(body, ['name', 'email', 'password']);
    if (!emailOk(body.email)) fail(422, 'VALIDATION', 'Invalid email', { email: 'INVALID' });
    if (body.password.length < 8) fail(422, 'VALIDATION', 'Password too short', { password: 'TOO_SHORT' });
    const email = body.email.trim().toLowerCase();
    if (db.data.users.some((u) => u.email === email)) fail(409, 'EMAIL_TAKEN', 'An account with this email exists', { email: 'TAKEN' });
    const user = { id: newId('u-'), name: body.name.trim(), email, phone: body.phone ?? '', role: 'customer' as const, createdAt: new Date().toISOString(), passwordHash: await hashPassword(body.password) };
    db.commit((d) => void d.users.push(user));
    return { token: signMockToken({ sub: user.id, role: user.role, name: user.name }), user: publicUser(user) };
  },
  'POST /auth/login': async ({ body }: MockRequest<{ email: string; password: string }>) => {
    requireFields(body, ['email', 'password']);
    const user = db.data.users.find((u) => u.email === body.email.trim().toLowerCase());
    if (!user || !user.passwordHash || user.passwordHash !== (await hashPassword(body.password))) fail(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect');
    return { token: signMockToken({ sub: user!.id, role: user!.role, name: user!.name }), user: publicUser(user!) };
  },
  'GET /auth/me': [({ user }: MockRequest) => publicUser(db.data.users.find((u) => u.id === user!.sub) ?? fail(401, 'UNAUTHENTICATED', 'User no longer exists')), AUTH],
  'POST /auth/logout': [() => null, AUTH],

  /* catalog */
  'GET /categories': () => categories.map((c) => ({ ...c, count: db.data.products.filter((p) => p.category === c.id && visible(p)).length })),
  'GET /products': ({ query }: MockRequest) => {
    let list = db.data.products.filter(visible);
    const cats = qAll(query.category);
    if (cats.length) list = list.filter((p) => cats.includes(p.category));
    const cols = qAll(query.color);
    if (cols.length) list = list.filter((p) => p.variants.some((v) => cols.includes(v.color)));
    const min = Number(q1(query.minPrice));
    const max = Number(q1(query.maxPrice));
    if (min) list = list.filter((p) => p.price >= min);
    if (max) list = list.filter((p) => p.price <= max);
    if (q1(query.inStock) === 'true') list = list.filter((p) => p.variants.some((v) => v.stock > 0));
    const tag = q1(query.tag);
    if (tag) list = list.filter((p) => p.tags.includes(tag as never));
    const q = q1(query.q);
    if (q) {
      const n = norm(q);
      list = list.filter((p) => norm(`${p.name.ar} ${p.name.en} ${p.blurb.ar} ${p.blurb.en} ${p.material.ar} ${p.material.en}`).includes(n));
    }
    const page = paginate(sortProducts(list, q1(query.sort)), query, 12);
    return { ...page, items: page.items.map(toProduct) };
  },
  'GET /products/:slug': ({ params }: MockRequest) => {
    const p = findProduct(params.slug);
    if (!p || !visible(p)) fail(404, 'PRODUCT_NOT_FOUND', 'Product not found');
    return toProduct(p!);
  },
  'GET /products/:slug/related': ({ params }: MockRequest) => {
    const p = findProduct(params.slug) ?? fail(404, 'PRODUCT_NOT_FOUND', 'Product not found');
    return sortProducts(db.data.products.filter((x) => x.category === p.category && x.id !== p.id && visible(x)), 'popular').slice(0, 4).map(toProduct);
  },
  'GET /products/:slug/reviews': ({ params, query }: MockRequest) => {
    const p = findProduct(params.slug) ?? fail(404, 'PRODUCT_NOT_FOUND', 'Product not found');
    const list = db.data.reviews.filter((r) => r.productId === p.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const breakdown = [5, 4, 3, 2, 1].map((star) => ({ star, count: list.filter((r) => r.rating === star).length }));
    return { ...paginate(list, query, 4), breakdown, ...reviewStats(p.id) };
  },
  'POST /products/:slug/reviews': [
    ({ params, body, user }: MockRequest<{ rating: number; body: string }>) => {
      const p = findProduct(params.slug) ?? fail(404, 'PRODUCT_NOT_FOUND', 'Product not found');
      if (!(body.rating >= 1 && body.rating <= 5)) fail(422, 'VALIDATION', 'Rating 1-5', { rating: 'RANGE' });
      if (!body.body || body.body.trim().length < 4) fail(422, 'VALIDATION', 'Review too short', { body: 'TOO_SHORT' });
      const bought = db.data.orders.some((o) => o.userId === user!.sub && o.status === 'delivered' && o.lines.some((l) => l.productId === p.id));
      const review = { id: newId('rv-'), productId: p.id, author: user!.name, city: '', rating: Math.round(body.rating), body: body.body.trim(), verified: bought, createdAt: new Date().toISOString() };
      db.commit((d) => void d.reviews.push(review));
      return review;
    },
    AUTH,
  ],
  'GET /search/suggest': ({ query }: MockRequest) => {
    const q = norm(q1(query.q) ?? '');
    if (q.length < 2) return [];
    return db.data.products
      .filter((p) => visible(p) && norm(`${p.name.ar} ${p.name.en}`).includes(q))
      .slice(0, 6)
      .map((p) => ({ slug: p.slug, name: p.name, art: p.art, hex: colors[p.variants[0].color].hex, price: p.price }));
  },

  /* cart & checkout */
  'POST /cart/quote': ({ body, user }: MockRequest<QuoteRequest>) => quote(body, user?.sub ?? null),
  'POST /checkout': ({ body, user }: MockRequest<CheckoutRequest>) => {
    requireFields(body, ['email', 'address', 'shipping', 'payment']);
    if (!emailOk(body.email)) fail(422, 'VALIDATION', 'Invalid email', { email: 'INVALID' });
    const a = body.address;
    requireFields(a, ['name', 'phone', 'city', 'district', 'street', 'building']);
    if (body.shipping === 'express' && !['الرياض', 'جدة', 'الدمام', 'الخبر'].includes(a.city)) fail(422, 'EXPRESS_UNAVAILABLE', 'Express is only available in Riyadh, Jeddah, Dammam and Khobar');
    const q = quote(body, user?.sub ?? null);
    if (!q.lines.length) fail(422, 'CART_EMPTY', 'Cart is empty');
    if (q.issues.length) fail(409, 'STOCK_CHANGED', 'Some items are no longer available in the requested quantity', Object.fromEntries(q.issues.map((i) => [i.variantId, i.code])));
    if (body.coupon && q.couponError) fail(422, q.couponError, 'Coupon cannot be applied');
    if (body.payment === 'installments' && q.total < 100) fail(422, 'INSTALLMENTS_MIN', 'Installments need a total of at least SAR 100');

    const now = new Date();
    const seq = db.data.orderSeq;
    const needs3ds = body.payment === 'mada' || body.payment === 'card';
    const order: Order = {
      id: 'o' + seq,
      number: 'RF-' + seq,
      userId: user?.sub ?? null,
      email: body.email.trim().toLowerCase(),
      lines: q.lines,
      totals: { subtotal: q.subtotal, discount: q.discount, shipping: q.shipping, codFee: q.codFee, total: q.total, vat: q.vat },
      coupon: q.coupon?.code ?? null,
      address: { ...a, phone: a.phone },
      shipping: body.shipping,
      payment: {
        method: body.payment,
        status: needs3ds ? 'requires_action' : body.payment === 'cod' ? 'cod' : 'paid',
        last4: body.card?.last4,
        installments:
          body.payment === 'installments'
            ? [0, 1, 2, 3].map((i) => ({ due: new Date(now.getTime() + i * 30 * 86_400_000).toISOString(), amount: +(q.total / 4).toFixed(2), paid: i === 0 }))
            : undefined,
      },
      status: needs3ds ? 'pending_payment' : body.payment === 'cod' ? 'processing' : 'paid',
      timeline: [{ status: needs3ds ? 'pending_payment' : body.payment === 'cod' ? 'processing' : 'paid', at: now.toISOString() }],
      trackingCode: null,
      createdAt: now.toISOString(),
    };
    let paymentId: string | null = null;
    db.commit((d) => {
      d.orderSeq++;
      // reserve stock at order time; released again if payment fails or the order is cancelled
      for (const l of q.lines) {
        const v = d.products.find((p) => p.id === l.productId)!.variants.find((x) => x.id === l.variantId)!;
        v.stock -= l.qty;
        d.products.find((p) => p.id === l.productId)!.sold += l.qty;
      }
      if (q.coupon) d.coupons.find((c) => c.code === q.coupon!.code)!.uses++;
      d.orders.unshift(order);
      if (needs3ds) {
        paymentId = newId('pay_');
        d.payments.push({ id: paymentId, orderId: order.id, status: 'requires_action', otp: '1234' });
      }
      if (user && body.saveAddress) {
        const list = (d.addresses[user.sub] ??= []);
        if (!list.some((x) => x.building === a.building && x.street === a.street)) list.push({ id: newId('ad'), label: 'عنوان', ...a });
      }
    });
    return { order, nextAction: paymentId ? { type: '3ds', paymentId } : null };
  },
  'POST /payments/:id/confirm': ({ params, body }: MockRequest<{ otp: string }>) => {
    const pay = db.data.payments.find((p) => p.id === params.id) ?? fail(404, 'PAYMENT_NOT_FOUND', 'Payment not found');
    const order = db.data.orders.find((o) => o.id === pay.orderId)!;
    if (pay.status !== 'requires_action') return order;
    if (body?.otp !== pay.otp) {
      db.commit(() => {
        pay.status = 'failed';
        order.payment.status = 'failed';
        advance(order, 'cancelled');
        restock(order);
      });
      fail(402, 'PAYMENT_DECLINED', 'The bank declined the verification code');
    }
    db.commit(() => {
      pay.status = 'paid';
      order.payment.status = 'paid';
      advance(order, 'paid');
    });
    return order;
  },

  /* orders */
  'GET /orders': [({ user, query }: MockRequest) => paginate(db.data.orders.filter((o) => o.userId === user!.sub), query, 10), AUTH],
  'GET /orders/:number': ({ params, query, user }: MockRequest) => {
    const o = db.data.orders.find((x) => x.number === params.number) ?? fail(404, 'ORDER_NOT_FOUND', 'Order not found');
    // guests look an order up with its email, signed-in owners and admins don't need to
    const email = q1(query.email)?.trim().toLowerCase();
    if (!(user && (user.role === 'admin' || user.sub === o.userId)) && email !== o.email) fail(404, 'ORDER_NOT_FOUND', 'Order not found');
    return o;
  },
  'POST /orders/:number/cancel': [
    ({ params, user }: MockRequest) => {
      const o = db.data.orders.find((x) => x.number === params.number && x.userId === user!.sub) ?? fail(404, 'ORDER_NOT_FOUND', 'Order not found');
      if (!['paid', 'processing', 'pending_payment'].includes(o.status)) fail(409, 'NOT_CANCELLABLE', 'This order has already shipped');
      db.commit(() => {
        advance(o, 'cancelled');
        if (o.payment.status === 'paid') o.payment.status = 'refunded';
        restock(o);
      });
      return o;
    },
    AUTH,
  ],

  /* account */
  'GET /me/wishlist': [({ user }: MockRequest) => (db.data.wishlists[user!.sub] ?? []).map((id) => db.data.products.find((p) => p.id === id)).filter(Boolean).map((p) => toProduct(p!)), AUTH],
  'PUT /me/wishlist/:productId': [
    ({ user, params }: MockRequest) => {
      if (!db.data.products.some((p) => p.id === params.productId)) fail(404, 'PRODUCT_NOT_FOUND', 'Product not found');
      db.commit((d) => {
        const list = (d.wishlists[user!.sub] ??= []);
        if (!list.includes(params.productId)) list.unshift(params.productId);
      });
      return db.data.wishlists[user!.sub];
    },
    AUTH,
  ],
  'DELETE /me/wishlist/:productId': [
    ({ user, params }: MockRequest) => {
      db.commit((d) => void (d.wishlists[user!.sub] = (d.wishlists[user!.sub] ?? []).filter((id) => id !== params.productId)));
      return db.data.wishlists[user!.sub];
    },
    AUTH,
  ],
  'GET /me/addresses': [({ user }: MockRequest) => db.data.addresses[user!.sub] ?? [], AUTH],
  'POST /me/addresses': [
    ({ user, body }: MockRequest<Omit<Address, 'id'>>) => {
      requireFields(body, ['name', 'phone', 'city', 'district', 'street', 'building']);
      const address = { ...body, id: newId('ad') };
      db.commit((d) => void (d.addresses[user!.sub] ??= []).push(address));
      return address;
    },
    AUTH,
  ],
  'DELETE /me/addresses/:id': [({ user, params }: MockRequest) => void db.commit((d) => void (d.addresses[user!.sub] = (d.addresses[user!.sub] ?? []).filter((a) => a.id !== params.id))), AUTH],

  /* admin */
  'GET /admin/stats': [({ query }: MockRequest) => stats((q1(query.range) as StatsRange) ?? '30d'), ADMIN],
  'GET /admin/orders': [
    ({ query }: MockRequest) => {
      let list = db.data.orders;
      const status = q1(query.status);
      if (status) list = list.filter((o) => o.status === status);
      const q = q1(query.q)?.trim().toLowerCase();
      if (q) list = list.filter((o) => o.number.toLowerCase().includes(q) || o.email.includes(q) || o.address.name.includes(q) || o.address.city.includes(q));
      return paginate(list, query, 12);
    },
    ADMIN,
  ],
  'PATCH /admin/orders/:number': [
    ({ params, body }: MockRequest<{ status: OrderStatus }>) => {
      const o = db.data.orders.find((x) => x.number === params.number) ?? fail(404, 'ORDER_NOT_FOUND', 'Order not found');
      if (!transitions[o.status].includes(body.status)) fail(409, 'INVALID_TRANSITION', `Cannot move from ${o.status} to ${body.status}`);
      db.commit(() => {
        advance(o, body.status);
        if (body.status === 'cancelled') {
          if (o.payment.status === 'paid') o.payment.status = 'refunded';
          restock(o);
        }
      });
      return o;
    },
    ADMIN,
  ],
  'GET /admin/products': [
    ({ query }: MockRequest) => {
      let list = db.data.products.filter((p) => !p.deletedAt);
      const q = q1(query.q);
      if (q) list = list.filter((p) => norm(`${p.name.ar} ${p.name.en} ${p.slug}`).includes(norm(q)));
      const cat = q1(query.category);
      if (cat) list = list.filter((p) => p.category === cat);
      if (q1(query.stock) === 'low') list = list.filter((p) => p.variants.some((v) => v.stock <= 3));
      const page = paginate(list, query, 10);
      return { ...page, items: page.items.map((p) => ({ ...toProduct(p), sold: p.sold })) };
    },
    ADMIN,
  ],
  'POST /admin/products': [
    ({ body }: MockRequest<ProductInput>) => {
      validateProduct(body);
      const id = 'p' + String(db.data.products.length + 1).padStart(3, '0') + newId('').slice(0, 3);
      const latin = (body.name.en || '').toLowerCase();
      const slug = (/[a-z]/.test(latin) && latin.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')) || id;
      if (db.data.products.some((p) => p.slug === slug)) fail(409, 'SLUG_TAKEN', 'A product with this name exists', { 'name.en': 'TAKEN' });
      const p: DbProduct = {
        id,
        slug,
        artisanId: 'a6',
        category: body.category,
        art: body.art,
        name: body.name,
        blurb: body.blurb,
        material: body.material ?? { ar: '', en: '' },
        size: body.size ?? { ar: '', en: '' },
        price: body.price,
        compareAt: body.compareAt,
        tags: ['new'],
        variants: body.variants.map((v, i) => ({ id: `${id}-${i + 1}`, color: v.color, stock: v.stock })),
        status: body.status,
        createdAt: new Date().toISOString(),
        sold: 0,
      };
      db.commit((d) => void d.products.unshift(p));
      return toProduct(p);
    },
    ADMIN,
  ],
  'PATCH /admin/products/:id': [
    ({ params, body }: MockRequest<Partial<ProductInput>>) => {
      const p = db.data.products.find((x) => x.id === params.id) ?? fail(404, 'PRODUCT_NOT_FOUND', 'Product not found');
      validateProduct({ ...toInput(p), ...body });
      db.commit(() => {
        const { variants, ...rest } = body;
        Object.assign(p, rest);
        if (variants) p.variants = variants.map((v, i) => ({ id: v.id ?? `${p.id}-n${i}${newId('').slice(0, 3)}`, color: v.color, stock: v.stock }));
        if (p.compareAt !== null && p.compareAt <= p.price) p.compareAt = null;
        p.tags = p.compareAt ? [...new Set([...p.tags, 'sale' as const])] : p.tags.filter((t) => t !== 'sale');
      });
      return toProduct(p);
    },
    ADMIN,
  ],
  'DELETE /admin/products/:id': [
    ({ params }: MockRequest) => {
      const p = db.data.products.find((x) => x.id === params.id && !x.deletedAt) ?? fail(404, 'PRODUCT_NOT_FOUND', 'Product not found');
      // soft delete: order history keeps pointing at it, and the dashboard can undo
      db.commit(() => void (p.deletedAt = new Date().toISOString()));
      return null;
    },
    ADMIN,
  ],
  'POST /admin/products/:id/restore': [
    ({ params }: MockRequest) => {
      const p = db.data.products.find((x) => x.id === params.id) ?? fail(404, 'PRODUCT_NOT_FOUND', 'Product not found');
      db.commit(() => void (p.deletedAt = null));
      return toProduct(p);
    },
    ADMIN,
  ],
  'GET /admin/coupons': [() => db.data.coupons, ADMIN],
  'POST /admin/coupons': [
    ({ body }: MockRequest<Omit<Coupon, 'id' | 'uses'>>) => {
      requireFields(body, ['code', 'type']);
      const code = body.code.trim().toUpperCase();
      if (!/^[A-Z0-9]{3,20}$/.test(code)) fail(422, 'VALIDATION', 'Code must be 3-20 letters/digits', { code: 'FORMAT' });
      if (db.data.coupons.some((c) => c.code === code)) fail(409, 'CODE_TAKEN', 'Coupon code exists', { code: 'TAKEN' });
      if (body.type === 'percent' && !(body.value > 0 && body.value <= 90)) fail(422, 'VALIDATION', 'Percent must be 1-90', { value: 'RANGE' });
      if (body.type === 'fixed' && !(body.value > 0)) fail(422, 'VALIDATION', 'Value must be positive', { value: 'RANGE' });
      const c: Coupon = { ...body, code, id: newId('c'), uses: 0 };
      db.commit((d) => void d.coupons.unshift(c));
      return c;
    },
    ADMIN,
  ],
  'PATCH /admin/coupons/:id': [
    ({ params, body }: MockRequest<Partial<Coupon>>) => {
      const c = db.data.coupons.find((x) => x.id === params.id) ?? fail(404, 'COUPON_NOT_FOUND', 'Coupon not found');
      if (body.type === 'percent' && body.value !== undefined && !(body.value > 0 && body.value <= 90)) fail(422, 'VALIDATION', 'Percent must be 1-90', { value: 'RANGE' });
      if (body.type === 'fixed' && body.value !== undefined && !(body.value > 0)) fail(422, 'VALIDATION', 'Value must be positive', { value: 'RANGE' });
      // id, code and usage count never change; maxUses may be cleared to null
      const { id: _id, code: _code, uses: _uses, ...patch } = body;
      db.commit(() => void Object.assign(c, patch));
      return c;
    },
    ADMIN,
  ],
  'DELETE /admin/coupons/:id': [({ params }: MockRequest) => void db.commit((d) => void (d.coupons = d.coupons.filter((c) => c.id !== params.id))), ADMIN],
  'DELETE /admin/sample-data': [
    () =>
      void db.commit((d) => {
        d.products = [];
        d.reviews = [];
        d.orders = [];
        d.payments = [];
        d.wishlists = {};
        // the two demo sign-ins stay so the dashboard remains reachable
        d.users = d.users.filter((u) => u.passwordHash);
      }),
    ADMIN,
  ],
  'GET /admin/customers': [
    ({ query }: MockRequest) => {
      let list: Customer[] = db.data.users
        .filter((u) => u.role === 'customer')
        .map((u) => {
          const mine = db.data.orders.filter((o) => o.userId === u.id && o.status !== 'cancelled');
          return { ...publicUser(u), orders: mine.length, spent: Math.round(mine.reduce((s, o) => s + o.totals.total, 0)), lastOrderAt: mine[0]?.createdAt ?? null, city: mine[0]?.address.city ?? null };
        });
      const q = q1(query.q)?.trim();
      if (q) list = list.filter((c) => c.name.includes(q) || c.email.includes(q.toLowerCase()) || c.phone.includes(q));
      list.sort((a, b) => (q1(query.sort) === 'recent' ? (b.lastOrderAt ?? '').localeCompare(a.lastOrderAt ?? '') : b.spent - a.spent));
      return paginate(list, query, 12);
    },
    ADMIN,
  ],
} as const;

function toInput(p: DbProduct): ProductInput {
  return { name: p.name, blurb: p.blurb, category: p.category, art: p.art, price: p.price, compareAt: p.compareAt, status: p.status, variants: p.variants };
}

function validateProduct(b: ProductInput) {
  const details: Record<string, string> = {};
  if (!b.name?.ar?.trim()) details['name.ar'] = 'REQUIRED';
  if (!b.name?.en?.trim()) details['name.en'] = 'REQUIRED';
  if (!categories.some((c) => c.id === b.category)) details.category = 'INVALID';
  if (!(b.price > 0)) details.price = 'RANGE';
  if (b.compareAt !== null && b.compareAt !== undefined && b.compareAt <= b.price) details.compareAt = 'MUST_EXCEED_PRICE';
  if (!b.variants?.length) details.variants = 'REQUIRED';
  if (b.variants?.some((v) => !colors[v.color] || v.stock < 0 || !Number.isInteger(v.stock))) details.variants = 'INVALID';
  if (Object.keys(details).length) fail(422, 'VALIDATION', 'Invalid product', details);
}

export { cities };
