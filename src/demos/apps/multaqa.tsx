import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import '@fontsource/reem-kufi/700.css';
import { useState, type CSSProperties, type FormEvent } from 'react';
import x from './multaqa.module.css';
import { Empty, PhoneStage, Sheet, TabBar, arCount, gDate, timeLabel, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';

const PAGES = ['agenda', 'session', 'mine', 'people', 'map', 'badge'] as const;
type Page = (typeof PAGES)[number];
type Href = (p: Page, param?: string) => string;
type Go = (p: Page, param?: string) => void;

/* ───────── conference data ───────── */
type TrackId = 'main' | 'tech' | 'design' | 'product' | 'lead';
const TRACKS: Record<TrackId, { label: string; color: string }> = {
  main: { label: 'عامة', color: '#c3b5ff' },
  tech: { label: 'تقنية', color: '#00e5ff' },
  design: { label: 'تصميم', color: '#ff86c8' },
  product: { label: 'منتجات', color: '#ffc857' },
  lead: { label: 'قيادة', color: '#7dffa6' },
};
const TRACK_IDS = Object.keys(TRACKS) as TrackId[];

type RoomId = 'grand' | 'nakheel' | 'waha' | 'lab' | 'court';
const ROOMS: { id: RoomId; name: string; floor: string; hint: string; x: number; y: number; w: number; h: number }[] = [
  { id: 'grand', name: 'القاعة الكبرى', floor: 'الدور الأرضي', hint: 'أمام المدخل الرئيسي مباشرة.', x: 90, y: 14, w: 156, h: 92 },
  { id: 'nakheel', name: 'قاعة النخيل', floor: 'الدور الأرضي', hint: 'يمين مكتب التسجيل، الباب الثاني.', x: 14, y: 14, w: 68, h: 92 },
  { id: 'waha', name: 'قاعة الواحة', floor: 'الدور الأرضي', hint: 'آخر الممر الأيسر.', x: 254, y: 14, w: 72, h: 92 },
  { id: 'lab', name: 'معمل التجارب', floor: 'الدور الأرضي', hint: 'بجوار المصلى والمصاعد.', x: 14, y: 140, w: 110, h: 68 },
  { id: 'court', name: 'ساحة التعارف', floor: 'الدور الأرضي', hint: 'ضيافة وقهوة طوال اليوم.', x: 172, y: 140, w: 154, h: 68 },
];
const roomOf = (id: RoomId) => ROOMS.find((r) => r.id === id) ?? ROOMS[0];
interface Speaker {
  id: string;
  name: string;
  title: string;
  org: string;
  city: string;
  bio: string;
}
const SPEAKERS: Speaker[] = [
  { id: 'noura', name: 'نورة القحطاني', title: 'مديرة تصميم المنتجات', org: 'مختبر سهيل', city: 'الرياض', bio: 'تعمل منذ عشر سنوات على واجهات عربية تقرأ من اليمين دون تنازلات، وتقود فرق التصميم في منتجات الخدمات.' },
  { id: 'faisal', name: 'فيصل الدوسري', title: 'مهندس أنظمة', org: 'منصة رواسي', city: 'الدمام', bio: 'يبني أنظمة موزعة تتحمل ذروة المواسم، ويكتب عن الأعطال بصراحة أكثر من النجاحات.' },
  { id: 'reem', name: 'ريم الغامدي', title: 'باحثة تجربة مستخدم', org: 'استوديو مدار', city: 'جدة', bio: 'تدرس كيف يقرر الناس داخل التطبيقات، وتفضل جلسة ملاحظة واحدة على عشرة استبيانات.' },
  { id: 'abdullah', name: 'عبدالله الشهري', title: 'رئيس المنتج', org: 'شركة أفنان', city: 'أبها', bio: 'ينقل الفرق من قوائم الميزات إلى أسئلة قابلة للقياس، ويحذف أكثر مما يضيف.' },
  { id: 'lama', name: 'لمى العتيبي', title: 'مطورة واجهات', org: 'مختبر سهيل', city: 'الرياض', bio: 'مهتمة بأداء الواجهات وإمكانية الوصول، وتختبر عملها على هواتف قديمة عمداً.' },
  { id: 'sultan', name: 'سلطان المطيري', title: 'مؤسس ومدير تنفيذي', org: 'بيت ثمار', city: 'القصيم', bio: 'أسس ثلاث شركات ناشئة، تعثرت منها اثنتان، ويتحدث عن الدروس بلا تجميل.' },
  { id: 'hind', name: 'هند الزهراني', title: 'قائدة فريق بيانات', org: 'منصة رواسي', city: 'الطائف', bio: 'تحول الأرقام إلى قرارات يفهمها غير المختصين، وتدرب الفرق على قراءة التجارب.' },
];
const speakerOf = (id: string) => SPEAKERS.find((p) => p.id === id);
interface Session {
  id: string;
  day: number;
  start: number;
  end: number;
  track: TrackId;
  room: RoomId;
  title: string;
  desc: string;
  speakers: string[];
}
const T = (h: number, m = 0) => h * 60 + m;
const mk = (id: string, day: number, start: number, end: number, track: TrackId, room: RoomId, title: string, speakers: string[], desc: string): Session => ({ id, day, start, end, track, room, title, speakers, desc });

const SESSIONS: Session[] = [
  mk('open', 0, T(9), T(9, 45), 'main', 'grand', 'الافتتاح: ما الذي نبنيه لعقد قادم', ['sultan'], 'كلمة ترحيب وخارطة الأيام الثلاثة، ثم ثلاثة أسئلة نعود إليها في الختام.'),
  mk('rtl', 0, T(10), T(11), 'design', 'nakheel', 'واجهات عربية من اليمين دون ترقيع', ['noura'], 'نمط عمل يبدأ من الخصائص المنطقية بدل قلب التصميم في آخر المشروع.'),
  mk('peak', 0, T(10, 30), T(11, 30), 'tech', 'waha', 'النجاة من ذروة الموسم', ['faisal'], 'كيف نختبر الحمل قبل أن يختبرنا الجمهور، ومتى نرفض الطلبات بلطف.'),
  mk('metric', 0, T(11, 45), T(12, 30), 'product', 'nakheel', 'مقياس واحد يكفي هذا الربع', ['abdullah'], 'اختيار مقياس يقود القرارات، وكيف تعرف أنه صار يضللك.'),
  mk('a11y', 0, T(13, 30), T(14, 30), 'tech', 'lab', 'ورشة: الوصول يبدأ من لوحة المفاتيح', ['lama'], 'ورشة عملية تنقل نموذجاً كاملاً بلا فأرة. أحضر حاسوبك.'),
  mk('trust', 0, T(14, 45), T(15, 30), 'lead', 'waha', 'الثقة داخل الفريق الموزع', ['hind', 'sultan'], 'حوار مفتوح عن القرارات غير المتزامنة وكيف تبقى واضحة.'),
  mk('listen', 1, T(9, 30), T(10, 15), 'design', 'grand', 'الإصغاء قبل الرسم', ['reem'], 'طرق رخيصة للبحث مع المستخدمين في أسبوع واحد.'),
  mk('offline', 1, T(10, 30), T(11, 30), 'tech', 'lab', 'تطبيقات تعمل بلا شبكة', ['faisal', 'lama'], 'المزامنة المؤجلة وحل التعارضات بأمثلة من الميدان.'),
  mk('pricing', 1, T(11), T(12), 'product', 'waha', 'التسعير كجزء من التصميم', ['abdullah'], 'الصفحة التي يتردد عندها الناس أكثر من غيرها، ولماذا.'),
  mk('hire', 1, T(13), T(14), 'lead', 'nakheel', 'أول عشرة موظفين', ['sultan'], 'من توظف أولاً، ومتى تؤجل التوظيف.'),
  mk('motion', 1, T(14, 15), T(15), 'design', 'nakheel', 'الحركة التي تشرح ولا تزين', ['noura', 'reem'], 'متى تساعد الحركة على الفهم، ومتى تصبح ضجيجاً.'),
  mk('data', 2, T(9, 30), T(10, 30), 'product', 'grand', 'قراءة التجارب دون خداع النفس', ['hind'], 'حجم العينة والإيقاف المبكر وأخطاء شائعة في التفسير.'),
  mk('speed', 2, T(10, 45), T(11, 45), 'tech', 'waha', 'ثانيتان على هاتف قديم', ['lama'], 'ميزانية أداء واقعية، وما تحذفه أولاً.'),
  mk('panel', 2, T(13), T(14), 'main', 'grand', 'الختام: جلسة أسئلة مفتوحة', ['noura', 'faisal', 'abdullah'], 'نعود إلى أسئلة الافتتاح بإجابات جمعناها من الحضور.'),
];
const sessionOf = (id: string) => SESSIONS.find((q) => q.id === id);
const DAY_NAMES = ['اليوم الأول', 'اليوم الثاني', 'اليوم الثالث'];
const dayIso = (d: number) => addDays(todayIso(), d);
const span = (q: Session) => `${timeLabel(q.start)} إلى ${timeLabel(q.end)}`;
const overlaps = (a: Session, b: Session) => a.id !== b.id && a.day === b.day && a.start < b.end && b.start < a.end;
const clashesOf = (q: Session, ids: string[]) => ids.map(sessionOf).filter((o): o is Session => !!o && overlaps(q, o));
const trackStyle = (t: TrackId) => ({ '--track': TRACKS[t].color }) as CSSProperties;

/* ───────── people nearby, questions, profile ───────── */
interface Attendee {
  code: string;
  name: string;
  role: string;
  org: string;
  phone: string;
}
const ATTENDEES: Attendee[] = [
  { code: 'MQ-4821', name: 'تركي السبيعي', role: 'مطور تطبيقات', org: 'بيت ثمار', phone: '0551204821' },
  { code: 'MQ-3177', name: 'أروى الحربي', role: 'مصممة واجهات', org: 'استوديو مدار', phone: '0503913177' },
  { code: 'MQ-9054', name: 'ماجد العنزي', role: 'محلل أعمال', org: 'شركة أفنان', phone: '0564409054' },
  { code: 'MQ-6602', name: 'شهد البقمي', role: 'طالبة حاسب', org: 'جامعة المدينة', phone: '0538716602' },
];
interface Contact {
  code: string;
  note: string;
}
interface Question {
  id: string;
  session: string;
  text: string;
  by: string;
  votes: number;
  order: number;
  mine?: boolean;
}
const q = (id: string, session: string, by: string, votes: number, text: string): Question => ({ id, session, by, votes, text, order: votes % 7 });
const SEED_QUESTIONS: Question[] = [
  q('q1', 'open', 'ماجد', 18, 'ما أكبر افتراض تغير عندكم خلال العام الماضي؟'),
  q('q2', 'rtl', 'أروى', 24, 'كيف تتعاملون مع الرسوم البيانية داخل واجهة من اليمين؟'),
  q('q3', 'rtl', 'تركي', 11, 'هل تقلبون أيقونة التشغيل أيضاً؟'),
  q('q4', 'peak', 'شهد', 9, 'متى يصبح اختبار الحمل أغلى من العطل نفسه؟'),
  q('q5', 'metric', 'ماجد', 7, 'ماذا لو اختلف الفريقان على المقياس؟'),
  q('q6', 'offline', 'تركي', 14, 'من يفوز عند تعديل السجل نفسه من جهازين؟'),
  q('q7', 'panel', 'أروى', 31, 'ما الشيء الذي ستتوقفون عن فعله بعد الملتقى؟'),
];
interface Profile {
  name: string;
  role: string;
  org: string;
  phone: string;
}
const SEED_PROFILE: Profile = { name: 'سارة الشمري', role: 'مهندسة منتجات', org: 'استوديو مدار', phone: '0550183724' };
const MY_CODE = 'MQ-7315';

/** decorative square pattern derived from a string; not a scannable code */
function Glyphs({ seed }: { seed: string }) {
  let h = [...seed].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  const cells: [number, number][] = [];
  for (let r = 0; r < 15; r++)
    for (let c = 0; c < 15; c++) {
      h = (Math.imul(h, 1103515245) + 12345) >>> 0;
      const corner = (r < 5 && (c < 5 || c > 9)) || (r > 9 && c < 5);
      if (!corner && (h >>> 16) % 2 === 0) cells.push([c, r]);
    }
  return (
    <svg viewBox="-1 -1 17 17" role="img" aria-label="رمز زخرفي للعرض فقط، لا يمكن مسحه" className={x.code}>
      <rect x={-1} y={-1} width={17} height={17} rx={1} fill="#fff" />
      {cells.map(([c, r]) => (
        <circle key={`${c}-${r}`} cx={c + 0.5} cy={r + 0.5} r={0.46} fill="#1b1052" />
      ))}
      {[[0, 0], [10, 0], [0, 10]].map(([c, r]) => (
        <g key={`${c}-${r}`}>
          <rect x={c + 0.5} y={r + 0.5} width={4} height={4} rx={1.3} fill="none" stroke="#311b92" strokeWidth={1} />
          <circle cx={c + 2.5} cy={r + 2.5} r={0.9} fill="#1b1052" />
        </g>
      ))}
    </svg>
  );
}

function Initials({ name }: { name: string }) {
  const parts = name.split(' ');
  return (
    <span className={x.initials} aria-hidden="true">
      {parts[0][0]}‌{parts.at(-1)?.[0]}
    </span>
  );
}

function AddButton({ q: item, added, onToggle }: { q: Session; added: boolean; onToggle: (item: Session) => void }) {
  return (
    <button type="button" className={added ? `${x.add} ${x.added}` : x.add} aria-pressed={added} aria-label={added ? `إزالة ${item.title} من جدولي` : `إضافة ${item.title} إلى جدولي`} onClick={() => onToggle(item)}>
      <Icon name={added ? 'check' : 'plus'} size={20} />
    </button>
  );
}

/** the day at a glance: one lane per track, filled blocks are in my schedule */
function Lanes({ day, plan }: { day: number; plan: string[] }) {
  const list = SESSIONS.filter((k) => k.day === day);
  const from = T(9);
  const total = T(16) - from;
  return (
    <div className={x.lanes} role="img" aria-label={`خريطة ${DAY_NAMES[day]}: ${list.length} جلسات موزعة على المسارات، منها ${list.filter((k) => plan.includes(k.id)).length} في جدولك`}>
      {TRACK_IDS.map((t) => (
        <div key={t} className={x.lane} style={trackStyle(t)}>
          {list
            .filter((k) => k.track === t)
            .map((k) => (
              <i key={k.id} className={plan.includes(k.id) ? x.blockOn : x.block} style={{ left: `${((k.start - from) / total) * 100}%`, width: `${((k.end - k.start) / total) * 100}%` }} />
            ))}
        </div>
      ))}
      <div className={x.hours}>
        {[9, 11, 13, 15].map((h) => (
          <span key={h} style={{ left: `${((T(h) - from) / total) * 100}%` }}>
            {h % 12 || 12}
          </span>
        ))}
      </div>
    </div>
  );
}
interface ListProps {
  items: Session[];
  plan: string[];
  href: Href;
  go: Go;
  onToggle: (item: Session) => void;
}
function Timeline({ items, plan, href, go, onToggle }: ListProps) {
  return (
    <ol className={x.timeline}>
      {items.map((k) => {
        const added = plan.includes(k.id);
        const clash = added && clashesOf(k, plan).length > 0;
        return (
          <li key={k.id} className={x.slot} style={trackStyle(k.track)}>
            <div className={x.time}>
              <b>{timeLabel(k.start)}</b>
              <small>{k.end - k.start} دقيقة</small>
            </div>
            <article className={added ? `${x.card} ${x.cardOn}` : x.card}>
              <Link to={href('session', k.id)} go={() => go('session', k.id)} className={x.cardLink}>
                <span className={x.track}>{TRACKS[k.track].label}</span>
                <h3>{k.title}</h3>
                <p>
                  {roomOf(k.room).name}، {k.speakers.map((id) => speakerOf(id)?.name).join(' و')}
                </p>
                {clash && (
                  <span className={x.clash}>
                    <Icon name="alert" size={14} /> تتعارض مع جلسة في جدولك
                  </span>
                )}
              </Link>
              <AddButton q={k} added={added} onToggle={onToggle} />
            </article>
          </li>
        );
      })}
    </ol>
  );
}

/** timelines split under a heading per day */
function DayGroups({ items, ...list }: ListProps) {
  return DAY_NAMES.map((name, d) => {
    const inDay = items.filter((k) => k.day === d);
    return (
      inDay.length > 0 && (
        <section key={name}>
          <h3 className={x.dayTitle}>{name}</h3>
          <Timeline items={inDay} {...list} />
        </section>
      )
    );
  });
}

function DayTabs({ day, onPick }: { day: number; onPick: (d: number) => void }) {
  return (
    <div className={x.days} role="group" aria-label="أيام الملتقى">
      {DAY_NAMES.map((name, i) => (
        <button key={name} type="button" aria-pressed={day === i} onClick={() => onPick(i)}>
          <b>{name}</b>
          <small>{gDate(dayIso(i), { weekday: 'long', day: 'numeric' })}</small>
        </button>
      ))}
    </div>
  );
}

function Back({ to, go, label }: { to: string; go: () => void; label: string }) {
  return (
    <Link to={to} go={go} className={x.back}>
      <Icon name="arrowR" size={18} /> {label}
    </Link>
  );
}

function Missing({ what, to, go }: { what: string; to: string; go: () => void }) {
  return (
    <>
      <h1 className={x.srOnly}>{what}</h1>
      <Empty
        icon="compass"
        title={what}
        hint="ربما تغير الرابط أو لم يعد متاحاً."
        action={
          <Link to={to} go={go} className={`${s.btn} ${x.tall}`}>
            العودة
          </Link>
        }
      />
    </>
  );
}

/* ───────── Q&A ───────── */
function Questions({ session, list, votes, onVote, onAsk, onDelete }: { session: string; list: Question[]; votes: string[]; onVote: (id: string) => void; onAsk: (session: string, text: string) => void; onDelete: (id: string) => void }) {
  const [sort, setSort] = useState<'top' | 'new'>('top');
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const score = (item: Question) => item.votes + (votes.includes(item.id) ? 1 : 0);
  const shown = list.filter((item) => item.session === session).sort((a, b) => (sort === 'top' ? score(b) - score(a) : b.order - a.order));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const value = text.trim();
    if (value.length < 8) {
      setError('اكتب سؤالاً من 8 أحرف على الأقل.');
      return;
    }
    setError('');
    run(() => {
      onAsk(session, value);
      setText('');
    });
  };

  return (
    <section className={x.section} aria-labelledby="mq-qa">
      <div className={x.sectionHead}>
        <h2 id="mq-qa">أسئلة الحضور</h2>
        <div className={x.sort} role="group" aria-label="ترتيب الأسئلة">
          <button type="button" aria-pressed={sort === 'top'} onClick={() => setSort('top')}>
            الأعلى
          </button>
          <button type="button" aria-pressed={sort === 'new'} onClick={() => setSort('new')}>
            الأحدث
          </button>
        </div>
      </div>
      <form onSubmit={submit} noValidate className={x.ask}>
        <label className={s.field}>
          <span>سؤالك للمتحدث ({text.length} من 140)</span>
          <textarea className={s.input} rows={2} maxLength={140} value={text} aria-invalid={!!error} aria-describedby={error ? 'mq-ask-err' : undefined} onChange={(e) => setText(e.target.value)} />
        </label>
        {error && (
          <p id="mq-ask-err" className={x.error} role="alert">
            {error}
          </p>
        )}
        <button type="submit" className={`${s.btnPrimary} ${x.tall}`} disabled={pending}>
          <Icon name="send" size={18} /> {pending ? 'جار الإرسال' : 'أرسل السؤال'}
        </button>
      </form>
      {shown.length === 0 ? (
        <Empty icon="message" title="لا أسئلة بعد" hint="كن أول من يسأل في هذه الجلسة." />
      ) : (
        <ul className={x.questions}>
          {shown.map((item) => (
            <li key={item.id}>
              <button type="button" className={x.vote} aria-pressed={votes.includes(item.id)} aria-label={`تأييد السؤال، ${score(item)} صوت`} onClick={() => onVote(item.id)}>
                <span className={x.chevUp} aria-hidden="true" />
                <b className={s.num}>{score(item)}</b>
              </button>
              <div>
                <p>{item.text}</p>
                <small>{item.mine ? 'سؤالك' : item.by}</small>
              </div>
              {item.mine && (
                <button type="button" className={x.iconBtn} aria-label="حذف سؤالي" onClick={() => onDelete(item.id)}>
                  <Icon name="trash" size={18} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/* ───────── profile sheet ───────── */
function ProfileForm({ value, onSave }: { value: Profile; onSave: (p: Profile) => void }) {
  const [form, setForm] = useState(value);
  const [errors, setErrors] = useState<Partial<Record<keyof Profile, string>>>({});
  const [pending, run] = usePending();
  const fields: { key: keyof Profile; label: string; ltr?: boolean }[] = [
    { key: 'name', label: 'الاسم' },
    { key: 'role', label: 'المسمى' },
    { key: 'org', label: 'الجهة' },
    { key: 'phone', label: 'رقم الجوال', ltr: true },
  ];
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next: Partial<Record<keyof Profile, string>> = {};
    if (form.name.trim().length < 3) next.name = 'اكتب اسمك كما تريد ظهوره على البطاقة.';
    if (!form.role.trim()) next.role = 'المسمى مطلوب.';
    if (!form.org.trim()) next.org = 'الجهة مطلوبة.';
    if (!/^05\d{8}$/.test(form.phone.trim())) next.phone = 'رقم من 10 خانات يبدأ بـ 05.';
    setErrors(next);
    if (Object.keys(next).length === 0) run(() => onSave({ name: form.name.trim(), role: form.role.trim(), org: form.org.trim(), phone: form.phone.trim() }), 500);
  };
  return (
    <form className={x.form} onSubmit={submit} noValidate>
      {fields.map((f) => (
        <label key={f.key} className={s.field}>
          <span>{f.label}</span>
          <input className={s.input} dir={f.ltr ? 'ltr' : undefined} inputMode={f.ltr ? 'numeric' : undefined} value={form[f.key]} aria-invalid={!!errors[f.key]} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />
          {errors[f.key] && (
            <em className={x.error} role="alert">
              {errors[f.key]}
            </em>
          )}
        </label>
      ))}
      <button type="submit" className={`${s.btnPrimary} ${x.tall}`} disabled={pending}>
        {pending ? 'جار الحفظ' : 'حفظ البطاقة'}
      </button>
    </form>
  );
}

function ExchangeForm({ contacts, onAdd }: { contacts: Contact[]; onAdd: (a: Attendee) => void }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const has = (c: string) => contacts.some((k) => k.code === c);
  const exchange = (value: string) => {
    const found = ATTENDEES.find((a) => a.code === value);
    if (!found) return setError(value === MY_CODE ? 'هذا رمز بطاقتك أنت.' : 'لا يوجد حاضر بهذا الرمز. جرب MQ-4821.');
    if (has(value)) return setError('بطاقته محفوظة لديك من قبل.');
    setError('');
    run(() => {
      onAdd(found);
      setCode('');
    });
  };
  const nearby = ATTENDEES.filter((a) => !has(a.code));
  return (
    <div className={x.form}>
      <form
        className={x.codeForm}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          exchange(code.trim().toUpperCase());
        }}
      >
        <label className={s.field}>
          <span>رمز بطاقة الطرف الآخر</span>
          <input className={s.input} dir="ltr" placeholder="MQ-0000" value={code} aria-invalid={!!error} onChange={(e) => setCode(e.target.value)} />
        </label>
        <button type="submit" className={`${s.btnPrimary} ${x.tall}`} disabled={pending}>
          {pending ? 'جار التبادل' : 'تبادل'}
        </button>
      </form>
      {error && (
        <p className={x.error} role="alert">
          {error}
        </p>
      )}
      <h4 className={x.sub}>قريبون منك (محاكاة)</h4>
      {nearby.length === 0 ? (
        <p className={x.muted}>تبادلت البطاقات مع كل من حولك.</p>
      ) : (
        <ul className={x.rows}>
          {nearby.map((a) => (
            <li key={a.code}>
              <Initials name={a.name} />
              <div>
                <b>{a.name}</b>
                <small>{a.role}</small>
              </div>
              <button type="button" className={`${s.btn} ${x.tall}`} disabled={pending} onClick={() => exchange(a.code)}>
                تبادل
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ───────── app ───────── */
export default function Multaqa() {
  const { page, param, go, href } = useRoute('multaqa', PAGES, PAGES[0]);
  const [plan, setPlan] = usePersisted<string[]>('multaqa:plan', ['open', 'rtl', 'peak']);
  const [questions, setQuestions] = usePersisted<Question[]>('multaqa:questions', SEED_QUESTIONS);
  const [votes, setVotes] = usePersisted<string[]>('multaqa:votes', []);
  const [profile, setProfile] = usePersisted<Profile>('multaqa:profile', SEED_PROFILE);
  const [contacts, setContacts] = usePersisted<Contact[]>('multaqa:contacts', [{ code: 'MQ-3177', note: 'مهتمة بتصميم الواجهات العربية' }]);
  const [toast, showToast] = useToast();
  const [day, setDay] = useState(0);
  const [track, setTrack] = useState<TrackId | 'all'>('all');
  const [search, setSearch] = useState('');
  const [clashFor, setClashFor] = useState<Session | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [sheet, setSheet] = useState<'profile' | 'exchange' | null>(null);
  const [undo, setUndo] = useState<{ label: string; plan?: string[]; contacts?: Contact[] } | null>(null);
  const session = page === 'session' ? sessionOf(param) : undefined;
  const speaker = page === 'people' && param ? speakerOf(param) : undefined;
  const titles: Record<Page, string> = { agenda: 'البرنامج', session: session?.title ?? 'الجلسة', mine: 'جدولي', people: speaker?.name ?? 'المتحدثون', map: 'الخريطة', badge: 'بطاقتي' };
  useTitle(`${titles[page]} — ملتقى`);
  const mine = plan
    .map(sessionOf)
    .filter((k): k is Session => !!k)
    .sort((a, b) => a.day - b.day || a.start - b.start);
  const conflicts = mine.flatMap((a, i) => mine.slice(i + 1).filter((b) => overlaps(a, b)).map((b) => [a, b] as const));
  const add = (item: Session) => {
    setPlan((list) => [...list, item.id]);
    setUndo(null);
    showToast('أضيفت إلى جدولك');
  };
  const toggle = (item: Session) => {
    if (plan.includes(item.id)) {
      setUndo({ label: `أزيلت «${item.title}»`, plan });
      setPlan((list) => list.filter((id) => id !== item.id));
    } else if (clashesOf(item, plan).length) {
      setClashFor(item);
    } else add(item);
  };
  const drop = (item: Session) => {
    setUndo({ label: `أزيلت «${item.title}» وحُل التعارض`, plan });
    setPlan((list) => list.filter((id) => id !== item.id));
  };
  const vote = (id: string) => setVotes((v) => (v.includes(id) ? v.filter((k) => k !== id) : [...v, id]));
  const ask = (sessionId: string, text: string) => {
    setQuestions((list) => [...list, { id: uid(), session: sessionId, text, by: profile.name, votes: 0, order: Date.now(), mine: true }]);
    showToast('وصل سؤالك إلى قائمة الجلسة');
  };
  const undoBar = undo && (
    <div className={x.undo} role="status">
      <span>{undo.label}</span>
      <button
        type="button"
        onClick={() => {
          if (undo.plan) setPlan(undo.plan);
          if (undo.contacts) setContacts(undo.contacts);
          setUndo(null);
        }}
      >
        تراجع
      </button>
    </div>
  );

  let screen;
  if (page === 'agenda') {
    const items = SESSIONS.filter((k) => k.day === day && (track === 'all' || k.track === track)).sort((a, b) => a.start - b.start);
    screen = (
      <>
        <header className={x.hero}>
          <h1>ملتقى صُنّاع المنتجات</h1>
          <p>
            الرياض، {gDate(dayIso(0))} إلى {gDate(dayIso(2))}
          </p>
          <DayTabs day={day} onPick={setDay} />
          <Lanes day={day} plan={plan} />
        </header>
        <div className={x.filters} role="group" aria-label="تصفية حسب المسار">
          <button type="button" aria-pressed={track === 'all'} onClick={() => setTrack('all')}>
            كل المسارات
          </button>
          {TRACK_IDS.map((t) => (
            <button key={t} type="button" style={trackStyle(t)} aria-pressed={track === t} onClick={() => setTrack(t)}>
              <i aria-hidden="true" />
              {TRACKS[t].label}
            </button>
          ))}
        </div>
        {undoBar}
        {items.length === 0 ? (
          <Empty
            icon="calendar"
            title="لا جلسات لهذا المسار في هذا اليوم"
            action={
              <button type="button" className={`${s.btn} ${x.tall}`} onClick={() => setTrack('all')}>
                عرض كل المسارات
              </button>
            }
          />
        ) : (
          <Timeline items={items} plan={plan} href={href} go={go} onToggle={toggle} />
        )}
      </>
    );
  } else if (page === 'session') {
    if (!session) screen = <Missing what="لم نجد هذه الجلسة" to={href('agenda')} go={() => go('agenda')} />;
    else {
      const added = plan.includes(session.id);
      const clashes = clashesOf(session, plan);
      screen = (
        <>
          <header className={x.sessionHead} style={trackStyle(session.track)}>
            <Back to={href('agenda')} go={() => go('agenda')} label="البرنامج" />
            <span className={x.track}>{TRACKS[session.track].label}</span>
            <h1>{session.title}</h1>
            <p>
              {DAY_NAMES[session.day]}، {span(session)}
            </p>
            <Link to={href('map', session.room)} go={() => go('map', session.room)} className={x.roomLink}>
              <Icon name="pin" size={18} /> {roomOf(session.room).name} على الخريطة
            </Link>
          </header>
          <div className={x.body}>
            <p>{session.desc}</p>
            {clashes.length > 0 && (
              <p className={x.warnBox}>
                <Icon name="alert" size={18} />
                <span>تتعارض في الوقت مع: {clashes.map((c) => c.title).join('، ')}</span>
              </p>
            )}
            <button type="button" className={`${added ? s.btn : s.btnPrimary} ${x.tall}`} aria-pressed={added} onClick={() => toggle(session)}>
              <Icon name={added ? 'check' : 'plus'} size={18} /> {added ? 'في جدولي، اضغط للإزالة' : 'أضف إلى جدولي'}
            </button>
            {undoBar}
          </div>
          <ul className={x.rows}>
            {session.speakers.map((id) => {
              const p = speakerOf(id);
              return (
                p && (
                  <li key={id}>
                    <Link to={href('people', id)} go={() => go('people', id)} className={x.rowLink}>
                      <Initials name={p.name} />
                      <span>
                        <b>{p.name}</b>
                        <small>
                          {p.title}، {p.org}
                        </small>
                      </span>
                      <Icon name="chevL" size={18} />
                    </Link>
                  </li>
                )
              );
            })}
          </ul>
          <Questions key={session.id} session={session.id} list={questions} votes={votes} onVote={vote} onAsk={ask} onDelete={setDeleting} />
        </>
      );
    }
  } else if (page === 'mine') {
    screen = (
      <>
        <header className={x.head}>
          <h1>جدولي</h1>
          <p>{mine.length ? arCount(mine.length, 'جلسة واحدة محفوظة', 'جلستان محفوظتان', 'جلسات محفوظة', 'جلسة محفوظة') : 'لم تضف جلسات بعد'}</p>
        </header>
        {undoBar}
        {conflicts.map(([a, b]) => (
          <section key={`${a.id}-${b.id}`} className={x.conflict} aria-label="تعارض في المواعيد">
            <h2>
              <Icon name="alert" size={18} /> تعارض في {DAY_NAMES[a.day]}
            </h2>
            <p>الجلستان تتداخلان. اختر التي تحضرها.</p>
            {[a, b].map((k) => (
              <button key={k.id} type="button" style={trackStyle(k.track)} onClick={() => drop(k === a ? b : a)}>
                <b>{k.title}</b>
                <small>
                  {span(k)}. احتفظ بهذه
                </small>
              </button>
            ))}
          </section>
        ))}
        {mine.length === 0 ? (
          <Empty
            icon="calendar"
            title="جدولك فارغ"
            hint="أضف الجلسات من البرنامج وسننبهك عند تداخلها."
            action={
              <Link to={href('agenda')} go={() => go('agenda')} className={`${s.btnPrimary} ${x.tall}`}>
                تصفح البرنامج
              </Link>
            }
          />
        ) : (
          DAY_NAMES.map((name, d) => {
            const items = mine.filter((k) => k.day === d);
            return (
              items.length > 0 && (
                <section key={name}>
                  <h2 className={x.dayTitle}>
                    {name} <small>{gDate(dayIso(d), { weekday: 'long', day: 'numeric', month: 'long' })}</small>
                  </h2>
                  <Timeline items={items} plan={plan} href={href} go={go} onToggle={toggle} />
                </section>
              )
            );
          })
        )}
      </>
    );
  } else if (page === 'people') {
    if (param && !speaker) screen = <Missing what="لم نجد هذا المتحدث" to={href('people')} go={() => go('people')} />;
    else if (speaker) {
      screen = (
        <>
          <header className={x.profile}>
            <Back to={href('people')} go={() => go('people')} label="المتحدثون" />
            <Initials name={speaker.name} />
            <h1>{speaker.name}</h1>
            <p>
              {speaker.title}، {speaker.org}، {speaker.city}
            </p>
          </header>
          <div className={x.body}>
            <p>{speaker.bio}</p>
            {undoBar}
          </div>
          <h2 className={x.dayTitle}>الجلسات في الملتقى</h2>
          <DayGroups items={SESSIONS.filter((k) => k.speakers.includes(speaker.id))} plan={plan} href={href} go={go} onToggle={toggle} />
        </>
      );
    } else {
      const term = search.trim();
      const found = SPEAKERS.filter((p) => `${p.name} ${p.title} ${p.org} ${p.city}`.includes(term));
      screen = (
        <>
          <header className={x.head}>
            <h1>المتحدثون</h1>
            <label className={s.field}>
              <span>ابحث بالاسم أو الجهة أو المدينة</span>
              <input type="search" className={s.input} value={search} onChange={(e) => setSearch(e.target.value)} />
            </label>
          </header>
          {found.length === 0 ? (
            <Empty
              icon="search"
              title="لا نتائج"
              hint={`لا يوجد متحدث يطابق «${term}».`}
              action={
                <button type="button" className={`${s.btn} ${x.tall}`} onClick={() => setSearch('')}>
                  مسح البحث
                </button>
              }
            />
          ) : (
            <ul className={x.people}>
              {found.map((p) => (
                <li key={p.id}>
                  <Link to={href('people', p.id)} go={() => go('people', p.id)} className={x.person}>
                    <Initials name={p.name} />
                    <b>{p.name}</b>
                    <small>{p.title}</small>
                    <span className={x.dots} aria-hidden="true">
                      {SESSIONS.filter((k) => k.speakers.includes(p.id)).map((k) => (
                        <i key={k.id} style={trackStyle(k.track)} />
                      ))}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      );
    }
  } else if (page === 'map') {
    const room = ROOMS.find((r) => r.id === param);
    if (param && !room) screen = <Missing what="لم نجد هذه القاعة" to={href('map')} go={() => go('map')} />;
    else {
      const current = room ?? ROOMS[0];
      const here = SESSIONS.filter((k) => k.room === current.id).sort((a, b) => a.day - b.day || a.start - b.start);
      screen = (
        <>
          <header className={x.head}>
            <h1>خريطة المكان</h1>
            <p>مركز المؤتمرات (مكان افتراضي)</p>
          </header>
          <svg className={x.map} viewBox="0 0 340 250" role="img" aria-label={`مخطط المركز، القاعة المحددة: ${current.name}`}>
            {ROOMS.map((r) => (
              <g key={r.id} className={r.id === current.id ? x.roomOn : x.room} onClick={() => go('map', r.id)}>
                <rect x={r.x} y={r.y} width={r.w} height={r.h} rx={r.id === 'court' ? 34 : 10} />
                <text x={r.x + r.w / 2} y={r.y + r.h / 2 + 4} textAnchor="middle" direction="rtl">
                  {r.name.replace(/^(قاعة|معمل|ساحة) /, '')}
                </text>
              </g>
            ))}
            <path className={x.route} d={`M148 236 V123 H${current.x + current.w / 2} V${current.y > 100 ? current.y : current.y + current.h}`} />
            <circle className={x.here} cx={148} cy={236} r={6} />
            <text className={x.entry} x={160} y={240} textAnchor="end" direction="rtl">
              المدخل
            </text>
          </svg>
          <div className={x.filters} role="group" aria-label="اختر القاعة">
            {ROOMS.map((r) => (
              <button key={r.id} type="button" aria-pressed={r.id === current.id} onClick={() => go('map', r.id)}>
                {r.name}
              </button>
            ))}
          </div>
          <div className={x.body}>
            <h2>{current.name}</h2>
            <p>
              {current.floor}. {current.hint}
            </p>
            {undoBar}
          </div>
          {here.length === 0 ? (
            <Empty icon="users" title="لا جلسات مجدولة هنا" hint="الساحة مخصصة للتعارف وتبادل البطاقات." />
          ) : (
            <DayGroups items={here} plan={plan} href={href} go={go} onToggle={toggle} />
          )}
        </>
      );
    }
  } else {
    screen = (
      <>
        <header className={x.head}>
          <h1>بطاقتي</h1>
          <p>اعرضها عند الدخول أو للتعارف.</p>
        </header>
        <div className={x.badgeWrap}>
          <span className={x.lanyard} aria-hidden="true" />
          <article className={x.badge}>
            <span className={x.badgeKind}>حضور</span>
            <h2>{profile.name}</h2>
            <p>
              {profile.role}، {profile.org}
            </p>
            <Glyphs seed={`${MY_CODE}${profile.name}`} />
            <b className={s.num}>{MY_CODE}</b>
            <small>رمز زخرفي للعرض فقط</small>
          </article>
        </div>
        <div className={x.actions}>
          <button type="button" className={`${s.btnPrimary} ${x.tall}`} onClick={() => setSheet('exchange')}>
            <Icon name="swap" size={18} /> تبادل بطاقة
          </button>
          <button type="button" className={`${s.btn} ${x.tall}`} onClick={() => setSheet('profile')}>
            <Icon name="edit" size={18} /> تعديل
          </button>
        </div>
        <section className={x.section} aria-labelledby="mq-contacts">
          <div className={x.sectionHead}>
            <h2 id="mq-contacts">معارفي</h2>
            <span className={s.num}>{contacts.length}</span>
          </div>
          {undoBar}
          {contacts.length === 0 ? (
            <Empty icon="users" title="لا بطاقات بعد" hint="تبادل بطاقتك مع من تلتقيه ليظهر هنا." />
          ) : (
            <ul className={x.contacts}>
              {contacts.map((c) => {
                const a = ATTENDEES.find((p) => p.code === c.code);
                return (
                  a && (
                    <li key={c.code}>
                      <Initials name={a.name} />
                      <div>
                        <b>{a.name}</b>
                        <small>
                          {a.role}، {a.org}
                        </small>
                        <small className={s.num}>{a.phone}</small>
                      </div>
                      <button
                        type="button"
                        className={x.iconBtn}
                        aria-label={`حذف بطاقة ${a.name}`}
                        onClick={() => {
                          setUndo({ label: `حُذفت بطاقة ${a.name}`, contacts });
                          setContacts((list) => list.filter((k) => k.code !== c.code));
                        }}
                      >
                        <Icon name="trash" size={18} />
                      </button>
                      <input className={`${s.input} ${x.note}`} aria-label={`ملاحظة عن ${a.name}`} placeholder="أضف ملاحظة لتتذكره" maxLength={80} value={c.note} onChange={(e) => { setUndo((u) => (u?.contacts ? null : u)); setContacts((list) => list.map((k) => (k.code === c.code ? { ...k, note: e.target.value } : k))); }} />
                    </li>
                  )
                );
              })}
            </ul>
          )}
        </section>
      </>
    );
  }

  const tab: Page = page === 'session' ? 'agenda' : page;

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      aside={
        <div className={x.aside}>
          <p className={x.wordmark}>ملتقى</p>
          <p>ثلاثة أيام، خمسة مسارات، وجدول شخصي ينبهك قبل أن تحجز جلستين في الساعة نفسها.</p>
          <ul>
            {TRACK_IDS.map((t) => (
              <li key={t} style={trackStyle(t)}>
                {TRACKS[t].label}
              </li>
            ))}
          </ul>
        </div>
      }
      tabs={
        <TabBar<Page>
          current={tab}
          href={href}
          go={(p) => {
            setUndo(null);
            go(p);
          }}
          items={[
            { id: 'agenda', label: 'البرنامج', icon: 'calendar' },
            { id: 'mine', label: 'جدولي', icon: 'check', count: conflicts.length },
            { id: 'people', label: 'المتحدثون', icon: 'users' },
            { id: 'map', label: 'الخريطة', icon: 'map' },
            { id: 'badge', label: 'بطاقتي', icon: 'card' },
          ]}
        />
      }
      overlay={
        <>
          {clashFor && (
            <Dialog title="تعارض في المواعيد" onClose={() => setClashFor(null)}>
              <p className={x.dialogText}>
                «{clashFor.title}» تتداخل مع: {clashesOf(clashFor, plan).map((c) => `«${c.title}»`).join('، ')}
              </p>
              <div className={x.dialogActions}>
                <button
                  type="button"
                  className={`${s.btnPrimary} ${x.tall}`}
                  onClick={() => {
                    const gone = clashesOf(clashFor, plan).map((c) => c.id);
                    setUndo({ label: 'استبدلت الجلسة في جدولك', plan });
                    setPlan((list) => [...list.filter((id) => !gone.includes(id)), clashFor.id]);
                    setClashFor(null);
                  }}
                >
                  استبدل
                </button>
                <button
                  type="button"
                  className={`${s.btn} ${x.tall}`}
                  onClick={() => {
                    add(clashFor);
                    setClashFor(null);
                  }}
                >
                  أبق الاثنتين
                </button>
                <button type="button" className={`${s.btn} ${x.tall}`} onClick={() => setClashFor(null)}>
                  إلغاء
                </button>
              </div>
            </Dialog>
          )}
          {deleting && (
            <Dialog title="حذف سؤالك؟" onClose={() => setDeleting(null)}>
              <p className={x.dialogText}>سيختفي السؤال من قائمة الجلسة.</p>
              <div className={x.dialogActions}>
                <button
                  type="button"
                  className={`${s.btnDanger} ${x.tall}`}
                  onClick={() => {
                    setQuestions((list) => list.filter((k) => k.id !== deleting));
                    setDeleting(null);
                    showToast('حُذف السؤال');
                  }}
                >
                  حذف
                </button>
                <button type="button" className={`${s.btn} ${x.tall}`} onClick={() => setDeleting(null)}>
                  إلغاء
                </button>
              </div>
            </Dialog>
          )}
          {sheet === 'profile' && (
            <Sheet title="تعديل البطاقة" onClose={() => setSheet(null)}>
              <ProfileForm
                value={profile}
                onSave={(p) => {
                  setProfile(p);
                  setSheet(null);
                  showToast('حُفظت بطاقتك');
                }}
              />
            </Sheet>
          )}
          {sheet === 'exchange' && (
            <Sheet title="تبادل البطاقات" onClose={() => setSheet(null)}>
              <ExchangeForm
                contacts={contacts}
                onAdd={(a) => {
                  setContacts((list) => [{ code: a.code, note: '' }, ...list]);
                  setUndo(null);
                  showToast(`حُفظت بطاقة ${a.name}`);
                }}
              />
            </Sheet>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      {screen}
    </PhoneStage>
  );
}
