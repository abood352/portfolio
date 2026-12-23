import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/500.css';
import '@fontsource/tajawal/700.css';
import '@fontsource/el-messiri/600.css';
import '@fontsource/el-messiri/700.css';
import { useEffect, useState, type CSSProperties, type FormEvent } from 'react';
import x from './sakina.module.css';
import { Empty, PhoneStage, Sheet, TabBar, arCount, gDate, hijri, sar, timeLabel, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';

const PAGES = ['today', 'breathe', 'journal', 'sessions', 'trends'] as const;
type Page = (typeof PAGES)[number];

const VAT = 0.15;

/* ───────── types and fixed data ───────── */
type Mood = 1 | 2 | 3 | 4 | 5;
interface Checkin {
  mood: Mood;
  factors: string[];
  note: string;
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
  cancelled: boolean;
}
interface BreathLog {
  id: string;
  date: string;
  seconds: number;
  technique: string;
}

const MOODS: { id: Mood; label: string; line: string }[] = [
  { id: 1, label: 'مثقل', line: 'يوم ثقيل. لا بأس أن تمرّ به ببطء.' },
  { id: 2, label: 'متعب', line: 'طاقتك منخفضة. خذ ما تحتاجه من راحة.' },
  { id: 3, label: 'عادي', line: 'يوم متوازن، لا عالٍ ولا منخفض.' },
  { id: 4, label: 'هادئ', line: 'سماؤك صافية إلا قليلاً.' },
  { id: 5, label: 'مشرق', line: 'يوم مشرق. دوّن ما صنعه.' },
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
  hue: string;
  bio: string;
  slots: number[];
  offDay: number;
}
const THERAPISTS: Therapist[] = [
  { id: 'noura', name: 'نورة العتيبي', role: 'أخصائية نفسية', city: 'الرياض', focus: ['القلق', 'ضغط العمل'], price: 280, minutes: 50, hue: '#4a6fa5', bio: 'تعمل على أدوات عملية يومية للتعامل مع التوتر، بجلسات منظمة وهدف واضح لكل أسبوع.', slots: [600, 750, 1020, 1140], offDay: 5 },
  { id: 'faisal', name: 'فيصل الشهري', role: 'مرشد أسري', city: 'جدة', focus: ['العلاقات', 'الأسرة'], price: 240, minutes: 45, hue: '#7a5c8e', bio: 'يساعد على فهم أنماط الحوار داخل البيت وبناء حدود مريحة للجميع.', slots: [960, 1080, 1200], offDay: 6 },
  { id: 'reem', name: 'ريم الدوسري', role: 'أخصائية نفسية', city: 'الدمام', focus: ['النوم', 'القلق'], price: 260, minutes: 50, hue: '#3f7d78', bio: 'تهتم بعادات النوم والروتين المسائي وأثرهما على المزاج خلال اليوم.', slots: [540, 660, 870, 1050], offDay: 5 },
  { id: 'majed', name: 'ماجد القحطاني', role: 'مرشد مهني ونفسي', city: 'أبها', focus: ['ضغط العمل', 'الثقة بالنفس'], price: 220, minutes: 45, hue: '#9a6244', bio: 'جلسات قصيرة التركيز لمن يمر بمنعطف دراسي أو وظيفي.', slots: [480, 1110, 1230], offDay: 0 },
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
  const moods: Mood[] = [3, 4, 2, 3, 4, 5, 3, 2, 2, 3, 4, 4, 5];
  const factors = [['العمل'], ['النوم', 'العائلة'], ['العمل', 'المال'], ['الصحة'], ['الحركة', 'الأصدقاء'], ['العائلة', 'وقت لنفسي'], ['العمل', 'النوم'], ['العمل'], ['النوم', 'الصحة'], ['الحركة'], ['وقت لنفسي', 'النوم'], ['الأصدقاء'], ['الحركة', 'العائلة']];
  return Object.fromEntries(moods.map((mood, i) => [addDays(todayIso(), i - moods.length), { mood, factors: factors[i], note: '' }]));
}
function seedEntries(): Entry[] {
  return [
    { id: 'e1', date: addDays(todayIso(), -1), mood: 5, title: 'مشي بعد المغرب', body: 'خرجت مع أختي للممشى القريب. تكلمنا عن أشياء صغيرة، ورجعت وأنا أخف مما خرجت.' },
    { id: 'e2', date: addDays(todayIso(), -5), mood: 2, title: 'اجتماع طال', body: 'تراكمت المهام ولم أقل إنني لا أستطيع استلام المزيد. أريد أن أتدرب على هذه الجملة.' },
    { id: 'e3', date: addDays(todayIso(), -9), mood: 3, title: 'نوم متقطع', body: 'صحوت مرتين. سأترك الهاتف خارج الغرفة هذا الأسبوع وألاحظ الفرق.' },
  ];
}
function seedSessions(): Session[] {
  return [
    { id: 'S-1', therapist: 'noura', date: addDays(todayIso(), 3), time: 1020, mode: 'video', note: 'متابعة خطة التعامل مع ضغط العمل', cancelled: false },
    { id: 'S-0', therapist: 'noura', date: addDays(todayIso(), -11), time: 1020, mode: 'video', note: 'جلسة تعارف', cancelled: false },
  ];
}
function seedBreaths(): BreathLog[] {
  return [
    { id: 'b1', date: addDays(todayIso(), -1), seconds: 180, technique: 'calm' },
    { id: 'b2', date: addDays(todayIso(), -3), seconds: 300, technique: 'box' },
    { id: 'b3', date: addDays(todayIso(), -6), seconds: 120, technique: 'even' },
  ];
}

const weekday = (iso: string) => gDate(iso, { weekday: 'short' });
const dayNum = (iso: string) => gDate(iso, { day: 'numeric' });
const minutesText = (sec: number) => arCount(Math.max(1, Math.round(sec / 60)), 'دقيقة واحدة', 'دقيقتان', 'دقائق', 'دقيقة');
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function streakOf(checkins: Checkins) {
  let day = todayIso();
  if (!checkins[day]) day = addDays(day, -1);
  let n = 0;
  while (checkins[day]) {
    n++;
    day = addDays(day, -1);
  }
  return n;
}

/* ───────── drawings ───────── */
function Sky({ mood, size = 44 }: { mood: Mood; size?: number }) {
  const cloud = 'M13 34a7 7 0 0 1 1-14 10 10 0 0 1 19-1 7.5 7.5 0 0 1 1 15z';
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      {mood >= 4 && <g transform={mood === 4 ? 'translate(7 -6)' : undefined}><circle cx="24" cy="24" r="9" /><path d="M24 7v4M24 37v4M7 24h4M37 24h4M12 12l3 3M33 33l3 3M36 12l-3 3M15 33l-3 3" /></g>}
      {mood === 4 && <path className={x.cloudFill} d="M9 40a6 6 0 0 1 1-12 8 8 0 0 1 15-1 6.500 6.500 0 0 1 1 13z" />}
      {mood <= 3 && <path d={cloud} />}
      {mood === 3 && <path d="M12 41h24" />}
      {mood === 2 && <path d="M17 39l-2 4M25 39l-2 4M33 39l-2 4" />}
      {mood === 1 && <path d="M25 34l-5 7h7l-4 6M14 39l-2 4M35 39l-2 4" />}
    </svg>
  );
}

function Portrait({ t, size = 52 }: { t: Therapist; size?: number }) {
  return (
    <span className={x.portrait} style={{ '--hue': t.hue, width: size, height: size } as CSSProperties} aria-hidden="true">{t.name[0]}</span>
  );
}

/* ───────── today ───────── */
function Today({ checkins, sessions, onSave, href, go }: {
  checkins: Checkins;
  sessions: Session[];
  onSave: (c: Checkin) => void;
  href: (p: Page, param?: string) => string;
  go: (p: Page, param?: string) => void;
}) {
  const today = todayIso();
  const saved = checkins[today];
  const [editing, setEditing] = useState(!saved);
  const [mood, setMood] = useState<Mood | null>(saved?.mood ?? null);
  const [factors, setFactors] = useState<string[]>(saved?.factors ?? []);
  const [note, setNote] = useState(saved?.note ?? '');
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const next = upcoming(sessions)[0];
  const streak = streakOf(checkins);
  const shown = editing ? mood : (saved?.mood ?? null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!mood) {
      setError('اختر وصفاً لمزاجك أولاً.');
      return;
    }
    run(() => {
      onSave({ mood, factors, note: note.trim() });
      setEditing(false);
    }, 500);
  };

  return (
    <div className={x.page}>
      <header className={x.sky} data-mood={shown ?? 0}>
        <p className={x.date}>{gDate(today, { weekday: 'long', day: 'numeric', month: 'long' })}، {hijri(today)}</p>
        <h1>{editing ? 'كيف سماؤك اليوم؟' : `سماؤك اليوم: ${moodOf(saved?.mood ?? 3).label}`}</h1>
        <p>{shown ? moodOf(shown).line : 'دقيقة واحدة تكفي لتسجيل حالك.'}</p>
        {streak > 0 && <p className={x.streak}>تسجيلك متواصل منذ {arCount(streak, 'يوم', 'يومين', 'أيام', 'يوماً')}</p>}
      </header>

      {editing ? (
        <form className={x.block} onSubmit={submit} noValidate>
          <fieldset className={x.moods}>
            <legend className={x.legend}>المزاج</legend>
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
                <Sky mood={m.id} size={38} />
                <span>{m.label}</span>
              </button>
            ))}
          </fieldset>
          {error && <p className={x.error} role="alert">{error}</p>}
          <fieldset className={x.chips}>
            <legend className={x.legend}>ما الذي أثّر فيه؟ (اختياري)</legend>
            {FACTORS.map((f) => {
              const on = factors.includes(f);
              return (
                <button key={f} type="button" aria-pressed={on} onClick={() => setFactors(on ? factors.filter((v) => v !== f) : [...factors, f])}>{on && <Icon name="check" size={14} />}{f}</button>
              );
            })}
          </fieldset>
          <label className={s.field}>
            <span>ملاحظة قصيرة (اختياري)</span>
            <input className={s.input} value={note} maxLength={120} onChange={(e) => setNote(e.target.value)} placeholder="مثلاً: نمت جيداً" />
          </label>
          <button type="submit" className={`${s.btnPrimary} ${x.wide}`} disabled={pending}>{pending ? 'يجري الحفظ…' : 'احفظ مزاج اليوم'}</button>
        </form>
      ) : (
        <section className={x.block} aria-label="تسجيل اليوم">
          {saved && saved.factors.length > 0 && <p className={x.muted}>أثّر فيه: {saved.factors.join('، ')}</p>}
          {saved?.note && <p className={x.quote}>{saved.note}</p>}
          <div className={x.actions}>
            <button type="button" className={s.btn} onClick={() => setEditing(true)}><Icon name="edit" size={16} /> عدّل التسجيل</button>
            <Link to={href('trends')} go={() => go('trends')} className={s.btn}>اتجاه الأسبوع <Icon name="arrowL" size={16} /></Link>
          </div>
        </section>
      )}

      <Link to={href('breathe')} go={() => go('breathe')} className={x.breatheCard}>
        <span className={x.miniOrb} aria-hidden="true" />
        <span><strong>تنفّس قليلاً</strong><small>تمرين من دقيقة إلى خمس دقائق</small></span>
        <Icon name="chevL" />
      </Link>

      <section className={x.block}>
        <h2>جلستك القادمة</h2>
        {next ? (
          <Link to={href('sessions')} go={() => go('sessions')} className={x.row}>
            <Portrait t={therapistById(next.therapist) ?? THERAPISTS[0]} size={44} />
            <span className={x.rowText}>
              <strong>{therapistById(next.therapist)?.name}</strong>
              <small>{gDate(next.date, { weekday: 'long', day: 'numeric', month: 'long' })}، {timeLabel(next.time)}</small>
            </span>
            <Icon name="chevL" />
          </Link>
        ) : (
          <p className={x.muted}>
            لا توجد جلسة محجوزة.{' '}
            <Link to={href('sessions')} go={() => go('sessions')}>تصفّح المختصين</Link>
          </p>
        )}
      </section>

      <p className={x.disclaimer}>سكينة تطبيق تجريبي للعافية اليومية، وليس تشخيصاً ولا بديلاً عن الاستشارة المتخصصة. في الحالات الطارئة تواصل مع خدمات الطوارئ.</p>
    </div>
  );
}

const upcoming = (list: Session[]) =>
  list.filter((v) => !v.cancelled && v.date >= todayIso()).sort((a, b) => a.date.localeCompare(b.date) || a.time - b.time);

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
  const ring = 2 * Math.PI * 138;
  const progress = status === 'done' ? 1 : Math.min(1, tenths / total);
  const remain = Math.max(0, Math.ceil((total - tenths) / 10));

  const finish = () => {
    const seconds = Math.floor(tenths / 10);
    if (seconds >= 30) onLog(seconds, tech.id);
    setStatus('idle');
    setTenths(0);
  };
  const start = () => {
    if (status !== 'paused') setTenths(0);
    setStatus('running');
  };

  return (
    <div className={x.page}>
      <header className={x.head}><h1>تنفّس</h1><p>اتبع الدائرة: تتسع مع الشهيق وتنكمش مع الزفير. توقف متى شعرت بعدم الارتياح.</p></header>

      <div className={x.stage}>
        <svg className={x.ring} viewBox="0 0 300 300" aria-hidden="true">
          <circle cx="150" cy="150" r="138" />
          <circle cx="150" cy="150" r="138" strokeDasharray={ring} strokeDashoffset={ring * (1 - progress)} />
        </svg>
        <div className={x.orb} style={{ transform: `scale(${scale})` }} aria-hidden="true"><i /><i /></div>
        <div className={x.orbText}>
          <strong aria-live="polite">{active ? PHASES[phase.index] : status === 'done' ? 'أحسنت' : 'جاهز؟'}</strong>
          <span className={s.num}>{active ? phase.left : status === 'done' ? '' : `${length}:00`}</span>
        </div>
      </div>

      <p className={x.remain}>
        {active ? (
          <>
            المتبقي <span className={s.num}>{`${Math.floor(remain / 60)}:${String(remain % 60).padStart(2, '0')}`}</span>
            {status === 'paused' && '، التمرين متوقف مؤقتاً'}
          </>
        ) : status === 'done' ? (
          'حُفظ التمرين في سجلك.'
        ) : (
          tech.about
        )}
      </p>

      <div className={x.actions}>
        {status === 'running' ? (
          <button type="button" className={s.btnPrimary} onClick={() => setStatus('paused')}><Icon name="pause" size={16} /> إيقاف مؤقت</button>
        ) : (
          <button type="button" className={s.btnPrimary} onClick={start}><Icon name="play" size={16} /> {status === 'paused' ? 'أكمل' : status === 'done' ? 'أعد التمرين' : 'ابدأ'}</button>
        )}
        {active && <button type="button" className={s.btn} onClick={finish}><Icon name="stop" size={16} /> أنهِ</button>}
      </div>

      <fieldset className={x.techs} disabled={active}>
        <legend className={x.legend}>النمط</legend>
        {TECHNIQUES.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-pressed={techId === t.id}
            onClick={() => {
              setTechId(t.id);
              setStatus('idle');
              setTenths(0);
            }}
          >
            <strong>{t.name}</strong>
            <small dir="ltr">{t.pattern.filter(Boolean).join(' - ')}</small>
          </button>
        ))}
      </fieldset>
      <fieldset className={x.chips} disabled={active}>
        <legend className={x.legend}>المدة</legend>
        {LENGTHS.map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={length === m}
            onClick={() => {
              setLength(m);
              setStatus('idle');
              setTenths(0);
            }}
          >
            {minutesText(m * 60)}
          </button>
        ))}
      </fieldset>

      <section className={x.block}>
        <h2>آخر تمارينك</h2>
        {logs.length === 0 ? (
          <Empty icon="activity" title="لا توجد تمارين بعد" hint="يظهر هنا كل تمرين تتجاوز مدته 30 ثانية." />
        ) : (
          <ul className={x.log}>
            {logs.slice(0, 4).map((l) => (
              <li key={l.id}><span>{TECHNIQUES.find((t) => t.id === l.technique)?.name}</span><span>{minutesText(l.seconds)}</span><small>{gDate(l.date)}</small></li>
            ))}
          </ul>
        )}
      </section>
    </div>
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
    run(() => onSave({ id: initial?.id ?? uid(), date: initial?.date ?? todayIso(), title: title.trim(), body: body.trim(), mood }), 500);
  };

  return (
    <form className={x.form} onSubmit={submit} noValidate>
      <label className={s.field}>
        <span>العنوان</span>
        <input className={s.input} value={title} maxLength={60} aria-invalid={titleError} onChange={(e) => setTitle(e.target.value)} />
        {titleError && <em className={x.error}>اكتب عنواناً للتدوينة.</em>}
      </label>
      <label className={s.field}>
        <span>ماذا يدور في بالك؟</span>
        <textarea className={s.input} rows={5} value={body} aria-invalid={bodyError} onChange={(e) => setBody(e.target.value)} />
        {bodyError && <em className={x.error}>اكتب 10 أحرف على الأقل.</em>}
      </label>
      <label className={s.field}>
        <span>المزاج</span>
        <select className={s.input} value={mood} onChange={(e) => setMood(Number(e.target.value) as Mood)}>
          {MOODS.map((m) => (
            <option key={m.id} value={m.id}>{m.label}</option>
          ))}
        </select>
      </label>
      <button type="submit" className={`${s.btnPrimary} ${x.wide}`} disabled={pending}>{pending ? 'يجري الحفظ…' : 'احفظ التدوينة'}</button>
    </form>
  );
}

function Journal({ entries, param, href, go, onNew, onEdit, onDelete }: {
  entries: Entry[];
  param: string;
  href: (p: Page, param?: string) => string;
  go: (p: Page, param?: string) => void;
  onNew: () => void;
  onEdit: (e: Entry) => void;
  onDelete: (e: Entry) => void;
}) {
  const [query, setQuery] = useState('');
  const back = (
    <Link to={href('journal')} go={() => go('journal')} className={x.back}><Icon name="arrowR" size={18} /> كل التدوينات</Link>
  );

  if (param) {
    const entry = entries.find((e) => e.id === param);
    if (!entry)
      return (
        <div className={x.page}><h1 className={x.srOnly}>تدوينة غير موجودة</h1><Empty icon="doc" title="هذه التدوينة غير موجودة" hint="ربما حُذفت من قبل." action={back} /></div>
      );
    return (
      <article className={`${x.page} ${x.paper}`}>
        {back}
        <header className={x.entryHead}>
          <span className={x.moodMark} data-mood={entry.mood}><Sky mood={entry.mood} size={34} /></span>
          <div><h1>{entry.title}</h1><p className={x.muted}>{gDate(entry.date, { weekday: 'long', day: 'numeric', month: 'long' })}، المزاج {moodOf(entry.mood).label}</p></div>
        </header>
        <p className={x.body}>{entry.body}</p>
        <div className={x.actions}>
          <button type="button" className={s.btn} onClick={() => onEdit(entry)}><Icon name="edit" size={16} /> تعديل</button>
          <button type="button" className={s.btn} onClick={() => onDelete(entry)}><Icon name="trash" size={16} /> حذف</button>
        </div>
      </article>
    );
  }

  const q = query.trim();
  const list = entries.filter((e) => !q || e.title.includes(q) || e.body.includes(q));
  return (
    <div className={x.page}>
      <header className={x.head}><h1>يومياتي</h1><p>مساحة خاصة، تبقى على جهازك.</p></header>
      <button type="button" className={`${s.btnPrimary} ${x.wide}`} onClick={onNew}><Icon name="plus" size={16} /> تدوينة جديدة</button>
      {entries.length === 0 ? (
        <Empty icon="book" title="دفترك فارغ" hint="ابدأ بسطر واحد عن يومك." />
      ) : (
        <>
          <label className={s.field}>
            <span>ابحث في تدويناتك</span>
            <input type="search" className={s.input} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="كلمة من العنوان أو النص" />
          </label>
          {list.length === 0 ? (
            <Empty
              icon="search"
              title="لا توجد نتائج"
              hint={`لم نجد «${q}» في تدويناتك.`}
              action={
                <button type="button" className={s.btn} onClick={() => setQuery('')}>امسح البحث</button>
              }
            />
          ) : (
            <ul className={x.entries}>
              {list.map((e) => (
                <li key={e.id}>
                  <Link to={href('journal', e.id)} go={() => go('journal', e.id)}>
                    <span className={x.moodMark} data-mood={e.mood}><Sky mood={e.mood} size={28} /></span>
                    <span className={x.rowText}><strong>{e.title}</strong><small>{e.body}</small><small>{gDate(e.date)}، {moodOf(e.mood).label}</small></span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

/* ───────── sessions and booking ───────── */
function Booking({ t, sessions, onBook }: { t: Therapist; sessions: Session[]; onBook: (v: Session) => void }) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(todayIso(), i + 1));
  const freeSlots = (day: string) => {
    const d = new Date(`${day}T00:00:00`).getDay();
    if (d === t.offDay) return [];
    return t.slots.filter((slot, i) => (i + d) % 4 !== 1 && !sessions.some((v) => !v.cancelled && v.date === day && v.time === slot));
  };
  const [day, setDay] = useState(() => days.find((d) => freeSlots(d).length) ?? days[0]);
  const [time, setTime] = useState<number | null>(null);
  const [mode, setMode] = useState<Mode>('video');
  const [phone, setPhone] = useState('');
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const slots = freeSlots(day);
  const phoneOk = /^05\d{8}$/.test(phone);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (time === null || !phoneOk) return;
    run(() => onBook({ id: `S-${uid()}`, therapist: t.id, date: day, time, mode, note: note.trim(), cancelled: false }), 900);
  };

  return (
    <form className={x.form} onSubmit={submit} noValidate>
      <fieldset className={x.days}>
        <legend className={x.legend}>اليوم</legend>
        {days.map((d) => (
          <button
            key={d}
            type="button"
            aria-pressed={d === day}
            aria-label={gDate(d, { weekday: 'long', day: 'numeric', month: 'long' })}
            disabled={!freeSlots(d).length}
            onClick={() => {
              setDay(d);
              setTime(null);
            }}
          >
            <small>{weekday(d)}</small>
            <strong>{dayNum(d)}</strong>
          </button>
        ))}
      </fieldset>
      <fieldset className={x.chips}>
        <legend className={x.legend}>الوقت (بتوقيت الرياض)</legend>
        {slots.length === 0 && <p className={x.muted}>لا توجد مواعيد متاحة هذا اليوم.</p>}
        {slots.map((slot) => (
          <button key={slot} type="button" aria-pressed={slot === time} onClick={() => setTime(slot)}>{timeLabel(slot)}</button>
        ))}
      </fieldset>
      {tried && time === null && <p className={x.error}>اختر وقتاً للجلسة.</p>}
      <fieldset className={x.chips}>
        <legend className={x.legend}>طريقة الجلسة</legend>
        {MODES.map((m) => (
          <button key={m.id} type="button" aria-pressed={mode === m.id} onClick={() => setMode(m.id)}><Icon name={m.icon} size={16} />{m.label}</button>
        ))}
      </fieldset>
      <label className={s.field}>
        <span>رقم الجوال للتذكير</span>
        <input className={s.input} type="tel" inputMode="numeric" dir="ltr" value={phone} maxLength={10} placeholder="05XXXXXXXX" aria-invalid={tried && !phoneOk} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))} />
        {tried && !phoneOk && <em className={x.error}>أدخل رقماً من 10 خانات يبدأ بـ 05.</em>}
      </label>
      <label className={s.field}><span>ما الذي تود الحديث عنه؟ (اختياري)</span><textarea className={s.input} rows={2} value={note} maxLength={160} onChange={(e) => setNote(e.target.value)} /></label>
      <dl className={x.bill}>
        <div><dt>جلسة {t.minutes} دقيقة</dt><dd>{sar(t.price, 2)}</dd></div>
        <div><dt>ضريبة القيمة المضافة 15%</dt><dd>{sar(t.price * VAT, 2)}</dd></div>
        <div><dt>الإجمالي</dt><dd>{sar(t.price * (1 + VAT), 2)}</dd></div>
      </dl>
      <button type="submit" className={`${s.btnPrimary} ${x.wide}`} disabled={pending || slots.length === 0}>{pending ? 'يجري الحجز…' : 'أكّد الحجز'}</button>
      <p className={x.disclaimer}>حجز تجريبي: لا يُخصم أي مبلغ ولا تُرسل أي رسائل.</p>
    </form>
  );
}

function Sessions({ sessions, param, href, go, onBook, onCancel }: {
  sessions: Session[];
  param: string;
  href: (p: Page, param?: string) => string;
  go: (p: Page, param?: string) => void;
  onBook: (v: Session) => void;
  onCancel: (v: Session) => void;
}) {
  const [topic, setTopic] = useState(TOPICS[0]);
  const back = (
    <Link to={href('sessions')} go={() => go('sessions')} className={x.back}><Icon name="arrowR" size={18} /> كل الجلسات</Link>
  );

  if (param) {
    const t = therapistById(param);
    if (!t)
      return (
        <div className={x.page}><h1 className={x.srOnly}>مختص غير موجود</h1><Empty icon="user" title="لم نجد هذا المختص" hint="تحقق من الرابط أو اختر من القائمة." action={back} /></div>
      );
    return (
      <div className={x.page}>
        {back}
        <header className={x.profile}><Portrait t={t} size={72} /><div><h1>{t.name}</h1><p className={x.muted}>{t.role}، {t.city}</p><p className={x.focus}>{t.focus.join('، ')}</p></div></header>
        <p>{t.bio}</p>
        <Booking key={t.id} t={t} sessions={sessions} onBook={onBook} />
      </div>
    );
  }

  const soon = upcoming(sessions);
  const past = sessions.filter((v) => v.cancelled || v.date < todayIso());
  const shown = THERAPISTS.filter((t) => topic === TOPICS[0] || t.focus.includes(topic));
  return (
    <div className={x.page}>
      <header className={x.head}><h1>الجلسات</h1><p>مواعيدك القادمة ومختصون يمكنك الحجز معهم.</p></header>
      <section className={x.block}>
        <h2>القادمة</h2>
        {soon.length === 0 ? (
          <Empty icon="calendar" title="لا توجد جلسات قادمة" hint="اختر مختصاً من القائمة أدناه." />
        ) : (
          <ul className={x.tickets}>
            {soon.map((v) => {
              const t = therapistById(v.therapist) ?? THERAPISTS[0];
              const m = MODES.find((o) => o.id === v.mode) ?? MODES[0];
              return (
                <li key={v.id}>
                  <div className={x.when}><small>{weekday(v.date)}</small><strong>{dayNum(v.date)}</strong></div>
                  <div className={x.rowText}>
                    <strong>{t.name}</strong>
                    <small>{gDate(v.date)}، {timeLabel(v.time)}</small>
                    <small><Icon name={m.icon} size={13} /> {m.label}</small>
                    {v.note && <small>{v.note}</small>}
                  </div>
                  <button type="button" className={x.iconBtn} aria-label={`إلغاء جلسة ${t.name}`} onClick={() => onCancel(v)}><Icon name="x" size={18} /></button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className={x.block}>
        <h2>المختصون</h2>
        <fieldset className={x.chips}>
          <legend className={x.srOnly}>تصفية حسب الموضوع</legend>
          {TOPICS.map((f) => (
            <button key={f} type="button" aria-pressed={topic === f} onClick={() => setTopic(f)}>{f}</button>
          ))}
        </fieldset>
        <ul className={x.people}>
          {shown.map((t) => (
            <li key={t.id}>
              <Link to={href('sessions', t.id)} go={() => go('sessions', t.id)} className={x.row}>
                <Portrait t={t} />
                <span className={x.rowText}><strong>{t.name}</strong><small>{t.role}، {t.city}</small><small>{t.focus.join('، ')}</small></span>
                <span className={x.price}>{sar(t.price)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {past.length > 0 && (
        <section className={x.block}>
          <h2>السابقة</h2>
          <ul className={x.log}>
            {past.map((v) => (
              <li key={v.id}><span>{therapistById(v.therapist)?.name}</span><span>{v.cancelled ? 'ملغاة' : 'منتهية'}</span><small>{gDate(v.date)}</small></li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/* ───────── trends ───────── */
function Trends({ checkins, logs, href, go }: { checkins: Checkins; logs: BreathLog[]; href: (p: Page) => string; go: (p: Page) => void }) {
  const [week, setWeek] = useState(0);
  const days = Array.from({ length: 7 }, (_, i) => addDays(todayIso(), i - 6 - week * 7));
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
  const summary = marked.length ? days.map((d) => `${weekday(d)}: ${checkins[d] ? moodOf(checkins[d].mood).label : 'بلا تسجيل'}`).join('، ') : 'لا توجد تسجيلات';

  return (
    <div className={x.page}>
      <header className={x.head}><h1>اتجاه الأسبوع</h1><p>من {gDate(days[0])} إلى {gDate(days[6])}</p></header>
      <div className={x.weekSwitch}>
        {[0, 1].map((w) => (
          <button key={w} type="button" aria-pressed={week === w} onClick={() => setWeek(w)}>{w === 0 ? 'آخر 7 أيام' : 'السبعة التي قبلها'}</button>
        ))}
      </div>

      {marked.length === 0 ? (
        <Empty
          icon="chart"
          title="لا توجد تسجيلات في هذه الفترة"
          hint="سجّل مزاجك ليظهر الرسم هنا."
          action={
            <Link to={href('today')} go={() => go('today')} className={s.btnPrimary}>سجّل اليوم</Link>
          }
        />
      ) : (
        <>
          <figure className={x.chart}>
            <svg viewBox="0 0 350 190" role="img" aria-label={`مزاج الأيام السبعة. ${summary}`}>
              {[1, 2, 3, 4, 5].map((v) => (
                <line key={v} className={x.grid} x1="0" x2="350" y1={160 - v * 28} y2={160 - v * 28} />
              ))}
              {days.map((d, i) => {
                const c = checkins[d];
                const cx = 25 + i * 50;
                return (
                  <g key={d}>
                    {c ? (
                      <>
                        <rect className={x.column} data-mood={c.mood} x={cx - 14} y={160 - c.mood * 28} width="28" height={c.mood * 28} rx="14" />
                        <text className={x.value} x={cx} y={160 - c.mood * 28 + 19}>{c.mood}</text>
                      </>
                    ) : (
                      <circle className={x.gap} cx={cx} cy="148" r="11" />
                    )}
                    <text className={x.axis} x={cx} y="182">{weekday(d)}</text>
                  </g>
                );
              })}
            </svg>
            <figcaption>من 1 (مثقل) إلى 5 (مشرق). الدائرة المتقطعة تعني يوماً بلا تسجيل.</figcaption>
          </figure>
          <p className={x.verdict}>
            متوسطك <strong className={s.num}>{average.toFixed(1)}</strong> من 5 خلال {arCount(marked.length, 'يوم مسجل', 'يومين مسجلين', 'أيام مسجلة', 'يوماً مسجلاً')}، وأقرب وصف له «{moodOf(Math.round(average) as Mood).label}».
          </p>
          <section className={x.block}>
            <h2>العوامل ومزاجك</h2>
            {factors.length === 0 ? (
              <p className={x.muted}>أضف عوامل عند التسجيل لتظهر المقارنة.</p>
            ) : (
              <ul className={x.factors}>
                {factors.map((v) => (
                  <li key={v.f}>
                    <span>{v.f}</span>
                    <span className={x.meter} aria-hidden="true"><i style={{ inlineSize: `${(v.avg / 5) * 100}%` }} /></span>
                    <small><span className={s.num}>{v.avg.toFixed(1)}</span>، {arCount(v.count, 'مرة', 'مرتان', 'مرات', 'مرة')}</small>
                  </li>
                ))}
              </ul>
            )}
            <p className={x.disclaimer}>هذه ملاحظات من تسجيلاتك فقط، ولا تعني أن العامل سبب للمزاج.</p>
          </section>
        </>
      )}
      <Link to={href('breathe')} go={() => go('breathe')} className={x.breatheCard}>
        <span className={x.miniOrb} aria-hidden="true" />
        <span><strong>{breath ? `تنفّست ${minutesText(breath)}` : 'لم تتنفس بعد'}</strong><small>خلال هذه الأيام السبعة</small></span>
        <Icon name="chevL" />
      </Link>
    </div>
  );
}

/* ───────── root ───────── */
type Overlay = { kind: 'entry'; entry?: Entry } | { kind: 'delete'; entry: Entry } | { kind: 'cancel'; session: Session } | null;

const TITLES: Record<Page, string> = { today: 'اليوم', breathe: 'تنفّس', journal: 'يومياتي', sessions: 'الجلسات', trends: 'الاتجاه' };

export default function Sakina() {
  const { page, param, go, href } = useRoute('sakina', PAGES, PAGES[0]);
  useTitle(`${TITLES[page]} — سكينة`);
  const [checkins, setCheckins] = usePersisted<Checkins>('sakina:checkins', seedCheckins);
  const [entries, setEntries] = usePersisted<Entry[]>('sakina:entries', seedEntries);
  const [sessions, setSessions] = usePersisted<Session[]>('sakina:sessions', seedSessions);
  const [logs, setLogs] = usePersisted<BreathLog[]>('sakina:breaths', seedBreaths);
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [toast, show] = useToast();
  const close = () => setOverlay(null);

  // stable identity matters: the breathing timer depends on it
  const [logBreath] = useState(() => (seconds: number, technique: string) => {
    setLogs((list) => [{ id: uid(), date: todayIso(), seconds, technique }, ...list]);
  });

  const saveEntry = (entry: Entry) => {
    setEntries((list) => (list.some((e) => e.id === entry.id) ? list.map((e) => (e.id === entry.id ? entry : e)) : [entry, ...list]));
    close();
    show('حُفظت التدوينة');
  };

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      aside={
        <div className={x.brand}><span className={x.brandOrb} aria-hidden="true" /><p className={x.wordmark}>سكينة</p><p>دقائق هادئة لتلاحظ حالك، وتتنفّس، وتطلب المساندة حين تحتاجها.</p></div>
      }
      tabs={
        <TabBar<Page>
          current={page}
          href={(p) => href(p)}
          go={(p) => go(p)}
          items={[
            { id: 'today', label: 'اليوم', icon: 'sun' },
            { id: 'breathe', label: 'تنفّس', icon: 'activity' },
            { id: 'journal', label: 'يومياتي', icon: 'book' },
            { id: 'sessions', label: 'الجلسات', icon: 'calendar' },
            { id: 'trends', label: 'الاتجاه', icon: 'chart' },
          ]}
        />
      }
      overlay={
        <>
          {overlay?.kind === 'entry' && <Sheet title={overlay.entry ? 'تعديل التدوينة' : 'تدوينة جديدة'} onClose={close}><EntryForm initial={overlay.entry} onSave={saveEntry} /></Sheet>}
          {overlay?.kind === 'delete' && (
            <Dialog title="حذف التدوينة؟" onClose={close}>
              <p>ستُحذف «{overlay.entry.title}» نهائياً.</p>
              <div className={x.actions}>
                <button type="button" className={s.btn} onClick={close}>تراجع</button>
                <button
                  type="button"
                  className={s.btnDanger}
                  onClick={() => {
                    setEntries((list) => list.filter((e) => e.id !== overlay.entry.id));
                    close();
                    go('journal');
                    show('حُذفت التدوينة');
                  }}
                >
                  احذف
                </button>
              </div>
            </Dialog>
          )}
          {overlay?.kind === 'cancel' && (
            <Dialog title="إلغاء الجلسة؟" onClose={close}>
              <p>موعد {gDate(overlay.session.date)} الساعة {timeLabel(overlay.session.time)} سيعود متاحاً لغيرك.</p>
              <div className={x.actions}>
                <button type="button" className={s.btn} onClick={close}>أبقِ الموعد</button>
                <button
                  type="button"
                  className={s.btnDanger}
                  onClick={() => {
                    setSessions((list) => list.map((v) => (v.id === overlay.session.id ? { ...v, cancelled: true } : v)));
                    close();
                    show('أُلغيت الجلسة');
                  }}
                >
                  ألغِ الجلسة
                </button>
              </div>
            </Dialog>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      {page === 'today' && (
        <Today
          checkins={checkins}
          sessions={sessions}
          href={href}
          go={go}
          onSave={(c) => {
            setCheckins((all) => ({ ...all, [todayIso()]: c }));
            show('سُجّل مزاج اليوم');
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
          onDelete={(entry) => setOverlay({ kind: 'delete', entry })}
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
            show('حُجزت جلستك');
          }}
        />
      )}
      {page === 'trends' && <Trends checkins={checkins} logs={logs} href={href} go={go} />}
    </PhoneStage>
  );
}
