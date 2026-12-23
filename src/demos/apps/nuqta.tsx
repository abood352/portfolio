import '@fontsource/rubik/400.css';
import '@fontsource/rubik/500.css';
import '@fontsource/rubik/700.css';
import '@fontsource/rubik/800.css';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { arCount, Empty, sar, timeLabel, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, s, Tag, Toast, type Tone } from '../ui';
import x from './nuqta.module.css';

/* ───────── القائمة ───────── */
type Art = 'burger' | 'skewer' | 'fries' | 'salad' | 'cup' | 'sweet';
type Cat = 'burger' | 'grill' | 'side' | 'drink' | 'sweet';
interface Mod {
  id: string;
  label: string;
  price: number;
}
interface ModGroup {
  title: string;
  multi: boolean;
  options: Mod[];
}
interface Item {
  id: string;
  name: string;
  price: number;
  cat: Cat;
  art: Art;
  groups?: ModGroup[];
}

const catLabel: Record<Cat, string> = { burger: 'برغر', grill: 'مشويات', side: 'مقبلات', drink: 'مشروبات', sweet: 'حلويات' };
const size: ModGroup = {
  title: 'الحجم',
  multi: false,
  options: [
    { id: 'reg', label: 'عادي', price: 0 },
    { id: 'big', label: 'كبير', price: 7 },
  ],
};
const burgerExtras: ModGroup = {
  title: 'إضافات وتعديلات',
  multi: true,
  options: [
    { id: 'cheese', label: 'جبن إضافي', price: 4 },
    { id: 'patty', label: 'شريحة لحم إضافية', price: 11 },
    { id: 'noonion', label: 'بدون بصل', price: 0 },
    { id: 'spicy', label: 'صوص حار', price: 2 },
  ],
};
const grillExtras: ModGroup = {
  title: 'إضافات',
  multi: true,
  options: [
    { id: 'garlic', label: 'ثوم إضافي', price: 3 },
    { id: 'bread', label: 'خبز إضافي', price: 2 },
    { id: 'hot', label: 'متبل حار', price: 0 },
  ],
};
const ice: ModGroup = {
  title: 'الثلج والسكر',
  multi: true,
  options: [
    { id: 'noice', label: 'بدون ثلج', price: 0 },
    { id: 'nosugar', label: 'بدون سكر', price: 0 },
  ],
};

const menu: Item[] = [
  { id: 'b1', name: 'برغر النقطة', price: 28, cat: 'burger', art: 'burger', groups: [size, burgerExtras] },
  { id: 'b2', name: 'برغر دجاج مقرمش', price: 24, cat: 'burger', art: 'burger', groups: [size, burgerExtras] },
  { id: 'b3', name: 'برغر فطر وجبن', price: 31, cat: 'burger', art: 'burger', groups: [size, burgerExtras] },
  { id: 'g1', name: 'شيش طاووق', price: 34, cat: 'grill', art: 'skewer', groups: [grillExtras] },
  { id: 'g2', name: 'كباب لحم', price: 39, cat: 'grill', art: 'skewer', groups: [grillExtras] },
  { id: 'g3', name: 'مشاوي مشكلة', price: 62, cat: 'grill', art: 'skewer', groups: [grillExtras] },
  { id: 's1', name: 'بطاطس مقلية', price: 11, cat: 'side', art: 'fries', groups: [size] },
  { id: 's2', name: 'سلطة فتوش', price: 16, cat: 'side', art: 'salad' },
  { id: 's3', name: 'حمص بالطحينة', price: 13, cat: 'side', art: 'salad' },
  { id: 'd1', name: 'ليمون بالنعناع', price: 14, cat: 'drink', art: 'cup', groups: [ice] },
  { id: 'd2', name: 'مشروب غازي', price: 6, cat: 'drink', art: 'cup', groups: [ice] },
  { id: 'd3', name: 'ماء', price: 2, cat: 'drink', art: 'cup' },
  { id: 'w1', name: 'كنافة بالقشطة', price: 19, cat: 'sweet', art: 'sweet' },
  { id: 'w2', name: 'أم علي', price: 17, cat: 'sweet', art: 'sweet' },
];
const itemOf = (id: string) => menu.find((m) => m.id === id) ?? menu[0];
const allMods = (item: Item) => item.groups?.flatMap((g) => g.options) ?? [];

/* ───────── البيانات ───────── */
type Method = 'cash' | 'card' | 'wallet';
const methodLabel: Record<Method, string> = { cash: 'نقدي', card: 'بطاقة', wallet: 'محفظة' };
type OrderType = 'dine' | 'takeaway';
const typeLabel: Record<OrderType, string> = { dine: 'محلي', takeaway: 'سفري' };

interface Line {
  key: string;
  item: string;
  qty: number;
  mods: string[];
  note: string;
  sent: boolean;
}
interface Discount {
  kind: 'pct' | 'amt';
  value: number;
}
interface Payment {
  method: Method;
  amount: number;
}
interface Order {
  id: string;
  no: number;
  type: OrderType;
  table: string | null;
  lines: Line[];
  discount: Discount;
  status: 'open' | 'paid' | 'refunded';
  at: number;
  paidAt: number;
  payments: Payment[];
  change: number;
  refundedAt: number;
  refundReason: string;
}
interface Ticket {
  id: string;
  orderId: string;
  no: number;
  table: string | null;
  type: OrderType;
  items: { name: string; qty: number; mods: string }[];
  extra: boolean;
  at: number;
  done: number;
}
interface Shift {
  id: string;
  start: number;
  end: number;
  expected: number;
  counted: number;
  note: string;
}
interface Db {
  orders: Order[];
  tickets: Ticket[];
  draft: Order;
  table: string | null;
  seq: number;
  shiftStart: number;
  float: number;
  shifts: Shift[];
}

const tables = [
  { id: 't1', n: 1, seats: 2, round: true },
  { id: 't2', n: 2, seats: 2, round: true },
  { id: 't3', n: 3, seats: 4, round: false },
  { id: 't4', n: 4, seats: 4, round: false },
  { id: 't5', n: 5, seats: 6, round: false },
  { id: 't6', n: 6, seats: 4, round: false },
  { id: 't7', n: 7, seats: 2, round: true },
  { id: 't8', n: 8, seats: 8, round: false },
  { id: 't9', n: 9, seats: 4, round: true },
];
const tableName = (id: string | null) => (id ? `طاولة ${tables.find((t) => t.id === id)?.n ?? ''}` : 'بدون طاولة');

const blank = (table: string | null = null, type: OrderType = table ? 'dine' : 'takeaway'): Order => ({
  id: uid(),
  no: 0,
  type,
  table,
  lines: [],
  discount: { kind: 'pct', value: 0 },
  status: 'open',
  at: Date.now(),
  paidAt: 0,
  payments: [],
  change: 0,
  refundedAt: 0,
  refundReason: '',
});

const round2 = (n: number) => Math.round(n * 100) / 100;
const money = (n: number) => sar(n, Number.isInteger(round2(n)) ? 0 : 2);
const unitPrice = (l: Line) => {
  const item = itemOf(l.item);
  return item.price + allMods(item).reduce((a, m) => a + (l.mods.includes(m.id) ? m.price : 0), 0);
};
const modText = (l: Line) =>
  [...allMods(itemOf(l.item)).filter((m) => l.mods.includes(m.id) && m.id !== 'reg').map((m) => m.label), l.note]
    .filter(Boolean)
    .join('، ');
function totals(o: Order) {
  const sub = o.lines.reduce((a, l) => a + unitPrice(l) * l.qty, 0);
  const off = round2(Math.min(sub, o.discount.kind === 'pct' ? (sub * o.discount.value) / 100 : o.discount.value));
  const total = round2(sub - off);
  return { sub, off, total, vat: round2((total * 15) / 115), count: o.lines.reduce((a, l) => a + l.qty, 0) };
}
/** صافي ما دخل الدرج والأجهزة من طلب مدفوع (الباقي يُخصم من النقدي). */
function received(o: Order): Record<Method, number> {
  const r = { cash: 0, card: 0, wallet: 0 };
  for (const p of o.payments) r[p.method] += p.amount;
  r.cash = round2(r.cash - o.change);
  return r;
}

const MIN = 60_000;
function seed(): Db {
  const now = Date.now();
  const line = (item: string, qty = 1, mods: string[] = [], sent = true): Line => ({ key: uid(), item, qty, mods, note: '', sent });
  const paid = (no: number, ago: number, lines: Line[], method: Method, table: string | null = null): Order => {
    const o = { ...blank(table), id: `o${no}`, no, lines, status: 'paid' as const, at: now - ago * MIN, paidAt: now - (ago - 2) * MIN };
    return { ...o, payments: [{ method, amount: totals(o).total }] };
  };
  const open = (no: number, ago: number, table: string, lines: Line[]): Order => ({ ...blank(table), id: `o${no}`, no, lines, at: now - ago * MIN });
  const orders: Order[] = [
    open(1048, 4, 't7', [line('b2', 2, ['reg']), line('d1', 2)]),
    open(1047, 11, 't3', [line('g3', 1, ['garlic']), line('s2'), line('d3', 3)]),
    open(1046, 19, 't5', [line('g1', 3), line('g2', 2), line('d2', 4)]),
    paid(1045, 34, [line('b1', 1, ['big', 'cheese']), line('s1', 1, ['reg'])], 'card'),
    paid(1044, 71, [line('g2', 2), line('s3'), line('d2', 2)], 'cash', 't2'),
    paid(1043, 118, [line('b3', 2, ['reg']), line('w1', 2)], 'wallet'),
    paid(1042, 160, [line('b1', 3, ['reg']), line('d1', 3)], 'cash'),
    paid(1041, 232, [line('g3', 2), line('s2', 2), line('w2', 2)], 'card', 't8'),
  ];
  const tickets: Ticket[] = orders.filter((o) => o.status === 'open').map((o) => ticketFor(o, o.lines, o.at, false));
  return { orders, tickets, draft: blank(), table: null, seq: 1049, shiftStart: now - 300 * MIN, float: 500, shifts: [] };
}
function ticketFor(o: Order, lines: Line[], at: number, extra: boolean): Ticket {
  return {
    id: uid(),
    orderId: o.id,
    no: o.no,
    table: o.table,
    type: o.type,
    items: lines.map((l) => ({ name: itemOf(l.item).name, qty: l.qty, mods: modText(l) })),
    extra,
    at,
    done: 0,
  };
}

/* ───────── منطق الطلب ───────── */
const currentOrder = (db: Db) => (db.table ? (db.orders.find((o) => o.status === 'open' && o.table === db.table) ?? blank(db.table)) : db.draft);

/** يحفظ الطلب في مكانه: المسودة على الكاونتر، أو قائمة الطلبات إن كان على طاولة. */
function putOrder(db: Db, o: Order): Db {
  if (!o.table) return { ...db, draft: o };
  const exists = db.orders.some((v) => v.id === o.id);
  if (!o.lines.length) return { ...db, orders: db.orders.filter((v) => v.id !== o.id) };
  return { ...db, orders: exists ? db.orders.map((v) => (v.id === o.id ? o : v)) : [o, ...db.orders] };
}

/** ينقل طلباً مفتوحاً إلى طاولة (أو يدمجه فيها إن كانت مشغولة). */
function moveOrder(db: Db, from: Order, to: string): Db {
  if (from.table === to) return { ...db, table: to };
  const target = db.orders.find((o) => o.status === 'open' && o.table === to);
  const base: Db = {
    ...db,
    orders: db.orders.filter((o) => o.id !== from.id),
    draft: from.table ? db.draft : blank(),
    table: to,
  };
  if (!from.lines.length) return base;
  const merged: Order = target
    ? { ...target, lines: [...target.lines, ...from.lines], discount: target.discount.value ? target.discount : from.discount }
    : { ...from, table: to, type: 'dine', no: from.no || db.seq };
  return {
    ...putOrder(base, merged),
    seq: !target && !from.no ? db.seq + 1 : db.seq,
    tickets: db.tickets.map((t) => (t.orderId === from.id ? { ...t, orderId: merged.id, no: merged.no, table: to, type: 'dine' } : t)),
  };
}

/** يرسل الأصناف غير المرسلة إلى المطبخ، ويعطي الطلب رقماً إن لم يكن له رقم. */
function sendToKitchen(db: Db, o: Order): { db: Db; order: Order } {
  const pending = o.lines.filter((l) => !l.sent);
  const no = o.no || db.seq;
  const order: Order = { ...o, no, lines: o.lines.map((l) => ({ ...l, sent: true })) };
  const extra = db.tickets.some((t) => t.orderId === o.id);
  return {
    order,
    db: {
      ...db,
      seq: o.no ? db.seq : db.seq + 1,
      tickets: pending.length ? [...db.tickets, ticketFor(order, pending, Date.now(), extra)] : db.tickets,
    },
  };
}

type SetDb = (fn: (db: Db) => Db) => void;
type Show = (text: string, tone?: 'ok' | 'err') => void;

const pages = ['sale', 'tables', 'kitchen', 'orders', 'shift'] as const;
type Page = (typeof pages)[number];
const pageInfo: Record<Page, { label: string; icon: IconName }> = {
  sale: { label: 'البيع', icon: 'grid' },
  tables: { label: 'الطاولات', icon: 'layers' },
  kitchen: { label: 'المطبخ', icon: 'clock' },
  orders: { label: 'الطلبات', icon: 'receipt' },
  shift: { label: 'الوردية', icon: 'wallet' },
};
type Route = ReturnType<typeof useRoute<Page>>;

const clock = (ms: number) => {
  const d = new Date(ms);
  return timeLabel(d.getHours() * 60 + d.getMinutes());
};

/* ───────── الإيصال ───────── */
function ReceiptSheet({ order }: { order: Order }) {
  const t = totals(order);
  return (
    <div className={x.paper}>
      <div className={x.paperHead}>
        <strong>مطعم نقطة</strong>
        <span>الرياض، حي الياسمين</span>
        <span>
          طلب <b className={s.num}>#{order.no}</b>، {typeLabel[order.type]}
          {order.table && `، ${tableName(order.table)}`}
        </span>
        <span className={s.num}>{clock(order.paidAt || order.at)}</span>
      </div>
      <ul className={x.paperLines}>
        {order.lines.map((l) => (
          <li key={l.key}>
            <span>
              <b className={s.num}>{l.qty}×</b> {itemOf(l.item).name}
              {modText(l) && <small>{modText(l)}</small>}
            </span>
            <span>{money(unitPrice(l) * l.qty)}</span>
          </li>
        ))}
      </ul>
      <dl className={x.sums}>
        {t.off > 0 && (
          <div>
            <dt>الخصم</dt>
            <dd>{money(t.off)}</dd>
          </div>
        )}
        <div className={x.grand}>
          <dt>الإجمالي</dt>
          <dd>{money(t.total)}</dd>
        </div>
        <div>
          <dt>منها ضريبة القيمة المضافة 15%</dt>
          <dd>{money(t.vat)}</dd>
        </div>
        {order.payments.map((p, i) => (
          <div key={i}>
            <dt>مدفوع {methodLabel[p.method]}</dt>
            <dd>{money(p.amount)}</dd>
          </div>
        ))}
        {order.change > 0 && (
          <div>
            <dt>الباقي للعميل</dt>
            <dd>{money(order.change)}</dd>
          </div>
        )}
      </dl>
    </div>
  );
}

function Glyph({ art }: { art: Art }) {
  const shapes: Record<Art, ReactNode> = {
    burger: (
      <>
        <path d="M8 22c0-8 7-13 16-13s16 5 16 13z" fill="#e8a33d" />
        <path d="M7 27q4 4 8 0t8 0 8 0 10 0" fill="none" stroke="#5f8f3e" strokeWidth="3" />
        <rect x="8" y="29" width="32" height="6" rx="3" fill="#6b3522" />
        <rect x="9" y="36" width="30" height="6" rx="3" fill="#e8a33d" />
      </>
    ),
    skewer: (
      <>
        <path d="M6 42 42 6" stroke="#231815" strokeWidth="2" />
        {[0, 1, 2].map((i) => (
          <rect key={i} x={10 + i * 9} y={28 - i * 9} width="11" height="11" rx="3" fill={i === 1 ? '#5f8f3e' : '#a9482a'} transform={`rotate(-45 ${15.5 + i * 9} ${33.5 - i * 9})`} />
        ))}
      </>
    ),
    fries: (
      <>
        {[13, 18, 23, 28, 33].map((px, i) => (
          <rect key={px} x={px} y={i % 2 ? 6 : 11} width="4" height="22" rx="1" fill="#f0b43c" />
        ))}
        <path d="M10 22h28l-4 20H14z" fill="#e5482d" />
      </>
    ),
    salad: (
      <>
        <circle cx="17" cy="21" r="8" fill="#5f8f3e" />
        <circle cx="30" cy="19" r="9" fill="#8cb35a" />
        <circle cx="24" cy="23" r="5" fill="#e5482d" />
        <path d="M6 24h36c0 10-8 17-18 17S6 34 6 24z" fill="#d9a678" />
      </>
    ),
    cup: (
      <>
        <path d="M26 4 24 16" stroke="#e5482d" strokeWidth="3" strokeLinecap="round" />
        <path d="M12 14h24l-4 29H16z" fill="#f6d865" />
        <path d="M11 13h26v4H11z" fill="#231815" />
        <circle cx="24" cy="30" r="5" fill="#fff7ed" />
      </>
    ),
    sweet: (
      <>
        <path d="M6 29 24 14l18 15z" fill="#e8902c" />
        <path d="M6 29h36v9a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3z" fill="#f6d8a0" />
        <circle cx="24" cy="13" r="4" fill="#5f8f3e" />
      </>
    ),
  };
  return (
    <svg viewBox="0 0 48 48" className={x.glyph} aria-hidden="true">
      {shapes[art]}
    </svg>
  );
}

/* ───────── نوافذ البيع ───────── */
function ModsDialog({ item, onClose, onAdd }: { item: Item; onClose: () => void; onAdd: (mods: string[], note: string) => void }) {
  const [mods, setMods] = useState<string[]>(() => item.groups?.filter((g) => !g.multi).map((g) => g.options[0].id) ?? []);
  const [note, setNote] = useState('');
  const price = item.price + allMods(item).reduce((a, m) => a + (mods.includes(m.id) ? m.price : 0), 0);
  const pick = (g: ModGroup, id: string) =>
    setMods((cur) => {
      if (!g.multi) return [...cur.filter((c) => !g.options.some((o) => o.id === c)), id];
      return cur.includes(id) ? cur.filter((c) => c !== id) : [...cur, id];
    });
  return (
    <Dialog title={item.name} onClose={onClose}>
      <form
        className={s.stack}
        onSubmit={(e) => {
          e.preventDefault();
          onAdd(mods, note.trim());
        }}
      >
        {item.groups?.map((g) => (
          <fieldset key={g.title} className={x.group}>
            <legend>{g.title}</legend>
            {g.options.map((o) => (
              <label key={o.id} className={x.choice}>
                <input type={g.multi ? 'checkbox' : 'radio'} name={g.title} checked={mods.includes(o.id)} onChange={() => pick(g, o.id)} />
                <span>{o.label}</span>
                {o.price > 0 && <small>+ {money(o.price)}</small>}
              </label>
            ))}
          </fieldset>
        ))}
        <label className={s.field}>
          <span>ملاحظة للمطبخ (اختياري)</span>
          <input className={s.input} value={note} maxLength={60} onChange={(e) => setNote(e.target.value)} />
        </label>
        <div className={s.row}>
          <button type="submit" className={s.btnPrimary}>
            أضف للطلب {money(price)}
          </button>
          <button type="button" className={s.btn} onClick={onClose}>
            إلغاء
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function DiscountDialog({ order, onClose, onApply }: { order: Order; onClose: () => void; onApply: (d: Discount) => void }) {
  const [kind, setKind] = useState<Discount['kind']>(order.discount.kind);
  const [value, setValue] = useState(order.discount.value ? String(order.discount.value) : '');
  const [error, setError] = useState('');
  const { sub } = totals(order);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const n = Number(value);
    if (!value.trim() || !Number.isFinite(n) || n < 0) return setError('أدخل رقماً صفراً أو أكبر.');
    if (kind === 'pct' && n > 50) return setError('أقصى خصم مسموح للكاشير 50%.');
    if (kind === 'amt' && n > sub * 0.5) return setError('أقصى خصم مسموح للكاشير 50%.');
    onApply({ kind, value: n });
  };
  return (
    <Dialog title="خصم على الطلب" onClose={onClose}>
      <form className={s.stack} onSubmit={submit} noValidate>
        <div className={s.segmented} role="group" aria-label="نوع الخصم">
          {(['pct', 'amt'] as const).map((k) => (
            <button type="button" key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>
              {k === 'pct' ? 'نسبة %' : 'مبلغ ثابت'}
            </button>
          ))}
        </div>
        <label className={s.field}>
          <span>{kind === 'pct' ? 'النسبة المئوية' : 'المبلغ بالريال'}</span>
          <input
            className={s.input}
            inputMode="decimal"
            value={value}
            aria-invalid={!!error}
            onChange={(e) => {
              setValue(e.target.value);
              setError('');
            }}
          />
        </label>
        {error && (
          <p className={x.error} role="alert">
            {error}
          </p>
        )}
        <div className={s.row}>
          <button type="submit" className={s.btnPrimary}>
            طبّق الخصم
          </button>
          <button type="button" className={s.btn} onClick={() => onApply({ kind: 'pct', value: 0 })}>
            أزل الخصم
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function PayDialog({ order, onClose, onPaid }: { order: Order; onClose: () => void; onPaid: (p: Payment[], change: number) => void }) {
  const total = totals(order).total;
  const [method, setMethod] = useState<Method>('cash');
  const [typed, setTyped] = useState('');
  const [parts, setParts] = useState<Payment[]>([]);
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const paid = round2(parts.reduce((a, p) => a + p.amount, 0));
  const left = round2(Math.max(0, total - paid));
  const change = round2(Math.max(0, paid - total));

  const press = (k: string) => {
    setError('');
    setTyped((v) => {
      if (k === 'del') return v.slice(0, -1);
      if (k === '.') return v.includes('.') ? v : `${v || '0'}.`;
      const next = v === '0' ? k : v + k;
      return /^\d{0,5}(\.\d{0,2})?$/.test(next) ? next : v;
    });
  };
  const add = (amount: number) => {
    if (!(amount > 0)) return setError('أدخل مبلغاً أكبر من صفر.');
    if (method !== 'cash' && amount > left) return setError(`${methodLabel[method]} لا يقبل أكثر من المتبقي ${money(left)}.`);
    setParts((p) => [...p, { method, amount: round2(amount) }]);
    setTyped('');
    setError('');
  };

  return (
    <Dialog title="الدفع" onClose={() => !pending && onClose()}>
      <div className={s.stack}>
        <div className={x.due}>
          <span>{left > 0 ? 'المتبقي' : 'الباقي للعميل'}</span>
          <strong aria-live="polite">{money(left > 0 ? left : change)}</strong>
          <small>الإجمالي {money(total)}</small>
        </div>
        {parts.length > 0 && (
          <ul className={x.parts}>
            {parts.map((p, i) => (
              <li key={i}>
                <span>{methodLabel[p.method]}</span>
                <b>{money(p.amount)}</b>
                <button type="button" className={x.iconBtn} disabled={pending} aria-label={`احذف دفعة ${methodLabel[p.method]}`} onClick={() => setParts((c) => c.filter((_, j) => j !== i))}>
                  <Icon name="x" />
                </button>
              </li>
            ))}
          </ul>
        )}
        {left > 0 && (
          <>
            <div className={s.segmented} role="group" aria-label="طريقة الدفع">
              {(Object.keys(methodLabel) as Method[]).map((m) => (
                <button type="button" key={m} aria-pressed={method === m} onClick={() => setMethod(m)}>
                  {methodLabel[m]}
                </button>
              ))}
            </div>
            <output className={x.typed} aria-label="المبلغ المدخل">
              <span className={s.num}>{typed || left}</span> ر.س
            </output>
            <div className={x.pad}>
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'del'].map((k) => (
                <button type="button" key={k} onClick={() => press(k)} aria-label={k === 'del' ? 'احذف رقماً' : k === '.' ? 'فاصلة عشرية' : k}>
                  {k === 'del' ? '⌫' : k}
                </button>
              ))}
            </div>
            {method === 'cash' && (
              <div className={s.row}>
                {[50, 100, 200, 500].map((v) => (
                  <button type="button" key={v} className={`${s.btn} ${x.quick}`} onClick={() => add(v)}>
                    <span className={s.num}>{v}</span>
                  </button>
                ))}
              </div>
            )}
            <button type="button" className={s.btn} onClick={() => add(typed ? Number(typed) : left)}>
              سجّل دفعة {methodLabel[method]}
            </button>
          </>
        )}
        {error && (
          <p className={x.error} role="alert">
            {error}
          </p>
        )}
        <button type="button" className={`${s.btnPrimary} ${x.big}`} disabled={left > 0 || pending} onClick={() => run(() => onPaid(parts, change), 900)}>
          {pending ? 'جارٍ إتمام الدفع' : 'أتمم الدفع'}
        </button>
      </div>
    </Dialog>
  );
}

/* ───────── البيع ───────── */
type SaleModal = { kind: 'mods'; item: Item } | { kind: 'discount' } | { kind: 'pay' } | { kind: 'done'; order: Order } | { kind: 'clear' };

function Sale({ db, setDb, show, route }: { db: Db; setDb: SetDb; show: Show; route: Route }) {
  const [cat, setCat] = useState<Cat | 'all'>('all');
  const [query, setQuery] = useState('');
  const [modal, setModal] = useState<SaleModal | null>(null);
  const receipt = useRef<HTMLElement>(null);
  const order = currentOrder(db);
  const t = totals(order);
  const unsent = order.lines.some((l) => !l.sent);
  const list = menu.filter((m) => (cat === 'all' || m.cat === cat) && m.name.includes(query.trim()));

  const change = (fn: (o: Order) => Order) => setDb((d) => putOrder(d, fn(currentOrder(d))));
  const add = (item: Item, mods: string[], note: string) =>
    setDb((d) => {
      const o = currentOrder(d);
      const same = o.lines.find((l) => !l.sent && l.item === item.id && l.note === note && [...l.mods].sort().join() === [...mods].sort().join());
      const lines = same
        ? o.lines.map((l) => (l.key === same.key ? { ...l, qty: l.qty + 1 } : l))
        : [...o.lines, { key: uid(), item: item.id, qty: 1, mods, note, sent: false }];
      const fresh = !o.lines.length && !!o.table;
      const next = { ...o, lines, at: o.lines.length ? o.at : Date.now(), no: fresh ? d.seq : o.no };
      return putOrder(fresh ? { ...d, seq: d.seq + 1 } : d, next);
    });
  const setQty = (key: string, delta: number) =>
    change((o) => {
      const lines = o.lines.flatMap((l) => (l.key !== key ? [l] : l.qty + delta > 0 ? [{ ...l, qty: l.qty + delta }] : []));
      return { ...o, lines, discount: lines.length ? o.discount : { kind: 'pct', value: 0 } };
    });

  const chooseTable = (id: string) =>
    setDb((d) => {
      const o = currentOrder(d);
      if (id) return o.table ? { ...d, table: id } : moveOrder(d, o, id);
      return { ...d, table: null };
    });
  const setType = (type: OrderType) => {
    if (type === 'takeaway' && order.table) return setDb((d) => ({ ...d, table: null, draft: { ...d.draft, type } }));
    change((o) => ({ ...o, type }));
  };

  const send = () => {
    setDb((d) => {
      const r = sendToKitchen(d, currentOrder(d));
      return putOrder(r.db, r.order);
    });
    show('وصل الطلب إلى المطبخ');
  };

  const pay = (payments: Payment[], cashBack: number) => {
    const sent = sendToKitchen(db, order);
    const done: Order = { ...sent.order, status: 'paid', paidAt: Date.now(), payments, change: cashBack };
    setDb(() => ({
      ...sent.db,
      orders: [done, ...sent.db.orders.filter((o) => o.id !== done.id)],
      draft: order.table ? sent.db.draft : blank(),
      table: null,
    }));
    setModal({ kind: 'done', order: done });
  };

  return (
    <div className={x.sale}>
      <section className={x.menu} aria-label="القائمة">
        <header className={x.head}>
          <h1>البيع</h1>
          <label className={x.search}>
            <Icon name="search" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث عن صنف" aria-label="ابحث عن صنف" />
          </label>
        </header>
        <div className={x.chips} role="group" aria-label="التصنيفات">
          {(['all', ...Object.keys(catLabel)] as (Cat | 'all')[]).map((c) => (
            <button type="button" key={c} aria-pressed={cat === c} onClick={() => setCat(c)}>
              {c === 'all' ? 'الكل' : catLabel[c]}
            </button>
          ))}
        </div>
        {list.length === 0 ? (
          <Empty
            icon="search"
            title="لا يوجد صنف بهذا الاسم"
            action={
              <button type="button" className={s.btn} onClick={() => { setQuery(''); setCat('all'); }}>
                امسح البحث
              </button>
            }
          />
        ) : (
          <ul className={x.tiles}>
            {list.map((m) => {
              const qty = order.lines.reduce((a, l) => a + (l.item === m.id ? l.qty : 0), 0);
              return (
                <li key={m.id}>
                  <button type="button" className={x.tile} onClick={() => (m.groups ? setModal({ kind: 'mods', item: m }) : add(m, [], ''))}>
                    <Glyph art={m.art} />
                    <span className={x.tileName}>{m.name}</span>
                    <span className={x.tilePrice}>{money(m.price)}</span>
                    {qty > 0 && (
                      <b className={x.dot} key={qty}>
                        {qty}
                        <span className={x.sr}> في الطلب</span>
                      </b>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <aside className={x.ticketPane} ref={receipt} aria-label="الطلب الحالي">
        <div className={x.cartHead}>
          <h2>
            {order.no ? (
              <>
                طلب <span className={s.num}>#{order.no}</span>
              </>
            ) : (
              'طلب جديد'
            )}
          </h2>
          <div className={s.segmented} role="group" aria-label="نوع الطلب">
            {(['dine', 'takeaway'] as const).map((k) => (
              <button type="button" key={k} aria-pressed={order.type === k} onClick={() => setType(k)}>
                {typeLabel[k]}
              </button>
            ))}
          </div>
        </div>
        {order.type === 'dine' && (
          <label className={x.tableSelect}>
            <span>الطاولة</span>
            <select className={s.input} value={order.table ?? ''} onChange={(e) => chooseTable(e.target.value)}>
              <option value="">بدون طاولة</option>
              {tables.map((tb) => (
                <option key={tb.id} value={tb.id}>
                  {tableName(tb.id)}
                  {db.orders.some((o) => o.status === 'open' && o.table === tb.id) ? ' (مشغولة)' : ''}
                </option>
              ))}
            </select>
          </label>
        )}

        <div className={x.roll}>
          {order.lines.length === 0 ? (
            <p className={x.blankRoll}>الإيصال فارغ. اضغط على صنف لإضافته.</p>
          ) : (
            <ul className={x.cartLines}>
              {order.lines.map((l) => (
                <li key={l.key}>
                  <div className={s.grow}>
                    <strong>{itemOf(l.item).name}</strong>
                    {modText(l) && <small>{modText(l)}</small>}
                    <span>{money(unitPrice(l) * l.qty)}</span>
                  </div>
                  {l.sent ? (
                    <span className={x.sentMark}>
                      <b className={s.num}>{l.qty}×</b> في المطبخ
                    </span>
                  ) : (
                    <div className={x.stepper}>
                      <button type="button" onClick={() => setQty(l.key, 1)} aria-label={`زد ${itemOf(l.item).name}`}>
                        <Icon name="plus" />
                      </button>
                      <b className={s.num}>{l.qty}</b>
                      <button type="button" onClick={() => setQty(l.key, -1)} aria-label={`أنقص ${itemOf(l.item).name}`}>
                        <Icon name={l.qty === 1 ? 'trash' : 'minus'} />
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
          <dl className={x.sums}>
            <div>
              <dt>المجموع</dt>
              <dd>{money(t.sub)}</dd>
            </div>
            {t.off > 0 && (
              <div>
                <dt>الخصم {order.discount.kind === 'pct' && <span className={s.num}>{order.discount.value}%</span>}</dt>
                <dd>{money(t.off)}</dd>
              </div>
            )}
            <div>
              <dt>ضريبة 15% (ضمن السعر)</dt>
              <dd>{money(t.vat)}</dd>
            </div>
            <div className={x.grand}>
              <dt>الإجمالي</dt>
              <dd aria-live="polite">{money(t.total)}</dd>
            </div>
          </dl>
        </div>

        <div className={x.actions}>
          <button type="button" className={s.btn} disabled={!t.count} onClick={() => setModal({ kind: 'discount' })}>
            <Icon name="tag" /> خصم
          </button>
          <button type="button" className={s.btn} disabled={!unsent} onClick={send}>
            <Icon name="send" /> أرسل للمطبخ
          </button>
          <button type="button" className={s.btnDanger} disabled={!t.count || order.lines.some((l) => l.sent)} onClick={() => setModal({ kind: 'clear' })}>
            <Icon name="trash" /> أفرغ
          </button>
          <button type="button" className={`${s.btnPrimary} ${x.big} ${x.payBtn}`} disabled={!t.count} onClick={() => setModal({ kind: 'pay' })}>
            ادفع {money(t.total)}
          </button>
        </div>
      </aside>

      {t.count > 0 && (
        <div className={x.mobileBar}>
          <button type="button" className={s.btn} onClick={() => receipt.current?.scrollIntoView({ block: 'start' })}>
            الإيصال (<span className={s.num}>{t.count}</span>)
          </button>
          <button type="button" className={s.btnPrimary} onClick={() => setModal({ kind: 'pay' })}>
            ادفع {money(t.total)}
          </button>
        </div>
      )}

      {modal?.kind === 'mods' && (
        <ModsDialog
          item={modal.item}
          onClose={() => setModal(null)}
          onAdd={(mods, note) => {
            add(modal.item, mods, note);
            setModal(null);
          }}
        />
      )}
      {modal?.kind === 'discount' && (
        <DiscountDialog
          order={order}
          onClose={() => setModal(null)}
          onApply={(discount) => {
            change((o) => ({ ...o, discount }));
            setModal(null);
          }}
        />
      )}
      {modal?.kind === 'pay' && <PayDialog order={order} onClose={() => setModal(null)} onPaid={pay} />}
      {modal?.kind === 'clear' && (
        <Dialog title="إفراغ الطلب" onClose={() => setModal(null)}>
          <p>ستُحذف كل الأصناف من هذا الطلب.</p>
          <div className={x.dialogActions}>
            <button type="button" className={s.btnDanger} onClick={() => { change((o) => ({ ...o, lines: [], discount: { kind: 'pct', value: 0 } })); setModal(null); }}>
              أفرغ الطلب
            </button>
            <button type="button" className={s.btn} onClick={() => setModal(null)}>
              تراجع
            </button>
          </div>
        </Dialog>
      )}
      {modal?.kind === 'done' && (
        <Dialog key="done" title={modal.order.change > 0 ? `تم الدفع. الباقي ${money(modal.order.change)}` : 'تم الدفع'} onClose={() => setModal(null)}>
          <div className={x.dialogActions}>
            <button type="button" className={s.btnPrimary} onClick={() => setModal(null)}>
              طلب جديد
            </button>
            <Link to={route.href('orders', modal.order.id)} go={() => route.go('orders', modal.order.id)} className={s.btn}>
              افتح الطلب
            </Link>
          </div>
          <div className={x.printer}>
            <div className={x.printing}>
              <ReceiptSheet order={modal.order} />
            </div>
          </div>
        </Dialog>
      )}
    </div>
  );
}

/* ───────── الطاولات ───────── */
function Tables({ db, setDb, show, route }: { db: Db; setDb: SetDb; show: Show; route: Route }) {
  const [moveTo, setMoveTo] = useState('');
  const [mergeWith, setMergeWith] = useState('');
  const [confirm, setConfirm] = useState(false);
  const openOn = (id: string) => db.orders.find((o) => o.status === 'open' && o.table === id);
  const selected = tables.find((t) => t.id === route.param);
  const order = selected && openOn(selected.id);
  const busy = tables.filter((t) => openOn(t.id)).length;

  useEffect(() => {
    setMoveTo('');
    setMergeWith('');
  }, [route.param]);

  if (route.param && !selected) return <Missing title="هذه الطاولة غير موجودة" back="tables" route={route} />;

  const open = (id: string) => {
    setDb((d) => ({ ...d, table: id }));
    route.go('sale');
  };
  const move = () => {
    if (!order) return;
    setDb((d) => ({ ...moveOrder(d, order, moveTo), table: null }));
    show(`انتقل الطلب إلى ${tableName(moveTo)}`);
    route.go('tables', moveTo);
  };
  const merge = () => {
    if (!order) return;
    setDb((d) => ({ ...moveOrder(d, order, mergeWith), table: null }));
    show(`دُمج الطلب مع ${tableName(mergeWith)}`);
    setConfirm(false);
    route.go('tables', mergeWith);
  };

  return (
    <div className={x.pageBody}>
      <header className={x.head}>
        <h1>الطاولات</h1>
        <p>
          <span className={s.num}>{busy}</span> مشغولة من <span className={s.num}>{tables.length}</span>
        </p>
      </header>
      <div className={x.split}>
        <ul className={x.floor} aria-label="مخطط الصالة">
          {tables.map((tb) => {
            const o = openOn(tb.id);
            return (
              <li key={tb.id} data-seats={tb.seats}>
                <Link to={route.href('tables', tb.id)} go={() => route.go('tables', tb.id)} current={tb.id === route.param} className={`${x.table} ${tb.round ? x.round : ''} ${o ? x.taken : ''}`}>
                  <strong>{tableName(tb.id)}</strong>
                  <span>{o ? money(totals(o).total) : 'فارغة'}</span>
                  <small>
                    {arCount(tb.seats, 'مقعد', 'مقعدان', 'مقاعد', 'مقعداً')}
                  </small>
                </Link>
              </li>
            );
          })}
        </ul>
        <section className={x.card} aria-live="polite">
          {!selected ? (
            <Empty icon="layers" title="اختر طاولة" hint="لفتحها أو نقل طلبها أو دمجه." />
          ) : (
            <div className={s.stack}>
              <div className={s.spread}>
                <h2>{tableName(selected.id)}</h2>
                <Tag t={order ? 'warn' : 'ok'}>{order ? 'مشغولة' : 'فارغة'}</Tag>
              </div>
              {order ? (
                <>
                  <p className={x.muted}>
                    منذ {arCount(Math.max(1, Math.round((Date.now() - order.at) / MIN)), 'دقيقة واحدة', 'دقيقتين', 'دقائق', 'دقيقة')}، طلب <span className={s.num}>#{order.no}</span>
                  </p>
                  <ul className={x.mini}>
                    {order.lines.map((l) => (
                      <li key={l.key}>
                        <span>
                          <b className={s.num}>{l.qty}×</b> {itemOf(l.item).name}
                        </span>
                        <span>{money(unitPrice(l) * l.qty)}</span>
                      </li>
                    ))}
                  </ul>
                  <button type="button" className={s.btnPrimary} onClick={() => open(selected.id)}>
                    أضف أصنافاً أو ادفع
                  </button>
                  <div className={x.pick}>
                    <label className={s.field}>
                      <span>انقل إلى طاولة فارغة</span>
                      <select className={s.input} value={moveTo} onChange={(e) => setMoveTo(e.target.value)}>
                        <option value="">اختر</option>
                        {tables.filter((t) => !openOn(t.id)).map((t) => (
                          <option key={t.id} value={t.id}>
                            {tableName(t.id)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button type="button" className={s.btn} disabled={!moveTo || !!openOn(moveTo)} onClick={move}>
                      انقل
                    </button>
                  </div>
                  <div className={x.pick}>
                    <label className={s.field}>
                      <span>ادمج مع طاولة مشغولة</span>
                      <select className={s.input} value={mergeWith} disabled={busy < 2} onChange={(e) => setMergeWith(e.target.value)}>
                        <option value="">{busy < 2 ? 'لا توجد طاولة أخرى مشغولة' : 'اختر'}</option>
                        {tables.filter((t) => t.id !== selected.id && openOn(t.id)).map((t) => (
                          <option key={t.id} value={t.id}>
                            {tableName(t.id)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button type="button" className={s.btn} disabled={!mergeWith || !openOn(mergeWith)} onClick={() => setConfirm(true)}>
                      ادمج
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p className={x.muted}>لا يوجد طلب على هذه الطاولة.</p>
                  <button type="button" className={s.btnPrimary} onClick={() => open(selected.id)}>
                    افتح الطاولة
                  </button>
                </>
              )}
            </div>
          )}
        </section>
      </div>
      {confirm && selected && (
        <Dialog title="دمج طاولتين" onClose={() => setConfirm(false)}>
          <p>
            ستنتقل أصناف {tableName(selected.id)} إلى {tableName(mergeWith)} في طلب واحد. لا يمكن فصلها بعد الدمج.
          </p>
          <div className={x.dialogActions}>
            <button type="button" className={s.btnPrimary} onClick={merge}>
              ادمج الطلبين
            </button>
            <button type="button" className={s.btn} onClick={() => setConfirm(false)}>
              تراجع
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

function Missing({ title, back, route }: { title: string; back: Page; route: Route }) {
  return (
    <div className={x.pageBody}>
      <header className={x.head}>
        <h1>{pageInfo[back].label}</h1>
      </header>
      <Empty
        icon="alert"
        title={title}
        action={
          <Link to={route.href(back)} go={() => route.go(back)} className={s.btn}>
            العودة إلى {pageInfo[back].label}
          </Link>
        }
      />
    </div>
  );
}

/* ───────── المطبخ ───────── */
function age(min: number): { tone: Tone; label: string } {
  if (min < 8) return { tone: 'ok', label: 'جديدة' };
  if (min < 15) return { tone: 'warn', label: 'متأخرة قليلاً' };
  return { tone: 'bad', label: 'متأخرة جداً' };
}

function Kitchen({ db, setDb, show, route }: { db: Db; setDb: SetDb; show: Show; route: Route }) {
  const [now, setNow] = useState(() => Date.now());
  const [live, setLive] = useState(true);
  useEffect(() => {
    if (!live) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [live]);
  const active = db.tickets.filter((t) => !t.done).sort((a, b) => a.at - b.at);
  const recent = db.tickets.filter((t) => t.done).sort((a, b) => b.done - a.done).slice(0, 5);
  const mark = (id: string, done: number) => setDb((d) => ({ ...d, tickets: d.tickets.map((t) => (t.id === id ? { ...t, done } : t)) }));

  return (
    <div className={x.pageBody}>
      <header className={x.head}>
        <h1>المطبخ</h1>
        <p>
          {active.length ? arCount(active.length, 'تذكرة واحدة', 'تذكرتان', 'تذاكر', 'تذكرة') : 'لا تذاكر'} قيد التحضير
        </p>
        <button type="button" className={s.btn} aria-pressed={!live} onClick={() => setLive((v) => !v)}>
          <Icon name={live ? 'pause' : 'play'} /> {live ? 'أوقف العدّادات' : 'شغّل العدّادات'}
        </button>
      </header>
      {active.length === 0 ? (
        <Empty
          icon="check"
          title="لا توجد تذاكر بانتظار التحضير"
          hint="كل طلب يُرسل من شاشة البيع يظهر هنا."
          action={
            <Link to={route.href('sale')} go={() => route.go('sale')} className={s.btn}>
              افتح شاشة البيع
            </Link>
          }
        />
      ) : (
        <ul className={x.rail}>
          {active.map((tk) => {
            const secs = Math.max(0, Math.floor((now - tk.at) / 1000));
            const a = age(secs / 60);
            return (
              <li key={tk.id} className={`${x.slip} ${x[`age_${a.tone}`] ?? ''}`}>
                <header>
                  <h2>
                    <span className={s.num}>#{tk.no}</span>
                  </h2>
                  <time className={s.num}>
                    {Math.floor(secs / 60)}:{String(secs % 60).padStart(2, '0')}
                  </time>
                </header>
                <div className={x.slipMeta}>
                  <span>
                    {tk.table ? tableName(tk.table) : typeLabel[tk.type]}
                    {tk.extra && '، إضافة'}
                  </span>
                  <Tag t={a.tone}>{a.label}</Tag>
                </div>
                <ul>
                  {tk.items.map((it, i) => (
                    <li key={i}>
                      <b className={s.num}>{it.qty}×</b>
                      <span>
                        {it.name}
                        {it.mods && <small>{it.mods}</small>}
                      </span>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  className={s.btnPrimary}
                  onClick={() => {
                    mark(tk.id, Date.now());
                    show(`الطلب #${tk.no} جاهز للتقديم`);
                  }}
                >
                  <Icon name="check" /> جاهز
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {recent.length > 0 && (
        <section className={x.card}>
          <h2>آخر ما سُلّم</h2>
          <ul className={x.mini}>
            {recent.map((tk) => (
              <li key={tk.id}>
                <span>
                  <b className={s.num}>#{tk.no}</b> {tk.table ? tableName(tk.table) : typeLabel[tk.type]}، {clock(tk.done)}
                </span>
                <button type="button" className={s.btn} onClick={() => mark(tk.id, 0)}>
                  أعده للتحضير
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/* ───────── الطلبات ───────── */
const statusInfo: Record<Order['status'], { tone: Tone; label: string }> = {
  open: { tone: 'warn', label: 'مفتوح' },
  paid: { tone: 'ok', label: 'مدفوع' },
  refunded: { tone: 'bad', label: 'مسترجع' },
};

function Orders({ db, setDb, show, route }: { db: Db; setDb: SetDb; show: Show; route: Route }) {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<Order['status'] | 'all'>('all');
  const [refunding, setRefunding] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [pending, run] = usePending();

  if (route.param) {
    const order = db.orders.find((o) => o.id === route.param);
    if (!order) return <Missing title="هذا الطلب غير موجود" back="orders" route={route} />;
    const st = statusInfo[order.status];
    const refund = (e: FormEvent) => {
      e.preventDefault();
      if (reason.trim().length < 3) return setError('اكتب سبب الاسترجاع (ثلاثة أحرف على الأقل).');
      run(() => {
        setDb((d) => ({
          ...d,
          orders: d.orders.map((o) => (o.id === order.id ? { ...o, status: 'refunded', refundedAt: Date.now(), refundReason: reason.trim() } : o)),
          tickets: d.tickets.filter((t) => t.orderId !== order.id || t.done),
        }));
        setRefunding(false);
        setReason('');
        show(`استُرجع ${money(totals(order).total)}`);
      });
    };
    return (
      <div className={x.pageBody}>
        <header className={x.head}>
          <Link to={route.href('orders')} go={() => route.go('orders')} className={s.btn}>
            <Icon name="arrowR" /> الطلبات
          </Link>
          <h1>
            طلب <span className={s.num}>#{order.no}</span>
          </h1>
          <Tag t={st.tone}>{st.label}</Tag>
        </header>
        <div className={x.detail}>
          <ReceiptSheet order={order} />
          <div className={s.stack}>
            {order.status === 'refunded' && <p className={x.card}>سبب الاسترجاع: {order.refundReason}</p>}
            {order.status === 'paid' && (
              <button type="button" className={s.btnDanger} onClick={() => setRefunding(true)}>
                <Icon name="refresh" /> استرجع الطلب كاملاً
              </button>
            )}
            {order.status === 'open' && (
              <button
                type="button"
                className={s.btnPrimary}
                onClick={() => {
                  setDb((d) => ({ ...d, table: order.table }));
                  route.go('sale');
                }}
              >
                أكمل الطلب في شاشة البيع
              </button>
            )}
          </div>
        </div>
        {refunding && (
          <Dialog title="استرجاع الطلب" onClose={() => !pending && setRefunding(false)}>
            <form className={s.stack} onSubmit={refund} noValidate>
              <p>
                سيُعاد <b>{money(totals(order).total)}</b> بنفس طرق الدفع ويُخصم من الوردية الحالية. لا يمكن التراجع.
              </p>
              <label className={s.field}>
                <span>سبب الاسترجاع</span>
                <input className={s.input} value={reason} aria-invalid={!!error} onChange={(e) => { setReason(e.target.value); setError(''); }} />
              </label>
              {error && (
                <p className={x.error} role="alert">
                  {error}
                </p>
              )}
              <div className={s.row}>
                <button type="submit" className={s.btnDanger} disabled={pending}>
                  {pending ? 'جارٍ الاسترجاع' : 'أكد الاسترجاع'}
                </button>
                <button type="button" className={s.btn} disabled={pending} onClick={() => setRefunding(false)}>
                  تراجع
                </button>
              </div>
            </form>
          </Dialog>
        )}
      </div>
    );
  }

  const q = query.trim().replace('#', '');
  const list = db.orders
    .filter((o) => status === 'all' || o.status === status)
    .filter((o) => !q || String(o.no).includes(q) || tableName(o.table).includes(q) || o.lines.some((l) => itemOf(l.item).name.includes(q)))
    .sort((a, b) => b.no - a.no);

  return (
    <div className={x.pageBody}>
      <header className={x.head}>
        <h1>الطلبات</h1>
        <label className={x.search}>
          <Icon name="search" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="رقم الطلب أو صنف أو طاولة" aria-label="ابحث في الطلبات" />
        </label>
      </header>
      <div className={x.chips} role="group" aria-label="حالة الطلب">
        {(['all', 'open', 'paid', 'refunded'] as const).map((k) => (
          <button type="button" key={k} aria-pressed={status === k} onClick={() => setStatus(k)}>
            {k === 'all' ? 'الكل' : statusInfo[k].label}
          </button>
        ))}
      </div>
      {list.length === 0 ? (
        <Empty
          icon="search"
          title="لا توجد طلبات مطابقة"
          action={
            <button type="button" className={s.btn} onClick={() => { setQuery(''); setStatus('all'); }}>
              امسح البحث والتصفية
            </button>
          }
        />
      ) : (
        <ul className={x.orderList}>
          {list.map((o) => (
            <li key={o.id}>
              <Link to={route.href('orders', o.id)} go={() => route.go('orders', o.id)} className={x.orderRow}>
                <b className={s.num}>#{o.no}</b>
                <span className={x.orderItems}>
                  {o.lines.map((l) => `${itemOf(l.item).name} ×${l.qty}`).join('، ')}
                  <small>
                    {o.table ? tableName(o.table) : typeLabel[o.type]}، {clock(o.paidAt || o.at)}
                  </small>
                </span>
                <Tag t={statusInfo[o.status].tone}>{statusInfo[o.status].label}</Tag>
                <strong>{money(totals(o).total)}</strong>
                <Icon name="chevL" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ───────── الوردية ───────── */
const notes = [500, 200, 100, 50, 10, 5, 1];

function shiftTotals(db: Db) {
  const sales: Record<Method, number> = { cash: 0, card: 0, wallet: 0 };
  const back: Record<Method, number> = { cash: 0, card: 0, wallet: 0 };
  let orders = 0;
  for (const o of db.orders) {
    const r = received(o);
    if (o.paidAt >= db.shiftStart && o.paidAt > 0) {
      orders++;
      for (const m of Object.keys(sales) as Method[]) sales[m] = round2(sales[m] + r[m]);
    }
    if (o.refundedAt >= db.shiftStart && o.refundedAt > 0) for (const m of Object.keys(back) as Method[]) back[m] = round2(back[m] + r[m]);
  }
  const gross = round2(sales.cash + sales.card + sales.wallet);
  const refunds = round2(back.cash + back.card + back.wallet);
  return { sales, back, orders, gross, refunds, expected: round2(db.float + sales.cash - back.cash) };
}

const diffInfo = (d: number): { tone: Tone; label: string } =>
  d === 0 ? { tone: 'ok', label: 'مطابق' } : d < 0 ? { tone: 'bad', label: 'عجز' } : { tone: 'warn', label: 'زيادة' };

function ShiftPage({ db, setDb, show }: { db: Db; setDb: SetDb; show: Show }) {
  const [counts, setCounts] = useState<Record<number, string>>({});
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [pending, run] = usePending();
  const t = shiftTotals(db);
  const entered = notes.some((n) => (counts[n] ?? '') !== '');
  const counted = notes.reduce((a, n) => a + n * Number(counts[n] || 0), 0);
  const diff = round2(counted - t.expected);
  const info = diffInfo(diff);
  const openCount = db.orders.filter((o) => o.status === 'open').length;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!entered) return setError('عُدّ النقد في الدرج أولاً بإدخال عدد كل فئة.');
    if (diff !== 0 && note.trim().length < 3) return setError(`يوجد ${info.label}. اكتب سببه قبل الإغلاق.`);
    setConfirm(true);
  };
  const close = () =>
    run(() => {
      const now = Date.now();
      setDb((d) => ({
        ...d,
        shifts: [{ id: uid(), start: d.shiftStart, end: now, expected: t.expected, counted, note: note.trim() }, ...d.shifts],
        shiftStart: now,
        float: counted,
      }));
      setCounts({});
      setNote('');
      setConfirm(false);
      show('أُغلقت الوردية وبدأت وردية جديدة');
    }, 800);

  return (
    <div className={x.pageBody}>
      <header className={x.head}>
        <h1>الوردية</h1>
        <p>
          بدأت <span className={s.num}>{clock(db.shiftStart)}</span>، الكاشير نورة القحطاني
        </p>
      </header>
      <div className={x.detail}>
        <div className={x.paper}>
          <div className={x.paperHead}>
            <strong>ملخص الوردية</strong>
            <span>
              {t.orders ? arCount(t.orders, 'طلب مدفوع واحد', 'طلبان مدفوعان', 'طلبات مدفوعة', 'طلباً مدفوعاً') : 'لا طلبات مدفوعة'}
            </span>
          </div>
          <dl className={x.sums}>
            {(Object.keys(methodLabel) as Method[]).map((m) => (
              <div key={m}>
                <dt>مبيعات {methodLabel[m]}</dt>
                <dd>{money(t.sales[m])}</dd>
              </div>
            ))}
            <div>
              <dt>المرتجعات</dt>
              <dd>{money(t.refunds)}</dd>
            </div>
            <div className={x.grand}>
              <dt>صافي المبيعات</dt>
              <dd>{money(round2(t.gross - t.refunds))}</dd>
            </div>
            <div>
              <dt>ضريبة 15% ضمنها</dt>
              <dd>{money(round2(((t.gross - t.refunds) * 15) / 115))}</dd>
            </div>
            <div>
              <dt>رصيد الافتتاح</dt>
              <dd>{money(db.float)}</dd>
            </div>
            <div className={x.grand}>
              <dt>النقد المتوقع في الدرج</dt>
              <dd>{money(t.expected)}</dd>
            </div>
          </dl>
        </div>

        <form className={x.card} onSubmit={submit} noValidate>
          <h2>عدّ النقد</h2>
          <ul className={x.count}>
            {notes.map((n) => (
              <li key={n}>
                <label htmlFor={`nq-${n}`}>
                  فئة <span className={s.num}>{n}</span>
                </label>
                <input
                  id={`nq-${n}`}
                  className={s.input}
                  inputMode="numeric"
                  value={counts[n] ?? ''}
                  placeholder="0"
                  onChange={(e) => {
                    const v = e.target.value.replace(/\D/g, '').slice(0, 4);
                    setCounts((c) => ({ ...c, [n]: v }));
                    setError('');
                  }}
                />
                <span>{money(n * Number(counts[n] || 0))}</span>
              </li>
            ))}
          </ul>
          <div className={x.result} aria-live="polite">
            <span>
              المعدود <b>{money(counted)}</b>
            </span>
            {entered && (
              <span>
                <Tag t={info.tone}>{info.label}</Tag> {diff !== 0 && <b>{money(Math.abs(diff))}</b>}
              </span>
            )}
          </div>
          <label className={s.field}>
            <span>ملاحظة {entered && diff !== 0 ? '(مطلوبة)' : '(اختياري)'}</span>
            <input className={s.input} value={note} onChange={(e) => { setNote(e.target.value); setError(''); }} />
          </label>
          {error && (
            <p className={x.error} role="alert">
              {error}
            </p>
          )}
          <button type="submit" className={s.btnPrimary}>
            أغلق الوردية
          </button>
        </form>
      </div>

      <section className={x.card}>
        <h2>الورديات المغلقة</h2>
        {db.shifts.length === 0 ? (
          <Empty icon="wallet" title="لم تُغلق أي وردية بعد" />
        ) : (
          <ul className={x.mini}>
            {db.shifts.map((sh) => {
              const d = round2(sh.counted - sh.expected);
              return (
                <li key={sh.id}>
                  <span>
                    {clock(sh.start)} إلى {clock(sh.end)}، المعدود {money(sh.counted)}
                    {sh.note && <small>{sh.note}</small>}
                  </span>
                  <Tag t={diffInfo(d).tone}>
                    {diffInfo(d).label} {d !== 0 && money(Math.abs(d))}
                  </Tag>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {confirm && (
        <Dialog title="إغلاق الوردية" onClose={() => !pending && setConfirm(false)}>
          <p>
            المعدود <b>{money(counted)}</b> ({info.label}). سيصبح رصيد افتتاح الوردية التالية.
            {openCount > 0 && ` الطلبات المفتوحة (${openCount}) ستنتقل إلى الوردية التالية.`}
          </p>
          <div className={x.dialogActions}>
            <button type="button" className={s.btnPrimary} disabled={pending} onClick={close}>
              {pending ? 'جارٍ الإغلاق' : 'أكد الإغلاق'}
            </button>
            <button type="button" className={s.btn} disabled={pending} onClick={() => setConfirm(false)}>
              تراجع
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

export default function Nuqta() {
  const route = useRoute('nuqta', pages, 'sale');
  const { page, go, href } = route;
  const [db, setDb] = usePersisted<Db>('nuqta:db', seed);
  const [toast, show] = useToast();
  useTitle(`${pageInfo[page].label} — نقطة`);
  const cooking = db.tickets.filter((t) => !t.done).length;
  const props = { db, setDb, show, route };

  return (
    <div className={x.theme}>
      <nav className={x.nav} aria-label="أقسام نقطة البيع">
        <div className={x.brand} aria-hidden="true">
          <i />
          نقطة
        </div>
        {pages.map((p) => (
          <Link key={p} to={href(p)} go={() => go(p)} current={p === page} className={x.navItem}>
            <span className={x.navIcon}>
              <Icon name={pageInfo[p].icon} size={22} />
              {p === 'kitchen' && cooking > 0 && <b>{cooking}</b>}
            </span>
            <span>{pageInfo[p].label}</span>
          </Link>
        ))}
      </nav>
      <main className={x.main}>
        {page === 'sale' && <Sale {...props} />}
        {page === 'tables' && <Tables {...props} />}
        {page === 'kitchen' && <Kitchen {...props} />}
        {page === 'orders' && <Orders {...props} />}
        {page === 'shift' && <ShiftPage db={db} setDb={setDb} show={show} />}
      </main>
      <Toast toast={toast} />
    </div>
  );
}
