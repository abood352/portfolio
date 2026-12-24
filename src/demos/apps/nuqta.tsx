import '@fontsource/almarai/400.css';
import '@fontsource/almarai/700.css';
import '@fontsource/readex-pro/500.css';
import '@fontsource/readex-pro/600.css';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { arCount, gDate, sar, timeLabel, usePending } from '../gulf';
import { Icon } from '../icons';
import { uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, type Tone } from '../ui';
import x from './nuqta.module.css';

/* ───────── Menu ───────── */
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
  cat: string;
  groups?: ModGroup[];
  out?: boolean;
}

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

const sampleMenu: Item[] = [
  { id: 'b1', name: 'برغر الركن', price: 28, cat: 'برغر', groups: [size, burgerExtras] },
  { id: 'b2', name: 'برغر دجاج مقرمش', price: 24, cat: 'برغر', groups: [size, burgerExtras] },
  { id: 'b3', name: 'برغر فطر وجبن', price: 31, cat: 'برغر', groups: [size, burgerExtras] },
  { id: 'g1', name: 'شيش طاووق', price: 34, cat: 'مشويات', groups: [grillExtras] },
  { id: 'g2', name: 'كباب لحم', price: 39, cat: 'مشويات', groups: [grillExtras] },
  { id: 'g3', name: 'مشاوي مشكلة لشخص (كباب، أوصال، طاووق) مع خبز وثومية', price: 63.5, cat: 'مشويات', groups: [grillExtras] },
  { id: 's1', name: 'بطاطس مقلية', price: 11, cat: 'مقبلات', groups: [size] },
  { id: 's2', name: 'سلطة فتوش', price: 16, cat: 'مقبلات' },
  { id: 's3', name: 'حمص بالطحينة', price: 13, cat: 'مقبلات' },
  { id: 'd1', name: 'ليمون بالنعناع', price: 14, cat: 'مشروبات', groups: [ice] },
  { id: 'd2', name: 'كولا علبة', price: 5.5, cat: 'مشروبات', groups: [ice] },
  { id: 'd3', name: 'ماء 330 مل', price: 1.5, cat: 'مشروبات' },
  { id: 'w1', name: 'كنافة بالقشطة', price: 19, cat: 'حلويات' },
  { id: 'w2', name: 'أم علي', price: 17, cat: 'حلويات', out: true },
];
const allMods = (item: Item) => item.groups?.flatMap((g) => g.options) ?? [];

/* ───────── Data ───────── */
type Method = 'cash' | 'card' | 'wallet';
const methodLabel: Record<Method, string> = { cash: 'كاش', card: 'مدى', wallet: 'STC Pay' };
type OrderType = 'dine' | 'takeaway';
const typeLabel: Record<OrderType, string> = { dine: 'محلي', takeaway: 'سفري' };

interface Line {
  key: string;
  item: string;
  // name, unit price and modifier text are copied at the time of sale
  name: string;
  price: number;
  modLabel: string;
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
  inv: number;
  cashier: string;
}
interface Ticket {
  id: string;
  orderId: string;
  no: number;
  table: string | null;
  type: OrderType;
  items: { name: string; qty: number; mods: string }[];
  extra: boolean;
  cancel?: string;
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
interface Settings {
  name: string;
  vatNo: string;
  address: string;
  cashier: string;
}
interface Db {
  menu: Item[];
  settings: Settings;
  inv: number;
  openId: string | null;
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
  { id: 't1', n: 1, seats: 2, round: true, family: false },
  { id: 't2', n: 2, seats: 2, round: true, family: false },
  { id: 't3', n: 3, seats: 4, round: false, family: false },
  { id: 't4', n: 4, seats: 4, round: false, family: false },
  { id: 't5', n: 5, seats: 6, round: false, family: false },
  { id: 't6', n: 6, seats: 4, round: false, family: false },
  { id: 't7', n: 7, seats: 2, round: true, family: true },
  { id: 't8', n: 8, seats: 8, round: false, family: true },
  { id: 't9', n: 9, seats: 4, round: true, family: true },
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
  inv: 0,
  cashier: '',
});

const round2 = (n: number) => Math.round(n * 100) / 100;
const money = (n: number) => sar(round2(n), 2);
const invText = (n: number) => `INV-${String(n).padStart(6, '0')}`;
const unitPrice = (l: Line) => l.price;
const modText = (l: Line) => [l.modLabel, l.note].filter(Boolean).join('، ');
function makeLine(item: Item, mods: string[] = [], note = '', qty = 1, sent = false): Line {
  const picked = allMods(item).filter((m) => mods.includes(m.id));
  return {
    key: uid(),
    item: item.id,
    name: item.name,
    price: round2(item.price + picked.reduce((a, m) => a + m.price, 0)),
    modLabel: picked.filter((m) => m.id !== 'reg').map((m) => m.label).join('، '),
    qty,
    mods,
    note,
    sent,
  };
}
function totals(o: Order) {
  const sub = o.lines.reduce((a, l) => a + unitPrice(l) * l.qty, 0);
  const off = round2(Math.min(sub, o.discount.kind === 'pct' ? (sub * o.discount.value) / 100 : Math.min(o.discount.value, sub * 0.5)));
  const total = round2(sub - off);
  return { sub, off, total, vat: round2((total * 15) / 115), count: o.lines.reduce((a, l) => a + l.qty, 0) };
}
/** Net amount per method for a paid order (change comes out of cash). */
function received(o: Order): Record<Method, number> {
  const r = { cash: 0, card: 0, wallet: 0 };
  for (const p of o.payments) r[p.method] += p.amount;
  r.cash = round2(r.cash - o.change);
  return r;
}

const MIN = 60_000;
const DAY = 24 * 60 * MIN;
function seed(): Db {
  const now = Date.now();
  const cashier = 'نورة القحطاني';
  const line = (id: string, qty = 1, mods: string[] = [], note = '') => makeLine(sampleMenu.find((m) => m.id === id) ?? sampleMenu[0], mods, note, qty, true);
  const paid = (no: number, ago: number, lines: Line[], method: Method, table: string | null = null, pct = 0): Order => {
    const o: Order = { ...blank(table), id: `o${no}`, no, lines, discount: { kind: 'pct', value: pct }, status: 'paid', at: now - ago * MIN, paidAt: now - (ago - 2) * MIN, inv: no + 3772, cashier };
    return { ...o, payments: [{ method, amount: totals(o).total }] };
  };
  const open = (no: number, ago: number, table: string, lines: Line[]): Order => ({ ...blank(table), id: `o${no}`, no, lines, at: now - ago * MIN });
  const split = paid(1045, 34, [line('b1', 1, ['big', 'cheese'], 'الصوص على جنب'), line('s1', 1, ['reg'])], 'card');
  split.payments = [
    { method: 'card', amount: 30 },
    { method: 'cash', amount: round2(totals(split).total - 30) },
  ];
  const cash = paid(1044, 71, [line('g2', 2), line('s3', 1, [], 'حساسية سمسم'), line('d2', 2)], 'cash', 't2');
  cash.payments = [{ method: 'cash', amount: 200 }];
  cash.change = round2(200 - totals(cash).total);
  const refunded: Order = { ...paid(1042, 160, [line('g2', 1), line('d1', 1)], 'cash'), status: 'refunded', refundedAt: now - 140 * MIN, refundReason: 'الكباب ما استوى' };
  const orders: Order[] = [
    open(1048, 3, 't7', [line('b2', 2, ['reg'], 'الصوص على جنب'), line('d1', 2)]),
    open(1047, 7, 't3', [line('g3', 1, ['garlic'], 'حساسية سمسم'), line('s2'), line('d3', 3)]),
    open(1046, 23, 't5', [line('g1', 3), line('g2', 2), line('d2', 4)]),
    split,
    cash,
    paid(1043, 118, [line('b3', 2, ['reg']), line('w1', 2)], 'wallet', null, 10),
    refunded,
    paid(1041, 232, [line('g3', 2), line('s2', 2), line('w1', 2)], 'card', 't8'),
  ];
  const tickets: Ticket[] = orders.map((o) => ({ ...ticketFor(o, o.lines, o.at, false), done: o.status === 'open' ? 0 : o.paidAt + 9 * MIN }));
  const shift = (days: number, expected: number, diff: number, note = ''): Shift => ({
    id: `sh${days}`,
    start: now - days * DAY - 8 * 60 * MIN,
    end: now - days * DAY,
    expected,
    counted: round2(expected + diff),
    note,
  });
  const shifts = [shift(1, 494, -7, 'باقي زائد رجع لطاولة 4'), shift(2, 1287.25, 0), shift(4, 942.5, 10, 'بقشيش دخل الدرج'), shift(7, 1105.75, -3.5, 'فكة ناقصة')];
  const settings = { name: 'مطعم ركن الياسمين', vatNo: '300000000000003', address: 'الرياض، حي الياسمين', cashier };
  return { menu: sampleMenu, settings, inv: 4818, openId: null, orders, tickets, draft: blank(), table: null, seq: 1049, shiftStart: now - 300 * MIN, float: 487, shifts };
}
function ticketFor(o: Order, lines: Line[], at: number, extra: boolean): Ticket {
  return {
    id: uid(),
    orderId: o.id,
    no: o.no,
    table: o.table,
    type: o.type,
    items: lines.map((l) => ({ name: l.name, qty: l.qty, mods: modText(l) })),
    extra,
    at,
    done: 0,
  };
}

/* ───────── Order logic ───────── */
const currentOrder = (db: Db) =>
  db.table
    ? (db.orders.find((o) => o.status === 'open' && o.table === db.table) ?? blank(db.table))
    : (db.orders.find((o) => o.status === 'open' && o.id === db.openId) ?? db.draft);

/** Stores an order where it belongs: the counter draft, or the orders list once it has a table or was sent. */
function putOrder(db: Db, o: Order): Db {
  const exists = db.orders.some((v) => v.id === o.id);
  if (!o.table && !exists) return { ...db, draft: o };
  if (!o.lines.length) return { ...db, openId: db.openId === o.id ? null : db.openId, orders: db.orders.filter((v) => v.id !== o.id) };
  return { ...db, orders: exists ? db.orders.map((v) => (v.id === o.id ? o : v)) : [o, ...db.orders] };
}

/** Moves an open order to a table, merging if the table is taken. */
function moveOrder(db: Db, from: Order, to: string): Db {
  if (from.table === to) return { ...db, table: to };
  const target = db.orders.find((o) => o.status === 'open' && o.table === to);
  const base: Db = {
    ...db,
    orders: db.orders.filter((o) => o.id !== from.id),
    draft: from.id === db.draft.id ? blank() : db.draft,
    openId: null,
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

/** Sends unsent lines to the kitchen and numbers the order if needed. */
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

const pages = ['sale', 'tables', 'kitchen', 'orders', 'shift', 'setup'] as const;
type Page = (typeof pages)[number];
const pageInfo: Record<Page, { label: string }> = {
  sale: { label: 'البيع' },
  tables: { label: 'الطاولات' },
  kitchen: { label: 'المطبخ' },
  orders: { label: 'الطلبات' },
  shift: { label: 'الوردية' },
  setup: { label: 'إعداد المطعم' },
};
type Route = ReturnType<typeof useRoute<Page>>;

const clock = (ms: number) => {
  const d = new Date(ms);
  return timeLabel(d.getHours() * 60 + d.getMinutes());
};

const dayText = (ms: number) => gDate(new Date(ms).toISOString());
const minutesSince = (ms: number) => Math.max(1, Math.round((Date.now() - ms) / MIN));

/** Prints a copy of one receipt or report on an 80mm roll, nothing else on the page. */
function printSlip(el: HTMLElement | null) {
  if (!el) return;
  document.querySelectorAll(`.${x.printRoot}`).forEach((n) => n.remove());
  const box = document.createElement('div');
  box.className = `${x.theme} ${x.printRoot}`;
  box.dir = 'rtl';
  const page = document.createElement('style');
  page.textContent = '@page { size: 80mm auto; margin: 4mm; }';
  box.append(page, el.cloneNode(true));
  document.body.append(box);
  window.addEventListener('afterprint', () => box.remove(), { once: true });
  window.print();
}

function PrintButton({ target }: { target: { current: HTMLDivElement | null } }) {
  return (
    <button type="button" className={`${x.btn} ${x.printBtn}`} onClick={() => printSlip(target.current)}>
      اطبع
    </button>
  );
}

/** Status as plain coloured text. */
function Label({ t, children }: { t: Tone; children: ReactNode }) {
  return <span className={`${x.label} ${x[t]}`}>{children}</span>;
}

function Blank({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className={x.blank}>
      <p>{title}</p>
      {action}
    </div>
  );
}

/* ───────── Receipt ───────── */
function ReceiptSheet({ order, settings, sheet }: { order: Order; settings: Settings; sheet?: { current: HTMLDivElement | null } }) {
  const t = totals(order);
  return (
    <div className={x.paper} ref={sheet}>
      <div className={x.paperHead}>
        <strong>{settings.name}</strong>
        <span>{settings.address}</span>
        <span>
          الرقم الضريبي <span className={x.num}>{settings.vatNo}</span>
        </span>
        {order.inv > 0 && (
          <>
            <b>فاتورة ضريبية مبسطة</b>
            <span className={x.num}>{invText(order.inv)}</span>
          </>
        )}
        <span>
          طلب <b className={x.num}>#{order.no}</b>، {typeLabel[order.type]}
          {order.table && `، ${tableName(order.table)}`}
        </span>
        <span>
          {dayText(order.paidAt || order.at)}، <span className={x.num}>{clock(order.paidAt || order.at)}</span>
        </span>
        <span>الكاشير {order.cashier || settings.cashier}</span>
      </div>
      <ul className={x.paperLines}>
        {order.lines.map((l) => (
          <li key={l.key}>
            <span>
              <b className={x.num}>{l.qty}×</b> {l.name}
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

/* ───────── Sale dialogs ───────── */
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
        className={x.stack}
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
        <label className={x.field}>
          <span>ملاحظة للمطبخ (اختياري)</span>
          <input className={x.input} value={note} maxLength={60} onChange={(e) => setNote(e.target.value)} />
        </label>
        <div className={x.row}>
          <button type="submit" className={x.btnPrimary}>
            أضف {money(price)}
          </button>
          <button type="button" className={x.btn} onClick={onClose}>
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
    const n = Number(latin(value));
    if (!value.trim() || !Number.isFinite(n) || n < 0) return setError('أدخل رقماً صفراً أو أكبر.');
    if (kind === 'pct' && n > 50) return setError('أقصى خصم مسموح للكاشير 50%.');
    if (kind === 'amt' && n > sub * 0.5) return setError('أقصى خصم مسموح للكاشير 50%.');
    onApply({ kind, value: n });
  };
  return (
    <Dialog title="خصم على الطلب" onClose={onClose}>
      <form className={x.stack} onSubmit={submit} noValidate>
        <div className={x.seg} role="group" aria-label="نوع الخصم">
          {(['pct', 'amt'] as const).map((k) => (
            <button type="button" key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>
              {k === 'pct' ? 'نسبة %' : 'مبلغ ثابت'}
            </button>
          ))}
        </div>
        <label className={x.field}>
          <span>{kind === 'pct' ? 'النسبة المئوية' : 'المبلغ بالريال'}</span>
          <input
            className={x.input}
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
        <div className={x.row}>
          <button type="submit" className={x.btnPrimary}>
            طبّق
          </button>
          <button type="button" className={x.btn} onClick={() => onApply({ kind: 'pct', value: 0 })}>
            أزل الخصم
          </button>
          <button type="button" className={x.btn} onClick={onClose}>
            إلغاء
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

  const collect = () => run(() => onPaid(parts, change), 900);
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e) => {
    if (pending || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^[0-9.]$/.test(e.key) && left > 0) press(e.key);
    else if (e.key === 'Backspace' && left > 0) press('del');
    else if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) {
      if (left > 0) add(typed ? Number(typed) : left);
      else collect();
    } else return;
    e.preventDefault();
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <Dialog title="الدفع" onClose={() => !pending && onClose()}>
      <div className={x.stack}>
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
            <div className={x.seg} role="group" aria-label="طريقة الدفع">
              {(Object.keys(methodLabel) as Method[]).map((m) => (
                <button type="button" key={m} aria-pressed={method === m} onClick={() => setMethod(m)}>
                  {methodLabel[m]}
                </button>
              ))}
            </div>
            <output className={x.typed} aria-label="المبلغ المدخل">
              <span className={x.num}>{typed || left.toFixed(2)}</span> ر.س
            </output>
            <div className={x.pad}>
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'del'].map((k) => (
                <button type="button" key={k} onClick={() => press(k)} aria-label={k === 'del' ? 'احذف رقماً' : k === '.' ? 'فاصلة عشرية' : k}>
                  {k === 'del' ? '⌫' : k}
                </button>
              ))}
            </div>
            {method === 'cash' && (
              <div className={x.row}>
                {[50, 100, 200, 500].map((v) => (
                  <button type="button" key={v} className={`${x.btn} ${x.quick}`} onClick={() => add(v)}>
                    <span className={x.num}>{v}</span>
                  </button>
                ))}
              </div>
            )}
            <button type="button" className={x.btn} onClick={() => add(typed ? Number(typed) : left)}>
              سجّل دفعة {methodLabel[method]}
            </button>
          </>
        )}
        {error && (
          <p className={x.error} role="alert">
            {error}
          </p>
        )}
        <button type="button" className={`${x.btnPrimary} ${x.big}`} disabled={left > 0 || pending} onClick={collect}>
          {pending ? 'جارٍ التحصيل' : 'تحصيل'}
        </button>
      </div>
    </Dialog>
  );
}

/* ───────── Sale ───────── */
type SaleModal = { kind: 'mods'; item: Item } | { kind: 'discount' } | { kind: 'pay' } | { kind: 'done'; order: Order } | { kind: 'clear' } | { kind: 'merge'; table: string } | { kind: 'void'; line: Line };

function Sale({ db, setDb, show, route }: { db: Db; setDb: SetDb; show: Show; route: Route }) {
  const [cat, setCat] = useState('all');
  const [query, setQuery] = useState('');
  const [modal, setModal] = useState<SaleModal | null>(null);
  const receipt = useRef<HTMLElement>(null);
  const slip = useRef<HTMLDivElement>(null);
  const [reason, setReason] = useState('');
  const cats = [...new Set(db.menu.map((m) => m.cat))];
  const order = currentOrder(db);
  const t = totals(order);
  const unsent = order.lines.some((l) => !l.sent);
  const sentLines = order.lines.filter((l) => l.sent);
  const sentAt = db.tickets.reduce((a, tk) => (tk.orderId === order.id && !tk.cancel ? Math.max(a, tk.at) : a), 0);
  const list = db.menu.filter((m) => (cat === 'all' || m.cat === cat) && m.name.includes(query.trim()));

  const change = (fn: (o: Order) => Order) => setDb((d) => putOrder(d, fn(currentOrder(d))));
  const add = (item: Item, mods: string[], note: string) =>
    setDb((d) => {
      const o = currentOrder(d);
      const same = o.lines.find((l) => !l.sent && l.item === item.id && l.note === note && [...l.mods].sort().join() === [...mods].sort().join());
      const lines = same
        ? o.lines.map((l) => (l.key === same.key ? { ...l, qty: l.qty + 1 } : l))
        : [...o.lines, makeLine(item, mods, note)];
      const fresh = !o.lines.length && !!o.table;
      const next = { ...o, lines, at: o.lines.length ? o.at : Date.now(), no: fresh ? d.seq : o.no };
      return putOrder(fresh ? { ...d, seq: d.seq + 1 } : d, next);
    });
  const setQty = (key: string, delta: number) =>
    change((o) => {
      const lines = o.lines.flatMap((l) => (l.key !== key ? [l] : l.qty + delta > 0 ? [{ ...l, qty: l.qty + delta }] : []));
      return { ...o, lines, discount: lines.length ? o.discount : { kind: 'pct', value: 0 } };
    });

  const chooseTable = (id: string) => {
    if (id && !order.table && order.lines.length && db.orders.some((o) => o.status === 'open' && o.table === id)) return setModal({ kind: 'merge', table: id });
    setDb((d) => {
      const o = currentOrder(d);
      if (id) return o.table ? { ...d, table: id } : moveOrder(d, o, id);
      return { ...d, table: null, openId: null };
    });
  };
  const setType = (type: OrderType) => {
    if (type === 'takeaway' && order.table) return setDb((d) => ({ ...d, table: null, openId: null, draft: { ...d.draft, type } }));
    change((o) => ({ ...o, type }));
  };

  const send = () => {
    const no = order.no || db.seq;
    setDb((d) => {
      const o = currentOrder(d);
      const res = sendToKitchen(d, o);
      if (res.order.table) return putOrder(res.db, res.order);
      // a sent counter order is parked in the orders list and the counter is freed
      return {
        ...res.db,
        orders: [res.order, ...res.db.orders.filter((v) => v.id !== res.order.id)],
        draft: o.id === d.draft.id ? blank() : d.draft,
        openId: null,
      };
    });
    show(`أُرسل #${no} للمطبخ`);
  };

  const voidLine = (line: Line) => {
    const why = reason.trim();
    if (why.length < 3) return show('اكتب سبب الإلغاء', 'err');
    setDb((d) => {
      const o = currentOrder(d);
      const lines = o.lines.filter((l) => l.key !== line.key);
      const next = putOrder(d, { ...o, lines, discount: lines.length ? o.discount : { kind: 'pct', value: 0 } });
      const notice: Ticket = { ...ticketFor(o, [line], Date.now(), false), cancel: why };
      return { ...next, tickets: [...next.tickets, notice] };
    });
    setModal(null);
    show(`أُلغي صنف من #${order.no}`);
  };

  const pay = (payments: Payment[], cashBack: number) => {
    const sent = sendToKitchen(db, order);
    const done: Order = { ...sent.order, inv: db.inv, cashier: db.settings.cashier, status: 'paid', paidAt: Date.now(), payments, change: cashBack };
    setDb(() => ({
      ...sent.db,
      orders: [done, ...sent.db.orders.filter((o) => o.id !== done.id)],
      draft: order.id === db.draft.id ? blank() : sent.db.draft,
      table: null,
      openId: null,
      inv: db.inv + 1,
    }));
    setModal({ kind: 'done', order: done });
  };

  return (
    <div className={x.sale}>
      <section className={x.menu} aria-label="القائمة">
        <header className={x.head}>
          <h1>البيع</h1>
          <Link to={route.href('setup')} go={() => route.go('setup')} className={`${x.btn} ${x.setupLink}`}>
            إعداد المطعم
          </Link>
          <label className={x.search}>
            <Icon name="search" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث عن صنف" aria-label="ابحث عن صنف" />
          </label>
        </header>
        <div className={x.chips} role="group" aria-label="التصنيفات">
          {['all', ...cats].map((c) => (
            <button type="button" key={c} aria-pressed={cat === c} onClick={() => setCat(c)}>
              {c === 'all' ? 'الكل' : c}
            </button>
          ))}
        </div>
        {list.length === 0 ? (
          <Blank
            title="لا يوجد صنف بهذا الاسم"
            action={
              <button type="button" className={x.btn} onClick={() => { setQuery(''); setCat('all'); }}>
                امسح البحث
              </button>
            }
          />
        ) : (
          <div className={x.priceList}>
            {cats
              .filter((c) => list.some((m) => m.cat === c))
              .map((c) => (
                <section key={c} className={x.catGroup}>
                  <h2>{c}</h2>
                  <ul>
                    {list
                      .filter((m) => m.cat === c)
                      .map((m) => {
                        const qty = order.lines.reduce((a, l) => a + (l.item === m.id ? l.qty : 0), 0);
                        return (
                          <li key={m.id}>
                            <button type="button" className={x.priceRow} disabled={m.out} onClick={() => (m.groups ? setModal({ kind: 'mods', item: m }) : add(m, [], ''))}>
                              <span>{m.name}</span>
                              {qty > 0 ? (
                                <b className={x.inOrder}>
                                  {qty}×<span className={x.sr}> في الطلب</span>
                                </b>
                              ) : (
                                <span />
                              )}
                              <span className={x.price}>{m.out ? 'خلص' : money(m.price)}</span>
                            </button>
                          </li>
                        );
                      })}
                  </ul>
                </section>
              ))}
          </div>
        )}
      </section>

      <aside className={x.ticketPane} ref={receipt} aria-label="الطلب الحالي">
        <div className={x.cartHead}>
          <h2>
            {order.no ? (
              <>
                طلب <span className={x.num}>#{order.no}</span>
              </>
            ) : (
              'طلب جديد'
            )}
          </h2>
          {db.openId && !order.table && (
            <button type="button" className={x.btn} onClick={() => setDb((d) => ({ ...d, openId: null }))}>
              طلب جديد
            </button>
          )}
          <div className={x.seg} role="group" aria-label="نوع الطلب">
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
            <select className={x.input} value={order.table ?? ''} onChange={(e) => chooseTable(e.target.value)}>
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
            <p className={x.blankRoll}>لا أصناف</p>
          ) : (
            <>
              {sentLines.length > 0 && (
                <>
                  <ul className={x.cartLines} aria-label="أصناف في المطبخ">
                    {sentLines.map((l) => (
                      <li key={l.key}>
                        <span className={x.qty}>{l.qty}×</span>
                        <div className={x.lineName}>
                          <span>{l.name}</span>
                          {modText(l) && <small>{modText(l)}</small>}
                          <button
                            type="button"
                            className={x.voidBtn}
                            onClick={() => {
                              setReason('');
                              setModal({ kind: 'void', line: l });
                            }}
                          >
                            إلغاء صنف
                          </button>
                        </div>
                        <span className={x.amount}>{money(unitPrice(l) * l.qty)}</span>
                      </li>
                    ))}
                  </ul>
                  <p className={x.tear}>
                    <span>
                      أُرسل للمطبخ{sentAt > 0 && <> {clock(sentAt)}</>}
                    </span>
                  </p>
                </>
              )}
              <ul className={x.cartLines}>
                {order.lines
                  .filter((l) => !l.sent)
                  .map((l) => (
                    <li key={l.key}>
                      <span className={x.qty}>{l.qty}×</span>
                      <div className={x.lineName}>
                        <span>{l.name}</span>
                        {modText(l) && <small>{modText(l)}</small>}
                        <div className={x.stepper}>
                          <button type="button" onClick={() => setQty(l.key, 1)} aria-label={`زد ${l.name}`}>
                            <Icon name="plus" />
                          </button>
                          <button type="button" onClick={() => setQty(l.key, -1)} aria-label={`أنقص ${l.name}`}>
                            <Icon name={l.qty === 1 ? 'trash' : 'minus'} />
                          </button>
                        </div>
                      </div>
                      <span className={x.amount}>{money(unitPrice(l) * l.qty)}</span>
                    </li>
                  ))}
              </ul>
            </>
          )}
          <dl className={x.sums}>
            <div>
              <dt>المجموع</dt>
              <dd>{money(t.sub)}</dd>
            </div>
            {t.off > 0 && (
              <div>
                <dt>الخصم {order.discount.kind === 'pct' && <span className={x.num}>{order.discount.value}%</span>}</dt>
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
          <button type="button" className={x.btn} disabled={!t.count} onClick={() => setModal({ kind: 'discount' })}>
            خصم
          </button>
          <button type="button" className={x.btn} disabled={!unsent} onClick={send}>
            أرسل
          </button>
          <button type="button" className={x.btnDanger} disabled={!t.count || order.lines.some((l) => l.sent)} onClick={() => setModal({ kind: 'clear' })}>
            أفرغ
          </button>
          <button type="button" className={`${x.btnPrimary} ${x.big} ${x.payBtn}`} disabled={!t.count} onClick={() => setModal({ kind: 'pay' })}>
            حصّل {money(t.total)}
          </button>
        </div>
      </aside>

      {t.count > 0 && (
        <div className={x.mobileBar}>
          <button type="button" className={x.btn} onClick={() => receipt.current?.scrollIntoView({ block: 'start' })}>
            الإيصال (<span className={x.num}>{t.count}</span>)
          </button>
          <button type="button" className={x.btnPrimary} onClick={() => setModal({ kind: 'pay' })}>
            حصّل {money(t.total)}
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
            <button type="button" className={x.btnDanger} onClick={() => { change((o) => ({ ...o, lines: [], discount: { kind: 'pct', value: 0 } })); setModal(null); }}>
              أفرغ الطلب
            </button>
            <button type="button" className={x.btn} onClick={() => setModal(null)}>
              إلغاء
            </button>
          </div>
        </Dialog>
      )}
      {modal?.kind === 'merge' && (
        <Dialog title={`${tableName(modal.table)} مشغولة`} onClose={() => setModal(null)}>
          <p>تُضاف الأصناف الحالية إلى طلب الطاولة.</p>
          <div className={x.dialogActions}>
            <button
              type="button"
              className={x.btnPrimary}
              onClick={() => {
                setDb((d) => moveOrder(d, currentOrder(d), modal.table));
                setModal(null);
              }}
            >
              ادمج
            </button>
            <button type="button" className={x.btn} onClick={() => setModal(null)}>
              إلغاء
            </button>
          </div>
        </Dialog>
      )}
      {modal?.kind === 'void' && (
        <Dialog title={`إلغاء ${modal.line.name}`} onClose={() => setModal(null)}>
          <form
            className={x.stack}
            onSubmit={(e) => {
              e.preventDefault();
              voidLine(modal.line);
            }}
          >
            <label className={x.field}>
              <span>سبب الإلغاء</span>
              <input className={x.input} value={reason} maxLength={60} onChange={(e) => setReason(e.target.value)} />
            </label>
            <div className={x.row}>
              <button type="submit" className={x.btnDanger}>
                ألغِ الصنف
              </button>
              <button type="button" className={x.btn} onClick={() => setModal(null)}>
                رجوع
              </button>
            </div>
          </form>
        </Dialog>
      )}
      {modal?.kind === 'done' && (
        <Dialog key="done" title={modal.order.change > 0 ? `#${modal.order.no} مدفوع، الباقي ${money(modal.order.change)}` : `#${modal.order.no} مدفوع`} onClose={() => setModal(null)}>
          <div className={x.dialogActions}>
            <button type="button" className={x.btnPrimary} onClick={() => setModal(null)}>
              طلب جديد
            </button>
            <Link to={route.href('orders', modal.order.id)} go={() => route.go('orders', modal.order.id)} className={x.btn}>
              افتح الطلب
            </Link>
            <PrintButton target={slip} />
          </div>
          <ReceiptSheet order={modal.order} settings={db.settings} sheet={slip} />
        </Dialog>
      )}
    </div>
  );
}

/* ───────── Tables ───────── */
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
          <span className={x.num}>{busy}</span> مشغولة من <span className={x.num}>{tables.length}</span>
        </p>
      </header>
      <div className={x.split}>
        <div className={x.floorPlan}>
          {[false, true].map((family) => (
            <section key={String(family)}>
              <h2>{family ? 'العائلات' : 'الصالة'}</h2>
              <ul className={x.floor} aria-label={family ? 'طاولات العائلات' : 'طاولات الصالة'}>
                {tables
                  .filter((tb) => tb.family === family)
                  .map((tb) => {
                    const o = openOn(tb.id);
                    return (
                      <li key={tb.id} data-seats={tb.seats}>
                        <Link to={route.href('tables', tb.id)} go={() => route.go('tables', tb.id)} current={tb.id === route.param} className={`${x.table} ${tb.round ? x.round : ''} ${o ? x.taken : ''}`}>
                          <strong>{tableName(tb.id)}</strong>
                          {o ? (
                            <>
                              <span className={x.price}>{money(totals(o).total)}</span>
                              <small>{minutesSince(o.at) > 120 ? dayText(o.at) : `${minutesSince(o.at)} د`}</small>
                            </>
                          ) : (
                            <small>{arCount(tb.seats, 'مقعد', 'مقعدان', 'مقاعد', 'مقعداً')}</small>
                          )}
                        </Link>
                      </li>
                    );
                  })}
              </ul>
            </section>
          ))}
        </div>
        <section className={x.side} aria-live="polite">
          {!selected ? (
            <Blank title="اختر طاولة" />
          ) : (
            <div className={x.stack}>
              <div className={x.spread}>
                <h2>{tableName(selected.id)}</h2>
                <Label t={order ? 'warn' : 'ok'}>{order ? 'مشغولة' : 'فارغة'}</Label>
              </div>
              {order ? (
                <>
                  <p className={x.muted}>
                    {minutesSince(order.at) > 120 ? `منذ ${dayText(order.at)}` : `منذ ${arCount(minutesSince(order.at), 'دقيقة واحدة', 'دقيقتين', 'دقائق', 'دقيقة')}`}، طلب <span className={x.num}>#{order.no}</span>
                  </p>
                  <ul className={x.mini}>
                    {order.lines.map((l) => (
                      <li key={l.key}>
                        <span>
                          <b className={x.num}>{l.qty}×</b> {l.name}
                        </span>
                        <span>{money(unitPrice(l) * l.qty)}</span>
                      </li>
                    ))}
                  </ul>
                  <button type="button" className={x.btnPrimary} onClick={() => open(selected.id)}>
                    أضف أو حصّل
                  </button>
                  <div className={x.pick}>
                    <label className={x.field}>
                      <span>انقل إلى طاولة فارغة</span>
                      <select className={x.input} value={moveTo} onChange={(e) => setMoveTo(e.target.value)}>
                        <option value="">اختر</option>
                        {tables.filter((t) => !openOn(t.id)).map((t) => (
                          <option key={t.id} value={t.id}>
                            {tableName(t.id)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button type="button" className={x.btn} disabled={!moveTo || !!openOn(moveTo)} onClick={move}>
                      انقل
                    </button>
                  </div>
                  <div className={x.pick}>
                    <label className={x.field}>
                      <span>ادمج مع طاولة مشغولة</span>
                      <select className={x.input} value={mergeWith} disabled={busy < 2} onChange={(e) => setMergeWith(e.target.value)}>
                        <option value="">{busy < 2 ? 'لا توجد طاولة أخرى مشغولة' : 'اختر'}</option>
                        {tables.filter((t) => t.id !== selected.id && openOn(t.id)).map((t) => (
                          <option key={t.id} value={t.id}>
                            {tableName(t.id)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button type="button" className={x.btn} disabled={!mergeWith || !openOn(mergeWith)} onClick={() => setConfirm(true)}>
                      ادمج
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p className={x.muted}>لا يوجد طلب على هذه الطاولة.</p>
                  <button type="button" className={x.btnPrimary} onClick={() => open(selected.id)}>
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
            <button type="button" className={x.btnPrimary} onClick={merge}>
              ادمج الطلبين
            </button>
            <button type="button" className={x.btn} onClick={() => setConfirm(false)}>
              إلغاء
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
      <Blank
        title={title}
        action={
          <Link to={route.href(back)} go={() => route.go(back)} className={x.btn}>
            العودة إلى {pageInfo[back].label}
          </Link>
        }
      />
    </div>
  );
}

/* ───────── Kitchen ───────── */
function age(min: number): { tone: Tone; label: string } {
  if (min < 8) return { tone: 'ok', label: 'جديدة' };
  if (min < 15) return { tone: 'warn', label: '+8 د' };
  return { tone: 'bad', label: '+15 د' };
}

function Kitchen({ db, setDb, show, route }: { db: Db; setDb: SetDb; show: Show; route: Route }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const active = db.tickets.filter((t) => !t.done).sort((a, b) => a.at - b.at);
  const recent = db.tickets.filter((t) => t.done && !t.cancel).sort((a, b) => b.done - a.done).slice(0, 5);
  const mark = (id: string, done: number) => setDb((d) => ({ ...d, tickets: d.tickets.map((t) => (t.id === id ? { ...t, done } : t)) }));

  return (
    <div className={x.pageBody}>
      <header className={x.head}>
        <h1>المطبخ</h1>
        <p>
          {active.length ? arCount(active.length, 'بون واحد', 'بونان', 'بونات', 'بوناً') : 'لا بونات'} قيد التحضير
        </p>
      </header>
      {active.length === 0 ? (
        <Blank
          title="لا بونات"
          action={
            <Link to={route.href('sale')} go={() => route.go('sale')} className={x.btn}>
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
              <li key={tk.id} className={`${x.slip} ${tk.cancel ? x.slipCancel : ''}`}>
                <header>
                  <h2>
                    <span className={x.num}>#{tk.no}</span>
                  </h2>
                  <time className={`${x.num} ${x[a.tone]}`}>
                    {secs > 7200 ? dayText(tk.at) : `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`}
                  </time>
                </header>
                <div className={x.slipMeta}>
                  <span>
                    {tk.table ? tableName(tk.table) : typeLabel[tk.type]}
                    {tk.extra && '، إضافة'}
                  </span>
                  <Label t={tk.cancel ? 'bad' : a.tone}>{tk.cancel ? 'إلغاء' : a.label}</Label>
                </div>
                {tk.cancel && <p className={x.cancelNote}>ألغِ من التحضير: {tk.cancel}</p>}
                <ul>
                  {tk.items.map((it, i) => (
                    <li key={i}>
                      <b className={x.num}>{it.qty}×</b>
                      <span>
                        {it.name}
                        {it.mods && <small>{it.mods}</small>}
                      </span>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  className={x.btnPrimary}
                  onClick={() => {
                    mark(tk.id, Date.now());
                    show(tk.cancel ? `استُلم إلغاء #${tk.no}` : `#${tk.no} جاهز`);
                  }}
                >
                  {tk.cancel ? 'تم' : 'جاهز'}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {recent.length > 0 && (
        <section className={x.block}>
          <h2>آخر ما سُلّم</h2>
          <div className={x.scroll}>
            <table className={x.table2}>
              <thead>
                <tr>
                  <th>الطلب</th>
                  <th>المكان</th>
                  <th>سُلّم</th>
                  <th><span className={x.sr}>إجراء</span></th>
                </tr>
              </thead>
              <tbody>
                {recent.map((tk) => (
                  <tr key={tk.id}>
                    <td className={x.num}>#{tk.no}</td>
                    <td>{tk.table ? tableName(tk.table) : typeLabel[tk.type]}</td>
                    <td>{clock(tk.done)}</td>
                    <td className={x.end}>
                      <button type="button" className={x.btn} onClick={() => mark(tk.id, 0)}>
                        أعده للتحضير
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

/* ───────── Orders ───────── */
const statusInfo: Record<Order['status'], { tone: Tone; label: string }> = {
  open: { tone: 'warn', label: 'مفتوح' },
  paid: { tone: 'ok', label: 'مدفوع' },
  refunded: { tone: 'bad', label: 'مسترجع' },
};

function Orders({ db, setDb, show, route }: { db: Db; setDb: SetDb; show: Show; route: Route }) {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<Order['status'] | 'all'>('all');
  const [range, setRange] = useState<'all' | 'today' | 'week'>('all');
  const slip = useRef<HTMLDivElement>(null);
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
          <Link to={route.href('orders')} go={() => route.go('orders')} className={x.btn}>
            <Icon name="arrowR" /> الطلبات
          </Link>
          <h1>
            طلب <span className={x.num}>#{order.no}</span>
          </h1>
          <Label t={st.tone}>{st.label}</Label>
        </header>
        <div className={x.detail}>
          <ReceiptSheet order={order} settings={db.settings} sheet={slip} />
          <div className={x.stack}>
            <PrintButton target={slip} />
            {order.status === 'refunded' && <p className={x.reason}>سبب الاسترجاع: {order.refundReason}</p>}
            {order.status === 'paid' && (
              <button type="button" className={x.btnDanger} onClick={() => setRefunding(true)}>
                <Icon name="refresh" /> استرجع الطلب كاملاً
              </button>
            )}
            {order.status === 'open' && (
              <button
                type="button"
                className={x.btnPrimary}
                onClick={() => {
                  setDb((d) => ({ ...d, table: order.table, openId: order.table ? null : order.id }));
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
            <form className={x.stack} onSubmit={refund} noValidate>
              <p>
                سيُعاد <b>{money(totals(order).total)}</b> بنفس طرق الدفع ويُخصم من الوردية الحالية. لا يمكن التراجع.
              </p>
              <label className={x.field}>
                <span>سبب الاسترجاع</span>
                <input className={x.input} value={reason} aria-invalid={!!error} onChange={(e) => { setReason(e.target.value); setError(''); }} />
              </label>
              {error && (
                <p className={x.error} role="alert">
                  {error}
                </p>
              )}
              <div className={x.row}>
                <button type="submit" className={x.btnDanger} disabled={pending}>
                  {pending ? 'جارٍ الاسترجاع' : 'استرجع'}
                </button>
                <button type="button" className={x.btn} disabled={pending} onClick={() => setRefunding(false)}>
                  إلغاء
                </button>
              </div>
            </form>
          </Dialog>
        )}
      </div>
    );
  }

  const q = query.trim().replace('#', '');
  const since = range === 'today' ? new Date().setHours(0, 0, 0, 0) : range === 'week' ? Date.now() - 7 * DAY : 0;
  const list = db.orders
    .filter((o) => (o.paidAt || o.at) >= since)
    .filter((o) => status === 'all' || o.status === status)
    .filter((o) => !q || String(o.no).includes(q) || (!!o.table && tableName(o.table).includes(q)) || o.lines.some((l) => l.name.includes(q)))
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
      <div className={x.chips} role="group" aria-label="الفترة">
        {(['all', 'today', 'week'] as const).map((k) => (
          <button type="button" key={k} aria-pressed={range === k} onClick={() => setRange(k)}>
            {k === 'all' ? 'كل التواريخ' : k === 'today' ? 'اليوم' : 'آخر 7 أيام'}
          </button>
        ))}
      </div>
      {db.orders.length === 0 ? (
        <Blank title="لا طلبات بعد" />
      ) : list.length === 0 ? (
        <Blank
          title="لا توجد طلبات مطابقة"
          action={
            <button type="button" className={x.btn} onClick={() => { setQuery(''); setStatus('all'); setRange('all'); }}>
              امسح البحث والتصفية
            </button>
          }
        />
      ) : (
        <div className={x.scroll}>
          <table className={`${x.table2} ${x.orders}`}>
            <thead>
              <tr>
                <th>الطلب</th>
                <th>الوقت</th>
                <th>المكان</th>
                <th>الأصناف</th>
                <th className={x.payCol}>الدفع</th>
                <th>الحالة</th>
                <th className={x.end}>المبلغ</th>
              </tr>
            </thead>
            <tbody>
              {list.map((o) => (
                <tr key={o.id}>
                  <td>
                    <Link to={route.href('orders', o.id)} go={() => route.go('orders', o.id)} className={x.noLink}>
                      #{o.no}
                    </Link>
                  </td>
                  <td className={x.when}>
                    {clock(o.paidAt || o.at)}
                    <small>{dayText(o.paidAt || o.at)}</small>
                  </td>
                  <td>{o.table ? tableName(o.table) : typeLabel[o.type]}</td>
                  <td className={x.itemsCol}>{o.lines.map((l) => `${l.name} ×${l.qty}`).join('، ')}</td>
                  <td className={x.payCol}>{o.payments.map((p) => methodLabel[p.method]).join(' + ') || 'لم يُدفع'}</td>
                  <td>
                    <Label t={statusInfo[o.status].tone}>{statusInfo[o.status].label}</Label>
                  </td>
                  <td className={x.end}>{money(totals(o).total)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={4}>{arCount(list.length, 'طلب واحد', 'طلبان', 'طلبات', 'طلباً')}، صافي المدفوع</td>
                <td className={x.payCol} />
                <td />
                <td className={x.end}>{money(list.reduce((a, o) => a + (o.status === 'paid' ? totals(o).total : 0), 0))}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
}

/* ───────── Shift ───────── */
const notes = [500, 200, 100, 50, 20, 10, 5, 2, 1, 0.5, 0.25];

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

function downloadCsv(db: Db) {
  const cell = (v: string | number) => `"${String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  const rows: (string | number)[][] = [['الفاتورة', 'الوقت', 'الأصناف', 'الخصم', 'الضريبة', 'الإجمالي', 'الدفع', 'الحالة']];
  for (const o of db.orders) {
    if (!(o.paidAt >= db.shiftStart || o.refundedAt >= db.shiftStart) || !o.paidAt) continue;
    const t = totals(o);
    rows.push([
      invText(o.inv),
      `${dayText(o.paidAt)} ${clock(o.paidAt)}`,
      o.lines.map((l) => `${l.name} ×${l.qty}`).join('، '),
      t.off.toFixed(2),
      t.vat.toFixed(2),
      t.total.toFixed(2),
      o.payments.map((p) => methodLabel[p.method]).join(' + '),
      statusInfo[o.status].label,
    ]);
  }
  const blob = new Blob(['\ufeff' + rows.map((row) => row.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'shift.csv';
  a.click();
  URL.revokeObjectURL(a.href);
}

function ShiftPage({ db, setDb, show }: { db: Db; setDb: SetDb; show: Show }) {
  const [counts, setCounts] = useState<Record<number, string>>({});
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [pending, run] = usePending();
  const t = shiftTotals(db);
  const slip = useRef<HTMLDivElement>(null);
  const entered = notes.some((n) => (counts[n] ?? '') !== '');
  const counted = round2(notes.reduce((a, n) => a + n * Number(counts[n] || 0), 0));
  const diff = round2(counted - t.expected);
  const info = diffInfo(diff);
  const openCount = db.orders.filter((o) => o.status === 'open').length;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!entered) return setError('عُدّ الكاش: أدخل عدد كل فئة.');
    if (diff !== 0 && note.trim().length < 3) return setError(`${diff < 0 ? 'يوجد عجز' : 'توجد زيادة'}. اكتب السبب قبل الإغلاق.`);
    setConfirm(true);
  };
  const copy = () => {
    const text = [
      `${db.settings.name}، ملخص الوردية ${dayText(Date.now())}`,
      `الكاشير: ${db.settings.cashier}`,
      ...(Object.keys(methodLabel) as Method[]).map((m) => `${methodLabel[m]}: ${money(t.sales[m])}`),
      `المرتجعات: ${money(t.refunds)}`,
      `الفرق: ${entered ? money(diff) : 'لم يُعدّ الدرج'}`,
    ].join('\n');
    Promise.resolve(navigator.clipboard?.writeText(text) ?? Promise.reject()).then(
      () => show('نُسخ الملخص'),
      () => show('تعذر النسخ', 'err'),
    );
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
      show(`أُغلقت الوردية، العهدة ${money(counted)}`);
    }, 800);

  return (
    <div className={x.pageBody}>
      <header className={x.head}>
        <h1>الوردية</h1>
        <p>
          بدأت <span className={x.num}>{clock(db.shiftStart)}</span>، الكاشير {db.settings.cashier}
        </p>
      </header>
      <div className={x.columns}>
        <div className={x.report}>
        <div className={x.paper} ref={slip}>
          <div className={x.paperHead}>
            <strong>ملخص الوردية</strong>
            <span>
              {db.settings.name}، {dayText(Date.now())}
            </span>
            <span>الكاشير {db.settings.cashier}</span>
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
              <dt>العهدة</dt>
              <dd>{money(db.float)}</dd>
            </div>
            <div className={x.grand}>
              <dt>الكاش المتوقع في الدرج</dt>
              <dd>{money(t.expected)}</dd>
            </div>
          </dl>
        </div>
          <div className={x.reportActions}>
            <PrintButton target={slip} />
            <button type="button" className={x.btn} onClick={copy}>
              نسخ للواتساب
            </button>
            <button type="button" className={x.btn} onClick={() => downloadCsv(db)}>
              تصدير CSV
            </button>
          </div>
        </div>

        <form className={x.countForm} onSubmit={submit} noValidate>
          <h2>عدّ الكاش</h2>
          <ul className={x.count}>
            {notes.map((n) => (
              <li key={n}>
                <label htmlFor={`nq-${n}`}>
                  فئة <span className={x.num}>{n < 1 ? n.toFixed(2) : n}</span>
                </label>
                <input
                  id={`nq-${n}`}
                  className={x.input}
                  inputMode="numeric"
                  value={counts[n] ?? ''}
                  placeholder="0"
                  onChange={(e) => {
                    const v = latin(e.target.value).replace(/\D/g, '').slice(0, 4);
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
                <Label t={info.tone}>{info.label}</Label> {diff !== 0 && <b>{money(Math.abs(diff))}</b>}
              </span>
            )}
          </div>
          <label className={x.field}>
            <span>ملاحظة {entered && diff !== 0 ? '(مطلوبة)' : '(اختيارية)'}</span>
            <input className={x.input} value={note} onChange={(e) => { setNote(e.target.value); setError(''); }} />
          </label>
          {error && (
            <p className={x.error} role="alert">
              {error}
            </p>
          )}
          <button type="submit" className={x.btnPrimary}>
            أغلق الوردية
          </button>
        </form>
      </div>

      <section className={x.block}>
        <h2>الورديات المغلقة</h2>
        {db.shifts.length === 0 ? (
          <Blank title="لم تُغلق أي وردية بعد" />
        ) : (
          <div className={x.scroll}>
            <table className={x.table2}>
              <thead>
                <tr>
                  <th>التاريخ</th>
                  <th className={x.end}>المتوقع</th>
                  <th className={x.end}>المعدود</th>
                  <th className={x.end}>الفرق</th>
                  <th>ملاحظة</th>
                </tr>
              </thead>
              <tbody>
                {db.shifts.map((sh) => {
                  const d = round2(sh.counted - sh.expected);
                  return (
                    <tr key={sh.id}>
                      <td className={x.when}>
                        {dayText(sh.start)}
                        <small>
                          {clock(sh.start)} إلى {clock(sh.end)}
                        </small>
                      </td>
                      <td className={x.end}>{money(sh.expected)}</td>
                      <td className={x.end}>{money(sh.counted)}</td>
                      <td className={x.end}>
                        <Label t={diffInfo(d).tone}>
                          {diffInfo(d).label} {d !== 0 && money(Math.abs(d))}
                        </Label>
                      </td>
                      <td>{sh.note}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {confirm && (
        <Dialog title="إغلاق الوردية" onClose={() => !pending && setConfirm(false)}>
          <p>
            المعدود <b>{money(counted)}</b> ({info.label}). يصبح عهدة الوردية التالية.
            {openCount > 0 && ` الطلبات المفتوحة (${openCount}) ستنتقل إلى الوردية التالية.`}
          </p>
          <div className={x.dialogActions}>
            <button type="button" className={x.btnPrimary} disabled={pending} onClick={close}>
              {pending ? 'جارٍ الإغلاق' : 'أغلق'}
            </button>
            <button type="button" className={x.btn} disabled={pending} onClick={() => setConfirm(false)}>
              إلغاء
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

const latin = (v: string) => v.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632)).replace('٫', '.');

/** One item per line: name, price, category. */
function parseMenu(text: string) {
  const items: Item[] = [];
  const bad: string[] = [];
  text.split('\n').forEach((raw, i) => {
    if (!raw.trim()) return;
    const [name = '', price = '', cat = '', ...rest] = raw.split(/[,،]/).map((p) => p.trim());
    const value = Number(latin(price));
    if (!name || !cat || rest.length || !(value > 0)) bad.push(`سطر ${i + 1}: ${raw.trim()}`);
    else items.push({ id: uid(), name, price: round2(value), cat });
  });
  return { items, bad };
}

function Setup({ db, setDb, show }: { db: Db; setDb: SetDb; show: Show }) {
  const [form, setForm] = useState(db.settings);
  const [float, setFloat] = useState(String(db.float));
  const [text, setText] = useState('');
  const [bad, setBad] = useState<string[]>([]);
  const [error, setError] = useState('');
  const fields: [keyof Settings, string][] = [
    ['name', 'اسم المطعم'],
    ['vatNo', 'الرقم الضريبي'],
    ['address', 'العنوان'],
    ['cashier', 'اسم الكاشير'],
  ];
  const save = () => {
    const parsed = parseMenu(text);
    const opening = Number(latin(float));
    setBad(parsed.bad);
    if (fields.some(([k]) => !form[k].trim())) return setError('املأ كل الحقول.'), false;
    if (!/^\d{15}$/.test(latin(form.vatNo.trim()))) return setError('الرقم الضريبي 15 رقماً.'), false;
    if (!float.trim() || !(opening >= 0)) return setError('العهدة رقم صفر أو أكبر.'), false;
    if (parsed.bad.length) return setError('صحّح أسطر القائمة.'), false;
    setError('');
    setDb((d) => ({ ...d, settings: form, float: round2(opening), menu: parsed.items.length ? parsed.items : d.menu }));
    setText('');
    show(parsed.items.length ? `حُفظ، القائمة ${arCount(parsed.items.length, 'صنف واحد', 'صنفان', 'أصناف', 'صنفاً')}` : 'حُفظ');
    return true;
  };
  return (
    <div className={x.pageBody}>
      <header className={x.head}>
        <h1>إعداد المطعم</h1>
      </header>
      <form
        className={x.setup}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        {fields.map(([k, label]) => (
          <label key={k} className={x.field}>
            <span>{label}</span>
            <input className={x.input} value={form[k]} onChange={(e) => setForm((f) => ({ ...f, [k]: e.target.value }))} />
          </label>
        ))}
        <label className={x.field}>
          <span>العهدة (ر.س)</span>
          <input className={x.input} inputMode="decimal" value={float} onChange={(e) => setFloat(e.target.value)} />
        </label>
        <label className={x.field}>
          <span>القائمة: صنف، سعر، تصنيف (سطر لكل صنف)</span>
          <textarea className={`${x.input} ${x.menuPaste}`} rows={6} value={text} placeholder="شاورما دجاج، 12.50، ساندويتش" onChange={(e) => setText(e.target.value)} />
        </label>
        {error && (
          <div className={x.error} role="alert">
            {error}
            {bad.map((b) => (
              <div key={b}>{b}</div>
            ))}
          </div>
        )}
        <div className={x.row}>
          <button type="submit" className={x.btnPrimary}>
            احفظ
          </button>
        </div>
      </form>
    </div>
  );
}

export default function Nuqta() {
  const route = useRoute('nuqta', pages, 'sale');
  const { page, go, href } = route;
  const [db, setDb] = usePersisted<Db>('nuqta:db:2', seed);
  const [toast, show] = useToast();
  useTitle(`${pageInfo[page].label} | نقطة`);
  const cooking = db.tickets.filter((t) => !t.done).length;
  const props = { db, setDb, show, route };

  // Menu, settings and the visitor's own orders stay
  useStartBlank(() => {
    const seeded = seed();
    const orderIds = new Set(seeded.orders.map((o) => o.id));
    const shiftIds = new Set(seeded.shifts.map((s) => s.id));
    setDb((d) => {
      const orders = d.orders.filter((o) => !orderIds.has(o.id));
      const numbering = orders.length ? {} : { seq: 1001, inv: 1, shiftStart: Date.now() };
      return {
        ...d,
        ...numbering,
        orders,
        tickets: d.tickets.filter((t) => !orderIds.has(t.orderId)),
        shifts: d.shifts.filter((s) => !shiftIds.has(s.id)),
        openId: d.openId && orderIds.has(d.openId) ? null : d.openId,
      };
    });
    go('sale');
  });

  return (
    <div className={x.theme}>
      <header className={x.topbar}>
        <span className={x.brand}>نقطة</span>
        <nav className={x.tabs} aria-label="أقسام نقطة البيع">
          {pages.filter((p) => p !== 'setup').map((p) => (
            <Link key={p} to={href(p)} go={() => go(p)} current={p === page} className={x.tab}>
              {pageInfo[p].label}
              {p === 'kitchen' && cooking > 0 && <b className={x.num}>{cooking}</b>}
            </Link>
          ))}
        </nav>
        <span className={x.who}>
          <span>{db.settings.address}</span>
          <span>{db.settings.cashier}</span>
        </span>
      </header>
      <main className={x.main}>
        {page === 'sale' && <Sale {...props} />}
        {page === 'tables' && <Tables {...props} />}
        {page === 'kitchen' && <Kitchen {...props} />}
        {page === 'orders' && <Orders {...props} />}
        {page === 'shift' && <ShiftPage db={db} setDb={setDb} show={show} />}
        {page === 'setup' && <Setup db={db} setDb={setDb} show={show} />}
      </main>
      <Toast toast={toast} />
    </div>
  );
}
