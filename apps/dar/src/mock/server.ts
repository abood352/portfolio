import { signMockToken } from '@pf/core/auth';
import { createDb, newId, rng, type MockDb } from '@pf/core/db';
import { createMockServer, fail, paginate, q1, qAll, type MockRequest } from '@pf/core/mock';
import { invalidate } from '@pf/core/react/query';
import type { AgentStats, City, Feature, Listing, ListingInput, ListingSummary, NafathStart, NafathStatus, PropertyType, Purpose, SavedSearch, User, Viewing } from '../api/types';
import { toQuery } from '../api/services';
import { agencies, cities, demoAccounts, seed, SEED_VERSION, type Db, type DbListing } from './seed';

/**
 * Dar's simulated backend — same routes, rules and error codes as docs/api-contract.md.
 * Identity sign-in mimics a national digital-identity flow (start → pick the number in the
 * identity app → poll), auto-approving after a few seconds in the mock.
 */
let db: MockDb<Db>;

export async function createDarServer() {
  db = createDb<Db>('dar', SEED_VERSION, seed);
  db.onExternalChange(() => invalidate(''));
  return createMockServer(routes);
}

export function resetDarDb() {
  db?.reset();
}

const DAY = 864e5;
const NAFATH_APPROVE_MS = 3500;
const SLOTS = ['16:00', '16:30', '17:00', '17:30', '18:00', '18:30', '19:00', '19:30', '20:00', '20:30', '21:00'];

const districtOf = (id: string) => cities.flatMap((c) => c.districts).find((d) => d.id === id)!;

function marketDelta(l: DbListing) {
  const d = districtOf(l.district);
  const median = l.type === 'land' ? d.land : l.purpose === 'sale' ? d.sale : d.rent;
  return Math.round((l.price / l.area / median - 1) * 100);
}

function summary(l: DbListing, userId?: string): ListingSummary {
  return {
    id: l.id,
    ref: l.ref,
    purpose: l.purpose,
    type: l.type,
    title: l.title,
    city: l.city,
    district: l.district,
    districtName: districtOf(l.district).name,
    location: l.location,
    price: l.price,
    rentPayments: l.rentPayments,
    area: l.area,
    bedrooms: l.bedrooms,
    bathrooms: l.bathrooms,
    featured: l.featured,
    status: l.status,
    palette: l.palette,
    marketDelta: marketDelta(l),
    createdAt: l.createdAt,
    favorite: !!userId && (db.data.favorites[userId] ?? []).includes(l.id),
  };
}

const nearbyNames = {
  mosque: [{ ar: 'جامع الحي', en: 'Neighbourhood mosque' }, { ar: 'مسجد الإمام', en: 'Imam mosque' }],
  school: [{ ar: 'مدارس الرواد', en: 'Al Rowad schools' }, { ar: 'مدرسة ابتدائية حكومية', en: 'Public primary school' }],
  mall: [{ ar: 'مجمع تجاري', en: 'Shopping centre' }, { ar: 'هايبر ماركت', en: 'Hypermarket' }],
  hospital: [{ ar: 'مستشفى خاص', en: 'Private hospital' }, { ar: 'مركز رعاية أولية', en: 'Primary care centre' }],
  park: [{ ar: 'حديقة الحي', en: 'Neighbourhood park' }, { ar: 'ممشى', en: 'Walking track' }],
} as const;

function detail(l: DbListing, userId?: string): Listing {
  const r = rng(parseInt(l.id.slice(1), 10));
  const nearby = (Object.keys(nearbyNames) as (keyof typeof nearbyNames)[]).map((kind) => ({ kind, name: nearbyNames[kind][Math.floor(r() * 2)], meters: Math.round((150 + r() * (kind === 'hospital' ? 3500 : 1500)) / 10) * 10 }));
  return {
    ...summary(l, userId),
    description: l.description,
    livingRooms: l.livingRooms,
    floor: l.floor,
    floors: l.floors,
    age: l.age,
    facing: l.facing,
    streetWidth: l.streetWidth,
    landArea: l.landArea,
    features: l.features,
    agency: agencies.find((a) => a.id === l.agencyId)!,
    adLicense: l.adLicense,
    views: l.views,
    nearby: nearby.sort((a, b) => a.meters - b.meters),
    priceHistory: l.priceHistory,
  };
}

function viewingListing(l: DbListing): Viewing['listing'] {
  return { id: l.id, ref: l.ref, title: l.title, type: l.type, palette: l.palette, districtName: districtOf(l.district).name, price: l.price, purpose: l.purpose };
}

/* ───────── search ───────── */

function search(query: MockRequest['query'], source = db.data.listings) {
  let list = source.filter((l) => l.status === 'active' || q1(query.includeClosed) === 'true');
  const city = q1(query.city);
  if (city) list = list.filter((l) => l.city === city);
  const purpose = q1(query.purpose) as Purpose | undefined;
  if (purpose) list = list.filter((l) => l.purpose === purpose);
  const types = qAll(query.type) as PropertyType[];
  if (types.length) list = list.filter((l) => types.includes(l.type));
  const districts = qAll(query.district);
  if (districts.length) list = list.filter((l) => districts.includes(l.district));
  const n = (k: string) => (q1(query[k]) ? Number(q1(query[k])) : undefined);
  const [minP, maxP, beds, baths, minA, maxA] = ['minPrice', 'maxPrice', 'beds', 'baths', 'minArea', 'maxArea'].map(n);
  if (minP) list = list.filter((l) => l.price >= minP);
  if (maxP) list = list.filter((l) => l.price <= maxP);
  if (beds) list = list.filter((l) => l.bedrooms >= beds);
  if (baths) list = list.filter((l) => l.bathrooms >= baths);
  if (minA) list = list.filter((l) => l.area >= minA);
  if (maxA) list = list.filter((l) => l.area <= maxA);
  const feats = qAll(query.features) as Feature[];
  if (feats.length) list = list.filter((l) => feats.every((f) => l.features.includes(f)));
  const bbox = qAll(query.bbox).map(Number);
  if (bbox.length === 4 && bbox.every(Number.isFinite)) {
    const [x0, y0, x1, y1] = bbox;
    list = list.filter((l) => l.location.x >= x0 && l.location.x <= x1 && l.location.y >= y0 && l.location.y <= y1);
  }
  const sort = q1(query.sort) ?? 'newest';
  list = [...list].sort((a, b) => {
    if (a.featured !== b.featured && sort === 'newest') return a.featured ? -1 : 1;
    if (sort === 'price_asc') return a.price - b.price;
    if (sort === 'price_desc') return b.price - a.price;
    if (sort === 'area_desc') return b.area - a.area;
    if (sort === 'deal') return marketDelta(a) - marketDelta(b);
    return b.createdAt.localeCompare(a.createdAt);
  });
  return list;
}

/* ───────── auth helpers ───────── */

const AUTH = { auth: true as const };
const AGENT = { auth: ['agent'] as string[] };
const countLeads = (listingId: string) => db.data.viewings.filter((v) => v.listing.id === listingId).length;
const agentRow = (l: DbListing) => ({ ...summary(l), views: l.views, leads: countLeads(l.id), adLicense: l.adLicense });

const publicUser = ({ nationalIdFull: _x, ...u }: Db['users'][number]): User => u;

function agencyOf(userId: string) {
  const u = db.data.users.find((x) => x.id === userId)!;
  return agencies.find((a) => a.id === u.agencyId) ?? fail(403, 'NO_AGENCY', 'Account is not linked to a brokerage');
}

function validateListing(b: ListingInput) {
  const d: Record<string, string> = {};
  const city = cities.find((c) => c.id === b.city);
  if (!city) d.city = 'INVALID';
  else if (!city.districts.some((x) => x.id === b.district)) d.district = 'INVALID';
  if (!(b.price > 0)) d.price = 'RANGE';
  if (!(b.area >= 30 && b.area <= 20000)) d.area = 'RANGE';
  if (!/^71\d{8}$/.test(b.adLicense ?? '')) d.adLicense = 'FORMAT';
  if (b.type === 'land' && b.purpose === 'rent') d.purpose = 'INVALID';
  if (b.purpose === 'rent' && !(b.rentPayments?.length)) d.rentPayments = 'REQUIRED';
  if (!b.description?.ar?.trim()) d['description.ar'] = 'REQUIRED';
  if (Object.keys(d).length) fail(422, 'VALIDATION', 'Invalid listing', d);
}

const routes = {
  /* identity (national digital identity, simulated) */
  'POST /auth/nafath/start': ({ body }: MockRequest<{ nationalId: string }>) => {
    const id = String(body?.nationalId ?? '').trim();
    if (!/^[12]\d{9}$/.test(id)) fail(422, 'VALIDATION', 'National ID or Iqama number is 10 digits starting with 1 or 2', { nationalId: 'FORMAT' });
    const start: NafathStart = { requestId: newId('nf_'), number: 10 + Math.floor(Math.random() * 89), expiresIn: 60 };
    db.commit((d) => {
      d.nafath = d.nafath.filter((x) => Date.now() - x.createdAt < 120_000);
      d.nafath.push({ requestId: start.requestId, nationalId: id, number: start.number, createdAt: Date.now(), status: 'waiting' });
    });
    return start;
  },
  'GET /auth/nafath/:requestId': ({ params }: MockRequest): NafathStatus => {
    const req = db.data.nafath.find((x) => x.requestId === params.requestId) ?? fail(404, 'REQUEST_NOT_FOUND', 'Start again');
    const age = Date.now() - req.createdAt;
    if (age > 60_000) return { status: 'expired' };
    if (age < NAFATH_APPROVE_MS) return { status: 'waiting' };
    let user = db.data.users.find((u) => u.nationalIdFull === req.nationalId);
    if (!user) {
      // first sign-in: the identity provider returns the verified name; the mock invents one
      user = { id: newId('u-'), name: 'مستخدم دار', phone: '', role: 'seeker', agencyId: null, nationalId: `${req.nationalId.slice(0, 2)}******${req.nationalId.slice(-2)}`, nationalIdFull: req.nationalId, createdAt: new Date().toISOString() };
      const u = user;
      db.commit((d) => void d.users.push(u));
    }
    return { status: 'approved', token: signMockToken({ sub: user.id, role: user.role, name: user.name }), user: publicUser(user) };
  },
  'PATCH /auth/me': [
    ({ user, body }: MockRequest<{ name: string; phone: string }>) => {
      const u = db.data.users.find((x) => x.id === user!.sub) ?? fail(401, 'UNAUTHENTICATED', 'Gone');
      const name = body?.name?.trim() ?? '';
      const phone = body?.phone?.trim() ?? '';
      if (!name) fail(422, 'VALIDATION', 'Name', { name: 'REQUIRED' });
      if (phone && !/^05\d{8}$/.test(phone)) fail(422, 'VALIDATION', 'Mobile', { phone: 'FORMAT' });
      db.commit(() => {
        u.name = name;
        u.phone = phone ? '+966' + phone.slice(1) : '';
      });
      return publicUser(u);
    },
    AUTH,
  ],
  'GET /auth/me': [({ user }: MockRequest) => publicUser(db.data.users.find((u) => u.id === user!.sub) ?? fail(401, 'UNAUTHENTICATED', 'Gone')), AUTH],
  'POST /auth/logout': [() => null, AUTH],

  /* market */
  'GET /cities': (): City[] => cities.map((c) => ({ ...c, count: db.data.listings.filter((l) => l.city === c.id && l.status === 'active').length })),
  'GET /listings': ({ query, user }: MockRequest) => {
    const page = paginate(search(query), query, 12);
    return { ...page, items: page.items.map((l) => summary(l, user?.sub)) };
  },
  /** every match as lightweight pins for the map (no pagination) */
  'GET /listings/pins': ({ query }: MockRequest) => search({ ...query, bbox: undefined as never }).map((l) => ({ id: l.id, location: l.location, price: l.price, purpose: l.purpose, type: l.type })),
  'GET /listings/:id': ({ params, user }: MockRequest) => {
    const l = db.data.listings.find((x) => x.id === params.id || x.ref === params.id) ?? fail(404, 'LISTING_NOT_FOUND', 'Listing not found');
    db.commit(() => void l.views++);
    return detail(l, user?.sub);
  },
  'GET /listings/:id/similar': ({ params, user }: MockRequest) => {
    const l = db.data.listings.find((x) => x.id === params.id) ?? fail(404, 'LISTING_NOT_FOUND', 'Listing not found');
    return db.data.listings
      .filter((x) => x.id !== l.id && x.status === 'active' && x.city === l.city && x.type === l.type && x.purpose === l.purpose)
      .sort((a, b) => Math.abs(a.price - l.price) - Math.abs(b.price - l.price))
      .slice(0, 4)
      .map((x) => summary(x, user?.sub));
  },
  'GET /listings/:id/slots': ({ params, query }: MockRequest) => {
    const l = db.data.listings.find((x) => x.id === params.id) ?? fail(404, 'LISTING_NOT_FOUND', 'Listing not found');
    const date = q1(query.date) ?? new Date().toISOString().slice(0, 10);
    const taken = db.data.viewings.filter((v) => v.agency.id === l.agencyId && v.date === date && ['requested', 'confirmed', 'proposed'].includes(v.status)).map((v) => v.slot);
    const friday = new Date(date + 'T12:00:00').getDay() === 5;
    const today = date === new Date().toISOString().slice(0, 10);
    const nowHm = new Date().toTimeString().slice(0, 5);
    // agents don't show homes on Friday afternoons before 17:00 (after Jumu'ah and family lunch)
    return SLOTS.map((s) => ({ slot: s, available: !taken.includes(s) && !(friday && s < '17:00') && !(today && s <= nowHm) }));
  },

  /* account */
  'GET /me/favorites': [({ user }: MockRequest) => (db.data.favorites[user!.sub] ?? []).map((id) => db.data.listings.find((l) => l.id === id)).filter(Boolean).map((l) => summary(l!, user!.sub)), AUTH],
  'PUT /me/favorites/:id': [({ user, params }: MockRequest) => (db.commit((d) => void ((d.favorites[user!.sub] ??= []).includes(params.id) || d.favorites[user!.sub].push(params.id))), db.data.favorites[user!.sub]), AUTH],
  'DELETE /me/favorites/:id': [({ user, params }: MockRequest) => (db.commit((d) => void (d.favorites[user!.sub] = (d.favorites[user!.sub] ?? []).filter((x) => x !== params.id))), db.data.favorites[user!.sub]), AUTH],
  'GET /me/searches': [({ user }: MockRequest) => db.data.searches[user!.sub] ?? [], AUTH],
  'POST /me/searches': [
    ({ user, body }: MockRequest<{ name: string; query: SavedSearch['query']; alerts: boolean }>) => {
      if (!body?.name?.trim()) fail(422, 'VALIDATION', 'Name', { name: 'REQUIRED' });
      if ((db.data.searches[user!.sub] ?? []).length >= 10) fail(409, 'LIMIT_REACHED', 'Up to 10 saved searches');
      const s: SavedSearch = { id: newId('s'), name: body.name.trim(), query: body.query ?? {}, alerts: !!body.alerts, newCount: 0, createdAt: new Date().toISOString() };
      db.commit((d) => void (d.searches[user!.sub] ??= []).unshift(s));
      return s;
    },
    AUTH,
  ],
  'DELETE /me/searches/:id': [({ user, params }: MockRequest) => void db.commit((d) => void (d.searches[user!.sub] = (d.searches[user!.sub] ?? []).filter((s) => s.id !== params.id))), AUTH],

  'POST /me/searches/:id/seen': [({ user, params }: MockRequest) => void db.commit((d) => void (d.searches[user!.sub] ?? []).forEach((s) => s.id === params.id && (s.newCount = 0))), AUTH],
  'POST /me/searches/restore': [({ user, body }: MockRequest<SavedSearch>) => void db.commit((d) => void (d.searches[user!.sub] ??= []).unshift(body)), AUTH],

  /* viewings (seeker side) */
  'GET /viewings': [({ user }: MockRequest) => db.data.viewings.filter((v) => v.seeker.id === user!.sub).sort((a, b) => (a.date + a.slot).localeCompare(b.date + b.slot)), AUTH],
  'POST /viewings': [
    ({ user, body }: MockRequest<{ listingId: string; date: string; slot: string; note?: string }>) => {
      const l = db.data.listings.find((x) => x.id === body?.listingId) ?? fail(404, 'LISTING_NOT_FOUND', 'Listing not found');
      if (l.status !== 'active') fail(409, 'LISTING_CLOSED', 'This property is no longer available');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(body.date) || !SLOTS.includes(body.slot)) fail(422, 'VALIDATION', 'Pick a date and time', { slot: 'REQUIRED' });
      if (body.date < new Date().toISOString().slice(0, 10)) fail(422, 'VALIDATION', 'Date in the past', { date: 'RANGE' });
      if (db.data.viewings.some((v) => v.listing.id === l.id && v.seeker.id === user!.sub && ['requested', 'confirmed', 'proposed'].includes(v.status))) fail(409, 'ALREADY_BOOKED', 'You already have a viewing for this property');
      if (db.data.viewings.some((v) => v.agency.id === l.agencyId && v.date === body.date && v.slot === body.slot && ['requested', 'confirmed', 'proposed'].includes(v.status))) fail(409, 'SLOT_TAKEN', 'That time was just taken');
      const u = db.data.users.find((x) => x.id === user!.sub)!;
      const ag = agencies.find((a) => a.id === l.agencyId)!;
      const v: Viewing = {
        id: newId('v'),
        listing: viewingListing(l),
        agency: { id: ag.id, name: ag.name, agent: ag.agent, colors: ag.colors },
        seeker: { id: u.id, name: u.name, phone: u.phone },
        date: body.date,
        slot: body.slot,
        proposed: null,
        note: body.note?.trim().slice(0, 300) ?? '',
        status: 'requested',
        createdAt: new Date().toISOString(),
      };
      db.commit((d) => {
        d.viewings.push(v);
        l.leads++;
      });
      return v;
    },
    AUTH,
  ],
  'POST /viewings/:id/cancel': [
    ({ user, params }: MockRequest) => {
      const v = db.data.viewings.find((x) => x.id === params.id && x.seeker.id === user!.sub) ?? fail(404, 'VIEWING_NOT_FOUND', 'Not found');
      if (!['requested', 'confirmed', 'proposed'].includes(v.status)) fail(409, 'NOT_CANCELLABLE', 'Already closed');
      db.commit(() => void (v.status = 'cancelled'));
      return v;
    },
    AUTH,
  ],
  'POST /viewings/:id/accept-proposal': [
    ({ user, params }: MockRequest) => {
      const v = db.data.viewings.find((x) => x.id === params.id && x.seeker.id === user!.sub) ?? fail(404, 'VIEWING_NOT_FOUND', 'Not found');
      if (v.status !== 'proposed' || !v.proposed) fail(409, 'INVALID_TRANSITION', 'No proposal to accept');
      db.commit(() => {
        v.date = v.proposed!.date;
        v.slot = v.proposed!.slot;
        v.proposed = null;
        v.status = 'confirmed';
      });
      return v;
    },
    AUTH,
  ],

  /* agent (brokerage) */
  'GET /agent/listings': [
    ({ user, query }: MockRequest) => {
      const ag = agencyOf(user!.sub);
      const list = db.data.listings.filter((l) => l.agencyId === ag.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const page = paginate(list, query, 10);
      return { ...page, items: page.items.map(agentRow), cleared: !!db.data.cleared?.includes(ag.id) };
    },
    AGENT,
  ],
  'GET /agent/export': [
    ({ user }: MockRequest) => {
      const ag = agencyOf(user!.sub);
      return db.data.listings.filter((l) => l.agencyId === ag.id).map(agentRow);
    },
    AGENT,
  ],
  'POST /agent/sample/clear': [
    ({ user }: MockRequest) => {
      const ag = agencyOf(user!.sub);
      db.commit((d) => {
        d.listings = d.listings.filter((l) => l.agencyId !== ag.id);
        d.viewings = d.viewings.filter((v) => v.agency.id !== ag.id);
        d.cleared = [...(d.cleared ?? []), ag.id];
      });
      return null;
    },
    AGENT,
  ],
  'POST /agent/sample/restore': [
    ({ user }: MockRequest) => {
      const ag = agencyOf(user!.sub);
      const fresh = seed();
      db.commit((d) => {
        const have = new Set([...d.listings, ...d.viewings].map((x) => x.id));
        d.listings.push(...fresh.listings.filter((l) => l.agencyId === ag.id && !have.has(l.id)));
        d.viewings.push(...fresh.viewings.filter((v) => v.agency.id === ag.id && !have.has(v.id)));
        d.cleared = (d.cleared ?? []).filter((x) => x !== ag.id);
      });
      return null;
    },
    AGENT,
  ],
  'DELETE /agent/listings/:id': [
    ({ user, params }: MockRequest) => {
      const ag = agencyOf(user!.sub);
      const l = db.data.listings.find((x) => x.id === params.id && x.agencyId === ag.id) ?? fail(404, 'LISTING_NOT_FOUND', 'Listing not found');
      db.commit((d) => {
        d.listings = d.listings.filter((x) => x.id !== l.id);
        d.trash = [...(d.trash ?? []), l];
      });
      return null;
    },
    AGENT,
  ],
  'POST /agent/listings/:id/restore': [
    ({ user, params }: MockRequest) => {
      const ag = agencyOf(user!.sub);
      const l = db.data.trash?.find((x) => x.id === params.id && x.agencyId === ag.id) ?? fail(404, 'LISTING_NOT_FOUND', 'Listing not found');
      db.commit((d) => {
        d.trash = d.trash?.filter((x) => x.id !== l.id);
        d.listings.push(l);
      });
      return null;
    },
    AGENT,
  ],
  'POST /agent/listings': [
    ({ user, body }: MockRequest<ListingInput>) => {
      const ag = agencyOf(user!.sub);
      validateListing(body);
      if (body.city !== ag.city) fail(422, 'VALIDATION', 'Outside your brokerage area', { city: 'OUT_OF_AREA' });
      if (db.data.listings.some((l) => l.adLicense === body.adLicense)) fail(409, 'LICENSE_IN_USE', 'This ad licence is already used', { adLicense: 'TAKEN' });
      const d = districtOf(body.district);
      const isRent = body.purpose === 'rent';
      const typeAr = { apartment: 'شقة', villa: 'فيلا', floor: 'دور', townhouse: 'تاون هاوس', land: 'أرض' }[body.type];
      const lastRef = Math.max(30120, ...db.data.listings.map((x) => Number(x.ref.slice(3))));
      const l: DbListing = {
        id: 'l' + db.data.seq,
        ref: 'DR-' + (lastRef + 7),
        purpose: body.purpose,
        type: body.type,
        title:
          body.type === 'land'
            ? { ar: `أرض سكنية ${body.area} م² للبيع في ${d.name.ar}`, en: `${body.area} m² plot for sale in ${d.name.en}` }
            : { ar: `${typeAr} ${body.bedrooms === 1 ? 'غرفة واحدة' : body.bedrooms === 2 ? 'غرفتين' : `${body.bedrooms} غرف`} ${isRent ? 'للإيجار' : 'للبيع'} في ${d.name.ar}`, en: `${body.bedrooms}-bedroom ${body.type} for ${body.purpose} in ${d.name.en}` },
        description: { ar: body.description.ar.trim(), en: body.description.en?.trim() || body.description.ar.trim() },
        city: body.city,
        district: body.district,
        location: body.location,
        price: Math.round(body.price),
        rentPayments: isRent ? body.rentPayments! : null,
        area: Math.round(body.area),
        landArea: body.landArea ?? null,
        bedrooms: body.bedrooms,
        bathrooms: body.bathrooms,
        livingRooms: body.livingRooms,
        floor: null,
        floors: null,
        age: body.age,
        facing: body.facing,
        streetWidth: body.streetWidth,
        features: body.features,
        agencyId: ag.id,
        adLicense: body.adLicense,
        featured: false,
        status: 'active',
        palette: ['#efe7da', '#244a63'],
        views: 0,
        leads: 0,
        priceHistory: [{ at: new Date().toISOString(), price: Math.round(body.price) }],
        createdAt: new Date().toISOString(),
      };
      db.commit((dd) => {
        dd.seq++;
        dd.listings.unshift(l);
        // saved searches with alerts count the new match
        for (const s of Object.values(dd.searches).flat()) if (s.alerts && search(toQuery(s.query) as MockRequest['query'], [l]).length) s.newCount++;
      });
      return detail(l);
    },
    AGENT,
  ],
  'PATCH /agent/listings/:id': [
    ({ user, params, body }: MockRequest<{ price?: number; status?: 'active' | 'sold' | 'rented'; featured?: boolean }>) => {
      const ag = agencyOf(user!.sub);
      const l = db.data.listings.find((x) => x.id === params.id && x.agencyId === ag.id) ?? fail(404, 'LISTING_NOT_FOUND', 'Listing not found');
      if (body.price !== undefined && !(body.price > 0)) fail(422, 'VALIDATION', 'Price', { price: 'RANGE' });
      if (body.status === 'rented' && l.purpose !== 'rent') fail(422, 'VALIDATION', 'Only rentals can be marked rented', { status: 'INVALID' });
      if (body.status === 'sold' && l.purpose !== 'sale') fail(422, 'VALIDATION', 'Only sales can be marked sold', { status: 'INVALID' });
      db.commit(() => {
        if (body.price !== undefined && body.price !== l.price) {
          l.price = Math.round(body.price);
          l.priceHistory.push({ at: new Date().toISOString(), price: l.price });
        }
        if (body.status) l.status = body.status;
        if (body.featured !== undefined) l.featured = body.featured;
      });
      return summary(l);
    },
    AGENT,
  ],
  'GET /agent/leads': [
    ({ user, query }: MockRequest) => {
      const ag = agencyOf(user!.sub);
      const st = q1(query.status);
      return db.data.viewings
        .filter((v) => v.agency.id === ag.id && (!st || (st === 'open' ? ['requested', 'proposed'].includes(v.status) : v.status === st)))
        .sort((a, b) => (a.date + a.slot).localeCompare(b.date + b.slot));
    },
    AGENT,
  ],
  'POST /agent/leads/:id/:action': [
    ({ user, params, body }: MockRequest<{ date?: string; slot?: string }>) => {
      const ag = agencyOf(user!.sub);
      const v = db.data.viewings.find((x) => x.id === params.id && x.agency.id === ag.id) ?? fail(404, 'VIEWING_NOT_FOUND', 'Not found');
      if (params.action === 'done' && v.date > new Date().toISOString().slice(0, 10)) fail(409, 'TOO_EARLY', 'The viewing has not happened yet');
      const allowed: Record<string, Viewing['status'][]> = { confirm: ['requested'], propose: ['requested'], decline: ['requested', 'proposed'], done: ['confirmed'] };
      if (!allowed[params.action]) fail(404, 'ROUTE_NOT_FOUND', 'Unknown action');
      if (!allowed[params.action].includes(v.status)) fail(409, 'INVALID_TRANSITION', `Cannot ${params.action} a ${v.status} viewing`);
      if (params.action === 'propose' && (!body?.date || !SLOTS.includes(body.slot ?? ''))) fail(422, 'VALIDATION', 'Pick a new time', { slot: 'REQUIRED' });
      db.commit(() => {
        if (params.action === 'confirm') v.status = 'confirmed';
        if (params.action === 'decline') v.status = 'declined';
        if (params.action === 'done') v.status = 'done';
        if (params.action === 'propose') {
          v.status = 'proposed';
          v.proposed = { date: body.date!, slot: body.slot! };
        }
      });
      return v;
    },
    AGENT,
  ],
  'GET /agent/stats': [
    ({ user }: MockRequest): AgentStats => {
      const ag = agencyOf(user!.sub);
      const mine = db.data.listings.filter((l) => l.agencyId === ag.id);
      const leads = db.data.viewings.filter((v) => v.agency.id === ag.id);
      const daily = Array.from({ length: 30 }, (_, i) => ({ date: new Date(Date.now() - (29 - i) * DAY).toISOString().slice(0, 10), views: 0, leads: 0 }));
      // each listing's views are spread over the days it has been online (30 at most)
      for (const l of mine) {
        const days = Math.min(30, Math.max(1, Math.ceil((Date.now() - Date.parse(l.createdAt)) / DAY)));
        for (let i = 0; i < days; i++) daily[29 - i].views += Math.floor(l.views / days) + (i < l.views % days ? 1 : 0);
      }
      for (const v of leads) {
        const day = daily.find((x) => x.date === v.createdAt.slice(0, 10));
        if (day) day.leads++;
      }
      const views30d = daily.reduce((s, d) => s + d.views, 0);
      const leads30d = daily.reduce((s, d) => s + d.leads, 0);
      return {
        agency: ag,
        active: mine.filter((l) => l.status === 'active').length,
        views30d,
        leads30d,
        conversion: views30d ? leads30d / views30d : 0,
        daily,
        top: [...mine].sort((a, b) => b.views - a.views).slice(0, 5).map((l) => ({ id: l.id, title: l.title, views: l.views, leads: countLeads(l.id) })),
      };
    },
    AGENT,
  ],
} as const;

export { demoAccounts };
