import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import { useState, type FormEvent, type ReactNode } from 'react';
import x from './hadaf.module.css';
import { PhoneStage, Sheet, arCount, gDate, sar, timeLabel, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useTitle, useToast, useStartBlank } from '../kit';
import { Link, Toast } from '../ui';

const PAGES = ['home', 'venue', 'booking', 'matches', 'team'] as const;
type Page = (typeof PAGES)[number];
type Sport = 'football' | 'padel';
type Nav = { go: (p: Page, param?: string) => void; href: (p: Page, param?: string) => string };
type Say = (text: string, tone?: 'ok' | 'err') => void;

const HOURS = [7, 8, 9, 16, 17, 18, 19, 20, 21, 22, 23];
const WEEKS = 4;
const ME = 'me';

/* ───────── venues ───────── */
interface Venue {
  id: string;
  name: string;
  district: string;
  sport: Sport;
  size: number;
  day: number;
  night: number;
  km: number;
  rating: number;
  reviews: number;
  perks: string[];
}

const VENUES: Venue[] = [
  { id: 'nakheel', name: 'ملعب النخيل', district: 'حي الملقا، الرياض', sport: 'football', size: 10, day: 215, night: 325, km: 2.4, rating: 4.8, reviews: 212, perks: ['عشب صناعي', 'إضاءة ليلية', 'غرف تبديل'] },
  { id: 'wadi', name: 'أرينا الوادي', district: 'حي الياسمين، الرياض', sport: 'football', size: 14, day: 285, night: 410, km: 5.1, rating: 4.6, reviews: 147, perks: ['ملعب سباعي', 'مدرج صغير', 'مواقف'] },
  { id: 'jisr', name: 'ملاعب الجسر', district: 'حي النرجس، الرياض', sport: 'football', size: 10, day: 175, night: 265, km: 7.8, rating: 4.3, reviews: 89, perks: ['مياه مبردة', 'إضاءة ليلية'] },
  { id: 'qubba', name: 'بادل القبة', district: 'حي العقيق، الرياض', sport: 'padel', size: 4, day: 145, night: 195, km: 3.2, rating: 4.9, reviews: 176, perks: ['ملعب مغطى', 'تكييف', 'تأجير مضارب'] },
  { id: 'ramal', name: 'رمال بادل', district: 'حي الربيع، الرياض', sport: 'padel', size: 4, day: 115, night: 170, km: 6.0, rating: 0, reviews: 0, perks: ['ملعبان خارجيان', 'استراحة'] },
];

const venueOf = (id: string) => VENUES.find((v) => v.id === id);
/** venue of a booking, including pitches booked outside the app */
const venueFor = (b: Booking): Venue | undefined =>
  b.custom
    ? { id: b.venueId, name: b.custom.name, district: 'حجز من برا التطبيق', sport: b.custom.sport, size: b.custom.size, day: b.custom.total, night: b.custom.total, km: 0, rating: 0, reviews: 0, perks: [] }
    : venueOf(b.venueId);
const priceAt = (v: Venue, hour: number) => (hour >= 16 ? v.night : v.day);
const sportName: Record<Sport, string> = { football: 'كرة قدم', padel: 'بادل' };

/* ───────── players, bookings, matches ───────── */
interface Member {
  id: string;
  name: string;
  phone: string;
  role: string;
}
interface Player {
  id: string;
  name: string;
  paid: boolean;
}
interface Booking {
  id: string;
  venueId: string;
  date: string;
  hour: number;
  players: Player[];
  series: string;
  open: boolean;
  custom?: { name: string; total: number; size: number; sport: Sport };
}
interface Match {
  id: string;
  venueId: string;
  offset: number;
  hour: number;
  level: string;
  host: string;
  joined: string[];
  note?: string;
}

const ROLES = ['حارس', 'دفاع', 'وسط', 'هجوم'];

const SEED_TEAM: Member[] = [
  { id: ME, name: 'فهد العتيبي', phone: '0551204418', role: 'وسط' },
  { id: 'm1', name: 'سلطان الدوسري', phone: '0503317762', role: 'حارس' },
  { id: 'm2', name: 'راكان الشهري', phone: '0569081245', role: 'دفاع' },
  { id: 'm3', name: 'مشعل القحطاني', phone: '0537724109', role: 'دفاع' },
  { id: 'm4', name: 'تركي الحربي', phone: '0542236690', role: 'وسط' },
  { id: 'm5', name: 'نواف المطيري', phone: '0508815537', role: 'هجوم' },
  { id: 'm6', name: 'عبدالرحمن بن سعيد آل مشيط', phone: '0556602371', role: 'هجوم' },
  { id: 'm7', name: 'أبو ريان', phone: '0531198846', role: 'وسط' },
  { id: 'm8', name: 'بدر السبيعي', phone: '', role: 'دفاع' },
];

const MATCHES: Match[] = [
  { id: 'g1', venueId: 'nakheel', offset: 0, hour: 22, level: 'متوسط', host: 'أبو فارس', note: 'الحارس ناقص', joined: ['أبو فارس', 'سعد', 'خالد', 'أنس', 'Hamad', 'وليد', 'يزن'] },
  { id: 'g2', venueId: 'qubba', offset: 1, hour: 19, level: 'مبتدئ', host: 'ماجد ع.', joined: ['ماجد ع.', 'عمر'] },
  { id: 'g3', venueId: 'wadi', offset: 2, hour: 21, level: 'قوي', host: 'Hamad', joined: ['Hamad', 'طلال', 'مازن', 'أبو سعود', 'إياد', 'رائد', 'هاني', 'زياد', 'أمجد', 'منصور', 'باسل', 'لؤي', 'كريم'] },
  { id: 'g4', venueId: 'ramal', offset: 3, hour: 17, level: 'خليط', host: 'سيف', note: 'جيب مضربك', joined: ['سيف', 'جاسم', 'نايف'] },
  { id: 'g5', venueId: 'jisr', offset: 4, hour: 20, level: 'على قدنا', host: 'عادل ق.', joined: ['عادل ق.', 'مهند', 'شادي', 'أبو تميم'] },
];

const asPlayer = (m: Member, paid = false): Player => ({ id: m.id, name: m.name, paid });

const bookingId = (date: string, n: number) => `HD-${date.slice(2).replace(/-/g, '')}-${n}`;

function seedBookings(): Booking[] {
  const make = (offset: number, n: number, venueId: string, hour: number, count: number, paid: number): Booking => {
    const date = addDays(todayIso(), offset);
    return { id: bookingId(date, n), venueId, date, hour, series: '', open: false, players: SEED_TEAM.slice(0, count).map((m, i) => asPlayer(m, i < paid)) };
  };
  return [make(1, 4821, 'nakheel', 21, 8, 5), make(-12, 1176, 'qubba', 20, 4, 3), make(-23, 3058, 'jisr', 22, 9, 9)];
}

/** deterministic "someone else booked it" */
function otherBooked(venueId: string, date: string, hour: number) {
  let h = 7;
  for (const c of `${venueId}|${date}|${hour}`) h = (h * 31 + c.charCodeAt(0)) % 9973;
  return h % 100 < (hour >= 19 ? 42 : 22);
}

const isPast = (date: string, hour: number) => date < todayIso() || (date === todayIso() && hour <= new Date().getHours());
const matchDate = (m: Match) => addDays(todayIso(), m.offset);

type SlotState = 'free' | 'taken' | 'mine' | 'match' | 'past';
function slotState(bookings: Booking[], venueId: string, date: string, hour: number): SlotState {
  if (bookings.some((b) => b.venueId === venueId && b.date === date && b.hour === hour)) return 'mine';
  if (isPast(date, hour)) return 'past';
  if (MATCHES.some((m) => m.venueId === venueId && m.hour === hour && matchDate(m) === date)) return 'match';
  return otherBooked(venueId, date, hour) ? 'taken' : 'free';
}

/** shares in halalas so they always add up to the price exactly */
function shares(total: number, n: number) {
  const cents = Math.round(total * 100);
  const base = Math.floor(cents / Math.max(1, n));
  const extra = cents - base * Math.max(1, n);
  return Array.from({ length: n }, (_, i) => (base + (i < extra ? 1 : 0)) / 100);
}

const money = (n: number) => sar(n, Number.isInteger(n) ? 0 : 2);
const totalOf = (b: Booking) => {
  if (b.custom) return b.custom.total;
  const v = venueOf(b.venueId);
  return v ? priceAt(v, b.hour) : 0;
};
const paidOf = (b: Booking) => {
  const sh = shares(totalOf(b), b.players.length);
  return b.players.reduce((a, p, i) => a + (p.paid ? sh[i] : 0), 0);
};
const whenLabel = (date: string) => (date === todayIso() ? 'اليوم' : date === addDays(todayIso(), 1) ? 'غداً' : gDate(date, { weekday: 'long', day: 'numeric', month: 'short' }));

const round2 = (n: number) => Math.round(n * 100) / 100;
const playersLabel = (n: number) => arCount(n, 'لاعب واحد', 'لاعبان', 'لاعبين', 'لاعباً');
const dueOf = (bookings: Booking[], id: string) =>
  round2(
    bookings.reduce((a, b) => {
      const i = b.players.findIndex((p) => p.id === id && !p.paid);
      return i < 0 ? a : a + shares(totalOf(b), b.players.length)[i];
    }, 0),
  );

/** WhatsApp message that collects the unpaid shares */
function splitMessage(b: Booking, venueName: string, stc: string) {
  const total = totalOf(b);
  const sh = shares(total, b.players.length);
  return [
    `قطّة ${venueName}`,
    `${gDate(b.date, { weekday: 'long', day: 'numeric', month: 'long' })} · ${timeLabel(b.hour * 60)}`,
    `رقم الحجز ${b.id}`,
    `الإجمالي ${money(total)}`,
    'باقي:',
    ...b.players.flatMap((p, i) => (p.paid ? [] : [`- ${p.name}: ${money(sh[i])}`])),
    ...(stc ? [`حوّلوا على STC Pay: ${stc}`] : []),
  ].join('\n');
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/* ───────── match sheet ───────── */
const SPOTS: Record<number, [number, number][]> = {
  4: [[30, 80], [70, 80], [30, 20], [70, 20]],
  10: [[50, 91], [22, 76], [78, 76], [34, 61], [66, 61], [50, 9], [22, 24], [78, 24], [34, 39], [66, 39]],
  14: [[50, 92], [20, 80], [50, 77], [80, 80], [30, 63], [70, 63], [50, 57], [50, 8], [20, 20], [50, 23], [80, 20], [30, 37], [70, 37], [50, 43]],
};

/** vertical pitch with numbered markers that match the roster: paid is solid, unpaid outlined, open seat dashed */
function Lineup({ venue, players, onToggle }: { venue: Venue; players: Player[]; onToggle: (id: string) => void }) {
  const spots = SPOTS[venue.size] ?? SPOTS[10];
  return (
    <figure className={x.sheetFig}>
      <div className={x.lineup}>
        <svg viewBox="0 0 300 400" preserveAspectRatio="none" aria-hidden="true">
          <path d="M10 8h280v384H10zM10 200h280" />
          {venue.sport === 'football' ? (
            <>
              <circle cx="150" cy="200" r="40" />
              <path d="M75 8v60h150V8M75 392v-60h150v60" />
            </>
          ) : (
            <path d="M10 95h280M10 305h280M150 95v210" />
          )}
        </svg>
        {spots.map(([left, top], i) => {
          const p = players[i];
          const style = { insetInlineStart: `${left}%`, insetBlockStart: `${top}%` };
          return p ? (
            <button key={p.id} type="button" className={`${x.dot} ${p.paid ? x.dotPaid : ''}`} style={style} disabled={p.id === ME} aria-pressed={p.paid} aria-label={`${i + 1}، ${p.name}: ${p.paid ? 'دفع' : 'لم يدفع'}`} onClick={() => onToggle(p.id)}>
              <i>{i + 1}</i>
            </button>
          ) : (
            <span key={`empty-${i}`} className={x.dotEmpty} style={style} aria-hidden="true" />
          );
        })}
      </div>
      <figcaption className={x.legend}>
        <span><i className={x.keyPaid} />دفع</span>
        <span><i className={x.keyDue} />ما دفع</span>
        <span><i className={x.keyOpen} />مكان فاضي</span>
      </figcaption>
    </figure>
  );
}

function Head({ title, sub, back }: { title: string; sub?: string; back?: { nav: Nav; to: Page } }) {
  return (
    <header className={x.head}>
      {back && <Link to={back.nav.href(back.to)} go={() => back.nav.go(back.to)} className={x.back}><Icon name="arrowR" size={20} /><span className={x.srOnly}>رجوع</span></Link>}
      <div><h1>{title}</h1>{sub && <p>{sub}</p>}</div>
    </header>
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

function SportFilter({ value, onChange }: { value: 'all' | Sport; onChange: (v: 'all' | Sport) => void }) {
  return (
    <div className={x.segmented} role="group" aria-label="نوع الرياضة">
      {(['all', 'football', 'padel'] as const).map((k) => (
        <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)}>{k === 'all' ? 'الكل' : sportName[k]}</button>
      ))}
    </div>
  );
}

function Missing({ nav, what }: { nav: Nav; what: string }) {
  return (
    <>
      <Head title="غير موجود" />
      <Empty
        title={`لم نعثر على ${what}`}
        hint="ربما أُلغي أو أن الرابط غير صحيح."
        action={
          <Link to={nav.href('home')} go={() => nav.go('home')} className={x.primary}>العودة إلى الملاعب</Link>
        }
      />
    </>
  );
}

/* ───────── home: venue by hour board ───────── */
const BOARD_HOURS = HOURS.filter((h) => h >= 16);
const CELL: Record<SlotState, { glyph: string; label: string }> = {
  free: { glyph: '', label: 'فاضي' },
  taken: { glyph: '×', label: 'محجوز' },
  mine: { glyph: '✓', label: 'حجزك' },
  match: { glyph: '+', label: 'مباراة مفتوحة' },
  past: { glyph: '·', label: 'انتهى' },
};

function Home({ nav, bookings }: { nav: Nav; bookings: Booking[] }) {
  const [sport, setSport] = useState<'all' | Sport>('all');
  const [q, setQ] = useState('');
  const next = bookings
    .filter((b) => !isPast(b.date, b.hour))
    .sort((a, b) => a.date.localeCompare(b.date) || a.hour - b.hour)[0];
  const nextVenue = next && venueFor(next);
  const list = VENUES.filter((v) => (sport === 'all' || v.sport === sport) && `${v.name} ${v.district}`.includes(q.trim()));

  return (
    <>
      <Head title="هدف" />
      {next && nextVenue ? (
        <Link to={nav.href('booking', next.id)} go={() => nav.go('booking', next.id)} className={x.next}>
          <span><b>{whenLabel(next.date)} {timeLabel(next.hour * 60)}</b> {nextVenue.name}</span>
          <span><bdi className={x.num}>{next.players.filter((p) => p.paid).length}/{next.players.length}</bdi> دفعوا</span>
        </Link>
      ) : (
        <p className={x.next}>ما عندك حجز قادم</p>
      )}

      <div className={x.pad}>
        <label className={x.search}>
          <Icon name="search" />
          <input className={x.searchInput} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="اسم الملعب أو الحي" aria-label="ابحث عن ملعب" />
        </label>
        <SportFilter value={sport} onChange={setSport} />

        {list.length === 0 ? (
          <Empty
            title="لا يوجد ملعب بهذا الاسم"
            action={
              <button type="button" className={x.btn} onClick={() => { setQ(''); setSport('all'); }}>مسح البحث</button>
            }
          />
        ) : (
          <div className={x.board}>
            <div className={x.boardHead} aria-hidden="true">
              <span>اليوم، مساءً</span>
              {BOARD_HOURS.map((h) => (
                <b key={h}>{h % 12 || 12}</b>
              ))}
            </div>
            <ul>
              {list.map((v) => {
                const cells = BOARD_HOURS.map((h) => ({ h, st: slotState(bookings, v.id, todayIso(), h) }));
                const free = cells.filter((c) => c.st === 'free').map((c) => timeLabel(c.h * 60));
                return (
                  <li key={v.id}>
                    <Link to={nav.href('venue', v.id)} go={() => nav.go('venue', v.id)} className={x.boardRow}>
                      <span className={x.venueInfo}>
                        <strong>{v.name}</strong>
                        <small>{v.district.split('،')[0]} · <bdi className={x.num}>{v.km}</bdi> كم</small>
                        <small><bdi className={x.num}>{v.day}–{v.night}</bdi> ر.س · {v.reviews ? <bdi className={x.num}>{v.rating} ({v.reviews})</bdi> : 'بدون تقييم'}</small>
                      </span>
                      {cells.map(({ h, st }) => (
                        <i key={h} className={`${x.cell} ${x[st]}`} aria-hidden="true">{CELL[st].glyph}</i>
                      ))}
                      <span className={x.srOnly}>{free.length ? `الفاضي اليوم: ${free.join('، ')}` : 'ما فيه ساعة فاضية الليلة'}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        {list.length > 0 && (
          <p className={x.legend}>
            {(['free', 'taken', 'mine', 'match', 'past'] as const).map((st) => (
              <span key={st}><i className={`${x.cell} ${x[st]}`} aria-hidden="true">{CELL[st].glyph}</i>{CELL[st].label}</span>
            ))}
          </p>
        )}
      </div>
    </>
  );
}

/* ───────── venue and slot grid ───────── */
function VenuePage({ venue, nav, bookings, date, setDate, onPick }: { venue: Venue; nav: Nav; bookings: Booking[]; date: string; setDate: (d: string) => void; onPick: (hour: number) => void }) {
  const [picked, setPicked] = useState<number | null>(null);
  const days = Array.from({ length: 7 }, (_, i) => addDays(todayIso(), i));
  const states = HOURS.map((h) => ({ h, st: slotState(bookings, venue.id, date, h) }));
  const valid = picked !== null && states.some((o) => o.h === picked && o.st === 'free');
  const label: Record<SlotState, string> = { free: 'متاح', taken: 'محجوز', mine: 'حجزك', match: 'مباراة مفتوحة', past: 'انتهى' };

  return (
    <>
      <Head title={venue.name} sub={venue.district} back={{ nav, to: 'home' }} />
      <p className={x.facts}>{[sportName[venue.sport], playersLabel(venue.size), ...venue.perks].join('، ')}</p>
      <div className={x.days} role="group" aria-label="اليوم">
        {days.map((d) => (
          <button key={d} type="button" className={x.day} aria-pressed={d === date} onClick={() => { setDate(d); setPicked(null); }}>
            <small>{gDate(d, { weekday: 'short' })}</small>
            <b className={x.num}>{Number(d.slice(8))}</b>
          </button>
        ))}
      </div>
      <div className={x.pad}>
        {(['صباحاً', 'مساءً'] as const).map((period) => (
          <section key={period} aria-label={period}>
            <h2 className={x.h2}>
              {period}
              <small>{money(period === 'صباحاً' ? venue.day : venue.night)} للساعة</small>
            </h2>
            <div className={x.slots}>
              {states
                .filter((o) => (period === 'صباحاً' ? o.h < 16 : o.h >= 16))
                .map(({ h, st }) => (
                  <button key={h} type="button" className={`${x.slot} ${st === 'free' ? '' : x.slotOff} ${st === 'mine' ? x.slotMine : ''}`} disabled={st !== 'free'} aria-pressed={picked === h && st === 'free'} onClick={() => setPicked(h)}>
                    <b>{timeLabel(h * 60)}</b>
                    <span>{picked === h && st === 'free' ? 'اخترتها' : label[st]}</span>
                    <span>{money(priceAt(venue, h))}</span>
                  </button>
                ))}
            </div>
          </section>
        ))}
        {states.every((o) => o.st !== 'free') && <p className={x.note}>لا توجد ساعات متاحة في هذا اليوم. جرّب يوماً آخر من الشريط أعلاه.</p>}
      </div>
      <div className={x.cta}>
        <button type="button" className={x.primary} disabled={!valid} onClick={() => valid && onPick(picked)}>{valid ? `احجز · ${money(priceAt(venue, picked))}` : 'اختر ساعة متاحة'}</button>
      </div>
    </>
  );
}

function BookSheet({ venue, date, hour, team, bookings, onClose, onConfirm }: { venue: Venue; date: string; hour: number; team: Member[]; bookings: Booking[]; onClose: () => void; onConfirm: (list: Booking[]) => void }) {
  const [ids, setIds] = useState<string[]>(() => team.slice(0, venue.size).map((m) => m.id));
  const [weekly, setWeekly] = useState(false);
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const dates = Array.from({ length: weekly ? WEEKS : 1 }, (_, i) => addDays(date, i * 7));
  const open = dates.filter((d) => slotState(bookings, venue.id, d, hour) === 'free');
  const price = priceAt(venue, hour);
  const each = price / Math.max(1, ids.length);

  const toggle = (id: string) => {
    setError('');
    if (ids.includes(id)) setIds(ids.filter((i) => i !== id));
    else if (ids.length >= venue.size) setError(`الملعب يكفي ${playersLabel(venue.size)} بس.`);
    else setIds([...ids, id]);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (ids.length < 2) return setError(team.length < 2 ? 'أضف أسماء الربع من صفحة الفريق أولاً.' : 'اختر لاعبين على الأقل لتقسيم المبلغ.');
    if (!open.length) return setError('لم تعد هذه الساعة متاحة.');
    run(() => {
      const series = weekly ? uid() : '';
      const players = team.filter((m) => ids.includes(m.id)).map((m) => asPlayer(m, m.id === ME));
      let base = 1000 + Math.floor(Math.random() * 8000);
      while (open.some((d, i) => bookings.some((b) => b.id === bookingId(d, base + i)))) base += WEEKS;
      onConfirm(open.map((d, i) => ({ id: bookingId(d, base + i), venueId: venue.id, date: d, hour, series, open: false, players })));
    });
  };

  return (
    <Sheet title="راجع الحجز" onClose={onClose}>
      <form onSubmit={submit} className={x.form} noValidate>
        <p className={x.summary}><strong>{venue.name}</strong><span>{gDate(date, { weekday: 'long', day: 'numeric', month: 'long' })} · {timeLabel(hour * 60)}</span></p>
        <label className={x.switch}>
          <input type="checkbox" checked={weekly} onChange={(e) => setWeekly(e.target.checked)} />
          <span>
            <b>حجز ثابت كل أسبوع</b>
            <small>
              نفس اليوم والساعة لمدة <span className={x.num}>{WEEKS}</span> أسابيع
            </small>
          </span>
        </label>
        {weekly && (
          <ul className={x.weeks}>
            {dates.map((d) => (
              <li key={d} className={open.includes(d) ? '' : x.weekOff}><span>{gDate(d, { day: 'numeric', month: 'short' })}</span><small>{open.includes(d) ? 'سيُحجز' : 'غير متاح'}</small></li>
            ))}
          </ul>
        )}
        <fieldset className={x.picks}>
          <legend>
            من سيلعب؟ (<span className={x.num}>{ids.length}</span> من <span className={x.num}>{venue.size}</span>)
          </legend>
          {team.map((m) => (
            <label key={m.id} className={x.pick}>
              <input type="checkbox" checked={ids.includes(m.id)} disabled={m.id === ME} onChange={() => toggle(m.id)} />
              <span>{m.id === ME ? `${m.name} (أنت)` : m.name}</span>
            </label>
          ))}
        </fieldset>
        {error && <p className={x.error} role="alert">{error}</p>}
        <dl className={x.totals}>
          <div><dt>حصة اللاعب</dt><dd>{money(Math.round(each * 100) / 100)}</dd></div>
          <div>
            <dt>
              الإجمالي ({arCount(open.length, 'حجز واحد', 'حجزان', 'حجوزات', 'حجزاً')})
            </dt>
            <dd>{money(price * open.length)}</dd>
          </div>
        </dl>
        <p className={x.note}>الدفع للملعب عند الوصول. السعر شامل الضريبة 15%</p>
        <button type="submit" className={x.primary} disabled={pending || !open.length}>{pending ? 'جارٍ الحجز' : 'احجز'}</button>
      </form>
    </Sheet>
  );
}

/* ───────── bookings ───────── */
function BookingRow({ b, nav }: { b: Booking; nav: Nav }) {
  const v = venueFor(b);
  const paid = b.players.filter((p) => p.paid).length;
  return (
    <li>
      <Link to={nav.href('booking', b.id)} go={() => nav.go('booking', b.id)} className={x.row}>
        <span className={x.rowWhen}><b>{timeLabel(b.hour * 60)}</b><small>{whenLabel(b.date)}</small></span>
        <span className={x.rowMain}>
          <strong>{v?.name}</strong>
          <small><bdi className={x.mono} dir="ltr">{b.id}</bdi>{b.series ? ' · ثابت' : ''}</small>
        </span>
        <span className={paid < b.players.length ? x.due : x.done}><bdi className={x.num}>{paid}/{b.players.length}</bdi> دفعوا</span>
      </Link>
    </li>
  );
}

function Bookings({ nav, bookings, joined, onExternal }: { nav: Nav; bookings: Booking[]; joined: string[]; onExternal: () => void }) {
  const [view, setView] = useState<'next' | 'past'>('next');
  const list = bookings
    .filter((b) => isPast(b.date, b.hour) === (view === 'past'))
    .sort((a, b) => (a.date.localeCompare(b.date) || a.hour - b.hour) * (view === 'past' ? -1 : 1));
  const mine = view === 'next' ? MATCHES.filter((m) => joined.includes(m.id)) : [];

  return (
    <>
      <Head title="حجوزاتي" />
      <div className={x.pad}>
        <div className={x.segmented} role="group" aria-label="الفترة">
          <button type="button" aria-pressed={view === 'next'} onClick={() => setView('next')}>القادمة</button>
          <button type="button" aria-pressed={view === 'past'} onClick={() => setView('past')}>السابقة</button>
        </div>
        <button type="button" className={`${x.btn} addExternal`} onClick={onExternal}>
          <Icon name="plus" /> أضف حجز من برا التطبيق
        </button>
        {list.length ? (
          <ul className={x.stack}>
            {list.map((b) => (
              <BookingRow key={b.id} b={b} nav={nav} />
            ))}
          </ul>
        ) : (
          <Empty
            title={view === 'next' ? 'لا توجد حجوزات قادمة' : 'لا يوجد سجل بعد'}
            action={
              <Link to={nav.href('home')} go={() => nav.go('home')} className={x.primary}>تصفح الملاعب</Link>
            }
          />
        )}
        {mine.length > 0 && (
          <>
            <h2 className={x.h2}>مباريات انضممت إليها</h2>
            <ul className={x.stack}>
              {mine.map((m) => (
                <li key={m.id}>
                  <Link to={nav.href('matches')} go={() => nav.go('matches')} className={x.row}>
                    <span className={x.rowWhen}><b>{timeLabel(m.hour * 60)}</b><small>{whenLabel(matchDate(m))}</small></span>
                    <span className={x.rowMain}><strong>{venueOf(m.venueId)?.name}</strong><small>مع {m.host}</small></span>
                    <Icon name="chevL" />
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </>
  );
}

function BookingPage({ booking, nav, team, onUpdate, onRemove, onAdd, say }: { booking: Booking; nav: Nav; team: Member[]; onUpdate: (b: Booking) => void; onRemove: (series: boolean) => void; onAdd: () => void; say: Say }) {
  const [stc, setStc] = usePersisted<string>('hadaf:stc', '');
  const [fallback, setFallback] = useState('');
  const [dialog, setDialog] = useState(false);
  const venue = venueFor(booking);
  if (!venue) return <Missing nav={nav} what="الملعب" />;
  const total = totalOf(booking);
  const sh = shares(total, booking.players.length);
  const paid = paidOf(booking);
  const unpaid = booking.players.filter((p) => !p.paid);
  const past = isPast(booking.date, booking.hour);
  const toggle = (id: string) => onUpdate({ ...booking, players: booking.players.map((p) => (p.id === id && id !== ME ? { ...p, paid: !p.paid } : p)) });
  const free = venue.size - booking.players.length;
  const stcValid = /^05\d{8}$/.test(stc);
  const week = booking.series ? ' لهذا الأسبوع' : '';
  const copy = async (text: string, done: string) => {
    if (await copyText(text)) {
      setFallback('');
      say(done);
    } else setFallback(text);
  };
  const canAdd = !past && free > 0 && team.some((m) => !booking.players.some((p) => p.id === m.id));

  return (
    <>
      <Head title={venue.name} back={{ nav, to: 'booking' }} />
      <p className={x.facts}>{whenLabel(booking.date)} {timeLabel(booking.hour * 60)} · <bdi className={x.mono} dir="ltr">{booking.id}</bdi></p>
      <Lineup venue={venue} players={booking.players} onToggle={toggle} />
      <div className={x.pad}>
        <h2 className={x.h2}>
          القطّة
          <small>{unpaid.length === 0 ? 'اكتملت القطّة' : unpaid.length === 1 ? 'باقي واحد ما دفع' : unpaid.length === 2 ? 'باقي اثنين ما دفعوا' : `باقي ${unpaid.length} ما دفعوا`}</small>
        </h2>
        <ul className={x.roster}>
          {booking.players.map((p, i) => (
            <li key={p.id}>
              <span className={`${x.marker} ${p.paid ? x.dotPaid : ''}`} aria-hidden="true">{i + 1}</span>
              <span className={x.who}><strong>{p.name}</strong><small>{money(sh[i])}</small></span>
              {p.id === ME ? (
                <span className={x.paidTag}>
                  <Icon name="check" size={14} /> دفعت
                </span>
              ) : (
                <>
                  <button type="button" className={`${x.toggle} ${p.paid ? x.toggleOn : ''}`} aria-pressed={p.paid} onClick={() => toggle(p.id)}>
                    <Icon name={p.paid ? 'check' : 'clock'} size={14} />
                    {p.paid ? 'دفع' : 'لم يدفع'}
                  </button>
                  {!past && (
                    <button type="button" className={x.iconBtn} aria-label={`إزالة ${p.name} من المباراة${week}`} onClick={() => { onUpdate({ ...booking, players: booking.players.filter((q) => q.id !== p.id) }); say(`انشال ${p.name}${week} · انقسم المبلغ من جديد`); }}>
                      <Icon name="x" size={16} />
                    </button>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
        <dl className={x.foot}>
          <div><dt>المدفوع</dt><dd>{money(round2(paid))}</dd></div>
          <div><dt>المتبقي</dt><dd className={unpaid.length ? x.due : ''}>{money(round2(total - paid))}</dd></div>
          <div><dt>الإجمالي</dt><dd>{money(total)}</dd></div>
        </dl>
        {canAdd && (
          <button type="button" className={x.btn} onClick={onAdd}>
            <Icon name="plus" /> أضف لاعب{week}
          </button>
        )}
        {unpaid.length > 0 && (
          <div className="splitShare">
            <label className={x.field}>
              <span>رقم STC Pay للتحويل</span>
              <input className={x.input} inputMode="numeric" dir="ltr" placeholder="05xxxxxxxx" value={stc} onChange={(e) => setStc(e.target.value.replace(/\D/g, '').slice(0, 10))} aria-invalid={!!stc && !stcValid} />
              {!!stc && !stcValid && <em className={x.error}>الرقم 10 أرقام ويبدأ بـ 05.</em>}
            </label>
            <button type="button" className={x.primary} onClick={() => copy(splitMessage(booking, venue.name, stcValid ? stc : ''), 'انسخت. الصقها في قروب الفريق')}>
              انسخ رسالة القطّة للواتساب
            </button>
          </div>
        )}
        {fallback && (
          <label className={x.field}>
            <span>ما قدرنا ننسخ. حدد النص وانسخه</span>
            <textarea className={`${x.input} splitText`} rows={8} readOnly value={fallback} onFocus={(e) => e.target.select()} />
          </label>
        )}
        {!past && (
          <>
            <label className={x.switch}>
              <input
                type="checkbox"
                checked={booking.open}
                disabled={free <= 0}
                onChange={(e) => {
                  onUpdate({ ...booking, open: e.target.checked });
                  say(e.target.checked ? 'انضافت لصفحة المباريات على جهازك' : 'انشالت من صفحة المباريات');
                }}
              />
              <span><b>علّمها ناقصة لاعبين (تظهر على جهازك فقط)</b><small>{free > 0 ? `ناقص ${playersLabel(free)}` : 'العدد مكتمل'}</small></span>
            </label>
            {booking.open && free > 0 && (
              <button type="button" className={x.btn} onClick={() => copy(`ناقصنا ${playersLabel(free)} في ${venue.name}\n${gDate(booking.date, { weekday: 'long', day: 'numeric', month: 'long' })} · ${timeLabel(booking.hour * 60)}\nالقطّة ${money(sh[sh.length - 1] ?? total)} تقريباً. اللي يبي يرد هنا`, 'انسخت الدعوة')}>
                انسخ دعوة للربع
              </button>
            )}
            <button type="button" className={x.danger} onClick={() => (booking.series ? setDialog(true) : onRemove(false))}>ألغِ الحجز</button>
          </>
        )}
      </div>
      {dialog && (
        <Sheet title="ألغِ الحجز الثابت" onClose={() => setDialog(false)}>
          <p className={x.note}>تلغي هذا الأسبوع بس، أو كل المواعيد القادمة؟</p>
          <div className={x.dialogActions}>
            <button type="button" className={x.btn} onClick={() => setDialog(false)}>خلّه</button>
            <button type="button" className={x.danger} onClick={() => onRemove(false)}>ألغِ هذا الأسبوع</button>
            {booking.series && <button type="button" className={x.danger} onClick={() => onRemove(true)}>ألغِ كل القادم</button>}
          </div>
        </Sheet>
      )}
    </>
  );
}

/* ───────── open matches ───────── */
function Matches({ nav, bookings, joined, onJoin }: { nav: Nav; bookings: Booking[]; joined: string[]; onJoin: (id: string) => void }) {
  const [sport, setSport] = useState<'all' | Sport>('all');
  const match = (v?: Venue) => sport === 'all' || v?.sport === sport;
  const list = MATCHES.filter((m) => match(venueOf(m.venueId)) && !isPast(matchDate(m), m.hour));
  const own = bookings.filter((b) => b.open && match(venueFor(b)) && !isPast(b.date, b.hour) && (venueFor(b)?.size ?? 0) > b.players.length);

  return (
    <>
      <Head title="مباريات مفتوحة" />
      <div className={x.pad}>
        <SportFilter value={sport} onChange={setSport} />
        {own.map((b) => {
          const v = venueFor(b)!;
          return (
            <Link key={b.id} to={nav.href('booking', b.id)} go={() => nav.go('booking', b.id)} className={x.ownMatch}>
              <strong>مباراتك في {v.name}</strong>
              <span>{whenLabel(b.date)} {timeLabel(b.hour * 60)} · ناقص {playersLabel(v.size - b.players.length)}</span>
            </Link>
          );
        })}
        {!list.length && !own.length && (
          <Empty
            title="لا توجد مباريات مفتوحة الآن"
            action={
              <button type="button" className={x.btn} onClick={() => setSport('all')}>عرض كل الرياضات</button>
            }
          />
        )}
        <ul className={x.stack}>
          {list.map((m) => {
            const v = venueOf(m.venueId)!;
            const inIt = joined.includes(m.id);
            const count = m.joined.length + (inIt ? 1 : 0);
            const left = v.size - count;
            const fee = shares(priceAt(v, m.hour), v.size)[m.joined.length] ?? priceAt(v, m.hour) / v.size;
            return (
              <li key={m.id} className={x.matchRow}>
                <span className={x.rowWhen}><b>{timeLabel(m.hour * 60)}</b><small>{whenLabel(matchDate(m))}</small></span>
                <span className={x.rowMain}>
                  <strong>{v.name}</strong>
                  <small>{sportName[v.sport]} · المستوى {m.level}</small>
                  {m.note && <small className="matchNote">{m.note}</small>}
                  <small>{left > 0 ? `ناقص ${left}` : 'اكتمل العدد'} · <b>{money(fee)}</b> للاعب</small>
                  <span className={x.srOnly}>العدد {count} من {v.size}</span>
                </span>
                <button type="button" className={inIt ? x.btn : x.primary} aria-pressed={inIt} disabled={!inIt && left <= 0} onClick={() => onJoin(m.id)}>{inIt ? 'انسحب' : 'انضم'}</button>
              </li>
            );
          })}
        </ul>
      </div>
    </>
  );
}

/* ───────── team ───────── */
function TeamPage({ team, bookings, onAdd, onRemove, onPaste, onEditMe }: { team: Member[]; bookings: Booking[]; onAdd: () => void; onRemove: (m: Member) => void; onPaste: () => void; onEditMe: () => void }) {
  const [confirm, setConfirm] = useState<Member | null>(null);
  const seeded = team.some((m) => SEED_TEAM.some((o) => o.id !== ME && o.id === m.id));
  const [q, setQ] = useState('');
  const list = team.filter((m) => m.name.includes(q.trim()));

  return (
    <>
      <Head title={seeded ? 'فريق الصقور' : 'فريقي'} sub={playersLabel(team.length)} />
      <div className={x.pad}>
        <label className={x.search}>
          <Icon name="search" />
          <input className={x.searchInput} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث باسم اللاعب" aria-label="ابحث في الفريق" />
        </label>
        <button type="button" className={x.primary} onClick={onAdd}>
          <Icon name="plus" /> أضف لاعب
        </button>
        <button type="button" className={`${x.btn} pasteNames`} onClick={onPaste}>الصق الأسماء</button>
        {team.length === 1 && <p className={x.note}>الفريق فيه أنت بس</p>}
        {!list.length ? (
          <Empty
            title="لا يوجد لاعب بهذا الاسم"
            action={
              <button type="button" className={x.btn} onClick={() => setQ('')}>مسح البحث</button>
            }
          />
        ) : (
          <div className={x.squad}>
            <div className={x.squadHead} aria-hidden="true"><span>#</span><span>اللاعب</span><span>الجوال</span><span>عليه</span><span /></div>
            <ul>
              {list.map((m) => {
                const due = dueOf(bookings, m.id);
                return (
                  <li key={m.id}>
                    <span className={x.num}>{team.indexOf(m) + 1}</span>
                    <span className={x.who}><strong>{m.name}</strong><small>{m.role}</small></span>
                    <bdi className={x.mono} dir="ltr">{m.phone}</bdi>
                    <span className={due > 0 ? x.due : ''}>{due > 0 && <><span className={x.srOnly}>عليه </span>{money(due)}</>}</span>
                    {m.id !== ME ? (
                      <button type="button" className={x.iconBtn} aria-label={`حذف ${m.name} من الفريق`} onClick={() => (due > 0 ? setConfirm(m) : onRemove(m))}><Icon name="trash" size={16} /></button>
                    ) : (
                      <button type="button" className={`${x.iconBtn} editMe`} onClick={onEditMe}>عدّل</button>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
      {confirm && (
        <Sheet title={`تحذف ${confirm.name}؟`} onClose={() => setConfirm(null)}>
          <p className={x.note}>عليه {money(dueOf(bookings, confirm.id))}. يبقى اسمه في حجوزاته.</p>
          <div className={x.dialogActions}>
            <button type="button" className={x.btn} onClick={() => setConfirm(null)}>خلّه</button>
            <button type="button" className={x.danger} onClick={() => { onRemove(confirm); setConfirm(null); }}>احذف</button>
          </div>
        </Sheet>
      )}
    </>
  );
}

function PasteSheet({ team, onClose, onSave }: { team: Member[]; onClose: () => void; onSave: (list: Member[]) => void }) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const added: Member[] = [];
    for (const line of text.split('\n')) {
      const phone = line.match(/05\d{8}/)?.[0] ?? '';
      const name = line.replace(phone, '').replace(/[,،:\-]+/g, ' ').trim().replace(/\s+/g, ' ');
      if (name.length < 2) continue;
      if ([...team, ...added].some((m) => m.name === name || (phone && m.phone === phone))) continue;
      added.push({ id: uid(), name, phone, role: '' });
    }
    if (!added.length) return setError('ما لقينا أسماء جديدة.');
    onSave(added);
  };
  return (
    <Sheet title="الصق الأسماء" onClose={onClose}>
      <form className={x.form} onSubmit={submit} noValidate>
        <label className={x.field}>
          <span>اسم في كل سطر، والجوال اختياري</span>
          <textarea className={`${x.input} pasteBox`} rows={8} value={text} placeholder={'خالد 05xxxxxxxx\nأبو فهد'} onChange={(e) => { setText(e.target.value); setError(''); }} />
          {error && <em className={x.error}>{error}</em>}
        </label>
        <button type="submit" className={x.primary}>أضف</button>
      </form>
    </Sheet>
  );
}

function ExternalSheet({ team, onClose, onSave }: { team: Member[]; onClose: () => void; onSave: (b: Booking) => void }) {
  const [name, setName] = useState('');
  const [day, setDay] = useState(todayIso);
  const [hour, setHour] = useState(21);
  const [total, setTotal] = useState('');
  const [size, setSize] = useState(10);
  const [ids, setIds] = useState<string[]>(() => team.slice(0, 10).map((m) => m.id));
  const [error, setError] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const amount = round2(Number(total));
    if (name.trim().length < 2) return setError('اكتب اسم الملعب.');
    if (!day) return setError('اختر التاريخ.');
    if (!(amount > 0)) return setError('اكتب المبلغ الإجمالي.');
    if (ids.length < 2) return setError(team.length < 2 ? 'أضف أسماء الربع من صفحة الفريق أولاً.' : 'اختر لاعبين على الأقل.');
    if (ids.length > size) return setError(`الملعب يكفي ${playersLabel(size)} بس.`);
    onSave({
      id: bookingId(day, 1000 + Math.floor(Math.random() * 9000)),
      venueId: `custom-${uid()}`,
      date: day,
      hour,
      series: '',
      open: false,
      players: team.filter((m) => ids.includes(m.id)).map((m) => asPlayer(m, m.id === ME)),
      custom: { name: name.trim(), total: amount, size, sport: size === 4 ? 'padel' : 'football' },
    });
  };
  return (
    <Sheet title="حجز من برا التطبيق" onClose={onClose}>
      <form className={x.form} onSubmit={submit} onChange={() => setError('')} noValidate>
        <label className={x.field}><span>اسم الملعب</span><input className={x.input} value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className={x.field}><span>التاريخ</span><input className={x.input} type="date" value={day} onChange={(e) => setDay(e.target.value)} /></label>
        <label className={x.field}>
          <span>الساعة</span>
          <select className={x.input} value={hour} onChange={(e) => setHour(Number(e.target.value))}>
            {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{timeLabel(h * 60)}</option>)}
          </select>
        </label>
        <label className={x.field}><span>الإجمالي (ر.س)</span><input className={x.input} inputMode="decimal" dir="ltr" value={total} onChange={(e) => setTotal(e.target.value.replace(/[^\d.]/g, ''))} /></label>
        <label className={x.field}>
          <span>نوع الملعب</span>
          <select className={x.input} value={size} onChange={(e) => { const n = Number(e.target.value); setSize(n); setIds(team.slice(0, n).map((m) => m.id)); }}>
            <option value={10}>خماسي</option>
            <option value={14}>سباعي</option>
            <option value={4}>بادل</option>
          </select>
        </label>
        <fieldset className={x.picks}>
          <legend>اللاعبين (<span className={x.num}>{ids.length}</span>)</legend>
          {team.map((m) => (
            <label key={m.id} className={x.pick}>
              <input type="checkbox" checked={ids.includes(m.id)} disabled={m.id === ME} onChange={() => setIds(ids.includes(m.id) ? ids.filter((i) => i !== m.id) : [...ids, m.id])} />
              <span>{m.name}</span>
            </label>
          ))}
        </fieldset>
        {error && <p className={x.error} role="alert">{error}</p>}
        <button type="submit" className={x.primary}>أضف الحجز</button>
      </form>
    </Sheet>
  );
}

function MemberSheet({ team, member, onClose, onSave }: { team: Member[]; member?: Member; onClose: () => void; onSave: (m: Member) => void }) {
  const [name, setName] = useState(member?.name ?? '');
  const [phone, setPhone] = useState(member?.phone ?? '');
  const [role, setRole] = useState(member?.role || ROLES[2]);
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const nameError = name.trim().length < 3 ? 'اكتب اسماً من 3 أحرف على الأقل.' : '';
  const phoneError = !/^05\d{8}$/.test(phone) ? 'رقم الجوال 10 أرقام ويبدأ بـ 05.' : team.some((m) => m.phone === phone && m.id !== member?.id) ? 'هذا الرقم مسجل لدى لاعب آخر.' : '';

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (nameError || phoneError) return;
    run(() => onSave({ id: member?.id ?? uid(), name: name.trim(), phone, role }), 500);
  };

  return (
    <Sheet title={member ? 'بياناتك' : 'لاعب جديد'} onClose={onClose}>
      <form className={x.form} onSubmit={submit} noValidate>
        <label className={x.field}>
          <span>الاسم</span>
          <input className={x.input} value={name} onChange={(e) => setName(e.target.value)} aria-invalid={tried && !!nameError} />
          {tried && nameError && <em className={x.error}>{nameError}</em>}
        </label>
        <label className={x.field}>
          <span>رقم الجوال</span>
          <input className={x.input} inputMode="numeric" dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))} aria-invalid={tried && !!phoneError} />
          {tried && phoneError && <em className={x.error}>{phoneError}</em>}
        </label>
        <label className={x.field}>
          <span>المركز</span>
          <select className={x.input} value={role} onChange={(e) => setRole(e.target.value)}>
            {ROLES.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </label>
        <button type="submit" className={x.primary} disabled={pending}>{pending ? 'جارٍ الحفظ' : member ? 'احفظ' : 'أضف للفريق'}</button>
      </form>
    </Sheet>
  );
}

/* ───────── app ───────── */
type Open = { kind: 'book'; hour: number } | { kind: 'member'; member?: Member } | { kind: 'paste' } | { kind: 'external' } | { kind: 'players' } | null;

const TABS: { id: Page; label: string; icon: IconName }[] = [
  { id: 'home', label: 'الملاعب', icon: 'flag' },
  { id: 'matches', label: 'مفتوحة', icon: 'zap' },
  { id: 'booking', label: 'حجوزاتي', icon: 'calendar' },
  { id: 'team', label: 'الفريق', icon: 'users' },
];

export default function Hadaf() {
  const { page, param, go, href } = useRoute('hadaf', PAGES, PAGES[0]);
  const nav: Nav = { go, href };
  const [bookings, setBookings] = usePersisted<Booking[]>('hadaf:bookings:v2', seedBookings);
  const [team, setTeam] = usePersisted<Member[]>('hadaf:team:v2', SEED_TEAM);
  const [joined, setJoined] = usePersisted<string[]>('hadaf:joined', []);
  const [date, setDate] = useState(todayIso);
  const [open, setOpen] = useState<Open>(null);
  const [undo, setUndo] = useState<{ text: string; page: Page; restore: () => void } | null>(null);
  const [toast, say] = useToast();

  // drop the seeded teammates and bookings; the account holder and anything the visitor added stay
  useStartBlank(() => {
    const seededIds = new Set(SEED_TEAM.filter((m) => m.id !== ME).map((m) => m.id));
    const seededNumbers = seedBookings().map((b) => b.id.slice(b.id.lastIndexOf('-')));
    setTeam((list) => list.filter((m) => !seededIds.has(m.id)));
    setBookings((all) => all.filter((b) => !seededNumbers.some((n) => b.id.endsWith(n))).map((b) => ({ ...b, players: b.players.filter((p) => !seededIds.has(p.id)) })));
    setUndo(null);
  });

  const venue = page === 'venue' ? venueOf(param) : undefined;
  const booking = page === 'booking' && param ? bookings.find((b) => b.id === param) ?? bookings.find((b) => b.id.endsWith(param.replace(/^HD/, ''))) : undefined;
  const titles: Record<Page, string> = { home: 'الملاعب', venue: venue?.name ?? 'ملعب', booking: param ? 'تفاصيل الحجز' : 'حجوزاتي', matches: 'مباريات مفتوحة', team: 'الفريق' };
  useTitle(`هدف | ${titles[page]}`);

  const update = (b: Booking) => setBookings((all) => all.map((o) => (o.id === b.id ? b : o)));

  let body;
  if (page === 'venue') {
    body = venue ? (
      <VenuePage key={venue.id} venue={venue} nav={nav} bookings={bookings} date={date < todayIso() ? todayIso() : date} setDate={setDate} onPick={(hour) => setOpen({ kind: 'book', hour })} />
    ) : (
      <Missing nav={nav} what="الملعب" />
    );
  } else if (page === 'booking') {
    if (!param) body = <Bookings nav={nav} bookings={bookings} joined={joined} onExternal={() => setOpen({ kind: 'external' })} />;
    else if (booking)
      body = (
        <BookingPage
          key={booking.id}
          booking={booking}
          nav={nav}
          team={team}
          say={say}
          onUpdate={update}
          onAdd={() => setOpen({ kind: 'players' })}
          onRemove={(series) => {
            const gone = bookings.filter((b) => (series ? b.series === booking.series && !isPast(b.date, b.hour) : b.id === booking.id));
            setBookings((all) => all.filter((b) => !gone.some((g) => g.id === b.id)));
            setUndo({ text: series ? 'انلغت المواعيد القادمة' : 'انلغى الحجز', page: 'booking', restore: () => setBookings((all) => [...all, ...gone]) });
            go('booking');
          }}
        />
      );
    else body = <Missing nav={nav} what="الحجز" />;
  } else if (page === 'matches') {
    body = (
      <Matches
        nav={nav}
        bookings={bookings}
        joined={joined}
        onJoin={(id) => {
          const inIt = joined.includes(id);
          setJoined(inIt ? joined.filter((j) => j !== id) : [...joined, id]);
          say(inIt ? 'انسحبت من المباراة' : 'انضميت · المباراة في حجوزاتك');
        }}
      />
    );
  } else if (page === 'team') {
    body = (
      <TeamPage
        team={team}
        bookings={bookings}
        onAdd={() => setOpen({ kind: 'member' })}
        onEditMe={() => setOpen({ kind: 'member', member: team.find((m) => m.id === ME) })}
        onPaste={() => setOpen({ kind: 'paste' })}
        onRemove={(member) => {
          const index = team.indexOf(member);
          setUndo({ text: `انحذف ${member.name}`, page: 'team', restore: () => setTeam((t) => [...t.slice(0, index), member, ...t.slice(index)]) });
          setTeam(team.filter((m) => m.id !== member.id));
        }}
      />
    );
  } else {
    body = <Home nav={nav} bookings={bookings} />;
  }

  const spare = booking ? team.filter((m) => !booking.players.some((p) => p.id === m.id)) : [];

  const overlay = (
    <>
      {open?.kind === 'book' && venue && (
        <BookSheet
          venue={venue}
          date={date < todayIso() ? todayIso() : date}
          hour={open.hour}
          team={team}
          bookings={bookings}
          onClose={() => setOpen(null)}
          onConfirm={(list) => {
            setBookings((all) => [...all, ...list]);
            setOpen(null);
            say(list.length > 1 ? `انحجز ${arCount(list.length, 'موعد', 'موعدين', 'مواعيد', 'موعداً')} · رقم ${list[0].id}` : `انحجز. رقم ${list[0].id}`);
            go('booking', list[0].id);
          }}
        />
      )}
      {open?.kind === 'member' && (
        <MemberSheet
          team={team}
          member={open.member}
          onClose={() => setOpen(null)}
          onSave={(m) => {
            if (open.member) {
              setTeam((t) => t.map((o) => (o.id === m.id ? m : o)));
              setBookings((all) => all.map((b) => ({ ...b, players: b.players.map((p) => (p.id === m.id ? { ...p, name: m.name } : p)) })));
            } else setTeam((t) => [...t, m]);
            setOpen(null);
            say(open.member ? 'انحفظت بياناتك' : `انضم ${m.name} للفريق`);
          }}
        />
      )}
      {open?.kind === 'paste' && (
        <PasteSheet
          team={team}
          onClose={() => setOpen(null)}
          onSave={(list) => {
            setTeam((t) => [...t, ...list]);
            setOpen(null);
            say(`انضاف ${playersLabel(list.length)}`);
          }}
        />
      )}
      {open?.kind === 'external' && (
        <ExternalSheet
          team={team}
          onClose={() => setOpen(null)}
          onSave={(b) => {
            setBookings((all) => [...all, b]);
            setOpen(null);
            go('booking', b.id);
          }}
        />
      )}
      {open?.kind === 'players' && booking && (
        <Sheet title={booking.series ? 'أضف لاعب لهذا الأسبوع' : 'أضف لاعب'} onClose={() => setOpen(null)}>
          <div className={x.form}>
            {spare.map((m) => (
              <button
                key={m.id}
                type="button"
                className={x.btn}
                onClick={() => {
                  const list = [...booking.players, asPlayer(m)];
                  update({ ...booking, players: list, open: booking.open && list.length < (venueFor(booking)?.size ?? 0) });
                  setOpen(null);
                  say(`انضاف ${m.name}${booking.series ? ' لهذا الأسبوع' : ''} · انقسم المبلغ من جديد`);
                }}
              >
                {m.name}
              </button>
            ))}
            {!spare.length && <p className={x.note}>كل أعضاء الفريق في المباراة.</p>}
          </div>
        </Sheet>
      )}
      {undo && page === undo.page && (
        <div className={x.undo} role="status">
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
          <button type="button" aria-label="إخفاء" onClick={() => setUndo(null)}><Icon name="x" size={16} /></button>
        </div>
      )}
      <div className={x.toasts}><Toast toast={toast} /></div>
    </>
  );

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      overlay={overlay}
      tabs={
        <nav className={x.tabs} aria-label="أقسام التطبيق">
          {TABS.map((tab) => (
            <Link key={tab.id} to={href(tab.id)} go={() => go(tab.id)} current={(page === 'venue' ? 'home' : page) === tab.id} className={x.tab}>
              <Icon name={tab.icon} size={20} />
              <span>{tab.label}{tab.id === 'matches' && joined.length > 0 && <b className={x.num}> ({joined.length})</b>}</span>
            </Link>
          ))}
        </nav>
      }
    >
      {body}
    </PhoneStage>
  );
}
