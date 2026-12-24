import '@fontsource/almarai/400.css';
import '@fontsource/almarai/700.css';
import '@fontsource/rubik/500.css';
import { useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import { arCount, gDate, sar, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, daysBetween, fmt, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast } from '../ui';
import x from './jard.module.css';

/* ───────── البيانات ───────── */
type Branch = 'ruh' | 'jed' | 'dmm';
const branches: Branch[] = ['ruh', 'jed', 'dmm'];
const branchName: Record<Branch, string> = { ruh: 'مستودع الرياض', jed: 'فرع جدة', dmm: 'فرع الدمام' };

interface Item {
  sku: string;
  code: string;
  name: string;
  cat: string;
  unit: string;
  cost: number;
  reorder: number;
  reorderQty: number;
  supplier: string;
  shelf: string;
  bin: number;
  stock: Record<Branch, number>;
}
type MoveKind = 'receive' | 'sale' | 'adjust' | 'out' | 'in';
interface Move {
  id: string;
  sku: string;
  date: string;
  kind: MoveKind;
  branch: Branch;
  delta: number;
  note: string;
}
type OrderStatus = 'draft' | 'sent' | 'received';
interface Line {
  sku: string;
  qty: number;
  got?: number;
}
interface Order {
  id: string;
  no: number;
  supplier: string;
  lines: Line[];
  status: OrderStatus;
  created: string;
  sent?: string;
  expected?: string;
  received?: string;
}
interface Transfer {
  id: string;
  no: number;
  sku: string;
  from: Branch;
  to: Branch;
  qty: number;
  date: string;
  done: boolean;
  cancelled?: boolean;
}
type Counts = Record<Branch, Record<string, number>>;

const suppliers = ['مؤسسة سعد الدوسري لمواد البناء', 'شركة خطوط التمديد للتجارة المحدودة', 'الفنار الأزرق للكهرباء'];

// [رقم، الاسم، التصنيف، الوحدة، التكلفة، حد الطلب، كمية الطلب، المورد، الرف، الخانة، الرياض، جدة، الدمام]
type Row = [number, string, string, string, number, number, number, number, string, number, number, number, number];
const rows: Row[] = [
  [1001, 'مفك براغي مغناطيسي', 'أدوات', 'قطعة', 14.25, 30, 80, 0, 'A1', 1, 96, 22, 18],
  [1002, 'مطرقة حدادة 500 جم', 'أدوات', 'قطعة', 27.6, 20, 50, 0, 'A1', 2, 14, 9, 7],
  [1005, 'شريط قياس 5 م', 'أدوات', 'قطعة', 19, 25, 60, 0, 'A2', 1, 71, 30, 12],
  [1009, 'طقم مفاتيح ربط 12 قطعة', 'أدوات', 'طقم', 85, 10, 24, 0, 'A3', 3, 33, 6, 4],
  [1014, 'منشار يدوي 45 سم', 'أدوات', 'قطعة', 36, 12, 30, 0, 'A4', 2, 0, 5, 3],
  [1018, 'صندوق عدة معدني', 'أدوات', 'قطعة', 64, 8, 20, 0, 'A5', 4, 27, 8, 5],
  [2003, 'سلك نحاس معزول 2.5 مم² أحمر، لفة 100 ياردة', 'كهرباء', 'لفة', 141.75, 15, 40, 2, 'B1', 1, 52, 14, 11],
  [2007, 'قاطع تيار 32 أمبير', 'كهرباء', 'قطعة', 33, 40, 100, 2, 'B1', 3, 26, 31, 20],
  [2010, 'لمبة ليد 12 واط', 'كهرباء', 'كرتون', 96.4, 20, 48, 2, 'B2', 2, 88, 25, 17],
  [2012, 'مقبس جداري مزدوج', 'كهرباء', 'قطعة', 11, 60, 200, 2, 'B3', 1, 240, 70, 55],
  [2016, 'وصلة تمديد 3 م', 'كهرباء', 'قطعة', 29, 25, 60, 2, 'B4', 4, 19, 12, 9],
  [3002, 'أنبوب تصريف 4 بوصة', 'سباكة', 'متر', 17, 50, 150, 1, 'C1', 2, 180, 40, 35],
  [3006, 'محبس كروي نصف بوصة', 'سباكة', 'قطعة', 22, 35, 90, 1, 'C2', 1, 61, 18, 14],
  [3008, 'شريط عزل الوصلات', 'سباكة', 'علبة', 7, 40, 120, 1, 'C2', 4, 38, 22, 16],
  [3011, 'خلاط مغسلة كروم', 'سباكة', 'قطعة', 118, 10, 24, 1, 'C3', 3, 31, 7, 6],
  [3015, 'سيفون مرن', 'سباكة', 'قطعة', 13, 30, 80, 1, 'C5', 1, 102, 19, 13],
  [4001, 'خوذة سلامة صفراء', 'سلامة', 'قطعة', 24, 30, 90, 1, 'D1', 1, 12, 24, 15],
  [4004, 'قفازات مقاومة للقطع', 'سلامة', 'زوج', 16, 50, 150, 1, 'D1', 2, 205, 60, 48],
  [4006, 'سترة عاكسة', 'سلامة', 'قطعة', 18, 40, 100, -1, 'D2', 3, 77, 35, 21],
  [4009, 'طفاية حريق 6 كجم', 'سلامة', 'قطعة', 132, 8, 20, 0, 'D3', 1, 29, 9, 8],
  [5002, 'دهان أبيض داخلي 18 لتر', 'دهانات', 'سطل', 155.9, 18, 45, 0, 'D4', 2, 11, 13, 10],
  [5005, 'فرشاة دهان 4 بوصة', 'دهانات', 'قطعة', 9, 30, 100, 0, 'D5', 4, 118, 27, 19],
];
// Internal codes for items that carry no manufacturer barcode
const internalCodes: Record<number, string> = { 1002: 'TL-1002-16', 1014: 'TL-1014-21', 1018: 'TL-1018-08', 2003: 'EL-2003-25', 2007: 'EL-2007-32', 3002: 'PL-3002-04', 3015: 'PL-3015-11', 4006: 'SF-4006-02', 4009: 'SF-4009-06', 5005: 'PT-5005-40' };
const seedItems = (): Item[] =>
  rows.map(([n, name, cat, unit, cost, reorder, reorderQty, sup, shelf, bin, ruh, jed, dmm]) => ({
    sku: `JRD-${n}`, code: internalCodes[n] ?? `628${String(n * 2654435761).slice(0, 10)}`, name, cat, unit, cost, reorder, reorderQty, supplier: suppliers[sup] ?? '', shelf, bin,
    stock: { ruh, jed, dmm },
  }));

const poNo = (o: { no: number; created: string }) => `PO-${o.created.slice(2, 4)}-${String(o.no).padStart(4, '0')}`;

// History is walked back from the current balance, and matches the seeded orders and transfers
const seedMoves = (): Move[] => {
  const t = todayIso();
  const fixed: [number, number, MoveKind, Branch, number, string][] = [
    [4004, 9, 'receive', 'ruh', 100, `طلب الشراء ${poNo({ no: 179, created: addDays(t, -16) })}`],
    [3002, 6, 'receive', 'ruh', 88, `طلب الشراء ${poNo({ no: 171, created: addDays(t, -14) })}`],
    [4004, 6, 'out', 'ruh', -30, 'إلى فرع الدمام برقم TR-509'],
    [4004, 4, 'in', 'dmm', 30, 'من مستودع الرياض برقم TR-509'],
    [2010, 1, 'out', 'ruh', -12, 'إلى فرع جدة برقم TR-512'],
  ];
  const outNotes = ['فاتورة 10482', 'صرف لمشروع حي النرجس', 'فاتورة 10455', 'فاتورة 10391', 'صرف لمشروع حي الملقا'];
  const list: Move[] = fixed.map(([n, ago, kind, branch, delta, note], k) => ({ id: `fx-${k}`, sku: `JRD-${n}`, date: addDays(t, -ago), kind, branch, delta, note }));
  rows.forEach(([n, , , , , , , , , , ruh, jed, dmm]) => {
    const sku = `JRD-${n}`;
    const busy = fixed.some((f) => f[0] === n);
    for (let k = 0; k < (n * 3) % 7; k++) {
      const branch = branches[(n + k * k) % 3];
      const have = { ruh, jed, dmm }[branch];
      const date = addDays(t, -(2 + k * 4 + (n % 5)));
      const size = 1 + ((n + k) % 4);
      const base = { id: `${sku}-${k}`, sku, date, branch };
      if (!busy && k === 3 && have > 20) list.push({ ...base, kind: 'receive', delta: 12, note: `سند استلام 0${317 - (n % 40)}` });
      else if (k === 2 && n % 4 === 0) list.push({ ...base, kind: 'adjust', delta: -1, note: 'تالف أثناء التنزيل' });
      else list.push({ ...base, kind: 'sale', delta: -size, note: outNotes[(n + k) % outNotes.length] });
    }
  });
  return list.sort((a, b) => b.date.localeCompare(a.date));
};

const seedOrders = (): Order[] => {
  const t = todayIso();
  return [
    { id: 'po-2043', no: 188, supplier: suppliers[0], lines: [{ sku: 'JRD-1014', qty: 30 }], status: 'draft', created: addDays(t, -1) },
    { id: 'po-2041', no: 187, supplier: suppliers[2], lines: [{ sku: 'JRD-2007', qty: 100 }, { sku: 'JRD-2016', qty: 60 }], status: 'sent', created: addDays(t, -4), sent: addDays(t, -3), expected: addDays(t, 4) },
    { id: 'po-2036', no: 176, supplier: suppliers[0], lines: [{ sku: 'JRD-5002', qty: 45 }], status: 'sent', created: addDays(t, -13), sent: addDays(t, -12), expected: addDays(t, -5) },
    { id: 'po-2038', no: 179, supplier: suppliers[1], lines: [{ sku: 'JRD-4004', qty: 100, got: 100 }], status: 'received', created: addDays(t, -16), sent: addDays(t, -15), expected: addDays(t, -9), received: addDays(t, -9) },
    { id: 'po-2035', no: 171, supplier: suppliers[1], lines: [{ sku: 'JRD-3002', qty: 100, got: 88 }], status: 'received', created: addDays(t, -14), sent: addDays(t, -13), expected: addDays(t, -6), received: addDays(t, -6) },
  ];
};

const seedTransfers = (): Transfer[] => [
  { id: 'tr-512', no: 512, sku: 'JRD-2010', from: 'ruh', to: 'jed', qty: 12, date: addDays(todayIso(), -1), done: false },
  { id: 'tr-509', no: 509, sku: 'JRD-4004', from: 'ruh', to: 'dmm', qty: 30, date: addDays(todayIso(), -6), done: true },
];

/* ───────── منطق مشتق ───────── */
type Level = 'out' | 'low' | 'ok';
const levelOf = (i: Item, b: Branch = 'ruh'): Level => (i.stock[b] === 0 ? 'out' : i.stock[b] <= i.reorder ? 'low' : 'ok');
const shortSomewhere = (i: Item) => branches.some((b) => levelOf(i, b) !== 'ok');
// Folds Arabic spelling variants so a search matches however the word was typed
const fold = (v: string) => v.trim().toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
const levelLabel: Record<Level, string> = { out: 'نافد', low: 'منخفض', ok: 'متوفر' };
const levelTone: Record<Level, Tone> = { out: 'bad', low: 'warn', ok: 'ok' };
const moveLabel: Record<MoveKind, string> = { receive: 'استلام', sale: 'صرف', adjust: 'تسوية جرد', out: 'تحويل صادر', in: 'تحويل وارد' };
const statusLabel: Record<OrderStatus, string> = { draft: 'مسودة', sent: 'مرسل', received: 'مستلم' };
const VAT = 0.15;
const openOrderFor = (orders: Order[], sku: string) => orders.find((o) => o.status !== 'received' && o.lines.some((l) => l.sku === sku));
const nextNo = (list: { no: number }[], base: number) => list.reduce((m, o) => Math.max(m, o.no), base) + 1;
const signed = (n: number) => `${n > 0 ? '+' : ''}${fmt(n)}`;
const isWhole = (v: string, max = 9999) => /^\d+$/.test(v.trim()) && Number(v) <= max;
const isMoney = (v: string) => /^\d+(\.\d{1,2})?$/.test(v.trim());

function downloadCsv(name: string, table: (string | number)[][]) {
  // Quote every cell and neutralise spreadsheet formulas in text
  const cell = (v: string | number) => `"${(typeof v === 'string' && /^[=+\-@]/.test(v) ? `'${v}` : String(v)).replace(/"/g, '""')}"`;
  const url = URL.createObjectURL(new Blob(['\uFEFF' + table.map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ───────── عناصر مشتركة ───────── */
// Code 128 (set B) bar and space widths, indexed by symbol value
const C128 = '212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112'.split(' ');

function Barcode({ code, height = 40 }: { code: string; height?: number }) {
  if (!/^[ -~]+$/.test(code)) return null;
  const values = [...code].map((c) => c.charCodeAt(0) - 32);
  const check = values.reduce((a, v, i) => a + v * (i + 1), 104) % 103;
  const widths = [104, ...values, check, 106].map((v) => C128[v]).join('');
  const bars: { at: number; w: number }[] = [];
  let at = 10; // quiet zone
  [...widths].forEach((w, i) => {
    if (i % 2 === 0) bars.push({ at, w: Number(w) });
    at += Number(w);
  });
  return (
    <svg className={x.barcode} viewBox={`0 0 ${at + 10} 10`} preserveAspectRatio="none" style={{ height }} role="img" aria-label={`باركود ${code}`}>
      {bars.map((b) => (
        <rect key={b.at} x={b.at} y="0" width={b.w} height="10" />
      ))}
    </svg>
  );
}
const Sku = ({ code }: { code: string }) => <bdi dir="ltr" className={x.sku}>{code}</bdi>;

type Tone = 'ok' | 'warn' | 'bad' | 'info';
const Status = ({ t, children }: { t: Tone; children: ReactNode }) => <span className={`${x.status} ${x[t]}`}>{children}</span>;
// Shelf-edge address as printed on the rack label
const Bin = ({ item }: { item: Item }) => <bdi dir="ltr" className={x.addr}>{item.shelf ? `${item.shelf}-${item.bin}` : 'بلا رف'}</bdi>;

function Empty({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className={x.empty}>
      <strong>{title}</strong>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}

function Head({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <header className={x.head}>
      <div>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {children && <div className={x.row}>{children}</div>}
    </header>
  );
}

const pages = ['map', 'items', 'item', 'count', 'transfers', 'orders'] as const;
type Page = (typeof pages)[number];
const pageTitle: Record<Page, string> = { map: 'خريطة المستودع', items: 'الأصناف', item: 'بطاقة الصنف', count: 'الجرد', transfers: 'التحويلات', orders: 'طلبات الشراء' };
const nav: { id: Page; label: string; icon: IconName }[] = [
  { id: 'map', label: 'الخريطة', icon: 'map' },
  { id: 'items', label: 'الأصناف', icon: 'layers' },
  { id: 'count', label: 'الجرد', icon: 'barcode' },
  { id: 'transfers', label: 'التحويلات', icon: 'swap' },
  { id: 'orders', label: 'الطلبات', icon: 'receipt' },
];

type Route = { go: (p: Page, param?: string) => void; href: (p: Page, param?: string) => string };
interface Shared extends Route {
  branch: Branch;
  setBranch: (b: Branch) => void;
  items: Item[];
  orders: Order[];
  draftFor: (sku: string) => void;
}

/** زر «اطلب الآن» أو رابط الطلب المفتوح */
function Reorder({ item, shared, asLink }: { item: Item; shared: Shared; asLink?: boolean }) {
  const open = openOrderFor(shared.orders, item.sku);
  if (open)
    return (
      <Link className={x.textLink} to={shared.href('orders', open.id)} go={() => shared.go('orders', open.id)}>
        في طلب {statusLabel[open.status]} <bdi dir="ltr">{poNo(open)}</bdi>
      </Link>
    );
  if (!item.supplier) return <span className={x.muted}>بدون مورد</span>;
  return (
    <button type="button" className={`${asLink ? x.textLink : x.btnPrimary} ${x.touch}`} onClick={() => shared.draftFor(item.sku)} aria-label={`أنشئ طلب شراء لصنف ${item.name}`}>
      {!asLink && <Icon name="plus" size={16} />} اطلب {fmt(item.reorderQty)} {item.unit}
    </button>
  );
}

/* ───────── خريطة المستودع ───────── */
const aisles = ['A', 'B', 'C', 'D'];
const aisleName = ['الأدوات', 'الكهرباء', 'السباكة', 'السلامة والدهانات'];
type Metric = 'level' | 'value';

function MapPage({ shared }: { shared: Shared }) {
  const { items, go, href, branch, setBranch } = shared;
  const [shelf, setShelf] = useState('A4');
  const [metric, setMetric] = useState<Metric>('level');
  const on = (id: string) => items.filter((i) => i.shelf === id);
  const shelfValue = (id: string) => on(id).reduce((a, i) => a + i.stock[branch] * i.cost, 0);
  const maxValue = Math.max(1, ...aisles.flatMap((a) => [1, 2, 3, 4, 5].map((n) => shelfValue(`${a}${n}`))));
  const low = items.filter((i) => levelOf(i, branch) !== 'ok');
  const total = items.reduce((a, i) => a + i.stock[branch] * i.cost, 0);

  const look = (id: string) => {
    const list = on(id);
    if (!list.length) return { cls: x.sEmpty, mark: 'فارغ', label: 'فارغ' };
    if (metric === 'value') {
      const v = shelfValue(id);
      const step = v / maxValue;
      return { cls: step > 0.6 ? x.v3 : step > 0.25 ? x.v2 : x.v1, mark: `${fmt(v / 1000, 1)} ألف`, label: `قيمة المخزون ${sar(v)}` };
    }
    const out = list.filter((i) => levelOf(i, branch) === 'out').length;
    const lows = list.filter((i) => levelOf(i, branch) === 'low').length;
    if (out) return { cls: x.sOut, mark: `نافد ${out}`, label: arCount(out, 'صنف نافد', 'صنفان نافدان', 'أصناف نافدة', 'صنفاً نافداً') };
    if (lows) return { cls: x.sLow, mark: `منخفض ${lows}`, label: arCount(lows, 'صنف منخفض', 'صنفان منخفضان', 'أصناف منخفضة', 'صنفاً منخفضاً') };
    return { cls: x.sOk, mark: 'متوفر', label: 'كل الأصناف متوفرة' };
  };
  const press = (e: KeyboardEvent, id: string) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setShelf(id);
    }
  };

  return (
    <>
      <Head title="خريطة المستودع" sub={<>قيمة المخزون {sar(total, 2)} · {low.length} تحت حد الطلب</>}>
        <BranchPick value={branch} onChange={setBranch} />
        <div className={x.segmented} role="group" aria-label="طريقة تلوين الرفوف">
          <button type="button" aria-pressed={metric === 'level'} onClick={() => setMetric('level')}>حالة المخزون</button>
          <button type="button" aria-pressed={metric === 'value'} onClick={() => setMetric('value')}>قيمة المخزون</button>
        </div>
      </Head>
      <div className={x.mapGrid}>
        <section className={x.floor} aria-label="مخطط الرفوف">
          <svg viewBox="0 0 400 560" className={x.plan} role="group" aria-label="مخطط المستودع، اختر رفاً لعرض خاناته">
            {aisles.map((a, col) => (
              <g key={a}>
                <text x={352 - col * 98} y="18" className={x.aisle}>ممر {a}</text>
                {[1, 2, 3, 4, 5].map((n) => {
                  const id = `${a}${n}`;
                  const px = 308 - col * 98;
                  const py = 30 + (n - 1) * 98;
                  const l = look(id);
                  return (
                    <g key={id} className={`${x.shelf} ${l.cls}`} role="button" tabIndex={0} aria-pressed={shelf === id} aria-label={`رف ${id}، ${l.label}`} onClick={() => setShelf(id)} onKeyDown={(e) => press(e, id)}>
                      <rect x={px} y={py} width="88" height="90" rx="3" className={x.box} />
                      <path d={`M${px} ${py + 30}h88M${px} ${py + 60}h88`} className={x.slats} />
                      <rect x={px + 6} y={py + 6} width="34" height="20" className={x.plate} />
                      <text x={px + 23} y={py + 21} className={x.plateText}>{id}</text>
                      <text x={px + 44} y={py + 75} className={x.mark}>{l.mark}</text>
                    </g>
                  );
                })}
              </g>
            ))}
            <rect x="14" y="528" width="372" height="22" className={x.dock} />
            <text x="200" y="543" className={x.dockText}>رصيف الاستلام والتحميل</text>
          </svg>
          <ul className={x.legend}>
            {metric === 'level' ? (
              <>
                <li><i className={x.kOk} /> متوفر</li>
                <li><i className={x.kLow} /> منخفض</li>
                <li><i className={x.kOut} /> نافد</li>
              </>
            ) : (
              <>
                <li><i className={x.kV1} /> قيمة قليلة</li>
                <li><i className={x.kV2} /> متوسطة</li>
                <li><i className={x.kV3} /> عالية</li>
              </>
            )}
          </ul>
        </section>

        <section className={x.binPanel} aria-live="polite">
          <div className={x.spread}>
            <h2>
              رف <bdi dir="ltr">{shelf}</bdi>
              <small>ممر {aisleName[aisles.indexOf(shelf[0])]}</small>
            </h2>
            <label className={x.field}>
              <span>انتقل إلى رف</span>
              <select className={x.input} value={shelf} onChange={(e) => setShelf(e.target.value)}>
                {aisles.flatMap((a) => [1, 2, 3, 4, 5].map((n) => <option key={a + n}>{a + n}</option>))}
              </select>
            </label>
          </div>
          <ol className={x.bins}>
            {[...on(shelf).sort((a, b) => a.bin - b.bin), ...Array.from({ length: Math.max(0, 4 - on(shelf).length) }, () => null)].map((item, n) => (
              <li key={item?.sku ?? n} className={item ? x.bin : x.binEmpty}>
                {item ? (
                  <>
                    <Bin item={item} />
                    <Link className={x.binName} to={href('item', item.sku)} go={() => go('item', item.sku)}>{item.name}</Link>
                    <Sku code={item.code} />
                    <div className={x.binQty}>
                      <strong className={x.num}>{fmt(item.stock[branch])}</strong> {item.unit}
                      <Status t={levelTone[levelOf(item, branch)]}>{levelLabel[levelOf(item, branch)]}</Status>
                    </div>
                    {levelOf(item, branch) !== 'ok' && <Reorder item={item} shared={shared} asLink />}
                  </>
                ) : (
                  <span className={x.emptyBin}>خانة فارغة</span>
                )}
              </li>
            ))}
          </ol>
        </section>
      </div>
    </>
  );
}

function BranchPick({ value, onChange }: { value: Branch; onChange: (b: Branch) => void }) {
  return (
    <label className={x.field}>
      <span>الفرع</span>
      <select className={x.input} value={value} onChange={(e) => onChange(e.target.value as Branch)}>
        {branches.map((b) => <option key={b} value={b}>{branchName[b]}</option>)}
      </select>
    </label>
  );
}

/* ───────── إضافة وتعديل صنف ───────── */
type ItemData = Omit<Item, 'sku' | 'stock' | 'reorderQty' | 'cat' | 'bin'>;
const shelfPattern = /^[A-D][1-5]$/;
const nextBin = (items: Item[], shelf: string) => items.filter((i) => i.shelf === shelf).reduce((m, i) => Math.max(m, i.bin), 0) + 1;

function ItemForm({ item, items, onClose, onSubmit }: { item?: Item; items: Item[]; onClose: () => void; onSubmit: (data: ItemData, opening: number) => void }) {
  const [v, setV] = useState({ name: item?.name ?? '', code: item?.code ?? '', unit: item?.unit ?? 'قطعة', cost: item ? String(item.cost) : '', reorder: item ? String(item.reorder) : '10', shelf: item?.shelf ?? '', supplier: item?.supplier ?? '', qty: '0' });
  const [error, setError] = useState('');
  const field = (key: keyof typeof v, label: string, mode?: 'numeric' | 'decimal') => (
    <label className={x.field}>
      <span>{label}</span>
      <input className={x.input} inputMode={mode} value={v[key]} onChange={(e) => setV({ ...v, [key]: e.target.value })} />
    </label>
  );
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const code = v.code.trim();
    const shelf = v.shelf.trim().toUpperCase();
    if (!v.name.trim() || !code || !v.unit.trim()) return setError('الاسم والرمز والوحدة مطلوبة.');
    if (items.some((i) => i.sku !== item?.sku && i.code.toUpperCase() === code.toUpperCase())) return setError(`الرمز ${code} مستخدم لصنف آخر.`);
    if (!isMoney(v.cost)) return setError('سعر الوحدة رقم مثل 14.25.');
    if (!isWhole(v.reorder) || !isWhole(v.qty)) return setError('الكمية وحد الطلب عدد صحيح من 0 إلى 9999.');
    if (shelf && !shelfPattern.test(shelf)) return setError('الرف من A1 إلى D5، أو اتركه فارغاً.');
    onSubmit({ name: v.name.trim(), code, unit: v.unit.trim(), cost: Number(v.cost), reorder: Number(v.reorder), shelf, supplier: v.supplier }, Number(v.qty));
  };
  return (
    <Dialog title={item ? 'تعديل الصنف' : 'صنف جديد'} onClose={onClose}>
      <form className={x.stack} onSubmit={submit} noValidate>
        {field('name', 'اسم الصنف')}
        {field('code', 'الباركود أو الرمز')}
        {field('unit', 'الوحدة')}
        {field('cost', 'سعر الوحدة (ر.س)', 'decimal')}
        {field('reorder', 'حد الطلب', 'numeric')}
        {field('shelf', 'الرف')}
        <label className={x.field}>
          <span>المورد</span>
          <select className={x.input} value={v.supplier} onChange={(e) => setV({ ...v, supplier: e.target.value })}>
            <option value="">بدون مورد</option>
            {suppliers.map((n) => <option key={n}>{n}</option>)}
          </select>
        </label>
        {!item && field('qty', 'الرصيد الافتتاحي في الرياض', 'numeric')}
        {error && <p className={x.errorBox} role="alert">{error}</p>}
        <div className={x.dialogRow}>
          <button type="button" className={`${x.btn} ${x.touch}`} onClick={onClose}>إلغاء</button>
          <button className={`${x.btnPrimary} ${x.touch}`}>احفظ</button>
        </div>
      </form>
    </Dialog>
  );
}

/* ───────── استيراد من Excel ───────── */
function parseRows(text: string) {
  const items: Item[] = [];
  const errors: string[] = [];
  text.split('\n').forEach((line, n) => {
    if (!line.trim()) return;
    const [name = '', code = '', unit = '', qty = '', cost = '', reorder = '', place = ''] = line.split(line.includes('\t') ? '\t' : ',').map((c) => c.trim());
    const shelf = place.toUpperCase();
    const bad = !name ? 'اسم الصنف فارغ' : !code ? 'الرمز فارغ' : items.some((i) => i.code === code) ? `الرمز ${code} مكرر` : !unit ? 'الوحدة فارغة' : !isWhole(qty) ? 'الكمية عدد صحيح من 0 إلى 9999' : !isMoney(cost) ? 'السعر رقم مثل 14.25' : !isWhole(reorder) ? 'حد الطلب عدد صحيح' : shelf && !shelfPattern.test(shelf) ? 'الرف من A1 إلى D5' : '';
    if (bad) errors.push(`السطر ${n + 1}: ${bad}`);
    else items.push({ sku: `IM-${uid()}`, code, name, unit, cat: 'عام', cost: Number(cost), reorder: Number(reorder), reorderQty: Math.max(1, Number(reorder)), supplier: '', shelf, bin: nextBin(items, shelf), stock: { ruh: Number(qty), jed: 0, dmm: 0 } });
  });
  return { items, errors };
}

function ImportDialog({ onClose, onImport }: { onClose: () => void; onImport: (items: Item[]) => void }) {
  const [text, setText] = useState('');
  const { items, errors } = parseRows(text);
  return (
    <Dialog title="استيراد من Excel" onClose={onClose}>
      <div className={x.stack}>
        <label className={x.field}>
          <span>الصق الأعمدة: الاسم، الرمز، الوحدة، الكمية، السعر، حد الطلب، الرف</span>
          <textarea className={`${x.input} ${x.importArea}`} rows={6} value={text} onChange={(e) => setText(e.target.value)} />
        </label>
        {!!errors.length && <ul className={x.errorBox} role="alert">{errors.slice(0, 6).map((e) => <li key={e}>{e}</li>)}</ul>}
        {!!items.length && (
          <ul className={x.preview}>
            {items.map((i) => <li key={i.sku}>{i.name} · <Sku code={i.code} /> · {fmt(i.stock.ruh)} {i.unit} · {sar(i.cost, 2)}</li>)}
          </ul>
        )}
        <p>الاستيراد يستبدل كل الأصناف ويمسح الحركات والطلبات والتحويلات.</p>
        <div className={x.dialogRow}>
          <button type="button" className={`${x.btn} ${x.touch}`} onClick={onClose}>إلغاء</button>
          <button type="button" className={`${x.btnPrimary} ${x.touch}`} disabled={!items.length || !!errors.length} onClick={() => onImport(items)}>{items.length ? `استبدل القائمة (${fmt(items.length)})` : 'استبدل القائمة'}</button>
        </div>
      </div>
    </Dialog>
  );
}

/* ───────── قائمة الأصناف ───────── */
type SortKey = 'code' | 'name' | 'shelf' | 'qty' | 'reorder';

function ItemsPage({ shared, onAdd, onReplace }: { shared: Shared; onAdd: (data: ItemData, opening: number) => void; onReplace: (items: Item[]) => void }) {
  const { items, go, href, branch, setBranch } = shared;
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [onlyLow, setOnlyLow] = useState(false);
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'code', dir: 1 });
  const [dialog, setDialog] = useState<'add' | 'import' | null>(null);
  const term = fold(q);
  const value = (i: Item): string | number => (sort.key === 'qty' ? i.stock[branch] : sort.key === 'shelf' ? `${i.shelf}-${i.bin}` : i[sort.key]);
  const list = items
    .filter((i) => (!term || fold(i.name).includes(term) || fold(i.code).includes(term) || fold(i.sku).includes(term)) && (!cat || i.cat === cat) && (!onlyLow || levelOf(i, branch) !== 'ok'))
    .sort((a, b) => sort.dir * String(value(a)).localeCompare(String(value(b)), 'ar', { numeric: true }));
  const reset = () => {
    setQ('');
    setCat('');
    setOnlyLow(false);
  };
  const exportCsv = () =>
    downloadCsv('jard-items.csv', [
      ['الرمز', 'الصنف', 'الرف', 'الوحدة', `الرصيد (${branchName[branch]})`, 'سعر الوحدة', 'القيمة', 'حد الطلب', 'المورد'],
      ...list.map((i) => [i.code, i.name, i.shelf, i.unit, i.stock[branch], i.cost.toFixed(2), (i.cost * i.stock[branch]).toFixed(2), i.reorder, i.supplier || 'بدون مورد']),
    ]);
  const column = (key: SortKey, label: string) => (
    <th aria-sort={sort.key === key ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined}>
      <button type="button" className={x.sortBtn} onClick={() => setSort({ key, dir: sort.key === key && sort.dir === 1 ? -1 : 1 })}>
        {label}{sort.key === key ? (sort.dir === 1 ? ' ↑' : ' ↓') : ''}
      </button>
    </th>
  );
  return (
    <>
      <Head title="الأصناف">
        <button type="button" className={`${x.textLink} ${x.linkBtn}`} onClick={() => setDialog('import')}>استيراد من Excel</button>
        <button type="button" className={`${x.btn} ${x.touch}`} disabled={!list.length} onClick={exportCsv}>تصدير CSV</button>
        <button type="button" className={`${x.btnPrimary} ${x.touch}`} onClick={() => setDialog('add')}><Icon name="plus" size={16} /> أضف صنفاً</button>
      </Head>
      <div className={x.filters}>
        <label className={`${x.field} ${x.grow}`}>
          <span>بحث بالاسم أو الرمز</span>
          <input className={x.input} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="مثال: خوذة أو SF-4006-02" />
        </label>
        <label className={x.field}>
          <span>التصنيف</span>
          <select className={x.input} value={cat} onChange={(e) => setCat(e.target.value)}>
            <option value="">كل التصنيفات</option>
            {[...new Set(items.map((i) => i.cat))].map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <BranchPick value={branch} onChange={setBranch} />
        <button type="button" className={`${x.btn} ${x.toggle}`} aria-pressed={onlyLow} onClick={() => setOnlyLow((v) => !v)}>
          <Icon name="alert" size={16} /> المنخفض والنافد فقط
        </button>
      </div>
      {!items.length ? (
        <Empty title="القائمة فارغة" hint="أضف صنفاً أو استورد أصنافك من Excel." />
      ) : !list.length ? (
        <Empty title="لا أصناف تطابق البحث" hint="جرّب كلمة أخرى أو أزل عوامل التصفية." action={<button type="button" className={`${x.btn} ${x.touch}`} onClick={reset}>امسح البحث</button>} />
      ) : (
        <table className={x.table}>
          <thead>
            <tr>{column('shelf', 'الرف')}{column('name', 'الصنف')}{column('code', 'الرمز')}{column('qty', 'الرصيد')}{column('reorder', 'حد الطلب')}<th>الحالة</th><th>الطلب</th></tr>
          </thead>
          <tbody>
            {list.map((i) => (
              <tr key={i.sku}>
                <td className={x.cBin}><Bin item={i} /></td>
                <td className={x.cName}><Link className={x.textLink} to={href('item', i.sku)} go={() => go('item', i.sku)}>{i.name}</Link></td>
                <td className={x.cSku}><Sku code={i.code} /></td>
                <td className={x.cQty}><strong className={x.qty}>{fmt(i.stock[branch])}</strong> <small>{i.unit}</small></td>
                <td className={x.cMin}><span className={x.num}>{fmt(i.reorder)}</span></td>
                <td className={x.cState}><Status t={levelTone[levelOf(i, branch)]}>{levelLabel[levelOf(i, branch)]}</Status></td>
                <td className={levelOf(i, branch) !== 'ok' || openOrderFor(shared.orders, i.sku) ? x.cOrder : x.cNone}>{levelOf(i, branch) !== 'ok' || openOrderFor(shared.orders, i.sku) ? <Reorder item={i} shared={shared} asLink /> : <span className={x.muted}>لا حاجة</span>}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={7}>
                {arCount(list.length, 'صنف واحد', 'صنفان', 'أصناف', 'صنفاً')}، قيمة المخزون في {branchName[branch]} <bdi>{sar(list.reduce((a, i) => a + i.stock[branch] * i.cost, 0), 2)}</bdi>
              </td>
            </tr>
          </tfoot>
        </table>
      )}
      {dialog === 'add' && <ItemForm items={items} onClose={() => setDialog(null)} onSubmit={(d, n) => { setDialog(null); onAdd(d, n); }} />}
      {dialog === 'import' && <ImportDialog onClose={() => setDialog(null)} onImport={(next) => { setDialog(null); reset(); onReplace(next); }} />}
    </>
  );
}

/* ───────── بطاقة الصنف ───────── */
function ItemPage({ item, moves, shared, onSave, onEdit }: { item: Item; moves: Move[]; shared: Shared; onSave: (reorder: number, qty: number) => void; onEdit: (data: ItemData) => void }) {
  const [editing, setEditing] = useState(false);
  const [branch, setBranch] = useState<Branch>(shared.branch);
  const [reorder, setReorder] = useState(String(item.reorder));
  const [qty, setQty] = useState(String(item.reorderQty));
  const [err, setErr] = useState<{ reorder?: string; qty?: string }>({});
  const [pending, run] = usePending();
  // الرصيد بعد كل حركة يُحسب رجوعاً من الرصيد الحالي
  let balance = item.stock[branch];
  const log = moves
    .filter((m) => m.sku === item.sku && m.branch === branch)
    .map((m) => {
      const after = balance;
      balance -= m.delta;
      return { ...m, after };
    });
  const save = (e: FormEvent) => {
    e.preventDefault();
    const next = {
      reorder: isWhole(reorder) ? undefined : 'أدخل عدداً صحيحاً من 0 إلى 9999',
      qty: isWhole(qty) && Number(qty) > 0 ? undefined : 'أدخل عدداً صحيحاً من 1 إلى 9999',
    };
    setErr(next);
    if (!next.reorder && !next.qty) run(() => onSave(Number(reorder), Number(qty)), 500);
  };
  return (
    <>
      <Head title={item.name} sub={`${item.cat}، ${item.supplier || 'بدون مورد'}`}>
        <button type="button" className={`${x.btn} ${x.touch}`} onClick={() => setEditing(true)}>عدّل الصنف</button>
        <Link className={`${x.btn} ${x.touch}`} to={shared.href('items')} go={() => shared.go('items')}>
          <Icon name="arrowR" size={16} /> كل الأصناف
        </Link>
      </Head>
      <div className={x.itemGrid}>
        <section className={x.label}>
          <dl className={x.address}>
            <div><dt>العنوان</dt><dd><Bin item={item} /></dd></div>
            <div><dt>الرمز</dt><dd><Sku code={item.code} /></dd></div>
            <div><dt>سعر {item.unit}</dt><dd>{sar(item.cost, 2)}</dd></div>
          </dl>
          <div className={x.labelBody}>
            <p>
              <strong className={x.balance}>{fmt(item.stock.ruh)}</strong> {item.unit} في مستودع الرياض
              <Status t={levelTone[levelOf(item)]}>{levelLabel[levelOf(item)]}</Status>
            </p>
            <div className={x.codeBox}>
              <Barcode code={item.code} height={56} />
              <Sku code={item.code} />
            </div>
            <Reorder item={item} shared={shared} />
          </div>
        </section>

        <div className={x.stack}>
          <section className={x.panel}>
            <h2>الرصيد حسب الفرع</h2>
            <ul className={x.branchList}>
              {branches.map((b) => (
                <li key={b}>
                  <span>{branchName[b]}</span>
                  <span><strong className={x.qty}>{fmt(item.stock[b])}</strong> {item.unit}</span>
                </li>
              ))}
            </ul>
          </section>
          <form className={x.panel} onSubmit={save} noValidate>
            <h2>إعادة الطلب</h2>
            <div className={x.formGrid}>
              <label className={x.field}>
                <span>حد إعادة الطلب</span>
                <input className={x.input} inputMode="numeric" value={reorder} onChange={(e) => setReorder(e.target.value)} aria-invalid={!!err.reorder} />
                {err.reorder && <em className={x.error} role="alert">{err.reorder}</em>}
              </label>
              <label className={x.field}>
                <span>كمية الطلب المقترحة</span>
                <input className={x.input} inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} aria-invalid={!!err.qty} />
                {err.qty && <em className={x.error} role="alert">{err.qty}</em>}
              </label>
              <button className={`${x.btnPrimary} ${x.touch}`} disabled={pending}>{pending ? 'جارٍ الحفظ' : 'احفظ'}</button>
            </div>
          </form>
        </div>
      </div>

      {editing && <ItemForm item={item} items={shared.items} onClose={() => setEditing(false)} onSubmit={(d) => { setEditing(false); setReorder(String(d.reorder)); onEdit(d); }} />}

      <section className={x.panel}>
        <div className={x.spread}>
          <h2>سجل الحركات</h2>
          <div className={x.segmented} role="group" aria-label="فرع السجل">
            {branches.map((b) => (
              <button key={b} type="button" aria-pressed={branch === b} onClick={() => setBranch(b)}>{branchName[b].replace('مستودع ', '').replace('فرع ', '')}</button>
            ))}
          </div>
        </div>
        {!log.length ? (
          <Empty title="لا حركات في هذا الفرع بعد" hint="تظهر هنا التحويلات وتسويات الجرد والاستلام." />
        ) : (
          <ol className={x.log}>
            {log.map((m) => (
              <li key={m.id} className={m.kind === 'adjust' ? x.logAdjust : undefined}>
                <time dateTime={m.date}>{gDate(m.date)}</time>
                <span className={x.logKind}>
                  <strong>{moveLabel[m.kind]}</strong>
                  <small>{m.note}</small>
                </span>
                <span className={`${x.delta} ${m.delta < 0 ? x.minus : x.plus}`}>
                  <bdi dir="ltr">{signed(m.delta)}</bdi> {item.unit} {m.delta < 0 ? 'خارج' : 'داخل'}
                </span>
                <span className={x.muted}>الرصيد <bdi dir="ltr">{fmt(m.after)}</bdi> {item.unit}</span>
              </li>
            ))}
          </ol>
        )}
      </section>
    </>
  );
}

/* ───────── الجرد ───────── */
function CountPage({ shared, counts, setCounts, onPost }: { shared: Shared; counts: Counts; setCounts: (f: (c: Counts) => Counts) => void; onPost: (b: Branch) => void }) {
  const { items, go, href } = shared;
  const [branch, setBranch] = useState<Branch>('ruh');
  const [code, setCode] = useState('');
  const [active, setActive] = useState<string | null>(null);
  const [qty, setQty] = useState('');
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState<'post' | 'clear' | null>(null);
  const [scanning, runScan] = usePending();
  const [posting, runPost] = usePending();
  const entries = counts[branch];
  const current = items.find((i) => i.sku === active);
  const report = items.filter((i) => i.sku in entries).map((i) => ({ item: i, counted: entries[i.sku], diff: entries[i.sku] - i.stock[branch] }));
  const off = report.filter((r) => r.diff !== 0);
  const value = off.reduce((a, r) => a + r.diff * r.item.cost, 0);

  const scan = (raw: string) => {
    const t = raw.trim().toUpperCase();
    const hit = items.find((i) => i.code.toUpperCase() === t || i.sku.toUpperCase() === t || i.sku === `JRD-${t}`);
    if (!hit) {
      setError(t ? `لا يوجد صنف بالرمز ${t}. اكتب الباركود أو رمز الصنف كما على الرف.` : 'أدخل رمز الصنف أولاً.');
      return;
    }
    setError('');
    setActive(null);
    runScan(() => {
      setActive(hit.sku);
      setQty(hit.sku in entries ? String(entries[hit.sku]) : '');
      setCode('');
    }, 450);
  };
  const record = (e: FormEvent) => {
    e.preventDefault();
    if (!current) return;
    if (!isWhole(qty)) {
      setError('أدخل الكمية المعدودة، من 0 إلى 9999.');
      return;
    }
    setCounts((c) => ({ ...c, [branch]: { ...c[branch], [current.sku]: Number(qty) } }));
    setError('');
    setActive(null);
  };
  const step = (d: number) => setQty((v) => String(Math.max(0, Math.min(9999, (Number(v) || 0) + d))));
  const remove = (sku: string) =>
    setCounts((c) => {
      const next = { ...c[branch] };
      delete next[sku];
      return { ...c, [branch]: next };
    });

  return (
    <>
      <Head title="الجرد">
        <label className={x.field}>
          <span>فرع الجرد</span>
          <select className={x.input} value={branch} onChange={(e) => { setBranch(e.target.value as Branch); setActive(null); setError(''); }}>
            {branches.map((b) => <option key={b} value={b}>{branchName[b]}</option>)}
          </select>
        </label>
      </Head>
      <div className={x.countGrid}>
        <section className={x.scanner} aria-label="قراءة الباركود">
          <form className={x.scanForm} onSubmit={(e) => { e.preventDefault(); scan(code); }}>
            <label className={`${x.field} ${x.grow}`}>
              <span>رمز الصنف</span>
              <input className={x.input} dir="ltr" value={code} onChange={(e) => setCode(e.target.value)} placeholder="TL-1014-21" aria-invalid={!!error && !current} />
            </label>
            <button className={`${x.btnPrimary} ${x.touch}`} disabled={scanning || posting}>
              <Icon name="barcode" size={18} /> اقرأ
            </button>
          </form>
          {error && <p className={x.errorBox} role="alert">{error}</p>}
          {current && (
            <form className={x.entry} onSubmit={record}>
              <h2>{current.name}</h2>
              <div className={x.codeBox}>
                <Barcode code={current.code} height={40} />
                <Sku code={current.code} />
              </div>
              <p>الرف <Bin item={current} />، رصيد النظام <bdi dir="ltr">{fmt(current.stock[branch])}</bdi> {current.unit}</p>
              <div className={x.stepper}>
                <button type="button" onClick={() => step(-1)} aria-label="أنقص واحداً"><Icon name="minus" /></button>
                <input inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} aria-label="الكمية المعدودة" placeholder="0" autoFocus />
                <button type="button" onClick={() => step(1)} aria-label="زد واحداً"><Icon name="plus" /></button>
              </div>
              <button className={`${x.btnPrimary} ${x.touch}`} disabled={posting}>سجّل العدد</button>
            </form>
          )}
          <h2 className={x.sub}>أصناف الفرع</h2>
          {!items.length && <p className={x.muted}>لا أصناف بعد. أضفها من صفحة الأصناف.</p>}
          <ul className={x.checklist}>
            {[...items].sort((a, b) => `${a.shelf}-${a.bin}`.localeCompare(`${b.shelf}-${b.bin}`, 'en', { numeric: true })).map((i) => (
              <li key={i.sku}>
                <button type="button" disabled={posting} onClick={() => scan(i.code)} className={i.sku in entries ? x.counted : undefined} aria-current={i.sku === active || undefined}>
                  <Bin item={i} />
                  <span className={x.grow}>{i.name}<Sku code={i.code} /></span>
                  {i.sku in entries ? <span className={x.tick}><Icon name="check" size={14} /> <b className={x.qty}>{fmt(entries[i.sku])}</b></span> : <span className={x.muted}>لم يُعد</span>}
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section className={x.panel} aria-label="تقرير الفروقات">
          <h2>تقرير الفروقات</h2>
          {!report.length ? (
            <Empty title="لا يوجد عدّ بعد" hint="اختر صنفاً من القائمة أو اكتب رمزه." />
          ) : (
            <>
              <div className={x.scroll}>
                <table className={x.variance}>
                  <thead>
                    <tr><th>الصنف</th><th>النظام</th><th>المعدود</th><th>الفرق</th><th><span className={x.srOnly}>حذف</span></th></tr>
                  </thead>
                  <tbody>
                    {report.map((r) => (
                      <tr key={r.item.sku}>
                        <td><Link className={x.textLink} to={href('item', r.item.sku)} go={() => go('item', r.item.sku)}>{r.item.name}</Link></td>
                        <td className={x.num}>{fmt(r.item.stock[branch])}</td>
                        <td className={x.num}>{fmt(r.counted)}</td>
                        <td>
                          <Status t={r.diff === 0 ? 'ok' : r.diff < 0 ? 'bad' : 'info'}>
                            {r.diff === 0 ? 'مطابق' : <>{r.diff < 0 ? 'عجز' : 'زيادة'} <bdi dir="ltr">{signed(r.diff)}</bdi></>}
                          </Status>
                        </td>
                        <td><button type="button" className={x.iconBtn} disabled={posting} onClick={() => remove(r.item.sku)} aria-label={`احذف عدّ ${r.item.name}`}><Icon name="x" size={16} /></button></td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr><td colSpan={5}>{off.length} من {report.length} فيها فرق، أثر القيمة <bdi dir="ltr">{value > 0 ? '+' : ''}{fmt(value, 2)}</bdi> ر.س</td></tr>
                  </tfoot>
                </table>
              </div>
              <div className={x.row}>
                <button type="button" className={`${x.btnPrimary} ${x.touch}`} disabled={posting} onClick={() => setConfirm('post')}>
                  {posting ? 'جارٍ الترحيل' : off.length ? 'رحّل التسوية' : 'اعتمد الجرد المطابق'}
                </button>
                <button type="button" className={`${x.btnDanger} ${x.touch}`} disabled={posting} onClick={() => setConfirm('clear')}>ألغِ العدّ</button>
                <button type="button" className={`${x.btn} ${x.touch}`} onClick={() => downloadCsv('jard-variance.csv', [['الرمز', 'الصنف', 'الوحدة', 'الرصيد', 'المعدود', 'الفرق', 'أثر القيمة'], ...report.map((r) => [r.item.code, r.item.name, r.item.unit, r.item.stock[branch], r.counted, r.diff, (r.diff * r.item.cost).toFixed(2)])])}>تصدير CSV</button>
              </div>
            </>
          )}
        </section>
      </div>
      {confirm && (
        <Dialog title={confirm === 'post' ? 'ترحيل تسوية الجرد' : 'إلغاء العدّ'} onClose={() => setConfirm(null)}>
          <p>
            {confirm === 'post'
              ? `سيصبح رصيد ${branchName[branch]} مطابقاً للمعدود، وتُضاف حركة تسوية لكل صنف فيه فرق (${off.length}).`
              : `ستُحذف أعداد ${arCount(report.length, 'صنف واحد', 'صنفين', 'أصناف', 'صنفاً')} في ${branchName[branch]} دون تغيير الرصيد.`}
          </p>
          <div className={x.dialogRow}>
            <button type="button" className={`${x.btn} ${x.touch}`} onClick={() => setConfirm(null)}>إلغاء</button>
            <button
              type="button"
              className={`${confirm === 'post' ? x.btnPrimary : x.btnDanger} ${x.touch}`}
              onClick={() => {
                setConfirm(null);
                setActive(null);
                if (confirm === 'post') runPost(() => onPost(branch));
                else setCounts((c) => ({ ...c, [branch]: {} }));
              }}
            >
              {confirm === 'post' ? 'رحّل' : 'احذف العدّ'}
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}

/* ───────── التحويلات ───────── */
function TransfersPage({ items, transfers, onCreate, onReceive, onCancel }: { items: Item[]; transfers: Transfer[]; onCreate: (sku: string, from: Branch, to: Branch, qty: number) => void; onReceive: (t: Transfer) => void; onCancel: (t: Transfer) => void }) {
  const [sku, setSku] = useState(items[0]?.sku ?? '');
  const [from, setFrom] = useState<Branch>('ruh');
  const [to, setTo] = useState<Branch>('jed');
  const [qty, setQty] = useState('');
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const item = items.find((i) => i.sku === sku) ?? items[0];
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!item) return;
    const n = Number(qty);
    if (from === to) return setError('اختر فرعين مختلفين.');
    if (!isWhole(qty) || n === 0) return setError('أدخل كمية صحيحة أكبر من صفر.');
    if (n > item.stock[from]) return setError(`المتاح في ${branchName[from]} ${fmt(item.stock[from])} ${item.unit} فقط.`);
    setError('');
    run(() => {
      onCreate(item.sku, from, to, n);
      setQty('');
    });
  };
  const pick = (value: Branch, set: (b: Branch) => void, label: string) => (
    <label className={x.field}>
      <span>{label}</span>
      <select className={x.input} value={value} onChange={(e) => { set(e.target.value as Branch); setError(''); }}>
        {branches.map((b) => <option key={b} value={b}>{branchName[b]}</option>)}
      </select>
    </label>
  );
  return (
    <>
      <Head title="التحويلات بين الفروع" />
      {!transfers.length ? (
        <Empty title="لا تحويلات بعد" hint="يظهر هنا كل تحويل بعد إرساله." />
      ) : (
        <ul className={x.transfers}>
          {transfers.map((t) => {
            const it = items.find((i) => i.sku === t.sku);
            return (
              <li key={t.id}>
                <bdi dir="ltr" className={x.sku}>TR-{t.no}</bdi>
                <span className={x.tName}>{it?.name}</span>
                <span>{branchName[t.from]} <span aria-hidden="true">←</span><span className={x.srOnly}>إلى</span> {branchName[t.to]}</span>
                <span><strong className={x.qty}>{fmt(t.qty)}</strong> {it?.unit}</span>
                <time dateTime={t.date}>{gDate(t.date)}</time>
                <Status t={t.cancelled ? 'bad' : t.done ? 'ok' : 'warn'}>{t.cancelled ? 'ملغى' : t.done ? 'وصل' : 'في الطريق'}</Status>
                <span className={x.tActions}>
                  {!t.done && !t.cancelled && (
                    <>
                      <button type="button" className={`${x.btn} ${x.touch}`} onClick={() => onReceive(t)}>استلم</button>
                      <button type="button" className={`${x.btnDanger} ${x.touch}`} onClick={() => onCancel(t)}>ألغِ</button>
                    </>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {!item ? <Empty title="لا أصناف للتحويل" hint="أضف صنفاً من صفحة الأصناف." /> : <form className={x.panel} onSubmit={submit} noValidate>
        <h2>تحويل جديد</h2>
        <div className={x.formGrid}>
          <label className={x.field}>
            <span>الصنف</span>
            <select className={x.input} value={item.sku} onChange={(e) => { setSku(e.target.value); setError(''); }}>
              {items.map((i) => <option key={i.sku} value={i.sku}>{i.name}</option>)}
            </select>
          </label>
          {pick(from, setFrom, 'من')}
          {pick(to, setTo, 'إلى')}
          <label className={x.field}>
            <span>الكمية (المتاح {fmt(item.stock[from])} {item.unit})</span>
            <input className={x.input} inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} aria-invalid={!!error} />
          </label>
          <button className={`${x.btnPrimary} ${x.touch}`} disabled={pending}>{pending ? 'جارٍ الإرسال' : 'أرسل التحويل'}</button>
        </div>
        {error && <p className={x.errorBox} role="alert">{error}</p>}
      </form>}
    </>
  );
}

/* ───────── طلبات الشراء ───────── */
const orderTotal = (o: Order, items: Item[]) => o.lines.reduce((a, l) => a + (o.status === 'received' ? (l.got ?? 0) : l.qty) * (items.find((i) => i.sku === l.sku)?.cost ?? 0), 0);

const lateDays = (o: Order) => (o.status === 'sent' && o.expected ? Math.max(0, daysBetween(o.expected, todayIso())) : 0);
const isPartial = (o: Order) => o.status === 'received' && o.lines.some((l) => (l.got ?? 0) < l.qty);
const daysText = (n: number) => arCount(n, 'يوم', 'يومين', 'أيام', 'يوماً');

function OrdersPage({ shared, onNew }: { shared: Shared; onNew: (sku: string) => void }) {
  const { orders, items, go, href } = shared;
  const free = items.filter((i) => i.supplier && !openOrderFor(orders, i.sku));
  const [sku, setSku] = useState('');
  const chosen = free.find((i) => i.sku === sku) ?? free[0];
  return (
    <>
      <Head title="طلبات الشراء">
        {chosen && (
          <form className={x.newOrder} onSubmit={(e) => { e.preventDefault(); onNew(chosen.sku); }}>
            <label className={x.field}>
              <span>أضف صنفاً إلى طلب مورده</span>
              <select className={x.input} value={chosen.sku} onChange={(e) => setSku(e.target.value)}>
                {free.map((i) => <option key={i.sku} value={i.sku}>{i.name}</option>)}
              </select>
            </label>
            <button className={`${x.btnPrimary} ${x.touch}`}><Icon name="plus" size={16} /> أضف</button>
          </form>
        )}
      </Head>
      <div className={x.orders}>
        {(['draft', 'sent', 'received'] as const).map((st) => {
          const list = orders.filter((o) => o.status === st);
          return (
            <section key={st}>
              <h2>{statusLabel[st]} <span className={x.num}>{list.length}</span></h2>
              <ul className={x.band}>
                {!list.length && <li className={x.none}>{st === 'draft' ? 'لا مسودات. أضف صنفاً من الأعلى أو من قائمة الأصناف.' : 'لا طلبات في هذه المرحلة.'}</li>}
                {list.map((o) => (
                  <li key={o.id}>
                    <Link className={x.orderRow} to={href('orders', o.id)} go={() => go('orders', o.id)}>
                      <bdi dir="ltr" className={x.sku}>{poNo(o)}</bdi>
                      <span className={x.oName}>{o.supplier}</span>
                      <span>
                        {lateDays(o) > 0 && <Status t="bad">متأخر {daysText(lateDays(o))}</Status>}
                        {isPartial(o) && <Status t="warn">استلام جزئي</Status>}
                      </span>
                      <span>عدد الأصناف {o.lines.length}</span>
                      <time dateTime={o.created}>{gDate(o.created)}</time>
                      <strong className={x.oSum}>{sar(orderTotal(o, items) * (1 + VAT), 2)}</strong>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </>
  );
}

interface OrderProps {
  order: Order;
  shared: Shared;
  onQty: (sku: string, qty: number) => void;
  onDrop: () => void;
  onLines: (lines: Line[]) => void;
  onCopy: (text: string) => void;
  onSend: () => void;
  onReceive: (got: Record<string, number>) => void;
}

function OrderPage({ order, shared, onQty, onLines, onCopy, onDrop, onSend, onReceive }: OrderProps) {
  const { items, go, href } = shared;
  const [dialog, setDialog] = useState<'receive' | 'delete' | null>(null);
  const [got, setGot] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const [removed, setRemoved] = useState<{ line: Line; at: number } | null>(null);
  const sub = orderTotal(order, items);
  const bad = !order.lines.length || order.lines.some((l) => l.qty < 1);
  const whatsapp = () =>
    [
      `طلب شراء ${poNo(order)}`,
      `التاريخ: ${gDate(order.created, { day: 'numeric', month: 'long', year: 'numeric' })}`,
      ...order.lines.map((l) => {
        const it = items.find((i) => i.sku === l.sku);
        return it ? `- ${it.code} | ${it.name} | ${fmt(l.qty)} ${it.unit}` : '';
      }),
      `الإجمالي مع الضريبة: ${sar(order.lines.reduce((a, l) => a + l.qty * (items.find((i) => i.sku === l.sku)?.cost ?? 0), 0) * (1 + VAT), 2)}`,
    ].join('\n');
  const stage = ['draft', 'sent', 'received'].indexOf(order.status);
  const dates = [order.created, order.sent, order.received];
  const openReceive = () => {
    setGot(Object.fromEntries(order.lines.map((l) => [l.sku, String(l.qty)])));
    setError('');
    setDialog('receive');
  };
  const receive = (e: FormEvent) => {
    e.preventDefault();
    if (order.lines.some((l) => !isWhole(got[l.sku] ?? '', l.qty))) return setError('الكمية المستلمة عدد صحيح من 0 حتى الكمية المطلوبة.');
    if (order.lines.every((l) => Number(got[l.sku]) === 0)) return setError('لا يمكن تأكيد استلام فارغ.');
    setDialog(null);
    run(() => onReceive(Object.fromEntries(order.lines.map((l) => [l.sku, Number(got[l.sku])]))));
  };
  return (
    <>
      <Head title={`طلب شراء ${poNo(order)}`} sub={lateDays(order) > 0 ? `${order.supplier} · متأخر ${daysText(lateDays(order))}` : order.supplier}>
        <button type="button" className={`${x.btn} ${x.touch}`} disabled={!order.lines.length} onClick={() => onCopy(whatsapp())}>نسخ للواتساب</button>
        <Link className={`${x.btn} ${x.touch}`} to={href('orders')} go={() => go('orders')}><Icon name="arrowR" size={16} /> كل الطلبات</Link>
      </Head>
      <ol className={x.steps}>
        {(['draft', 'sent', 'received'] as const).map((st, n) => (
          <li key={st} className={n <= stage ? x.reached : undefined} aria-current={n === stage ? 'step' : undefined}>
            <strong>{statusLabel[st]}</strong>
            <small>{dates[n] ? gDate(dates[n]) : 'لم يتم بعد'}</small>
          </li>
        ))}
      </ol>
      <section className={x.panel}>
        <ul className={x.lines}>
          {order.lines.map((l) => {
            const it = items.find((i) => i.sku === l.sku);
            if (!it) return null;
            return (
              <li key={l.sku}>
                <span className={x.grow}>
                  <Link className={x.textLink} to={href('item', it.sku)} go={() => go('item', it.sku)}>{it.name}</Link>
                  <small><Sku code={it.code} /> سعر الوحدة {sar(it.cost, 2)}</small>
                </span>
                {order.status === 'draft' ? (
                  <label className={x.qtyField}>
                    <span>الكمية ({it.unit})</span>
                    <input className={x.input} type="number" min="1" max="9999" value={l.qty || ''} disabled={pending} aria-invalid={l.qty < 1} onChange={(e) => onQty(l.sku, Math.max(0, Math.min(9999, Math.floor(Number(e.target.value) || 0))))} />
                  </label>
                ) : (
                  <span>{order.status === 'received' ? <>وصل <bdi dir="ltr">{fmt(l.got ?? 0)}</bdi> من </> : 'الكمية '}<bdi dir="ltr">{fmt(l.qty)}</bdi> {it.unit}</span>
                )}
                <strong>{sar((order.status === 'received' ? (l.got ?? 0) : l.qty) * it.cost, 2)}</strong>
                {order.status === 'draft' && (
                  <button type="button" className={`${x.btn} ${x.touch}`} disabled={pending} aria-label={`حذف ${it.name}`} onClick={() => { setRemoved({ line: l, at: order.lines.indexOf(l) }); onLines(order.lines.filter((v) => v.sku !== l.sku)); }}>حذف</button>
                )}
              </li>
            );
          })}
        </ul>
        {removed && order.status === 'draft' && !order.lines.some((l) => l.sku === removed.line.sku) && (
          <p className={x.undo} role="status">
            حُذف السطر
            <button type="button" className={`${x.btn} ${x.touch}`} onClick={() => { onLines([...order.lines.slice(0, removed.at), removed.line, ...order.lines.slice(removed.at)]); setRemoved(null); }}>إلغاء الحذف</button>
          </p>
        )}
        <dl className={x.totals}>
          <div><dt>المجموع</dt><dd>{sar(sub, 2)}</dd></div>
          <div><dt>ضريبة القيمة المضافة 15%</dt><dd>{sar(sub * VAT, 2)}</dd></div>
          <div className={x.grand}><dt>الإجمالي</dt><dd>{sar(sub * (1 + VAT), 2)}</dd></div>
        </dl>
        {bad && <p className={x.errorBox} role="alert">أضف سطراً واحداً على الأقل بكمية 1 أو أكثر قبل الإرسال.</p>}
        <div className={x.row}>
          {order.status === 'draft' && (
            <>
              <button type="button" className={`${x.btnPrimary} ${x.touch}`} disabled={pending || bad} onClick={() => run(onSend)}>
                <Icon name="send" size={16} /> {pending ? 'جارٍ الإرسال' : 'أرسل'}
              </button>
              <button type="button" className={`${x.btnDanger} ${x.touch}`} disabled={pending} onClick={() => setDialog('delete')}>احذف المسودة</button>
            </>
          )}
          {order.status === 'sent' && (
            <button type="button" className={`${x.btnPrimary} ${x.touch}`} disabled={pending} onClick={openReceive}>
              <Icon name="truck" size={16} /> {pending ? 'جارٍ الإدخال' : 'استلم'}
            </button>
          )}
          {order.status === 'received' && <p>دخلت الكميات المستلمة إلى رصيد مستودع الرياض.</p>}
        </div>
      </section>
      {dialog === 'delete' && (
        <Dialog title="حذف المسودة" onClose={() => setDialog(null)}>
          <p>سيُحذف طلب <bdi dir="ltr">{poNo(order)}</bdi> بكل أصنافه. لم يُرسل للمورد بعد.</p>
          <div className={x.dialogRow}>
            <button type="button" className={`${x.btn} ${x.touch}`} onClick={() => setDialog(null)}>إلغاء</button>
            <button type="button" className={`${x.btnDanger} ${x.touch}`} onClick={onDrop}>احذف</button>
          </div>
        </Dialog>
      )}
      {dialog === 'receive' && (
        <Dialog title="استلام البضاعة" onClose={() => setDialog(null)}>
          <form onSubmit={receive} className={x.stack} noValidate>
            {order.lines.map((l) => (
              <label key={l.sku} className={x.field}>
                <span>{items.find((i) => i.sku === l.sku)?.name}، المطلوب {fmt(l.qty)}</span>
                <input className={x.input} inputMode="numeric" value={got[l.sku] ?? ''} onChange={(e) => setGot((g) => ({ ...g, [l.sku]: e.target.value }))} />
              </label>
            ))}
            {error && <p className={x.errorBox} role="alert">{error}</p>}
            <div className={x.dialogRow}>
              <button type="button" className={`${x.btn} ${x.touch}`} onClick={() => setDialog(null)}>إلغاء</button>
              <button className={`${x.btnPrimary} ${x.touch}`}>رحّل</button>
            </div>
          </form>
        </Dialog>
      )}
    </>
  );
}

/* ───────── التطبيق ───────── */
export default function Jard() {
  const { page, param, go, href } = useRoute('jard', pages, pages[0]);
  const [branch, setBranch] = useState<Branch>('ruh');
  const [items, setItems] = usePersisted<Item[]>('jard:v2:items', seedItems);
  const [moves, setMoves] = usePersisted<Move[]>('jard:v2:moves', seedMoves);
  const [orders, setOrders] = usePersisted<Order[]>('jard:v2:orders', seedOrders);
  const [transfers, setTransfers] = usePersisted<Transfer[]>('jard:v2:transfers', seedTransfers);
  const [counts, setCounts] = usePersisted<Counts>('jard:v2:counts', { ruh: {}, jed: {}, dmm: {} });
  const [toast, show] = useToast();
  useTitle(`${pageTitle[page]} | جرد`);

  /** يغيّر الأرصدة ويسجل الحركات معاً */
  const applyStock = (changes: { sku: string; branch: Branch; delta: number; kind: MoveKind; note: string }[]) => {
    const date = todayIso();
    setItems((list) =>
      list.map((i) => {
        const mine = changes.filter((c) => c.sku === i.sku);
        if (!mine.length) return i;
        const stock = { ...i.stock };
        mine.forEach((c) => (stock[c.branch] += c.delta));
        return { ...i, stock };
      }),
    );
    setMoves((m) => [...changes.map((c) => ({ ...c, id: uid(), date })), ...m]);
  };

  const draftFor = (sku: string) => {
    const item = items.find((i) => i.sku === sku);
    if (!item || !item.supplier || openOrderFor(orders, sku)) return;
    const line = { sku, qty: item.reorderQty };
    const draft = orders.find((o) => o.status === 'draft' && o.supplier === item.supplier);
    const no = draft?.no ?? nextNo(orders, 187);
    setOrders((list) =>
      draft
        ? list.map((o) => (o.id === draft.id ? { ...o, lines: [...o.lines, line] } : o))
        : [{ id: `po-${no}`, no, supplier: item.supplier, lines: [line], status: 'draft', created: todayIso() }, ...list],
    );
    show(`أضيف ${item.name} إلى المسودة ${poNo({ no, created: draft?.created ?? todayIso() })}`);
  };
  const patchOrder = (id: string, patch: (o: Order) => Order) => setOrders((list) => list.map((o) => (o.id === id ? patch(o) : o)));

  const shared: Shared = { items, orders, go, href, draftFor, branch, setBranch };

  const addItem = (data: ItemData, opening: number) => {
    setItems((list) => [...list, { ...data, sku: `IT-${uid()}`, cat: 'عام', reorderQty: Math.max(1, data.reorder), bin: nextBin(list, data.shelf), stock: { ruh: opening, jed: 0, dmm: 0 } }]);
    show(`أضيف ${data.name}`);
  };
  const replaceItems = (next: Item[]) => {
    setItems(next);
    setMoves([]);
    setOrders([]);
    setTransfers([]);
    setCounts({ ruh: {}, jed: {}, dmm: {} });
    show(`استُورد ${arCount(next.length, 'صنف واحد', 'صنفان', 'أصناف', 'صنفاً')}`);
  };

  useStartBlank(() => {
    // records tied to a seeded item go with it; items the visitor added or imported stay
    const seeded = new Set(rows.map(([n]) => `JRD-${n}`));
    const mine = (r: { sku: string }) => !seeded.has(r.sku);
    const keep = (c: Record<string, number>) => Object.fromEntries(Object.entries(c).filter(([sku]) => !seeded.has(sku)));
    setItems((list) => list.filter(mine));
    setMoves((list) => list.filter(mine));
    setOrders((list) => list.map((o) => ({ ...o, lines: o.lines.filter(mine) })).filter((o) => o.lines.length));
    setTransfers((list) => list.filter(mine));
    setCounts((c) => ({ ruh: keep(c.ruh), jed: keep(c.jed), dmm: keep(c.dmm) }));
  });

  const postCount = (branch: Branch) => {
    const changes = items
      .filter((i) => i.sku in counts[branch] && counts[branch][i.sku] !== i.stock[branch])
      .map((i) => ({ sku: i.sku, branch, delta: counts[branch][i.sku] - i.stock[branch], kind: 'adjust' as const, note: 'ترحيل فرق الجرد' }));
    applyStock(changes);
    setCounts((c) => ({ ...c, [branch]: {} }));
    show(changes.length ? `رُحّلت التسوية على ${arCount(changes.length, 'صنف واحد', 'صنفين', 'أصناف', 'صنفاً')}` : 'اعتُمد الجرد دون فروقات');
  };

  const notFound = (what: string, back: Page) => (
    <>
      <Head title={`${what} غير موجود`} />
      <Empty title="لم نجد هذا السجل" hint="ربما حُذف أو أن الرابط غير صحيح." action={<Link className={`${x.btn} ${x.touch}`} to={href(back)} go={() => go(back)}>عد إلى {pageTitle[back]}</Link>} />
    </>
  );

  let view: ReactNode;
  switch (page) {
    case 'map':
      view = <MapPage shared={shared} />;
      break;
    case 'items':
      view = <ItemsPage shared={shared} onAdd={addItem} onReplace={replaceItems} />;
      break;
    case 'item': {
      const item = items.find((i) => i.sku === param);
      view = item ? (
        <ItemPage
          item={item}
          moves={moves}
          shared={shared}
          onSave={(reorder, reorderQty) => {
            setItems((list) => list.map((i) => (i.sku === item.sku ? { ...i, reorder, reorderQty } : i)));
            show('حُفظ حد الطلب');
          }}
          onEdit={(data) => {
            setItems((list) => list.map((i) => (i.sku === item.sku ? { ...i, ...data, bin: data.shelf === i.shelf ? i.bin : nextBin(list, data.shelf) } : i)));
            show('حُفظ الصنف');
          }}
        />
      ) : (
        notFound('الصنف', 'items')
      );
      break;
    }
    case 'count':
      view = <CountPage shared={shared} counts={counts} setCounts={setCounts} onPost={postCount} />;
      break;
    case 'transfers':
      view = (
        <TransfersPage
          items={items}
          transfers={transfers}
          onCreate={(sku, from, to, qty) => {
            const no = nextNo(transfers, 500);
            setTransfers((list) => [{ id: `tr-${no}`, no, sku, from, to, qty, date: todayIso(), done: false }, ...list]);
            applyStock([{ sku, branch: from, delta: -qty, kind: 'out', note: `إلى ${branchName[to]} برقم TR-${no}` }]);
            show(`أُرسل التحويل TR-${no}`);
          }}
          onReceive={(t) => {
            setTransfers((list) => list.map((v) => (v.id === t.id ? { ...v, done: true } : v)));
            applyStock([{ sku: t.sku, branch: t.to, delta: t.qty, kind: 'in', note: `من ${branchName[t.from]} برقم TR-${t.no}` }]);
            show(`وصل التحويل TR-${t.no} وزاد رصيد ${branchName[t.to]}`);
          }}
          onCancel={(t) => {
            setTransfers((list) => list.map((v) => (v.id === t.id ? { ...v, cancelled: true } : v)));
            applyStock([{ sku: t.sku, branch: t.from, delta: t.qty, kind: 'in', note: `إلغاء التحويل TR-${t.no}` }]);
            show(`أُلغي التحويل TR-${t.no} وعاد الرصيد إلى ${branchName[t.from]}`);
          }}
        />
      );
      break;
    case 'orders': {
      const order = orders.find((o) => o.id === param);
      if (!param) view = <OrdersPage shared={shared} onNew={draftFor} />;
      else if (!order) view = notFound('الطلب', 'orders');
      else
        view = (
          <OrderPage
            order={order}
            shared={shared}
            onQty={(sku, qty) => patchOrder(order.id, (o) => ({ ...o, lines: o.lines.map((l) => (l.sku === sku ? { ...l, qty } : l)) }))}
            onLines={(lines) => patchOrder(order.id, (o) => ({ ...o, lines }))}
            onCopy={(text) => {
              if (!navigator.clipboard) return show('تعذر النسخ. افتح الصفحة برابط https.', 'err');
              navigator.clipboard.writeText(text).then(() => show('نُسخ الطلب'), () => show('تعذر النسخ. اسمح بالوصول إلى الحافظة.', 'err'));
            }}
            onDrop={() => {
              setOrders((list) => list.filter((o) => o.id !== order.id));
              go('orders');
              show(`حُذفت المسودة ${poNo(order)}`);
            }}
            onSend={() => {
              patchOrder(order.id, (o) => ({ ...o, status: 'sent', sent: todayIso(), expected: addDays(todayIso(), 7) }));
              show('سُجّل الطلب مرسلاً للمورد');
            }}
            onReceive={(got) => {
              patchOrder(order.id, (o) => ({ ...o, status: 'received', received: todayIso(), lines: o.lines.map((l) => ({ ...l, got: got[l.sku] })) }));
              applyStock(
                order.lines.filter((l) => got[l.sku] > 0).map((l) => ({ sku: l.sku, branch: 'ruh' as const, delta: got[l.sku], kind: 'receive' as const, note: `طلب الشراء ${poNo(order)}` })),
              );
              show('دخلت البضاعة إلى رصيد الرياض');
            }}
          />
        );
      break;
    }
  }

  const badge: Partial<Record<Page, number>> = {
    items: items.filter((i) => shortSomewhere(i) && !openOrderFor(orders, i.sku)).length,
    orders: orders.filter((o) => o.status !== 'received').length,
    transfers: transfers.filter((t) => !t.done && !t.cancelled).length,
  };
  const active: Page = page === 'item' ? 'items' : page;

  return (
    <div className={x.theme}>
      <div className={x.top}>
        <div className={x.brand}>
          <strong>جرد</strong>
          <small>إدارة المخزون</small>
        </div>
        <nav className={x.nav} aria-label="أقسام النظام">
          {nav.map((n) => (
            <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={active === n.id} className={x.navLink}>
              <Icon name={n.icon} size={20} />
              <span>{n.label}</span>
              {!!badge[n.id] && <b className={x.num}>{badge[n.id]}</b>}
            </Link>
          ))}
        </nav>
      </div>
      <main className={x.main} key={`${page}:${param}`}>{view}</main>
      <Toast toast={toast} />
    </div>
  );
}
