import '@fontsource/rubik/400.css';
import '@fontsource/rubik/600.css';
import '@fontsource/rubik/500.css';
import '@fontsource/rubik/700.css';
import { Fragment, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import x from './baqala.module.css';
import { Sheet, arCount, gDate, sar, timeLabel, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Link, Toast } from '../ui';

const PAGES = ['shop', 'product', 'basket', 'track', 'lists'] as const;
type Page = (typeof PAGES)[number];

const MIN_ORDER = 40;
const FREE_FROM = 100;
const FEE = 9;
const MAX_QTY = 20;
/* simulation clock, in seconds */
const RECEIVE = 3;
const PER_ITEM = 2;
const DRIVE = 20;

/* ───────── catalog ───────── */
type Shape = 'round' | 'long' | 'leaf' | 'bottle' | 'box' | 'loaf' | 'jar' | 'eggs';
type Aisle = 'fruit' | 'veg' | 'dairy' | 'bakery' | 'pantry' | 'drinks';

interface Product {
  id: string;
  name: string;
  unit: string;
  price: number;
  was?: number;
  aisle: Aisle;
  shape: Shape;
  color: string;
  note?: string;
  /** pack size in the unit named by perUnit */
  per: number;
  perUnit: string;
  /** units left on the shelf, shown when low */
  left?: number;
  soldOut?: boolean;
  /** often runs short while the order is being picked */
  short?: boolean;
  /** substitute product id, charged at no more than the original's price */
  sub?: string;
}

const AISLES: { id: Aisle; label: string }[] = [
  { id: 'fruit', label: 'فواكه' },
  { id: 'veg', label: 'خضار' },
  { id: 'dairy', label: 'ألبان وبيض' },
  { id: 'bakery', label: 'مخبوزات' },
  { id: 'pantry', label: 'مؤونة' },
  { id: 'drinks', label: 'مشروبات' },
];

const PRODUCTS: Product[] = [
  { id: 'banana', name: 'موز', unit: '1 كجم', price: 7.95, aisle: 'fruit', shape: 'long', color: '#ffd23f', note: 'منشأ: الإكوادور. من 6 إلى 7 حبات في الكيلو.', per: 1, perUnit: 'للكيلو' },
  { id: 'apple', name: 'تفاح أحمر', unit: '1 كجم', price: 11.95, was: 14.5, aisle: 'fruit', shape: 'round', color: '#e4533f', note: 'منشأ: إيطاليا. الحبة 150-180 جم.', per: 1, perUnit: 'للكيلو' },
  { id: 'orange', name: 'برتقال عصير', unit: '1 كجم', price: 8.95, aisle: 'fruit', shape: 'round', color: '#ff9d2e', note: 'منشأ: مصر. من 5 إلى 6 حبات في الكيلو.', per: 1, perUnit: 'للكيلو' },
  { id: 'lemon', name: 'ليمون', unit: '500 جم', price: 7.75, aisle: 'fruit', shape: 'round', color: '#ffe066', per: 0.5, perUnit: 'للكيلو' },
  { id: 'strawberry', name: 'فراولة', unit: '250 جم', price: 9.95, aisle: 'fruit', shape: 'round', color: '#e8425a', soldOut: true, note: 'منشأ: مصر. يحفظ 2-4°م.', per: 0.25, perUnit: 'للكيلو' },
  { id: 'tomato', name: 'طماطم', unit: '1 كجم', price: 6.95, aisle: 'veg', shape: 'round', color: '#f0624a', short: true, note: 'منشأ: تبوك. من 7 إلى 9 حبات في الكيلو.', per: 1, perUnit: 'للكيلو' },
  { id: 'cucumber', name: 'خيار', unit: '1 كجم', price: 5.75, aisle: 'veg', shape: 'long', color: '#4fae5c', note: 'منشأ: الخرج. طول الحبة 12-15 سم.', per: 1, perUnit: 'للكيلو' },
  { id: 'carrot', name: 'جزر', unit: '1 كجم', price: 4.95, aisle: 'veg', shape: 'long', color: '#ff8a3d', per: 1, perUnit: 'للكيلو' },
  { id: 'potato', name: 'بطاطس', unit: '1 كجم', price: 4.25, aisle: 'veg', shape: 'round', color: '#d9ab6b', note: 'منشأ: حائل. للقلي والمرق.', per: 1, perUnit: 'للكيلو' },
  { id: 'mint', name: 'نعناع', unit: '1 حزمة', price: 1.75, aisle: 'veg', shape: 'leaf', color: '#3f9b4b', note: 'منشأ: المدينة المنورة. الحزمة نحو 80 جم.', per: 1, perUnit: 'للحزمة', left: 3 },
  { id: 'lettuce', name: 'خس', unit: '1 حبة', price: 4.95, aisle: 'veg', shape: 'leaf', color: '#9ccc4f', note: 'منشأ: القصيم. يحفظ 2-4°م.', per: 1, perUnit: 'للحبة' },
  { id: 'milk', name: 'حليب كامل الدسم', unit: '2 لتر', price: 11.45, aisle: 'dairy', shape: 'bottle', color: '#dcefff', sub: 'laban', short: true, note: 'مبستر. يحفظ 2-4°م.', per: 2, perUnit: 'للتر' },
  { id: 'laban', name: 'لبن', unit: '1 لتر', price: 6.5, aisle: 'dairy', shape: 'bottle', color: '#c9e8c4', sub: 'milk', note: 'كامل الدسم. يحفظ 2-4°م.', per: 1, perUnit: 'للتر' },
  { id: 'eggs', name: 'بيض', unit: '30 حبة', price: 19.95, was: 22.5, aisle: 'dairy', shape: 'eggs', color: '#f3cfa0', sub: 'eggs-12', short: true, note: 'حجم متوسط، 53-63 جم للحبة.', per: 30, perUnit: 'للحبة' },
  { id: 'eggs-12', name: 'بيض', unit: '12 حبة', price: 10.25, aisle: 'dairy', shape: 'eggs', color: '#f7e1c2', note: 'حجم متوسط، 53-63 جم للحبة.', per: 12, perUnit: 'للحبة' },
  { id: 'labneh', name: 'لبنة', unit: '500 جم', price: 9.75, aisle: 'dairy', shape: 'jar', color: '#f4f1e4', note: 'يحفظ 2-4°م. تستهلك خلال 5 أيام بعد الفتح.', per: 0.5, perUnit: 'للكيلو', left: 3 },
  { id: 'bread', name: 'خبز عربي', unit: '6 أرغفة', price: 4.5, aisle: 'bakery', shape: 'loaf', color: '#e6b466', sub: 'samoli', note: 'دقيق أبيض. يحفظ يومين بحرارة الغرفة.', per: 6, perUnit: 'للرغيف' },
  { id: 'samoli', name: 'صامولي', unit: '6 حبات', price: 4.5, aisle: 'bakery', shape: 'loaf', color: '#d99a4e', sub: 'bread', per: 6, perUnit: 'للحبة' },
  { id: 'rice', name: 'أرز بسمتي', unit: '5 كجم', price: 44.95, was: 52, aisle: 'pantry', shape: 'box', color: '#C9B48A', note: 'منشأ: الهند. حبة طويلة.', per: 5, perUnit: 'للكيلو' },
  { id: 'oil', name: 'زيت زيتون بكر ممتاز من الجوف، عبوة زجاج', unit: '750 مل', price: 41.75, aisle: 'pantry', shape: 'bottle', color: '#b7b83a', note: 'عصرة أولى على البارد. يحفظ بعيداً عن الضوء.', per: 0.75, perUnit: 'للتر' },
  { id: 'honey', name: 'عسل سدر', unit: '500 جم', price: 89, aisle: 'pantry', shape: 'jar', color: '#f2a922', note: 'منشأ: الباحة.', per: 0.5, perUnit: 'للكيلو' },
  { id: 'juice', name: 'عصير برتقال', unit: '1.4 لتر', price: 11.25, was: 13.5, aisle: 'drinks', shape: 'bottle', color: '#ffb23e', note: 'بلا سكر مضاف. يحفظ 2-4°م.', per: 1.4, perUnit: 'للتر' },
  { id: 'water', name: 'مياه شرب', unit: '12 × 1.5 لتر', price: 12.5, aisle: 'drinks', shape: 'bottle', color: '#a9d8f5', per: 18, perUnit: 'للتر' },
];

const byId = new Map(PRODUCTS.map((p) => [p.id, p]));

/* ───────── orders ───────── */
type Pref = 'ask' | 'swap' | 'refund';
type Decision = 'none' | 'pending' | 'swap' | 'refund';
interface Item {
  id: string;
  qty: number;
}
interface Line extends Item {
  pref: Pref;
}
interface Order {
  no: string;
  lines: Line[];
  /** index of the line that ran short, -1 when everything is available */
  miss: number;
  decision: Decision;
  tick: number;
  archived: boolean;
  fee: number;
  slot: string;
  pay: string;
  placedAt: number;
  addr: string;
}
interface PastItem extends Item {
  price: number;
}
interface Past {
  no: string;
  date: string;
  items: PastItem[];
  fee: number;
  paid: number;
  pay: string;
  addr: string;
  status: string;
}
interface Address {
  district: string;
  street: string;
  building: string;
  phone: string;
  note: string;
}
interface SavedList {
  id: string;
  name: string;
  items: Item[];
}

const PREFS: { id: Pref; label: string }[] = [
  { id: 'ask', label: 'اسألني' },
  { id: 'swap', label: 'بديل' },
  { id: 'refund', label: 'استرجاع' },
];

const money = (n: number) => sar(n, 2);
const round = (n: number) => Math.round(n * 100) / 100;
const sumOf = (items: Item[]) => round(items.reduce((a, i) => a + (byId.get(i.id)?.price ?? 0) * i.qty, 0));
const countOf = (items: Item[]) => items.reduce((a, i) => a + i.qty, 0);
const namesOf = (items: Item[]) => items.map((i) => byId.get(i.id)?.name).join('، ');
const priced = (items: Item[]): PastItem[] => items.map((i) => ({ id: i.id, qty: i.qty, price: byId.get(i.id)?.price ?? 0 }));

const subPrice = (original: Product, substitute: Product) => Math.min(original.price, substitute.price);

const SEED_ADDR = 'حي النرجس، شارع القيروان، مبنى 14 شقة 3';

function seedPast(): Past[] {
  const make = (no: string, ago: number, pay: string, status: string, items: Item[], paid?: number): Past => {
    const fee = sumOf(items) >= FREE_FROM ? 0 : FEE;
    return { no, date: addDays(todayIso(), -ago), items: priced(items), fee, paid: paid ?? round(sumOf(items) + fee), pay, addr: SEED_ADDR, status };
  };
  return [
    make('BQ-240917', 4, 'بطاقة', 'مُسلَّم', [{ id: 'milk', qty: 2 }, { id: 'bread', qty: 2 }, { id: 'eggs', qty: 1 }, { id: 'banana', qty: 2 }]),
    make('BQ-240611', 13, 'بطاقة', 'استُرجع 6.95 ر.س: طماطم', [{ id: 'rice', qty: 1 }, { id: 'potato', qty: 3 }, { id: 'water', qty: 2 }]),
    make('BQ-239874', 26, 'بطاقة', 'ملغي', [{ id: 'honey', qty: 1 }, { id: 'labneh', qty: 1 }], 0),
    make('BQ-238902', 40, 'نقداً عند الاستلام', 'مُسلَّم', [{ id: 'oil', qty: 1 }, { id: 'cucumber', qty: 2 }, { id: 'laban', qty: 2 }, { id: 'samoli', qty: 1 }]),
  ];
}

/* ───────── search and pasted lists ───────── */
const norm = (t: string) =>
  t
    .replace(/[\u064B-\u065F\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/[ىئ]/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/\s+/g, ' ')
    .trim();

/* keys and words below are already normalised */
const ALIASES: Record<string, string> = { رز: 'ارز', مويه: 'مياه', ماء: 'مياه', مويا: 'مياه', طماط: 'طماطم', بطاطا: 'بطاطس', عيش: 'خبز' };
const PACKING = new Set(['كيلو', 'كجم', 'كيس', 'علبه', 'حبه', 'حبات', 'حزمه', 'قاروره', 'كرتون', 'ربطه', 'طبق', 'لتر']);
const PAIRS = new Set(['كيلوين', 'حبتين', 'علبتين', 'كيسين', 'حزمتين', 'كرتونين', 'ربطتين', 'اثنين']);

interface Parsed {
  raw: string;
  qty: number;
  product?: Product;
}

/** one entry per line or comma of a pasted message */
function parseList(text: string): Parsed[] {
  return text
    .split(/[\n،,+]+/)
    .map((part) => part.replace(/^[\s\-*•]+/, '').trim())
    .filter(Boolean)
    .map((raw) => {
      let t = norm(raw).replace(/^و /, '');
      const found = t.match(/\d+/);
      let qty = found ? Number(found[0]) : 1;
      t = t.replace(/\d+/g, ' ').replace(/[x×.()\-]/g, ' ');
      const words = t.split(' ').filter(Boolean);
      if (words.some((w) => PAIRS.has(w))) qty = 2;
      const term = words
        .filter((w) => !PAIRS.has(w) && !PACKING.has(w))
        .map((w) => w.replace(/^ال(?=..)/, ''))
        .map((w) => ALIASES[w] ?? w)
        .join(' ');
      let product: Product | undefined;
      if (term) {
        const names = PRODUCTS.map((p) => ({ p, n: norm(p.name) }));
        product = (
          names.find((e) => e.n === term) ??
          names.find((e) => ` ${e.n}`.includes(` ${term}`)) ??
          names.find((e) => term.startsWith(`${e.n} `))
        )?.p;
      }
      // "12 بيض" and "30 بيض" name a tray size, not a count of trays
      if (product?.id === 'eggs' && (qty === 12 || qty === 30)) {
        if (qty === 12) product = byId.get('eggs-12');
        qty = 1;
      }
      return { raw, product, qty: Math.max(1, Math.min(product?.left ?? MAX_QTY, qty)) };
    });
}

const SEED_LISTS: SavedList[] = [
  { id: 'breakfast', name: 'فطور الجمعة', items: [{ id: 'eggs-12', qty: 1 }, { id: 'labneh', qty: 1 }, { id: 'bread', qty: 2 }, { id: 'cucumber', qty: 1 }, { id: 'mint', qty: 2 }] },
  { id: 'lunch', name: 'غداء العائلة', items: [{ id: 'rice', qty: 1 }, { id: 'tomato', qty: 2 }, { id: 'carrot', qty: 1 }, { id: 'laban', qty: 2 }] },
];

/** where the order stands, derived from its clock */
function progressOf(o: Order) {
  const n = o.lines.length;
  const pickEnd = RECEIVE + n * PER_ITEM;
  const total = pickEnd + DRIVE;
  // refunding the only item leaves nothing to deliver
  const cancelled = o.decision === 'refund' && n === 1 && o.tick >= RECEIVE;
  const picked = Math.min(n, Math.max(0, Math.floor((o.tick - RECEIVE) / PER_ITEM)));
  const stalled = o.decision === 'pending' && o.tick >= RECEIVE + o.miss * PER_ITEM;
  const step = cancelled || o.tick >= total ? 3 : o.tick >= pickEnd ? 2 : o.tick >= RECEIVE ? 1 : 0;
  return { picked, stalled, step, cancelled };
}

/** what actually ships after the picker's missing item is resolved */
function shipped(o: Order): PastItem[] {
  return o.lines.flatMap((l, i) => {
    const original = byId.get(l.id);
    if (i !== o.miss || o.decision === 'pending') return priced([l]);
    const sub = byId.get(original?.sub ?? '');
    return o.decision === 'swap' && original && sub ? [{ id: sub.id, qty: l.qty, price: subPrice(original, sub) }] : [];
  });
}

/** shipped items plus delivery, with an approved substitute never costing more than the original */
function orderTotal(o: Order) {
  const items = shipped(o);
  return round(items.reduce((a, i) => a + i.price * i.qty, 0) + (items.length ? o.fee : 0));
}

function arrival(slot: string, placedAt: number) {
  const d = new Date(placedAt);
  const m = d.getHours() * 60 + d.getMinutes();
  const span = (from: number, to: number) => `بين ${timeLabel(from)} و${timeLabel(to)}`;
  if (slot === 'بعد ساعتين') return span(m + 120, m + 150);
  if (slot === 'هذا المساء') return m < 19 * 60 ? span(19 * 60, 21 * 60) : span(m + 60, m + 120);
  return timeLabel(m + 20);
}

const orderNum = (no: string) => Number(no.replace(/\D/g, '')) || 0;

function newOrder(lines: Line[], slot: string, pay: string, addr: string, last: number): Order {
  const miss = lines.findIndex((l) => byId.get(l.id)?.short);
  const line = lines[miss];
  const hasSub = !!byId.get(line?.id ?? '')?.sub;
  const decision: Decision = !line ? 'none' : line.pref === 'refund' ? 'refund' : line.pref === 'swap' && hasSub ? 'swap' : 'pending';
  return {
    no: `BQ-${last + 3 + Math.floor(Math.random() * 17)}`,
    lines,
    miss,
    decision,
    tick: 0,
    archived: false,
    fee: sumOf(lines) >= FREE_FROM ? 0 : FEE,
    slot,
    pay,
    placedAt: Date.now(),
    addr,
  };
}

/** plain-text order summary for a chat message */
function shareText(head: string, items: PastItem[], fee: number | null, total: number, addr: string) {
  const lines = items.map((i) => {
    const p = byId.get(i.id);
    return `${p?.name}: ${i.qty} × ${p?.unit} = ${money(i.price * i.qty)}`;
  });
  const delivery = fee === null ? '' : `التوصيل: ${fee ? money(fee) : 'مجاني'}`;
  return [head, ...lines, delivery, `الإجمالي: ${money(total)}`, addr && `العنوان: ${addr}`].filter(Boolean).join('\n');
}

const addrLine = (a: Address) => `حي ${a.district.replace(/^حي /, '')}، ${a.street}، ${a.building}`;

/* ───────── illustrations ───────── */
const SHAPES: Record<Shape, { body: string; detail: string }> = {
  round: { body: 'M40 22c10-6 27 0 27 21 0 17-13 28-27 27-15 1-28-10-27-28 1-20 17-26 27-20z', detail: 'M40 23c0-6 2-10 6-13M45 16c5-6 12-5 15-2-4 5-10 6-15 2zM22 40c1-6 4-9 8-11' },
  long: { body: 'M62 13c9 4 8 20-3 34C48 62 31 71 18 67c-7-3-5-11 3-13 15-4 25-13 30-27 2-8 5-16 11-14z', detail: 'M60 13l3-7M26 62c13-1 26-11 33-27' },
  leaf: { body: 'M39 68C20 66 10 52 16 40c-4-12 8-21 17-16 1-13 18-17 23-4 12-3 18 11 9 19 8 14-6 30-26 29z', detail: 'M39 68c0-16 2-30 9-42M41 52c-7-4-11-9-13-16M43 45c7-2 11-6 14-12' },
  bottle: { body: 'M31 10h18l-1 11c8 6 11 10 11 18l-1 28c0 4-3 5-7 5H29c-4 0-7-1-7-5l-1-28c0-8 3-12 11-18z', detail: 'M31 17h17M22 42c12-4 24 4 37 0M22 58c12-4 24 4 36 0' },
  box: { body: 'M17 23l9-11h30l8 11-2 46H19z', detail: 'M17 23h47M32 12l-2 11M51 12l2 11M30 40c6-6 15-6 21 0-6 9-15 9-21 0z' },
  loaf: { body: 'M10 46c0-17 14-26 31-25 17-1 30 9 29 25 1 12-10 17-30 17S9 58 10 46z', detail: 'M27 31l7 11M40 28l7 12M53 31l6 10' },
  jar: { body: 'M22 24h36c5 4 7 8 7 14v24c0 6-4 9-10 9H25c-6 0-10-3-10-9V38c0-6 2-10 7-14z', detail: 'M22 14h36v10H22zM16 42h48M16 58h48' },
  eggs: { body: 'M24 27c7 0 13 11 12 20-1 7-6 9-12 9s-12-2-12-9c0-9 5-20 12-20zm31 0c7 0 13 11 12 20-1 7-6 9-12 9s-11-2-12-9c0-9 5-20 12-20z', detail: 'M8 52l5 16h53l6-16M20 37c1-3 3-4 5-5M51 37c1-3 3-4 5-5' },
};

function Art({ p, size = 72 }: { p: Product; size?: number }) {
  const sh = SHAPES[p.shape];
  return (
    <svg viewBox="0 0 80 80" width={size} height={size} aria-hidden="true" className={x.art}>
      <path d={sh.body} fill={p.color} transform="translate(2.5 1.5)" />
      <g fill="none" stroke="#33383D" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d={sh.body} />
        <path d={sh.detail} />
      </g>
    </svg>
  );
}

/* ───────── shared pieces ───────── */
const maxOf = (id: string) => byId.get(id)?.left ?? MAX_QTY;

function Stepper({ name, qty, set, min = 0, max = MAX_QTY }: { name: string; qty: number; set: (n: number) => void; min?: number; max?: number }) {
  return (
    <div className={x.stepper} role="group" aria-label={`كمية ${name}`}>
      <button type="button" onClick={() => set(qty + 1)} disabled={qty >= max} aria-label={`زيادة ${name}`}>
        <Icon name="plus" size={16} />
      </button>
      <output className={x.num}>{qty}</output>
      <button type="button" onClick={() => set(qty - 1)} disabled={qty <= min} aria-label={qty === 1 && min === 0 ? `حذف ${name}` : `تقليل ${name}`}>
        <Icon name={qty === 1 && min === 0 ? 'trash' : 'minus'} size={16} />
      </button>
    </div>
  );
}

/** supermarket shelf-edge label: riyals large, halalas raised, unit price underneath */
function ShelfLabel({ p, large }: { p: Product; large?: boolean }) {
  const [riyals, halalas] = p.price.toFixed(2).split('.');
  return (
    <span className={large ? `${x.label} ${x.labelLarge}` : x.label}>
      <span className={x.labelPrice} aria-hidden="true">
        <span className={x.num}>
          <b>{riyals}</b>
          <sup>{halalas}</sup>
        </span>
        <span className={x.currency}>ر.س</span>
      </span>
      <span className={x.srOnly}>{money(p.price)}</span>
      {p.was && (
        <span className={x.labelWas}>
          بدلاً من <s className={x.num}>{p.was.toFixed(2)}</s>
        </span>
      )}
      <span className={x.labelUnit}>
        <span className={x.num}>{(p.price / p.per).toFixed(2)}</span> {p.perUnit}
      </span>
    </span>
  );
}

interface Shelf {
  qtyOf: (id: string) => number;
  setQty: (id: string, n: number) => void;
  add: (id: string, n: number) => void;
  open: (id: string) => void;
  link: (id: string) => string;
}

function Row({ p, shelf }: { p: Product; shelf: Shelf }) {
  const qty = shelf.qtyOf(p.id);
  return (
    <li className={p.was ? `${x.row} ${x.offerRow}` : x.row}>
      <Art p={p} size={48} />
      <div className={x.rowMain}>
        <Link to={shelf.link(p.id)} go={() => shelf.open(p.id)} className={x.rowName}>
          {p.name}
        </Link>
        <p className={x.meta}>
          {p.unit}
          {p.note ? `، ${p.note}` : ''}
        </p>
        {p.left && <p className={x.low}>بقي {p.left}</p>}
      </div>
      <ShelfLabel p={p} />
      <div className={x.rowAction}>
        {p.soldOut ? (
          <button type="button" className={x.btn} disabled>
            نفد
          </button>
        ) : qty ? (
          <Stepper name={p.name} qty={qty} max={maxOf(p.id)} set={(n) => shelf.setQty(p.id, n)} />
        ) : (
          <button type="button" className={x.btn} onClick={() => shelf.add(p.id, 1)} aria-label={`أضف ${p.name}، ${p.unit} إلى السلة`}>
            أضف
          </button>
        )}
      </div>
    </li>
  );
}

interface FilterState {
  aisles: Aisle[];
  offer: boolean;
  hasSub: boolean;
}
const NO_FILTERS: FilterState = { aisles: [], offer: false, hasSub: false };

function Filters({ value, set }: { value: FilterState; set: (f: FilterState) => void }) {
  const check = (label: string, checked: boolean, count: number, change: () => void) => (
    <label key={label} className={x.check}>
      <input type="checkbox" checked={checked} onChange={change} />
      <span>{label}</span>
      <span className={`${x.checkCount} ${x.num}`}>{count}</span>
    </label>
  );
  return (
    <div>
      <fieldset className={x.filterGroup}>
        <legend>القسم</legend>
        {AISLES.map((a) =>
          check(a.label, value.aisles.includes(a.id), PRODUCTS.filter((p) => p.aisle === a.id).length, () =>
            set({ ...value, aisles: value.aisles.includes(a.id) ? value.aisles.filter((i) => i !== a.id) : [...value.aisles, a.id] }),
          ),
        )}
      </fieldset>
      <fieldset className={x.filterGroup}>
        <legend>تصفية أخرى</legend>
        {check('عليه عرض', value.offer, PRODUCTS.filter((p) => p.was).length, () => set({ ...value, offer: !value.offer }))}
        {check('له بديل', value.hasSub, PRODUCTS.filter((p) => p.sub).length, () => set({ ...value, hasSub: !value.hasSub }))}
      </fieldset>
    </div>
  );
}

function Nothing({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className={x.nothing}>
      <strong>{title}</strong>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}

/* ───────── address form ───────── */
function AddressForm({ initial, save }: { initial: Address; save: (a: Address) => void }) {
  const [form, setForm] = useState(initial);
  const [error, setError] = useState('');
  const field = (key: keyof Address, label: string) => {
    const tel = key === 'phone';
    return (
      <label className={x.field}>
        <span>{label}</span>
        <input
          className={x.input}
          value={form[key]}
          maxLength={60}
          type={tel ? 'tel' : 'text'}
          inputMode={tel ? 'numeric' : undefined}
          dir={tel ? 'ltr' : undefined}
          placeholder={tel ? '05XXXXXXXX' : undefined}
          onChange={(e) => {
            setForm({ ...form, [key]: e.target.value });
            setError('');
          }}
        />
      </label>
    );
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const clean: Address = { district: form.district.trim(), street: form.street.trim(), building: form.building.trim(), phone: norm(form.phone), note: form.note.trim() };
    if (!clean.district || !clean.street || !clean.building) return setError('أكمل الحي والشارع والمبنى');
    if (!/^05\d{8}$/.test(clean.phone)) return setError('اكتب رقم جوال من 10 أرقام يبدأ بـ 05');
    save(clean);
  };
  return (
    <form className={x.stack} onSubmit={submit} noValidate>
      {field('district', 'الحي')}
      {field('street', 'الشارع')}
      {field('building', 'المبنى / الشقة')}
      {field('phone', 'الجوال')}
      {field('note', 'ملاحظة للمندوب (اختياري)')}
      {error && (
        <p className={x.error} role="alert">
          {error}
        </p>
      )}
      <button type="submit" className={x.primary}>
        احفظ العنوان
      </button>
    </form>
  );
}

/* ───────── paste a list ───────── */
function PasteForm({ add }: { add: (items: Item[]) => void }) {
  const [text, setText] = useState('');
  const parsed = parseList(text);
  const found = parsed.flatMap((e) => (e.product && !e.product.soldOut ? [{ ...e, product: e.product }] : []));
  const rest = parsed.filter((e) => !e.product || e.product.soldOut);
  return (
    <div className={x.stack}>
      <label className={x.field}>
        <span>رسالة الأغراض، صنف في كل سطر</span>
        <textarea className={`${x.input} ${x.pasteArea}`} rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder={'2 حليب\nخبز\nكيلو طماطم'} />
      </label>
      {parsed.length > 0 && (
        <ul className={x.matches} aria-live="polite">
          {found.map((e, i) => (
            <li key={i}>
              <span>
                {e.product.name}{' '}
                <span className={x.num}>
                  {e.qty} × {e.product.unit}
                </span>
              </span>
              <span className={x.num}>{money(e.product.price * e.qty)}</span>
            </li>
          ))}
          {rest.map((e, i) => (
            <li key={`rest-${i}`} className={x.missed}>
              <span>{e.raw}</span>
              <span>{e.product ? 'نفد اليوم' : 'غير موجود'}</span>
            </li>
          ))}
        </ul>
      )}
      <button type="button" className={x.primary} disabled={!found.length} onClick={() => add(found.map((e) => ({ id: e.product.id, qty: e.qty })))}>
        أضف للسلة
      </button>
    </div>
  );
}

/* ───────── app ───────── */
type Sort = 'aisle' | 'price' | 'kilo';
const TITLES: Record<Page, string> = { shop: 'المتجر', product: 'المنتج', basket: 'السلة', track: 'تتبع الطلب', lists: 'قوائمي' };

export default function Baqala() {
  const { page, param, go, href } = useRoute<Page>('baqala', PAGES, 'shop');
  const [basket, setBasket] = usePersisted<Line[]>('baqala:basket:v2', () => [
    { id: 'milk', qty: 1, pref: 'ask' },
    { id: 'bread', qty: 2, pref: 'ask' },
  ]);
  const [order, setOrder] = usePersisted<Order | null>('baqala:order:v2', null);
  const [history, setHistory] = usePersisted<Past[]>('baqala:history:v2', seedPast);
  const [lists, setLists] = usePersisted<SavedList[]>('baqala:lists:v2', SEED_LISTS);

  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<FilterState>(NO_FILTERS);
  const [filtering, setFiltering] = useState(false);
  const [sort, setSort] = useState<Sort>('aisle');
  const [picked, setPicked] = useState<{ id: string; qty: number }>({ id: '', qty: 1 });
  const [checkout, setCheckout] = useState(false);
  const [phone, setPhone] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [address, setAddress] = usePersisted<Address | null>('baqala:address:v2', null);
  const [editAddress, setEditAddress] = useState(false);
  const [pasting, setPasting] = useState(false);
  const [undo, setUndo] = useState<{ text: string; restore: () => void } | null>(null);
  const [slot, setSlot] = useState('خلال 20 دقيقة');
  const [pay, setPay] = useState('بطاقة');
  const [listName, setListName] = useState('');
  const [listError, setListError] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [said, setSaid] = useState('');
  const [toast, notify] = useToast();
  const [pending, run] = usePending();
  useStartBlank(() => {
    const seeded = new Set(seedPast().map((p) => p.no));
    setBasket([]);
    setHistory((list) => list.filter((p) => !seeded.has(p.no)));
    setLists((list) => list.filter((l) => !SEED_LISTS.some((s) => s.id === l.id)));
    setUndo(null);
  });

  const product = page === 'product' ? byId.get(param) : undefined;
  useTitle(`${product ? product.name : TITLES[page]} · بقالة`);

  const subtotal = sumOf(basket);
  const fee = subtotal >= FREE_FROM ? 0 : FEE;
  const prog = order ? progressOf(order) : null;
  const active = !!prog && prog.step < 3;
  const running = active && !prog?.stalled;

  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), 6000);
    return () => clearTimeout(t);
  }, [undo]);

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setOrder((o) => (o ? { ...o, tick: o.tick + 1 } : o)), 1000);
    return () => clearInterval(t);
  }, [running, setOrder]);

  // a delivered order moves to the history once
  useEffect(() => {
    if (!order || order.archived || progressOf(order).step < 3) return;
    const { cancelled } = progressOf(order);
    const items = shipped(order);
    const line = order.lines[order.miss];
    const short = byId.get(line?.id ?? '');
    const refunded = order.decision === 'refund' && short && line ? `استُرجع ${money(short.price * line.qty)}: ${short.name}` : '';
    const past: Past = {
      no: order.no,
      date: todayIso(),
      items: cancelled ? priced(order.lines) : items,
      fee: items.length ? order.fee : 0,
      paid: cancelled ? 0 : orderTotal(order),
      pay: order.pay,
      addr: order.addr,
      status: cancelled ? 'ملغي، أعيد المبلغ' : refunded || 'مُسلَّم',
    };
    setHistory((h) => (h.some((p) => p.no === past.no && p.date === past.date) ? h : [past, ...h]));
    setOrder({ ...order, archived: true });
  }, [order, setHistory, setOrder]);

  const qtyOf = (id: string) => basket.find((l) => l.id === id)?.qty ?? 0;

  const setQty = (id: string, n: number) => {
    const qty = Math.min(maxOf(id), n);
    setBasket((b) => (qty <= 0 ? b.filter((l) => l.id !== id) : b.map((l) => (l.id === id ? { ...l, qty } : l))));
  };

  const addItems = (items: (Item & { pref?: Pref })[]) =>
    setBasket((b) => {
      const next = b.map((l) => ({ ...l }));
      for (const i of items) {
        if (byId.get(i.id)?.soldOut) continue;
        const found = next.find((l) => l.id === i.id);
        if (found) found.qty = Math.min(maxOf(i.id), found.qty + i.qty);
        else next.push({ id: i.id, qty: Math.min(maxOf(i.id), i.qty), pref: i.pref ?? 'ask' });
      }
      return next;
    });

  const add = (id: string, n: number) => {
    if (qtyOf(id) >= maxOf(id)) return notify(`الحد المتاح من هذا الصنف ${maxOf(id)}`, 'err');
    addItems([{ id, qty: n }]);
    const name = byId.get(id)?.name ?? '';
    setSaid(`أضيف ${name} إلى السلة، العدد ${Math.min(maxOf(id), qtyOf(id) + n)}`);
    notify(`أضيف ${name} إلى السلة`);
  };

  const shelf: Shelf = { qtyOf, setQty, add, open: (id) => go('product', id), link: (id) => href('product', id) };

  const reorder = (items: Item[], label: string) => {
    addItems(items);
    notify(`أضيفت أصناف ${label} إلى السلة`);
    go('basket');
  };

  const copy = (text: string) => {
    const failed = () => notify('تعذر النسخ', 'err');
    if (!navigator.clipboard) return failed();
    navigator.clipboard.writeText(text).then(() => notify('نُسخ'), failed);
  };

  const openCheckout = () => {
    if (address) setPhone(address.phone);
    setPhoneError('');
    setCheckout(true);
  };

  const placeOrder = (e: FormEvent) => {
    e.preventDefault();
    if (!address) return;
    if (!/^05\d{8}$/.test(norm(phone))) {
      setPhoneError('اكتب رقم جوال من 10 أرقام يبدأ بـ 05');
      return;
    }
    setPhoneError('');
    run(() => {
      const last = Math.max(240917, ...history.map((h) => orderNum(h.no)));
      setOrder(newOrder(basket, slot, pay, addrLine(address), last));
      setBasket([]);
      setCheckout(false);
      notify('استلمنا طلبك');
      go('track');
    }, 900);
  };

  const saveList = (e: FormEvent) => {
    e.preventDefault();
    const name = listName.trim();
    if (!basket.length) return setListError('السلة فارغة، أضف أصنافاً أولاً');
    if (!name) return setListError('اكتب اسماً للقائمة');
    if (lists.some((l) => l.name === name)) return setListError('لديك قائمة بهذا الاسم');
    setLists((ls) => [{ id: uid(), name, items: basket.map(({ id, qty }) => ({ id, qty })) }, ...ls]);
    setListName('');
    setListError('');
    notify('حفظت القائمة');
  };

  const decide = (decision: 'swap' | 'refund') => {
    setOrder((o) => (o ? { ...o, decision } : o));
    notify(decision === 'swap' ? 'وافقت على البديل' : 'سنسترجع ثمن الصنف');
  };

  const cancelOrder = () => {
    if (order) {
      addItems(order.lines);
      setOrder(null);
      notify('ألغي الطلب وعادت أصنافه إلى السلة');
      go('basket');
    }
    setConfirm(false);
  };

  const emptyBasket = () => {
    const before = basket;
    setBasket([]);
    setUndo({ text: 'أفرغت السلة', restore: () => setBasket(before) });
  };

  const removeList = (list: SavedList) => {
    const before = lists;
    setLists((ls) => ls.filter((l) => l.id !== list.id));
    setUndo({ text: `حذفت قائمة ${list.name}`, restore: () => setLists(before) });
  };

  /* ───── pages ───── */
  const q = norm(query);
  const results = PRODUCTS.filter(
    (p) =>
      (!filters.aisles.length || filters.aisles.includes(p.aisle)) &&
      (!filters.offer || !!p.was) &&
      (!filters.hasSub || !!p.sub) &&
      (!q || norm(p.name).includes(q)),
  );
  // unit price only compares across weights and volumes, so per-piece goods go last
  const kilo = (p: Product) => (p.perUnit === 'للكيلو' || p.perUnit === 'للتر' ? p.price / p.per : Infinity);
  if (sort === 'price') results.sort((a, b) => a.price - b.price);
  if (sort === 'kilo') results.sort((a, b) => kilo(a) - kilo(b));
  const filterCount = filters.aisles.length + Number(filters.offer) + Number(filters.hasSub);

  const missLine = order?.lines[order.miss];
  const missing = missLine ? byId.get(missLine.id) : undefined;
  const substitute = missing?.sub ? byId.get(missing.sub) : undefined;
  const shortText = missing ? `${missing.name} ${missing.id === 'tomato' ? 'نفدت' : 'نفد'}. ${substitute ? 'بديل أو استرجاع؟' : 'نسترجع ثمنه؟'}` : '';

  const waiting = prog?.stalled && page !== 'track' && (
    <Link to={href('track')} go={() => go('track')} className={x.waiting}>
      <Icon name="alert" size={18} />
      <span>{shortText}</span>
      <u>افتح الطلب</u>
    </Link>
  );

  const shopPage = (
    <div className={x.shop}>
      <aside className={x.sidebar} aria-label="تصفية الأصناف">
        <Filters value={filters} set={setFilters} />
      </aside>
      <section aria-labelledby="bq-shop">
        <h1 id="bq-shop" className={x.srOnly}>
          المتجر
        </h1>
        <div className={x.toolbar}>
          <p aria-live="polite">{results.length ? arCount(results.length, 'صنف واحد', 'صنفان', 'أصناف', 'صنفاً') : 'لا أصناف'}</p>
          <button type="button" className={`${x.btn} ${x.filterBtn}`} onClick={() => setFiltering(true)}>
            تصفية{filterCount ? ` (${filterCount})` : ''}
          </button>
          <label className={x.sort}>
            <span>الترتيب</span>
            <select className={x.input} value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
              <option value="aisle">القسم</option>
              <option value="price">السعر</option>
              <option value="kilo">سعر الكيلو</option>
            </select>
          </label>
        </div>
        {results.length === 0 ? (
          <Nothing
            title="لا يوجد صنف يطابق بحثك"
            hint="جرّب كلمة أقصر أو أزل بعض التصفية."
            action={
              <button
                type="button"
                className={x.btn}
                onClick={() => {
                  setQuery('');
                  setFilters(NO_FILTERS);
                }}
              >
                امسح البحث
              </button>
            }
          />
        ) : (
          <ul className={x.rows}>
            {results.map((p) => (
              <Row key={p.id} p={p} shelf={shelf} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );

  const wanted = picked.id === param ? picked.qty : 1;
  const sub = byId.get(product?.sub ?? '');
  const productPage = product ? (
    <>
      <nav className={x.crumbs} aria-label="مسار الصفحة">
        <Link to={href('shop')} go={() => go('shop')}>
          المتجر
        </Link>
        <span aria-hidden="true">/</span>
        <Link
          to={href('shop')}
          go={() => {
            setQuery('');
            setFilters({ ...NO_FILTERS, aisles: [product.aisle] });
            go('shop');
          }}
        >
          {AISLES.find((a) => a.id === product.aisle)?.label}
        </Link>
      </nav>
      <div className={x.product}>
        <div className={x.productArt}>
          <Art p={product} size={120} />
        </div>
        <div className={x.productInfo}>
          <h1>{product.name}</h1>
          {product.note && <p className={x.meta}>{product.note}</p>}
          <table className={x.spec}>
            <tbody>
              <tr>
                <th scope="row">الحجم</th>
                <td>{product.unit}</td>
              </tr>
              <tr>
                <th scope="row">القسم</th>
                <td>{AISLES.find((a) => a.id === product.aisle)?.label}</td>
              </tr>
              <tr>
                <th scope="row">البديل</th>
                <td>{sub ? `${sub.name}، ${sub.unit}، بسعر ${money(subPrice(product, sub))}` : 'لا يوجد'}</td>
              </tr>
              <tr>
                <th scope="row">سعر الوحدة</th>
                <td>
                  <span className={x.num}>{money(product.price / product.per)}</span> {product.perUnit}
                </td>
              </tr>
            </tbody>
          </table>
          <div className={x.buy}>
            <ShelfLabel p={product} large />
            {product.soldOut ? (
              <button type="button" className={x.btn} disabled>
                نفد اليوم
              </button>
            ) : (
              <>
                <Stepper name={product.name} qty={wanted} min={1} max={maxOf(product.id)} set={(n) => setPicked({ id: product.id, qty: n })} />
                <button
                  type="button"
                  className={x.primary}
                  onClick={() => {
                    add(product.id, wanted);
                    setPicked({ id: product.id, qty: 1 });
                  }}
                >
                  أضف للسلة {money(product.price * wanted)}
                </button>
              </>
            )}
          </div>
          {product.left && <p className={x.low}>بقي {product.left}</p>}
          {qtyOf(product.id) > 0 && (
            <p className={x.meta}>
              في سلتك الآن <span className={x.num}>{qtyOf(product.id)}</span>
            </p>
          )}
        </div>
      </div>
      <h2 className={x.sectionTitle}>من القسم نفسه</h2>
      <ul className={x.rows}>
        {PRODUCTS.filter((p) => p.aisle === product.aisle && p.id !== product.id)
          .slice(0, 4)
          .map((p) => (
            <Row key={p.id} p={p} shelf={shelf} />
          ))}
      </ul>
    </>
  ) : (
    <Nothing
      title="لم نعثر على هذا الصنف"
      action={
        <Link to={href('shop')} go={() => go('shop')} className={x.primary}>
          العودة إلى المتجر
        </Link>
      }
    />
  );

  const canOrder = subtotal >= MIN_ORDER && !active;
  const here = address ? addrLine(address) : '';
  const copyBasket = () => copy(shareText(`طلب من بقالة، ${gDate(todayIso())}`, priced(basket), fee, round(subtotal + fee), here));
  const deliveryLine =
    subtotal < MIN_ORDER
      ? `أضف ${money(MIN_ORDER - subtotal)} لبلوغ الحد الأدنى للطلب.`
      : subtotal < FREE_FROM
        ? `بقي ${money(FREE_FROM - subtotal)} للتوصيل المجاني.`
        : 'التوصيل مجاني على هذا الطلب.';
  const basketPage = (
    <>
      <header className={x.head}>
        <h1>السلة</h1>
        {basket.length > 0 && (
          <button type="button" className={x.linkBtn} onClick={emptyBasket}>
            أفرغ السلة
          </button>
        )}
      </header>
      {basket.length === 0 ? (
        <Nothing
          title="سلتك فارغة"
          hint="أضف من المتجر أو أعد طلباً سابقاً."
          action={
            <div className={x.actions}>
              <Link to={href('shop')} go={() => go('shop')} className={x.primary}>
                تصفح المتجر
              </Link>
              <Link to={href('lists')} go={() => go('lists')} className={x.btn}>
                قوائمي
              </Link>
            </div>
          }
        />
      ) : (
        <>
          <p className={x.note}>{deliveryLine}</p>
          <div className={x.tableWrap}>
            <table className={`${x.table} ${x.basket}`}>
              <thead>
                <tr>
                  <th scope="col">الصنف</th>
                  <th scope="col">الكمية</th>
                  <th scope="col">إن لم يتوفر</th>
                  <th scope="col" className={x.amount}>
                    المبلغ
                  </th>
                </tr>
              </thead>
              <tbody>
                {basket.map((l) => {
                  const p = byId.get(l.id);
                  if (!p) return null;
                  return (
                    <tr key={l.id}>
                      <td className={x.cellName}>
                        <Link to={href('product', p.id)} go={() => go('product', p.id)} className={x.rowName}>
                          {p.name}
                        </Link>
                        <span className={x.meta}>{p.unit}</span>
                      </td>
                      <td className={x.cellQty}>
                        <Stepper name={p.name} qty={l.qty} max={maxOf(p.id)} set={(n) => setQty(p.id, n)} />
                      </td>
                      <td className={x.cellPref}>
                        <select
                          className={x.input}
                          aria-label={`إن لم يتوفر ${p.name}`}
                          value={l.pref}
                          onChange={(e) => setBasket((b) => b.map((i) => (i.id === l.id ? { ...i, pref: e.target.value as Pref } : i)))}
                        >
                          {PREFS.filter((o) => o.id !== 'swap' || p.sub).map((o) => (
                            <option key={o.id} value={o.id}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className={`${x.amount} ${x.cellAmount}`}>
                        <span className={x.num}>{money(p.price * l.qty)}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row" colSpan={3}>
                    الأصناف
                  </th>
                  <td className={x.amount}>
                    <span className={x.num}>{money(subtotal)}</span>
                  </td>
                </tr>
                <tr>
                  <th scope="row" colSpan={3}>
                    التوصيل
                  </th>
                  <td className={x.amount}>{fee ? <span className={x.num}>{money(fee)}</span> : 'مجاني'}</td>
                </tr>
                <tr className={x.grand}>
                  <th scope="row" colSpan={3}>
                    الإجمالي
                  </th>
                  <td className={x.amount}>
                    <span className={x.num}>{money(subtotal + fee)}</span>
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
          <p className={x.meta}>الأسعار شاملة ضريبة القيمة المضافة 15%، ومقدارها {money(((subtotal + fee) * 15) / 115)}</p>
          {active && (
            <p className={x.note}>
              لديك طلب في الطريق.{' '}
              <Link to={href('track')} go={() => go('track')}>
                تابعه
              </Link>{' '}
              ثم أرسل طلباً جديداً.
            </p>
          )}
          <div className={x.actions}>
            <button type="button" className={x.primary} disabled={!canOrder} onClick={openCheckout}>
              {subtotal < MIN_ORDER ? `الحد الأدنى ${money(MIN_ORDER)}` : 'أكّد الطلب'}
            </button>
            <button type="button" className={x.linkBtn} onClick={copyBasket}>
              انسخ للواتساب
            </button>
          </div>
        </>
      )}
    </>
  );

  const clockAt = (seconds: number) => {
    const d = new Date((order?.placedAt ?? 0) + seconds * 1000);
    return timeLabel(d.getHours() * 60 + d.getMinutes());
  };
  const log: { at: number; text: string }[] = [];
  if (order && prog) {
    const pickEnd = RECEIVE + order.lines.length * PER_ITEM;
    log.push({ at: 0, text: 'استلمنا الطلب' });
    if (prog.cancelled) log.push({ at: RECEIVE, text: 'ملغي، أعيد المبلغ' });
    else {
      if (prog.step > 0) log.push({ at: RECEIVE, text: 'المجهّز يجمع أصنافك' });
      if (prog.step > 1) log.push({ at: pickEnd, text: 'المندوب في الطريق' });
      if (prog.step > 2) log.push({ at: pickEnd + DRIVE, text: 'وصل الطلب' });
    }
  }
  const trackPage = (
    <>
      <header className={x.head}>
        <h1>تتبع الطلب</h1>
        {order && <span className={`${x.meta} ${x.num}`}>{order.no}</span>}
      </header>
      {!order || !prog ? (
        <Nothing
          title="لا يوجد طلب قيد التوصيل"
          hint="أرسل طلباً من السلة لتتابع تجهيزه هنا."
          action={
            <Link to={href('basket')} go={() => go('basket')} className={x.primary}>
              إلى السلة
            </Link>
          }
        />
      ) : (
        <>
          <p className={x.statusLine} role="status">
            <span>{prog.cancelled ? 'الطلب' : prog.step === 3 ? 'تم التسليم' : prog.stalled ? 'ننتظر قرارك، الموعد' : 'يصل'}</span>{' '}
            <strong className={x.eta}>{prog.cancelled ? 'ملغي، أعيد المبلغ' : prog.step === 3 ? clockAt(RECEIVE + order.lines.length * PER_ITEM + DRIVE) : arrival(order.slot, order.placedAt)}</strong>
          </p>
          <div className={x.tableWrap}>
            <table className={x.table}>
              <thead>
                <tr>
                  <th scope="col">الصنف</th>
                  <th scope="col">الكمية</th>
                  <th scope="col">الحالة</th>
                </tr>
              </thead>
              <tbody>
                {order.lines.map((l, i) => {
                  const p = byId.get(l.id);
                  if (!p) return null;
                  const resolved = i === order.miss && order.decision !== 'pending';
                  const gathered = i < prog.picked || prog.step > 1;
                  const status =
                    i === order.miss && prog.stalled
                      ? 'نفد'
                      : resolved && gathered
                        ? order.decision === 'swap'
                          ? `استبدل بـ ${byId.get(p.sub ?? '')?.name}`
                          : 'أعيد المبلغ'
                        : gathered
                          ? 'في الكيس'
                          : 'بانتظار الجمع';
                  return (
                    <Fragment key={l.id}>
                      <tr>
                        <td>
                          {p.name} <span className={x.meta}>{p.unit}</span>
                        </td>
                        <td>
                          <span className={x.num}>{l.qty}</span>
                        </td>
                        <td className={status === 'نفد' ? x.bad : status === 'في الكيس' ? x.good : undefined}>{status}</td>
                      </tr>
                      {prog.stalled && i === order.miss && missing && missLine && (
                        <tr className={x.ask}>
                          <td colSpan={3}>
                            <div role="alert">
                              <p>
                                <strong>{shortText}</strong>{' '}
                                {substitute
                                  ? `البديل ${substitute.name}، ${substitute.unit}، بمبلغ ${money(subPrice(missing, substitute) * missLine.qty)} بدل ${money(missing.price * missLine.qty)}.`
                                  : `لا بديل له. نسترجع ${money(missing.price * missLine.qty)}${order.lines.length > 1 ? ' ونكمل بقية الطلب.' : ' ويلغى الطلب.'}`}
                              </p>
                              <div className={x.askBtns}>
                                {substitute && (
                                  <button type="button" className={x.primary} onClick={() => decide('swap')}>
                                    أوافق على البديل
                                  </button>
                                )}
                                <button type="button" className={substitute ? x.btn : x.primary} onClick={() => decide('refund')}>
                                  استرجع المبلغ
                                </button>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          <h2 className={x.sectionTitle}>سجل الطلب</h2>
          <ol className={x.log}>
            {log.map((e) => (
              <li key={e.text}>
                <time>{clockAt(e.at)}</time>
                <span>{e.text}</span>
              </li>
            ))}
          </ol>
          <dl className={x.details}>
            <dt>العنوان</dt>
            <dd>{order.addr}</dd>
            <dt>الدفع</dt>
            <dd>{order.pay}</dd>
            <dt>الإجمالي</dt>
            <dd className={x.num}>{money(orderTotal(order))}</dd>
          </dl>
          <div className={x.actions}>
            {prog.step < 2 && (
              <button type="button" className={x.danger} onClick={() => setConfirm(true)}>
                ألغِ الطلب
              </button>
            )}
            {prog.step === 3 && (
              <Link to={href('lists')} go={() => go('lists')} className={x.btn}>
                عرض طلباتي السابقة
              </Link>
            )}
          </div>
        </>
      )}
    </>
  );

  const listsPage = (
    <>
      <header className={x.head}>
        <h1>قوائمي</h1>
        <button type="button" className={`${x.btn} ${x.pasteBtn}`} onClick={() => setPasting(true)}>
          الصق قائمة
        </button>
      </header>
      <form className={x.saveList} onSubmit={saveList} noValidate>
        <label className={x.field}>
          <span>احفظ سلتك الحالية كقائمة</span>
          <input
            className={x.input}
            value={listName}
            maxLength={30}
            onChange={(e) => {
              setListName(e.target.value);
              setListError('');
            }}
            placeholder="مثال: أغراض المدرسة"
            aria-invalid={!!listError}
            aria-describedby={listError ? 'bq-list-err' : undefined}
          />
        </label>
        <button type="submit" className={x.btn}>
          احفظ
        </button>
        {listError && (
          <p id="bq-list-err" className={x.error} role="alert">
            {listError}
          </p>
        )}
      </form>

      <h2 className={x.sectionTitle}>القوائم المحفوظة</h2>
      {lists.length === 0 ? (
        <Nothing title="لا توجد قوائم بعد" hint="احفظ سلتك لتطلبها لاحقاً." />
      ) : (
        <div className={x.tableWrap}>
          <table className={`${x.table} ${x.records}`}>
            <thead>
              <tr>
                <th scope="col">القائمة</th>
                <th scope="col">الأصناف</th>
                <th scope="col" className={x.amount}>
                  المبلغ
                </th>
                <th scope="col">
                  <span className={x.srOnly}>إجراءات</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {lists.map((l) => (
                <tr key={l.id}>
                  <th scope="row">{l.name}</th>
                  <td className={x.wide}>{namesOf(l.items)}</td>
                  <td className={x.amount}>
                    <span className={x.num}>{money(sumOf(l.items))}</span>
                  </td>
                  <td className={x.wide}>
                    <div className={x.actions}>
                      <button type="button" className={x.btn} onClick={() => reorder(l.items, l.name)}>
                        أضف للسلة
                      </button>
                      <button type="button" className={x.linkBtn} onClick={() => copy(shareText(`قائمة ${l.name}`, priced(l.items), null, sumOf(l.items), here))}>
                        انسخ للواتساب
                      </button>
                      <button type="button" className={x.iconBtn} onClick={() => removeList(l)} aria-label={`احذف قائمة ${l.name}`}>
                        <Icon name="trash" size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2 className={x.sectionTitle}>طلبات سابقة</h2>
      {history.length === 0 ? (
        <Nothing title="لا توجد طلبات سابقة" />
      ) : (
        <div className={x.tableWrap}>
          <table className={`${x.table} ${x.records}`}>
            <thead>
              <tr>
                <th scope="col">التاريخ</th>
                <th scope="col">الرقم</th>
                <th scope="col">الأصناف</th>
                <th scope="col" className={x.amount}>
                  الإجمالي
                </th>
                <th scope="col">
                  <span className={x.srOnly}>إجراءات</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {history.map((h) => (
                <tr key={`${h.no}-${h.date}`}>
                  <th scope="row">{gDate(h.date, { weekday: 'short', day: 'numeric', month: 'long' })}</th>
                  <td>
                    <span className={`${x.meta} ${x.num}`}>{h.no}</span>
                  </td>
                  <td className={x.wide}>
                    {namesOf(h.items)}
                    <span className={x.status}>
                      {h.status}، {h.pay}
                    </span>
                  </td>
                  <td className={x.amount}>
                    <span className={x.num}>{money(h.paid)}</span>
                  </td>
                  <td className={x.wide}>
                    <div className={x.actions}>
                      {h.items.length > 0 && (
                        <button type="button" className={x.btn} onClick={() => reorder(h.items, 'الطلب السابق')}>
                          أعد الطلب
                        </button>
                      )}
                      <button type="button" className={x.linkBtn} onClick={() => copy(shareText(`طلب ${h.no}، ${gDate(h.date)}، ${h.status}`, h.items, h.fee, h.paid, h.addr))}>
                        انسخ للواتساب
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );

  const view = { shop: shopPage, product: productPage, basket: basketPage, track: trackPage, lists: listsPage }[page];
  const navLink = (id: Page, label: ReactNode) => (
    <Link to={href(id)} go={() => go(id)} current={page === id || (id === 'shop' && page === 'product')} className={x.navLink}>
      {label}
    </Link>
  );

  return (
    <div className={x.theme} data-demo-scroll>
      <header className={x.bar}>
        <div className={x.barInner}>
          <p className={x.wordmark}>بقالة</p>
          <label className={x.search}>
            <Icon name="search" size={18} />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (page !== 'shop') go('shop');
              }}
              placeholder="ابحث عن طماطم، حليب، خبز"
              aria-label="ابحث في الأصناف"
              enterKeyHint="search"
            />
          </label>
          <nav className={x.nav} aria-label="أقسام المتجر">
            {navLink('shop', 'المتجر')}
            {navLink('lists', 'قوائمي')}
            {navLink('track', prog?.stalled ? 'الطلب (بانتظارك)' : 'الطلب')}
            {navLink(
              'basket',
              <>
                السلة <span className={x.num}>{countOf(basket)}</span>
                {basket.length > 0 && <span className={x.num}>{money(subtotal)}</span>}
              </>,
            )}
          </nav>
        </div>
      </header>
      <div className={x.subBar}>
        <button type="button" className={x.address} onClick={() => setEditAddress(true)}>
          <Icon name="pin" size={14} />
          <span>{address ? `التوصيل إلى ${addrLine(address)}` : 'أضف عنوان التوصيل'}</span>
        </button>
      </div>
      <main className={x.main}>
        {waiting}
        {view}
      </main>
      <footer className={x.footer}>
        التوصيل من 7 ص إلى 1 ص. الحد الأدنى {money(MIN_ORDER)}، ومجاني للطلبات من {money(FREE_FROM)}.
      </footer>
      <p className={x.srOnly} aria-live="polite">
        {said}
      </p>
      {filtering && (
        <Sheet title="تصفية" onClose={() => setFiltering(false)}>
          <Filters value={filters} set={setFilters} />
          <button type="button" className={x.primary} onClick={() => setFiltering(false)}>
            {results.length ? `اعرض ${arCount(results.length, 'صنفاً واحداً', 'صنفين', 'أصناف', 'صنفاً')}` : 'لا أصناف مطابقة'}
          </button>
        </Sheet>
      )}
          {checkout && !editAddress && (
            <Sheet title="تأكيد الطلب" onClose={() => setCheckout(false)}>
              <form className={x.stack} onSubmit={placeOrder} noValidate>
                <button type="button" className={x.linkBtn} onClick={() => setEditAddress(true)}>
                  {address ? `العنوان: ${addrLine(address)}` : 'أضف عنوانك'}
                </button>
                {!address && <p className={x.error}>العنوان مطلوب لتأكيد الطلب</p>}
                <label className={x.field}>
                  <span>رقم الجوال للمندوب</span>
                  <input
                    className={x.input}
                    type="tel"
                    inputMode="numeric"
                    autoComplete="off"
                    dir="ltr"
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value);
                      setPhoneError('');
                    }}
                    placeholder="05XXXXXXXX"
                    aria-invalid={!!phoneError}
                    aria-describedby={phoneError ? 'bq-phone-err' : undefined}
                  />
                </label>
                {phoneError && (
                  <p id="bq-phone-err" className={x.error} role="alert">
                    {phoneError}
                  </p>
                )}
                <label className={x.field}>
                  <span>موعد التوصيل</span>
                  <select className={x.input} value={slot} onChange={(e) => setSlot(e.target.value)}>
                    <option>خلال 20 دقيقة</option>
                    <option>بعد ساعتين</option>
                    <option>هذا المساء</option>
                  </select>
                </label>
                <label className={x.field}>
                  <span>طريقة الدفع</span>
                  <select className={x.input} value={pay} onChange={(e) => setPay(e.target.value)}>
                    <option>بطاقة</option>
                    <option>نقداً عند الاستلام</option>
                  </select>
                </label>
                <button type="submit" className={x.primary} disabled={pending || !address}>
                  {pending ? 'نرسل الطلب' : `أكّد الطلب، ${money(subtotal + fee)}`}
                </button>
              </form>
            </Sheet>
          )}
          {editAddress && (
            <Sheet title="العنوان" onClose={() => setEditAddress(false)}>
              <AddressForm
                initial={address ?? { district: '', street: '', building: '', phone: '', note: '' }}
                save={(a) => {
                  setAddress(a);
                  setPhone(a.phone);
                  setEditAddress(false);
                  notify('حفظنا العنوان');
                }}
              />
            </Sheet>
          )}
          {pasting && (
            <Sheet title="الصق قائمة" onClose={() => setPasting(false)}>
              <PasteForm
                add={(items) => {
                  addItems(items);
                  setPasting(false);
                  notify('أضيفت الأصناف إلى السلة');
                  go('basket');
                }}
              />
            </Sheet>
          )}
          {confirm && (
            <Sheet title="إلغاء الطلب؟" onClose={() => setConfirm(false)}>
              <p className={x.dialogText}>يتوقف التجهيز وتعود الأصناف إلى سلتك.</p>
              <div className={x.actions}>
                <button type="button" className={x.btn} onClick={() => setConfirm(false)}>
                  تراجع
                </button>
                <button type="button" className={x.danger} onClick={cancelOrder}>
                  ألغِ الطلب
                </button>
              </div>
            </Sheet>
          )}
          {undo && (
            <div className={x.undo} role="status">
              <span>{undo.text}</span>
              <button
                type="button"
                onClick={() => {
                  undo.restore();
                  setUndo(null);
                }}
              >
                تراجع
              </button>
            </div>
          )}
          <Toast toast={toast} />
    </div>
  );
}
