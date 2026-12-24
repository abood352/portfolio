import '@fontsource/noto-kufi-arabic/600.css';
import '@fontsource/noto-kufi-arabic/700.css';
import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { arCount, gDate, PhoneStage, timeLabel, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Dialog, Link, s, Toast } from '../ui';
import x from './fasli.module.css';

/* ───────── seeded records ───────── */
type ChildId = 'salman' | 'joud' | 'turki';
interface Child {
  id: ChildId;
  name: string;
  family: string;
  female: boolean;
  grade: string;
  /** Student ID number */
  sid: string;
  /** Gate arrival time (minutes) from Sunday to Thursday */
  arrivals: number[];
}
const baseChildren: Child[] = [
  { id: 'salman', name: 'سلمان', family: 'الدوسري', sid: '1148302975', female: false, grade: 'الصف الرابع، شعبة أ', arrivals: [402, 408, 399, 411, 404] },
  { id: 'joud', name: 'جود', family: 'الدوسري', sid: '1162045831', female: true, grade: 'الصف الثاني، شعبة ب', arrivals: [405, 409, 401, 407, 413] },
  { id: 'turki', name: 'تركي', family: 'الدوسري', sid: '1129574068', female: false, grade: 'الصف السادس، شعبة ج', arrivals: [398, 432, 403, 396, 400] },
];
const busStop = 'حي الياسمين، ش. الأمير سلطان';
const busName = 'حافلة 14 · لوحة ر ح ك 4827';
const schoolName = 'مدارس الرواد الأهلية';
const schoolPhone = '011 482 6035';
/** Arrivals after the first bell count as late */
const bell = 420;

/** Local calendar date: a UTC date is a day behind between 00:00 and 03:00 KSA */
const pad2 = (n: number) => String(n).padStart(2, '0');
const localIso = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const minutesNow = () => {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
};
function useClock() {
  const [now, setNow] = useState(minutesNow);
  useEffect(() => {
    const timer = setInterval(() => setNow(minutesNow()), 15000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

const t0 = localIso(new Date());
const weekday = (iso: string) => new Date(`${iso}T00:00:00`).getDay();
const isSchoolDay = (iso: string) => weekday(iso) <= 4;
const upcomingDays = Array.from({ length: 11 }, (_, i) => addDays(t0, i)).filter(isSchoolDay).slice(0, 7);
const schoolDate = upcomingDays[0];
const todayIndex = weekday(schoolDate);
const week = Array.from({ length: 5 }, (_, i) => addDays(schoolDate, i - todayIndex));
/** On weekends the behaviour record shows the week that just ended */
const pointsWeek = isSchoolDay(t0) ? week : week.map((d) => addDays(d, -7));
/** The n-th school day after today (negative: before today) */
function schoolDay(n: number) {
  let d = t0;
  for (let left = Math.abs(n); left > 0; ) {
    d = addDays(d, Math.sign(n));
    if (isSchoolDay(d)) left--;
  }
  return d;
}
const dayName = (iso: string) => gDate(iso, { weekday: 'long' });
const shortDay = (iso: string) => gDate(iso, { weekday: 'long', day: 'numeric', month: 'long' });

interface Lesson {
  at: number;
  subject: string;
  teacher: string;
  note?: string;
}
const recess: Lesson = { at: 555, subject: 'الفسحة', teacher: '' };
const lessons: Record<ChildId, Lesson[]> = {
  salman: [
    { at: 420, subject: 'القرآن الكريم', teacher: 'أ. عبدالله الشهري', note: 'حفظ سورة الملك إلى الآية 15.' },
    { at: 465, subject: 'الرياضيات', teacher: 'أ. فهد العتيبي', note: 'شارك في حل مسائل الكسور على السبورة.' },
    { at: 510, subject: 'العلوم', teacher: 'أ. ماجد القحطاني' },
    recess,
    { at: 585, subject: 'لغتي', teacher: 'أ. سعد الدوسري', note: 'يحتاج إلى مراجعة التاء المربوطة والمفتوحة.' },
    { at: 630, subject: 'التربية البدنية', teacher: 'أ. نايف الحربي' },
    { at: 675, subject: 'الدراسات الإسلامية', teacher: 'أ. عبدالله الشهري' },
  ],
  joud: [
    { at: 420, subject: 'لغتي', teacher: 'أ. نورة السبيعي', note: 'قرأت القصة أمام زميلاتها بصوت واضح.' },
    { at: 470, subject: 'الرياضيات', teacher: 'أ. هند المطيري' },
    recess,
    { at: 580, subject: 'التربية الفنية', teacher: 'أ. ريم الغامدي', note: 'المطلوب ألوان مائية يوم الأحد القادم.' },
    { at: 625, subject: 'العلوم', teacher: 'أ. أمل الزهراني' },
    { at: 670, subject: 'اللغة الإنجليزية', teacher: 'أ. لمى العنزي' },
  ],
  turki: [
    { at: 420, subject: 'الرياضيات', teacher: 'أ. فهد العتيبي', note: 'اختبار قصير في النسبة الأسبوع القادم.' },
    { at: 465, subject: 'اللغة الإنجليزية', teacher: 'أ. ياسر البقمي' },
    { at: 510, subject: 'الدراسات الاجتماعية', teacher: 'أ. خالد الشمري' },
    recess,
    { at: 585, subject: 'العلوم', teacher: 'أ. ماجد القحطاني' },
    { at: 630, subject: 'المهارات الرقمية', teacher: 'أ. معاذ العمري', note: 'أنهى مشروع العرض التقديمي قبل الموعد.' },
    { at: 675, subject: 'القرآن الكريم', teacher: 'أ. عبدالله الشهري' },
    { at: 720, subject: 'التربية البدنية', teacher: 'أ. نايف الحربي' },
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
const sampleHomework: Homework[] = [
  { id: 'hw1', child: 'salman', subject: 'الرياضيات', title: 'الكسور المتكافئة: كتاب النشاط ص 46، تمرين 3 و5 و7', details: 'حل التمارين 3 و5 و7 في دفتر الواجب مع خطوات الحل.', due: schoolDay(1) },
  { id: 'hw2', child: 'salman', subject: 'لغتي', title: 'إملاء التاء المربوطة، كتاب الطالب ص 71', details: 'كتابة عشر كلمات تنتهي بتاء مربوطة وعشر بتاء مفتوحة.', due: schoolDay(-1) },
  { id: 'hw3', child: 'salman', subject: 'العلوم', title: 'رسم دورة الماء في الطبيعة مع كتابة اسم كل مرحلة ومثال عليها من البيئة المحيطة، كتاب النشاط ص 32', details: 'الرسم على ورقة A4 مع تلوين المراحل.', due: schoolDay(4) },
  { id: 'hw4', child: 'joud', subject: 'لغتي', title: 'قصة النخلة، كتاب القراءة ص 18', details: 'قراءة القصة مرتين بصوت مسموع ثم تلوين الغلاف.', due: schoolDay(1) },
  { id: 'hw5', child: 'joud', subject: 'الرياضيات', title: 'الجمع ضمن 100، ورقة عمل 6', details: 'ورقة العمل في حقيبة الطالبة.', due: schoolDay(2) },
  { id: 'hw6', child: 'turki', subject: 'الدراسات الاجتماعية', title: 'خريطة مناطق المملكة، كتاب النشاط ص 54', details: 'تحديد المناطق الإدارية على خريطة صماء.', due: schoolDay(3) },
];

/** Behaviour point: day index (Sunday = 0), count, reason, teacher */
type Point = [number, number, string, string];
const behaviour: Record<ChildId, Point[]> = {
  salman: [[0, 3, 'إتمام الحفظ', 'أ. عبدالله الشهري'], [1, 5, 'حل المسائل على السبورة', 'أ. فهد العتيبي'], [2, 2, 'ترتيب المختبر', 'أ. ماجد القحطاني'], [3, 4, 'مساعدة زميل', 'أ. سعد الدوسري'], [4, 3, 'الالتزام بالطابور', 'أ. نايف الحربي']],
  joud: [[0, 4, 'القراءة الجهرية', 'أ. نورة السبيعي'], [1, 2, 'ترتيب الأدوات', 'أ. هند المطيري'], [2, 5, 'العمل الفني', 'أ. ريم الغامدي'], [3, 5, 'المشاركة في التجربة', 'أ. أمل الزهراني'], [4, 4, 'المحادثة', 'أ. لمى العنزي']],
  turki: [[0, 1, 'إحضار الأدوات', 'أ. فهد العتيبي'], [1, 3, 'المشاركة', 'أ. ياسر البقمي'], [2, 3, 'العمل الجماعي', 'أ. خالد الشمري'], [3, 2, 'ترتيب المعمل', 'أ. معاذ العمري'], [4, 4, 'تسليم المشروع', 'أ. معاذ العمري']],
};

interface Grade {
  label: string;
  date: string;
  /** null: not recorded yet */
  score: number | null;
  max: number;
}
interface Subject {
  id: string;
  name: string;
  items: Grade[];
  comment: string;
  /** Thread with this subject's teacher, when there is one */
  thread?: string;
}
const marks = (quiz: number, part: number, exam: number, last: number | null): Grade[] => [
  { label: 'اختبار قصير 1', date: schoolDay(-24), score: quiz, max: 10 },
  { label: 'مشاركة', date: schoolDay(-16), score: part, max: 10 },
  { label: 'اختبار الفترة الأولى', date: schoolDay(-9), score: exam, max: 20 },
  { label: 'اختبار قصير 2', date: schoolDay(-2), score: last, max: 10 },
];
const grades: Record<ChildId, Subject[]> = {
  salman: [
    { id: 'math', name: 'الرياضيات', items: marks(8, 9, 17.5, 9), thread: 't1', comment: 'تقدم في الكسور، يستمر التدريب في البيت.' },
    { id: 'arabic', name: 'لغتي', items: marks(9, 9, 16, 7.5), thread: 't2', comment: 'الإملاء يحتاج إلى 10 دقائق مراجعة يومياً.' },
    { id: 'science', name: 'العلوم', items: marks(8.5, 9, 17, null), comment: 'مستوى ثابت ومشاركة في التجارب.' },
    { id: 'quran', name: 'القرآن الكريم', items: marks(9.5, 10, 19.5, 10).slice(1), comment: 'حفظ متقن.' },
  ],
  joud: [
    { id: 'arabic', name: 'لغتي', items: marks(9, 9, 18.5, 10), thread: 't3', comment: 'تقرأ بثقة، يناسبها قصص أطول.' },
    { id: 'math', name: 'الرياضيات', items: marks(8, 8.5, 17, 9), comment: 'تحسنت في الجمع مع الحمل.' },
    { id: 'english', name: 'اللغة الإنجليزية', items: marks(9, 9, 18, null), comment: 'تنطق الكلمات الجديدة نطقاً سليماً.' },
    { id: 'art', name: 'التربية الفنية', items: marks(9.5, 10, 19, 10).slice(2), comment: 'اختيار ألوان مناسب.' },
  ],
  turki: [
    { id: 'math', name: 'الرياضيات', items: marks(7.5, 7, 13.5, 6), comment: 'تراجع في النسبة والتناسب، يلزم التنسيق معكم.' },
    { id: 'digital', name: 'المهارات الرقمية', items: marks(9, 9.5, 19, 10).filter((g) => g.label !== 'مشاركة'), comment: 'يساعد زملاءه في المعمل.' },
    { id: 'english', name: 'اللغة الإنجليزية', items: marks(7, 8, 15.5, 8.5), comment: 'المحادثة في تحسن.' },
    { id: 'social', name: 'الدراسات الاجتماعية', items: marks(8, 8, 16.5, null), thread: 't4', comment: 'أداء مستقر.' },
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
  { id: 't1', child: 'salman', teacher: 'أ. فهد العتيبي', role: 'معلم الرياضيات', greeting: 'السلام عليكم، {n} حل مسائل الكسور في حصة اليوم دون مساعدة.' },
  { id: 't2', child: 'salman', teacher: 'أ. سعد الدوسري', role: 'معلم لغتي', greeting: 'أرجو مراجعة كلمات الإملاء معه قبل يوم الخميس.' },
  { id: 't3', child: 'joud', teacher: 'أ. نورة السبيعي', role: 'معلمة الصف', greeting: 'السلام عليكم، {n} قرأت اليوم الصفحة 18 كاملة.' },
  { id: 't4', child: 'turki', teacher: 'أ. خالد الشمري', role: 'رائد الصف', greeting: 'السلام عليكم، موعد تسليم الخريطة هذا الأسبوع.' },
];

interface Message {
  id: string;
  mine: boolean;
  text: string;
  date: string;
  at: number;
}
const seedMessages: Record<string, Message[]> = Object.fromEntries(
  threads.map((t, i) => [t.id, [{ id: `${t.id}-0`, mine: false, text: t.greeting, date: addDays(t0, -[1, 3, 1, 4][i]), at: 792 + i * 17 }]]),
);
const messageDay = (iso: string) => (iso === t0 ? 'اليوم' : iso === addDays(t0, -1) ? 'أمس' : iso > addDays(t0, -7) ? dayName(iso) : gDate(iso));
const autoReply = 'وصلت الرسالة، الرد خلال يوم العمل.';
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
const seedPeople: Person[] = [
  { id: 'p1', name: 'سارة محمد الدوسري', relation: 'الأم', phone: '0551234567' },
  { id: 'p2', name: 'عبدالرحمن بن عبدالعزيز آل سعيدان الدوسري', relation: 'العم', phone: '0504418263' },
  { id: 'p3', name: 'محمد إقبال', relation: 'السائق', phone: '' },
];
type Queue = Partial<Record<ChildId, { number: number; date: string; at: number; ahead: number }>>;
interface Family {
  kids: Partial<Record<ChildId, Pick<Child, 'name' | 'female' | 'grade'>>>;
  /** True once the seeded records are cleared: they are hidden from then on */
  own: boolean;
}
type Undo = { text: string; run: () => void } | null;
type Submitted = Record<string, { note: string; on: string }>;

const pages = ['day', 'homework', 'grades', 'chat', 'bus', 'pickup', 'family'] as const;
type Page = (typeof pages)[number];
const pageTitle: Record<Page, string> = { day: 'يوم ابني', homework: 'الواجبات', grades: 'التقييمات', chat: 'المحادثات', bus: 'الحافلة', pickup: 'الغياب والاستلام', family: 'أبنائي' };

type Status = 'present' | 'late' | 'excused' | 'upcoming';
const statusLabel: Record<Status, string> = { present: 'حاضر', late: 'متأخر', excused: 'بعذر', upcoming: 'قادم' };

function attendance(child: Child, date: string, absences: Absence[], now: number): Status {
  if (absences.some((a) => a.child === child.id && a.date === date)) return 'excused';
  const arrival = child.arrivals[weekday(date)];
  if (date > t0 || (date === t0 && now < arrival)) return 'upcoming';
  return arrival > bell ? 'late' : 'present';
}

/** صيغة المذكر أو المؤنث حسب الطفل */
const gender = (c: Child, male: string, female: string) => (c.female ? female : male);

interface Nav {
  href: (p: Page, param?: string) => string;
  go: (p: Page, param?: string) => void;
}

/* ───────── عناصر مشتركة ───────── */
function ChildSwitch({ list, current, nav, onPick }: { list: Child[]; current: Child; nav: Nav; onPick: (id: ChildId) => void }) {
  return (
    <div className={x.switch} role="group" aria-label="اختيار الابن أو الابنة">
      {list.map((c) => (
        <button key={c.id} type="button" className={x.kid} aria-pressed={c.id === current.id} onClick={() => onPick(c.id)}>
          {c.name}
        </button>
      ))}
      <Link to={nav.href('family')} go={() => nav.go('family')} className={x.familyBtn}>أبنائي</Link>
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

function Blank({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className={x.empty}>
      <strong>{title}</strong>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}

function Missing({ nav, page }: { nav: Nav; page: Page }) {
  return (
    <>
      <Head title="غير موجود" />
      <Blank
        title="لم نعثر على هذا العنصر"
        hint="ربما تغير الرابط أو حُذف العنصر."
        action={
          <Link to={nav.href(page)} go={() => nav.go(page)} className={x.primary}>
            العودة إلى {pageTitle[page]}
          </Link>
        }
      />
    </>
  );
}

/** Parent signature cell: a dotted line until submitted, then a stamp with the date */
function Signature({ on }: { on?: string }) {
  return (
    <span className={x.sign}>
      {on ? (
        <>
          <span className={x.stamp} aria-hidden="true">
            اطّلع
            <small>{gDate(on, { day: 'numeric', month: 'numeric' })}</small>
          </span>
          <span className={x.srOnly}>اطّلع ولي الأمر يوم {shortDay(on)}</span>
        </>
      ) : (
        <>
          <span className={x.blank} aria-hidden="true" />
          <span className={x.srOnly}>لم يوقّع ولي الأمر بعد</span>
        </>
      )}
    </span>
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
  homework,
  own,
  now,
}: {
  homework: Homework[];
  own: boolean;
  now: number;
  child: Child;
  nav: Nav;
  absences: Absence[];
  submitted: Submitted;
  queue: Queue;
  setQueue: (q: Queue) => void;
  show: (text: string) => void;
}) {
  const [pending, run] = usePending();
  const status = attendance(child, schoolDate, absences, now);
  const away = status === 'excused';
  const isToday = schoolDate === t0;
  const ticket = queue[child.id]?.date === t0 ? queue[child.id] : undefined;
  // No behaviour points on days the child was excused
  const log: Point[] = own ? [] : behaviour[child.id].filter(([day]) => pointsWeek[day] <= t0 && attendance(child, pointsWeek[day], absences, now) !== 'excused');
  homework.forEach((h) => {
    const day = h.child === child.id ? pointsWeek.indexOf(submitted[h.id]?.on ?? '') : -1;
    // The bonus is listed only while the day is below its cap, so the list matches the total
    if (day >= 0 && log.reduce((sum, p) => sum + (p[0] === day ? p[1] : 0), 0) < 5) log.push([day, 1, 'تسليم واجب', h.subject]);
  });
  const points = pointsWeek.map((d, day) => (d > t0 ? null : Math.min(5, log.reduce((sum, p) => sum + (p[0] === day ? p[1] : 0), 0))));
  const ahead = ticket ? Math.max(0, ticket.ahead - Math.floor((Date.now() - ticket.at) / 60000)) : 0;
  const open = homework.filter((h) => h.child === child.id && !submitted[h.id]).length;
  const future = absences.filter((a) => a.child === child.id && a.date >= t0);
  const pointsTotal = points.reduce<number>((sum, p) => sum + (p ?? 0), 0);
  const headline = away
    ? `${child.name} ${gender(child, 'غائب', 'غائبة')} بعذر`
    : status === 'upcoming'
      ? isToday
        ? `لم يُسجل وصول ${child.name} بعد`
        : 'لا دوام اليوم'
      : `${child.name} ${gender(child, 'حاضر', 'حاضرة')} في المدرسة`;

  const onTheWay = () =>
    run(() => {
      const number = 8 + Math.floor(Math.random() * 30);
      setQueue({ ...queue, [child.id]: { number, date: t0, at: Date.now(), ahead: 1 + Math.floor(Math.random() * 5) } });
      show(`أُبلغت البوابة بوصولكم لاستلام ${child.name}، رقم الدور ${number}`);
    }, 800);

  return (
    <>
      <p className={x.headline} aria-live="polite">
        {headline}، {isToday ? shortDay(schoolDate) : `أقرب يوم دراسي ${shortDay(schoolDate)}`}
        {isToday && (status === 'present' || status === 'late') && `، ${gender(child, 'وصل', 'وصلت')} الساعة ${timeLabel(child.arrivals[todayIndex])}`}
      </p>

      <section className={x.section} aria-labelledby="fasli-week">
        <h2 id="fasli-week">{isSchoolDay(t0) ? 'هذا الأسبوع' : 'الأسبوع المنتهي'}</h2>
        <div className={x.tableWrap}>
          <table className={`${x.table} ${x.tight}`}>
            <thead>
              <tr>
                <th scope="col"><span className={x.srOnly}>البند</span></th>
                {pointsWeek.map((d) => (
                  <th key={d} scope="col" className={d === schoolDate ? x.today : undefined} aria-current={d === schoolDate ? 'date' : undefined}>{dayName(d)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">الحضور</th>
                {pointsWeek.map((d) => {
                  const st = attendance(child, d, absences, now);
                  return (
                    <td key={d} className={d === schoolDate ? x.today : undefined}>
                      {st === 'upcoming' ? '' : <span className={x[`status-${st}`]}>{statusLabel[st]}</span>}
                    </td>
                  );
                })}
              </tr>
              <tr>
                <th scope="row">الوصول</th>
                {pointsWeek.map((d) => {
                  const st = attendance(child, d, absences, now);
                  return (
                    <td key={d} className={d === schoolDate ? x.today : undefined}>
                      {st === 'present' || st === 'late' ? <span className={s.num}>{timeLabel(child.arrivals[weekday(d)]).split(' ')[0]}</span> : ''}
                    </td>
                  );
                })}
              </tr>
              <tr>
                <th scope="row">نقاط السلوك</th>
                {points.map((p, i) => (
                  <td key={pointsWeek[i]} className={pointsWeek[i] === schoolDate ? x.today : undefined}>{p ?? ''}</td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
        <p>مجموع نقاط السلوك {pointsTotal} من 25.</p>
        {log.length === 0 ? (
          <p className={x.meta}>لا نقاط مسجلة هذا الأسبوع.</p>
        ) : (
          <ul className={x.points}>
            {log.map(([day, count, reason, teacher], i) => (
              <li key={i}>
                <span>{dayName(pointsWeek[day])}: {reason}، {teacher}</span>
                <b className={s.num}>+{count}</b>
              </li>
            ))}
          </ul>
        )}
      </section>

      {ticket ? (
        <section className={x.slip} aria-live="polite">
          <div>
            <p>رقم دورك عند البوابة</p>
            <strong className={s.num}>{ticket.number}</strong>
            <p>{ahead ? `أمامكم ${arCount(ahead, 'سيارة واحدة', 'سيارتان', 'سيارات', 'سيارة')}` : `دوركم الآن لاستلام ${child.name}`}</p>
          </div>
          <button
            type="button"
            className={x.btn}
            onClick={() => {
              const next = { ...queue };
              delete next[child.id];
              setQueue(next);
              show(`أُلغي دور ${child.name}`);
            }}
          >
            إلغاء الدور
          </button>
        </section>
      ) : (
        <div>
          <button type="button" className={x.way} onClick={onTheWay} disabled={pending || away || !isToday}>
            <Icon name="car" size={20} />
            {pending ? 'جارٍ حجز دورك' : 'أنا في الطريق'}
          </button>
          {(away || !isToday) && <p className={x.hint}>{away ? 'لا يلزم الاستلام، فهناك طلب غياب لهذا اليوم.' : 'يعمل هذا الزر في أيام الدوام فقط.'}</p>}
        </div>
      )}

      <nav className={x.shortcuts} aria-label="اختصارات">
        <Link to={nav.href('pickup')} go={() => nav.go('pickup')}>
          طلب غياب
          <span>{future.length ? `طلبات قادمة: ${future.length}` : 'والمفوضون بالاستلام'}</span>
        </Link>
        <Link to={nav.href('homework')} go={() => nav.go('homework')}>
          الواجبات
          <span>{open ? `المطلوب: ${open}` : 'لا شيء مطلوب'}</span>
        </Link>
      </nav>

      <section className={x.section} aria-labelledby="fasli-timeline">
        <h2 id="fasli-timeline">{isToday ? 'حصص اليوم' : 'حصص اليوم الدراسي القادم'}</h2>
        <div className={x.tableWrap}>
          <table className={x.table}>
            <thead>
              <tr>
                <th scope="col">الوقت</th>
                <th scope="col">المادة والمعلم</th>
                <th scope="col">الملاحظة</th>
              </tr>
            </thead>
            <tbody>
              {lessons[child.id].map((l) => (
                <tr key={l.at}>
                  <td className={x.nowrap}>{timeLabel(l.at)}</td>
                  <th scope="row">
                    {l.subject}
                    {l.teacher && <small>{l.teacher}</small>}
                  </th>
                  <td>{away && l.teacher ? `${gender(child, 'لن يحضر', 'لن تحضر')} هذه الحصة` : l.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

/* ───────── الواجبات ───────── */
function dueTag(h: Homework, done: boolean): ['ok' | 'warn' | 'bad' | 'info', string] {
  if (done) return ['ok', 'تم التسليم'];
  if (h.due < t0) return ['bad', 'متأخر'];
  if (h.due <= addDays(t0, 1)) return ['warn', h.due === t0 ? 'يسلم اليوم' : 'يسلم غداً'];
  return ['info', `التسليم ${dayName(h.due)}`];
}

function HomeworkList({
  child,
  nav,
  submitted,
  homework,
  onAdd,
  onDone,
  onDelete,
}: {
  child: Child;
  nav: Nav;
  submitted: Submitted;
  homework: Homework[];
  onAdd: (h: Pick<Homework, 'subject' | 'title' | 'due'>) => void;
  onDone: (h: Homework) => void;
  onDelete: (h: Homework) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [subject, setSubject] = useState('');
  const [title, setTitle] = useState('');
  const [due, setDue] = useState(schoolDay(1));
  const [error, setError] = useState('');
  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || title.trim().length < 3) return setError('اكتبوا المادة وعنوان الواجب.');
    onAdd({ subject: subject.trim(), title: title.trim(), due });
    setSubject('');
    setTitle('');
    setAdding(false);
    setDone(false);
  };
  const [done, setDone] = useState(false);
  const list = homework.filter((h) => h.child === child.id && !!submitted[h.id] === done).sort((a, b) => a.due.localeCompare(b.due));
  return (
    <>
      <div className={x.seg} role="group" aria-label="تصفية الواجبات">
        <button type="button" aria-pressed={!done} onClick={() => setDone(false)}>المطلوبة</button>
        <button type="button" aria-pressed={done} onClick={() => setDone(true)}>المسلمة</button>
      </div>
      {list.length === 0 ? (
        <Blank title={done ? 'لا واجبات مسلمة' : 'لا واجبات مطلوبة'} hint={done ? 'تظهر هنا الواجبات المسلمة وملاحظاتكم.' : undefined} />
      ) : (
        <div className={x.book}>
          <div className={x.bookHead} aria-hidden="true">
            <span>الواجب</span>
            <span>توقيع ولي الأمر</span>
          </div>
          <ul>
            {list.map((h) => {
              const [t, label] = dueTag(h, done);
              return (
                <li key={h.id}>
                  <div className={x.line}>
                    <Link to={nav.href('homework', h.id)} go={() => nav.go('homework', h.id)} className={x.entry}>
                      <span className={x.subject}>{h.subject}</span>
                      <strong>{h.title}</strong>
                      <span className={`${x.tag} ${x[t]}`}>{label}، {gDate(h.due)}</span>
                    </Link>
                    <Signature on={submitted[h.id]?.on} />
                  </div>
                  <div className={x.cardActions}>
                    {!done && (
                      <button type="button" className={x.btn} aria-label={`تم: ${h.title}`} onClick={() => onDone(h)}>
                        <Icon name="check" /> تم
                      </button>
                    )}
                    <button type="button" className={x.iconBtn} aria-label={`حذف ${h.title}`} onClick={() => onDelete(h)}>
                      <Icon name="trash" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {adding ? (
        <form className={x.ruled} onSubmit={add} noValidate>
          <h2>واجب جديد لـ{child.name}</h2>
          <label className={s.field}>
            <span>المادة</span>
            <input className={s.input} value={subject} maxLength={40} onChange={(e) => { setSubject(e.target.value); setError(''); }} />
          </label>
          <label className={s.field}>
            <span>العنوان</span>
            <input className={s.input} value={title} maxLength={120} placeholder="كتاب النشاط ص 12، تمرين 1" onChange={(e) => { setTitle(e.target.value); setError(''); }} />
          </label>
          <label className={s.field}>
            <span>موعد التسليم</span>
            <select className={s.input} value={due} onChange={(e) => setDue(e.target.value)}>
              {upcomingDays.map((d) => <option key={d} value={d}>{shortDay(d)}</option>)}
            </select>
          </label>
          {error && <p className={x.error} role="alert">{error}</p>}
          <div className={x.actions}>
            <button type="submit" className={x.primary}>حفظ</button>
            <button type="button" className={x.btn} onClick={() => setAdding(false)}>إلغاء</button>
          </div>
        </form>
      ) : (
        <button type="button" className={x.btn} onClick={() => setAdding(true)}>
          <Icon name="plus" /> إضافة واجب
        </button>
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
      <Head title={item.title} back={{ to: nav.href('homework'), go: () => nav.go('homework') }} />
      <div className={x.sheet}>
        <div className={x.sheetBody}>
          <p className={x.meta}>
            {item.subject}، {child.name}. آخر موعد {shortDay(item.due)}
          </p>
          <p className={`${x.tag} ${x[t]}`}>{label}</p>
          {item.details && <p>{item.details}</p>}
          {sent ? (
            <div className={x.ruled} aria-live="polite">
              <h2>ملاحظتكم للمعلم</h2>
              <p>{sent.note || 'سُجل الواجب منجزاً دون ملاحظة.'}</p>
              <p className={x.meta}>أُرسلت {shortDay(sent.on)}</p>
              <button type="button" className={x.danger} onClick={onUndo}>إلغاء التسليم</button>
            </div>
          ) : (
            <form className={x.ruled} onSubmit={submit} noValidate>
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
              <button type="submit" className={x.primary} disabled={pending}>
                {pending ? 'جارٍ التسليم' : 'تسليم الواجب'}
              </button>
            </form>
          )}
        </div>
        <div className={x.sheetSign}>
          <span>توقيع ولي الأمر</span>
          <Signature on={sent?.on} />
        </div>
      </div>
    </>
  );
}

/* ───────── التقييمات ───────── */
const recorded = (items: Grade[]) => items.filter((g): g is Grade & { score: number } => g.score !== null);
const outOf = (g: Grade) => (g.score === null ? 'لم يُرصد' : `${g.score}/${g.max}`);
function trend(items: Grade[]) {
  const pct = recorded(items).map((g) => (g.score / g.max) * 100);
  const diff = pct[pct.length - 1] - pct[0];
  if (diff >= 5) return 'في تحسن';
  if (diff <= -5) return 'يحتاج متابعة';
  return 'مستوى ثابت';
}

function LineChart({ items, name }: { items: Grade[]; name: string }) {
  const list = recorded(items);
  const scores = list.map((g) => Math.round((g.score / g.max) * 100));
  const w = 320;
  const h = 130;
  const pad = 24;
  const min = Math.min(...scores) - 4;
  const max = Math.max(...scores) + 2;
  const pts = scores.map((v, i) => [w - pad - (i * (w - pad * 2)) / Math.max(1, scores.length - 1), h - pad - ((v - min) / (max - min)) * (h - pad * 2)]);
  return (
    <svg className={x.chart} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`درجات ${name} من الأقدم إلى الأحدث: ${list.map(outOf).join('، ')}`}>
      <polyline points={pts.map((p) => p.join(',')).join(' ')} fill="none" stroke="var(--accent)" strokeWidth="1.5" />
      {pts.map(([px, py], i) => (
        <g key={i}>
          <circle cx={px} cy={py} r="3" fill="var(--accent)" />
          <text x={px} y={py - 9} textAnchor="middle" className={x.chartValue}>{outOf(list[i])}</text>
        </g>
      ))}
    </svg>
  );
}

function Grades({ child, nav }: { child: Child; nav: Nav }) {
  return (
    <section className={x.section}>
      <div className={x.tableWrap}>
        <table className={`${x.table} ${x.tight}`}>
          <thead>
            <tr>
              <th scope="col">المادة</th>
              <th scope="colgroup" colSpan={3}>الدرجات السابقة</th>
              <th scope="col">الأخيرة</th>
              <th scope="col">التغير</th>
            </tr>
          </thead>
          <tbody>
            {grades[child.id].map((g) => {
              const earlier = g.items.slice(-4, -1);
              const latest = g.items[g.items.length - 1];
              return (
                <tr key={g.id}>
                  <th scope="row">
                    <Link to={nav.href('grades', g.id)} go={() => nav.go('grades', g.id)}>{g.name}</Link>
                  </th>
                  {/* Pad at the start so the newest earlier score sits next to the latest */}
                  {[0, 1, 2].map((i) => {
                    const old = earlier[i - (3 - earlier.length)];
                    return <td key={i}>{old ? outOf(old) : ''}</td>;
                  })}
                  <td><b className={latest.score === null ? undefined : s.num}>{outOf(latest)}</b></td>
                  <td>{trend(g.items)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className={x.meta}>اضغطوا اسم المادة لعرض التواريخ وملاحظة المعلم.</p>
    </section>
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
  childName,
  onSend,
}: {
  child: Child;
  nav: Nav;
  thread: Thread;
  childName: string;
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
        <Blank title="لا رسائل بعد" hint="ابدأوا المحادثة بسؤال قصير." />
      ) : (
        <ul className={x.bubbles} aria-live="polite">
          {messages.map((m) => (
            <li key={m.id} className={m.mine ? x.mine : x.theirs}>
              <span className={x.srOnly}>{m.mine ? 'أنتم' : thread.teacher}: </span>
              <p>{m.text.replace('{n}', childName)}</p>
              <time>{messageDay(m.date)} {timeLabel(m.at)}</time>
            </li>
          ))}
          {typing && <li className={x.theirs}><p>جارٍ الإرسال</p></li>}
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

const tripEnd = busSteps[busSteps.length - 1].at;
const busStep = (now: number) => busSteps.reduce((last, b, i) => (b.at <= now ? i : last), -1);

function Bus({ child, away, notify, now, onNotify, onRefresh }: { child: Child; away: boolean; notify: boolean; now: number; onNotify: () => void; onRefresh: () => void }) {
  const running = isSchoolDay(t0);
  const step = running ? busStep(now) : -1;
  const ended = running && now > tripEnd + 15;
  const arrived = step === busSteps.length - 1;

  if (away)
    return <Blank title={`لا رحلة لـ${child.name} اليوم`} hint="السبب: طلب غياب مسجل لهذا اليوم." />;

  const [lead, main] = !running
    ? [`أقرب رحلة ${dayName(schoolDate)}`, `تنطلق ${timeLabel(busSteps[0].at)}`]
    : ended
      ? ['رحلة العودة', 'انتهت رحلة اليوم']
      : arrived
        ? ['الحافلة عند الموقف', 'الآن']
        : step < 0
          ? ['رحلة اليوم', `تنطلق ${timeLabel(busSteps[0].at)}`]
          : ['تصل خلال', arCount(tripEnd - now, 'دقيقة واحدة', 'دقيقتين', 'دقائق', 'دقيقة')];

  return (
    <>
      <p className={x.eta} aria-live="polite">
        {lead} <strong>{main}</strong>، موقف {busStop}. {busName}
      </p>
      <ol className={x.steps}>
        {busSteps.map((b, i) => {
          const state = ended || i < step ? 'done' : i === step ? 'now' : 'next';
          return (
            <li key={b.title} data-state={state} aria-current={state === 'now' ? 'step' : undefined}>
              <span className={x.dot} aria-hidden="true" />
              <div>
                <strong>{b.title}</strong>
                <span>{state === 'next' ? `متوقع ${timeLabel(b.at)}` : timeLabel(b.at)}</span>
              </div>
            </li>
          );
        })}
      </ol>
      <div className={x.actions}>
        <button type="button" className={x.btn} onClick={onRefresh}>
          <Icon name="refresh" /> تحديث
        </button>
        <button type="button" className={x.btn} aria-pressed={notify} onClick={onNotify}>
          <Icon name="bell" /> {notify ? 'التنبيه مفعل' : 'تنبيه عند الاقتراب'}
        </button>
      </div>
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
  onCopy,
}: {
  onCopy: (a: Absence) => void;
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
  const past = absences.filter((a) => a.child === child.id && a.date < t0).sort((a, b) => b.date.localeCompare(a.date));
  const [sentDate, setSentDate] = useState('');
  const justSent = mine.find((a) => a.date === sentDate);

  const sendAbsence = (e: FormEvent) => {
    e.preventDefault();
    if (!reason) return setError('اختاروا سبب الغياب.');
    if (mine.some((a) => a.date === date)) return setError('يوجد طلب مسجل لهذا اليوم.');
    runSend(() => {
      onAbsence({ date, reason, note: note.trim() });
      setSentDate(date);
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
      {justSent && (
        <div className={x.section} aria-live="polite">
          <p>سُجل غياب {child.name} يوم {shortDay(justSent.date)}.</p>
          <button type="button" className={x.btn} onClick={() => onCopy(justSent)}>نسخ للواتساب</button>
        </div>
      )}

      <section className={x.section}>
        <h2>الطلبات القادمة</h2>
        {mine.length === 0 ? (
          <Blank title="لا طلبات غياب" hint="تظهر هنا طلبات الاستئذان والغياب بعذر." />
        ) : (
          <ul className={x.rows}>
            {mine.map((a) => (
              <li key={a.id}>
                <span className={s.grow}>
                  <strong>{shortDay(a.date)}</strong>
                  <span className={x.meta}>{a.note ? `${a.reason}: ${a.note}` : a.reason}</span>
                </span>
                <button type="button" className={x.btn} aria-label={`نسخ طلب ${shortDay(a.date)} للواتساب`} onClick={() => onCopy(a)}>نسخ للواتساب</button>
                <button type="button" className={x.iconBtn} aria-label={`إلغاء طلب ${shortDay(a.date)}`} onClick={() => onCancel(a)}>
                  <Icon name="trash" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {past.length > 0 && (
        <section className={x.section}>
          <h2>السابقة</h2>
          <ul className={x.rows}>
            {past.map((a) => (
              <li key={a.id}>
                <span className={s.grow}>
                  <strong>{shortDay(a.date)}</strong>
                  <span className={x.meta}>{a.reason}</span>
                </span>
                <button type="button" className={x.btn} onClick={() => onCopy(a)}>نسخ للواتساب</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className={x.section}>
        <h2>المفوضون بالاستلام</h2>
        {people.length === 0 ? (
          <Blank title="لا يوجد مفوضون" hint="أضيفوا من يحق له استلام أبنائكم من البوابة." />
        ) : (
          <ul className={x.rows}>
            {people.map((p) => (
              <li key={p.id}>
                <span className={s.grow}>
                  <strong>{p.name}</strong>
                  <span className={x.meta}>{p.relation}، {p.phone ? <span className={s.num}>{p.phone}</span> : 'لا يوجد رقم جوال'}</span>
                </span>
                <button type="button" className={x.iconBtn} aria-label={`حذف ${p.name}`} onClick={() => onRemove(p)}>
                  <Icon name="trash" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <form className={x.ruled} onSubmit={sendAbsence} noValidate>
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
        <button type="submit" className={x.primary} disabled={sending}>
          {sending ? 'جارٍ الإرسال' : 'إرسال طلب الغياب'}
        </button>
      </form>

      <form className={x.ruled} onSubmit={addPerson} noValidate>
        <h2>إضافة مفوض بالاستلام</h2>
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
        <button type="submit" className={x.btn} disabled={adding}>
          <Icon name="plus" /> {adding ? 'جارٍ الإضافة' : 'إضافة مفوض'}
        </button>
      </form>
    </>
  );
}

/* ───────── أبنائي ───────── */
function FamilyPage({ list, onSave }: { list: Child[]; onSave: (kids: Family['kids']) => void }) {
  const [draft, setDraft] = useState(list);
  const [error, setError] = useState('');
  const edit = (id: ChildId, patch: Partial<Child>) => {
    setDraft((d) => d.map((c) => (c.id === id ? { ...c, ...patch } : c)));
    setError('');
  };
  const save = (e: FormEvent) => {
    e.preventDefault();
    if (draft.some((c) => !c.name.trim() || !c.grade.trim())) return setError('اكتبوا الاسم والصف لكل ابن.');
    onSave(Object.fromEntries(draft.map((c) => [c.id, { name: c.name.trim(), grade: c.grade.trim(), female: c.female }])));
  };
  return (
    <>
      <form className={x.form} onSubmit={save} noValidate>
        {draft.map((c) => (
          <fieldset key={c.id} className={x.family}>
            <legend>
              {c.name} {c.family}
            </legend>
            <p className={x.meta}>
              رقم الهوية الطلابية <span className={s.num}>{c.sid}</span>
            </p>
            <label className={s.field}>
              <span>الاسم الأول</span>
              <input className={s.input} value={c.name} maxLength={20} onChange={(e) => edit(c.id, { name: e.target.value })} />
            </label>
            <label className={s.field}>
              <span>الصف والشعبة</span>
              <input className={s.input} value={c.grade} maxLength={40} onChange={(e) => edit(c.id, { grade: e.target.value })} />
            </label>
            <label className={s.field}>
              <span>الجنس</span>
              <select className={s.input} value={c.female ? 'f' : 'm'} onChange={(e) => edit(c.id, { female: e.target.value === 'f' })}>
                <option value="m">ابن</option>
                <option value="f">ابنة</option>
              </select>
            </label>
          </fieldset>
        ))}
        {error && <p className={x.error} role="alert">{error}</p>}
        <button type="submit" className={x.primary}>حفظ</button>
      </form>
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
  const [people, setPeople] = usePersisted<Person[]>('fasli:contacts', seedPeople);
  const [queue, setQueue] = usePersisted<Queue>('fasli:gate', {});
  const [messages, setMessages] = usePersisted<Record<string, Message[]>>('fasli:thread-log', seedMessages);
  const [read, setRead] = usePersisted<string[]>('fasli:read', []);
  const [notify, setNotify] = usePersisted('fasli:notify', false);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [typingIn, setTypingIn] = useState<string | null>(null);
  const [replying, runReply] = usePending();
  const [toast, show] = useToast();

  const [family, setFamily] = usePersisted<Family>('fasli:family', { kids: {}, own: false });
  const [added, setAdded] = usePersisted<Homework[]>('fasli:added', []);
  const [removed, setRemoved] = usePersisted<string[]>('fasli:removed', []);
  const [undo, setUndo] = useState<Undo>(null);
  const now = useClock();
  const children = baseChildren.map((c) => ({ ...c, ...family.kids[c.id] }));
  const homework = [...(family.own ? [] : sampleHomework), ...added].filter((h) => !removed.includes(h.id));
  const contacts = family.own ? people.filter((p) => !seedPeople.some((o) => o.id === p.id)) : people;
  const visible = (id: string) => (messages[id] ?? []).filter((m) => !family.own || m.id !== `${id}-0`);

  // صفحة واجب بعينه تتبع صاحبه، وبقية الصفحات تتبع الابن المختار
  const item = page === 'homework' && param ? homework.find((h) => h.id === param) : undefined;
  const linked = page === 'chat' && param ? threads.find((t) => t.id === param) : undefined;
  const child = children.find((c) => c.id === (item?.child ?? linked?.child ?? childId)) ?? children[0];
  const subject = page === 'grades' && param && !family.own ? grades[child.id].find((g) => g.id === param) : undefined;
  const active = linked && linked.child === child.id ? linked : threads.find((t) => t.child === child.id)!;
  const unread = family.own ? 0 : threads.filter((t) => !read.includes(t.id)).length;

  useTitle(`${pageTitle[page]} | فصلي`);

  useStartBlank(() => {
    setFamily((f) => ({ ...f, own: true }));
    setUndo(null);
    setConfirm(null);
    if (param) go(page);
  });

  // فتح رابط محادثة لابن آخر يبدّل الابن المختار
  useEffect(() => {
    const target = page === 'chat' ? threads.find((t) => t.id === param) : undefined;
    if (target) setChildId(target.child);
  }, [page, param, setChildId]);

  useEffect(() => {
    if (page !== 'chat' || (param && !linked)) return;
    setRead((r) => (r.includes(active.id) ? r : [...r, active.id]));
  }, [page, param, linked, active.id, setRead]);

  // Bus alert: once per visit, when the bus is two stops away
  const alerted = useRef(false);
  const near = isSchoolDay(t0) && busStep(now) === 2;
  useEffect(() => {
    if (!notify || !near || alerted.current) return;
    alerted.current = true;
    show('الحافلة 14 على بعد محطتين من موقفكم');
  }, [notify, near, show]);

  const copyAbsence = (a: Absence) => {
    const text = `المكرم معلم الصف، ${gender(child, 'ابني', 'ابنتي')} ${child.name} ${child.family} (${child.grade}) ${gender(child, 'يتغيب', 'تتغيب')} ${shortDay(a.date)} بسبب ${a.reason}. ولي الأمر`;
    const fail = () => show('تعذر النسخ من هذا المتصفح', 'err');
    if (!navigator.clipboard) return fail();
    navigator.clipboard.writeText(text).then(() => show(`نُسخ نص غياب ${child.name} ليوم ${shortDay(a.date)}`), fail);
  };

  const pickChild = (id: ChildId) => {
    setChildId(id);
    if (param) go(page);
  };

  const send = (text: string) => {
    const threadId = active.id;
    const stamp = () => ({ date: t0, at: minutesNow() });
    setMessages((m) => ({ ...m, [threadId]: [...(m[threadId] ?? []), { id: uid(), mine: true, text, ...stamp() }] }));
    setTypingIn(threadId);
    runReply(() => {
      setMessages((m) => ({ ...m, [threadId]: [...(m[threadId] ?? []), { id: uid(), mine: false, text: autoReply, date: t0, at: minutesNow() }] }));
      setTypingIn(null);
    }, 1400);
  };

  const switcher = <ChildSwitch list={children} current={child} nav={nav} onPick={pickChild} />;
  const withSwitch = (title: string, sub?: string) => (
    <>
      {switcher}
      <Head title={title} sub={sub} />
    </>
  );

  let body;
  if (page === 'day') {
    body = (
      <>
        {withSwitch(`يوم ${child.name}`, child.grade)}
        <Day child={child} nav={nav} absences={absences} submitted={submitted} queue={queue} setQueue={setQueue} show={show} homework={homework} own={family.own} now={now} />
      </>
    );
  } else if (page === 'homework') {
    if (!param) {
      body = (
        <>
          {withSwitch(`واجبات ${child.name}`)}
          <HomeworkList
            key={child.id}
            child={child}
            nav={nav}
            submitted={submitted}
            homework={homework}
            onAdd={(h) => {
              setAdded((list) => [...list, { ...h, id: uid(), child: child.id, details: '' }]);
              show(`أُضيف واجب ${child.name}، التسليم ${shortDay(h.due)}`);
            }}
            onDone={(h) => {
              setSubmitted((m) => ({ ...m, [h.id]: { note: '', on: t0 } }));
              setUndo({
                text: `تم واجب ${child.name}: ${h.subject}، ${shortDay(t0)}`,
                run: () =>
                  setSubmitted((m) => {
                    const next = { ...m };
                    delete next[h.id];
                    return next;
                  }),
              });
            }}
            onDelete={(h) => {
              setRemoved((list) => [...list, h.id]);
              setUndo({ text: `حُذف واجب ${child.name}: ${h.subject}`, run: () => setRemoved((list) => list.filter((id) => id !== h.id)) });
            }}
          />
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
            show(`سُلم واجب ${child.name} يوم ${shortDay(t0)}`);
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
                show(`عاد واجب ${child.name} إلى المطلوبة`);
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
          {withSwitch(`تقييمات ${child.name}`)}
          {family.own ? <Blank title="لا درجات مرصودة" hint={`تظهر هنا درجات ${child.name} بعد رصد الدرجة.`} /> : <Grades child={child} nav={nav} />}
        </>
      );
    } else if (subject) {
      const teacherThread = threads.find((t) => t.id === subject.thread);
      body = (
        <>
          <Head title={subject.name} back={{ to: href('grades'), go: () => go('grades') }} />
          <section className={x.section}>
            <p>{child.name}: {trend(subject.items)}</p>
            <div className={x.tableWrap}>
              <table className={x.table}>
                <thead>
                  <tr>
                    <th scope="col">التقييم</th>
                    <th scope="col">التاريخ</th>
                    <th scope="col">الدرجة</th>
                  </tr>
                </thead>
                <tbody>
                  {subject.items.map((g) => (
                    <tr key={g.label}>
                      <th scope="row">{g.label}</th>
                      <td>{shortDay(g.date)}</td>
                      <td className={x.nowrap}><b>{outOf(g)}</b></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <LineChart items={subject.items} name={subject.name} />
            <p className={x.meta}>الأقدم على اليمين والأحدث على اليسار</p>
          </section>
          <section className={x.ruled}>
            <h2>ملاحظة المعلم</h2>
            <p>{subject.comment}</p>
            {teacherThread && (
              <Link to={href('chat', teacherThread.id)} go={() => go('chat', teacherThread.id)} className={x.primary}>
                مراسلة {teacherThread.teacher}
              </Link>
            )}
          </section>
        </>
      );
    } else body = <Missing nav={nav} page="grades" />;
  } else if (page === 'chat') {
    body =
      param && !linked ? (
        <Missing nav={nav} page="chat" />
      ) : (
        <>
          {withSwitch('المحادثات')}
          <Chat
            key={active.id}
            child={child}
            nav={nav}
            thread={active}
            messages={visible(active.id)}
            childName={child.name}
            typing={typingIn === active.id}
            busy={replying}
            onSend={send}
          />
        </>
      );
  } else if (page === 'bus') {
    body = (
      <>
        {withSwitch('حافلة المدرسة')}
        <Bus
          key={child.id}
          child={child}
          away={attendance(child, schoolDate, absences, now) === 'excused' && schoolDate === t0}
          now={now}
          onRefresh={() => show(`حُدث موقع الحافلة ${timeLabel(minutesNow())}`)}
          notify={notify}
          onNotify={() => {
            setNotify((n) => !n);
            show(notify ? 'أُوقف تنبيه الحافلة' : 'يظهر التنبيه والتطبيق مفتوح عند بعد محطتين');
          }}
        />
      </>
    );
  } else if (page === 'family') {
    body = (
      <>
        <Head title="أبنائي" back={{ to: href('day'), go: () => go('day') }} />
        <FamilyPage
          list={children}
          onSave={(kids) => {
            setFamily((f) => ({ ...f, kids }));
            show('حُفظت بيانات الأبناء');
          }}
        />
      </>
    );
  } else {
    body = (
      <>
        {switcher}
        <Head title="الغياب والاستلام" back={{ to: href('day'), go: () => go('day') }} />
        <Pickup
          key={child.id}
          child={child}
          absences={absences}
          people={contacts}
          onCopy={copyAbsence}
          onAbsence={(a) => {
            setAbsences((list) => [...list, { ...a, id: uid(), child: child.id }]);
            if (a.date === t0) {
              const next = { ...queue };
              delete next[child.id];
              setQueue(next);
            }
            show(`أُرسل طلب غياب ${child.name} ليوم ${shortDay(a.date)}`);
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
                show(`أُلغي غياب ${child.name} ليوم ${shortDay(a.date)}`);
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
      className={x.theme}
      scrollKey={`${page}/${page === 'chat' ? '' : param}`}
      aside={
        <div className={x.brand}>
          <h2>فصلي</h2>
          <p>{schoolName}</p>
          <p>هاتف المدرسة <span className={s.num}>{schoolPhone}</span></p>
        </div>
      }
      tabs={
        <nav className={x.tabs} aria-label="أقسام التطبيق">
          {(
            [
              { id: 'day', label: 'اليوم', icon: 'home' },
              { id: 'homework', label: 'الواجبات', icon: 'book', count: homework.filter((h) => h.child === child.id && !submitted[h.id]).length },
              { id: 'grades', label: 'التقييمات', icon: 'chart' },
              { id: 'chat', label: 'المحادثات', icon: 'message', count: unread },
              { id: 'bus', label: 'الحافلة', icon: 'truck' },
            ] satisfies { id: Page; label: string; icon: IconName; count?: number }[]
          ).map((tab) => (
            <Link key={tab.id} to={href(tab.id)} go={() => go(tab.id)} current={(page === 'pickup' || page === 'family' ? 'day' : page) === tab.id} className={x.tab}>
              <Icon name={tab.icon} size={20} />
              <span>
                {tab.label}
                {!!tab.count && <span className={x.count}>{tab.count}</span>}
              </span>
            </Link>
          ))}
        </nav>
      }
      overlay={
        <>
          {confirm && (
            <Dialog title={confirm.title} onClose={() => setConfirm(null)}>
              <p>{confirm.body}</p>
              <div className={x.actions}>
                <button type="button" className={x.btn} onClick={() => setConfirm(null)}>تراجع</button>
                <button
                  type="button"
                  className={x.danger}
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
          {undo && (
            <div className={x.undo} role="status">
              <span>{undo.text}</span>
              <button type="button" onClick={() => { undo.run(); setUndo(null); }}>تراجع</button>
              <button type="button" aria-label="إغلاق" onClick={() => setUndo(null)}><Icon name="x" /></button>
            </div>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      <main className={x.page}>{body}</main>
    </PhoneStage>
  );
}
