import { rng } from '@pf/core/db';
import type { Address, ArtKind, Coupon, Order, OrderStatus, PaymentMethod, Review, Role, ShippingMethod, User } from '../api/types';
import artisansJson from './data/artisans.json';
import categoriesJson from './data/categories.json';
import citiesJson from './data/cities.json';
import colorsJson from './data/colors.json';
import productsJson from './data/products.json';

/**
 * Seeds the mock database from the JSON files in ./data plus generated history
 * (customers, 90 days of orders, reviews). Deterministic: every visitor sees the same store.
 * The same JSON can seed the real database (see docs/database-schema.md → Seeding).
 */
export const SEED_VERSION = 4;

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

/** [display name, email local part, has phone] */
const people: [string, string][] = [
  ['محمد الحربي', 'm.alharbi82'], ['نورة القحطاني', 'noura.q'], ['عبدالرحمن بن محمد آل الشيخ مبارك', 'a.alshaikh'], ['ريم الدوسري', 'reem.dosari'], ['خالد الشهري', 'kshehri77'],
  ['لمى العتيبي', 'lama.otb'], ['عبدالله الزهراني', 'abdullah.z'], ['هيفاء بنت سعود آل عبداللطيف', 'haifa.sa'], ['تركي المطيري', 'turki.m'], ['جود الغامدي', 'joud.gh'],
  ['سلطان العنزي', 's.alanazi'], ['أمل السبيعي', 'amal.sub'], ['ماجد الشمري', 'majed.sh90'], ['دانة البقمي', 'dana.bq'], ['فيصل بن عبدالعزيز التويجري', 'faisal.tw'],
  ['مها الرشيد', 'maha.rsh'], ['نواف الجهني', 'nawaf.j'], ['العنود السديري', 'alanoud.s'], ['يزيد الخالدي', 'yazeed.kh'], ['راكان الحازمي', 'rakan.hz'],
  ['منيرة العجمي', 'munira.aj'], ['بندر السلمي', 'bandar.slm'], ['شهد باوزير', 'shahad.bw'], ['عمر فلمبان', 'omar.f'], ['رهف الأنصاري', 'rahaf.ans'],
  ['سعد آل مسفر القحطاني', 'saad.msf'], ['غادة النفيعي', 'ghada.n'], ['مشعل الرويلي', 'mishal.rw'], ['أفنان اليامي', 'afnan.y'], ['حسن الموسى', 'hasan.mousa'],
  ['زينب آل درويش', 'zainab.d'], ['إبراهيم العمري', 'ibrahim.amri'], ['وعد الشريف', 'waad.sharif'], ['ناصر الهاجري', 'nasser.hj'], ['أسماء الفيفي', 'asma.fifi'],
  ['عبدالإله بن صالح الغنّام', 'abdulelah.g'], ['رزان كعكي', 'razan.kaki'], ['طلال البلوي', 'talal.blw'], ['بشاير العسيري', 'bashayer.a'], ['مازن الصبحي', 'mazen.sb'],
  ['لولوة المهنا', 'lulwa.m'], ['هتان جمجوم', 'hattan.j'], ['ندى الحميدان', 'nada.hm'], ['صالح المري', 'saleh.marri'], ['فاطمة آل ناصر', 'fatimah.n'], ['ياسر الثبيتي', 'yasser.th'],
];
const guests: [string, string, string][] = [
  ['منال الحربي', '+966503318842', 'manal.hrb@example.com'], ['أحمد الزيد', '+966554907213', 'ahmad.zaid@example.net'], ['سمية العوفي', '+966538120967', 'somaya.of@example.com'],
  ['فهد الدخيل', '+966567744105', 'f.aldakhil@example.org'], ['أريج مليباري', '+966509263381', 'areej.mlb@example.com'], ['وليد الشهراني', '+966582051649', 'waleed.shr@example.net'],
  ['حصة بنت فهد المقرن', '+966533896420', 'hessa.mq@example.com'],
];
export const cities: string[] = citiesJson;
const districts = ['النرجس', 'الملقا', 'الروضة', 'الشاطئ', 'الفيصلية', 'العليا', 'الحمراء', 'السلامة', 'الياسمين', 'المروج'];
const streets = ['شارع التخصصي', 'طريق أنس بن مالك', 'شارع الأمير سلطان', 'طريق الملك عبدالعزيز', 'شارع حراء', 'شارع التحلية', 'طريق عثمان بن عفان', 'شارع الإمام الشافعي', 'شارع فلسطين', 'طريق أبي بكر الصديق'];

/** review texts per category; an empty string is a rating-only review */
const reviewBodies: Record<string, [number, string][]> = {
  pottery: [[5, 'المزجّج من الداخل متقن، غسلتها أكثر من مرة وما تغيّر شيء.'], [4, 'اللون أغمق من الصورة بشوي لكنه حلو على الطاولة.'], [5, 'ثقيلة ومتينة، وصلت ملفوفة زين وبدون كسر.'], [4, ''], [3, 'في القاعدة خشونة تخدش الخشب، حطيت تحتها لبّاد.'], [5, '']],
  palm: [[5, 'الضفر مشدود ومرتّب، أستخدمها للتمر كل يوم.'], [4, 'ريحة الخوص قوية أول يومين ثم راحت.'], [5, ''], [3, 'أصغر من توقعي، راجعوا المقاس قبل الطلب.'], [4, 'تحمّلت أغراض السوق بدون ما ترتخي.']],
  sadu: [[5, 'النسيج كثيف والألوان ثابتة بعد التنظيف.'], [4, 'الصوف خشن قليلاً على الجلد، للمجلس ممتاز.'], [5, ''], [5, 'النقشة مطابقة للصورة.'], [3, 'السحّاب ضيّق، تعبت وأنا أدخل الحشوة.']],
  hospitality: [[5, 'تحفظ حرارة القهوة والصبّ ما ينقّط.'], [4, 'تحتاج تلميع بعد كم أسبوع، غير كذا ممتازة.'], [5, 'قدّمتها هدية لوالدي واستخدمها بنفس اليوم.'], [5, ''], [3, 'المقبض يسخن، لازم قماشة.']],
  scent: [[5, 'الريحة هادية وتثبت في الصالة.'], [4, 'الدخان معقول والقاعدة ما تسخن على الطاولة.'], [3, 'الفتيلة تحتاج قص كل مرة وإلا يطلع سواد.'], [5, ''], [4, '']],
  light: [[5, 'الظلال على الجدار حلوة بالليل.'], [4, 'السلك قصير، احتجت وصلة.'], [5, ''], [4, 'التركيب سهل والنحاس نظيف بدون حواف حادة.']],
};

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
    // two picks are drawn and discarded so the order history keeps the same sequence
    r();
    r();
    const [name, handle] = people[i];
    const phone = '+9665' + String(Math.floor(r() * 1e8)).padStart(8, '0');
    users.push({
      id: 'u' + (i + 1),
      name,
      email: `${handle}@example.com`,
      phone: i === 17 ? '' : phone,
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
      const base = subtotal + (method === 'cod' ? 15 : 0);
      // never later than now: today's orders would otherwise land in the future
      const at = new Date(Math.min(date.getTime() + k * 37 * 60_000, Date.now() - (count - k) * 60_000));
      const guest = guests[seq % guests.length];
      // every ninth eligible order used a coupon
      const code = seq % 9 !== 0 ? null : seq % 27 === 0 && subtotal >= 200 ? 'WELCOME' : seq % 18 === 0 ? 'SHIPFREE' : subtotal >= 150 ? 'RAFF10' : null;
      const discount = code === 'RAFF10' ? Math.round(subtotal * 10) / 100 : code === 'WELCOME' ? 30 : 0;
      const fee = code === 'SHIPFREE' ? 0 : shipFee;
      let status: OrderStatus = day > 6 ? 'delivered' : day > 3 ? 'shipped' : day > 1 ? 'processing' : 'paid';
      if (r() < 0.04) status = 'cancelled';
      // one late order still being packed, and one still waiting for its payment
      if (day === 6 && k === 0) status = 'processing';
      if (day === 0 && k === 0) status = 'pending_payment';
      const flow: OrderStatus[] = ['paid', 'processing', 'shipped', 'delivered'];
      const total = +(base - discount + fee).toFixed(2);
      const stamp = (t: number) => iso(new Date(Math.min(t, Date.now())));
      const timeline = status === 'pending_payment' ? [{ status: 'pending_payment' as OrderStatus, at: iso(at) }] : status === 'cancelled' ? [{ status: 'paid' as OrderStatus, at: iso(at) }, { status: 'cancelled' as OrderStatus, at: stamp(at.getTime() + 5 * 3600_000) }] : flow.slice(0, flow.indexOf(status) + 1).map((s, i) => ({ status: s, at: stamp(at.getTime() + i * 26 * 3600_000) }));
      const city = pick(cities);
      orders.push({
        id: 'o' + seq,
        number: 'RF-' + seq++,
        userId: user?.id ?? null,
        email: user?.email ?? guest[2],
        lines,
        totals: { subtotal, discount, shipping: fee, codFee: method === 'cod' ? 15 : 0, total, vat: +(total - total / 1.15).toFixed(2) },
        coupon: code,
        address: { name: user?.name ?? guest[0], phone: user ? user.phone || '+966500482913' : guest[1], city, district: pick(districts), street: streets[Math.floor(r() * streets.length)], building: String(1000 + Math.floor(r() * 8999)), postal: String(11000 + Math.floor(r() * 9000)) },
        shipping,
        payment: { method, status: method === 'cod' ? 'cod' : status === 'pending_payment' ? 'requires_action' : status === 'cancelled' ? 'refunded' : 'paid', last4: method === 'mada' || method === 'card' ? String(1000 + Math.floor(r() * 8999)) : undefined },
        status,
        timeline,
        trackingCode: status === 'shipped' || status === 'delivered' ? 'SPL' + Math.floor(1e9 + r() * 9e9) : null,
        createdAt: iso(at),
      });
    }
  }
  // give Sara a recognisable history
  [...orders.filter((o) => o.userId === null).slice(0, 2), ...orders.filter((o) => o.status === 'shipped').slice(-1)].forEach((o) => {
    o.userId = 'u-sara';
    o.email = demoAccounts.customer.email;
    o.address = { ...addresses['u-sara'][0] };
  });

  const reviews: Review[] = [];
  const reviewers = people.map(([name]) => name.split(' '));
  products.forEach((p, index) => {
    const pool = reviewBodies[p.category];
    // most pieces have a few reviews, many have none yet
    const n = [3, 1, 0, 2, 5, 0, 1, 4, 2, 0][index % 10];
    for (let i = 0; i < n; i++) {
      const [rating, body] = pool[(index + i) % pool.length];
      const late = index === 0 && i === 0;
      const who = reviewers[Math.floor(r() * reviewers.length)];
      reviews.push({
        id: `rv-${p.id}-${i}`,
        productId: p.id,
        author: `${who[0]} ${who[who.length - 1].replace(/^ال/, '').slice(0, 1)}.`,
        city: pick(cities),
        rating: late ? 2 : rating,
        body: late ? 'تأخر الشحن ٦ أيام' : body,
        verified: r() < 0.85,
        createdAt: iso(daysAgo(1 + Math.floor(r() * 120), r)),
      });
    }
  });

  const used = (code: string) => orders.filter((o) => o.coupon === code).length;
  const coupons: Coupon[] = [
    { id: 'c1', code: 'RAFF10', type: 'percent', value: 10, minSubtotal: 150, label: { ar: 'خصم 10% على الطلبات فوق 150 ر.س', en: '10% off orders over SAR 150' }, active: true, uses: used('RAFF10'), maxUses: null, expiresAt: null },
    { id: 'c2', code: 'WELCOME', type: 'fixed', value: 30, minSubtotal: 200, label: { ar: '30 ر.س لطلبك الأول', en: 'SAR 30 off your first order' }, active: true, uses: used('WELCOME'), maxUses: 500, expiresAt: null },
    { id: 'c3', code: 'SHIPFREE', type: 'shipping', value: 0, minSubtotal: 0, label: { ar: 'شحن مجاني', en: 'Free shipping' }, active: true, uses: used('SHIPFREE'), maxUses: 100, expiresAt: iso(daysAgo(-20)) },
    { id: 'c4', code: 'CLEARANCE25', type: 'percent', value: 25, minSubtotal: 0, label: { ar: 'تصفية نهاية الموسم', en: 'End of season clearance' }, active: false, uses: 612, maxUses: 1000, expiresAt: iso(daysAgo(55)) },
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
