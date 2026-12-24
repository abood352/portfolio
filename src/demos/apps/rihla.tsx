import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import { useState, type FormEvent, type ReactNode } from 'react';
import { PhoneStage, Sheet, gDate, arCount, sar, timeLabel, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, daysBetween, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast } from '../ui';
import x from './rihla.module.css';

const ID = 'rihla';
const pages = ['search', 'results', 'seats', 'checkout', 'trips'] as const;
type Page = (typeof pages)[number];
type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;

/* ───────── البيانات التجريبية ───────── */
const cities = {
  RUH: { name: 'الرياض', x: 50, y: 50, tz: 3 },
  JED: { name: 'جدة', x: 38, y: 54, tz: 3 },
  DMM: { name: 'الدمام', x: 56, y: 47, tz: 3 },
  AHB: { name: 'أبها', x: 41, y: 63, tz: 3 },
  DXB: { name: 'دبي', x: 68, y: 52, tz: 4 },
  CAI: { name: 'القاهرة', x: 21, y: 34, tz: 2 },
  IST: { name: 'إسطنبول', x: 25, y: 6, tz: 3 },
  LHR: { name: 'لندن', x: -20, y: -8, tz: 0 },
  KUL: { name: 'كوالالمبور', x: 140, y: 82, tz: 8 },
};
type City = keyof typeof cities;
const cityCodes = Object.keys(cities) as City[];

const airlines = [
  { name: 'طيران سهيل', code: '4S' },
  { name: 'الخليجية الاقتصادية', code: 'K8' },
  { name: 'طيران نجد', code: 'NJ' },
  { name: 'المشرق للطيران', code: '7M' },
];

/** a date input may hold '' or a year Date cannot format */
const isDate = (iso: string) => /^\d{4}-\d{2}-\d{2}$/.test(iso) && !Number.isNaN(Date.parse(iso));

type Phase = 'dawn' | 'day' | 'sunset' | 'night';
type TimePref = 'any' | Phase;
/** departure windows, matching phaseOf below */
const phaseLabel: Record<Phase, string> = { dawn: '4:00–7:00 ص', day: '7:00 ص–4:00 م', sunset: '4:00–7:45 م', night: '7:45 م–4:00 ص' };
const phases = Object.keys(phaseLabel) as Phase[];
const phaseOf = (min: number): Phase => {
  const h = (min / 60) % 24;
  return h >= 4 && h < 7 ? 'dawn' : h >= 7 && h < 16 ? 'day' : h >= 16 && h < 19.75 ? 'sunset' : 'night';
};

interface Search {
  trip: 'one' | 'round';
  from: City;
  to: City;
  date: string;
  back: string;
  adults: number;
  children: number;
  time: TimePref;
}
type LegKey = 'out' | 'back';
interface Draft {
  out: string;
  back: string;
  seats: Record<LegKey, string[]>;
  travellers: Traveller[];
  phone: string;
}
interface Traveller {
  name: string;
  doc: string;
  bags: number;
}
interface Trip {
  id: string;
  ref: string;
  legs: { flight: string; seats: string[] }[];
  travellers: Traveller[];
  phone: string;
  price: Price;
  cancelled?: { fee: number; refund: number };
}
interface Price {
  adults: number;
  children: number;
  adultFare: number;
  childFare: number;
  seats: number;
  luggage: number;
  vat: number;
  total: number;
}
interface Flight {
  id: string;
  from: City;
  to: City;
  date: string;
  airline: (typeof airlines)[number];
  number: string;
  dep: number;
  duration: number;
  /** local arrival at the destination, minutes from the departure date's midnight */
  arr: number;
  stops: { city: City; arrive: number; leave: number; flown: number }[];
  price: number;
}

const hash = (text: string) => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
};

/** non-stop block minutes per city pair (keys are alphabetical) */
const blockMinutes: Record<string, number> = {
  'JED-RUH': 105, 'DMM-RUH': 65, 'AHB-RUH': 100, 'DXB-RUH': 115, 'CAI-RUH': 165, 'IST-RUH': 255, 'LHR-RUH': 420, 'KUL-RUH': 500,
  'DMM-JED': 125, 'AHB-JED': 75, 'DXB-JED': 165, 'CAI-JED': 130, 'IST-JED': 220, 'JED-LHR': 385, 'JED-KUL': 560,
  'AHB-DMM': 135, 'DMM-DXB': 75, 'CAI-DMM': 190, 'DMM-IST': 265, 'DMM-LHR': 430, 'DMM-KUL': 470,
  'AHB-DXB': 150, 'AHB-CAI': 170, 'AHB-IST': 275, 'AHB-LHR': 450, 'AHB-KUL': 540,
  'CAI-DXB': 240, 'DXB-IST': 270, 'DXB-LHR': 450, 'DXB-KUL': 430,
  'CAI-IST': 135, 'CAI-LHR': 300, 'CAI-KUL': 620, 'IST-LHR': 240, 'IST-KUL': 640, 'KUL-LHR': 790,
};
const block = (a: City, b: City) => blockMinutes[[a, b].sort().join('-')];
const domestic: City[] = ['RUH', 'JED', 'DMM', 'AHB'];
const hubsFor = (from: City, to: City) => {
  const inside = domestic.includes(from) && domestic.includes(to);
  const list: City[] = inside ? ['RUH', 'JED', 'DMM'] : ['RUH', 'JED', 'DMM', 'DXB', 'CAI', 'IST'];
  const via = (h: City) => block(from, h) + block(h, to);
  return list
    .filter((h) => h !== from && h !== to && (inside || via(h) <= block(from, to) * 1.45))
    .sort((a, b) => via(a) - via(b))
    .slice(0, 2);
};

/** departure slots: 05:35 to 23:45 */
const slots = [335, 410, 505, 640, 850, 975, 1105, 1265, 1425];
const busy: Record<string, number> = { 'JED-RUH': 9, 'DXB-RUH': 8, 'DMM-RUH': 7, 'CAI-RUH': 6 };
const flightCount = (from: City, to: City) => {
  const key = [from, to].sort().join('-');
  return busy[key] ?? 3 + (hash(key) % 3);
};

function buildFlight(from: City, to: City, date: string, i: number): Flight {
  const a = cities[from];
  const b = cities[to];
  const dist = Math.hypot(a.x - b.x, a.y - b.y);
  const seed = hash(`${from}${to}${date}`);
  const count = flightCount(from, to);
  const dep = slots[Math.floor((i * slots.length) / count)];
  const hubs = hubsFor(from, to);
  const hub = i % 3 === 2 ? hubs[(seed + i) % (hubs.length || 1)] : undefined;
  const local = (city: City, elapsed: number) => dep + elapsed + (cities[city].tz - a.tz) * 60;
  const stops: Flight['stops'] = [];
  let total = block(from, to);
  if (hub) {
    const first = block(from, hub);
    const wait = 65 + ((seed >>> i) % 8) * 10;
    stops.push({ city: hub, arrive: local(hub, first), leave: local(hub, first + wait), flown: first });
    total = first + wait + block(hub, to);
  }
  const weekend = [4, 5].includes(new Date(date).getUTCDay()) ? 0.12 : 0;
  const factor = 0.82 + (hash(`${date}${from}${to}`) % 42) / 100 + weekend;
  const demand = [1, 1.14, 0.86, 1.08, 0.94, 1.2, 1.26, 1.05, 0.8][(seed + i) % 9];
  const airline = airlines[(seed + i) % airlines.length];
  return {
    id: `${from}-${to}-${date}-${i}`,
    from,
    to,
    date,
    airline,
    number: `${airline.code} ${200 + ((seed + i * 137) % 700)}`,
    dep,
    duration: total,
    arr: local(to, total),
    stops,
    price: Math.round((115 + dist * 9) * factor * demand * (hub ? 0.85 : 1)),
  };
}

const flightsFor = (from: City, to: City, date: string) => Array.from({ length: flightCount(from, to) }, (_, i) => buildFlight(from, to, date, i));
const cheapest = (from: City, to: City, date: string) => Math.min(...flightsFor(from, to, date).map((f) => f.price));
/** seats left at this fare, shown only when few */
const fewSeats = (id: string) => (hash(id) % 4 === 0 ? 3 + (hash(id) % 5) : 0);

function parseFlight(id: string): Flight | null {
  const [from, to, y, m, d, i] = id.split('-');
  if (!(from in cities) || !(to in cities) || from === to || !(Number(i) < flightCount(from as City, to as City))) return null;
  return buildFlight(from as City, to as City, `${y}-${m}-${d}`, Number(i));
}

const duration = (min: number) => `${Math.floor(min / 60)} س ${min % 60 ? `${min % 60} د` : ''}`.trim();
const nextDay = (f: Flight) => Math.floor(f.arr / 1440);
const stopsLabel = (n: number) => (n === 0 ? 'مباشرة' : 'توقف واحد');
const money = (n: number) => sar(n, 2);
const round2 = (n: number) => Math.round(n * 100) / 100;
const CANCEL_FEE = 150;
/** the fee never exceeds what was paid, so a cheap fare cannot produce a negative refund */
const cancellation = (total: number) => {
  const fee = Math.min(CANCEL_FEE, total);
  return { fee, refund: round2(total - fee) };
};

const cols = ['A', 'B', 'C', 'D', 'E', 'F'];
const rows = Array.from({ length: 18 }, (_, i) => i + 1);
const exitRows = [1, 10];
const seatPrice = (seat: string) => {
  const row = parseInt(seat, 10);
  return exitRows.includes(row) ? 95 : row <= 4 ? 40 : 0;
};
const isTaken = (flight: string, seat: string) => hash(`${flight}:${seat}`) % 100 < 34;
const bagPrice = [0, 120, 210];
const bagLabel = ['حقيبة يد 7 كغ', 'حقيبة يد وحقيبة 23 كغ', 'حقيبة يد وحقيبتان 23 كغ'];
const paxLabel = (i: number, adults: number) => (i < adults ? `بالغ ${i + 1}` : `طفل ${i - adults + 1}`);

const t0 = todayIso();
const seedSearch: Search = { trip: 'one', from: 'RUH', to: 'DXB', date: addDays(t0, 3), back: addDays(t0, 8), adults: 1, children: 0, time: 'any' };
const emptyDraft: Draft = { out: '', back: '', seats: { out: [], back: [] }, travellers: [], phone: '' };
function totals(flights: Flight[], seats: string[][], adults: number, children: number, bags: number[]): Price {
  const adultFare = flights.reduce((sum, f) => sum + f.price, 0);
  const childFare = flights.reduce((sum, f) => sum + round2(f.price * 0.75), 0);
  const seatFees = seats.slice(0, flights.length).reduce((sum, list) => sum + list.reduce((a, seat) => a + (seat ? seatPrice(seat) : 0), 0), 0);
  const luggage = bags.reduce((a, b) => a + bagPrice[b], 0) * flights.length;
  const base = adultFare * adults + childFare * children + seatFees + luggage;
  const vat = round2(base * 0.15);
  return { adults, children, adultFare, childFare, seats: seatFees, luggage, vat, total: round2(base + vat) };
}

const me: Traveller = { name: 'عبدالله بن سعد الحربي', doc: '1083647219', bags: 1 };
const family: Traveller[] = [
  me,
  { name: 'نورة بنت عبدالرحمن آل الشيخ العتيبي', doc: '1074920536', bags: 1 },
  { name: 'سعد بن عبدالله الحربي', doc: 'Z4821907', bags: 0 },
];
function seedTrip(id: string, ref: string, flightIds: string[], seats: string[][], travellers: Traveller[], children = 0, cancelled = false): Trip {
  const price = totals(flightIds.map((f) => parseFlight(f)!), seats, travellers.length - children, children, travellers.map((p) => p.bags));
  return {
    id,
    ref,
    legs: flightIds.map((flight, i) => ({ flight, seats: seats[i] })),
    travellers,
    phone: '0551840372',
    price,
    cancelled: cancelled ? cancellation(price.total) : undefined,
  };
}
const seedTrips = (): Trip[] => [
  seedTrip('trip-jed', 'K7QXM2', [`RUH-JED-${addDays(t0, 9)}-1`], [['12A']], [me]),
  seedTrip('trip-family', 'PD4R9T', [`RUH-CAI-${addDays(t0, 41)}-1`, `CAI-RUH-${addDays(t0, 48)}-3`], [['14A', '14B', '14C'], ['16D', '16E', '16F']], family, 1),
  seedTrip('trip-old', 'W3HN8C', [`RUH-DXB-${addDays(t0, -32)}-0`], [['3C']], [{ name: 'ريم بنت فهد الدوسري', doc: '1096358174', bags: 2 }]),
  seedTrip('trip-cancelled', 'B9TLF5', [`RUH-DMM-${addDays(t0, -6)}-4`], [['8F']], [{ ...me, bags: 0 }], 0, true),
];

/* ───────── لبنات الواجهة ───────── */
function Header({ title, back, children }: { title: string; back?: ReactNode; children?: ReactNode }) {
  return (
    <header className={x.bar}>
      {back}
      <div className={x.barText}>
        <h1>{title}</h1>
        {children}
      </div>
    </header>
  );
}

/** Empty state: what is missing, why, and the way out. */
function Blank({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className={x.blank}>
      <strong>{title}</strong>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}

function BackLink({ to, go }: { to: string; go: () => void }) {
  return (
    <Link to={to} go={go} className={x.backLink}>
      <Icon name="arrowR" size={20} />
      <span className={x.srOnly}>رجوع</span>
    </Link>
  );
}

function Route({ from, to }: { from: City; to: City }) {
  return (
    <span className={x.route}>
      <span>{cities[from].name}</span>
      <Icon name="arrowL" size={16} />
      <span>{cities[to].name}</span>
    </span>
  );
}

/** Route rail drawn to scale: its length is this flight against `longest`, solid parts are time in the air, dashed parts are layovers. */
function FlightLine({ f, longest }: { f: Flight; longest: number }) {
  const stop = f.stops[0];
  const wait = stop ? stop.leave - stop.arrive : 0;
  return (
    <span className={x.line}>
      <span className={x.point}>
        <b>{timeLabel(f.dep)}</b>
        <small>{cities[f.from].name}</small>
      </span>
      <span className={x.path}>
        <span className={x.rail} style={{ width: `${(f.duration / longest) * 100}%` }} aria-hidden="true">
          {stop ? (
            <>
              <i className={x.fly} style={{ flexGrow: stop.flown }} />
              <i className={x.gap} style={{ flexGrow: wait }}>
                <span className={x.mono} dir="ltr">{stop.city}</span>
              </i>
              <i className={x.fly} style={{ flexGrow: f.duration - stop.flown - wait }} />
            </>
          ) : (
            <i className={x.fly} style={{ flexGrow: 1 }} />
          )}
        </span>
        <span className={x.srOnly}>
          المدة {duration(f.duration)}، {stopsLabel(f.stops.length)}
          {stop ? ` في ${cities[stop.city].name}` : ''}
        </span>
      </span>
      <span className={`${x.point} ${x.pointEnd}`}>
        <b>{timeLabel(f.arr)}</b>
        <small>
          {cities[f.to].name}
          {nextDay(f) > 0 && <em className={x.plusDay}>+1 يوم</em>}
        </small>
      </span>
    </span>
  );
}

function Timeline({ f }: { f: Flight }) {
  const last = f.stops[0];
  const points = [
    { city: f.from, at: f.dep, note: last ? `طيران ${duration(last.flown)}` : `طيران ${duration(f.duration)}`, wait: false },
    ...(last
      ? [
          { city: last.city, at: last.arrive, note: `توقف ${duration(last.leave - last.arrive)} في ${cities[last.city].name}`, wait: true },
          { city: last.city, at: last.leave, note: `طيران ${duration(block(last.city, f.to))}`, wait: false },
        ]
      : []),
    { city: f.to, at: f.arr, note: '', wait: false },
  ];
  return (
    <ol className={x.timeline}>
      {points.map((p, i) => (
        <li key={i} className={p.wait ? x.layover : undefined}>
          <div>
            <b>{timeLabel(p.at)}</b>
            {p.at >= 1440 && <em className={x.plusDay}>+1 يوم</em>}
            <span>بتوقيت {cities[p.city].name}</span>
          </div>
          {p.note && <small>{p.note}</small>}
        </li>
      ))}
    </ol>
  );
}

function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <div className={x.stepper} role="group" aria-label={label}>
      <span>{label}</span>
      <button type="button" aria-label={`إنقاص ${label}`} disabled={value <= min} onClick={() => onChange(value - 1)}>
        <Icon name="minus" />
      </button>
      <b aria-live="polite">{value}</b>
      <button type="button" aria-label={`زيادة ${label}`} disabled={value >= max} onClick={() => onChange(value + 1)}>
        <Icon name="plus" />
      </button>
    </div>
  );
}

function PriceCalendar({ from, to, value, onPick }: { from: City; to: City; value: string; onPick: (iso: string) => void }) {
  const days = Array.from({ length: 14 }, (_, i) => {
    const iso = addDays(t0, i + 1);
    return { iso, price: cheapest(from, to, iso) };
  });
  const min = Math.min(...days.map((d) => d.price));
  return (
    <fieldset className={x.section}>
      <legend>أسعار 14 يوماً للبالغ قبل الضريبة</legend>
      <div className={x.fares}>
        {days.map((d) => (
          <button
            type="button"
            key={d.iso}
            className={d.price === min ? x.best : undefined}
            aria-pressed={d.iso === value}
            aria-label={`${gDate(d.iso, { weekday: 'long', day: 'numeric', month: 'long' })}، من ${sar(d.price)}${d.price === min ? '، الأقل' : ''}`}
            onClick={() => onPick(d.iso)}
          >
            <small>{gDate(d.iso, { weekday: 'short' })}</small>
            <span>{Number(d.iso.slice(8))}</span>
            <span className={x.farePrice}>{d.price.toLocaleString('en-US')}</span>
            {d.price === min && <small>الأقل</small>}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/* ───────── صفحة البحث ───────── */
function SearchPage({ initial, onSearch }: { initial: Search; onSearch: (q: Search) => void }) {
  const [q, setQ] = useState(initial);
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const patch = (p: Partial<Search>) => {
    setError('');
    setQ((old) => ({ ...old, ...p }));
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (q.from === q.to) return setError('اختر وجهة مختلفة عن مدينة المغادرة.');
    if (!isDate(q.date) || q.date <= t0) return setError('اختر تاريخ مغادرة بعد اليوم.');
    if (q.trip === 'round' && (!isDate(q.back) || q.back <= q.date)) return setError('تاريخ العودة يجب أن يكون بعد تاريخ المغادرة.');
    run(() => onSearch(q));
  };
  const cityField = (label: string, key: 'from' | 'to') => (
    <label className={x.cityField}>
      <span>{label}</span>
      <select value={q[key]} onChange={(e) => patch({ [key]: e.target.value as City })}>
        {cityCodes.map((c) => (
          <option key={c} value={c}>
            {cities[c].name}
          </option>
        ))}
      </select>
      <small dir="ltr">{q[key]}</small>
    </label>
  );
  return (
    <>
      <Header title="حجز رحلة">
        <p className={x.sub}>
          <Route from={q.from} to={q.to} />
          {isDate(q.date) && <span>{gDate(q.date)}</span>}
        </p>
      </Header>
      <form className={x.body} onSubmit={submit} noValidate>
        <div className={x.toggle} role="group" aria-label="نوع الرحلة">
          <button type="button" aria-pressed={q.trip === 'one'} onClick={() => patch({ trip: 'one' })}>
            ذهاب فقط
          </button>
          <button type="button" aria-pressed={q.trip === 'round'} onClick={() => patch({ trip: 'round' })}>
            ذهاب وعودة
          </button>
        </div>
        <div className={x.cities}>
          {cityField('من', 'from')}
          <button type="button" className={x.swap} aria-label="تبديل المدينتين" onClick={() => patch({ from: q.to, to: q.from })}>
            <Icon name="swap" />
          </button>
          {cityField('إلى', 'to')}
        </div>
        <PriceCalendar
          from={q.from}
          to={q.to}
          value={q.date}
          onPick={(date) => patch({ date, back: isDate(q.back) && q.back > date ? q.back : addDays(date, 5) })}
        />
        <div className={x.dates}>
          <label className={x.field}>
            <span>المغادرة</span>
            <input type="date" min={addDays(t0, 1)} value={q.date} onChange={(e) => patch({ date: e.target.value })} />
          </label>
          {q.trip === 'round' && (
            <label className={x.field}>
              <span>العودة</span>
              <input type="date" min={addDays(isDate(q.date) ? q.date : t0, 1)} value={q.back} onChange={(e) => patch({ back: e.target.value })} />
            </label>
          )}
        </div>
        <div className={x.steppers}>
          <Stepper label="البالغون" value={q.adults} min={1} max={6 - q.children} onChange={(adults) => patch({ adults })} />
          <Stepper label="الأطفال" value={q.children} min={0} max={6 - q.adults} onChange={(children) => patch({ children })} />
        </div>
        <label className={x.field}>
          <span>وقت المغادرة المفضل</span>
          <select value={q.time} onChange={(e) => patch({ time: e.target.value as TimePref })}>
            <option value="any">أي وقت</option>
            {phases.map((p) => (
              <option key={p} value={p}>
                {phaseLabel[p]}
              </option>
            ))}
          </select>
        </label>
        {error && (
          <p className={x.error} role="alert">
            {error}
          </p>
        )}
        <button type="submit" className={x.cta} disabled={pending}>
          {pending ? 'جارٍ البحث' : 'بحث'}
        </button>
      </form>
    </>
  );
}

/* ───────── صفحة النتائج ───────── */
type Sort = 'price' | 'duration' | 'dep';
type StopFilter = 'all' | 'direct' | 'stops';

function ResultsPage({
  search,
  leg,
  selected,
  href,
  go,
  onDetails,
}: {
  search: Search;
  leg: LegKey;
  selected: string;
  href: Href;
  go: Go;
  onDetails: (id: string) => void;
}) {
  const [sort, setSort] = useState<Sort>('price');
  const [stops, setStops] = useState<StopFilter>('all');
  const [time, setTime] = useState<TimePref>(search.time);
  const from = leg === 'out' ? search.from : search.to;
  const to = leg === 'out' ? search.to : search.from;
  const date = leg === 'out' ? search.date : search.back;
  const list = flightsFor(from, to, date)
    .filter((f) => stops === 'all' || (stops === 'direct') === (f.stops.length === 0))
    .filter((f) => time === 'any' || phaseOf(f.dep) === time)
    .sort((a, b) => a[sort] - b[sort]);
  const low = cheapest(from, to, date);
  const longest = Math.max(1, ...list.map((f) => f.duration));
  return (
    <>
      <Header
        title={leg === 'out' ? 'رحلات الذهاب' : 'رحلات العودة'}
        back={<BackLink to={href(leg === 'out' ? 'search' : 'results')} go={() => go(leg === 'out' ? 'search' : 'results')} />}
      >
        <p className={x.sub}>
          <Route from={from} to={to} />
          <span>{gDate(date, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
        </p>
      </Header>
      <div className={x.body}>
        <div className={x.filters}>
          <label>
            <span>الترتيب</span>
            <select value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
              <option value="price">الأقل سعراً</option>
              <option value="duration">الأقصر مدة</option>
              <option value="dep">الأبكر مغادرة</option>
            </select>
          </label>
          <label>
            <span>التوقفات</span>
            <select value={stops} onChange={(e) => setStops(e.target.value as StopFilter)}>
              <option value="all">الكل</option>
              <option value="direct">مباشرة فقط</option>
              <option value="stops">مع توقف</option>
            </select>
          </label>
          <label>
            <span>الوقت</span>
            <select value={time} onChange={(e) => setTime(e.target.value as TimePref)}>
              <option value="any">أي وقت</option>
              {phases.map((p) => (
                <option key={p} value={p}>
                  {phaseLabel[p]}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className={x.count} role="status">
          {list.length} من {flightCount(from, to)} رحلات. السعر للبالغ قبل الضريبة.
        </p>
        {list.length === 0 ? (
          <Blank
            title="لا رحلات بهذه المرشحات"
            hint="وسّع وقت المغادرة أو اسمح بالتوقف."
            action={
              <button type="button" className={x.ghost} onClick={() => (setStops('all'), setTime('any'))}>
                مسح المرشحات
              </button>
            }
          />
        ) : (
          <ul className={x.list}>
            {list.map((f) => (
              <li key={f.id}>
                <button type="button" className={x.flight} aria-pressed={f.id === selected} onClick={() => onDetails(f.id)}>
                  <span className={x.fareRow}>
                    <FlightLine f={f} longest={longest} />
                    <b className={x.price}>{sar(f.price)}</b>
                  </span>
                  <span className={x.meta}>
                    <span>
                      {f.airline.name} <bdi className={x.mono} dir="ltr">{f.number}</bdi>
                    </span>
                    <span>{duration(f.duration)}</span>
                    <span>{stopsLabel(f.stops.length)}</span>
                    {f.price === low && <b>الأرخص</b>}
                    {f.id === selected && <b>مختارة</b>}
                    {fewSeats(f.id) > 0 && <em className={x.few}>بقي {arCount(fewSeats(f.id), 'مقعد', 'مقعدان', 'مقاعد', 'مقعداً')}</em>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

/* ───────── خريطة المقاعد ───────── */
function SeatsPage({
  search,
  draft,
  leg,
  flights,
  href,
  go,
  onSeats,
}: {
  search: Search;
  draft: Draft;
  leg: LegKey;
  flights: Flight[];
  href: Href;
  go: Go;
  onSeats: (leg: LegKey, seats: string[]) => void;
}) {
  const pax = search.adults + search.children;
  const flight = flights[leg === 'out' ? 0 : 1];
  const chosen = draft.seats[leg];
  const [active, setActive] = useState(() => {
    const i = Array.from({ length: pax }, (_, n) => n).find((n) => !chosen[n]);
    return i ?? 0;
  });
  const [note, setNote] = useState('');
  const done = chosen.filter(Boolean).length === pax;

  const assign = (seat: string) => {
    if (exitRows.includes(parseInt(seat, 10)) && active >= search.adults) {
      return setNote('صف مخرج الطوارئ للبالغين فقط.');
    }
    const next = Array.from({ length: pax }, (_, i) => chosen[i] ?? '');
    const holder = next.indexOf(seat);
    if (holder >= 0 && holder !== active) return setNote(`هذا المقعد مختار في حجزك: ${paxLabel(holder, search.adults)}.`);
    next[active] = holder === active ? '' : seat;
    setNote('');
    onSeats(leg, next);
    const empty = next.findIndex((v) => !v);
    if (next[active] && empty >= 0) setActive(empty);
  };
  const auto = () => {
    const free = rows
      .slice(4)
      .filter((r) => r !== 10)
      .flatMap((r) => cols.map((c) => `${r}${c}`))
      .filter((seat) => !isTaken(flight.id, seat) && !chosen.includes(seat));
    onSeats(leg, Array.from({ length: pax }, (_, i) => chosen[i] || free.shift() || ''));
    setNote('');
  };
  const next = () => {
    if (leg === 'out' && flights.length > 1) go('seats', 'back');
    else go('checkout');
  };

  return (
    <>
      <Header
        title={flights.length > 1 ? (leg === 'out' ? 'مقاعد الذهاب' : 'مقاعد العودة') : 'اختر مقعدك'}
        back={<BackLink to={href(leg === 'out' ? 'results' : 'seats')} go={() => go(leg === 'out' ? 'results' : 'seats')} />}
      >
        <p className={x.sub}>
          <Route from={flight.from} to={flight.to} />
          <span>{timeLabel(flight.dep)}</span>
        </p>
      </Header>
      <div className={x.body}>
        <div className={x.people} role="group" aria-label="المسافر الذي تختار له">
          {Array.from({ length: pax }, (_, i) => (
            <button type="button" key={i} aria-pressed={i === active} onClick={() => setActive(i)}>
              {paxLabel(i, search.adults)}: <bdi className={chosen[i] ? x.mono : undefined} dir={chosen[i] ? 'ltr' : undefined}>{chosen[i] || 'بلا مقعد'}</bdi>
            </button>
          ))}
        </div>
        <ul className={x.legend}>
          <li><i /> متاح مجاناً</li>
          <li><i className={x.keyFront} /> مقدمة {sar(40)}</li>
          <li><i className={x.keyExtra} /> مساحة أرجل {sar(95)}</li>
          <li><i className={x.keyTaken}>×</i> محجوز</li>
        </ul>
        <div className={x.cabin}>
          <div className={x.seatRow} aria-hidden="true">
            {cols.map((c, ci) => (
              <span key={c} className={x.cell}>
                {ci === 3 && <span className={x.aisle} />}
                <span className={x.colHead}>{c}</span>
              </span>
            ))}
          </div>
          {rows.map((r) => (
            <div key={r} className={`${x.seatRow} ${exitRows.includes(r) ? x.exitRow : ''}`}>
              {cols.map((c, ci) => {
                const seat = `${r}${c}`;
                const taken = isTaken(flight.id, seat);
                const price = seatPrice(seat);
                const mine = chosen.indexOf(seat);
                return (
                  <span key={c} className={x.cell}>
                    {ci === 3 && <span className={x.aisle} aria-hidden="true">{r}</span>}
                    <button
                      type="button"
                      className={`${x.seat} ${price === 95 ? x.extra : price ? x.front : ''}`}
                      disabled={taken}
                      aria-pressed={mine >= 0}
                      aria-label={`مقعد ${seat}${c === 'A' || c === 'F' ? ' بجانب النافذة' : c === 'C' || c === 'D' ? ' على الممر' : ''}، ${taken ? 'محجوز' : price ? sar(price) : 'مجاني'}${mine >= 0 ? `، مختار: ${paxLabel(mine, search.adults)}` : ''}`}
                      onClick={() => assign(seat)}
                    >
                      {taken ? '×' : mine >= 0 ? mine + 1 : c}
                    </button>
                  </span>
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <div className={x.dock}>
        <p role="status">
          {note || (
            <>
              رسوم المقاعد <b>{sar(chosen.reduce((a, v) => a + (v ? seatPrice(v) : 0), 0))}</b>
            </>
          )}
        </p>
        <div>
          {!done && (
            <button type="button" className={x.ghost} onClick={auto}>
              اختيار تلقائي
            </button>
          )}
          <button type="button" className={x.cta} disabled={!done} onClick={next}>
            {leg === 'out' && flights.length > 1 ? 'مقاعد العودة' : 'بيانات المسافرين'}
          </button>
        </div>
      </div>
    </>
  );
}

/* ───────── المسافرون والدفع ───────── */
function CheckoutPage({
  search,
  draft,
  flights,
  saved,
  href,
  go,
  onDraft,
  onTerms,
  onPaid,
}: {
  search: Search;
  draft: Draft;
  flights: Flight[];
  saved: Traveller[];
  href: Href;
  go: Go;
  onDraft: (p: Partial<Draft>) => void;
  onTerms: () => void;
  onPaid: (travellers: Traveller[], phone: string, price: Price) => void;
}) {
  const pax = search.adults + search.children;
  const list: Traveller[] = Array.from({ length: pax }, (_, i) => draft.travellers[i] ?? { name: '', doc: '', bags: 0 });
  const phone = draft.phone;
  const [method, setMethod] = useState<'card' | 'wallet'>('card');
  const [agree, setAgree] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, run] = usePending();
  const t = totals(flights, [draft.seats.out, draft.seats.back], search.adults, search.children, list.map((p) => p.bags));
  const update = (i: number, p: Partial<Traveller>) => onDraft({ travellers: list.map((v, n) => (n === i ? { ...v, ...p } : v)) });

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const err: Record<string, string> = {};
    list.forEach((p, i) => {
      if (p.name.trim().split(/\s+/).length < 2) err[`name${i}`] = 'اكتب الاسم الأول واسم العائلة.';
      if (!/^[A-Za-z0-9]{6,12}$/.test(p.doc.trim())) err[`doc${i}`] = 'اكتب رقم الهوية أو الجواز من 6 إلى 12 خانة.';
    });
    if (!/^05\d{8}$/.test(phone)) err.phone = 'اكتب رقم جوال من 10 أرقام يبدأ بـ 05.';
    if (!agree) err.agree = 'وافق على شروط الأجرة لإتمام الدفع.';
    setErrors(err);
    if (Object.keys(err).length) {
      const form = e.currentTarget;
      requestAnimationFrame(() => form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    run(() => onPaid(list.map((p) => ({ ...p, name: p.name.trim(), doc: p.doc.trim() })), phone, t), 1400);
  };

  const field = (key: string, label: string, value: string, onChange: (v: string) => void, extra: { inputMode?: 'numeric' | 'tel'; placeholder?: string; autoComplete?: string }) => (
    <label className={x.field}>
      <span>{label}</span>
      <input value={value} aria-invalid={!!errors[key]} onChange={(e) => onChange(e.target.value)} {...extra} />
      {errors[key] && <em className={x.error}>{errors[key]}</em>}
    </label>
  );

  return (
    <>
      <Header title="المسافرون والدفع" back={<BackLink to={href('seats')} go={() => go('seats')} />}>
        <p className={x.sub}>
          <Route from={search.from} to={search.to} />
          <span>{search.trip === 'round' ? 'ذهاب وعودة' : 'ذهاب فقط'}</span>
        </p>
      </Header>
      <form className={x.body} onSubmit={submit} noValidate>
        {list.map((p, i) => (
          <fieldset key={i} className={x.section}>
            <legend>{paxLabel(i, search.adults)}</legend>
            {!p.name && saved.some((v) => !list.some((u) => u.doc === v.doc)) && (
              <div className={x.saved} role="group" aria-label="مسافرون من حجوزات سابقة">
                {saved
                  .filter((v) => !list.some((u) => u.doc === v.doc))
                  .map((v) => (
                    <button type="button" key={v.doc} onClick={() => update(i, { name: v.name, doc: v.doc })}>
                      {v.name}
                    </button>
                  ))}
              </div>
            )}
            {field(`name${i}`, 'الاسم كما في الهوية', p.name, (name) => update(i, { name }), { placeholder: 'كما في الهوية أو الجواز', autoComplete: 'off' })}
            {field(`doc${i}`, 'رقم الهوية أو الجواز', p.doc, (doc) => update(i, { doc }), { placeholder: i < search.adults ? '10 أرقام أو رقم الجواز' : 'رقم الجواز', autoComplete: 'off' })}
            <label className={x.field}>
              <span>الأمتعة لكل اتجاه</span>
              <select value={p.bags} onChange={(e) => update(i, { bags: Number(e.target.value) })}>
                {bagLabel.map((label, n) => (
                  <option key={label} value={n}>
                    {label}
                    {n ? ` (${sar(bagPrice[n])})` : ' (مشمولة)'}
                  </option>
                ))}
              </select>
            </label>
          </fieldset>
        ))}
        {field('phone', 'جوال التواصل', phone, (v) => onDraft({ phone: v.replace(/\D/g, '').slice(0, 10) }), { inputMode: 'tel', placeholder: '05xxxxxxxx' })}
        <fieldset className={x.section}>
          <legend>طريقة الدفع</legend>
          <label className={x.pay}>
            <input type="radio" name="pay" checked={method === 'card'} onChange={() => setMethod('card')} />
            <Icon name="card" />
            <span>
              مدى <bdi dir="ltr">•• 4242</bdi>
            </span>
          </label>
          <label className={x.pay}>
            <input type="radio" name="pay" checked={method === 'wallet'} onChange={() => setMethod('wallet')} />
            <Icon name="wallet" />
            <span dir="ltr">Apple Pay</span>
          </label>
        </fieldset>
        <PriceList price={t} />
        <label className={x.pay}>
          <input type="checkbox" checked={agree} aria-invalid={!!errors.agree} onChange={(e) => setAgree(e.target.checked)} />
          <span>أوافق على شروط الأجرة والإلغاء</span>
        </label>
        <button type="button" className={x.textLink} onClick={onTerms}>
          اقرأ شروط الأجرة والإلغاء
        </button>
        {errors.agree && <p className={x.error}>{errors.agree}</p>}
        {Object.keys(errors).length > 0 && (
          <p className={x.error} role="alert">
            راجع الحقول المشار إليها.
          </p>
        )}
        <button type="submit" className={x.cta} disabled={pending}>
          {pending ? 'جارٍ تأكيد الدفع' : `ادفع ${money(t.total)}`}
        </button>
      </form>
    </>
  );
}

function PriceList({ price: p }: { price: Price }) {
  return (
    <dl className={x.summary}>
      <div><dt>أجرة البالغ × {p.adults}</dt><dd>{money(p.adultFare * p.adults)}</dd></div>
      {p.children > 0 && <div><dt>أجرة الطفل × {p.children}</dt><dd>{money(p.childFare * p.children)}</dd></div>}
      <div><dt>المقاعد</dt><dd>{money(p.seats)}</dd></div>
      <div><dt>الأمتعة</dt><dd>{money(p.luggage)}</dd></div>
      <div><dt>ضريبة القيمة المضافة 15%</dt><dd>{money(p.vat)}</dd></div>
      <div className={x.grand}><dt>الإجمالي شامل الضريبة</dt><dd>{money(p.total)}</dd></div>
    </dl>
  );
}

function Receipt({ trip }: { trip: Trip }) {
  return (
    <section className={x.receipt} aria-label="الإيصال">
      <p>
        رمز الحجز <bdi className={x.mono} dir="ltr">{trip.ref}</bdi>
        {trip.cancelled && <b className={x.void}>ملغى</b>}
      </p>
      <ul>
        {trip.legs.map((l) => {
          const f = parseFlight(l.flight)!;
          return (
            <li key={l.flight}>
              <Route from={f.from} to={f.to} /> {gDate(f.date)} <bdi dir="ltr">{f.number}</bdi>
            </li>
          );
        })}
      </ul>
      <p>{trip.travellers.map((p) => p.name).join('، ')}</p>
      <PriceList price={trip.price} />
      {trip.cancelled && (
        <dl className={x.summary}>
          <div><dt>المدفوع</dt><dd>{money(trip.price.total)}</dd></div>
          <div><dt>رسوم الإلغاء</dt><dd>{money(trip.cancelled.fee)}</dd></div>
          <div className={x.grand}><dt>المسترد</dt><dd>{money(trip.cancelled.refund)}</dd></div>
        </dl>
      )}
      <p>
        الجوال <bdi dir="ltr">{trip.phone}</bdi>
      </p>
      <button type="button" className={x.ghost} onClick={() => window.print()}>
        اطبع الإيصال
      </button>
    </section>
  );
}

const shareText = (trip: Trip) =>
  [
    `رمز الحجز: ${trip.ref}`,
    ...trip.legs.map((l) => {
      const f = parseFlight(l.flight)!;
      return `${f.number} ${cities[f.from].name} إلى ${cities[f.to].name}، ${gDate(f.date, { weekday: 'long', day: 'numeric', month: 'long' })}، الإقلاع ${timeLabel(f.dep)} بتوقيت ${cities[f.from].name}، الوصول ${timeLabel(f.arr)} بتوقيت ${cities[f.to].name}، المقاعد ${l.seats.join(' ')}`;
    }),
    `المسافرون: ${trip.travellers.map((p) => p.name).join('، ')}`,
  ].join('\n');

function downloadIcs(trip: Trip, index: number) {
  const leg = trip.legs[index];
  const f = parseFlight(leg.flight)!;
  const start = Date.parse(`${f.date}T00:00:00Z`) + (f.dep - cities[f.from].tz * 60) * 60000;
  const stamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, '');
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Rihla//AR',
    'BEGIN:VEVENT',
    `UID:${trip.ref}-${index}@rihla.test`,
    `DTSTAMP:${stamp(Date.now())}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(start + f.duration * 60000)}`,
    `SUMMARY:${f.number} ${cities[f.from].name} إلى ${cities[f.to].name}`,
    `DESCRIPTION:رمز الحجز ${trip.ref}، المقاعد ${leg.seats.join(' ')}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${trip.ref}-${index + 1}.ics`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ───────── بطاقة الصعود ───────── */
function CodeArt({ seed }: { seed: string }) {
  return (
    <svg className={x.qr} viewBox="0 0 17 17" role="img" aria-label="رمز الحجز">
      {Array.from({ length: 289 }, (_, i) => hash(`${seed}${i}`) % 2 === 0 && <rect key={i} x={i % 17} y={Math.floor(i / 17)} width="1" height="1" />)}
    </svg>
  );
}

function BoardingPass({ trip }: { trip: Trip }) {
  const [legIndex, setLeg] = useState(0);
  const [who, setWho] = useState(0);
  const leg = trip.legs[legIndex];
  const f = parseFlight(leg.flight)!;
  const person = trip.travellers[who];
  const gate = `${'ABC'[hash(f.id) % 3]}${(hash(f.id) % 18) + 1}`;
  return (
    <>
      {trip.legs.length > 1 && (
        <div className={x.toggle} role="group" aria-label="اتجاه الرحلة">
          {trip.legs.map((l, i) => (
            <button type="button" key={l.flight} aria-pressed={i === legIndex} onClick={() => setLeg(i)}>
              {i === 0 ? 'الذهاب' : 'العودة'}
            </button>
          ))}
        </div>
      )}
      {trip.travellers.length > 1 && (
        <div className={x.people} role="group" aria-label="المسافر">
          {trip.travellers.map((p, i) => (
            <button type="button" key={i} aria-pressed={i === who} onClick={() => setWho(i)}>
              {p.name}
            </button>
          ))}
        </div>
      )}
      <section className={x.pass} aria-label="بطاقة الصعود">
        <div className={x.passHead}>
          <span>{f.airline.name}</span>
          <span className={x.mono} dir="ltr">{f.number}</span>
        </div>
        <div className={x.passRoute}>
          <div>
            <b dir="ltr">{f.from}</b>
            <small>{cities[f.from].name}</small>
          </div>
          <Icon name="arrowL" size={22} />
          <div>
            <b dir="ltr">{f.to}</b>
            <small>{cities[f.to].name}</small>
          </div>
        </div>
        <dl className={x.passGrid}>
          <div className={x.wide}><dt>المسافر</dt><dd>{person.name}</dd></div>
          <div><dt>التاريخ</dt><dd>{gDate(f.date, { day: 'numeric', month: 'short' })}</dd></div>
          <div><dt>المقعد</dt><dd className={x.mono} dir="ltr">{leg.seats[who]}</dd></div>
          <div><dt>الصعود</dt><dd>{timeLabel(f.dep - 40)}</dd></div>
          <div><dt>البوابة</dt><dd className={x.mono} dir="ltr">{gate}</dd></div>
        </dl>
        <div className={x.stub}>
          <CodeArt seed={`${trip.ref}${legIndex}${who}`} />
          <div>
            <small>رمز الحجز</small>
            <b className={x.mono} dir="ltr">{trip.ref}</b>
          </div>
        </div>
      </section>
      <section className={x.section}>
        <h2>خط الرحلة</h2>
        <Timeline f={f} />
        <dl className={x.passGrid}>
          <div><dt>المدة</dt><dd>{duration(f.duration)}</dd></div>
          <div><dt>الأمتعة</dt><dd>{bagLabel[person.bags]}</dd></div>
          <div className={x.wide}><dt>إغلاق البوابة</dt><dd>قبل المغادرة بـ 20 دقيقة</dd></div>
        </dl>
      </section>
    </>
  );
}

/* ───────── رحلاتي ───────── */
function TripsPage({
  trips,
  param,
  href,
  go,
  onCancel,
  onReceipt,
  onCopy,
}: {
  trips: Trip[];
  param: string;
  href: Href;
  go: Go;
  onCancel: (trip: Trip) => void;
  onReceipt: (trip: Trip) => void;
  onCopy: (trip: Trip) => void;
}) {
  const [tab, setTab] = useState<'next' | 'past'>('next');
  const rowsData = trips
    .map((trip) => ({ trip, first: parseFlight(trip.legs[0].flight)!, last: parseFlight(trip.legs[trip.legs.length - 1].flight)! }))
    .sort((a, b) => a.first.date.localeCompare(b.first.date));
  const isNext = (r: (typeof rowsData)[number]) => !r.trip.cancelled && r.last.date >= t0;
  const upcoming = rowsData.filter(isNext);
  if (param) {
    const row = rowsData.find((r) => r.trip.id === param);
    const back = <BackLink to={href('trips')} go={() => go('trips')} />;
    if (!row)
      return (
        <>
          <Header title="الحجز غير موجود" back={back} />
          <Blank
            title="لم نعثر على هذا الحجز"
            hint="ربما أزيل من رحلاتك. افتح رحلاتي واختر حجزاً."
            action={
              <Link to={href('trips')} go={() => go('trips')} className={x.ghost}>
                كل رحلاتي
              </Link>
            }
          />
        </>
      );
    const past = row.last.date < t0;
    const closed = past || !!row.trip.cancelled;
    return (
      <>
        <Header title={row.trip.cancelled ? 'حجز ملغى' : past ? 'رحلة سابقة' : 'بطاقة الصعود'} back={back}>
          <p className={x.sub}>
            <Route from={row.first.from} to={row.first.to} />
            <span>{money(row.trip.price.total)}</span>
          </p>
        </Header>
        <div className={x.body}>
          {closed ? (
            <Receipt trip={row.trip} />
          ) : (
            <>
              <BoardingPass key={row.trip.id} trip={row.trip} />
              <div className={x.actions}>
                <button type="button" className={x.ghost} onClick={() => onCopy(row.trip)}>
                  انسخ للواتساب
                </button>
                {row.trip.legs.map((l, i) => (
                  <button type="button" key={l.flight} className={x.ghost} onClick={() => downloadIcs(row.trip, i)}>
                    أضف للتقويم{row.trip.legs.length > 1 ? (i === 0 ? ': الذهاب' : ': العودة') : ''}
                  </button>
                ))}
              </div>
              <button type="button" className={x.textLink} onClick={() => onReceipt(row.trip)}>
                الإيصال
              </button>
              {row.first.date > t0 && (
                <button type="button" className={x.danger} onClick={() => onCancel(row.trip)}>
                  ألغِ الحجز
                </button>
              )}
            </>
          )}
        </div>
      </>
    );
  }
  const shown = tab === 'next' ? upcoming : rowsData.filter((r) => !isNext(r)).reverse();
  return (
    <>
      <Header title="رحلاتي">
        <p className={x.sub}>
          <span>
            {upcoming[0]
              ? daysBetween(t0, upcoming[0].first.date) > 0
                ? `رحلتك القادمة بعد ${arCount(daysBetween(t0, upcoming[0].first.date), 'يوم واحد', 'يومين', 'أيام', 'يوماً')}`
                : 'رحلتك القادمة اليوم'
              : 'لا رحلات قادمة'}
          </span>
        </p>
      </Header>
      <div className={x.body}>
        <div className={x.toggle} role="group" aria-label="تصفية الحجوزات">
          <button type="button" aria-pressed={tab === 'next'} onClick={() => setTab('next')}>
            القادمة
          </button>
          <button type="button" aria-pressed={tab === 'past'} onClick={() => setTab('past')}>
            السابقة
          </button>
        </div>
        {shown.length === 0 ? (
          <Blank
            title={tab === 'next' ? 'لا حجوزات قادمة' : 'لا رحلات سابقة'}
            action={
              <Link to={href('search')} go={() => go('search')} className={x.ghost}>
                ابحث عن رحلة
              </Link>
            }
          />
        ) : (
          <ul className={x.list}>
            {shown.map(({ trip, first }) => (
              <li key={trip.id}>
                <Link to={href('trips', trip.id)} go={() => go('trips', trip.id)} className={x.flight}>
                  <span className={x.meta}>
                    <bdi className={x.pnr} dir="ltr">{trip.ref}</bdi>
                    <span>{gDate(first.date, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
                    <span>{trip.legs.length > 1 ? 'ذهاب وعودة' : 'ذهاب فقط'}</span>
                    {trip.cancelled && <b className={x.void}>ملغى</b>}
                  </span>
                  <span className={x.fareRow}>
                    <FlightLine f={first} longest={first.duration} />
                    <b className={x.price}>{money(trip.price.total)}</b>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

/* ───────── التطبيق ───────── */
const titles: Record<Page, string> = { search: 'البحث', results: 'النتائج', seats: 'المقاعد', checkout: 'الدفع', trips: 'رحلاتي' };

export default function Rihla() {
  const { page, param, go, href } = useRoute<Page>(ID, pages, 'search');
  useTitle(`رحلة | ${titles[page]}`);
  const [stored, setSearch] = usePersisted<Search>(`${ID}:search`, seedSearch);
  const [draft, setDraft] = usePersisted<Draft>(`${ID}:draft2`, emptyDraft);
  const [trips, setTrips] = usePersisted<Trip[]>(`${ID}:trips2`, seedTrips);
  const [details, setDetails] = useState('');
  const [cancel, setCancel] = useState<Trip | null>(null);
  const [toast, show] = useToast();
  const [receipt, setReceipt] = useState<Trip | null>(null);
  const [terms, setTerms] = useState(false);
  useStartBlank(() => {
    const seeded = new Set(seedTrips().map((t) => t.id));
    setTrips((old) => old.filter((t) => !seeded.has(t.id)));
    setReceipt(null);
    setCancel(null);
  });
  const saved = [...new Map(trips.flatMap((v) => v.travellers).map((p) => [p.doc, p])).values()];

  // a saved search from an earlier day must not point at the past
  const search: Search = stored.date > t0 ? stored : { ...stored, date: seedSearch.date, back: seedSearch.back };
  const round = search.trip === 'round';
  const out = draft.out ? parseFlight(draft.out) : null;
  const back = draft.back ? parseFlight(draft.back) : null;
  const outOk = !!out && out.date === search.date;
  const picked = outOk && (!round || (!!back && back.date === search.back));
  const flights = picked ? (round ? [out!, back!] : [out!]) : [];
  const pax = search.adults + search.children;
  const seated = picked && (['out', 'back'] as LegKey[]).slice(0, flights.length).every((k) => draft.seats[k].filter(Boolean).length === pax);
  const leg: LegKey = param === 'back' && round ? 'back' : 'out';
  const detail = details ? parseFlight(details) : null;

  const choose = (f: Flight) => {
    setDetails('');
    setDraft((d) => ({ ...d, [leg]: f.id, seats: { ...d.seats, [leg]: d[leg] === f.id ? d.seats[leg] : [] } }));
    if (leg === 'out' && round) go('results', 'back');
    else go('seats');
  };
  const paid = (travellers: Traveller[], phone: string, price: Price) => {
    const id = `trip-${uid()}`;
    const trip: Trip = {
      id,
      ref: Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join(''),
      legs: flights.map((f, i) => ({ flight: f.id, seats: draft.seats[i === 0 ? 'out' : 'back'] })),
      travellers,
      phone,
      price,
    };
    setTrips((old) => [...old, trip]);
    setDraft(emptyDraft);
    show('صدرت بطاقة الصعود');
    go('trips', id);
  };

  const blocked = (title: string, hint: string, to: Page, action: string) => (
    <>
      <Header title={title} />
      <Blank
        title={hint}
        action={
          <Link to={href(to)} go={() => go(to)} className={x.ghost}>
            {action}
          </Link>
        }
      />
    </>
  );

  let view: ReactNode;
  const badLegParam = (page === 'results' || page === 'seats') && param !== '' && !(param === 'back' && round);
  if (badLegParam) view = blocked('الصفحة غير موجودة', 'هذا الرابط لا يطابق رحلتك', 'search', 'ابدأ البحث');
  else if (page === 'search')
    view = (
      <SearchPage
        initial={search}
        onSearch={(q) => {
          setSearch(q);
          setDraft((d) => ({ ...emptyDraft, travellers: d.travellers, phone: d.phone }));
          go('results');
        }}
      />
    );
  else if (page === 'results')
    view =
      leg === 'back' && !outOk ? (
        blocked('رحلات العودة', 'اختر رحلة الذهاب أولاً', 'results', 'رحلات الذهاب')
      ) : (
        <ResultsPage key={leg} search={search} leg={leg} selected={draft[leg]} href={href} go={go} onDetails={setDetails} />
      );
  else if (page === 'seats')
    view = picked ? (
      <SeatsPage
        key={leg}
        search={search}
        draft={draft}
        leg={leg}
        flights={flights}
        href={href}
        go={go}
        onSeats={(k, seats) => setDraft((d) => ({ ...d, seats: { ...d.seats, [k]: seats } }))}
      />
    ) : (
      blocked('المقاعد', 'اختر رحلتك قبل المقعد', 'results', 'عرض الرحلات')
    );
  else if (page === 'checkout')
    view = seated ? (
      <CheckoutPage
        search={search}
        draft={draft}
        flights={flights}
        saved={saved}
        href={href}
        go={go}
        onDraft={(p) => setDraft((d) => ({ ...d, ...p }))}
        onTerms={() => setTerms(true)}
        onPaid={paid}
      />
    ) : (
      blocked('الدفع', 'أكمل اختيار الرحلة والمقاعد أولاً', picked ? 'seats' : 'search', picked ? 'اختر المقاعد' : 'ابدأ البحث')
    );
  else view = <TripsPage key={param} trips={trips} param={param} href={href} go={go} onCancel={setCancel}
    onReceipt={setReceipt}
    onCopy={(trip) => {
      const fail = () => show('تعذر النسخ. اسمح بالوصول إلى الحافظة ثم أعد المحاولة.', 'err');
      if (!navigator.clipboard) return fail();
      navigator.clipboard.writeText(shareText(trip)).then(() => show('نُسخت تفاصيل الرحلة'), fail);
    }}
  />;

  const nextCount = trips.filter((v) => !v.cancelled && (parseFlight(v.legs[v.legs.length - 1].flight)?.date ?? '') >= t0).length;
  const tabItems: { id: Page; label: string; icon: IconName; count: number }[] = [
    { id: 'search', label: 'بحث', icon: 'search', count: 0 },
    { id: 'trips', label: 'رحلاتي', icon: 'plane', count: nextCount },
  ];

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      tabs={
        <nav className={x.tabs} aria-label="أقسام التطبيق">
          {tabItems.map((item) => (
            <Link key={item.id} to={href(item.id)} go={() => go(item.id)} current={(page === 'trips') === (item.id === 'trips')} className={x.tab}>
              <Icon name={item.icon} size={18} />
              <span>{item.label}</span>
              {item.count > 0 && <span className={x.tabCount}>{item.count}</span>}
            </Link>
          ))}
        </nav>
      }
      overlay={
        <>
          {detail && page === 'results' && (
            <Sheet title={`${detail.airline.name} ${detail.number}`} onClose={() => setDetails('')}>
              <Timeline f={detail} />
              <p className={x.sheetPrice}>
                <span>أجرة البالغ قبل الضريبة</span>
                <b>{sar(detail.price)}</b>
              </p>
              <button type="button" className={x.cta} onClick={() => choose(detail)}>
                اختر الرحلة
              </button>
            </Sheet>
          )}
          {receipt && page === 'trips' && (
            <Sheet title="الإيصال" onClose={() => setReceipt(null)}>
              <Receipt trip={receipt} />
            </Sheet>
          )}
          {terms && page === 'checkout' && (
            <Sheet title="شروط الأجرة والإلغاء" onClose={() => setTerms(false)}>
              <ul className={x.terms}>
                <li>يغلق إصدار بطاقة الصعود وتسليم الأمتعة قبل الإقلاع بـ 60 دقيقة.</li>
                <li>رسوم الإلغاء 150 ر.س للحجز، ويُسترد الباقي إلى وسيلة الدفع.</li>
                <li>لا إلغاء في يوم السفر أو بعده.</li>
                <li>أجرة الطفل 75% من أجرة البالغ.</li>
                <li>الوزن المسموح: حقيبة يد 7 كغ، وكل حقيبة مشحونة حتى 23 كغ.</li>
                <li>لا يصدر حجز لدى شركة الطيران ولا يُخصم أي مبلغ.</li>
              </ul>
              <button type="button" className={x.cta} onClick={() => setTerms(false)}>
                إغلاق
              </button>
            </Sheet>
          )}
          {cancel && (
            <Dialog title="إلغاء الحجز؟" onClose={() => setCancel(null)}>
              <p>
                الحجز <bdi className={x.mono} dir="ltr">{cancel.ref}</bdi>. المدفوع {money(cancel.price.total)}، رسوم الإلغاء {money(cancellation(cancel.price.total).fee)}، المسترد{' '}
                {money(cancellation(cancel.price.total).refund)}.
              </p>
              <div className={x.actions}>
                <button type="button" className={x.ghost} onClick={() => setCancel(null)}>
                  أبقِ الحجز
                </button>
                <button
                  type="button"
                  className={x.danger}
                  onClick={() => {
                    const cancelled = cancellation(cancel.price.total);
                    setTrips((old) => old.map((v) => (v.id === cancel.id ? { ...v, cancelled } : v)));
                    setCancel(null);
                    show('أُلغي الحجز وسُجل الاسترداد');
                  }}
                >
                  ألغِ الحجز
                </button>
              </div>
            </Dialog>
          )}
          <div className={x.toastHost}>
            <Toast toast={toast} />
          </div>
        </>
      }
    >
      {view}
    </PhoneStage>
  );
}
