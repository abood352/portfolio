import '@fontsource/baloo-bhaijaan-2/400.css';
import '@fontsource/baloo-bhaijaan-2/600.css';
import '@fontsource/baloo-bhaijaan-2/700.css';
import '@fontsource/baloo-bhaijaan-2/800.css';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import x from './baqala.module.css';
import { Empty, PhoneStage, Sheet, TabBar, gDate, sar, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';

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
  note: string;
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
  { id: 'banana', name: 'موز', unit: '1 كجم', price: 7.5, aisle: 'fruit', shape: 'long', color: '#ffd23f', sub: 'orange', note: 'متوسط النضج، يكفي لثلاثة أيام على رف المطبخ.' },
  { id: 'apple', name: 'تفاح أحمر', unit: '1 كجم', price: 11, was: 14, aisle: 'fruit', shape: 'round', color: '#e4533f', sub: 'banana', note: 'حبات مقرمشة متوسطة الحجم، مغسولة ومفروزة.' },
  { id: 'orange', name: 'برتقال عصير', unit: '1 كجم', price: 9, aisle: 'fruit', shape: 'round', color: '#ff9d2e', sub: 'banana', note: 'قشرته رقيقة وعصيره وفير.' },
  { id: 'lemon', name: 'ليمون', unit: '500 جم', price: 8, aisle: 'fruit', shape: 'round', color: '#ffe066', sub: 'banana', note: 'حبات صغيرة حامضة للسلطات والمشروبات.' },
  { id: 'tomato', name: 'طماطم', unit: '1 كجم', price: 6.5, aisle: 'veg', shape: 'round', color: '#f0624a', sub: 'cucumber', note: 'من مزارع محلية، نختار لك المتماسك منها.' },
  { id: 'cucumber', name: 'خيار', unit: '1 كجم', price: 5.5, aisle: 'veg', shape: 'long', color: '#4fae5c', sub: 'carrot', note: 'خيار بلدي صغير مقرمش.' },
  { id: 'carrot', name: 'جزر', unit: '1 كجم', price: 4.5, aisle: 'veg', shape: 'long', color: '#ff8a3d', sub: 'potato', note: 'حلو المذاق، مناسب للطبخ والعصير.' },
  { id: 'potato', name: 'بطاطس', unit: '1 كجم', price: 4, aisle: 'veg', shape: 'round', color: '#d9ab6b', note: 'للقلي والمرق.' },
  { id: 'mint', name: 'نعناع', unit: 'حزمة', price: 2, aisle: 'veg', shape: 'leaf', color: '#3f9b4b', note: 'حزمة طازجة قطفت صباح اليوم.' },
  { id: 'lettuce', name: 'خس', unit: 'حبة', price: 5, aisle: 'veg', shape: 'leaf', color: '#9ccc4f', sub: 'mint', note: 'أوراق عريضة هشة للسلطة.' },
  { id: 'milk', name: 'حليب طازج', unit: '2 لتر', price: 7, aisle: 'dairy', shape: 'bottle', color: '#dcefff', sub: 'laban', note: 'كامل الدسم، يحفظ مبرداً.' },
  { id: 'laban', name: 'لبن', unit: '1 لتر', price: 7, aisle: 'dairy', shape: 'bottle', color: '#c9e8c4', sub: 'milk', note: 'لبن مخمر بارد.' },
  { id: 'eggs', name: 'بيض', unit: '30 حبة', price: 19, was: 22, aisle: 'dairy', shape: 'eggs', color: '#f3cfa0', sub: 'eggs-12', note: 'طبق كامل، حجم متوسط.' },
  { id: 'eggs-12', name: 'بيض', unit: '12 حبة', price: 10, aisle: 'dairy', shape: 'eggs', color: '#f7e1c2', note: 'علبة صغيرة لأسبوع خفيف.' },
  { id: 'labneh', name: 'لبنة', unit: '500 جم', price: 9, aisle: 'dairy', shape: 'jar', color: '#f4f1e4', sub: 'laban', note: 'قوام كثيف للفطور.' },
  { id: 'bread', name: 'خبز عربي', unit: '6 أرغفة', price: 4, aisle: 'bakery', shape: 'loaf', color: '#e6b466', sub: 'samoli', note: 'يخبز فجر كل يوم.' },
  { id: 'samoli', name: 'صامولي', unit: '6 حبات', price: 4, aisle: 'bakery', shape: 'loaf', color: '#d99a4e', sub: 'bread', note: 'طري من الداخل لسندويتشات المدرسة.' },
  { id: 'rice', name: 'أرز بسمتي', unit: '5 كجم', price: 42, was: 48, aisle: 'pantry', shape: 'box', color: '#b88ad6', note: 'حبة طويلة للكبسة.' },
  { id: 'oil', name: 'زيت زيتون', unit: '750 مل', price: 34, aisle: 'pantry', shape: 'bottle', color: '#b7b83a', note: 'عصرة أولى على البارد.' },
  { id: 'honey', name: 'عسل سدر', unit: '500 جم', price: 38, aisle: 'pantry', shape: 'jar', color: '#f2a922', note: 'عسل داكن بنكهة قوية.' },
  { id: 'juice', name: 'عصير برتقال', unit: '1.4 لتر', price: 11, was: 13, aisle: 'drinks', shape: 'bottle', color: '#ffb23e', sub: 'orange', note: 'بلا سكر مضاف.' },
  { id: 'water', name: 'مياه شرب', unit: '12 × 1.5 لتر', price: 12, aisle: 'drinks', shape: 'bottle', color: '#a9d8f5', note: 'كرتون كامل يصل حتى باب شقتك.' },
];

const byId = new Map(PRODUCTS.map((p) => [p.id, p]));

/* ───────── orders ───────── */
type Pref = 'ask' | 'swap' | 'refund';
type Decision = 'pending' | 'swap' | 'refund';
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
  miss: number;
  decision: Decision;
  tick: number;
  paused: boolean;
  archived: boolean;
  fee: number;
  slot: string;
  pay: string;
}
interface Past {
  no: string;
  date: string;
  items: Item[];
  fee: number;
}
interface SavedList {
  id: string;
  name: string;
  items: Item[];
}

const PREFS: { id: Pref; label: string }[] = [
  { id: 'ask', label: 'اسألني' },
  { id: 'swap', label: 'بديل مشابه' },
  { id: 'refund', label: 'أرجع المبلغ' },
];

const money = (n: number) => sar(n, Number.isInteger(n) ? 0 : 2);
const sumOf = (items: Item[]) => items.reduce((a, i) => a + (byId.get(i.id)?.price ?? 0) * i.qty, 0);
const countOf = (items: Item[]) => items.reduce((a, i) => a + i.qty, 0);
const namesOf = (items: Item[]) => items.map((i) => byId.get(i.id)?.name).join('، ');

const subPrice = (original: Product, substitute: Product) => Math.min(original.price, substitute.price);

function seedPast(): Past[] {
  return [
    { no: 'BQ-2041', date: addDays(todayIso(), -5), fee: 9, items: [{ id: 'milk', qty: 2 }, { id: 'bread', qty: 2 }, { id: 'eggs', qty: 1 }, { id: 'tomato', qty: 2 }] },
    { no: 'BQ-1987', date: addDays(todayIso(), -13), fee: 0, items: [{ id: 'rice', qty: 1 }, { id: 'oil', qty: 1 }, { id: 'potato', qty: 3 }, { id: 'water', qty: 2 }] },
  ];
}

const SEED_LISTS: SavedList[] = [
  { id: 'breakfast', name: 'فطور الجمعة', items: [{ id: 'eggs-12', qty: 1 }, { id: 'labneh', qty: 1 }, { id: 'bread', qty: 2 }, { id: 'cucumber', qty: 1 }, { id: 'mint', qty: 2 }] },
  { id: 'lunch', name: 'غداء العائلة', items: [{ id: 'rice', qty: 1 }, { id: 'tomato', qty: 2 }, { id: 'carrot', qty: 1 }, { id: 'laban', qty: 2 }] },
];

/** where the simulated order stands, derived from its clock */
function progressOf(o: Order) {
  const n = o.lines.length;
  const pickEnd = RECEIVE + n * PER_ITEM;
  const total = pickEnd + DRIVE;
  const picked = Math.min(n, Math.max(0, Math.floor((o.tick - RECEIVE) / PER_ITEM)));
  const stalled = o.decision === 'pending' && o.tick >= RECEIVE + o.miss * PER_ITEM;
  const step = o.tick >= total ? 3 : o.tick >= pickEnd ? 2 : o.tick >= RECEIVE ? 1 : 0;
  return { picked, stalled, step, left: Math.max(0, total - o.tick) };
}

/** what actually ships after the picker's missing item is resolved */
function shipped(o: Order): Item[] {
  return o.lines.flatMap((l, i) => {
    if (i !== o.miss || o.decision === 'pending') return [{ id: l.id, qty: l.qty }];
    const sub = byId.get(l.id)?.sub;
    return o.decision === 'swap' && sub ? [{ id: sub, qty: l.qty }] : [];
  });
}

/** shipped items plus delivery, with an approved substitute never costing more than the original */
function orderTotal(o: Order) {
  const items = shipped(o);
  const line = o.lines[o.miss];
  const original = byId.get(line?.id ?? '');
  const sub = byId.get(original?.sub ?? '');
  const discount = o.decision === 'swap' && original && sub ? (sub.price - subPrice(original, sub)) * line.qty : 0;
  return sumOf(items) - discount + (items.length ? o.fee : 0);
}

function newOrder(lines: Line[], slot: string, pay: string): Order {
  const hasSub = (l: Line) => !!byId.get(l.id)?.sub;
  let miss = lines.findIndex((l) => l.pref === 'ask' && hasSub(l));
  if (miss < 0) miss = lines.findIndex(hasSub);
  if (miss < 0) miss = 0;
  const { pref } = lines[miss];
  const decision: Decision = pref === 'refund' ? 'refund' : pref === 'swap' && hasSub(lines[miss]) ? 'swap' : 'pending';
  return {
    no: `BQ-${2100 + Math.floor((Date.now() / 1000) % 800)}`,
    lines,
    miss,
    decision,
    tick: 0,
    paused: false,
    archived: false,
    fee: sumOf(lines) >= FREE_FROM ? 0 : FEE,
    slot,
    pay,
  };
}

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
      <g fill="none" stroke="#1c4228" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d={sh.body} />
        <path d={sh.detail} />
      </g>
    </svg>
  );
}

/* ───────── fly-to-basket ───────── */
interface Flight {
  key: string;
  id: string;
  from: DOMRect;
  to: DOMRect;
}

function Flyer({ flight, done }: { flight: Flight; done: (key: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const finish = useRef(done);
  useEffect(() => {
    finish.current = done;
  }, [done]);
  useEffect(() => {
    const el = ref.current;
    const layer = el?.parentElement?.getBoundingClientRect();
    if (!el || !layer) return;
    const { from, to } = flight;
    const x0 = from.left + from.width / 2 - 28 - layer.left;
    const y0 = from.top + from.height / 2 - 28 - layer.top;
    const x1 = to.left + to.width / 2 - 28 - layer.left;
    const y1 = to.top + to.height / 2 - 28 - layer.top;
    const anim = el.animate(
      [
        { transform: `translate(${x0}px, ${y0}px) scale(1)`, opacity: 1 },
        { transform: `translate(${(x0 + x1) / 2}px, ${Math.min(y0, y1) - 70}px) scale(0.85) rotate(-18deg)`, opacity: 1, offset: 0.45 },
        { transform: `translate(${x1}px, ${y1}px) scale(0.25) rotate(14deg)`, opacity: 0.4 },
      ],
      { duration: 500, easing: 'cubic-bezier(0.45, 0.05, 0.55, 0.95)', fill: 'forwards' },
    );
    anim.onfinish = () => finish.current(flight.key);
    return () => anim.cancel();
  }, [flight]);
  const p = byId.get(flight.id);
  return (
    <div ref={ref} className={x.flyer}>
      {p && <Art p={p} size={56} />}
    </div>
  );
}

/* ───────── shared pieces ───────── */
function Stepper({ name, qty, set, min = 0 }: { name: string; qty: number; set: (n: number) => void; min?: number }) {
  return (
    <div className={x.stepper} role="group" aria-label={`كمية ${name}`}>
      <button type="button" onClick={() => set(qty + 1)} disabled={qty >= MAX_QTY} aria-label={`زيادة ${name}`}>
        <Icon name="plus" size={18} />
      </button>
      <output className={s.num}>{qty}</output>
      <button type="button" onClick={() => set(qty - 1)} disabled={qty <= min} aria-label={qty === 1 && min === 0 ? `حذف ${name}` : `تقليل ${name}`}>
        <Icon name={qty === 1 && min === 0 ? 'trash' : 'minus'} size={18} />
      </button>
    </div>
  );
}

function Meter({ subtotal }: { subtotal: number }) {
  const left = FREE_FROM - subtotal;
  const text =
    subtotal < MIN_ORDER
      ? `أضف ${money(MIN_ORDER - subtotal)} لبلوغ الحد الأدنى للطلب`
      : left > 0
        ? `بقي ${money(left)} للتوصيل المجاني`
        : 'التوصيل مجاني على هذا الطلب';
  const pct = Math.min(100, (subtotal / FREE_FROM) * 100);
  return (
    <div className={x.meter}>
      <p>
        <Icon name={left > 0 ? 'bike' : 'check'} size={20} />
        <span>{text}</span>
      </p>
      <div className={x.track} role="progressbar" aria-label="التقدم نحو التوصيل المجاني" aria-valuemin={0} aria-valuemax={FREE_FROM} aria-valuenow={Math.min(FREE_FROM, Math.round(subtotal))} aria-valuetext={text}>
        <i style={{ width: `${pct}%` }} />
        <b style={{ insetInlineStart: `${(MIN_ORDER / FREE_FROM) * 100}%` }} aria-hidden="true" />
      </div>
    </div>
  );
}

interface Shelf {
  qtyOf: (id: string) => number;
  setQty: (id: string, n: number) => void;
  add: (id: string, n: number, from: Element | null) => void;
  open: (id: string) => void;
  link: (id: string) => string;
}

function ProductCard({ p, shelf }: { p: Product; shelf: Shelf }) {
  const art = useRef<HTMLSpanElement>(null);
  const qty = shelf.qtyOf(p.id);
  return (
    <li className={x.card}>
      <Link to={shelf.link(p.id)} go={() => shelf.open(p.id)} className={x.cardLink}>
        <span className={x.plank}>
          <span ref={art}>
            <Art p={p} />
          </span>
          {p.was && <span className={x.offerTag}>عرض</span>}
        </span>
        <span className={x.priceTag}>{money(p.price)}</span>
        <strong>{p.name}</strong>
        <small>
          {p.unit}
          {p.was && (
            <>
              {' '}
              بدلاً من <s>{money(p.was)}</s>
            </>
          )}
        </small>
      </Link>
      {qty ? (
        <Stepper name={p.name} qty={qty} set={(n) => shelf.setQty(p.id, n)} />
      ) : (
        <button type="button" className={x.addBtn} onClick={() => shelf.add(p.id, 1, art.current)} aria-label={`أضف ${p.name}، ${p.unit} إلى السلة`}>
          <Icon name="plus" size={18} />
          <span>أضف</span>
        </button>
      )}
    </li>
  );
}

/* ───────── app ───────── */
const TITLES: Record<Page, string> = { shop: 'المتجر', product: 'المنتج', basket: 'السلة', track: 'تتبع الطلب', lists: 'قوائمي' };

export default function Baqala() {
  const { page, param, go, href } = useRoute<Page>('baqala', PAGES, 'shop');
  const [basket, setBasket] = usePersisted<Line[]>('baqala:basket', () => [
    { id: 'milk', qty: 1, pref: 'ask' },
    { id: 'bread', qty: 2, pref: 'ask' },
  ]);
  const [order, setOrder] = usePersisted<Order | null>('baqala:order', null);
  const [history, setHistory] = usePersisted<Past[]>('baqala:history', seedPast);
  const [lists, setLists] = usePersisted<SavedList[]>('baqala:lists', SEED_LISTS);

  const [query, setQuery] = useState('');
  const [aisle, setAisle] = useState<Aisle | 'all'>('all');
  const [picked, setPicked] = useState<{ id: string; qty: number }>({ id: '', qty: 1 });
  const [checkout, setCheckout] = useState(false);
  const [phone, setPhone] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [slot, setSlot] = useState('خلال 20 دقيقة');
  const [pay, setPay] = useState('بطاقة');
  const [listName, setListName] = useState('');
  const [listError, setListError] = useState('');
  const [confirm, setConfirm] = useState<{ kind: 'clear' | 'cancel' } | { kind: 'list'; id: string; name: string } | null>(null);
  const [flights, setFlights] = useState<Flight[]>([]);
  const [said, setSaid] = useState('');
  const [toast, notify] = useToast();
  const [pending, run] = usePending();
  const heroArt = useRef<HTMLDivElement>(null);

  const product = page === 'product' ? byId.get(param) : undefined;
  useTitle(`${product ? product.name : TITLES[page]} — بقالة`);

  const subtotal = sumOf(basket);
  const fee = subtotal >= FREE_FROM ? 0 : FEE;
  const prog = order ? progressOf(order) : null;
  const active = !!prog && prog.step < 3;
  const running = !!order && !!prog && active && !prog.stalled && !order.paused;

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setOrder((o) => (o ? { ...o, tick: o.tick + 1 } : o)), 1000);
    return () => clearInterval(t);
  }, [running, setOrder]);

  // a delivered order moves to the history once
  useEffect(() => {
    if (!order || order.archived || progressOf(order).step < 3) return;
    const items = shipped(order);
    const past: Past = { no: order.no, date: todayIso(), items, fee: items.length ? order.fee : 0 };
    setHistory((h) => (h.some((p) => p.no === past.no && p.date === past.date) ? h : [past, ...h]));
    setOrder({ ...order, archived: true });
  }, [order, setHistory, setOrder]);

  const qtyOf = (id: string) => basket.find((l) => l.id === id)?.qty ?? 0;

  const setQty = (id: string, n: number) => {
    const qty = Math.min(MAX_QTY, n);
    setBasket((b) => (qty <= 0 ? b.filter((l) => l.id !== id) : b.map((l) => (l.id === id ? { ...l, qty } : l))));
  };

  const addItems = (items: (Item & { pref?: Pref })[]) =>
    setBasket((b) => {
      const next = b.map((l) => ({ ...l }));
      for (const i of items) {
        const found = next.find((l) => l.id === i.id);
        if (found) found.qty = Math.min(MAX_QTY, found.qty + i.qty);
        else next.push({ id: i.id, qty: i.qty, pref: i.pref ?? 'ask' });
      }
      return next;
    });

  const add = (id: string, n: number, from: Element | null) => {
    addItems([{ id, qty: n }]);
    const name = byId.get(id)?.name ?? '';
    setSaid(`أضيف ${name} إلى السلة، العدد ${qtyOf(id) + n}`);
    const target = document.querySelector(`nav a[href="${href('basket')}"]`);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !from || !target) {
      notify(`أضيف ${name} إلى السلة`);
      return;
    }
    const flight: Flight = { key: uid(), id, from: from.getBoundingClientRect(), to: target.getBoundingClientRect() };
    setFlights((f) => [...f, flight]);
  };

  const landed = (key: string) => setFlights((f) => f.filter((i) => i.key !== key));

  const shelf: Shelf = { qtyOf, setQty, add, open: (id) => go('product', id), link: (id) => href('product', id) };

  const reorder = (items: Item[], label: string) => {
    addItems(items);
    notify(`أضيفت أصناف ${label} إلى السلة`);
    go('basket');
  };

  const placeOrder = (e: FormEvent) => {
    e.preventDefault();
    if (!/^05\d{8}$/.test(phone.trim())) {
      setPhoneError('اكتب رقم جوال من 10 أرقام يبدأ بـ 05');
      return;
    }
    setPhoneError('');
    run(() => {
      setOrder(newOrder(basket, slot, pay));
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
    setOrder((o) => (o ? { ...o, decision, paused: false } : o));
    notify(decision === 'swap' ? 'وافقت على البديل، نكمل التجهيز' : 'سنعيد لك ثمن الصنف، نكمل التجهيز');
  };

  const confirmAction = () => {
    if (!confirm) return;
    if (confirm.kind === 'clear') setBasket([]);
    if (confirm.kind === 'list') setLists((ls) => ls.filter((l) => l.id !== confirm.id));
    if (confirm.kind === 'cancel' && order) {
      addItems(order.lines);
      setOrder(null);
      notify('ألغي الطلب وعادت أصنافه إلى السلة');
      go('basket');
    }
    setConfirm(null);
  };

  /* ───── pages ───── */
  const q = query.trim();
  const results = PRODUCTS.filter((p) => (aisle === 'all' || p.aisle === aisle) && (!q || p.name.includes(q)));

  const waiting = prog?.stalled && page !== 'track' && (
    <Link to={href('track')} go={() => go('track')} className={x.waiting}>
      <Icon name="alert" size={20} />
      <span>المجهّز ينتظر قرارك في صنف غير متوفر</span>
      <Icon name="chevL" size={18} />
    </Link>
  );

  const shopPage = (
    <>
      <header className={x.awning}>
        <h1>بقالة</h1>
        <p>
          <Icon name="pin" size={16} />
          المنزل، حي النرجس، الرياض. يصلك خلال 20 دقيقة
        </p>
        <label className={x.search}>
          <Icon name="search" size={20} />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث عن طماطم، حليب، خبز" aria-label="ابحث في الأصناف" enterKeyHint="search" />
        </label>
      </header>
      {waiting}
      <div className={x.aisles} role="group" aria-label="الأقسام">
        {[{ id: 'all' as const, label: 'الكل' }, ...AISLES].map((a) => (
          <button key={a.id} type="button" aria-pressed={aisle === a.id} onClick={() => setAisle(a.id)}>
            {a.label}
          </button>
        ))}
      </div>
      {!q && aisle === 'all' && (
        <section className={x.offers} aria-labelledby="bq-offers">
          <h2 id="bq-offers">عروض اليوم</h2>
          <ul>
            {PRODUCTS.filter((p) => p.was).map((p) => (
              <li key={p.id}>
                <Link to={href('product', p.id)} go={() => go('product', p.id)} className={x.offer}>
                  <Art p={p} size={56} />
                  <span>
                    <strong>{p.name}</strong>
                    <small>وفّر {money((p.was ?? p.price) - p.price)}</small>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {results.length === 0 ? (
        <Empty
          icon="search"
          title="لا يوجد صنف بهذا الاسم"
          hint="جرّب كلمة أقصر أو قسماً آخر."
          action={
            <button
              type="button"
              className={`${s.btn} ${x.tap}`}
              onClick={() => {
                setQuery('');
                setAisle('all');
              }}
            >
              امسح البحث
            </button>
          }
        />
      ) : (
        AISLES.map((a) => {
          const items = results.filter((p) => p.aisle === a.id);
          if (!items.length) return null;
          return (
            <section key={a.id} className={x.section}>
              <h2>{a.label}</h2>
              <ul className={x.shelf}>
                {items.map((p) => (
                  <ProductCard key={p.id} p={p} shelf={shelf} />
                ))}
              </ul>
            </section>
          );
        })
      )}
    </>
  );

  const wanted = picked.id === param ? picked.qty : 1;
  const productPage = product ? (
    <>
      <div className={x.hero}>
        <Link to={href('shop')} go={() => go('shop')} className={x.back}>
          <Icon name="arrowR" size={18} />
          المتجر
        </Link>
        <div ref={heroArt} className={x.heroArt}>
          <Art p={product} size={176} />
        </div>
      </div>
      <div className={x.body}>
        <h1>{product.name}</h1>
        <p className={x.unit}>{product.unit}</p>
        <p className={x.bigPrice}>
          {money(product.price)}
          {product.was && <s>{money(product.was)}</s>}
        </p>
        <p>{product.note}</p>
        {product.sub && (
          <p className={x.hint}>
            <Icon name="swap" size={18} />
            إن نفد، نقترح {byId.get(product.sub)?.name} ({byId.get(product.sub)?.unit}) بسعر {money(Math.min(product.price, byId.get(product.sub)?.price ?? 0))}
          </p>
        )}
        <div className={x.buy}>
          <Stepper name={product.name} qty={wanted} min={1} set={(n) => setPicked({ id: product.id, qty: n })} />
          <button
            type="button"
            className={`${s.btnPrimary} ${x.cta} ${s.grow}`}
            onClick={() => {
              add(product.id, wanted, heroArt.current);
              setPicked({ id: product.id, qty: 1 });
            }}
          >
            أضف للسلة {money(product.price * wanted)}
          </button>
        </div>
        {qtyOf(product.id) > 0 && (
          <p className={x.inBasket}>
            في سلتك الآن <span className={s.num}>{qtyOf(product.id)}</span>
          </p>
        )}
      </div>
      <section className={x.section}>
        <h2>من الرف نفسه</h2>
        <ul className={x.shelf}>
          {PRODUCTS.filter((p) => p.aisle === product.aisle && p.id !== product.id)
            .slice(0, 2)
            .map((p) => (
              <ProductCard key={p.id} p={p} shelf={shelf} />
            ))}
        </ul>
      </section>
    </>
  ) : (
    <div className={x.body}>
      <h1>الصنف غير موجود</h1>
      <Empty
        icon="search"
        title="لم نعثر على هذا المنتج"
        action={
          <Link to={href('shop')} go={() => go('shop')} className={`${s.btnPrimary} ${x.tap}`}>
            العودة إلى المتجر
          </Link>
        }
      />
    </div>
  );

  const canOrder = subtotal >= MIN_ORDER && !active;
  const basketPage = (
    <>
      <header className={x.head}>
        <h1>السلة</h1>
        {basket.length > 0 && (
          <button type="button" className={x.textBtn} onClick={() => setConfirm({ kind: 'clear' })}>
            أفرغ السلة
          </button>
        )}
      </header>
      {waiting}
      {basket.length === 0 ? (
        <Empty
          icon="cart"
          title="سلتك فارغة"
          hint="أضف من الرفوف أو أعد طلباً سابقاً."
          action={
            <div className={s.row}>
              <Link to={href('shop')} go={() => go('shop')} className={`${s.btnPrimary} ${x.tap}`}>
                تصفح المتجر
              </Link>
              <Link to={href('lists')} go={() => go('lists')} className={`${s.btn} ${x.tap}`}>
                قوائمي
              </Link>
            </div>
          }
        />
      ) : (
        <div className={x.body}>
          <Meter subtotal={subtotal} />
          <ul className={x.lines}>
            {basket.map((l) => {
              const p = byId.get(l.id);
              if (!p) return null;
              return (
                <li key={l.id}>
                  <div className={x.lineTop}>
                    <Art p={p} size={52} />
                    <div className={s.grow}>
                      <Link to={href('product', p.id)} go={() => go('product', p.id)} className={x.lineName}>
                        {p.name}
                      </Link>
                      <small>
                        {p.unit}، {money(p.price * l.qty)}
                      </small>
                    </div>
                    <Stepper name={p.name} qty={l.qty} set={(n) => setQty(p.id, n)} />
                  </div>
                  <label className={x.pref}>
                    <span>إن لم يتوفر</span>
                    <select value={l.pref} onChange={(e) => setBasket((b) => b.map((i) => (i.id === l.id ? { ...i, pref: e.target.value as Pref } : i)))}>
                      {PREFS.filter((o) => o.id !== 'swap' || p.sub).map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </li>
              );
            })}
          </ul>
          <dl className={x.totals}>
            <div>
              <dt>الأصناف</dt>
              <dd>{money(subtotal)}</dd>
            </div>
            <div>
              <dt>التوصيل</dt>
              <dd>{fee ? money(fee) : 'مجاني'}</dd>
            </div>
            <div className={x.total}>
              <dt>الإجمالي</dt>
              <dd>{money(subtotal + fee)}</dd>
            </div>
          </dl>
          <p className={x.vat}>الأسعار شاملة ضريبة القيمة المضافة 15%، ومقدارها {sar(((subtotal + fee) * 15) / 115, 2)}</p>
          {active && (
            <p className={x.hint}>
              <Icon name="clock" size={18} />
              <span>
                لديك طلب في الطريق.{' '}
                <Link to={href('track')} go={() => go('track')} className={x.inline}>
                  تابعه
                </Link>{' '}
                ثم أرسل طلباً جديداً.
              </span>
            </p>
          )}
          <button type="button" className={`${s.btnPrimary} ${x.cta}`} disabled={!canOrder} onClick={() => setCheckout(true)}>
            {subtotal < MIN_ORDER ? `الحد الأدنى ${money(MIN_ORDER)}` : 'متابعة لتأكيد الطلب'}
          </button>
        </div>
      )}
    </>
  );

  const missLine = order?.lines[order.miss];
  const missing = missLine ? byId.get(missLine.id) : undefined;
  const substitute = missing?.sub ? byId.get(missing.sub) : undefined;
  const steps = ['استلمنا الطلب', 'المجهّز يجمع أصنافك', 'المندوب في الطريق', 'وصل الطلب'];
  const trackPage = (
    <>
      <header className={x.head}>
        <h1>تتبع الطلب</h1>
        {order && <span className={`${x.orderNo} ${s.num}`}>{order.no}</span>}
      </header>
      {!order || !prog || !missing || !missLine ? (
        <Empty
          icon="truck"
          title="لا يوجد طلب قيد التوصيل"
          hint="أرسل طلباً من السلة لتتابع تجهيزه هنا."
          action={
            <Link to={href('basket')} go={() => go('basket')} className={`${s.btnPrimary} ${x.tap}`}>
              إلى السلة
            </Link>
          }
        />
      ) : (
        <div className={x.body}>
          <div className={x.clock}>
            <Icon name={prog.step === 3 ? 'check' : prog.step === 2 ? 'bike' : 'bag'} size={34} />
            <div className={s.grow}>
              <small>{prog.step === 3 ? 'تم التسليم' : order.paused ? 'المحاكاة متوقفة' : prog.stalled ? 'ننتظر قرارك' : 'يصلك خلال'}</small>
              <strong className={s.num} role="timer">
                {Math.floor(prog.left / 60)}:{String(prog.left % 60).padStart(2, '0')}
              </strong>
            </div>
            {prog.step < 3 && (
              <button type="button" className={x.round} onClick={() => setOrder({ ...order, paused: !order.paused })} aria-pressed={order.paused} aria-label="إيقاف المحاكاة مؤقتاً">
                <Icon name={order.paused ? 'play' : 'pause'} size={20} />
              </button>
            )}
          </div>

          {prog.stalled && (
            <section className={x.ask} role="alert" aria-labelledby="bq-ask">
              <h2 id="bq-ask">
                {missing.name} ({missing.unit}) غير متوفر
              </h2>
              {substitute ? (
                <>
                  <div className={x.swap}>
                    <figure>
                      <span className={x.gone}>
                        <Art p={missing} />
                      </span>
                      <figcaption>
                        {missing.name}
                        <small>{money(missing.price * missLine.qty)}</small>
                      </figcaption>
                    </figure>
                    <Icon name="arrowL" size={24} />
                    <figure>
                      <span>
                        <Art p={substitute} />
                      </span>
                      <figcaption>
                        {substitute.name}، {substitute.unit}
                        <small>{money(subPrice(missing, substitute) * missLine.qty)}</small>
                      </figcaption>
                    </figure>
                  </div>
                  <div className={x.askBtns}>
                    <button type="button" className={`${s.btnPrimary} ${x.cta}`} onClick={() => decide('swap')}>
                      أوافق على البديل
                    </button>
                    <button type="button" className={`${s.btn} ${x.cta}`} onClick={() => decide('refund')}>
                      أرجع المبلغ
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p>لا يوجد بديل مناسب. نعيد لك {money(missing.price * missLine.qty)} ونكمل بقية الطلب.</p>
                  <button type="button" className={`${s.btnPrimary} ${x.cta}`} onClick={() => decide('refund')}>
                    أرجع المبلغ وأكمل
                  </button>
                </>
              )}
            </section>
          )}

          <ol className={x.stages}>
            {steps.map((label, i) => {
              const state = i < prog.step || prog.step === 3 ? 'done' : i === prog.step ? 'now' : 'next';
              return (
                <li key={label} data-state={state} aria-current={state === 'now' ? 'step' : undefined}>
                  <span className={x.dot}>{state === 'done' && <Icon name="check" size={16} />}</span>
                  <div>
                    <strong>{label}</strong>
                    <small>
                      {state === 'done' ? 'تم' : state === 'now' ? 'الآن' : 'لاحقاً'}
                      {i === 1 && state === 'now' && `، جمع ${prog.picked} من ${order.lines.length}`}
                    </small>
                  </div>
                </li>
              );
            })}
          </ol>

          <section className={x.picks}>
            <h2>أصنافك</h2>
            <ul>
              {order.lines.map((l, i) => {
                const p = byId.get(l.id);
                if (!p) return null;
                const resolved = i === order.miss && order.decision !== 'pending';
                const gathered = i < prog.picked || prog.step > 1;
                const status =
                  i === order.miss && prog.stalled
                    ? 'غير متوفر'
                    : resolved && gathered
                      ? order.decision === 'swap'
                        ? `استبدل بـ ${byId.get(p.sub ?? '')?.name}`
                        : 'أعيد المبلغ'
                      : gathered
                        ? 'في الكيس'
                        : 'بانتظار الجمع';
                return (
                  <li key={l.id}>
                    <Art p={p} size={40} />
                    <span className={s.grow}>
                      {p.name} <span className={s.num}>× {l.qty}</span>
                    </span>
                    <em data-bad={status === 'غير متوفر' || undefined}>{status}</em>
                  </li>
                );
              })}
            </ul>
          </section>

          <dl className={x.totals}>
            <div>
              <dt>موعد التوصيل</dt>
              <dd>{order.slot}</dd>
            </div>
            <div>
              <dt>الدفع</dt>
              <dd>{order.pay}</dd>
            </div>
            <div className={x.total}>
              <dt>الإجمالي</dt>
              <dd>{money(orderTotal(order))}</dd>
            </div>
          </dl>
          <p className={x.vat}>محاكاة مسرّعة: الدقيقة هنا تمر في ثوانٍ.</p>
          {prog.step < 2 && (
            <button type="button" className={`${s.btnDanger} ${x.cta}`} onClick={() => setConfirm({ kind: 'cancel' })}>
              ألغ الطلب
            </button>
          )}
          {prog.step === 3 && (
            <Link to={href('lists')} go={() => go('lists')} className={`${s.btnPrimary} ${x.cta}`}>
              عرض طلباتي السابقة
            </Link>
          )}
        </div>
      )}
    </>
  );

  const listsPage = (
    <>
      <header className={x.head}>
        <h1>قوائمي</h1>
      </header>
      {waiting}
      <div className={x.body}>
        <form className={x.saveList} onSubmit={saveList} noValidate>
          <label className={s.field}>
            <span>احفظ سلتك الحالية كقائمة</span>
            <input
              className={s.input}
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
          <button type="submit" className={`${s.btn} ${x.tap}`}>
            احفظ
          </button>
          {listError && (
            <p id="bq-list-err" className={x.error} role="alert">
              {listError}
            </p>
          )}
        </form>

        <h2>القوائم المحفوظة</h2>
        {lists.length === 0 && <Empty icon="doc" title="لا توجد قوائم بعد" hint="احفظ سلتك لتطلبها لاحقاً بضغطة." />}
        {lists.map((l) => (
          <article key={l.id} className={x.list}>
            <div className={s.spread}>
              <h3>{l.name}</h3>
              <button type="button" className={x.round} onClick={() => setConfirm({ kind: 'list', id: l.id, name: l.name })} aria-label={`احذف قائمة ${l.name}`}>
                <Icon name="trash" size={18} />
              </button>
            </div>
            <p>{namesOf(l.items)}</p>
            <button type="button" className={`${s.btnPrimary} ${x.tap}`} onClick={() => reorder(l.items, l.name)}>
              أضف الكل، {money(sumOf(l.items))}
            </button>
          </article>
        ))}

        <h2>طلبات سابقة</h2>
        {history.length === 0 && <Empty icon="receipt" title="لا توجد طلبات سابقة" />}
        {history.map((h) => (
          <article key={`${h.no}-${h.date}`} className={x.list}>
            <div className={s.spread}>
              <h3>{gDate(h.date, { weekday: 'long', day: 'numeric', month: 'long' })}</h3>
              <span className={`${x.orderNo} ${s.num}`}>{h.no}</span>
            </div>
            <p>{h.items.length ? namesOf(h.items) : 'أعيد مبلغ الطلب كاملاً'}</p>
            {h.items.length > 0 && (
              <button type="button" className={`${s.btn} ${x.tap}`} onClick={() => reorder(h.items, 'الطلب السابق')}>
                <Icon name="refresh" size={18} />
                أعد الطلب، {money(sumOf(h.items) + h.fee)}
              </button>
            )}
          </article>
        ))}
      </div>
    </>
  );

  const view = { shop: shopPage, product: productPage, basket: basketPage, track: trackPage, lists: listsPage }[page];

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={page}
      aside={
        <div className={x.brand}>
          <p className={x.wordmark}>بقالة</p>
          <p className={x.tagline}>خضار اليوم على رف بيتك خلال دقائق.</p>
          <ul>
            <li>أضف أصنافاً حتى تتجاوز {money(MIN_ORDER)}</li>
            <li>أكد الطلب وتابع المجهّز وهو يجمعه</li>
            <li>وافق على البديل أو استرد ثمنه</li>
            <li>أعد طلبك المعتاد من قوائمك</li>
          </ul>
          <div className={x.brandArt}>
            {['apple', 'carrot', 'lettuce', 'bread', 'milk'].map((id) => (
              <Art key={id} p={byId.get(id) as Product} size={64} />
            ))}
          </div>
        </div>
      }
      tabs={
        <TabBar<Page>
          current={page === 'product' ? 'shop' : page}
          href={(p) => href(p)}
          go={(p) => go(p)}
          items={[
            { id: 'shop', label: 'المتجر', icon: 'home' },
            { id: 'basket', label: 'السلة', icon: 'cart', count: countOf(basket) },
            { id: 'track', label: 'الطلب', icon: 'truck', count: prog?.stalled ? 1 : 0 },
            { id: 'lists', label: 'قوائمي', icon: 'doc' },
          ]}
        />
      }
      overlay={
        <>
          <div className={x.flyLayer} aria-hidden="true">
            {flights.map((f) => (
              <Flyer key={f.key} flight={f} done={landed} />
            ))}
          </div>
          <p className={x.srOnly} aria-live="polite">
            {said}
          </p>
          {checkout && (
            <Sheet title="تأكيد الطلب" onClose={() => setCheckout(false)}>
              <form className={s.stack} onSubmit={placeOrder} noValidate>
                <label className={s.field}>
                  <span>رقم الجوال للمندوب</span>
                  <input
                    className={s.input}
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
                <label className={s.field}>
                  <span>موعد التوصيل</span>
                  <select className={s.input} value={slot} onChange={(e) => setSlot(e.target.value)}>
                    <option>خلال 20 دقيقة</option>
                    <option>بعد ساعتين</option>
                    <option>هذا المساء</option>
                  </select>
                </label>
                <label className={s.field}>
                  <span>طريقة الدفع</span>
                  <select className={s.input} value={pay} onChange={(e) => setPay(e.target.value)}>
                    <option>بطاقة</option>
                    <option>نقداً عند الاستلام</option>
                  </select>
                </label>
                <button type="submit" className={`${s.btnPrimary} ${x.cta}`} disabled={pending}>
                  {pending ? 'نرسل الطلب' : `أرسل الطلب، ${money(subtotal + fee)}`}
                </button>
              </form>
            </Sheet>
          )}
          {confirm && (
            <Dialog
              title={confirm.kind === 'clear' ? 'إفراغ السلة؟' : confirm.kind === 'cancel' ? 'إلغاء الطلب؟' : `حذف قائمة ${confirm.kind === 'list' ? confirm.name : ''}؟`}
              onClose={() => setConfirm(null)}
            >
              <p className={x.dialogText}>{confirm.kind === 'clear' ? 'ستحذف كل الأصناف من سلتك.' : confirm.kind === 'cancel' ? 'يتوقف التجهيز وتعود الأصناف إلى سلتك.' : 'لن تتمكن من استرجاع القائمة.'}</p>
              <div className={s.row}>
                <button type="button" className={`${s.btn} ${x.tap}`} onClick={() => setConfirm(null)}>
                  تراجع
                </button>
                <button type="button" className={`${s.btnDanger} ${x.tap}`} onClick={confirmAction}>
                  {confirm.kind === 'clear' ? 'أفرغ السلة' : confirm.kind === 'cancel' ? 'ألغ الطلب' : 'احذف القائمة'}
                </button>
              </div>
            </Dialog>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      {view}
    </PhoneStage>
  );
}
