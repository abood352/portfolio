import { rng } from '@pf/core/db';
import type { Agency, Facing, Feature, Point, PropertyType, Purpose, SavedSearch, User, Viewing } from '../api/types';
import { ads } from './copy';
import agenciesJson from './data/agencies.json';
import citiesJson from './data/cities.json';

/**
 * Seeds Dar's mock database: ~80 listings across Riyadh, Jeddah and Dammam/Khobar priced from
 * each district's median SAR/m², plus viewings, saved searches and an agent's lead history.
 * Deterministic, so every visitor sees the same market.
 */
export const SEED_VERSION = 4;

export const demoAccounts = {
  seeker: { nationalId: '1048217721', name: 'سلطان العتيبي' },
  agent: { nationalId: '1033904518', name: 'فيصل الدوسري' },
} as const;

export const cities = citiesJson.map((c) => ({ ...c, districts: c.districts.map((d) => ({ ...d, at: { x: d.at[0], y: d.at[1] } })) }));
export const agencies = agenciesJson as Agency[];

export interface DbListing {
  id: string;
  ref: string;
  purpose: Purpose;
  type: PropertyType;
  title: { ar: string; en: string };
  description: { ar: string; en: string };
  city: string;
  district: string;
  location: Point;
  price: number;
  rentPayments: (1 | 2 | 4)[] | null;
  area: number;
  landArea: number | null;
  bedrooms: number;
  bathrooms: number;
  livingRooms: number;
  floor: number | null;
  floors: number | null;
  age: number;
  facing: Facing;
  streetWidth: number;
  features: Feature[];
  agencyId: string;
  adLicense: string;
  featured: boolean;
  status: 'active' | 'sold' | 'rented';
  palette: [string, string];
  views: number;
  leads: number;
  priceHistory: { at: string; price: number }[];
  createdAt: string;
}

export interface Db {
  users: (User & { nationalIdFull: string })[];
  listings: DbListing[];
  favorites: Record<string, string[]>;
  searches: Record<string, SavedSearch[]>;
  viewings: Viewing[];
  nafath: { requestId: string; nationalId: string; number: number; createdAt: number; status: 'waiting' | 'approved' | 'rejected' }[];
  seq: number;
  /** brokerages that removed the sample listings */
  cleared?: string[];
  /** listings deleted by their office, kept for undo */
  trash?: DbListing[];
}

const iso = (ms: number) => new Date(ms).toISOString();
const DAY = 864e5;

const typeName: Record<PropertyType, [string, string]> = {
  apartment: ['شقة', 'apartment'],
  villa: ['فيلا', 'villa'],
  floor: ['دور', 'floor'],
  townhouse: ['تاون هاوس', 'townhouse'],
  land: ['أرض سكنية', 'residential plot'],
};
const palettes: [string, string][] = [
  ['#e9dcc7', '#8a5a3b'],
  ['#f1ece4', '#2f4b5f'],
  ['#dcd3c3', '#5c3d2e'],
  ['#efe7da', '#3d5a40'],
  ['#e4ddd3', '#6b5a45'],
  ['#f3efe8', '#9b6b2f'],
  ['#d9d4cb', '#244a63'],
];

export function seed(): Db {
  const r = rng(1447);
  const pick = <T,>(a: readonly T[]) => a[Math.floor(r() * a.length)];
  const between = (a: number, b: number) => a + r() * (b - a);
  const now = Date.now();
  const listings: DbListing[] = [];
  let seq = 30120;
  // refs skip numbers like a real register; ids stay sequential so links keep working
  let refNo = 30120;
  const gap = rng(30164);
  const used: Partial<Record<PropertyType, number>> = {};

  for (const city of cities) {
    const cityAgencies = agencies.filter((a) => a.city === city.id);
    for (let i = 0; i < 27; i++) {
      const d = city.districts[i % city.districts.length];
      const type: PropertyType = pick(['apartment', 'apartment', 'apartment', 'villa', 'villa', 'floor', 'townhouse', 'land'] as const);
      const purpose: Purpose = type === 'land' ? 'sale' : type === 'villa' ? (r() < 0.75 ? 'sale' : 'rent') : type === 'floor' ? (r() < 0.6 ? 'rent' : 'sale') : r() < 0.55 ? 'sale' : 'rent';
      const bedrooms = type === 'land' ? 0 : type === 'apartment' ? 2 + Math.floor(r() * 3) : type === 'floor' ? 3 + Math.floor(r() * 2) : 4 + Math.floor(r() * 3);
      const area = Math.round(type === 'land' ? between(400, 900) : type === 'apartment' ? 110 + bedrooms * 28 + between(-12, 25) : type === 'floor' ? between(210, 320) : type === 'townhouse' ? between(250, 340) : between(330, 620));
      const landArea = type === 'villa' || type === 'townhouse' ? Math.round(area * between(0.8, 1.15) / 10) * 10 : null;
      const features: Feature[] = [];
      const add = (f: Feature, p: number) => r() < p && features.push(f);
      if (type !== 'land') {
        add('parking', 0.8);
        add('centralAC', 0.45);
        add('kitchen', 0.5);
        add('maidRoom', type === 'villa' ? 0.8 : 0.3);
        if (type === 'villa' || type === 'townhouse') {
          add('driverRoom', 0.6);
          add('annex', 0.45);
          add('pool', 0.3);
          add('garden', 0.5);
          add('basement', 0.15);
        } else add('elevator', type === 'apartment' ? 0.65 : 0.2);
        if (purpose === 'rent') add('furnished', 0.35);
      }
      const facing: Facing = pick(['north', 'north', 'south', 'east', 'west', 'corner'] as const);
      const age = type === 'land' ? 0 : Math.floor(Math.pow(r(), 1.6) * 15);
      const ppm = type === 'land' ? d.land : purpose === 'sale' ? d.sale : d.rent;
      const typeK = type === 'villa' ? 1.05 : type === 'townhouse' ? 0.95 : type === 'floor' ? 0.85 : 1;
      const ageK = 1 - age * 0.012;
      const facingK = facing === 'corner' ? 1.06 : facing === 'north' ? 1.03 : 1;
      const raw = (type === 'land' ? area : area) * ppm * typeK * ageK * facingK * between(0.86, 1.14) * (features.includes('pool') ? 1.04 : 1);
      const price = purpose === 'rent' ? Math.round(raw / 500) * 500 : Math.round(raw / 5000) * 5000;
      const [tAr, tEn] = typeName[type];
      const baths = type === 'land' ? 0 : Math.max(1, bedrooms - (r() < 0.5 ? 1 : 0));
      const street = 12 + Math.floor(r() * 5) * 4;
      const n = used[type] ?? 0;
      used[type] = n + 1;
      const pool = ads[type].filter((x) => !x.only || x.only === purpose);
      const ad = pool[n % pool.length];
      const description = { ar: ad.ar, en: ad.en };
      const rooms = bedrooms === 2 ? 'غرفتين' : `${bedrooms} غرف`;
      const forAr = purpose === 'sale' ? 'للبيع' : 'للإيجار';
      const dAr = d.name.ar;
      const dEn = d.name.en;
      const forms =
        type === 'land'
          ? [
              { ar: `أرض ${area} م² في ${dAr}`, en: `${area} m² plot in ${dEn}` },
              { ar: `أرض سكنية على شارع ${street}، ${dAr}`, en: `Residential plot on a ${street} m street, ${dEn}` },
              { ar: `للبيع أرض في ${dAr} بصك إلكتروني`, en: `Plot with e-deed in ${dEn}` },
            ]
          : [
              { ar: `${tAr} ${rooms} ${forAr} في ${dAr}`, en: `${bedrooms}-bedroom ${tEn} for ${purpose} in ${dEn}` },
              { ar: `${tAr} ${rooms} قريبة من جامع ${dAr}`, en: `${bedrooms}-bedroom ${tEn} near the ${dEn} mosque` },
              { ar: `${forAr} في ${dAr}: ${tAr} ${area} م²`, en: `For ${purpose} in ${dEn}: ${area} m² ${tEn}` },
              { ar: `${tAr} على شارع ${street}، حي ${dAr}`, en: `${tEn} on a ${street} m street, ${dEn}` },
              { ar: `${tAr} ${rooms} وصالة، ${dAr}`, en: `${bedrooms} bedrooms and lounge, ${dEn}` },
            ];
      // "دور ... قريبة" needs the masculine form
      let title = forms[n % forms.length];
      if (type === 'floor') title = { ...title, ar: title.ar.replace('قريبة', 'قريب') };
      if (type === 'villa' && features.includes('annex') && n % 3 === 0) title = { ar: `فيلا درج صالة وملحق ${forAr} في ${dAr}`, en: `Villa with annex for ${purpose} in ${dEn}` };
      const createdAt = now - Math.floor(Math.pow(r(), 1.4) * 75) * DAY - Math.floor(r() * DAY);
      const priceHistory = r() < 0.3 ? [{ at: iso(createdAt), price: Math.round((price * between(1.04, 1.12)) / 1000) * 1000 }, { at: iso(createdAt + between(10, 30) * DAY), price }] : [{ at: iso(createdAt), price }];
      const angle = r() * Math.PI * 2;
      const dist = 20 + r() * 80;
      const ref = 'DR-' + refNo;
      refNo += 3 + Math.floor(gap() * 37);
      listings.push({
        id: 'l' + seq++,
        ref,
        purpose,
        type,
        title,
        description,
        city: city.id,
        district: d.id,
        location: { x: Math.round(d.at.x + Math.cos(angle) * dist), y: Math.round(d.at.y + Math.sin(angle) * dist * 0.75) },
        price,
        rentPayments: purpose === 'rent' ? (r() < 0.5 ? [1, 2] : r() < 0.6 ? [1, 2, 4] : [1]) : null,
        area,
        landArea,
        bedrooms,
        bathrooms: baths,
        livingRooms: type === 'land' ? 0 : type === 'apartment' ? 1 : 2,
        floor: type === 'apartment' ? 1 + Math.floor(r() * 5) : type === 'floor' ? (r() < 0.5 ? 0 : 1) : null,
        floors: type === 'villa' ? 2 + (r() < 0.3 ? 1 : 0) : type === 'townhouse' ? 2 : null,
        age,
        facing,
        streetWidth: street,
        features,
        agencyId: pick(cityAgencies).id,
        adLicense: '71' + String(Math.floor(1e7 + r() * 9e7)),
        featured: r() < 0.16,
        status: r() < 0.07 ? (purpose === 'sale' ? 'sold' : 'rented') : 'active',
        palette: pick(palettes),
        views: Math.floor(40 + r() * 900),
        leads: Math.floor(r() * 18),
        priceHistory,
        createdAt: iso(createdAt),
      });
    }
  }

  const users: Db['users'] = [
    { id: 'u-sultan', name: demoAccounts.seeker.name, phone: '+966554190837', role: 'seeker', agencyId: null, nationalId: '10******21', nationalIdFull: demoAccounts.seeker.nationalId, createdAt: iso(now - 300 * DAY) },
    { id: 'u-faisal', name: demoAccounts.agent.name, phone: '+966503728164', role: 'agent', agencyId: 'ag1', nationalId: '10******18', nationalIdFull: demoAccounts.agent.nationalId, createdAt: iso(now - 900 * DAY) },
  ];

  // viewings: Sultan's own, plus leads for the demo agency from other seekers
  const viewings: Viewing[] = [];
  // no viewings on Friday before 17:00
  const fit = (date: string, slot: string) => (new Date(date + 'T12:00:00').getDay() === 5 && slot < '17:00' ? '17:30' : slot);
  const mkViewing = (l: DbListing, seeker: { id: string; name: string; phone: string }, dayOffset: number, slot: string, status: Viewing['status'], note = ''): Viewing => {
    const ag = agencies.find((a) => a.id === l.agencyId)!;
    const date = new Date(now + dayOffset * DAY).toISOString().slice(0, 10);
    return {
      id: 'v' + seq++,
      listing: { id: l.id, ref: l.ref, title: l.title, type: l.type, palette: l.palette, districtName: cities.flatMap((c) => c.districts).find((x) => x.id === l.district)!.name, price: l.price, purpose: l.purpose },
      agency: { id: ag.id, name: ag.name, agent: ag.agent, colors: ag.colors },
      seeker,
      date,
      slot: fit(date, slot),
      proposed: status === 'proposed' ? { date: new Date(now + (dayOffset + 1) * DAY).toISOString().slice(0, 10), slot: '19:30' } : null,
      note,
      status,
      createdAt: iso(now - Math.max(1, 3 - dayOffset) * DAY),
    };
  };
  const sultan = { id: 'u-sultan', name: demoAccounts.seeker.name, phone: '+966554190837' };
  const riyadhActive = listings.filter((l) => l.city === 'riyadh' && l.status === 'active');
  viewings.push(mkViewing(riyadhActive[2], sultan, 2, '17:00', 'confirmed'));
  viewings.push(mkViewing(riyadhActive[5], sultan, -6, '20:00', 'done'));
  const ag1 = listings.filter((l) => l.agencyId === 'ag1' && l.status === 'active');
  const leads: [string, string, Viewing['status'], number, string, string][] = [
    ['أم عبدالرحمن', '+966558301946', 'requested', 1, '16:30', 'بعد صلاة المغرب لو سمحت'],
    ['م. بندر بن سعد آل مشيط', '+966532076418', 'requested', 2, '17:00', 'التمويل من الراجحي، الموافقة المبدئية جاهزة'],
    ['ماجد', '', 'proposed', 3, '18:30', ''],
    ['هيفاء الزهراني', '+966567914052', 'confirmed', 4, '19:00', 'سأحضر مع الوالد'],
    ['أبو فهد', '+966549128730', 'confirmed', 5, '20:00', ''],
    ['د. العنود بنت ناصر السبيعي', '+966506483291', 'done', -3, '20:30', ''],
    ['تركي المطيري', '+966593650174', 'requested', -2, '18:00', 'هل السعر قابل للتفاوض؟'],
  ];
  leads.forEach(([name, phone, st, day, slot, note], i) => viewings.push(mkViewing(ag1[i % ag1.length], { id: 'u-g' + i, name, phone }, day, slot, st, note)));

  const searches: SavedSearch[] = [
    { id: 's1', name: 'فلل شمال الرياض', query: { city: 'riyadh', purpose: 'sale', type: ['villa'], district: ['malqa', 'narjis', 'yasmin'], maxPrice: 3_500_000 }, alerts: true, newCount: 2, createdAt: iso(now - 20 * DAY) },
  ];

  return {
    users,
    listings,
    favorites: { 'u-sultan': [riyadhActive[0].id, riyadhActive[3].id, riyadhActive[8].id] },
    searches: { 'u-sultan': searches },
    viewings,
    nafath: [],
    seq,
  };
}
