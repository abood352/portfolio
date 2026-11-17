import { rng } from '@pf/core/db';
import type { Agency, Facing, Feature, Point, PropertyType, Purpose, SavedSearch, User, Viewing } from '../api/types';
import agenciesJson from './data/agencies.json';
import citiesJson from './data/cities.json';

/**
 * Seeds Dar's mock database: ~80 listings across Riyadh, Jeddah and Dammam/Khobar priced from
 * each district's median SAR/m², plus viewings, saved searches and an agent's lead history.
 * Deterministic, so every visitor sees the same market.
 */
export const SEED_VERSION = 2;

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
const facingName: Record<Facing, [string, string]> = {
  north: ['شمالية', 'north-facing'],
  south: ['جنوبية', 'south-facing'],
  east: ['شرقية', 'east-facing'],
  west: ['غربية', 'west-facing'],
  corner: ['زاوية على شارعين', 'corner plot on two streets'],
};
const featureName: Record<Feature, [string, string]> = {
  furnished: ['مؤثثة', 'furnished'],
  pool: ['مسبح', 'pool'],
  elevator: ['مصعد', 'elevator'],
  parking: ['موقف خاص', 'private parking'],
  maidRoom: ['غرفة خادمة', "maid's room"],
  driverRoom: ['غرفة سائق', "driver's room"],
  annex: ['ملحق', 'annex'],
  basement: ['قبو', 'basement'],
  garden: ['حديقة', 'garden'],
  centralAC: ['تكييف مركزي', 'central AC'],
  kitchen: ['مطبخ راكب', 'fitted kitchen'],
};
const palettes: [string, string][] = [
  ['#e9dcc7', '#8a5a3b'],
  ['#f1ece4', '#2f4b5f'],
  ['#dcd3c3', '#5c3d2e'],
  ['#efe7da', '#3d5a40'],
  ['#e4ddd3', '#6b4e71'],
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
      const price = purpose === 'rent' ? Math.round(raw / 1000) * 1000 : Math.round(raw / 10000) * 10000;
      const [tAr, tEn] = typeName[type];
      const [fAr, fEn] = facingName[facing];
      const title =
        type === 'land'
          ? { ar: `${tAr} ${area} م² للبيع في ${d.name.ar}`, en: `${area} m² ${tEn} for sale in ${d.name.en}` }
          : type === 'villa' && features.includes('annex')
            ? { ar: `فيلا درج صالة مع ملحق ${purpose === 'sale' ? 'للبيع' : 'للإيجار'} في ${d.name.ar}`, en: `Villa with annex for ${purpose} in ${d.name.en}` }
            : { ar: `${tAr} ${bedrooms} غرف ${purpose === 'sale' ? 'للبيع' : 'للإيجار'} في ${d.name.ar}`, en: `${bedrooms}-bedroom ${tEn} for ${purpose} in ${d.name.en}` };
      const baths = type === 'land' ? 0 : Math.max(1, bedrooms - (r() < 0.5 ? 1 : 0));
      const featAr = features.map((f) => featureName[f][0]).join('، ');
      const featEn = features.map((f) => featureName[f][1]).join(', ');
      const description =
        type === 'land'
          ? { ar: `أرض سكنية بواجهة ${fAr} على شارع عرض ${12 + Math.floor(r() * 4) * 4} م، صك إلكتروني جاهز للإفراغ، قريبة من الخدمات.`, en: `Residential plot, ${fEn}, on a wide street. Electronic deed ready for transfer, close to services.` }
          : {
              ar: `${tAr} بواجهة ${fAr}${age === 0 ? '، جديدة لم تُسكن' : `، عمرها ${age} سنوات`}. ${bedrooms} غرف نوم و${baths} دورات مياه${featAr ? `، مع ${featAr}` : ''}. موقع هادئ قريب من المسجد والمدارس.`,
              en: `${fEn} ${tEn}${age === 0 ? ', brand new' : `, ${age} years old`}. ${bedrooms} bedrooms${featEn ? ` with ${featEn}` : ''}. Quiet street close to a mosque and schools.`,
            };
      const createdAt = now - Math.floor(Math.pow(r(), 1.4) * 75) * DAY - Math.floor(r() * DAY);
      const priceHistory = r() < 0.3 ? [{ at: iso(createdAt), price: Math.round((price * between(1.04, 1.12)) / 1000) * 1000 }, { at: iso(createdAt + between(10, 30) * DAY), price }] : [{ at: iso(createdAt), price }];
      const angle = r() * Math.PI * 2;
      const dist = 20 + r() * 80;
      listings.push({
        id: 'l' + seq,
        ref: 'DR-' + seq++,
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
        streetWidth: 12 + Math.floor(r() * 5) * 4,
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
    { id: 'u-sultan', name: demoAccounts.seeker.name, phone: '+966551234567', role: 'seeker', agencyId: null, nationalId: '10******21', nationalIdFull: demoAccounts.seeker.nationalId, createdAt: iso(now - 300 * DAY) },
    { id: 'u-faisal', name: demoAccounts.agent.name, phone: '+966500001234', role: 'agent', agencyId: 'ag1', nationalId: '10******18', nationalIdFull: demoAccounts.agent.nationalId, createdAt: iso(now - 900 * DAY) },
  ];

  // viewings: Sultan's own, plus leads for the demo agency from other seekers
  const viewings: Viewing[] = [];
  const mkViewing = (l: DbListing, seeker: { id: string; name: string; phone: string }, dayOffset: number, slot: string, status: Viewing['status']): Viewing => {
    const ag = agencies.find((a) => a.id === l.agencyId)!;
    const date = new Date(now + dayOffset * DAY).toISOString().slice(0, 10);
    return {
      id: 'v' + seq++,
      listing: { id: l.id, ref: l.ref, title: l.title, type: l.type, palette: l.palette, districtName: cities.flatMap((c) => c.districts).find((x) => x.id === l.district)!.name, price: l.price, purpose: l.purpose },
      agency: { id: ag.id, name: ag.name, agent: ag.agent, colors: ag.colors },
      seeker,
      date,
      slot,
      proposed: status === 'proposed' ? { date: new Date(now + (dayOffset + 1) * DAY).toISOString().slice(0, 10), slot: '19:30' } : null,
      note: '',
      status,
      createdAt: iso(now - Math.max(1, 3 - dayOffset) * DAY),
    };
  };
  const sultan = { id: 'u-sultan', name: demoAccounts.seeker.name, phone: '+966551234567' };
  const riyadhActive = listings.filter((l) => l.city === 'riyadh' && l.status === 'active');
  viewings.push(mkViewing(riyadhActive[2], sultan, 2, '17:00', 'confirmed'));
  viewings.push(mkViewing(riyadhActive[5], sultan, -6, '20:00', 'done'));
  const ag1 = listings.filter((l) => l.agencyId === 'ag1' && l.status === 'active');
  const names = ['نورة الحربي', 'عبدالله الغامدي', 'مها السبيعي', 'تركي المطيري', 'هيفاء الزهراني', 'ماجد الشمري'];
  (['requested', 'requested', 'proposed', 'confirmed', 'confirmed', 'done'] as const).forEach((st, i) =>
    viewings.push(mkViewing(ag1[i % ag1.length], { id: 'u-g' + i, name: names[i], phone: '+9665' + String(40000000 + i * 1234567).slice(0, 8) }, st === 'done' ? -3 : i + 1, ['16:30', '17:00', '18:30', '19:00', '20:00', '20:30'][i], st)),
  );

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
