import { rng } from '@pf/core/db';
import { bitCount, bitGet, bitSet, emptyBits, packBits } from '../api/bits';
import { holdLines, tierId, venueOf, type EventRecord } from '../api/catalog';
import { now } from '../api/clock';
import { promoDiscount, totals } from '../api/pricing';
import { fnv } from '../api/qr';
import type { GaPick, Group, Holder, HoldLine, L, PayMethod, Role, ScanLog, ScanResult, TicketStatus } from '../api/types';
import { addDays, atRiyadh, diffDays, riyadhDate, riyadhIso, round2, today } from '../api/util';
import { locateSeat, sectionOf, type Section, type Venue } from '../api/venues';

/**
 * Seeds Sada's mock database: 15 fictional events (14 upcoming and one past) across the 4 venues, pre-sold deterministically
 * (35-85% of the seats, hot and football fuller, one sold out), the demo fan with orders and tickets in every state,
 * and the demo organizer with 4 events (~2,000 tickets) and a few scans for tonight's event.
 *
 * Inventory is compact: one hex bitset per section (see api/bits.ts) and a number per standing zone, so the whole
 * seed is a few tens of KB. Dates are relative to today; the server re-seeds the demo when the day changes
 * (see refreshDemo in server.ts), keeping visitor-created accounts and orders.
 */
export const SEED_VERSION = 2;

export const demoAccounts = {
  fan: { phone: '0553817246', name: 'ريان الشهراني' },
  organizer: { phone: '0504726183', name: 'شركة موجة للفعاليات' },
} as const;

export const ORGANIZERS: { id: string; name: L }[] = [
  { id: 'org1', name: { ar: 'شركة موجة للفعاليات', en: 'Mawja Events' } },
  { id: 'org2', name: { ar: 'الأفق للإنتاج الفني', en: 'Al-Ufuq Productions' } },
  { id: 'org3', name: { ar: 'رابطة دوري الأفق', en: 'Al-Ufuq League' } },
];

export interface DbUser {
  id: string;
  name: string;
  /** E.164, +9665XXXXXXXX */
  phone: string;
  role: Role;
  organizerId: string | null;
  idLast4?: string;
  createdAt: string;
}
export interface DbHold {
  id: string;
  eventId: string;
  userId: string;
  seats: string[];
  ga: GaPick | null;
  group: Group;
  createdAt: number;
  expiresAt: number;
}
export interface DbTicket {
  id: string;
  orderId: string;
  eventId: string;
  ownerId: string;
  holderName: string;
  idLast4: string;
  seat: string | null;
  sectionId: string;
  tierId: string;
  price: number;
  code: string;
  status: TicketStatus;
  usedAt?: string;
  transferredFrom?: string;
}
export interface DbOrder {
  id: string;
  code: string;
  eventId: string;
  userId: string;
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
  ticketIds: string[];
  refund: { amount: number; at: string; reason?: 'event_cancelled' } | null;
}
export interface DbTransfer {
  id: string;
  ticketId: string;
  fromUserId: string;
  toPhone: string;
  toName: string;
  status: 'pending' | 'accepted' | 'declined' | 'cancelled';
  createdAt: string;
}
export interface DbQueue {
  eventId: string;
  userId: string;
  ticket: number;
  joinedAt: number;
  startPos: number;
}
export interface EventInv {
  /** sold seats: section id -> hex bitset (api/bits.ts) */
  sold: Record<string, string>;
  /** sold standing places: zone id -> count */
  ga: Record<string, number>;
}
export interface Db {
  users: DbUser[];
  events: EventRecord[];
  inv: Record<string, EventInv>;
  holds: DbHold[];
  orders: DbOrder[];
  tickets: DbTicket[];
  transfers: DbTransfer[];
  queue: DbQueue[];
  scans: ScanLog[];
  /** check-ins that happened "before" the demo: event id -> gate -> count */
  checkinBase: Record<string, Record<string, number>>;
  otps: { requestId: string; phone: string; code: string; expiresAt: number; attempts: number }[];
  /** last issued order number (SO-<10400+seq>) */
  seq: number;
  /** the day this database was seeded (the demo part is refreshed the next day, see refreshDemo) */
  seededOn: string;
}

/* ───────── events ───────── */

const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
/** SD-XXXXXXXX from any 0..1 random source */
export const makeCode = (rand: () => number) => 'SD-' + Array.from({ length: 8 }, () => CODE_CHARS[Math.floor(rand() * CODE_CHARS.length)]).join('');

interface Spec {
  id: string;
  slug: string;
  title: L;
  category: EventRecord['category'];
  venueId: string;
  org: string;
  /** days from today and Riyadh start time; `tonight` picks the next sensible evening slot */
  d: number | 'tonight';
  at: [number, number];
  durationMin: number;
  performers: L[];
  description: L;
  ageRule: EventRecord['ageRule'];
  languages: EventRecord['languages'];
  palette: [string, string];
  status: EventRecord['status'];
  /** days before the start that sales opened (default 60) */
  saleDays?: number;
  hot?: boolean;
  prices: EventRecord['prices'];
  fill: number;
  doorsMin: number;
}

const p = (ar: string, en: string): L => ({ ar, en });

const SPECS: Spec[] = [
  {
    id: 'e1', slug: 'laylat-al-tarab', title: p('ليلة الطرب الأصيل', 'An Evening of Authentic Tarab'), category: 'concert', venueId: 'v2', org: 'org1',
    d: 'tonight', at: [21, 30], durationMin: 150, performers: [p('سلمى الدوسري', 'Salma Al-Dosari'), p('فرقة نغم الحجاز', 'Naghm Al-Hijaz Ensemble')],
    description: p('أمسية غنائية بالعود والقانون والإيقاع، مع أجمل ما غنّته سلمى الدوسري من الأغاني الحجازية والخليجية الأصيلة.', 'An evening of oud, qanun and percussion with Salma Al-Dosari singing the finest Hijazi and Gulf classics.'),
    ageRule: 'all', languages: ['ar'], palette: ['#7a1236', '#e8a13a'], status: 'on_sale', prices: [415, 315, 235, 155], fill: 0.72, doorsMin: 90,
  },
  {
    id: 'e2', slug: 'nabd-al-ufuq-2026', title: p('نبض الأفق | جولة الشتاء', 'Nabd Al-Ufuq | Winter Tour'), category: 'concert', venueId: 'v1', org: 'org2',
    d: 30, at: [21, 0], durationMin: 180, performers: [p('ماجد السبيعي', 'Majed Al-Subaie'), p('ليان الحجازي', 'Layan Al-Hijazi')],
    description: p('حفل على أرضية ستاد الأفق: عروض ضوئية ومؤثرات حيّة وفرقة من 43 عازفًا. الحجز عبر الطابور الافتراضي.', 'A show at Al-Ufuq Stadium: lights, live effects and a 43-piece band. Booking runs through the virtual queue.'),
    ageRule: 'all', languages: ['ar'], palette: ['#1b1040', '#ff4d7d'], status: 'on_sale', hot: true, prices: [690, 450, 290, 180], fill: 0.62, doorsMin: 120,
  },
  {
    id: 'e3', slug: 'layali-al-sharqiya', title: p('ليالي الشرقية مع ريم العنزي', 'Eastern Nights with Reem Al-Enezi'), category: 'concert', venueId: 'v3', org: 'org2',
    d: 4, at: [21, 0], durationMin: 140, performers: [p('ريم العنزي', 'Reem Al-Enezi'), p('فرقة الخليج', 'Al-Khaleej Band')],
    description: p('سهرة خليجية مع ريم العنزي وفرقتها على أرضية قاعة الرمال.', 'A Gulf night with Reem Al-Enezi and her band on the floor of Al-Rimal Arena.'),
    ageRule: 'all', languages: ['ar'], palette: ['#0f3d4a', '#f2b544'], status: 'on_sale', prices: [517, 379, 264, 172], fill: 0.5, doorsMin: 90,
  },
  {
    id: 'e4', slug: 'ufuq-nakheel-r14', title: p('الأفق والنخيل، الجولة 14', 'Al-Ufuq vs Al-Nakheel, Round 14'), category: 'football', venueId: 'v1', org: 'org3',
    d: 7, at: [20, 0], durationMin: 120, performers: [p('نادي الأفق', 'Al-Ufuq FC'), p('نادي النخيل', 'Al-Nakheel FC')],
    description: p('موقعة الجولة 14 من دوري الأفق بين الأفق والنخيل. المدرج الغربي مخصّص للعائلات.', 'Round 14 of the Al-Ufuq League: Al-Ufuq host Al-Nakheel. The west stand is reserved for families.'),
    ageRule: 'all', languages: ['ar'], palette: ['#0b3d2e', '#d9a21b'], status: 'on_sale', prices: [260, 170, 110, 60], fill: 0.78, doorsMin: 120,
  },
  {
    id: 'e5', slug: 'suqour-waha-r16', title: p('الصقور والواحة، الجولة 16', 'Al-Suqour vs Al-Waha, Round 16'), category: 'football', venueId: 'v1', org: 'org3',
    d: 16, at: [19, 30], durationMin: 120, performers: [p('نادي الصقور', 'Al-Suqour FC'), p('نادي الواحة', 'Al-Waha FC')],
    description: p('مواجهة مرتقبة في الجولة 16 على ستاد الأفق.', 'A much-awaited Round 16 clash at Al-Ufuq Stadium.'),
    ageRule: 'all', languages: ['ar'], palette: ['#1d2b64', '#f8cdda'], status: 'on_sale', prices: [260, 170, 110, 60], fill: 0.45, doorsMin: 120,
  },
  {
    id: 'e6', slug: 'derby-al-ufuq', title: p('ديربي الأفق والصقور', 'Al-Ufuq vs Al-Suqour Derby'), category: 'football', venueId: 'v1', org: 'org3',
    d: 25, at: [20, 15], durationMin: 120, performers: [p('نادي الأفق', 'Al-Ufuq FC'), p('نادي الصقور', 'Al-Suqour FC')],
    description: p('الديربي الأكبر في الدوري.', 'The biggest derby of the league.'),
    ageRule: 'all', languages: ['ar'], palette: ['#7a0c1e', '#111111'], status: 'sold_out', prices: [320, 210, 130, 80], fill: 1, doorsMin: 120,
  },
  {
    id: 'e7', slug: 'layla-dhahk-nawaf', title: p('ليلة ضحك مع نواف العمري', 'A Night of Laughs with Nawaf Al-Omari'), category: 'comedy', venueId: 'v2', org: 'org1',
    d: 1, at: [21, 0], durationMin: 100, performers: [p('نواف العمري', 'Nawaf Al-Omari')],
    description: p('عرض ستاند أب جديد بالكامل عن الحياة اليومية في المدينة.', 'A brand-new stand-up hour on everyday city life.'),
    ageRule: '12+', languages: ['ar'], palette: ['#4a1a6b', '#ffb84d'], status: 'on_sale', prices: [218, 172, 126, 92], fill: 0.58, doorsMin: 60,
  },
  {
    id: 'e8', slug: 'standup-bila-hudud', title: p('ستاند أب بلا حدود', 'Stand-up Unlimited'), category: 'comedy', venueId: 'v3', org: 'org2',
    d: 12, at: [21, 30], durationMin: 110, performers: [p('ريم الغامدي', 'Reem Al-Ghamdi'), p('بدر الزهراني', 'Badr Al-Zahrani')],
    description: p('أُلغي العرض لظروف خارجة عن إرادة المنظّمين. يُردّ المبلغ كاملًا.', 'Cancelled for reasons beyond the organizers\' control. Tickets are refunded in full.'),
    ageRule: '18+', languages: ['ar'], palette: ['#2b2b3a', '#8a8aa8'], status: 'cancelled', prices: [240, 190, 140, 100], fill: 0, doorsMin: 60,
  },
  {
    id: 'e9', slug: 'awdat-al-rabi', title: p('مسرحية «عودة الربيع»', 'Play: "The Return of Spring"'), category: 'theatre', venueId: 'v2', org: 'org1',
    d: 6, at: [20, 0], durationMin: 120, performers: [p('هند القحطاني', 'Hind Al-Qahtani'), p('سعد المالكي', 'Saad Al-Maliki')],
    description: p('كوميديا اجتماعية دافئة عن عائلة تلتقي بعد غياب طويل.', 'A warm social comedy about a family reunited after years apart.'),
    ageRule: '12+', languages: ['ar'], palette: ['#14532d', '#f4d35e'], status: 'on_sale', prices: [300, 230, 170, 110], fill: 0.5, doorsMin: 60,
  },
  {
    id: 'e10', slug: 'hikayat-min-al-raml', title: p('مسرحية «حكايات من الرمل»', 'Play: "Tales from the Sand"'), category: 'theatre', venueId: 'v2', org: 'org2',
    d: 40, at: [20, 30], durationMin: 130, performers: [p('منى الشمري', 'Mona Al-Shammari'), p('عبدالله الحربي', 'Abdullah Al-Harbi')],
    description: p('عرض مسرحي جديد عن حكايات الصحراء. يبدأ البيع قريبًا.', 'A new play of desert tales. Sales open soon.'),
    ageRule: 'all', languages: ['ar'], palette: ['#7c4a1d', '#f1e3c4'], status: 'coming_soon', prices: [320, 250, 180, 120], fill: 0, doorsMin: 60,
  },
  {
    id: 'e11', slug: 'alam-al-mughamarat', title: p('عالم المغامرات', 'World of Adventures'), category: 'family', venueId: 'v3', org: 'org2',
    d: 3, at: [17, 30], durationMin: 90, performers: [p('فرقة نجوم الصغار', 'Little Stars Troupe')],
    description: p('عرض غنائي استعراضي للأطفال والعائلة مع شخصيات محبّبة وألعاب تفاعلية.', 'A song-and-dance show for kids and families with beloved characters and interactive games.'),
    ageRule: 'all', languages: ['ar', 'en'], palette: ['#0077b6', '#ffd166'], status: 'on_sale', prices: [260, 180, 120, 80], fill: 0.5, doorsMin: 60,
  },
  {
    id: 'e12', slug: 'nihai-al-sahra', title: p('نهائي بطولة الصحراء للألعاب الإلكترونية', 'Sahra Esports Championship Final'), category: 'esports', venueId: 'v3', org: 'org2',
    d: 10, at: [19, 0], durationMin: 240, performers: [p('فريق الصقور', 'Team Suqour'), p('فريق العاصفة', 'Team Storm')],
    description: p('نهائي كبير بين أفضل فريقين على أرضية القاعة مع شاشات عملاقة وتعليق مباشر.', 'A grand final between the two best teams, with giant screens and live commentary.'),
    ageRule: '12+', languages: ['ar', 'en'], palette: ['#0d0221', '#00f5d4'], status: 'on_sale', prices: [350, 240, 160, 100], fill: 0.66, doorsMin: 90,
  },
  {
    id: 'e13', slug: 'layali-al-ula', title: p('مهرجان ليالي العلا', 'Al-Ula Nights Festival'), category: 'festival', venueId: 'v4', org: 'org2',
    d: 22, at: [17, 0], durationMin: 420, performers: [p('ماجد السبيعي', 'Majed Al-Subaie'), p('فرقة وادي الرمل', 'Wadi Al-Raml Band'), p('دي جي نايف', 'DJ Naif')],
    description: p('ليلة مفتوحة بين الجبال: مسرح رئيسي وأسواق طعام ومنطقة عائلات. دخول بالمناطق دون مقاعد.', 'An open-air night among the rocks: main stage, food markets and a family area. Zone entry, no seats.'),
    ageRule: 'all', languages: ['ar', 'en'], palette: ['#7f4f24', '#ffcb77'], status: 'on_sale', prices: [950, 480, 240, 0], fill: 0.4, doorsMin: 120,
  },
  {
    id: 'e14', slug: 'laylat-al-tilawa', title: p('ليلة التلاوة والإنشاد', 'An Evening of Recitation and Anasheed'), category: 'heritage', venueId: 'v2', org: 'org1',
    d: 5, at: [20, 30], durationMin: 100, performers: [p('الشيخ عبدالله المطيري', 'Sheikh Abdullah Al-Mutairi'), p('فرقة الإنشاد الحجازي', 'Hijazi Anasheed Ensemble')],
    description: p('أمسية روحانية تجمع بين التلاوة الخاشعة والإنشاد التراثي.', 'A spiritual evening of devout recitation and heritage anasheed.'),
    ageRule: 'all', languages: ['ar'], palette: ['#0b3c49', '#c9ada1'], status: 'on_sale', prices: [150, 120, 90, 60], fill: 0.4, doorsMin: 60,
  },
  {
    id: 'e15', slug: 'standup-akhir-al-usbu', title: p('ستاند أب آخر الأسبوع', 'Weekend Stand-up'), category: 'comedy', venueId: 'v2', org: 'org2',
    d: -9, at: [21, 0], durationMin: 100, performers: [p('بدر الزهراني', 'Badr Al-Zahrani')],
    description: p('ساعة ستاند أب، مع فقرة مفتوحة للمواهب الجديدة.', 'A stand-up hour with an open spot for new talent.'),
    ageRule: '12+', languages: ['ar'], palette: ['#3a0ca3', '#f72585'], status: 'on_sale', saleDays: 40, prices: [200, 150, 110, 80], fill: 0.7, doorsMin: 60,
  },
];

/** number of tickets sold by each of the last 14 days, in proportion to noisy weights (largest remainder) */
function distribute(total: number, daysOpen: number, rand: () => number): number[] {
  const out = Array(14).fill(0) as number[];
  if (total <= 0 || daysOpen <= 0) return out;
  const n = Math.min(14, daysOpen);
  const w = Array.from({ length: n }, (_, i) => 0.35 + 0.65 * Math.pow((i + 1) / n, 2) + rand() * 0.5);
  const sum = w.reduce((a, b) => a + b, 0);
  const raw = w.map((x) => (x / sum) * total);
  const base = raw.map(Math.floor);
  let left = total - base.reduce((a, b) => a + b, 0);
  [...raw.keys()].sort((a, b) => raw[b] - Math.floor(raw[b]) - (raw[a] - Math.floor(raw[a]))).forEach((i) => {
    if (left-- > 0) base[i]++;
  });
  base.forEach((c, i) => (out[14 - n + i] = c));
  return out;
}

const POPULARITY = [1.12, 1, 0.92, 0.85];

/** a geometric run length >= 1 with the given mean */
const run = (rand: () => number, mean: number) => (mean <= 1 ? 1 : 1 + Math.floor(Math.log(1 - rand()) / Math.log(1 - 1 / mean)));

/** one section's sold bits: sold runs alternate with free runs sized to hit about the target fill */
function genBits(sec: Section, f: number, rand: () => number): boolean[] {
  const bits: boolean[] = [];
  const mf = Math.min(6, Math.max(1.3, (2.5 * (1 - f)) / f));
  const ms = (mf * f) / (1 - f);
  for (const row of sec.rows) {
    let sold = rand() < f;
    let i = 0;
    while (i < row.seats) {
      const len = run(rand, sold ? ms : mf);
      for (let k = 0; k < len && i < row.seats; k++, i++) bits.push(sold);
      sold = !sold;
    }
  }
  return bits;
}

/** seats the demo orders buy (see buildDemo); the pre-sale must leave them free */
const DEMO_SEATS: Record<string, string[]> = {
  e1: ['orc.F-14', 'orc.F-15', 'mez.L-20', 'orc.G-3', 'orc.G-4'],
  e4: ['wm.D-12', 'wm.D-13', 'wm.D-14'],
  e15: ['orc.H-18', 'orc.H-19'],
  e3: ['n2.C-10', 'n2.C-11'],
};

/** deterministic pre-sale: clustered sold runs (so groups and orphan seats look real), calibrated to the target fill */
function presell(ev: EventRecord, venue: Venue, fill: number): EventInv {
  const inv: EventInv = { sold: {}, ga: {} };
  for (const sec of venue.sections) {
    const f = fill >= 1 ? 1 : Math.min(0.97, fill * POPULARITY[sec.priceTier - 1]);
    if (sec.kind === 'ga') {
      inv.ga[sec.id] = Math.round(sec.capacity * f);
      continue;
    }
    if (f >= 1 || f <= 0) {
      inv.sold[sec.id] = packBits(Array(sec.capacity).fill(f >= 1));
      continue;
    }
    // a few passes nudge the generator toward the target (run rounding and row ends bias it a little)
    let adj = f;
    let best: boolean[] = [];
    let bestErr = Infinity;
    for (let pass = 0; pass < 4; pass++) {
      const bits = genBits(sec, Math.min(0.985, Math.max(0.02, adj)), rng(fnv(`${ev.id}.${sec.id}`)));
      const got = bits.filter(Boolean).length / bits.length;
      if (Math.abs(got - f) < bestErr) {
        bestErr = Math.abs(got - f);
        best = bits;
      }
      adj += f - got;
    }
    inv.sold[sec.id] = packBits(best);
  }
  for (const ref of DEMO_SEATS[ev.id] ?? []) {
    const loc = locateSeat(venue, ref);
    if (loc && inv.sold[loc.section.id]) inv.sold[loc.section.id] = bitSet(inv.sold[loc.section.id], loc.idx, false);
  }
  return inv;
}

const soldIn = (inv: EventInv) => Object.values(inv.sold).reduce((a, h) => a + bitCount(h), 0) + Object.values(inv.ga).reduce((a, n) => a + n, 0);

function buildEvents(): { events: EventRecord[]; inv: Record<string, EventInv>; daysOpen: Record<string, number> } {
  const t = now();
  const td = today();
  const events: EventRecord[] = [];
  const invs: Record<string, EventInv> = {};
  const daysOpenBy: Record<string, number> = {};
  for (const sp of SPECS) {
    let startsMs: number;
    let startsAt: string;
    if (sp.d === 'tonight') {
      // 21:30 tonight, or three hours from now when that has already passed: the demo always has a night "happening now"
      const evening = new Date(atRiyadh(td, sp.at[0], sp.at[1])).getTime();
      const soon = Math.ceil((t + 3 * 3600e3) / 1800e3) * 1800e3;
      startsMs = Math.max(evening, soon);
      startsAt = riyadhIso(startsMs);
    } else {
      startsAt = atRiyadh(addDays(td, sp.d), sp.at[0], sp.at[1]);
      startsMs = new Date(startsAt).getTime();
    }
    const onSaleMs = sp.id === 'e2' ? t - 12 * 60e3 : sp.status === 'coming_soon' ? t + 2 * 3600e3 : startsMs - (sp.saleDays ?? 60) * 864e5;
    const ev: EventRecord = {
      id: sp.id,
      slug: sp.slug,
      title: sp.title,
      category: sp.category,
      venueId: sp.venueId,
      organizerId: sp.org,
      startsAt,
      doorsAt: riyadhIso(startsMs - sp.doorsMin * 60e3),
      durationMin: sp.durationMin,
      performers: sp.performers,
      description: sp.description,
      ageRule: sp.ageRule,
      languages: sp.languages,
      palette: sp.palette,
      status: sp.status,
      onSaleAt: riyadhIso(onSaleMs),
      hot: !!sp.hot,
      maxPerOrder: 6,
      prices: sp.prices,
      serviceFeePct: 5,
      presoldByDay: Array(14).fill(0),
    };
    const venue = venueOf(ev);
    const inv = presell(ev, venue, sp.fill);
    const daysOpen = sp.id === 'e2' ? 1 : Math.max(0, diffDays(riyadhDate(onSaleMs), td) + 1);
    daysOpenBy[ev.id] = daysOpen;
    events.push(ev);
    invs[ev.id] = inv;
  }
  return { events, inv: invs, daysOpen: daysOpenBy };
}

/* ───────── sales (shared by the seed and the server) ───────── */

export interface SaleInput {
  userId: string;
  eventId: string;
  seats: string[];
  ga: GaPick | null;
  group: Group;
  holders: Holder[];
  payment: PayMethod;
  promo: string | null;
  contactPhone: string;
  createdAt: string;
  newId: (kind: 'order' | 'ticket') => string;
  newCode: () => string;
}

/**
 * Records a validated sale: marks the seats (or standing places) sold, creates the order and one named ticket per
 * seat. The caller has already checked availability, rules and the hold; nothing is checked here.
 */
export function recordSale(db: Db, s: SaleInput): DbOrder {
  const ev = db.events.find((e) => e.id === s.eventId)!;
  const venue = venueOf(ev);
  const inv = (db.inv[ev.id] ??= { sold: {}, ga: {} });
  const lines = holdLines(ev, s.seats, s.ga);
  const subtotal = round2(lines.reduce((a, l) => a + l.amount, 0));
  const promo = s.promo ? promoDiscount(s.promo, subtotal, ev.category) : null;
  const discount = promo && promo.ok ? promo.discount : 0;
  const tot = totals(subtotal, discount);
  const order: DbOrder = {
    id: s.newId('order'),
    code: `SO-${10400 + ++db.seq}`,
    eventId: ev.id,
    userId: s.userId,
    createdAt: s.createdAt,
    status: 'paid',
    group: s.group,
    payment: s.payment,
    promo: promo && promo.ok ? promo.code : null,
    contactPhone: s.contactPhone,
    lines,
    ...tot,
    ticketIds: [],
    refund: null,
  };
  const entries: { seat: string | null; sectionId: string; n: number }[] = [];
  for (const ref of s.seats) {
    const loc = locateSeat(venue, ref)!;
    if (bitGet(inv.sold[loc.section.id] ?? '', loc.idx)) throw new Error(`seed: seat ${ref} of ${ev.id} is already sold`);
    inv.sold[loc.section.id] = bitSet(inv.sold[loc.section.id] ?? emptyBits(loc.section.capacity), loc.idx, true);
    entries.push({ seat: ref, sectionId: loc.section.id, n: loc.section.priceTier });
  }
  if (s.ga) {
    const sec = sectionOf(venue, s.ga.sectionId)!;
    inv.ga[sec.id] = (inv.ga[sec.id] ?? 0) + s.ga.qty;
    for (let i = 0; i < s.ga.qty; i++) entries.push({ seat: null, sectionId: sec.id, n: sec.priceTier });
  }
  entries.forEach((e, i) => {
    const h = s.holders[i];
    const ticket: DbTicket = {
      id: s.newId('ticket'),
      orderId: order.id,
      eventId: ev.id,
      ownerId: s.userId,
      holderName: h.name,
      idLast4: h.idLast4,
      seat: e.seat,
      sectionId: e.sectionId,
      tierId: tierId(e.n),
      price: ev.prices[e.n - 1],
      code: s.newCode(),
      status: 'valid',
    };
    order.ticketIds.push(ticket.id);
    db.tickets.push(ticket);
  });
  db.orders.push(order);
  return order;
}

/* ───────── the demo ───────── */

const ms = (min: number) => new Date(now() - min * 60e3).toISOString();

export const DEMO_FAN = 'u-demo-fan';
export const DEMO_ORG = 'u-demo-org';

function buildDemo(db: Db) {
  const rand = rng(20260612);
  const demo = demoAccounts.fan;
  let n = 0;
  const ids = (prefix: string) => (kind: 'order' | 'ticket') => `${kind === 'order' ? 'o' : 'tk'}-${prefix}-${++n}`;
  // order numbers skip ahead between demo sales, as other buyers would take the ones in between
  db.seq = 18186;
  const sale = (over: Partial<SaleInput> & Pick<SaleInput, 'userId' | 'eventId' | 'seats' | 'holders'>, prefix: string) => (
    (db.seq += 3 + Math.floor(rand() * 40)),
    recordSale(db, { ga: null, group: 'adults', payment: 'mada', promo: null, contactPhone: '+966553817246', createdAt: ms(60 * 24 * 3), newId: ids(prefix), newCode: () => makeCode(rand), ...over })
  );

  db.users.push(
    { id: DEMO_FAN, name: demo.name, phone: '+966553817246', role: 'fan', organizerId: null, idLast4: '4821', createdAt: ms(60 * 24 * 40) },
    { id: DEMO_ORG, name: demoAccounts.organizer.name, phone: '+966504726183', role: 'organizer', organizerId: 'org1', createdAt: ms(60 * 24 * 90) },
    { id: 'u-seed-1', name: 'سلطان العتيبي', phone: '+966556203974', role: 'fan', organizerId: null, idLast4: '1034', createdAt: ms(60 * 24 * 70) },
    { id: 'u-seed-2', name: 'نورة القحطاني', phone: '+966539148260', role: 'fan', organizerId: null, idLast4: '7762', createdAt: ms(60 * 24 * 55) },
  );

  // 1. tonight's concert: two adjacent seats, plus a ticket a friend transferred in
  sale({ userId: DEMO_FAN, eventId: 'e1', seats: ['orc.F-14', 'orc.F-15'], holders: [{ name: demo.name, idLast4: '4821' }, { name: 'فهد الشهراني', idLast4: '3390' }], createdAt: ms(60 * 24 * 6 + 137) }, 'a');
  const friend = sale({ userId: 'u-seed-1', eventId: 'e1', seats: ['mez.L-20'], holders: [{ name: 'سلطان العتيبي', idLast4: '1034' }], createdAt: ms(60 * 24 * 8 + 411) }, 'b');
  const given = db.tickets.find((t) => t.id === friend.ticketIds[0])!;
  given.ownerId = DEMO_FAN;
  given.holderName = demo.name;
  given.idLast4 = '4821';
  given.code = makeCode(rand); // a transfer issues a new code: the sender's QR no longer verifies
  given.transferredFrom = 'سلطان العتيبي';
  db.transfers.push({ id: 'tr-seed-1', ticketId: given.id, fromUserId: 'u-seed-1', toPhone: '+966553817246', toName: demo.name, status: 'accepted', createdAt: ms(60 * 24 * 2) });

  // 2. football next week: three seats in the family stand, refundable
  sale({ userId: DEMO_FAN, eventId: 'e4', seats: ['wm.D-12', 'wm.D-13', 'wm.D-14'], group: 'families', promo: 'FAN25', holders: [{ name: demo.name, idLast4: '4821' }, { name: 'هديل الشهراني', idLast4: '5512' }, { name: 'ياسر الشهراني', idLast4: '6603' }], createdAt: ms(60 * 24 * 3 + 52) }, 'c');

  // 3. a past show: no refund, ticket in the past list
  const past = sale({ userId: DEMO_FAN, eventId: 'e15', seats: ['orc.H-18', 'orc.H-19'], holders: [{ name: demo.name, idLast4: '4821' }, { name: 'منيرة الشهراني', idLast4: '2208' }], createdAt: ms(60 * 24 * 20 + 298) }, 'd');
  past.ticketIds.forEach((id) => (db.tickets.find((t) => t.id === id)!.status = 'used'));

  // 4. a friend is sending the demo fan one of two tickets to the concert in four days
  const e = sale({ userId: 'u-seed-2', eventId: 'e3', seats: ['n2.C-10', 'n2.C-11'], holders: [{ name: 'نورة القحطاني', idLast4: '7762' }, { name: 'ريان الشهراني', idLast4: '4821' }], contactPhone: '+966539148260', createdAt: ms(60 * 24 * 4 + 203) }, 'e');
  db.transfers.push({ id: 'tr-seed-2', ticketId: e.ticketIds[1], fromUserId: 'u-seed-2', toPhone: '+966553817246', toName: demo.name, status: 'pending', createdAt: ms(95) });

  // two more tonight: one already inside and one refunded, so every scanner case has a real ticket
  const inside = sale({ userId: 'u-seed-2', eventId: 'e1', seats: ['orc.G-3'], holders: [{ name: 'عبدالرحمن بن محمد آل الشيخ مبارك', idLast4: '' }], contactPhone: '+966539148260', createdAt: ms(60 * 24 * 5 + 76) }, 'f');
  db.tickets.find((t) => t.id === inside.ticketIds[0])!.status = 'used';
  const back = sale({ userId: 'u-seed-1', eventId: 'e1', seats: ['orc.G-4'], holders: [{ name: 'سلطان العتيبي', idLast4: '1034' }], contactPhone: '+966556203974', createdAt: ms(60 * 24 * 7 + 319) }, 'g');
  db.tickets.find((t) => t.id === back.ticketIds[0])!.status = 'refunded';
  back.status = 'refunded';
  back.refund = { amount: back.subtotal, at: ms(60 * 24 + 44) };
  const loc = locateSeat(venueOf(db.events.find((x) => x.id === 'e1')!), 'orc.G-4')!;
  db.inv.e1.sold[loc.section.id] = bitSet(db.inv.e1.sold[loc.section.id], loc.idx, false);

  // organizer: some scans have happened for tonight's concert (e1)
  const names = ['عبدالعزيز الدوسري', 'ريما الزهراني', 'محمد الغامدي', 'لجين السلمي', 'تركي الشمري', 'جود المالكي', 'بندر العنزي', 'أمل الحربي', 'سعود القرني', 'دانة الشهري'];
  const gates = ['A', 'A', 'A', 'B', 'C', 'A', 'B'];
  const results: ScanResult[] = ['valid', 'valid', 'valid', 'valid', 'valid', 'valid', 'valid', 'already_used', 'valid', 'wrong_gate', 'valid', 'valid', 'invalid', 'valid', 'valid', 'expired_qr', 'valid', 'valid', 'valid', 'refunded', 'valid', 'valid', 'valid', 'already_used'];
  results.forEach((result, i) =>
    db.scans.push({
      id: `sc-seed-${i + 1}`,
      eventId: 'e1',
      gate: gates[i % gates.length],
      at: ms((results.length - i) * 1.7 + (rand() - 0.5) * 1.3),
      result,
      code: makeCode(rand),
      holderName: result === 'invalid' || result === 'expired_qr' ? undefined : names[i % names.length],
      sectionId: ['orc', 'orl', 'orr', 'mez', 'bal'][i % 5],
    }),
  );
  db.checkinBase.e1 = { A: 118, B: 41, C: 27 };
}

export function seed(): Db {
  const { events, inv, daysOpen } = buildEvents();
  const db: Db = { users: [], events, inv, holds: [], orders: [], tickets: [], transfers: [], queue: [], scans: [], checkinBase: {}, otps: [], seq: 0, seededOn: today() };
  buildDemo(db);
  // the chart baseline is the pre-sale only: demo orders are counted by their own dates
  for (const ev of db.events) {
    const ordered = db.tickets.filter((t) => t.eventId === ev.id).length;
    ev.presoldByDay = distribute(Math.max(0, soldIn(db.inv[ev.id]) - ordered), daysOpen[ev.id], rng(fnv(`${ev.id}.curve`)));
  }
  return db;
}

