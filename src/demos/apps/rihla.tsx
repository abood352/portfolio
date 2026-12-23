import '@fontsource/readex-pro/300.css';
import '@fontsource/readex-pro/400.css';
import '@fontsource/readex-pro/500.css';
import '@fontsource/readex-pro/600.css';
import '@fontsource/readex-pro/700.css';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Empty, PhoneStage, Sheet, TabBar, gDate, arCount, sar, timeLabel, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, daysBetween, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, s, Toast } from '../ui';
import x from './rihla.module.css';

const ID = 'rihla';
const pages = ['search', 'results', 'seats', 'checkout', 'trips'] as const;
type Page = (typeof pages)[number];
type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;

/* ───────── البيانات التجريبية ───────── */
const cities = {
  RUH: { name: 'الرياض', x: 50, y: 50 },
  JED: { name: 'جدة', x: 38, y: 54 },
  DMM: { name: 'الدمام', x: 56, y: 47 },
  AHB: { name: 'أبها', x: 41, y: 63 },
  DXB: { name: 'دبي', x: 68, y: 52 },
  CAI: { name: 'القاهرة', x: 21, y: 34 },
  IST: { name: 'إسطنبول', x: 25, y: 6 },
  LHR: { name: 'لندن', x: -20, y: -8 },
  KUL: { name: 'كوالالمبور', x: 140, y: 82 },
};
type City = keyof typeof cities;
const cityCodes = Object.keys(cities) as City[];

const airlines = [
  { name: 'طيران السدر', code: 'SD' },
  { name: 'خطوط المرجان', code: 'MJ' },
  { name: 'أجنحة الفجر', code: 'FJ' },
  { name: 'طيران الهضبة', code: 'HD' },
];

/** a date input may hold '' or a year Date cannot format */
const isDate = (iso: string) => /^\d{4}-\d{2}-\d{2}$/.test(iso) && !Number.isNaN(Date.parse(iso));

type Phase = 'dawn' | 'day' | 'sunset' | 'night';
type TimePref = 'any' | Phase;
const phaseLabel: Record<Phase, string> = { dawn: 'الفجر', day: 'النهار', sunset: 'الغروب', night: 'الليل' };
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
  stops: { city: City; arrive: number; leave: number }[];
  price: number;
}

const hash = (text: string) => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
};

const templates = [
  { dep: 320, stops: 0, mul: 1 },
  { dep: 525, stops: 0, mul: 1.14 },
  { dep: 750, stops: 1, mul: 0.84 },
  { dep: 1035, stops: 0, mul: 1.22 },
  { dep: 1180, stops: 2, mul: 0.72 },
  { dep: 1355, stops: 1, mul: 0.9 },
];

function buildFlight(from: City, to: City, date: string, i: number): Flight {
  const t = templates[i];
  const a = cities[from];
  const b = cities[to];
  const dist = Math.hypot(a.x - b.x, a.y - b.y);
  const seed = hash(`${from}${to}${date}`);
  const air = Math.round((40 + dist * 3.1) / 5) * 5;
  const hubs = (['DXB', 'JED', 'RUH', 'DMM', 'CAI'] as City[]).filter((c) => c !== from && c !== to);
  const dep = t.dep + ((seed >> i) % 4) * 5;
  const stops: Flight['stops'] = [];
  let clock = dep;
  const segment = Math.round((air * (t.stops ? 1.15 : 1)) / (t.stops + 1) / 5) * 5 + (t.stops ? 25 : 0);
  for (let n = 0; n < t.stops; n++) {
    const arrive = clock + segment;
    const leave = arrive + 70 + (((seed >> (i + n)) % 9) * 10);
    stops.push({ city: hubs[(seed + i + n) % hubs.length], arrive, leave });
    clock = leave;
  }
  const weekend = [4, 5].includes(new Date(date).getUTCDay()) ? 0.12 : 0;
  const factor = 0.82 + (hash(`${date}${from}${to}`) % 42) / 100 + weekend;
  const airline = airlines[(seed + i) % airlines.length];
  return {
    id: `${from}-${to}-${date}-${i}`,
    from,
    to,
    date,
    airline,
    number: `${airline.code} ${200 + ((seed + i * 137) % 700)}`,
    dep,
    duration: clock + segment - dep,
    stops,
    price: Math.round(((115 + dist * 9) * factor * t.mul) / 5) * 5,
  };
}

const flightsFor = (from: City, to: City, date: string) => templates.map((_, i) => buildFlight(from, to, date, i));
const cheapest = (from: City, to: City, date: string) => Math.min(...flightsFor(from, to, date).map((f) => f.price));

function parseFlight(id: string): Flight | null {
  const [from, to, y, m, d, i] = id.split('-');
  if (!(from in cities) || !(to in cities) || !templates[Number(i)]) return null;
  return buildFlight(from as City, to as City, `${y}-${m}-${d}`, Number(i));
}

const duration = (min: number) => `${Math.floor(min / 60)} س ${min % 60 ? `${min % 60} د` : ''}`.trim();
const nextDay = (f: Flight) => Math.floor((f.dep + f.duration) / 1440);
const stopsLabel = (n: number) => (n === 0 ? 'مباشرة' : n === 1 ? 'توقف واحد' : 'توقفان');

const cols = ['A', 'B', 'C', 'D', 'E', 'F'];
const rows = Array.from({ length: 18 }, (_, i) => i + 1);
const exitRows = [1, 10];
const seatPrice = (seat: string) => {
  const row = parseInt(seat, 10);
  return exitRows.includes(row) ? 95 : row <= 4 ? 40 : 0;
};
const isTaken = (flight: string, seat: string) => hash(`${flight}:${seat}`) % 100 < 34;
const bagPrice = [0, 120, 210];
const bagLabel = ['حقيبة يد 7 كغ', 'إضافة حقيبة 23 كغ', 'إضافة حقيبتين 23 كغ'];
const paxLabel = (i: number, adults: number) => (i < adults ? `بالغ ${i + 1}` : `طفل ${i - adults + 1}`);

const t0 = todayIso();
const seedSearch: Search = { trip: 'one', from: 'RUH', to: 'DXB', date: addDays(t0, 3), back: addDays(t0, 8), adults: 1, children: 0, time: 'any' };
const emptyDraft: Draft = { out: '', back: '', seats: { out: [], back: [] } };
const seedTrips = (): Trip[] => [
  {
    id: 'trip-jed',
    ref: 'RH7K2Q',
    legs: [{ flight: `RUH-JED-${addDays(t0, 9)}-1`, seats: ['12A'] }],
    travellers: [{ name: 'عبدالله الحربي', doc: '1098234567', bags: 1 }],
    total: 512,
  },
  {
    id: 'trip-old',
    ref: 'RH3M9D',
    legs: [{ flight: `RUH-DXB-${addDays(t0, -32)}-0`, seats: ['3C'] }],
    travellers: [{ name: 'عبدالله الحربي', doc: '1098234567', bags: 0 }],
    total: 438,
  },
];

function totals(flights: Flight[], draft: Draft, search: Search, bags: number[]) {
  const legKeys: LegKey[] = ['out', 'back'];
  const fare = flights.reduce((sum, f) => sum + f.price * search.adults + Math.round(f.price * 0.75) * search.children, 0);
  const seats = flights.reduce((sum, _, i) => sum + draft.seats[legKeys[i]].reduce((a, seat) => a + seatPrice(seat), 0), 0);
  const luggage = bags.reduce((a, b) => a + bagPrice[b], 0) * flights.length;
  const vat = Math.round((fare + seats + luggage) * 0.15);
  return { fare, seats, luggage, vat, total: fare + seats + luggage + vat };
}

/* ───────── لبنات الواجهة ───────── */
function SkyHeader({ phase, title, back, children }: { phase: Phase; title: string; back?: ReactNode; children?: ReactNode }) {
  return (
    <header className={`${x.sky} ${x[phase]}`}>
      <div className={x.skyTop}>
        {back}
        <h1>{title}</h1>
      </div>
      {children}
      <svg className={x.horizon} viewBox="0 0 400 70" preserveAspectRatio="none" aria-hidden="true">
        <path className={x.arc} d="M20 62 Q200 -18 380 62" />
        <path className={x.ground} d="M0 70V52q60-18 120-4t130 2q80-16 150 0v20z" />
      </svg>
      <span className={x.orb} aria-hidden="true" />
    </header>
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

function FlightLine({ f }: { f: Flight }) {
  return (
    <span className={x.line}>
      <span className={x.point}>
        <b>{timeLabel(f.dep)}</b>
        <small>{cities[f.from].name}</small>
      </span>
      <span className={x.path}>
        <small>{duration(f.duration)}</small>
        <span className={x.track} aria-hidden="true">
          {f.stops.map((st) => (
            <i key={st.arrive} />
          ))}
        </span>
        <small>{stopsLabel(f.stops.length)}</small>
      </span>
      <span className={`${x.point} ${x.pointEnd}`}>
        <b>{timeLabel(f.dep + f.duration)}</b>
        <small>
          {cities[f.to].name}
          {nextDay(f) > 0 && <em className={x.plusDay}>+1 يوم</em>}
        </small>
      </span>
    </span>
  );
}

function Timeline({ f }: { f: Flight }) {
  const points = [
    { city: f.from, at: f.dep, wait: 0 },
    ...f.stops.flatMap((st) => [
      { city: st.city, at: st.arrive, wait: st.leave - st.arrive },
      { city: st.city, at: st.leave, wait: 0 },
    ]),
    { city: f.to, at: f.dep + f.duration, wait: 0 },
  ];
  return (
    <ol className={x.timeline}>
      {points.map((p, i) => (
        <li key={i} className={p.wait ? x.layover : undefined}>
          <div>
            <b>{timeLabel(p.at)}</b>
            {p.at >= 1440 && <em className={x.plusDay}>+1 يوم</em>}
            <span>{cities[p.city].name}</span>
          </div>
          {i < points.length - 1 && (
            <small>{p.wait ? `انتظار ${duration(p.wait)} في ${cities[p.city].name}` : `طيران ${duration(points[i + 1].at - p.at)}`}</small>
          )}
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
      <b className={s.num} aria-live="polite">{value}</b>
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
  const max = Math.max(...days.map((d) => d.price));
  const best = days.find((d) => d.price === min)!;
  return (
    <fieldset className={x.calendar}>
      <legend>أرخص يوم للمغادرة</legend>
      <div className={x.bars}>
        {days.map((d) => (
          <button
            type="button"
            key={d.iso}
            className={d.price === min ? x.best : undefined}
            aria-pressed={d.iso === value}
            aria-label={`${gDate(d.iso, { weekday: 'long', day: 'numeric', month: 'long' })}، من ${sar(d.price)}${d.price === min ? '، الأرخص' : ''}`}
            onClick={() => onPick(d.iso)}
          >
            <span className={x.barPrice}>{d.price.toLocaleString('en-US')}</span>
            <i style={{ height: `${28 + ((d.price - min) / (max - min || 1)) * 56}px` }} />
            <b>{Number(d.iso.slice(8))}</b>
            <small>{gDate(d.iso, { weekday: 'narrow' })}</small>
          </button>
        ))}
      </div>
      <p>
        الأرخص <b>{gDate(best.iso)}</b> بسعر <b>{sar(min)}</b> للبالغ
      </p>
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
      <SkyHeader phase={q.time === 'any' ? 'sunset' : q.time} title="إلى أين رحلتك؟">
        <p className={x.skySub}>
          <Route from={q.from} to={q.to} />
          {isDate(q.date) && <span>{gDate(q.date)}</span>}
        </p>
      </SkyHeader>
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
          <label className={s.field}>
            <span>المغادرة</span>
            <input className={s.input} type="date" min={addDays(t0, 1)} value={q.date} onChange={(e) => patch({ date: e.target.value })} />
          </label>
          {q.trip === 'round' && (
            <label className={s.field}>
              <span>العودة</span>
              <input className={s.input} type="date" min={addDays(isDate(q.date) ? q.date : t0, 1)} value={q.back} onChange={(e) => patch({ back: e.target.value })} />
            </label>
          )}
        </div>
        <div className={x.card}>
          <Stepper label="البالغون" value={q.adults} min={1} max={6 - q.children} onChange={(adults) => patch({ adults })} />
          <Stepper label="الأطفال" value={q.children} min={0} max={6 - q.adults} onChange={(children) => patch({ children })} />
        </div>
        <fieldset className={x.group}>
          <legend>وقت المغادرة المفضل</legend>
          <div className={x.chips}>
            {(['any', ...phases] as TimePref[]).map((p) => (
              <button type="button" key={p} aria-pressed={q.time === p} onClick={() => patch({ time: p })}>
                {p === 'any' ? 'أي وقت' : phaseLabel[p]}
              </button>
            ))}
          </div>
        </fieldset>
        {error && (
          <p className={x.error} role="alert">
            {error}
          </p>
        )}
        <button type="submit" className={x.cta} disabled={pending}>
          {pending ? 'جارٍ البحث عن الرحلات' : 'اعرض الرحلات'}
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
  return (
    <>
      <SkyHeader
        phase={time === 'any' ? 'day' : time}
        title={leg === 'out' ? 'رحلات الذهاب' : 'رحلات العودة'}
        back={<BackLink to={href(leg === 'out' ? 'search' : 'results')} go={() => go(leg === 'out' ? 'search' : 'results')} />}
      >
        <p className={x.skySub}>
          <Route from={from} to={to} />
          <span>{gDate(date, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
        </p>
      </SkyHeader>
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
          <span className={s.num}>{list.length}</span> من <span className={s.num}>{templates.length}</span> رحلات
        </p>
        {list.length === 0 ? (
          <Empty
            icon="plane"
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
                  <span className={x.flightHead}>
                    <span>
                      {f.airline.name} <bdi dir="ltr">{f.number}</bdi>
                    </span>
                    {f.price === low && <em className={x.badge}>الأرخص</em>}
                    {f.id === selected && <em className={x.badge}>مختارة</em>}
                  </span>
                  <FlightLine f={f} />
                  <span className={x.flightFoot}>
                    <span>التفاصيل والاختيار</span>
                    <b>{sar(f.price)}</b>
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
    if (holder >= 0 && holder !== active) return setNote(`المقعد محجوز لـ${paxLabel(holder, search.adults)} في حجزك.`);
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
      <SkyHeader
        phase={phaseOf(flight.dep)}
        title={flights.length > 1 ? (leg === 'out' ? 'مقاعد الذهاب' : 'مقاعد العودة') : 'اختر مقعدك'}
        back={<BackLink to={href(leg === 'out' ? 'results' : 'seats')} go={() => go(leg === 'out' ? 'results' : 'seats')} />}
      >
        <p className={x.skySub}>
          <Route from={flight.from} to={flight.to} />
          <span>{timeLabel(flight.dep)}</span>
        </p>
      </SkyHeader>
      <div className={x.body}>
        <div className={x.chips} role="group" aria-label="المسافر الذي تختار له">
          {Array.from({ length: pax }, (_, i) => (
            <button type="button" key={i} aria-pressed={i === active} onClick={() => setActive(i)}>
              {paxLabel(i, search.adults)}: <bdi dir="ltr">{chosen[i] || 'بلا مقعد'}</bdi>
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
          {rows.map((r) => (
            <div key={r} className={`${x.seatRow} ${exitRows.includes(r) ? x.exitRow : ''}`}>
              {cols.map((c, ci) => {
                const seat = `${r}${c}`;
                const taken = isTaken(flight.id, seat);
                const price = seatPrice(seat);
                const mine = chosen.indexOf(seat);
                return (
                  <span key={c} className={x.cell}>
                    {ci === 3 && <span className={`${x.aisle} ${s.num}`} aria-hidden="true">{r}</span>}
                    <button
                      type="button"
                      className={`${x.seat} ${price === 95 ? x.extra : price ? x.front : ''}`}
                      disabled={taken}
                      aria-pressed={mine >= 0}
                      aria-label={`مقعد ${seat}${c === 'A' || c === 'F' ? ' بجانب النافذة' : c === 'C' || c === 'D' ? ' على الممر' : ''}، ${taken ? 'محجوز' : price ? sar(price) : 'مجاني'}${mine >= 0 ? `، اختير لـ${paxLabel(mine, search.adults)}` : ''}`}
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
  href,
  go,
  onPaid,
}: {
  search: Search;
  draft: Draft;
  flights: Flight[];
  href: Href;
  go: Go;
  onPaid: (travellers: Traveller[], total: number) => void;
}) {
  const pax = search.adults + search.children;
  const [list, setList] = useState<Traveller[]>(() => Array.from({ length: pax }, () => ({ name: '', doc: '', bags: 0 })));
  const [phone, setPhone] = useState('');
  const [method, setMethod] = useState<'card' | 'wallet'>('card');
  const [agree, setAgree] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, run] = usePending();
  const t = totals(flights, draft, search, list.map((p) => p.bags));
  const update = (i: number, p: Partial<Traveller>) => setList((old) => old.map((v, n) => (n === i ? { ...v, ...p } : v)));

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const err: Record<string, string> = {};
    list.forEach((p, i) => {
      if (p.name.trim().split(/\s+/).length < 2) err[`name${i}`] = 'اكتب الاسم الأول واسم العائلة.';
      if (!/^[A-Za-z0-9]{6,12}$/.test(p.doc.trim())) err[`doc${i}`] = 'رقم الهوية أو الجواز من 6 إلى 12 خانة.';
    });
    if (!/^05\d{8}$/.test(phone)) err.phone = 'رقم الجوال 10 أرقام ويبدأ بـ 05.';
    if (!agree) err.agree = 'وافق على شروط الأجرة لإتمام الدفع.';
    setErrors(err);
    if (Object.keys(err).length) {
      const form = e.currentTarget;
      requestAnimationFrame(() => form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    run(() => onPaid(list.map((p) => ({ ...p, name: p.name.trim(), doc: p.doc.trim() })), t.total), 1400);
  };

  const field = (key: string, label: string, value: string, onChange: (v: string) => void, extra: { inputMode?: 'numeric' | 'tel'; placeholder?: string; autoComplete?: string }) => (
    <label className={s.field}>
      <span>{label}</span>
      <input className={s.input} value={value} aria-invalid={!!errors[key]} onChange={(e) => onChange(e.target.value)} {...extra} />
      {errors[key] && <em className={x.error}>{errors[key]}</em>}
    </label>
  );

  return (
    <>
      <SkyHeader phase={phaseOf(flights[0].dep)} title="المسافرون والدفع" back={<BackLink to={href('seats')} go={() => go('seats')} />}>
        <p className={x.skySub}>
          <Route from={search.from} to={search.to} />
          <span>{search.trip === 'round' ? 'ذهاب وعودة' : 'ذهاب فقط'}</span>
        </p>
      </SkyHeader>
      <form className={x.body} onSubmit={submit} noValidate>
        {list.map((p, i) => (
          <fieldset key={i} className={x.card}>
            <legend>{paxLabel(i, search.adults)}</legend>
            {field(`name${i}`, 'الاسم كما في الهوية', p.name, (name) => update(i, { name }), { placeholder: 'سارة القحطاني', autoComplete: 'off' })}
            {field(`doc${i}`, 'رقم الهوية أو الجواز', p.doc, (doc) => update(i, { doc }), { placeholder: 'رقم تجريبي', autoComplete: 'off' })}
            <label className={s.field}>
              <span>الأمتعة لكل اتجاه</span>
              <select className={s.input} value={p.bags} onChange={(e) => update(i, { bags: Number(e.target.value) })}>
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
        {field('phone', 'جوال التواصل', phone, (v) => setPhone(v.replace(/\D/g, '').slice(0, 10)), { inputMode: 'tel', placeholder: '05xxxxxxxx' })}
        <fieldset className={x.card}>
          <legend>طريقة الدفع (محاكاة)</legend>
          <label className={x.pay}>
            <input type="radio" name="pay" checked={method === 'card'} onChange={() => setMethod('card')} />
            <Icon name="card" />
            <span>
              بطاقة تجريبية تنتهي بـ <bdi>4242</bdi>
            </span>
          </label>
          <label className={x.pay}>
            <input type="radio" name="pay" checked={method === 'wallet'} onChange={() => setMethod('wallet')} />
            <Icon name="wallet" />
            <span>محفظة رحلة التجريبية</span>
          </label>
        </fieldset>
        <dl className={x.summary}>
          <div><dt>الأجرة</dt><dd>{sar(t.fare)}</dd></div>
          <div><dt>المقاعد</dt><dd>{sar(t.seats)}</dd></div>
          <div><dt>الأمتعة</dt><dd>{sar(t.luggage)}</dd></div>
          <div><dt>ضريبة القيمة المضافة 15%</dt><dd>{sar(t.vat)}</dd></div>
          <div className={x.grand}><dt>الإجمالي</dt><dd>{sar(t.total)}</dd></div>
        </dl>
        <label className={x.pay}>
          <input type="checkbox" checked={agree} aria-invalid={!!errors.agree} onChange={(e) => setAgree(e.target.checked)} />
          <span>أوافق على شروط الأجرة والإلغاء</span>
        </label>
        {errors.agree && <p className={x.error}>{errors.agree}</p>}
        {Object.keys(errors).length > 0 && (
          <p className={x.error} role="alert">
            راجع الحقول المشار إليها.
          </p>
        )}
        <button type="submit" className={x.cta} disabled={pending}>
          {pending ? 'جارٍ تأكيد الدفع' : `ادفع ${sar(t.total)}`}
        </button>
      </form>
    </>
  );
}

/* ───────── بطاقة الصعود ───────── */
function CodeArt({ seed }: { seed: string }) {
  return (
    <svg className={x.code} viewBox="0 0 17 17" role="img" aria-label="رمز توضيحي غير قابل للمسح">
      {Array.from({ length: 289 }, (_, i) => hash(`${seed}${i}`) % 2 === 0 && <rect key={i} x={i % 17} y={Math.floor(i / 17)} width="1" height="1" />)}
    </svg>
  );
}

function BoardingPass({ trip }: { trip: Trip }) {
  const [legIndex, setLeg] = useState(0);
  const [who, setWho] = useState(0);
  const [flipped, setFlipped] = useState(false);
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
        <div className={x.chips} role="group" aria-label="المسافر">
          {trip.travellers.map((p, i) => (
            <button type="button" key={i} aria-pressed={i === who} onClick={() => setWho(i)}>
              {p.name}
            </button>
          ))}
        </div>
      )}
      <div className={x.flipper}>
        <div className={`${x.flipInner} ${flipped ? x.flipped : ''}`}>
          <section className={x.pass} inert={flipped} aria-label="وجه بطاقة الصعود">
            <div className={`${x.passHead} ${x[phaseOf(f.dep)]}`}>
              <span>{f.airline.name}</span>
              <span dir="ltr">{f.number}</span>
            </div>
            <div className={x.passRoute}>
              <div>
                <b dir="ltr">{f.from}</b>
                <small>{cities[f.from].name}</small>
              </div>
              <Icon name="arrowL" size={28} />
              <div>
                <b dir="ltr">{f.to}</b>
                <small>{cities[f.to].name}</small>
              </div>
            </div>
            <dl className={x.passGrid}>
              <div className={x.wide}><dt>المسافر</dt><dd>{person.name}</dd></div>
              <div><dt>التاريخ</dt><dd>{gDate(f.date, { day: 'numeric', month: 'short' })}</dd></div>
              <div><dt>المقعد</dt><dd dir="ltr">{leg.seats[who]}</dd></div>
              <div><dt>الصعود</dt><dd>{timeLabel((f.dep + 1400) % 1440)}</dd></div>
              <div><dt>البوابة</dt><dd dir="ltr">{gate}</dd></div>
            </dl>
            <div className={x.stub}>
              <CodeArt seed={`${trip.ref}${legIndex}${who}`} />
              <div>
                <small>رمز الحجز</small>
                <b dir="ltr">{trip.ref}</b>
              </div>
            </div>
          </section>
          <section className={`${x.pass} ${x.passBack}`} inert={!flipped} aria-label="تفاصيل الرحلة">
            <h2>خط الرحلة</h2>
            <Timeline f={f} />
            <dl className={x.passGrid}>
              <div><dt>المدة</dt><dd>{duration(f.duration)}</dd></div>
              <div><dt>الأمتعة</dt><dd>{bagLabel[person.bags].replace('إضافة ', '')}</dd></div>
              <div className={x.wide}><dt>إغلاق البوابة</dt><dd>قبل المغادرة بـ <span className={s.num}>20</span> دقيقة</dd></div>
            </dl>
          </section>
        </div>
      </div>
      <button type="button" className={x.ghost} aria-pressed={flipped} onClick={() => setFlipped(!flipped)}>
        <Icon name="refresh" />
        {flipped ? 'العودة إلى البطاقة' : 'اقلب البطاقة للتفاصيل'}
      </button>
    </>
  );
}

/* ───────── رحلاتي ───────── */
function TripsPage({ trips, param, href, go, onCancel }: { trips: Trip[]; param: string; href: Href; go: Go; onCancel: (trip: Trip) => void }) {
  const [tab, setTab] = useState<'next' | 'past'>('next');
  const rowsData = trips
    .map((trip) => ({ trip, first: parseFlight(trip.legs[0].flight)!, last: parseFlight(trip.legs[trip.legs.length - 1].flight)! }))
    .sort((a, b) => a.first.date.localeCompare(b.first.date));
  const upcoming = rowsData.filter((r) => r.last.date >= t0);
  if (param) {
    const row = rowsData.find((r) => r.trip.id === param);
    const back = <BackLink to={href('trips')} go={() => go('trips')} />;
    if (!row)
      return (
        <>
          <SkyHeader phase="night" title="الحجز غير موجود" back={back} />
          <Empty
            icon="alert"
            title="لم نعثر على هذا الحجز"
            hint="ربما أُلغي أو أعيدت بيانات النموذج."
            action={
              <Link to={href('trips')} go={() => go('trips')} className={x.ghost}>
                كل رحلاتي
              </Link>
            }
          />
        </>
      );
    const past = row.last.date < t0;
    return (
      <>
        <SkyHeader phase={phaseOf(row.first.dep)} title={past ? 'رحلة سابقة' : 'بطاقة الصعود'} back={back}>
          <p className={x.skySub}>
            <Route from={row.first.from} to={row.first.to} />
            <span>{sar(row.trip.total)}</span>
          </p>
        </SkyHeader>
        <div className={x.body}>
          <BoardingPass key={row.trip.id} trip={row.trip} />
          {!past && (
            <button type="button" className={x.danger} onClick={() => onCancel(row.trip)}>
              إلغاء الحجز
            </button>
          )}
        </div>
      </>
    );
  }
  const shown = tab === 'next' ? upcoming : rowsData.filter((r) => r.last.date < t0).reverse();
  return (
    <>
      <SkyHeader phase={upcoming[0] ? phaseOf(upcoming[0].first.dep) : 'night'} title="رحلاتي">
        <p className={x.skySub}>
          <span>
            {upcoming[0]
              ? daysBetween(t0, upcoming[0].first.date) > 0
                ? `رحلتك القادمة بعد ${arCount(daysBetween(t0, upcoming[0].first.date), 'يوم واحد', 'يومين', 'أيام', 'يوماً')}`
                : 'رحلتك القادمة اليوم'
              : 'لا رحلات قادمة'}
          </span>
        </p>
      </SkyHeader>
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
          <Empty
            icon="plane"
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
                  <span className={x.flightHead}>
                    <span>{gDate(first.date, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
                    <bdi dir="ltr">{trip.ref}</bdi>
                  </span>
                  <FlightLine f={first} />
                  <span className={x.flightFoot}>
                    <span>{trip.legs.length > 1 ? 'ذهاب وعودة' : 'ذهاب فقط'}</span>
                    <b>{sar(trip.total)}</b>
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
  useTitle(`${titles[page]} — رحلة`);
  const [stored, setSearch] = usePersisted<Search>(`${ID}:search`, seedSearch);
  const [draft, setDraft] = usePersisted<Draft>(`${ID}:draft`, emptyDraft);
  const [trips, setTrips] = usePersisted<Trip[]>(`${ID}:trips`, seedTrips);
  const [details, setDetails] = useState('');
  const [cancel, setCancel] = useState<Trip | null>(null);
  const [toast, show] = useToast();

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
  const paid = (travellers: Traveller[], total: number) => {
    const id = `trip-${uid()}`;
    const trip: Trip = {
      id,
      ref: `RH${uid().slice(0, 4).toUpperCase()}`,
      legs: flights.map((f, i) => ({ flight: f.id, seats: draft.seats[i === 0 ? 'out' : 'back'] })),
      travellers,
      total,
    };
    setTrips((old) => [...old, trip]);
    setDraft(emptyDraft);
    show('تم الدفع التجريبي وإصدار بطاقة الصعود');
    go('trips', id);
  };

  const blocked = (title: string, hint: string, to: Page, action: string) => (
    <>
      <SkyHeader phase="night" title={title} />
      <Empty
        icon="compass"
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
          setDraft(emptyDraft);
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
      <CheckoutPage search={search} draft={draft} flights={flights} href={href} go={go} onPaid={paid} />
    ) : (
      blocked('الدفع', 'أكمل اختيار الرحلة والمقاعد أولاً', picked ? 'seats' : 'search', picked ? 'اختر المقاعد' : 'ابدأ البحث')
    );
  else view = <TripsPage key={param} trips={trips} param={param} href={href} go={go} onCancel={setCancel} />;

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      aside={
        <div className={x.brand}>
          <p className={x.logo}>رحلة</p>
          <p className={x.tagline}>من البحث إلى بطاقة الصعود، وسماء الشاشة تتبع ساعة إقلاعك.</p>
          <ul>
            <li>تقويم يكشف أرخص يوم قبل أن تبحث</li>
            <li>خط زمني واضح للتوقفات واليوم التالي</li>
            <li>خريطة مقاعد وبطاقة صعود تقلبها</li>
          </ul>
        </div>
      }
      tabs={
        <TabBar<Page>
          items={[
            { id: 'search', label: 'ابحث', icon: 'search' },
            { id: 'trips', label: 'رحلاتي', icon: 'plane', count: trips.filter((t) => (parseFlight(t.legs[t.legs.length - 1].flight)?.date ?? '') >= t0).length },
          ]}
          current={page === 'trips' ? 'trips' : 'search'}
          href={href}
          go={go}
        />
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
                اختر هذه الرحلة
              </button>
            </Sheet>
          )}
          {cancel && (
            <Dialog title="إلغاء الحجز؟" onClose={() => setCancel(null)}>
              <p>
                سيُحذف الحجز <bdi dir="ltr">{cancel.ref}</bdi> وبطاقات صعوده من رحلاتك. لا يمكن التراجع.
              </p>
              <div className={s.row}>
                <button
                  type="button"
                  className={x.danger}
                  onClick={() => {
                    setTrips((old) => old.filter((t) => t.id !== cancel.id));
                    setCancel(null);
                    show('أُلغي الحجز');
                    go('trips');
                  }}
                >
                  نعم، ألغِ الحجز
                </button>
                <button type="button" className={x.ghost} onClick={() => setCancel(null)}>
                  إبقاء الحجز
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
