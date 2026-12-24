import '@fontsource/baloo-bhaijaan-2/700.css';
import '@fontsource/baloo-bhaijaan-2/800.css';
import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import x from './mahatta.module.css';
import { PhoneStage, Sheet, arCount, gDate, sar, timeLabel, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Link, Toast } from '../ui';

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

const RAIL = ['ruh-dmm', 'ruh-bur', 'jed-mkh', 'jed-med', 'mkh-med'];
const hasLine = (from: string, to: string, mode: Mode) => mode === 'bus' || RAIL.includes(`${from}-${to}`) || RAIL.includes(`${to}-${from}`);

/** today in the visitor's own time zone (a UTC date is still yesterday after midnight in KSA) */
function localToday() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const money = (n: number) => sar(n, 2);

const MODES: Record<Mode, { label: string; speed: number; rate: number; slots: number[] }> = {
  bus: { label: 'حافلة', speed: 88, rate: 0.17, slots: [365, 580, 805, 1025, 1355] },
  train: { label: 'قطار', speed: 170, rate: 0.26, slots: [425, 715, 965, 1210] },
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
  const base = Math.max(25, Math.round((km * m.rate * peak * CLASSES[klass].factor) / 5) * 5);
  // fares are VAT inclusive
  const price = round2(base * 1.15);
  const code = `${mode === 'bus' ? 'ح' : 'ق'}-${100 + (h % 800)}`;
  return { id: [from, to, date, mode, index, klass].join('.'), from, to, date, mode, index, klass, code, depart: m.slots[index], duration, price };
}

const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

function parseTrip(id: string): Trip | null {
  const [from, to, date, mode, index, klass] = id.split('.');
  if (!cityOf(from) || !cityOf(to) || from === to) return null;
  if (mode === 'train' && !hasLine(from, to, 'train')) return null;
  if (!isDate(date ?? '') || (mode !== 'bus' && mode !== 'train')) return null;
  const i = Number(index);
  if (!Number.isInteger(i) || i < 0 || i >= MODES[mode].slots.length || (klass !== 'eco' && klass !== 'biz')) return null;
  return buildTrip(from as CityId, to as CityId, date, mode, i, klass);
}

/** hours from now until the trip leaves (negative once it has left) */
const hoursLeft = (t: Trip) => (new Date(`${t.date}T00:00:00`).getTime() + t.depart * 60_000 - Date.now()) / 3_600_000;
const arrive = (t: Trip) => timeLabel((t.depart + t.duration) % 1440);
const span = (min: number) => `${arCount(Math.floor(min / 60), 'ساعة', 'ساعتان', 'ساعات', 'ساعة')}${min % 60 ? ` و${min % 60} د` : ''}`;
const fareOf = (price: number, people: { child: boolean }[]) => round2(people.reduce((n, p) => n + (p.child ? round2(price / 2) : price), 0));
const gateOf = (t: Trip) => (hash(tripKey(t)) % 8) + 1;
const paidOf = (b: Booking) => round2(b.payments.reduce((n, p) => n + p.amount, 0));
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
  /** current fare only, VAT inclusive; fees and differences live in payments */
  total: number;
  cancelled: boolean;
  refund: number;
  payments: Payment[];
}
interface Payment {
  kind: 'fare' | 'fee' | 'diff' | 'refund';
  amount: number;
  on: string;
}
interface Person {
  name: string;
  doc: string;
  child: boolean;
  save: boolean;
}
interface Saved {
  name: string;
  doc: string;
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
  people: Person[];
  phone: string;
}

const seedQuery = (): Query => ({ from: 'ruh', to: 'dmm', date: addDays(localToday(), 1), mode: 'bus', group: 'solo', count: 1 });

function seedBookings(): Booking[] {
  const make = (no: string, from: CityId, to: CityId, offset: number, mode: Mode, index: number, group: Group, phone: string, passengers: Passenger[]): Booking => {
    const trip = buildTrip(from, to, addDays(localToday(), offset), mode, index, 'eco');
    const total = fareOf(trip.price, passengers);
    return { no, tripId: trip.id, group, phone, passengers, total, cancelled: false, refund: 0, payments: [{ kind: 'fare', amount: total, on: addDays(localToday(), Math.min(offset, 0) - 4) }] };
  };
  const dropped = make('MHT-5HD6RT', 'ruh', 'dmm', -23, 'bus', 3, 'solo', '0504817263', [{ seat: '6B', name: 'سلطان بن عبدالعزيز الحربي', doc: '1045827319', child: false }]);
  const refund = round2(dropped.total * 0.75);
  return [
    make('MHT-7K42QD', 'ruh', 'dmm', 3, 'train', 2, 'family', '0504817263', [{ seat: '9A', name: 'سلطان بن عبدالعزيز الحربي', doc: '1045827319', child: false }, { seat: '9B', name: 'ريم سلطان الحربي', doc: '1129604853', child: true }]),
    make('MHT-3NF8PA', 'ruh', 'bur', 1, 'bus', 1, 'solo', '0553920846', [{ seat: '4C', name: 'نورة القحطاني', doc: '1073518264', child: false }]),
    make('MHT-9CW2LM', 'jed', 'med', -9, 'bus', 1, 'solo', '0567301925', [{ seat: '5C', name: 'محمد إقبال', doc: '2387140596', child: false }]),
    { ...dropped, cancelled: true, refund, payments: [...dropped.payments, { kind: 'refund', amount: -refund, on: addDays(localToday(), -24) }] },
    make('MHT-2VB7XE', 'dmm', 'ruh', 17, 'bus', 2, 'family', '0538164702', [{ seat: '8A', name: 'خالد سعد الدوسري', doc: '1038472915', child: false }, { seat: '8B', name: 'هند فهد الدوسري', doc: '1061937482', child: false }, { seat: '8C', name: 'لانا خالد الدوسري', doc: '1143085276', child: true }]),
  ];
}

const seedSaved = (): Saved[] => [
  { name: 'سلطان بن عبدالعزيز الحربي', doc: '1045827319' },
  { name: 'ريم سلطان الحربي', doc: '1129604853' },
];

/* ───────── sharing and files ───────── */
const names = (b: Booking) => b.passengers.map((p) => p.name).join('، ');

function shareText(b: Booking, t: Trip) {
  return [
    `محطة | حجز ${b.no}`,
    `${cityOf(t.from)!.name} إلى ${cityOf(t.to)!.name}، رحلة ${t.code}`,
    `من ${cityOf(t.from)!.station} إلى ${cityOf(t.to)!.station}`,
    `${day(t.date)}، المغادرة ${timeLabel(t.depart)}`,
    `المقاعد: ${b.passengers.map((p) => seatLabel(p.seat)).join('، ')}`,
    `الركاب: ${names(b)}`,
    `الأجرة: ${money(b.total)}`,
  ].join('\n');
}

function downloadIcs(b: Booking, t: Trip) {
  // floating local time: the calendar shows the departure as printed on the ticket
  const stamp = (min: number) => {
    const d = new Date(new Date(`${t.date}T00:00:00`).getTime() + min * 60_000);
    const two = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}T${two(d.getHours())}${two(d.getMinutes())}00`;
  };
  const title = `رحلة ${t.code}: ${cityOf(t.from)!.name} إلى ${cityOf(t.to)!.name}`;
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//mahatta//tickets//AR',
    'BEGIN:VEVENT',
    `UID:${b.no}@mahatta`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d{3}/g, '')}`,
    `DTSTART:${stamp(t.depart)}`,
    `DTEND:${stamp(t.depart + t.duration)}`,
    `SUMMARY:${title}`,
    `LOCATION:${cityOf(t.from)!.station}`,
    `DESCRIPTION:حجز ${b.no}، المقاعد ${b.passengers.map((p) => seatLabel(p.seat)).join(' ')}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT1H',
    'ACTION:DISPLAY',
    `DESCRIPTION:${title}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  const url = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${b.no}.ics`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Undo({ text, onUndo }: { text: string; onUndo: () => void }) {
  return (
    <p className={x.undo} role="status">
      <span>{text}</span>
      <button type="button" className={x.textLink} onClick={onUndo}>تراجع</button>
    </p>
  );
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

// Code 39: nine elements per character, alternating bar and space, w = wide
const CODE39: Record<string, string> = {
  '0': 'nnnwwnwnn', '1': 'wnnwnnnnw', '2': 'nnwwnnnnw', '3': 'wnwwnnnnn', '4': 'nnnwwnnnw', '5': 'wnnwwnnnn', '6': 'nnwwwnnnn', '7': 'nnnwnnwnw', '8': 'wnnwnnwnn', '9': 'nnwwnnwnn',
  A: 'wnnnnwnnw', B: 'nnwnnwnnw', C: 'wnwnnwnnn', D: 'nnnnwwnnw', E: 'wnnnwwnnn', F: 'nnwnwwnnn', G: 'nnnnnwwnw', H: 'wnnnnwwnn', I: 'nnwnnwwnn', J: 'nnnnwwwnn',
  K: 'wnnnnnnww', L: 'nnwnnnnww', M: 'wnwnnnnwn', N: 'nnnnwnnww', O: 'wnnnwnnwn', P: 'nnwnwnnwn', Q: 'nnnnnnwww', R: 'wnnnnnwwn', S: 'nnwnnnwwn', T: 'nnnnwnwwn',
  U: 'wwnnnnnnw', V: 'nwwnnnnnw', W: 'wwwnnnnnn', X: 'nwnnwnnnw', Y: 'wwnnwnnnn', Z: 'nwwnwnnnn', '-': 'nwnnnnwnw', '*': 'nwnnwnwnn',
};

function Barcode({ value }: { value: string }) {
  const quiet = 10;
  let at = quiet;
  const bars: { at: number; w: number }[] = [];
  for (const ch of `*${value}*`) {
    [...(CODE39[ch] ?? CODE39['-'])].forEach((e, i) => {
      const w = e === 'w' ? 3 : 1;
      if (i % 2 === 0) bars.push({ at, w });
      at += w;
    });
    at += 1;
  }
  return (
    <svg className={x.barcode} viewBox={`0 0 ${at + quiet} 40`} preserveAspectRatio="none" role="img" aria-label={`رمز شريطي لرقم الحجز ${value}`}>
      {bars.map((b) => <rect key={b.at} x={b.at} y="0" width={b.w} height="40" />)}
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

function Empty({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className={x.empty}>
      <strong>{title}</strong>
      {hint && <p>{hint}</p>}
      {action}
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
      <Empty title="لا توجد نتيجة لهذا الرابط" hint="ابحث من جديد واختر رحلة متاحة." action={<Link className={x.btnPrimary} to={href('search')} go={() => go('search')}>ابحث عن رحلة</Link>} />
    </>
  );
}

// the native date field prints digits in the browser locale, so a Latin-digit label covers its text
function DateInput({ value, min, max, onChange }: { value: string; min: string; max: string; onChange: (v: string) => void }) {
  return (
    <span className={x.date}>
      <input className={x.input} type="date" min={min} max={max} value={value} onClick={(e) => e.currentTarget.showPicker?.()} onChange={(e) => onChange(e.target.value)} />
      <span aria-hidden="true">{gDate(value, { day: 'numeric', month: 'long', year: 'numeric' })}</span>
    </span>
  );
}

/* ───────── search ───────── */
function SearchPage({ query, setQuery, go }: { query: Query; setQuery: (q: Query) => void; go: Go }) {
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const today = localToday();
  const date = query.date < today ? today : query.date;
  const set = (patch: Partial<Query>) => {
    setError('');
    setQuery({ ...query, date, ...patch });
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (query.from === query.to) return setError('اختر مدينة وصول مختلفة عن مدينة المغادرة.');
    if (!date || date > addDays(today, 60)) return setError('اختر تاريخاً خلال 60 يوماً من اليوم.');
    if (query.group === 'family' && query.count < 2) return setError('زد عدد الركاب إلى 2 على الأقل لحجز العائلة.');
    run(() => go('trips'), 500);
  };

  return (
    <>
      <header className={x.hero}>
        <p className={x.brand}>محطة</p>
        <h1>وين رايح؟</h1>
      </header>
      <form className={x.search} onSubmit={submit} noValidate>
        <div className={x.toggle} role="group" aria-label="وسيلة السفر">
          {(['bus', 'train'] as const).map((m) => (
            <button key={m} type="button" aria-pressed={query.mode === m} onClick={() => set({ mode: m })}>
              <ModeGlyph mode={m} />
              {MODES[m].label}
            </button>
          ))}
        </div>
        <div className={x.ends}>
          <label className={x.field}>
            <span>من</span>
            <select className={x.input} value={query.from} onChange={(e) => set({ from: e.target.value as CityId })}>
              {CITIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label className={x.field}>
            <span>إلى</span>
            <select className={x.input} value={query.to} onChange={(e) => set({ to: e.target.value as CityId })}>
              {CITIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <button type="button" className={x.swap} aria-label="تبديل المدينتين" onClick={() => set({ from: query.to, to: query.from })}>
            <Icon name="swap" size={20} />
          </button>
        </div>
        <label className={x.field}>
          <span>تاريخ السفر</span>
          <DateInput min={today} max={addDays(today, 60)} value={date} onChange={(v) => set({ date: v })} />
        </label>
        <div className={x.strip} role="group" aria-label="تواريخ سريعة">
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
          <b aria-live="polite">{query.count}</b>
          <button type="button" aria-label="زيادة عدد الركاب" disabled={query.count >= 5} onClick={() => set({ count: query.count + 1 })}>
            <Icon name="plus" />
          </button>
        </div>
        {error && <p className={x.error} role="alert">{error}</p>}
        <button type="submit" className={`${x.btnPrimary} ${x.wide}`} disabled={pending}>
          {pending ? 'جارٍ البحث' : 'اعرض الرحلات'}
        </button>
      </form>
    </>
  );
}

/* ───────── trips ───────── */
type Sort = 'time' | 'price' | 'fast';

interface Filter {
  sort: Sort;
  morning: boolean;
}

function TripsPage({ query, bookings, filter, setFilter, onDay, onBus, onPick, href, go }: { query: Query; bookings: Booking[]; filter: Filter; setFilter: (f: Filter) => void; onDay: (date: string) => void; onBus: () => void; onPick: (id: string) => void; href: Href; go: Go }) {
  const [open, setOpen] = useState<number | null>(null);
  const { sort, morning: morningOnly } = filter;
  const line = hasLine(query.from, query.to, query.mode);
  const all = MODES[query.mode].slots
    .map((_, i) => buildTrip(query.from, query.to, query.date, query.mode, i, 'eco'))
    .filter((t) => line && query.from !== query.to && hoursLeft(t) > 0.5);
  const list = all
    .filter((t) => !morningOnly || t.depart < 720)
    .sort((a, b) => (sort === 'price' ? a.price - b.price : sort === 'fast' ? a.duration - b.duration : a.depart - b.depart));

  const seatsLeft = (t: Trip) => {
    const booked = bookedSeats(bookings, t);
    return rowsOf(t.mode).reduce((n, row) => n + row.letters.filter((l) => !blockOf(t, row, `${row.n}${l}`, query.group, booked)).length, 0);
  };

  return (
    <>
      <Head title={`${cityOf(query.from)!.name} إلى ${cityOf(query.to)!.name}`} back={{ to: href('search'), go: () => go('search') }} />
      <div className={x.days}>
        <button type="button" disabled={query.date <= localToday()} onClick={() => onDay(addDays(query.date, -1))}>
          <Icon name="chevR" size={16} /> <span className={x.srOnly}>اليوم </span>السابق
        </button>
        <b aria-live="polite">{day(query.date)}</b>
        <button type="button" disabled={query.date >= addDays(localToday(), 60)} onClick={() => onDay(addDays(query.date, 1))}>
          <span className={x.srOnly}>اليوم </span>التالي <Icon name="chevL" size={16} />
        </button>
      </div>
      <div className={x.sorts} role="group" aria-label="ترتيب وتصفية">
        {([['time', 'الأبكر'], ['price', 'الأرخص'], ['fast', 'الأسرع']] as const).map(([id, label]) => (
          <button key={id} type="button" aria-pressed={sort === id} onClick={() => setFilter({ ...filter, sort: id })}>{label}</button>
        ))}
        <button type="button" aria-pressed={morningOnly} onClick={() => setFilter({ ...filter, morning: !morningOnly })}>صباحاً فقط</button>
      </div>
      {!line ? (
        <Empty title="لا يوجد خط قطار بين المدينتين" hint="سافر بالحافلة على المسار نفسه." action={<button type="button" className={x.btnPrimary} onClick={onBus}>اعرض رحلات الحافلة</button>} />
      ) : list.length === 0 ? (
        <Empty
          title="لا توجد رحلات متبقية بهذه الخيارات"
          hint="جرّب اليوم التالي أو أزل التصفية."
          action={<button type="button" className={x.btnPrimary} onClick={() => (morningOnly ? setFilter({ ...filter, morning: false }) : onDay(addDays(query.date, 1)))}>{morningOnly ? 'أزل التصفية' : 'رحلات اليوم التالي'}</button>}
        />
      ) : (
        <ul className={x.trips}>
          {list.map((t) => {
            const expanded = open === t.index;
            return (
              <li key={t.id} className={x.trip}>
                <button type="button" className={x.tripMain} aria-expanded={expanded} onClick={() => setOpen(expanded ? null : t.index)}>
                  <RouteLine trip={t} />
                  <span className={x.price}>
                    <small>من</small>
                    <b>{money(t.price)}</b>
                  </span>
                  <span className={x.tripFoot}>
                    <span>رحلة {t.code}</span>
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
                          <button type="button" className={x.btnPrimary} disabled={free < query.count} onClick={() => onPick(trip.id)}>
                            {money(trip.price)}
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
    setDraft({ ...draft, tripId: trip.id, seats: next });
  };

  return (
    <>
      <Head title="اختيار المقاعد" sub={`${CLASSES[trip.klass].label}، ${timeLabel(trip.depart)}، ${day(trip.date)}`} back={{ to: href('trips'), go: () => go('trips') }} />
      <p className={x.rule}>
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
          <small>{chosen.length} من {query.count}، الإجمالي {money(round2(trip.price * chosen.length))}</small>
        </div>
        <button type="button" className={x.btnPrimary} disabled={chosen.length !== query.count} onClick={() => go('passengers', trip.id)}>
          التالي <Icon name="arrowL" size={18} />
        </button>
      </div>
    </>
  );
}

/* ───────── passengers ───────── */
function PassengersPage({ trip, seats, group, draft, setDraft, saved, setSaved, lastPhone, onBook, href, go }: { trip: Trip; seats: string[]; group: Group; draft: Draft; setDraft: (d: Draft) => void; saved: Saved[]; setSaved: (list: Saved[]) => void; lastPhone: string; onBook: (b: Booking) => void; href: Href; go: Go }) {
  const people = seats.map((seat, i) => ({ seat, ...(draft.people[i] ?? { name: '', doc: '', child: false, save: false }) }));
  const phone = draft.phone || lastPhone;
  const [agree, setAgree] = useState(false);
  const [tried, setTried] = useState(false);
  const [removed, setRemoved] = useState<Saved[] | null>(null);
  const [pending, run] = usePending();

  const patch = (i: number, p: Partial<Person>) => {
    const next = people.map(({ name, doc, child, save }) => ({ name, doc, child, save }));
    next[i] = { ...next[i], ...p };
    setDraft({ ...draft, people: [...next, ...draft.people.slice(next.length)] });
  };
  const nameErr = (p: Person) => (p.name.trim().split(/\s+/).length < 2 ? 'اكتب الاسم الأول واسم العائلة.' : '');
  const docErr = (p: Person) =>
    !/^[12]\d{9}$/.test(p.doc) ? 'أدخل 10 أرقام تبدأ بـ 1 أو 2.' : people.filter((o) => o.doc === p.doc).length > 1 ? 'أدخل رقماً مختلفاً لكل راكب.' : '';
  const phoneErr = /^05\d{8}$/.test(phone) ? '' : 'أدخل 10 أرقام تبدأ بـ 05.';
  const allChildren = people.every((p) => p.child);
  const total = fareOf(trip.price, people);
  const children = people.filter((p) => p.child).length;
  const vat = total - total / 1.15;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (people.some((p) => nameErr(p) || docErr(p)) || phoneErr || !agree || allChildren) return;
    const passengers = people.map((p) => ({ seat: p.seat, name: p.name.trim(), doc: p.doc, child: p.child }));
    const keep = people.filter((p) => p.save).map((p) => ({ name: p.name.trim(), doc: p.doc }));
    const no = `MHT-${Array.from(uid() + uid(), (c) => '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'[hash(c + uid()) % 32]).slice(0, 6).join('')}`;
    run(() => {
      if (keep.length) setSaved([...keep, ...saved.filter((o) => !keep.some((k) => k.doc === o.doc))]);
      onBook({ no, tripId: trip.id, group, passengers, phone, total, cancelled: false, refund: 0, payments: [{ kind: 'fare', amount: total, on: localToday() }] });
    }, 900);
  };

  return (
    <>
      <Head title="بيانات الركاب" sub={`رحلة ${trip.code}، ${day(trip.date)}`} back={{ to: href('seats', trip.id), go: () => go('seats', trip.id) }} />
      <form className={x.form} onSubmit={submit} noValidate>
        {people.map((p, i) => (
          <fieldset key={p.seat} className={x.person}>
            <legend>الراكب {i + 1}، مقعد {seatLabel(p.seat)}</legend>
            {saved.length > 0 && (
              <div className={x.saved} role="group" aria-label="المسافرون المحفوظون">
                <span className={x.savedTitle}>المسافرون المحفوظون</span>
                {saved.map((o) => (
                  <span key={o.doc} className={x.savedChip}>
                    <button type="button" aria-pressed={p.doc === o.doc} onClick={() => patch(i, { name: o.name, doc: o.doc })}>{o.name}</button>
                    <button type="button" aria-label={`احذف ${o.name} من المحفوظين`} onClick={() => { setRemoved(saved); setSaved(saved.filter((v) => v.doc !== o.doc)); }}>
                      <Icon name="x" size={14} />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <label className={x.field}>
              <span>الاسم الكامل</span>
              <input className={x.input} value={p.name} aria-invalid={tried && !!nameErr(p)} onChange={(e) => patch(i, { name: e.target.value })} autoComplete="off" />
              {tried && nameErr(p) && <em className={x.error}>{nameErr(p)}</em>}
            </label>
            <label className={x.field}>
              <span>رقم الهوية أو الإقامة</span>
              <input className={x.input} inputMode="numeric" dir="ltr" maxLength={10} value={p.doc} aria-invalid={tried && !!docErr(p)} onChange={(e) => patch(i, { doc: e.target.value.replace(/\D/g, '') })} />
              {tried && docErr(p) && <em className={x.error}>{docErr(p)}</em>}
            </label>
            <label className={x.check}>
              <input type="checkbox" checked={p.child} onChange={(e) => patch(i, { child: e.target.checked })} />
              طفل دون 12 سنة (نصف الأجرة)
            </label>
            <label className={x.check}>
              <input type="checkbox" checked={p.save} onChange={(e) => patch(i, { save: e.target.checked })} />
              احفظ للمرة القادمة
            </label>
          </fieldset>
        ))}
        {removed && <Undo text="حُذف المسافر من المحفوظين" onUndo={() => { setSaved(removed); setRemoved(null); }} />}
        <label className={x.field}>
          <span>جوال التواصل</span>
          <input className={x.input} type="tel" dir="ltr" maxLength={10} placeholder="05xxxxxxxx" value={phone} aria-invalid={tried && !!phoneErr} onChange={(e) => setDraft({ ...draft, phone: e.target.value.replace(/\D/g, '') })} />
          {tried && phoneErr && <em className={x.error}>{phoneErr}</em>}
        </label>
        <dl className={x.summary}>
          <div><dt>{arCount(seats.length, 'تذكرة واحدة', 'تذكرتان', 'تذاكر', 'تذكرة')}</dt><dd>{money(total - vat)}</dd></div>
          {children > 0 && <div><dt>منها {arCount(children, 'تذكرة طفل واحدة', 'تذكرتا طفل', 'تذاكر أطفال', 'تذكرة طفل')}</dt><dd>خصم 50%</dd></div>}
          <div><dt>ضريبة القيمة المضافة 15%</dt><dd>{sar(vat, 2)}</dd></div>
          <div className={x.grand}><dt>الإجمالي</dt><dd>{sar(total, 2)}</dd></div>
        </dl>
        <label className={x.check}>
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
          اطلعت على رسوم التغيير والإلغاء
        </label>
        {tried && !agree && <em className={x.error}>حدّد خانة الرسوم للمتابعة.</em>}
        {tried && allChildren && <em className={x.error} role="alert">أضف راكباً بالغاً واحداً على الأقل.</em>}
        <button type="submit" className={`${x.btnPrimary} ${x.wide}`} disabled={pending}>
          {pending ? 'جارٍ الإصدار' : 'أكّد الحجز'}
        </button>
        <p className={x.note}>لا يُسحب أي مبلغ في هذه النسخة</p>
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
  const leaves = (b: Booking) => {
    const t = parseTrip(b.tripId);
    return t ? hoursLeft(t) : 0;
  };
  list.sort((a, b) => (tab === 'next' ? leaves(a) - leaves(b) : leaves(b) - leaves(a)));
  return (
    <>
      <Head title="رحلاتي" />
      <div className={x.toggle} role="group" aria-label="تصفية الرحلات">
        <button type="button" aria-pressed={tab === 'next'} onClick={() => setTab('next')}>القادمة</button>
        <button type="button" aria-pressed={tab === 'past'} onClick={() => setTab('past')}>السابقة والملغاة</button>
      </div>
      {bookings.length === 0 ? (
        <Empty title="لا حجوزات بعد" hint="احجز رحلة وستظهر تذكرتها هنا." action={<Link className={x.btnPrimary} to={href('search')} go={() => go('search')}>ابحث عن رحلة</Link>} />
      ) : list.length === 0 ? (
        <Empty title={tab === 'next' ? 'لا رحلات قادمة' : 'لا رحلات سابقة'} hint={tab === 'next' ? 'احجز رحلة وستظهر تذكرتها هنا.' : undefined} action={<Link className={x.btnPrimary} to={href('search')} go={() => go('search')}>ابحث عن رحلة</Link>} />
      ) : (
        <ul className={x.trips}>
          {list.map((b) => {
            const t = parseTrip(b.tripId);
            if (!t) return null;
            return (
              <li key={b.no} className={x.trip}>
                <Link to={href('tickets', b.no)} go={() => go('tickets', b.no)} className={`${x.tripMain} ${x.ticketRow}`}>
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

function Pass({ booking, trip, p }: { booking: Booking; trip: Trip; p: Passenger }) {
  return (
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
          <div><dt>الرصيف</dt><dd>{gateOf(trip)}</dd></div>
          <div className={x.passSeat}><dt>المقعد</dt><dd>{seatLabel(p.seat)}</dd></div>
        </dl>
        <div className={x.tear} aria-hidden="true"><i /></div>
        <div className={x.stub}>
          {booking.cancelled ? (
            <p className={x.voided}>ملغاة</p>
          ) : (
            <>
              <dl className={x.stubFacts}>
                <div><dt>المقعد</dt><dd>{seatLabel(p.seat)}</dd></div>
                <div><dt>الرصيف</dt><dd>{gateOf(trip)}</dd></div>
                <div><dt>المغادرة</dt><dd>{timeLabel(trip.depart)}</dd></div>
              </dl>
              <div className={x.stubCode}>
                {hoursLeft(trip) > 0 ? (
                  <>
                    <Barcode value={booking.no} />
                    <small><bdi>{booking.no}</bdi></small>
                    <small>يغلق الصعود قبل المغادرة بـ 10 دقائق</small>
                  </>
                ) : (
                  <p className={x.used}>استُخدمت</p>
                )}
              </div>
            </>
          )}
        </div>
      </article>
  );
}

function BoardingPass({ booking, trip }: { booking: Booking; trip: Trip }) {
  const [at, setAt] = useState(0);
  const p = booking.passengers[Math.min(at, booking.passengers.length - 1)];
  return (
    <>
      {booking.passengers.length > 1 && (
        <div className={x.toggle} role="group" aria-label="اختر الراكب">
          {booking.passengers.map((q, i) => (
            <button key={q.seat} type="button" aria-pressed={i === at} onClick={() => setAt(i)}>{q.name.split(' ')[0]}</button>
          ))}
        </div>
      )}
      <Pass booking={booking} trip={trip} p={p} />
    </>
  );
}

/** every passenger's pass, one per page; only visible on paper */
function PrintPasses({ booking, trip }: { booking: Booking; trip: Trip }) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  if (!ready) return null;
  return createPortal(
    <div className={`${x.theme} ${x.printRoot}`} dir="rtl">
      {booking.passengers.map((p) => <Pass key={p.seat} booking={booking} trip={trip} p={p} />)}
    </div>,
    document.body,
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
  const options = MODES[trip.mode].slots
    .map((_, i) => buildTrip(trip.from, trip.to, date, trip.mode, i, trip.klass))
    .filter((t) => t.id !== trip.id && hoursLeft(t) > 0.5);
  const chosen = options.find((t) => t.index === pick);
  const seats = chosen ? seatsFor(chosen, booking, bookings) : null;
  const fee = (tier.change ?? 0) * booking.passengers.length;
  const fare = chosen ? fareOf(chosen.price, booking.passengers) : booking.total;
  const diff = round2(fare - booking.total);
  const due = round2(fee + diff);
  const apply = () => {
    if (!chosen || !seats) return;
    const payments: Payment[] = [...booking.payments];
    if (fee) payments.push({ kind: 'fee', amount: fee, on: localToday() });
    if (diff) payments.push({ kind: 'diff', amount: diff, on: localToday() });
    onApply({ ...booking, tripId: chosen.id, total: fare, payments, passengers: booking.passengers.map((p, i) => ({ ...p, seat: seats[i] })) });
  };

  return (
    <Sheet title="تغيير الموعد" onClose={onClose}>
      <div className={x.sheetBody}>
        <label className={x.field}>
          <span>التاريخ الجديد</span>
          <DateInput min={localToday()} max={addDays(localToday(), 60)} value={date} onChange={(v) => { setDate(v || trip.date); setPick(null); }} />
        </label>
        {options.length === 0 && <p className={x.note}>لا رحلات أخرى في هذا اليوم، اختر تاريخاً مختلفاً.</p>}
        <div className={x.options} role="group" aria-label="المواعيد المتاحة">
          {options.map((t) => (
            <button key={t.id} type="button" aria-pressed={pick === t.index} disabled={!seatsFor(t, booking, bookings)} onClick={() => setPick(t.index)}>
              <b>{timeLabel(t.depart)}</b>
              <span>{seatsFor(t, booking, bookings) ? money(t.price) : 'ممتلئة'}</span>
            </button>
          ))}
        </div>
        {chosen && seats && (
          <dl className={x.summary} aria-live="polite">
            <div><dt>رسوم التغيير</dt><dd>{money(fee)}</dd></div>
            <div><dt>فرق الأجرة</dt><dd>{diff === 0 ? 'لا فرق' : `${diff > 0 ? 'زيادة' : 'نقص'} ${money(Math.abs(diff))}`}</dd></div>
            <div className={x.grand}><dt>{due >= 0 ? 'المطلوب دفعه' : 'المسترد لك'}</dt><dd>{money(Math.abs(due))}</dd></div>
            <div><dt>المقاعد الجديدة</dt><dd>{seats.map(seatLabel).join('، ')}</dd></div>
          </dl>
        )}
        <button type="button" className={`${x.btnPrimary} ${x.wide}`} disabled={!chosen || !seats} onClick={apply}>
          أكّد التغيير
        </button>
      </div>
    </Sheet>
  );
}

const PAY_LABEL: Record<Payment['kind'], string> = { fare: 'أجرة الحجز', fee: 'رسوم التغيير', diff: 'فرق الأجرة', refund: 'استرداد' };

function TicketPage({ booking, trip, onPanel, onToast, href, go }: { booking: Booking; trip: Trip; onPanel: (p: Panel) => void; onToast: (text: string, tone?: 'ok' | 'err') => void; href: Href; go: Go }) {
  const copy = () =>
    Promise.resolve()
      .then(() => navigator.clipboard.writeText(shareText(booking, trip)))
      .then(() => onToast('نُسخت تفاصيل الرحلة'), () => onToast('تعذّر النسخ، اسمح للمتصفح بالوصول إلى الحافظة.', 'err'));
  const hours = hoursLeft(trip);
  const live = !booking.cancelled && hours > 0;
  return (
    <>
      <Head title="بطاقة الصعود" sub={day(trip.date)} back={{ to: href('tickets'), go: () => go('tickets') }} />
      <BoardingPass booking={booking} trip={trip} />
      <PrintPasses booking={booking} trip={trip} />
      <div className={x.share}>
        {!booking.cancelled && <button type="button" onClick={copy}>نسخ للواتساب</button>}
        <button type="button" onClick={() => window.print()}>طباعة</button>
        {live && <button type="button" className={x.textLink} onClick={() => downloadIcs(booking, trip)}>أضف إلى التقويم</button>}
      </div>
      {booking.cancelled && <p className={x.rule}>أُلغي الحجز، والمبلغ المسترد {money(booking.refund)}.</p>}
      <section className={x.receipt}>
        <h2>تفاصيل الدفع</h2>
        <dl className={x.summary}>
          {booking.payments.map((p, i) => (
            <div key={i}><dt>{PAY_LABEL[p.kind]}، {gDate(p.on)}</dt><dd>{p.amount < 0 ? `مسترد ${money(-p.amount)}` : money(p.amount)}</dd></div>
          ))}
          <div><dt>ضريبة 15% ضمن الأجرة</dt><dd>{money(booking.total - booking.total / 1.15)}</dd></div>
          <div className={x.grand}><dt>صافي المدفوع</dt><dd>{money(paidOf(booking))}</dd></div>
          <div><dt>جوال التواصل</dt><dd><bdi dir="ltr">{booking.phone}</bdi></dd></div>
        </dl>
      </section>
      {live && (
        <div className={x.actions}>
          <button type="button" className={x.btn} disabled={tierOf(hours) === 2} onClick={() => onPanel('change')}>
            <Icon name="calendar" size={18} /> عدّل الموعد
          </button>
          <button type="button" className={x.btnDanger} onClick={() => onPanel('cancel')}>ألغِ الحجز</button>
          {tierOf(hours) === 2 && <p className={x.note}>يتوقف التغيير قبل المغادرة بأقل من 3 ساعات.</p>}
        </div>
      )}
    </>
  );
}

function CancelDialog({ booking, trip, onClose, onCancel }: { booking: Booking; trip: Trip; onClose: () => void; onCancel: (refund: number) => void }) {
  const current = tierOf(hoursLeft(trip));
  const fee = round2(booking.total * TIERS[current].cancel);
  const refund = round2(booking.total - fee);
  return (
    <Sheet title="إلغاء الحجز؟" onClose={onClose}>
      <ul className={x.tiers}>
        {TIERS.map((t, i) => (
          <li key={t.label} aria-current={i === current ? 'true' : undefined}>
            <span>{t.label}{i === current ? ' (ينطبق عليك)' : ''}</span>
            <b>{t.cancel * 100}%</b>
          </li>
        ))}
      </ul>
      <dl className={x.summary}>
        <div><dt>أجرة الرحلة</dt><dd>{money(booking.total)}</dd></div>
        <div><dt>رسوم الإلغاء</dt><dd>{money(fee)}</dd></div>
        <div className={x.grand}><dt>المسترد لك</dt><dd>{money(refund)}</dd></div>
      </dl>
      <div className={x.actions}>
        <button type="button" className={x.btn} onClick={onClose}>أبقِ الحجز</button>
        <button type="button" className={x.btnDanger} onClick={() => onCancel(refund)}>ألغِ الحجز</button>
      </div>
    </Sheet>
  );
}

const TITLES: Record<Page, string> = { search: 'البحث', trips: 'الرحلات', seats: 'المقاعد', passengers: 'الركاب', tickets: 'رحلاتي' };

export default function Mahatta() {
  const { page, param, go, href } = useRoute('mahatta', PAGES, PAGES[0]);
  const [query, setQuery] = usePersisted<Query>('mahatta:query', seedQuery);
  const [bookings, setBookings] = usePersisted<Booking[]>('mahatta:bookings2', seedBookings);
  const [draft, setDraft] = usePersisted<Draft>('mahatta:draft2', { tripId: '', seats: [], people: [], phone: '' });
  const [saved, setSaved] = usePersisted<Saved[]>('mahatta:saved', seedSaved);
  const [filter, setFilter] = useState<Filter>({ sort: 'time', morning: false });
  const [panel, setPanel] = useState<{ kind: Panel; no: string }>({ kind: null, no: '' });
  const [toast, show] = useToast();
  useTitle(`${TITLES[page]} | محطة`);

  const trip = page === 'seats' || page === 'passengers' ? parseTrip(param) : null;
  const booking = page === 'tickets' && param ? bookings.find((b) => b.no === param) : undefined;
  const bookingTrip = booking ? parseTrip(booking.tripId) : null;
  const today = localToday();
  const liveQuery = query.date < today ? { ...query, date: today } : query;
  const upcoming = bookings.filter((b) => {
    const t = parseTrip(b.tripId);
    return !b.cancelled && !!t && hoursLeft(t) > 0;
  }).length;

  // the trips page takes an optional date param from the previous/next day buttons
  const tripsQuery = page === 'trips' && isDate(param) && param >= today ? { ...liveQuery, date: param } : liveQuery;

  // a sheet belongs to the ticket it was opened on; navigating away drops it
  const openPanel = panel.no === param ? panel.kind : null;
  const closePanel = () => setPanel({ kind: null, no: '' });

  const pickTrip = (id: string) => {
    setQuery(tripsQuery);
    if (draft.tripId !== id) setDraft({ ...draft, tripId: id, seats: [] });
    go('seats', id);
  };
  const book = (b: Booking) => {
    setBookings((list) => [b, ...list]);
    setDraft({ tripId: '', seats: [], people: [], phone: '' });
    go('tickets', b.no);
    show('صدرت التذاكر');
  };
  const update = (next: Booking, message: string) => {
    setBookings((list) => list.map((b) => (b.no === next.no ? next : b)));
    closePanel();
    show(message);
  };

  useStartBlank(() => {
    const seededNos = new Set(seedBookings().map((b) => b.no));
    const seededDocs = new Set(seedSaved().map((p) => p.doc));
    setBookings((list) => list.filter((b) => !seededNos.has(b.no)));
    setSaved((list) => list.filter((p) => !seededDocs.has(p.doc)));
    closePanel();
    if (page === 'tickets' && param) go('tickets');
  });

  const view = () => {
    if (page === 'trips' && param && (!isDate(param) || param < today)) return <Missing title="تاريخ غير صالح" href={href} go={go} />;
    if (page === 'trips') return <TripsPage query={tripsQuery} bookings={bookings} filter={filter} setFilter={setFilter} onDay={(date) => { setQuery({ ...tripsQuery, date }); go('trips', date); }} onBus={() => setQuery({ ...tripsQuery, mode: 'bus' })} onPick={pickTrip} href={href} go={go} />;
    if (page === 'seats' || page === 'passengers') {
      if (!trip || hoursLeft(trip) <= 0) return <Missing title="الرحلة غير متاحة" href={href} go={go} />;
      const booked = bookedSeats(bookings, trip);
      const rows = rowsOf(trip.mode);
      const seats = draft.tripId === trip.id
        ? draft.seats.filter((seat) => rows.some((r) => `${r.n}` === seat.slice(0, -1) && !blockOf(trip, r, seat, query.group, booked)))
        : [];
      if (page === 'passengers' && seats.length === query.count) return <PassengersPage key={`${trip.id}:${seats.join()}`} trip={trip} seats={seats} group={query.group} draft={draft} setDraft={setDraft} saved={saved} setSaved={setSaved} lastPhone={bookings[0]?.phone ?? ''} onBook={book} href={href} go={go} />;
      return <SeatsPage trip={trip} query={query} bookings={bookings} draft={draft} setDraft={setDraft} href={href} go={go} />;
    }
    if (page === 'tickets') {
      if (!param) return <TicketList bookings={bookings} href={href} go={go} />;
      if (!booking || !bookingTrip) return <Missing title="الحجز غير موجود" href={href} go={go} />;
      return <TicketPage key={booking.no} booking={booking} trip={bookingTrip} onPanel={(kind) => setPanel({ kind, no: booking.no })} onToast={show} href={href} go={go} />;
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
          <p>تذاكر الحافلات والقطارات بين ثماني مدن. لكل راكب حقيبة 25 كجم وحقيبة يد 7 كجم.</p>
        </div>
      }
      tabs={
        <nav className={x.tabs} aria-label="أقسام التطبيق">
          <Link to={href('search')} go={() => go('search')} current={page !== 'tickets'}>
            <Icon name="search" size={20} />
            حجز
          </Link>
          <Link to={href('tickets')} go={() => go('tickets')} current={page === 'tickets'}>
            <Icon name="card" size={20} />
            رحلاتي
            {upcoming > 0 && <small>{upcoming}</small>}
          </Link>
        </nav>
      }
      overlay={
        <>
          {openPanel === 'change' && booking && bookingTrip && <ChangeSheet booking={booking} trip={bookingTrip} bookings={bookings} onClose={closePanel} onApply={(next) => update(next, 'عُدّل الموعد')} />}
          {openPanel === 'cancel' && booking && bookingTrip && <CancelDialog booking={booking} trip={bookingTrip} onClose={closePanel} onCancel={(refund) => update({ ...booking, cancelled: true, refund, payments: [...booking.payments, { kind: 'refund', amount: -refund, on: localToday() }] }, 'أُلغي الحجز')} />}
          <Toast toast={toast} />
        </>
      }
    >
      <main className={x.page}>{view()}</main>
    </PhoneStage>
  );
}
