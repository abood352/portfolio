import '@fontsource/baloo-bhaijaan-2/400.css';
import '@fontsource/baloo-bhaijaan-2/600.css';
import '@fontsource/baloo-bhaijaan-2/700.css';
import '@fontsource/el-messiri/700.css';
import { useEffect, useState, type FormEvent, type InputHTMLAttributes } from 'react';
import x from './umuma.module.css';
import { Empty, PhoneStage, Sheet, TabBar, arCount, gDate, hijri, timeLabel, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, daysBetween, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';

const PAGES = ['home', 'week', 'care', 'count', 'bag', 'setup'] as const;
type Page = (typeof PAGES)[number];
type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;
type Notify = (text: string, tone?: 'ok' | 'err') => void;

const TERM_DAYS = 280;
const WEEKS = 40;
const KICK_GOAL = 10;

/* ───────── week content ───────── */
type FruitKind = 'seed' | 'berry' | 'citrus' | 'avocado' | 'banana' | 'corn' | 'eggplant' | 'coconut' | 'pineapple' | 'melon';
interface Stage {
  from: number;
  fruit: string;
  kind: FruitKind;
  color: string;
  length: string;
  weight: string;
  baby: string;
  mom: string;
}

const STAGES: Stage[] = [
  { from: 1, fruit: 'بذرة سمسم', kind: 'seed', color: '#d9b36c', length: 'أقل من 1 سم', weight: 'أقل من 1 جم', baby: 'البدايات الأولى، وكل شيء ما زال صغيراً جداً.', mom: 'قد لا تشعرين بشيء بعد. سجّلي موعدك الأول.' },
  { from: 8, fruit: 'حبة توت', kind: 'berry', color: '#a3346a', length: 'نحو 2 سم', weight: 'نحو 2 جم', baby: 'تظهر ملامح اليدين والقدمين.', mom: 'الغثيان والتعب شائعان، ووجبات صغيرة متكررة قد تريحك.' },
  { from: 11, fruit: 'حبة ليمون', kind: 'citrus', color: '#f2c531', length: 'نحو 6 سم', weight: 'نحو 25 جم', baby: 'يبدأ بتحريك أطرافه الصغيرة وإن لم تشعري بها.', mom: 'تقترب نهاية الثلث الأول، وقد تعود بعض طاقتك.' },
  { from: 15, fruit: 'حبة أفوكادو', kind: 'avocado', color: '#6d8f3a', length: 'نحو 13 سم', weight: 'نحو 140 جم', baby: 'ملامح الوجه أوضح ويتدرّب على البلع.', mom: 'قد تبدأ الملابس بالضيق. اختاري ما يريحك.' },
  { from: 19, fruit: 'حبة موز', kind: 'banana', color: '#f5cb3d', length: 'نحو 25 سم', weight: 'نحو 320 جم', baby: 'يسمع الأصوات من حوله، وحركاته أصبحت محسوسة.', mom: 'حدّثيه بصوتك، ودوّني أول ركلة تشعرين بها.' },
  { from: 23, fruit: 'كوز ذرة', kind: 'corn', color: '#eab424', length: 'نحو 30 سم', weight: 'نحو 600 جم', baby: 'ينام ويستيقظ في فترات، وبصماته تكوّنت.', mom: 'قد تلاحظين شداً في أسفل الظهر. غيّري وضعية جلوسك.' },
  { from: 27, fruit: 'حبة باذنجان', kind: 'eggplant', color: '#6e3b78', length: 'نحو 37 سم', weight: 'نحو 1 كجم', baby: 'يفتح عينيه ويتفاعل مع الضوء.', mom: 'دخلتِ الثلث الأخير. ابدئي متابعة حركته يومياً.' },
  { from: 31, fruit: 'حبة جوز هند', kind: 'coconut', color: '#8a5a3b', length: 'نحو 43 سم', weight: 'نحو 1.7 كجم', baby: 'يكتسب وزناً بسرعة وتمتلئ خدوده.', mom: 'جهّزي حقيبة المستشفى على مهل.' },
  { from: 34, fruit: 'حبة أناناس', kind: 'pineapple', color: '#e29a22', length: 'نحو 46 سم', weight: 'نحو 2.4 كجم', baby: 'المكان يضيق عليه، وحركته تصير تقلّباً ودفعاً.', mom: 'المواعيد أصبحت أقرب. راجعي خطة الوصول للمستشفى.' },
  { from: 37, fruit: 'حبة شمام', kind: 'melon', color: '#9ec46b', length: 'نحو 50 سم', weight: 'نحو 3.1 كجم', baby: 'اكتمل نموه تقريباً وينتظر موعده.', mom: 'استعدّي، وسجّلي الانقباضات إن بدأت.' },
];
const stageOf = (w: number) => [...STAGES].reverse().find((st) => w >= st.from) ?? STAGES[0];
const trimester = (w: number) => (w < 14 ? 1 : w < 28 ? 2 : 3);
const TRI_NAMES = ['', 'الثلث الأول', 'الثلث الثاني', 'الثلث الثالث'];

function pregnancy(due: string) {
  const today = todayIso();
  const days = TERM_DAYS - daysBetween(today, due);
  const week = Math.min(42, Math.max(1, Math.floor(days / 7)));
  const extra = Math.min(6, Math.max(0, days - week * 7));
  return { days: Math.max(0, days), week, extra, left: Math.max(0, daysBetween(today, due)) };
}
const daysText = (n: number) => arCount(n, 'يوم واحد', 'يومان', 'أيام', 'يوماً');

/* ───────── care data ───────── */
interface Appt {
  id: string;
  title: string;
  doctor: string;
  date: string;
  time: string;
  done: boolean;
}
const seedAppts = (): Appt[] => [
  { id: 'ap-1', title: 'متابعة شهرية', doctor: 'د. ريم العتيبي، عيادة الياسمين', date: addDays(todayIso(), 4), time: '17:30', done: false },
  { id: 'ap-2', title: 'تصوير بالموجات الصوتية', doctor: 'د. هند الشهري، عيادة الياسمين', date: addDays(todayIso(), 25), time: '10:00', done: false },
  { id: 'ap-3', title: 'متابعة شهرية', doctor: 'د. ريم العتيبي، عيادة الياسمين', date: addDays(todayIso(), -24), time: '18:00', done: true },
];

const TESTS: { id: string; tri: number; name: string; when: string }[] = [
  { id: 't-blood', tri: 1, name: 'تحليل دم شامل وفصيلة الدم', when: 'الأسبوع 8 إلى 12' },
  { id: 't-first', tri: 1, name: 'أول تصوير بالموجات الصوتية', when: 'الأسبوع 8 إلى 13' },
  { id: 't-anatomy', tri: 2, name: 'تصوير تفصيلي للجنين', when: 'الأسبوع 18 إلى 22' },
  { id: 't-sugar', tri: 2, name: 'فحص سكر الحمل', when: 'الأسبوع 24 إلى 28' },
  { id: 't-iron', tri: 3, name: 'إعادة فحص الدم والحديد', when: 'الأسبوع 28 إلى 32' },
  { id: 't-swab', tri: 3, name: 'مسحة أواخر الحمل', when: 'الأسبوع 36 إلى 37' },
  { id: 't-position', tri: 3, name: 'التأكد من وضعية الجنين', when: 'الأسبوع 36 إلى 38' },
];

/* ───────── sessions ───────── */
interface KickSession {
  id: string;
  date: string;
  count: number;
  seconds: number;
}
interface KickLive {
  start: number;
  kicks: number;
}
interface Wave {
  id: string;
  start: number;
  seconds: number;
}
const seedKicks = (): KickSession[] => [
  { id: 'k-1', date: addDays(todayIso(), -1), count: 10, seconds: 1460 },
  { id: 'k-2', date: addDays(todayIso(), -2), count: 10, seconds: 2115 },
  { id: 'k-3', date: addDays(todayIso(), -3), count: 8, seconds: 2400 },
];

const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
const wallTime = (ms: number) => {
  const d = new Date(ms);
  return timeLabel(d.getHours() * 60 + d.getMinutes());
};

/* ───────── bag ───────── */
type Group = 'mom' | 'baby' | 'papers';
interface BagItem {
  id: string;
  group: Group;
  name: string;
  custom?: boolean;
}
const GROUPS: { id: Group; label: string }[] = [
  { id: 'mom', label: 'للأم' },
  { id: 'baby', label: 'للمولود' },
  { id: 'papers', label: 'أوراق وأجهزة' },
];
const SEED_BAG: BagItem[] = [
  { id: 'b1', group: 'mom', name: 'ملابس مريحة ومفتوحة من الأمام' },
  { id: 'b2', group: 'mom', name: 'جلال أو عباءة خفيفة' },
  { id: 'b3', group: 'mom', name: 'شبشب وجوارب دافئة' },
  { id: 'b4', group: 'mom', name: 'أدوات العناية الشخصية' },
  { id: 'b5', group: 'baby', name: 'ثلاثة أطقم قطنية' },
  { id: 'b6', group: 'baby', name: 'بطانية خفيفة' },
  { id: 'b7', group: 'baby', name: 'حفاضات مقاس حديثي الولادة' },
  { id: 'b8', group: 'baby', name: 'مقعد السيارة للمولود' },
  { id: 'b9', group: 'papers', name: 'الهوية الوطنية وبطاقة التأمين' },
  { id: 'b10', group: 'papers', name: 'ملف المتابعة ونتائج الفحوصات' },
  { id: 'b11', group: 'papers', name: 'شاحن الجوال' },
];

/* ───────── drawings ───────── */
function Fruit({ kind, color, size = 92, label }: { kind: FruitKind; color: string; size?: number; label?: string }) {
  const leaf = <path d="M50 20c2-12 12-16 22-14-2 11-11 17-22 14Z" fill="#5f9a5a" />;
  const stem = <path d="M50 24c0-7 1-10 4-14" stroke="#6b4a33" strokeWidth="4" fill="none" strokeLinecap="round" />;
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {kind === 'seed' && <path d="M50 30c12 14 16 26 11 34-5 8-17 8-22 0-5-8-1-20 11-34Z" fill={color} />}
      {kind === 'berry' && (
        <>
          {[[40, 40], [60, 40], [32, 56], [50, 56], [68, 56], [40, 72], [60, 72]].map(([cx, cy]) => (
            <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="11" fill={color} stroke="#fff" strokeWidth="1.5" />
          ))}
          {leaf}
        </>
      )}
      {kind === 'citrus' && (
        <>
          <ellipse cx="50" cy="57" rx="32" ry="30" fill={color} />
          {stem}
          {leaf}
        </>
      )}
      {kind === 'avocado' && (
        <>
          <path d="M50 14c11 0 14 16 20 28 16 30 3 48-20 48S14 72 30 42c6-12 9-28 20-28Z" fill={color} />
          <path d="M50 28c7 0 9 11 13 20 10 20 1 34-13 34S27 68 37 48c4-9 6-20 13-20Z" fill="#d8e69a" />
          <circle cx="50" cy="66" r="11" fill="#8a5a3b" />
        </>
      )}
      {kind === 'banana' && (
        <>
          <path d="M22 26c2 30 24 52 62 46-4 16-24 24-44 14C20 76 10 52 16 28Z" fill={color} />
          <path d="M16 29l-1-12 8-1 1 11Z" fill="#6b4a33" />
        </>
      )}
      {kind === 'corn' && (
        <>
          <ellipse cx="50" cy="46" rx="20" ry="36" fill={color} />
          <path d="M34 34h32M31 46h38M33 58h34M43 14v62M57 14v62" stroke="#c98d12" strokeWidth="2" fill="none" />
          <path d="M28 44c-4 26 6 44 22 48-4-18-8-36-22-48ZM72 44c4 26-6 44-22 48 4-18 8-36 22-48Z" fill="#6fa052" />
        </>
      )}
      {kind === 'eggplant' && (
        <>
          <path d="M56 24c14 6 24 30 18 48-6 20-36 24-46 6-8-16 4-26 16-34 6-5 4-17 12-20Z" fill={color} />
          <path d="M44 28c4-12 16-14 26-6-6 2-6 8-12 12 0-6-7-8-14-6ZM58 22l8-12" fill="#4f8a4a" stroke="#4f8a4a" strokeWidth="4" strokeLinejoin="round" />
        </>
      )}
      {kind === 'coconut' && (
        <>
          <circle cx="50" cy="52" r="36" fill={color} />
          <path d="M26 40c6-8 14-13 24-14M24 54c2 6 4 9 8 13" stroke="#b58663" strokeWidth="3" fill="none" strokeLinecap="round" />
          {[[58, 40], [70, 48], [58, 54]].map(([cx, cy]) => (
            <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="4.5" fill="#4b2f20" />
          ))}
        </>
      )}
      {kind === 'pineapple' && (
        <>
          <path d="M50 40 34 14l13 10 3-20 3 20 13-10Z" fill="#4f8a4a" />
          <ellipse cx="50" cy="64" rx="25" ry="31" fill={color} />
          <path d="m30 50 32 40M38 38l37 44M70 50 38 90M62 38 25 82" stroke="#a9660f" strokeWidth="2" fill="none" />
        </>
      )}
      {kind === 'melon' && (
        <>
          <circle cx="50" cy="55" r="37" fill={color} />
          <path d="M50 18c-22 18-22 56 0 74M50 18c22 18 22 56 0 74M14 50c20 12 52 12 72 0" stroke="#f3f6dc" strokeWidth="2.5" fill="none" />
          {stem}
        </>
      )}
    </svg>
  );
}

const arcPoint = (r: number, deg: number) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return `${(150 + r * Math.cos(a)).toFixed(2)} ${(150 + r * Math.sin(a)).toFixed(2)}`;
};

/** the 40-week ring: one arc per week, taller where the trimester changes */
function Ring({ week }: { week: number }) {
  const st = stageOf(week);
  const current = Math.min(week, WEEKS);
  const [mx, my] = arcPoint(130, (current - 0.5) * 9).split(' ');
  return (
    <div className={x.ringBox}>
      <svg viewBox="0 0 300 300" className={x.ring} role="img" aria-label={`الأسبوع ${week} من ${WEEKS}، ${TRI_NAMES[trimester(week)]}`}>
        {Array.from({ length: WEEKS }, (_, i) => {
          const w = i + 1;
          const from = i * 9 + 1.4;
          const to = w * 9 - 1.4;
          return (
            <path
              key={w}
              d={`M ${arcPoint(130, from)} A 130 130 0 0 1 ${arcPoint(130, to)}`}
              className={`${w <= current ? x.segOn : x.segOff} ${x[`tri${trimester(w)}`]}`}
              style={{ animationDelay: `${i * 14}ms` }}
            />
          );
        })}
        {[13, 27].map((w) => (
          <path key={w} d={`M ${arcPoint(112, w * 9)} L ${arcPoint(119, w * 9)}`} className={x.ringTick} />
        ))}
        <circle cx={mx} cy={my} r="11" className={x.ringDot} />
      </svg>
      <div className={x.ringCore}>
        <Fruit kind={st.kind} color={st.color} size={84} />
        <strong>
          الأسبوع <span className={s.num}>{week}</span>
        </strong>
        <span>بحجم {st.fruit} تقريباً</span>
      </div>
    </div>
  );
}

function Missing({ href, go }: { href: Href; go: Go }) {
  return (
    <div className={x.page}>
      <h1 className={x.h1}>الصفحة غير موجودة</h1>
      <Empty
        icon="search"
        title="لم نجد ما تبحثين عنه"
        action={
          <Link className={s.btnPrimary} to={href('home')} go={() => go('home')}>العودة للرئيسية</Link>
        }
      />
    </div>
  );
}

/* ───────── home ───────── */
function Home({ due, appts, packed, total, href, go }: { due: string; appts: Appt[]; packed: number; total: number; href: Href; go: Go }) {
  const p = pregnancy(due);
  const next = appts.filter((a) => !a.done && a.date >= todayIso()).sort((a, b) => a.date.localeCompare(b.date))[0];
  return (
    <div className={x.page}>
      <header className={x.head}>
        <div>
          <h1 className={x.h1}>أهلاً نورة</h1>
          <p>
            {TRI_NAMES[trimester(p.week)]}، اليوم <span className={s.num}>{p.extra + 1}</span> من أسبوعك
          </p>
        </div>
        <Link className={x.iconBtn} to={href('setup')} go={() => go('setup')}>
          <Icon name="edit" />
          <span className={x.srOnly}>تعديل موعد الولادة</span>
        </Link>
      </header>
      <Ring week={p.week} />
      <p className={x.countdown}>
        {p.left > 0 ? (
          <>
            باقي <b>{daysText(p.left)}</b> على موعدك المتوقع، {gDate(due)}
          </>
        ) : (
          <b>حان موعدك المتوقع. تواصلي مع طبيبتك.</b>
        )}
      </p>
      <Link className={`${x.card} ${x.weekTeaser}`} to={href('week', String(Math.min(p.week, WEEKS)))} go={() => go('week', String(Math.min(p.week, WEEKS)))}>
        <span>
          <strong>طفلك هذا الأسبوع</strong>
          <span>{stageOf(p.week).baby}</span>
        </span>
        <Icon name="chevL" />
      </Link>
      <Link className={`${x.card} ${x.row}`} to={href('care')} go={() => go('care')}>
        <span className={x.badgeIcon}><Icon name="calendar" /></span>
        <span className={x.rowText}>
          <strong>{next ? next.title : 'لا يوجد موعد قادم'}</strong>
          <small>{next ? `${gDate(next.date, { weekday: 'long', day: 'numeric', month: 'long' })}، ${timeLabel(Number(next.time.slice(0, 2)) * 60 + Number(next.time.slice(3)))}` : 'أضيفي موعدك من صفحة المتابعة'}</small>
        </span>
      </Link>
      <div className={x.duo}>
        <Link className={`${x.card} ${x.tile}`} to={href('count', 'kicks')} go={() => go('count', 'kicks')}>
          <Icon name="heart" />
          <strong>عدّ الركلات</strong>
          <small>جلسة حتى {KICK_GOAL} حركات</small>
        </Link>
        <Link className={`${x.card} ${x.tile}`} to={href('bag')} go={() => go('bag')}>
          <Icon name="bag" />
          <strong>حقيبة المستشفى</strong>
          <small>
            جُهّز <span className={s.num}>{packed}</span> من <span className={s.num}>{total}</span>
          </small>
        </Link>
      </div>
    </div>
  );
}

/* ───────── week ───────── */
function Week({ week, current, href, go }: { week: number; current: number; href: Href; go: Go }) {
  const st = stageOf(week);
  const around = Array.from({ length: 5 }, (_, i) => Math.min(WEEKS - 4, Math.max(1, week - 2)) + i);
  return (
    <div className={x.page}>
      <h1 className={x.h1}>الأسبوع <span className={s.num}>{week}</span></h1>
      <nav className={x.weekNav} aria-label="التنقل بين الأسابيع">
        {week > 1 ? (
          <Link className={x.iconBtn} to={href('week', String(week - 1))} go={() => go('week', String(week - 1))}>
            <Icon name="chevR" />
            <span className={x.srOnly}>الأسبوع السابق</span>
          </Link>
        ) : (
          <span className={x.iconGap} />
        )}
        {around.map((w) => (
          <Link key={w} className={`${x.weekChip} ${w === current ? x.weekNow : ''}`} current={w === week} to={href('week', String(w))} go={() => go('week', String(w))}>
            <span className={s.num}>{w}</span>
            {w === current && <small>الآن</small>}
          </Link>
        ))}
        {week < WEEKS ? (
          <Link className={x.iconBtn} to={href('week', String(week + 1))} go={() => go('week', String(week + 1))}>
            <Icon name="chevL" />
            <span className={x.srOnly}>الأسبوع التالي</span>
          </Link>
        ) : (
          <span className={x.iconGap} />
        )}
      </nav>
      <section className={x.compare} key={week}>
        <Fruit kind={st.kind} color={st.color} size={150} label={st.fruit} />
        <h2>بحجم {st.fruit}</h2>
        <dl className={x.measures}>
          <div>
            <dt>الطول التقريبي</dt>
            <dd>{st.length}</dd>
          </div>
          <div>
            <dt>الوزن التقريبي</dt>
            <dd>{st.weight}</dd>
          </div>
        </dl>
      </section>
      <section className={x.card}>
        <h2 className={x.h2}>طفلك</h2>
        <p>{st.baby}</p>
      </section>
      <section className={x.card}>
        <h2 className={x.h2}>أنتِ</h2>
        <p>{st.mom}</p>
      </section>
      <p className={x.note}>الأحجام تقديرية وتختلف من حمل لآخر. التطبيق للتتبع فقط ولا يغني عن طبيبتك.</p>
    </div>
  );
}

/** Native date/time picker with the value drawn over it in Latin digits (the native text follows the browser locale). */
function PickerField({ value, ...props }: InputHTMLAttributes<HTMLInputElement> & { type: 'date' | 'time'; value: string }) {
  const shown = !value
    ? props.type === 'date' ? 'اختاري التاريخ' : 'حددي الوقت'
    : props.type === 'date'
      ? gDate(value, { day: '2-digit', month: '2-digit', year: 'numeric' })
      : timeLabel(Number(value.slice(0, 2)) * 60 + Number(value.slice(3)));
  return (
    <div className={x.picker}>
      <input
        {...props}
        className={`${s.input} ${x.pickerInput}`}
        value={value}
        onClick={(e) => {
          try {
            e.currentTarget.showPicker();
          } catch {
            /* unsupported: the native control still works */
          }
        }}
      />
      <span className={x.pickerValue} aria-hidden="true">{shown}</span>
    </div>
  );
}

/* ───────── care ───────── */
function ApptForm({ onSave }: { onSave: (a: Appt) => void }) {
  const [title, setTitle] = useState('');
  const [doctor, setDoctor] = useState('');
  const [date, setDate] = useState(addDays(todayIso(), 7));
  const [time, setTime] = useState('17:00');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const errors = {
    title: title.trim() ? '' : 'اكتبي نوع الموعد',
    doctor: doctor.trim() ? '' : 'اكتبي اسم الطبيبة أو العيادة',
    date: date >= todayIso() ? '' : 'اختاري تاريخاً من اليوم فصاعداً',
    time: time ? '' : 'حددي الوقت',
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (Object.values(errors).some(Boolean)) return;
    run(() => onSave({ id: uid(), title: title.trim(), doctor: doctor.trim(), date, time, done: false }));
  };
  const err = (k: keyof typeof errors) => tried && errors[k] && <em className={x.error}>{errors[k]}</em>;
  return (
    <form className={x.form} onSubmit={submit} noValidate>
      <label className={s.field}>
        <span>نوع الموعد</span>
        <input className={s.input} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="متابعة شهرية" aria-invalid={tried && !!errors.title} />
        {err('title')}
      </label>
      <label className={s.field}>
        <span>الطبيبة أو العيادة</span>
        <input className={s.input} value={doctor} onChange={(e) => setDoctor(e.target.value)} aria-invalid={tried && !!errors.doctor} />
        {err('doctor')}
      </label>
      <div className={x.duo}>
        <label className={s.field}>
          <span>التاريخ</span>
          <PickerField type="date" min={todayIso()} value={date} onChange={(e) => setDate(e.target.value)} aria-invalid={tried && !!errors.date} />
          {err('date')}
        </label>
        <label className={s.field}>
          <span>الوقت</span>
          <PickerField type="time" value={time} onChange={(e) => setTime(e.target.value)} aria-invalid={tried && !!errors.time} />
          {err('time')}
        </label>
      </div>
      <button className={s.btnPrimary} disabled={pending}>{pending ? 'جارٍ الحفظ' : 'حفظ الموعد'}</button>
    </form>
  );
}

function Care({ week, appts, done, onToggleAppt, onRemove, onAdd, onToggleTest }: { week: number; appts: Appt[]; done: string[]; onToggleAppt: (id: string) => void; onRemove: (a: Appt) => void; onAdd: () => void; onToggleTest: (id: string) => void }) {
  const [view, setView] = useState<'upcoming' | 'past'>('upcoming');
  const list = appts
    .filter((a) => (view === 'past' ? a.done : !a.done))
    .sort((a, b) => (view === 'past' ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)));
  return (
    <div className={x.page}>
      <header className={x.head}>
        <div>
          <h1 className={x.h1}>المتابعة</h1>
          <p>مواعيدك وفحوصاتك في مكان واحد</p>
        </div>
        <button type="button" className={s.btnPrimary} onClick={onAdd}><Icon name="plus" size={18} /> موعد</button>
      </header>
      <div className={x.switch} role="group" aria-label="عرض المواعيد">
        <button type="button" aria-pressed={view === 'upcoming'} onClick={() => setView('upcoming')}>القادمة</button>
        <button type="button" aria-pressed={view === 'past'} onClick={() => setView('past')}>المنتهية</button>
      </div>
      {list.length === 0 ? (
        <Empty icon="calendar" title={view === 'past' ? 'لا مواعيد منتهية بعد' : 'لا مواعيد قادمة'} hint={view === 'past' ? 'علّمي الموعد بأنه تم فيظهر هنا.' : 'أضيفي موعدك التالي من الزر أعلاه.'} />
      ) : (
        <ul className={x.list}>
          {list.map((a) => (
            <li key={a.id} className={x.appt}>
              <time className={x.dateBlock} dateTime={a.date}>
                <b className={s.num}>{Number(a.date.slice(8))}</b>
                <small>{gDate(a.date, { month: 'short' })}</small>
              </time>
              <div className={x.rowText}>
                <strong>{a.title}</strong>
                <small>{a.doctor}</small>
                <small>
                  {timeLabel(Number(a.time.slice(0, 2)) * 60 + Number(a.time.slice(3)))}
                  {!a.done && a.date < todayIso() && '، فات موعده'}
                </small>
                <div className={x.actions}>
                  <button type="button" className={x.textBtn} onClick={() => onToggleAppt(a.id)}>{a.done ? 'إرجاع للقادمة' : 'تم الموعد'}</button>
                  <button type="button" className={x.textBtn} onClick={() => onRemove(a)}>حذف</button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      <h2 className={x.h2}>قائمة الفحوصات</h2>
      {[1, 2, 3].map((tri) => (
        <section key={tri} className={x.card}>
          <h3 className={x.h3}>
            {TRI_NAMES[tri]}
            {tri === trimester(week) && <span className={x.pill}>مرحلتك الآن</span>}
          </h3>
          {TESTS.filter((t) => t.tri === tri).map((t) => (
            <label key={t.id} className={x.check}>
              <input type="checkbox" checked={done.includes(t.id)} onChange={() => onToggleTest(t.id)} />
              <span>
                <b>{t.name}</b>
                <small>{t.when}</small>
              </span>
            </label>
          ))}
        </section>
      ))}
      <p className={x.note}>توقيت الفحوصات إرشادي، وطبيبتك تحدد ما يناسبك.</p>
    </div>
  );
}

/* ───────── counters ───────── */
function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [active]);
  return now;
}

function Kicks({ notify }: { notify: Notify }) {
  const [live, setLive] = usePersisted<KickLive | null>('umuma:kickLive', null);
  const [history, setHistory] = usePersisted<KickSession[]>('umuma:kicks', seedKicks);
  const [removed, setRemoved] = useState<KickSession | null>(null);
  const now = useNow(!!live);
  const seconds = live ? Math.max(0, (now - live.start) / 1000) : 0;
  const count = live?.kicks ?? 0;

  const finish = (kicks: number) => {
    if (!live) return;
    if (kicks === 0) {
      setLive(null);
      notify('أُلغيت الجلسة دون تسجيل', 'err');
      return;
    }
    setHistory((h) => [{ id: uid(), date: todayIso(), count: kicks, seconds: Math.round((Date.now() - live.start) / 1000) }, ...h]);
    setLive(null);
    notify(kicks >= KICK_GOAL ? 'اكتملت العشر وحُفظت الجلسة' : 'حُفظت الجلسة');
  };
  const tap = () => {
    if (!live) setLive({ start: Date.now(), kicks: 1 });
    else if (count + 1 >= KICK_GOAL) finish(count + 1);
    else setLive({ ...live, kicks: count + 1 });
  };

  return (
    <>
      <div className={x.counter}>
        <ol className={x.dots} aria-hidden="true">
          {Array.from({ length: KICK_GOAL }, (_, i) => (
            <li key={i} className={i < count ? x.dotOn : ''} />
          ))}
        </ol>
        <button type="button" className={x.bigBtn} onClick={tap}>
          <Icon name="heart" size={30} />
          <b className={s.num}>{count}</b>
          <span>{live ? 'اضغطي عند كل حركة' : 'أول حركة تبدأ الجلسة'}</span>
        </button>
        <p className={x.elapsed} role="timer">المدة <span className={s.num}>{clock(seconds)}</span></p>
        <div className={x.actions}>
          <button type="button" className={s.btn} disabled={!live || count === 0} onClick={() => live && setLive({ ...live, kicks: count - 1 })}>تراجع عن حركة</button>
          <button type="button" className={s.btn} disabled={!live} onClick={() => finish(count)}>إنهاء وحفظ</button>
        </div>
      </div>
      <h2 className={x.h2}>الجلسات السابقة</h2>
      {removed && (
        <div className={x.undo} role="status">
          <span>حُذفت الجلسة</span>
          <button
            type="button"
            className={x.textBtn}
            onClick={() => {
              setHistory((h) => [removed, ...h].sort((a, b) => b.date.localeCompare(a.date)));
              setRemoved(null);
            }}
          >
            تراجع
          </button>
        </div>
      )}
      {history.length === 0 ? (
        <Empty icon="heart" title="لا جلسات محفوظة" hint="اضغطي الزر الكبير لبدء أول جلسة." />
      ) : (
        <ul className={x.list}>
          {history.map((k) => (
            <li key={k.id} className={x.log}>
              <span className={x.rowText}>
                <strong>{arCount(k.count, 'حركة واحدة', 'حركتان', 'حركات', 'حركة')}</strong>
                <small>
                  {gDate(k.date)}، خلال <span className={s.num}>{clock(k.seconds)}</span>
                </small>
              </span>
              <button
                type="button"
                className={x.iconBtn}
                aria-label={`حذف جلسة ${gDate(k.date)}`}
                onClick={() => {
                  setHistory((h) => h.filter((i) => i.id !== k.id));
                  setRemoved(k);
                }}
              >
                <Icon name="trash" size={18} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function Waves({ notify, onClear }: { notify: Notify; onClear: (clear: () => void) => void }) {
  const [start, setStart] = usePersisted<number | null>('umuma:waveLive', null);
  const [waves, setWaves] = usePersisted<Wave[]>('umuma:waves', []);
  const now = useNow(start !== null);
  const seconds = start === null ? 0 : Math.max(0, (now - start) / 1000);
  const gaps = waves.slice(0, -1).map((w, i) => (w.start - waves[i + 1].start) / 1000);
  const avg = (list: number[]) => (list.length ? clock(list.reduce((a, b) => a + b, 0) / list.length) : 'لا يوجد');

  const toggle = () => {
    if (start === null) {
      setStart(Date.now());
      return;
    }
    setWaves((w) => [{ id: uid(), start, seconds: Math.max(1, Math.round((Date.now() - start) / 1000)) }, ...w]);
    setStart(null);
    notify('سُجّل الانقباض');
  };

  return (
    <>
      <div className={x.counter}>
        <button type="button" className={`${x.bigBtn} ${start !== null ? x.bigLive : ''}`} onClick={toggle}>
          <Icon name={start === null ? 'play' : 'stop'} size={30} />
          <b className={s.num}>{clock(seconds)}</b>
          <span>{start === null ? 'ابدئي مع بداية الانقباض' : 'أوقفي عند انتهائه'}</span>
        </button>
        <dl className={x.measures}>
          <div>
            <dt>متوسط المدة</dt>
            <dd className={s.num}>{avg(waves.slice(0, 5).map((w) => w.seconds))}</dd>
          </div>
          <div>
            <dt>متوسط الفاصل</dt>
            <dd className={s.num}>{avg(gaps.slice(0, 5))}</dd>
          </div>
        </dl>
      </div>
      <header className={x.head}>
        <h2 className={x.h2}>السجل</h2>
        <button type="button" className={x.textBtn} disabled={!waves.length} onClick={() => onClear(() => setWaves([]))}>مسح السجل</button>
      </header>
      {waves.length === 0 ? (
        <Empty icon="clock" title="لا انقباضات مسجلة" hint="كل تسجيل يظهر هنا مع الفاصل عن سابقه." />
      ) : (
        <ul className={x.list}>
          {waves.map((w, i) => (
            <li key={w.id} className={x.log}>
              <span className={x.rowText}>
                <strong>{wallTime(w.start)}</strong>
                <small>
                  المدة <span className={s.num}>{clock(w.seconds)}</span>
                  {i < gaps.length && (
                    <>
                      ، الفاصل <span className={s.num}>{clock(gaps[i])}</span>
                    </>
                  )}
                </small>
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className={x.note}>إن اشتد الألم أو شعرتِ بأي شيء يقلقك، تواصلي مع طبيبتك أو الطوارئ دون انتظار.</p>
    </>
  );
}

/* ───────── bag ───────── */
function Bag({ items, packed, onToggle, onAdd, onRemove }: { items: BagItem[]; packed: string[]; onToggle: (id: string) => void; onAdd: (i: BagItem) => void; onRemove: (i: BagItem) => void }) {
  const [only, setOnly] = useState(false);
  const [name, setName] = useState('');
  const [group, setGroup] = useState<Group>('mom');
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const ready = items.filter((i) => packed.includes(i.id)).length;
  const shown = items.filter((i) => !only || !packed.includes(i.id));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const clean = name.trim();
    if (clean.length < 2) return setError('اكتبي اسم الغرض بحرفين على الأقل');
    if (items.some((i) => i.name === clean)) return setError('هذا الغرض موجود في القائمة');
    setError('');
    run(() => {
      onAdd({ id: uid(), group, name: clean, custom: true });
      setName('');
    }, 450);
  };

  return (
    <div className={x.page}>
      <h1 className={x.h1}>حقيبة المستشفى</h1>
      <div className={x.meter}>
        <div role="progressbar" aria-label="نسبة تجهيز الحقيبة" aria-valuemin={0} aria-valuemax={items.length} aria-valuenow={ready}><i style={{ transform: `scaleX(${items.length ? ready / items.length : 0})` }} /></div>
        <span>
          {ready === items.length ? 'الحقيبة جاهزة' : <>جُهّز <b className={s.num}>{ready}</b> من <b className={s.num}>{items.length}</b></>}
        </span>
      </div>
      <div className={x.switch} role="group" aria-label="تصفية الأغراض">
        <button type="button" aria-pressed={!only} onClick={() => setOnly(false)}>الكل</button>
        <button type="button" aria-pressed={only} onClick={() => setOnly(true)}>المتبقي</button>
      </div>
      {shown.length === 0 && <Empty icon="check" title="كل شيء في الحقيبة" action={<button type="button" className={s.btn} onClick={() => setOnly(false)}>عرض الكل</button>} />}
      {GROUPS.map((g) => {
        const list = shown.filter((i) => i.group === g.id);
        return list.length ? (
          <section key={g.id} className={x.card}>
            <h2 className={x.h3}>{g.label}</h2>
            {list.map((i) => (
              <div key={i.id} className={x.bagRow}>
                <label className={x.check}>
                  <input type="checkbox" checked={packed.includes(i.id)} onChange={() => onToggle(i.id)} />
                  <span>
                    <b>{i.name}</b>
                  </span>
                </label>
                {i.custom && (
                  <button type="button" className={x.iconBtn} aria-label={`حذف ${i.name}`} onClick={() => onRemove(i)}><Icon name="trash" size={18} /></button>
                )}
              </div>
            ))}
          </section>
        ) : null;
      })}
      <form className={`${x.card} ${x.form}`} onSubmit={submit} noValidate>
        <h2 className={x.h3}>أضيفي غرضاً</h2>
        <label className={s.field}>
          <span>اسم الغرض</span>
          <input className={s.input} value={name} onChange={(e) => setName(e.target.value)} aria-invalid={!!error} />
          {error && <em className={x.error}>{error}</em>}
        </label>
        <label className={s.field}>
          <span>القسم</span>
          <select className={s.input} value={group} onChange={(e) => setGroup(e.target.value as Group)}>
            {GROUPS.map((g) => (
              <option key={g.id} value={g.id}>{g.label}</option>
            ))}
          </select>
        </label>
        <button className={s.btnPrimary} disabled={pending}>{pending ? 'جارٍ الإضافة' : 'إضافة للحقيبة'}</button>
      </form>
    </div>
  );
}

/* ───────── setup ───────── */
function Setup({ due, onSave }: { due: string; onSave: (due: string) => void }) {
  const [mode, setMode] = useState<'due' | 'lmp'>('due');
  const [date, setDate] = useState(due);
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const today = todayIso();
  const min = mode === 'due' ? addDays(today, -14) : addDays(today, -294);
  const max = mode === 'due' ? addDays(today, TERM_DAYS - 7) : addDays(today, -7);
  const valid = !!date && date >= min && date <= max;
  const result = mode === 'due' ? date : date && addDays(date, TERM_DAYS);

  const pick = (m: 'due' | 'lmp') => {
    setMode(m);
    setError('');
    setDate(m === 'due' ? due : addDays(due, -TERM_DAYS));
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!valid) return setError(`اختاري تاريخاً بين ${gDate(min)} و ${gDate(max)}`);
    setError('');
    run(() => onSave(result));
  };

  return (
    <div className={x.page}>
      <h1 className={x.h1}>موعد ولادتك</h1>
      <p>منه نحسب أسبوعك الحالي والعد التنازلي.</p>
      <div className={x.switch} role="group" aria-label="طريقة الحساب">
        <button type="button" aria-pressed={mode === 'due'} onClick={() => pick('due')}>أعرف الموعد</button>
        <button type="button" aria-pressed={mode === 'lmp'} onClick={() => pick('lmp')}>من آخر دورة</button>
      </div>
      <form className={`${x.card} ${x.form}`} onSubmit={submit} noValidate>
        <label className={s.field}>
          <span>{mode === 'due' ? 'الموعد المتوقع للولادة' : 'أول يوم من آخر دورة'}</span>
          <PickerField type="date" min={min} max={max} value={date} onChange={(e) => setDate(e.target.value)} aria-invalid={!!error} />
          {error && <em className={x.error}>{error}</em>}
        </label>
        {valid && (
          <div className={x.preview} role="status">
            <Fruit kind={stageOf(pregnancy(result).week).kind} color={stageOf(pregnancy(result).week).color} size={64} />
            <div>
              <strong>
                أنتِ في الأسبوع <span className={s.num}>{pregnancy(result).week}</span>
              </strong>
              <small>الموعد المتوقع {gDate(result)}</small>
              <small>{hijri(result)}</small>
            </div>
          </div>
        )}
        <button className={s.btnPrimary} disabled={pending}>{pending ? 'جارٍ الحفظ' : 'حفظ الموعد'}</button>
      </form>
    </div>
  );
}

/* ───────── app ───────── */
interface Confirm {
  title: string;
  text: string;
  run: () => void;
}

export default function Umuma() {
  const { page, param, go, href } = useRoute('umuma', PAGES, PAGES[0]);
  const [due, setDue] = usePersisted('umuma:due', () => addDays(todayIso(), TERM_DAYS - 24 * 7 - 2));
  const [appts, setAppts] = usePersisted<Appt[]>('umuma:appts', seedAppts);
  const [tests, setTests] = usePersisted<string[]>('umuma:tests', ['t-blood', 't-first', 't-anatomy']);
  const [bag, setBag] = usePersisted<BagItem[]>('umuma:bag', SEED_BAG);
  const [packed, setPacked] = usePersisted<string[]>('umuma:packed', ['b4', 'b9', 'b11']);
  const [adding, setAdding] = useState(false);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [toast, notify] = useToast();

  const titles: Record<Page, string> = { home: 'الرئيسية', week: 'أسبوعك', care: 'المتابعة', count: 'العدّادات', bag: 'حقيبة المستشفى', setup: 'موعد الولادة' };
  useTitle(`${titles[page]} — أمومة`);

  const week = pregnancy(due).week;
  const shownWeek = param ? Number(param) : Math.min(week, WEEKS);
  const counter = param || 'kicks';
  const flip = (list: string[], id: string) => (list.includes(id) ? list.filter((i) => i !== id) : [...list, id]);

  const body = () => {
    switch (page) {
      case 'home':
        return <Home due={due} appts={appts} packed={bag.filter((i) => packed.includes(i.id)).length} total={bag.length} href={href} go={go} />;
      case 'week':
        return Number.isInteger(shownWeek) && shownWeek >= 1 && shownWeek <= WEEKS ? <Week week={shownWeek} current={Math.min(week, WEEKS)} href={href} go={go} /> : <Missing href={href} go={go} />;
      case 'care':
        return (
          <Care
            week={week}
            appts={appts}
            done={tests}
            onAdd={() => setAdding(true)}
            onToggleTest={(id) => setTests((t) => flip(t, id))}
            onToggleAppt={(id) => {
              setAppts((a) => a.map((i) => (i.id === id ? { ...i, done: !i.done } : i)));
              notify('حُدّث الموعد');
            }}
            onRemove={(a) =>
              setConfirm({
                title: 'حذف الموعد',
                text: `سيُحذف موعد «${a.title}» يوم ${gDate(a.date)}.`,
                run: () => {
                  setAppts((l) => l.filter((i) => i.id !== a.id));
                  notify('حُذف الموعد');
                },
              })
            }
          />
        );
      case 'count':
        if (counter !== 'kicks' && counter !== 'waves') return <Missing href={href} go={go} />;
        return (
          <div className={x.page}>
            <h1 className={x.h1}>{counter === 'kicks' ? 'عدّ الركلات' : 'مؤقت الانقباضات'}</h1>
            <nav className={x.switch} aria-label="نوع العدّاد">
              <Link to={href('count', 'kicks')} go={() => go('count', 'kicks')} current={counter === 'kicks'}>الركلات</Link>
              <Link to={href('count', 'waves')} go={() => go('count', 'waves')} current={counter === 'waves'}>الانقباضات</Link>
            </nav>
            {counter === 'kicks' ? (
              <Kicks notify={notify} />
            ) : (
              <Waves
                notify={notify}
                onClear={(clear) =>
                  setConfirm({
                    title: 'مسح سجل الانقباضات',
                    text: 'ستُحذف كل التسجيلات ولا يمكن استرجاعها.',
                    run: () => {
                      clear();
                      notify('مُسح السجل');
                    },
                  })
                }
              />
            )}
          </div>
        );
      case 'bag':
        return (
          <Bag
            items={bag}
            packed={packed}
            onToggle={(id) => setPacked((p) => flip(p, id))}
            onAdd={(i) => {
              setBag((b) => [...b, i]);
              notify('أُضيف الغرض');
            }}
            onRemove={(i) =>
              setConfirm({
                title: 'حذف الغرض',
                text: `سيُحذف «${i.name}» من القائمة.`,
                run: () => {
                  setBag((b) => b.filter((v) => v.id !== i.id));
                  setPacked((p) => p.filter((v) => v !== i.id));
                },
              })
            }
          />
        );
      case 'setup':
        return (
          <Setup
            due={due}
            onSave={(d) => {
              setDue(d);
              notify('حُفظ موعد الولادة');
              go('home');
            }}
          />
        );
    }
  };

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}-${param}`}
      aside={
        <div className={x.brand}>
          <p className={x.brandName}>أمومة</p>
          <p>أربعون أسبوعاً في حلقة واحدة: تابعي طفلك أسبوعاً بأسبوع، ورتّبي مواعيدك وحقيبتك.</p>
          <div className={x.brandFruits}>
            {[STAGES[1], STAGES[3], STAGES[6], STAGES[9]].map((st) => (
              <Fruit key={st.kind} kind={st.kind} color={st.color} size={64} />
            ))}
          </div>
        </div>
      }
      tabs={
        <TabBar<Page>
          current={page === 'setup' ? 'home' : page}
          href={(p) => href(p)}
          go={(p) => go(p)}
          items={[
            { id: 'home', label: 'الرئيسية', icon: 'home' },
            { id: 'week', label: 'أسبوعك', icon: 'leaf' },
            { id: 'care', label: 'المتابعة', icon: 'calendar' },
            { id: 'count', label: 'العدّادات', icon: 'clock' },
            { id: 'bag', label: 'الحقيبة', icon: 'bag' },
          ]}
        />
      }
      overlay={
        <>
          {adding && (
            <Sheet title="موعد جديد" onClose={() => setAdding(false)}>
              <ApptForm
                onSave={(a) => {
                  setAppts((l) => [...l, a]);
                  setAdding(false);
                  notify('حُفظ الموعد');
                }}
              />
            </Sheet>
          )}
          {confirm && (
            <Dialog title={confirm.title} onClose={() => setConfirm(null)}>
              <p>{confirm.text}</p>
              <div className={x.actions}>
                <button type="button" className={s.btn} onClick={() => setConfirm(null)}>إلغاء</button>
                <button
                  type="button"
                  className={s.btnDanger}
                  onClick={() => {
                    confirm.run();
                    setConfirm(null);
                  }}
                >
                  تأكيد الحذف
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
