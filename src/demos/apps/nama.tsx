import '@fontsource/noto-kufi-arabic/600.css';
import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/500.css';
import '@fontsource/tajawal/700.css';
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { arCount, gDate, PhoneStage, sar, Sheet, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, fmt, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Link, Toast } from '../ui';
import n from './nama.module.css';

/* ───────── البيانات التجريبية (شركات ورموز خيالية) ───────── */
interface Stock {
  ticker: string;
  name: string;
  sector: string;
  prev: number;
  bias: number;
  seed: number;
  sharia: boolean;
  shares: number;
  pe: number | null;
  yieldPct: number;
}
const stocks: Stock[] = [
  { ticker: '6487', name: 'الشركة المتحدة لصناعات الأغذية والتغليف', sector: 'أغذية', prev: 52.4, bias: 0.008, seed: 3, sharia: true, shares: 83.4, pe: 17.2, yieldPct: 3.1 },
  { ticker: '5637', name: 'سراب للطاقة المتجددة', sector: 'طاقة', prev: 28.9, bias: -0.011, seed: 8, sharia: true, shares: 212.6, pe: 22.5, yieldPct: 1.4 },
  { ticker: '4719', name: 'غيمة للحوسبة', sector: 'تقنية', prev: 138.6, bias: 0.014, seed: 12, sharia: false, shares: 45.7, pe: 36.8, yieldPct: 0 },
  { ticker: '4587', name: 'ريحان للرعاية الصحية', sector: 'صحة', prev: 76.2, bias: 0.003, seed: 17, sharia: true, shares: 61.5, pe: 24.1, yieldPct: 2.2 },
  { ticker: '3947', name: 'أسمنت الحدّ الشمالي', sector: 'مواد أساسية', prev: 41.75, bias: -0.006, seed: 23, sharia: false, shares: 117.3, pe: 11.9, yieldPct: 4.6 },
  { ticker: '4863', name: 'شفق للتطوير العقاري', sector: 'عقار', prev: 19.3, bias: -0.017, seed: 29, sharia: true, shares: 296.8, pe: 9.4, yieldPct: 5.2 },
  { ticker: '7358', name: 'برقاء لأشباه الموصلات', sector: 'تقنية', prev: 212.0, bias: 0.019, seed: 34, sharia: true, shares: 24.6, pe: 48.3, yieldPct: 0.3 },
  { ticker: '4853', name: 'مجموعة الدريهم القابضة', sector: 'استثمار', prev: 63.8, bias: -0.002, seed: 41, sharia: false, shares: 56.2, pe: null, yieldPct: 0.9 },
];
// Older shared links used letter symbols
const legacy: Record<string, string> = { NKHL: '6487', SRAB: '5637', GHYM: '4719', RYHN: '4587', MRJN: '3947', SHFQ: '4863', BRQA: '7358', QMRA: '4853' };
const findStock = (t: string) => stocks.find((x) => x.ticker === (legacy[t] ?? t));

type Side = 'buy' | 'sell';
type Kind = 'market' | 'limit';
interface Order {
  id: string;
  ticker: string;
  side: Side;
  kind: Kind;
  qty: number;
  limit?: number;
  price?: number;
  status: 'filled' | 'open' | 'cancelled';
  date: string;
  ref: string;
}
type Draft = Pick<Order, 'ticker' | 'side' | 'kind' | 'qty' | 'limit'>;

const today = todayIso();
/* Exchange days are Sunday to Thursday */
function tradingDay(daysAgo: number) {
  let d = addDays(today, -daysAgo);
  while ([5, 6].includes(new Date(`${d}T12:00:00`).getDay())) d = addDays(d, -1);
  return d;
}
interface Account {
  capital: number;
  sample: boolean;
}
const sampleAccount: Account = { capital: 100_000, sample: true };
const seedOrders: Order[] = [
  { id: 's7', ref: '26-048317', ticker: '4863', side: 'buy', kind: 'limit', qty: 140, limit: 17.15, status: 'open', date: tradingDay(2) },
  { id: 's6', ref: '26-047952', ticker: '6487', side: 'sell', kind: 'market', qty: 45, price: 53.1, status: 'filled', date: tradingDay(4) },
  { id: 's5', ref: '26-046208', ticker: '3947', side: 'buy', kind: 'limit', qty: 40, limit: 38.2, status: 'cancelled', date: tradingDay(12) },
  { id: 's4', ref: '26-045871', ticker: '4587', side: 'buy', kind: 'market', qty: 118, price: 72.4, status: 'filled', date: tradingDay(16) },
  { id: 's3', ref: '26-041536', ticker: '4719', side: 'buy', kind: 'limit', qty: 63, limit: 131, price: 130.8, status: 'filled', date: tradingDay(23) },
  { id: 's2', ref: '26-033094', ticker: '5637', side: 'buy', kind: 'market', qty: 285, price: 30.15, status: 'filled', date: tradingDay(47) },
  { id: 's1', ref: '26-018763', ticker: '6487', side: 'buy', kind: 'market', qty: 214, price: 47.85, status: 'filled', date: tradingDay(80) },
];
const dividends = [
  { id: 'd2', ticker: '6487', qty: 214, perShare: 0.8, date: tradingDay(9) },
  { id: 'd1', ticker: '5637', qty: 285, perShare: 0.35, date: tradingDay(29) },
];
const seedWatch = ['6487', '4719', '7358', '4863'];

/* Commission 0.155% plus 15% VAT on the commission */
const COMMISSION = 0.00155;
const VAT = 0.15;
const FEE_RATE = COMMISSION * (1 + VAT);
function costs(amount: number) {
  const commission = round2(amount * COMMISSION);
  const vat = round2(commission * VAT);
  return { commission, vat, fee: round2(commission + vat) };
}
const netOf = (side: Side, amount: number) => round2(side === 'buy' ? amount + costs(amount).fee : amount - costs(amount).fee);
const breakEven = (unitCost: number) => Math.ceil((unitCost / (1 - FEE_RATE)) * 100) / 100;

/* ───────── محاكاة الأسعار: دالة ثابتة للبذرة والنبضة ───────── */
function hash(x: number) {
  let h = Math.imul(x ^ 0x5bd1e995, 0x27d4eb2d);
  h ^= h >>> 15;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  return ((h >>> 0) / 4294967296) * 2 - 1;
}
function noise(seed: number, t: number) {
  const i = Math.floor(t);
  const f = t - i;
  const u = f * f * (3 - 2 * f);
  return hash(seed * 1000 + i) * (1 - u) + hash(seed * 1000 + i + 1) * u;
}
const round2 = (v: number) => Math.round(v * 100) / 100;
const priceAt = (x: Stock, t: number) =>
  round2(x.prev * (1 + x.bias + 0.016 * noise(x.seed, t / 11) + 0.009 * noise(x.seed + 50, t / 3.5) + 0.002 * hash(x.seed * 7919 + t)));

const ranges = [
  { id: 'day', label: 'يوم', span: 0, vol: 0 },
  { id: 'week', label: 'أسبوع', span: 7, vol: 0.006 },
  { id: 'month', label: 'شهر', span: 30, vol: 0.011 },
  { id: 'year', label: 'سنة', span: 365, vol: 0.022 },
] as const;
type Range = (typeof ranges)[number]['id'];

function series(x: Stock, t: number, range: Range): number[] {
  if (range === 'day') {
    // The session starts at a fixed tick; long sessions are thinned to about 120 points
    const step = sessionStep(t);
    const out: number[] = [];
    for (let i = SESSION_START; i < t; i += step) out.push(priceAt(x, i));
    out.push(priceAt(x, t));
    return out;
  }
  const idx = ranges.findIndex((r) => r.id === range);
  const out = new Array<number>(128);
  out[127] = x.prev;
  for (let i = 126; i >= 0; i--) out[i] = round2(out[i + 1] / (1 + ranges[idx].vol * hash(x.seed * 100_003 + idx * 1009 + i) + x.bias / 20));
  out[127] = priceAt(x, t);
  return out;
}
const TICK_SECONDS = 1.5;
const SESSION_START = -119;
const sessionStep = (t: number) => Math.max(1, Math.ceil((t - SESSION_START) / 120));
function dayStats(x: Stock, t: number) {
  const open = priceAt(x, SESSION_START);
  let high = open;
  let low = open;
  for (let i = SESSION_START + 1; i <= t; i++) {
    const p = priceAt(x, i);
    if (p > high) high = p;
    if (p < low) low = p;
  }
  return { open, high, low };
}

/* ───────── الحسابات المشتقة ───────── */
function positions(orders: Order[], account: Account) {
  const map = new Map<string, { qty: number; cost: number }>();
  let cash = account.capital + (account.sample ? dividends.reduce((a, d) => a + d.qty * d.perShare, 0) : 0);
  let realized = 0;
  for (let i = orders.length - 1; i >= 0; i--) {
    const o = orders[i];
    if (o.status !== 'filled' || o.price === undefined) continue;
    const p = map.get(o.ticker) ?? { qty: 0, cost: 0 };
    const net = netOf(o.side, o.qty * o.price);
    if (o.side === 'buy') {
      cash -= net;
      map.set(o.ticker, { qty: p.qty + o.qty, cost: p.cost + net });
    } else {
      cash += net;
      const avg = p.qty ? p.cost / p.qty : 0;
      realized += net - avg * o.qty;
      map.set(o.ticker, { qty: p.qty - o.qty, cost: p.cost - avg * o.qty });
    }
  }
  const open = orders.filter((o) => o.status === 'open');
  const reserved = open.reduce((a, o) => a + (o.side === 'buy' ? netOf('buy', o.qty * (o.limit ?? 0)) : 0), 0);
  const sellable = (ticker: string) =>
    (map.get(ticker)?.qty ?? 0) - open.reduce((a, o) => a + (o.side === 'sell' && o.ticker === ticker ? o.qty : 0), 0);
  return { map, cash, available: cash - reserved, reserved, realized, sellable };
}
type Book = ReturnType<typeof positions>;

const pages = ['portfolio', 'market', 'stock', 'order', 'activity', 'learn'] as const;
type Page = (typeof pages)[number];
type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;
interface Nav {
  go: Go;
  href: Href;
}

const sideLabel: Record<Side, string> = { buy: 'شراء', sell: 'بيع' };
const kindLabel: Record<Kind, string> = { market: 'بسعر السوق', limit: 'بسعر محدد' };
const signed = (v: number, digits = 2) => `${v > 0.0049 ? '+' : v < -0.0049 ? '−' : ''}${fmt(Math.abs(v), digits)}`;

/** «سهم واحد، سهمان، 5 أسهم، 12 سهماً»، و`two` لحالة النصب بعد «تم شراء/بيع» */
const shares = (q: number, two = 'سهمان') => (q === 0 ? '0 سهم' : arCount(q, 'سهم واحد', two, 'أسهم', 'سهماً').replace(String(q), fmt(q)));

function Shares({ q }: { q: number }) {
  if (q === 1 || q === 2) return <>{shares(q)}</>;
  return (
    <>
      <span className={n.num}>{fmt(q)}</span> {shares(q).split(' ')[1]}
    </>
  );
}

/* ───────── نبضة المحاكاة: تُحفظ عند الأوامر ومغادرة الصفحة فقط، بصيغة مفاتيح usePersisted ───────── */
const TICK_KEY = 'pf-demo:nama:tick';

function readTick(): number {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(TICK_KEY) ?? '0');
    return typeof v === 'number' ? v : 0;
  } catch {
    return 0;
  }
}

function saveTick(t: number) {
  try {
    localStorage.setItem(TICK_KEY, JSON.stringify(t));
  } catch {
    /* التخزين غير متاح: تبقى النبضة لهذه الجلسة فقط */
  }
}

/* ───────── لبنات صغيرة ───────── */
const dirOf = (v: number) => (v > 0.0049 ? 'up' : v < -0.0049 ? 'down' : 'flat');

/** Signed change with a triangle. Pass `pct`, `value` or both. */
function Delta({ value, pct, big }: { value?: number; pct?: number; big?: boolean }) {
  const dir = dirOf(pct ?? value ?? 0);
  return (
    <span className={`${n.delta} ${n[dir]} ${big ? n.deltaBig : ''}`}>
      <svg viewBox="0 0 10 10" width="9" height="9" aria-hidden="true">
        <path d={dir === 'up' ? 'M5 1 9.5 9h-9z' : dir === 'down' ? 'M5 9 .5 1h9z' : 'M1 4h8v2H1z'} fill="currentColor" />
      </svg>
      <span className={n.sr}>{dir === 'up' ? 'ارتفاع' : dir === 'down' ? 'انخفاض' : 'بلا تغيّر'}</span>
      {value !== undefined && <span className={n.num}>{signed(value)}</span>}
      {pct !== undefined && <span className={n.num}>{signed(pct)}%</span>}
    </span>
  );
}

/** Day-range ruler: today's low to high with yesterday's close, the current price and the user's limit. */
function Ruler({ x, t, limit }: { x: Stock; t: number; limit?: number }) {
  const { low, high } = dayStats(x, t);
  const price = priceAt(x, t);
  const marks = [
    { id: 'price', label: 'السعر', v: price, cls: n.markPrice },
    { id: 'prev', label: 'إغلاق أمس', v: x.prev, cls: n.markPrev },
    ...(limit ? [{ id: 'limit', label: 'حدّك', v: limit, cls: n.markLimit }] : []),
  ];
  const min = Math.min(low, ...marks.map((m) => m.v));
  const max = Math.max(high, ...marks.map((m) => m.v));
  const at = (v: number) => ((v - min) / (max - min || 1)) * 100;
  return (
    <div
      className={`${n.ruler} ${limit ? n.rulerLimit : ''}`}
      dir="ltr"
      role="img"
      aria-label={`نطاق اليوم من ${fmt(low, 2)} إلى ${fmt(high, 2)}. ${marks.map((m) => `${m.label} ${fmt(m.v, 2)}`).join('، ')}`}
    >
      <div className={n.scale}>
        <span className={n.range} style={{ insetInlineStart: `${at(low)}%`, inlineSize: `${at(high) - at(low)}%` }} />
        {marks.map((m) => (
          <span key={m.id} className={`${n.mark} ${m.cls}`} style={{ insetInlineStart: `${at(m.v)}%` }}>
            {/* shifting by its own position keeps the label inside the ruler */}
            {/* the positioned box stays LTR so its start edge matches the mark's */}
            <span className={n.markLabel} style={{ transform: `translateX(-${at(m.v)}%)` }}>
              <span dir="rtl">
                {m.label} <span className={n.num}>{fmt(m.v, 2)}</span>
              </span>
            </span>
          </span>
        ))}
      </div>
      <div className={n.ends}>
        <span dir="rtl">
          أدنى اليوم <span className={n.num}>{fmt(low, 2)}</span>
        </span>
        <span dir="rtl">
          أعلى اليوم <span className={n.num}>{fmt(high, 2)}</span>
        </span>
      </div>
    </div>
  );
}

const navItems: { id: Page; label: string }[] = [
  { id: 'portfolio', label: 'محفظتي' },
  { id: 'market', label: 'السوق' },
  { id: 'activity', label: 'النشاط' },
  { id: 'learn', label: 'المخاطر' },
];

function Top({ current, openCount, paused, onPause, go, href }: Nav & { current: Page; openCount: number; paused: boolean; onPause: () => void }) {
  return (
    <header>
      <div className={n.bar}>
        <span className={n.brand}>نماء</span>
        <span className={n.barNote}>حساب تدريبي بأموال افتراضية</span>
        <button type="button" className={n.pause} onClick={onPause}>
          <Icon name={paused ? 'play' : 'pause'} size={14} />
          {paused ? 'تشغيل الأسعار' : 'إيقاف الأسعار'}
        </button>
      </div>
      <nav className={n.nav} aria-label="أقسام التطبيق">
        {navItems.map((item) => (
          <Link key={item.id} to={href(item.id)} go={() => go(item.id)} current={current === item.id} className={n.navLink}>
            {item.label}
            {item.id === 'activity' && openCount > 0 && (
              <>
                {' '}
                (<span className={n.num}>{openCount}</span>)
              </>
            )}
          </Link>
        ))}
      </nav>
      {paused && <p className={n.pausedNote}>الأسعار متوقفة، ولن تُنفّذ الأوامر المعلّقة.</p>}
    </header>
  );
}

function Crumbs({ stock, order, go, href }: Nav & { stock: Stock; order: boolean }) {
  return (
    <nav className={n.crumbs} aria-label="مسار الصفحة">
      <Link to={href('market')} go={() => go('market')}>
        السوق
      </Link>
      <span aria-hidden="true">›</span>
      {order ? (
        <>
          <Link to={href('stock', stock.ticker)} go={() => go('stock', stock.ticker)}>
            {stock.ticker}
          </Link>
          <span aria-hidden="true">›</span>
          <span aria-current="page">أمر جديد</span>
        </>
      ) : (
        <span aria-current="page">{stock.ticker}</span>
      )}
    </nav>
  );
}

function Blank({ title, hint, action }: { title: string; hint?: string; action: ReactNode }) {
  return (
    <div className={n.blank}>
      <b>{title}</b>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}

/* ───────── المحفظة ───────── */
function Portfolio({ book, orders, account, onNew, t, go, href }: Nav & { book: Book; orders: Order[]; account: Account; onNew: () => void; t: number }) {
  const holdings = stocks
    .filter((x) => (book.map.get(x.ticker)?.qty ?? 0) > 0)
    .map((x) => {
      const p = book.map.get(x.ticker)!;
      const price = priceAt(x, t);
      const value = p.qty * price;
      return { x, qty: p.qty, cost: p.cost, price, value, gain: value - p.cost };
    })
    .sort((a, b) => b.value - a.value);
  const invested = holdings.reduce((a, h) => a + h.value, 0);
  const cost = holdings.reduce((a, h) => a + h.cost, 0);
  const total = invested + book.cash;
  // Shares traded today are measured from their fill price, not from yesterday's close
  const dayChange = orders.reduce(
    (a, o) => (o.status === 'filled' && o.date === today ? a + (o.side === 'buy' ? -1 : 1) * o.qty * (o.price! - findStock(o.ticker)!.prev) : a),
    holdings.reduce((a, h) => a + h.qty * (h.price - h.x.prev), 0),
  );
  const weight = (v: number) => fmt((v / total) * 100, 1);
  const footRow = (label: string, value: ReactNode, share?: ReactNode) => (
    <tr>
      <th scope="row" colSpan={2}>
        {label}
      </th>
      <td className={n.deskCol} />
      <td className={n.deskCol} />
      <td className={n.end}>{value}</td>
      <td colSpan={2} className={n.end}>
        {share}
      </td>
    </tr>
  );

  return (
    <>
      <div className={n.head}>
        <h1>محفظتي</h1>
        <button type="button" className={n.btn} onClick={onNew}>
          محفظة جديدة
        </button>
      </div>
      <div className={n.tableWrap}>
        <table className={n.table}>
          <caption className={n.sr}>الأسهم المملوكة، والمبالغ بالريال</caption>
          <thead>
            <tr>
              <th scope="col">السهم</th>
              <th scope="col" className={n.end}>الكمية</th>
              <th scope="col" className={`${n.end} ${n.deskCol}`}>المتوسط</th>
              <th scope="col" className={`${n.end} ${n.deskCol}`}>السعر</th>
              <th scope="col" className={n.end}>القيمة</th>
              <th scope="col" className={n.end}>الربح</th>
              <th scope="col" className={n.end}>الوزن %</th>
            </tr>
          </thead>
          <tbody>
            {holdings.length === 0 && (
              <tr>
                <td colSpan={7}>
                  لا توجد مراكز.{' '}
                  <Link to={href('market')} go={() => go('market')} className={n.inlineLink}>
                    فتح السوق
                  </Link>
                </td>
              </tr>
            )}
            {holdings.map((h) => (
              <tr key={h.x.ticker}>
                <th scope="row">
                  <Link to={href('stock', h.x.ticker)} go={() => go('stock', h.x.ticker)} className={n.cellLink}>
                    <bdi>{h.x.ticker}</bdi>
                    <small>{h.x.name}</small>
                  </Link>
                </th>
                <td className={n.end}>
                  <span className={n.num}>{fmt(h.qty)}</span>
                </td>
                <td className={`${n.end} ${n.deskCol}`}>
                  <span className={n.num}>{fmt(h.cost / h.qty, 2)}</span>
                </td>
                <td className={`${n.end} ${n.deskCol}`}>
                  <span className={n.num}>{fmt(h.price, 2)}</span>
                </td>
                <td className={n.end}>
                  <span className={n.num}>{fmt(h.value, 2)}</span>
                </td>
                <td className={n.end}>
                  <span className={n.stack}>
                    <Delta value={h.gain} />
                    <Delta pct={(h.gain / h.cost) * 100} />
                  </span>
                </td>
                <td className={n.end}>
                  <span className={n.num}>{weight(h.value)}</span>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            {footRow('النقد', <span className={n.num}>{fmt(book.cash, 2)}</span>, <span className={n.num}>{weight(book.cash)}</span>)}
            {footRow('منه محجوز لأوامر معلّقة', <span className={n.num}>{fmt(book.reserved, 2)}</span>)}
            {footRow('الإجمالي', <b className={n.total}>{fmt(total, 2)}</b>)}
            {footRow('تغيّر اليوم', <Delta value={dayChange} />, <Delta pct={total - dayChange ? (dayChange / (total - dayChange)) * 100 : 0} />)}
          </tfoot>
        </table>
      </div>
      <p className={n.sumLine}>
        <span>رأس المال {sar(account.capital, 2)}</span>
        <span>
          غير محقق <Delta value={invested - cost} pct={cost ? ((invested - cost) / cost) * 100 : 0} />
        </span>
        <span>
          محقق <Delta value={book.realized} />
        </span>
        <span>متاح للتداول {sar(book.available, 2)}</span>
      </p>
    </>
  );
}

/* ───────── السوق ───────── */
type Filter = 'all' | 'watch' | 'sharia';
const filters: { id: Filter; label: string }[] = [
  { id: 'all', label: 'كل الأسهم' },
  { id: 'watch', label: 'قائمتي' },
  { id: 'sharia', label: 'الشرعية' },
];
type Sort = { key: 'price' | 'pct'; dir: 1 | -1 } | null;

function Market({ t, watch, toggle, go, href }: Nav & { t: number; watch: string[]; toggle: (ticker: string) => void }) {
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState<Sort>(null);
  const needle = q.trim().toLowerCase();
  const rows = stocks
    .filter(
      (x) =>
        (filter === 'all' || (filter === 'watch' ? watch.includes(x.ticker) : x.sharia)) &&
        (!needle || x.name.includes(needle) || x.sector.includes(needle) || x.ticker.toLowerCase().includes(needle)),
    )
    .map((x) => {
      const price = priceAt(x, t);
      return { x, price, pct: ((price - x.prev) / x.prev) * 100 };
    });
  if (sort) rows.sort((a, b) => (a[sort.key] - b[sort.key]) * sort.dir);
  const sortHead = (key: 'price' | 'pct', label: string) => (
    <th scope="col" className={n.end} aria-sort={sort?.key === key ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
      <button type="button" className={n.sortBtn} onClick={() => setSort({ key, dir: sort?.key === key && sort.dir === -1 ? 1 : -1 })}>
        {label}
        <span aria-hidden="true">{sort?.key === key ? (sort.dir === 1 ? '▲' : '▼') : '↕'}</span>
      </button>
    </th>
  );

  return (
    <>
      <div className={n.head}>
        <h1>السوق</h1>
      </div>
      <div className={n.filterRow}>
        <label className={n.grow}>
          <span className={n.sr}>ابحث باسم الشركة أو الرمز أو القطاع</span>
          <input type="search" className={n.input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="اسم الشركة أو الرمز أو القطاع" />
        </label>
        <label>
          <span className={n.sr}>تصفية الأسهم</span>
          <select className={n.input} value={filter} onChange={(e) => setFilter(e.target.value as Filter)}>
            {filters.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {rows.length === 0 ? (
        <Blank
          title={filter === 'watch' && !needle ? 'قائمتك فارغة' : 'لا توجد نتائج'}
          hint={filter === 'watch' && !needle ? 'أضف سهماً بالنجمة.' : 'جرّب اسماً أو رمزاً آخر.'}
          action={
            <button
              type="button"
              className={n.btn}
              onClick={() => {
                setQ('');
                setFilter('all');
              }}
            >
              عرض كل الأسهم
            </button>
          }
        />
      ) : (
        <div className={n.tableWrap}>
          <table className={`${n.table} ${n.grid}`}>
            <caption className={n.sr}>أسعار الأسهم بالريال</caption>
            <thead>
              <tr>
                <th scope="col">الرمز</th>
                <th scope="col">الشركة</th>
                <th scope="col" className={n.deskCol}>القطاع</th>
                {sortHead('price', 'السعر')}
                <th scope="col" className={`${n.end} ${n.deskCol}`}>التغير</th>
                {sortHead('pct', '%')}
                <th scope="col">متابعة</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ x, price, pct }) => (
                <tr key={x.ticker}>
                  <td>
                    <b className={n.num}>{x.ticker}</b>
                  </td>
                  <td>
                    <Link to={href('stock', x.ticker)} go={() => go('stock', x.ticker)} className={n.cellLink}>
                      {x.name}
                    </Link>
                  </td>
                  <td className={n.deskCol}>{x.sector}</td>
                  <td className={n.end}>
                    <b className={n.num}>{fmt(price, 2)}</b>
                  </td>
                  <td className={`${n.end} ${n.deskCol}`}>
                    <span className={`${n.num} ${n[dirOf(price - x.prev)]}`}>{signed(price - x.prev)}</span>
                  </td>
                  <td className={n.end}>
                    <Delta pct={pct} />
                  </td>
                  <td className={n.center}>
                    <button type="button" className={n.star} aria-pressed={watch.includes(x.ticker)} aria-label={`متابعة ${x.name}`} onClick={() => toggle(x.ticker)}>
                      <Icon name="star" size={18} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

/* ───────── الرسم البياني ───────── */
function Chart({ data, mode, range, name, step }: { data: number[]; mode: 'line' | 'candles'; range: Range; name: string; step: number }) {
  const [cursor, setCursor] = useState<number | null>(null);
  const size = 4;
  const candles = Array.from({ length: Math.floor(data.length / size) }, (_, i) => {
    const g = data.slice(i * size, i * size + size);
    return { o: i ? data[i * size - 1] : g[0], c: g[g.length - 1], h: Math.max(...g, i ? data[i * size - 1] : g[0]), l: Math.min(...g, i ? data[i * size - 1] : g[0]) };
  });
  const count = mode === 'line' ? data.length : candles.length;
  const at = cursor === null ? count - 1 : Math.min(cursor, count - 1);
  const value = mode === 'line' ? data[at] : candles[at].c;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const y = (v: number) => 170 - ((v - min) / (max - min || 1)) * 160;
  const x = (i: number) => (mode === 'line' ? (i / (count - 1)) * 360 : ((i + 0.5) / count) * 360);
  const line = data.map((v, i) => `${i ? 'L' : 'M'}${((i / (data.length - 1)) * 360).toFixed(1)} ${y(v).toFixed(1)}`).join('');
  const up = data[data.length - 1] >= data[0];
  const span = ranges.find((r) => r.id === range)!.span;
  const behind = count - 1 - at;
  const seconds = Math.round(behind * step * (mode === 'line' ? 1 : size) * TICK_SECONDS);
  const when =
    behind === 0
      ? 'الآن'
      : span === 0
        ? seconds < 60
          ? `قبل ${arCount(seconds, 'ثانية واحدة', 'ثانيتين', 'ثوانٍ', 'ثانية')}`
          : `قبل ${arCount(Math.round(seconds / 60), 'دقيقة واحدة', 'دقيقتين', 'دقائق', 'دقيقة')}`
        : gDate(addDays(today, -Math.round((behind / (count - 1)) * span)), { day: 'numeric', month: 'long', year: 'numeric' });

  const scrub = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const f = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    setCursor(Math.round(mode === 'line' ? f * (count - 1) : Math.min(count - 1, Math.floor(f * count))));
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowDown: -1, ArrowUp: 1, PageDown: -10, PageUp: 10, Home: -count, End: count };
    if (e.key === 'Escape') setCursor(null);
    if (!(e.key in step)) return;
    e.preventDefault();
    setCursor(Math.min(count - 1, Math.max(0, at + step[e.key])));
  };

  return (
    <figure className={n.chartFig}>
      <figcaption className={n.readout} aria-live="off">
        <b>{sar(value, 2)}</b>
        <span className={n.muted}>{when}</span>
        {mode === 'candles' && (
          <span className={n.ohlc}>
            افتتاح <span className={n.num}>{fmt(candles[at].o, 2)}</span> أعلى <span className={n.num}>{fmt(candles[at].h, 2)}</span> أدنى{' '}
            <span className={n.num}>{fmt(candles[at].l, 2)}</span>
          </span>
        )}
      </figcaption>
      <div
        className={n.chart}
        dir="ltr"
        role="slider"
        tabIndex={0}
        aria-label={`سعر ${name}. استخدم الأسهم للتنقل بين النقاط`}
        aria-valuemin={0}
        aria-valuemax={count - 1}
        aria-valuenow={at}
        aria-valuetext={`${fmt(value, 2)} ريال، ${when}`}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          scrub(e);
        }}
        onPointerMove={(e) => (e.pointerType === 'mouse' || e.buttons > 0) && scrub(e)}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setCursor(null)}
        onKeyDown={onKey}
        onBlur={() => setCursor(null)}
      >
        <svg viewBox="0 0 360 180" preserveAspectRatio="none" aria-hidden="true">
          {[10, 63, 117, 170].map((g) => (
            <line key={g} x1="0" x2="360" y1={g} y2={g} className={n.gridLine} />
          ))}
          {mode === 'line' ? (
            <g className={up ? n.up : n.down}>
              <path d={`${line}L360 180L0 180Z`} fill="currentColor" opacity="0.1" />
              <path d={line} fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
            </g>
          ) : (
            candles.map((c, i) => {
              const rise = c.c >= c.o;
              const w = (360 / count) * 0.62;
              return (
                <g key={i} className={rise ? n.up : n.down}>
                  <line x1={x(i)} x2={x(i)} y1={y(c.h)} y2={y(c.l)} stroke="currentColor" strokeWidth="1" vectorEffect="non-scaling-stroke" />
                  <rect x={x(i) - w / 2} y={y(Math.max(c.o, c.c))} width={w} height={Math.max(1.5, Math.abs(y(c.o) - y(c.c)))} fill={rise ? 'var(--bg)' : 'currentColor'} stroke="currentColor" vectorEffect="non-scaling-stroke" />
                </g>
              );
            })
          )}
        </svg>
        <span className={n.cross} style={{ insetInlineStart: `${(x(at) / 360) * 100}%` } as CSSProperties} />
        <span className={n.dot} style={{ insetInlineStart: `${(x(at) / 360) * 100}%`, top: `${(y(value) / 180) * 100}%` }} />
      </div>
    </figure>
  );
}

/* ───────── صفحة السهم ───────── */
function StockPage({ x, t, book, orders, watched, toggle, startOrder }: { x: Stock; t: number; book: Book; orders: Order[]; watched: boolean; toggle: () => void; startOrder: (side: Side) => void }) {
  const [mode, setMode] = useState<'line' | 'candles'>('line');
  const [range, setRange] = useState<Range>('day');
  const price = priceAt(x, t);
  const day = dayStats(x, t);
  const sellable = book.sellable(x.ticker);
  const pos = book.map.get(x.ticker);
  const open = orders.filter((o) => o.ticker === x.ticker && o.status === 'open');
  const stats: [string, ReactNode][] = [
    ['الافتتاح', sar(day.open, 2)],
    ['إغلاق أمس', sar(x.prev, 2)],
    ['أعلى اليوم', sar(day.high, 2)],
    ['أدنى اليوم', sar(day.low, 2)],
    ['حجم التداول', <span className={n.num}>{fmt(Math.round(x.shares * 2713) + x.seed * 1187 + 431 + Math.min(t, 6000) * (x.seed * 7 + 13))}</span>],
    ['القيمة السوقية', <span>
        <span className={n.num}>{fmt(x.shares * price, 1)}</span> مليون ر.س
      </span>],
    ['مكرر الأرباح', x.pe === null ? 'خسائر' : <span className={n.num}>{fmt(x.pe, 1)}</span>],
    ['عائد التوزيعات', x.yieldPct ? <span className={n.num}>{fmt(x.yieldPct, 1)}%</span> : 'لا توزع'],
  ];

  return (
    <>
      <div className={n.head}>
        <div>
          <h1>{x.name}</h1>
          <p className={n.muted}>
            <span className={n.num}>{x.ticker}</span> · {x.sector} · {x.sharia ? 'شرعي' : 'غير شرعي'}
          </p>
        </div>
        <button type="button" className={n.btn} aria-pressed={watched} onClick={toggle}>
          <Icon name="star" size={16} />
          {watched ? 'في قائمتي' : 'متابعة'}
        </button>
      </div>
      <p className={n.quote}>
        <strong className={n.price}>{sar(price, 2)}</strong>
        <Delta value={price - x.prev} pct={((price - x.prev) / x.prev) * 100} big />
      </p>

      <div className={n.stockGrid}>
        <section className={n.panel}>
          <div className={n.panelTitle}>
            <div className={n.tabs} role="group" aria-label="المدة">
              {ranges.map((r) => (
                <button type="button" key={r.id} aria-pressed={range === r.id} onClick={() => setRange(r.id)}>
                  {r.label}
                </button>
              ))}
            </div>
            <div className={n.tabs} role="group" aria-label="نوع الرسم">
              <button type="button" aria-pressed={mode === 'line'} onClick={() => setMode('line')}>
                خط
              </button>
              <button type="button" aria-pressed={mode === 'candles'} onClick={() => setMode('candles')}>
                شموع
              </button>
            </div>
          </div>
          <div className={n.panelBody}>
            <Chart key={`${range}-${mode}`} data={series(x, t, range)} mode={mode} range={range} name={x.name} step={sessionStep(t)} />
          </div>
        </section>

        <section className={n.panel}>
          <h2 className={n.panelTitle}>التداول</h2>
          <div className={n.panelBody}>
            <div className={n.actions}>
              <button type="button" className={`${n.btn} ${n.buy}`} onClick={() => startOrder('buy')}>
                شراء
              </button>
              <button type="button" className={`${n.btn} ${n.sell}`} disabled={sellable <= 0} aria-describedby={sellable <= 0 ? 'nama-nosell' : undefined} onClick={() => startOrder('sell')}>
                بيع
              </button>
            </div>
            {sellable <= 0 && (
              <p id="nama-nosell" className={n.note}>
                {pos && pos.qty > 0 ? 'كل الكمية محجوزة في أمر بيع معلّق' : `البيع غير متاح: لا يوجد مركز في ${x.ticker}`}
              </p>
            )}
            {pos && pos.qty > 0 ? (
              <p className={n.position}>
                <span>
                  مركزك: <Shares q={pos.qty} /> بمتوسط {sar(pos.cost / pos.qty, 2)}
                </span>
                <Delta value={pos.qty * price - pos.cost} pct={((pos.qty * price - pos.cost) / pos.cost) * 100} />
              </p>
            ) : (
              <p className={n.muted}>لا تملك أسهماً في هذه الشركة.</p>
            )}
            {open.length > 0 && (
              <p className={n.pending}>
                أوامر معلّقة على هذا السهم: <span className={n.num}>{open.length}</span>
              </p>
            )}
            <Ruler x={x} t={t} limit={open[0]?.limit} />
            <table className={n.kv}>
              <tbody>
                {stats.map(([k, v]) => (
                  <tr key={k}>
                    <th scope="row">{k}</th>
                    <td>{v}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </>
  );
}

/* ───────── تذكرة الأمر ───────── */
function orderError(d: Draft, price: number, book: Book): string {
  if (d.side === 'sell') return d.qty > book.sellable(d.ticker) ? `المتاح للبيع ${shares(book.sellable(d.ticker))}` : '';
  const cost = netOf('buy', d.qty * (d.kind === 'limit' ? (d.limit ?? 0) : price));
  return cost > book.available ? `التكلفة أكبر من النقد المتاح ${fmt(book.available, 2)} ر.س` : '';
}

function Row({ k, v }: { k: string; v: ReactNode }) {
  return (
    <tr>
      <th scope="row">{k}</th>
      <td>{v}</td>
    </tr>
  );
}

function CostRows({ side, amount, qty, unitCost }: { side: Side; amount: number; qty: number; unitCost?: number }) {
  const c = costs(amount);
  const net = amount > 0 ? netOf(side, amount) : 0;
  const even = side === 'buy' ? (qty > 0 && amount > 0 ? breakEven(net / qty) : 0) : unitCost ? breakEven(unitCost) : 0;
  return (
    <>
      <Row k="قيمة الأمر" v={sar(amount, 2)} />
      <Row k="العمولة 0.155%" v={sar(c.commission, 2)} />
      <Row k="ضريبة القيمة المضافة 15%" v={sar(c.vat, 2)} />
      <Row k={side === 'buy' ? 'صافي التكلفة' : 'صافي العائد'} v={<b>{sar(net, 2)}</b>} />
      <Row k="سعر التعادل للبيع" v={even ? sar(even, 2) : '-'} />
    </>
  );
}

function OrderPage({ x, t, book, side, setSide, review }: { x: Stock; t: number; book: Book; side: Side; setSide: (v: Side) => void; review: (d: Draft) => void }) {
  const price = priceAt(x, t);
  const [kind, setKind] = useState<Kind>('market');
  const [qty, setQty] = useState('10');
  const [limit, setLimit] = useState('');
  const [tried, setTried] = useState(false);
  const q = Number(qty);
  const l = Number(limit);
  const near = (v: Side) => round2(price * (v === 'buy' ? 0.997 : 1.003)).toFixed(2);
  const draft: Draft = { ticker: x.ticker, side, kind, qty: q, limit: kind === 'limit' ? l : undefined };
  const qtyError = !Number.isInteger(q) || q < 1 ? 'أدخل عدداً صحيحاً من الأسهم، واحداً على الأقل' : '';
  const limitError = kind === 'limit' && !(l > 0) ? 'أدخل سعراً أكبر من صفر' : '';
  const fundError = qtyError || limitError ? '' : orderError(draft, price, book);
  const estimate = (q > 0 ? q : 0) * (kind === 'limit' ? l || 0 : price);
  const held = book.map.get(x.ticker);
  const heldAvg = held && held.qty > 0 ? held.cost / held.qty : 0;

  return (
    <>
      <div className={n.head}>
        <div>
          <h1>أمر على {x.ticker}</h1>
          <p className={n.muted}>
            {x.name}، السعر الحالي {sar(price, 2)}
          </p>
        </div>
      </div>
      <form
        className={`${n.panel} ${n.ticket}`}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          setTried(true);
          if (!qtyError && !limitError && !fundError) review(draft);
        }}
      >
        <fieldset className={n.field}>
          <legend>العملية</legend>
          <div className={n.radios}>
            {(['buy', 'sell'] as const).map((v) => (
              <label key={v}>
                <input
                  type="radio"
                  name="nama-side"
                  checked={side === v}
                  onChange={() => {
                    setSide(v);
                    if (kind === 'limit') setLimit(near(v));
                  }}
                />
                {sideLabel[v]}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className={n.field}>
          <legend>نوع الأمر</legend>
          <div className={n.radios}>
            {(['market', 'limit'] as const).map((v) => (
              <label key={v}>
                <input
                  type="radio"
                  name="nama-kind"
                  checked={kind === v}
                  onChange={() => {
                    setKind(v);
                    if (v === 'limit' && !limit) setLimit(near(side));
                  }}
                />
                {kindLabel[v]}
              </label>
            ))}
          </div>
        </fieldset>

        <div className={n.field}>
          <label htmlFor="nama-qty">عدد الأسهم</label>
          <div>
            <div className={n.stepper}>
              <button type="button" aria-label="إنقاص سهم" onClick={() => setQty(String(Math.max(1, Math.floor(q || 0) - 1)))}>
                <Icon name="minus" />
              </button>
              <input id="nama-qty" className={n.input} inputMode="numeric" dir="ltr" value={qty} aria-invalid={tried && !!qtyError} aria-describedby="nama-qty-err" onChange={(e) => setQty(e.target.value.replace(/[^\d]/g, ''))} />
              <button type="button" aria-label="زيادة سهم" onClick={() => setQty(String(Math.floor(q || 0) + 1))}>
                <Icon name="plus" />
              </button>
            </div>
            <span id="nama-qty-err" className={n.error} role="alert">
              {tried ? qtyError : ''}
            </span>
          </div>
        </div>

        {kind === 'limit' && (
          <div className={n.field}>
            <label htmlFor="nama-limit">{side === 'buy' ? 'أعلى سعر تقبل الشراء به' : 'أدنى سعر تقبل البيع به'}</label>
            <div>
              <input id="nama-limit" className={n.input} inputMode="decimal" dir="ltr" value={limit} aria-invalid={tried && !!limitError} aria-describedby="nama-limit-err" onChange={(e) => setLimit(e.target.value.replace(/[^\d.]/g, ''))} />
              <button type="button" className={n.textBtn} onClick={() => setLimit(near(side))}>
                قريب من السعر الحالي: <span className={n.num}>{near(side)}</span>
              </button>
              <span id="nama-limit-err" className={n.error} role="alert">
                {tried ? limitError : ''}
              </span>
              <p className={n.note}>صالح حتى الإلغاء</p>
            </div>
          </div>
        )}

        <Ruler x={x} t={t} limit={kind === 'limit' && l > 0 ? l : undefined} />

        <table className={n.kv}>
          <tbody>
            <CostRows side={side} amount={estimate} qty={q} unitCost={side === 'sell' ? heldAvg : undefined} />
            <Row k={side === 'buy' ? 'النقد المتاح' : 'الأسهم المتاحة للبيع'} v={side === 'buy' ? sar(book.available, 2) : <span className={n.num}>{fmt(book.sellable(x.ticker))}</span>} />
          </tbody>
        </table>
        <p className={n.error} role="alert">
          {tried ? fundError : ''}
        </p>
        <button type="submit" className={`${n.btn} ${n.buy}`}>
          مراجعة أمر {sideLabel[side]}
        </button>
      </form>
    </>
  );
}

function ReviewSheet({ draft, t, book, onClose, onConfirm }: { draft: Draft; t: number; book: Book; onClose: () => void; onConfirm: (price: number) => void }) {
  const [pending, run] = usePending();
  const x = findStock(draft.ticker)!;
  const price = priceAt(x, t);
  const error = orderError(draft, price, book);
  const unit = draft.kind === 'limit' ? draft.limit! : price;
  const held = book.map.get(draft.ticker);
  return (
    <Sheet title={`تأكيد ${sideLabel[draft.side]} ${x.name}`} onClose={() => !pending && onClose()}>
      <table className={n.kv}>
        <tbody>
          <Row k="نوع الأمر" v={kindLabel[draft.kind]} />
          <Row k="عدد الأسهم" v={<span className={n.num}>{fmt(draft.qty)}</span>} />
          <Row k={draft.kind === 'limit' ? 'السعر المحدد' : 'السعر الآن'} v={sar(unit, 2)} />
          <CostRows side={draft.side} amount={unit * draft.qty} qty={draft.qty} unitCost={held && held.qty > 0 ? held.cost / held.qty : undefined} />
        </tbody>
      </table>
      <p className={n.error} role="alert">
        {error}
      </p>
      <button type="button" className={`${n.btn} ${n.buy} ${n.wide}`} disabled={pending || !!error} onClick={() => run(() => onConfirm(price))}>
        {pending ? 'جارٍ الإرسال…' : `تأكيد ${draft.side === 'buy' ? 'الشراء' : 'البيع'}`}
      </button>
    </Sheet>
  );
}

/* ───────── النشاط ───────── */
type ActFilter = 'all' | 'open' | 'filled' | 'cancelled' | 'div';
const actFilters: { id: ActFilter; label: string }[] = [
  { id: 'all', label: 'الكل' },
  { id: 'open', label: 'معلّقة' },
  { id: 'filled', label: 'منفّذة' },
  { id: 'cancelled', label: 'ملغاة' },
  { id: 'div', label: 'توزيعات' },
];

const emptyTitle: Record<ActFilter, string> = { all: 'لا توجد أوامر', open: 'لا توجد أوامر معلّقة', filled: 'لا توجد أوامر منفّذة', cancelled: 'لا توجد أوامر ملغاة', div: 'لا توجد توزيعات' };

function exportCsv(orders: Order[]) {
  const head = ['التاريخ', 'المرجع', 'الرمز', 'العملية', 'الكمية', 'السعر', 'العمولة والضريبة', 'الصافي'];
  const rows = orders
    .filter((o) => o.status === 'filled' && o.price !== undefined)
    .map((o) => [o.date, o.ref, o.ticker, sideLabel[o.side], o.qty, o.price!.toFixed(2), costs(o.qty * o.price!).fee.toFixed(2), netOf(o.side, o.qty * o.price!).toFixed(2)]);
  const url = URL.createObjectURL(new Blob(['\uFEFF' + [head, ...rows].map((r) => r.join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `nama-orders-${today}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function holdingsText(book: Book, t: number) {
  let total = 0;
  const lines = stocks.flatMap((x) => {
    const p = book.map.get(x.ticker);
    if (!p || p.qty <= 0) return [];
    const price = priceAt(x, t);
    total += p.qty * price;
    return [`${x.ticker} ${x.name}: ${fmt(p.qty)} × ${fmt(price, 2)} = ${sar(p.qty * price, 2)}`];
  });
  return [`محفظتي | ${gDate(today)}`, ...lines, `الأسهم: ${sar(total, 2)}`, `النقد: ${sar(book.cash, 2)}`, `الإجمالي: ${sar(total + book.cash, 2)}`].join('\n');
}

function Activity({ orders, sample, onExport, onCopy, t, onCancel, go, href }: Nav & { orders: Order[]; sample: boolean; onExport: () => void; onCopy: () => void; t: number; onCancel: (id: string) => void }) {
  const [filter, setFilter] = useState<ActFilter>('all');
  const list = filter === 'div' ? [] : orders.filter((o) => filter === 'all' || o.status === filter);
  const divs = sample && (filter === 'all' || filter === 'div') ? dividends : [];
  const items = [...list.map((o) => ({ date: o.date, order: o, div: null })), ...divs.map((d) => ({ date: d.date, order: null, div: d }))].sort(
    (a, b) => Number(b.order?.status === 'open') - Number(a.order?.status === 'open') || b.date.localeCompare(a.date),
  );
  return (
    <>
      <div className={n.head}>
        <h1>النشاط</h1>
        <div className={n.tools}>
          <button type="button" className={n.btn} onClick={onExport} disabled={!orders.some((o) => o.status === 'filled')}>
            تصدير
          </button>
          <button type="button" className={n.btn} onClick={onCopy}>
            نسخ المراكز
          </button>
        </div>
      </div>
      <div className={n.tabs} role="group" aria-label="تصفية النشاط">
        {actFilters.map((f) => (
          <button type="button" key={f.id} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
            {f.label}
          </button>
        ))}
      </div>
      {items.length === 0 ? (
        <Blank
          title={emptyTitle[filter]}
          action={
            <Link to={href('market')} go={() => go('market')} className={n.btn}>
              اختيار سهم
            </Link>
          }
        />
      ) : (
        <div className={n.tableWrap}>
          <table className={`${n.table} ${n.actTable}`}>
            <thead>
              <tr>
                <th scope="col">التاريخ</th>
                <th scope="col">العملية</th>
                <th scope="col">السهم</th>
                <th scope="col" className={n.end}>الكمية</th>
                <th scope="col" className={n.end}>السعر</th>
                <th scope="col">الحالة</th>
              </tr>
            </thead>
            {items.map(({ order: o, div }) => {
              if (div)
                return (
                  <tbody key={div.id}>
                    <tr>
                      <td>{gDate(div.date)}</td>
                      <td>توزيعات</td>
                      <td>
                        <Link to={href('stock', div.ticker)} go={() => go('stock', div.ticker)} className={n.cellLink}>
                          {div.ticker}
                        </Link>
                      </td>
                      <td className={n.end}>
                        <span className={n.num}>{fmt(div.qty)}</span>
                      </td>
                      <td className={n.end}>
                        <span className={n.num}>{fmt(div.perShare, 2)}</span>
                      </td>
                      <td>
                        <span className={`${n.num} ${n.up}`}>+{fmt(div.qty * div.perShare, 2)}</span>
                        <small>أُضيفت للنقد</small>
                      </td>
                    </tr>
                  </tbody>
                );
              if (!o) return null;
              const x = findStock(o.ticker)!;
              return (
                <tbody key={o.id}>
                  <tr className={o.status === 'open' ? n.openRow : undefined}>
                    <td>{gDate(o.date)}</td>
                    <td>
                      {sideLabel[o.side]}
                      <small>{kindLabel[o.kind]}</small>
                      <small className={n.num}>{o.ref}</small>
                    </td>
                    <td>
                      <Link to={href('stock', x.ticker)} go={() => go('stock', x.ticker)} className={n.cellLink}>
                        {x.ticker}
                      </Link>
                    </td>
                    <td className={n.end}>
                      <span className={n.num}>{fmt(o.qty)}</span>
                    </td>
                    <td className={n.end}>
                      <span className={n.num}>{fmt(o.price ?? o.limit ?? 0, 2)}</span>
                    </td>
                    <td className={o.status === 'open' ? n.pending : undefined}>{o.status === 'open' ? 'معلّق' : o.status === 'filled' ? 'منفّذ' : 'ملغى'}</td>
                  </tr>
                  {o.status === 'open' && (
                    <tr className={n.openRow}>
                      <td colSpan={6}>
                        <div className={n.waiting}>
                          <Ruler x={x} t={t} limit={o.limit} />
                          <button type="button" className={n.textBtn} onClick={() => onCancel(o.id)}>
                            إلغاء الأمر
                          </button>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              );
            })}
          </table>
        </div>
      )}
    </>
  );
}

/* ───────── تعلّم ───────── */
const quiz = [
  { q: 'ماذا يحدث لقيمة استثمارك إذا انخفض سعر السهم؟', options: ['تبقى كما هي', 'تنخفض، وقد تخسر جزءاً من رأس المال', 'تعوّضها الشركة'], answer: 1, why: 'سعر السهم غير مضمون، والخسارة ممكنة.' },
  { q: 'وضع كل المال في سهم واحد يعني أن المخاطرة:', options: ['أقل', 'لا تتغيّر', 'أكثر تركّزاً'], answer: 2, why: 'تعثّر شركة واحدة يؤثر في المبلغ كله.' },
  { q: 'أمر الشراء بسعر محدد:', options: ['قد لا يُنفّذ أبداً', 'يُنفّذ فوراً دائماً', 'يضمن الربح'], answer: 0, why: 'لا يُنفّذ إلا إذا وصل السعر إلى حدّك أو أقل.' },
  { q: 'أداء السهم في الماضي:', options: ['يضمن أداءه القادم', 'لا يضمن أداءه القادم', 'يحدد سعره غداً'], answer: 1, why: 'التاريخ للاطلاع، وليس وعداً.' },
];

function Learn() {
  const [saved, setSaved] = usePersisted<number[] | null>('nama:quiz', null);
  const [picked, setPicked] = useState<Record<number, number>>({});
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const score = saved ? quiz.filter((item, i) => saved[i] === item.answer).length : 0;
  return (
    <>
      <div className={n.head}>
        <h1>المخاطر</h1>
      </div>
      <p className={n.notice}>لا يقدّم نماء توصيات بالشراء أو البيع.</p>
      <section className={n.panel}>
        <h2 className={n.panelTitle}>اختبار فهم المخاطر</h2>
        <div className={n.panelBody}>
        {saved ? (
          <>
            <p className={n.score} role="status">
              أجبت صحيحاً عن <span className={n.num}>{score}</span> من <span className={n.num}>{quiz.length}</span>
            </p>
            <ol className={n.answers}>
              {quiz.map((item, i) => (
                <li key={item.q}>
                  <b>{item.q}</b>
                  <span className={saved[i] === item.answer ? n.up : n.down}>
                    <Icon name={saved[i] === item.answer ? 'check' : 'x'} size={16} />
                    {saved[i] === item.answer ? 'إجابة صحيحة' : `الصحيح: ${item.options[item.answer]}`}
                  </span>
                  <small>{item.why}</small>
                </li>
              ))}
            </ol>
            <button
              type="button"
              className={n.btn}
              onClick={() => {
                setSaved(null);
                setPicked({});
                setTried(false);
              }}
            >
              إعادة الاختبار
            </button>
          </>
        ) : (
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              setTried(true);
              if (quiz.every((_, i) => picked[i] !== undefined)) run(() => setSaved(quiz.map((_, i) => picked[i])));
            }}
          >
            {quiz.map((item, i) => (
              <fieldset key={item.q} className={n.question}>
                <legend>{item.q}</legend>
                {item.options.map((o, j) => (
                  <label key={o}>
                    <input type="radio" name={`nama-q${i}`} checked={picked[i] === j} onChange={() => setPicked((p) => ({ ...p, [i]: j }))} />
                    {o}
                  </label>
                ))}
                {tried && picked[i] === undefined && (
                  <span className={n.error} role="alert">
                    اختر إجابة لهذا السؤال
                  </span>
                )}
              </fieldset>
            ))}
            <button type="submit" className={`${n.btn} ${n.buy}`} disabled={pending}>
              {pending ? 'جارٍ التصحيح…' : 'عرض النتيجة'}
            </button>
          </form>
        )}
        </div>
      </section>
    </>
  );
}

/* ───────── New portfolio ───────── */
function NewSheet({ initial, onClose, onConfirm }: { initial: number; onClose: () => void; onConfirm: (capital: number) => void }) {
  const [value, setValue] = useState(String(initial));
  const v = Number(value);
  const error = v >= 1000 && v <= 10_000_000 ? '' : 'أدخل مبلغاً بين 1,000 و10,000,000 ر.س';
  return (
    <Sheet title="محفظة جديدة" onClose={onClose}>
      <form
        className={n.ticket}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (!error) onConfirm(v);
        }}
      >
        <div className={n.field}>
          <label htmlFor="nama-capital">رأس المال (ر.س)</label>
          <div>
            <input id="nama-capital" className={n.input} inputMode="numeric" dir="ltr" value={value} aria-invalid={!!error} aria-describedby="nama-capital-err" onChange={(e) => setValue(e.target.value.replace(/[^\d]/g, ''))} />
            <span id="nama-capital-err" className={n.error} role="alert">
              {error}
            </span>
          </div>
        </div>
        <p className={n.note}>تُحذف الأوامر والتوزيعات الحالية</p>
        <button type="submit" className={`${n.btn} ${n.buy}`} disabled={!!error}>
          بدء المحفظة
        </button>
      </form>
    </Sheet>
  );
}

/* ───────── الجذر ───────── */
const titles: Record<Page, string> = { portfolio: 'محفظتي', market: 'السوق', stock: 'السهم', order: 'أمر جديد', activity: 'النشاط', learn: 'المخاطر' };

export default function Nama() {
  const { page, param, go, href } = useRoute('nama', pages, pages[0]);
  const [t, setT] = useState(readTick);
  const tickRef = useRef(t);
  tickRef.current = t;
  const [orders, setOrders] = usePersisted<Order[]>('nama:orders:v3', seedOrders);
  const [account, setAccount] = usePersisted<Account>('nama:account', sampleAccount);
  const [newOpen, setNewOpen] = useState(false);
  const [undo, setUndo] = useState<{ text: string; run: () => void } | null>(null);
  useEffect(() => {
    if (!undo) return;
    const id = setTimeout(() => setUndo(null), 7000);
    return () => clearTimeout(id);
  }, [undo]);
  const [watch, setWatch] = usePersisted<string[]>('nama:watch:v2', seedWatch);
  const [paused, setPaused] = useState(false);
  const [side, setSide] = useState<Side>('buy');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [cancelId, setCancelId] = useState<string | null>(null);
  const [toast, show] = useToast();

  const needsStock = page === 'stock' || page === 'order';
  const stock = needsStock ? findStock(param) : undefined;
  const title = needsStock ? (stock ? (page === 'order' ? `أمر على ${stock.ticker}` : stock.ticker) : 'رمز غير مدرج') : titles[page];
  useTitle(`${title} | نماء`);

  useEffect(() => {
    if (paused) return;
    const id = setInterval(() => setT((v) => v + 1), 1500);
    return () => clearInterval(id);
  }, [paused]);

  useEffect(() => {
    saveTick(tickRef.current);
    const persist = () => {
      // «إعادة البيانات» تمسح المفتاح قبل إزالة النموذج: لا نعيد كتابة النبضة القديمة
      try {
        if (localStorage.getItem(TICK_KEY) === null) return;
      } catch {
        return;
      }
      saveTick(tickRef.current);
    };
    window.addEventListener('pagehide', persist);
    return () => {
      window.removeEventListener('pagehide', persist);
      persist();
    };
  }, []);

  // الأوامر المحددة: تُنفّذ حين يعبر السعر المحاكى الحد
  useEffect(() => {
    const crossed = (o: Order) => {
      if (o.status !== 'open' || o.limit === undefined) return false;
      const price = priceAt(findStock(o.ticker)!, t);
      return o.side === 'buy' ? price <= o.limit : price >= o.limit;
    };
    const hit = orders.find(crossed);
    if (!hit) return;
    saveTick(t);
    setOrders((all) => all.map((o) => (crossed(o) ? { ...o, status: 'filled', price: priceAt(findStock(o.ticker)!, t), date: todayIso() } : o)));
    show(`نُفّذ ${sideLabel[hit.side]} ${shares(hit.qty, 'سهمين')} من ${hit.ticker} بسعر ${fmt(priceAt(findStock(hit.ticker)!, t), 2)}`);
  }, [t, orders, setOrders, show]);

  const book = positions(orders, account);
  const toggle = (ticker: string) => setWatch((w) => (w.includes(ticker) ? w.filter((v) => v !== ticker) : [...w, ticker]));
  const openCount = orders.filter((o) => o.status === 'open').length;

  const place = (d: Draft, price: number) => {
    const fills = d.kind === 'market' || (d.side === 'buy' ? price <= d.limit! : price >= d.limit!);
    const lastRef = orders.reduce((a, o) => Math.max(a, Number(o.ref.slice(3))), 48317);
    const ref = `${today.slice(2, 4)}-${String(lastRef + 13).padStart(6, '0')}`;
    const order: Order = { ...d, ref, id: uid(), status: fills ? 'filled' : 'open', price: fills ? price : undefined, date: todayIso() };
    saveTick(tickRef.current);
    setOrders((all) => [order, ...all]);
    setDraft(null);
    setUndo(null);
    show(fills ? `نُفّذ ${sideLabel[d.side]} ${shares(d.qty, 'سهمين')} من ${d.ticker} بسعر ${fmt(price, 2)}` : `أمر ${ref} معلّق بسعر ${fmt(d.limit!, 2)}`);
    go('activity');
  };

  const copyHoldings = () => {
    const done = navigator.clipboard?.writeText(holdingsText(book, t));
    if (!done) return show('تعذّر النسخ', 'err');
    done.then(
      () => show('نُسخت المراكز'),
      () => show('تعذّر النسخ', 'err'),
    );
  };

  const startFresh = (capital: number) => {
    const before = { orders, account };
    setOrders([]);
    setAccount({ capital, sample: false });
    setNewOpen(false);
    setUndo({
      text: `محفظة جديدة برأس مال ${sar(capital, 2)}`,
      run: () => {
        setOrders(before.orders);
        setAccount(before.account);
      },
    });
  };

  useStartBlank(() => {
    // Orders placed on top of the seeded holdings keep only the buys, so no position goes negative
    if (account.sample) {
      const seeded = new Set(seedOrders.map((o) => o.id));
      setOrders((all) => all.filter((o) => !seeded.has(o.id) && o.side === 'buy'));
      setAccount({ capital: account.capital, sample: false });
    }
    setWatch((w) => (w.join() === seedWatch.join() ? [] : w));
    setDraft(null);
    setCancelId(null);
    setNewOpen(false);
    setUndo(null);
  });

  let body: ReactNode;
  if (needsStock && !stock)
    body = (
      <Blank
        title="رمز غير مدرج"
        action={
          <Link to={href('market')} go={() => go('market')} className={`${n.btn} ${n.buy}`}>
            العودة إلى السوق
          </Link>
        }
      />
    );
  else if (page === 'stock' && stock)
    body = (
      <StockPage
        key={stock.ticker}
        x={stock}
        t={t}
        book={book}
        orders={orders}
        watched={watch.includes(stock.ticker)}
        toggle={() => toggle(stock.ticker)}
        startOrder={(v) => {
          setSide(v);
          go('order', stock.ticker);
        }}
      />
    );
  else if (page === 'order' && stock) body = <OrderPage key={stock.ticker} x={stock} t={t} book={book} side={side} setSide={setSide} review={setDraft} />;
  else if (page === 'market') body = <Market t={t} watch={watch} toggle={toggle} go={go} href={href} />;
  else if (page === 'activity') body = <Activity orders={orders} sample={account.sample} onExport={() => exportCsv(orders)} onCopy={copyHoldings} t={t} onCancel={setCancelId} go={go} href={href} />;
  else if (page === 'learn') body = <Learn />;
  else body = <Portfolio orders={orders} account={account} onNew={() => setNewOpen(true)} book={book} t={t} go={go} href={href} />;

  const tab: Page = needsStock ? 'market' : page;

  return (
    <PhoneStage
      className={n.theme}
      scrollKey={`${page}/${param}`}
      overlay={
        <>
          {draft && <ReviewSheet draft={draft} t={t} book={book} onClose={() => setDraft(null)} onConfirm={(price) => place(draft, price)} />}
          {cancelId && (
            <Sheet title="إلغاء الأمر" onClose={() => setCancelId(null)}>
              <p className={n.muted}>
                المرجع <span className={n.num}>{orders.find((o) => o.id === cancelId)?.ref}</span>
              </p>
              <div className={n.actions}>
                <button
                  type="button"
                  className={`${n.btn} ${n.sell}`}
                  onClick={() => {
                    setOrders((all) => all.map((o) => (o.id === cancelId && o.status === 'open' ? { ...o, status: 'cancelled' } : o)));
                    setCancelId(null);
                    const id = cancelId;
                    setUndo({
                      text: `أُلغي الأمر ${orders.find((o) => o.id === id)?.ref}`,
                      run: () => setOrders((all) => all.map((o) => (o.id === id && o.status === 'cancelled' ? { ...o, status: 'open' } : o))),
                    });
                  }}
                >
                  إلغاء الأمر
                </button>
                <button type="button" className={n.btn} onClick={() => setCancelId(null)}>
                  إبقاء الأمر
                </button>
              </div>
            </Sheet>
          )}
          {newOpen && <NewSheet initial={account.capital} onClose={() => setNewOpen(false)} onConfirm={startFresh} />}
          {undo && !toast && (
            <div className={n.undo} role="status">
              <span>{undo.text}</span>
              <button
                type="button"
                onClick={() => {
                  undo.run();
                  setUndo(null);
                }}
              >
                تراجع
              </button>
            </div>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      <Top current={tab} openCount={openCount} paused={paused} onPause={() => setPaused((p) => !p)} go={go} href={href} />
      <main className={n.page}>
        {needsStock && stock && <Crumbs stock={stock} order={page === 'order'} go={go} href={href} />}
        {body}
      </main>
    </PhoneStage>
  );
}
