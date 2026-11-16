import { rng } from '@pf/core/db';
import { deliveryTerms, route } from '../api/geo';
import type { Address, FoodArt, Order, OrderStatus, Point, QuoteLine, User } from '../api/types';
import cuisinesJson from './data/cuisines.json';
import restaurantsJson from './data/restaurants.json';

/**
 * Seeds Sufra's mock database from ./data (12 restaurants, 8 cuisine menus) plus generated
 * history: past orders for the demo customer and today's orders for the partner restaurant.
 */
export const SEED_VERSION = 2;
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

export const couriers = [
  { name: 'عبدالرحمن', vehicle: { ar: 'دراجة نارية', en: 'Motorbike' }, plate: 'ر ط ب 4821', rating: 4.9, phone: '+966500001111' },
  { name: 'Mohammed', vehicle: { ar: 'سيارة', en: 'Car' }, plate: 'ح د ن 7360', rating: 4.8, phone: '+966500002222' },
  { name: 'يوسف', vehicle: { ar: 'دراجة نارية', en: 'Motorbike' }, plate: 'ص ع ك 1945', rating: 4.7, phone: '+966500003333' },
];

const iso = (ms: number) => new Date(ms).toISOString();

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
        price: Math.round(it.price * rest.factor),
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
  const mkOrder = (restId: string, userId: string, addr: Address, at: number, status: OrderStatus): Order => {
    const rest = restaurants.find((x) => x.id === restId)!;
    const menu = items.filter((i) => i.restaurantId === restId && i.available);
    const lines: QuoteLine[] = [];
    const n = 1 + Math.floor(r() * 3);
    for (let k = 0; k < n; k++) {
      const it = menu[Math.floor(r() * menu.length)];
      const qty = r() < 0.7 ? 1 : 2;
      const selections: Record<string, string[]> = {};
      for (const g of it.groups) if (groups[g].min > 0) selections[g] = [groups[g].options[0].id];
      lines.push({ key: `${it.id}#${k}`, itemId: it.id, qty, selections, name: it.name, art: it.art, unitPrice: it.price, lineTotal: it.price * qty, optionNames: Object.values(selections).flat().map(() => ({ ar: 'عادي', en: 'Regular' })), available: true });
    }
    const subtotal = lines.reduce((s, l) => s + l.lineTotal, 0);
    const terms = deliveryTerms(rest.location, addr.location, rest.prep, rest.tags.includes('free_delivery'));
    const total = subtotal + terms.fee + 2;
    const prepMs = (rest.prep * 60000) / SPEED;
    const timeline: Order['timeline'] = { placed: iso(at) };
    if (status !== 'rejected' && status !== 'cancelled') {
      timeline.accepted = iso(at + 40_000);
      timeline.preparing = iso(at + 40_000);
      timeline.ready = iso(at + 40_000 + prepMs * SPEED);
      timeline.picked_up = iso(at + 40_000 + prepMs * SPEED + 4 * 60_000);
      timeline.delivered = iso(at + 40_000 + prepMs * SPEED + 4 * 60_000 + terms.travel * 60_000);
    } else timeline[status] = iso(at + 60_000);
    return {
      id: 'o' + seq,
      number: 'SF-' + seq++,
      userId,
      restaurant: { id: rest.id, slug: rest.slug, name: rest.name, colors: rest.colors, art: cuisines.find((c) => c.id === rest.cuisine)!.art as FoodArt, location: rest.location },
      address: addr,
      lines,
      totals: { subtotal, deliveryFee: terms.fee, serviceFee: 2, discount: 0, tip: 0, total, vat: +((total - total / 1.15).toFixed(2)) },
      payment: { method: r() < 0.6 ? 'card' : r() < 0.5 ? 'applepay' : 'cash', status: 'paid' },
      status,
      timeline,
      etaAt: timeline.delivered ?? iso(at),
      prepMinutes: rest.prep,
      courier: status === 'delivered' ? couriers[Math.floor(r() * couriers.length)] : null,
      route: route(rest.location, addr.location),
      rating: status === 'delivered' && r() < 0.6 ? { restaurant: r() < 0.8 ? 5 : 4, courier: 5, comment: '' } : null,
      rejectReason: status === 'rejected' ? 'busy' : null,
      createdAt: iso(at),
      speed: 1,
    };
  };

  // Noura's history
  [['r3', 2], ['r7', 5], ['r1', 9], ['r9', 16], ['r11', 30]].forEach(([rid, d]) => orders.push(mkOrder(rid as string, 'u-noura', home, now - (d as number) * 864e5 - 3 * 36e5, 'delivered')));
  // partner restaurant: orders earlier today and this week from other customers
  const midnight = new Date();
  midnight.setHours(0, 0, 0, 0);
  for (let i = 0; i < 26; i++) {
    const at = i < 14 ? Math.min(now - 30 * 60_000, midnight.getTime() + (11 + r() * 11) * 36e5) : now - (1 + Math.floor(r() * 6)) * 864e5;
    if (at > now - 30 * 60_000 || at < midnight.getTime() - 7 * 864e5) continue;
    orders.push(mkOrder('r1', 'u-guest' + i, { ...home, id: 'ad-g' + i, location: { x: 120 + r() * 760, y: 80 + r() * 540 } }, at, r() < 0.06 ? 'rejected' : 'delivered'));
  }
  orders.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return {
    users,
    restaurants,
    items,
    orders,
    addresses: { 'u-noura': [home, work] },
    favorites: { 'u-noura': ['r3', 'r7'] },
    otps: [],
    seq,
  };
}
