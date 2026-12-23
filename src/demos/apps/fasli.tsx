import '@fontsource/cairo/400.css';
import '@fontsource/cairo/600.css';
import '@fontsource/cairo/700.css';
import '@fontsource/cairo/800.css';
import { useEffect, useState, type FormEvent } from 'react';
import { arCount, Empty, gDate, PhoneStage, TabBar, timeLabel, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, s, Tag, Toast, type Tone } from '../ui';
import x from './fasli.module.css';

/* ───────── البيانات التجريبية ───────── */
type ChildId = 'salman' | 'joud' | 'turki';
interface Child {
  id: ChildId;
  name: string;
  female: boolean;
  grade: string;
  theme: 'violet' | 'berry' | 'teal';
  /** نقاط السلوك الإيجابي من الأحد إلى الخميس */
  points: number[];
  stop: string;
}
const children: Child[] = [
  { id: 'salman', name: 'سلمان', female: false, grade: 'الصف الرابع، شعبة أ', theme: 'violet', points: [3, 5, 2, 4, 3], stop: 'حي الياسمين' },
  { id: 'joud', name: 'جود', female: true, grade: 'الصف الثاني، شعبة ب', theme: 'berry', points: [4, 2, 5, 5, 4], stop: 'حي الياسمين' },
  { id: 'turki', name: 'تركي', female: false, grade: 'الصف السادس، شعبة ج', theme: 'teal', points: [1, 3, 3, 2, 4], stop: 'حي النرجس' },
];

const t0 = todayIso();
const weekday = (iso: string) => new Date(`${iso}T00:00:00`).getDay();
const isSchoolDay = (iso: string) => weekday(iso) <= 4;
const upcomingDays = Array.from({ length: 11 }, (_, i) => addDays(t0, i)).filter(isSchoolDay).slice(0, 7);
const schoolDate = upcomingDays[0];
const todayIndex = weekday(schoolDate);
const week = Array.from({ length: 5 }, (_, i) => addDays(schoolDate, i - todayIndex));
const dayName = (iso: string) => gDate(iso, { weekday: 'long' });
const shortDay = (iso: string) => gDate(iso, { weekday: 'long', day: 'numeric', month: 'long' });

interface Lesson {
  at: number;
  subject: string;
  teacher: string;
  note?: string;
}
const lessons: Record<ChildId, Lesson[]> = {
  salman: [
    { at: 420, subject: 'القرآن الكريم', teacher: 'أ. عبدالله الشهري', note: 'أتمّ حفظ سورة الملك إلى الآية 15 بإتقان.' },
    { at: 470, subject: 'الرياضيات', teacher: 'أ. فهد العتيبي', note: 'شارك في حل مسائل الكسور على السبورة.' },
    { at: 540, subject: 'العلوم', teacher: 'أ. ماجد القحطاني' },
    { at: 615, subject: 'لغتي', teacher: 'أ. سعد الدوسري', note: 'يحتاج إلى مراجعة التاء المربوطة والمفتوحة.' },
    { at: 690, subject: 'التربية البدنية', teacher: 'أ. نايف الحربي' },
  ],
  joud: [
    { at: 420, subject: 'لغتي', teacher: 'أ. نورة السبيعي', note: 'قرأت القصة أمام زميلاتها بصوت واضح.' },
    { at: 470, subject: 'الرياضيات', teacher: 'أ. هند المطيري' },
    { at: 540, subject: 'التربية الفنية', teacher: 'أ. ريم الغامدي', note: 'أحضروا ألواناً مائية يوم الأحد القادم.' },
    { at: 615, subject: 'العلوم', teacher: 'أ. أمل الزهراني' },
    { at: 690, subject: 'اللغة الإنجليزية', teacher: 'أ. لمى العنزي' },
  ],
  turki: [
    { at: 420, subject: 'الرياضيات', teacher: 'أ. فهد العتيبي', note: 'اختبار قصير في النسبة الأسبوع القادم.' },
    { at: 470, subject: 'اللغة الإنجليزية', teacher: 'أ. ياسر البقمي' },
    { at: 540, subject: 'الدراسات الاجتماعية', teacher: 'أ. خالد الشمري' },
    { at: 615, subject: 'المهارات الرقمية', teacher: 'أ. تركي العمري', note: 'أنهى مشروع العرض التقديمي قبل الموعد.' },
    { at: 690, subject: 'العلوم', teacher: 'أ. ماجد القحطاني' },
  ],
};

interface Homework {
  id: string;
  child: ChildId;
  subject: string;
  title: string;
  details: string;
  due: string;
}
const homework: Homework[] = [
  { id: 'hw1', child: 'salman', subject: 'الرياضيات', title: 'تمارين الكسور المتكافئة', details: 'حل التمارين من 1 إلى 8 في كتاب النشاط، صفحة 46.', due: addDays(t0, 1) },
  { id: 'hw2', child: 'salman', subject: 'لغتي', title: 'إملاء التاء المربوطة', details: 'كتابة عشر كلمات تنتهي بتاء مربوطة وعشر بتاء مفتوحة.', due: addDays(t0, 2) },
  { id: 'hw3', child: 'salman', subject: 'العلوم', title: 'رسم دورة الماء', details: 'رسم دورة الماء في الطبيعة مع كتابة اسم كل مرحلة.', due: addDays(t0, 5) },
  { id: 'hw4', child: 'joud', subject: 'لغتي', title: 'قراءة قصة النخلة', details: 'قراءة القصة مرتين بصوت مسموع ثم تلوين الغلاف.', due: addDays(t0, 1) },
  { id: 'hw5', child: 'joud', subject: 'الرياضيات', title: 'الجمع ضمن 100', details: 'حل ورقة العمل المرفقة في حقيبة الطالبة.', due: addDays(t0, 3) },
  { id: 'hw6', child: 'turki', subject: 'الدراسات الاجتماعية', title: 'خريطة مناطق المملكة', details: 'تحديد المناطق الإدارية على خريطة صماء.', due: addDays(t0, 4) },
];

interface Subject {
  id: string;
  name: string;
  scores: number[];
  comment: string;
}
const grades: Record<ChildId, Subject[]> = {
  salman: [
    { id: 'math', name: 'الرياضيات', scores: [78, 82, 80, 86, 88, 92], comment: 'تقدم واضح في الكسور، واصلوا التدريب بأمثلة من البيت.' },
    { id: 'arabic', name: 'لغتي', scores: [90, 86, 88, 82, 80, 79], comment: 'الإملاء يحتاج إلى عشر دقائق مراجعة يومياً.' },
    { id: 'science', name: 'العلوم', scores: [85, 87, 86, 88, 87, 88], comment: 'مستوى ثابت ومشاركة جيدة في التجارب.' },
    { id: 'quran', name: 'القرآن الكريم', scores: [92, 94, 95, 96, 98, 99], comment: 'حفظ متقن وتلاوة مرتلة.' },
  ],
  joud: [
    { id: 'arabic', name: 'لغتي', scores: [88, 90, 92, 93, 95, 97], comment: 'قارئة واثقة، شجعوها على قصص أطول.' },
    { id: 'math', name: 'الرياضيات', scores: [84, 80, 83, 85, 89, 91], comment: 'تحسنت في الجمع مع الحمل.' },
    { id: 'english', name: 'اللغة الإنجليزية', scores: [91, 90, 92, 91, 90, 91], comment: 'تنطق الكلمات الجديدة نطقاً سليماً.' },
    { id: 'art', name: 'التربية الفنية', scores: [95, 96, 95, 97, 98, 98], comment: 'اختيار ألوان جميل.' },
  ],
  turki: [
    { id: 'math', name: 'الرياضيات', scores: [74, 70, 76, 73, 69, 68], comment: 'تراجع في النسبة والتناسب، يسعدني التنسيق معكم.' },
    { id: 'digital', name: 'المهارات الرقمية', scores: [88, 92, 94, 93, 97, 98], comment: 'متميز ويساعد زملاءه.' },
    { id: 'english', name: 'اللغة الإنجليزية', scores: [72, 75, 74, 78, 81, 83], comment: 'المحادثة في تحسن مستمر.' },
    { id: 'social', name: 'الدراسات الاجتماعية', scores: [80, 82, 81, 81, 82, 81], comment: 'أداء مستقر.' },
  ],
};

interface Thread {
  id: string;
  child: ChildId;
  teacher: string;
  role: string;
  greeting: string;
}
const threads: Thread[] = [
  { id: 't1', child: 'salman', teacher: 'أ. فهد العتيبي', role: 'معلم الرياضيات', greeting: 'السلام عليكم، سلمان تحسن كثيراً في الكسور هذا الأسبوع.' },
  { id: 't2', child: 'salman', teacher: 'أ. سعد الدوسري', role: 'معلم لغتي', greeting: 'أرجو مراجعة كلمات الإملاء معه قبل يوم الخميس.' },
  { id: 't3', child: 'joud', teacher: 'أ. نورة السبيعي', role: 'معلمة الصف', greeting: 'أهلاً بكم، جود كانت نجمة القراءة اليوم.' },
  { id: 't4', child: 'turki', teacher: 'أ. خالد الشمري', role: 'رائد الصف', greeting: 'مرحباً، نود تذكيركم بموعد تسليم مشروع الخريطة.' },
];

interface Message {
  id: string;
  mine: boolean;
  text: string;
  at: number;
}
const seedMessages: Record<string, Message[]> = Object.fromEntries(
  threads.map((t, i) => [t.id, [{ id: `${t.id}-0`, mine: false, text: t.greeting, at: 760 + i * 17 }]]),
);

const scripted: [RegExp, string][] = [
  [/غياب|غائب|مريض|إجازة|استئذان/, 'سلامات. أرسلوا طلب الغياب من التطبيق وسأرسل لكم ما فات من الدروس.'],
  [/واجب|تسليم|تمارين/, 'يكفي حل التمارين بخط واضح، ويمكن تسليمه حتى نهاية يوم الغد.'],
  [/درج|اختبار|تقييم/, 'الدرجات محدثة في صفحة التقييمات، والمستوى العام مطمئن.'],
  [/شكر|يعطيك|جزاك/, 'العفو، تعاونكم يصنع الفرق.'],
];
const fallbackReplies = ['وصلتني رسالتكم، سأتابع الموضوع في الحصة القادمة وأفيدكم.', 'تمام، سأنتبه لذلك غداً بإذن الله.'];
const replyTo = (text: string, turn: number) => scripted.find(([re]) => re.test(text))?.[1] ?? fallbackReplies[turn % fallbackReplies.length];
const quickLines = ['متى موعد تسليم الواجب؟', 'ما نتيجة آخر اختبار؟', 'شكراً لمتابعتكم'];

interface Absence {
  id: string;
  child: ChildId;
  date: string;
  reason: string;
  note: string;
}
interface Person {
  id: string;
  name: string;
  relation: string;
  phone: string;
}
const seedPeople: Person[] = [{ id: 'p1', name: 'سارة محمد الدوسري', relation: 'الأم', phone: '0551234567' }];
type Queue = Partial<Record<ChildId, { number: number; date: string }>>;
type Submitted = Record<string, { note: string; on: string }>;

const pages = ['day', 'homework', 'grades', 'chat', 'bus', 'pickup'] as const;
type Page = (typeof pages)[number];
const pageTitle: Record<Page, string> = { day: 'يوم ابني', homework: 'الواجبات', grades: 'التقييمات', chat: 'المحادثات', bus: 'الحافلة', pickup: 'الغياب والاستلام' };

type Status = 'present' | 'late' | 'excused' | 'upcoming';
const statusLabel: Record<Status, string> = { present: 'حاضر', late: 'متأخر', excused: 'بعذر', upcoming: 'قادم' };
const statusIcon: Record<Status, IconName> = { present: 'check', late: 'clock', excused: 'doc', upcoming: 'minus' };

function attendance(child: Child, date: string, absences: Absence[]): Status {
  if (absences.some((a) => a.child === child.id && a.date === date)) return 'excused';
  if (date > schoolDate || (date === schoolDate && date !== t0)) return 'upcoming';
  return child.id === 'turki' && date === week[1] && date < schoolDate ? 'late' : 'present';
}

/** صيغة المذكر أو المؤنث حسب الطفل */
const gender = (c: Child, male: string, female: string) => (c.female ? female : male);

interface Nav {
  href: (p: Page, param?: string) => string;
  go: (p: Page, param?: string) => void;
}

/* ───────── عناصر مشتركة ───────── */
function Sprout({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="11" fill="#7357d8" />
      <path d="M16 25v-9" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M16 17c-6 0-8-3-8-7 5 0 8 2 8 7z" fill="#e9f8f1" />
      <path d="M16 15c0-5 3-8 8-8 0 5-3 8-8 8z" fill="#ffc94d" />
    </svg>
  );
}

function ChildSwitch({ current, onPick }: { current: Child; onPick: (id: ChildId) => void }) {
  return (
    <div className={x.switch} role="group" aria-label="اختيار الابن أو الابنة">
      {children.map((c) => (
        <button key={c.id} type="button" className={`${x.kid} ${x[c.theme]}`} aria-pressed={c.id === current.id} onClick={() => onPick(c.id)}>
          <span className={x.face} aria-hidden="true">{c.name[0]}</span>
          <span>{c.name}</span>
          {c.id === current.id && <Icon name="check" size={14} />}
        </button>
      ))}
    </div>
  );
}

function Head({ title, sub, back }: { title: string; sub?: string; back?: { to: string; go: () => void } }) {
  return (
    <header className={x.head}>
      {back && (
        <Link to={back.to} go={back.go} className={x.back}>
          <Icon name="arrowR" />
          <span>رجوع</span>
        </Link>
      )}
      <h1>{title}</h1>
      {sub && <p>{sub}</p>}
    </header>
  );
}

function Missing({ nav, page }: { nav: Nav; page: Page }) {
  return (
    <>
      <Head title="غير موجود" />
      <Empty
        icon="search"
        title="لم نعثر على هذا العنصر"
        hint="ربما تغير الرابط أو حُذف العنصر."
        action={
          <Link to={nav.href(page)} go={() => nav.go(page)} className={`${s.btnPrimary} ${x.big}`}>
            العودة إلى {pageTitle[page]}
          </Link>
        }
      />
    </>
  );
}

/* ───────── حديقة السلوك ───────── */
function Garden({ points }: { points: (number | null)[] }) {
  const total = points.reduce<number>((a, p) => a + (p ?? 0), 0);
  const pointsText = (n: number) => arCount(n, 'نقطة واحدة', 'نقطتان', 'نقاط', 'نقطة');
  const label = `حديقة السلوك لهذا الأسبوع، ${pointsText(total)}. ${points.map((p, i) => `${dayName(week[i])}: ${p === null ? 'لم يأت بعد' : pointsText(p)}`).join('، ')}`;
  return (
    <section className={x.garden} aria-labelledby="fasli-garden">
      <div className={s.spread}>
        <h2 id="fasli-garden">حديقة هذا الأسبوع</h2>
        <strong className={x.score}>{pointsText(total)}</strong>
      </div>
      <svg viewBox="0 0 320 160" className={x.gardenArt} role="img" aria-label={label}>
        <circle cx="34" cy="28" r="15" fill="#ffc94d" />
        <path d="M0 132q80-14 160 0t160 0v28H0z" fill="#bfe8d3" />
        {points.map((p, i) => {
          const cx = 288 - i * 64;
          const height = p === null || p === 0 ? 0 : 20 + Math.min(p, 8) * 11;
          const top = 132 - height;
          return (
            <g key={week[i]}>
              <ellipse cx={cx} cy="133" rx="17" ry="5" fill="#8a6a4f" />
              {height > 0 && (
                <g className={x.plant} style={{ animationDelay: `${i * 90}ms` }}>
                  <path d={`M${cx} 132V${top}`} stroke="#23805a" strokeWidth="4" strokeLinecap="round" />
                  <path d={`M${cx} ${132 - height * 0.35}q-18-2-19-14q17-1 19 14M${cx} ${132 - height * 0.55}q17-2 19-14q-17-1-19 14`} fill="#3fae7c" />
                  {(p ?? 0) >= 3 ? (
                    <g fill="var(--accent)">
                      {[0, 72, 144, 216, 288].map((a) => (
                        <ellipse key={a} cx={cx} cy={top - 8} rx="5.5" ry="9" transform={`rotate(${a} ${cx} ${top})`} />
                      ))}
                      <circle cx={cx} cy={top} r="6" fill="#ffc94d" />
                    </g>
                  ) : (
                    <circle cx={cx} cy={top} r="6" fill="#ffc94d" />
                  )}
                </g>
              )}
              <text x={cx} y="153" textAnchor="middle" className={x.gardenDay}>
                {dayName(week[i])}
              </text>
            </g>
          );
        })}
      </svg>
      <p>كل نقطة إيجابية ترفع الزهرة، وتسليم الواجب يضيف نقطتين لزهرة اليوم.</p>
    </section>
  );
}

/* ───────── صفحة اليوم ───────── */
function Day({
  child,
  nav,
  absences,
  submitted,
  queue,
  setQueue,
  show,
}: {
  child: Child;
  nav: Nav;
  absences: Absence[];
  submitted: Submitted;
  queue: Queue;
  setQueue: (q: Queue) => void;
  show: (text: string) => void;
}) {
  const [pending, run] = usePending();
  const status = attendance(child, schoolDate, absences);
  const away = status === 'excused';
  const isToday = schoolDate === t0;
  const ticket = queue[child.id]?.date === t0 ? queue[child.id] : undefined;
  const bonus = homework.filter((h) => h.child === child.id && submitted[h.id]).length * 2;
  const points = child.points.map((p, i) => (i > todayIndex ? null : i === todayIndex ? p + bonus : p));
  const open = homework.filter((h) => h.child === child.id && !submitted[h.id]).length;
  const future = absences.filter((a) => a.child === child.id && a.date >= t0);
  const headline = away
    ? `${child.name} ${gender(child, 'غائب', 'غائبة')} بعذر`
    : status === 'upcoming'
      ? 'لا دوام اليوم'
      : `${child.name} ${gender(child, 'حاضر', 'حاضرة')} في المدرسة`;

  const onTheWay = () =>
    run(() => {
      const number = 11 + children.indexOf(child) * 3 + todayIndex;
      setQueue({ ...queue, [child.id]: { number, date: t0 } });
      show(`تم إبلاغ البوابة، رقم دورك ${number}`);
    }, 800);

  return (
    <>
      <section className={x.status} aria-live="polite">
        <span className={x.statusMark}>
          <Icon name={statusIcon[status]} size={26} />
        </span>
        <div>
          <strong>{headline}</strong>
          <p>
            {isToday ? shortDay(schoolDate) : `أقرب يوم دراسي ${shortDay(schoolDate)}`}
            {status === 'present' && `، ${gender(child, 'وصل', 'وصلت')} الساعة ${timeLabel(404)}`}
          </p>
        </div>
      </section>

      <ol className={x.week} aria-label="الحضور هذا الأسبوع">
        {week.map((d) => {
          const st = attendance(child, d, absences);
          return (
            <li key={d} data-status={st} aria-current={d === schoolDate ? 'date' : undefined}>
              <span>{dayName(d)}</span>
              <Icon name={statusIcon[st]} size={16} />
              <b>{statusLabel[st]}</b>
            </li>
          );
        })}
      </ol>

      {ticket ? (
        <section className={x.ticket} aria-live="polite">
          <div>
            <p>رقم دورك عند البوابة</p>
            <strong className={s.num}>{ticket.number}</strong>
            <p>أمامك 3 سيارات، ويُنادى على {child.name} عند وصولك.</p>
          </div>
          <button
            type="button"
            className={`${s.btn} ${x.big}`}
            onClick={() => {
              const next = { ...queue };
              delete next[child.id];
              setQueue(next);
              show('أُلغي دورك');
            }}
          >
            إلغاء الدور
          </button>
        </section>
      ) : (
        <div>
          <button type="button" className={x.way} onClick={onTheWay} disabled={pending || away || !isToday}>
            <Icon name="car" size={24} />
            {pending ? 'جارٍ حجز دورك' : 'أنا في الطريق'}
          </button>
          {(away || !isToday) && <p className={x.hint}>{away ? 'لا يلزم الاستلام، فهناك طلب غياب لهذا اليوم.' : 'يعمل هذا الزر في أيام الدوام فقط.'}</p>}
        </div>
      )}

      <nav className={x.shortcuts} aria-label="اختصارات">
        <Link to={nav.href('pickup')} go={() => nav.go('pickup')}>
          <Icon name="door" size={22} />
          <strong>طلب غياب</strong>
          <span>{future.length ? `طلبات قادمة: ${future.length}` : 'والمفوضون بالاستلام'}</span>
        </Link>
        <Link to={nav.href('homework')} go={() => nav.go('homework')}>
          <Icon name="book" size={22} />
          <strong>الواجبات</strong>
          <span>{open ? `المطلوب: ${open}` : 'لا شيء مطلوب'}</span>
        </Link>
      </nav>

      <Garden points={points} />

      <section aria-labelledby="fasli-timeline">
        <h2 id="fasli-timeline">{isToday ? 'حصص اليوم' : 'حصص اليوم الدراسي القادم'}</h2>
        <ol className={x.timeline}>
          {lessons[child.id].map((l) => (
            <li key={l.at}>
              <time>{timeLabel(l.at)}</time>
              <div>
                <strong>{l.subject}</strong>
                <span>{l.teacher}</span>
                {away ? <em>{gender(child, 'لن يحضر', 'لن تحضر')} هذه الحصة</em> : l.note && <p>{l.note}</p>}
              </div>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}

/* ───────── الواجبات ───────── */
function dueTag(h: Homework, done: boolean): [Tone, string] {
  if (done) return ['ok', 'تم التسليم'];
  if (h.due < t0) return ['bad', 'متأخر'];
  if (h.due <= addDays(t0, 1)) return ['warn', h.due === t0 ? 'يسلم اليوم' : 'يسلم غداً'];
  return ['info', `التسليم ${dayName(h.due)}`];
}

function HomeworkList({ child, nav, submitted }: { child: Child; nav: Nav; submitted: Submitted }) {
  const [done, setDone] = useState(false);
  const list = homework.filter((h) => h.child === child.id && !!submitted[h.id] === done).sort((a, b) => a.due.localeCompare(b.due));
  return (
    <>
      <div className={`${s.segmented} ${x.seg}`} role="group" aria-label="تصفية الواجبات">
        <button type="button" aria-pressed={!done} onClick={() => setDone(false)}>المطلوبة</button>
        <button type="button" aria-pressed={done} onClick={() => setDone(true)}>المسلمة</button>
      </div>
      {list.length === 0 ? (
        <Empty
          icon={done ? 'book' : 'star'}
          title={done ? 'لم يُسلَّم أي واجب بعد' : `${gender(child, 'أنجز', 'أنجزت')} ${child.name} كل الواجبات`}
          hint={done ? 'ما تسلمه يظهر هنا مع ملاحظتك للمعلم.' : 'استمتعوا بوقتكم، وسنعرض الجديد هنا.'}
        />
      ) : (
        <ul className={x.cards}>
          {list.map((h) => {
            const [t, label] = dueTag(h, done);
            return (
              <li key={h.id}>
                <Link to={nav.href('homework', h.id)} go={() => nav.go('homework', h.id)} className={x.card}>
                  <span className={s.grow}>
                    <span className={x.subject}>{h.subject}</span>
                    <strong>{h.title}</strong>
                    <Tag t={t}>{label}</Tag>
                  </span>
                  <Icon name="chevL" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

function HomeworkDetail({
  item,
  child,
  nav,
  sent,
  onSubmit,
  onUndo,
}: {
  item: Homework;
  child: Child;
  nav: Nav;
  sent?: { note: string; on: string };
  onSubmit: (note: string) => void;
  onUndo: () => void;
}) {
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const [t, label] = dueTag(item, !!sent);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (note.trim().length < 3) return setError('اكتبوا ملاحظة قصيرة للمعلم، ثلاثة أحرف على الأقل.');
    run(() => onSubmit(note.trim()));
  };
  return (
    <>
      <Head title={item.title} sub={`${item.subject}، واجب ${child.name}`} back={{ to: nav.href('homework'), go: () => nav.go('homework') }} />
      <div className={x.panel}>
        <Tag t={t}>{label}</Tag>
        <p>{item.details}</p>
        <p className={x.meta}>آخر موعد {shortDay(item.due)}</p>
      </div>
      {sent ? (
        <div className={x.panel} aria-live="polite">
          <h2>ملاحظتكم للمعلم</h2>
          <p>{sent.note}</p>
          <p className={x.meta}>أُرسلت {shortDay(sent.on)}</p>
          <button type="button" className={`${s.btnDanger} ${x.big}`} onClick={onUndo}>إلغاء التسليم</button>
        </div>
      ) : (
        <form className={x.panel} onSubmit={submit} noValidate>
          <label className={s.field}>
            <span>ملاحظة للمعلم</span>
            <textarea
              className={s.input}
              value={note}
              maxLength={200}
              placeholder={gender(child, 'مثال: أنهاه بنفسه واحتاج مساعدة في آخره', 'مثال: أنهته بنفسها واحتاجت مساعدة في آخره')}
              aria-invalid={!!error}
              aria-describedby={error ? 'fasli-note-error' : undefined}
              onChange={(e) => {
                setNote(e.target.value);
                setError('');
              }}
            />
          </label>
          {error && <p className={x.error} id="fasli-note-error" role="alert">{error}</p>}
          <button type="submit" className={`${s.btnPrimary} ${x.big}`} disabled={pending}>
            {pending ? 'جارٍ التسليم' : 'تسليم الواجب'}
          </button>
        </form>
      )}
    </>
  );
}

/* ───────── التقييمات ───────── */
function trend(scores: number[]): { text: string; icon: string } {
  const diff = scores[scores.length - 1] - scores[scores.length - 4];
  if (diff >= 3) return { text: `في تحسن، زيادة ${diff}`, icon: '▲' };
  if (diff <= -3) return { text: `يحتاج متابعة، نقص ${-diff}`, icon: '▼' };
  return { text: 'مستوى ثابت', icon: '●' };
}

function Spark({ scores, name, large }: { scores: number[]; name: string; large?: boolean }) {
  const w = large ? 320 : 96;
  const h = large ? 150 : 40;
  const pad = large ? 22 : 5;
  const min = Math.min(...scores) - 4;
  const max = Math.max(...scores) + 2;
  const pts = scores.map((v, i) => [pad + (i * (w - pad * 2)) / (scores.length - 1), h - pad - ((v - min) / (max - min)) * (h - pad * 2)]);
  const last = pts[pts.length - 1];
  return (
    <svg className={large ? x.chart : x.spark} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`درجات ${name} من الأقدم إلى الأحدث: ${scores.join('، ')}`}>
      <polyline points={pts.map((p) => p.join(',')).join(' ')} fill="none" stroke="var(--accent)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      {large ? (
        pts.map(([px, py], i) => (
          <g key={i}>
            <circle cx={px} cy={py} r="4.5" fill="var(--surface-solid)" stroke="var(--accent)" strokeWidth="2.5" />
            <text x={px} y={py - 10} textAnchor="middle" className={x.chartValue}>{scores[i]}</text>
          </g>
        ))
      ) : (
        <circle cx={last[0]} cy={last[1]} r="4" fill="#ffc94d" stroke="var(--accent)" strokeWidth="2" />
      )}
    </svg>
  );
}

function Grades({ child, nav }: { child: Child; nav: Nav }) {
  return (
    <ul className={x.cards}>
      {grades[child.id].map((g) => {
        const tr = trend(g.scores);
        return (
          <li key={g.id}>
            <Link to={nav.href('grades', g.id)} go={() => nav.go('grades', g.id)} className={x.card}>
              <span className={s.grow}>
                <strong>{g.name}</strong>
                <span className={x.meta}>
                  <span aria-hidden="true">{tr.icon}</span> {tr.text}
                </span>
              </span>
              <Spark scores={g.scores} name={g.name} />
              <b className={x.mark}>{g.scores[g.scores.length - 1]}</b>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/* ───────── المحادثة ───────── */
function Chat({
  child,
  nav,
  thread,
  messages,
  typing,
  busy,
  onSend,
}: {
  child: Child;
  nav: Nav;
  thread: Thread;
  messages: Message[];
  typing: boolean;
  busy: boolean;
  onSend: (text: string) => void;
}) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    const all = document.querySelectorAll('[data-demo-scroll]');
    const box = all[all.length - 1];
    box?.scrollTo({ top: box.scrollHeight });
  }, [messages.length, typing, thread.id]);
  const send = (value: string) => {
    if (busy) return;
    if (!value.trim()) return setError('اكتبوا رسالة قبل الإرسال.');
    onSend(value.trim());
    setText('');
    setError('');
  };
  return (
    <div className={x.chat}>
      <div className={x.threads}>
        {threads.filter((t) => t.child === child.id).map((t) => (
          <Link key={t.id} to={nav.href('chat', t.id)} go={() => nav.go('chat', t.id)} current={t.id === thread.id} className={x.thread}>
            <strong>{t.teacher}</strong>
            <span>{t.role}</span>
          </Link>
        ))}
      </div>
      {messages.length === 0 ? (
        <Empty icon="message" title="لا رسائل بعد" hint="ابدأوا المحادثة بسؤال قصير." />
      ) : (
        <ul className={x.bubbles} aria-live="polite">
          {messages.map((m) => (
            <li key={m.id} className={m.mine ? x.mine : x.theirs}>
              <span className={x.srOnly}>{m.mine ? 'أنتم' : thread.teacher}: </span>
              <p>{m.text}</p>
              <time>{timeLabel(m.at)}</time>
            </li>
          ))}
          {typing && <li className={x.theirs}><p>{thread.teacher} يكتب الآن</p></li>}
        </ul>
      )}
      <form
        className={x.composer}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          send(text);
        }}
      >
        <div className={x.quick}>
          {quickLines.map((q) => (
            <button key={q} type="button" onClick={() => send(q)} disabled={busy}>{q}</button>
          ))}
        </div>
        {error && <p className={x.error} role="alert">{error}</p>}
        <div className={x.compose}>
          <input
            className={s.input}
            value={text}
            aria-label={`رسالة إلى ${thread.teacher}`}
            placeholder="اكتبوا رسالتكم"
            enterKeyHint="send"
            onChange={(e) => {
              setText(e.target.value);
              setError('');
            }}
          />
          <button type="submit" className={x.send} disabled={busy} aria-label="إرسال">
            <Icon name="send" size={20} />
          </button>
        </div>
      </form>
    </div>
  );
}

/* ───────── الحافلة ───────── */
const busSteps = [
  { title: 'انطلقت من المدرسة', at: 750 },
  { title: 'في الطريق إلى الحي', at: 762 },
  { title: 'على بعد محطتين', at: 771 },
  { title: 'وصلت إلى موقفكم', at: 778 },
];

function Bus({ child, away, notify, onNotify }: { child: Child; away: boolean; notify: boolean; onNotify: () => void }) {
  const [step, setStep] = useState(1);
  const [paused, setPaused] = useState(false);
  const arrived = step === busSteps.length - 1;
  useEffect(() => {
    if (paused || arrived || away) return;
    const timer = setTimeout(() => setStep((n) => n + 1), 4500);
    return () => clearTimeout(timer);
  }, [step, paused, arrived, away]);

  if (away)
    return <Empty icon="truck" title={`لا رحلة لـ${child.name} اليوم`} hint="أُبلغ سائق الحافلة بطلب الغياب المسجل." />;

  return (
    <>
      <div className={x.eta} aria-live="polite">
        <p>{arrived ? 'الحافلة عند الموقف' : 'تصل خلال'}</p>
        <strong>
          {arrived ? (
            'الآن'
          ) : (
            arCount(busSteps[busSteps.length - 1].at - busSteps[step].at, 'دقيقة واحدة', 'دقيقتان', 'دقائق', 'دقيقة')
          )}
        </strong>
        <p>موقف {child.stop}، حافلة رقم 7</p>
      </div>
      <ol className={x.steps}>
        {busSteps.map((b, i) => (
          <li key={b.title} data-state={i < step ? 'done' : i === step ? 'now' : 'next'} aria-current={i === step ? 'step' : undefined}>
            <span className={x.dot}>
              {i === step ? (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5 4h14a1 1 0 011 1v12H4V5a1 1 0 011-1zM4 11h16M7 17v2M17 17v2M8 14h.5M15.5 14h.5" />
                </svg>
              ) : (
                i < step && <Icon name="check" size={16} />
              )}
            </span>
            <div>
              <strong>{b.title}</strong>
              <span>
                {i <= step ? timeLabel(b.at) : `متوقع ${timeLabel(b.at)}`}
              </span>
            </div>
          </li>
        ))}
      </ol>
      <div className={s.row}>
        {arrived ? (
          <button type="button" className={`${s.btn} ${x.big}`} onClick={() => setStep(0)}>
            <Icon name="refresh" /> إعادة المحاكاة
          </button>
        ) : (
          <button type="button" className={`${s.btn} ${x.big}`} onClick={() => setPaused((p) => !p)}>
            <Icon name={paused ? 'play' : 'pause'} /> {paused ? 'استئناف المحاكاة' : 'إيقاف مؤقت'}
          </button>
        )}
        <button type="button" className={`${s.btn} ${x.big}`} aria-pressed={notify} onClick={onNotify}>
          <Icon name="bell" /> {notify ? 'التنبيه مفعل' : 'نبهوني عند الاقتراب'}
        </button>
      </div>
      <p className={x.meta}>رحلة تجريبية لعرض الواجهة، وليست تتبعاً حقيقياً.</p>
    </>
  );
}

/* ───────── الغياب والاستلام ───────── */
const reasons = ['موعد طبي', 'مرض', 'ظرف عائلي', 'سفر'];
const relations = ['الأب', 'الأم', 'الأخ', 'العم', 'الخال', 'الجد', 'السائق'];

function Pickup({
  child,
  absences,
  people,
  onAbsence,
  onPerson,
  onCancel,
  onRemove,
}: {
  child: Child;
  absences: Absence[];
  people: Person[];
  onAbsence: (a: Omit<Absence, 'id' | 'child'>) => void;
  onPerson: (p: Omit<Person, 'id'>) => void;
  onCancel: (a: Absence) => void;
  onRemove: (p: Person) => void;
}) {
  const [date, setDate] = useState(schoolDate);
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [sending, runSend] = usePending();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [relation, setRelation] = useState(relations[0]);
  const [errors, setErrors] = useState<{ name?: string; phone?: string }>({});
  const [adding, runAdd] = usePending();
  const mine = absences.filter((a) => a.child === child.id && a.date >= t0).sort((a, b) => a.date.localeCompare(b.date));

  const sendAbsence = (e: FormEvent) => {
    e.preventDefault();
    if (!reason) return setError('اختاروا سبب الغياب.');
    if (mine.some((a) => a.date === date)) return setError('يوجد طلب مسجل لهذا اليوم.');
    runSend(() => {
      onAbsence({ date, reason, note: note.trim() });
      setReason('');
      setNote('');
    });
  };
  const addPerson = (e: FormEvent) => {
    e.preventDefault();
    const next = {
      name: name.trim().split(/\s+/).length < 2 ? 'اكتبوا الاسم الأول واسم العائلة.' : undefined,
      phone: !/^05\d{8}$/.test(phone) ? 'رقم الجوال 10 أرقام ويبدأ بـ 05.' : people.some((p) => p.phone === phone) ? 'هذا الرقم مضاف من قبل.' : undefined,
    };
    setErrors(next);
    if (next.name || next.phone) return;
    runAdd(() => {
      onPerson({ name: name.trim(), phone, relation });
      setName('');
      setPhone('');
    });
  };

  return (
    <>
      <form className={x.panel} onSubmit={sendAbsence} noValidate>
        <h2>طلب غياب لـ{child.name}</h2>
        <label className={s.field}>
          <span>اليوم</span>
          <select className={s.input} value={date} onChange={(e) => { setDate(e.target.value); setError(''); }}>
            {upcomingDays.map((d) => (
              <option key={d} value={d}>{d === t0 ? `اليوم، ${shortDay(d)}` : shortDay(d)}</option>
            ))}
          </select>
        </label>
        <label className={s.field}>
          <span>السبب</span>
          <select className={s.input} value={reason} aria-invalid={!!error && !reason} onChange={(e) => { setReason(e.target.value); setError(''); }}>
            <option value="">اختاروا السبب</option>
            {reasons.map((r) => <option key={r}>{r}</option>)}
          </select>
        </label>
        <label className={s.field}>
          <span>ملاحظة (اختيارية)</span>
          <input className={s.input} value={note} maxLength={120} onChange={(e) => setNote(e.target.value)} />
        </label>
        {error && <p className={x.error} role="alert">{error}</p>}
        <button type="submit" className={`${s.btnPrimary} ${x.big}`} disabled={sending}>
          {sending ? 'جارٍ الإرسال' : 'إرسال طلب الغياب'}
        </button>
      </form>

      <section className={x.panel}>
        <h2>الطلبات القادمة</h2>
        {mine.length === 0 ? (
          <Empty icon="calendar" title="لا طلبات غياب" hint="ما ترسلونه يظهر هنا ويحدث سجل الحضور." />
        ) : (
          <ul className={x.rows}>
            {mine.map((a) => (
              <li key={a.id}>
                <span className={s.grow}>
                  <strong>{shortDay(a.date)}</strong>
                  <span className={x.meta}>{a.note ? `${a.reason}: ${a.note}` : a.reason}</span>
                </span>
                <button type="button" className={x.iconBtn} aria-label={`إلغاء طلب ${shortDay(a.date)}`} onClick={() => onCancel(a)}>
                  <Icon name="trash" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={x.panel}>
        <h2>المفوضون بالاستلام</h2>
        {people.length === 0 ? (
          <Empty icon="users" title="لا يوجد مفوضون" hint="أضيفوا من يحق له استلام أبنائكم من البوابة." />
        ) : (
          <ul className={x.rows}>
            {people.map((p) => (
              <li key={p.id}>
                <span className={s.grow}>
                  <strong>{p.name}</strong>
                  <span className={x.meta}>{p.relation}، <span className={s.num}>{p.phone}</span></span>
                </span>
                <button type="button" className={x.iconBtn} aria-label={`حذف ${p.name}`} onClick={() => onRemove(p)}>
                  <Icon name="trash" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <form className={x.addForm} onSubmit={addPerson} noValidate>
          <label className={s.field}>
            <span>الاسم</span>
            <input className={s.input} value={name} autoComplete="off" aria-invalid={!!errors.name} onChange={(e) => { setName(e.target.value); setErrors({}); }} />
            {errors.name && <small className={x.error} role="alert">{errors.name}</small>}
          </label>
          <label className={s.field}>
            <span>الجوال</span>
            <input className={s.input} value={phone} type="tel" inputMode="numeric" dir="ltr" maxLength={10} placeholder="05XXXXXXXX" aria-invalid={!!errors.phone} onChange={(e) => { setPhone(e.target.value); setErrors({}); }} />
            {errors.phone && <small className={x.error} role="alert">{errors.phone}</small>}
          </label>
          <label className={s.field}>
            <span>صلة القرابة</span>
            <select className={s.input} value={relation} onChange={(e) => setRelation(e.target.value)}>
              {relations.map((r) => <option key={r}>{r}</option>)}
            </select>
          </label>
          <button type="submit" className={`${s.btn} ${x.big}`} disabled={adding}>
            <Icon name="plus" /> {adding ? 'جارٍ الإضافة' : 'إضافة مفوض'}
          </button>
        </form>
      </section>
    </>
  );
}

/* ───────── التطبيق ───────── */
type Confirm = { title: string; body: string; action: string; run: () => void } | null;

export default function Fasli() {
  const { page, param, go, href } = useRoute('fasli', pages, pages[0]);
  const nav: Nav = { href, go };
  const [childId, setChildId] = usePersisted<ChildId>('fasli:child', 'salman');
  const [submitted, setSubmitted] = usePersisted<Submitted>('fasli:homework', {});
  const [absences, setAbsences] = usePersisted<Absence[]>('fasli:absences', []);
  const [people, setPeople] = usePersisted<Person[]>('fasli:people', seedPeople);
  const [queue, setQueue] = usePersisted<Queue>('fasli:queue', {});
  const [messages, setMessages] = usePersisted<Record<string, Message[]>>('fasli:messages', seedMessages);
  const [read, setRead] = usePersisted<string[]>('fasli:read', []);
  const [notify, setNotify] = usePersisted('fasli:notify', false);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [typingIn, setTypingIn] = useState<string | null>(null);
  const [replying, runReply] = usePending();
  const [toast, show] = useToast();

  // صفحة واجب بعينه تتبع صاحبه، وبقية الصفحات تتبع الابن المختار
  const item = page === 'homework' && param ? homework.find((h) => h.id === param) : undefined;
  const linked = page === 'chat' && param ? threads.find((t) => t.id === param) : undefined;
  const child = children.find((c) => c.id === (item?.child ?? linked?.child ?? childId)) ?? children[0];
  const subject = page === 'grades' && param ? grades[child.id].find((g) => g.id === param) : undefined;
  const active = linked && linked.child === child.id ? linked : threads.find((t) => t.child === child.id)!;
  const unread = threads.filter((t) => !read.includes(t.id)).length;

  useTitle(`${pageTitle[page]} — فصلي`);

  // فتح رابط محادثة لابن آخر يبدّل الابن المختار
  useEffect(() => {
    const target = page === 'chat' ? threads.find((t) => t.id === param) : undefined;
    if (target) setChildId(target.child);
  }, [page, param, setChildId]);

  useEffect(() => {
    if (page !== 'chat' || (param && !linked)) return;
    setRead((r) => (r.includes(active.id) ? r : [...r, active.id]));
  }, [page, param, linked, active.id, setRead]);

  const pickChild = (id: ChildId) => {
    setChildId(id);
    if (param) go(page);
  };

  const send = (text: string) => {
    const threadId = active.id;
    const now = new Date();
    const at = now.getHours() * 60 + now.getMinutes();
    const turn = (messages[threadId] ?? []).length;
    setMessages((m) => ({ ...m, [threadId]: [...(m[threadId] ?? []), { id: uid(), mine: true, text, at }] }));
    setTypingIn(threadId);
    runReply(() => {
      setMessages((m) => ({ ...m, [threadId]: [...(m[threadId] ?? []), { id: uid(), mine: false, text: replyTo(text, turn), at }] }));
      setTypingIn(null);
    }, 1400);
  };

  const withSwitch = (title: string, sub: string) => (
    <>
      <ChildSwitch current={child} onPick={pickChild} />
      <Head title={title} sub={sub} />
    </>
  );

  let body;
  if (page === 'day') {
    body = (
      <>
        {withSwitch(`يوم ${child.name}`, child.grade)}
        <Day child={child} nav={nav} absences={absences} submitted={submitted} queue={queue} setQueue={setQueue} show={show} />
      </>
    );
  } else if (page === 'homework') {
    if (!param) {
      body = (
        <>
          {withSwitch(`واجبات ${child.name}`, 'مرتبة حسب أقرب موعد تسليم')}
          <HomeworkList child={child} nav={nav} submitted={submitted} />
        </>
      );
    } else if (item) {
      body = (
        <HomeworkDetail
          key={item.id}
          item={item}
          child={child}
          nav={nav}
          sent={submitted[item.id]}
          onSubmit={(note) => {
            setSubmitted((m) => ({ ...m, [item.id]: { note, on: t0 } }));
            setChildId(item.child);
            show('تم تسليم الواجب، ونمت زهرة اليوم');
          }}
          onUndo={() =>
            setConfirm({
              title: 'إلغاء تسليم الواجب',
              body: 'ستُحذف ملاحظتكم ويعود الواجب إلى المطلوبة.',
              action: 'إلغاء التسليم',
              run: () => {
                setSubmitted((m) => {
                  const next = { ...m };
                  delete next[item.id];
                  return next;
                });
                show('عاد الواجب إلى المطلوبة');
              },
            })
          }
        />
      );
    } else body = <Missing nav={nav} page="homework" />;
  } else if (page === 'grades') {
    if (!param) {
      body = (
        <>
          {withSwitch(`تقييمات ${child.name}`, 'آخر ست درجات لكل مادة')}
          <Grades child={child} nav={nav} />
        </>
      );
    } else if (subject) {
      const tr = trend(subject.scores);
      const teacherThread = threads.find((t) => t.child === child.id)!;
      body = (
        <>
          <Head title={subject.name} sub={`درجات ${child.name} من 100`} back={{ to: href('grades'), go: () => go('grades') }} />
          <div className={x.panel}>
            <p>
              <span aria-hidden="true">{tr.icon}</span> {tr.text}
            </p>
            <Spark scores={subject.scores} name={subject.name} large />
            <p className={x.meta}>من اليسار الأقدم إلى اليمين الأحدث</p>
          </div>
          <div className={x.panel}>
            <h2>ملاحظة المعلم</h2>
            <p>{subject.comment}</p>
            <Link to={href('chat', teacherThread.id)} go={() => go('chat', teacherThread.id)} className={`${s.btnPrimary} ${x.big}`}>
              مراسلة {teacherThread.teacher}
            </Link>
          </div>
        </>
      );
    } else body = <Missing nav={nav} page="grades" />;
  } else if (page === 'chat') {
    body =
      param && !linked ? (
        <Missing nav={nav} page="chat" />
      ) : (
        <>
          {withSwitch('المحادثات', `مع معلمي ${child.name}`)}
          <Chat
            key={active.id}
            child={child}
            nav={nav}
            thread={active}
            messages={messages[active.id] ?? []}
            typing={typingIn === active.id}
            busy={replying}
            onSend={send}
          />
        </>
      );
  } else if (page === 'bus') {
    body = (
      <>
        {withSwitch('حافلة المدرسة', `رحلة عودة ${child.name} إلى البيت`)}
        <Bus
          key={child.id}
          child={child}
          away={attendance(child, schoolDate, absences) === 'excused' && schoolDate === t0}
          notify={notify}
          onNotify={() => {
            setNotify((n) => !n);
            show(notify ? 'أُوقف التنبيه' : 'سننبهكم عندما تقترب الحافلة');
          }}
        />
      </>
    );
  } else {
    body = (
      <>
        <ChildSwitch current={child} onPick={pickChild} />
        <Head title="الغياب والاستلام" sub="يصل الطلب إلى المعلم والبوابة" back={{ to: href('day'), go: () => go('day') }} />
        <Pickup
          key={child.id}
          child={child}
          absences={absences}
          people={people}
          onAbsence={(a) => {
            setAbsences((list) => [...list, { ...a, id: uid(), child: child.id }]);
            if (a.date === t0) {
              const next = { ...queue };
              delete next[child.id];
              setQueue(next);
            }
            show('أُرسل الطلب وتحدث سجل الحضور');
          }}
          onPerson={(p) => {
            setPeople((list) => [...list, { ...p, id: uid() }]);
            show('أُضيف المفوض');
          }}
          onCancel={(a) =>
            setConfirm({
              title: 'إلغاء طلب الغياب',
              body: `سيعود سجل ${shortDay(a.date)} كما كان.`,
              action: 'إلغاء الطلب',
              run: () => {
                setAbsences((list) => list.filter((o) => o.id !== a.id));
                show('أُلغي طلب الغياب');
              },
            })
          }
          onRemove={(p) =>
            setConfirm({
              title: 'حذف المفوض',
              body: `لن يُسمح لـ${p.name} باستلام أبنائكم.`,
              action: 'حذف',
              run: () => {
                setPeople((list) => list.filter((o) => o.id !== p.id));
                show('حُذف المفوض');
              },
            })
          }
        />
      </>
    );
  }

  return (
    <PhoneStage
      className={`${x.theme} ${x[child.theme]}`}
      scrollKey={`${page}/${page === 'chat' ? '' : param}`}
      aside={
        <div className={x.brand}>
          <Sprout size={72} />
          <h2>فصلي</h2>
          <p>يوم أبنائكم في المدرسة أمامكم: ما درسوه، وما عليهم، ومتى يعودون.</p>
          <ul>
            <li>بدّلوا بين أبنائكم من أعلى الشاشة</li>
            <li>سلّموا واجباً وشاهدوا الحديقة تنمو</li>
            <li>أرسلوا طلب غياب وتابعوا سجل الحضور</li>
          </ul>
        </div>
      }
      tabs={
        <TabBar<Page>
          current={page === 'pickup' ? 'day' : page}
          href={(p) => href(p)}
          go={(p) => go(p)}
          items={[
            { id: 'day', label: 'اليوم', icon: 'home' },
            { id: 'homework', label: 'الواجبات', icon: 'book', count: homework.filter((h) => h.child === child.id && !submitted[h.id]).length },
            { id: 'grades', label: 'التقييمات', icon: 'chart' },
            { id: 'chat', label: 'المحادثات', icon: 'message', count: unread },
            { id: 'bus', label: 'الحافلة', icon: 'truck' },
          ]}
        />
      }
      overlay={
        <>
          {confirm && (
            <Dialog title={confirm.title} onClose={() => setConfirm(null)}>
              <p>{confirm.body}</p>
              <div className={s.row}>
                <button type="button" className={`${s.btn} ${x.big}`} onClick={() => setConfirm(null)}>تراجع</button>
                <button
                  type="button"
                  className={`${s.btnDanger} ${x.big}`}
                  onClick={() => {
                    confirm.run();
                    setConfirm(null);
                  }}
                >
                  {confirm.action}
                </button>
              </div>
            </Dialog>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      <main className={`${x.page} ${s.enter}`}>{body}</main>
    </PhoneStage>
  );
}
