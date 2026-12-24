import '@fontsource/cairo/400.css';
import '@fontsource/cairo/500.css';
import '@fontsource/cairo/600.css';
import '@fontsource/noto-naskh-arabic/700.css';
import { useEffect, useRef, useState, type FormEvent, type InputHTMLAttributes } from 'react';
import x from './umuma.module.css';
import { Sheet, arCount, gDate, hijri, timeLabel, usePending } from '../gulf';
import { addDays, daysBetween, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Link, Toast } from '../ui';

const PAGES = ['home', 'week', 'care', 'count', 'bag', 'setup'] as const;
type Page = (typeof PAGES)[number];
type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;
type Notify = (text: string, tone?: 'ok' | 'err') => void;

const TERM_DAYS = 280;
const WEEKS = 40;
const KICK_GOAL = 10;
const KICK_LIMIT_SEC = 2 * 60 * 60;
const HOUR_MS = 60 * 60 * 1000;

/** Calendar date in the device time zone (a UTC date is still yesterday just after local midnight). */
const localIso = (d: Date = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const todayIso = () => localIso();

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
  { from: 1, fruit: 'بذرة سمسم', kind: 'seed', color: '#d9b36c', length: 'أقل من 1 سم', weight: 'أقل من 1 جم', baby: 'تنغرس البويضة المخصبة في جدار الرحم.', mom: 'قد لا تشعرين بشيء بعد. احجزي أول متابعة واسألي عن حمض الفوليك.' },
  { from: 8, fruit: 'حبة توت', kind: 'berry', color: '#a3346a', length: 'نحو 2 سم', weight: 'نحو 2 جم', baby: 'تظهر ملامح اليدين والقدمين.', mom: 'الغثيان والتعب شائعان، ووجبات صغيرة متكررة قد تريحك.' },
  { from: 11, fruit: 'حبة ليمون', kind: 'citrus', color: '#f2c531', length: 'نحو 6 سم', weight: 'نحو 25 جم', baby: 'يبدأ بتحريك أطرافه الصغيرة وإن لم تشعري بها.', mom: 'تقترب نهاية الثلث الأول، وقد تعود بعض طاقتك.' },
  { from: 15, fruit: 'حبة أفوكادو', kind: 'avocado', color: '#6d8f3a', length: 'نحو 13 سم', weight: 'نحو 140 جم', baby: 'ملامح الوجه أوضح ويتدرّب على البلع.', mom: 'قد تبدأ الملابس بالضيق. اختاري ما يريحك.' },
  { from: 19, fruit: 'حبة موز', kind: 'banana', color: '#f5cb3d', length: 'نحو 25 سم', weight: 'نحو 320 جم', baby: 'يسمع الأصوات من حوله، وحركاته أصبحت محسوسة.', mom: 'أول حركة تُحس غالباً بين الأسبوع 18 و22.' },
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
  return { days: Math.max(0, days), over: Math.max(0, days - TERM_DAYS), week, extra, left: Math.max(0, daysBetween(today, due)) };
}
const daysText = (n: number) => arCount(n, 'يوم واحد', 'يومان', 'أيام', 'يوماً');

/** gestational age as said in clinic: weeks and days, then 24+2 */
function ageText(days: number) {
  const w = Math.floor(days / 7);
  const d = days % 7;
  const words = [w ? arCount(w, 'أسبوع واحد', 'أسبوعان', 'أسابيع', 'أسبوعاً') : '', d ? daysText(d) : ''].filter(Boolean).join(' و');
  return `${words} (${w}+${d})`;
}
const hm = (time: string) => timeLabel(Number(time.slice(0, 2)) * 60 + Number(time.slice(3)));

/* ───────── care data ───────── */
interface Appt {
  id: string;
  title: string;
  doctor: string;
  date: string;
  time: string;
  done: boolean;
  note?: string;
}
const seedAppts = (): Appt[] => {
  const reem = 'د. ريم العتيبي، عيادة الياسمين';
  const at = (days: number) => addDays(todayIso(), days);
  return [
    { id: 'ap-1', title: 'متابعة + ضغط ووزن', doctor: reem, date: at(4), time: '17:40', done: false, note: 'أحضري نتيجة تحليل البول' },
    { id: 'ap-2', title: 'تحليل سكر الحمل (75 جم)', doctor: 'مختبر الواحة الطبي', date: at(25), time: '09:40', done: false, note: 'صيام 8 ساعات' },
    { id: 'ap-3', title: 'سونار تفصيلي', doctor: 'د. هند الشهري، عيادة الياسمين', date: at(-24), time: '18:25', done: true, note: 'المشيمة خلفية، إعادة قياس في الأسبوع 32' },
    { id: 'ap-4', title: 'متابعة', doctor: '', date: at(-53), time: '17:10', done: true },
  ];
};

interface Question {
  id: string;
  text: string;
  done: boolean;
}
const seedQuestions = (): Question[] => [
  { id: 'q-1', text: 'هل أحتاج مكمل حديد مع نتيجة التحليل الأخيرة؟', done: false },
  { id: 'q-2', text: 'متى أعيد سونار المشيمة؟', done: false },
];

const TESTS: { id: string; tri: number; name: string; when: string; from: number; to: number }[] = [
  { id: 't-blood', tri: 1, name: 'تحليل دم شامل وفصيلة الدم', when: 'الأسبوع 8 إلى 12', from: 8, to: 12 },
  { id: 't-first', tri: 1, name: 'أول سونار', when: 'الأسبوع 8 إلى 13', from: 8, to: 13 },
  { id: 't-anatomy', tri: 2, name: 'سونار تفصيلي', when: 'الأسبوع 18 إلى 22', from: 18, to: 22 },
  { id: 't-sugar', tri: 2, name: 'فحص سكر الحمل', when: 'الأسبوع 24 إلى 28', from: 24, to: 28 },
  { id: 't-iron', tri: 3, name: 'إعادة فحص الدم والحديد', when: 'الأسبوع 28 إلى 32', from: 28, to: 32 },
  { id: 't-swab', tri: 3, name: 'مسحة أواخر الحمل', when: 'الأسبوع 36 إلى 37', from: 36, to: 37 },
  { id: 't-position', tri: 3, name: 'التأكد من وضعية الجنين', when: 'الأسبوع 36 إلى 38', from: 36, to: 38 },
];

/* ───────── sessions ───────── */
interface KickSession {
  id: string;
  date: string;
  time: string;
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
const seedKicks = (): KickSession[] =>
  (
    [
      [1, '21:10', 10, 1052],
      [2, '20:35', 10, 2287],
      [4, '21:45', 10, 724],
      [6, '14:20', 8, 2655],
    ] as const
  ).map(([ago, time, count, seconds]) => ({ id: `k-${ago}`, date: addDays(todayIso(), -ago), time, count, seconds }));

const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
const kickCount = (n: number) => arCount(n, 'حركة واحدة', 'حركتان', 'حركات', 'حركة');
const minutesText = (sec: number) => arCount(Math.max(1, Math.round(sec / 60)), 'دقيقة واحدة', 'دقيقتين', 'دقائق', 'دقيقة');
const average = (list: number[]) => (list.length ? `${clock(list.reduce((a, b) => a + b, 0) / list.length)} دقيقة` : 'لا يوجد');
/** contractions of the last hour only: older gaps would distort the average */
function lastHour(waves: Wave[], now: number) {
  const list = waves.filter((w) => now - w.start <= HOUR_MS);
  const gaps = list.slice(0, -1).map((w, i) => (w.start - list[i + 1].start) / 1000);
  return { count: list.length, duration: average(list.map((w) => w.seconds)), gap: average(gaps) };
}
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
  { id: 'b2', group: 'mom', name: 'عباءة وطرحة للخروج' },
  { id: 'b3', group: 'mom', name: 'شبشب وجوارب دافئة' },
  { id: 'b4', group: 'mom', name: 'أدوات العناية الشخصية' },
  { id: 'b5', group: 'baby', name: 'أفرول قطن مقاس 0 × 3' },
  { id: 'b6', group: 'baby', name: 'بطانية خفيفة' },
  { id: 'b7', group: 'baby', name: 'حفاضات مقاس حديثي الولادة' },
  { id: 'b8', group: 'baby', name: 'مقعد السيارة للمولود' },
  { id: 'b12', group: 'mom', name: 'فوط نفاس × 2 عبوة' },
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

/* ───────── follow-up grid: 40 week cells in three trimester rows, with the test windows under each ───────── */
const ROWS = [
  { tri: 1, from: 1, to: 13 },
  { tri: 2, from: 14, to: 27 },
  { tri: 3, from: 28, to: WEEKS },
];

function FollowGrid({ week, done, href, go }: { week: number; done: string[]; href: Href; go: Go }) {
  const current = Math.min(week, WEEKS);
  const box = useRef<HTMLDivElement>(null);
  // on narrow screens the grid scrolls sideways: bring the current week into view
  useEffect(() => {
    const wrap = box.current;
    const cell = wrap?.querySelector('[data-now]');
    if (!wrap || !cell) return;
    const a = wrap.getBoundingClientRect();
    const b = cell.getBoundingClientRect();
    wrap.scrollBy({ left: b.left + b.width / 2 - (a.left + a.width / 2) });
  }, [current]);
  return (
    <section className={x.section}>
      <h2 className={x.h2}>جدول المتابعة</h2>
      <div className={x.scroll} ref={box}>
        <div className={x.grid}>
          {ROWS.map((row) => (
            <div key={row.tri} className={x.triRow}>
              <h3 className={x.h3}>{TRI_NAMES[row.tri]}</h3>
              <ol className={x.weeks}>
                {Array.from({ length: row.to - row.from + 1 }, (_, i) => row.from + i).map((w) => (
                  <li key={w} data-now={w === current || undefined}>
                    <a
                      className={`${x.cell} ${w < current ? x.cellPast : ''} ${w === current ? x.cellNow : ''}`}
                      href={href('week', String(w))}
                      aria-label={`الأسبوع ${w}${w === current ? '، أسبوعك الحالي' : ''}`}
                      onClick={(e) => {
                        if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
                        e.preventDefault();
                        go('week', String(w));
                      }}
                    >
                      {w}
                    </a>
                  </li>
                ))}
              </ol>
              <ul className={x.spans}>
                {TESTS.filter((test) => test.tri === row.tri).map((test) => {
                  const ticked = done.includes(test.id);
                  const late = !ticked && week > test.to;
                  return (
                    <li key={test.id} className={`${x.span} ${late ? x.spanLate : ''}`} style={{ gridColumn: `${test.from - row.from + 1} / ${Math.min(test.to, row.to) - row.from + 2}` }}>
                      <span>{test.name}</span>
                      {ticked && <b className={x.stamp}>تم</b>}
                      {late && <b>فات موعده</b>}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Missing({ href, go }: { href: Href; go: Go }) {
  return (
    <div className={x.page}>
      <h1 className={x.h1}>الصفحة غير موجودة</h1>
      <p className={x.empty}>لا توجد صفحة بهذا الرابط.</p>
      <p>
        <Link className={x.textBtn} to={href('home')} go={() => go('home')}>العودة للرئيسية</Link>
      </p>
    </div>
  );
}

/* ───────── home ───────── */
function Home({ due, appts, done, packed, total, href, go }: { due: string; appts: Appt[]; done: string[]; packed: number; total: number; href: Href; go: Go }) {
  const p = pregnancy(due);
  const next = appts.filter((a) => !a.done && a.date >= todayIso()).sort((a, b) => a.date.localeCompare(b.date))[0];
  const shown = String(Math.min(p.week, WEEKS));
  return (
    <div className={x.page}>
      <h1 className={x.h1}>حملك اليوم</h1>
      <table className={`${x.table} ${x.facts}`}>
        <tbody>
          <tr>
            <th scope="row">الأسبوع واليوم</th>
            <td>
              <Link className={x.textBtn} to={href('week', shown)} go={() => go('week', shown)}>{ageText(p.days)}</Link>
              <small>{TRI_NAMES[trimester(p.week)]}</small>
            </td>
          </tr>
          <tr>
            <th scope="row">موعد الولادة المتوقع</th>
            <td>
              {gDate(due, { day: 'numeric', month: 'long', year: 'numeric' })}
              <small>{hijri(due)}</small>
              <Link className={x.textBtn} to={href('setup')} go={() => go('setup')}>تعديل</Link>
            </td>
          </tr>
          <tr>
            <th scope="row">المتبقي</th>
            <td>{p.left > 0 ? daysText(p.left) : <b>{p.over ? 'تجاوزتِ موعدك المتوقع.' : 'اليوم موعدك المتوقع.'} تواصلي مع طبيبتك.</b>}</td>
          </tr>
          <tr>
            <th scope="row">الموعد القادم</th>
            <td>
              <Link className={x.textBtn} to={href('care')} go={() => go('care')}>{next ? next.title : 'لا يوجد، أضيفي موعداً'}</Link>
              {next && <small>{gDate(next.date, { weekday: 'long', day: 'numeric', month: 'long' })}، {hm(next.time)}</small>}
            </td>
          </tr>
          <tr>
            <th scope="row">حقيبة المستشفى</th>
            <td>
              <Link className={x.textBtn} to={href('bag')} go={() => go('bag')}>جُهّز {packed} من {total}</Link>
            </td>
          </tr>
        </tbody>
      </table>
      <FollowGrid week={p.week} done={done} href={href} go={go} />
    </div>
  );
}

/* ───────── week ───────── */
function Week({ week, current, href, go }: { week: number; current: number; href: Href; go: Go }) {
  const st = stageOf(week);
  const to = (w: number, label: string) => (
    <Link className={x.textBtn} to={href('week', String(w))} go={() => go('week', String(w))}>{label}</Link>
  );
  return (
    <div className={x.page}>
      <h1 className={x.h1}>الأسبوع <span className={x.num}>{week}</span></h1>
      <nav className={x.weekNav} aria-label="التنقل بين الأسابيع">
        {week > 1 ? to(week - 1, 'الأسبوع السابق') : <span />}
        {week !== current && to(current, 'أسبوعك الحالي')}
        {week < WEEKS ? to(week + 1, 'الأسبوع التالي') : <span />}
      </nav>
      <table className={`${x.table} ${x.facts}`}>
        <tbody>
          <tr>
            <th scope="row">الطول التقريبي</th>
            <td>{st.length}</td>
          </tr>
          <tr>
            <th scope="row">الوزن التقريبي</th>
            <td>{st.weight}</td>
          </tr>
          <tr>
            <th scope="row">مقارنة الحجم</th>
            <td>
              <span className={x.fruit}>
                <Fruit kind={st.kind} color={st.color} size={56} />
                بحجم {st.fruit}
              </span>
            </td>
          </tr>
          <tr>
            <th scope="row">طفلك</th>
            <td>{st.baby}</td>
          </tr>
          <tr>
            <th scope="row">أنتِ</th>
            <td>{st.mom}</td>
          </tr>
        </tbody>
      </table>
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
        className={`${x.input} ${x.pickerInput}`}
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
function UndoBar({ text, onUndo }: { text: string; onUndo: () => void }) {
  return (
    <div className={x.undo} role="status">
      <span>{text}</span>
      <button type="button" className={x.textBtn} onClick={onUndo}>تراجع</button>
    </div>
  );
}

function Questions({ items, onChange }: { items: Question[]; onChange: (next: (q: Question[]) => Question[]) => void }) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [removed, setRemoved] = useState<{ q: Question; at: number } | null>(null);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const clean = text.trim();
    if (clean.length < 3) return setError('اكتبي السؤال أولاً');
    setError('');
    onChange((l) => [...l, { id: uid(), text: clean, done: false }]);
    setText('');
  };
  return (
    <section className={`${x.section} ${x.questions}`}>
      <h2 className={x.h2}>أسئلة للطبيبة</h2>
      {items.length === 0 && <p className={x.empty}>لا أسئلة بعد. اكتبي ما تريدين سؤاله في المتابعة القادمة.</p>}
      {items.map((q, at) => (
        <div key={q.id} className={x.bagRow}>
          <label className={x.check}>
            <input type="checkbox" checked={q.done} onChange={() => onChange((l) => l.map((i) => (i.id === q.id ? { ...i, done: !i.done } : i)))} />
            <span><b>{q.text}</b></span>
            {q.done && <em className={x.stamp}>تم</em>}
          </label>
          <button
            type="button"
            className={x.textBtn}
            aria-label={`حذف السؤال: ${q.text}`}
            onClick={() => {
              onChange((l) => l.filter((i) => i.id !== q.id));
              setRemoved({ q, at });
            }}
          >
            حذف
          </button>
        </div>
      ))}
      {removed && (
        <UndoBar
          text="حُذف السؤال"
          onUndo={() => {
            onChange((l) => [...l.slice(0, removed.at), removed.q, ...l.slice(removed.at)]);
            setRemoved(null);
          }}
        />
      )}
      <form className={x.form} onSubmit={submit} noValidate>
        <label className={x.field}>
          <span>سؤال جديد</span>
          <input className={x.input} value={text} onChange={(e) => setText(e.target.value)} aria-invalid={!!error} />
          {error && <em className={x.error}>{error}</em>}
        </label>
        <button className={x.btn}>إضافة السؤال</button>
      </form>
    </section>
  );
}

function ApptForm({ initial, onSave }: { initial?: Appt; onSave: (a: Appt) => void }) {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [doctor, setDoctor] = useState(initial?.doctor ?? '');
  const [date, setDate] = useState(initial?.date ?? addDays(todayIso(), 7));
  const [time, setTime] = useState(initial?.time ?? '17:00');
  const [note, setNote] = useState(initial?.note ?? '');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const errors = {
    title: title.trim() ? '' : 'اكتبي نوع الموعد',
    date: date >= todayIso() || (!!initial && date === initial.date) ? '' : 'اختاري تاريخاً من اليوم فصاعداً',
    time: time ? '' : 'حددي الوقت',
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (Object.values(errors).some(Boolean)) return;
    run(() => onSave({ id: initial?.id ?? uid(), title: title.trim(), doctor: doctor.trim(), date, time, done: initial?.done ?? false, note: note.trim() || undefined }));
  };
  const err = (k: keyof typeof errors) => tried && errors[k] && <em className={x.error}>{errors[k]}</em>;
  return (
    <form className={x.form} onSubmit={submit} noValidate>
      <label className={x.field}>
        <span>نوع الموعد</span>
        <input className={x.input} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="متابعة" aria-invalid={tried && !!errors.title} />
        {err('title')}
      </label>
      <label className={x.field}>
        <span>الطبيبة أو العيادة (اختياري)</span>
        <input className={x.input} value={doctor} onChange={(e) => setDoctor(e.target.value)} />
      </label>
      <div className={x.duo}>
        <label className={x.field}>
          <span>التاريخ</span>
          <PickerField type="date" min={initial && initial.date < todayIso() ? initial.date : todayIso()} value={date} onChange={(e) => setDate(e.target.value)} aria-invalid={tried && !!errors.date} />
          {err('date')}
        </label>
        <label className={x.field}>
          <span>الوقت</span>
          <PickerField type="time" value={time} onChange={(e) => setTime(e.target.value)} aria-invalid={tried && !!errors.time} />
          {err('time')}
        </label>
      </div>
      <label className={x.field}>
        <span>ملاحظة (اختياري)</span>
        <input className={x.input} value={note} onChange={(e) => setNote(e.target.value)} placeholder="صيام 8 ساعات" />
      </label>
      <button className={x.primary} disabled={pending}>{pending ? 'جارٍ الحفظ' : 'حفظ الموعد'}</button>
    </form>
  );
}

function Care({ week, appts, done, questions, onQuestions, onCopy, onEdit, onToggleAppt, onRemove, onAdd, onToggleTest }: { questions: Question[]; onQuestions: (next: (q: Question[]) => Question[]) => void; onCopy: () => void; onEdit: (a: Appt) => void; week: number; appts: Appt[]; done: string[]; onToggleAppt: (id: string) => void; onRemove: (a: Appt) => void; onAdd: () => void; onToggleTest: (id: string) => void }) {
  const [view, setView] = useState<'upcoming' | 'past'>('upcoming');
  const list = appts
    .filter((a) => (view === 'past' ? a.done : !a.done))
    .sort((a, b) => (view === 'past' ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)));
  return (
    <div className={x.page}>
      <header className={x.head}>
        <h1 className={x.h1}>المتابعة</h1>
        <button type="button" className={x.primary} onClick={onAdd}>إضافة موعد</button>
      </header>
      <div className={x.switch} role="group" aria-label="عرض المواعيد">
        <button type="button" aria-pressed={view === 'upcoming'} onClick={() => setView('upcoming')}>القادمة</button>
        <button type="button" aria-pressed={view === 'past'} onClick={() => setView('past')}>المنتهية</button>
      </div>
      {list.length === 0 ? (
        <p className={x.empty}>{view === 'past' ? 'لا مواعيد منتهية بعد. علّمي الموعد بأنه تم فيظهر هنا.' : 'لا مواعيد قادمة. أضيفي موعدك التالي من الزر أعلاه.'}</p>
      ) : (
        <div className={x.scroll}>
          <table className={`${x.table} ${x.appts}`}>
            <thead>
              <tr>
                <th scope="col">التاريخ</th>
                <th scope="col">النوع</th>
                <th scope="col">الطبيبة</th>
                <th scope="col">الوقت</th>
                <th scope="col">إجراءات</th>
              </tr>
            </thead>
            <tbody>
              {list.map((a) => (
                <tr key={a.id}>
                  <td>
                    <time dateTime={a.date}>{gDate(a.date)}</time>
                    {!a.done && a.date < todayIso() && <small className={x.late}>فات موعده</small>}
                  </td>
                  <td>
                    {a.title}
                    {a.note && <small className={x.apptNote}>{a.note}</small>}
                  </td>
                  <td>{a.doctor || <span className={x.muted}>غير مسجل</span>}</td>
                  <td>{hm(a.time)}</td>
                  <td>
                    <div className={x.actions}>
                      <button type="button" className={x.textBtn} onClick={() => onToggleAppt(a.id)}>{a.done ? 'إرجاع للقادمة' : 'تم الموعد'}</button>
                      <button type="button" className={x.textBtn} onClick={() => onEdit(a)}>تعديل</button>
                      <button type="button" className={x.textBtn} onClick={() => onRemove(a)}>حذف</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <button type="button" className={`${x.btn} ${x.copySummary}`} onClick={onCopy}>انسخي ملخص الزيارة</button>
      <Questions items={questions} onChange={onQuestions} />
      <section className={x.section}>
        <h2 className={x.h2}>قائمة الفحوصات</h2>
        <div className={x.scroll}>
          <table className={`${x.table} ${x.tests}`}>
            <thead>
              <tr>
                <th scope="col">أُجري</th>
                <th scope="col">الفحص</th>
                <th scope="col">التوقيت</th>
                <th scope="col">الحالة</th>
              </tr>
            </thead>
            {[1, 2, 3].map((tri) => (
              <tbody key={tri}>
                <tr className={x.group}>
                  <th colSpan={4} scope="colgroup">
                    {TRI_NAMES[tri]}
                    {tri === trimester(week) && '، مرحلتك الآن'}
                  </th>
                </tr>
                {TESTS.filter((t) => t.tri === tri).map((t) => (
                  <tr key={t.id}>
                    <td>
                      <label className={x.tick}>
                        <input type="checkbox" aria-label={t.name} checked={done.includes(t.id)} onChange={() => onToggleTest(t.id)} />
                      </label>
                    </td>
                    <td>{t.name}</td>
                    <td>{t.when}</td>
                    <td>{done.includes(t.id) ? <b className={x.stamp}>تم</b> : week > t.to ? <span className={x.late}>فات موعده</span> : null}</td>
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
        <p className={x.note}>توقيت الفحوصات إرشادي، وطبيبتك تحدد ما يناسبك.</p>
      </section>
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

function Kicks({ live, setLive, history, setHistory, notify }: { live: KickLive | null; setLive: (v: KickLive | null) => void; history: KickSession[]; setHistory: (next: (h: KickSession[]) => KickSession[]) => void; notify: Notify }) {
  const [removed, setRemoved] = useState<KickSession | null>(null);
  const [result, setResult] = useState<{ count: number; seconds: number } | null>(null);
  const now = useNow(!!live);
  const elapsed = live ? Math.max(0, (now - live.start) / 1000) : 0;
  const stale = !!live && elapsed >= KICK_LIMIT_SEC;
  const count = live?.kicks ?? result?.count ?? 0;
  const seconds = live ? elapsed : (result?.seconds ?? 0);

  const finish = (kicks: number) => {
    if (!live) return;
    if (kicks === 0) {
      setLive(null);
      notify('أُلغيت الجلسة دون تسجيل', 'err');
      return;
    }
    const start = new Date(live.start);
    const time = `${String(start.getHours()).padStart(2, '0')}:${String(start.getMinutes()).padStart(2, '0')}`;
    const took = Math.min(KICK_LIMIT_SEC, Math.max(1, Math.round((Date.now() - live.start) / 1000)));
    setHistory((h) => [{ id: uid(), date: localIso(start), time, count: kicks, seconds: took }, ...h]);
    setResult({ count: kicks, seconds: took });
    setLive(null);
    notify('حُفظت الجلسة');
  };
  const tap = () => {
    if (!live) {
      setResult(null);
      setLive({ start: Date.now(), kicks: 1 });
    } else if (live.kicks + 1 >= KICK_GOAL) finish(live.kicks + 1);
    else setLive({ ...live, kicks: live.kicks + 1 });
  };

  return (
    <>
      <div className={x.counter}>
        <ol className={x.dots} aria-hidden="true">
          {Array.from({ length: KICK_GOAL }, (_, i) => (
            <li key={i} className={i < count ? x.dotOn : ''}>{i + 1}</li>
          ))}
        </ol>
        <button type="button" className={x.bigBtn} onClick={tap} disabled={stale}>
          <b className={x.num}>{count}</b>
          <span>{live ? 'اضغطي عند كل حركة' : result ? 'ابدئي جلسة جديدة' : 'أول حركة تبدأ الجلسة'}</span>
        </button>
        <p className={x.elapsed} role="timer">المدة <span className={x.num}>{clock(seconds)}</span></p>
        {result && !live && (
          <p className={x.kickResult} role="status">
            {kickCount(result.count)} في {minutesText(result.seconds)}
          </p>
        )}
        {stale && (
          <div className={x.stale} role="alert">
            <p>مرّت ساعتان على بدء الجلسة. احفظيها أو ألغيها.</p>
            <div className={x.actions}>
              <button type="button" className={x.primary} disabled={count === 0} onClick={() => finish(count)}>حفظ الجلسة</button>
              <button type="button" className={x.btn} onClick={() => finish(0)}>إلغاء الجلسة</button>
            </div>
          </div>
        )}
        <div className={x.actions} hidden={stale}>
          <button type="button" className={x.btn} disabled={!live || count === 0} onClick={() => live && setLive({ ...live, kicks: count - 1 })}>تراجع عن حركة</button>
          <button type="button" className={x.btn} disabled={!live} onClick={() => finish(count)}>{live && count === 0 ? 'إلغاء الجلسة' : 'إنهاء وحفظ'}</button>
        </div>
        <p className={x.note}>إن قلّت الحركة عن المعتاد، تواصلي مع طبيبتك أو الطوارئ دون انتظار.</p>
      </div>
      <section className={x.section}>
        <h2 className={x.h2}>الجلسات السابقة</h2>
        {removed && (
          <UndoBar
            text="حُذفت الجلسة"
            onUndo={() => {
              setHistory((h) => [removed, ...h].sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`)));
              setRemoved(null);
            }}
          />
        )}
        {history.length === 0 ? (
          <p className={x.empty}>لا جلسات محفوظة. اضغطي الزر الكبير لبدء أول جلسة.</p>
        ) : (
          <div className={x.scroll}>
            <table className={x.table}>
              <thead>
                <tr>
                  <th scope="col">التاريخ</th>
                  <th scope="col">الحركات</th>
                  <th scope="col">المدة</th>
                  <th scope="col"><span className={x.srOnly}>حذف</span></th>
                </tr>
              </thead>
              <tbody>
                {history.map((k) => (
                  <tr key={k.id}>
                    <td>
                      {gDate(k.date)}
                      <small>{hm(k.time)}</small>
                    </td>
                    <td className={x.num}>{k.count}</td>
                    <td>{minutesText(k.seconds)}</td>
                    <td>
                      <button
                        type="button"
                        className={x.textBtn}
                        aria-label={`حذف جلسة ${gDate(k.date)}`}
                        onClick={() => {
                          setHistory((h) => h.filter((i) => i.id !== k.id));
                          setRemoved(k);
                        }}
                      >
                        حذف
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

function Waves({ start, setStart, waves, setWaves, notify, onClear }: { start: number | null; setStart: (v: number | null) => void; waves: Wave[]; setWaves: (next: (w: Wave[]) => Wave[]) => void; notify: Notify; onClear: () => void }) {
  const [removed, setRemoved] = useState<Wave | null>(null);
  const now = useNow(true);
  const seconds = start === null ? 0 : Math.max(0, (now - start) / 1000);
  const hour = lastHour(waves, now);
  const days = [...new Set(waves.map((w) => localIso(new Date(w.start))))];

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
          <b className={x.num}>{clock(seconds)}</b>
          <span>{start === null ? 'ابدئي مع بداية الانقباض' : 'أوقفي عند انتهائه'}</span>
        </button>
      </div>
      <section className={x.section}>
        <header className={x.head}>
          <h2 className={x.h2}>السجل</h2>
          <button type="button" className={x.textBtn} disabled={!waves.length} onClick={onClear}>مسح السجل</button>
        </header>
        {removed && (
          <UndoBar
            text="حُذف الانقباض"
            onUndo={() => {
              setWaves((l) => [removed, ...l].sort((a, b) => b.start - a.start));
              setRemoved(null);
            }}
          />
        )}
        {waves.length === 0 ? (
          <p className={x.empty}>لا انقباضات مسجلة. كل تسجيل يظهر هنا مع الفاصل عن سابقه.</p>
        ) : (
          <div className={x.scroll}>
            <table className={x.table}>
              <thead>
                <tr>
                  <th scope="col">البداية</th>
                  <th scope="col">المدة</th>
                  <th scope="col">الفاصل</th>
                  <th scope="col"><span className={x.srOnly}>حذف</span></th>
                </tr>
              </thead>
              {days.map((day) => {
                const list = waves.filter((w) => localIso(new Date(w.start)) === day);
                return (
                  <tbody key={day}>
                    <tr className={x.group}>
                      <th className={x.dayHead} colSpan={4} scope="colgroup">
                        {day === todayIso() ? 'اليوم' : gDate(day, { weekday: 'long', day: 'numeric', month: 'long' })}
                      </th>
                    </tr>
                    {list.map((w, i) => {
                      const gap = i + 1 < list.length ? (w.start - list[i + 1].start) / 1000 : null;
                      return (
                        <tr key={w.id}>
                          <td>{wallTime(w.start)}</td>
                          <td className={x.num}>{clock(w.seconds)}</td>
                          <td className={x.num}>{gap !== null && gap < 3600 ? clock(gap) : ''}</td>
                          <td>
                            <button
                              type="button"
                              className={x.textBtn}
                              aria-label={`حذف انقباض ${wallTime(w.start)}`}
                              onClick={() => {
                                setWaves((l) => l.filter((v) => v.id !== w.id));
                                setRemoved(w);
                              }}
                            >
                              حذف
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                );
              })}
              <tfoot>
                <tr>
                  <th scope="row">انقباضات آخر ساعة: <span className={x.num}>{hour.count}</span> (المتوسط)</th>
                  <td>{hour.duration}</td>
                  <td>{hour.gap}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
        <p className={x.note}>إن اشتد الألم أو شعرتِ بأي شيء يقلقك، تواصلي مع طبيبتك أو الطوارئ دون انتظار.</p>
      </section>
    </>
  );
}

/* ───────── bag ───────── */
function Bag({ items, packed, onToggle, onAdd, onRemove, onRestore }: { items: BagItem[]; packed: string[]; onToggle: (id: string) => void; onAdd: (i: BagItem) => void; onRemove: (i: BagItem) => void; onRestore: (i: BagItem, at: number, wasPacked: boolean) => void }) {
  const [removed, setRemoved] = useState<{ item: BagItem; at: number; wasPacked: boolean } | null>(null);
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
      <p>{items.length === 0 ? 'القائمة فارغة' : ready === items.length ? 'الحقيبة جاهزة' : `جُهّز ${ready} من ${items.length}`}</p>
      <div className={x.switch} role="group" aria-label="تصفية الأغراض">
        <button type="button" aria-pressed={!only} onClick={() => setOnly(false)}>الكل</button>
        <button type="button" aria-pressed={only} onClick={() => setOnly(true)}>المتبقي</button>
      </div>
      {removed && (
        <UndoBar
          text={`حُذف «${removed.item.name}»`}
          onUndo={() => {
            onRestore(removed.item, removed.at, removed.wasPacked);
            setRemoved(null);
          }}
        />
      )}
      {items.length === 0 && <p className={x.empty}>لا أغراض في القائمة. أضيفي أول غرض من النموذج أدناه.</p>}
      {items.length > 0 && shown.length === 0 && (
        <p className={x.empty}>
          كل شيء في الحقيبة. <button type="button" className={x.textBtn} onClick={() => setOnly(false)}>عرض الكل</button>
        </p>
      )}
      {shown.length > 0 && (
        <table className={x.table}>
          {GROUPS.map((g) => {
            const list = shown.filter((i) => i.group === g.id);
            return list.length ? (
              <tbody key={g.id}>
                <tr className={x.group}>
                  <th colSpan={2} scope="colgroup">{g.label}</th>
                </tr>
                {list.map((i) => (
                  <tr key={i.id}>
                    <td>
                      <label className={x.check}>
                        <input type="checkbox" checked={packed.includes(i.id)} onChange={() => onToggle(i.id)} />
                        <span>{i.name}</span>
                      </label>
                    </td>
                    <td className={x.end}>
                      <button
                        type="button"
                        className={x.textBtn}
                        aria-label={`حذف ${i.name}`}
                        onClick={() => {
                          setRemoved({ item: i, at: items.indexOf(i), wasPacked: packed.includes(i.id) });
                          onRemove(i);
                        }}
                      >
                        حذف
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            ) : null;
          })}
        </table>
      )}
      <form className={`${x.section} ${x.form}`} onSubmit={submit} noValidate>
        <h2 className={x.h2}>أضيفي غرضاً</h2>
        <label className={x.field}>
          <span>اسم الغرض</span>
          <input className={x.input} value={name} onChange={(e) => setName(e.target.value)} aria-invalid={!!error} />
          {error && <em className={x.error}>{error}</em>}
        </label>
        <label className={x.field}>
          <span>القسم</span>
          <select className={x.input} value={group} onChange={(e) => setGroup(e.target.value as Group)}>
            {GROUPS.map((g) => (
              <option key={g.id} value={g.id}>{g.label}</option>
            ))}
          </select>
        </label>
        <button className={x.primary} disabled={pending}>{pending ? 'جارٍ الإضافة' : 'إضافة للحقيبة'}</button>
      </form>
    </div>
  );
}

/* ───────── setup ───────── */
function Setup({ due, name, onSave }: { due: string; name: string; onSave: (due: string, name: string) => void }) {
  const [who, setWho] = useState(name);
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
  const rangeError = () => setError(`اختاري تاريخاً بين ${gDate(min)} و${gDate(max)}`);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!valid) return rangeError();
    setError('');
    run(() => onSave(result, who.trim()));
  };

  return (
    <div className={x.page}>
      <h1 className={x.h1}>موعد ولادتك</h1>
      <form className={x.form} onSubmit={submit} noValidate>
        <fieldset className={x.step}>
          <legend className={x.h2}>1. طريقة الحساب</legend>
          <label className={x.check}>
            <input type="radio" name="umuma-mode" checked={mode === 'due'} onChange={() => pick('due')} />
            <span>أعرف الموعد</span>
          </label>
          <label className={x.check}>
            <input type="radio" name="umuma-mode" checked={mode === 'lmp'} onChange={() => pick('lmp')} />
            <span>من آخر دورة</span>
          </label>
        </fieldset>
        <section className={x.section}>
          <h2 className={x.h2}>2. التاريخ</h2>
          <label className={x.field}>
            <span>{mode === 'due' ? 'الموعد المتوقع للولادة' : 'أول يوم من آخر دورة'}</span>
            <PickerField type="date" min={min} max={max} value={date} onChange={(e) => setDate(e.target.value)} aria-invalid={!!error} />
            {error && <em className={x.error}>{error}</em>}
          </label>
          <label className={x.field}>
            <span>الاسم (اختياري)</span>
            <input className={x.input} value={who} onChange={(e) => setWho(e.target.value)} maxLength={30} autoComplete="given-name" />
          </label>
        </section>
        <section className={x.section}>
          <h2 className={x.h2}>3. راجعي النتيجة واحفظي</h2>
          {valid && (
            <table className={`${x.table} ${x.facts}`} role="status">
              <tbody>
                <tr>
                  <th scope="row">أنتِ في الأسبوع</th>
                  <td className={x.num}>{pregnancy(result).week}</td>
                </tr>
                <tr>
                  <th scope="row">الموعد المتوقع</th>
                  <td>
                    {gDate(result, { day: 'numeric', month: 'long', year: 'numeric' })}
                    <small>{hijri(result)}</small>
                  </td>
                </tr>
              </tbody>
            </table>
          )}
          <button className={x.primary} disabled={pending}>{pending ? 'جارٍ الحفظ' : 'حفظ الموعد'}</button>
        </section>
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

const NAV: Page[] = ['home', 'week', 'care', 'count', 'bag'];

export default function Umuma() {
  const { page, param, go, href } = useRoute('umuma', PAGES, PAGES[0]);
  const [due, setDue] = usePersisted('umuma:due', () => addDays(todayIso(), TERM_DAYS - 24 * 7 - 2));
  const [appts, setAppts] = usePersisted<Appt[]>('umuma:appts2', seedAppts);
  const [tests, setTests] = usePersisted<string[]>('umuma:tests', ['t-blood', 't-first', 't-anatomy']);
  const [bag, setBag] = usePersisted<BagItem[]>('umuma:bag2', SEED_BAG);
  const [packed, setPacked] = usePersisted<string[]>('umuma:packed', ['b4', 'b9', 'b11']);
  const [name, setName] = usePersisted('umuma:name', '');
  const [sample, setSample] = usePersisted('umuma:sample', true);
  const [questions, setQuestions] = usePersisted<Question[]>('umuma:questions', seedQuestions);
  const [kickLive, setKickLive] = usePersisted<KickLive | null>('umuma:kickLive', null);
  const [kicks, setKicks] = usePersisted<KickSession[]>('umuma:kicks2', seedKicks);
  const [waveStart, setWaveStart] = usePersisted<number | null>('umuma:waveLive', null);
  const [waves, setWaves] = usePersisted<Wave[]>('umuma:waves', []);
  const [editing, setEditing] = useState<Appt | 'new' | null>(null);
  const [manual, setManual] = useState('');
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [toast, notify] = useToast();
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    root.current?.scrollTo({ top: 0 });
  }, [page, param]);
  // seeded records carry fixed ids; anything the visitor added has a uid and stays
  useStartBlank(() => {
    setSample(false);
    setAppts((l) => l.filter((a) => !/^ap-\d+$/.test(a.id)));
    setQuestions((l) => l.filter((q) => !/^q-\d+$/.test(q.id)));
    setKicks((l) => l.filter((k) => !/^k-\d+$/.test(k.id)));
    setTests((l) => l.filter((id) => !['t-blood', 't-first', 't-anatomy'].includes(id)));
    setPacked((l) => l.filter((id) => !['b4', 'b9', 'b11'].includes(id)));
    go('setup');
  });

  const titles: Record<Page, string> = { home: 'الرئيسية', week: 'أسبوعك', care: 'المتابعة', count: 'العدّادات', bag: 'حقيبة المستشفى', setup: 'موعد الولادة' };
  useTitle(`${titles[page]} | أمومة`);

  const week = pregnancy(due).week;
  const shownWeek = param ? Number(param) : Math.min(week, WEEKS);
  const counter = param || 'kicks';
  const flip = (list: string[], id: string) => (list.includes(id) ? list.filter((i) => i !== id) : [...list, id]);

  const visitSummary = () => {
    const p = pregnancy(due);
    const next = appts.filter((a) => !a.done && a.date >= todayIso()).sort((a, b) => a.date.localeCompare(b.date))[0];
    const hour = lastHour(waves, Date.now());
    const doneTests = TESTS.filter((t) => tests.includes(t.id)).map((t) => `- ${t.name}`);
    const open = questions.filter((q) => !q.done).map((q) => `- ${q.text}`);
    return [
      `ملخص الزيارة${name ? ` | ${name}` : ''}`,
      `عمر الحمل: ${ageText(p.days)}`,
      `الموعد المتوقع: ${gDate(due, { day: 'numeric', month: 'long', year: 'numeric' })} (${hijri(due)})`,
      `الموعد القادم: ${next ? `${next.title}، ${gDate(next.date)}، ${hm(next.time)}` : 'لا يوجد'}`,
      '',
      'آخر جلسات الركلات:',
      ...(kicks.length ? kicks.slice(0, 7).map((k) => `- ${gDate(k.date)} ${hm(k.time)}: ${kickCount(k.count)} في ${minutesText(k.seconds)}`) : ['لا يوجد']),
      '',
      hour.count ? `انقباضات آخر ساعة: ${hour.count}، متوسط المدة ${hour.duration}، متوسط الفاصل ${hour.gap}` : 'انقباضات آخر ساعة: لا يوجد',
      '',
      'الفحوصات المكتملة:',
      ...(doneTests.length ? doneTests : ['لا يوجد']),
      '',
      'أسئلة للطبيبة:',
      ...(open.length ? open : ['لا يوجد']),
    ].join('\n');
  };
  const copySummary = async () => {
    const text = visitSummary();
    try {
      await navigator.clipboard.writeText(text);
      notify('نُسخ الملخص');
    } catch {
      setManual(text);
    }
  };

  const body = () => {
    switch (page) {
      case 'home':
        return <Home due={due} appts={appts} done={tests} packed={bag.filter((i) => packed.includes(i.id)).length} total={bag.length} href={href} go={go} />;
      case 'week':
        return Number.isInteger(shownWeek) && shownWeek >= 1 && shownWeek <= WEEKS ? <Week week={shownWeek} current={Math.min(week, WEEKS)} href={href} go={go} /> : <Missing href={href} go={go} />;
      case 'care':
        return (
          <Care
            week={week}
            appts={appts}
            done={tests}
            onAdd={() => setEditing('new')}
            onEdit={setEditing}
            questions={questions}
            onQuestions={setQuestions}
            onCopy={copySummary}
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
              <Kicks live={kickLive} setLive={setKickLive} history={kicks} setHistory={setKicks} notify={notify} />
            ) : (
              <Waves
                start={waveStart}
                setStart={setWaveStart}
                waves={waves}
                setWaves={setWaves}
                notify={notify}
                onClear={() =>
                  setConfirm({
                    title: 'مسح سجل الانقباضات',
                    text: 'ستُحذف كل التسجيلات ولا يمكن استرجاعها.',
                    run: () => {
                      setWaves([]);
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
            onRemove={(i) => {
              setBag((b) => b.filter((v) => v.id !== i.id));
              setPacked((p) => p.filter((v) => v !== i.id));
            }}
            onRestore={(i, at, wasPacked) => {
              setBag((b) => [...b.slice(0, at), i, ...b.slice(at)]);
              if (wasPacked) setPacked((p) => [...p, i.id]);
            }}
          />
        );
      case 'setup':
        return (
          <Setup
            due={due}
            name={name}
            onSave={(d, n) => {
              setDue(d);
              setName(n);
              notify('حُفظ موعد الولادة');
              go('home');
            }}
          />
        );
    }
  };

  const owner = name ? `ملف ${name}` : sample ? 'ملف نورة' : 'ملف المتابعة';
  const section: Page = page === 'setup' ? 'home' : page;

  return (
    <div className={x.theme} ref={root}>
      <header className={x.top}>
        <div className={x.masthead}>
          <span className={x.wordmark}>أمومة</span>
          <span className={x.owner}>{owner}</span>
        </div>
        <nav className={x.nav} aria-label="أقسام التطبيق">
          {NAV.map((p) => (
            <Link key={p} to={href(p)} go={() => go(p)} current={section === p}>{titles[p]}</Link>
          ))}
        </nav>
      </header>
      <main className={x.main} key={`${page}-${param}`}>
        {page !== 'home' && (
          <nav className={x.crumbs} aria-label="مسار الصفحة">
            <Link to={href('home')} go={() => go('home')}>{titles.home}</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">{titles[page]}</span>
          </nav>
        )}
        {body()}
      </main>
      {editing && (
        <Sheet title={editing === 'new' ? 'موعد جديد' : 'تعديل الموعد'} onClose={() => setEditing(null)}>
          <ApptForm
            initial={editing === 'new' ? undefined : editing}
            onSave={(a) => {
              setAppts((l) => (l.some((i) => i.id === a.id) ? l.map((i) => (i.id === a.id ? a : i)) : [...l, a]));
              setEditing(null);
              notify('حُفظ الموعد');
            }}
          />
        </Sheet>
      )}
      {manual && (
        <Sheet title="ملخص الزيارة" onClose={() => setManual('')}>
          <label className={x.field}>
            <span>تعذّر النسخ تلقائياً. حددي النص وانسخيه.</span>
            <textarea className={`${x.input} ${x.summaryText}`} readOnly rows={12} value={manual} onFocus={(e) => e.currentTarget.select()} />
          </label>
        </Sheet>
      )}
      {confirm && (
        <Sheet title={confirm.title} onClose={() => setConfirm(null)}>
          <p>{confirm.text}</p>
          <div className={x.actions}>
            <button type="button" className={x.btn} onClick={() => setConfirm(null)}>إلغاء</button>
            <button
              type="button"
              className={x.danger}
              onClick={() => {
                confirm.run();
                setConfirm(null);
              }}
            >
              تأكيد الحذف
            </button>
          </div>
        </Sheet>
      )}
      <Toast toast={toast} />
    </div>
  );
}
