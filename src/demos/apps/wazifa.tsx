import '@fontsource/noto-naskh-arabic/600.css';
import '@fontsource/noto-naskh-arabic/700.css';
import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import x from './wazifa.module.css';
import { PhoneStage, Sheet, arCount, gDate, sar, timeLabel, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, daysBetween, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast } from '../ui';

const PAGES = ['feed', 'job', 'apps', 'saved', 'profile'] as const;
type Page = (typeof PAGES)[number];

/* quick apply opens at this completeness */
const GATE = 80;

/* ───────── data ───────── */
type Mode = 'onsite' | 'hybrid' | 'remote';
const MODES: Record<Mode, string> = { onsite: 'حضوري', hybrid: 'هجين', remote: 'عن بعد' };
const CITIES = ['الرياض', 'جدة', 'الدمام', 'المدينة المنورة', 'أبها', 'بريدة', 'تبوك'];
const SKILLS = [
  'تصميم الواجهات', 'بحث المستخدم', 'النماذج الأولية', 'React', 'TypeScript', 'CSS', 'إتاحة الوصول',
  'تحليل البيانات', 'إدارة المشاريع', 'كتابة المحتوى', 'خدمة العملاء', 'التسويق الرقمي',
  'المحاسبة', 'ضريبة القيمة المضافة', 'صيانة التكييف', 'التمريض', 'إدارة المخزون', 'التدريس',
];

interface Job {
  id: string;
  ref: string;
  title: string;
  company: string;
  city: string;
  mode: Mode;
  /** 0 when the advert does not state a salary */
  min: number;
  max: number;
  /** monthly amount of the sample offer */
  offer?: number;
  years: number;
  skills: string[];
  days: number;
  about: string;
  tasks: string[];
  /** set on adverts the user pasted in */
  added?: string;
}

const JOBS: Job[] = [
  {
    id: 'j-101', ref: 'RWD-0932', title: 'مصمم واجهات أول', company: 'مجمع عيادات الروضة الطبي', city: 'الرياض', mode: 'hybrid', min: 15500, max: 19750, offer: 18400, years: 4, days: 0,
    skills: ['تصميم الواجهات', 'النماذج الأولية', 'بحث المستخدم', 'إتاحة الوصول'],
    about: 'تطبيق حجز لـ14 عيادة. مطلوب مصمم واحد مع 3 مطورين. الدوام 3 أيام في المكتب، حي الملقا.',
    tasks: ['رسم رحلة الحجز والإلغاء مع موظفي الاستقبال', 'اختبار النماذج مع المراجعين كل أسبوعين', 'توثيق المكونات العربية للمطورين', 'مراجعة الشاشات بعد البناء', 'تصميم رسائل التذكير بالمواعيد'],
  },
  {
    id: 'j-102', ref: 'NKL-1184', title: 'مطور واجهات أمامية', company: 'مختبر نخلة', city: 'جدة', mode: 'remote', min: 13800, max: 17250, offer: 16100, years: 3, days: 2,
    skills: ['React', 'TypeScript', 'CSS', 'إتاحة الوصول'],
    about: 'لوحات تشغيل لمتاجر التجزئة. العمل عن بعد مع لقاء ربع سنوي في جدة، وفترة التجربة 90 يوماً.',
    tasks: ['تحويل التصاميم إلى مكونات React', 'خفض زمن تحميل لوحة المبيعات', 'مراجعة شيفرة الزملاء', 'كتابة اختبارات للمكونات الأساسية'],
  },
  {
    id: 'j-103', ref: 'AFQ-0571', title: 'باحث تجربة مستخدم', company: 'أفق للاستشارات', city: 'الرياض', mode: 'onsite', min: 0, max: 0, offer: 14750, years: 3, days: 3,
    skills: ['بحث المستخدم', 'تحليل البيانات', 'كتابة المحتوى'],
    about: 'وحدة أبحاث لمشاريع التعليم والنقل. التقرير المعتاد 6 صفحات ويُسلّم خلال أسبوعين من آخر مقابلة.',
    tasks: ['إجراء 8 إلى 12 مقابلة لكل دراسة', 'تلخيص النتائج وعرضها على الجهة المستفيدة'],
  },
  {
    id: 'j-104', ref: 'UTD-3306', title: 'مدير منتج رقمي', company: 'الشركة السعودية المتحدة لتوزيع المواد الغذائية المحدودة', city: 'الدمام', mode: 'hybrid', min: 21400, max: 25800, offer: 23900, years: 7, days: 9,
    skills: ['إدارة المشاريع', 'تحليل البيانات', 'بحث المستخدم'],
    about: 'خدمة تتبع شحنات تعمل في 3 مستودعات. الوظيفة تتبع مدير العمليات، والبدلات تشمل السكن والنقل.',
    tasks: ['ترتيب أولويات فريق من 5 أشخاص', 'متابعة نسبة التسليم في الموعد', 'التنسيق مع مشرفي المستودعات', 'زيارة خطوط التوزيع شهرياً', 'كتابة متطلبات كل إصدار', 'عرض خارطة الطريق كل ربع'],
  },
  {
    id: 'j-105', ref: 'RYF-0219', title: 'أخصائي تسويق رقمي', company: 'متاجر ريف', city: 'المدينة المنورة', mode: 'onsite', min: 8650, max: 11200, offer: 10400, years: 2, days: 13,
    skills: ['التسويق الرقمي', 'كتابة المحتوى', 'تحليل البيانات'],
    about: '6 فروع للمنتجات الغذائية ومتجر إلكتروني بدأ العام الماضي. الدوام من الأحد إلى الخميس.',
    tasks: ['إدارة حملات رمضان والأعياد', 'كتابة أوصاف المنتجات', 'متابعة تكلفة الطلب الواحد'],
  },
  {
    id: 'j-106', ref: 'HQB-0768', title: 'مشرف نجاح العملاء', company: 'مؤسسة الحقباني للمقاولات', city: 'أبها', mode: 'remote', min: 10350, max: 12900, offer: 12100, years: 4, days: 19,
    skills: ['خدمة العملاء', 'إدارة المشاريع', 'تحليل البيانات'],
    about: 'متابعة طلبات الصيانة بعد تسليم الوحدات السكنية. فريق من 4 موظفين يعملون بنظام المناوبات.',
    tasks: ['توزيع طلبات الصيانة على الفنيين', 'مراجعة المكالمات المتأخرة', 'تقرير أسبوعي عن زمن الإغلاق', 'تدريب الموظفين الجدد'],
  },
  {
    id: 'j-107', ref: 'SDR-2417', title: 'مصمم منتجات', company: 'شركة سدرة الرقمية', city: 'الرياض', mode: 'remote', min: 12600, max: 16400, offer: 15200, years: 3, days: 27,
    skills: ['تصميم الواجهات', 'النماذج الأولية', 'CSS'],
    about: 'تطبيقات جوال لجمعيات أهلية. مشروعان إلى ثلاثة في الوقت نفسه، ومدة كل منها نحو 10 أسابيع.',
    tasks: ['تصميم شاشات الجوال', 'تسليم ملفات المطورين', 'حضور جلسات الجمعيات', 'متابعة التنفيذ حتى النشر'],
  },
  {
    id: 'j-108', ref: 'MZN-4471', title: 'محاسب', company: 'مؤسسة الميزان التجارية', city: 'بريدة', mode: 'onsite', min: 8750, max: 11400, offer: 10150, years: 3, days: 6,
    skills: ['المحاسبة', 'ضريبة القيمة المضافة', 'تحليل البيانات'],
    about: 'محاسب لثلاثة فروع لمواد البناء. يشمل العمل إقفال الشهر وإقرار ضريبة القيمة المضافة كل ربع.',
    tasks: ['مطابقة كشوف البنك أسبوعياً', 'إعداد الإقرار الضريبي', 'متابعة ذمم العملاء المتأخرة'],
  },
  {
    id: 'j-109', ref: 'TKF-0862', title: 'فني تكييف وتبريد', company: 'ورشة الجبر للصيانة', city: 'الدمام', mode: 'onsite', min: 0, max: 0, offer: 7350, years: 2, days: 11,
    skills: ['صيانة التكييف', 'خدمة العملاء'],
    about: 'تركيب وصيانة مكيفات السبليت والمركزي في المنازل والمحلات. السيارة والعدة من الورشة، ويلزم رخصة قيادة سارية.',
    tasks: ['زيارة 4 إلى 6 مواقع يومياً', 'تعبئة تقرير الزيارة'],
  },
  {
    id: 'j-110', ref: 'SHF-2093', title: 'ممرض عيادات خارجية', company: 'مستوصف الواحة', city: 'تبوك', mode: 'onsite', min: 9300, max: 12150, offer: 11250, years: 2, days: 17,
    skills: ['التمريض', 'خدمة العملاء'],
    about: 'دوام بنظام ورديتين في عيادات الباطنة والأطفال. يشترط تصنيف مهني سارٍ من الهيئة المختصة.',
    tasks: ['قياس العلامات الحيوية', 'تجهيز غرف الفحص', 'متابعة مواعيد التطعيم', 'تسجيل الملاحظات في ملف المريض'],
  },
  {
    id: 'j-111', ref: 'MKH-0647', title: 'أمين مستودع', company: 'شركة الرافد للتموين', city: 'جدة', mode: 'onsite', min: 7150, max: 8900, offer: 8350, years: 1, days: 25,
    skills: ['إدارة المخزون', 'تحليل البيانات'],
    about: 'مستودع مواد غذائية جافة ومبردة جنوب جدة. الوردية 9 ساعات مع يوم راحة متغير.',
    tasks: ['استلام الشحنات ومطابقة الفواتير', 'جرد دوري كل أسبوعين', 'تتبع تواريخ الانتهاء'],
  },
  {
    id: 'j-112', ref: 'TLM-1358', title: 'معلم رياضيات للمرحلة المتوسطة', company: 'مدارس البيان الأهلية', city: 'المدينة المنورة', mode: 'onsite', min: 9850, max: 12700, offer: 11600, years: 3, days: 34,
    skills: ['التدريس'],
    about: 'نصاب 18 حصة في الأسبوع للصفين الأول والثاني المتوسط، ابتداءً من الفصل الدراسي القادم.',
    tasks: ['إعداد خطة الفصل', 'تصحيح الاختبارات القصيرة خلال أسبوع', 'لقاء أولياء الأمور مرتين في الفصل'],
  },
];

/* ───────── user data ───────── */
interface Profile {
  name: string;
  headline: string;
  phone: string;
  city: string;
  years: number | null;
  salary: number | null;
  summary: string;
  skills: string[];
  cv: string;
}

const SEED_PROFILE: Profile = {
  name: 'ريم الشهري', headline: 'مصممة واجهات', phone: '', city: 'الرياض', years: 4, salary: 17000,
  summary: '', skills: ['تصميم الواجهات', 'النماذج الأولية', 'CSS'], cv: '',
};

type Stage = 'applied' | 'viewed' | 'interview' | 'offer';
const STAGES: { id: Stage; label: string }[] = [
  { id: 'applied', label: 'أُرسل' },
  { id: 'viewed', label: 'شوهد' },
  { id: 'interview', label: 'مقابلة' },
  { id: 'offer', label: 'عرض' },
];
interface Slot {
  date: string;
  time: number;
}
interface Application {
  id: string;
  job: string;
  stage: Stage;
  date: string;
  /** date the current stage was reached */
  on: string;
  note: string;
  /** date each stage was reached; older saved records lack it */
  dates?: Partial<Record<Stage, string>>;
  slot?: Slot;
  accepted?: boolean;
  offer?: { amount: number; replyBy: string; start: string };
  closed?: { why: 'withdrawn' | 'declined'; on: string };
}
interface SavedSearch extends Filters {
  id: string;
  name: string;
  /** job ids already listed the last time the search was opened */
  seen: string[];
}

const daysAgo = (n: number) => addDays(todayIso(), -n);
const seedApps = (): Application[] => [
  { id: 'a-1', job: 'j-105', stage: 'interview', date: daysAgo(9), on: daysAgo(3), note: '', dates: { viewed: daysAgo(6), interview: daysAgo(3) } },
  { id: 'a-2', job: 'j-104', stage: 'viewed', date: daysAgo(4), on: daysAgo(2), note: '', dates: { viewed: daysAgo(2) } },
  {
    id: 'a-3', job: 'j-107', stage: 'applied', date: daysAgo(23), on: daysAgo(23),
    note: 'السلام عليكم، عملت سنتين على تطبيق تبرعات لجمعية في الرياض وأعدت تصميم خطوات الدفع فيه. أرفقت ثلاث دراسات حالة، ويمكنني المباشرة بعد شهر من قبول العرض لارتباطي بفترة إشعار.',
  },
];
const SEED_SAVED = ['j-102'];
const SEED_SEARCHES: SavedSearch[] = [{ id: 'al-1', name: 'مصمم، الرياض', query: 'مصمم', city: 'الرياض', mode: 'all', min: 0, seen: ['j-107'] }];
const BLANK_PROFILE: Profile = { name: '', headline: '', phone: '', city: '', years: null, salary: null, summary: '', skills: [], cv: '' };

/* ───────── derived ───────── */
const PHONE = /^05\d{8}$/;

function checks(p: Profile) {
  return [
    { id: 'name', label: 'الاسم', weight: 10, done: p.name.trim().length > 2 },
    { id: 'headline', label: 'المسمى المهني', weight: 10, done: p.headline.trim().length > 2 },
    { id: 'phone', label: 'رقم الجوال', weight: 10, done: PHONE.test(p.phone) },
    { id: 'city', label: 'المدينة', weight: 10, done: !!p.city },
    { id: 'years', label: 'سنوات الخبرة', weight: 10, done: p.years !== null },
    { id: 'salary', label: 'الراتب المتوقع', weight: 10, done: !!p.salary },
    { id: 'summary', label: 'نبذة من 40 حرفاً على الأقل', weight: 15, done: p.summary.trim().length >= 40 },
    { id: 'skills', label: '4 مهارات على الأقل', weight: 15, done: p.skills.length >= 4 },
    { id: 'cv', label: 'ملف السيرة الذاتية', weight: 10, done: !!p.cv },
  ];
}
const completeness = (p: Profile) => checks(p).reduce((a, c) => a + (c.done ? c.weight : 0), 0);
/** applying also needs a CV and a phone number, whatever the score */
const canApply = (p: Profile) => completeness(p) >= GATE && !!p.cv && PHONE.test(p.phone);

const yearsText = (n: number) => (n === 0 ? 'بلا خبرة' : arCount(n, 'سنة واحدة', 'سنتان', 'سنوات', 'سنة'));

/** up to four factors; those the advert says nothing about are left out and the weights rescaled to 100 */
function factors(job: Job, p: Profile) {
  const have = job.skills.filter((k) => p.skills.includes(k)).length;
  const all = [
    {
      id: 'skills', on: job.skills.length > 0, label: 'المهارات', weight: 55, share: have / (job.skills.length || 1),
      need: arCount(job.skills.length, 'مهارة واحدة', 'مهارتان', 'مهارات', 'مهارة'), mine: have ? `${have} منها` : 'لا شيء منها',
    },
    {
      id: 'years', on: true, label: 'الخبرة', weight: 20,
      share: !job.years ? 1 : Math.min(1, (p.years ?? 0) / job.years),
      need: job.years ? yearsText(job.years) : 'لا تشترط', mine: p.years === null ? 'لم تحدد' : yearsText(p.years),
    },
    {
      id: 'city', on: job.mode === 'remote' || !!job.city, label: 'الموقع', weight: 15, share: job.mode === 'remote' || job.city === p.city ? 1 : 0,
      need: job.mode === 'remote' ? 'عن بعد' : job.city, mine: p.city || 'لم تحدد',
    },
    {
      id: 'salary', on: true, label: 'الراتب', weight: 10,
      share: !job.max || !p.salary ? 0 : p.salary <= job.max ? 1 : job.max / p.salary,
      need: job.max ? `حتى ${num(job.max)}` : 'غير مذكور', mine: p.salary ? `تتوقع ${num(p.salary)}` : 'لم تحدد',
    },
  ].filter((f) => f.on);
  const total = all.reduce((a, f) => a + f.weight, 0);
  let left = 100;
  return all.map((f, i) => {
    const weight = i === all.length - 1 ? left : Math.round((f.weight * 100) / total);
    left -= weight;
    return { ...f, weight };
  });
}
/** the sum of the rounded rows, so the table total always adds up */
const matchOf = (job: Job, p: Profile) => factors(job, p).reduce((a, f) => a + Math.round(f.weight * f.share), 0);

interface Filters {
  query: string;
  city: string;
  mode: Mode | 'all';
  min: number;
}
const NO_FILTERS: Filters = { query: '', city: '', mode: 'all', min: 0 };
/** case, hamza, taa marbuta and alef maqsura insensitive */
const norm = (v: string) =>
  v.toLowerCase().replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
const passes = (job: Job, f: Filters, p: Profile) =>
  (!f.query.trim() || norm(`${job.title} ${job.company} ${job.ref} ${job.skills.join(' ')}`).includes(norm(f.query.trim()))) &&
  (!f.city || job.city === f.city) &&
  (f.mode === 'all' || job.mode === f.mode) &&
  matchOf(job, p) >= f.min;

const ago = (days: number) => (days === 0 ? 'اليوم' : `منذ ${arCount(days, 'يوم', 'يومين', 'أيام', 'يوماً')}`);
const num = (n: number) => n.toLocaleString('en-US');
const pay = (job: Job) => (!job.max ? 'الراتب غير مذكور' : `${job.min !== job.max ? `${num(job.min)} إلى ` : ''}${sar(job.max)} شهرياً`);
const dayName = (iso: string) => gDate(iso, { weekday: 'long', day: 'numeric', month: 'long' });
const place = (job: Job) => [job.city, MODES[job.mode]].filter(Boolean).join('، ');

const stageLabel = (a: Application) => (a.closed ? 'مغلق' : a.accepted ? 'مقبول' : STAGES.find((t) => t.id === a.stage)!.label);
/** status as a fact plus its date */
function statusLine(a: Application) {
  if (a.closed) return `${a.closed.why === 'withdrawn' ? 'سحبت الطلب' : 'اعتذرت عن العرض'} ${gDate(a.closed.on)}`;
  if (a.stage === 'applied') return `أُرسل ${gDate(a.date)}، بلا رد`;
  if (a.accepted) return `قبلت العرض ${gDate(a.on)}`;
  const verb = { viewed: 'شوهد', interview: 'دعوة للمقابلة', offer: 'وصل العرض' }[a.stage];
  return `${verb} ${gDate(a.on)}`;
}

/** UTF-8 CSV with a BOM so spreadsheet apps read Arabic correctly */
function exportCsv(apps: Application[], jobs: Job[], profile: Profile) {
  // a leading = + - @ would be run as a formula by spreadsheet apps
  const cell = (v: string) => `"${(/^[=+\-@]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
  const rows = [['المرجع', 'المسمى', 'جهة العمل', 'تاريخ التقديم', 'المرحلة', 'المقابلة', 'المطابقة', 'الرسالة']];
  for (const a of apps) {
    const job = jobs.find((j) => j.id === a.job);
    if (!job) continue;
    rows.push([job.ref, job.title, job.company, a.date, stageLabel(a), a.slot ? `${a.slot.date} ${timeLabel(a.slot.time)}` : '', `${matchOf(job, profile)}%`, a.note]);
  }
  const url = URL.createObjectURL(new Blob(['\uFEFF' + rows.map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'applications.csv';
  link.click();
  URL.revokeObjectURL(url);
}

/* ───────── incoming-mail stamp ───────── */
function Stamp({ app }: { app: Application }) {
  const tone = app.closed ? x.sApplied : app.accepted ? x.sOffer : { applied: x.sApplied, viewed: x.sViewed, interview: x.sInterview, offer: x.sOffer }[app.stage];
  return (
    <span className={`${x.stamp} ${tone}`}>
      <b>{stageLabel(app)}</b>
      <span>{gDate(app.closed?.on ?? (app.accepted ? app.on : (app.dates?.[app.stage] ?? app.on)), { day: 'numeric', month: 'short' })}</span>
    </span>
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

interface Ctx {
  jobs: Job[];
  profile: Profile;
  apps: Application[];
  saved: string[];
  toggleSave: (id: string) => void;
  href: (p: Page, param?: string) => string;
  go: (p: Page, param?: string) => void;
}

function JobCard({ job, ctx }: { job: Job; ctx: Ctx }) {
  const saved = ctx.saved.includes(job.id);
  const mine = ctx.apps.find((a) => a.job === job.id);
  return (
    <li className={x.jobRow}>
      <Link to={ctx.href('job', job.id)} go={() => ctx.go('job', job.id)} className={x.jobLink}>
        <strong className={x.title}>{job.title}</strong>
        <span>{[job.company, place(job)].filter(Boolean).join('، ')}</span>
        <span className={x.pay}>{pay(job)}</span>
        <small>
          {ago(job.days)}، مطابقة <span className={x.num}>{matchOf(job, ctx.profile)}</span> من 100
          {mine && <b className={x.sent}>، {mine.closed ? 'الطلب مغلق' : 'قدّمت'}</b>}
        </small>
      </Link>
      <button
        type="button" className={x.iconBtn} aria-pressed={saved} onClick={() => ctx.toggleSave(job.id)}
        aria-label={saved ? `إزالة ${job.title} من المحفوظات` : `حفظ ${job.title}`}
      >
        <Icon name="heart" size={20} className={saved ? x.filled : undefined} />
      </button>
    </li>
  );
}

/* ───────── feed ───────── */
function Feed({ ctx, filters, setFilters, openFilters, onAlert, onAdd }: {
  onAdd: () => void;
  ctx: Ctx;
  filters: Filters;
  setFilters: (f: Filters) => void;
  openFilters: () => void;
  onAlert: () => void;
}) {
  const [sort, setSort] = useState<'match' | 'new'>('match');
  const list = ctx.jobs.filter((j) => passes(j, filters, ctx.profile)).sort((a, b) =>
    sort === 'new' ? a.days - b.days : matchOf(b, ctx.profile) - matchOf(a, ctx.profile),
  );
  const active = (filters.city ? 1 : 0) + (filters.mode !== 'all' ? 1 : 0) + (filters.min ? 1 : 0);
  const done = completeness(ctx.profile);
  return (
    <>
      <header className={x.bar}>
        <h1 className={x.brand}>وظيفة</h1>
        <div className={x.search}>
          <input
            type="search" aria-label="ابحث عن مسمى أو جهة أو مهارة" placeholder="مسمى أو جهة أو مهارة"
            value={filters.query} onChange={(e) => setFilters({ ...filters, query: e.target.value })}
          />
          <button type="button" className={x.filterBtn} onClick={openFilters} aria-label={active ? `التصفية، المفعّل منها ${active}` : 'التصفية'}>
            <Icon name="sliders" size={20} />
            {active > 0 && <b className={x.num}>{active}</b>}
          </button>
        </div>
      </header>
      {done < GATE && (
        <p className={x.nudge}>
          ملفك مكتمل <span className={x.num}>{done}</span> من 100.{' '}
          <Link to={ctx.href('profile')} go={() => ctx.go('profile')}>أكمله لتقدّم</Link>
        </p>
      )}
      <div className={x.tabs} role="group" aria-label="الترتيب">
        <button type="button" aria-pressed={sort === 'match'} onClick={() => setSort('match')}>الأنسب</button>
        <button type="button" aria-pressed={sort === 'new'} onClick={() => setSort('new')}>الأحدث</button>
      </div>
      <div className={x.summary}>
        <p aria-live="polite">{list.length ? arCount(list.length, 'وظيفة واحدة', 'وظيفتان', 'وظائف', 'وظيفة') : 'لا نتائج'}</p>
        <button type="button" className={x.addLink} onClick={onAlert}>احفظ البحث</button>
        <button type="button" className={x.addLink} onClick={onAdd}>أضف إعلاناً</button>
      </div>
      {list.length ? (
        <ul className={x.list}>{list.map((j) => <JobCard key={j.id} job={j} ctx={ctx} />)}</ul>
      ) : (
        <Empty
          title="لا توجد وظائف بهذه المعايير" hint="جرّب كلمة أخرى أو خفف التصفية."
          action={<button type="button" className={x.primary} onClick={() => setFilters(NO_FILTERS)}>مسح البحث والتصفية</button>}
        />
      )}
    </>
  );
}

function FilterForm({ filters, apply }: { filters: Filters; apply: (f: Filters) => void }) {
  const [draft, setDraft] = useState(filters);
  return (
    <form className={x.stack} onSubmit={(e) => { e.preventDefault(); apply(draft); }}>
      <label className={x.field}>
        <span>المدينة</span>
        <select className={x.input} value={draft.city} onChange={(e) => setDraft({ ...draft, city: e.target.value })}>
          <option value="">كل المدن</option>
          {CITIES.map((c) => <option key={c}>{c}</option>)}
        </select>
      </label>
      <label className={x.field}>
        <span>نمط العمل</span>
        <select className={x.input} value={draft.mode} onChange={(e) => setDraft({ ...draft, mode: e.target.value as Filters['mode'] })}>
          <option value="all">الكل</option>
          {(Object.keys(MODES) as Mode[]).map((m) => <option key={m} value={m}>{MODES[m]}</option>)}
        </select>
      </label>
      <label className={x.field}>
        <span>أقل مطابقة</span>
        <select className={x.input} value={draft.min} onChange={(e) => setDraft({ ...draft, min: Number(e.target.value) })}>
          {[0, 50, 70, 85].map((n) => <option key={n} value={n}>{n ? `${n} من 100` : 'أي نسبة'}</option>)}
        </select>
      </label>
      <button type="submit" className={x.primary}>عرض النتائج</button>
      <button type="button" className={x.btn} onClick={() => apply({ ...NO_FILTERS, query: filters.query })}>إزالة التصفية</button>
    </form>
  );
}

/* ───────── job page ───────── */
function JobPage({ job, ctx, onApply, onDrop }: { job: Job; ctx: Ctx; onApply: () => void; onDrop: () => void }) {
  const done = completeness(ctx.profile);
  const mine = ctx.apps.find((a) => a.job === job.id);
  const saved = ctx.saved.includes(job.id);
  const missing = checks(ctx.profile).filter((c) => !c.done);
  return (
    <>
      <header className={x.jobHead}>
        <Link to={ctx.href('feed')} go={() => ctx.go('feed')} className={x.back}>
          <Icon name="arrowR" /> الوظائف
        </Link>
        <h1>{job.title}</h1>
        <p>{job.company}</p>
      </header>
      <dl className={x.facts}>
        <div><dt>المكان</dt><dd>{place(job)}</dd></div>
        <div><dt>الراتب</dt><dd>{pay(job)}</dd></div>
        <div><dt>الخبرة</dt><dd>{job.years ? yearsText(job.years) : 'لا تشترط'}</dd></div>
        <div><dt>المرجع</dt><dd className={x.num}>{job.ref}</dd></div>
        <div><dt>{job.added ? 'أضفته' : 'نُشرت'}</dt><dd>{ago(job.days)}</dd></div>
      </dl>
      <section className={x.section}>
        <h2>مطابقة المتطلبات</h2>
        <div className={x.tableWrap}>
          <table className={x.factors}>
            <thead>
              <tr><th scope="col">البند</th><th scope="col">المطلوب</th><th scope="col">لديك</th><th scope="col">النقاط</th></tr>
            </thead>
            <tbody>
              {factors(job, ctx.profile).map((f) => (
                <tr key={f.id}>
                  <th scope="row">{f.label}</th>
                  <td>{f.need}</td>
                  <td>{f.mine}</td>
                  <td className={x.num}>{Math.round(f.weight * f.share)}/{f.weight}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr><th scope="row" colSpan={3}>المجموع</th><td className={x.num}>{matchOf(job, ctx.profile)}/100</td></tr>
            </tfoot>
          </table>
        </div>
        {job.skills.length > 0 && (
          <ul className={x.skillList} aria-label="المهارات المطلوبة">
            {job.skills.map((k) => (
              <li key={k}>
                <span>{k}</span>
                <span className={ctx.profile.skills.includes(k) ? x.has : x.lacks}>{ctx.profile.skills.includes(k) ? 'لديك' : 'غير مذكورة في ملفك'}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className={x.section}>
        <h2>عن الوظيفة</h2>
        <p className={x.advert}>{job.about}</p>
        {job.tasks.length > 0 && <ul className={x.tasks}>{job.tasks.map((t) => <li key={t}>{t}</li>)}</ul>}
        {job.added && <button type="button" className={x.textBtn} onClick={onDrop}>احذف الإعلان</button>}
      </section>
      <div className={x.applyBar}>
        {mine ? (
          <Link to={ctx.href('apps')} go={() => ctx.go('apps')} className={x.btn}>
            {mine.closed ? 'الطلب مغلق' : `قدّمت ${gDate(mine.date)}`}، المرجع {job.ref}
          </Link>
        ) : !canApply(ctx.profile) ? (
          <div className={x.gate}>
            <p>
              التقديم مقفل. اكتمل ملفك <span className={x.num}>{done}</span> من 100، والمطلوب <span className={x.num}>{GATE}</span> مع الجوال والسيرة الذاتية
              {missing.length > 0 && <small>ينقصك: {missing.map((m) => m.label).join('، ')}</small>}
            </p>
            <Link to={ctx.href('profile')} go={() => ctx.go('profile')} className={x.primary}>أكمل الملف</Link>
          </div>
        ) : (
          <button type="button" className={x.primary} onClick={onApply}>
            {job.added ? 'سجّل التقديم' : 'قدّم'}
          </button>
        )}
        <button
          type="button" className={x.iconBtn} aria-pressed={saved} onClick={() => ctx.toggleSave(job.id)}
          aria-label={saved ? 'إزالة من المحفوظات' : 'حفظ الوظيفة'}
        >
          <Icon name="heart" size={22} className={saved ? x.filled : undefined} />
        </button>
      </div>
    </>
  );
}

function ApplyForm({ job, profile, submit }: { job: Job; profile: Profile; submit: (note: string) => void }) {
  const [note, setNote] = useState('');
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const send = (e: FormEvent) => {
    e.preventDefault();
    if (note.length > 300) return setError('اختصر الرسالة إلى 300 حرف.');
    if (!agree) return setError('أكد صحة بيانات ملفك قبل الإرسال.');
    setError('');
    run(() => submit(note.trim()), 900);
  };
  return (
    <form className={x.stack} onSubmit={send} noValidate>
      <p className={x.sendCard}>
        <span>
          <strong>{profile.cv}</strong>
          <small>{profile.name}، <span className={x.num}>{profile.phone}</span></small>
          <small>المرجع <span className={x.num}>{job.ref}</span></small>
        </span>
      </p>
      <label className={x.field}>
        <span>{job.added ? 'ملاحظة (اختيارية)' : `رسالة إلى ${job.company} (اختيارية)`}</span>
        <textarea className={x.input} rows={4} value={note} onChange={(e) => setNote(e.target.value)} />
        <small className={x.num}>{note.length}/300</small>
      </label>
      <label className={x.check}>
        <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
        <span>بيانات ملفي صحيحة ومحدثة</span>
      </label>
      {error && <p className={x.error} role="alert">{error}</p>}
      <button type="submit" className={x.primary} disabled={pending}>{pending ? 'جارٍ الإرسال' : job.added ? 'احفظ في طلباتي' : 'قدّم'}</button>
    </form>
  );
}

/* ───────── applications ───────── */
/** the next working days: Friday and Saturday are skipped */
function slotsFor(): Slot[] {
  const days: string[] = [];
  for (let i = 2; days.length < 4; i++) {
    const date = addDays(todayIso(), i);
    if (new Date(date).getUTCDay() < 5) days.push(date);
  }
  return [
    { date: days[0], time: 10 * 60 },
    { date: days[1], time: 13 * 60 + 30 },
    { date: days[3], time: 16 * 60 },
  ];
}

type Confirm = { kind: 'withdraw' | 'cancel' | 'accept' | 'decline'; app: Application } | { kind: 'drop' };

/** sample applications only; pasted adverts are moved by hand */
const movable = (a: Application, jobs: Job[]) =>
  !a.closed && !jobs.find((j) => j.id === a.job)?.added && (a.stage === 'applied' || a.stage === 'viewed' || (a.stage === 'interview' && !!a.slot));

function Pipeline({ app }: { app: Application }) {
  const at = STAGES.findIndex((t) => t.id === app.stage);
  return (
    <ol className={x.pipe} aria-label={`مرحلة الطلب: ${STAGES[at].label}`}>
      {STAGES.map((t, i) => {
        const date = i > at ? undefined : (app.dates?.[t.id] ?? (t.id === 'applied' ? app.date : undefined));
        return (
          <li key={t.id} className={i <= at ? x.reached : undefined} aria-current={i === at ? 'step' : undefined}>
            <span>{t.label}</span>
            {date && <small>{gDate(date)}</small>}
          </li>
        );
      })}
    </ol>
  );
}

function Apps({ ctx, advance, pick, ask, setStage, reopen }: {
  setStage: (id: string, stage: Stage) => void;
  reopen: (id: string) => void;
  ctx: Ctx;
  advance: () => void;
  pick: (id: string, slot: Slot) => void;
  ask: (c: Confirm) => void;
}) {
  const [tab, setTab] = useState<Stage | 'all' | 'closed'>('all');
  const inTab = (a: Application, t: Stage | 'all' | 'closed') => t === 'all' || (t === 'closed' ? !!a.closed : !a.closed && a.stage === t);
  const shown = ctx.apps.filter((a) => inTab(a, tab));
  const jobOf = (id: string) => ctx.jobs.find((j) => j.id === id);
  const meetings = ctx.apps
    .filter((a): a is Application & { slot: Slot } => !!a.slot && !a.closed && a.stage === 'interview' && a.slot.date >= todayIso())
    .sort((a, b) => a.slot.date.localeCompare(b.slot.date) || a.slot.time - b.slot.time);
  const canAdvance = ctx.apps.some((a) => movable(a, ctx.jobs));
  return (
    <>
      <header className={x.top}>
        <h1>طلباتي</h1>
        {ctx.apps.length > 0 && (
          <button type="button" className={x.addLink} onClick={() => exportCsv(ctx.apps, ctx.jobs, ctx.profile)}>صدّر CSV</button>
        )}
      </header>
      <div className={x.tabs} role="group" aria-label="تصفية حسب المرحلة">
        {[{ id: 'all' as const, label: 'الكل' }, ...STAGES, { id: 'closed' as const, label: 'مغلق' }].map((t) => (
          <button key={t.id} type="button" aria-pressed={tab === t.id} onClick={() => setTab(t.id)}>
            {t.label} <span className={x.num}>{ctx.apps.filter((a) => inTab(a, t.id)).length}</span>
          </button>
        ))}
      </div>
      <div className={x.body}>
        {shown.length === 0 ? (
          <Empty
            title={ctx.apps.length ? 'لا طلبات في هذه المرحلة' : 'لا طلبات بعد'}
            action={
              ctx.apps.length ? (
                <button type="button" className={x.btn} onClick={() => setTab('all')}>عرض كل الطلبات</button>
              ) : (
                <Link to={ctx.href('feed')} go={() => ctx.go('feed')} className={x.primary}>تصفح الوظائف</Link>
              )
            }
          />
        ) : (
          <ul className={x.list}>
            {shown.map((a) => {
              const job = jobOf(a.job);
              if (!job) return null;
              return (
                <li key={a.id} className={x.appRow}>
                  <Link to={ctx.href('job', job.id)} go={() => ctx.go('job', job.id)} className={x.appLink}>
                    <span className={x.appText}>
                      <strong className={x.title}>{job.title}</strong>
                      <span>{job.company}</span>
                      <small><span className={x.num}>{job.ref}</span>، {statusLine(a)}</small>
                    </span>
                    <Stamp app={a} />
                  </Link>
                  {!a.closed && <Pipeline app={a} />}
                  {a.note && <p className={x.quote}>رسالتك: {a.note}</p>}
                  {job.added && !a.closed && (
                    <label className={x.field}>
                      <span>المرحلة</span>
                      <select className={x.input} value={a.stage} onChange={(e) => setStage(a.id, e.target.value as Stage)}>
                        {STAGES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                      </select>
                    </label>
                  )}
                  {!a.closed && !job.added && a.stage === 'interview' && !a.slot && (
                    <div className={x.slots}>
                      <strong>اختر موعد المقابلة</strong>
                      {slotsFor().map((slot) => (
                        <button key={slot.date} type="button" className={x.btn} onClick={() => pick(a.id, slot)}>
                          {dayName(slot.date)}، {timeLabel(slot.time)}
                        </button>
                      ))}
                    </div>
                  )}
                  {!a.closed && a.stage === 'interview' && a.slot && (
                    <div className={x.booked}>
                      <p>{dayName(a.slot.date)}، {timeLabel(a.slot.time)}</p>
                      <button type="button" className={x.btn} onClick={() => ask({ kind: 'cancel', app: a })}>تغيير الموعد</button>
                    </div>
                  )}
                  {!a.closed && a.offer && a.stage === 'offer' && (
                    <div className={x.offer}>
                      <p>
                        <strong>{a.accepted ? 'سُجّل قبولك' : 'عرض وظيفي'}</strong>
                        <span>{sar(a.offer.amount)} شهرياً{job.max ? '' : '، لم يُذكر في الإعلان'}</span>
                        <span>المباشرة {gDate(a.offer.start)}</span>
                        {!a.accepted && <span>آخر موعد للرد {dayName(a.offer.replyBy)}</span>}
                      </p>
                      {!a.accepted && (
                        <div className={x.row}>
                          <button type="button" className={x.primary} onClick={() => ask({ kind: 'accept', app: a })}>اقبل العرض</button>
                          <button type="button" className={x.btn} onClick={() => ask({ kind: 'decline', app: a })}>اعتذر</button>
                        </div>
                      )}
                    </div>
                  )}
                  {a.closed ? (
                    <button type="button" className={x.btn} onClick={() => reopen(a.id)}>تراجع عن الإغلاق</button>
                  ) : (
                    (a.stage !== 'offer' || job.added) && (
                      <button type="button" className={x.textBtn} onClick={() => ask({ kind: 'withdraw', app: a })}>اسحب الطلب</button>
                    )
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {meetings.length > 0 && (
          <section className={x.agenda}>
            <h2>مقابلاتك القادمة</h2>
            <ul>
              {meetings.map((a) => (
                <li key={a.id}>
                  <strong>{dayName(a.slot.date)}، {timeLabel(a.slot.time)}</strong>
                  <span>{jobOf(a.job)?.title}، مكالمة مرئية</span>
                  <small>{a.slot.date === todayIso() ? 'اليوم' : arCount(daysBetween(todayIso(), a.slot.date), 'بعد يوم', 'بعد يومين', 'أيام متبقية', 'يوماً متبقياً')}</small>
                </li>
              ))}
            </ul>
          </section>
        )}
        {canAdvance && (
          <button type="button" className={x.sim} onClick={advance}>تحديث الحالة</button>
        )}
      </div>
    </>
  );
}

/* ───────── saved jobs and searches ───────── */
function Saved({ ctx, searches, removeSearch, openSearch }: {
  ctx: Ctx;
  searches: SavedSearch[];
  removeSearch: (id: string) => void;
  openSearch: (a: SavedSearch) => void;
}) {
  const [view, setView] = useState<'jobs' | 'searches'>('jobs');
  const jobs = ctx.jobs.filter((j) => ctx.saved.includes(j.id));
  return (
    <>
      <header className={x.top}>
        <h1>المحفوظات</h1>
      </header>
      <div className={x.tabs} role="group" aria-label="العرض">
        <button type="button" aria-pressed={view === 'jobs'} onClick={() => setView('jobs')}>الوظائف</button>
        <button type="button" aria-pressed={view === 'searches'} onClick={() => setView('searches')}>عمليات البحث</button>
      </div>
      <div>
        {view === 'jobs' ? (
          jobs.length ? (
            <ul className={x.list}>{jobs.map((j) => <JobCard key={j.id} job={j} ctx={ctx} />)}</ul>
          ) : (
            <Empty title="لا وظائف محفوظة" hint="اضغط رمز القلب على أي وظيفة لتحتفظ بها."
              action={<Link to={ctx.href('feed')} go={() => ctx.go('feed')} className={x.primary}>تصفح الوظائف</Link>}
            />
          )
        ) : searches.length ? (
          <ul className={x.list}>
            {searches.map((a) => {
              const found = ctx.jobs.filter((j) => passes(j, a, ctx.profile));
              const fresh = found.filter((j) => !a.seen.includes(j.id)).length;
              return (
                <li key={a.id} className={x.alert}>
                  <div className={x.grow}>
                    <strong>{a.name}</strong>
                    <small>النتائج: <span className={x.num}>{found.length}</span>، جديد منذ آخر فتح: <span className={x.num}>{fresh}</span></small>
                  </div>
                  <div className={x.alertActions}>
                    <button type="button" className={x.btn} onClick={() => openSearch(a)}>اعرض النتائج</button>
                    <button type="button" className={x.iconBtn} onClick={() => removeSearch(a.id)} aria-label={`احذف البحث ${a.name}`}>
                      <Icon name="trash" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <Empty title="لا عمليات بحث محفوظة" hint="ابحث في صفحة الوظائف ثم اضغط: احفظ البحث."
            action={<Link to={ctx.href('feed')} go={() => ctx.go('feed')} className={x.primary}>ابدأ البحث</Link>}
          />
        )}
      </div>
    </>
  );
}

/* ───────── pasted advert ───────── */
/** reads the known skills and the required years out of a pasted advert */
function detect(text: string) {
  const plain = norm(latin(text));
  const found = /(\d{1,2})\s*\+?\s*(سنوات|سنه|سنين|اعوام|عام|years?)/.exec(plain);
  return {
    skills: SKILLS.filter((k) => plain.includes(norm(k))),
    years: found ? Number(found[1]) : /(سنتين|سنتان|عامين|عامان)/.test(plain) ? 2 : 0,
  };
}

function AddJobForm({ add }: { add: (job: Job) => void }) {
  const [text, setText] = useState('');
  const [title, setTitle] = useState('');
  const [company, setCompany] = useState('');
  const [city, setCity] = useState('');
  const [mode, setMode] = useState<Mode>('onsite');
  const [salary, setSalary] = useState('');
  const [skills, setSkills] = useState<string[]>([]);
  const [years, setYears] = useState('');
  const [error, setError] = useState('');
  const read = (value: string) => {
    setText(value);
    const d = detect(value);
    setSkills(d.skills);
    setYears(d.years ? String(d.years) : '');
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim() || !title.trim() || !company.trim()) return setError('الصق نص الإعلان واكتب المسمى وجهة العمل.');
    const amount = toNumber(salary) ?? 0;
    add({
      id: `u-${uid()}`, ref: `MY-${uid().slice(0, 4).toUpperCase()}`, title: title.trim(), company: company.trim(), city, mode,
      min: amount, max: amount, years: Math.min(40, toNumber(years) ?? 0), skills, days: 0, about: text.trim(), tasks: [], added: todayIso(),
    });
  };
  return (
    <form className={x.stack} onSubmit={submit} noValidate>
      <label className={x.field}>
        <span>نص الإعلان</span>
        <textarea className={x.input} rows={5} value={text} onChange={(e) => read(e.target.value)} />
      </label>
      <label className={x.field}>
        <span>المسمى</span>
        <input className={x.input} value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <label className={x.field}>
        <span>جهة العمل</span>
        <input className={x.input} value={company} onChange={(e) => setCompany(e.target.value)} />
      </label>
      <div className={x.pair}>
        <label className={x.field}>
          <span>المدينة</span>
          <select className={x.input} value={city} onChange={(e) => setCity(e.target.value)}>
            <option value="">غير محددة</option>
            {CITIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label className={x.field}>
          <span>نمط العمل</span>
          <select className={x.input} value={mode} onChange={(e) => setMode(e.target.value as Mode)}>
            {(Object.keys(MODES) as Mode[]).map((m) => <option key={m} value={m}>{MODES[m]}</option>)}
          </select>
        </label>
        <label className={x.field}>
          <span>الراتب (اختياري)</span>
          <input className={x.input} inputMode="numeric" maxLength={6} value={salary} onChange={(e) => setSalary(e.target.value)} />
        </label>
        <label className={x.field}>
          <span>سنوات الخبرة</span>
          <input className={x.input} inputMode="numeric" maxLength={2} value={years} onChange={(e) => setYears(e.target.value)} />
        </label>
      </div>
      <fieldset className={x.fieldset}>
        <legend>المهارات المطلوبة، مأخوذة من النص ويمكن تعديلها</legend>
        <div className={x.checks}>
          {SKILLS.map((k) => (
            <label key={k} className={x.check}>
              <input type="checkbox" checked={skills.includes(k)} onChange={(e) => setSkills(e.target.checked ? [...skills, k] : skills.filter((v) => v !== k))} />
              <span>{k}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {error && <p className={x.error} role="alert">{error}</p>}
      <button type="submit" className={x.primary}>أضف الإعلان</button>
    </form>
  );
}

/* ───────── profile ───────── */
// Accepts Arabic-Indic keyboard input but always stores and shows Latin digits.
const latin = (v: string) => v.replace(/[٠-٩۰-۹]/g, (d) => String(d.charCodeAt(0) & 0xf));
const digits = (v: string) => latin(v).replace(/\D/g, '');
const toNumber = (v: string) => (digits(v) ? Number(digits(v)) : null);

function ProfileForm({ profile, draft, setDraft, save }: {
  profile: Profile;
  draft: Profile;
  setDraft: (p: Profile) => void;
  save: (p: Profile) => void;
}) {
  const dirty = JSON.stringify(draft) !== JSON.stringify(profile);
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const done = completeness(draft);
  const errors = {
    name: draft.name.trim().length > 2 ? '' : 'اكتب اسمك الكامل.',
    phone: !draft.phone || /^05\d{8}$/.test(draft.phone) ? '' : 'رقم الجوال 10 أرقام ويبدأ بـ 05.',
    salary: (draft.salary ?? 0) <= 100000 ? '' : 'أدخل راتباً لا يتجاوز 100,000.',
    years: (draft.years ?? 0) <= 40 ? '' : 'سنوات الخبرة بين 0 و40.',
  };
  const set = (patch: Partial<Profile>) => setDraft({ ...draft, ...patch });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (Object.values(errors).some(Boolean)) return;
    run(() => save(draft));
  };
  const err = (key: keyof typeof errors) => tried && errors[key] && <small className={x.error} role="alert">{errors[key]}</small>;
  return (
    <>
      <header className={x.top}>
        <h1>ملفي المهني</h1>
        <p className={x.meter} role="status">
          اكتمل <b className={x.num}>{done}</b> من 100، التقديم السريع يبدأ من <span className={x.num}>{GATE}</span>
          {canApply(draft) && (dirty ? '. يتاح بعد الحفظ' : '. التقديم متاح')}
        </p>
      </header>
      <form className={x.body} onSubmit={submit} noValidate>
        {checks(draft).some((c) => !c.done) && (
          <div className={x.todo}>
            <p>حقول ناقصة</p>
            <ul>{checks(draft).filter((c) => !c.done).map((c) => <li key={c.id}>{c.label}</li>)}</ul>
          </div>
        )}
        <section className={x.section}>
          <h2>البيانات الأساسية</h2>
          <label className={x.field}>
            <span>الاسم</span>
            <input className={x.input} value={draft.name} onChange={(e) => set({ name: e.target.value })} />
            {err('name')}
          </label>
          <label className={x.field}>
            <span>المسمى المهني</span>
            <input className={x.input} value={draft.headline} onChange={(e) => set({ headline: e.target.value })} />
          </label>
          <label className={x.field}>
            <span>الجوال</span>
            <input
              className={x.input} dir="ltr" inputMode="numeric" placeholder="05XXXXXXXX" maxLength={10}
              value={draft.phone} onChange={(e) => set({ phone: digits(e.target.value) })}
            />
            {err('phone')}
          </label>
          <label className={x.field}>
            <span>المدينة</span>
            <select className={x.input} value={draft.city} onChange={(e) => set({ city: e.target.value })}>
              <option value="">اختر المدينة</option>
              {CITIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <div className={x.pair}>
            <label className={x.field}>
              <span>سنوات الخبرة</span>
              <input className={x.input} type="text" inputMode="numeric" maxLength={2} value={draft.years ?? ''} onChange={(e) => set({ years: toNumber(e.target.value) })} />
              {err('years')}
            </label>
            <label className={x.field}>
              <span>الراتب المتوقع (ر.س)</span>
              <input className={x.input} type="text" inputMode="numeric" maxLength={6} value={draft.salary ?? ''} onChange={(e) => set({ salary: toNumber(e.target.value) })} />
              {err('salary')}
            </label>
          </div>
          <label className={x.field}>
            <span>نبذة عنك</span>
            <textarea className={x.input} rows={4} value={draft.summary} onChange={(e) => set({ summary: e.target.value })} placeholder="ما الذي تجيده، وما الذي تبحث عنه؟" />
            <small><span className={x.num}>{draft.summary.trim().length}</span> حرفاً</small>
          </label>
        </section>
        <section className={x.section}>
          <h2>المهارات</h2>
          <div className={x.checks}>
            {SKILLS.map((k) => (
              <label key={k} className={x.check}>
                <input type="checkbox" checked={draft.skills.includes(k)} onChange={(e) => set({ skills: e.target.checked ? [...draft.skills, k] : draft.skills.filter((v) => v !== k) })} />
                <span>{k}</span>
              </label>
            ))}
          </div>
        </section>
        <section className={x.section}>
          <h2>السيرة الذاتية</h2>
          {draft.cv ? (
            <div className={x.spread}>
              <span className={x.file}>{draft.cv}</span>
              <button type="button" className={x.btn} onClick={() => set({ cv: '' })}>إزالة</button>
            </div>
          ) : (
            <label className={x.drop}>
              أرفق السيرة الذاتية
              <small>يُحفظ اسم الملف فقط ولا يُرفع</small>
              <input
                type="file" accept=".pdf,.doc,.docx" className={x.srOnly}
                onChange={(e) => { const file = e.target.files?.[0]; if (file) set({ cv: file.name }); }}
              />
            </label>
          )}
        </section>
        {dirty && <small role="status">تغييرات غير محفوظة</small>}
        <button type="submit" className={x.primary} disabled={pending}>{pending ? 'جارٍ الحفظ' : 'احفظ'}</button>
      </form>
    </>
  );
}

/* ───────── app ───────── */
export default function Wazifa() {
  const { page, param, go, href } = useRoute('wazifa', PAGES, PAGES[0]);
  const [profile, setProfile] = usePersisted<Profile>('wazifa:profile-v2', SEED_PROFILE);
  const [apps, setApps] = usePersisted<Application[]>('wazifa:apps-v2', seedApps);
  const [saved, setSaved] = usePersisted<string[]>('wazifa:saved', SEED_SAVED);
  const [searches, setSearches] = usePersisted<SavedSearch[]>('wazifa:searches', SEED_SEARCHES);
  const [myJobs, setMyJobs] = usePersisted<Job[]>('wazifa:myjobs', []);
  const [draft, setDraft] = useState<Profile | null>(null);
  const [filters, setFilters] = useState(NO_FILTERS);
  const [sheet, setSheet] = useState<'filters' | 'apply' | 'add' | null>(null);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [removed, setRemoved] = useState<SavedSearch | null>(null);
  const [toast, say] = useToast();

  useEffect(() => {
    if (!removed) return;
    const t = setTimeout(() => setRemoved(null), 6000);
    return () => clearTimeout(t);
  }, [removed]);

  const jobs = [...myJobs.map((j) => ({ ...j, days: daysBetween(j.added ?? todayIso(), todayIso()) })), ...JOBS];
  const job = page === 'job' ? jobs.find((j) => j.id === param) : undefined;
  const titles: Record<Page, string> = { feed: 'الوظائف', job: job?.title ?? 'وظيفة غير موجودة', apps: 'طلباتي', saved: 'المحفوظات', profile: 'ملفي' };
  useTitle(`${titles[page]} | وظيفة`);

  const toggleSave = (id: string) => {
    const had = saved.includes(id);
    setSaved(had ? saved.filter((v) => v !== id) : [...saved, id]);
    say(had ? 'أزيلت من المحفوظات' : 'حُفظت الوظيفة');
  };
  const ctx: Ctx = { jobs, profile, apps, saved, toggleSave, href, go };
  const patchApp = (id: string, patch: Partial<Application>) => setApps((list) => list.map((a) => (a.id === id ? { ...a, ...patch } : a)));
  const offerFor = (to: Job | undefined) => ({ amount: to?.offer ?? to?.max ?? 0, replyBy: addDays(todayIso(), 7), start: addDays(todayIso(), 45) });

  const advance = () => {
    const target = [...apps].reverse().find((a) => movable(a, jobs));
    if (!target) return;
    const next: Stage = target.stage === 'applied' ? 'viewed' : target.stage === 'viewed' ? 'interview' : 'offer';
    const to = jobs.find((j) => j.id === target.job);
    patchApp(target.id, { stage: next, on: todayIso(), dates: { ...target.dates, [next]: todayIso() }, offer: next === 'offer' ? offerFor(to) : undefined });
    const label = next === 'viewed' ? 'شوهد طلبك' : next === 'interview' ? 'دعوة إلى مقابلة' : 'وصل عرض وظيفي';
    say(`${label}: ${to?.title}`);
  };

  /** pasted adverts: the applicant records the stage; an offer needs a stated salary */
  const setStage = (id: string, stage: Stage) => {
    const app = apps.find((a) => a.id === id);
    const to = jobs.find((j) => j.id === app?.job);
    patchApp(id, { stage, on: todayIso(), dates: { ...app?.dates, [stage]: todayIso() }, slot: undefined, accepted: false, offer: stage === 'offer' && to?.max ? offerFor(to) : undefined });
  };

  const saveSearch = () => {
    const name = [filters.query.trim(), filters.city, filters.mode !== 'all' ? MODES[filters.mode] : '', filters.min ? `مطابقة ${filters.min} فأعلى` : '']
      .filter(Boolean)
      .join('، ') || 'كل الوظائف';
    if (searches.some((a) => a.name === name)) return say('هذا البحث محفوظ من قبل', 'err');
    setSearches([...searches, { ...filters, id: uid(), name, seen: jobs.filter((j) => passes(j, filters, profile)).map((j) => j.id) }]);
    say(`حُفظ البحث: ${name}`);
  };

  /* drop the starting records and keep the visitor's own, including adverts they pasted */
  useStartBlank(() => {
    const starting = new Set(seedApps().map((a) => a.id));
    setProfile((p) => (JSON.stringify(p) === JSON.stringify(SEED_PROFILE) ? BLANK_PROFILE : p));
    setApps((list) => list.filter((a) => !starting.has(a.id)));
    setSaved((list) => list.filter((id) => !SEED_SAVED.includes(id)));
    setSearches((list) => list.filter((s) => !SEED_SEARCHES.some((seed) => seed.id === s.id)));
    setRemoved(null);
    setDraft(null);
    setSheet(null);
    setConfirm(null);
  });

  const runConfirm = () => {
    if (!confirm) return;
    setConfirm(null);
    if (confirm.kind === 'drop') {
      if (!job) return;
      setMyJobs(myJobs.filter((j) => j.id !== job.id));
      setApps(apps.filter((a) => a.job !== job.id));
      setSaved(saved.filter((v) => v !== job.id));
      go('feed');
      return say('حُذف الإعلان');
    }
    const { kind, app } = confirm;
    if (kind === 'cancel') patchApp(app.id, { slot: undefined });
    else if (kind === 'accept') patchApp(app.id, { accepted: true, on: todayIso() });
    else patchApp(app.id, { closed: { why: kind === 'withdraw' ? 'withdrawn' : 'declined', on: todayIso() }, slot: undefined });
    say({ cancel: 'أُلغي الموعد، اختر غيره', accept: 'سُجّل قبولك', decline: 'سُجّل اعتذارك', withdraw: 'سُحب الطلب' }[kind]);
  };
  const copy = {
    withdraw: ['سحب الطلب', 'ينتقل الطلب إلى المغلقة، ويمكنك التراجع.', 'اسحب'],
    cancel: ['تغيير الموعد', 'سيُلغى الموعد الحالي لتختار موعداً آخر.', 'ألغِ الموعد'],
    accept: ['قبول العرض', 'يُسجّل قبولك على هذا الطلب.', 'اقبل'],
    decline: ['الاعتذار عن العرض', 'ينتقل الطلب إلى المغلقة، ويمكنك التراجع.', 'اعتذر'],
    drop: ['حذف الإعلان', 'يُحذف الإعلان وطلبه من هذا المتصفح.', 'احذف'],
  };

  const tabPage: Page = page === 'job' ? 'feed' : page;
  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      tabs={
        <nav className={x.nav} aria-label="أقسام التطبيق">
          {([
            { id: 'feed', label: 'الوظائف', icon: 'search', count: 0 },
            { id: 'apps', label: 'طلباتي', icon: 'briefcase', count: apps.filter((a) => !a.closed && ((a.stage === 'interview' && !a.slot && !jobs.find((j) => j.id === a.job)?.added) || (a.stage === 'offer' && !a.accepted && !!a.offer))).length },
            { id: 'saved', label: 'المحفوظات', icon: 'heart', count: 0 },
            { id: 'profile', label: 'ملفي', icon: 'user', count: 0 },
          ] as const).map((t) => (
            <Link key={t.id} to={href(t.id)} go={() => go(t.id)} current={tabPage === t.id}>
              <Icon name={t.icon} size={20} />
              <span>{t.label}{t.count > 0 && <b className={x.count}>{t.count}</b>}</span>
            </Link>
          ))}
        </nav>
      }
      overlay={
        <>
          {sheet === 'filters' && (
            <Sheet title="تصفية الوظائف" onClose={() => setSheet(null)}>
              <FilterForm filters={filters} apply={(f) => { setFilters(f); setSheet(null); }} />
            </Sheet>
          )}
          {sheet === 'add' && (
            <Sheet title="أضف إعلاناً" onClose={() => setSheet(null)}>
              <AddJobForm add={(j) => { setMyJobs([j, ...myJobs]); setSheet(null); say('أُضيف الإعلان'); go('job', j.id); }} />
            </Sheet>
          )}
          {sheet === 'apply' && job && (
            <Sheet title={`التقديم على ${job.title}`} onClose={() => setSheet(null)}>
              <ApplyForm
                job={job}
                profile={profile}
                submit={(note) => {
                  setApps([...apps, { id: uid(), job: job.id, stage: 'applied', date: todayIso(), on: todayIso(), note, dates: { applied: todayIso() } }]);
                  setSheet(null);
                  say(job.added ? 'سُجّل الطلب' : `أُرسل طلبك، المرجع ${job.ref}`);
                  go('apps');
                }}
              />
            </Sheet>
          )}
          {confirm && (
            <Dialog title={copy[confirm.kind][0]} onClose={() => setConfirm(null)}>
              <p>{copy[confirm.kind][1]}</p>
              <div className={x.row}>
                <button type="button" className={confirm.kind === 'accept' ? x.primary : x.danger} onClick={runConfirm}>{copy[confirm.kind][2]}</button>
                <button type="button" className={x.btn} onClick={() => setConfirm(null)}>تراجع</button>
              </div>
            </Dialog>
          )}
          {removed && (
            <div className={x.undo} role="status">
              <span>حُذف البحث {removed.name}</span>
              <button type="button" onClick={() => { setSearches([...searches, removed]); setRemoved(null); }}>تراجع</button>
              <button type="button" onClick={() => setRemoved(null)} aria-label="إخفاء"><Icon name="x" /></button>
            </div>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      {page === 'feed' && <Feed ctx={ctx} filters={filters} setFilters={setFilters} openFilters={() => setSheet('filters')} onAlert={saveSearch} onAdd={() => setSheet('add')} />}
      {page === 'job' &&
        (job ? (
          <JobPage job={job} ctx={ctx} onApply={() => setSheet('apply')} onDrop={() => setConfirm({ kind: 'drop' })} />
        ) : (
          <div className={x.body}>
            <h1>الوظيفة غير موجودة</h1>
            <Empty title="ربما أُغلق الإعلان" action={<Link to={href('feed')} go={() => go('feed')} className={x.primary}>العودة إلى الوظائف</Link>} />
          </div>
        ))}
      {page === 'apps' && <Apps ctx={ctx} advance={advance} pick={(id, slot) => { patchApp(id, { slot }); say('تأكد موعد المقابلة'); }} ask={setConfirm} setStage={setStage} reopen={(id) => patchApp(id, { closed: undefined })} />}
      {page === 'saved' && (
        <Saved
          ctx={ctx}
          searches={searches}
          removeSearch={(id) => {
            setRemoved(searches.find((a) => a.id === id) ?? null);
            setSearches(searches.filter((a) => a.id !== id));
          }}
          openSearch={(a) => {
            const seen = jobs.filter((j) => passes(j, a, profile)).map((j) => j.id);
            setSearches(searches.map((v) => (v.id === a.id ? { ...v, seen } : v)));
            setFilters({ query: a.query, city: a.city, mode: a.mode, min: a.min });
            go('feed');
          }}
        />
      )}
      {page === 'profile' && (
        <ProfileForm
          profile={profile}
          draft={draft ?? profile}
          setDraft={setDraft}
          save={(p) => {
            setProfile(p);
            setDraft(null);
            say(canApply(p) ? 'حُفظ الملف، التقديم متاح' : 'حُفظ الملف');
          }}
        />
      )}
    </PhoneStage>
  );
}
