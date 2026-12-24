import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import x from './shahn.module.css';
import { PhoneStage, Sheet, arCount, gDate, sar, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, fmt, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast } from '../ui';

const PAGES = ['stations', 'station', 'charge', 'trip', 'wallet'] as const;
type Page = (typeof PAGES)[number];

/* ───────── the driver's car (editable in the "my car" sheet) ───────── */
interface Car {
  kwh: number;
  range: number;
  dc: number;
  ac: number;
  plugs: Plug[];
}
const DEFAULT_CAR: Car = { kwh: 72, range: 430, dc: 135, ac: 11, plugs: ['CCS2', 'Type 2'] };
const MIN_BALANCE = 15;
const RESERVE = 12;

/* ───────── stations ───────── */
type Plug = 'CCS2' | 'CHAdeMO' | 'Type 2';
type Status = 'free' | 'busy' | 'down';

interface Connector {
  id: string;
  plug: Plug;
  kw: number;
  base: Status;
  /** when set, the connector alternates free/busy every `period` live ticks */
  period?: number;
}

interface Station {
  id: string;
  name: string;
  area: string;
  km: number;
  price: number;
  x: number;
  y: number;
  amenities: string[];
  connectors: Connector[];
}

const STATIONS: Station[] = [
  {
    id: 'st-nakheel', name: 'النرجس، طريق أنس بن مالك', area: 'حي النرجس', km: 1.8, price: 1.35, x: 68, y: 22,
    amenities: ['مقهى', 'مظلات', 'مصلى'],
    connectors: [
      { id: 'A1', plug: 'CCS2', kw: 180, base: 'free', period: 5 },
      { id: 'A2', plug: 'CCS2', kw: 180, base: 'busy', period: 7 },
      { id: 'A3', plug: 'Type 2', kw: 22, base: 'free' },
    ],
  },
  {
    id: 'st-waha', name: 'الياسمين، مواقف السوق', area: 'حي الياسمين', km: 3.4, price: 1.1, x: 34, y: 30,
    amenities: ['متجر صغير', 'دورات مياه'],
    connectors: [
      { id: 'B1', plug: 'CCS2', kw: 120, base: 'busy', period: 4 },
      { id: 'B2', plug: 'CHAdeMO', kw: 50, base: 'free' },
      { id: 'B3', plug: 'Type 2', kw: 11, base: 'free', period: 6 },
    ],
  },
  {
    id: 'st-burj', name: 'العليا، مجمع المكاتب، القبو الثاني بجوار المصعد', area: 'حي العليا', km: 6.2, price: 1.6, x: 55, y: 55,
    amenities: [],
    connectors: [
      { id: 'C1', plug: 'Type 2', kw: 22, base: 'busy' },
      { id: 'C2', plug: 'Type 2', kw: 22, base: 'busy', period: 9 },
      { id: 'C3', plug: 'CCS2', kw: 60, base: 'down' },
    ],
  },
  {
    id: 'st-rawda', name: 'الروضة، طريق خريص', area: 'حي الروضة', km: 7.9, price: 1.45, x: 83, y: 62,
    amenities: ['مقهى', 'غسيل سيارات', 'دورات مياه'],
    connectors: [
      { id: 'D1', plug: 'CCS2', kw: 240, base: 'free', period: 8 },
      { id: 'D2', plug: 'CCS2', kw: 240, base: 'free' },
      { id: 'D3', plug: 'CHAdeMO', kw: 50, base: 'busy', period: 5 },
    ],
  },
  {
    id: 'st-wadi', name: 'الملقا، محطة الوقود', area: 'حي الملقا', km: 9.1, price: 0.95, x: 17, y: 71,
    amenities: ['مصلى'],
    connectors: [
      { id: 'E1', plug: 'Type 2', kw: 11, base: 'free' },
      { id: 'E2', plug: 'CCS2', kw: 90, base: 'busy', period: 6 },
    ],
  },
];

const PLUGS: Plug[] = ['CCS2', 'CHAdeMO', 'Type 2'];
const STATUS_LABEL: Record<Status, string> = { free: 'متاح', busy: 'مشغول', down: 'معطل' };

function statusAt(c: Connector, live: number): Status {
  if (c.base === 'down' || !c.period || Math.floor(live / c.period) % 2 === 0) return c.base;
  return c.base === 'free' ? 'busy' : 'free';
}

/** connectors this car can plug into, narrowed by the plug filter */
const usable = (st: Station, plug: Plug | 'all', car: Car) =>
  st.connectors.filter((c) => car.plugs.includes(c.plug) && (plug === 'all' || c.plug === plug));
const freeCount = (st: Station, live: number, plug: Plug | 'all', car: Car) =>
  usable(st, plug, car).filter((c) => statusAt(c, live) === 'free').length;

/* ───────── account, session and history ───────── */
interface Session {
  id: string;
  stationId: string;
  connectorId: string;
  plug: Plug;
  maxKw: number;
  price: number;
  startPct: number;
  pct: number;
  target: number;
  kwh: number;
  minutes: number;
  paused: boolean;
}

interface Charge {
  id: string;
  stationId: string;
  date: string;
  kwh: number;
  total: number;
  /* station sessions only */
  plug?: Plug;
  connectorId?: string;
  price?: number;
  from?: number;
  to?: number;
  minutes?: number;
  /** set when the session finished on its own */
  ended?: 'target' | 'balance';
  /* entries typed by the driver (stationId is empty) */
  manual?: boolean;
  place?: string;
}

const placeOf = (c: Charge) => c.place ?? STATIONS.find((st) => st.id === c.stationId)?.name ?? '';

interface Topup {
  id: string;
  date: string;
  amount: number;
  method: string;
}

interface Account {
  balance: number;
  pct: number;
  session: Session | null;
  charges: Charge[];
  topups: Topup[];
  lastId: string;
  seq: number;
}

function seedAccount(): Account {
  const t = todayIso();
  return {
    balance: 70.06,
    pct: 27,
    session: null,
    lastId: '',
    seq: 48377,
    charges: [
      { id: 'SH-48213', stationId: 'st-nakheel', connectorId: 'A1', price: 1.35, date: addDays(t, -3), plug: 'CCS2', from: 18, to: 80, kwh: 44.6, minutes: 27, total: 60.21 },
      { id: 'SH-47951', stationId: 'st-waha', connectorId: 'B3', price: 1.1, date: addDays(t, -9), plug: 'Type 2', from: 52, to: 71, kwh: 13.7, minutes: 75, total: 15.07 },
      { id: 'SH-47406', stationId: 'st-rawda', connectorId: 'D1', price: 1.45, date: addDays(t, -16), plug: 'CCS2', from: 11, to: 90, kwh: 56.9, minutes: 34, total: 82.5 },
      { id: 'SH-47102', stationId: 'st-wadi', connectorId: 'E2', price: 0.95, date: addDays(t, -24), plug: 'CCS2', from: 31, to: 64, kwh: 23.8, minutes: 19, total: 22.61 },
      { id: 'SH-46588', stationId: 'st-nakheel', connectorId: 'A2', price: 1.35, date: addDays(t, -41), plug: 'CCS2', from: 7, to: 58, kwh: 36.7, minutes: 22, total: 49.55 },
    ],
    topups: [
      { id: 'tp-3', date: addDays(t, -4), amount: 50, method: 'محفظة الجوال' },
      { id: 'tp-2', date: addDays(t, -18), amount: 75, method: 'تحويل بنكي' },
      { id: 'tp-1', date: addDays(t, -44), amount: 175, method: 'بطاقة مصرفية' },
    ],
  };
}

/** instantaneous power: full until 55%, then tapers like a real charging curve */
function powerAt(maxKw: number, pct: number) {
  const taper = pct < 55 ? 1 : Math.max(0.18, 1 - (pct - 55) / 52);
  return maxKw * taper;
}

const costOf = (kwh: number, price: number) => Math.round(kwh * price * 100) / 100;

/** ends the active session: writes the receipt, debits the wallet, keeps the new battery level */
function settle(a: Account, ended?: Charge['ended']): Account {
  const se = a.session;
  if (!se) return a;
  const total = Math.min(a.balance, costOf(se.kwh, se.price));
  const charge: Charge = {
    id: se.id,
    stationId: se.stationId,
    date: todayIso(),
    plug: se.plug,
    connectorId: se.connectorId,
    price: se.price,
    ended,
    from: Math.round(se.startPct),
    to: Math.round(se.pct),
    kwh: Math.round(se.kwh * 10) / 10,
    minutes: se.minutes,
    total,
  };
  return { ...a, session: null, lastId: se.id, pct: se.pct, balance: Math.round((a.balance - total) * 100) / 100, charges: [charge, ...a.charges] };
}

/** one second of wall clock is one minute of charging */
function tick(a: Account, batteryKwh: number): Account {
  const se = a.session;
  if (!se || se.paused) return a;
  const step = powerAt(se.maxKw, se.pct) / 60;
  const byTarget = ((se.target - se.pct) / 100) * batteryKwh;
  const byBalance = a.balance / se.price - se.kwh;
  const added = Math.max(0, Math.min(step, byTarget, byBalance));
  // snap to the target so float drift never shows 79% for a finished 80% session
  const pct = added === byTarget ? se.target : se.pct + (added / batteryKwh) * 100;
  const next = { ...a, session: { ...se, pct, kwh: se.kwh + added, minutes: se.minutes + 1 } };
  return added < step ? settle(next, added === byTarget ? 'target' : 'balance') : next;
}

/* ───────── trip planner ───────── */
interface Route {
  id: string;
  city: string;
  km: number;
  stops: { at: number; name: string; kw: number; price: number }[];
}

const ROUTES: Route[] = [
  {
    id: 'dammam', city: 'الدمام', km: 410,
    stops: [
      { at: 140, name: 'طريق الدمام، كم 140', kw: 150, price: 1.4 },
      { at: 265, name: 'طريق الدمام، كم 265', kw: 180, price: 1.5 },
    ],
  },
  {
    id: 'buraydah', city: 'بريدة', km: 355,
    stops: [
      { at: 120, name: 'طريق القصيم، كم 120', kw: 120, price: 1.3 },
      { at: 240, name: 'طريق القصيم، كم 240', kw: 180, price: 1.25 },
    ],
  },
  {
    id: 'taif', city: 'الطائف', km: 790,
    stops: [
      { at: 160, name: 'طريق الطائف، كم 160', kw: 150, price: 1.4 },
      { at: 310, name: 'طريق الطائف، كم 310', kw: 180, price: 1.45 },
      { at: 450, name: 'طريق الطائف، كم 450', kw: 120, price: 1.35 },
      { at: 610, name: 'طريق الطائف، كم 610', kw: 180, price: 1.55 },
    ],
  },
];

interface Stop {
  name: string;
  at: number;
  arrive: number;
  leave: number;
  minutes: number;
  cost: number;
}

/** greedy: drive to the farthest reachable stop, charge only as much as the rest needs (max 85%) */
function planTrip(route: Route, start: number, car: Car) {
  const stops: Stop[] = [];
  const pctFor = (km: number) => (km / car.range) * 100;
  let pos = 0;
  let pct = start;
  while (pct - pctFor(route.km - pos) < RESERVE) {
    const next = [...route.stops].reverse().find((p) => p.at > pos && pct - pctFor(p.at - pos) >= RESERVE);
    if (!next) return { stops, arrival: null };
    const arrive = pct - pctFor(next.at - pos);
    const leave = Math.min(85, Math.max(arrive, pctFor(route.km - next.at) + RESERVE + 3));
    const kwh = ((leave - arrive) / 100) * car.kwh;
    const fast = car.plugs.some((p) => p !== 'Type 2');
    const power = Math.min(next.kw, fast ? car.dc : car.ac) * 0.75;
    stops.push({ name: next.name, at: next.at, arrive, leave, minutes: Math.ceil((kwh / power) * 60), cost: costOf(kwh, next.price) });
    pos = next.at;
    pct = leave;
  }
  return { stops, arrival: pct - pctFor(route.km - pos) };
}

const duration = (min: number) => {
  const h = Math.floor(min / 60);
  return h ? `${h} س ${min % 60} د` : `${min} د`;
};

/* ───────── signature: charge ruler (0-100, fills from the inline start) ───────── */
const TICKS = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
const TAPER_AT = 55;

function Ruler({ from = 0, to, target, label, slim }: { from?: number; to: number; target?: number; label: string; slim?: boolean }) {
  const clamp = (n: number) => Math.max(0, Math.min(100, n));
  return (
    <div className={`${x.ruler} ${slim ? x.rulerSlim : ''}`} role="img" aria-label={label}>
      <div className={x.rulerBar}>
        <span className={x.rulerFill} style={{ insetInlineStart: `${clamp(from)}%`, inlineSize: `${clamp(to - from)}%` }} />
        {TICKS.map((n) => <i key={n} className={x.tick} style={{ insetInlineStart: `${n}%` }} />)}
        <i className={x.taper} style={{ insetInlineStart: `${TAPER_AT}%` }} />
        {target !== undefined && <i className={x.notch} style={{ insetInlineStart: `${target}%` }} />}
      </div>
      {!slim && (
        <div className={x.scale} aria-hidden="true">
          <span style={{ insetInlineStart: 0 }}>0</span>
          <span className={x.scaleMid} style={{ insetInlineStart: `${TAPER_AT}%` }}>{TAPER_AT}</span>
          <span style={{ insetInlineEnd: 0 }}>100</span>
        </div>
      )}
    </div>
  );
}

/* ───────── empty state ───────── */
function Blank({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className={x.empty}>
      <strong>{title}</strong>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}

/* ───────── city map ───────── */
function CityMap({ stations, live, plug, car, href, go }: { car: Car; stations: Station[]; live: number; plug: Plug | 'all'; href: (id: string) => string; go: (id: string) => void }) {
  return (
    <div className={x.map}>
      <svg viewBox="0 0 360 230" preserveAspectRatio="none" role="img" aria-label="خريطة مبسطة لمواقع المحطات حولك">
        <path className={x.park} d="M14 14h82v48H14zM262 166h84v50h-84zM150 96h46v34h-46z" />
        <path className={x.roadMinor} d="M0 90h360M0 190h250M110 0v230M295 0v230M40 90v140" />
        <path className={x.road} d="M0 140C90 140 130 70 220 70S330 50 360 44M210 0C210 80 240 150 230 230" />
        <circle className={x.me} cx="176" cy="160" r="6" />
      </svg>
      {stations.map((st) => {
        const free = freeCount(st, live, plug, car);
        return (
          <span key={st.id} className={x.pinSlot} style={{ insetInlineStart: `${st.x}%`, insetBlockStart: `${st.y}%` }}>
            <Link to={href(st.id)} go={() => go(st.id)} className={`${x.pin} ${free ? '' : x.pinFull}`}>
              <Icon name="zap" size={12} />
              <b className={x.num} aria-hidden="true">{free}</b>
              <span className={x.srOnly}>
                متاح {free} في {st.name}
              </span>
            </Link>
          </span>
        );
      })}
    </div>
  );
}

function Receipt({ charge }: { charge: Charge }) {
  const vat = Math.round(((charge.total * 15) / 115) * 100) / 100;
  return (
    <div className={x.receiptDoc}>
    {charge.from !== undefined && charge.to !== undefined && <Ruler from={charge.from} to={charge.to} label={`شحنت البطارية من ${charge.from} إلى ${charge.to} بالمئة`} />}
    <dl className={x.receipt}>
      <div><dt>المرجع</dt><dd><bdi>{charge.id}</bdi></dd></div>
      <div><dt>المكان</dt><dd>{placeOf(charge)}</dd></div>
      <div><dt>التاريخ</dt><dd>{gDate(charge.date, { day: 'numeric', month: 'long', year: 'numeric' })}</dd></div>
      {charge.plug && <div><dt>المنفذ</dt><dd><bdi>{charge.connectorId} {charge.plug}</bdi></dd></div>}
      {charge.from !== undefined && <div><dt>البطارية</dt><dd><bdi className={x.num}>{charge.from}%</bdi> إلى <bdi className={x.num}>{charge.to}%</bdi></dd></div>}
      <div><dt>الطاقة</dt><dd><span className={x.num}>{fmt(charge.kwh, 1)}</span> ك.و.س</dd></div>
      {charge.minutes !== undefined && <div><dt>المدة</dt><dd>{duration(charge.minutes)}</dd></div>}
      {charge.price !== undefined && <div><dt>سعر ك.و.س</dt><dd>{sar(charge.price, 2)}</dd></div>}
      <div><dt>المبلغ قبل الضريبة</dt><dd>{sar(charge.total - vat, 2)}</dd></div>
      <div><dt>ضريبة القيمة المضافة 15%</dt><dd>{sar(vat, 2)}</dd></div>
      <div className={x.receiptTotal}><dt>الإجمالي شامل الضريبة</dt><dd>{sar(charge.total, 2)}</dd></div>
    </dl>
    </div>
  );
}

const receiptText = (c: Charge) =>
  [
    `إيصال شحن ${c.id}`,
    placeOf(c),
    gDate(c.date, { day: 'numeric', month: 'long', year: 'numeric' }),
    `${fmt(c.kwh, 1)} ك.و.س`,
    `الإجمالي شامل الضريبة ${sar(c.total, 2)}`,
  ].join('\n');

/** accepts Arabic-Indic and Persian digits and the Arabic decimal mark */
const toNumber = (v: string) => {
  const latin = v
    .trim()
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0))
    .replace(/[٫,]/g, '.');
  return latin ? Number(latin) : NaN;
};

function downloadLog(charges: Charge[]) {
  const cell = (v: string | number) => {
    const text = String(v);
    // a leading =, +, - or @ would run as a formula in a spreadsheet
    return `"${(/^[=+\-@]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
  };
  const rows = [['التاريخ', 'المكان', 'ك.و.س', 'الإجمالي ر.س', 'المرجع'], ...charges.map((c) => [c.date, placeOf(c), c.kwh.toFixed(1), c.total.toFixed(2), c.id])];
  const url = URL.createObjectURL(new Blob(['\ufeff' + rows.map((row) => row.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'shahn-log.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function EntryForm({ onDone }: { onDone: (entry: { date: string; place: string; kwh: number; total: number }) => void }) {
  const [date, setDate] = useState(todayIso);
  const [place, setPlace] = useState('');
  const [kwh, setKwh] = useState('');
  const [total, setTotal] = useState('');
  const [error, setError] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const k = toNumber(kwh);
    const sum = toNumber(total);
    if (!date || date > todayIso()) return setError('اختر تاريخاً لا يتجاوز اليوم.');
    if (!place.trim()) return setError('اكتب مكان الشحن.');
    if (!(k > 0 && k <= 300)) return setError('أدخل الطاقة بين 0.1 و 300 ك.و.س.');
    if (!(sum >= 0 && sum <= 2000)) return setError('أدخل الإجمالي بين 0 و 2000 ر.س.');
    onDone({ date, place: place.trim(), kwh: Math.round(k * 10) / 10, total: Math.round(sum * 100) / 100 });
  };
  return (
    <form className={x.stack} onSubmit={submit} noValidate>
      <label className={x.field}><span>التاريخ</span><input className={x.input} type="date" max={todayIso()} value={date} onChange={(e) => setDate(e.target.value)} /></label>
      <label className={x.field}><span>المكان</span><input className={x.input} value={place} onChange={(e) => setPlace(e.target.value)} /></label>
      <label className={x.field}><span>الطاقة (ك.و.س)</span><input className={x.input} inputMode="decimal" dir="ltr" value={kwh} onChange={(e) => setKwh(e.target.value)} /></label>
      <label className={x.field}><span>الإجمالي (ر.س)</span><input className={x.input} inputMode="decimal" dir="ltr" value={total} onChange={(e) => setTotal(e.target.value)} /></label>
      {error && <p className={x.error} role="alert">{error}</p>}
      <button type="submit" className={x.btnPrimary}>أضف الجلسة</button>
    </form>
  );
}

const CAR_FIELDS = [
  { key: 'pct', label: 'البطارية الآن (%)', min: 0, max: 100 },
  { key: 'kwh', label: 'سعة البطارية (ك.و.س)', min: 10, max: 250 },
  { key: 'range', label: 'المدى الكامل (كم)', min: 60, max: 1000 },
  { key: 'dc', label: 'أقصى قدرة DC (كيلوواط)', min: 20, max: 400 },
  { key: 'ac', label: 'أقصى قدرة AC (كيلوواط)', min: 3, max: 22 },
] as const;

function CarForm({ car, pct, locked, onDone }: { car: Car; pct: number; locked: boolean; onDone: (car: Car, pct: number) => void }) {
  const [values, setValues] = useState({ pct: String(Math.round(pct)), kwh: String(car.kwh), range: String(car.range), dc: String(car.dc), ac: String(car.ac) });
  const [plugs, setPlugs] = useState<Plug[]>(car.plugs);
  const [error, setError] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const bad = CAR_FIELDS.find((f) => !(toNumber(values[f.key]) >= f.min && toNumber(values[f.key]) <= f.max));
    if (bad) return setError(`${bad.label}: أدخل رقماً بين ${bad.min} و ${bad.max}.`);
    if (!plugs.length) return setError('اختر نوع منفذ واحداً على الأقل.');
    // keep the exact level when the field was not touched
    const nextPct = values.pct === String(Math.round(pct)) ? pct : toNumber(values.pct);
    onDone({ kwh: toNumber(values.kwh), range: toNumber(values.range), dc: toNumber(values.dc), ac: toNumber(values.ac), plugs }, nextPct);
  };
  return (
    <form className={x.stack} onSubmit={submit} noValidate>
      {CAR_FIELDS.map((f) => (
        <label key={f.key} className={x.field}>
          <span>{f.label}</span>
          <input className={x.input} inputMode="decimal" dir="ltr" disabled={locked && f.key === 'pct'} value={values[f.key]} onChange={(e) => { setValues((v) => ({ ...v, [f.key]: e.target.value })); setError(''); }} />
        </label>
      ))}
      <div className={x.chips} role="group" aria-label="أنواع المنافذ في سيارتك">
        {PLUGS.map((p) => (
          <button key={p} type="button" className={x.chip} aria-pressed={plugs.includes(p)} onClick={() => { setPlugs((list) => (list.includes(p) ? list.filter((i) => i !== p) : [...list, p])); setError(''); }}>
            <bdi>{p}</bdi>
          </button>
        ))}
      </div>
      {error && <p className={x.error} role="alert">{error}</p>}
      <button type="submit" className={x.btnPrimary}>احفظ</button>
    </form>
  );
}

const PAY_METHODS = ['بطاقة مصرفية', 'محفظة الجوال', 'تحويل بنكي'];
const QUICK = [50, 100, 200];

function TopupForm({ onDone }: { onDone: (amount: number, method: string) => void }) {
  const [amount, setAmount] = useState('100');
  const [method, setMethod] = useState(PAY_METHODS[0]);
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const n = toNumber(amount);
    if (!Number.isFinite(n) || n < 20 || n > 1000) {
      setError('أدخل مبلغاً بين 20.00 و 1,000.00 ر.س.');
      return;
    }
    run(() => onDone(Math.round(n * 100) / 100, method));
  };
  return (
    <form className={x.stack} onSubmit={submit} noValidate>
      <div className={x.chips} role="group" aria-label="مبالغ سريعة">
        {QUICK.map((q) => (
          <button key={q} type="button" className={x.chip} aria-pressed={amount === String(q)} onClick={() => { setAmount(String(q)); setError(''); }}>
            {sar(q, 2)}
          </button>
        ))}
      </div>
      <label className={x.field}>
        <span>المبلغ بالريال</span>
        <input className={x.input} inputMode="decimal" dir="ltr" value={amount} aria-invalid={!!error} onChange={(e) => { setAmount(e.target.value); setError(''); }} />
      </label>
      {error && <p className={x.error} role="alert">{error}</p>}
      <label className={x.field}>
        <span>طريقة الدفع</span>
        <select className={x.input} value={method} onChange={(e) => setMethod(e.target.value)}>
          {PAY_METHODS.map((m) => <option key={m}>{m}</option>)}
        </select>
      </label>
      <button type="submit" className={x.btnPrimary} disabled={pending}>
        {pending ? 'جار الشحن' : 'اشحن المحفظة'}
      </button>
    </form>
  );
}

const NAV: { id: Page; label: string; icon: IconName }[] = [
  { id: 'stations', label: 'المحطات', icon: 'pin' },
  { id: 'charge', label: 'الشحن', icon: 'zap' },
  { id: 'trip', label: 'الرحلة', icon: 'compass' },
  { id: 'wallet', label: 'المحفظة', icon: 'wallet' },
];

interface SavedTrip {
  id: string;
  routeId: string;
  start: number;
}

export default function Shahn() {
  const { page, param, go, href } = useRoute('shahn', PAGES, 'stations');
  const [account, setAccount] = usePersisted<Account>('shahn:account2', seedAccount);
  const [car, setCar] = usePersisted<Car>('shahn:car', DEFAULT_CAR);
  const [trips, setTrips] = usePersisted<SavedTrip[]>('shahn:trips', []);
  const [toast, showToast] = useToast();
  const [live, setLive] = useState(0);
  const [liveOn, setLiveOn] = useState(true);
  const [plug, setPlug] = useState<Plug | 'all'>('all');
  const [freeOnly, setFreeOnly] = useState(false);
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState('');
  const [target, setTarget] = useState(80);
  const [routeId, setRouteId] = useState(ROUTES[0].id);
  const [startPct, setStartPct] = useState(60);
  const [historyQuery, setHistoryQuery] = useState('');
  const [removedTrip, setRemovedTrip] = useState<SavedTrip | null>(null);
  const [sheet, setSheet] = useState<'' | 'topup' | 'entry' | 'car'>('');
  const tripTop = useRef<HTMLDivElement>(null);
  const seenLast = useRef(account.lastId);
  const [confirmStop, setConfirmStop] = useState(false);
  const [starting, runStart] = usePending();

  // drops the seeded log; the balance keeps only what the visitor added and spent
  useStartBlank(() => {
    const seeded = seedAccount();
    const seededIds = new Set([...seeded.charges.map((c) => c.id), ...seeded.topups.map((t) => t.id)]);
    setAccount((a) => {
      const charges = a.charges.filter((c) => !seededIds.has(c.id));
      const topups = a.topups.filter((t) => !seededIds.has(t.id));
      const net = topups.reduce((sum, t) => sum + t.amount, 0) - charges.reduce((sum, c) => sum + (c.manual ? 0 : c.total), 0);
      return { ...a, balance: Math.max(0, Math.round(net * 100) / 100), session: null, lastId: '', charges, topups };
    });
    setHistoryQuery('');
    setSheet('');
  });

  const session = account.session;
  const running = !!session && !session.paused;

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setAccount((a) => tick(a, car.kwh)), 1000);
    return () => clearInterval(t);
  }, [running, car.kwh, setAccount]);

  useEffect(() => {
    if (!liveOn) return;
    const t = setInterval(() => setLive((n) => n + 1), 2500);
    return () => clearInterval(t);
  }, [liveOn]);

  // a session that finished on its own leaves no dialog behind
  useEffect(() => {
    if (!session) setConfirmStop(false);
  }, [session]);

  // say why a session finished on its own
  useEffect(() => {
    if (account.lastId === seenLast.current) return;
    seenLast.current = account.lastId;
    const done = account.charges.find((c) => c.id === account.lastId);
    if (done?.ended) showToast(done.ended === 'target' ? `انتهت الجلسة عند ${done.to}%، الإيصال في صفحة الشحن` : `نفد الرصيد وتوقف الشحن عند ${done.to}%، الإيصال في صفحة الشحن`);
  }, [account.lastId, account.charges, showToast]);

  useEffect(() => {
    if (!removedTrip) return;
    const t = setTimeout(() => setRemovedTrip(null), 6000);
    return () => clearTimeout(t);
  }, [removedTrip]);

  const copy = (text: string) => {
    const failed = () => showToast('تعذر النسخ، حدد النص وانسخه يدوياً', 'err');
    if (!navigator.clipboard) return failed();
    navigator.clipboard.writeText(text).then(() => showToast('تم النسخ'), failed);
  };

  const station = STATIONS.find((st) => st.id === param);
  const sessionStation = STATIONS.find((st) => st.id === session?.stationId);
  const receipt = account.charges.find((c) => c.id === param);
  const titles: Record<Page, string> = { stations: 'المحطات', station: station?.name ?? 'محطة غير موجودة', charge: 'جلسة الشحن', trip: 'الرحلة', wallet: param ? 'إيصال' : 'المحفظة' };
  useTitle(`${titles[page]} | شحن`);

  const openStation = (id: string) => {
    setPicked('');
    go('station', id);
  };
  const stationHref = (id: string) => href('station', id);

  const start = (st: Station, c: Connector) => {
    if (account.session) return;
    runStart(() => {
      setAccount((a) => ({
        ...a,
        seq: a.seq + 1,
        session: {
          id: `SH-${a.seq}`,
          stationId: st.id,
          connectorId: c.id,
          plug: c.plug,
          maxKw: Math.min(c.kw, c.plug === 'Type 2' ? car.ac : car.dc),
          price: st.price,
          startPct: a.pct,
          pct: a.pct,
          target,
          kwh: 0,
          minutes: 0,
          paused: false,
        },
      }));
      go('charge');
    }, 900);
  };

  const stop = () => {
    if (!session) return;
    const id = session.id;
    setAccount(settle);
    setConfirmStop(false);
    go('wallet', id);
    showToast(`انتهت الجلسة، خصم ${sar(Math.min(account.balance, costOf(session.kwh, session.price)), 2)}`);
  };

  const topup = (amount: number, method: string) => {
    setAccount((a) => ({
      ...a,
      balance: Math.round((a.balance + amount) * 100) / 100,
      topups: [{ id: uid(), date: todayIso(), amount, method }, ...a.topups],
    }));
    setSheet('');
    showToast(`أضيف ${sar(amount, 2)} إلى محفظتك`);
  };

  /* ───── stations ───── */
  const q = query.trim();
  const visible = STATIONS.filter(
    (st) =>
      (plug === 'all' || st.connectors.some((c) => c.plug === plug)) &&
      (!freeOnly || freeCount(st, live, plug, car) > 0) &&
      (!q || st.name.includes(q) || st.area.includes(q)),
  );
  const clearFilters = () => {
    setQuery('');
    setPlug('all');
    setFreeOnly(false);
  };

  const battery = session?.pct ?? account.pct;
  const stationsView = (
    <div className={`${x.page} ${x.wide}`}>
      <header className={x.head}>
        <h1>المحطات</h1>
        <p>بطاريتك <bdi className={x.num}>{Math.floor(battery)}%</bdi>، تكفي نحو <span className={x.num}>{Math.round((battery / 100) * car.range)}</span> كم</p>
        <button type="button" className={x.textLink} onClick={() => setSheet('car')}>سيارتي</button>
      </header>
      {session && sessionStation && (
        <Link to={href('charge')} go={() => go('charge')} className={x.banner}>
          <strong>{session.paused ? 'الشحن متوقف مؤقتاً' : 'سيارتك تشحن الآن'}</strong>
          <span>{sessionStation.name}، <bdi>{Math.floor(session.pct)}%</bdi></span>
          <Icon name="chevL" size={16} />
        </Link>
      )}
      <div className={x.toolbar}>
        <input className={x.input} type="search" aria-label="ابحث باسم المحطة أو الحي" placeholder="اسم المحطة أو الحي" value={query} onChange={(e) => setQuery(e.target.value)} />
        <select className={x.input} aria-label="نوع المنفذ" value={plug} onChange={(e) => setPlug(e.target.value as Plug | 'all')}>
          <option value="all">كل المنافذ</option>
          {PLUGS.map((p) => <option key={p}>{p}</option>)}
        </select>
        <label className={x.check}>
          <input type="checkbox" checked={freeOnly} onChange={(e) => setFreeOnly(e.target.checked)} />
          المتاحة فقط
        </label>
      </div>
      <div className={x.split}>
        <div className={x.stationPane}>
          <table className={`${x.table} ${x.sticky}`}>
            <thead>
              <tr>
                <th scope="col">المحطة</th>
                <th scope="col" className={x.end}>كم</th>
                <th scope="col" className={x.end}>ر.س/ك.و.س</th>
                <th scope="col" className={x.end}>متاح</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((st) => (
                <tr key={st.id}>
                  <td>
                    <Link to={stationHref(st.id)} go={() => openStation(st.id)} className={x.nameLink}>{st.name}</Link>
                    <span className={x.bays}>
                      {st.connectors.map((c) => {
                        const state = statusAt(c, live);
                        return (
                          <span key={c.id} className={x[state]} title={c.plug}>
                            <bdi className={x.mono}>{c.id}</bdi> {STATUS_LABEL[state]}
                          </span>
                        );
                      })}
                    </span>
                  </td>
                  <td className={x.end}>{st.km}</td>
                  <td className={x.end}>{st.price.toFixed(2)}</td>
                  <td className={x.end}><bdi>{freeCount(st, live, plug, car)}/{usable(st, plug, car).length}</bdi></td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={4}>
                  <div className={x.tableFoot}>
                    <span>{visible.length} من {STATIONS.length} محطات. {liveOn ? 'التوفر يتحدث كل 2.5 ثانية' : 'التحديث متوقف'}</span>
                    <button type="button" className={x.ghost} onClick={() => setLiveOn((v) => !v)}>
                      <Icon name={liveOn ? 'pause' : 'play'} size={14} />
                      {liveOn ? 'أوقف' : 'استأنف'}
                    </button>
                  </div>
                </td>
              </tr>
            </tfoot>
          </table>
          {visible.length === 0 && <Blank title="لا توجد محطة مطابقة" hint="غيّر كلمة البحث أو نوع المنفذ." action={<button type="button" className={x.btn} onClick={clearFilters}>امسح التصفية</button>} />}
        </div>
        <CityMap stations={visible} live={live} plug={plug} car={car} href={stationHref} go={openStation} />
      </div>
    </div>
  );

  /* ───── station ───── */
  const chosen = station?.connectors.find((c) => c.id === picked && car.plugs.includes(c.plug) && statusAt(c, live) === 'free');
  const lowBalance = account.balance < MIN_BALANCE;
  const full = account.pct >= target - 0.5;
  const estimateKwh = (Math.max(0, target - account.pct) / 100) * car.kwh;

  const stationView = !station ? (
    <div className={x.page}>
      <h1>محطة غير موجودة</h1>
      <Blank title="لم نعثر على هذه المحطة" action={<Link className={x.btnPrimary} to={href('stations')} go={() => go('stations')}>العودة للمحطات</Link>} />
    </div>
  ) : (
    <div className={x.page}>
      <Link to={href('stations')} go={() => go('stations')} className={x.back}>
        <Icon name="arrowR" size={18} /> المحطات
      </Link>
      <header className={x.head}>
        <h1>{station.name}</h1>
        <p>على بعد <span className={x.num}>{station.km}</span> كم، {sar(station.price, 2)} لكل ك.و.س شامل الضريبة</p>
        {station.amenities.length > 0 && <p>{station.amenities.join('، ')}</p>}
      </header>
      <h2>اختر المنفذ</h2>
      <ul className={x.plugs}>
        {station.connectors.map((c) => {
          const mine = session?.stationId === station.id && session.connectorId === c.id;
          const state = statusAt(c, live);
          const fits = car.plugs.includes(c.plug);
          return (
            <li key={c.id}>
              <button type="button" className={x.plugRow} aria-pressed={chosen?.id === c.id} disabled={!fits || state !== 'free' || !!session} onClick={() => setPicked(c.id)}>
                <span className={x.radio} aria-hidden="true" />
                <bdi className={x.mono}>{c.id}</bdi>
                <span className={x.plugInfo}>
                  <strong><bdi>{c.plug}</bdi></strong>
                  <small>حتى <span className={x.num}>{c.kw}</span> كيلوواط{fits ? '' : '، لا يناسب سيارتك'}</small>
                </span>
                <span className={mine ? x.busy : x[state]}>{mine ? 'سيارتك' : STATUS_LABEL[state]}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {session ? (
        <div className={x.startBox}>
          <p>لديك جلسة شحن قائمة. أنهها قبل بدء جلسة أخرى.</p>
          <Link className={x.btnPrimary} to={href('charge')} go={() => go('charge')}>عرض الجلسة</Link>
        </div>
      ) : (
        <div className={x.startBox}>
          <div className={x.chips} role="group" aria-label="نسبة الشحن المستهدفة">
            {[60, 80, 100].map((t) => (
              <button key={t} type="button" className={x.chip} aria-pressed={target === t} onClick={() => setTarget(t)}>
                حتى <bdi className={x.num}>{t}%</bdi>
              </button>
            ))}
          </div>
          <p className={x.muted}>التكلفة التقديرية {sar(estimateKwh * station.price, 2)} لنحو <span className={x.num}>{fmt(estimateKwh, 1)}</span> ك.و.س. رصيدك {sar(account.balance, 2)}.</p>
          {lowBalance && <p className={x.error} role="alert">الحد الأدنى للبدء {sar(MIN_BALANCE, 2)}. اشحن المحفظة أولاً.</p>}
          {full && <p className={x.error} role="alert">بطاريتك عند {Math.floor(account.pct)}%. اختر هدفاً أعلى أو حدّث النسبة من «سيارتي» في صفحة المحطات.</p>}
          {lowBalance ? (
            <button type="button" className={x.btnPrimary} onClick={() => setSheet('topup')}>اشحن المحفظة</button>
          ) : (
            <button type="button" className={x.btnPrimary} disabled={!chosen || full || starting} onClick={() => chosen && start(station, chosen)}>
              {starting ? 'جار الاتصال بالشاحن' : chosen ? `ابدأ من ${chosen.id}` : 'اختر منفذاً متاحاً'}
            </button>
          )}
        </div>
      )}
    </div>
  );

  /* ───── charge ───── */
  const kw = session && !session.paused ? powerAt(session.maxKw, session.pct) : 0;
  const last = account.charges.find((c) => c.id === account.lastId);

  const chargeView = session ? (
    <div className={x.page}>
      <header className={x.head}>
        <h1>{session.paused ? 'الشحن متوقف مؤقتاً' : 'جار الشحن'}</h1>
        <p>{sessionStation?.name}، المنفذ <bdi>{session.connectorId}</bdi> (<bdi>{session.plug}</bdi>)</p>
      </header>
      <div className={x.gauge}>
        <p><strong className={x.num}>{Math.floor(session.pct)}%</strong> <span>الهدف <bdi>{session.target}%</bdi></span></p>
        <Ruler to={session.pct} target={session.target} label={`البطارية ${Math.floor(session.pct)} بالمئة، الهدف ${session.target} بالمئة`} />
      </div>
      <dl className={x.meters}>
        <div><dt>القدرة</dt><dd><span className={x.num}>{Math.round(kw)}</span> <small>كيلوواط</small></dd></div>
        <div className={x.cost}><dt>التكلفة حتى الآن</dt><dd>{sar(costOf(session.kwh, session.price), 2)}</dd></div>
        <div><dt>الطاقة المضافة</dt><dd><span className={x.num}>{fmt(session.kwh, 1)}</span> <small>ك.و.س</small></dd></div>
        <div><dt>مدة الشحن</dt><dd>{duration(session.minutes)}</dd></div>
      </dl>
      <p className={x.muted}>الثانية = دقيقة. تنخفض القدرة بعد <bdi>55%</bdi>.</p>
      <div className={x.controls}>
        <button type="button" className={x.btn} aria-pressed={session.paused} onClick={() => setAccount((a) => (a.session ? { ...a, session: { ...a.session, paused: !a.session.paused } } : a))}>
          <Icon name={session.paused ? 'play' : 'pause'} size={18} />
          {session.paused ? 'استأنف' : 'أوقف'}
        </button>
        <button type="button" className={x.btnDanger} onClick={() => setConfirmStop(true)}>
          <Icon name="stop" size={18} />
          أنه الجلسة
        </button>
      </div>
    </div>
  ) : (
    <div className={x.page}>
      <header className={x.head}>
        <h1>جلسة الشحن</h1>
        <p>لا توجد جلسة قائمة الآن.</p>
      </header>
      <div className={x.gauge}>
        <p><strong className={x.num}>{Math.floor(account.pct)}%</strong> <span>مستوى بطاريتك</span></p>
        <Ruler to={account.pct} label={`البطارية ${Math.floor(account.pct)} بالمئة`} />
      </div>
      {last && (
        <Link to={href('wallet', last.id)} go={() => go('wallet', last.id)} className={x.banner}>
          <strong>{last.ended === 'target' ? `اكتملت عند ${last.to}%` : last.ended === 'balance' ? `نفد الرصيد عند ${last.to}%` : `آخر جلسة انتهت عند ${last.to}%`}</strong>
          <span>{fmt(last.kwh, 1)} ك.و.س مقابل {sar(last.total, 2)}</span>
          <Icon name="chevL" />
        </Link>
      )}
      <Link className={x.btnPrimary} to={href('stations')} go={() => go('stations')}>اختر محطة</Link>
    </div>
  );

  /* ───── trip ───── */
  const route = ROUTES.find((r) => r.id === routeId) ?? ROUTES[0];
  const plan = planTrip(route, startPct, car);
  const planCost = plan.stops.reduce((a, p) => a + p.cost, 0);
  const planMinutes = Math.round((route.km / 105) * 60) + plan.stops.reduce((a, p) => a + p.minutes, 0);
  const alreadySaved = trips.some((t) => t.routeId === route.id && t.start === startPct);

  const tripView = (
    <div className={`${x.page} ${x.wide}`} ref={tripTop}>
      <header className={x.head}>
        <h1>الرحلة</h1>
        <p>من الرياض، احتياط <bdi>{RESERVE}%</bdi> على الأقل</p>
      </header>
      <div className={x.tripForm}>
        <label className={x.field}>
          <span>الوجهة</span>
          <select className={x.input} value={routeId} onChange={(e) => setRouteId(e.target.value)}>
            {ROUTES.map((r) => <option key={r.id} value={r.id}>{r.city} ({r.km} كم)</option>)}
          </select>
        </label>
        <label className={x.field}>
          <span>البطارية عند الانطلاق: <bdi className={x.num}>{startPct}%</bdi></span>
          <input className={x.range} type="range" min={15} max={100} step={5} value={startPct} onChange={(e) => setStartPct(Number(e.target.value))} />
        </label>
        <button type="button" className={x.btn} onClick={() => setStartPct(Math.max(15, Math.round(account.pct)))}>
          استخدم بطاريتي الحالية
        </button>
      </div>
      {plan.arrival === null ? (
        <Blank title="لا يمكن إتمام الرحلة بهذا المستوى" hint="أقرب محطة أبعد من مدى بطاريتك. ارفع نسبة الانطلاق، أو راجع المدى في «سيارتي»." action={startPct < 90 ? <button type="button" className={x.btnPrimary} onClick={() => setStartPct(90)}>جرّب الانطلاق بنسبة 90%</button> : undefined} />
      ) : (
        <>
          <p className={x.summary}>
            {plan.stops.length === 0 ? 'تصل دون توقف' : arCount(plan.stops.length, 'توقف واحد للشحن', 'توقفان للشحن', 'توقفات للشحن', 'توقفاً للشحن')}
          </p>
          <div className={x.tableWrap}>
            <table className={`${x.table} ${x.tripTable}`}>
              <thead>
                <tr>
                  <th scope="col">المكان</th>
                  <th scope="col" className={x.end}>كم</th>
                  <th scope="col" className={x.end}>تصل</th>
                  <th scope="col" className={x.end}>تغادر</th>
                  <th scope="col" className={x.end}>دقيقة</th>
                  <th scope="col" className={x.end}>ر.س</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>الرياض</td>
                  <td className={x.end}>0</td>
                  <td />
                  <td className={x.end}><bdi>{startPct}%</bdi></td>
                  <td />
                  <td />
                </tr>
                {plan.stops.map((p) => (
                  <tr key={p.name}>
                    <td>
                      {p.name}
                      <Ruler slim from={p.arrive} to={p.leave} label={`الشحن من ${Math.round(p.arrive)} إلى ${Math.round(p.leave)} بالمئة`} />
                    </td>
                    <td className={x.end}>{p.at}</td>
                    <td className={x.end}><bdi>{Math.round(p.arrive)}%</bdi></td>
                    <td className={x.end}><bdi>{Math.round(p.leave)}%</bdi></td>
                    <td className={x.end}>{p.minutes}</td>
                    <td className={x.end}>{p.cost.toFixed(2)}</td>
                  </tr>
                ))}
                <tr>
                  <td>{route.city}</td>
                  <td className={x.end}>{route.km}</td>
                  <td className={x.end}><bdi>{Math.round(plan.arrival)}%</bdi></td>
                  <td />
                  <td />
                  <td />
                </tr>
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={4}>المدة الكلية نحو {duration(planMinutes)}</td>
                  <td className={x.end}>{plan.stops.reduce((a, p) => a + p.minutes, 0)}</td>
                  <td className={x.end}>{planCost.toFixed(2)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
          <div className={x.logActions}>
          <button
            type="button"
            className={x.textLink}
            onClick={() =>
              copy(
                [
                  `الرياض إلى ${route.city} (${route.km} كم)`,
                  `الانطلاق بنسبة ${startPct}%`,
                  ...plan.stops.map((p) => `${p.name}: تصل ${Math.round(p.arrive)}% وتغادر ${Math.round(p.leave)}%، ${duration(p.minutes)}، ${sar(p.cost, 2)}`),
                  `الوصول بنسبة ${Math.round(plan.arrival ?? 0)}%`,
                  `المدة نحو ${duration(planMinutes)}، تكلفة الشحن ${sar(planCost, 2)}`,
                ].join('\n'),
              )
            }
          >
            انسخ
          </button>
          <button
            type="button"
            className={x.btnPrimary}
            disabled={alreadySaved}
            onClick={() => {
              setTrips((t) => [{ id: uid(), routeId: route.id, start: startPct }, ...t]);
              showToast('حفظت الرحلة');
            }}
          >
            {alreadySaved ? 'الرحلة محفوظة' : 'احفظ الرحلة'}
          </button>
          </div>
        </>
      )}
      <h2>رحلاتك المحفوظة</h2>
      {removedTrip && (
        <button type="button" className={x.btn} onClick={() => { setTrips((list) => [removedTrip, ...list]); setRemovedTrip(null); }}>
          تراجع عن حذف الرحلة
        </button>
      )}
      {trips.length === 0 ? (
        <Blank title="لا رحلات محفوظة" hint="احفظ خطة لتعود إليها لاحقاً." />
      ) : (
        <ul className={x.list}>
          {trips.map((t) => {
            const city = ROUTES.find((r) => r.id === t.routeId)?.city;
            return (
              <li key={t.id} className={x.savedRow}>
                <button type="button" className={x.savedOpen} onClick={() => { setRouteId(t.routeId); setStartPct(t.start); tripTop.current?.scrollIntoView({ block: 'start' }); }}>
                  <strong>الرياض إلى {city}</strong>
                  <small>انطلاق بنسبة <bdi>{t.start}%</bdi></small>
                </button>
                <button type="button" className={x.iconBtn} aria-label={`احذف رحلة ${city}`} onClick={() => { setTrips((list) => list.filter((i) => i.id !== t.id)); setRemovedTrip(t); showToast('حذفت الرحلة'); }}>
                  <Icon name="trash" size={18} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );

  /* ───── wallet ───── */
  const hq = historyQuery.trim();
  const history = account.charges.filter((c) => !hq || placeOf(c).includes(hq)).sort((a, b) => b.date.localeCompare(a.date));
  const month = account.charges.filter((c) => c.date >= addDays(todayIso(), -30));
  const monthKwh = month.reduce((a, c) => a + c.kwh, 0);
  const monthTotal = month.reduce((a, c) => a + c.total, 0);

  const walletView = param ? (
    <div className={x.page}>
      <Link to={href('wallet')} go={() => go('wallet')} className={x.back}>
        <Icon name="arrowR" size={18} /> المحفظة
      </Link>
      {receipt ? (
        <>
          <header className={x.head}>
            <h1>{receipt.manual ? 'جلسة مضافة' : 'إيصال الشحن'}</h1>
          </header>
          <Receipt charge={receipt} />
          <button type="button" className={x.textLink} onClick={() => copy(receiptText(receipt))}>انسخ</button>
          {!receipt.manual && <button type="button" className={x.btn} onClick={() => openStation(receipt.stationId)}>اشحن هنا</button>}
        </>
      ) : (
        <>
          <h1>إيصال غير موجود</h1>
          <Blank title="لم نعثر على هذا الإيصال" action={<Link className={x.btnPrimary} to={href('wallet')} go={() => go('wallet')}>العودة للمحفظة</Link>} />
        </>
      )}
    </div>
  ) : (
    <div className={`${x.page} ${x.wide}`}>
      <header className={x.head}>
        <h1>المحفظة</h1>
      </header>
      <div className={x.balance}>
        <p>الرصيد المتاح <strong className={x.money}>{sar(account.balance, 2)}</strong></p>
        <button type="button" className={x.btnPrimary} onClick={() => setSheet('topup')}>
          <Icon name="plus" size={16} /> اشحن
        </button>
      </div>
      <h2>جلسات الشحن</h2>
      <div className={x.logActions}>
        <button type="button" className={x.btn} onClick={() => setSheet('entry')}>أضف جلسة</button>
        <button type="button" className={x.btn} disabled={!account.charges.length} onClick={() => downloadLog(account.charges)}>تصدير CSV</button>
      </div>
      <label className={`${x.field} ${x.searchField}`}>
        <span>ابحث باسم المكان</span>
        <input className={x.input} type="search" value={historyQuery} onChange={(e) => setHistoryQuery(e.target.value)} />
      </label>
      {history.length === 0 ? (
        <Blank title={hq ? 'لا توجد جلسات مطابقة' : 'لا توجد جلسات بعد'} hint={hq ? undefined : 'أضف جلسة أو ابدأ الشحن من محطة.'} action={hq ? <button type="button" className={x.btn} onClick={() => setHistoryQuery('')}>امسح البحث</button> : undefined} />
      ) : (
        <div className={x.tableWrap}>
          <table className={x.table}>
            <thead>
              <tr>
                <th scope="col" className={x.wideOnly}>المرجع</th>
                <th scope="col" className={x.wideOnly}>التاريخ</th>
                <th scope="col">المكان</th>
                <th scope="col" className={x.end}>ك.و.س</th>
                <th scope="col" className={x.end}>الإجمالي ر.س</th>
              </tr>
            </thead>
            <tbody>
              {history.map((c) => (
                <tr key={c.id}>
                  <td className={x.wideOnly}><bdi className={x.mono}>{c.id}</bdi></td>
                  <td className={x.wideOnly}>{gDate(c.date)}</td>
                  <td>
                    <Link to={href('wallet', c.id)} go={() => go('wallet', c.id)} className={x.nameLink}>{placeOf(c)}</Link>
                    <small className={x.narrowOnly}>{gDate(c.date)}، <bdi className={x.mono}>{c.id}</bdi></small>
                  </td>
                  <td className={x.end}>{fmt(c.kwh, 1)}</td>
                  <td className={x.end}>{c.total.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td className={x.wideOnly} colSpan={2} />
                <td>آخر 30 يوماً</td>
                <td className={x.end}>{fmt(monthKwh, 1)}</td>
                <td className={x.end}>{monthTotal.toFixed(2)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      <h2>إضافات الرصيد</h2>
      {account.topups.length === 0 && <p className={x.muted}>لا توجد إضافات بعد. اضغط «اشحن» لإضافة رصيد.</p>}
      <ul className={x.rows}>
        {account.topups.map((t) => (
          <li key={t.id} className={x.row}>
            <span>{gDate(t.date)}</span>
            <span>{t.method}</span>
            <b className={x.plus}>+ {sar(t.amount, 2)}</b>
          </li>
        ))}
      </ul>
    </div>
  );

  const views: Record<Page, typeof stationsView> = { stations: stationsView, station: stationView, charge: chargeView, trip: tripView, wallet: walletView };

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      tabs={
        <nav className={x.nav} aria-label="أقسام التطبيق">
          {NAV.map((item) => (
            <Link key={item.id} to={href(item.id)} go={() => go(item.id)} current={(page === 'station' ? 'stations' : page) === item.id} className={x.navItem}>
              <Icon name={item.icon} size={18} />
              <span>{item.label}</span>
              {item.id === 'charge' && session && <span className={x.navCount}>1</span>}
            </Link>
          ))}
        </nav>
      }
      overlay={
        <>
          {sheet === 'topup' && (
            <Sheet title="اشحن المحفظة" onClose={() => setSheet('')}>
              <TopupForm onDone={topup} />
            </Sheet>
          )}
          {sheet === 'entry' && (
            <Sheet title="أضف جلسة" onClose={() => setSheet('')}>
              <EntryForm
                onDone={(entry) => {
                  setAccount((a) => ({ ...a, charges: [{ ...entry, id: `M-${uid()}`, stationId: '', manual: true }, ...a.charges] }));
                  setSheet('');
                  showToast(`أضيفت جلسة بمبلغ ${sar(entry.total, 2)}`);
                }}
              />
            </Sheet>
          )}
          {sheet === 'car' && (
            <Sheet title="سيارتي" onClose={() => setSheet('')}>
              <CarForm
                car={car}
                pct={session?.pct ?? account.pct}
                locked={!!session}
                onDone={(next, pct) => {
                  setCar(next);
                  if (!session) setAccount((a) => ({ ...a, pct }));
                  setSheet('');
                  showToast('حفظت بيانات سيارتك');
                }}
              />
            </Sheet>
          )}
          {confirmStop && session && (
            <Dialog title="إنهاء جلسة الشحن؟" onClose={() => setConfirmStop(false)}>
              <p>ستخصم {sar(costOf(session.kwh, session.price), 2)} من محفظتك، وتبقى البطارية عند <bdi>{Math.floor(session.pct)}%</bdi>.</p>
              <div className={x.controls}>
                <button type="button" className={x.btn} onClick={() => setConfirmStop(false)}>تابع الشحن</button>
                <button type="button" className={x.btnDanger} onClick={stop}>أنه الجلسة</button>
              </div>
            </Dialog>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      {views[page]}
    </PhoneStage>
  );
}
