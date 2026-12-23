import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { arCount, Empty, gDate,PhoneStage, sar, Sheet, TabBar, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, fmt, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Link, s, Toast } from '../ui';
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
  pe: number;
  yieldPct: number;
  color: string;
}
const stocks: Stock[] = [
  { ticker: 'NKHL', name: 'نخيل الواحة للأغذية', sector: 'أغذية', prev: 52.4, bias: 0.008, seed: 3, sharia: true, shares: 80, pe: 17.2, yieldPct: 3.1, color: '#2fd08a' },
  { ticker: 'SRAB', name: 'سراب للطاقة المتجددة', sector: 'طاقة', prev: 28.9, bias: -0.011, seed: 8, sharia: true, shares: 210, pe: 22.5, yieldPct: 1.4, color: '#d8b465' },
  { ticker: 'GHYM', name: 'غيمة للحوسبة', sector: 'تقنية', prev: 138.6, bias: 0.014, seed: 12, sharia: false, shares: 45, pe: 36.8, yieldPct: 0, color: '#6db8ff' },
  { ticker: 'RYHN', name: 'ريحان للرعاية الصحية', sector: 'صحة', prev: 76.2, bias: 0.003, seed: 17, sharia: true, shares: 60, pe: 24.1, yieldPct: 2.2, color: '#c59bff' },
  { ticker: 'MRJN', name: 'مرجان للشحن البحري', sector: 'نقل', prev: 41.75, bias: -0.006, seed: 23, sharia: false, shares: 120, pe: 11.9, yieldPct: 4.6, color: '#ff9f6b' },
  { ticker: 'SHFQ', name: 'شفق للتطوير العقاري', sector: 'عقار', prev: 19.3, bias: -0.017, seed: 29, sharia: true, shares: 300, pe: 9.4, yieldPct: 5.2, color: '#f28fb1' },
  { ticker: 'BRQA', name: 'برقاء لأشباه الموصلات', sector: 'تقنية', prev: 212.0, bias: 0.019, seed: 34, sharia: true, shares: 25, pe: 48.3, yieldPct: 0.3, color: '#5fd8d0' },
  { ticker: 'QMRA', name: 'قمرة للمحتوى الرقمي', sector: 'إعلام', prev: 63.8, bias: -0.002, seed: 41, sharia: false, shares: 55, pe: 29.7, yieldPct: 0.9, color: '#b7c96b' },
];
const findStock = (t: string) => stocks.find((x) => x.ticker === t);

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
}
type Draft = Pick<Order, 'ticker' | 'side' | 'kind' | 'qty' | 'limit'>;

const today = todayIso();
const START_CASH = 100_000;
const seedOrders: Order[] = [
  { id: 's4', ticker: 'RYHN', side: 'buy', kind: 'market', qty: 120, price: 72.5, status: 'filled', date: addDays(today, -9) },
  { id: 's3', ticker: 'GHYM', side: 'buy', kind: 'limit', qty: 70, limit: 131, price: 130.8, status: 'filled', date: addDays(today, -18) },
  { id: 's2', ticker: 'SRAB', side: 'buy', kind: 'market', qty: 300, price: 30.1, status: 'filled', date: addDays(today, -33) },
  { id: 's1', ticker: 'NKHL', side: 'buy', kind: 'market', qty: 220, price: 47.9, status: 'filled', date: addDays(today, -52) },
];
const dividends = [
  { id: 'd2', ticker: 'NKHL', amount: 176, date: addDays(today, -6) },
  { id: 'd1', ticker: 'SRAB', amount: 105, date: addDays(today, -27) },
];
const seedWatch = ['NKHL', 'GHYM', 'BRQA', 'SHFQ'];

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
  if (range === 'day') return Array.from({ length: 120 }, (_, i) => priceAt(x, t - 119 + i));
  const idx = ranges.findIndex((r) => r.id === range);
  const out = new Array<number>(128);
  out[127] = priceAt(x, t);
  for (let i = 126; i >= 0; i--) out[i] = round2(out[i + 1] / (1 + ranges[idx].vol * hash(x.seed * 100_003 + idx * 1009 + i) + x.bias / 20));
  return out;
}

/* ───────── الحسابات المشتقة ───────── */
function positions(orders: Order[]) {
  const map = new Map<string, { qty: number; cost: number }>();
  let cash = START_CASH + dividends.reduce((a, d) => a + d.amount, 0);
  for (let i = orders.length - 1; i >= 0; i--) {
    const o = orders[i];
    if (o.status !== 'filled' || o.price === undefined) continue;
    const p = map.get(o.ticker) ?? { qty: 0, cost: 0 };
    if (o.side === 'buy') {
      cash -= o.qty * o.price;
      map.set(o.ticker, { qty: p.qty + o.qty, cost: p.cost + o.qty * o.price });
    } else {
      cash += o.qty * o.price;
      const avg = p.qty ? p.cost / p.qty : 0;
      map.set(o.ticker, { qty: p.qty - o.qty, cost: p.cost - avg * o.qty });
    }
  }
  const open = orders.filter((o) => o.status === 'open');
  const reserved = open.reduce((a, o) => a + (o.side === 'buy' ? o.qty * (o.limit ?? 0) : 0), 0);
  const sellable = (ticker: string) =>
    (map.get(ticker)?.qty ?? 0) - open.reduce((a, o) => a + (o.side === 'sell' && o.ticker === ticker ? o.qty : 0), 0);
  return { map, cash, available: cash - reserved, reserved, sellable };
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
      <span className={s.num}>{fmt(q)}</span> {shares(q).split(' ')[1]}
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
function Delta({ value, pct, big }: { value?: number; pct: number; big?: boolean }) {
  const dir = pct > 0.0049 ? 'up' : pct < -0.0049 ? 'down' : 'flat';
  return (
    <span className={`${n.delta} ${n[dir]} ${big ? n.deltaBig : ''}`}>
      <svg viewBox="0 0 10 10" width="9" height="9" aria-hidden="true">
        <path d={dir === 'up' ? 'M5 1 9.5 9h-9z' : dir === 'down' ? 'M5 9 .5 1h9z' : 'M1 4h8v2H1z'} fill="currentColor" />
      </svg>
      <span className={n.sr}>{dir === 'up' ? 'ارتفاع' : dir === 'down' ? 'انخفاض' : 'بلا تغيّر'}</span>
      <span className={s.num}>
        {value !== undefined && `${signed(value)} · `}
        {signed(pct)}%
      </span>
    </span>
  );
}

function Spark({ data, up }: { data: number[]; up: boolean }) {
  const min = Math.min(...data);
  const max = Math.max(...data);
  const d = data.map((v, i) => `${i ? 'L' : 'M'}${((i / (data.length - 1)) * 64).toFixed(1)} ${(22 - ((v - min) / (max - min || 1)) * 20).toFixed(1)}`).join('');
  return (
    <svg className={n.spark} viewBox="0 0 64 24" width="64" height="24" aria-hidden="true">
      <path d={d} fill="none" stroke={up ? 'var(--ok)' : 'var(--bad)'} strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

function Logo() {
  return (
    <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="#d8b465" />
      <path d="M7 24V19M13 24V15M19 24V12" stroke="#0c1512" strokeWidth="3" strokeLinecap="round" />
      <path d="M19 12c0-4 3-6 7-6 0 4-3 7-7 6z" fill="#0c1512" />
    </svg>
  );
}

function Top({ title, back, paused, onPause }: { title: string; back?: ReactNode; paused: boolean; onPause: () => void }) {
  return (
    <header className={n.top}>
      {back ?? <Logo />}
      <div className={n.topText}>
        <h1>{title}</h1>
        <span className={n.virtual}>أموال افتراضية</span>
      </div>
      <button type="button" className={n.iconBtn} onClick={onPause} aria-pressed={paused} aria-label="إيقاف تحديث الأسعار">
        <Icon name={paused ? 'play' : 'pause'} size={18} />
      </button>
      {paused && <p className={n.pausedNote}>الأسعار متوقفة، ولن تُنفّذ الأوامر المعلّقة.</p>}
    </header>
  );
}

function Back({ to, go, label }: { to: string; go: () => void; label: string }) {
  return (
    <Link to={to} go={go} className={n.iconBtn}>
      <Icon name="arrowR" size={20} />
      <span className={n.sr}>{label}</span>
    </Link>
  );
}

function StockRow({ x, t, go, href, extra }: Nav & { x: Stock; t: number; extra?: ReactNode }) {
  const price = priceAt(x, t);
  const pct = ((price - x.prev) / x.prev) * 100;
  const mini = Array.from({ length: 24 }, (_, i) => priceAt(x, t - 46 + i * 2));
  return (
    <li className={n.row}>
      <Link to={href('stock', x.ticker)} go={() => go('stock', x.ticker)} className={n.rowLink}>
        <span className={n.rowName}>
          <b>
            <bdi>{x.ticker}</bdi>
          </b>
          <small>{x.name}</small>
        </span>
        <Spark data={mini} up={pct >= 0} />
        <span className={n.rowNums}>
          <b>{sar(price, 2)}</b>
          <Delta pct={pct} />
        </span>
      </Link>
      {extra}
    </li>
  );
}

/* ───────── المحفظة ───────── */
function Portfolio({ book, t, go, href }: Nav & { book: Book; t: number }) {
  const holdings = stocks
    .filter((x) => (book.map.get(x.ticker)?.qty ?? 0) > 0)
    .map((x) => {
      const p = book.map.get(x.ticker)!;
      const value = p.qty * priceAt(x, t);
      return { x, qty: p.qty, cost: p.cost, value, gain: value - p.cost };
    })
    .sort((a, b) => b.value - a.value);
  const invested = holdings.reduce((a, h) => a + h.value, 0);
  const cost = holdings.reduce((a, h) => a + h.cost, 0);
  const total = invested + book.cash;
  const dayChange = holdings.reduce((a, h) => a + h.qty * (priceAt(h.x, t) - h.x.prev), 0);
  const slices = [...holdings.map((h) => ({ key: h.x.ticker, label: h.x.ticker, value: h.value, color: h.x.color })), { key: 'cash', label: 'نقد', value: book.cash, color: '#51685f' }];
  let offset = 0;

  return (
    <>
      <section className={n.hero} aria-label="ملخص المحفظة">
        <span className={n.muted}>قيمة المحفظة</span>
        <strong className={n.total}>{sar(total, 2)}</strong>
        <div className={n.heroLine}>
          <span>اليوم</span>
          <Delta value={dayChange} pct={total - dayChange ? (dayChange / (total - dayChange)) * 100 : 0} />
        </div>
        <div className={n.heroLine}>
          <span>ربح أو خسارة المراكز</span>
          <Delta value={invested - cost} pct={cost ? ((invested - cost) / cost) * 100 : 0} />
        </div>
        <dl className={n.cashRow}>
          <div>
            <dt>متاح للتداول</dt>
            <dd>{sar(book.available, 2)}</dd>
          </div>
          <div>
            <dt>محجوز لأوامر معلّقة</dt>
            <dd>{sar(book.reserved, 2)}</dd>
          </div>
        </dl>
      </section>

      <section className={n.block}>
        <h2>توزيع الأصول</h2>
        <div className={n.donutWrap}>
          <svg
            viewBox="0 0 120 120"
            className={n.donut}
            role="img"
            aria-label={`توزيع المحفظة: ${slices.map((p) => `${p.label} ${fmt((p.value / total) * 100)}%`).join('، ')}`}
          >
            {slices.map((p) => {
              const share = (p.value / total) * 100;
              const el = (
                <circle key={p.key} cx="60" cy="60" r="46" pathLength="100" fill="none" stroke={p.color} strokeWidth="16" strokeDasharray={`${Math.max(share - 0.6, 0)} ${100 - Math.max(share - 0.6, 0)}`} strokeDashoffset={-offset} transform="rotate(-90 60 60)" />
              );
              offset += share;
              return el;
            })}
            <text x="60" y="58" textAnchor="middle" className={n.donutBig}>
              {holdings.length}
            </text>
            <text x="60" y="74" textAnchor="middle" className={n.donutSmall}>
              مراكز
            </text>
          </svg>
          <ul className={n.legend}>
            {slices.map((p) => (
              <li key={p.key}>
                <i style={{ background: p.color }} />
                <bdi>{p.label}</bdi>
                <span className={s.num}>{fmt((p.value / total) * 100, 1)}%</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className={n.block}>
        <h2>أسهمك</h2>
        {holdings.length === 0 ? (
          <Empty
            icon="wallet"
            title="لا توجد أسهم في محفظتك"
            hint="تصفّح السوق وجرّب أول أمر بأموال افتراضية."
            action={
              <Link to={href('market')} go={() => go('market')} className={`${s.btnPrimary} ${n.cta}`}>
                فتح السوق
              </Link>
            }
          />
        ) : (
          <ul className={n.list}>
            {holdings.map((h) => (
              <li key={h.x.ticker} className={n.row}>
                <Link to={href('stock', h.x.ticker)} go={() => go('stock', h.x.ticker)} className={n.rowLink}>
                  <i className={n.stripe} style={{ background: h.x.color }} />
                  <span className={n.rowName}>
                    <b>{h.x.name}</b>
                    <small>
                      <Shares q={h.qty} /> بمتوسط {sar(h.cost / h.qty, 2)}
                    </small>
                  </span>
                  <span className={n.rowNums}>
                    <b>{sar(h.value, 2)}</b>
                    <Delta pct={(h.gain / h.cost) * 100} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

/* ───────── السوق ───────── */
type Filter = 'all' | 'watch' | 'sharia';
const filters: { id: Filter; label: string }[] = [
  { id: 'all', label: 'الكل' },
  { id: 'watch', label: 'قائمتي' },
  { id: 'sharia', label: 'متوافقة مع الشريعة (بيانات تجريبية)' },
];

function Market({ t, watch, toggle, go, href }: Nav & { t: number; watch: string[]; toggle: (ticker: string) => void }) {
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const needle = q.trim().toLowerCase();
  const rows = stocks.filter(
    (x) =>
      (filter === 'all' || (filter === 'watch' ? watch.includes(x.ticker) : x.sharia)) &&
      (!needle || x.name.includes(needle) || x.sector.includes(needle) || x.ticker.toLowerCase().includes(needle)),
  );
  const ranked = stocks.map((x) => ({ x, pct: ((priceAt(x, t) - x.prev) / x.prev) * 100 })).sort((a, b) => b.pct - a.pct);
  const movers = [...ranked.slice(0, 3), ...ranked.slice(-3).reverse()];

  return (
    <>
      <div className={n.searchWrap}>
        <label className={n.search}>
          <Icon name="search" size={18} />
          <span className={n.sr}>ابحث باسم الشركة أو الرمز أو القطاع</span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="اسم الشركة أو الرمز أو القطاع" />
        </label>
        <div className={n.chips} role="group" aria-label="تصفية الأسهم">
          {filters.map((f) => (
            <button type="button" key={f.id} className={n.chip} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
              {filter === f.id && <Icon name="check" size={14} />}
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {!needle && filter === 'all' && (
        <section className={n.block}>
          <h2>الأكثر حركة الآن</h2>
          <ul className={n.movers}>
            {movers.map(({ x, pct }) => (
              <li key={x.ticker}>
                <Link to={href('stock', x.ticker)} go={() => go('stock', x.ticker)} className={`${n.mover} ${pct >= 0 ? n.moverUp : n.moverDown}`}>
                  <b>
                    <bdi>{x.ticker}</bdi>
                  </b>
                  <span>{sar(priceAt(x, t), 2)}</span>
                  <Delta pct={pct} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className={n.block}>
        <h2>{filter === 'watch' ? 'قائمة المتابعة' : 'الأسهم'}</h2>
        {rows.length === 0 ? (
          <Empty
            icon={filter === 'watch' && !needle ? 'star' : 'search'}
            title={filter === 'watch' && !needle ? 'قائمتك فارغة' : 'لا توجد نتائج'}
            hint={filter === 'watch' && !needle ? 'أضف سهماً بالنجمة لتتابعه هنا.' : 'جرّب اسماً أو رمزاً آخر.'}
            action={
              <button
                type="button"
                className={`${s.btn} ${n.cta}`}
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
          <ul className={n.list}>
            {rows.map((x) => (
              <StockRow
                key={x.ticker}
                x={x}
                t={t}
                go={go}
                href={href}
                extra={
                  <button type="button" className={n.star} aria-pressed={watch.includes(x.ticker)} aria-label={`متابعة ${x.name}`} onClick={() => toggle(x.ticker)}>
                    <Icon name="star" size={18} />
                  </button>
                }
              />
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

/* ───────── الرسم البياني ───────── */
function Chart({ data, mode, range, name }: { data: number[]; mode: 'line' | 'candles'; range: Range; name: string }) {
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
  const when =
    behind === 0
      ? 'الآن'
      : span === 0
        ? `قبل ${arCount(behind * (mode === 'line' ? 3 : 3 * size), 'دقيقة واحدة', 'دقيقتين', 'دقائق', 'دقيقة')}`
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
            افتتاح <span className={s.num}>{fmt(candles[at].o, 2)}</span> أعلى <span className={s.num}>{fmt(candles[at].h, 2)}</span> أدنى{' '}
            <span className={s.num}>{fmt(candles[at].l, 2)}</span>
          </span>
        )}
      </figcaption>
      <div
        className={n.chart}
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
            <line key={g} x1="0" x2="360" y1={g} y2={g} className={n.grid} />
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
        <span className={n.cross} style={{ left: `${(x(at) / 360) * 100}%` } as CSSProperties} />
        <span className={n.dot} style={{ left: `${(x(at) / 360) * 100}%`, top: `${(y(value) / 180) * 100}%` }} />
      </div>
    </figure>
  );
}

/* ───────── صفحة السهم ───────── */
function StockPage({ x, t, book, orders, watched, toggle, startOrder }: { x: Stock; t: number; book: Book; orders: Order[]; watched: boolean; toggle: () => void; startOrder: (side: Side) => void }) {
  const [mode, setMode] = useState<'line' | 'candles'>('line');
  const [range, setRange] = useState<Range>('day');
  const price = priceAt(x, t);
  const day = series(x, t, 'day');
  const pos = book.map.get(x.ticker);
  const pending = orders.filter((o) => o.ticker === x.ticker && o.status === 'open').length;
  const stats: [string, ReactNode][] = [
    ['الافتتاح', sar(day[0], 2)],
    ['إغلاق أمس', sar(x.prev, 2)],
    ['أعلى اليوم', sar(Math.max(...day), 2)],
    ['أدنى اليوم', sar(Math.min(...day), 2)],
    ['حجم التداول', <span className={s.num}>{fmt(x.shares * 3100 + t * 40 * x.seed)}</span>],
    ['القيمة السوقية', <span>
        <span className={s.num}>{fmt(x.shares * price)}</span> مليون ر.س
      </span>],
    ['مكرر الأرباح', <span className={s.num}>{fmt(x.pe, 1)}</span>],
    ['عائد التوزيعات', <span className={s.num}>{fmt(x.yieldPct, 1)}%</span>],
  ];

  return (
    <>
      <div className={n.quote}>
        <div>
          <p className={n.muted}>
            {x.name} · {x.sector}
          </p>
          <strong className={n.price}>{sar(price, 2)}</strong>
          <Delta value={price - x.prev} pct={((price - x.prev) / x.prev) * 100} big />
        </div>
        <button type="button" className={n.star} aria-pressed={watched} aria-label="متابعة السهم" onClick={toggle}>
          <Icon name="star" size={20} />
        </button>
      </div>
      <div className={n.toolbar}>
        <div className={n.seg} role="group" aria-label="المدة">
          {ranges.map((r) => (
            <button type="button" key={r.id} aria-pressed={range === r.id} onClick={() => setRange(r.id)}>
              {r.label}
            </button>
          ))}
        </div>
        <div className={n.seg} role="group" aria-label="نوع الرسم">
          <button type="button" aria-pressed={mode === 'line'} onClick={() => setMode('line')}>
            خط
          </button>
          <button type="button" aria-pressed={mode === 'candles'} onClick={() => setMode('candles')}>
            شموع
          </button>
        </div>
      </div>
      <Chart key={`${range}-${mode}`} data={series(x, t, range)} mode={mode} range={range} name={x.name} />

      <div className={n.tradeBar}>
        <button type="button" className={`${n.trade} ${n.buy}`} onClick={() => startOrder('buy')}>
          شراء
        </button>
        <button type="button" className={`${n.trade} ${n.sell}`} disabled={book.sellable(x.ticker) <= 0} onClick={() => startOrder('sell')}>
          بيع
        </button>
      </div>

      <section className={n.block}>
        <h2>مركزك</h2>
        {pos && pos.qty > 0 ? (
          <p className={n.position}>
            <span>
              <Shares q={pos.qty} /> بمتوسط {sar(pos.cost / pos.qty, 2)}
            </span>
            <Delta value={pos.qty * price - pos.cost} pct={((pos.qty * price - pos.cost) / pos.cost) * 100} />
          </p>
        ) : (
          <p className={n.muted}>لا تملك أسهماً في هذه الشركة.</p>
        )}
        {pending > 0 && (
          <p className={n.gold}>
            أوامر معلّقة على هذا السهم: <span className={s.num}>{pending}</span>
          </p>
        )}
      </section>

      <section className={n.block}>
        <h2>أرقام أساسية</h2>
        <dl className={n.stats}>
          {stats.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        <p className={n.note}>{x.sharia ? 'مصنّف متوافقاً مع الشريعة' : 'غير مصنّف متوافقاً مع الشريعة'} في بيانات هذا النموذج فقط، وليس تصنيفاً معتمداً.</p>
      </section>
    </>
  );
}

/* ───────── تذكرة الأمر ───────── */
function orderError(d: Draft, price: number, book: Book): string {
  if (d.side === 'sell') return d.qty > book.sellable(d.ticker) ? `المتاح للبيع ${shares(book.sellable(d.ticker))}` : '';
  const cost = d.qty * (d.kind === 'limit' ? (d.limit ?? 0) : price);
  return cost > book.available ? `التكلفة أكبر من النقد المتاح ${fmt(book.available, 2)} ر.س` : '';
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

  return (
    <form
      className={n.ticket}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        if (!qtyError && !limitError && !fundError) review(draft);
      }}
    >
      <p className={n.muted}>
        {x.name}، السعر الحالي {sar(price, 2)}
      </p>
      <div className={`${n.seg} ${n.sideSeg}`} role="group" aria-label="نوع العملية">
        {(['buy', 'sell'] as const).map((v) => (
          <button
            type="button"
            key={v}
            data-side={v}
            aria-pressed={side === v}
            onClick={() => {
              setSide(v);
              if (kind === 'limit') setLimit(near(v));
            }}
          >
            {sideLabel[v]}
          </button>
        ))}
      </div>
      <div className={n.seg} role="group" aria-label="نوع الأمر">
        {(['market', 'limit'] as const).map((v) => (
          <button
            type="button"
            key={v}
            aria-pressed={kind === v}
            onClick={() => {
              setKind(v);
              if (v === 'limit' && !limit) setLimit(near(side));
            }}
          >
            {kindLabel[v]}
          </button>
        ))}
      </div>

      <div className={n.field}>
        <label htmlFor="nama-qty">عدد الأسهم</label>
        <div className={n.stepper}>
          <button type="button" aria-label="إنقاص سهم" onClick={() => setQty(String(Math.max(1, Math.floor(q || 0) - 1)))}>
            <Icon name="minus" />
          </button>
          <input id="nama-qty" inputMode="numeric" dir="ltr" value={qty} aria-invalid={tried && !!qtyError} aria-describedby="nama-qty-err" onChange={(e) => setQty(e.target.value.replace(/[^\d]/g, ''))} />
          <button type="button" aria-label="زيادة سهم" onClick={() => setQty(String(Math.floor(q || 0) + 1))}>
            <Icon name="plus" />
          </button>
        </div>
        <span id="nama-qty-err" className={n.error} role="alert">
          {tried ? qtyError : ''}
        </span>
      </div>

      {kind === 'limit' && (
        <div className={n.field}>
          <label htmlFor="nama-limit">{side === 'buy' ? 'أعلى سعر تقبل الشراء به' : 'أدنى سعر تقبل البيع به'}</label>
          <input id="nama-limit" className={n.input} inputMode="decimal" dir="ltr" value={limit} aria-invalid={tried && !!limitError} aria-describedby="nama-limit-err" onChange={(e) => setLimit(e.target.value.replace(/[^\d.]/g, ''))} />
          <button type="button" className={n.chip} onClick={() => setLimit(near(side))}>
            قريب من السعر الحالي: <span className={s.num}>{near(side)}</span>
          </button>
          <span id="nama-limit-err" className={n.error} role="alert">
            {tried ? limitError : ''}
          </span>
          <p className={n.note}>يبقى الأمر معلّقاً حتى يصل السعر المحاكى إلى سعرك، ثم يُنفّذ تلقائياً.</p>
        </div>
      )}

      <dl className={n.summary}>
        <div>
          <dt>{side === 'buy' ? 'التكلفة التقديرية' : 'العائد التقديري'}</dt>
          <dd>{sar(estimate, 2)}</dd>
        </div>
        <div>
          <dt>{side === 'buy' ? 'النقد المتاح' : 'الأسهم المتاحة للبيع'}</dt>
          <dd>{side === 'buy' ? sar(book.available, 2) : <span className={s.num}>{fmt(book.sellable(x.ticker))}</span>}</dd>
        </div>
      </dl>
      <p className={n.error} role="alert">
        {tried ? fundError : ''}
      </p>
      <button type="submit" className={`${n.trade} ${side === 'buy' ? n.buy : n.sell}`}>
        مراجعة أمر {sideLabel[side]}
      </button>
    </form>
  );
}

function ReviewSheet({ draft, t, book, onClose, onConfirm }: { draft: Draft; t: number; book: Book; onClose: () => void; onConfirm: (price: number) => void }) {
  const [pending, run] = usePending();
  const x = findStock(draft.ticker)!;
  const price = priceAt(x, t);
  const error = orderError(draft, price, book);
  const unit = draft.kind === 'limit' ? draft.limit! : price;
  return (
    <Sheet title={`تأكيد ${sideLabel[draft.side]} ${x.name}`} onClose={() => !pending && onClose()}>
      <dl className={n.summary}>
        <div>
          <dt>نوع الأمر</dt>
          <dd>{kindLabel[draft.kind]}</dd>
        </div>
        <div>
          <dt>عدد الأسهم</dt>
          <dd className={s.num}>{fmt(draft.qty)}</dd>
        </div>
        <div>
          <dt>{draft.kind === 'limit' ? 'السعر المحدد' : 'السعر الآن'}</dt>
          <dd>{sar(unit, 2)}</dd>
        </div>
        <div>
          <dt>الإجمالي</dt>
          <dd>{sar(unit * draft.qty, 2)}</dd>
        </div>
      </dl>
      <p className={n.virtual}>أموال افتراضية، لا يُنفّذ أي تداول حقيقي</p>
      <p className={n.error} role="alert">
        {error}
      </p>
      <button type="button" className={`${n.trade} ${draft.side === 'buy' ? n.buy : n.sell} ${n.wide}`} disabled={pending || !!error} onClick={() => run(() => onConfirm(price))}>
        {pending ? 'جارٍ الإرسال…' : 'تأكيد الأمر'}
      </button>
    </Sheet>
  );
}

/* ───────── النشاط ───────── */
type ActFilter = 'all' | 'open' | 'filled' | 'div';
const actFilters: { id: ActFilter; label: string }[] = [
  { id: 'all', label: 'الكل' },
  { id: 'open', label: 'معلّقة' },
  { id: 'filled', label: 'منفّذة' },
  { id: 'div', label: 'توزيعات' },
];

function Activity({ orders, t, onCancel, go, href }: Nav & { orders: Order[]; t: number; onCancel: (id: string) => void }) {
  const [filter, setFilter] = useState<ActFilter>('all');
  const list = filter === 'div' ? [] : orders.filter((o) => filter === 'all' || o.status === filter);
  const divs = filter === 'all' || filter === 'div' ? dividends : [];
  const items = [...list.map((o) => ({ date: o.date, order: o, div: null })), ...divs.map((d) => ({ date: d.date, order: null, div: d }))].sort(
    (a, b) => Number(b.order?.status === 'open') - Number(a.order?.status === 'open') || b.date.localeCompare(a.date),
  );
  return (
    <>
      <div className={`${n.seg} ${n.actSeg}`} role="group" aria-label="تصفية النشاط">
        {actFilters.map((f) => (
          <button type="button" key={f.id} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
            {f.label}
          </button>
        ))}
      </div>
      {items.length === 0 ? (
        <Empty
          icon="receipt"
          title={filter === 'open' ? 'لا توجد أوامر معلّقة' : 'لا يوجد نشاط هنا'}
          hint="جرّب أمراً بسعر محدد وراقب تنفيذه."
          action={
            <Link to={href('market')} go={() => go('market')} className={`${s.btn} ${n.cta}`}>
              اختيار سهم
            </Link>
          }
        />
      ) : (
        <ul className={n.list}>
          {items.map(({ order: o, div }) => {
            if (div)
              return (
                <li key={div.id} className={n.act}>
                  <span className={`${n.actIcon} ${n.goldIcon}`}>
                    <Icon name="money" />
                  </span>
                  <span className={n.rowName}>
                    <b>توزيعات {findStock(div.ticker)?.name}</b>
                    <small>{gDate(div.date)}</small>
                  </span>
                  <span className={n.rowNums}>
                    <b className={n.up}>
                      <span className={s.num}>+{fmt(div.amount, 2)}</span> ر.س
                    </b>
                    <small>أُضيفت للنقد</small>
                  </span>
                </li>
              );
            if (!o) return null;
            const x = findStock(o.ticker)!;
            const price = priceAt(x, t);
            return (
              <li key={o.id} className={`${n.act} ${o.status === 'open' ? n.actOpen : ''}`}>
                <span className={`${n.actIcon} ${o.side === 'buy' ? n.up : n.down}`}>
                  <Icon name={o.status === 'open' ? 'clock' : o.status === 'cancelled' ? 'x' : 'check'} />
                </span>
                <span className={n.rowName}>
                  <b>
                    {sideLabel[o.side]} <span className={s.num}>{fmt(o.qty)}</span> من <bdi>{o.ticker}</bdi>
                  </b>
                  <small>
                    {kindLabel[o.kind]}، {gDate(o.date)}
                  </small>
                </span>
                <span className={n.rowNums}>
                  <b>{sar(o.price ?? o.limit ?? 0, 2)}</b>
                  <small className={o.status === 'open' ? n.gold : ''}>{o.status === 'open' ? 'معلّق' : o.status === 'filled' ? 'منفّذ' : 'ملغى'}</small>
                </span>
                {o.status === 'open' && (
                  <div className={n.waiting}>
                    <span>
                      السعر الآن {sar(price, 2)}، يبعد <span className={s.num}>{fmt(Math.abs(price - o.limit!), 2)}</span> ر.س
                    </span>
                    <button type="button" className={n.chip} onClick={() => onCancel(o.id)}>
                      إلغاء الأمر
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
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
      <section className={n.notice}>
        <Icon name="shield" size={26} />
        <div>
          <h2>هذه أموال افتراضية</h2>
          <p>الشركات والأسعار والتوزيعات خيالية، ولا يُنفّذ أي أمر في سوق حقيقي. لا يقدّم التطبيق توصية بشراء أو بيع أي شيء.</p>
        </div>
      </section>
      <section className={n.block}>
        <h2>اختبار فهم المخاطر</h2>
        {saved ? (
          <>
            <p className={n.score} role="status">
              أجبت صحيحاً عن <span className={s.num}>{score}</span> من <span className={s.num}>{quiz.length}</span>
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
              className={`${s.btn} ${n.cta}`}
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
            <button type="submit" className={`${s.btnPrimary} ${n.cta} ${n.wide}`} disabled={pending}>
              {pending ? 'جارٍ التصحيح…' : 'عرض النتيجة'}
            </button>
          </form>
        )}
      </section>
    </>
  );
}

/* ───────── الجذر ───────── */
const titles: Record<Page, string> = { portfolio: 'محفظتي', market: 'السوق', stock: 'السهم', order: 'أمر جديد', activity: 'النشاط', learn: 'تعلّم' };

export default function Nama() {
  const { page, param, go, href } = useRoute('nama', pages, pages[0]);
  const [t, setT] = useState(readTick);
  const tickRef = useRef(t);
  tickRef.current = t;
  const [orders, setOrders] = usePersisted<Order[]>('nama:orders', seedOrders);
  const [watch, setWatch] = usePersisted<string[]>('nama:watch', seedWatch);
  const [paused, setPaused] = useState(false);
  const [side, setSide] = useState<Side>('buy');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [cancelId, setCancelId] = useState<string | null>(null);
  const [toast, show] = useToast();

  const needsStock = page === 'stock' || page === 'order';
  const stock = needsStock ? findStock(param) : undefined;
  const title = needsStock ? (stock ? (page === 'order' ? `أمر على ${stock.ticker}` : stock.ticker) : 'سهم غير موجود') : titles[page];
  useTitle(`${title} — نماء`);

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
    show(`تم تنفيذ أمر ${sideLabel[hit.side]} ${hit.ticker} المحدد`);
  }, [t, orders, setOrders, show]);

  const book = positions(orders);
  const toggle = (ticker: string) => setWatch((w) => (w.includes(ticker) ? w.filter((v) => v !== ticker) : [...w, ticker]));
  const openCount = orders.filter((o) => o.status === 'open').length;

  const place = (d: Draft, price: number) => {
    const fills = d.kind === 'market' || (d.side === 'buy' ? price <= d.limit! : price >= d.limit!);
    const order: Order = { ...d, id: uid(), status: fills ? 'filled' : 'open', price: fills ? price : undefined, date: todayIso() };
    saveTick(tickRef.current);
    setOrders((all) => [order, ...all]);
    setDraft(null);
    show(fills ? `تم ${sideLabel[d.side]} ${shares(d.qty, 'سهمين')} من ${d.ticker}` : 'أُرسل الأمر وسيُنفّذ عند وصول السعر');
    go('activity');
  };

  const back = needsStock ? (
    page === 'order' && stock ? (
      <Back to={href('stock', stock.ticker)} go={() => go('stock', stock.ticker)} label="العودة إلى السهم" />
    ) : (
      <Back to={href('market')} go={() => go('market')} label="العودة إلى السوق" />
    )
  ) : undefined;

  let body: ReactNode;
  if (needsStock && !stock)
    body = (
      <Empty
        icon="search"
        title="لم نجد هذا السهم"
        hint="ربما تغيّر الرابط."
        action={
          <Link to={href('market')} go={() => go('market')} className={`${s.btnPrimary} ${n.cta}`}>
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
  else if (page === 'activity') body = <Activity orders={orders} t={t} onCancel={setCancelId} go={go} href={href} />;
  else if (page === 'learn') body = <Learn />;
  else body = <Portfolio book={book} t={t} go={go} href={href} />;

  const tab: Page = needsStock ? 'market' : page;

  return (
    <PhoneStage
      className={n.theme}
      scrollKey={`${page}/${param}`}
      aside={
        <div className={n.aside}>
          <Logo />
          <p className={n.brand}>نماء</p>
          <p className={n.pitch}>تدرّب على أوامر الأسهم بمئة ألف ريال افتراضي، دون أن يتحرك ريال حقيقي.</p>
          <ul>
            <li>اشترِ بسعر السوق وشاهد المحفظة تتغيّر.</li>
            <li>ضع أمراً بسعر محدد وانتظر وصول السعر إليه.</li>
            <li>اسحب على الرسم البياني لقراءة السعر عند أي نقطة.</li>
          </ul>
          <p className={n.virtual}>أموال افتراضية وشركات خيالية</p>
        </div>
      }
      tabs={
        <TabBar<Page>
          current={tab}
          href={(id) => href(id)}
          go={(id) => go(id)}
          items={[
            { id: 'portfolio', label: 'محفظتي', icon: 'pie' },
            { id: 'market', label: 'السوق', icon: 'chart' },
            { id: 'activity', label: 'النشاط', icon: 'receipt', count: openCount },
            { id: 'learn', label: 'تعلّم', icon: 'book' },
          ]}
        />
      }
      overlay={
        <>
          {draft && <ReviewSheet draft={draft} t={t} book={book} onClose={() => setDraft(null)} onConfirm={(price) => place(draft, price)} />}
          {cancelId && (
            <Sheet title="إلغاء الأمر المعلّق؟" onClose={() => setCancelId(null)}>
              <p className={n.muted}>لن يُنفّذ الأمر، ويعود المبلغ أو الأسهم المحجوزة إلى المتاح.</p>
              <div className={n.tradeBar}>
                <button
                  type="button"
                  className={`${n.trade} ${n.sell}`}
                  onClick={() => {
                    setOrders((all) => all.map((o) => (o.id === cancelId && o.status === 'open' ? { ...o, status: 'cancelled' } : o)));
                    setCancelId(null);
                    show('أُلغي الأمر');
                  }}
                >
                  نعم، ألغِ الأمر
                </button>
                <button type="button" className={`${s.btn} ${n.cta}`} onClick={() => setCancelId(null)}>
                  إبقاء الأمر
                </button>
              </div>
            </Sheet>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      <Top title={title} back={back} paused={paused} onPause={() => setPaused((p) => !p)} />
      <main className={n.page}>{body}</main>
    </PhoneStage>
  );
}
