import '@fontsource/readex-pro/300.css';
import '@fontsource/readex-pro/400.css';
import '@fontsource/readex-pro/600.css';
import '@fontsource/reem-kufi/600.css';
import { useEffect, useId, useState, type FormEvent } from 'react';
import x from './shahn.module.css';
import { Empty, PhoneStage, Sheet, TabBar, arCount, gDate, sar, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, fmt, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';

const PAGES = ['stations', 'station', 'charge', 'trip', 'wallet'] as const;
type Page = (typeof PAGES)[number];

/* ───────── the driver's car (fictional) ───────── */
const BATTERY_KWH = 72;
const RANGE_KM = 430;
const CAR_MAX_DC = 135;
const CAR_MAX_AC = 11;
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
    id: 'st-nakheel', name: 'محطة ظلال النخيل', area: 'حي النرجس', km: 1.8, price: 1.35, x: 68, y: 22,
    amenities: ['مقهى', 'مظلات', 'مصلى'],
    connectors: [
      { id: 'A1', plug: 'CCS2', kw: 180, base: 'free', period: 5 },
      { id: 'A2', plug: 'CCS2', kw: 180, base: 'busy', period: 7 },
      { id: 'A3', plug: 'Type 2', kw: 22, base: 'free' },
    ],
  },
  {
    id: 'st-waha', name: 'شواحن الواحة', area: 'حي الياسمين', km: 3.4, price: 1.1, x: 34, y: 30,
    amenities: ['متجر صغير', 'دورات مياه'],
    connectors: [
      { id: 'B1', plug: 'CCS2', kw: 120, base: 'busy', period: 4 },
      { id: 'B2', plug: 'CHAdeMO', kw: 50, base: 'free' },
      { id: 'B3', plug: 'Type 2', kw: 11, base: 'free', period: 6 },
    ],
  },
  {
    id: 'st-burj', name: 'موقف البرج الأزرق', area: 'حي العليا', km: 6.2, price: 1.6, x: 55, y: 55,
    amenities: ['مطاعم', 'موقف مغطى'],
    connectors: [
      { id: 'C1', plug: 'Type 2', kw: 22, base: 'busy' },
      { id: 'C2', plug: 'Type 2', kw: 22, base: 'busy', period: 9 },
      { id: 'C3', plug: 'CCS2', kw: 60, base: 'down' },
    ],
  },
  {
    id: 'st-rawda', name: 'محطة الروضة السريعة', area: 'حي الروضة', km: 7.9, price: 1.45, x: 83, y: 62,
    amenities: ['مقهى', 'غسيل سيارات', 'دورات مياه'],
    connectors: [
      { id: 'D1', plug: 'CCS2', kw: 240, base: 'free', period: 8 },
      { id: 'D2', plug: 'CCS2', kw: 240, base: 'free' },
      { id: 'D3', plug: 'CHAdeMO', kw: 50, base: 'busy', period: 5 },
    ],
  },
  {
    id: 'st-wadi', name: 'استراحة الوادي', area: 'حي الملقا', km: 9.1, price: 0.95, x: 17, y: 71,
    amenities: ['حديقة', 'مصلى'],
    connectors: [
      { id: 'E1', plug: 'Type 2', kw: 11, base: 'free' },
      { id: 'E2', plug: 'CCS2', kw: 90, base: 'busy', period: 6 },
    ],
  },
];

const PLUGS: Plug[] = ['CCS2', 'CHAdeMO', 'Type 2'];
const STATUS_LABEL: Record<Status, string> = { free: 'متاح', busy: 'مشغول', down: 'معطل' };
const CAR_PLUGS: Plug[] = ['CCS2', 'Type 2'];

function statusAt(c: Connector, live: number): Status {
  if (c.base === 'down' || !c.period || Math.floor(live / c.period) % 2 === 0) return c.base;
  return c.base === 'free' ? 'busy' : 'free';
}

const freeCount = (st: Station, live: number, plug: Plug | 'all') =>
  st.connectors.filter((c) => (plug === 'all' || c.plug === plug) && statusAt(c, live) === 'free').length;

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
  plug: Plug;
  from: number;
  to: number;
  kwh: number;
  minutes: number;
  total: number;
}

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
    balance: 96.4,
    pct: 27,
    session: null,
    lastId: '',
    seq: 1043,
    charges: [
      { id: 'sh-1042', stationId: 'st-nakheel', date: addDays(t, -3), plug: 'CCS2', from: 18, to: 80, kwh: 44.6, minutes: 27, total: 60.21 },
      { id: 'sh-1031', stationId: 'st-waha', date: addDays(t, -9), plug: 'Type 2', from: 52, to: 71, kwh: 13.7, minutes: 75, total: 15.07 },
      { id: 'sh-1019', stationId: 'st-rawda', date: addDays(t, -16), plug: 'CCS2', from: 11, to: 90, kwh: 56.9, minutes: 34, total: 82.5 },
    ],
    topups: [
      { id: 'tp-2', date: addDays(t, -4), amount: 100, method: 'بطاقة مصرفية' },
      { id: 'tp-1', date: addDays(t, -18), amount: 150, method: 'تحويل بنكي' },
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
function settle(a: Account): Account {
  const se = a.session;
  if (!se) return a;
  const total = Math.min(a.balance, costOf(se.kwh, se.price));
  const charge: Charge = {
    id: se.id,
    stationId: se.stationId,
    date: todayIso(),
    plug: se.plug,
    from: Math.round(se.startPct),
    to: Math.round(se.pct),
    kwh: Math.round(se.kwh * 10) / 10,
    minutes: se.minutes,
    total,
  };
  return { ...a, session: null, lastId: se.id, pct: se.pct, balance: Math.round((a.balance - total) * 100) / 100, charges: [charge, ...a.charges] };
}

/** one second of wall clock is one minute of charging */
function tick(a: Account): Account {
  const se = a.session;
  if (!se || se.paused) return a;
  const step = powerAt(se.maxKw, se.pct) / 60;
  const byTarget = ((se.target - se.pct) / 100) * BATTERY_KWH;
  const byBalance = a.balance / se.price - se.kwh;
  const added = Math.max(0, Math.min(step, byTarget, byBalance));
  // snap to the target so float drift never shows 79% for a finished 80% session
  const pct = added === byTarget ? se.target : se.pct + (added / BATTERY_KWH) * 100;
  const next = { ...a, session: { ...se, pct, kwh: se.kwh + added, minutes: se.minutes + 1 } };
  return added < step ? settle(next) : next;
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
      { at: 140, name: 'استراحة رمال الشرق', kw: 150, price: 1.4 },
      { at: 265, name: 'محطة سدرة الطريق', kw: 180, price: 1.5 },
    ],
  },
  {
    id: 'buraydah', city: 'بريدة', km: 355,
    stops: [
      { at: 120, name: 'محطة التلال', kw: 120, price: 1.3 },
      { at: 240, name: 'شواحن بستان القصيم', kw: 180, price: 1.25 },
    ],
  },
  {
    id: 'taif', city: 'الطائف', km: 790,
    stops: [
      { at: 160, name: 'استراحة المنعطف', kw: 150, price: 1.4 },
      { at: 310, name: 'محطة واحة الغرب', kw: 180, price: 1.45 },
      { at: 450, name: 'شواحن النسيم', kw: 120, price: 1.35 },
      { at: 610, name: 'محطة السفح', kw: 180, price: 1.55 },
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
function planTrip(route: Route, start: number) {
  const stops: Stop[] = [];
  const pctFor = (km: number) => (km / RANGE_KM) * 100;
  let pos = 0;
  let pct = start;
  while (pct - pctFor(route.km - pos) < RESERVE) {
    const next = [...route.stops].reverse().find((p) => p.at > pos && pct - pctFor(p.at - pos) >= RESERVE);
    if (!next) return { stops, arrival: null };
    const arrive = pct - pctFor(next.at - pos);
    const leave = Math.min(85, Math.max(arrive, pctFor(route.km - next.at) + RESERVE + 3));
    const kwh = ((leave - arrive) / 100) * BATTERY_KWH;
    const power = Math.min(next.kw, CAR_MAX_DC) * 0.75;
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

/* ───────── signature: battery ring with flowing energy ───────── */
function Ring({ pct, target, flowing, label, caption }: { pct: number; target?: number; flowing: boolean; label: string; caption: string }) {
  const maskId = useId();
  const angle = ((target ?? 0) / 100) * 2 * Math.PI - Math.PI / 2;
  return (
    <div className={`${x.ring} ${flowing ? x.flowing : ''}`}>
      <svg viewBox="0 0 240 240" role="img" aria-label={label}>
        <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="240" height="240">
          <circle cx="120" cy="120" r="98" fill="none" stroke="#fff" strokeWidth="22" strokeLinecap="round" pathLength={100} strokeDasharray={`${pct} 100`} transform="rotate(-90 120 120)" />
        </mask>
        <circle className={x.ringTicks} cx="120" cy="120" r="115" pathLength={100} />
        <circle className={x.ringTrack} cx="120" cy="120" r="98" />
        <g mask={`url(#${maskId})`}>
          <circle className={x.ringFill} cx="120" cy="120" r="98" />
          <circle className={x.flowA} cx="120" cy="120" r="103" />
          <circle className={x.flowB} cx="120" cy="120" r="93" />
        </g>
        {target !== undefined && <circle className={x.ringTarget} cx={120 + 98 * Math.cos(angle)} cy={120 + 98 * Math.sin(angle)} r="5" />}
      </svg>
      <div className={x.ringCenter}>
        <strong className={s.num}>{Math.floor(pct)}%</strong>
        <span>{caption}</span>
      </div>
    </div>
  );
}

/* ───────── city map ───────── */
function CityMap({ stations, live, plug, href, go }: { stations: Station[]; live: number; plug: Plug | 'all'; href: (id: string) => string; go: (id: string) => void }) {
  return (
    <div className={x.map}>
      <svg viewBox="0 0 360 230" preserveAspectRatio="none" role="img" aria-label="خريطة مبسطة لمواقع المحطات حولك">
        <path className={x.park} d="M14 14h82v48H14zM262 166h84v50h-84zM150 96h46v34h-46z" />
        <path className={x.roadMinor} d="M0 90h360M0 190h250M110 0v230M295 0v230M40 90v140" />
        <path className={x.road} d="M0 140C90 140 130 70 220 70S330 50 360 44M210 0C210 80 240 150 230 230" />
        <circle className={x.meHalo} cx="176" cy="160" r="15" />
        <circle className={x.me} cx="176" cy="160" r="6" />
      </svg>
      {stations.map((st) => {
        const free = freeCount(st, live, plug);
        return (
          <span key={st.id} className={x.pinSlot} style={{ insetInlineStart: `${st.x}%`, insetBlockStart: `${st.y}%` }}>
            <Link to={href(st.id)} go={() => go(st.id)} className={`${x.pin} ${free ? '' : x.pinFull}`}>
              <Icon name="zap" size={13} />
              <b className={s.num}>{free}</b>
              <span className={x.srOnly}>
                منفذ متاح في {st.name}
              </span>
            </Link>
          </span>
        );
      })}
    </div>
  );
}

function Receipt({ charge }: { charge: Charge }) {
  const vat = (charge.total * 15) / 115;
  const station = STATIONS.find((st) => st.id === charge.stationId);
  return (
    <dl className={x.receipt}>
      <div><dt>المحطة</dt><dd>{station?.name}</dd></div>
      <div><dt>التاريخ</dt><dd>{gDate(charge.date, { day: 'numeric', month: 'long', year: 'numeric' })}</dd></div>
      <div><dt>المنفذ</dt><dd><bdi>{charge.plug}</bdi></dd></div>
      <div><dt>البطارية</dt><dd><bdi className={s.num}>{charge.from}%</bdi> إلى <bdi className={s.num}>{charge.to}%</bdi></dd></div>
      <div><dt>الطاقة</dt><dd><span className={s.num}>{fmt(charge.kwh, 1)}</span> ك.و.س</dd></div>
      <div><dt>المدة</dt><dd>{duration(charge.minutes)}</dd></div>
      <div><dt>ضريبة القيمة المضافة 15%</dt><dd>{sar(vat, 2)}</dd></div>
      <div className={x.receiptTotal}><dt>الإجمالي شامل الضريبة</dt><dd>{sar(charge.total, 2)}</dd></div>
    </dl>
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
    const n = Number(amount);
    if (!Number.isFinite(n) || n < 20 || n > 1000) {
      setError('أدخل مبلغاً بين 20 و 1000 ريال.');
      return;
    }
    run(() => onDone(Math.round(n * 100) / 100, method));
  };
  return (
    <form className={s.stack} onSubmit={submit} noValidate>
      <div className={x.chips} role="group" aria-label="مبالغ سريعة">
        {QUICK.map((q) => (
          <button key={q} type="button" className={x.chip} aria-pressed={amount === String(q)} onClick={() => { setAmount(String(q)); setError(''); }}>
            {sar(q)}
          </button>
        ))}
      </div>
      <label className={s.field}>
        <span>المبلغ بالريال</span>
        <input className={s.input} inputMode="decimal" dir="ltr" value={amount} aria-invalid={!!error} onChange={(e) => { setAmount(e.target.value); setError(''); }} />
      </label>
      {error && <p className={x.error} role="alert">{error}</p>}
      <label className={s.field}>
        <span>طريقة الدفع (تجريبية)</span>
        <select className={s.input} value={method} onChange={(e) => setMethod(e.target.value)}>
          {PAY_METHODS.map((m) => <option key={m}>{m}</option>)}
        </select>
      </label>
      <button type="submit" className={s.btnPrimary} disabled={pending}>
        {pending ? 'جار الشحن' : 'اشحن المحفظة'}
      </button>
    </form>
  );
}

interface SavedTrip {
  id: string;
  routeId: string;
  start: number;
}

export default function Shahn() {
  const { page, param, go, href } = useRoute('shahn', PAGES, 'stations');
  const [account, setAccount] = usePersisted<Account>('shahn:account', seedAccount);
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
  const [sheet, setSheet] = useState(false);
  const [confirmStop, setConfirmStop] = useState(false);
  const [starting, runStart] = usePending();

  const session = account.session;
  const running = !!session && !session.paused;

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setAccount(tick), 1000);
    return () => clearInterval(t);
  }, [running, setAccount]);

  useEffect(() => {
    if (!liveOn) return;
    const t = setInterval(() => setLive((n) => n + 1), 2500);
    return () => clearInterval(t);
  }, [liveOn]);

  // a session that finished on its own leaves no dialog behind
  useEffect(() => {
    if (!session) setConfirmStop(false);
  }, [session]);

  const station = STATIONS.find((st) => st.id === param);
  const sessionStation = STATIONS.find((st) => st.id === session?.stationId);
  const receipt = account.charges.find((c) => c.id === param);
  const titles: Record<Page, string> = { stations: 'المحطات', station: station?.name ?? 'محطة غير موجودة', charge: 'جلسة الشحن', trip: 'مخطط الرحلة', wallet: param ? 'إيصال' : 'المحفظة' };
  useTitle(`${titles[page]} — شحن`);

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
          id: `sh-${a.seq}`,
          stationId: st.id,
          connectorId: c.id,
          plug: c.plug,
          maxKw: Math.min(c.kw, c.plug === 'Type 2' ? CAR_MAX_AC : CAR_MAX_DC),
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
    showToast('انتهت الجلسة وخصم المبلغ من محفظتك');
  };

  const topup = (amount: number, method: string) => {
    setAccount((a) => ({
      ...a,
      balance: Math.round((a.balance + amount) * 100) / 100,
      topups: [{ id: uid(), date: todayIso(), amount, method }, ...a.topups],
    }));
    setSheet(false);
    showToast(`أضيف ${sar(amount)} إلى محفظتك`);
  };

  /* ───── stations ───── */
  const q = query.trim();
  const visible = STATIONS.filter(
    (st) =>
      (plug === 'all' || st.connectors.some((c) => c.plug === plug)) &&
      (!freeOnly || freeCount(st, live, plug) > 0) &&
      (!q || st.name.includes(q) || st.area.includes(q)),
  );
  const clearFilters = () => {
    setQuery('');
    setPlug('all');
    setFreeOnly(false);
  };

  const stationsView = (
    <div className={x.page}>
      <header className={x.head}>
        <h1>محطات قريبة منك</h1>
        <p>بطاريتك <bdi className={s.num}>{Math.floor(session?.pct ?? account.pct)}%</bdi>، تكفي نحو <span className={s.num}>{Math.round(((session?.pct ?? account.pct) / 100) * RANGE_KM)}</span> كم</p>
      </header>
      {session && sessionStation && (
        <Link to={href('charge')} go={() => go('charge')} className={x.banner}>
          <Icon name="zap" />
          <span>
            <strong>{session.paused ? 'الشحن متوقف مؤقتاً' : 'سيارتك تشحن الآن'}</strong>
            <small>{sessionStation.name}، <bdi>{Math.floor(session.pct)}%</bdi></small>
          </span>
          <Icon name="chevL" />
        </Link>
      )}
      <CityMap stations={visible} live={live} plug={plug} href={stationHref} go={openStation} />
      <div className={x.liveRow}>
        <span className={liveOn ? x.liveOn : x.liveOff}>{liveOn ? 'التوفر يتحدث (محاكاة)' : 'التحديث متوقف'}</span>
        <button type="button" className={x.ghost} onClick={() => setLiveOn((v) => !v)}>
          <Icon name={liveOn ? 'pause' : 'play'} size={16} />
          {liveOn ? 'أوقف' : 'استأنف'}
        </button>
      </div>
      <label className={s.field}>
        <span>ابحث باسم المحطة أو الحي</span>
        <input className={s.input} type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      <div className={x.chips} role="group" aria-label="تصفية حسب نوع المنفذ">
        {(['all', ...PLUGS] as const).map((p) => (
          <button key={p} type="button" className={x.chip} aria-pressed={plug === p} onClick={() => setPlug(p)}>
            {p === 'all' ? 'كل المنافذ' : <bdi>{p}</bdi>}
          </button>
        ))}
        <button type="button" className={x.chip} aria-pressed={freeOnly} onClick={() => setFreeOnly((v) => !v)}>
          {freeOnly && <Icon name="check" size={14} />}
          المتاحة فقط
        </button>
      </div>
      {visible.length === 0 ? (
        <Empty icon="search" title="لا توجد محطة مطابقة" hint="غيّر كلمة البحث أو نوع المنفذ." action={<button type="button" className={s.btn} onClick={clearFilters}>امسح التصفية</button>} />
      ) : (
        <ul className={x.list}>
          {visible.map((st) => (
            <li key={st.id}>
              <Link to={stationHref(st.id)} go={() => openStation(st.id)} className={x.card}>
                <span className={x.cardTop}>
                  <strong>{st.name}</strong>
                  <span><span className={s.num}>{st.km}</span> كم</span>
                </span>
                <span className={x.muted}>{st.area}، {sar(st.price, 2)} لكل ك.و.س</span>
                <span className={x.lamps}>
                  {st.connectors.map((c) => {
                    const state = statusAt(c, live);
                    return (
                      <span key={c.id} className={`${x.lamp} ${x[state]}`}>
                        <bdi>{c.plug}</bdi>
                        <em>{STATUS_LABEL[state]}</em>
                      </span>
                    );
                  })}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  /* ───── station ───── */
  const chosen = station?.connectors.find((c) => c.id === picked && statusAt(c, live) === 'free');
  const lowBalance = account.balance < MIN_BALANCE;
  const full = account.pct >= target - 0.5;
  const estimateKwh = (Math.max(0, target - account.pct) / 100) * BATTERY_KWH;

  const stationView = !station ? (
    <div className={x.page}>
      <h1>محطة غير موجودة</h1>
      <Empty icon="pin" title="لم نعثر على هذه المحطة" action={<Link className={s.btnPrimary} to={href('stations')} go={() => go('stations')}>العودة للمحطات</Link>} />
    </div>
  ) : (
    <div className={x.page}>
      <Link to={href('stations')} go={() => go('stations')} className={x.back}>
        <Icon name="arrowR" size={18} /> المحطات
      </Link>
      <header className={x.head}>
        <h1>{station.name}</h1>
        <p>{station.area}، على بعد <span className={s.num}>{station.km}</span> كم، {sar(station.price, 2)} لكل ك.و.س شامل الضريبة</p>
        <ul className={x.amenities}>{station.amenities.map((a) => <li key={a}>{a}</li>)}</ul>
      </header>
      <h2>اختر المنفذ</h2>
      <ul className={x.list}>
        {station.connectors.map((c) => {
          const mine = session?.stationId === station.id && session.connectorId === c.id;
          const state = statusAt(c, live);
          const fits = CAR_PLUGS.includes(c.plug);
          return (
            <li key={c.id}>
              <button type="button" className={x.plugRow} aria-pressed={chosen?.id === c.id} disabled={!fits || state !== 'free' || !!session} onClick={() => setPicked(c.id)}>
                <span className={x.plugId}>{c.id}</span>
                <span className={x.plugInfo}>
                  <strong><bdi>{c.plug}</bdi></strong>
                  <small>حتى <span className={s.num}>{c.kw}</span> كيلوواط{fits ? '' : '، لا يناسب سيارتك'}</small>
                </span>
                <span className={`${x.lamp} ${mine ? x.busy : x[state]}`}><em>{mine ? 'سيارتك' : STATUS_LABEL[state]}</em></span>
              </button>
            </li>
          );
        })}
      </ul>
      {session ? (
        <div className={x.panel}>
          <p>لديك جلسة شحن قائمة. أوقفها قبل بدء جلسة أخرى.</p>
          <Link className={s.btnPrimary} to={href('charge')} go={() => go('charge')}>عرض الجلسة</Link>
        </div>
      ) : (
        <div className={x.panel}>
          <div className={x.chips} role="group" aria-label="نسبة الشحن المستهدفة">
            {[60, 80, 100].map((t) => (
              <button key={t} type="button" className={x.chip} aria-pressed={target === t} onClick={() => setTarget(t)}>
                حتى <bdi className={s.num}>{t}%</bdi>
              </button>
            ))}
          </div>
          <p className={x.muted}>التكلفة التقديرية {sar(estimateKwh * station.price, 2)} لنحو <span className={s.num}>{fmt(estimateKwh, 1)}</span> ك.و.س. رصيدك {sar(account.balance, 2)}.</p>
          {lowBalance && <p className={x.error} role="alert">الحد الأدنى للبدء {sar(MIN_BALANCE)}. اشحن محفظتك أولاً.</p>}
          {full && <p className={x.error} role="alert">بطاريتك بلغت هذه النسبة. اختر هدفاً أعلى.</p>}
          {lowBalance ? (
            <button type="button" className={s.btnPrimary} onClick={() => setSheet(true)}>اشحن المحفظة</button>
          ) : (
            <button type="button" className={s.btnPrimary} disabled={!chosen || full || starting} onClick={() => chosen && start(station, chosen)}>
              {starting ? 'جار الاتصال بالشاحن' : chosen ? `ابدأ الشحن من ${chosen.id}` : 'اختر منفذاً متاحاً'}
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
      <Ring pct={session.pct} target={session.target} flowing={!session.paused} label={`البطارية ${Math.floor(session.pct)} بالمئة، الهدف ${session.target} بالمئة`} caption={`الهدف ${session.target}%`} />
      <dl className={x.meters}>
        <div><dt>القدرة</dt><dd><span className={s.num}>{Math.round(kw)}</span> <small>كيلوواط</small></dd></div>
        <div className={x.cost}><dt>التكلفة حتى الآن</dt><dd>{sar(costOf(session.kwh, session.price), 2)}</dd></div>
        <div><dt>الطاقة المضافة</dt><dd><span className={s.num}>{fmt(session.kwh, 1)}</span> <small>ك.و.س</small></dd></div>
        <div><dt>مدة الشحن</dt><dd>{duration(session.minutes)}</dd></div>
      </dl>
      <p className={x.muted}>المحاكاة مسرّعة: كل ثانية تعادل دقيقة شحن. تتباطأ القدرة بعد <bdi>55%</bdi> لحماية البطارية.</p>
      <div className={x.controls}>
        <button type="button" className={s.btn} aria-pressed={session.paused} onClick={() => setAccount((a) => (a.session ? { ...a, session: { ...a.session, paused: !a.session.paused } } : a))}>
          <Icon name={session.paused ? 'play' : 'pause'} size={18} />
          {session.paused ? 'استأنف' : 'إيقاف مؤقت'}
        </button>
        <button type="button" className={s.btnDanger} onClick={() => setConfirmStop(true)}>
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
      <Ring pct={account.pct} flowing={false} label={`البطارية ${Math.floor(account.pct)} بالمئة`} caption="مستوى بطاريتك" />
      {last && (
        <Link to={href('wallet', last.id)} go={() => go('wallet', last.id)} className={x.banner}>
          <Icon name="receipt" />
          <span>
            <strong>آخر جلسة اكتملت</strong>
            <small>{fmt(last.kwh, 1)} ك.و.س مقابل {sar(last.total, 2)}</small>
          </span>
          <Icon name="chevL" />
        </Link>
      )}
      <Link className={s.btnPrimary} to={href('stations')} go={() => go('stations')}>اختر محطة وابدأ</Link>
    </div>
  );

  /* ───── trip ───── */
  const route = ROUTES.find((r) => r.id === routeId) ?? ROUTES[0];
  const plan = planTrip(route, startPct);
  const planCost = plan.stops.reduce((a, p) => a + p.cost, 0);
  const planMinutes = Math.round((route.km / 105) * 60) + plan.stops.reduce((a, p) => a + p.minutes, 0);
  const alreadySaved = trips.some((t) => t.routeId === route.id && t.start === startPct);

  const tripView = (
    <div className={x.page}>
      <header className={x.head}>
        <h1>خطط رحلتك</h1>
        <p>من الرياض، مع الإبقاء على <bdi>{RESERVE}%</bdi> احتياطاً على الأقل.</p>
      </header>
      <div className={x.panel}>
        <label className={s.field}>
          <span>الوجهة</span>
          <select className={s.input} value={routeId} onChange={(e) => setRouteId(e.target.value)}>
            {ROUTES.map((r) => <option key={r.id} value={r.id}>{r.city} ({r.km} كم)</option>)}
          </select>
        </label>
        <label className={s.field}>
          <span>البطارية عند الانطلاق: <bdi className={s.num}>{startPct}%</bdi></span>
          <input className={x.range} type="range" min={15} max={100} step={5} value={startPct} onChange={(e) => setStartPct(Number(e.target.value))} />
        </label>
        <button type="button" className={s.btn} onClick={() => setStartPct(Math.round(account.pct))}>
          استخدم بطاريتي الحالية
        </button>
      </div>
      {plan.arrival === null ? (
        <Empty icon="alert" title="لا يمكن إتمام الرحلة بهذا المستوى" hint="أقرب محطة أبعد من مدى بطاريتك. اشحن قبل الانطلاق." action={<button type="button" className={s.btnPrimary} onClick={() => setStartPct(90)}>جرّب الانطلاق بنسبة 90%</button>} />
      ) : (
        <>
          <p className={x.summary}>
            {plan.stops.length === 0 ? 'تصل دون توقف' : arCount(plan.stops.length, 'توقف واحد للشحن', 'توقفان للشحن', 'توقفات للشحن', 'توقفاً للشحن')}
            <small>نحو {duration(planMinutes)}، تكلفة الشحن {sar(planCost, 2)}</small>
          </p>
          <ol className={x.timeline}>
            <li>
              <strong>الرياض</strong>
              <small>الانطلاق بنسبة <bdi>{startPct}%</bdi></small>
            </li>
            {plan.stops.map((p) => (
              <li key={p.name} className={x.stopItem}>
                <strong>{p.name}</strong>
                <small>عند <span className={s.num}>{p.at}</span> كم: تصل بنسبة <bdi>{Math.round(p.arrive)}%</bdi> وتغادر بنسبة <bdi>{Math.round(p.leave)}%</bdi></small>
                <small>{duration(p.minutes)}، {sar(p.cost, 2)}</small>
              </li>
            ))}
            <li>
              <strong>{route.city}</strong>
              <small>تصل بنسبة <bdi>{Math.round(plan.arrival)}%</bdi></small>
            </li>
          </ol>
          <button
            type="button"
            className={s.btnPrimary}
            disabled={alreadySaved}
            onClick={() => {
              setTrips((t) => [{ id: uid(), routeId: route.id, start: startPct }, ...t]);
              showToast('حفظت الرحلة');
            }}
          >
            {alreadySaved ? 'الرحلة محفوظة' : 'احفظ الرحلة'}
          </button>
        </>
      )}
      <h2>رحلاتك المحفوظة</h2>
      {removedTrip && (
        <button type="button" className={s.btn} onClick={() => { setTrips((list) => [removedTrip, ...list]); setRemovedTrip(null); }}>
          تراجع عن حذف الرحلة
        </button>
      )}
      {trips.length === 0 ? (
        <Empty icon="map" title="لا رحلات محفوظة" hint="احفظ خطة لتعود إليها لاحقاً." />
      ) : (
        <ul className={x.list}>
          {trips.map((t) => {
            const city = ROUTES.find((r) => r.id === t.routeId)?.city;
            return (
              <li key={t.id} className={x.savedRow}>
                <button type="button" className={x.savedOpen} onClick={() => { setRouteId(t.routeId); setStartPct(t.start); }}>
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
  const history = account.charges.filter((c) => !hq || STATIONS.find((st) => st.id === c.stationId)?.name.includes(hq));
  const monthKwh = account.charges.filter((c) => c.date >= addDays(todayIso(), -30)).reduce((a, c) => a + c.kwh, 0);

  const walletView = param ? (
    <div className={x.page}>
      <Link to={href('wallet')} go={() => go('wallet')} className={x.back}>
        <Icon name="arrowR" size={18} /> المحفظة
      </Link>
      {receipt ? (
        <>
          <header className={x.head}>
            <h1>إيصال الشحن</h1>
            <p><bdi>{receipt.id}</bdi></p>
          </header>
          <Receipt charge={receipt} />
          <button type="button" className={s.btn} onClick={() => openStation(receipt.stationId)}>اشحن في هذه المحطة مجدداً</button>
        </>
      ) : (
        <>
          <h1>إيصال غير موجود</h1>
          <Empty icon="receipt" title="لم نعثر على هذا الإيصال" action={<Link className={s.btnPrimary} to={href('wallet')} go={() => go('wallet')}>العودة للمحفظة</Link>} />
        </>
      )}
    </div>
  ) : (
    <div className={x.page}>
      <header className={x.head}>
        <h1>محفظتك</h1>
      </header>
      <div className={x.balance}>
        <span>الرصيد المتاح</span>
        <strong>{sar(account.balance, 2)}</strong>
        <small>شحنت خلال 30 يوماً <span className={s.num}>{fmt(monthKwh, 1)}</span> ك.و.س</small>
        <button type="button" className={s.btnPrimary} onClick={() => setSheet(true)}>
          <Icon name="plus" size={18} /> أضف رصيداً
        </button>
      </div>
      <h2>جلسات الشحن</h2>
      <label className={s.field}>
        <span>ابحث باسم المحطة</span>
        <input className={s.input} type="search" value={historyQuery} onChange={(e) => setHistoryQuery(e.target.value)} />
      </label>
      {history.length === 0 ? (
        <Empty icon="receipt" title="لا توجد جلسات مطابقة" action={hq ? <button type="button" className={s.btn} onClick={() => setHistoryQuery('')}>امسح البحث</button> : undefined} />
      ) : (
        <ul className={x.rows}>
          {history.map((c) => (
            <li key={c.id}>
              <Link to={href('wallet', c.id)} go={() => go('wallet', c.id)} className={x.row}>
                <span>
                  <strong>{STATIONS.find((st) => st.id === c.stationId)?.name}</strong>
                  <small>{gDate(c.date)}، {fmt(c.kwh, 1)} ك.و.س</small>
                </span>
                <b>{sar(c.total, 2)}</b>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <h2>إضافات الرصيد</h2>
      <ul className={x.rows}>
        {account.topups.map((t) => (
          <li key={t.id} className={x.row}>
            <span>
              <strong>{t.method}</strong>
              <small>{gDate(t.date)}</small>
            </span>
            <b className={x.plus}>+ {sar(t.amount)}</b>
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
      aside={
        <div className={x.brand}>
          <p className={x.wordmark}>شحن</p>
          <p>اعثر على شاحن متاح، وتابع شحن سيارتك لحظة بلحظة، وخطط لطريقك الطويل.</p>
          <p className={x.brandNote}>نموذج تفاعلي ببيانات وهمية.</p>
        </div>
      }
      tabs={
        <TabBar<Page>
          current={page === 'station' ? 'stations' : page}
          href={(p) => href(p)}
          go={(p) => go(p)}
          items={[
            { id: 'stations', label: 'المحطات', icon: 'pin' },
            { id: 'charge', label: 'الشحن', icon: 'zap', count: session ? 1 : 0 },
            { id: 'trip', label: 'الرحلة', icon: 'compass' },
            { id: 'wallet', label: 'المحفظة', icon: 'wallet' },
          ]}
        />
      }
      overlay={
        <>
          {sheet && (
            <Sheet title="أضف رصيداً" onClose={() => setSheet(false)}>
              <TopupForm onDone={topup} />
            </Sheet>
          )}
          {confirmStop && session && (
            <Dialog title="إنهاء جلسة الشحن؟" onClose={() => setConfirmStop(false)}>
              <p>ستخصم {sar(costOf(session.kwh, session.price), 2)} من محفظتك، وتبقى البطارية عند <bdi>{Math.floor(session.pct)}%</bdi>.</p>
              <div className={x.controls}>
                <button type="button" className={s.btn} onClick={() => setConfirmStop(false)}>تابع الشحن</button>
                <button type="button" className={s.btnDanger} onClick={stop}>أنه الجلسة</button>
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
