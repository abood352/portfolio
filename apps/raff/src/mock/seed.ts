import { rng } from '@pf/core/db';
import type { Address, ArtKind, Coupon, Order, OrderStatus, PaymentMethod, Review, Role, ShippingMethod, User } from '../api/types';
import artisansJson from './data/artisans.json';
import categoriesJson from './data/categories.json';
import colorsJson from './data/colors.json';
import productsJson from './data/products.json';

/**
 * Seeds the mock database from the JSON files in ./data plus generated history
 * (customers, 90 days of orders, reviews). Deterministic: every visitor sees the same store.
 * The same JSON can seed the real database (see docs/database-schema.md → Seeding).
 */
export const SEED_VERSION = 3;

/** Demo accounts for the one-click sign-in on the login page (mock mode only). */
export const demoAccounts = {
  admin: { email: 'admin@raff.test', password: 'raff-admin-2026' },
  customer: { email: 'sara@raff.test', password: 'raff-demo-2026' },
} as const;

export interface DbUser extends User {
  passwordHash: string;
}

export interface DbProduct {
  id: string;
  slug: string;
  category: string;
  artisanId: string;
  art: ArtKind;
  name: { ar: string; en: string };
  blurb: { ar: string; en: string };
  material: { ar: string; en: string };
  size: { ar: string; en: string };
  price: number;
  compareAt: number | null;
  tags: ('new' | 'bestseller' | 'sale')[];
  variants: { id: string; color: string; stock: number }[];
  status: 'active' | 'draft';
  createdAt: string;
  /** units sold — popularity sort */
  sold: number;
  /** soft delete */
  deletedAt?: string | null;
}

export interface Payment {
  id: string;
  orderId: string;
  status: 'requires_action' | 'paid' | 'failed';
  otp: string;
}

export interface Db {
  users: DbUser[];
  products: DbProduct[];
  reviews: Review[];
  orders: Order[];
  coupons: Coupon[];
  wishlists: Record<string, string[]>;
  addresses: Record<string, Address[]>;
  payments: Payment[];
  orderSeq: number;
}

export const colors = colorsJson as Record<string, { hex: string; name: { ar: string; en: string } }>;
export const categories = categoriesJson;
export const artisans = artisansJson;

/** The mock "hash" — a real backend uses argon2/bcrypt. */
export async function hashPassword(pw: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('raff:' + pw));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

const firstNames = ['سارة', 'نورة', 'ريم', 'لمى', 'هيفاء', 'جود', 'أمل', 'دانة', 'مها', 'العنود', 'فهد', 'خالد', 'عبدالله', 'تركي', 'سلطان', 'ماجد', 'فيصل', 'نواف', 'يزيد', 'راكان'];
const lastNames = ['العتيبي', 'القحطاني', 'الشهري', 'الدوسري', 'الحربي', 'الزهراني', 'الغامدي', 'المطيري', 'العنزي', 'السبيعي', 'الشمري', 'البقمي'];
export const cities = ['الرياض', 'جدة', 'الدمام', 'مكة المكرمة', 'المدينة المنورة', 'الخبر', 'الطائف', 'أبها', 'بريدة', 'حائل', 'الأحساء', 'تبوك'];
const districts = ['النرجس', 'الملقا', 'الروضة', 'الشاطئ', 'الفيصلية', 'العليا', 'الحمراء', 'السلامة', 'الياسمين', 'المروج'];

const reviewBodies = [
  'الجودة أعلى مما توقعت، واضح أنها مصنوعة باليد.',
  'وصلت مغلفة بعناية وفي الموعد. شكراً لكم.',
  'اللون في الحقيقة أجمل من الصورة.',
  'هدية رائعة، أعجبت أهلي كثيراً.',
  'جميلة لكن الحجم أصغر قليلاً مما تخيلت.',
  'ثاني مرة أطلب منكم وما خاب ظني.',
  'تفاصيل الصنعة مذهلة، تستحق كل ريال.',
  'التوصيل أسرع من المتوقع للدمام.',
  'أضافت روحاً للمجلس، الكل يسأل عنها.',
  'كان فيها خدش بسيط واستبدلوها فوراً.',
];

const iso = (d: Date) => d.toISOString();
const daysAgo = (n: number, r = Math.random) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(8 + Math.floor(r() * 14), Math.floor(r() * 60), 0, 0);
  return d;
};

export function seed(adminHash: string, customerHash: string): Db {
  const r = rng(2026);
  const pick = <T,>(a: readonly T[]) => a[Math.floor(r() * a.length)];

  const products: DbProduct[] = productsJson.map((p, i) => ({
    id: 'p' + String(i + 1).padStart(3, '0'),
    slug: p.slug,
    category: p.category,
    artisanId: p.artisan,
    art: p.art as ArtKind,
    name: p.name,
    blurb: p.blurb,
    material: p.material,
    size: p.size,
    price: p.price,
    compareAt: p.compareAt,
    tags: p.tags as DbProduct['tags'],
    variants: (p.variants as [string, number][]).map(([color, stock], j) => ({ id: `p${String(i + 1).padStart(3, '0')}-${j + 1}`, color, stock })),
    status: 'active',
    createdAt: iso(daysAgo(p.days, r)),
    sold: 0,
  }));

  const users: DbUser[] = [
    { id: 'u-admin', name: 'مدير المتجر', email: demoAccounts.admin.email, phone: '+966500000001', role: 'admin' as Role, createdAt: iso(daysAgo(400, r)), passwordHash: adminHash },
    { id: 'u-sara', name: 'سارة العتيبي', email: demoAccounts.customer.email, phone: '+966551234567', role: 'customer' as Role, createdAt: iso(daysAgo(220, r)), passwordHash: customerHash },
  ];
  for (let i = 0; i < 46; i++) {
    users.push({
      id: 'u' + (i + 1),
      name: `${pick(firstNames)} ${pick(lastNames)}`,
      email: `customer${i + 1}@raff.test`,
      phone: '+9665' + String(Math.floor(r() * 1e8)).padStart(8, '0'),
      role: 'customer',
      createdAt: iso(daysAgo(30 + Math.floor(r() * 300), r)),
      passwordHash: '',
    });
  }

  const addresses: Record<string, Address[]> = {
    'u-sara': [
      { id: 'ad1', label: 'البيت', name: 'سارة العتيبي', phone: '+966551234567', city: 'الرياض', district: 'النرجس', street: 'شارع الأمير محمد بن سلمان', building: '4127', postal: '13327', shortCode: 'RNRA4127' },
    ],
  };

  // ── orders over the last 90 days, busier on weekends (Thu/Fri) and growing over time
  const orders: Order[] = [];
  const customers = users.filter((u) => u.role === 'customer');
  let seq = 10240;
  for (let day = 89; day >= 0; day--) {
    const date = daysAgo(day, r);
    const weekend = date.getDay() === 4 || date.getDay() === 5;
    const count = Math.round((1.2 + (89 - day) / 45 + (weekend ? 1.6 : 0)) * (0.6 + r() * 0.8));
    for (let k = 0; k < count; k++) {
      const user = r() < 0.12 ? null : pick(customers);
      const lineCount = 1 + Math.floor(r() * 3);
      const lines = [];
      for (let l = 0; l < lineCount; l++) {
        const p = products[Math.floor(Math.pow(r(), 1.6) * products.length)];
        const v = pick(p.variants);
        const qty = r() < 0.8 ? 1 : 2;
        p.sold += qty;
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
      const shipping: ShippingMethod = r() < 0.25 ? 'express' : r() < 0.1 ? 'pickup' : 'standard';
      const shipFee = shipping === 'pickup' ? 0 : shipping === 'express' ? 45 : subtotal >= 300 ? 0 : 25;
      const method: PaymentMethod = pick(['mada', 'mada', 'mada', 'applepay', 'applepay', 'card', 'installments', 'cod'] as const);
      const total = subtotal + shipFee + (method === 'cod' ? 15 : 0);
      const at = new Date(date.getTime() + k * 37 * 60_000);
      let status: OrderStatus = day > 6 ? 'delivered' : day > 3 ? 'shipped' : day > 1 ? 'processing' : 'paid';
      if (r() < 0.04) status = 'cancelled';
      const flow: OrderStatus[] = ['paid', 'processing', 'shipped', 'delivered'];
      const timeline = status === 'cancelled' ? [{ status: 'paid' as OrderStatus, at: iso(at) }, { status: 'cancelled' as OrderStatus, at: iso(new Date(at.getTime() + 5 * 3600_000)) }] : flow.slice(0, flow.indexOf(status) + 1).map((s, i) => ({ status: s, at: iso(new Date(at.getTime() + i * 26 * 3600_000)) }));
      const city = pick(cities);
      orders.push({
        id: 'o' + seq,
        number: 'RF-' + seq++,
        userId: user?.id ?? null,
        email: user?.email ?? `guest${seq}@raff.test`,
        lines,
        totals: { subtotal, discount: 0, shipping: shipFee, codFee: method === 'cod' ? 15 : 0, total, vat: +(total - total / 1.15).toFixed(2) },
        coupon: null,
        address: { name: user?.name ?? 'ضيف', phone: user?.phone ?? '+966500000000', city, district: pick(districts), street: 'شارع ' + (1 + Math.floor(r() * 40)), building: String(1000 + Math.floor(r() * 8999)), postal: String(11000 + Math.floor(r() * 9000)) },
        shipping,
        payment: { method, status: method === 'cod' ? 'cod' : status === 'cancelled' ? 'refunded' : 'paid', last4: method === 'mada' || method === 'card' ? String(1000 + Math.floor(r() * 8999)) : undefined },
        status,
        timeline,
        trackingCode: status === 'shipped' || status === 'delivered' ? 'SPL' + Math.floor(1e9 + r() * 9e9) : null,
        createdAt: iso(at),
      });
    }
  }
  // give Sara a recognisable history
  orders.filter((o) => o.userId === null).slice(0, 3).forEach((o) => {
    o.userId = 'u-sara';
    o.email = demoAccounts.customer.email;
    o.address = { ...addresses['u-sara'][0] };
  });

  const reviews: Review[] = [];
  products.forEach((p) => {
    const n = 3 + Math.floor(r() * 9);
    for (let i = 0; i < n; i++) {
      reviews.push({
        id: `rv-${p.id}-${i}`,
        productId: p.id,
        author: `${pick(firstNames)} ${pick(lastNames).replace('ال', '').slice(0, 1)}.`,
        city: pick(cities),
        rating: r() < 0.7 ? 5 : r() < 0.7 ? 4 : 3,
        body: pick(reviewBodies),
        verified: r() < 0.85,
        createdAt: iso(daysAgo(1 + Math.floor(r() * 120), r)),
      });
    }
  });

  const coupons: Coupon[] = [
    { id: 'c1', code: 'RAFF10', type: 'percent', value: 10, minSubtotal: 150, label: { ar: 'خصم 10% على الطلبات فوق 150 ر.س', en: '10% off orders over SAR 150' }, active: true, uses: 214, maxUses: null, expiresAt: null },
    { id: 'c2', code: 'WELCOME', type: 'fixed', value: 30, minSubtotal: 200, label: { ar: '30 ر.س لطلبك الأول', en: 'SAR 30 off your first order' }, active: true, uses: 87, maxUses: 500, expiresAt: null },
    { id: 'c3', code: 'SHIPFREE', type: 'shipping', value: 0, minSubtotal: 0, label: { ar: 'شحن مجاني', en: 'Free shipping' }, active: true, uses: 41, maxUses: 100, expiresAt: iso(daysAgo(-20)) },
    { id: 'c4', code: 'NATIONALDAY', type: 'percent', value: 25, minSubtotal: 0, label: { ar: 'عرض اليوم الوطني', en: 'National Day offer' }, active: false, uses: 612, maxUses: 1000, expiresAt: iso(daysAgo(55)) },
  ];

  return {
    users,
    products,
    reviews,
    orders: orders.reverse(),
    coupons,
    wishlists: { 'u-sara': [products[0].id, products[18].id, products[30].id] },
    addresses,
    payments: [],
    orderSeq: seq,
  };
}
