import { rng } from '@pf/core/db';
import { addDays, nightPrice, nightsOf, priceStay, today, isWeekendNight } from '../api/stay';
import type { Amenity, Audience, Booking, Category, HostCard, L, Payment, Policy, Review, User } from '../api/types';

/**
 * Seeds Nuzul's mock database: ~50 getaway units (chalets, rest houses, desert camps, farms,
 * mountain apartments) in five destinations, with hosts, other guests' bookings that fill the
 * calendars, reviews, and the demo guest's and demo host's histories. Dates are relative to today,
 * so the demo always has an upcoming trip, a trip that starts today and a stay waiting for a review.
 */
export const SEED_VERSION = 1;

export const demoAccounts = {
  guest: { phone: '0551234567', name: 'نواف الحربي' },
  host: { phone: '0500001111', name: 'مشاعل القحطاني' },
} as const;

export const destinations: { id: string; name: L; blurb: L; areas: L[]; cats: Category[] }[] = [
  {
    id: 'riyadh',
    name: { ar: 'الرياض', en: 'Riyadh' },
    blurb: { ar: 'استراحات ومزارع لنهاية الأسبوع', en: 'Rest houses and farms for the weekend' },
    areas: [
      { ar: 'الثمامة', en: 'Al Thumamah' },
      { ar: 'العمارية', en: 'Al Ammariyah' },
      { ar: 'الدرعية', en: 'Diriyah' },
      { ar: 'بنبان', en: 'Banban' },
      { ar: 'المزاحمية', en: 'Al Muzahmiyah' },
    ],
    cats: ['resthouse', 'resthouse', 'chalet', 'farm', 'camp'],
  },
  {
    id: 'jeddah',
    name: { ar: 'جدة', en: 'Jeddah' },
    blurb: { ar: 'شاليهات على البحر', en: 'Chalets by the sea' },
    areas: [
      { ar: 'أبحر الشمالية', en: 'North Obhur' },
      { ar: 'درة العروس', en: 'Durrat Al Arus' },
      { ar: 'الشراع', en: 'Al Shira' },
    ],
    cats: ['chalet', 'chalet', 'apartment'],
  },
  {
    id: 'alula',
    name: { ar: 'العلا', en: 'AlUla' },
    blurb: { ar: 'مخيمات تحت النجوم بين الصخور', en: 'Camps under the stars among the rocks' },
    areas: [
      { ar: 'العذيب', en: 'Al Udhaib' },
      { ar: 'وادي عشار', en: 'Ashar Valley' },
      { ar: 'البلدة القديمة', en: 'Old Town' },
    ],
    cats: ['camp', 'camp', 'farm'],
  },
  {
    id: 'abha',
    name: { ar: 'أبها', en: 'Abha' },
    blurb: { ar: 'جبال وضباب وجلسات خارجية', en: 'Mountains, fog and outdoor sittings' },
    areas: [
      { ar: 'السودة', en: 'Al Soudah' },
      { ar: 'المنسك', en: 'Al Mansak' },
      { ar: 'تمنية', en: 'Tamniah' },
    ],
    cats: ['chalet', 'apartment', 'farm'],
  },
  {
    id: 'khobar',
    name: { ar: 'الخبر', en: 'Al Khobar' },
    blurb: { ar: 'نصف القمر والكورنيش', en: 'Half Moon Bay and the corniche' },
    areas: [
      { ar: 'نصف القمر', en: 'Half Moon Bay' },
      { ar: 'العزيزية', en: 'Al Aziziyah' },
    ],
    cats: ['chalet', 'chalet', 'apartment'],
  },
];

const NAMES: Record<Category, L[]> = {
  chalet: [
    { ar: 'شاليه موج', en: 'Mawj Chalet' },
    { ar: 'شاليه الواحة', en: 'Oasis Chalet' },
    { ar: 'شاليه لؤلؤة', en: 'Lulu Chalet' },
    { ar: 'شاليه نسمة', en: 'Nasma Chalet' },
    { ar: 'شاليه الغيم', en: 'Cloud Chalet' },
    { ar: 'شاليه زمرّد', en: 'Emerald Chalet' },
    { ar: 'شاليه المرجان', en: 'Coral Chalet' },
    { ar: 'شاليه سرايا', en: 'Saraya Chalet' },
  ],
  resthouse: [
    { ar: 'استراحة النخيل', en: 'Palms Rest House' },
    { ar: 'استراحة الديرة', en: 'Al Deerah Rest House' },
    { ar: 'استراحة السمر', en: 'Samar Rest House' },
    { ar: 'استراحة الفنار', en: 'Lighthouse Rest House' },
    { ar: 'استراحة ليالينا', en: 'Layalina Rest House' },
    { ar: 'استراحة الوجيه', en: 'Al Wajeeh Rest House' },
    { ar: 'استراحة غدير', en: 'Ghadeer Rest House' },
    { ar: 'استراحة الهدى', en: 'Al Huda Rest House' },
  ],
  camp: [
    { ar: 'مخيم النجوم', en: 'Stars Camp' },
    { ar: 'مخيم الرمال الذهبية', en: 'Golden Sands Camp' },
    { ar: 'مخيم سهيل', en: 'Suhail Camp' },
    { ar: 'مخيم الصخرة', en: 'The Rock Camp' },
    { ar: 'مخيم القمر', en: 'Moon Camp' },
    { ar: 'مخيم الثريا', en: 'Pleiades Camp' },
    { ar: 'مخيم الوادي', en: 'Valley Camp' },
    { ar: 'مخيم السراب', en: 'Mirage Camp' },
  ],
  farm: [
    { ar: 'مزرعة السدرة', en: 'Sidra Farm' },
    { ar: 'مزرعة الريف', en: 'Countryside Farm' },
    { ar: 'مزرعة الخزامى', en: 'Lavender Farm' },
    { ar: 'مزرعة البيارة', en: 'Al Bayyara Farm' },
  ],
  apartment: [
    { ar: 'شقة الإطلالة', en: 'The View Apartment' },
    { ar: 'شقة الضباب', en: 'Fog Apartment' },
    { ar: 'شقة الكورنيش', en: 'Corniche Apartment' },
    { ar: 'شقة الأفق', en: 'Horizon Apartment' },
  ],
};

const CAT_AMENITIES: Record<Category, Amenity[]> = {
  chalet: ['privatePool', 'kidsPool', 'outdoorMajlis', 'indoorMajlis', 'bbq', 'kitchen', 'wifi', 'screen', 'parking', 'trampoline', 'heatedPool', 'womenSection'],
  resthouse: ['privatePool', 'football', 'volleyball', 'outdoorMajlis', 'indoorMajlis', 'bbq', 'firepit', 'kitchen', 'wifi', 'screen', 'parking', 'womenSection', 'kidsPool'],
  camp: ['firepit', 'outdoorMajlis', 'bbq', 'view', 'parking', 'wifi', 'kitchen', 'screen'],
  farm: ['privatePool', 'outdoorMajlis', 'indoorMajlis', 'firepit', 'bbq', 'football', 'kitchen', 'parking', 'view', 'trampoline'],
  apartment: ['view', 'kitchen', 'wifi', 'screen', 'parking', 'indoorMajlis'],
};

const BASE: Record<Category, [number, number]> = {
  chalet: [650, 1500],
  resthouse: [500, 1100],
  camp: [700, 1800],
  farm: [900, 2200],
  apartment: [300, 650],
};

const CITY_FACTOR: Record<string, number> = { riyadh: 1, jeddah: 1.15, alula: 1.35, abha: 0.95, khobar: 1.05 };

const PALETTES: [string, string][] = [
  ['#2fa7a0', '#e2643a'],
  ['#3d8bd8', '#f2b84b'],
  ['#1f8a70', '#d9a441'],
  ['#5b6ee1', '#f08a5d'],
  ['#14919b', '#ffb4a2'],
  ['#2a9d8f', '#e9c46a'],
  ['#6a4c93', '#f4a261'],
];

export interface DbUnit {
  id: string;
  slug: string;
  title: L;
  description: L;
  category: Category;
  city: string;
  area: L;
  hostId: string;
  rating: number;
  reviews: number;
  ratingBreakdown: { cleanliness: number; accuracy: number; location: number; value: number };
  guests: number;
  bedrooms: number;
  beds: number;
  baths: number;
  pool: 'private' | 'shared' | null;
  audience: Audience;
  amenities: Amenity[];
  rules: { checkIn: string; checkOut: string; minNights: number; events: boolean; pets: boolean };
  weekday: number;
  weekend: number;
  cleaningFee: number;
  deposit: number;
  policy: Policy;
  instantBook: boolean;
  palette: [string, string];
  licence: string;
  createdAt: string;
  /** host overrides */
  custom: Record<string, number>;
  blocked: string[];
}

export interface Db {
  units: DbUnit[];
  hosts: HostCard[];
  users: (User & { hostId: string | null })[];
  bookings: Booking[];
  reviews: (Review & { unitId: string })[];
  favorites: Record<string, string[]>;
  otps: { requestId: string; phone: string; code: string; expiresAt: number; attempts: number }[];
  seq: number;
}

const REVIEW_TEXTS: { r: number; ar: string; en: string }[] = [
  { r: 5, ar: 'المكان نظيف جداً والمسبح ممتاز للأطفال، والمضيف تعامله راقي. أكيد بنرجع.', en: 'Spotless, a great pool for the kids and a lovely host. We will be back.' },
  { r: 5, ar: 'الجلسة الخارجية وقت المغرب ما لها حل، والهدوء رائع.', en: 'The outdoor sitting at sunset is unbeatable, and so quiet.' },
  { r: 4, ar: 'كل شيء مثل الصور، بس الواي فاي ضعيف شوي.', en: 'Exactly like the photos; the Wi-Fi was a little weak.' },
  { r: 5, ar: 'سهولة في الدخول بالرمز، وكل شيء جاهز قبل وصولنا.', en: 'Easy self check-in with the code and everything was ready.' },
  { r: 4, ar: 'موقع ممتاز وقريب من الخدمات، المطبخ يحتاج أدوات أكثر.', en: 'Great location near shops; the kitchen could use more utensils.' },
  { r: 5, ar: 'قضينا فيه العيد مع العائلة وكان المكان واسع ومريح.', en: 'We spent Eid here with family — spacious and comfortable.' },
  { r: 3, ar: 'المكان جميل لكن التكييف في غرفة النوم ما كان بارد كفاية.', en: 'Nice place, but the bedroom AC was not cold enough.' },
  { r: 5, ar: 'مخيم خيالي، النار والقهوة والنجوم. تجربة لا تُنسى.', en: 'A dreamy camp: fire, coffee and stars. Unforgettable.' },
];
const REVIEWERS = ['أبو سعود', 'هيفاء', 'عبدالرحمن', 'نورة', 'تركي', 'أم ريان', 'سلمان', 'غادة', 'ماجد', 'دانة'];

export function seed(): Db {
  const r = rng(1448);
  const pick = <T,>(a: readonly T[]) => a[Math.floor(r() * a.length)];
  const between = (a: number, b: number) => a + r() * (b - a);
  const round10 = (n: number) => Math.round(n / 10) * 10;
  const now = Date.now();
  const DAY = 864e5;
  const t0 = today();

  const hosts: HostCard[] = [
    { id: 'h1', name: demoAccounts.host.name, superhost: true, responseMins: 9, joined: '2021-03-01' },
    { id: 'h2', name: 'أبو خالد العنزي', superhost: false, responseMins: 40, joined: '2022-06-10' },
    { id: 'h3', name: 'شركة ضيافة الشمال', superhost: true, responseMins: 5, joined: '2020-11-20' },
    { id: 'h4', name: 'سارة الغامدي', superhost: true, responseMins: 15, joined: '2023-01-15' },
    { id: 'h5', name: 'فهد الشهري', superhost: false, responseMins: 90, joined: '2024-04-02' },
    { id: 'h6', name: 'منتجعات الشرقية', superhost: false, responseMins: 25, joined: '2022-09-09' },
  ];

  const users: Db['users'] = [
    { id: 'u-nawaf', name: demoAccounts.guest.name, phone: '+966551234567', role: 'guest', hostId: null, createdAt: new Date(now - 420 * DAY).toISOString() },
    { id: 'u-mashael', name: demoAccounts.host.name, phone: '+966500001111', role: 'host', hostId: 'h1', createdAt: new Date(now - 900 * DAY).toISOString() },
  ];

  const units: DbUnit[] = [];
  let seq = 4100;
  const count = new Map<string, number>();
  for (const d of destinations) {
    const n = d.id === 'riyadh' ? 14 : d.id === 'jeddah' ? 10 : 8;
    for (let i = 0; i < n; i++) {
      const category = d.cats[i % d.cats.length];
      // names rotate per city and type so a city never lists the same name twice
      const k = d.id + category;
      const nth = (count.get(k) ?? 0) + destinations.indexOf(d);
      count.set(k, (count.get(k) ?? 0) + 1);
      const title = NAMES[category][nth % NAMES[category].length];
      const area = pick(d.areas);
      const [lo, hi] = BASE[category];
      const weekday = round10(between(lo, hi) * CITY_FACTOR[d.id]);
      const weekend = round10(weekday * between(1.3, 1.65));
      const bedrooms = category === 'apartment' ? 1 + Math.floor(r() * 3) : category === 'camp' ? 1 + Math.floor(r() * 3) : 2 + Math.floor(r() * 4);
      const guests = category === 'apartment' ? bedrooms * 2 + 1 : category === 'resthouse' ? 20 + Math.floor(r() * 4) * 10 : bedrooms * 3 + Math.floor(r() * 6);
      const pool: DbUnit['pool'] = category === 'apartment' ? (r() < 0.2 ? 'shared' : null) : category === 'camp' ? null : r() < 0.85 ? 'private' : null;
      const amenities = CAT_AMENITIES[category].filter((a) => (a === 'privatePool' ? pool === 'private' : a === 'heatedPool' || a === 'kidsPool' ? pool === 'private' && r() < 0.5 : r() < 0.6));
      const audience: Audience = category === 'resthouse' ? (r() < 0.5 ? 'any' : 'families') : r() < 0.7 ? 'families' : 'any';
      const hostId = units.filter((u) => u.hostId === 'h1').length < 4 && (d.id === 'riyadh' || d.id === 'jeddah') && i % 3 === 0 ? 'h1' : pick(hosts.slice(1)).id;
      const rating = Math.round(between(4.3, 4.98) * 100) / 100;
      const cityName = d.name;
      const catAr: Record<Category, string> = { chalet: 'شاليه', resthouse: 'استراحة', camp: 'مخيم', farm: 'مزرعة', apartment: 'شقة' };
      const poolAr = pool === 'private' ? (amenities.includes('heatedPool') ? 'مسبح خاص مدفأ' : 'مسبح خاص') : pool === 'shared' ? 'مسبح مشترك' : '';
      const description: L =
        category === 'camp'
          ? {
              ar: `${catAr[category]} في ${area.ar} بـ${bedrooms} خيام نوم مجهّزة، جلسة أرضية حول النار، وقهوة وتمر عند الوصول. مناسب لـ${guests} ضيوف، والسماء صافية للنجوم معظم ليالي السنة.`,
              en: `A camp in ${area.en} with ${bedrooms} furnished sleeping tents, a floor sitting around the fire, and coffee and dates on arrival. Sleeps ${guests}; clear skies for stargazing most of the year.`,
            }
          : {
              ar: `${catAr[category]} في ${area.ar}، ${cityName.ar}: ${bedrooms} غرف نوم${poolAr ? `، ${poolAr}` : ''}${amenities.includes('outdoorMajlis') ? '، جلسة خارجية' : ''}${amenities.includes('womenSection') ? '، وقسم نسائي مستقل' : ''}. يتسع لـ${guests} ضيوف. دخول ذاتي برمز يصلك يوم الوصول.`,
              en: `A ${category === 'resthouse' ? 'rest house' : category} in ${area.en}, ${cityName.en}: ${bedrooms} bedrooms${pool ? `, ${pool} pool` : ''}${amenities.includes('outdoorMajlis') ? ', outdoor sitting' : ''}${amenities.includes('womenSection') ? ', separate women’s section' : ''}. Sleeps ${guests}. Self check-in with a code sent on arrival day.`,
            };
      const id = 'n' + seq;
      const custom: Record<string, number> = {};
      const blocked: string[] = [];
      if (hostId === 'h1') {
        // the demo host has a few hand-set prices and a maintenance block
        custom[addDays(t0, 13)] = round10(weekend * 1.25);
        custom[addDays(t0, 14)] = round10(weekend * 1.25);
        if (units.filter((u) => u.hostId === 'h1').length === 0) blocked.push(addDays(t0, 20), addDays(t0, 21));
      }
      units.push({
        id,
        slug: `${title.en.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-$/, '')}-${d.id}`,
        title,
        description,
        category,
        city: d.id,
        area,
        hostId,
        rating,
        reviews: 6 + Math.floor(r() * 180),
        ratingBreakdown: {
          cleanliness: Math.min(5, Math.round((rating + between(-0.2, 0.15)) * 10) / 10),
          accuracy: Math.min(5, Math.round((rating + between(-0.15, 0.1)) * 10) / 10),
          location: Math.min(5, Math.round((rating + between(-0.3, 0.1)) * 10) / 10),
          value: Math.min(5, Math.round((rating + between(-0.35, 0.05)) * 10) / 10),
        },
        guests,
        bedrooms,
        beds: bedrooms + Math.floor(r() * 3),
        baths: Math.max(1, bedrooms - 1 + Math.floor(r() * 2)),
        pool,
        audience,
        amenities,
        rules: { checkIn: category === 'apartment' ? '15:00' : '16:00', checkOut: category === 'resthouse' ? '11:00' : '12:00', minNights: category === 'camp' && r() < 0.4 ? 2 : 1, events: category === 'resthouse' && r() < 0.6, pets: false },
        weekday,
        weekend,
        cleaningFee: round10(category === 'apartment' ? 60 : between(100, 220)),
        deposit: category === 'apartment' ? 300 : category === 'resthouse' ? 1000 : 500,
        policy: pick(['flexible', 'moderate', 'moderate', 'strict'] as const),
        instantBook: hostId === 'h1' ? units.filter((u) => u.hostId === 'h1').length !== 1 : r() < 0.7,
        palette: pick(PALETTES),
        licence: `${7000000 + seq * 37}`,
        createdAt: new Date(now - Math.floor(between(5, 700)) * DAY).toISOString(),
        custom,
        blocked,
      });
      seq++;
    }
  }

  /* reviews */
  const reviews: Db['reviews'] = [];
  units.forEach((u, ui) => {
    for (let i = 0; i < 6; i++) {
      const t = REVIEW_TEXTS[(ui * 3 + i) % REVIEW_TEXTS.length];
      if (u.category !== 'camp' && t.ar.startsWith('مخيم')) continue;
      reviews.push({
        id: `rv${ui}-${i}`,
        unitId: u.id,
        name: REVIEWERS[(ui + i * 3) % REVIEWERS.length],
        rating: t.r,
        text: { ar: t.ar, en: t.en },
        at: new Date(now - (i * 17 + 3 + (ui % 9)) * DAY).toISOString(),
        stay: i % 3 === 0 ? { ar: 'عطلة نهاية الأسبوع', en: 'Weekend stay' } : i % 3 === 1 ? { ar: 'مع العائلة', en: 'With family' } : { ar: 'ليلة واحدة', en: 'One night' },
      });
    }
  });

  /* bookings */
  const bookings: Booking[] = [];
  let code = 52000;
  const guestNames = ['عبدالله', 'ريم', 'خالد', 'لمى', 'سعد', 'هند', 'يوسف', 'مها'];
  const make = (u: DbUnit, checkIn: string, nights: number, status: Booking['status'], guest: Booking['guest'], extra: Partial<Booking> = {}): Booking => {
    const checkOut = addDays(checkIn, nights);
    const ns = nightsOf(checkIn, checkOut).map((date) => ({ date, price: nightPrice(u, date, u.custom[date]), weekend: isWeekendNight(date) }));
    const p = priceStay(ns, u.cleaningFee);
    const host = hosts.find((h) => h.id === u.hostId)!;
    return {
      id: 'b' + code,
      code: 'NZ-' + code++,
      unit: { id: u.id, slug: u.slug, title: u.title, category: u.category, cityName: destinations.find((x) => x.id === u.city)!.name, area: u.area, palette: u.palette, checkInTime: u.rules.checkIn, checkOutTime: u.rules.checkOut, policy: u.policy, hostName: host.name },
      guest,
      checkIn,
      checkOut,
      guests: Math.min(u.guests, 2 + Math.floor(r() * 6)),
      quote: { unitId: u.id, checkIn, checkOut, guests: 4, nights: ns, subtotal: p.subtotal, discount: p.discount, coupon: null, cleaning: u.cleaningFee, vat: p.vat, total: p.total, deposit: u.deposit, instalment: p.instalment },
      payment: pick(['mada', 'mada', 'applepay', 'tabby'] as Payment[]),
      note: '',
      status,
      accessCode: status === 'confirmed' || status === 'completed' ? String(1000 + Math.floor(r() * 9000)) : null,
      accessFrom: `${checkIn}T12:00:00`,
      refund: null,
      review: null,
      createdAt: new Date(now - Math.floor(between(2, 40)) * DAY).toISOString(),
      ...extra,
    };
  };
  const other = (): Booking['guest'] => ({ id: 'u-x' + Math.floor(r() * 1e6), name: pick(guestNames) + ' ' + pick(['العتيبي', 'الزهراني', 'المطيري', 'الدوسري', 'القرني']), phone: '+9665' + Math.floor(10000000 + r() * 89999999) });
  // other guests fill calendars: mostly weekends in the next 60 days, plus the past 6 months for host revenue
  for (const u of units) {
    const busy = new Set<string>(u.blocked);
    // the demo host's places carry six months of history (revenue chart); others only the near future
    for (let k = u.hostId === 'h1' ? -180 : -2; k < 60; k++) {
      const date = addDays(t0, k);
      const p = isWeekendNight(date) ? (u.hostId === 'h1' ? 0.7 : 0.38) : u.hostId === 'h1' ? 0.2 : 0.07;
      if (busy.has(date) || r() > p) continue;
      const nights = isWeekendNight(date) && parseInt(date.slice(8)) % 2 ? 2 : 1;
      const ns = nightsOf(date, addDays(date, nights));
      if (ns.some((x) => busy.has(x))) continue;
      ns.forEach((x) => busy.add(x));
      bookings.push(make(u, date, nights, k + nights <= 0 ? 'completed' : 'confirmed', other()));
      k += nights - 1;
    }
  }
  const free = (u: DbUnit, from: string, nights: number) => nightsOf(from, addDays(from, nights)).every((x) => !u.blocked.includes(x) && !bookings.some((b) => b.unit.id === u.id && ['pending', 'confirmed'].includes(b.status) && x >= b.checkIn && x < b.checkOut));
  const clear = (u: DbUnit, from: string, nights: number) => {
    for (let i = bookings.length - 1; i >= 0; i--) {
      const b = bookings[i];
      if (b.unit.id === u.id && b.checkIn < addDays(from, nights) && b.checkOut > from) bookings.splice(i, 1);
    }
  };
  const nawaf = { id: 'u-nawaf', name: demoAccounts.guest.name, phone: '+966551234567' };
  const nonHost = units.filter((u) => u.hostId !== 'h1');
  // the demo guest: arriving today, an upcoming weekend, a past stay waiting for a review, and a cancelled trip
  const uToday = nonHost.find((u) => u.category === 'chalet' && u.city === 'jeddah')!;
  clear(uToday, t0, 2);
  bookings.push(make(uToday, t0, 2, 'confirmed', nawaf, { accessCode: '4826', createdAt: new Date(now - 12 * DAY).toISOString() }));
  const uUp = nonHost.find((u) => u.category === 'camp' && u.city === 'alula')!;
  let start = addDays(t0, 8);
  while (!isWeekendNight(start)) start = addDays(start, 1);
  clear(uUp, start, 2);
  bookings.push(make(uUp, start, 2, 'confirmed', nawaf, { payment: 'tabby' }));
  const uPast = nonHost.find((u) => u.category === 'farm' && u.city === 'riyadh')!;
  clear(uPast, addDays(t0, -9), 1);
  bookings.push(make(uPast, addDays(t0, -9), 1, 'completed', nawaf));
  const uCancel = nonHost.find((u) => u.category === 'apartment' && u.city === 'abha')!;
  const cancelled = make(uCancel, addDays(t0, 30), 3, 'cancelled', nawaf);
  cancelled.refund = cancelled.quote.total;
  bookings.push(cancelled);
  // the demo host: two requests waiting on a unit without instant booking
  const hostReq = units.find((u) => u.hostId === 'h1' && !u.instantBook) ?? units.find((u) => u.hostId === 'h1')!;
  let made = 0;
  for (let offset = 4; offset < 40 && made < 2; offset++) {
    const from = addDays(t0, offset);
    if (!free(hostReq, from, 1)) continue;
    bookings.push(make(hostReq, from, 1, 'pending', other(), { note: made === 0 ? 'هل يمكن الدخول الساعة 2 الظهر؟' : '', createdAt: new Date(now - (made === 0 ? 3 : 1) * 36e5).toISOString() }));
    made++;
    offset += 5;
  }

  return { units, hosts, users, bookings, reviews, favorites: { 'u-nawaf': [units[3].id, units[17].id, uUp.id] }, otps: [], seq: code };
}
