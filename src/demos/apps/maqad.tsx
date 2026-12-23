import '@fontsource/cairo/400.css';
import '@fontsource/cairo/600.css';
import '@fontsource/cairo/700.css';
import '@fontsource/lalezar/400.css';
import { useState, type CSSProperties, type FormEvent } from 'react';
import { Empty, PhoneStage, TabBar, arCount, gDate, sar, timeLabel, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, todayIso, useRoute, useTitle, useToast, usePersisted } from '../kit';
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
  glow: string;
  halls: Hall[];
  lang: string;
  cast: string;
  story: string;
}

const FILMS: Film[] = [
  { id: 'qafila', title: 'قافلة الرمل الأخير', genre: 'adventure', minutes: 128, age: '+12', art: 'dunes', glow: '#f2a541', halls: ['std', 'giant', 'lounge'], lang: 'عربي', cast: 'سلمان الحربي، ريم القحطاني', story: 'دليلة شابة تقود قافلة عبر صحراء لا تظهر على أي خريطة، بحثاً عن بئر تركها جدها في دفتر قديم.' },
  { id: 'madar', title: 'مدار بلا نهار', genre: 'scifi', minutes: 141, age: '+12', art: 'orbit', glow: '#8f7bff', halls: ['giant', 'lounge', 'std'], lang: 'عربي', cast: 'فارس العتيبي، دانة السبيعي', story: 'طاقم محطة فضائية يكتشف أن الشمس لم تشرق على نافذتهم منذ ثلاثة أيام، والأجهزة تقول إن كل شيء طبيعي.' },
  { id: 'mawj', title: 'رسائل الموج', genre: 'drama', minutes: 112, age: 'للجميع', art: 'sea', glow: '#39c3c9', halls: ['std', 'lounge'], lang: 'عربي', cast: 'نورة الشهري، ماجد الزهراني', story: 'صيّاد متقاعد في ينبع يعثر على زجاجات فيها رسائل بخط ابنته، ويبدأ رحلة لمعرفة من ألقاها.' },
  { id: 'tayyara', title: 'طيارة ورق', genre: 'family', minutes: 94, age: 'للجميع', art: 'kite', glow: '#ff6f61', halls: ['std'], lang: 'عربي', cast: 'أصوات: لين المطيري، تركي الدوسري', story: 'طفلان يصنعان أكبر طيارة ورق في الحي، فتحملهما الريح إلى مدينة كل ما فيها معلّق في الهواء.' },
  { id: 'burj', title: 'الطابق الثالث عشر', genre: 'mystery', minutes: 106, age: '+15', art: 'tower', glow: '#e4574a', halls: ['std', 'giant'], lang: 'عربي', cast: 'هند الغامدي، بدر الشمري', story: 'مصعد في برج سكني يتوقف كل ليلة عند طابق لا وجود له في المخططات، وحارس العمارة وحده يعرف السبب.' },
  { id: 'saqr', title: 'صقر القمم', genre: 'adventure', minutes: 118, age: '+9', art: 'falcon', glow: '#63c77a', halls: ['giant', 'std'], lang: 'عربي', cast: 'عبدالعزيز عسيري، جود الأحمدي', story: 'فتى من جبال عسير يربي فرخ صقر جريح، ويتعلم منه كيف يعود إلى القمة بعد السقوط.' },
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
  std: { name: 'القاعة العادية', price: 45, note: 'مقاعد مريحة وصوت محيطي' },
  giant: { name: 'الشاشة العملاقة', price: 65, note: 'شاشة من الأرض إلى السقف' },
  lounge: { name: 'اللاونج', price: 95, note: 'كراسي مائلة وخدمة إلى المقعد' },
};

const SHOWS: { hall: Hall; at: number }[] = [
  { hall: 'std', at: 750 },
  { hall: 'std', at: 960 },
  { hall: 'std', at: 1170 },
  { hall: 'std', at: 1365 },
  { hall: 'giant', at: 870 },
  { hall: 'giant', at: 1110 },
  { hall: 'giant', at: 1320 },
  { hall: 'lounge', at: 1050 },
  { hall: 'lounge', at: 1275 },
];

const BRANCHES = [
  { id: 'riyadh', name: 'الرياض، حي الياسمين' },
  { id: 'jeddah', name: 'جدة، حي الشاطئ' },
];
const branchName = (id: string) => BRANCHES.find((b) => b.id === id)?.name ?? BRANCHES[0].name;

const COMBOS = [
  { id: 'solo', name: 'وجبة المشاهد', desc: 'فشار وسط ومشروب', price: 28, kind: 'corn' },
  { id: 'duo', name: 'وجبة الاثنين', desc: 'فشار كبير ومشروبان', price: 46, kind: 'duo' },
  { id: 'kids', name: 'وجبة الصغار', desc: 'فشار صغير وعصير وحلوى', price: 24, kind: 'kids' },
  { id: 'nachos', name: 'ناتشوز بالجبن', desc: 'طبق للمشاركة مع صلصة', price: 32, kind: 'nachos' },
] as const;

const COMING = [
  { id: 'sahil', title: 'ليالي الساحل', days: 12 },
  { id: 'khareta', title: 'خريطة جدتي', days: 26 },
  { id: 'sada', title: 'صدى الوادي', days: 40 },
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
}

const seedBookings = (): Booking[] => [
  { id: 'MQ-48213', filmId: 'madar', date: addDays(todayIso(), 2), idx: 5, branch: 'riyadh', seats: ['E4', 'E5'], snacks: { duo: 1 }, total: 176, pay: 'بطاقة محفوظة', cancelled: false },
  { id: 'MQ-39007', filmId: 'mawj', date: addDays(todayIso(), -9), idx: 2, branch: 'riyadh', seats: ['C3', 'C4', 'C5'], snacks: {}, total: 135, pay: 'محفظة رقمية', cancelled: false },
];

const hash = (str: string) => [...str].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);

const nowMinutes = () => {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
};
const started = (date: string, at: number) => date < todayIso() || (date === todayIso() && at <= nowMinutes());

const sameShow = (a: Pick, b: Pick) => a.filmId === b.filmId && a.date === b.date && a.idx === b.idx && a.branch === b.branch;

function takenSeats(pick: Pick, bookings: Booking[]) {
  const seed = hash(`${pick.filmId}${pick.date}${pick.idx}${pick.branch}`);
  const taken = new Set<string>();
  ROWS.forEach((r, ri) =>
    COLS.forEach((c) => {
      if (hash(`${seed}-${ri * 11 + c * 7}`) % 100 < 24) taken.add(`${r}${c}`);
    }),
  );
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

/* ───────── illustrations ───────── */
function Poster({ film, small }: { film: Film; small?: boolean }) {
  return (
    <span className={`${x.poster} ${x[film.art]} ${small ? x.posterSm : ''}`} aria-hidden="true">
      <i />
      <i />
      <i />
      {!small && <b>{film.title}</b>}
    </span>
  );
}

function SnackArt({ kind }: { kind: string }) {
  return (
    <svg viewBox="0 0 56 56" width="56" height="56" aria-hidden="true">
      {kind === 'nachos' ? (
        <>
          <path d="M8 34l14-24 8 22zM24 34l14-22 10 22z" fill="#f5c518" />
          <path d="M6 32h44l-5 16H11z" fill="#e4574a" />
        </>
      ) : (
        <>
          <g fill="#fff3c4">
            <circle cx="17" cy="20" r="7" />
            <circle cx="27" cy="16" r="8" />
            <circle cx="37" cy="21" r="7" />
          </g>
          <path d="M11 22h32l-5 28H16z" fill="#f4f0e6" />
          <path d="M18 22h6l1 28h-4zM30 22h6l-3 28h-4z" fill="#e4574a" />
          {kind !== 'corn' && <path d="M41 30h11l-2 20h-7zM47 30l3-12h2l-3 12z" fill={kind === 'duo' ? '#f5c518' : '#39c3c9'} />}
        </>
      )}
    </svg>
  );
}

function TicketCode({ value }: { value: string }) {
  const seed = hash(value);
  const cells: [number, number][] = [];
  for (let r = 0; r < 15; r++)
    for (let c = 0; c < 15; c++) {
      const corner = (r < 5 && c < 5) || (r < 5 && c > 9) || (r > 9 && c < 5);
      if (!corner && hash(`${seed}:${r}:${c}`) % 100 < 48) cells.push([c, r]);
    }
  return (
    <svg viewBox="-1 -1 17 17" className={x.code} role="img" aria-label="رمز زخرفي للعرض فقط">
      <rect x="-1" y="-1" width="17" height="17" fill="#fff" />
      <g fill="#0b0b0f">
        {cells.map(([cx, cy]) => (
          <rect key={`${cx}-${cy}`} x={cx} y={cy} width="1" height="1" />
        ))}
        {[
          [0, 0],
          [11, 0],
          [0, 11],
        ].map(([cx, cy]) => (
          <path key={`${cx}-${cy}`} fillRule="evenodd" d={`M${cx} ${cy}h4v4h-4zM${cx + 0.8} ${cy + 0.8}v2.4h2.4v-2.4zM${cx + 1.5} ${cy + 1.5}h1v1h-1z`} />
        ))}
      </g>
    </svg>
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

function NotFound({ nav, what }: { nav: Nav; what: string }) {
  return (
    <div className={x.page}>
      <h1 className={x.h1}>غير موجود</h1>
      <Empty
        icon="search"
        title={what}
        hint="ربما تغيّر الرابط أو انتهى العرض."
        action={
          <Link to={nav.href('now')} go={() => nav.go('now')} className={s.btnPrimary}>تصفّح الأفلام</Link>
        }
      />
    </div>
  );
}

/* ───────── now showing ───────── */
function Now({ nav, branch, setBranch, reminders, toggleRemind }: { nav: Nav; branch: string; setBranch: (b: string) => void; reminders: string[]; toggleRemind: (id: string) => void }) {
  const [query, setQuery] = useState('');
  const [genre, setGenre] = useState<Genre | 'all'>('all');
  const list = FILMS.filter((f) => (genre === 'all' || f.genre === genre) && f.title.includes(query.trim()));
  const star = FILMS[0];
  const filtering = genre !== 'all' || query.trim() !== '';
  return (
    <div className={x.page}>
      <header className={x.top}>
        <h1 className={x.marquee}>مقعد</h1>
        <label className={x.branch}>
          <Icon name="pin" size={16} />
          <select value={branch} onChange={(e) => setBranch(e.target.value)} aria-label="فرع السينما">
            {BRANCHES.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>
        </label>
      </header>

      {!filtering && (
        <Link to={nav.href('film', star.id)} go={() => nav.go('film', star.id)} className={x.hero}>
          <Poster film={star} small />
          <span className={x.heroText}>
            <strong>{star.title}</strong>
            <span>{genreLabel(star.genre)}، <span className={s.num}>{star.minutes}</span> دقيقة</span>
            <em>احجز مقعدك</em>
          </span>
        </Link>
      )}

      <div className={x.search}>
        <Icon name="search" size={18} />
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث باسم الفيلم" aria-label="ابحث باسم الفيلم" />
      </div>
      <div className={x.chips} role="group" aria-label="التصنيف">
        {GENRES.map((g) => (
          <button key={g.id} type="button" aria-pressed={genre === g.id} onClick={() => setGenre(g.id)}>{g.label}</button>
        ))}
      </div>

      <h2 className={x.h2}>يعرض الآن</h2>
      {list.length ? (
        <ul className={x.grid}>
          {list.map((f) => (
            <li key={f.id}>
              <Link to={nav.href('film', f.id)} go={() => nav.go('film', f.id)} className={x.filmCard}>
                <Poster film={f} />
                <strong>{f.title}</strong>
                <small>{genreLabel(f.genre)}، {f.age === 'للجميع' ? f.age : <span className={s.num}>{f.age}</span>}</small>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <Empty
          icon="search"
          title="لا يوجد فيلم بهذا الوصف"
          hint="جرّب اسماً آخر أو تصنيفاً مختلفاً."
          action={
            <button
              type="button"
              className={s.btn}
              onClick={() => {
                setQuery('');
                setGenre('all');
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
          const on = reminders.includes(c.id);
          return (
            <li key={c.id}>
              <span>
                <strong>{c.title}</strong>
                <small>من {gDate(addDays(todayIso(), c.days))}</small>
              </span>
              <button type="button" className={x.remind} aria-pressed={on} onClick={() => toggleRemind(c.id)}>
                <Icon name={on ? 'check' : 'bell'} size={16} />
                {on ? 'سنذكّرك' : 'ذكّرني'}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ───────── film and showtimes ───────── */
function FilmPage({ nav, film, branch }: { nav: Nav; film: Film; branch: string }) {
  const [day, setDay] = useState(() => (SHOWS.some((sh) => film.halls.includes(sh.hall) && !started(todayIso(), sh.at)) ? 0 : 1));
  const [hall, setHall] = useState<Hall | 'all'>('all');
  const date = addDays(todayIso(), day);
  const halls = film.halls.filter((h) => hall === 'all' || h === hall);
  return (
    <div className={x.page} style={{ '--glow': film.glow } as CSSProperties}>
      <Back to={nav.href('now')} go={() => nav.go('now')} label="الأفلام" />
      <div className={x.filmHead}>
        <Poster film={film} />
        <div>
          <h1 className={x.h1}>{film.title}</h1>
          <p className={x.meta}>{genreLabel(film.genre)}</p>
          <p className={x.meta}><span className={s.num}>{film.minutes}</span> دقيقة</p>
          <p className={x.meta}>{film.lang}، التصنيف العمري {film.age === 'للجميع' ? film.age : <span className={s.num}>{film.age}</span>}</p>
        </div>
      </div>
      <p className={x.story}>{film.story}</p>
      <p className={x.meta}>بطولة {film.cast}</p>

      <h2 className={x.h2}>المواعيد</h2>
      <div className={x.days} role="group" aria-label="اليوم">
        {Array.from({ length: 7 }, (_, i) => {
          const iso = addDays(todayIso(), i);
          return (
            <button key={i} type="button" aria-pressed={day === i} onClick={() => setDay(i)}>
              <small>{dayName(i, iso)}</small>
              <b className={s.num}>{Number(iso.slice(8))}</b>
              <small>{gDate(iso, { month: 'short' })}</small>
            </button>
          );
        })}
      </div>
      <div className={x.chips} role="group" aria-label="نوع القاعة">
        <button type="button" aria-pressed={hall === 'all'} onClick={() => setHall('all')}>كل القاعات</button>
        {film.halls.map((h) => (
          <button key={h} type="button" aria-pressed={hall === h} onClick={() => setHall(h)}>{HALLS[h].name}</button>
        ))}
      </div>

      {halls.map((h) => (
        <section key={h} className={x.hall}>
          <div className={x.hallHead}>
            <h3>{HALLS[h].name}</h3>
            <span>من {sar(HALLS[h].price)}</span>
          </div>
          <p className={x.meta}>{HALLS[h].note}</p>
          <ul className={x.times}>
            {SHOWS.map((sh, idx) => {
              if (sh.hall !== h) return null;
              const gone = started(date, sh.at);
              const key = `${film.id}_${day}_${idx}`;
              return (
                <li key={idx}>
                  {gone ? (
                    <span className={x.gone}>
                      <s className={s.num}>{timeLabel(sh.at).split(' ')[0]}</s>
                      <small>بدأ العرض</small>
                    </span>
                  ) : (
                    <Link to={nav.href('seats', key)} go={() => nav.go('seats', key)} className={x.time}>{timeLabel(sh.at)}</Link>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      <p className={x.meta}>الفرع: {branchName(branch)}</p>
    </div>
  );
}

/* ───────── seat map ───────── */
function SeatMap({ film, hall, taken, chosen, toggle }: { film: Film; hall: Hall; taken: Set<string>; chosen: string[]; toggle: (seat: string) => void }) {
  return (
    <div className={`${x.theatre} ${hall === 'lounge' ? x.loungeMap : ''}`} style={{ '--glow': film.glow } as CSSProperties}>
      <div className={x.screen}>
        <svg viewBox="0 0 320 44" aria-hidden="true"><path d="M8 38Q160 -6 312 38" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" /></svg>
        <span>الشاشة</span>
        <i aria-hidden="true" />
      </div>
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
type Errors = Partial<Record<'name' | 'phone' | 'card' | 'expiry' | 'cvv', string>>;
const METHODS: { id: Method; label: string; hint: string }[] = [
  { id: 'saved', label: 'بطاقة محفوظة', hint: 'تنتهي بالأرقام 4821' },
  { id: 'wallet', label: 'محفظة رقمية', hint: 'دفع بلمسة واحدة' },
  { id: 'new', label: 'بطاقة جديدة', hint: 'أرقام تجريبية فقط' },
];

function TextField({ label, value, set, error, ph, mode }: { label: string; value: string; set: (v: string) => void; error?: string; ph: string; mode?: 'numeric' | 'tel' }) {
  return (
    <label className={s.field}>
      <span>{label}</span>
      <input className={s.input} value={value} onChange={(e) => set(e.target.value)} placeholder={ph} inputMode={mode} aria-invalid={!!error} dir={mode ? 'ltr' : undefined} />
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
}: {
  nav: Nav;
  draft: Draft;
  discount: boolean;
  setDiscount: (v: boolean) => void;
  setSnack: (id: string, n: number) => void;
  submit: (method: string) => void;
}) {
  const [method, setMethod] = useState<Method>('saved');
  const [form, setForm] = useState({ name: '', phone: '', card: '', expiry: '', cvv: '' });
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
    } else setPromoError('الرمز غير صحيح. تأكد من كتابته كما هو.');
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const next: Errors = {};
    if (form.name.trim().length < 2) next.name = 'اكتب اسمك الذي سيظهر على التذكرة.';
    if (!/^05\d{8}$/.test(form.phone.trim())) next.phone = 'رقم الجوال 10 أرقام ويبدأ بـ 05.';
    if (method === 'new') {
      if (!/^\d{16}$/.test(form.card.replace(/\s/g, ''))) next.card = 'رقم البطاقة 16 رقماً.';
      if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(form.expiry.trim())) next.expiry = 'بصيغة شهر/سنة مثل 08/29.';
      if (!/^\d{3}$/.test(form.cvv.trim())) next.cvv = '3 أرقام.';
    }
    setErrors(next);
    if (!Object.keys(next).length) submit(METHODS.find((m) => m.id === method)?.label ?? '');
  };

  return (
    <div className={x.page}>
      <Back to={nav.href('seats', key)} go={() => nav.go('seats', key)} label="المقاعد" />
      <h1 className={x.h1}>أكمل حجزك</h1>
      <div className={x.summary}>
        <Poster film={film} small />
        <p>
          <strong>{film.title}</strong>
          <span>{gDate(draft.date, { weekday: 'long', day: 'numeric', month: 'long' })}، {timeLabel(show.at)}</span>
          <span>{HALLS[show.hall].name}</span>
          <span>{seatCount(draft.seats.length)}: <span className={s.num}>{draft.seats.join(' ')}</span></span>
        </p>
      </div>

      <h2 className={x.h2}>وجبات خفيفة</h2>
      <ul className={x.combos}>
        {COMBOS.map((c) => {
          const qty = draft.snacks[c.id] ?? 0;
          return (
            <li key={c.id}>
              <SnackArt kind={c.kind} />
              <span className={x.comboText}>
                <strong>{c.name}</strong>
                <small>{c.desc}</small>
                <b>{sar(c.price)}</b>
              </span>
              <span className={x.stepper} role="group" aria-label={`كمية ${c.name}`}>
                <button type="button" onClick={() => setSnack(c.id, qty + 1)} disabled={qty >= 6} aria-label={`زيادة ${c.name}`}><Icon name="plus" size={16} /></button>
                <output className={s.num}>{qty}</output>
                <button type="button" onClick={() => setSnack(c.id, qty - 1)} disabled={qty === 0} aria-label={`تقليل ${c.name}`}><Icon name="minus" size={16} /></button>
              </span>
            </li>
          );
        })}
      </ul>

      <h2 className={x.h2}>الدفع</h2>
      <form id="maqad-pay" className={x.form} onSubmit={onSubmit} noValidate>
        <TextField label="الاسم" value={form.name} set={set('name')} error={errors.name} ph="مثال: سارة العنزي" />
        <TextField label="رقم الجوال" value={form.phone} set={set('phone')} error={errors.phone} ph="05XXXXXXXX" mode="tel" />
        <fieldset className={x.methods}>
          <legend>طريقة الدفع</legend>
          {METHODS.map((m) => (
            <label key={m.id} className={method === m.id ? x.methodOn : ''}>
              <input type="radio" name="method" checked={method === m.id} onChange={() => setMethod(m.id)} />
              <span>
                <strong>{m.label}</strong>
                <small>{m.hint}</small>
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
            <input className={s.input} value={promo} onChange={(e) => setPromo(e.target.value)} placeholder={`رمز الخصم، جرّب ${PROMO}`} aria-label="رمز الخصم" />
            <button type="button" className={s.btn} onClick={applyPromo} disabled={!promo.trim()}>تطبيق</button>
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
  const list = bookings.filter((b) => statusOf(b) === tab);
  return (
    <div className={x.page}>
      <h1 className={x.h1}>تذاكري</h1>
      <div className={x.chips} role="group" aria-label="حالة التذاكر">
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
                  <Poster film={film} small />
                  <span>
                    <strong>{film.title}</strong>
                    <small>{gDate(b.date)}، {timeLabel(SHOWS[b.idx].at)}</small>
                    <small>{seatCount(b.seats.length)}</small>
                  </span>
                  <Icon name="chevL" />
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <Empty
          icon="receipt"
          title={tab === 'upcoming' ? 'لا توجد تذاكر قادمة' : tab === 'past' ? 'لم تحضر أي عرض بعد' : 'لا توجد حجوزات ملغاة'}
          action={
            <Link to={nav.href('now')} go={() => nav.go('now')} className={s.btnPrimary}>اختر فيلماً</Link>
          }
        />
      )}
    </div>
  );
}

function Ticket({ nav, booking, cancel }: { nav: Nav; booking: Booking; cancel: () => void }) {
  const film = filmById.get(booking.filmId) as Film;
  const show = SHOWS[booking.idx];
  const status = statusOf(booking);
  const extras = COMBOS.filter((c) => booking.snacks[c.id]);
  return (
    <div className={x.page}>
      <Back to={nav.href('tickets')} go={() => nav.go('tickets')} label="تذاكري" />
      <h1 className={x.h1}>تذكرة {film.title}</h1>
      <article className={`${x.ticket} ${status !== 'upcoming' ? x.ticketOff : ''}`} style={{ '--glow': film.glow } as CSSProperties}>
        <Poster film={film} />
        <dl className={x.facts}>
          <div><dt>التاريخ</dt><dd>{gDate(booking.date, { weekday: 'long', day: 'numeric', month: 'long' })}</dd></div>
          <div><dt>الوقت</dt><dd>{timeLabel(show.at)}</dd></div>
          <div><dt>القاعة</dt><dd>{HALLS[show.hall].name}</dd></div>
          <div><dt>المقاعد</dt><dd className={s.num}>{booking.seats.join(' ')}</dd></div>
          <div><dt>الفرع</dt><dd>{branchName(booking.branch)}</dd></div>
          <div><dt>المدفوع</dt><dd>{sar(booking.total)}</dd></div>
        </dl>
        {extras.length > 0 && <p className={x.extras}>الوجبات: {extras.map((c) => `${c.name} (${booking.snacks[c.id]})`).join('، ')}</p>}
        <div className={x.tear} aria-hidden="true" />
        <div className={x.stub}>
          {status === 'upcoming' ? <TicketCode value={booking.id} /> : <strong className={x.stamp}>{status === 'past' ? 'انتهى العرض' : 'ملغاة'}</strong>}
          <span className={s.num}>{booking.id}</span>
          <small>{booking.pay}</small>
        </div>
      </article>
      {status === 'upcoming' && (
        <button type="button" className={`${s.btnDanger} ${x.wide}`} onClick={cancel}>إلغاء الحجز</button>
      )}
    </div>
  );
}

/* ───────── app ───────── */
export default function Maqad() {
  const { page, param, go, href } = useRoute('maqad', PAGES, PAGES[0]);
  const nav: Nav = { href, go };
  const [branch, setBranch] = usePersisted('maqad:branch', 'riyadh');
  const [bookings, setBookings] = usePersisted<Booking[]>('maqad:bookings', seedBookings);
  const [draft, setDraft] = usePersisted<Draft | null>('maqad:draft', null);
  const [reminders, setReminders] = usePersisted<string[]>('maqad:reminders', []);
  const [discount, setDiscount] = useState(false);
  const [cancelId, setCancelId] = useState('');
  const [pending, run] = usePending();
  const [toast, show] = useToast();

  /* seats page: param is `<film>_<dayOffset>_<show>` */
  const [fid = '', day = '', slot = ''] = param.split('_');
  const seatFilm = filmById.get(fid);
  const seatShow = SHOWS[Number(slot)];
  const validSeatRoute = !!seatFilm && /^[0-6]$/.test(day) && /^\d$/.test(slot) && !!seatShow && seatFilm.halls.includes(seatShow.hall);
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

  const draftReady = !!draft && draft.seats.length > 0 && !!filmById.get(draft.filmId) && !started(draft.date, SHOWS[draft.idx].at);
  const draftTotal = draftReady ? seatsTotal(draft.seats, SHOWS[draft.idx].hall) + snacksTotal(draft.snacks) : 0;
  const payable = draftTotal - (discount ? Math.round(draftTotal * 0.1) : 0);

  const confirm = (method: string) => {
    if (!draft) return;
    run(() => {
      const id = `MQ-${10000 + (Date.now() % 90000)}`;
      setBookings((list) => [{ ...draft, id, total: payable, pay: method, cancelled: false }, ...list]);
      setDraft(null);
      setDiscount(false);
      go('tickets', id);
      show('تم تأكيد حجزك');
    }, 900);
  };

  const film = page === 'film' ? filmById.get(param) : undefined;
  const booking = page === 'tickets' && param ? bookings.find((b) => b.id === param) : undefined;

  const titles: Record<Page, string> = {
    now: 'يعرض الآن',
    film: film?.title ?? 'فيلم',
    seats: 'اختيار المقاعد',
    checkout: 'الدفع',
    tickets: booking ? 'التذكرة' : 'تذاكري',
  };
  useTitle(`${titles[page]} — مقعد`);

  const upcoming = bookings.filter((b) => statusOf(b) === 'upcoming').length;
  const tabs =
    page === 'seats' && pick && !gone ? (
      <div className={x.footer}>
        <p>
          <small>{chosen.length ? seatCount(chosen.length) : 'اختر مقعداً'}</small>
          <strong>{sar(seatsTotal(chosen, SHOWS[pick.idx].hall))}</strong>
        </p>
        <button type="button" className={s.btnPrimary} disabled={!chosen.length} onClick={() => go('checkout')}>متابعة</button>
      </div>
    ) : page === 'checkout' && draftReady ? (
      <div className={x.footer}>
        <p>
          <small>الإجمالي شامل الضريبة</small>
          <strong>{sar(payable)}</strong>
        </p>
        <button type="submit" form="maqad-pay" className={s.btnPrimary} disabled={pending}>{pending ? 'جارٍ التأكيد' : 'ادفع الآن'}</button>
      </div>
    ) : (
      <TabBar
        items={[
          { id: 'now', label: 'الأفلام', icon: 'play' },
          { id: 'tickets', label: 'تذاكري', icon: 'receipt', count: upcoming },
        ]}
        current={page === 'tickets' ? 'tickets' : 'now'}
        href={(p) => href(p)}
        go={(p) => go(p)}
      />
    );

  const body = () => {
    if (page === 'film') return film ? <FilmPage key={film.id} nav={nav} film={film} branch={branch} /> : <NotFound nav={nav} what="لم نجد هذا الفيلم" />;
    if (page === 'seats') {
      if (!pick || !seatFilm) return <NotFound nav={nav} what="لم نجد هذا العرض" />;
      const sh = SHOWS[pick.idx];
      return (
        <div className={x.page}>
          <Back to={href('film', seatFilm.id)} go={() => go('film', seatFilm.id)} label="المواعيد" />
          <h1 className={x.h1}>اختر مقعدك</h1>
          <p className={x.meta}>{seatFilm.title}، {dayName(Number(day), pick.date)} {timeLabel(sh.at)}، {HALLS[sh.hall].name}</p>
          {gone ? (
            <Empty
              icon="clock"
              title="بدأ هذا العرض"
              hint="اختر موعداً لاحقاً."
              action={
                <Link to={href('film', seatFilm.id)} go={() => go('film', seatFilm.id)} className={s.btnPrimary}>المواعيد</Link>
              }
            />
          ) : (
            <>
              <SeatMap film={seatFilm} hall={sh.hall} taken={taken} chosen={chosen} toggle={toggle} />
              <div className={x.auto} role="group" aria-label="اختر لي أفضل المقاعد">
                <span>اختر لي أفضل المقاعد</span>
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
        <Checkout nav={nav} draft={draft} discount={discount} setDiscount={setDiscount} setSnack={(id, n) => setDraft((d) => d && { ...d, snacks: { ...d.snacks, [id]: n } })} submit={confirm} />
      ) : (
        <div className={x.page}>
          <h1 className={x.h1}>الدفع</h1>
          <Empty
            icon="cart"
            title="لا يوجد حجز قيد الإكمال"
            hint="اختر فيلماً وموعداً ومقعداً أولاً."
            action={
              <Link to={href('now')} go={() => go('now')} className={s.btnPrimary}>تصفّح الأفلام</Link>
            }
          />
        </div>
      );
    }
    if (page === 'tickets') {
      if (!param) return <Tickets nav={nav} bookings={bookings} />;
      return booking ? <Ticket nav={nav} booking={booking} cancel={() => setCancelId(booking.id)} /> : <NotFound nav={nav} what="لم نجد هذه التذكرة" />;
    }
    return (
      <Now
        nav={nav}
        branch={branch}
        setBranch={setBranch}
        reminders={reminders}
        toggleRemind={(id) => {
          const on = reminders.includes(id);
          setReminders(on ? reminders.filter((r) => r !== id) : [...reminders, id]);
          show(on ? 'أُلغي التذكير' : 'فعّلنا التذكير');
        }}
      />
    );
  };

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      tabs={tabs}
      aside={
        <div className={x.brand}>
          <p>مقعد</p>
          <span>اختر الفيلم، ثم المكان الذي تحب أن تشاهده منه.</span>
        </div>
      }
      overlay={
        <>
          {cancelId && (
            <Dialog title="إلغاء الحجز" onClose={() => setCancelId('')}>
              <p className={x.dialogText}>ستُلغى التذكرة وتعود مقاعدها متاحة للآخرين. لا يمكن التراجع عن الإلغاء.</p>
              <div className={x.dialogActions}>
                <button type="button" className={s.btn} onClick={() => setCancelId('')}>الإبقاء على الحجز</button>
                <button
                  type="button"
                  className={s.btnDanger}
                  onClick={() => {
                    setBookings((list) => list.map((b) => (b.id === cancelId ? { ...b, cancelled: true } : b)));
                    setCancelId('');
                    show('أُلغي الحجز');
                  }}
                >
                  إلغاء الحجز
                </button>
              </div>
            </Dialog>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      {body()}
    </PhoneStage>
  );
}
