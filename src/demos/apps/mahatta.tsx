import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/500.css';
import '@fontsource/tajawal/700.css';
import '@fontsource/tajawal/800.css';
import '@fontsource/reem-kufi/600.css';
import { useState, type FormEvent } from 'react';
import x from './mahatta.module.css';
import { Empty, PhoneStage, Sheet, TabBar, arCount, gDate, sar, timeLabel, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';

const PAGES = ['search', 'trips', 'seats', 'passengers', 'tickets'] as const;
type Page = (typeof PAGES)[number];
type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;

/* ───────── network ───────── */
type CityId = 'ruh' | 'dmm' | 'jed' | 'mkh' | 'med' | 'tif' | 'ahb' | 'bur';
type Mode = 'bus' | 'train';
type Klass = 'eco' | 'biz';
type Group = 'solo' | 'family';

const CITIES: { id: CityId; name: string; station: string; x: number; y: number }[] = [
  { id: 'ruh', name: 'الرياض', station: 'محطة العليا', x: 870, y: 470 },
  { id: 'dmm', name: 'الدمام', station: 'محطة الكورنيش', x: 1250, y: 380 },
  { id: 'bur', name: 'بريدة', station: 'محطة النخيل', x: 620, y: 330 },
  { id: 'med', name: 'المدينة المنورة', station: 'محطة قباء', x: 160, y: 370 },
  { id: 'jed', name: 'جدة', station: 'محطة البلد', x: 80, y: 690 },
  { id: 'mkh', name: 'مكة المكرمة', station: 'محطة العزيزية', x: 150, y: 710 },
  { id: 'tif', name: 'الطائف', station: 'محطة الهدا', x: 220, y: 730 },
  { id: 'ahb', name: 'أبها', station: 'محطة السودة', x: 400, y: 1020 },
];
const cityOf = (id: string) => CITIES.find((c) => c.id === id);

const MODES: Record<Mode, { label: string; speed: number; rate: number; slots: number[] }> = {
  bus: { label: 'حافلة', speed: 88, rate: 0.17, slots: [360, 570, 795, 1020, 1350] },
  train: { label: 'قطار', speed: 170, rate: 0.26, slots: [420, 720, 960, 1200] },
};
const CLASSES: Record<Klass, { label: string; factor: number; perks: string }> = {
  eco: { label: 'الاقتصادية', factor: 1, perks: 'مقعدان على كل جانب، منفذ شحن' },
  biz: { label: 'رجال الأعمال', factor: 1.6, perks: 'مقعد أعرض، وجبة خفيفة، صف فردي' },
};

function hash(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

interface Trip {
  id: string;
  from: CityId;
  to: CityId;
  date: string;
  mode: Mode;
  index: number;
  klass: Klass;
  code: string;
  depart: number;
  duration: number;
  price: number;
}

const kmBetween = (a: CityId, b: CityId) => {
  const p = cityOf(a)!;
  const q = cityOf(b)!;
  return Math.round(Math.hypot(p.x - q.x, p.y - q.y) * 1.08 + 15);
};

function buildTrip(from: CityId, to: CityId, date: string, mode: Mode, index: number, klass: Klass): Trip {
  const m = MODES[mode];
  const km = kmBetween(from, to);
  const h = hash(`${from}${to}${mode}${index}`);
  const duration = Math.round(((km / m.speed) * 60 + (h % 5) * 5) / 5) * 5;
  const peak = index === 1 || index === 2 ? 1.08 : 1;
  const price = Math.max(25, Math.round((km * m.rate * peak * CLASSES[klass].factor) / 5) * 5);
  const code = `${mode === 'bus' ? 'ح' : 'ق'}-${100 + (h % 800)}`;
  return { id: [from, to, date, mode, index, klass].join('.'), from, to, date, mode, index, klass, code, depart: m.slots[index], duration, price };
}

const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

function parseTrip(id: string): Trip | null {
  const [from, to, date, mode, index, klass] = id.split('.');
  if (!cityOf(from) || !cityOf(to) || from === to) return null;
  if (!isDate(date ?? '') || (mode !== 'bus' && mode !== 'train')) return null;
  const i = Number(index);
  if (!Number.isInteger(i) || i < 0 || i >= MODES[mode].slots.length || (klass !== 'eco' && klass !== 'biz')) return null;
  return buildTrip(from as CityId, to as CityId, date, mode, i, klass);
}

/** hours from now until the trip leaves (negative once it has left) */
const hoursLeft = (t: Trip) => (new Date(`${t.date}T00:00:00`).getTime() + t.depart * 60_000 - Date.now()) / 3_600_000;
const arrive = (t: Trip) => timeLabel((t.depart + t.duration) % 1440);
const span = (min: number) => `${Math.floor(min / 60)} س ${min % 60 ? `${min % 60} د` : ''}`.trim();
const day = (iso: string) => gDate(iso, { weekday: 'long', day: 'numeric', month: 'long' });

/* ───────── seats ───────── */
const LETTERS = { A: 'أ', B: 'ب', C: 'ج', D: 'د' } as const;
type Letter = keyof typeof LETTERS;
interface Row {
  n: number;
  klass: Klass;
  family: boolean;
  letters: Letter[];
}

function rowsOf(mode: Mode): Row[] {
  const total = mode === 'bus' ? 11 : 12;
  const bizRows = mode === 'bus' ? 2 : 3;
  const familyFrom = mode === 'bus' ? 8 : 9;
  return Array.from({ length: total }, (_, i) => {
    const n = i + 1;
    const biz = n <= bizRows;
    return { n, klass: biz ? 'biz' : 'eco', family: n >= familyFrom, letters: biz ? ['A', 'C', 'D'] : ['A', 'B', 'C', 'D'] };
  });
}

const seatLabel = (id: string) => `${id.slice(0, -1)}${LETTERS[id.slice(-1) as Letter]}`;
const tripKey = (t: Trip) => [t.from, t.to, t.date, t.mode, t.index].join('.');
const preTaken = (t: Trip, seat: string) => hash(`${tripKey(t)}:${seat}`) % 10 < 3;

/** why a seat cannot be picked, or null when it is open */
function blockOf(t: Trip, row: Row, seat: string, group: Group, booked: Set<string>) {
  if (preTaken(t, seat) || booked.has(seat)) return 'محجوز';
  if (row.klass !== t.klass) return `درجة ${CLASSES[row.klass].label}`;
  if (row.klass === 'eco' && row.family && group !== 'family') return 'قسم العائلات';
  if (row.klass === 'eco' && !row.family && group === 'family') return 'قسم الأفراد';
  return null;
}

/* ───────── bookings ───────── */
interface Passenger {
  seat: string;
  name: string;
  doc: string;
  child: boolean;
}
interface Booking {
  no: string;
  tripId: string;
  group: Group;
  passengers: Passenger[];
  phone: string;
  total: number;
  cancelled: boolean;
  refund: number;
}
interface Query {
  from: CityId;
  to: CityId;
  date: string;
  mode: Mode;
  group: Group;
  count: number;
}
interface Draft {
  tripId: string;
  seats: string[];
}

const seedQuery = (): Query => ({ from: 'ruh', to: 'dmm', date: addDays(todayIso(), 1), mode: 'bus', group: 'solo', count: 1 });

function seedBookings(): Booking[] {
  const next = buildTrip('ruh', 'dmm', addDays(todayIso(), 3), 'train', 2, 'eco');
  const old = buildTrip('jed', 'med', addDays(todayIso(), -9), 'bus', 1, 'eco');
  return [
    { no: 'MH-48213', tripId: next.id, group: 'family', phone: '0551234567', total: next.price * 2, cancelled: false, refund: 0, passengers: [{ seat: '9A', name: 'سلطان الحربي', doc: '1045678912', child: false }, { seat: '9B', name: 'ريم الحربي', doc: '1098765431', child: true }] },
    { no: 'MH-31907', tripId: old.id, group: 'solo', phone: '0551234567', total: old.price, cancelled: false, refund: 0, passengers: [{ seat: '5C', name: 'سلطان الحربي', doc: '1045678912', child: false }] },
  ];
}

const bookedSeats = (all: Booking[], t: Trip, except?: string) =>
  new Set(all.filter((b) => !b.cancelled && b.no !== except && parseKey(b.tripId) === tripKey(t)).flatMap((b) => b.passengers.map((p) => p.seat)));
const parseKey = (tripId: string) => tripId.split('.').slice(0, 5).join('.');

/** cancellation and change fees depend on how close departure is */
const TIERS = [
  { min: 24, label: 'قبل الرحلة بأكثر من 24 ساعة', cancel: 0.1, change: 5 },
  { min: 3, label: 'من 3 إلى 24 ساعة', cancel: 0.25, change: 15 },
  { min: 0, label: 'أقل من 3 ساعات', cancel: 0.5, change: null as number | null },
];
const tierOf = (hours: number) => (hours >= 24 ? 0 : hours >= 3 ? 1 : 2);

/* ───────── glyphs ───────── */
function ModeGlyph({ mode, size = 20 }: { mode: Mode; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {mode === 'bus' ? (
        <>
          <rect x="4" y="3" width="16" height="15" rx="3" />
          <path d="M4 11h16M8 18v2M16 18v2M8 14.5h.01M16 14.5h.01" />
        </>
      ) : (
        <>
          <path d="M6 15V7c0-3 3-4 6-4s6 1 6 4v8c0 1.5-1 2.5-2.5 2.5h-7C7 17.500 6 16.500 6 15Z" />
          <path d="M6 10h12M9 14h.01M15 14h.01M8 21l2-3.500M16 21l-2-3.500" />
        </>
      )}
    </svg>
  );
}

/** decorative bar pattern derived from the ticket, with fixed guard bars */
function Barcode({ value }: { value: string }) {
  const widths = [2, 1, 2];
  let h = hash(value);
  for (let i = 0; i < 54; i++) {
    h = (Math.imul(h, 1103515245) + 12345) >>> 0;
    widths.push(((h >>> 16) % 3) + 1);
  }
  widths.push(2, 1, 2);
  let at = 0;
  const bars = widths.map((w, i) => {
    const bar = i % 2 === 0 ? <rect key={i} x={at} y="0" width={w} height="40" /> : null;
    at += w;
    return bar;
  });
  return (
    <svg className={x.barcode} viewBox={`0 0 ${at} 40`} preserveAspectRatio="none" role="img" aria-label={`رمز شريطي للتذكرة ${value}`}>
      {bars}
    </svg>
  );
}

function RouteLine({ trip }: { trip: Trip }) {
  return (
    <div className={x.route}>
      <div className={x.stop}>
        <strong>{timeLabel(trip.depart)}</strong>
        <span>{cityOf(trip.from)!.name}</span>
      </div>
      <div className={x.track}>
        <ModeGlyph mode={trip.mode} size={18} />
        <small>{span(trip.duration)}</small>
      </div>
      <div className={`${x.stop} ${x.stopEnd}`}>
        <strong>{arrive(trip)}</strong>
        <span>{cityOf(trip.to)!.name}</span>
      </div>
    </div>
  );
}

function Head({ title, sub, back }: { title: string; sub?: string; back?: { to: string; go: () => void } }) {
  return (
    <header className={x.head}>
      {back && (
        <Link to={back.to} go={back.go} className={x.back}>
          <Icon name="arrowR" size={20} />
          <span className={x.srOnly}>رجوع</span>
        </Link>
      )}
      <div>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
    </header>
  );
}

function Missing({ title, href, go }: { title: string; href: Href; go: Go }) {
  return (
    <>
      <Head title={title} />
      <Empty icon="alert" title="لم نجد ما تبحث عنه" hint="ربما غادرت الرحلة أو تغير الرابط." action={<Link className={s.btnPrimary} to={href('search')} go={() => go('search')}>ابحث عن رحلة</Link>} />
    </>
  );
}

// the native date field prints digits in the browser locale, so a Latin-digit label covers its text
function DateInput({ value, min, max, onChange }: { value: string; min: string; max: string; onChange: (v: string) => void }) {
  return (
    <span className={x.date}>
      <input className={s.input} type="date" min={min} max={max} value={value} onClick={(e) => e.currentTarget.showPicker?.()} onChange={(e) => onChange(e.target.value)} />
      <span aria-hidden="true">{gDate(value, { day: 'numeric', month: 'long', year: 'numeric' })}</span>
    </span>
  );
}

/* ───────── search ───────── */
function SearchPage({ query, setQuery, go }: { query: Query; setQuery: (q: Query) => void; go: Go }) {
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const today = todayIso();
  const date = query.date < today ? today : query.date;
  const set = (patch: Partial<Query>) => {
    setError('');
    setQuery({ ...query, date, ...patch });
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (query.from === query.to) return setError('اختر مدينة وصول مختلفة عن مدينة المغادرة.');
    if (!date || date > addDays(today, 60)) return setError('اختر تاريخاً خلال الستين يوماً القادمة.');
    if (query.group === 'family' && query.count < 2) return setError('حجز العائلة يبدأ من راكبين.');
    run(() => go('trips'), 500);
  };

  return (
    <>
      <header className={x.hero}>
        <p className={x.brand}>محطة</p>
        <h1>إلى أين المسير؟</h1>
      </header>
      <form className={x.searchCard} onSubmit={submit} noValidate>
        <div className={x.toggle} role="group" aria-label="وسيلة السفر">
          {(['bus', 'train'] as const).map((m) => (
            <button key={m} type="button" aria-pressed={query.mode === m} onClick={() => set({ mode: m })}>
              <ModeGlyph mode={m} />
              {MODES[m].label}
            </button>
          ))}
        </div>
        <div className={x.ends}>
          <span className={x.rail} aria-hidden="true" />
          <label className={s.field}>
            <span>من</span>
            <select className={s.input} value={query.from} onChange={(e) => set({ from: e.target.value as CityId })}>
              {CITIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label className={s.field}>
            <span>إلى</span>
            <select className={s.input} value={query.to} onChange={(e) => set({ to: e.target.value as CityId })}>
              {CITIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <button type="button" className={x.swap} aria-label="تبديل المدينتين" onClick={() => set({ from: query.to, to: query.from })}>
            <Icon name="swap" size={20} />
          </button>
        </div>
        <label className={s.field}>
          <span>تاريخ السفر</span>
          <DateInput min={today} max={addDays(today, 60)} value={date} onChange={(v) => set({ date: v })} />
        </label>
        <div className={x.chips} role="group" aria-label="تواريخ سريعة">
          {[0, 1, 2, 3].map((n) => {
            const iso = addDays(today, n);
            return (
              <button key={n} type="button" aria-pressed={date === iso} onClick={() => set({ date: iso })}>
                {n === 0 ? 'اليوم' : n === 1 ? 'غداً' : gDate(iso, { weekday: 'long' })}
              </button>
            );
          })}
        </div>
        <div className={x.toggle} role="group" aria-label="نوع المسافرين">
          <button type="button" aria-pressed={query.group === 'solo'} onClick={() => set({ group: 'solo' })}>أفراد</button>
          <button type="button" aria-pressed={query.group === 'family'} onClick={() => set({ group: 'family', count: Math.max(2, query.count) })}>عائلة</button>
        </div>
        <div className={x.stepper}>
          <span>عدد الركاب</span>
          <button type="button" aria-label="إنقاص عدد الركاب" disabled={query.count <= (query.group === 'family' ? 2 : 1)} onClick={() => set({ count: query.count - 1 })}>
            <Icon name="minus" />
          </button>
          <b className={s.num} aria-live="polite">{query.count}</b>
          <button type="button" aria-label="زيادة عدد الركاب" disabled={query.count >= 5} onClick={() => set({ count: query.count + 1 })}>
            <Icon name="plus" />
          </button>
        </div>
        {error && <p className={x.error} role="alert">{error}</p>}
        <button type="submit" className={`${s.btnPrimary} ${x.wide}`} disabled={pending}>
          {pending ? 'نبحث عن الرحلات…' : 'اعرض الرحلات'}
        </button>
      </form>
    </>
  );
}

/* ───────── trips ───────── */
type Sort = 'time' | 'price' | 'fast';

function TripsPage({ query, bookings, onPick, href, go }: { query: Query; bookings: Booking[]; onPick: (id: string) => void; href: Href; go: Go }) {
  const [sort, setSort] = useState<Sort>('time');
  const [open, setOpen] = useState<number | null>(null);
  const [morningOnly, setMorning] = useState(false);
  const all = MODES[query.mode].slots
    .map((_, i) => buildTrip(query.from, query.to, query.date, query.mode, i, 'eco'))
    .filter((t) => query.from !== query.to && hoursLeft(t) > 0.5);
  const list = all
    .filter((t) => !morningOnly || t.depart < 720)
    .sort((a, b) => (sort === 'price' ? a.price - b.price : sort === 'fast' ? a.duration - b.duration : a.depart - b.depart));

  const seatsLeft = (t: Trip) => {
    const booked = bookedSeats(bookings, t);
    return rowsOf(t.mode).reduce((n, row) => n + row.letters.filter((l) => !blockOf(t, row, `${row.n}${l}`, query.group, booked)).length, 0);
  };

  return (
    <>
      <Head title={`${cityOf(query.from)!.name} إلى ${cityOf(query.to)!.name}`} sub={day(query.date)} back={{ to: href('search'), go: () => go('search') }} />
      <div className={x.days}>
        <button type="button" className={s.btn} disabled={query.date <= todayIso()} onClick={() => go('trips', addDays(query.date, -1))}>
          <Icon name="chevR" size={16} /> اليوم السابق
        </button>
        <button type="button" className={s.btn} disabled={query.date >= addDays(todayIso(), 60)} onClick={() => go('trips', addDays(query.date, 1))}>
          اليوم التالي <Icon name="chevL" size={16} />
        </button>
      </div>
      <div className={x.chips} role="group" aria-label="ترتيب وتصفية">
        {([['time', 'الأبكر'], ['price', 'الأرخص'], ['fast', 'الأسرع']] as const).map(([id, label]) => (
          <button key={id} type="button" aria-pressed={sort === id} onClick={() => setSort(id)}>{label}</button>
        ))}
        <button type="button" aria-pressed={morningOnly} onClick={() => setMorning((v) => !v)}>صباحاً فقط</button>
      </div>
      {list.length === 0 ? (
        <Empty
          icon="clock"
          title="لا توجد رحلات متبقية بهذه الخيارات"
          hint="جرّب اليوم التالي أو أزل التصفية."
          action={<button type="button" className={s.btnPrimary} onClick={() => (morningOnly ? setMorning(false) : go('trips', addDays(query.date, 1)))}>{morningOnly ? 'أزل التصفية' : 'رحلات اليوم التالي'}</button>}
        />
      ) : (
        <ul className={x.trips}>
          {list.map((t) => {
            const expanded = open === t.index;
            return (
              <li key={t.id} className={x.trip}>
                <button type="button" className={x.tripMain} aria-expanded={expanded} onClick={() => setOpen(expanded ? null : t.index)}>
                  <RouteLine trip={t} />
                  <span className={x.tripFoot}>
                    <span>رحلة {t.code}</span>
                    <span>تبدأ من <b>{sar(t.price)}</b></span>
                  </span>
                </button>
                {expanded && (
                  <div className={x.classes}>
                    {(['eco', 'biz'] as const).map((k) => {
                      const trip = buildTrip(t.from, t.to, t.date, t.mode, t.index, k);
                      const free = seatsLeft(trip);
                      return (
                        <div key={k} className={x.klass}>
                          <div>
                            <h2>{CLASSES[k].label}</h2>
                            <p>{CLASSES[k].perks}</p>
                            <small>{free < query.count ? 'لا تتسع لكامل المجموعة' : `متاح: ${arCount(free, 'مقعد واحد', 'مقعدان', 'مقاعد', 'مقعداً')}`}</small>
                          </div>
                          <button type="button" className={s.btnPrimary} disabled={free < query.count} onClick={() => onPick(trip.id)}>
                            {sar(trip.price)}
                            <span className={x.srOnly}>، اختر {CLASSES[k].label}</span>
                          </button>
                        </div>
                      );
                    })}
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

/* ───────── seat map ───────── */
function SeatMap({ trip, group, booked, chosen, onToggle }: { trip: Trip; group: Group; booked: Set<string>; chosen: string[]; onToggle: (seat: string) => void }) {
  const rows = rowsOf(trip.mode);
  return (
    <div className={`${x.coach} ${trip.mode === 'train' ? x.coachTrain : ''}`}>
      <div className={x.nose} aria-hidden="true">
        <span>{trip.mode === 'bus' ? 'السائق' : 'مقدمة العربة'}</span>
        <span>{trip.mode === 'bus' ? 'الباب' : 'الأمتعة'}</span>
      </div>
      {rows.map((row, i) => {
        const startsFamily = row.family && !rows[i - 1]?.family;
        return (
          <div key={row.n}>
            {startsFamily && <p className={x.zone}>قسم العائلات</p>}
            {!row.family && rows[i - 1]?.klass === 'biz' && row.klass === 'eco' && <p className={x.zone}>قسم الأفراد</p>}
            {i === 0 && <p className={x.zone}>رجال الأعمال</p>}
            <div className={`${x.row} ${row.family ? x.rowFamily : ''}`}>
              {(['A', 'B', 'C', 'D'] as const).map((letter) => {
                const seat = `${row.n}${letter}`;
                if (!row.letters.includes(letter)) return <span key={letter} className={x[`col${letter}`]} />;
                const block = blockOf(trip, row, seat, group, booked);
                const taken = block === 'محجوز';
                const on = chosen.includes(seat);
                return (
                  <button
                    key={letter}
                    type="button"
                    className={`${x.seat} ${x[`col${letter}`]} ${row.klass === 'biz' ? x.seatBiz : ''} ${block ? (taken ? x.seatTaken : x.seatOff) : ''}`}
                    disabled={!!block}
                    aria-pressed={on}
                    aria-label={`مقعد ${seatLabel(seat)}${letter === 'A' || letter === 'D' ? '، بجانب النافذة' : ''}${block ? `، ${block}` : ''}`}
                    onClick={() => onToggle(seat)}
                  >
                    {taken ? <Icon name="x" size={16} /> : on ? <Icon name="check" size={18} /> : <span>{seatLabel(seat)}</span>}
                  </button>
                );
              })}
              <span className={x.rowNo} aria-hidden="true">{row.n}</span>
            </div>
          </div>
        );
      })}
      <div className={x.tail} aria-hidden="true">{trip.mode === 'bus' ? 'مؤخرة الحافلة' : 'دورة المياه'}</div>
    </div>
  );
}

function SeatsPage({ trip, query, bookings, draft, setDraft, href, go }: { trip: Trip; query: Query; bookings: Booking[]; draft: Draft; setDraft: (d: Draft) => void; href: Href; go: Go }) {
  const booked = bookedSeats(bookings, trip);
  const rows = rowsOf(trip.mode);
  const chosen = (draft.tripId === trip.id ? draft.seats : []).filter((seat) => {
    const row = rows.find((r) => `${r.n}` === seat.slice(0, -1));
    return row && !blockOf(trip, row, seat, query.group, booked);
  }).slice(0, query.count);

  const toggle = (seat: string) => {
    const next = chosen.includes(seat) ? chosen.filter((c) => c !== seat) : [...chosen, seat].slice(-query.count);
    setDraft({ tripId: trip.id, seats: next });
  };

  return (
    <>
      <Head title="اختر مقاعدك" sub={`${CLASSES[trip.klass].label}، ${timeLabel(trip.depart)}، ${day(trip.date)}`} back={{ to: href('trips'), go: () => go('trips') }} />
      <p className={x.rule}>
        <Icon name="users" size={18} />
        {query.group === 'family' ? 'حجزك عائلي: مقاعد الاقتصادية في قسم العائلات.' : 'حجزك للأفراد: قسم العائلات في الاقتصادية مخصص للعائلات فقط.'}
      </p>
      <ul className={x.legend}>
        <li><i className={x.keyFree} />متاح</li>
        <li><i className={x.keyOn}><Icon name="check" size={12} /></i>اختيارك</li>
        <li><i className={x.keyTaken}><Icon name="x" size={12} /></i>محجوز</li>
        <li><i className={x.keyOff} />غير متاح لحجزك</li>
      </ul>
      <SeatMap trip={trip} group={query.group} booked={booked} chosen={chosen} onToggle={toggle} />
      <div className={x.dock}>
        <div aria-live="polite">
          <strong>{chosen.length ? chosen.map(seatLabel).join('، ') : 'لم تختر بعد'}</strong>
          <small>{chosen.length} من {query.count}، الإجمالي {sar(trip.price * chosen.length)}</small>
        </div>
        <button type="button" className={s.btnPrimary} disabled={chosen.length !== query.count} onClick={() => go('passengers', trip.id)}>
          التالي <Icon name="arrowL" size={18} />
        </button>
      </div>
    </>
  );
}

/* ───────── passengers ───────── */
function PassengersPage({ trip, seats, group, onBook, href, go }: { trip: Trip; seats: string[]; group: Group; onBook: (b: Booking) => void; href: Href; go: Go }) {
  const [people, setPeople] = useState<Passenger[]>(() => seats.map((seat) => ({ seat, name: '', doc: '', child: false })));
  const [phone, setPhone] = useState('');
  const [agree, setAgree] = useState(false);
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();

  const patch = (i: number, p: Partial<Passenger>) => setPeople((list) => list.map((v, j) => (j === i ? { ...v, ...p } : v)));
  const nameErr = (p: Passenger) => (p.name.trim().split(/\s+/).length < 2 ? 'اكتب الاسم الأول واسم العائلة.' : '');
  const docErr = (p: Passenger) =>
    !/^[12]\d{9}$/.test(p.doc) ? 'رقم الهوية 10 أرقام يبدأ بـ 1 أو 2.' : people.filter((o) => o.doc === p.doc).length > 1 ? 'هذا الرقم مكرر لراكب آخر.' : '';
  const phoneErr = /^05\d{8}$/.test(phone) ? '' : 'رقم الجوال 10 أرقام يبدأ بـ 05.';
  const allChildren = people.every((p) => p.child);
  const total = trip.price * seats.length;
  const vat = total - total / 1.15;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (people.some((p) => nameErr(p) || docErr(p)) || phoneErr || !agree || allChildren) return;
    run(() => onBook({ no: `MH-${10000 + (hash(uid()) % 90000)}`, tripId: trip.id, group, passengers: people.map((p) => ({ ...p, name: p.name.trim() })), phone, total, cancelled: false, refund: 0 }), 900);
  };

  return (
    <>
      <Head title="بيانات الركاب" sub={`رحلة ${trip.code}، ${day(trip.date)}`} back={{ to: href('seats', trip.id), go: () => go('seats', trip.id) }} />
      <form className={x.form} onSubmit={submit} noValidate>
        {people.map((p, i) => (
          <fieldset key={p.seat} className={x.person}>
            <legend>الراكب {i + 1}، مقعد {seatLabel(p.seat)}</legend>
            <label className={s.field}>
              <span>الاسم الكامل</span>
              <input className={s.input} value={p.name} aria-invalid={tried && !!nameErr(p)} onChange={(e) => patch(i, { name: e.target.value })} autoComplete="off" />
              {tried && nameErr(p) && <em className={x.error}>{nameErr(p)}</em>}
            </label>
            <label className={s.field}>
              <span>رقم الهوية أو الإقامة</span>
              <input className={s.input} inputMode="numeric" dir="ltr" maxLength={10} value={p.doc} aria-invalid={tried && !!docErr(p)} onChange={(e) => patch(i, { doc: e.target.value.replace(/\D/g, '') })} />
              {tried && docErr(p) && <em className={x.error}>{docErr(p)}</em>}
            </label>
            <label className={x.check}>
              <input type="checkbox" checked={p.child} onChange={(e) => patch(i, { child: e.target.checked })} />
              طفل دون 12 سنة
            </label>
          </fieldset>
        ))}
        <label className={s.field}>
          <span>جوال التواصل</span>
          <input className={s.input} type="tel" dir="ltr" maxLength={10} placeholder="05xxxxxxxx" value={phone} aria-invalid={tried && !!phoneErr} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))} />
          {tried && phoneErr && <em className={x.error}>{phoneErr}</em>}
        </label>
        <dl className={x.summary}>
          <div><dt>{arCount(seats.length, 'تذكرة واحدة', 'تذكرتان', 'تذاكر', 'تذكرة')}</dt><dd>{sar(total - vat, 2)}</dd></div>
          <div><dt>ضريبة القيمة المضافة 15%</dt><dd>{sar(vat, 2)}</dd></div>
          <div className={x.grand}><dt>الإجمالي</dt><dd>{sar(total, 2)}</dd></div>
        </dl>
        <label className={x.check}>
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
          اطلعت على رسوم التغيير والإلغاء
        </label>
        {tried && !agree && <em className={x.error}>وافق على رسوم التغيير والإلغاء للمتابعة.</em>}
        {tried && allChildren && <em className={x.error} role="alert">يلزم وجود راكب بالغ واحد على الأقل.</em>}
        <button type="submit" className={`${s.btnPrimary} ${x.wide}`} disabled={pending}>
          {pending ? 'نصدر التذاكر…' : 'أكد الحجز'}
        </button>
        <p className={x.note}>نموذج تجريبي: لا يُخصم أي مبلغ.</p>
      </form>
    </>
  );
}

/* ───────── tickets ───────── */
function TicketList({ bookings, href, go }: { bookings: Booking[]; href: Href; go: Go }) {
  const [tab, setTab] = useState<'next' | 'past'>('next');
  const list = bookings.filter((b) => {
    const t = parseTrip(b.tripId);
    const upcoming = !!t && !b.cancelled && hoursLeft(t) > 0;
    return tab === 'next' ? upcoming : !upcoming;
  });
  return (
    <>
      <Head title="رحلاتي" />
      <div className={x.toggle} role="group" aria-label="تصفية الرحلات">
        <button type="button" aria-pressed={tab === 'next'} onClick={() => setTab('next')}>القادمة</button>
        <button type="button" aria-pressed={tab === 'past'} onClick={() => setTab('past')}>السابقة والملغاة</button>
      </div>
      {list.length === 0 ? (
        <Empty icon="card" title={tab === 'next' ? 'لا رحلات قادمة' : 'لا رحلات سابقة'} hint={tab === 'next' ? 'احجز رحلتك الأولى وستظهر تذاكرها هنا.' : undefined} action={<Link className={s.btnPrimary} to={href('search')} go={() => go('search')}>ابحث عن رحلة</Link>} />
      ) : (
        <ul className={x.trips}>
          {list.map((b) => {
            const t = parseTrip(b.tripId);
            if (!t) return null;
            return (
              <li key={b.no} className={x.trip}>
                <Link to={href('tickets', b.no)} go={() => go('tickets', b.no)} className={x.tripMain}>
                  <span className={x.tripDate}>
                    {day(t.date)}
                    <em className={b.cancelled ? x.badgeBad : hoursLeft(t) > 0 ? x.badgeOk : x.badge}>{b.cancelled ? 'ملغاة' : hoursLeft(t) > 0 ? 'مؤكدة' : 'انتهت'}</em>
                  </span>
                  <RouteLine trip={t} />
                  <span className={x.tripFoot}>
                    <span>حجز <bdi>{b.no}</bdi></span>
                    <span>{arCount(b.passengers.length, 'راكب واحد', 'راكبان', 'ركاب', 'راكباً')}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

function BoardingPass({ booking, trip }: { booking: Booking; trip: Trip }) {
  const [at, setAt] = useState(0);
  const p = booking.passengers[Math.min(at, booking.passengers.length - 1)];
  const gate = (hash(tripKey(trip)) % 8) + 1;
  return (
    <>
      {booking.passengers.length > 1 && (
        <div className={x.chips} role="group" aria-label="اختر الراكب">
          {booking.passengers.map((q, i) => (
            <button key={q.seat} type="button" aria-pressed={i === at} onClick={() => setAt(i)}>{q.name.split(' ')[0]}</button>
          ))}
        </div>
      )}
      <article className={`${x.pass} ${booking.cancelled ? x.passVoid : ''}`}>
        <div className={x.passTop}>
          <span><ModeGlyph mode={trip.mode} /> محطة</span>
          <span>{CLASSES[trip.klass].label}</span>
        </div>
        <div className={x.passRoute}>
          <div><strong>{cityOf(trip.from)!.name}</strong><small>{cityOf(trip.from)!.station}</small></div>
          <Icon name="arrowL" size={22} />
          <div><strong>{cityOf(trip.to)!.name}</strong><small>{cityOf(trip.to)!.station}</small></div>
        </div>
        <dl className={x.passGrid}>
          <div className={x.passWide}><dt>المسافر</dt><dd>{p.name}{p.child ? ' (طفل)' : ''}</dd></div>
          <div><dt>التاريخ</dt><dd>{gDate(trip.date)}</dd></div>
          <div><dt>المغادرة</dt><dd>{timeLabel(trip.depart)}</dd></div>
          <div><dt>الوصول</dt><dd>{arrive(trip)}</dd></div>
          <div><dt>الرحلة</dt><dd>{trip.code}</dd></div>
          <div><dt>{trip.mode === 'bus' ? 'الرصيف' : 'المنصة'}</dt><dd>{gate}</dd></div>
          <div className={x.passSeat}><dt>المقعد</dt><dd>{seatLabel(p.seat)}</dd></div>
        </dl>
        <div className={x.tear} aria-hidden="true" />
        <div className={x.stub}>
          {booking.cancelled ? (
            <p className={x.voided}>تذكرة ملغاة، لا تصلح للصعود</p>
          ) : (
            <>
              <Barcode value={`${booking.no}-${p.seat}`} />
              <small><bdi>{booking.no}-{p.seat}</bdi></small>
              <small>يغلق الصعود قبل المغادرة بـ 10 دقائق</small>
            </>
          )}
        </div>
      </article>
    </>
  );
}

type Panel = 'change' | 'cancel' | null;

/** seats for the new trip: keep the current ones when open, else the first open seats in the same section */
function seatsFor(t: Trip, b: Booking, all: Booking[]) {
  const booked = bookedSeats(all, t, b.no);
  const open = rowsOf(t.mode).flatMap((row) => row.letters.map((l) => `${row.n}${l}`).filter((seat) => !blockOf(t, row, seat, b.group, booked)));
  const kept = b.passengers.map((p) => (open.includes(p.seat) ? p.seat : ''));
  const spare = open.filter((seat) => !kept.includes(seat));
  const seats = kept.map((seat) => seat || spare.shift() || '');
  return seats.every(Boolean) ? seats : null;
}

function ChangeSheet({ booking, trip, bookings, onClose, onApply }: { booking: Booking; trip: Trip; bookings: Booking[]; onClose: () => void; onApply: (next: Booking) => void }) {
  const [date, setDate] = useState(trip.date);
  const [pick, setPick] = useState<number | null>(null);
  const tier = TIERS[tierOf(hoursLeft(trip))];
  const count = booking.passengers.length;
  const options = MODES[trip.mode].slots
    .map((_, i) => buildTrip(trip.from, trip.to, date, trip.mode, i, trip.klass))
    .filter((t) => t.id !== trip.id && hoursLeft(t) > 0.5);
  const chosen = options.find((t) => t.index === pick);
  const seats = chosen ? seatsFor(chosen, booking, bookings) : null;
  const fee = (tier.change ?? 0) * count;
  const diff = chosen ? chosen.price * count - booking.total : 0;
  const due = fee + diff;

  return (
    <Sheet title="تغيير الموعد" onClose={onClose}>
      <div className={x.sheetBody}>
        <label className={s.field}>
          <span>التاريخ الجديد</span>
          <DateInput min={todayIso()} max={addDays(todayIso(), 60)} value={date} onChange={(v) => { setDate(v || trip.date); setPick(null); }} />
        </label>
        {options.length === 0 && <p className={x.note}>لا رحلات أخرى في هذا اليوم، اختر تاريخاً مختلفاً.</p>}
        <div className={x.options} role="group" aria-label="المواعيد المتاحة">
          {options.map((t) => (
            <button key={t.id} type="button" aria-pressed={pick === t.index} disabled={!seatsFor(t, booking, bookings)} onClick={() => setPick(t.index)}>
              <b>{timeLabel(t.depart)}</b>
              <span>{seatsFor(t, booking, bookings) ? sar(t.price) : 'ممتلئة'}</span>
            </button>
          ))}
        </div>
        {chosen && seats && (
          <dl className={x.summary} aria-live="polite">
            <div><dt>رسوم التغيير</dt><dd>{sar(fee)}</dd></div>
            <div><dt>فرق الأجرة</dt><dd><bdi dir="ltr">{diff > 0 ? '+' : ''}{diff}</bdi> ر.س</dd></div>
            <div className={x.grand}><dt>{due >= 0 ? 'المطلوب دفعه' : 'المسترد لك'}</dt><dd>{sar(Math.abs(due))}</dd></div>
            <div><dt>المقاعد الجديدة</dt><dd>{seats.map(seatLabel).join('، ')}</dd></div>
          </dl>
        )}
        <button type="button" className={`${s.btnPrimary} ${x.wide}`} disabled={!chosen || !seats} onClick={() => chosen && seats && onApply({ ...booking, tripId: chosen.id, total: chosen.price * count, passengers: booking.passengers.map((p, i) => ({ ...p, seat: seats[i] })) })}>
          أكد التغيير
        </button>
      </div>
    </Sheet>
  );
}

function TicketPage({ booking, trip, onPanel, href, go }: { booking: Booking; trip: Trip; onPanel: (p: Panel) => void; href: Href; go: Go }) {
  const hours = hoursLeft(trip);
  const live = !booking.cancelled && hours > 0;
  return (
    <>
      <Head title="بطاقة الصعود" sub={day(trip.date)} back={{ to: href('tickets'), go: () => go('tickets') }} />
      <BoardingPass booking={booking} trip={trip} />
      {booking.cancelled && <p className={x.rule}>أُلغي الحجز، والمبلغ المسترد {sar(booking.refund, 2)}.</p>}
      {live && (
        <div className={x.actions}>
          <button type="button" className={s.btn} disabled={tierOf(hours) === 2} onClick={() => onPanel('change')}>
            <Icon name="calendar" size={18} /> تغيير الموعد
          </button>
          <button type="button" className={s.btnDanger} onClick={() => onPanel('cancel')}>إلغاء الحجز</button>
          {tierOf(hours) === 2 && <p className={x.note}>يتوقف التغيير قبل المغادرة بأقل من 3 ساعات.</p>}
        </div>
      )}
    </>
  );
}

function CancelDialog({ booking, trip, onClose, onCancel }: { booking: Booking; trip: Trip; onClose: () => void; onCancel: (refund: number) => void }) {
  const current = tierOf(hoursLeft(trip));
  const fee = Math.round(booking.total * TIERS[current].cancel * 100) / 100;
  const refund = booking.total - fee;
  return (
    <Dialog title="إلغاء الحجز؟" onClose={onClose}>
      <ul className={x.tiers}>
        {TIERS.map((t, i) => (
          <li key={t.label} aria-current={i === current ? 'true' : undefined}>
            <span>{t.label}{i === current ? ' (ينطبق عليك)' : ''}</span>
            <b>{t.cancel * 100}%</b>
          </li>
        ))}
      </ul>
      <dl className={x.summary}>
        <div><dt>المدفوع</dt><dd>{sar(booking.total, 2)}</dd></div>
        <div><dt>رسوم الإلغاء</dt><dd>{sar(fee, 2)}</dd></div>
        <div className={x.grand}><dt>المسترد لك</dt><dd>{sar(refund, 2)}</dd></div>
      </dl>
      <div className={x.actions}>
        <button type="button" className={s.btn} onClick={onClose}>أبق الحجز</button>
        <button type="button" className={s.btnDanger} onClick={() => onCancel(refund)}>ألغ الحجز</button>
      </div>
    </Dialog>
  );
}

const TITLES: Record<Page, string> = { search: 'البحث', trips: 'الرحلات', seats: 'المقاعد', passengers: 'الركاب', tickets: 'تذاكري' };

export default function Mahatta() {
  const { page, param, go, href } = useRoute('mahatta', PAGES, PAGES[0]);
  const [query, setQuery] = usePersisted<Query>('mahatta:query', seedQuery);
  const [bookings, setBookings] = usePersisted<Booking[]>('mahatta:bookings', seedBookings);
  const [draft, setDraft] = usePersisted<Draft>('mahatta:draft', { tripId: '', seats: [] });
  const [panel, setPanel] = useState<{ kind: Panel; no: string }>({ kind: null, no: '' });
  const [toast, show] = useToast();
  useTitle(`${TITLES[page]} — محطة`);

  const trip = page === 'seats' || page === 'passengers' ? parseTrip(param) : null;
  const booking = page === 'tickets' && param ? bookings.find((b) => b.no === param) : undefined;
  const bookingTrip = booking ? parseTrip(booking.tripId) : null;
  const today = todayIso();
  const liveQuery = query.date < today ? { ...query, date: today } : query;
  const upcoming = bookings.filter((b) => !b.cancelled && hoursLeft(parseTrip(b.tripId)!) > 0).length;

  // the trips page takes an optional date param from the previous/next day buttons
  const tripsQuery = page === 'trips' && isDate(param) && param >= today ? { ...liveQuery, date: param } : liveQuery;

  // a sheet belongs to the ticket it was opened on; navigating away drops it
  const openPanel = panel.no === param ? panel.kind : null;
  const closePanel = () => setPanel({ kind: null, no: '' });

  const pickTrip = (id: string) => {
    setQuery(tripsQuery);
    if (draft.tripId !== id) setDraft({ tripId: id, seats: [] });
    go('seats', id);
  };
  const book = (b: Booking) => {
    setBookings((list) => [b, ...list]);
    setDraft({ tripId: '', seats: [] });
    go('tickets', b.no);
    show('تم الحجز وصدرت التذاكر');
  };
  const update = (next: Booking, message: string) => {
    setBookings((list) => list.map((b) => (b.no === next.no ? next : b)));
    closePanel();
    show(message);
  };

  const view = () => {
    if (page === 'trips' && param && (!isDate(param) || param < today)) return <Missing title="تاريخ غير صالح" href={href} go={go} />;
    if (page === 'trips') return <TripsPage query={tripsQuery} bookings={bookings} onPick={pickTrip} href={href} go={go} />;
    if (page === 'seats' || page === 'passengers') {
      if (!trip || hoursLeft(trip) <= 0) return <Missing title="الرحلة غير متاحة" href={href} go={go} />;
      const booked = bookedSeats(bookings, trip);
      const rows = rowsOf(trip.mode);
      const seats = draft.tripId === trip.id
        ? draft.seats.filter((seat) => rows.some((r) => `${r.n}` === seat.slice(0, -1) && !blockOf(trip, r, seat, query.group, booked)))
        : [];
      if (page === 'passengers' && seats.length === query.count) return <PassengersPage key={`${trip.id}:${seats.join()}`} trip={trip} seats={seats} group={query.group} onBook={book} href={href} go={go} />;
      return <SeatsPage trip={trip} query={query} bookings={bookings} draft={draft} setDraft={setDraft} href={href} go={go} />;
    }
    if (page === 'tickets') {
      if (!param) return <TicketList bookings={bookings} href={href} go={go} />;
      if (!booking || !bookingTrip) return <Missing title="الحجز غير موجود" href={href} go={go} />;
      return <TicketPage key={booking.no} booking={booking} trip={bookingTrip} onPanel={(kind) => setPanel({ kind, no: booking.no })} href={href} go={go} />;
    }
    return <SearchPage query={liveQuery} setQuery={setQuery} go={go} />;
  };

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      aside={
        <div className={x.aside}>
          <p className={x.asideName}>محطة</p>
          <p>تذاكر الحافلات والقطارات بين المدن: ابحث، اختر مقعدك من مخطط العربة، واصعد ببطاقة على جوالك.</p>
          <ol aria-label="خط الرحلة">
            <li>البحث</li>
            <li>المقعد</li>
            <li>الصعود</li>
          </ol>
        </div>
      }
      tabs={
        <TabBar<Page>
          items={[
            { id: 'search', label: 'حجز', icon: 'search' },
            { id: 'tickets', label: 'رحلاتي', icon: 'card', count: upcoming },
          ]}
          current={page === 'tickets' ? 'tickets' : 'search'}
          href={(id) => href(id)}
          go={(id) => go(id)}
        />
      }
      overlay={
        <>
          {openPanel === 'change' && booking && bookingTrip && <ChangeSheet booking={booking} trip={bookingTrip} bookings={bookings} onClose={closePanel} onApply={(next) => update(next, 'تغير موعد رحلتك')} />}
          {openPanel === 'cancel' && booking && bookingTrip && <CancelDialog booking={booking} trip={bookingTrip} onClose={closePanel} onCancel={(refund) => update({ ...booking, cancelled: true, refund }, 'أُلغي الحجز')} />}
          <Toast toast={toast} />
        </>
      }
    >
      <main className={x.page}>{view()}</main>
    </PhoneStage>
  );
}
