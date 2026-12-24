import { rng } from '@pf/core/db';
import { addDays, nightPrice, nightsOf, priceStay, today, isWeekendNight } from '../api/stay';
import type { Amenity, Audience, Booking, Category, HostCard, L, Payment, Policy, Review, User } from '../api/types';

/**
 * Seeds Nuzul's mock database: ~50 getaway units (chalets, rest houses, desert camps, farms,
 * mountain apartments) in five destinations, with hosts, other guests' bookings that fill the
 * calendars, reviews, and the demo guest's and demo host's histories. Dates are relative to today,
 * so the demo always has an upcoming trip, a trip that starts today and a stay waiting for a review.
 */
export const SEED_VERSION = 3;

/** Short booking reference derived from the sequence number: looks random, stays stable. */
export function bookingCode(n: number) {
  const abc = '23456789ACDEFGHJKLMNPQRSTUVWXYZ';
  let x = (n * 7_368_787 + 1_299_709) % abc.length ** 5;
  let out = '';
  for (let i = 0; i < 5; i++) {
    out += abc[x % abc.length];
    x = Math.floor(x / abc.length);
  }
  return 'NZ-' + out;
}

/** Trade-style listing names. The slug still comes from the base name so links keep working. */
const TRADE: { city: string; category: Category; title: L; heated?: boolean; extra?: L }[] = [
  { city: 'riyadh', category: 'resthouse', title: { ar: 'استراحة أبو ناصر - قسمين', en: 'Abu Nasser Rest House, two sections' }, extra: { ar: 'قسمين بمدخلين منفصلين، مجلس رجال 6×9.', en: 'Two sections with separate entrances, men’s majlis 6×9 m.' } },
  { city: 'riyadh', category: 'chalet', title: { ar: 'شاليه ريف الثمامة 2 (مسبح مدفأ وملعب صابوني)', en: 'Reef Al Thumamah 2 (heated pool, soap pitch)' }, heated: true, extra: { ar: 'ملعب صابوني 6×12 بجانب المسبح.', en: 'A 6×12 m soap pitch beside the pool.' } },
  { city: 'jeddah', category: 'chalet', title: { ar: 'شاليه أم فيصل (الدور الأرضي)', en: 'Um Faisal Chalet (ground floor)' } },
];

/** `need`: only for places with that amenity; `cat`: only for that category. */
const REVIEW_TEXTS: { r: number; ar: string; en: string; need?: Amenity; cat?: Category }[] = [
  { r: 5, ar: 'المسبح نظيف والعيال ما طلعوا منه.', en: 'Clean pool, the kids never got out.', need: 'privatePool' },
  { r: 4, ar: 'المسبح حلو بس عمقه قليل للكبار.', en: 'Nice pool, a bit shallow for adults.', need: 'privatePool' },
  { r: 5, ar: 'المسبح دافي حتى بعد العشاء، مع إن الجو برا بارد.', en: 'The pool stayed warm after isha despite the cold.', need: 'heatedPool' },
  { r: 3, ar: 'تأخر تسخين المسبح تقريباً ساعتين.', en: 'Pool heating took about two hours.', need: 'heatedPool' },
  { r: 5, ar: 'مسبح الأطفال مفصول وهذا ريّح أمهم.', en: 'The separate kids’ pool was a relief.', need: 'kidsPool' },
  { r: 5, ar: 'لعبنا للفجر، أرضية الملعب ممتازة.', en: 'Played till dawn, great pitch.', need: 'football' },
  { r: 4, ar: 'شبكة الطائرة مرتخية شوي.', en: 'The volleyball net was a bit loose.', need: 'volleyball' },
  { r: 4, ar: 'النطيطة أشغلت الصغار طول العصر.', en: 'The trampoline kept the little ones busy.', need: 'trampoline' },
  { r: 5, ar: 'شبة النار جاهزة والحطب موجود.', en: 'Fire pit ready, firewood provided.', need: 'firepit' },
  { r: 4, ar: 'الحطب خلص بدري، جيبوا معكم زيادة.', en: 'Firewood ran out early, bring extra.', need: 'firepit' },
  { r: 5, ar: 'الجلسة الخارجية وقت المغرب هادية ومرتبة.', en: 'The outdoor sitting is calm at sunset.', need: 'outdoorMajlis' },
  { r: 4, ar: 'المجلس واسع، المراكي تحتاج تجديد.', en: 'Roomy majlis, the cushions are tired.', need: 'indoorMajlis' },
  { r: 5, ar: 'قسم الحريم مستقل بالكامل وله دورة مياه.', en: 'Women’s section is fully separate with its own bathroom.', need: 'womenSection' },
  { r: 5, ar: 'الشواية نظيفة والمطبخ فيه اللي تحتاجه.', en: 'Clean grill, the kitchen has what you need.', need: 'bbq' },
  { r: 4, ar: 'المطبخ ينقصه قدر كبير للعزيمة.', en: 'Kitchen needs a large pot for gatherings.', need: 'kitchen' },
  { r: 3, ar: 'الواي فاي يقطع في الغرف الخلفية.', en: 'Wi-Fi drops in the back rooms.', need: 'wifi' },
  { r: 5, ar: 'الإطلالة من فوق تسوى المشوار.', en: 'The view is worth the drive.', need: 'view' },
  { r: 4, ar: 'المواقف تكفي 4 سيارات بالكثير.', en: 'Parking fits four cars at most.', need: 'parking' },
  { r: 5, ar: 'السما صافية والنجوم واضحة، القهوة وصلت حارة.', en: 'Clear sky, bright stars, hot coffee on arrival.', cat: 'camp' },
  { r: 4, ar: 'الطريق آخره ترابي، السيارة الصغيرة توصل بشويش.', en: 'Last stretch is unpaved; a small car manages slowly.', cat: 'camp' },
  { r: 2, ar: 'الليل برد مرة وما فيه دفايات كافية.', en: 'Very cold at night, not enough heaters.', cat: 'camp' },
  { r: 5, ar: 'ريحة النخل بعد الرش، وأخذنا رطب من المزرعة.', en: 'Watered palms, and we picked fresh dates.', cat: 'farm' },
  { r: 4, ar: 'فيه ناموس بالليل، جيبوا بخاخ.', en: 'Mosquitoes at night, bring spray.', cat: 'farm' },
  { r: 4, ar: 'العمارة هادية بس المصعد بطيء.', en: 'Quiet building, slow lift.', cat: 'apartment' },
  { r: 5, ar: 'الدخول بالرمز بدون اتصالات.', en: 'Code entry, no phone calls needed.' },
  { r: 5, ar: 'نظيف. بنرجع.', en: 'Clean. We will be back.' },
  { r: 4, ar: 'مثل الصور.', en: 'Matches the photos.' },
  { r: 5, ar: 'اجتمعنا فيه ثاني العيد، 3 عوايل والمكان كفّى وزيادة، وصاحب المكان مدد لنا ساعة بدون مقابل.', en: 'Three families on the second day of Eid with room to spare, and the host gave us an extra hour free.' },
  { r: 3, ar: 'المكيف في غرفة النوم ضعيف.', en: 'Weak AC in the bedroom.' },
  { r: 2, ar: 'استلمناه متأخر 40 دقيقة والنظافة كانت مستعجلة.', en: 'Handover was 40 minutes late and cleaning was rushed.' },
  { r: 5, ar: 'رد سريع على الواتساب.', en: 'Quick replies on WhatsApp.' },
];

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
  ['#56641f', '#b5793a'],
  ['#4a6d7c', '#c49a4a'],
  ['#2f6b5a', '#b0894f'],
  ['#8a5a32', '#7d8b4e'],
  ['#3f6470', '#c98f6b'],
  ['#6b6a3a', '#a8623c'],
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

const REVIEWERS = ['أبو سعود', 'هيفاء', 'عبدالرحمن', 'نورة', 'تركي', 'أم ريان', 'سلمان', 'غادة', 'ماجد', 'دانة'];

export function seed(): Db {
  const r = rng(1448);
  const pick = <T,>(a: readonly T[]) => a[Math.floor(r() * a.length)];
  const between = (a: number, b: number) => a + r() * (b - a);
  const round10 = (n: number) => Math.round(n / 10) * 10;
  const round25 = (n: number) => Math.round(n / 25) * 25;
  // separate stream for copy details, so booking ids and dates do not move when copy changes
  const rc = rng(966);
  const cpick = <T,>(a: readonly T[]) => a[Math.floor(rc() * a.length)];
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
      const weekday = round25(between(lo, hi) * CITY_FACTOR[d.id]);
      const weekend = round25(weekday * between(1.3, 1.65));
      const bedrooms = category === 'apartment' ? 1 + Math.floor(r() * 3) : category === 'camp' ? 1 + Math.floor(r() * 3) : 2 + Math.floor(r() * 4);
      const guests = category === 'apartment' ? bedrooms * 2 + 1 : category === 'resthouse' ? 20 + Math.floor(r() * 4) * 10 : bedrooms * 3 + Math.floor(r() * 6);
      const pool: DbUnit['pool'] = category === 'apartment' ? (r() < 0.2 ? 'shared' : null) : category === 'camp' ? null : r() < 0.85 ? 'private' : null;
      const amenities = CAT_AMENITIES[category].filter((a) => (a === 'privatePool' ? pool === 'private' : a === 'heatedPool' || a === 'kidsPool' ? pool === 'private' && r() < 0.5 : r() < 0.6));
      const audience: Audience = category === 'resthouse' ? (r() < 0.5 ? 'any' : 'families') : r() < 0.7 ? 'families' : 'any';
      const hostId = units.filter((u) => u.hostId === 'h1').length < 4 && (d.id === 'riyadh' || d.id === 'jeddah') && i % 3 === 0 ? 'h1' : pick(hosts.slice(1)).id;
      const rating = Math.round(between(4.3, 4.98) * 100) / 100;
      const slug = `${title.en.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-$/, '')}-${d.id}`;
      const trade = TRADE.find((x) => x.city === d.id && x.category === category && !units.some((u) => u.title.ar === x.title.ar));
      if (trade?.heated) for (const a of ['privatePool', 'heatedPool'] as Amenity[]) if (!amenities.includes(a)) amenities.push(a);
      const hasPool = amenities.includes('privatePool') || pool === 'shared';
      const size = cpick(['4×8', '3×6', '5×10', '4×7']);
      const far = cpick([
        { ar: '25 دقيقة عن المطار', en: '25 minutes from the airport' },
        { ar: '10 دقائق عن أقرب محطة وبقالة', en: '10 minutes to the nearest station and shop' },
        { ar: 'آخر 2 كم طريق ترابي', en: 'the last 2 km are unpaved' },
        { ar: '35 دقيقة عن وسط المدينة', en: '35 minutes from the city centre' },
        { ar: 'المسجد على بعد 300 متر', en: 'a mosque 300 m away' },
      ]);
      const facts: L[] = [];
      if (trade?.extra) facts.push(trade.extra);
      if (hasPool) facts.push({ ar: `مسبح ${size}${amenities.includes('heatedPool') ? ' مدفأ' : ''}${pool === 'shared' ? ' مشترك' : ''}.`, en: `${pool === 'shared' ? 'Shared pool' : amenities.includes('heatedPool') ? 'Heated pool' : 'Pool'} ${size} m.` });
      if (amenities.includes('outdoorMajlis')) facts.push(cpick([{ ar: 'جلسة خارجية على النجيل.', en: 'Outdoor seating on grass.' }, { ar: 'جلسة أرضية مظللة تكفي 15.', en: 'Shaded floor seating for 15.' }]));
      if (amenities.includes('womenSection')) facts.push({ ar: 'قسم نسائي بمدخل مستقل.', en: 'Women’s section with its own entrance.' });
      if (amenities.includes('view')) facts.push({ ar: 'السطح مكشوف على الجبل.', en: 'Open roof facing the mountain.' });
      const room = category === 'camp' ? { ar: `خيام النوم: ${bedrooms}`, en: `Sleeping tents: ${bedrooms}` } : { ar: `غرف النوم: ${bedrooms}`, en: `Bedrooms: ${bedrooms}` };
      const description: L = {
        ar: [`${area.ar}، ${far.ar}.`, ...facts.map((f) => f.ar), `${room.ar}، والسعة ${guests}.`].join(' '),
        en: [`${area.en}, ${far.en}.`, ...facts.map((f) => f.en), `${room.en}. Sleeps ${guests}.`].join(' '),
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
        slug,
        title: trade?.title ?? title,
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
        licence: String(10_000_000 + Math.floor(rc() * 89_999_999)),
        createdAt: new Date(now - Math.floor(between(5, 700)) * DAY).toISOString(),
        custom,
        blocked,
      });
      seq++;
    }
  }

  /* reviews */
  const reviews: Db['reviews'] = [];
  const rv = rng(1391);
  units.forEach((u, ui) => {
    const eligible = REVIEW_TEXTS.filter((x) => (!x.need || u.amenities.includes(x.need)) && (!x.cat || x.cat === u.category));
    const n = ui === 5 ? 0 : 1 + Math.floor(rv() * 23);
    let age = 2;
    let sum = 0;
    for (let i = 0; i < n; i++) {
      // about a third are stars only; a text is never repeated on the same place
      const at = Math.floor(rv() * eligible.length);
      const text = eligible.length && rv() > 0.33 ? eligible.splice(at, 1)[0] : null;
      const rating = text ? text.r : rv() < 0.7 ? 5 : 4;
      sum += rating;
      age += 2 + Math.floor(rv() * 19);
      reviews.push({
        id: `rv${ui}-${i}`,
        unitId: u.id,
        name: REVIEWERS[(ui + i * 3) % REVIEWERS.length],
        rating,
        text: { ar: text?.ar ?? '', en: text?.en ?? '' },
        at: new Date(now - age * DAY).toISOString(),
        stay: i % 3 === 0 ? { ar: 'ويكند', en: 'Weekend stay' } : i % 3 === 1 ? { ar: 'مع العائلة', en: 'With family' } : { ar: 'ليلة واحدة', en: 'One night' },
      });
    }
    const avg = n ? Math.round((sum / n) * 100) / 100 : 0;
    u.reviews = n;
    u.rating = avg;
    const near = (d: number) => Math.max(1, Math.min(5, Math.round((avg + d) * 10) / 10));
    u.ratingBreakdown = { cleanliness: near(-0.1), accuracy: near(0.1), location: near(-0.2), value: near(-0.3) };
  });

  /* bookings */
  const bookings: Booking[] = [];
  let code = 52000;
  const guestNames = ['عبدالله العتيبي', 'ريم الزهراني', 'أم عبدالعزيز', 'لمى الدوسري', 'أبو تركي', 'هند المطيري', 'م. خالد بن سعد آل مقرن القحطاني', 'مها القرني'];
  const make = (u: DbUnit, checkIn: string, nights: number, status: Booking['status'], guest: Booking['guest'], extra: Partial<Booking> = {}): Booking => {
    const checkOut = addDays(checkIn, nights);
    const ns = nightsOf(checkIn, checkOut).map((date) => ({ date, price: nightPrice(u, date, u.custom[date]), weekend: isWeekendNight(date) }));
    const p = priceStay(ns, u.cleaningFee);
    const host = hosts.find((h) => h.id === u.hostId)!;
    return {
      id: 'b' + code,
      code: bookingCode(code++),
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
  const other = (): Booking['guest'] => ({ id: 'u-x' + Math.floor(r() * 1e6), name: pick(guestNames), phone: '+9665' + Math.floor(10000000 + r() * 89999999) });
  const waiting: Booking['guest'][] = [
    { id: 'u-x1', name: 'أم عبدالعزيز', phone: '' },
    { id: 'u-x2', name: 'م. خالد بن سعد آل مقرن القحطاني', phone: '+966504417382' },
  ];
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
    bookings.push(make(hostReq, from, 1, 'pending', waiting[made], { note: made === 0 ? 'هل يمكن الدخول الساعة 2 الظهر؟' : '', createdAt: new Date(now - (made === 0 ? 22 : 1) * 36e5).toISOString() }));
    made++;
    offset += 5;
  }

  return { units, hosts, users, bookings, reviews, favorites: { 'u-nawaf': [units[3].id, units[17].id, uUp.id] }, otps: [], seq: code };
}
