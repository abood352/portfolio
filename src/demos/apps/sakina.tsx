import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/noto-naskh-arabic/500.css';
import '@fontsource/noto-naskh-arabic/700.css';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import x from './sakina.module.css';
import { Sheet, TabBar, arCount, gDate, hijri, sar, timeLabel, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Link, Toast } from '../ui';

const PAGES = ['today', 'breathe', 'journal', 'sessions', 'trends'] as const;
type Page = (typeof PAGES)[number];

const VAT = 0.15;

// local calendar date: the UTC date is still "yesterday" between 00:00 and 03:00 in Riyadh
const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const nowMinutes = () => new Date().getHours() * 60 + new Date().getMinutes();

/* ───────── types and fixed data ───────── */
type Mood = 1 | 2 | 3 | 4 | 5;
interface Checkin {
  mood: Mood;
  factors: string[];
  note: string;
  /** recorded by the visitor, not seeded */
  mine?: boolean;
}
type Checkins = Record<string, Checkin>;
interface Entry {
  id: string;
  date: string;
  title: string;
  body: string;
  mood: Mood;
}
type Mode = 'video' | 'voice' | 'clinic';
interface Session {
  id: string;
  therapist: string;
  date: string;
  time: number;
  mode: Mode;
  note: string;
  phone: string;
  cancelled: boolean;
}
interface BreathLog {
  id: string;
  date: string;
  seconds: number;
  technique: string;
}

const MOODS: { id: Mood; label: string }[] = [
  { id: 1, label: 'مثقل' },
  { id: 2, label: 'متعب' },
  { id: 3, label: 'عادي' },
  { id: 4, label: 'هادئ' },
  { id: 5, label: 'مشرق' },
];
const moodOf = (m: Mood) => MOODS[m - 1];

const FACTORS = ['النوم', 'العمل', 'العائلة', 'الأصدقاء', 'الحركة', 'الصحة', 'المال', 'وقت لنفسي'];

interface Technique {
  id: string;
  name: string;
  about: string;
  /** seconds: inhale, hold, exhale, rest */
  pattern: [number, number, number, number];
}
const TECHNIQUES: Technique[] = [
  { id: 'calm', name: 'تهدئة', about: 'زفير أطول من الشهيق', pattern: [4, 2, 6, 0] },
  { id: 'box', name: 'المربع', about: 'أربع مراحل متساوية', pattern: [4, 4, 4, 4] },
  { id: 'even', name: 'متوازن', about: 'شهيق وزفير بلا حبس', pattern: [5, 0, 5, 0] },
];
const PHASES = ['شهيق', 'احبس', 'زفير', 'انتظر'];
const LENGTHS = [1, 3, 5];

interface Therapist {
  id: string;
  name: string;
  role: string;
  city: string;
  focus: string[];
  price: number;
  minutes: number;
  bio: string;
  slots: number[];
  offDay: number;
}
const THERAPISTS: Therapist[] = [
  { id: 'noura', name: 'نورة العتيبي', role: 'أخصائية نفسية', city: 'الرياض', focus: ['القلق', 'ضغط العمل'], price: 287.5, minutes: 50, bio: 'تعمل على أدوات عملية يومية للتعامل مع التوتر، بجلسات منظمة وهدف واضح لكل أسبوع.', slots: [600, 750, 1020, 1140], offDay: 5 },
  { id: 'faisal', name: 'عبدالرحمن بن صالح آل مفرح', role: 'مرشد أسري', city: 'جدة', focus: ['العلاقات', 'الأسرة'], price: 230, minutes: 45, bio: 'يساعد على فهم أنماط الحوار داخل البيت وبناء حدود مريحة للجميع.', slots: [960, 1080, 1200], offDay: 6 },
  { id: 'reem', name: 'د. ريم الحازمي', role: 'أخصائية نفسية', city: 'الدمام', focus: ['النوم', 'القلق'], price: 345, minutes: 60, bio: 'تهتم بعادات النوم والروتين المسائي وأثرهما على المزاج خلال اليوم.', slots: [540, 660, 870, 1050], offDay: 5 },
  { id: 'majed', name: 'ماجد القحطاني', role: 'مرشد مهني ونفسي', city: 'أبها', focus: ['ضغط العمل', 'الثقة بالنفس'], price: 195, minutes: 30, bio: 'جلسات قصيرة التركيز لمن يمر بمنعطف دراسي أو وظيفي.', slots: [480, 1110, 1230], offDay: 0 },
];
const therapistById = (id: string) => THERAPISTS.find((t) => t.id === id);
const TOPICS = ['الكل', ...Array.from(new Set(THERAPISTS.flatMap((t) => t.focus)))];

const MODES: { id: Mode; label: string; icon: IconName }[] = [
  { id: 'video', label: 'مرئية', icon: 'camera' },
  { id: 'voice', label: 'صوتية', icon: 'phone' },
  { id: 'clinic', label: 'في العيادة', icon: 'pin' },
];

/* ───────── seeds ───────── */
function seedCheckins(): Checkins {
  // [days ago, mood, factors, note]; the skipped days were never logged
  const rows: [number, Mood, string[], string?][] = [
    [1, 4, ['الحركة', 'العائلة']],
    [2, 2, ['العمل'], 'دوام إلى 8 مساءً'],
    [3, 3, []],
    [5, 2, ['الصحة'], 'صداع من الظهر، قهوة 4 أكواب'],
    [6, 4, ['الأصدقاء']],
    [7, 5, ['العائلة', 'وقت لنفسي'], 'غداء عند أهلي'],
    [8, 3, []],
    [9, 2, ['النوم'], 'نمت 4 ساعات ونص'],
    [10, 3, ['العمل', 'المال']],
    [13, 4, ['الحركة']],
    [14, 3, ['العمل']],
    [15, 1, ['العمل', 'النوم'], 'تسليم متأخر وما تعشيت'],
    [16, 3, []],
    [17, 4, ['وقت لنفسي']],
    [18, 3, ['المال'], 'فاتورة السيارة'],
    [20, 2, ['العمل']],
    [21, 4, ['العائلة']],
    [22, 3, []],
    [23, 5, ['الأصدقاء', 'الحركة'], 'كشتة مع الشباب'],
    [24, 3, ['النوم']],
  ];
  return Object.fromEntries(rows.map(([ago, mood, factors, note = '']) => [addDays(localToday(), -ago), { mood, factors, note }]));
}
function seedEntries(): Entry[] {
  return [
    { id: 'e1', date: addDays(localToday(), -1), mood: 4, title: 'مشيت مع لمى 35 دقيقة', body: 'طلعنا الممشى 6:20. لمى تكلمت عن نقلها لفرع الخبر وأنا سمعت أكثر مما تكلمت. كنت بقول لها عن موضوع الإجازة بس' },
    { id: 'e2', date: addDays(localToday(), -5), mood: 2, title: 'اجتماع الأحد خلص 6:40 وأخذت التقرير الربعي فوق شغلي', body: 'سلطان سأل مين يقدر يمسكه وسكت الكل، وقلت أنا. تسليمه الخميس وعندي ملف العقود ما خلص. المفروض أقول له بكرة إني' },
    { id: 'e3', date: addDays(localToday(), -9), mood: 3, title: 'صحيت 2:15 و4:50', body: 'المرة الأولى قعدت على الجوال لين 3. الثانية ما رجعت نمت. الليلة الجوال يبقى في الصالة.' },
  ];
}
function seedSessions(): Session[] {
  return [
    { id: 'SK-48213', therapist: 'noura', date: addDays(localToday(), 3), time: 1020, mode: 'video', note: 'متابعة: سجل النوم وجملة الاعتذار عن المهام', phone: '0553184270', cancelled: false },
    { id: 'SK-47106', therapist: 'noura', date: addDays(localToday(), -11), time: 1020, mode: 'video', note: 'أول جلسة، تقييم', phone: '0553184270', cancelled: false },
  ];
}
function seedBreaths(): BreathLog[] {
  return [
    { id: 'b1', date: addDays(localToday(), -1), seconds: 187, technique: 'calm' },
    { id: 'b2', date: addDays(localToday(), -3), seconds: 304, technique: 'box' },
    { id: 'b3', date: addDays(localToday(), -6), seconds: 96, technique: 'even' },
  ];
}

const weekday = (iso: string) => gDate(iso, { weekday: 'short' });
const dayNum = (iso: string) => gDate(iso, { day: 'numeric' });
const minutesText = (sec: number) => arCount(Math.max(1, Math.round(sec / 60)), 'دقيقة واحدة', 'دقيقتان', 'دقائق', 'دقيقة');
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
const longDate = (iso: string) => gDate(iso, { weekday: 'long', day: 'numeric', month: 'long' });
const modeOf = (id: Mode) => MODES.find((o) => o.id === id) ?? MODES[0];

function freeSlots(t: Therapist, day: string, sessions: Session[]) {
  const d = new Date(`${day}T00:00:00`).getDay();
  if (d === t.offDay) return [];
  return t.slots.filter((slot, i) => (i + d) % 4 !== 1 && !sessions.some((v) => !v.cancelled && v.date === day && v.time === slot));
}
const bookingDays = () => Array.from({ length: 7 }, (_, i) => addDays(localToday(), i + 1));

function nearest(t: Therapist, sessions: Session[]) {
  for (const day of bookingDays()) {
    const slot = freeSlots(t, day, sessions)[0];
    if (slot !== undefined) return `أقرب موعد: ${longDate(day)}، ${timeLabel(slot)}`;
  }
  return 'ما فيه مواعيد هذا الأسبوع';
}

function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function downloadIcs(v: Session) {
  const th = therapistById(v.therapist) ?? THERAPISTS[0];
  const [y, m, d] = v.date.split('-').map(Number);
  // session times are Riyadh time (UTC+3)
  const start = Date.UTC(y, m - 1, d, 0, v.time - 180);
  const stamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, '');
  const text = (value: string) => value.replace(/[\\;,]/g, '\\$&');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Sakina//Sessions//AR',
    'BEGIN:VEVENT',
    `UID:${v.id}@sakina.example`,
    `DTSTAMP:${stamp(Date.now())}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(start + th.minutes * 60_000)}`,
    `SUMMARY:${text(`جلسة مع ${th.name}`)}`,
    `DESCRIPTION:${text(`جلسة ${modeOf(v.mode).label}، ${th.minutes} دقيقة، المرجع ${v.id}`)}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT1H',
    'ACTION:DISPLAY',
    `DESCRIPTION:${text('جلستك بعد ساعة')}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  download(`${v.id}.ics`, lines.join('\r\n'), 'text/calendar;charset=utf-8');
}

/* ───────── sheet pieces ───────── */
type Href = (p: Page, param?: string) => string;
type Go = (p: Page, param?: string) => void;

const MARKS: Mood[] = [1, 2, 3, 4, 5];
const lastDays = (end: string) => Array.from({ length: 7 }, (_, i) => addDays(end, i - 6));

function Spread({ controls, children }: { controls: ReactNode; children: ReactNode }) {
  return (
    <div className={x.spread}>
      <div className={x.controls}>{controls}</div>
      <div className={x.sheet}>{children}</div>
    </div>
  );
}

function SheetHead({ title, meta }: { title: string; meta?: string }) {
  return (
    <header className={x.sheetHead}>
      <h2>{title}</h2>
      {meta && <p>{meta}</p>}
    </header>
  );
}

/** The paper log: one ruled row per day, five cells, a cross in the chosen one (1 sits at the right). */
function WeekSheet({ days, checkins, href, go }: { days: string[]; checkins: Checkins; href: Href; go: Go }) {
  const today = localToday();
  const logged = days.filter((d) => checkins[d]).length;
  return (
    <table className={x.week}>
      <thead>
        <tr>
          <th scope="col">اليوم</th>
          {MARKS.map((m) => (
            <th scope="col" key={m} className={x.num}>
              <span aria-hidden="true">{m}</span>
              <span className={x.srOnly}>{`${m} ${moodOf(m).label}`}</span>
            </th>
          ))}
          <th scope="col">المحفزات</th>
          <th scope="col">ملاحظة</th>
        </tr>
      </thead>
      <tbody>
        {days.map((d) => {
          const c = checkins[d];
          return (
            <tr key={d} className={d === today ? x.todayRow : undefined}>
              <th scope="row">
                <span>{weekday(d)}</span> <small>{gDate(d, { day: 'numeric', month: 'numeric' })}</small>
              </th>
              {c ? (
                <>
                  {MARKS.map((m) => (
                    <td key={m} className={x.cell}>
                      {c.mood === m && (
                        <>
                          <span className={x.mark} aria-hidden="true" />
                          <span className={x.srOnly}>{`المزاج ${moodOf(m).label}، ${m} من 5`}</span>
                        </>
                      )}
                    </td>
                  ))}
                  <td className={x.factorCell}>{c.factors.join('، ')}</td>
                  <td className={x.noteCell}>{c.note}</td>
                </>
              ) : (
                <td colSpan={7} className={x.missed}>
                  <Link to={href('today', d === today ? undefined : d)} go={() => go('today', d === today ? undefined : d)}>
                    <span aria-hidden="true">– </span>لم يُسجّل
                  </Link>
                </td>
              )}
            </tr>
          );
        })}
      </tbody>
      <tfoot>
        <tr>
          <td colSpan={8}>
            سُجّل {logged} من {days.length} أيام. 1 مثقل، 5 مشرق.
          </td>
        </tr>
      </tfoot>
    </table>
  );
}

/* ───────── today ───────── */
function Today({ date, checkins, sessions, onSave, href, go }: {
  date: string;
  checkins: Checkins;
  sessions: Session[];
  onSave: (c: Checkin) => void;
  href: Href;
  go: Go;
}) {
  const today = localToday();
  const isToday = date === today;
  const saved = checkins[date];
  const [editing, setEditing] = useState(!saved);
  const [mood, setMood] = useState<Mood | null>(saved?.mood ?? null);
  const [factors, setFactors] = useState<string[]>(saved?.factors ?? []);
  const [note, setNote] = useState(saved?.note ?? '');
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const next = upcoming(sessions)[0];
  const end = date < addDays(today, -6) ? date : today;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!mood) {
      setError('اختر مزاجك أولاً.');
      return;
    }
    run(() => {
      onSave({ mood, factors, note: note.trim() });
      setEditing(false);
    }, 500);
  };

  const controls = (
    <>
      <div>
        <h1>
          {editing
            ? isToday ? 'كيف مزاجك اليوم؟' : 'كيف كان مزاجك؟'
            : `${isToday ? 'مزاج اليوم' : 'مزاج هذا اليوم'}: ${moodOf(saved?.mood ?? 3).label}`}
        </h1>
        <p className={x.muted}>{longDate(date)}، {hijri(date)}</p>
      </div>

      {editing ? (
        <form className={x.stack} onSubmit={submit} noValidate>
          <fieldset>
            <legend>المزاج</legend>
            <div className={x.moods}>
              {MOODS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={mood === m.id}
                  onClick={() => {
                    setMood(m.id);
                    setError('');
                  }}
                >
                  <b>{m.id}</b>
                  <span>{m.label}</span>
                </button>
              ))}
            </div>
          </fieldset>
          {error && <p className={x.error} role="alert">{error}</p>}
          <fieldset>
            <legend>محفزات اليوم (اختياري)</legend>
            <div className={x.checks}>
              {FACTORS.map((f) => (
                <label key={f}>
                  <input type="checkbox" checked={factors.includes(f)} onChange={(e) => setFactors(e.target.checked ? [...factors, f] : factors.filter((v) => v !== f))} />
                  {f}
                </label>
              ))}
            </div>
          </fieldset>
          <label className={x.field}>
            <span>ملاحظة قصيرة (اختياري)</span>
            <input value={note} maxLength={120} onChange={(e) => setNote(e.target.value)} placeholder="مثلاً: نمت 5 ساعات" />
          </label>
          <button type="submit" className={x.primary} disabled={pending}>{pending ? 'يجري الحفظ…' : isToday ? 'سجّل مزاج اليوم' : 'سجّل هذا اليوم'}</button>
        </form>
      ) : (
        <section className={x.stack} aria-label="تسجيل اليوم">
          {saved && saved.factors.length > 0 && <p>المحفزات: {saved.factors.join('، ')}</p>}
          {saved?.note && <p className={x.hand}>{saved.note}</p>}
          <button type="button" className={x.button} onClick={() => setEditing(true)}>عدّل التسجيل</button>
        </section>
      )}
      {!isToday && <Link to={href('today')} go={() => go('today')} className={x.textLink}>ارجع إلى اليوم</Link>}
    </>
  );

  return (
    <Spread controls={controls}>
      <SheetHead title="سجل المزاج اليومي" meta={`من ${gDate(addDays(end, -6))} إلى ${gDate(end)}`} />
      <WeekSheet days={lastDays(end)} checkins={checkins} href={href} go={go} />
      <p className={x.line}>
        {next ? (
          <>
            الجلسة القادمة: {therapistById(next.therapist)?.name}، {longDate(next.date)}، {timeLabel(next.time)}.{' '}
            <Link to={href('sessions')} go={() => go('sessions')}>التفاصيل</Link>
          </>
        ) : (
          <>
            ما فيه جلسة محجوزة. <Link to={href('sessions')} go={() => go('sessions')}>احجز جلسة</Link>
          </>
        )}
      </p>
      <p className={x.line}>
        <Link to={href('breathe')} go={() => go('breathe')}>تمرين تنفس 4-2-6</Link>، من دقيقة إلى 5 دقائق.
      </p>
      <p className={x.fine}>سكينة للعافية اليومية، وليس تشخيصاً ولا بديلاً عن الأخصائي. للطوارئ اتصل <a href="tel:911">911</a> أو <a href="tel:997">997</a>، وللاستشارة الصحية <a href="tel:937">937</a>.</p>
    </Spread>
  );
}

const upcoming = (list: Session[]) =>
  list.filter((v) => !v.cancelled && (v.date > localToday() || (v.date === localToday() && v.time > nowMinutes()))).sort((a, b) => a.date.localeCompare(b.date) || a.time - b.time);

/* ───────── breathe ───────── */
function phaseAt(t: Technique, tenths: number) {
  const cycle = t.pattern.reduce((a, b) => a + b, 0) * 10;
  let rest = tenths % cycle;
  for (let i = 0; i < 4; i++) {
    const len = t.pattern[i] * 10;
    if (rest < len) return { index: i, done: rest / len, left: Math.ceil((len - rest) / 10) };
    rest -= len;
  }
  return { index: 0, done: 0, left: t.pattern[0] };
}

function Breathe({ logs, onLog }: { logs: BreathLog[]; onLog: (seconds: number, technique: string) => void }) {
  const [techId, setTechId] = useState('calm');
  const [length, setLength] = useState(3);
  const [tenths, setTenths] = useState(0);
  const [status, setStatus] = useState<'idle' | 'running' | 'paused' | 'done'>('idle');
  const tech = TECHNIQUES.find((t) => t.id === techId) ?? TECHNIQUES[0];
  const cycle = tech.pattern.reduce((a, b) => a + b, 0);
  const total = Math.round((length * 60) / cycle) * cycle * 10;

  useEffect(() => {
    if (status !== 'running') return;
    const timer = setInterval(() => setTenths((v) => v + 1), 100);
    return () => clearInterval(timer);
  }, [status]);

  useEffect(() => {
    if (status === 'running' && tenths >= total) {
      setStatus('done');
      onLog(total / 10, tech.id);
    }
  }, [status, tenths, total, tech.id, onLog]);

  const active = status === 'running' || status === 'paused';
  const phase = phaseAt(tech, tenths);
  const eased = 0.5 - Math.cos(Math.PI * phase.done) / 2;
  const fill = !active ? 0.35 : phase.index === 0 ? eased : phase.index === 1 ? 1 : phase.index === 2 ? 1 - eased : 0;
  const scale = reducedMotion() ? 0.85 : 0.58 + fill * 0.42;
  const remain = Math.max(0, Math.ceil((total - tenths) / 10));

  const reset = () => {
    setStatus('idle');
    setTenths(0);
  };
  const finish = () => {
    const seconds = Math.floor(tenths / 10);
    if (seconds >= 30) onLog(seconds, tech.id);
    reset();
  };
  const start = () => {
    if (status !== 'paused') setTenths(0);
    setStatus('running');
  };

  const controls = (
    <>
      <div>
        <h1>تنفّس</h1>
        <p className={x.muted}>وقّف إذا حسيت بدوخة.</p>
      </div>
      <fieldset disabled={active}>
        <legend>النمط</legend>
        <div className={x.rows}>
          {TECHNIQUES.map((t) => (
            <label key={t.id}>
              <input
                type="radio"
                name="technique"
                checked={techId === t.id}
                onChange={() => {
                  setTechId(t.id);
                  reset();
                }}
              />
              <span><b>{t.name}</b><small>{t.about}</small></span>
              <bdi className={x.num}>{t.pattern.filter(Boolean).join('-')}</bdi>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset disabled={active}>
        <legend>المدة</legend>
        <div className={x.joined}>
          {LENGTHS.map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={length === m}
              onClick={() => {
                setLength(m);
                reset();
              }}
            >
              {minutesText(m * 60)}
            </button>
          ))}
        </div>
      </fieldset>
    </>
  );

  return (
    <Spread controls={controls}>
      <SheetHead title="تمرين التنفس" meta={tech.name} />
      <div className={x.stage}>
        <div className={x.orb} style={{ transform: `scale(${scale})` }} aria-hidden="true" />
        <div className={x.orbText}>
          <strong aria-live="polite">{active ? PHASES[phase.index] : status === 'done' ? 'انتهى' : 'جاهز؟'}</strong>
          <span className={x.num}>{active ? phase.left : status === 'done' ? '' : mmss(total / 10)}</span>
        </div>
      </div>
      <p className={x.center}>
        {active ? (
          <>
            المتبقي <bdi className={x.num}>{mmss(remain)}</bdi>
            {status === 'paused' && '، التمرين موقوف'}
          </>
        ) : status === 'done' ? (
          'حُفظ التمرين في سجلك.'
        ) : (
          tech.about
        )}
      </p>
      <div className={x.actions}>
        {status === 'running' ? (
          <button type="button" className={x.primary} onClick={() => setStatus('paused')}><Icon name="pause" size={16} /> إيقاف مؤقت</button>
        ) : (
          <button type="button" className={x.primary} onClick={start}><Icon name="play" size={16} /> {status === 'paused' ? 'أكمل' : status === 'done' ? 'أعد التمرين' : 'ابدأ'}</button>
        )}
        {active && <button type="button" className={x.button} onClick={finish}><Icon name="stop" size={16} /> أنهِ</button>}
      </div>

      <h2 className={x.sub}>آخر تمارينك</h2>
      {logs.length === 0 ? (
        <p className={x.empty}>ما فيه تمارين. يُسجّل التمرين إذا تجاوز 30 ثانية.</p>
      ) : (
        <table className={x.table}>
          <thead>
            <tr><th scope="col">التاريخ</th><th scope="col">النمط</th><th scope="col">المدة</th></tr>
          </thead>
          <tbody>
            {logs.slice(0, 4).map((l) => (
              <tr key={l.id}><td>{gDate(l.date)}</td><td>{TECHNIQUES.find((t) => t.id === l.technique)?.name}</td><td className={x.num}><bdi>{mmss(l.seconds)}</bdi></td></tr>
            ))}
          </tbody>
        </table>
      )}
    </Spread>
  );
}

/* ───────── journal ───────── */
function EntryForm({ initial, onSave }: { initial?: Entry; onSave: (e: Entry) => void }) {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [body, setBody] = useState(initial?.body ?? '');
  const [mood, setMood] = useState<Mood>(initial?.mood ?? 3);
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const titleError = tried && !title.trim();
  const bodyError = tried && body.trim().length < 10;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!title.trim() || body.trim().length < 10) return;
    run(() => onSave({ id: initial?.id ?? uid(), date: initial?.date ?? localToday(), title: title.trim(), body: body.trim(), mood }), 500);
  };

  return (
    <form className={x.stack} onSubmit={submit} noValidate>
      <label className={x.field}>
        <span>العنوان</span>
        <input value={title} maxLength={60} aria-invalid={titleError} onChange={(e) => setTitle(e.target.value)} />
        {titleError && <em className={x.error}>اكتب عنواناً للتدوينة.</em>}
      </label>
      <label className={x.field}>
        <span>وش صار اليوم؟</span>
        <textarea className={x.hand} rows={5} value={body} aria-invalid={bodyError} onChange={(e) => setBody(e.target.value)} />
        {bodyError && <em className={x.error}>اكتب 10 أحرف على الأقل.</em>}
      </label>
      <label className={x.field}>
        <span>المزاج</span>
        <select value={mood} onChange={(e) => setMood(Number(e.target.value) as Mood)}>
          {MOODS.map((m) => (
            <option key={m.id} value={m.id}>{m.label}</option>
          ))}
        </select>
      </label>
      <button type="submit" className={x.primary} disabled={pending}>{pending ? 'يجري الحفظ…' : 'سجّل التدوينة'}</button>
    </form>
  );
}

function Journal({ entries, param, href, go, onNew, onEdit, onDelete }: {
  entries: Entry[];
  param: string;
  href: Href;
  go: Go;
  onNew: () => void;
  onEdit: (e: Entry) => void;
  onDelete: (e: Entry) => void;
}) {
  const [query, setQuery] = useState('');
  const back = (
    <Link to={href('journal')} go={() => go('journal')} className={x.back}><Icon name="arrowR" size={16} /> كل التدوينات</Link>
  );

  if (param) {
    const entry = entries.find((e) => e.id === param);
    if (!entry)
      return (
        <Spread controls={back}>
          <h1>هذه التدوينة غير موجودة</h1>
          <p className={x.empty}>ربما حُذفت من قبل.</p>
        </Spread>
      );
    return (
      <Spread
        controls={
          <>
            {back}
            <div className={x.actions}>
              <button type="button" className={x.button} onClick={() => onEdit(entry)}><Icon name="edit" size={16} /> تعديل</button>
              <button type="button" className={x.button} onClick={() => onDelete(entry)}><Icon name="trash" size={16} /> حذف</button>
            </div>
          </>
        }
      >
        <article>
          <header className={x.sheetHead}>
            <h1>{entry.title}</h1>
            <p>{longDate(entry.date)}، المزاج {moodOf(entry.mood).label}</p>
          </header>
          <p className={x.paper}>{entry.body}</p>
        </article>
      </Spread>
    );
  }

  const q = query.trim();
  const list = entries.filter((e) => !q || e.title.includes(q) || e.body.includes(q));
  return (
    <Spread
      controls={
        <>
          <h1>يومياتي</h1>
          <button type="button" className={x.primary} onClick={onNew}><Icon name="plus" size={16} /> تدوينة جديدة</button>
          {entries.length > 0 && (
            <label className={x.field}>
              <span>ابحث في تدويناتك</span>
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="كلمة من العنوان أو النص" />
            </label>
          )}
        </>
      }
    >
      <SheetHead title="التدوينات" meta={arCount(entries.length, 'تدوينة واحدة', 'تدوينتان', 'تدوينات', 'تدوينة')} />
      {entries.length === 0 ? (
        <p className={x.empty}>ما فيه تدوينات.</p>
      ) : list.length === 0 ? (
        <div className={x.empty}>
          <p>لم نجد «{q}» في تدويناتك.</p>
          <button type="button" className={x.button} onClick={() => setQuery('')}>امسح البحث</button>
        </div>
      ) : (
        <ul className={x.entries}>
          {list.map((e) => (
            <li key={e.id}>
              <Link to={href('journal', e.id)} go={() => go('journal', e.id)}>
                <span className={x.entryDate}>{gDate(e.date)}<small>{moodOf(e.mood).label}</small></span>
                <span className={x.entryText}><strong>{e.title}</strong><span>{e.body}</span></span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Spread>
  );
}

/* ───────── sessions and booking ───────── */
function Booking({ t, sessions, onBook }: { t: Therapist; sessions: Session[]; onBook: (v: Session) => void }) {
  const days = bookingDays();
  const [day, setDay] = useState(() => days.find((d) => freeSlots(t, d, sessions).length) ?? days[0]);
  const [time, setTime] = useState<number | null>(null);
  const [mode, setMode] = useState<Mode>('video');
  const [phone, setPhone] = useState('');
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const slots = freeSlots(t, day, sessions);
  const phoneOk = /^05\d{8}$/.test(phone);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (time === null || !phoneOk) return;
    run(() => onBook({ id: `SK-${Math.floor(10000 + Math.random() * 90000)}`, phone, therapist: t.id, date: day, time, mode, note: note.trim(), cancelled: false }), 900);
  };

  return (
    <form className={x.stack} onSubmit={submit} noValidate>
      <fieldset>
        <legend>اليوم</legend>
        <div className={x.days}>
          {days.map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={d === day}
              aria-label={longDate(d)}
              disabled={!freeSlots(t, d, sessions).length}
              onClick={() => {
                setDay(d);
                setTime(null);
              }}
            >
              <small>{weekday(d)}</small>
              <strong>{dayNum(d)}</strong>
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>الوقت (بتوقيت الرياض)</legend>
        {slots.length === 0 && <p className={x.muted}>ما فيه مواعيد هذا اليوم.</p>}
        <div className={x.options}>
          {slots.map((slot) => (
            <button key={slot} type="button" className={x.num} aria-pressed={slot === time} onClick={() => setTime(slot)}>{timeLabel(slot)}</button>
          ))}
        </div>
      </fieldset>
      {tried && time === null && <p className={x.error} role="alert">اختر وقتاً للجلسة.</p>}
      <fieldset>
        <legend>طريقة الجلسة</legend>
        <div className={x.joined}>
          {MODES.map((m) => (
            <button key={m.id} type="button" aria-pressed={mode === m.id} onClick={() => setMode(m.id)}>{m.label}</button>
          ))}
        </div>
      </fieldset>
      <label className={x.field}>
        <span>رقم الجوال للتذكير</span>
        <input type="tel" inputMode="numeric" dir="ltr" value={phone} maxLength={10} placeholder="05XXXXXXXX" aria-invalid={tried && !phoneOk} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))} />
        {tried && !phoneOk && <em className={x.error}>أدخل رقماً من 10 خانات يبدأ بـ 05.</em>}
      </label>
      <label className={x.field}><span>وش تبي تناقش في الجلسة؟ (اختياري)</span><textarea rows={2} value={note} maxLength={160} onChange={(e) => setNote(e.target.value)} /></label>
      <dl className={x.bill}>
        <div><dt>جلسة {t.minutes} دقيقة</dt><dd>{sar(t.price, 2)}</dd></div>
        <div><dt>ضريبة القيمة المضافة 15%</dt><dd>{sar(t.price * VAT, 2)}</dd></div>
        <div><dt>الإجمالي</dt><dd>{sar(t.price * (1 + VAT), 2)}</dd></div>
      </dl>
      <button type="submit" className={x.primary} disabled={pending || slots.length === 0}>{pending ? 'يجري الحجز…' : 'احجز الجلسة'}</button>
      <p className={x.fine}>لا يُخصم أي مبلغ ولا تُرسل أي رسائل.</p>
    </form>
  );
}

function Sessions({ sessions, param, href, go, onBook, onCancel }: {
  sessions: Session[];
  param: string;
  href: Href;
  go: Go;
  onBook: (v: Session) => void;
  onCancel: (v: Session) => void;
}) {
  const [topic, setTopic] = useState(TOPICS[0]);
  const back = (
    <Link to={href('sessions')} go={() => go('sessions')} className={x.back}><Icon name="arrowR" size={16} /> كل الجلسات</Link>
  );

  if (param) {
    const t = therapistById(param);
    if (!t)
      return (
        <Spread controls={back}>
          <h1>ما لقينا هذا الأخصائي</h1>
          <p className={x.empty}>اختر من قائمة الأخصائيين.</p>
        </Spread>
      );
    return (
      <Spread
        controls={
          <>
            {back}
            <div>
              <h1>{t.name}</h1>
              <p className={x.muted}>{t.role}، {t.city}</p>
              <p className={x.muted}>{t.focus.join('، ')}</p>
            </div>
            <p>{t.bio}</p>
          </>
        }
      >
        <SheetHead title="طلب موعد" meta={`${t.minutes} دقيقة`} />
        <Booking key={t.id} t={t} sessions={sessions} onBook={onBook} />
      </Spread>
    );
  }

  const soon = upcoming(sessions);
  const past = sessions.filter((v) => !soon.includes(v)).sort((a, b) => b.date.localeCompare(a.date));
  const shown = THERAPISTS.filter((t) => topic === TOPICS[0] || t.focus.includes(topic));
  return (
    <Spread
      controls={
        <>
          <h1>الجلسات</h1>
          <label className={x.field}>
            <span>تصفية الأخصائيين حسب الموضوع</span>
            <select value={topic} onChange={(e) => setTopic(e.target.value)}>
              {TOPICS.map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
          </label>
        </>
      }
    >
      <SheetHead title="الجلسات القادمة" />
      {soon.length === 0 ? (
        <p className={x.empty}>ما فيه جلسات قادمة. اختر أخصائياً من القائمة.</p>
      ) : (
        <table className={`${x.table} ${x.stacked}`}>
          <thead>
            <tr><th scope="col">الموعد</th><th scope="col">التفاصيل</th><th scope="col"><span className={x.srOnly}>إجراءات</span></th></tr>
          </thead>
          <tbody>
            {soon.map((v) => {
              const t = therapistById(v.therapist) ?? THERAPISTS[0];
              return (
                <tr key={v.id}>
                  <td><strong>{longDate(v.date)}</strong><small>{timeLabel(v.time)}، {t.minutes} دقيقة</small></td>
                  <td>
                    <strong>{t.name}</strong>
                    <small>جلسة {modeOf(v.mode).label}{v.note && `، ${v.note}`}</small>
                    <small>المرجع <bdi className={x.num}>{v.id}</bdi>، الجوال <bdi className={x.num}>{v.phone}</bdi></small>
                  </td>
                  <td>
                    <button type="button" className={x.textLink} onClick={() => downloadIcs(v)}>أضف للتقويم</button>
                    <button type="button" className={x.textLink} aria-label={`إلغاء جلسة ${t.name}`} onClick={() => onCancel(v)}>إلغاء</button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      <h2 className={x.sub}>الأخصائيون</h2>
      <table className={`${x.table} ${x.stacked}`}>
        <thead>
          <tr><th scope="col">الاسم</th><th scope="col">أقرب موعد</th><th scope="col">السعر قبل الضريبة</th></tr>
        </thead>
        <tbody>
          {shown.map((t) => (
            <tr key={t.id}>
              <td>
                <Link to={href('sessions', t.id)} go={() => go('sessions', t.id)} className={x.name}>{t.name}</Link>
                <small>{t.role}، {t.city}</small>
                <small>{t.focus.join('، ')}</small>
              </td>
              <td>{nearest(t, sessions).replace('أقرب موعد: ', '')}</td>
              <td className={x.num}>{sar(t.price, 2)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {past.length > 0 && (
        <>
          <h2 className={x.sub}>السجل</h2>
          <table className={x.table}>
            <thead>
              <tr><th scope="col">التاريخ</th><th scope="col">الأخصائي</th><th scope="col">الحالة</th></tr>
            </thead>
            <tbody>
              {past.map((v) => (
                <tr key={v.id}><td>{gDate(v.date)}</td><td>{therapistById(v.therapist)?.name}</td><td>{v.cancelled ? 'ملغاة' : 'منتهية'}</td></tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </Spread>
  );
}

/* ───────── trends ───────── */
function Summary({ checkins, logs, show }: { checkins: Checkins; logs: BreathLog[]; show: (text: string, tone?: 'ok' | 'err') => void }) {
  const [range, setRange] = useState(14);
  const days = Array.from({ length: range }, (_, i) => addDays(localToday(), -i));
  const marked = days.filter((d) => checkins[d]);
  const average = marked.length ? (marked.reduce((a, d) => a + checkins[d].mood, 0) / marked.length).toFixed(1) : '0';
  const breath = Math.round(logs.filter((l) => days.includes(l.date)).reduce((a, l) => a + l.seconds, 0) / 60);
  const breathText = arCount(breath, 'دقيقة واحدة', 'دقيقتان', 'دقائق', 'دقيقة');
  const line = (d: string) => {
    const c = checkins[d];
    return [`${moodOf(c.mood).label} (${c.mood}/5)`, c.factors.join('، '), c.note].filter(Boolean).join(' | ');
  };

  const copy = () => {
    const text = [
      `ملخص للأخصائي: آخر ${range} يوماً`,
      `متوسط المزاج ${average} من 5، الأيام المسجلة ${marked.length}، التنفس ${breathText}`,
      '',
      ...marked.map((d) => `${gDate(d, { weekday: 'short', day: 'numeric', month: 'short' })}: ${line(d)}`),
    ].join('\n');
    const failed = () => show('تعذر النسخ، نزّل الملف بدلاً منه', 'err');
    if (!navigator.clipboard) return failed();
    navigator.clipboard.writeText(text).then(() => show('انتسخ الملخص'), failed);
  };
  const csv = () => {
    // quote every cell and defuse spreadsheet formulas typed into a note
    const cell = (v: string | number) => `"${String(v).replace(/^[=+@-]/, "'$&").replace(/"/g, '""')}"`;
    const rows = [
      ['التاريخ', 'المزاج من 5', 'الوصف', 'المحفزات', 'الملاحظة', 'دقائق التنفس'],
      ...days.map((d) => {
        const c = checkins[d];
        const seconds = logs.filter((l) => l.date === d).reduce((a, l) => a + l.seconds, 0);
        return [d, c?.mood ?? '', c ? moodOf(c.mood).label : '', c?.factors.join('، ') ?? '', c?.note ?? '', Math.round(seconds / 60)];
      }),
    ];
    download(`sakina-${localToday()}-${range}d.csv`, `\uFEFF${rows.map((row) => row.map(cell).join(',')).join('\r\n')}`, 'text/csv;charset=utf-8');
  };

  return (
    <section className={`${x.stack} ${x.noPrint}`}>
      <h2 className={x.sub}>ملخص للأخصائي</h2>
      <div className={x.joined}>
        {[14, 30].map((n) => (
          <button key={n} type="button" aria-pressed={range === n} onClick={() => setRange(n)}>{n} يوماً</button>
        ))}
      </div>
      {marked.length === 0 ? (
        <p className={x.muted}>ما فيه تسجيلات خلال {range} يوماً.</p>
      ) : (
        <>
          <p>متوسط المزاج <strong className={x.num}>{average}</strong> من 5، الأيام المسجلة <span className={x.num}>{marked.length}</span> من {range}، التنفس <span className={x.num}>{breathText}</span>.</p>
          <ul className={x.summaryList}>
            {marked.map((d) => (
              <li key={d}><strong>{gDate(d)}</strong><span>{line(d)}</span></li>
            ))}
          </ul>
          <div className={x.actions}>
            <button type="button" className={x.button} onClick={copy}>انسخ النص</button>
            <button type="button" className={x.button} onClick={csv}>نزّل CSV</button>
          </div>
          <p className={x.fine}>نصوص اليوميات ما تدخل في الملخص.</p>
        </>
      )}
    </section>
  );
}

function Trends({ checkins, logs, show, href, go }: { checkins: Checkins; logs: BreathLog[]; show: (text: string, tone?: 'ok' | 'err') => void; href: Href; go: Go }) {
  const [week, setWeek] = useState(0);
  const days = lastDays(addDays(localToday(), -week * 7));
  const marked = days.filter((d) => checkins[d]);
  const avg = (list: string[]) => list.reduce((a, d) => a + checkins[d].mood, 0) / list.length;
  const average = marked.length ? avg(marked) : 0;
  const breath = logs.filter((l) => days.includes(l.date)).reduce((a, l) => a + l.seconds, 0);
  const factors = FACTORS.map((f) => {
    const hit = marked.filter((d) => checkins[d].factors.includes(f));
    return { f, count: hit.length, avg: hit.length ? avg(hit) : 0 };
  })
    .filter((v) => v.count)
    .sort((a, b) => b.avg - a.avg);
  const empty = Object.keys(checkins).length === 0;

  return (
    <Spread
      controls={
        <>
          <h1>سجل المزاج</h1>
          <div className={x.joined}>
            {[0, 1].map((w) => (
              <button key={w} type="button" aria-pressed={week === w} onClick={() => setWeek(w)}>{w === 0 ? 'آخر 7 أيام' : 'السبعة التي قبلها'}</button>
            ))}
          </div>
          <button type="button" className={x.primary} disabled={empty} onClick={() => window.print()}><Icon name="printer" size={16} /> اطبع السجل</button>
          <Link to={href('breathe')} go={() => go('breathe')} className={x.textLink}>
            {breath ? `التنفس في هذه الأيام: ${minutesText(breath)}` : 'ما فيه تمارين تنفس'}
          </Link>
        </>
      }
    >
      <SheetHead title="سجل المزاج الأسبوعي" meta={`من ${gDate(days[0])} إلى ${gDate(days[6])}`} />
      {empty ? (
        <div className={x.empty}>
          <p>ما فيه تسجيلات. سجّل مزاجك عشان يمتلئ الجدول.</p>
          <Link to={href('today')} go={() => go('today')} className={x.primary}>سجّل اليوم</Link>
        </div>
      ) : (
        <>
          <WeekSheet days={days} checkins={checkins} href={href} go={go} />
          {marked.length > 0 && (
            <p className={x.line}>
              المتوسط <strong className={x.num}>{average.toFixed(1)}</strong> من 5 خلال {arCount(marked.length, 'يوم مسجل', 'يومين مسجلين', 'أيام مسجلة', 'يوماً مسجلاً')}.
            </p>
          )}
          <h2 className={x.sub}>المحفزات ومتوسط المزاج</h2>
          {factors.length === 0 ? (
            <p className={x.empty}>ما فيه محفزات مسجلة في هذه الأيام.</p>
          ) : (
            <table className={x.table}>
              <thead>
                <tr><th scope="col">المحفز</th><th scope="col">الأيام</th><th scope="col">متوسط المزاج</th></tr>
              </thead>
              <tbody>
                {factors.map((v) => (
                  <tr key={v.f}><td>{v.f}</td><td className={x.num}>{v.count}</td><td className={x.num}>{v.avg.toFixed(1)}</td></tr>
                ))}
              </tbody>
            </table>
          )}
          <p className={x.fine}>متوسط المزاج في الأيام اللي تكرر فيها كل محفز، وهذا ما يعني إنه السبب.</p>
        </>
      )}
      <Summary checkins={checkins} logs={logs} show={show} />
    </Spread>
  );
}

/* ───────── root ───────── */
type Overlay = { kind: 'entry'; entry?: Entry } | { kind: 'cancel'; session: Session } | null;

const TITLES: Record<Page, string> = { today: 'اليوم', breathe: 'تنفّس', journal: 'يومياتي', sessions: 'الجلسات', trends: 'سجل المزاج' };

export default function Sakina() {
  const { page, param, go, href } = useRoute('sakina', PAGES, PAGES[0]);
  useTitle(`${TITLES[page]} | سكينة`);
  const [checkins, setCheckins] = usePersisted<Checkins>('sakina:checkins-v2', seedCheckins);
  const [entries, setEntries] = usePersisted<Entry[]>('sakina:entries-v2', seedEntries);
  const [sessions, setSessions] = usePersisted<Session[]>('sakina:sessions-v2', seedSessions);
  const [logs, setLogs] = usePersisted<BreathLog[]>('sakina:breaths-v2', seedBreaths);
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [toast, show] = useToast();
  const close = () => setOverlay(null);
  // remounts the today form after the seeded records are removed
  const [formKey, setFormKey] = useState(0);
  const [undo, setUndo] = useState<{ entry: Entry; index: number } | null>(null);
  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => setUndo(null), 6000);
    return () => clearTimeout(timer);
  }, [undo]);
  // drop the seeded records and keep what the visitor added
  useStartBlank(() => {
    const seededEntries = new Set(seedEntries().map((e) => e.id));
    const seededSessions = new Set(seedSessions().map((v) => v.id));
    const seededLogs = new Set(seedBreaths().map((b) => b.id));
    setCheckins((all) => Object.fromEntries(Object.entries(all).filter(([, c]) => c.mine)));
    setEntries((list) => list.filter((e) => !seededEntries.has(e.id)));
    setSessions((list) => list.filter((v) => !seededSessions.has(v.id)));
    setLogs((list) => list.filter((b) => !seededLogs.has(b.id)));
    setUndo(null);
    close();
    setFormKey((n) => n + 1);
  });
  const today = localToday();
  const day = page === 'today' && /^\d{4}-\d{2}-\d{2}$/.test(param) && param < today ? param : today;

  const deleteEntry = (entry: Entry) => {
    setUndo({ entry, index: entries.findIndex((e) => e.id === entry.id) });
    setEntries((list) => list.filter((e) => e.id !== entry.id));
    go('journal');
  };

  // stable identity matters: the breathing timer depends on it
  const [logBreath] = useState(() => (seconds: number, technique: string) => {
    setLogs((list) => [{ id: uid(), date: localToday(), seconds, technique }, ...list]);
  });

  const saveEntry = (entry: Entry) => {
    setEntries((list) => (list.some((e) => e.id === entry.id) ? list.map((e) => (e.id === entry.id ? entry : e)) : [entry, ...list]));
    close();
    show('انحفظت التدوينة');
  };

  const tabs: { id: Page; label: string; icon: IconName }[] = [
    { id: 'today', label: 'اليوم', icon: 'sun' },
    { id: 'breathe', label: 'تنفّس', icon: 'activity' },
    { id: 'journal', label: 'يومياتي', icon: 'book' },
    { id: 'sessions', label: 'الجلسات', icon: 'calendar' },
    { id: 'trends', label: 'السجل', icon: 'chart' },
  ];

  return (
    <div className={`${x.theme} ${x.desk}`}>
      <nav className={x.topNav} aria-label="أقسام التطبيق">
        <span className={x.wordmark}>سكينة</span>
        {tabs.map((item) => (
          <Link key={item.id} to={href(item.id)} go={() => go(item.id)} current={page === item.id}>{item.label}</Link>
        ))}
      </nav>
      <main key={`${page}/${param}`} className={x.scroll} data-demo-scroll>
        {page === 'today' && (
          <Today
            key={`${day}-${formKey}`}
            date={day}
            checkins={checkins}
            sessions={sessions}
            href={href}
            go={go}
            onSave={(c) => {
              setCheckins((all) => ({ ...all, [day]: { ...c, mine: true } }));
              show('انسجل المزاج');
            }}
          />
        )}
        {page === 'breathe' && <Breathe logs={logs} onLog={logBreath} />}
        {page === 'journal' && (
          <Journal
            entries={entries}
            param={param}
            href={href}
            go={go}
            onNew={() => setOverlay({ kind: 'entry' })}
            onEdit={(entry) => setOverlay({ kind: 'entry', entry })}
            onDelete={deleteEntry}
          />
        )}
        {page === 'sessions' && (
          <Sessions
            sessions={sessions}
            param={param}
            href={href}
            go={go}
            onCancel={(session) => setOverlay({ kind: 'cancel', session })}
            onBook={(v) => {
              setSessions((list) => [v, ...list]);
              go('sessions');
              show('انحجزت الجلسة');
            }}
          />
        )}
        {page === 'trends' && <Trends checkins={checkins} logs={logs} show={show} href={href} go={go} />}
      </main>
      <div className={x.tabbar}>
        <TabBar<Page> current={page} href={(p) => href(p)} go={(p) => go(p)} items={tabs} />
      </div>
      <div className={x.overlays}>
        {overlay?.kind === 'entry' && <Sheet title={overlay.entry ? 'تعديل التدوينة' : 'تدوينة جديدة'} onClose={close}><EntryForm initial={overlay.entry} onSave={saveEntry} /></Sheet>}
        {undo && (
          <div className={x.undo} role="status">
            <span>انحذفت التدوينة</span>
            <button
              type="button"
              onClick={() => {
                setEntries((list) => [...list.slice(0, undo.index), undo.entry, ...list.slice(undo.index)]);
                setUndo(null);
              }}
            >
              تراجع
            </button>
          </div>
        )}
        {overlay?.kind === 'cancel' && (
          <Sheet title="إلغاء الجلسة؟" onClose={close}>
            <p>موعد {gDate(overlay.session.date)} الساعة {timeLabel(overlay.session.time)}، المرجع <bdi>{overlay.session.id}</bdi>.</p>
            <div className={x.actions}>
              <button type="button" className={x.button} onClick={close}>أبقِ الموعد</button>
              <button
                type="button"
                className={x.danger}
                onClick={() => {
                  setSessions((list) => list.map((v) => (v.id === overlay.session.id ? { ...v, cancelled: true } : v)));
                  close();
                  show('انلغت الجلسة');
                }}
              >
                ألغِ الجلسة
              </button>
            </div>
          </Sheet>
        )}
        <div className={x.toastHost}>
          <Toast toast={toast} />
        </div>
      </div>
    </div>
  );
}
