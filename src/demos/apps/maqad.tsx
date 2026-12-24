import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/noto-kufi-arabic/700.css';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { PhoneStage, arCount, gDate, sar, timeLabel, usePending } from '../gulf';
import { Icon } from '../icons';
import { useRoute, useTitle, useToast, usePersisted, useStartBlank } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';
import x from './maqad.module.css';

const PAGES = ['now', 'film', 'seats', 'checkout', 'tickets'] as const;
type Page = (typeof PAGES)[number];

/* ───────── catalogue (all fictional) ───────── */
type Genre = 'adventure' | 'drama' | 'scifi' | 'family' | 'mystery';
type Hall = 'std' | 'giant' | 'lounge';
type Art = 'dunes' | 'orbit' | 'sea' | 'kite' | 'tower' | 'falcon';

interface Film {
  id: string;
  title: string;
  genre: Genre;
  minutes: number;
  age: string;
  art: Art;
  halls: Hall[];
  lang: string;
  cast: string;
  story: string;
  /** show indexes this film does not play */
  skip: number[];
}

const FILMS: Film[] = [
  { id: 'qafila', title: 'قافلة الرمل الأخير', genre: 'adventure', minutes: 128, age: '+12', art: 'dunes', halls: ['std', 'giant', 'lounge'], lang: 'عربي', cast: 'سلمان الحربي، ريم القحطاني', story: 'دليلة شابة تقود قافلة عبر صحراء لا تظهر على أي خريطة، بحثاً عن بئر تركها جدها في دفتر قديم.', skip: [] },
  { id: 'madar', title: 'مدار بلا نهار', genre: 'scifi', minutes: 141, age: '+12', art: 'orbit', halls: ['giant', 'lounge', 'std'], lang: 'إنجليزي، ترجمة عربية', cast: 'Daniel Reyes، Mira Holt', story: 'طاقم محطة فضائية يكتشف أن الشمس لم تشرق على نافذتهم منذ ثلاثة أيام، والأجهزة تقول إن كل شيء طبيعي.', skip: [0, 6] },
  { id: 'mawj', title: 'رسائل الموج', genre: 'drama', minutes: 112, age: 'للجميع', art: 'sea', halls: ['std', 'lounge'], lang: 'عربي', cast: 'نورة الشهري، ماجد الزهراني', story: 'صيّاد متقاعد في ينبع يعثر على زجاجات فيها رسائل بخط ابنته، ويبدأ رحلة لمعرفة من ألقاها.', skip: [3] },
  { id: 'tayyara', title: 'طيارة ورق', genre: 'family', minutes: 94, age: 'للجميع', art: 'kite', halls: ['std'], lang: 'عربي', cast: 'أصوات: لين المطيري، تركي الدوسري', story: 'طفلان يصنعان أكبر طيارة ورق في الحي، فتحملهما الريح إلى مدينة كل ما فيها معلّق في الهواء.', skip: [2, 3] },
  { id: 'burj', title: 'الطابق الثالث عشر', genre: 'mystery', minutes: 106, age: '+15', art: 'tower', halls: ['std', 'giant'], lang: 'عربي', cast: 'هند الغامدي، بدر الشمري', story: 'مصعد في برج سكني يتوقف كل ليلة عند طابق لا وجود له في المخططات، وحارس العمارة وحده يعرف السبب.', skip: [0, 4] },
  { id: 'saqr', title: 'صقر القمم', genre: 'adventure', minutes: 118, age: '+9', art: 'falcon', halls: ['giant', 'std'], lang: 'إنجليزي، ترجمة عربية', cast: 'Noah Keller، Lena Ortiz', story: 'فتى في قرية جبلية يربي فرخ صقر جريح، ويتعلم منه كيف يعود إلى القمة بعد السقوط.', skip: [2] },
];
const filmById = new Map(FILMS.map((f) => [f.id, f]));

const GENRES: { id: Genre | 'all'; label: string }[] = [
  { id: 'all', label: 'الكل' },
  { id: 'adventure', label: 'مغامرة' },
  { id: 'drama', label: 'دراما' },
  { id: 'scifi', label: 'خيال علمي' },
  { id: 'family', label: 'عائلي' },
  { id: 'mystery', label: 'غموض' },
];
const genreLabel = (g: Genre) => GENRES.find((i) => i.id === g)?.label ?? '';

const HALLS: Record<Hall, { name: string; price: number; note: string }> = {
  std: { name: 'القاعة العادية', price: 47, note: 'Dolby 7.1، صف G وH مميز' },
  giant: { name: 'الشاشة العملاقة', price: 68, note: 'شاشة 22 متر، ليزر 4K' },
  lounge: { name: 'اللاونج', price: 104, note: 'كرسي مائل، طلبات إلى المقعد' },
};

const SHOWS: { hall: Hall; at: number; screen: number }[] = [
  { hall: 'std', at: 745, screen: 2 },
  { hall: 'std', at: 965, screen: 2 },
  { hall: 'std', at: 1175, screen: 2 },
  { hall: 'std', at: 1370, screen: 2 },
  { hall: 'giant', at: 870, screen: 5 },
  { hall: 'giant', at: 1115, screen: 5 },
  { hall: 'giant', at: 1325, screen: 5 },
  { hall: 'lounge', at: 1045, screen: 7 },
  { hall: 'lounge', at: 1280, screen: 7 },
];
const plays = (film: Film, idx: number) => !!SHOWS[idx] && film.halls.includes(SHOWS[idx].hall) && !film.skip.includes(idx);

const BRANCHES = [
  { id: 'riyadh', name: 'الرياض، حي الياسمين' },
  { id: 'jeddah', name: 'جدة، حي الشاطئ' },
];
const branchName = (id: string) => BRANCHES.find((b) => b.id === id)?.name ?? BRANCHES[0].name;

const COMBOS = [
  { id: 'solo', name: 'وجبة فردية', desc: 'فشار وسط + مشروب غازي', price: 28 },
  { id: 'duo', name: 'وجبة لشخصين', desc: 'فشار كبير + 2 مشروب', price: 46 },
  { id: 'kids', name: 'وجبة أطفال', desc: 'فشار صغير، عصير', price: 24 },
  { id: 'nachos', name: 'ناتشوز جبن', desc: 'طبق مع صلصة', price: 32 },
] as const;

const COMING = [
  { id: 'sahil', title: 'ليالي الساحل', days: 9 },
  { id: 'khareta', title: 'خريطة جدتي', days: 23 },
  { id: 'sada', title: 'صدى الوادي', days: 51 },
];

const ROWS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
const COLS = [1, 2, 3, 4, 5, 6, 7, 8];
const PREMIUM_ROWS = ['G', 'H'];
const PREMIUM_EXTRA = 20;
const MAX_SEATS = 8;
const PROMO = 'MAQAD10';

/* ───────── bookings ───────── */
interface Pick {
  filmId: string;
  date: string;
  idx: number;
  branch: string;
}
interface Draft extends Pick {
  seats: string[];
  snacks: Record<string, number>;
}
interface Booking extends Draft {
  id: string;
  total: number;
  pay: string;
  cancelled: boolean;
  name: string;
  phone: string;
  discount: number;
  card4?: string;
  seed?: boolean;
}

const pad = (n: number) => String(n).padStart(2, '0');
/** local calendar date, so the day does not lag behind after midnight in Riyadh */
const localIso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayIso = () => localIso(new Date());
const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + n);
  return localIso(d);
};

const seedBookings = (): Booking[] => {
  const make = (id: string, filmId: string, offset: number, idx: number, seats: string[], snacks: Record<string, number>, name: string, phone: string, pay: string, cancelled = false): Booking => ({
    id, filmId, date: addDays(todayIso(), offset), idx, branch: 'riyadh', seats, snacks, name, phone, pay, cancelled, discount: 0, seed: true,
    total: seatsTotal(seats, SHOWS[idx].hall) + snacksTotal(snacks),
  });
  return [
    make('MQ-48213', 'madar', 2, 5, ['E4', 'E5'], { duo: 1 }, 'سارة العنزي', '0551234567', 'بطاقة'),
    make('MQ-47730', 'tayyara', 5, 1, ['F2', 'F3', 'F4', 'F5', 'F6', 'F7'], { kids: 2 }, 'عبدالرحمن بن محمد آل الشيخ مبارك', '0504418820', 'Apple Pay'),
    make('MQ-41876', 'qafila', 4, 1, ['D4', 'D5'], {}, 'نواف الدوسري', '0537702145', 'Apple Pay', true),
    make('MQ-39007', 'mawj', -9, 2, ['C3', 'C4', 'C5'], {}, 'ريم الحربي', '0569013372', 'Apple Pay'),
    make('MQ-36514', 'tayyara', -23, 0, ['B3', 'B4'], { kids: 2 }, 'فهد القحطاني', '', 'بطاقة'),
  ];
};

const hash = (str: string) => [...str].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);

const nowMinutes = () => {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
};
const started = (date: string, at: number) => date < todayIso() || (date === todayIso() && at <= nowMinutes());

const sameShow = (a: Pick, b: Pick) => a.filmId === b.filmId && a.date === b.date && a.idx === b.idx && a.branch === b.branch;

/** sold seats come in adjacent pairs, centre first; Thursday and Friday evenings sell more */
function takenSeats(pick: Pick, bookings: Booking[]) {
  const seed = hash(`${pick.filmId}${pick.date}${pick.idx}${pick.branch}`);
  const weekday = new Date(`${pick.date}T12:00:00`).getDay();
  const busyNight = (weekday === 4 || weekday === 5) && SHOWS[pick.idx].at >= 1020;
  // 9% to 71% of the hall, in pairs
  const sold = busyNight ? 15 + (seed % 8) : 3 + (seed % 14);
  const pairs = ROWS.flatMap((row, ri) =>
    [1, 3, 5, 7].map((c) => ({ row, c, score: Math.abs(ri - 4) + Math.abs(c + 0.5 - 4.5) * 0.8 + (hash(`${seed}-${ri}-${c}`) % 100) / 18 })),
  ).sort((a, b) => a.score - b.score);
  const taken = new Set<string>();
  pairs.slice(0, sold).forEach(({ row, c }) => taken.add(`${row}${c}`).add(`${row}${c + 1}`));
  bookings.filter((b) => !b.cancelled && sameShow(b, pick)).forEach((b) => b.seats.forEach((seat) => taken.add(seat)));
  return taken;
}

const seatPrice = (seat: string, hall: Hall) => HALLS[hall].price + (hall !== 'lounge' && PREMIUM_ROWS.includes(seat[0]) ? PREMIUM_EXTRA : 0);
const seatsTotal = (seats: string[], hall: Hall) => seats.reduce((a, seat) => a + seatPrice(seat, hall), 0);
const snacksTotal = (snacks: Record<string, number>) => COMBOS.reduce((a, c) => a + c.price * (snacks[c.id] ?? 0), 0);
const seatName = (seat: string) => `صف ${seat[0]} مقعد ${seat.slice(1)}`;
const seatCount = (n: number) => arCount(n, 'مقعد واحد', 'مقعدان', 'مقاعد', 'مقعداً');
const dayName = (offset: number, iso: string) => (offset === 0 ? 'اليوم' : offset === 1 ? 'غداً' : gDate(iso, { weekday: 'long' }));
const dayOffset = (iso: string) => Math.round((Date.parse(iso) - Date.parse(todayIso())) / 86_400_000);

/** best run of adjacent free seats: middle rows first, then closest to the centre */
function bestSeats(n: number, taken: Set<string>) {
  let best: { score: number; seats: string[] } | null = null;
  for (let ri = 0; ri < ROWS.length; ri++) {
    for (let start = 1; start + n - 1 <= COLS.length; start++) {
      const seats = Array.from({ length: n }, (_, i) => `${ROWS[ri]}${start + i}`);
      if (seats.some((seat) => taken.has(seat))) continue;
      const score = Math.abs(ri - 4) * 2 + Math.abs(start + (n - 1) / 2 - 4.5);
      if (!best || score < best.score) best = { score, seats };
    }
  }
  return best?.seats ?? null;
}

/* ───────── input helpers ───────── */
/** Arabic-Indic digits to Latin, drop separators, +966 / 00966 to a leading 0 */
const latinDigits = (v: string) => v.replace(/[٠-٩۰-۹]/g, (c) => String(c.charCodeAt(0) & 15));
const normalizePhone = (v: string) => latinDigits(v).replace(/[\s()-]/g, '').replace(/^(\+|00)?966/, '0').replace(/^00/, '0');
const normalizeText = (v: string) => v.trim().replace(/[\u064B-\u065F]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');

/* ───────── calendar and sharing ───────── */
function downloadIcs(name: string, lines: string[]) {
  const stamp = new Date().toISOString().replace(/[-:]|\.\d{3}/g, '');
  const body = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//maqad//tickets//AR', 'BEGIN:VEVENT', `UID:${name}@maqad`, `DTSTAMP:${stamp}`, ...lines, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const url = URL.createObjectURL(new Blob([body], { type: 'text/calendar;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name}.ics`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
/** floating local time: 20260105T211500 */
const icsTime = (iso: string, minutes: number) => {
  const d = new Date(`${iso}T00:00:00`);
  d.setMinutes(minutes);
  return `${localIso(d).replace(/-/g, '')}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
};
const longDate = (iso: string) => gDate(iso, { weekday: 'long', day: 'numeric', month: 'long' });

function ticketText(b: Booking) {
  const show = SHOWS[b.idx];
  return [
    filmById.get(b.filmId)?.title ?? '',
    `${longDate(b.date)}، ${timeLabel(show.at)}`,
    `${branchName(b.branch)}، قاعة ${show.screen}`,
    `المقاعد: ${b.seats.join(' ')}`,
    `رقم الحجز: ${b.id}`,
    `الإجمالي: ${sar(b.total)}`,
    `حصة الشخص: ${sar(b.total / b.seats.length, 2)}`,
  ].join('\n');
}

/* ───────── illustrations ───────── */
function Poster({ film }: { film: Film }) {
  return (
    <span className={`${x.poster} ${x[film.art]}`} aria-hidden="true">
      <i />
      <i />
      <i />
    </span>
  );
}

type Href = (p: Page, param?: string) => string;
type Go = (p: Page, param?: string) => void;
interface Nav {
  href: Href;
  go: Go;
}

function Back({ to, go, label }: { to: string; go: () => void; label: string }) {
  return (
    <Link to={to} go={go} className={x.back}>
      <Icon name="arrowR" size={20} />
      <span>{label}</span>
    </Link>
  );
}

/** empty state: a sentence, what to do, one action */
function Blank({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className={x.blank}>
      <strong>{title}</strong>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}

function NotFound({ nav, what }: { nav: Nav; what: string }) {
  return (
    <div className={x.page}>
      <h1 className={x.h1}>غير موجود</h1>
      <Blank
        title={what}
        hint="العرض غير متاح"
        action={
          <Link to={nav.href('now')} go={() => nav.go('now')} className={x.primary}>الأفلام</Link>
        }
      />
    </div>
  );
}

/* ───────── now showing ───────── */
interface Filtering {
  genres: Genre[];
  halls: Hall[];
}
const NO_FILTER: Filtering = { genres: [], halls: [] };
const GENRE_IDS: Genre[] = ['adventure', 'drama', 'scifi', 'family', 'mystery'];
const HALL_IDS: Hall[] = ['std', 'giant', 'lounge'];
const flip = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((i) => i !== item) : [...list, item]);
const seatsLeft = (pick: Pick, bookings: Booking[]) => ROWS.length * COLS.length - takenSeats(pick, bookings).size;

/** first show of this film that has not started, within the coming week */
function nextShow(film: Film, halls: Hall[]) {
  for (let day = 0; day < 7; day++) {
    const date = addDays(todayIso(), day);
    const idx = SHOWS.map((_, i) => i)
      .filter((i) => plays(film, i) && (!halls.length || halls.includes(SHOWS[i].hall)) && !started(date, SHOWS[i].at))
      .sort((a, b) => SHOWS[a].at - SHOWS[b].at)[0];
    if (idx !== undefined) return { day, date, idx };
  }
  return null;
}

function HallChecks({ options, chosen, change, count }: { options: Hall[]; chosen: Hall[]; change: (halls: Hall[]) => void; count?: (h: Hall) => number }) {
  return (
    <fieldset className={x.checks}>
      <legend>القاعة</legend>
      {options.map((h) => (
        <label key={h}>
          <input type="checkbox" checked={chosen.includes(h)} onChange={() => change(flip(chosen, h))} />
          <span>{HALLS[h].name}</span>
          {count && <small className={s.num}>{count(h)}</small>}
        </label>
      ))}
    </fieldset>
  );
}

function Filters({ value, change }: { value: Filtering; change: (v: Filtering) => void }) {
  return (
    <div className={x.filters}>
      <fieldset className={x.checks}>
        <legend>التصنيف</legend>
        {GENRE_IDS.map((g) => (
          <label key={g}>
            <input type="checkbox" checked={value.genres.includes(g)} onChange={() => change({ ...value, genres: flip(value.genres, g) })} />
            <span>{genreLabel(g)}</span>
            <small className={s.num}>{FILMS.filter((f) => f.genre === g).length}</small>
          </label>
        ))}
      </fieldset>
      <HallChecks options={HALL_IDS} chosen={value.halls} change={(halls) => change({ ...value, halls })} count={(h) => FILMS.filter((f) => f.halls.includes(h)).length} />
      {(value.genres.length > 0 || value.halls.length > 0) && (
        <button type="button" className={x.textBtn} onClick={() => change(NO_FILTER)}>مسح التصفية</button>
      )}
    </div>
  );
}

function Now({
  nav,
  branch,
  setBranch,
  bookings,
  query,
  setQuery,
  filter,
  setFilter,
}: {
  nav: Nav;
  branch: string;
  setBranch: (b: string) => void;
  bookings: Booking[];
  query: string;
  setQuery: (q: string) => void;
  filter: Filtering;
  setFilter: (v: Filtering) => void;
}) {
  const list = FILMS.filter(
    (f) =>
      (!filter.genres.length || filter.genres.includes(f.genre)) &&
      (!filter.halls.length || f.halls.some((h) => filter.halls.includes(h))) &&
      normalizeText(f.title).includes(normalizeText(query)),
  );
  const active = filter.genres.length + filter.halls.length;
  return (
    <div className={x.page}>
      <h1 className={x.wordmark}>مقعد</h1>
      <div className={x.bar}>
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث باسم الفيلم" aria-label="ابحث باسم الفيلم" />
        <select value={branch} onChange={(e) => setBranch(e.target.value)} aria-label="فرع السينما">
          {BRANCHES.map((b) => (
            <option key={b.id} value={b.id}>{b.name}</option>
          ))}
        </select>
      </div>
      <details className={x.more}>
        <summary>تصفية{active > 0 && <span className={s.num}> ({active})</span>}</summary>
        <Filters value={filter} change={setFilter} />
      </details>

      <p className={x.count} role="status">{list.length ? arCount(list.length, 'فيلم واحد', 'فيلمان', 'أفلام', 'فيلماً') : 'لا أفلام'}</p>
      {list.length ? (
        <ul className={x.films}>
          {list.map((f) => {
            const next = nextShow(f, filter.halls);
            const left = next ? seatsLeft({ filmId: f.id, date: next.date, idx: next.idx, branch }, bookings) : 0;
            const halls = f.halls.filter((h) => !filter.halls.length || filter.halls.includes(h));
            const premiere = f.id === 'qafila';
            return (
              <li key={f.id}>
                <Link to={nav.href('film', f.id)} go={() => nav.go('film', f.id)} className={`${x.filmRow} ${premiere ? x.featured : ''}`}>
                  <Poster film={f} />
                  <span className={x.rowText}>
                    <strong>{f.title}</strong>
                    {premiere && <b>عرض أول</b>}
                    <small>{genreLabel(f.genre)}، <span className={s.num}>{f.minutes}</span> دقيقة، <bdi>{f.age}</bdi></small>
                    <small>
                      {next ? `${dayName(next.day, next.date)} ${timeLabel(SHOWS[next.idx].at)}، باقي ${seatCount(left)}` : 'لا عروض هذا الأسبوع'}
                    </small>
                  </span>
                  <span className={x.price}>من {sar(Math.min(...halls.map((h) => HALLS[h].price)))}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <Blank
          title="لا يوجد فيلم بهذا الوصف"
          hint="غيّر الاسم أو التصفية"
          action={
            <button
              type="button"
              className={x.btn}
              onClick={() => {
                setQuery('');
                setFilter(NO_FILTER);
              }}
            >
              مسح البحث
            </button>
          }
        />
      )}

      <h2 className={x.h2}>قريباً</h2>
      <ul className={x.coming}>
        {COMING.map((c) => {
          const iso = addDays(todayIso(), c.days);
          return (
            <li key={c.id}>
              <span>
                <strong>{c.title}</strong>
                <small>من {gDate(iso)}</small>
              </span>
              <button
                type="button"
                className={x.textBtn}
                aria-label={`أضف ${c.title} للتقويم`}
                onClick={() => downloadIcs(`maqad-${c.id}`, [`DTSTART;VALUE=DATE:${iso.replace(/-/g, '')}`, `SUMMARY:بدء عرض ${c.title}`])}
              >
                أضف للتقويم
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ───────── film and showtimes ───────── */
function FilmPage({ nav, film, branch, bookings }: { nav: Nav; film: Film; branch: string; bookings: Booking[] }) {
  const [day, setDay] = useState(() => (SHOWS.some((sh, i) => plays(film, i) && !started(todayIso(), sh.at)) ? 0 : 1));
  const [halls, setHalls] = useState<Hall[]>([]);
  const date = addDays(todayIso(), day);
  const rows = SHOWS.map((sh, idx) => ({ ...sh, idx }))
    .filter((sh) => plays(film, sh.idx) && (!halls.length || halls.includes(sh.hall)))
    .sort((a, b) => a.at - b.at);
  return (
    <div className={x.page}>
      <Back to={nav.href('now')} go={() => nav.go('now')} label="الأفلام" />
      <div className={x.filmHead}>
        <Poster film={film} />
        <div>
          <h1 className={x.h1}>{film.title}</h1>
          <p className={x.meta}>{genreLabel(film.genre)}، <span className={s.num}>{film.minutes}</span> دقيقة</p>
          <p className={x.meta}>{film.lang}، التصنيف العمري <bdi>{film.age}</bdi></p>
        </div>
      </div>
      <p className={x.story}>{film.story}</p>
      <p className={x.meta}>بطولة {film.cast}</p>

      <h2 className={x.h2}>المواعيد في {branchName(branch)}</h2>
      <div className={x.tabStrip} role="group" aria-label="اليوم">
        {Array.from({ length: 7 }, (_, i) => {
          const iso = addDays(todayIso(), i);
          return (
            <button key={i} type="button" aria-pressed={day === i} onClick={() => setDay(i)}>
              <span>{dayName(i, iso)}</span>
              <small>{gDate(iso)}</small>
            </button>
          );
        })}
      </div>
      <HallChecks options={film.halls} chosen={halls} change={setHalls} />

      <div className={x.tableWrap}>
        <table className={x.shows}>
          <thead>
            <tr>
              <th scope="col">الوقت</th>
              <th scope="col">القاعة</th>
              <th scope="col">المتاح</th>
              <th scope="col">السعر</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((sh) => {
              const gone = started(date, sh.at);
              const key = `${film.id}_${day}_${sh.idx}`;
              return (
                <tr key={sh.idx} className={gone ? x.gone : ''}>
                  <td>
                    {gone ? (
                      <s>{timeLabel(sh.at)}</s>
                    ) : (
                      <Link to={nav.href('seats', key)} go={() => nav.go('seats', key)} className={x.time}>{timeLabel(sh.at)}</Link>
                    )}
                  </td>
                  <td>
                    {HALLS[sh.hall].name}
                    <small>قاعة {sh.screen}</small>
                  </td>
                  <td>{gone ? 'بدأ العرض' : seatCount(seatsLeft({ filmId: film.id, date, idx: sh.idx, branch }, bookings))}</td>
                  <td className={x.price}>{sar(HALLS[sh.hall].price)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <ul className={x.notes}>
        {film.halls.map((h) => (
          <li key={h}>{HALLS[h].name}: {HALLS[h].note}</li>
        ))}
      </ul>
    </div>
  );
}

/* ───────── seat map ───────── */
function SeatMap({ hall, taken, chosen, toggle }: { hall: Hall; taken: Set<string>; chosen: string[]; toggle: (seat: string) => void }) {
  return (
    <div className={x.theatre}>
      <div className={x.screen}>الشاشة</div>
      <div className={x.rows} role="group" aria-label="خريطة المقاعد">
        {ROWS.map((r) => (
          <div key={r} className={`${x.row} ${hall !== 'lounge' && PREMIUM_ROWS.includes(r) ? x.premiumRow : ''}`}>
            <span className={x.rowName} aria-hidden="true">{r}</span>
            {COLS.map((c) => {
              const id = `${r}${c}`;
              const busy = taken.has(id);
              const on = chosen.includes(id);
              const premium = hall !== 'lounge' && PREMIUM_ROWS.includes(r);
              return (
                <button
                  key={id}
                  type="button"
                  className={`${x.seat} ${c === 5 ? x.aisle : ''}`}
                  disabled={busy}
                  aria-pressed={on}
                  aria-label={`${seatName(id)}${premium ? '، مميز' : ''}${busy ? '، محجوز' : ''}، ${sar(seatPrice(id, hall))}`}
                  onClick={() => toggle(id)}
                >
                  <span>{busy ? <Icon name="x" size={14} /> : on ? <Icon name="check" size={16} /> : c}</span>
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <ul className={x.legend}>
        <li>
          <i className={x.keyFree} />
          متاح
        </li>
        <li>
          <i className={x.keyOn}><Icon name="check" size={12} /></i>
          اختيارك
        </li>
        <li>
          <i className={x.keyBusy}><Icon name="x" size={12} /></i>
          محجوز
        </li>
        {hall !== 'lounge' && (
          <li>
            <i className={x.keyPremium} />
            مميز <span>+{sar(PREMIUM_EXTRA)}</span>
          </li>
        )}
      </ul>
    </div>
  );
}

/* ───────── checkout ───────── */
type Method = 'saved' | 'wallet' | 'new';
interface Payer {
  method: string;
  name: string;
  phone: string;
  card4?: string;
}
type Errors = Partial<Record<'name' | 'phone' | 'card' | 'expiry' | 'cvv', string>>;
const METHODS: { id: Method; label: string; hint: string }[] = [
  { id: 'saved', label: 'بطاقة', hint: '' },
  { id: 'wallet', label: 'Apple Pay', hint: 'تأكيد من الجوال' },
  { id: 'new', label: 'بطاقة جديدة', hint: 'لا تُحفظ إلا آخر 4 أرقام' },
];

function TextField({ label, value, set, error, ph, mode }: { label: string; value: string; set: (v: string) => void; error?: string; ph: string; mode?: 'numeric' | 'tel' }) {
  return (
    <label className={x.field}>
      <span>{label}</span>
      <input value={value} onChange={(e) => set(e.target.value)} placeholder={ph} inputMode={mode} aria-invalid={!!error} dir={mode ? 'ltr' : undefined} />
      {error && (
        <small className={x.error} role="alert">{error}</small>
      )}
    </label>
  );
}

function Checkout({
  nav,
  draft,
  discount,
  setDiscount,
  setSnack,
  submit,
  last,
  savedCard,
}: {
  nav: Nav;
  draft: Draft;
  discount: boolean;
  setDiscount: (v: boolean) => void;
  setSnack: (id: string, n: number) => void;
  submit: (payer: Payer) => void;
  last?: Booking;
  savedCard?: string;
}) {
  const [method, setMethod] = useState<Method>(savedCard ? 'saved' : 'wallet');
  const [form, setForm] = useState({ name: last?.name ?? '', phone: last?.phone ?? '', card: '', expiry: '', cvv: '' });
  const methods = METHODS.filter((m) => m.id !== 'saved' || savedCard);
  const [errors, setErrors] = useState<Errors>({});
  const [promo, setPromo] = useState('');
  const [promoError, setPromoError] = useState('');
  const film = filmById.get(draft.filmId) as Film;
  const show = SHOWS[draft.idx];
  const tickets = seatsTotal(draft.seats, show.hall);
  const snacks = snacksTotal(draft.snacks);
  const off = discount ? Math.round((tickets + snacks) * 0.1) : 0;
  const total = tickets + snacks - off;
  const key = `${film.id}_${Math.max(0, dayOffset(draft.date))}_${draft.idx}`;
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  const applyPromo = () => {
    if (promo.trim().toUpperCase() === PROMO) {
      setDiscount(true);
      setPromoError('');
    } else setPromoError('اكتب الرمز كما وصلك');
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const next: Errors = {};
    const card = latinDigits(form.card).replace(/\s/g, '');
    if (form.name.trim().length < 2) next.name = 'اكتب الاسم كما يظهر على التذكرة';
    const phone = normalizePhone(form.phone);
    if (!/^05\d{8}$/.test(phone)) next.phone = 'الجوال 10 أرقام يبدأ بـ05';
    if (method === 'new') {
      if (!/^\d{16}$/.test(card)) next.card = 'رقم البطاقة 16 رقماً';
      if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(latinDigits(form.expiry).trim())) next.expiry = 'اكتب الشهر/السنة مثل 08/29';
      if (!/^\d{3}$/.test(latinDigits(form.cvv).trim())) next.cvv = 'اكتب 3 أرقام';
    }
    setErrors(next);
    if (!Object.keys(next).length)
      submit({
        method: method === 'wallet' ? 'Apple Pay' : 'بطاقة',
        name: form.name.trim(),
        phone,
        card4: method === 'new' ? card.slice(-4) : method === 'saved' ? savedCard : undefined,
      });
  };

  return (
    <div className={x.page}>
      <Back to={nav.href('seats', key)} go={() => nav.go('seats', key)} label="المقاعد" />
      <h1 className={x.h1}>الدفع</h1>
      <div className={x.summary}>
        <Poster film={film} />
        <p>
          <strong>{film.title}</strong>
          <span>{gDate(draft.date, { weekday: 'long', day: 'numeric', month: 'long' })}، {timeLabel(show.at)}</span>
          <span>{branchName(draft.branch)}</span>
          <span>{HALLS[show.hall].name}، قاعة {show.screen}</span>
          <span>{seatCount(draft.seats.length)}: <span className={s.num}>{draft.seats.join(' ')}</span></span>
        </p>
      </div>

      <h2 className={x.h2}>الوجبات</h2>
      <ul className={x.combos}>
        {COMBOS.map((c) => {
          const qty = draft.snacks[c.id] ?? 0;
          return (
            <li key={c.id}>
              <span className={x.comboText}>
                <strong>{c.name}</strong>
                <small>{c.desc}</small>
              </span>
              <span className={x.price}>{sar(c.price)}</span>
              <span className={x.stepper} role="group" aria-label={`كمية ${c.name}`}>
                <button type="button" onClick={() => setSnack(c.id, qty + 1)} disabled={qty >= 6} aria-label={`زيادة ${c.name}`}><Icon name="plus" size={16} /></button>
                <output className={s.num}>{qty}</output>
                <button type="button" onClick={() => setSnack(c.id, qty - 1)} disabled={qty === 0} aria-label={`تقليل ${c.name}`}><Icon name="minus" size={16} /></button>
              </span>
            </li>
          );
        })}
      </ul>

      <h2 className={x.h2}>بيانات الحجز</h2>
      <form id="maqad-pay" className={x.form} onSubmit={onSubmit} noValidate>
        <TextField label="الاسم" value={form.name} set={set('name')} error={errors.name} ph="مثال: سارة العنزي" />
        <TextField label="رقم الجوال" value={form.phone} set={set('phone')} error={errors.phone} ph="05XXXXXXXX" mode="tel" />
        <fieldset className={x.methods}>
          <legend>طريقة الدفع</legend>
          {methods.map((m) => (
            <label key={m.id} className={method === m.id ? x.methodOn : ''}>
              <input type="radio" name="method" checked={method === m.id} onChange={() => setMethod(m.id)} />
              <span>
                <strong>{m.label}</strong>
                {m.id === 'saved' ? <small>تنتهي بالأرقام {savedCard}</small> : m.hint && <small>{m.hint}</small>}
              </span>
            </label>
          ))}
        </fieldset>
        {method === 'new' && (
          <>
            <TextField label="رقم البطاقة" value={form.card} set={set('card')} error={errors.card} ph="0000 0000 0000 0000" mode="numeric" />
            <div className={x.pair}>
              <TextField label="تاريخ الانتهاء" value={form.expiry} set={set('expiry')} error={errors.expiry} ph="MM/YY" mode="numeric" />
              <TextField label="رمز الأمان" value={form.cvv} set={set('cvv')} error={errors.cvv} ph="CVV" mode="numeric" />
            </div>
          </>
        )}
      </form>

      <div className={x.promo}>
        {discount ? (
          <p>
            <Icon name="check" size={16} />
            خصم 10% مطبّق
            <button type="button" className={x.textBtn} onClick={() => setDiscount(false)}>إزالة</button>
          </p>
        ) : (
          <>
            <input value={promo} onChange={(e) => setPromo(e.target.value)} placeholder="رمز الخصم" aria-label="رمز الخصم" />
            <button type="button" className={x.btn} onClick={applyPromo} disabled={!promo.trim()}>طبّق</button>
          </>
        )}
        {promoError && !discount && (
          <small className={x.error} role="alert">{promoError}</small>
        )}
      </div>

      <dl className={x.bill}>
        <div><dt>التذاكر</dt><dd>{sar(tickets)}</dd></div>
        <div><dt>الوجبات</dt><dd>{sar(snacks)}</dd></div>
        {off > 0 && (
          <div><dt>الخصم</dt><dd>- {sar(off)}</dd></div>
        )}
        <div className={x.billTotal}><dt>الإجمالي</dt><dd>{sar(total)}</dd></div>
        <div><dt>منها ضريبة القيمة المضافة 15%</dt><dd>{sar((total * 15) / 115, 2)}</dd></div>
      </dl>
    </div>
  );
}

/* ───────── tickets ───────── */
type Status = 'upcoming' | 'past' | 'cancelled';
const statusOf = (b: Booking): Status => (b.cancelled ? 'cancelled' : started(b.date, SHOWS[b.idx].at) ? 'past' : 'upcoming');
const STATUS: { id: Status; label: string }[] = [
  { id: 'upcoming', label: 'القادمة' },
  { id: 'past', label: 'السابقة' },
  { id: 'cancelled', label: 'الملغاة' },
];

function Tickets({ nav, bookings }: { nav: Nav; bookings: Booking[] }) {
  const [tab, setTab] = useState<Status>('upcoming');
  const when = (b: Booking) => `${b.date} ${String(SHOWS[b.idx].at).padStart(4, '0')}`;
  const list = bookings
    .filter((b) => statusOf(b) === tab)
    .sort((a, b) => (tab === 'upcoming' ? when(a).localeCompare(when(b)) : when(b).localeCompare(when(a))));
  return (
    <div className={x.page}>
      <h1 className={x.h1}>تذاكري</h1>
      <div className={x.tabStrip} role="group" aria-label="حالة التذاكر">
        {STATUS.map((st) => (
          <button key={st.id} type="button" aria-pressed={tab === st.id} onClick={() => setTab(st.id)}>
            {st.label} <span className={s.num}>{bookings.filter((b) => statusOf(b) === st.id).length}</span>
          </button>
        ))}
      </div>
      {list.length ? (
        <ul className={x.ticketList}>
          {list.map((b) => {
            const film = filmById.get(b.filmId) as Film;
            return (
              <li key={b.id}>
                <Link to={nav.href('tickets', b.id)} go={() => nav.go('tickets', b.id)} className={x.ticketRow}>
                  <Poster film={film} />
                  <span>
                    <strong>{film.title}</strong>
                    <small>{gDate(b.date)}، {timeLabel(SHOWS[b.idx].at)}</small>
                    <small>{branchName(b.branch)}، {seatCount(b.seats.length)}</small>
                  </span>
                  <Icon name="chevL" />
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <Blank
          title={tab === 'upcoming' ? 'لا توجد تذاكر قادمة' : tab === 'past' ? 'لا توجد عروض سابقة' : 'لا توجد حجوزات ملغاة'}
          action={
            <Link to={nav.href('now')} go={() => nav.go('now')} className={x.primary}>الأفلام</Link>
          }
        />
      )}
    </div>
  );
}

function Ticket({ nav, booking, cancel, copy }: { nav: Nav; booking: Booking; cancel: () => void; copy: (text: string) => void }) {
  const film = filmById.get(booking.filmId) as Film;
  const show = SHOWS[booking.idx];
  const status = statusOf(booking);
  const extras = COMBOS.filter((c) => booking.snacks[c.id]);
  const rows = [...new Set(booking.seats.map((seat) => seat[0]))].sort();
  const entryCode = String(hash(booking.id) % 1_000_000).padStart(6, '0');
  return (
    <div className={x.page}>
      <Back to={nav.href('tickets')} go={() => nav.go('tickets')} label="تذاكري" />
      <h1 className={x.h1}>تذكرة {film.title}</h1>
      <article className={x.ticket}>
        <div className={x.ticketMain}>
          <strong className={x.ticketFilm}>{film.title}</strong>
          <p>{longDate(booking.date)}، {timeLabel(show.at)}</p>
          <p>{branchName(booking.branch)}، قاعة {show.screen}، {HALLS[show.hall].name}</p>
        </div>
        <div className={x.tear} aria-hidden="true" />
        <div className={x.stub}>
          {rows.map((r) => (
            <p key={r} className={x.place}>
              <span>صف <b className={s.num}>{r}</b></span>
              <span>مقعد <b>{booking.seats.filter((seat) => seat[0] === r).map((seat) => seat.slice(1)).join('، ')}</b></span>
            </p>
          ))}
          {status === 'upcoming' ? (
            <p>
              <small>رمز الدخول، أبرزه عند الشباك</small>
              <strong className={`${x.code} ${s.num}`}>{entryCode}</strong>
            </p>
          ) : (
            <strong className={x.stamp}>{status === 'past' ? 'انتهى العرض' : 'ملغاة'}</strong>
          )}
          <p>
            <small>رقم الحجز</small>
            <strong className={`${x.bookingNo} ${s.num}`}>{booking.id}</strong>
          </p>
        </div>
      </article>
      <dl className={x.bill}>
        <div><dt>{booking.cancelled ? 'المسترجع' : 'المدفوع'}، {booking.pay}</dt><dd>{sar(booking.total)}</dd></div>
        {booking.discount > 0 && <div><dt>الخصم</dt><dd>{sar(booking.discount)}</dd></div>}
        {extras.length > 0 && <div><dt>الوجبات</dt><dd>{extras.map((c) => `${c.name} (${booking.snacks[c.id]})`).join('، ')}</dd></div>}
        <div><dt>الاسم</dt><dd>{booking.name}</dd></div>
        {booking.phone && <div><dt>الجوال</dt><dd className={s.num}>{booking.phone}</dd></div>}
      </dl>
      {status === 'upcoming' && (
        <div className={x.ticketActions}>
          <a className={`${x.primary} ${x.shareBtn}`} href={`https://wa.me/?text=${encodeURIComponent(ticketText(booking))}`} target="_blank" rel="noreferrer">أرسل على واتساب</a>
          <button type="button" className={x.textBtn} onClick={() => copy(ticketText(booking))}>نسخ</button>
          <button
            type="button"
            className={x.btn}
            onClick={() =>
              downloadIcs(booking.id, [
                `DTSTART:${icsTime(booking.date, show.at)}`,
                `DTEND:${icsTime(booking.date, show.at + film.minutes)}`,
                `SUMMARY:${film.title}`,
                `LOCATION:${branchName(booking.branch)}`,
                `DESCRIPTION:قاعة ${show.screen}، المقاعد ${booking.seats.join(' ')}`,
              ])
            }
          >
            أضف للتقويم
          </button>
          <button type="button" className={x.btn} onClick={() => window.print()}>طباعة</button>
          <button type="button" className={x.danger} onClick={cancel}>ألغِ الحجز</button>
        </div>
      )}
    </div>
  );
}

/* ───────── app ───────── */
export default function Maqad() {
  const { page, param, go, href } = useRoute('maqad', PAGES, PAGES[0]);
  const nav: Nav = { href, go };
  const [branch, setBranch] = usePersisted('maqad:branch', 'riyadh');
  const [bookings, setBookings] = usePersisted<Booking[]>('maqad:bookings-v2', seedBookings);
  const [draft, setDraft] = usePersisted<Draft | null>('maqad:draft', null);
  const [discount, setDiscount] = usePersisted('maqad:discount', false);
  const [undo, setUndo] = useState<{ text: string; restore: () => void } | null>(null);
  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => setUndo(null), 7000);
    return () => clearTimeout(timer);
  }, [undo]);
  const [cancelId, setCancelId] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filtering>(NO_FILTER);
  const [pending, run] = usePending();
  const [toast, show] = useToast();

  /* seats page: param is `<film>_<dayOffset>_<show>` */
  const [fid = '', day = '', slot = ''] = param.split('_');
  const seatFilm = filmById.get(fid);
  const seatShow = SHOWS[Number(slot)];
  const validSeatRoute = !!seatFilm && /^[0-6]$/.test(day) && /^\d$/.test(slot) && !!seatShow && plays(seatFilm, Number(slot));
  const pick: Pick | null = validSeatRoute ? { filmId: fid, date: addDays(todayIso(), Number(day)), idx: Number(slot), branch } : null;
  const taken = pick ? takenSeats(pick, bookings) : new Set<string>();
  const chosen = pick && draft && sameShow(draft, pick) ? draft.seats.filter((seat) => !taken.has(seat)) : [];
  const gone = !!pick && started(pick.date, SHOWS[pick.idx].at);

  const setSeats = (seats: string[]) => {
    if (pick) setDraft((d) => ({ ...pick, seats, snacks: d?.snacks ?? {} }));
  };
  const toggle = (seat: string) => {
    if (chosen.includes(seat)) setSeats(chosen.filter((c) => c !== seat));
    else if (chosen.length >= MAX_SEATS) show(`الحد الأعلى ${MAX_SEATS} مقاعد في الحجز الواحد`, 'err');
    else setSeats([...chosen, seat]);
  };
  const autoPick = (n: number) => {
    const seats = bestSeats(n, taken);
    if (seats) setSeats(seats);
    else show('لا توجد مقاعد متجاورة بهذا العدد', 'err');
  };

  const draftReady = !!draft && draft.seats.length > 0 && !!filmById.get(draft.filmId) && plays(filmById.get(draft.filmId) as Film, draft.idx) && !started(draft.date, SHOWS[draft.idx].at);
  const draftTotal = draftReady ? seatsTotal(draft.seats, SHOWS[draft.idx].hall) + snacksTotal(draft.snacks) : 0;
  const payable = draftTotal - (discount ? Math.round(draftTotal * 0.1) : 0);

  const confirm = ({ method, ...payer }: Payer) => {
    if (!draft) return;
    run(() => {
      const id = `MQ-${10000 + (Date.now() % 90000)}`;
      setBookings((list) => [{ ...draft, ...payer, id, total: payable, discount: draftTotal - payable, pay: method, cancelled: false }, ...list]);
      setDraft(null);
      setDiscount(false);
      go('tickets', id);
      show('تم الحجز');
    }, 900);
  };

  const film = page === 'film' ? filmById.get(param) : undefined;
  const booking = page === 'tickets' && param ? bookings.find((b) => b.id === param) : undefined;

  const titles: Record<Page, string> = {
    now: 'يعرض الآن',
    film: film?.title ?? 'فيلم',
    seats: 'المقاعد',
    checkout: 'الدفع',
    tickets: booking ? 'التذكرة' : 'تذاكري',
  };
  useTitle(`${titles[page]} | مقعد`);

  const upcoming = bookings.filter((b) => statusOf(b) === 'upcoming').length;

  useStartBlank(() => {
    setBookings((list) => list.filter((b) => !b.seed));
    setUndo(null);
    setCancelId('');
    if (booking?.seed) go('tickets');
  });
  const tabs =
    page === 'seats' && pick && !gone ? (
      <div className={x.footer}>
        <p>
          <small>{chosen.length ? seatCount(chosen.length) : 'حدّد مقعداً'}</small>
          <strong>{sar(seatsTotal(chosen, SHOWS[pick.idx].hall))}</strong>
        </p>
        <button type="button" className={x.primary} disabled={!chosen.length} onClick={() => go('checkout')}>متابعة</button>
      </div>
    ) : page === 'checkout' && draftReady ? (
      <div className={x.footer}>
        <p>
          <small>الإجمالي شامل الضريبة</small>
          <strong>{sar(payable)}</strong>
        </p>
        <button type="submit" form="maqad-pay" className={x.primary} disabled={pending}>{pending ? 'جارٍ الدفع' : `ادفع ${sar(payable)}`}</button>
      </div>
    ) : (
      <nav className={x.nav} aria-label="أقسام التطبيق">
        {([['now', 'الأفلام'], ['tickets', 'تذاكري']] as const).map(([id, label]) => (
          <Link key={id} to={href(id)} go={() => go(id)} current={(page === 'tickets' ? 'tickets' : 'now') === id}>
            {label}
            {id === 'tickets' && upcoming > 0 && <span className={s.num}> ({upcoming})</span>}
          </Link>
        ))}
      </nav>
    );

  const body = () => {
    if (page === 'film') return film ? <FilmPage key={film.id} nav={nav} film={film} branch={branch} bookings={bookings} /> : <NotFound nav={nav} what="لم نجد هذا الفيلم" />;
    if (page === 'seats') {
      if (!pick || !seatFilm) return <NotFound nav={nav} what="لم نجد هذا العرض" />;
      const sh = SHOWS[pick.idx];
      return (
        <div className={x.page}>
          <Back to={href('film', seatFilm.id)} go={() => go('film', seatFilm.id)} label="المواعيد" />
          <h1 className={x.h1}>المقاعد</h1>
          <p className={x.meta}>{seatFilm.title}، {dayName(Number(day), pick.date)} {timeLabel(sh.at)}، {HALLS[sh.hall].name}، قاعة {sh.screen}</p>
          {gone ? (
            <Blank
              title="بدأ هذا العرض"
              hint="اختر عرضاً لاحقاً"
              action={
                <Link to={href('film', seatFilm.id)} go={() => go('film', seatFilm.id)} className={x.primary}>المواعيد</Link>
              }
            />
          ) : (
            <>
              <SeatMap hall={sh.hall} taken={taken} chosen={chosen} toggle={toggle} />
              <div className={x.auto} role="group" aria-label="أفضل المقاعد المتجاورة">
                <span>أفضل المقاعد المتجاورة</span>
                {[1, 2, 3, 4].map((n) => (
                  <button key={n} type="button" onClick={() => autoPick(n)} aria-label={`اختر لي ${seatCount(n)}`}><span className={s.num}>{n}</span></button>
                ))}
              </div>
              {chosen.length > 0 && (
                <ul className={x.picked} aria-label="مقاعدك">
                  {chosen.map((seat) => (
                    <li key={seat}>
                      <button type="button" onClick={() => toggle(seat)} aria-label={`إزالة ${seatName(seat)}`}>
                        <span className={s.num}>{seat}</span>
                        <Icon name="x" size={14} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      );
    }
    if (page === 'checkout') {
      return draftReady ? (
        <Checkout nav={nav} draft={draft} discount={discount} setDiscount={setDiscount} setSnack={(id, n) => setDraft((d) => d && { ...d, snacks: { ...d.snacks, [id]: n } })} submit={confirm} last={bookings.find((b) => !b.seed)} savedCard={bookings.find((b) => !b.seed && b.card4)?.card4} />
      ) : (
        <div className={x.page}>
          <h1 className={x.h1}>الدفع</h1>
          <Blank
            title="لا يوجد حجز مفتوح"
            hint="اختر فيلماً وعرضاً ومقعداً"
            action={
              <Link to={href('now')} go={() => go('now')} className={x.primary}>الأفلام</Link>
            }
          />
        </div>
      );
    }
    if (page === 'tickets') {
      if (!param) return <Tickets nav={nav} bookings={bookings} />;
      return booking ? <Ticket nav={nav} booking={booking} cancel={() => setCancelId(booking.id)} copy={(text) => {
        navigator.clipboard?.writeText(text).then(
          () => show('نُسخت التذكرة'),
          () => show('تعذر النسخ، استخدم واتساب', 'err'),
        );
      }} /> : <NotFound nav={nav} what="لم نجد هذه التذكرة" />;
    }
    return (
      <Now
        nav={nav}
        branch={branch}
        setBranch={setBranch}
        bookings={bookings}
        query={query}
        setQuery={setQuery}
        filter={filter}
        setFilter={setFilter}
      />
    );
  };

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      tabs={tabs}
      aside={page === 'now' ? <Filters value={filter} change={setFilter} /> : undefined}
      overlay={
        <>
          {cancelId && (
            <Dialog title="إلغاء الحجز" onClose={() => setCancelId('')}>
              <p className={x.dialogText}>استرجاع {sar(bookings.find((b) => b.id === cancelId)?.total ?? 0)} إلى وسيلة الدفع، وتعود المقاعد للبيع.</p>
              <div className={x.dialogActions}>
                <button type="button" className={x.btn} onClick={() => setCancelId('')}>أبقِ الحجز</button>
                <button
                  type="button"
                  className={x.danger}
                  onClick={() => {
                    setBookings((list) => list.map((b) => (b.id === cancelId ? { ...b, cancelled: true } : b)));
                    const id = cancelId;
                    setCancelId('');
                    setUndo({ text: 'أُلغي الحجز', restore: () => setBookings((list) => list.map((b) => (b.id === id ? { ...b, cancelled: false } : b))) });
                  }}
                >
                  ألغِ الحجز
                </button>
              </div>
            </Dialog>
          )}
          <Toast toast={toast} />
          {undo && (
            <div className={x.undoBar} role="status">
              <span>{undo.text}</span>
              <button
                type="button"
                onClick={() => {
                  undo.restore();
                  setUndo(null);
                }}
              >
                تراجع
              </button>
            </div>
          )}
        </>
      }
    >
      {body()}
    </PhoneStage>
  );
}
