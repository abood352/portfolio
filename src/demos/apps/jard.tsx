import '@fontsource/noto-kufi-arabic/400.css';
import '@fontsource/noto-kufi-arabic/600.css';
import '@fontsource/noto-kufi-arabic/800.css';
import { useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import { arCount, Empty, gDate, sar, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, fmt, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Bar, Dialog, Link, s, Tag, Toast, type Tone } from '../ui';
import x from './jard.module.css';

/* ───────── البيانات ───────── */
type Branch = 'ruh' | 'jed' | 'dmm';
const branches: Branch[] = ['ruh', 'jed', 'dmm'];
const branchName: Record<Branch, string> = { ruh: 'مستودع الرياض', jed: 'فرع جدة', dmm: 'فرع الدمام' };

interface Item {
  sku: string;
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
}
type Counts = Record<Branch, Record<string, number>>;

const suppliers = ['مؤسسة الرواسي للتوريد', 'شركة سنابل الصناعية', 'مؤسسة أفق الكهرباء'];

// [رقم، الاسم، التصنيف، الوحدة، التكلفة، حد الطلب، كمية الطلب، المورد، الرف، الخانة، الرياض، جدة، الدمام]
type Row = [number, string, string, string, number, number, number, number, string, number, number, number, number];
const rows: Row[] = [
  [1001, 'مفك براغي مغناطيسي', 'أدوات', 'قطعة', 14, 30, 80, 0, 'A1', 1, 96, 22, 18],
  [1002, 'مطرقة حدادة 500 جم', 'أدوات', 'قطعة', 28, 20, 50, 0, 'A1', 2, 14, 9, 7],
  [1005, 'شريط قياس 5 م', 'أدوات', 'قطعة', 19, 25, 60, 0, 'A2', 1, 71, 30, 12],
  [1009, 'طقم مفاتيح ربط 12 قطعة', 'أدوات', 'طقم', 85, 10, 24, 0, 'A3', 3, 33, 6, 4],
  [1014, 'منشار يدوي 45 سم', 'أدوات', 'قطعة', 36, 12, 30, 0, 'A4', 2, 0, 5, 3],
  [1018, 'صندوق عدة معدني', 'أدوات', 'قطعة', 64, 8, 20, 0, 'A5', 4, 27, 8, 5],
  [2003, 'سلك كهربائي 2.5 مم', 'كهرباء', 'لفة', 142, 15, 40, 2, 'B1', 1, 52, 14, 11],
  [2007, 'قاطع تيار 32 أمبير', 'كهرباء', 'قطعة', 33, 40, 100, 2, 'B1', 3, 26, 31, 20],
  [2010, 'لمبة ليد 12 واط', 'كهرباء', 'كرتون', 96, 20, 48, 2, 'B2', 2, 88, 25, 17],
  [2012, 'مقبس جداري مزدوج', 'كهرباء', 'قطعة', 11, 60, 200, 2, 'B3', 1, 240, 70, 55],
  [2016, 'وصلة تمديد 3 م', 'كهرباء', 'قطعة', 29, 25, 60, 2, 'B4', 4, 19, 12, 9],
  [3002, 'أنبوب تصريف 4 بوصة', 'سباكة', 'متر', 17, 50, 150, 1, 'C1', 2, 180, 40, 35],
  [3006, 'محبس كروي نصف بوصة', 'سباكة', 'قطعة', 22, 35, 90, 1, 'C2', 1, 61, 18, 14],
  [3008, 'شريط عزل الوصلات', 'سباكة', 'علبة', 7, 40, 120, 1, 'C2', 4, 38, 22, 16],
  [3011, 'خلاط مغسلة كروم', 'سباكة', 'قطعة', 118, 10, 24, 1, 'C3', 3, 31, 7, 6],
  [3015, 'سيفون مرن', 'سباكة', 'قطعة', 13, 30, 80, 1, 'C5', 1, 102, 19, 13],
  [4001, 'خوذة سلامة صفراء', 'سلامة', 'قطعة', 24, 30, 90, 1, 'D1', 1, 12, 24, 15],
  [4004, 'قفازات مقاومة للقطع', 'سلامة', 'زوج', 16, 50, 150, 1, 'D1', 2, 205, 60, 48],
  [4006, 'سترة عاكسة', 'سلامة', 'قطعة', 18, 40, 100, 1, 'D2', 3, 77, 35, 21],
  [4009, 'طفاية حريق 6 كجم', 'سلامة', 'قطعة', 132, 8, 20, 0, 'D3', 1, 29, 9, 8],
  [5002, 'دهان أبيض داخلي 18 لتر', 'دهانات', 'سطل', 156, 18, 45, 0, 'D4', 2, 11, 13, 10],
  [5005, 'فرشاة دهان 4 بوصة', 'دهانات', 'قطعة', 9, 30, 100, 0, 'D5', 4, 118, 27, 19],
];
const seedItems = (): Item[] =>
  rows.map(([n, name, cat, unit, cost, reorder, reorderQty, sup, shelf, bin, ruh, jed, dmm]) => ({
    sku: `JRD-${n}`, name, cat, unit, cost, reorder, reorderQty, supplier: suppliers[sup], shelf, bin,
    stock: { ruh, jed, dmm },
  }));

const seedMoves = (): Move[] => {
  const t = todayIso();
  return rows.flatMap(([n, , , , , , , , , , cur]) => {
    const sku = `JRD-${n}`;
    return [
      { id: `${sku}-a`, sku, date: addDays(t, -(2 + (n % 4))), kind: 'sale' as const, branch: 'ruh' as const, delta: -(1 + (n % 4)), note: 'صرف لطلب عميل' },
      { id: `${sku}-b`, sku, date: addDays(t, -(8 + (n % 5))), kind: 'sale' as const, branch: 'ruh' as const, delta: -(1 + (n % 3)), note: 'صرف لطلب عميل' },
      { id: `${sku}-c`, sku, date: addDays(t, -(20 + (n % 6))), kind: 'receive' as const, branch: 'ruh' as const, delta: Math.ceil(cur / 3) + 2, note: 'توريد من المورد' },
    ];
  });
};

const seedOrders = (): Order[] => {
  const t = todayIso();
  return [
    { id: 'po-2041', no: 2041, supplier: suppliers[2], lines: [{ sku: 'JRD-2007', qty: 100 }, { sku: 'JRD-2016', qty: 60 }], status: 'sent', created: addDays(t, -4), sent: addDays(t, -3) },
    { id: 'po-2038', no: 2038, supplier: suppliers[1], lines: [{ sku: 'JRD-4006', qty: 100, got: 100 }], status: 'received', created: addDays(t, -16), sent: addDays(t, -15), received: addDays(t, -9) },
  ];
};

const seedTransfers = (): Transfer[] => [
  { id: 'tr-512', no: 512, sku: 'JRD-2010', from: 'ruh', to: 'jed', qty: 12, date: addDays(todayIso(), -1), done: false },
  { id: 'tr-509', no: 509, sku: 'JRD-4004', from: 'ruh', to: 'dmm', qty: 30, date: addDays(todayIso(), -6), done: true },
];

/* ───────── منطق مشتق ───────── */
type Level = 'out' | 'low' | 'ok';
const levelOf = (i: Item): Level => (i.stock.ruh === 0 ? 'out' : i.stock.ruh <= i.reorder ? 'low' : 'ok');
const levelLabel: Record<Level, string> = { out: 'نافد', low: 'منخفض', ok: 'متوفر' };
const levelTone: Record<Level, Tone> = { out: 'bad', low: 'warn', ok: 'ok' };
const moveLabel: Record<MoveKind, string> = { receive: 'استلام', sale: 'صرف', adjust: 'تسوية جرد', out: 'تحويل صادر', in: 'تحويل وارد' };
const statusLabel: Record<OrderStatus, string> = { draft: 'مسودة', sent: 'مرسل', received: 'مستلم' };
const VAT = 0.15;
const openOrderFor = (orders: Order[], sku: string) => orders.find((o) => o.status !== 'received' && o.lines.some((l) => l.sku === sku));
const nextNo = (list: { no: number }[], base: number) => list.reduce((m, o) => Math.max(m, o.no), base) + 1;
const signed = (n: number) => `${n > 0 ? '+' : ''}${fmt(n)}`;
const isWhole = (v: string, max = 9999) => /^\d+$/.test(v.trim()) && Number(v) <= max;

/* ───────── عناصر مشتركة ───────── */
/** باركود يتولد من رمز الصنف بشكل ثابت */
function Barcode({ code, height = 40 }: { code: string; height?: number }) {
  const bits = ['101', ...[...code].map((c) => `1${((c.charCodeAt(0) * 37) % 64).toString(2).padStart(6, '0')}0`), '101'].join('');
  return (
    <svg className={x.barcode} viewBox={`0 0 ${bits.length} 10`} preserveAspectRatio="none" style={{ height }} role="img" aria-label={`باركود الصنف ${code}`}>
      {[...bits.matchAll(/1+/g)].map((m) => (
        <rect key={m.index} x={m.index} y="0" width={m[0].length} height="10" />
      ))}
    </svg>
  );
}
const Sku = ({ code }: { code: string }) => <bdi dir="ltr" className={x.sku}>{code}</bdi>;

function Head({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <header className={x.head}>
      <div>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {children && <div className={s.row}>{children}</div>}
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
  items: Item[];
  orders: Order[];
  draftFor: (sku: string) => void;
}

/** زر «اطلب الآن» أو رابط الطلب المفتوح */
function Reorder({ item, shared }: { item: Item; shared: Shared }) {
  const open = openOrderFor(shared.orders, item.sku);
  if (open)
    return (
      <Link className={x.textLink} to={shared.href('orders', open.id)} go={() => shared.go('orders', open.id)}>
        في طلب {statusLabel[open.status]} <bdi dir="ltr">PO-{open.no}</bdi>
      </Link>
    );
  return (
    <button type="button" className={`${s.btnPrimary} ${x.touch}`} onClick={() => shared.draftFor(item.sku)} aria-label={`أنشئ طلب شراء لصنف ${item.name}`}>
      <Icon name="plus" size={16} /> اطلب {fmt(item.reorderQty)}
    </button>
  );
}

/* ───────── خريطة المستودع ───────── */
const aisles = ['A', 'B', 'C', 'D'];
const aisleName = ['الأدوات', 'الكهرباء', 'السباكة', 'السلامة والدهانات'];
type Metric = 'level' | 'value';

function MapPage({ shared }: { shared: Shared }) {
  const { items, go, href } = shared;
  const [shelf, setShelf] = useState('A4');
  const [metric, setMetric] = useState<Metric>('level');
  const on = (id: string) => items.filter((i) => i.shelf === id);
  const shelfValue = (id: string) => on(id).reduce((a, i) => a + i.stock.ruh * i.cost, 0);
  const maxValue = Math.max(1, ...aisles.flatMap((a) => [1, 2, 3, 4, 5].map((n) => shelfValue(`${a}${n}`))));
  const low = items.filter((i) => levelOf(i) !== 'ok');
  const total = items.reduce((a, i) => a + i.stock.ruh * i.cost, 0);

  const look = (id: string) => {
    const list = on(id);
    if (!list.length) return { cls: x.sEmpty, mark: 'فارغ', label: 'فارغ' };
    if (metric === 'value') {
      const v = shelfValue(id);
      const step = v / maxValue;
      return { cls: step > 0.6 ? x.v3 : step > 0.25 ? x.v2 : x.v1, mark: `${fmt(v / 1000, 1)} ألف`, label: `قيمة المخزون ${sar(v)}` };
    }
    const out = list.filter((i) => levelOf(i) === 'out').length;
    const lows = list.filter((i) => levelOf(i) === 'low').length;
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
      <Head title="خريطة المستودع" sub={<>مستودع الرياض، قيمة المخزون {sar(total)}، وعدد الأصناف التي تحتاج طلباً {low.length}</>}>
        <div className={s.segmented} role="group" aria-label="طريقة تلوين الرفوف">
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
                    <g key={id} className={`${x.shelf} ${l.cls}`} style={{ animationDelay: `${(col + n) * 35}ms` }} role="button" tabIndex={0} aria-pressed={shelf === id} aria-label={`رف ${id}، ${l.label}`} onClick={() => setShelf(id)} onKeyDown={(e) => press(e, id)}>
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
          <div className={s.spread}>
            <h2>
              رف <bdi dir="ltr">{shelf}</bdi>
              <small>ممر {aisleName[aisles.indexOf(shelf[0])]}</small>
            </h2>
            <label className={s.field}>
              <span>انتقل إلى رف</span>
              <select className={s.input} value={shelf} onChange={(e) => setShelf(e.target.value)}>
                {aisles.flatMap((a) => [1, 2, 3, 4, 5].map((n) => <option key={a + n}>{a + n}</option>))}
              </select>
            </label>
          </div>
          <ol className={x.bins}>
            {[1, 2, 3, 4].map((bin) => {
              const item = on(shelf).find((i) => i.bin === bin);
              return (
                <li key={bin} className={item ? x.bin : x.binEmpty}>
                  <span className={x.binNo}>خانة {bin}</span>
                  {item ? (
                    <>
                      <Link className={x.binName} to={href('item', item.sku)} go={() => go('item', item.sku)}>{item.name}</Link>
                      <Sku code={item.sku} />
                      <div className={x.binQty}>
                        <strong className={s.num}>{fmt(item.stock.ruh)}</strong> {item.unit}
                        <Tag t={levelTone[levelOf(item)]}>{levelLabel[levelOf(item)]}</Tag>
                      </div>
                      {levelOf(item) !== 'ok' && <Reorder item={item} shared={shared} />}
                    </>
                  ) : (
                    <span className={x.muted}>خانة فارغة</span>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      </div>
    </>
  );
}

/* ───────── قائمة الأصناف ───────── */
function ItemsPage({ shared }: { shared: Shared }) {
  const { items, go, href } = shared;
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [onlyLow, setOnlyLow] = useState(false);
  const term = q.trim().toLowerCase();
  const list = items.filter(
    (i) => (!term || i.name.includes(term) || i.sku.toLowerCase().includes(term)) && (!cat || i.cat === cat) && (!onlyLow || levelOf(i) !== 'ok'),
  );
  const reset = () => {
    setQ('');
    setCat('');
    setOnlyLow(false);
  };
  return (
    <>
      <Head title="الأصناف" sub={`الكمية وحد إعادة الطلب في مستودع الرياض، ${arCount(items.length, 'صنف واحد', 'صنفان', 'أصناف', 'صنفاً')}`} />
      <div className={x.filters}>
        <label className={`${s.field} ${s.grow}`}>
          <span>بحث بالاسم أو الرمز</span>
          <input className={s.input} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="مثال: خوذة أو JRD-4001" />
        </label>
        <label className={s.field}>
          <span>التصنيف</span>
          <select className={s.input} value={cat} onChange={(e) => setCat(e.target.value)}>
            <option value="">كل التصنيفات</option>
            {[...new Set(items.map((i) => i.cat))].map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <button type="button" className={`${s.btn} ${x.toggle}`} aria-pressed={onlyLow} onClick={() => setOnlyLow((v) => !v)}>
          <Icon name="alert" size={16} /> المنخفض والنافد فقط
        </button>
      </div>
      {!list.length ? (
        <Empty icon="search" title="لا أصناف تطابق البحث" hint="جرّب كلمة أخرى أو أزل عوامل التصفية." action={<button type="button" className={`${s.btn} ${x.touch}`} onClick={reset}>امسح البحث</button>} />
      ) : (
        <table className={x.table}>
          <thead>
            <tr><th>الرمز</th><th>الصنف</th><th>الرف</th><th>الكمية</th><th>حد الطلب</th><th>الحالة</th><th>إعادة الطلب</th></tr>
          </thead>
          <tbody>
            {list.map((i) => (
              <tr key={i.sku} className={levelOf(i) !== 'ok' ? x.rowLow : undefined}>
                <td data-label="الرمز"><Sku code={i.sku} /></td>
                <td data-label="الصنف"><Link className={x.textLink} to={href('item', i.sku)} go={() => go('item', i.sku)}>{i.name}</Link></td>
                <td data-label="الرف"><bdi dir="ltr">{i.shelf}-{i.bin}</bdi></td>
                <td data-label="الكمية"><span><strong className={s.num}>{fmt(i.stock.ruh)}</strong> {i.unit}</span></td>
                <td data-label="حد الطلب"><span className={s.num}>{fmt(i.reorder)}</span></td>
                <td data-label="الحالة"><Tag t={levelTone[levelOf(i)]}>{levelLabel[levelOf(i)]}</Tag></td>
                <td data-label="إعادة الطلب">{levelOf(i) !== 'ok' || openOrderFor(shared.orders, i.sku) ? <Reorder item={i} shared={shared} /> : <span className={x.muted}>لا حاجة</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

/* ───────── بطاقة الصنف ───────── */
function ItemPage({ item, moves, shared, onSave }: { item: Item; moves: Move[]; shared: Shared; onSave: (reorder: number, qty: number) => void }) {
  const [branch, setBranch] = useState<Branch>('ruh');
  const [reorder, setReorder] = useState(String(item.reorder));
  const [qty, setQty] = useState(String(item.reorderQty));
  const [err, setErr] = useState<{ reorder?: string; qty?: string }>({});
  const [pending, run] = usePending();
  const max = Math.max(1, ...branches.map((b) => item.stock[b]));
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
      <Head title={item.name} sub={`${item.cat}، المورد ${item.supplier}`}>
        <Link className={`${s.btn} ${x.touch}`} to={shared.href('items')} go={() => shared.go('items')}>
          <Icon name="arrowR" size={16} /> كل الأصناف
        </Link>
      </Head>
      <div className={x.itemGrid}>
        <section className={x.label}>
          <div className={x.labelTop}>
            <span>رف <bdi dir="ltr">{item.shelf}-{item.bin}</bdi></span>
            <span>{sar(item.cost)} لكل {item.unit}</span>
          </div>
          <div className={x.labelBody}>
            <strong className={`${x.big} ${s.num}`}>{fmt(item.stock.ruh)}</strong>
            <span>{item.unit} في مستودع الرياض</span>
            <Tag t={levelTone[levelOf(item)]}>{levelLabel[levelOf(item)]}</Tag>
            <Barcode code={item.sku} height={56} />
            <Sku code={item.sku} />
            <Reorder item={item} shared={shared} />
          </div>
        </section>

        <div className={s.stack}>
          <section className={x.panel}>
            <h2>الرصيد حسب الفرع</h2>
            <ul className={x.branchList}>
              {branches.map((b) => (
                <li key={b}>
                  <span>{branchName[b]}</span>
                  <Bar value={(item.stock[b] / max) * 100} color="#1b1b1b" />
                  <strong className={s.num}>{fmt(item.stock[b])}</strong>
                </li>
              ))}
            </ul>
          </section>
          <form className={x.panel} onSubmit={save} noValidate>
            <h2>إعادة الطلب</h2>
            <div className={s.formGrid}>
              <label className={s.field}>
                <span>حد إعادة الطلب</span>
                <input className={s.input} inputMode="numeric" value={reorder} onChange={(e) => setReorder(e.target.value)} aria-invalid={!!err.reorder} />
                {err.reorder && <em className={x.error} role="alert">{err.reorder}</em>}
              </label>
              <label className={s.field}>
                <span>كمية الطلب المقترحة</span>
                <input className={s.input} inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} aria-invalid={!!err.qty} />
                {err.qty && <em className={x.error} role="alert">{err.qty}</em>}
              </label>
              <button className={`${s.btnPrimary} ${x.touch}`} disabled={pending}>{pending ? 'جارٍ الحفظ' : 'احفظ الحدود'}</button>
            </div>
          </form>
        </div>
      </div>

      <section className={x.panel}>
        <div className={s.spread}>
          <h2>سجل الحركات</h2>
          <div className={s.segmented} role="group" aria-label="فرع السجل">
            {branches.map((b) => (
              <button key={b} type="button" aria-pressed={branch === b} onClick={() => setBranch(b)}>{branchName[b].replace('مستودع ', '').replace('فرع ', '')}</button>
            ))}
          </div>
        </div>
        {!log.length ? (
          <Empty icon="activity" title="لا حركات في هذا الفرع بعد" hint="تظهر هنا التحويلات وتسويات الجرد والاستلام." />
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
                  <bdi dir="ltr">{signed(m.delta)}</bdi> {m.delta < 0 ? 'خارج' : 'داخل'}
                </span>
                <span className={x.muted}>الرصيد <bdi dir="ltr">{fmt(m.after)}</bdi></span>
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
    const hit = items.find((i) => i.sku === t || i.sku === `JRD-${t}`);
    if (!hit) {
      setError(t ? `لا يوجد صنف بالرمز ${t}. تأكد من الأرقام الأربعة على رقعة الرف.` : 'أدخل رمز الصنف أولاً.');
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
      <Head title="الجرد" sub="امسح رمز الصنف، أدخل ما عددته فعلاً، ثم رحّل الفروقات">
        <label className={s.field}>
          <span>فرع الجرد</span>
          <select className={s.input} value={branch} onChange={(e) => { setBranch(e.target.value as Branch); setActive(null); setError(''); }}>
            {branches.map((b) => <option key={b} value={b}>{branchName[b]}</option>)}
          </select>
        </label>
      </Head>
      <div className={x.countGrid}>
        <section className={x.scanner} aria-label="الماسح التجريبي">
          <div className={`${x.viewfinder} ${scanning ? x.busy : ''}`} aria-live="polite">
            {current ? (
              <>
                <Barcode code={current.sku} height={48} />
                <Sku code={current.sku} />
              </>
            ) : (
              <span>{scanning ? 'جارٍ قراءة الرمز' : 'وجّه الماسح نحو رقعة الرف'}</span>
            )}
            <i className={x.laser} />
          </div>
          <form className={x.scanForm} onSubmit={(e) => { e.preventDefault(); scan(code); }}>
            <label className={`${s.field} ${s.grow}`}>
              <span>رمز الصنف</span>
              <input className={s.input} dir="ltr" value={code} onChange={(e) => setCode(e.target.value)} placeholder="1014" aria-invalid={!!error && !current} />
            </label>
            <button className={`${s.btnPrimary} ${x.touch}`} disabled={scanning || posting}>
              <Icon name="barcode" size={18} /> امسح
            </button>
          </form>
          {error && <p className={x.errorBox} role="alert">{error}</p>}
          {current && (
            <form className={x.entry} onSubmit={record}>
              <h2>{current.name}</h2>
              <p>الرف <bdi dir="ltr">{current.shelf}-{current.bin}</bdi>، رصيد النظام <bdi dir="ltr">{fmt(current.stock[branch])}</bdi> {current.unit}</p>
              <div className={x.stepper}>
                <button type="button" onClick={() => step(-1)} aria-label="أنقص واحداً"><Icon name="minus" /></button>
                <input inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} aria-label="الكمية المعدودة" placeholder="0" autoFocus />
                <button type="button" onClick={() => step(1)} aria-label="زد واحداً"><Icon name="plus" /></button>
              </div>
              <button className={`${s.btnPrimary} ${x.touch}`} disabled={posting}>سجّل العدد</button>
            </form>
          )}
          <h2 className={x.sub}>رقع الرفوف، المس واحدة لمسحها</h2>
          <div className={x.chips}>
            {items.map((i) => (
              <button key={i.sku} type="button" disabled={posting} onClick={() => scan(i.sku)} className={i.sku in entries ? x.counted : undefined}>
                <Sku code={i.sku} />
                <small>{i.name}</small>
                {i.sku in entries && <span className={x.tick}><Icon name="check" size={12} /> عُدّ</span>}
              </button>
            ))}
          </div>
        </section>

        <section className={x.panel} aria-label="تقرير الفروقات">
          <h2>تقرير الفروقات</h2>
          {!report.length ? (
            <Empty icon="barcode" title="لم تعدّ أي صنف بعد" hint="امسح رقعة رف من القائمة أو اكتب رمزها." />
          ) : (
            <>
              <ul className={x.variance}>
                {report.map((r) => (
                  <li key={r.item.sku}>
                    <span className={s.grow}>
                      <Link className={x.textLink} to={href('item', r.item.sku)} go={() => go('item', r.item.sku)}>{r.item.name}</Link>
                      <small>النظام {fmt(r.item.stock[branch])}، المعدود {fmt(r.counted)}</small>
                    </span>
                    <Tag t={r.diff === 0 ? 'ok' : r.diff < 0 ? 'bad' : 'info'}>
                      {r.diff === 0 ? 'مطابق' : <>{r.diff < 0 ? 'عجز' : 'زيادة'} <bdi dir="ltr">{signed(r.diff)}</bdi></>}
                    </Tag>
                    <button type="button" className={x.iconBtn} disabled={posting} onClick={() => remove(r.item.sku)} aria-label={`احذف عدّ ${r.item.name}`}><Icon name="x" size={16} /></button>
                  </li>
                ))}
              </ul>
              <p className={x.sum}>
                <span>{off.length} من {report.length} فيها فرق</span>
                <strong>أثر القيمة <bdi dir="ltr">{value > 0 ? '+' : ''}{fmt(value)}</bdi> ر.س</strong>
              </p>
              <div className={s.row}>
                <button type="button" className={`${s.btnPrimary} ${x.touch}`} disabled={posting} onClick={() => setConfirm('post')}>
                  {posting ? 'جارٍ الترحيل' : off.length ? 'رحّل التسوية' : 'اعتمد الجرد المطابق'}
                </button>
                <button type="button" className={`${s.btnDanger} ${x.touch}`} disabled={posting} onClick={() => setConfirm('clear')}>ألغِ العدّ</button>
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
            <button type="button" className={`${s.btn} ${x.touch}`} onClick={() => setConfirm(null)}>تراجع</button>
            <button
              type="button"
              className={`${confirm === 'post' ? s.btnPrimary : s.btnDanger} ${x.touch}`}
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
function TransfersPage({ items, transfers, onCreate, onReceive }: { items: Item[]; transfers: Transfer[]; onCreate: (sku: string, from: Branch, to: Branch, qty: number) => void; onReceive: (t: Transfer) => void }) {
  const [sku, setSku] = useState(items[0].sku);
  const [from, setFrom] = useState<Branch>('ruh');
  const [to, setTo] = useState<Branch>('jed');
  const [qty, setQty] = useState('');
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const item = items.find((i) => i.sku === sku) ?? items[0];
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const n = Number(qty);
    if (from === to) return setError('اختر فرعين مختلفين.');
    if (!isWhole(qty) || n === 0) return setError('أدخل كمية صحيحة أكبر من صفر.');
    if (n > item.stock[from]) return setError(`المتاح في ${branchName[from]} هو ${fmt(item.stock[from])} فقط.`);
    setError('');
    run(() => {
      onCreate(sku, from, to, n);
      setQty('');
    });
  };
  const pick = (value: Branch, set: (b: Branch) => void, label: string) => (
    <label className={s.field}>
      <span>{label}</span>
      <select className={s.input} value={value} onChange={(e) => { set(e.target.value as Branch); setError(''); }}>
        {branches.map((b) => <option key={b} value={b}>{branchName[b]}</option>)}
      </select>
    </label>
  );
  return (
    <>
      <Head title="التحويلات بين الفروع" sub="تُخصم الكمية من المصدر عند الإرسال، وتُضاف للوجهة عند تأكيد الاستلام" />
      <form className={x.panel} onSubmit={submit} noValidate>
        <h2>تحويل جديد</h2>
        <div className={s.formGrid}>
          <label className={s.field}>
            <span>الصنف</span>
            <select className={s.input} value={sku} onChange={(e) => { setSku(e.target.value); setError(''); }}>
              {items.map((i) => <option key={i.sku} value={i.sku}>{i.name}</option>)}
            </select>
          </label>
          {pick(from, setFrom, 'من')}
          {pick(to, setTo, 'إلى')}
          <label className={s.field}>
            <span>الكمية (المتاح {fmt(item.stock[from])})</span>
            <input className={s.input} inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} aria-invalid={!!error} />
          </label>
          <button className={`${s.btnPrimary} ${x.touch}`} disabled={pending}>{pending ? 'جارٍ الإرسال' : 'أرسل التحويل'}</button>
        </div>
        {error && <p className={x.errorBox} role="alert">{error}</p>}
      </form>
      {!transfers.length ? (
        <Empty icon="swap" title="لا تحويلات بعد" hint="أنشئ أول تحويل من النموذج أعلاه." />
      ) : (
        <ul className={x.cards}>
          {transfers.map((t) => {
            const it = items.find((i) => i.sku === t.sku);
            return (
              <li key={t.id} className={x.transfer}>
                <div className={s.spread}>
                  <bdi dir="ltr" className={x.sku}>TR-{t.no}</bdi>
                  <Tag t={t.done ? 'ok' : 'warn'}>{t.done ? 'وصل' : 'في الطريق'}</Tag>
                </div>
                <div className={x.route}>
                  <span>{branchName[t.from]}</span>
                  <span className={x.track}><Icon name="arrowL" size={18} /></span>
                  <span>{branchName[t.to]}</span>
                </div>
                <p>{it?.name}، <bdi dir="ltr">{fmt(t.qty)}</bdi> {it?.unit}<small>{gDate(t.date)}</small></p>
                {!t.done && <button type="button" className={`${s.btn} ${x.touch}`} onClick={() => onReceive(t)}><Icon name="check" size={16} /> أكّد الاستلام</button>}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

/* ───────── طلبات الشراء ───────── */
const orderTotal = (o: Order, items: Item[]) => o.lines.reduce((a, l) => a + l.qty * (items.find((i) => i.sku === l.sku)?.cost ?? 0), 0);

function OrdersPage({ shared, onNew }: { shared: Shared; onNew: (sku: string) => void }) {
  const { orders, items, go, href } = shared;
  const free = items.filter((i) => !openOrderFor(orders, i.sku));
  const [sku, setSku] = useState('');
  const chosen = free.find((i) => i.sku === sku) ?? free[0];
  return (
    <>
      <Head title="طلبات الشراء" sub="من المسودة إلى الإرسال ثم الاستلام في مستودع الرياض">
        {chosen && (
          <form className={x.newOrder} onSubmit={(e) => { e.preventDefault(); onNew(chosen.sku); }}>
            <label className={s.field}>
              <span>أضف صنفاً إلى طلب مورده</span>
              <select className={s.input} value={chosen.sku} onChange={(e) => setSku(e.target.value)}>
                {free.map((i) => <option key={i.sku} value={i.sku}>{i.name}</option>)}
              </select>
            </label>
            <button className={`${s.btnPrimary} ${x.touch}`}><Icon name="plus" size={16} /> أضف</button>
          </form>
        )}
      </Head>
      <div className={x.board}>
        {(['draft', 'sent', 'received'] as const).map((st) => {
          const list = orders.filter((o) => o.status === st);
          return (
            <section key={st} className={x.column}>
              <h2>{statusLabel[st]} <span className={s.num}>{list.length}</span></h2>
              {!list.length && <p className={x.columnEmpty}>{st === 'draft' ? 'لا مسودات. أضف صنفاً من الأعلى أو من قائمة الأصناف.' : 'لا طلبات في هذه المرحلة.'}</p>}
              {list.map((o) => (
                <Link key={o.id} className={x.orderCard} to={href('orders', o.id)} go={() => go('orders', o.id)}>
                  <span className={s.spread}>
                    <bdi dir="ltr" className={x.sku}>PO-{o.no}</bdi>
                    <time dateTime={o.created}>{gDate(o.created)}</time>
                  </span>
                  <strong>{o.supplier}</strong>
                  <span className={s.spread}>
                    <span>عدد الأصناف {o.lines.length}</span>
                    <span>{sar(orderTotal(o, items) * (1 + VAT))}</span>
                  </span>
                </Link>
              ))}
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
  onSend: () => void;
  onReceive: (got: Record<string, number>) => void;
}

function OrderPage({ order, shared, onQty, onDrop, onSend, onReceive }: OrderProps) {
  const { items, go, href } = shared;
  const [dialog, setDialog] = useState<'receive' | 'delete' | null>(null);
  const [got, setGot] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const sub = orderTotal(order, items);
  const bad = order.lines.some((l) => l.qty < 1);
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
      <Head title={`طلب شراء ${order.no}`} sub={order.supplier}>
        <Link className={`${s.btn} ${x.touch}`} to={href('orders')} go={() => go('orders')}><Icon name="arrowR" size={16} /> كل الطلبات</Link>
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
                <span className={s.grow}>
                  <Link className={x.textLink} to={href('item', it.sku)} go={() => go('item', it.sku)}>{it.name}</Link>
                  <small><Sku code={it.sku} /> سعر الوحدة {sar(it.cost)}</small>
                </span>
                {order.status === 'draft' ? (
                  <label className={x.qtyField}>
                    <span>الكمية</span>
                    <input className={s.input} type="number" min="1" max="9999" value={l.qty || ''} disabled={pending} aria-invalid={l.qty < 1} onChange={(e) => onQty(l.sku, Math.max(0, Math.min(9999, Math.floor(Number(e.target.value) || 0))))} />
                  </label>
                ) : (
                  <span>{order.status === 'received' ? <>وصل <bdi dir="ltr">{fmt(l.got ?? 0)}</bdi> من </> : 'الكمية '}<bdi dir="ltr">{fmt(l.qty)}</bdi></span>
                )}
                <strong>{sar(l.qty * it.cost)}</strong>
              </li>
            );
          })}
        </ul>
        <dl className={x.totals}>
          <div><dt>المجموع</dt><dd>{sar(sub, 2)}</dd></div>
          <div><dt>ضريبة القيمة المضافة 15%</dt><dd>{sar(sub * VAT, 2)}</dd></div>
          <div className={x.grand}><dt>الإجمالي</dt><dd>{sar(sub * (1 + VAT), 2)}</dd></div>
        </dl>
        {bad && <p className={x.errorBox} role="alert">كل صنف يحتاج كمية 1 على الأقل قبل الإرسال.</p>}
        <div className={s.row}>
          {order.status === 'draft' && (
            <>
              <button type="button" className={`${s.btnPrimary} ${x.touch}`} disabled={pending || bad} onClick={() => run(onSend)}>
                <Icon name="send" size={16} /> {pending ? 'جارٍ الإرسال' : 'أرسل للمورد'}
              </button>
              <button type="button" className={`${s.btnDanger} ${x.touch}`} disabled={pending} onClick={() => setDialog('delete')}>احذف المسودة</button>
            </>
          )}
          {order.status === 'sent' && (
            <button type="button" className={`${s.btnPrimary} ${x.touch}`} disabled={pending} onClick={openReceive}>
              <Icon name="truck" size={16} /> {pending ? 'جارٍ الإدخال' : 'استلم البضاعة'}
            </button>
          )}
          {order.status === 'received' && <p>دخلت الكميات المستلمة إلى رصيد مستودع الرياض.</p>}
        </div>
      </section>
      {dialog === 'delete' && (
        <Dialog title="حذف المسودة" onClose={() => setDialog(null)}>
          <p>سيُحذف طلب <bdi dir="ltr">PO-{order.no}</bdi> بكل أصنافه. لم يُرسل للمورد بعد.</p>
          <div className={x.dialogRow}>
            <button type="button" className={`${s.btn} ${x.touch}`} onClick={() => setDialog(null)}>تراجع</button>
            <button type="button" className={`${s.btnDanger} ${x.touch}`} onClick={onDrop}>احذف</button>
          </div>
        </Dialog>
      )}
      {dialog === 'receive' && (
        <Dialog title="استلام البضاعة" onClose={() => setDialog(null)}>
          <form onSubmit={receive} className={s.stack} noValidate>
            {order.lines.map((l) => (
              <label key={l.sku} className={s.field}>
                <span>{items.find((i) => i.sku === l.sku)?.name}، المطلوب {fmt(l.qty)}</span>
                <input className={s.input} inputMode="numeric" value={got[l.sku] ?? ''} onChange={(e) => setGot((g) => ({ ...g, [l.sku]: e.target.value }))} />
              </label>
            ))}
            {error && <p className={x.errorBox} role="alert">{error}</p>}
            <div className={x.dialogRow}>
              <button type="button" className={`${s.btn} ${x.touch}`} onClick={() => setDialog(null)}>تراجع</button>
              <button className={`${s.btnPrimary} ${x.touch}`}>أدخل إلى المخزون</button>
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
  const [items, setItems] = usePersisted<Item[]>('jard:items', seedItems);
  const [moves, setMoves] = usePersisted<Move[]>('jard:moves', seedMoves);
  const [orders, setOrders] = usePersisted<Order[]>('jard:orders', seedOrders);
  const [transfers, setTransfers] = usePersisted<Transfer[]>('jard:transfers', seedTransfers);
  const [counts, setCounts] = usePersisted<Counts>('jard:counts', { ruh: {}, jed: {}, dmm: {} });
  const [toast, show] = useToast();
  useTitle(`${pageTitle[page]} — جرد`);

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
    if (!item || openOrderFor(orders, sku)) return;
    const line = { sku, qty: item.reorderQty };
    const draft = orders.find((o) => o.status === 'draft' && o.supplier === item.supplier);
    const no = draft?.no ?? nextNo(orders, 2000);
    setOrders((list) =>
      draft
        ? list.map((o) => (o.id === draft.id ? { ...o, lines: [...o.lines, line] } : o))
        : [{ id: `po-${no}`, no, supplier: item.supplier, lines: [line], status: 'draft', created: todayIso() }, ...list],
    );
    show(`أضيف ${item.name} إلى المسودة PO-${no}`);
  };
  const patchOrder = (id: string, patch: (o: Order) => Order) => setOrders((list) => list.map((o) => (o.id === id ? patch(o) : o)));

  const shared: Shared = { items, orders, go, href, draftFor };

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
      <Empty icon="search" title="لم نجد هذا السجل" hint="ربما حُذف أو أن الرابط غير صحيح." action={<Link className={`${s.btn} ${x.touch}`} to={href(back)} go={() => go(back)}>عد إلى {pageTitle[back]}</Link>} />
    </>
  );

  let view: ReactNode;
  switch (page) {
    case 'map':
      view = <MapPage shared={shared} />;
      break;
    case 'items':
      view = <ItemsPage shared={shared} />;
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
            show('حُفظت حدود إعادة الطلب');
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
            onDrop={() => {
              setOrders((list) => list.filter((o) => o.id !== order.id));
              go('orders');
              show(`حُذفت المسودة PO-${order.no}`);
            }}
            onSend={() => {
              patchOrder(order.id, (o) => ({ ...o, status: 'sent', sent: todayIso() }));
              show('سُجّل الطلب مرسلاً للمورد');
            }}
            onReceive={(got) => {
              patchOrder(order.id, (o) => ({ ...o, status: 'received', received: todayIso(), lines: o.lines.map((l) => ({ ...l, got: got[l.sku] })) }));
              applyStock(
                order.lines.filter((l) => got[l.sku] > 0).map((l) => ({ sku: l.sku, branch: 'ruh' as const, delta: got[l.sku], kind: 'receive' as const, note: `طلب الشراء PO-${order.no}` })),
              );
              show('دخلت البضاعة إلى رصيد الرياض');
            }}
          />
        );
      break;
    }
  }

  const badge: Partial<Record<Page, number>> = {
    items: items.filter((i) => levelOf(i) !== 'ok' && !openOrderFor(orders, i.sku)).length,
    orders: orders.filter((o) => o.status !== 'received').length,
    transfers: transfers.filter((t) => !t.done).length,
  };
  const active: Page = page === 'item' ? 'items' : page;

  return (
    <div className={x.theme}>
      <div className={x.top}>
        <div className={x.brand}>
          <span className={x.mark2} aria-hidden="true"><i /><i /><i /></span>
          <strong>جرد</strong>
          <small>إدارة المخزون</small>
        </div>
        <nav className={x.nav} aria-label="أقسام النظام">
          {nav.map((n) => (
            <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={active === n.id} className={x.navLink}>
              <Icon name={n.icon} size={20} />
              <span>{n.label}</span>
              {!!badge[n.id] && <b className={s.num}>{badge[n.id]}</b>}
            </Link>
          ))}
        </nav>
      </div>
      <div className={x.hazard} aria-hidden="true" />
      <main className={x.main} key={`${page}:${param}`}>{view}</main>
      <Toast toast={toast} />
    </div>
  );
}
