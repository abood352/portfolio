import { rng } from '@pf/core/db';
import { deliveryTerms, dist, districts, route } from '../api/geo';
import type { Address, Courier, FoodArt, Order, OrderStatus, Point, QuoteLine, User } from '../api/types';
import cuisinesJson from './data/cuisines.json';
import restaurantsJson from './data/restaurants.json';

/**
 * Seeds Sufra's mock database from ./data (12 restaurants, 8 cuisine menus) plus generated
 * history: past orders for the demo customer and today's orders for the partner restaurant.
 */
export const SEED_VERSION = 4;
/** demo clock: the delivery simulation runs this many times faster than real time */
export const SPEED = 20;

/** One-tap demo sign-in (mock mode only). The OTP is always shown on screen in mock mode. */
export const demoAccounts = {
  customer: { phone: '+966551234567', name: 'نورة' },
  partner: { phone: '+966500000001', name: 'مدير بيت الكبسة' },
} as const;

type Group = { name: { ar: string; en: string }; min: number; max: number; options: { id: string; name: { ar: string; en: string }; price: number }[] };
export const groups = cuisinesJson.groups as Record<string, Group>;
export const cuisines = cuisinesJson.cuisines;

export interface DbItem {
  id: string;
  restaurantId: string;
  name: { ar: string; en: string };
  desc: { ar: string; en: string };
  price: number;
  art: FoodArt;
  category: string;
  popular: boolean;
  available: boolean;
  groups: string[];
}

export interface DbRestaurant {
  id: string;
  slug: string;
  cuisine: string;
  name: { ar: string; en: string };
  tagline: { ar: string; en: string };
  rating: number;
  reviews: number;
  priceLevel: 1 | 2 | 3;
  prep: number;
  location: Point;
  hours: [number, number];
  tags: ('popular' | 'offer' | 'new' | 'free_delivery')[];
  colors: [string, string];
  offer: { ar: string; en: string } | null;
  paused: boolean;
  /** seconds the restaurant tablet waits before auto-accepting (simulation) */
  autoAcceptSec: number;
  /** menu categories of an imported menu: [id, ar, en] */
  cats?: [string, string, string][];
}

export interface Db {
  users: User[];
  restaurants: DbRestaurant[];
  items: DbItem[];
  orders: Order[];
  addresses: Record<string, Address[]>;
  favorites: Record<string, string[]>;
  otps: { requestId: string; phone: string; code: string; expiresAt: number; attempts: number }[];
  seq: number;
}

export const couriers: Courier[] = [
  { name: 'عبدالرحمن الشهري', vehicle: { ar: 'دراجة نارية', en: 'Motorbike' }, plate: 'ر ط ب 4821', rating: 4.91, phone: '+966500001111' },
  { name: 'محمد الحربي', vehicle: { ar: 'سيارة', en: 'Car' }, plate: 'ح د ن 7360', rating: 4.62, phone: '+966500002222' },
  { name: 'يوسف العتيبي', vehicle: { ar: 'دراجة نارية', en: 'Motorbike' }, plate: 'ص ع ك 1945', rating: 4.74, phone: '+966500003333' },
  { name: 'فيصل الدوسري', vehicle: { ar: 'سيارة', en: 'Car' }, plate: 'ب ل ر 5208', rating: 4.87, phone: '+966500004444' },
  { name: 'سلمان القحطاني', vehicle: { ar: 'دراجة نارية', en: 'Motorbike' }, plate: 'د و س 3617', rating: 4.55, phone: '+966500005555' },
  { name: 'تركي المطيري', vehicle: { ar: 'سيارة', en: 'Car' }, plate: 'ق ن هـ 9072', rating: 4.96, phone: '+966500006666' },
  { name: 'ماجد الغامدي', vehicle: { ar: 'دراجة نارية', en: 'Motorbike' }, plate: 'ك س ط 2489', rating: 4.68, phone: '+966500007777' },
  { name: 'أنس الزهراني', vehicle: { ar: 'سيارة', en: 'Car' }, plate: 'ل م ي 6135', rating: null, phone: '+966500008888' },
];

const iso = (ms: number) => new Date(ms).toISOString();

/** a few menu prices carry halalas */
const ODD_PRICES: Record<string, number> = { 'kabsa-chicken': 32.75, jareesh: 18.5, sambosa: 12.5, classic: 28.75 };

export const districtAtPoint = (p: { x: number; y: number }) => districts.reduce((a, b) => (dist(b.at, p) < dist(a.at, p) ? b : a)).name.ar;

export function seed(): Db {
  const r = rng(77);
  const restaurants: DbRestaurant[] = restaurantsJson.map((x) => ({
    id: x.id,
    slug: x.slug,
    cuisine: x.cuisine,
    name: x.name,
    tagline: x.tagline,
    rating: x.rating,
    reviews: x.reviews,
    priceLevel: x.price as 1 | 2 | 3,
    prep: x.prep,
    location: { x: x.at[0], y: x.at[1] },
    hours: x.hours as [number, number],
    tags: x.tags as DbRestaurant['tags'],
    colors: x.colors as [string, string],
    offer: (x as { offer?: { ar: string; en: string } }).offer ?? null,
    paused: false,
    autoAcceptSec: x.id === 'r1' ? 60 : 15,
  }));

  const items: DbItem[] = [];
  for (const rest of restaurantsJson) {
    const c = cuisines.find((x) => x.id === rest.cuisine)!;
    c.items.forEach((it, i) => {
      // sister restaurants of the same cuisine don't share an identical menu
      if (rest.id !== 'r1' && rest.id !== 'r3' && i % 5 === 4 && rest.factor !== 1) return;
      items.push({
        id: `${rest.id}-${it.key}`,
        restaurantId: rest.id,
        name: it.name,
        desc: it.desc,
        price: ODD_PRICES[it.key] ?? Math.round(it.price * rest.factor),
        art: it.art as FoodArt,
        category: it.cat,
        popular: !!(it as { popular?: boolean }).popular,
        available: !(rest.id === 'r1' && it.key === 'mutabbaq'),
        groups: it.groups,
      });
    });
  }

  const now = Date.now();
  const users: User[] = [
    { id: 'u-noura', name: demoAccounts.customer.name, phone: demoAccounts.customer.phone, role: 'customer', restaurantId: null, createdAt: iso(now - 200 * 864e5) },
    { id: 'u-partner', name: demoAccounts.partner.name, phone: demoAccounts.partner.phone, role: 'partner', restaurantId: 'r1', createdAt: iso(now - 400 * 864e5) },
  ];
  const home: Address = { id: 'ad-home', label: 'البيت', district: 'الصحافة', street: 'شارع العليا', details: 'فيلا 14، البوابة الشرقية', location: { x: 540, y: 470 } };
  const work: Address = { id: 'ad-work', label: 'العمل', district: 'الملقا', street: 'طريق أنس بن مالك', details: 'برج الريم، الدور 6', location: { x: 270, y: 160 } };

  const orders: Order[] = [];
  let seq = 48210;
  let ref = 48213;
  const mkOrder = (restId: string, userId: string, addr: Address, at: number, status: OrderStatus): Order => {
    const rest = restaurants.find((x) => x.id === restId)!;
    const menu = items.filter((i) => i.restaurantId === restId && i.available);
    const lines: QuoteLine[] = [];
    const n = 1 + Math.floor(r() * 3);
    for (let k = 0; k < n; k++) {
      const it = menu[Math.floor(r() * menu.length)];
      const qty = r() < 0.7 ? 1 : 2;
      const selections: Record<string, string[]> = {};
      const picked: Group['options'] = [];
      for (const g of it.groups) {
        if (!groups[g].min) continue;
        const opts = groups[g].options;
        const o = opts[r() < 0.45 ? 0 : Math.floor(r() * opts.length)];
        selections[g] = [o.id];
        picked.push(o);
      }
      const unit = it.price + picked.reduce((s, o) => s + o.price, 0);
      lines.push({ key: `${it.id}#${k}`, itemId: it.id, qty, selections, name: it.name, art: it.art, unitPrice: unit, lineTotal: unit * qty, optionNames: picked.map((o) => o.name), available: true });
    }
    const subtotal = lines.reduce((s, l) => s + l.lineTotal, 0);
    const terms = deliveryTerms(rest.location, addr.location, rest.prep, rest.tags.includes('free_delivery'));
    const tip = [0, 0, 0, 5, 10][Math.floor(r() * 5)];
    const discount = r() < 0.15 ? Math.min(25, Math.round(subtotal * 0.2)) : 0;
    const taxable = subtotal - discount + terms.fee + 2;
    const total = +(taxable + tip).toFixed(2);
    const prepMs = (rest.prep * 60000) / SPEED;
    const timeline: Order['timeline'] = { placed: iso(at) };
    if (status !== 'rejected' && status !== 'cancelled') {
      timeline.accepted = iso(at + 40_000);
      timeline.preparing = iso(at + 40_000);
      timeline.ready = iso(at + 40_000 + prepMs * SPEED);
      timeline.picked_up = iso(at + 40_000 + prepMs * SPEED + 4 * 60_000);
      timeline.delivered = iso(at + 40_000 + prepMs * SPEED + 4 * 60_000 + terms.travel * 60_000);
    } else timeline[status] = iso(at + 60_000);
    const order: Order = {
      id: 'o' + seq++,
      number: 'SF-' + ref,
      userId,
      restaurant: { id: rest.id, slug: rest.slug, name: rest.name, colors: rest.colors, art: cuisines.find((c) => c.id === rest.cuisine)!.art as FoodArt, location: rest.location },
      address: addr,
      lines,
      totals: { subtotal, deliveryFee: terms.fee, serviceFee: 2, discount, tip, total, vat: +((taxable - taxable / 1.15).toFixed(2)) },
      payment: { method: r() < 0.6 ? 'card' : r() < 0.5 ? 'applepay' : 'cash', status: 'paid' },
      status,
      timeline,
      etaAt: timeline.delivered ?? iso(at),
      prepMinutes: rest.prep,
      courier: status === 'delivered' ? couriers[Math.floor(r() * couriers.length)] : null,
      route: route(rest.location, addr.location),
      rating: status === 'delivered' && r() < 0.6 ? { restaurant: [5, 5, 4, 4, 3][Math.floor(r() * 5)], courier: [5, 4, 5][Math.floor(r() * 3)], comment: ['', '', 'وصل حار', 'الدقوس ناقص', 'تأخر شوي'][Math.floor(r() * 5)] } : null,
      rejectReason: status === 'rejected' ? 'busy' : null,
      createdAt: iso(at),
      speed: 1,
    };
    ref += 2 + Math.floor(r() * 6);
    return order;
  };

  // Noura's history
  [['r3', 2], ['r7', 5], ['r1', 9], ['r9', 16], ['r11', 30]].forEach(([rid, d]) => orders.push(mkOrder(rid as string, 'u-noura', home, now - (d as number) * 864e5 - (((d as number) * 137) % 540) * 60_000, 'delivered')));
  // partner restaurant: orders earlier today and this week from other customers
  const midnight = new Date();
  midnight.setHours(0, 0, 0, 0);
  const guests: [string, string?][] = [
    ['سارة العنزي', '+966504182736'], ['خالد الشمري', '+966553920417'], ['ريم الدوسري', '+966567731204'], ['عبدالله القحطاني'],
    ['منيرة السبيعي', '+966598046152'], ['فهد الحربي', '+966531287690'], ['لطيفة المطيري', '+966542609318'], ['بندر العتيبي', '+966509915473'],
  ];
  const notes = ['بدون مكسرات', 'الدقوس على جنب', 'رز زيادة', 'بدون بصل', 'حار زيادة'];
  const streets = ['شارع العليا', 'طريق أنس بن مالك', 'شارع التخصصي', 'طريق الملك عبدالعزيز', 'شارع الأمير سعود'];
  const guestOrder = (i: number, at: number, status: OrderStatus) => {
    const location = { x: Math.round(120 + r() * 760), y: Math.round(80 + r() * 540) };
    const details = i === 5 ? 'عمارة 27 خلف الصيدلية، المدخل الثاني من الشارع الجانبي، الدور 3، شقة 11. الجرس لا يعمل، اتصل عند الوصول' : `مبنى ${3 + ((i * 7) % 40)}`;
    const o = mkOrder('r1', 'u-guest' + i, { id: 'ad-g' + i, label: 'البيت', district: districtAtPoint(location), street: streets[i % streets.length], details, location }, at, status);
    const [name, phone] = guests[i % guests.length];
    o.customer = { name, phone };
    if (i % 4 === 1) o.lines[0].note = notes[i % notes.length];
    return o;
  };
  // spread today's orders between midnight and half an hour ago; just after midnight, use last evening
  const latest = now - 35 * 60_000;
  const earliest = latest - midnight.getTime() > 3 * 36e5 ? Math.max(midnight.getTime(), latest - 11 * 36e5) : latest - 5 * 36e5;
  for (let i = 0; i < 26; i++) {
    const at = i < 14 ? earliest + ((i + r()) / 14) * (latest - earliest) : now - (1 + Math.floor(r() * 6)) * 864e5 - r() * 36e5;
    orders.push(guestOrder(i, at, i === 3 ? 'cancelled' : i === 17 ? 'rejected' : 'delivered'));
  }
  // live orders on the board: the demo clock does not move them until the restaurant acts
  const live: [OrderStatus, number, number][] = [
    ['placed', 3, 20], ['placed', 1, 20], ['preparing', 9, 20], ['preparing', 31, 20], ['ready', 24, 18],
  ];
  live.forEach(([status, ago, prep], k) => {
    const at = now - ago * 60_000;
    const o = guestOrder(26 + k, at, status);
    o.status = status;
    o.prepMinutes = prep;
    o.rating = null;
    o.payment.status = o.payment.method === 'cash' ? 'pending' : 'paid';
    o.timeline = { placed: iso(at) };
    if (status !== 'placed') o.timeline.accepted = o.timeline.preparing = iso(at);
    if (status === 'ready') {
      o.timeline.ready = iso(now - 4 * 60_000);
      o.courier = couriers[1];
    }
    o.etaAt = iso(now + 25 * 60_000);
    orders.push(o);
  });
  orders.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return {
    users,
    restaurants,
    items,
    orders,
    addresses: { 'u-noura': [home, work] },
    favorites: { 'u-noura': ['r3', 'r7'] },
    otps: [],
    seq: ref,
  };
}
