import '@fontsource/rubik/400.css';
import '@fontsource/rubik/500.css';
import '@fontsource/rubik/700.css';
import '@fontsource/lalezar/400.css';
import { useState, type FormEvent } from 'react';
import x from './hadaf.module.css';
import { Empty, PhoneStage, Sheet, TabBar, arCount, gDate, sar, timeLabel, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';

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
  perks: string[];
}

const VENUES: Venue[] = [
  { id: 'nakheel', name: 'ملعب النخيل', district: 'حي الملقا، الرياض', sport: 'football', size: 10, day: 220, night: 320, km: 2.4, rating: 4.8, perks: ['عشب صناعي', 'إضاءة ليلية', 'غرف تبديل'] },
  { id: 'wadi', name: 'أرينا الوادي', district: 'حي الياسمين، الرياض', sport: 'football', size: 14, day: 280, night: 420, km: 5.1, rating: 4.6, perks: ['ملعب سباعي', 'مدرج صغير', 'مواقف'] },
  { id: 'jisr', name: 'ملاعب الجسر', district: 'حي النرجس، الرياض', sport: 'football', size: 10, day: 180, night: 260, km: 7.8, rating: 4.3, perks: ['مياه مبردة', 'إضاءة ليلية'] },
  { id: 'qubba', name: 'بادل القبة', district: 'حي العقيق، الرياض', sport: 'padel', size: 4, day: 140, night: 200, km: 3.2, rating: 4.9, perks: ['ملعب مغطى', 'تكييف', 'تأجير مضارب'] },
  { id: 'ramal', name: 'رمال بادل', district: 'حي الربيع، الرياض', sport: 'padel', size: 4, day: 110, night: 170, km: 6.0, rating: 4.5, perks: ['ملعبان خارجيان', 'استراحة'] },
];

const venueOf = (id: string) => VENUES.find((v) => v.id === id);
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
}
interface Match {
  id: string;
  venueId: string;
  offset: number;
  hour: number;
  level: string;
  host: string;
  joined: string[];
}

const ROLES = ['حارس', 'دفاع', 'وسط', 'هجوم'];

const SEED_TEAM: Member[] = [
  { id: ME, name: 'فهد العتيبي', phone: '0551204418', role: 'وسط' },
  { id: 'm1', name: 'سلطان الدوسري', phone: '0503317762', role: 'حارس' },
  { id: 'm2', name: 'راكان الشهري', phone: '0569081245', role: 'دفاع' },
  { id: 'm3', name: 'مشعل القحطاني', phone: '0537724109', role: 'دفاع' },
  { id: 'm4', name: 'تركي الحربي', phone: '0542236690', role: 'وسط' },
  { id: 'm5', name: 'نواف المطيري', phone: '0508815537', role: 'هجوم' },
  { id: 'm6', name: 'عبدالله الزهراني', phone: '0556602371', role: 'هجوم' },
  { id: 'm7', name: 'ياسر الغامدي', phone: '0531198846', role: 'وسط' },
  { id: 'm8', name: 'بدر السبيعي', phone: '0594430028', role: 'دفاع' },
];

const MATCHES: Match[] = [
  { id: 'g1', venueId: 'nakheel', offset: 0, hour: 22, level: 'متوسط', host: 'ماجد', joined: ['ماجد', 'سعد', 'خالد', 'أنس', 'حسام', 'وليد', 'يزن'] },
  { id: 'g2', venueId: 'qubba', offset: 1, hour: 19, level: 'مبتدئ', host: 'ريان', joined: ['ريان', 'عمر'] },
  { id: 'g3', venueId: 'wadi', offset: 2, hour: 21, level: 'متقدم', host: 'فيصل', joined: ['فيصل', 'طلال', 'مازن', 'صالح', 'إياد', 'رائد', 'هاني', 'زياد', 'أمجد', 'منصور', 'باسل', 'لؤي', 'كريم'] },
  { id: 'g4', venueId: 'ramal', offset: 3, hour: 17, level: 'متوسط', host: 'سيف', joined: ['سيف', 'جاسم', 'نايف'] },
  { id: 'g5', venueId: 'jisr', offset: 4, hour: 20, level: 'متوسط', host: 'عادل', joined: ['عادل', 'مهند', 'شادي', 'حمد'] },
];

const asPlayer = (m: Member, paid = false): Player => ({ id: m.id, name: m.name, paid });

function seedBookings(): Booking[] {
  return [
    {
      id: 'HD-4821',
      venueId: 'nakheel',
      date: addDays(todayIso(), 1),
      hour: 21,
      series: '',
      open: false,
      players: SEED_TEAM.slice(0, 8).map((m, i) => asPlayer(m, i < 5)),
    },
    {
      id: 'HD-4377',
      venueId: 'qubba',
      date: addDays(todayIso(), -3),
      hour: 20,
      series: '',
      open: false,
      players: SEED_TEAM.slice(0, 4).map((m) => asPlayer(m, true)),
    },
  ];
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
  const v = venueOf(b.venueId);
  return v ? priceAt(v, b.hour) : 0;
};
const paidOf = (b: Booking) => {
  const sh = shares(totalOf(b), b.players.length);
  return b.players.reduce((a, p, i) => a + (p.paid ? sh[i] : 0), 0);
};
const whenLabel = (date: string) => (date === todayIso() ? 'اليوم' : date === addDays(todayIso(), 1) ? 'غداً' : gDate(date, { weekday: 'long', day: 'numeric', month: 'short' }));

/* ───────── pitch graphics ───────── */
function Lines({ sport }: { sport: Sport }) {
  return (
    <svg className={x.lines} viewBox="0 0 300 180" preserveAspectRatio="none" aria-hidden="true">
      {sport === 'football' ? (
        <>
          <path d="M8 8h284v164H8zM150 8v164M8 45h42v90H8M292 45h-42v90h42M8 70h16v40H8M292 70h-16v40h16" />
          <circle cx="150" cy="90" r="30" />
          <path d="M8 18a10 10 0 0 0 10-10M282 8a10 10 0 0 0 10 10M292 162a10 10 0 0 0-10 10M18 172a10 10 0 0 0-10-10" />
        </>
      ) : (
        <>
          <path d="M8 8h284v164H8zM70 8v164M230 8v164M70 90h160" />
          <path className={x.net} d="M150 4v172" />
        </>
      )}
    </svg>
  );
}

const SPOTS: Record<number, [number, number][]> = {
  4: [[30, 80], [70, 80], [30, 20], [70, 20]],
  10: [[50, 91], [22, 76], [78, 76], [34, 61], [66, 61], [50, 9], [22, 24], [78, 24], [34, 39], [66, 39]],
  14: [[50, 92], [20, 80], [50, 77], [80, 80], [30, 63], [70, 63], [50, 57], [50, 8], [20, 20], [50, 23], [80, 20], [30, 37], [70, 37], [50, 43]],
};

/** vertical pitch with one marker per player: paid is filled, unpaid is outlined with a clock */
function Lineup({ venue, players, onToggle }: { venue: Venue; players: Player[]; onToggle: (id: string) => void }) {
  const spots = SPOTS[venue.size] ?? SPOTS[10];
  return (
    <div className={x.lineup}>
      <svg viewBox="0 0 300 400" preserveAspectRatio="none" aria-hidden="true">
        <path d="M10 10h280v380H10zM10 200h280" />
        {venue.sport === 'football' ? (
          <>
            <circle cx="150" cy="200" r="44" />
            <path d="M75 10v60h150V10M75 390v-60h150v60" />
          </>
        ) : (
          <path d="M10 95h280M10 305h280M150 95v210" />
        )}
      </svg>
      {spots.map(([left, top], i) => {
        const p = players[i];
        const style = { insetInlineStart: `${left}%`, insetBlockStart: `${top}%` };
        return p ? (
          <button key={p.id} type="button" className={`${x.dot} ${p.paid ? x.dotPaid : ''}`} style={style} aria-pressed={p.paid} aria-label={`${p.name}: ${p.paid ? 'دفع' : 'لم يدفع'}`} onClick={() => onToggle(p.id)}>
            <i><Icon name={p.paid ? 'check' : 'clock'} size={16} /></i>
            <span dir="rtl">{p.name.split(' ')[0]}</span>
          </button>
        ) : (
          <span key={`empty-${i}`} className={x.dotEmpty} style={style} aria-hidden="true" />
        );
      })}
    </div>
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

function Missing({ nav, what }: { nav: Nav; what: string }) {
  return (
    <>
      <Head title="غير موجود" />
      <Empty
        icon="flag"
        title={`لم نعثر على ${what}`}
        hint="ربما أُلغي أو أن الرابط غير صحيح."
        action={
          <Link to={nav.href('home')} go={() => nav.go('home')} className={s.btnPrimary}>العودة إلى الملاعب</Link>
        }
      />
    </>
  );
}

/* ───────── home ───────── */
function Home({ nav, bookings }: { nav: Nav; bookings: Booking[] }) {
  const [sport, setSport] = useState<'all' | Sport>('all');
  const [q, setQ] = useState('');
  const next = bookings
    .filter((b) => !isPast(b.date, b.hour))
    .sort((a, b) => a.date.localeCompare(b.date) || a.hour - b.hour)[0];
  const nextVenue = next && venueOf(next.venueId);
  const list = VENUES.filter((v) => (sport === 'all' || v.sport === sport) && `${v.name} ${v.district}`.includes(q.trim()));
  const freeToday = (v: Venue) => HOURS.filter((h) => slotState(bookings, v.id, todayIso(), h) === 'free').length;

  return (
    <>
      <Head title="هدف" sub="احجز ملعبك وقسّم القطّة على الربع" />
      {next && nextVenue ? (
        <Link to={nav.href('booking', next.id)} go={() => nav.go('booking', next.id)} className={x.hero}>
          <Lines sport={nextVenue.sport} />
          <span className={x.heroBody}>
            <span>مباراتك القادمة</span>
            <strong>{whenLabel(next.date)} {timeLabel(next.hour * 60)}</strong>
            <span>{nextVenue.name}، دفع <b className={s.num}>{next.players.filter((p) => p.paid).length}</b> من <b className={s.num}>{next.players.length}</b></span>
          </span>
        </Link>
      ) : (
        <div className={x.hero}><Lines sport="football" /><span className={x.heroBody}><strong>الملعب فاضي</strong><span>اختر ملعباً من القائمة واحجز أول ساعة</span></span></div>
      )}

      <div className={x.pad}>
        <label className={x.search}>
          <Icon name="search" />
          <input className={x.searchInput} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="اسم الملعب أو الحي" aria-label="ابحث عن ملعب" />
        </label>
        <div className={x.chips} role="group" aria-label="نوع الرياضة">
          {(['all', 'football', 'padel'] as const).map((k) => (
            <button key={k} type="button" className={x.chip} aria-pressed={sport === k} onClick={() => setSport(k)}>{k === 'all' ? 'الكل' : sportName[k]}</button>
          ))}
        </div>

        {list.length === 0 ? (
          <Empty
            icon="search"
            title="لا يوجد ملعب بهذا الاسم"
            action={
              <button type="button" className={s.btn} onClick={() => { setQ(''); setSport('all'); }}>مسح البحث</button>
            }
          />
        ) : (
          <ul className={x.venues}>
            {list.map((v) => (
              <li key={v.id}>
                <Link to={nav.href('venue', v.id)} go={() => nav.go('venue', v.id)} className={x.venue}>
                  <span className={`${x.turf} ${v.sport === 'padel' ? x.turfPadel : ''}`}><Lines sport={v.sport} /></span>
                  <span className={x.venueInfo}>
                    <strong>{v.name}</strong>
                    <small>{v.district}</small>
                    <small><span className={s.num}>{v.km}</span> كم، تقييم <span className={s.num}>{v.rating}</span></small>
                    <span className={x.freeLabel}>{freeToday(v) ? `${arCount(freeToday(v), 'ساعة', 'ساعتان', 'ساعات', 'ساعة')} متاحة اليوم` : 'اكتمل حجز اليوم'}</span>
                  </span>
                  <span className={x.price}><b className={s.num}>{v.day}</b><small>ر.س / ساعة</small></span>
                </Link>
              </li>
            ))}
          </ul>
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
      <div className={`${x.banner} ${venue.sport === 'padel' ? x.turfPadel : ''}`}><Lines sport={venue.sport} /></div>
      <ul className={x.perks}>
        <li>{sportName[venue.sport]}</li>
        <li>
          <span className={s.num}>{venue.size}</span> لاعبين
        </li>
        {venue.perks.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
      <div className={x.days} role="group" aria-label="اليوم">
        {days.map((d) => (
          <button key={d} type="button" className={x.day} aria-pressed={d === date} onClick={() => { setDate(d); setPicked(null); }}>
            <small>{gDate(d, { weekday: 'short' })}</small>
            <b className={s.num}>{Number(d.slice(8))}</b>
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
            <div className={x.grid}>
              {states
                .filter((o) => (period === 'صباحاً' ? o.h < 16 : o.h >= 16))
                .map(({ h, st }) => (
                  <button key={h} type="button" className={`${x.slot} ${x[st] ?? ''}`} disabled={st !== 'free'} aria-pressed={picked === h && st === 'free'} onClick={() => setPicked(h)}>
                    <b>{timeLabel(h * 60)}</b>
                    <small>{picked === h && st === 'free' ? 'اخترتها' : label[st]}</small>
                  </button>
                ))}
            </div>
          </section>
        ))}
        {states.every((o) => o.st !== 'free') && <p className={x.note}>لا توجد ساعات متاحة في هذا اليوم. جرّب يوماً آخر من الشريط أعلاه.</p>}
      </div>
      <div className={x.cta}>
        <button type="button" className={s.btnPrimary} disabled={!valid} onClick={() => valid && onPick(picked)}>{valid ? `متابعة الحجز، ${money(priceAt(venue, picked))}` : 'اختر ساعة متاحة'}</button>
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
    else if (ids.length >= venue.size) setError(`الملعب يتسع لعدد ${venue.size} لاعبين فقط.`);
    else setIds([...ids, id]);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (ids.length < 2) return setError('اختر لاعبين على الأقل لتقسيم المبلغ.');
    if (!open.length) return setError('لم تعد هذه الساعة متاحة.');
    run(() => {
      const series = weekly ? uid() : '';
      const players = team.filter((m) => ids.includes(m.id)).map((m) => asPlayer(m, m.id === ME));
      let base = 1000 + Math.floor(Math.random() * 8000);
      while (open.some((_, i) => bookings.some((b) => b.id === `HD-${base + i}`))) base += WEEKS;
      onConfirm(open.map((d, i) => ({ id: `HD-${base + i}`, venueId: venue.id, date: d, hour, series, open: false, players })));
    });
  };

  return (
    <Sheet title="تأكيد الحجز" onClose={onClose}>
      <form onSubmit={submit} className={x.form} noValidate>
        <p className={x.summary}><strong>{venue.name}</strong><span>{gDate(date, { weekday: 'long', day: 'numeric', month: 'long' })}، {timeLabel(hour * 60)}</span></p>
        <label className={x.switch}>
          <input type="checkbox" checked={weekly} onChange={(e) => setWeekly(e.target.checked)} />
          <span>
            <b>حجز أسبوعي ثابت</b>
            <small>
              نفس اليوم والساعة لمدة <span className={s.num}>{WEEKS}</span> أسابيع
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
            من سيلعب؟ (<span className={s.num}>{ids.length}</span> من <span className={s.num}>{venue.size}</span>)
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
              الإجمالي (<span className={s.num}>{open.length}</span> حجز)
            </dt>
            <dd>{money(price * open.length)}</dd>
          </div>
        </dl>
        <p className={x.note}>السعر شامل ضريبة القيمة المضافة 15%. الدفع تجريبي ولا يُخصم أي مبلغ.</p>
        <button type="submit" className={s.btnPrimary} disabled={pending || !open.length}>{pending ? 'جارٍ الحجز' : 'أكد الحجز'}</button>
      </form>
    </Sheet>
  );
}

/* ───────── bookings ───────── */
function BookingRow({ b, nav }: { b: Booking; nav: Nav }) {
  const v = venueOf(b.venueId);
  const paid = b.players.filter((p) => p.paid).length;
  return (
    <li>
      <Link to={nav.href('booking', b.id)} go={() => nav.go('booking', b.id)} className={x.ticket}>
        <span className={x.stub}><b>{timeLabel(b.hour * 60)}</b><small>{whenLabel(b.date)}</small></span>
        <span className={x.ticketInfo}>
          <strong>{v?.name}</strong>
          <small>
            دفع <span className={s.num}>{paid}</span> من <span className={s.num}>{b.players.length}</span>
            {b.series ? '، أسبوعي' : ''}
          </small>
          <span className={x.meter} aria-hidden="true">
            {b.players.map((p) => (
              <i key={p.id} className={p.paid ? x.on : ''} />
            ))}
          </span>
        </span>
        <Icon name="chevL" />
      </Link>
    </li>
  );
}

function Bookings({ nav, bookings, joined }: { nav: Nav; bookings: Booking[]; joined: string[] }) {
  const [view, setView] = useState<'next' | 'past'>('next');
  const list = bookings
    .filter((b) => isPast(b.date, b.hour) === (view === 'past'))
    .sort((a, b) => (a.date.localeCompare(b.date) || a.hour - b.hour) * (view === 'past' ? -1 : 1));
  const mine = view === 'next' ? MATCHES.filter((m) => joined.includes(m.id)) : [];

  return (
    <>
      <Head title="حجوزاتي" />
      <div className={x.pad}>
        <div className={x.chips} role="group" aria-label="الفترة">
          <button type="button" className={x.chip} aria-pressed={view === 'next'} onClick={() => setView('next')}>القادمة</button>
          <button type="button" className={x.chip} aria-pressed={view === 'past'} onClick={() => setView('past')}>السابقة</button>
        </div>
        {list.length ? (
          <ul className={x.stack}>
            {list.map((b) => (
              <BookingRow key={b.id} b={b} nav={nav} />
            ))}
          </ul>
        ) : (
          <Empty
            icon="calendar"
            title={view === 'next' ? 'لا توجد حجوزات قادمة' : 'لا يوجد سجل بعد'}
            action={
              <Link to={nav.href('home')} go={() => nav.go('home')} className={s.btnPrimary}>تصفح الملاعب</Link>
            }
          />
        )}
        {mine.length > 0 && (
          <>
            <h2 className={x.h2}>مباريات انضممت إليها</h2>
            <ul className={x.stack}>
              {mine.map((m) => (
                <li key={m.id}>
                  <Link to={nav.href('matches')} go={() => nav.go('matches')} className={x.ticket}>
                    <span className={x.stub}><b>{timeLabel(m.hour * 60)}</b><small>{whenLabel(matchDate(m))}</small></span>
                    <span className={x.ticketInfo}><strong>{venueOf(m.venueId)?.name}</strong><small>مع {m.host} ورفاقه</small></span>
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
  const [dialog, setDialog] = useState(false);
  const [reminding, remind] = usePending();
  const venue = venueOf(booking.venueId);
  if (!venue) return <Missing nav={nav} what="الملعب" />;
  const total = totalOf(booking);
  const sh = shares(total, booking.players.length);
  const paid = paidOf(booking);
  const unpaid = booking.players.filter((p) => !p.paid);
  const past = isPast(booking.date, booking.hour);
  const toggle = (id: string) => onUpdate({ ...booking, players: booking.players.map((p) => (p.id === id && id !== ME ? { ...p, paid: !p.paid } : p)) });
  const free = venue.size - booking.players.length;
  const canAdd = !past && free > 0 && team.some((m) => !booking.players.some((p) => p.id === m.id));

  return (
    <>
      <Head title={venue.name} sub={`${whenLabel(booking.date)} ${timeLabel(booking.hour * 60)}، رقم الحجز ${booking.id}`} back={{ nav, to: 'booking' }} />
      <div className={x.scoreboard}>
        <div><small>المدفوع</small><b>{money(Math.round(paid * 100) / 100)}</b></div>
        <div><small>الإجمالي</small><b>{money(total)}</b></div>
        <span className={x.progress} role="progressbar" aria-label="نسبة التحصيل" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((paid / total) * 100)}>
          <i style={{ transform: `scaleX(${paid / total})` }} />
        </span>
      </div>
      <Lineup venue={venue} players={booking.players} onToggle={toggle} />
      <div className={x.pad}>
        <h2 className={x.h2}>
          القطّة
          <small>{unpaid.length ? arCount(unpaid.length, 'لاعب واحد لم يدفع', 'لاعبان لم يدفعا', 'لاعبين لم يدفعوا', 'لاعباً لم يدفعوا') :'اكتمل الدفع'}</small>
        </h2>
        <ul className={x.roster}>
          {booking.players.map((p, i) => (
            <li key={p.id}>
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
                    <button type="button" className={x.iconBtn} aria-label={`إزالة ${p.name} من المباراة`} onClick={() => { onUpdate({ ...booking, players: booking.players.filter((q) => q.id !== p.id) }); say(`أزيل ${p.name} وأعيد تقسيم المبلغ`); }}>
                      <Icon name="x" size={16} />
                    </button>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
        {canAdd && (
          <button type="button" className={s.btn} onClick={onAdd}>
            <Icon name="plus" /> أضف لاعباً من الفريق
          </button>
        )}
        {unpaid.length > 0 && (
          <button type="button" className={s.btnPrimary} disabled={reminding} onClick={() => remind(() => say(`جُهّز تذكير تجريبي لعدد ${unpaid.length}`))}>
            <Icon name="bell" /> {reminding ? 'جارٍ التجهيز' : 'ذكّر من لم يدفع'}
          </button>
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
                  say(e.target.checked ? 'ظهرت المقاعد في المباريات المفتوحة' : 'أُغلقت المقاعد');
                }}
              />
              <span><b>اعرض المقاعد الشاغرة للانضمام</b><small>{free > 0 ? `${arCount(free, 'مقعد واحد', 'مقعدان', 'مقاعد', 'مقعداً')} متاح` : 'الملعب مكتمل'}</small></span>
            </label>
            <button type="button" className={s.btnDanger} onClick={() => setDialog(true)}>إلغاء الحجز</button>
          </>
        )}
      </div>
      {dialog && (
        <Dialog title="إلغاء الحجز؟" onClose={() => setDialog(false)}>
          <p className={x.note}>ستصبح الساعة متاحة لغيرك ولا يمكن التراجع.</p>
          <div className={x.dialogActions}>
            <button type="button" className={s.btn} onClick={() => setDialog(false)}>احتفظ بالحجز</button>
            <button type="button" className={s.btnDanger} onClick={() => onRemove(false)}>ألغ هذا الموعد</button>
            {booking.series && <button type="button" className={s.btnDanger} onClick={() => onRemove(true)}>ألغ السلسلة القادمة</button>}
          </div>
        </Dialog>
      )}
    </>
  );
}

/* ───────── open matches ───────── */
function Matches({ nav, bookings, joined, onJoin }: { nav: Nav; bookings: Booking[]; joined: string[]; onJoin: (id: string) => void }) {
  const [sport, setSport] = useState<'all' | Sport>('all');
  const match = (id: string) => sport === 'all' || venueOf(id)?.sport === sport;
  const list = MATCHES.filter((m) => match(m.venueId) && !isPast(matchDate(m), m.hour));
  const own = bookings.filter((b) => b.open && match(b.venueId) && !isPast(b.date, b.hour) && (venueOf(b.venueId)?.size ?? 0) > b.players.length);

  return (
    <>
      <Head title="مباريات مفتوحة" sub="مباريات ينقصها لاعبون، خذ مكانك" />
      <div className={x.pad}>
        <div className={x.chips} role="group" aria-label="نوع الرياضة">
          {(['all', 'football', 'padel'] as const).map((k) => (
            <button key={k} type="button" className={x.chip} aria-pressed={sport === k} onClick={() => setSport(k)}>{k === 'all' ? 'الكل' : sportName[k]}</button>
          ))}
        </div>
        {own.map((b) => {
          const v = venueOf(b.venueId)!;
          return (
            <Link key={b.id} to={nav.href('booking', b.id)} go={() => nav.go('booking', b.id)} className={`${x.game} ${x.gameOwn}`}>
              <strong>مباراتك في {v.name}</strong>
              <span>{whenLabel(b.date)} {timeLabel(b.hour * 60)}، المقاعد الشاغرة: <span className={s.num}>{v.size - b.players.length}</span></span>
            </Link>
          );
        })}
        {!list.length && !own.length && (
          <Empty
            icon="users"
            title="لا توجد مباريات مفتوحة الآن"
            action={
              <button type="button" className={s.btn} onClick={() => setSport('all')}>عرض كل الرياضات</button>
            }
          />
        )}
        <ul className={x.stack}>
          {list.map((m) => {
            const v = venueOf(m.venueId)!;
            const inIt = joined.includes(m.id);
            const count = m.joined.length + (inIt ? 1 : 0);
            const left = v.size - count;
            const fee = Math.ceil(priceAt(v, m.hour) / v.size);
            return (
              <li key={m.id} className={x.game}>
                <div className={x.gameTop}>
                  <span><strong>{v.name}</strong><small>{whenLabel(matchDate(m))} {timeLabel(m.hour * 60)}، {sportName[v.sport]}</small></span>
                  <span className={x.level}>{m.level}</span>
                </div>
                <div className={x.seats} role="img" aria-label={`${count} من ${v.size} لاعبين`}>
                  {Array.from({ length: v.size }, (_, i) => (
                    <i key={i} className={i < m.joined.length ? x.seatTaken : inIt && i === m.joined.length ? x.seatMe : ''} />
                  ))}
                </div>
                <div className={x.gameBottom}>
                  <span>
                    <b>{money(fee)}</b> للاعب
                    <small>{left > 0 ? arCount(left, 'مقعد واحد متبقٍ', 'مقعدان متبقيان', 'مقاعد متبقية', 'مقعداً متبقياً') :'اكتمل العدد'}</small>
                  </span>
                  <button type="button" className={inIt ? s.btn : s.btnPrimary} aria-pressed={inIt} disabled={!inIt && left <= 0} onClick={() => onJoin(m.id)}>{inIt ? 'انسحب' : 'انضم'}</button>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </>
  );
}

/* ───────── team ───────── */
function TeamPage({ team, bookings, onAdd, onRemove }: { team: Member[]; bookings: Booking[]; onAdd: () => void; onRemove: (m: Member) => void }) {
  const [q, setQ] = useState('');
  const list = team.filter((m) => m.name.includes(q.trim()));
  const owes = (id: string) =>
    bookings.reduce((a, b) => {
      const i = b.players.findIndex((p) => p.id === id && !p.paid);
      return i < 0 ? a : a + shares(totalOf(b), b.players.length)[i];
    }, 0);

  return (
    <>
      <Head title="فريق الصقور" sub={arCount(team.length, 'لاعب واحد', 'لاعبان', 'لاعبين', 'لاعباً')} />
      <div className={x.pad}>
        <label className={x.search}>
          <Icon name="search" />
          <input className={x.searchInput} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث باسم اللاعب" aria-label="ابحث في الفريق" />
        </label>
        <button type="button" className={s.btnPrimary} onClick={onAdd}>
          <Icon name="plus" /> أضف لاعباً
        </button>
        {!list.length ? (
          <Empty
            icon="users"
            title="لا يوجد لاعب بهذا الاسم"
            action={
              <button type="button" className={s.btn} onClick={() => setQ('')}>مسح البحث</button>
            }
          />
        ) : (
          <ul className={x.roster}>
            {list.map((m, i) => {
              const due = owes(m.id);
              return (
                <li key={m.id}>
                  <span className={x.shirt} aria-hidden="true">{team.indexOf(m) + 1 || i + 1}</span>
                  <span className={x.who}>
                    <strong>{m.name}</strong>
                    <small>{m.role}، <span className={s.num}>{m.phone}</span></small>
                    {due > 0 && <small className={x.due}>عليه {money(Math.round(due * 100) / 100)}</small>}
                  </span>
                  {m.id !== ME && <button type="button" className={x.iconBtn} aria-label={`حذف ${m.name} من الفريق`} onClick={() => onRemove(m)}><Icon name="trash" size={16} /></button>}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
}

function MemberSheet({ team, onClose, onSave }: { team: Member[]; onClose: () => void; onSave: (m: Member) => void }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState(ROLES[2]);
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const nameError = name.trim().length < 3 ? 'اكتب اسماً من 3 أحرف على الأقل.' : '';
  const phoneError = !/^05\d{8}$/.test(phone) ? 'رقم الجوال 10 أرقام ويبدأ بـ 05.' : team.some((m) => m.phone === phone) ? 'هذا الرقم مسجل لدى لاعب آخر.' : '';

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (nameError || phoneError) return;
    run(() => onSave({ id: uid(), name: name.trim(), phone, role }), 500);
  };

  return (
    <Sheet title="لاعب جديد" onClose={onClose}>
      <form className={x.form} onSubmit={submit} noValidate>
        <label className={s.field}>
          <span>الاسم</span>
          <input className={s.input} value={name} onChange={(e) => setName(e.target.value)} aria-invalid={tried && !!nameError} />
          {tried && nameError && <em className={x.error}>{nameError}</em>}
        </label>
        <label className={s.field}>
          <span>رقم الجوال</span>
          <input className={s.input} inputMode="numeric" dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))} aria-invalid={tried && !!phoneError} />
          {tried && phoneError && <em className={x.error}>{phoneError}</em>}
        </label>
        <label className={s.field}>
          <span>المركز</span>
          <select className={s.input} value={role} onChange={(e) => setRole(e.target.value)}>
            {ROLES.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </label>
        <button type="submit" className={s.btnPrimary} disabled={pending}>{pending ? 'جارٍ الإضافة' : 'أضف إلى الفريق'}</button>
      </form>
    </Sheet>
  );
}

/* ───────── app ───────── */
type Open = { kind: 'book'; hour: number } | { kind: 'member' } | { kind: 'players' } | null;

export default function Hadaf() {
  const { page, param, go, href } = useRoute('hadaf', PAGES, PAGES[0]);
  const nav: Nav = { go, href };
  const [bookings, setBookings] = usePersisted<Booking[]>('hadaf:bookings', seedBookings);
  const [team, setTeam] = usePersisted<Member[]>('hadaf:team', SEED_TEAM);
  const [joined, setJoined] = usePersisted<string[]>('hadaf:joined', []);
  const [date, setDate] = useState(todayIso);
  const [open, setOpen] = useState<Open>(null);
  const [removed, setRemoved] = useState<{ member: Member; index: number } | null>(null);
  const [toast, say] = useToast();

  const venue = page === 'venue' ? venueOf(param) : undefined;
  const booking = page === 'booking' && param ? bookings.find((b) => b.id === param) : undefined;
  const titles: Record<Page, string> = { home: 'الملاعب', venue: venue?.name ?? 'ملعب', booking: param ? 'تفاصيل الحجز' : 'حجوزاتي', matches: 'مباريات مفتوحة', team: 'الفريق' };
  useTitle(`${titles[page]} — هدف`);

  const update = (b: Booking) => setBookings((all) => all.map((o) => (o.id === b.id ? b : o)));

  let body;
  if (page === 'venue') {
    body = venue ? (
      <VenuePage key={venue.id} venue={venue} nav={nav} bookings={bookings} date={date < todayIso() ? todayIso() : date} setDate={setDate} onPick={(hour) => setOpen({ kind: 'book', hour })} />
    ) : (
      <Missing nav={nav} what="الملعب" />
    );
  } else if (page === 'booking') {
    if (!param) body = <Bookings nav={nav} bookings={bookings} joined={joined} />;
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
            setBookings((all) => all.filter((b) => (series ? !(b.series === booking.series && !isPast(b.date, b.hour)) : b.id !== booking.id)));
            say(series ? 'أُلغيت المواعيد القادمة' : 'أُلغي الحجز');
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
          say(inIt ? 'انسحبت من المباراة' : 'انضممت، المباراة في حجوزاتك');
        }}
      />
    );
  } else if (page === 'team') {
    body = (
      <TeamPage
        team={team}
        bookings={bookings}
        onAdd={() => setOpen({ kind: 'member' })}
        onRemove={(member) => {
          setRemoved({ member, index: team.indexOf(member) });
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
            say(list.length > 1 ? `حُجزت ${list.length} مواعيد أسبوعية` : 'تم الحجز، تابع القطّة');
            go('booking', list[0].id);
          }}
        />
      )}
      {open?.kind === 'member' && (
        <MemberSheet
          team={team}
          onClose={() => setOpen(null)}
          onSave={(m) => {
            setTeam((t) => [...t, m]);
            setOpen(null);
            say(`انضم ${m.name} إلى الفريق`);
          }}
        />
      )}
      {open?.kind === 'players' && booking && (
        <Sheet title="أضف لاعباً" onClose={() => setOpen(null)}>
          <div className={x.form}>
            {spare.map((m) => (
              <button
                key={m.id}
                type="button"
                className={s.btn}
                onClick={() => {
                  const players = [...booking.players, asPlayer(m)];
                  update({ ...booking, players, open: booking.open && players.length < (venueOf(booking.venueId)?.size ?? 0) });
                  setOpen(null);
                  say(`أضيف ${m.name} وأعيد تقسيم المبلغ`);
                }}
              >
                {m.name}
              </button>
            ))}
            {!spare.length && <p className={x.note}>كل أعضاء الفريق في المباراة.</p>}
          </div>
        </Sheet>
      )}
      {removed && page === 'team' && (
        <div className={x.undo} role="status">
          <span>حُذف {removed.member.name}</span>
          <button
            type="button"
            onClick={() => {
              setTeam((t) => [...t.slice(0, removed.index), removed.member, ...t.slice(removed.index)]);
              setRemoved(null);
            }}
          >
            تراجع
          </button>
          <button type="button" aria-label="إخفاء" onClick={() => setRemoved(null)}><Icon name="x" size={16} /></button>
        </div>
      )}
      <Toast toast={toast} />
    </>
  );

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      overlay={overlay}
      aside={
        <div className={x.aside}><Lines sport="football" /><p className={x.brand}>هدف</p><p>ملاعب كرة قدم وبادل، ساعة بساعة، والقطّة محسوبة بالهللة.</p></div>
      }
      tabs={
        <TabBar
          current={page === 'venue' ? 'home' : page}
          href={(id) => href(id)}
          go={(id) => go(id)}
          items={[
            { id: 'home', label: 'الملاعب', icon: 'flag' },
            { id: 'matches', label: 'مفتوحة', icon: 'zap', count: joined.length },
            { id: 'booking', label: 'حجوزاتي', icon: 'calendar' },
            { id: 'team', label: 'الفريق', icon: 'users' },
          ]}
        />
      }
    >
      {body}
    </PhoneStage>
  );
}
