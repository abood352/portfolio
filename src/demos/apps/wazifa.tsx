import '@fontsource/readex-pro/400.css';
import '@fontsource/readex-pro/500.css';
import '@fontsource/readex-pro/600.css';
import '@fontsource/reem-kufi/700.css';
import { useState, type FormEvent } from 'react';
import x from './wazifa.module.css';
import { Empty, PhoneStage, Sheet, TabBar, arCount, gDate, sar, timeLabel, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, daysBetween, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';

const PAGES = ['feed', 'job', 'apps', 'saved', 'profile'] as const;
type Page = (typeof PAGES)[number];

/* quick apply opens at this completeness */
const GATE = 80;

/* ───────── data ───────── */
type Mode = 'onsite' | 'hybrid' | 'remote';
const MODES: Record<Mode, string> = { onsite: 'حضوري', hybrid: 'هجين', remote: 'عن بعد' };
const CITIES = ['الرياض', 'جدة', 'الدمام', 'المدينة المنورة', 'أبها'];
const SKILLS = [
  'تصميم الواجهات', 'بحث المستخدم', 'النماذج الأولية', 'React', 'TypeScript', 'CSS', 'إتاحة الوصول',
  'تحليل البيانات', 'إدارة المشاريع', 'كتابة المحتوى', 'خدمة العملاء', 'التسويق الرقمي',
];

interface Job {
  id: string;
  title: string;
  company: string;
  city: string;
  mode: Mode;
  min: number;
  max: number;
  years: number;
  skills: string[];
  days: number;
  about: string;
  tasks: string[];
}

const JOBS: Job[] = [
  {
    id: 'j-101', title: 'مصمم واجهات أول', company: 'شركة سدرة الرقمية', city: 'الرياض', mode: 'hybrid', min: 16000, max: 21000, years: 4, days: 1,
    skills: ['تصميم الواجهات', 'النماذج الأولية', 'بحث المستخدم', 'إتاحة الوصول'],
    about: 'فريق منتج صغير يبني تطبيق حجوزات للعيادات ويحتاج من يقود تجربة المستخدم من الفكرة حتى الإطلاق.',
    tasks: ['رسم رحلات المستخدم مع مدير المنتج', 'بناء نماذج أولية واختبارها أسبوعياً', 'صيانة نظام التصميم العربي'],
  },
  {
    id: 'j-102', title: 'مطور واجهات أمامية', company: 'مختبر نخلة', city: 'جدة', mode: 'remote', min: 14000, max: 18000, years: 3, days: 2,
    skills: ['React', 'TypeScript', 'CSS', 'إتاحة الوصول'],
    about: 'نطور لوحات تشغيل لمتاجر التجزئة، والعمل كله عن بعد مع لقاء ربع سنوي في جدة.',
    tasks: ['تحويل التصاميم إلى مكونات قابلة لإعادة الاستخدام', 'تحسين سرعة التحميل', 'مراجعة شيفرة الزملاء'],
  },
  {
    id: 'j-103', title: 'باحث تجربة مستخدم', company: 'أفق للاستشارات', city: 'الرياض', mode: 'onsite', min: 13000, max: 16000, years: 3, days: 3,
    skills: ['بحث المستخدم', 'تحليل البيانات', 'كتابة المحتوى'],
    about: 'وحدة أبحاث تخدم عملاء في قطاع التعليم والنقل، وتقدم نتائجها في تقارير قصيرة قابلة للتنفيذ.',
    tasks: ['تخطيط مقابلات المستخدمين وإجرائها', 'تحليل النتائج وتلخيصها', 'متابعة تنفيذ التوصيات'],
  },
  {
    id: 'j-104', title: 'مدير منتج رقمي', company: 'منصة دروب', city: 'الدمام', mode: 'hybrid', min: 20000, max: 26000, years: 7, days: 4,
    skills: ['إدارة المشاريع', 'تحليل البيانات', 'بحث المستخدم'],
    about: 'تبحث المنصة عن مسؤول عن خارطة طريق خدمة تتبع الشحنات ومؤشرات نجاحها.',
    tasks: ['ترتيب أولويات الفريق', 'قياس أثر كل إصدار', 'التنسيق مع العمليات الميدانية'],
  },
  {
    id: 'j-105', title: 'أخصائي تسويق رقمي', company: 'متاجر ريف', city: 'المدينة المنورة', mode: 'onsite', min: 9000, max: 12000, years: 2, days: 5,
    skills: ['التسويق الرقمي', 'كتابة المحتوى', 'تحليل البيانات'],
    about: 'سلسلة محلية للمنتجات الغذائية توسع قنوات البيع الإلكتروني.',
    tasks: ['إدارة الحملات الموسمية', 'كتابة محتوى المنتجات', 'متابعة تكلفة الطلب الواحد'],
  },
  {
    id: 'j-106', title: 'مشرف نجاح العملاء', company: 'خدمات وصل', city: 'أبها', mode: 'remote', min: 10000, max: 13000, years: 4, days: 6,
    skills: ['خدمة العملاء', 'إدارة المشاريع', 'تحليل البيانات'],
    about: 'فريق دعم موزع يخدم مكاتب تأجير المعدات في المنطقة الجنوبية.',
    tasks: ['تدريب فريق الدعم', 'مراجعة المحادثات أسبوعياً', 'تقليل زمن الرد'],
  },
  {
    id: 'j-107', title: 'مصمم منتجات', company: 'استوديو غيمة', city: 'الرياض', mode: 'remote', min: 12000, max: 17000, years: 3, days: 8,
    skills: ['تصميم الواجهات', 'النماذج الأولية', 'CSS'],
    about: 'استوديو يصمم تطبيقات للجمعيات الأهلية بميزانيات محدودة ووقت قصير.',
    tasks: ['تصميم شاشات الجوال', 'تسليم ملفات واضحة للمطورين', 'حضور جلسات العملاء'],
  },
];

/* ───────── user data ───────── */
interface Profile {
  name: string;
  headline: string;
  phone: string;
  city: string;
  years: number;
  salary: number;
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
  note: string;
  slot?: Slot;
  accepted?: boolean;
}
interface Alert {
  id: string;
  name: string;
  query: string;
  city: string;
  mode: Mode | 'all';
  min: number;
  on: boolean;
}

const seedApps = (): Application[] => [
  { id: 'a-1', job: 'j-103', stage: 'interview', date: addDays(todayIso(), -9), note: '' },
  { id: 'a-2', job: 'j-105', stage: 'viewed', date: addDays(todayIso(), -4), note: '' },
];
const SEED_SAVED = ['j-102'];
const SEED_ALERTS: Alert[] = [{ id: 'al-1', name: 'تصميم في الرياض', query: 'مصمم', city: 'الرياض', mode: 'all', min: 0, on: true }];

/* ───────── derived ───────── */
const jobById = (id: string) => JOBS.find((j) => j.id === id);

function checks(p: Profile) {
  return [
    { id: 'name', label: 'الاسم', weight: 10, done: p.name.trim().length > 2 },
    { id: 'headline', label: 'المسمى المهني', weight: 10, done: p.headline.trim().length > 2 },
    { id: 'phone', label: 'رقم الجوال', weight: 10, done: /^05\d{8}$/.test(p.phone) },
    { id: 'city', label: 'المدينة', weight: 10, done: !!p.city },
    { id: 'years', label: 'سنوات الخبرة', weight: 10, done: p.years >= 0 },
    { id: 'salary', label: 'الراتب المتوقع', weight: 10, done: p.salary > 0 },
    { id: 'summary', label: 'نبذة من 40 حرفاً على الأقل', weight: 15, done: p.summary.trim().length >= 40 },
    { id: 'skills', label: '4 مهارات على الأقل', weight: 15, done: p.skills.length >= 4 },
    { id: 'cv', label: 'ملف السيرة الذاتية', weight: 10, done: !!p.cv },
  ];
}
const completeness = (p: Profile) => checks(p).reduce((a, c) => a + (c.done ? c.weight : 0), 0);

/** four factors, each with a weight out of 100 and the share of it that matched */
function factors(job: Job, p: Profile) {
  const have = job.skills.filter((k) => p.skills.includes(k)).length;
  return [
    { id: 'skills', label: 'المهارات', weight: 55, share: have / job.skills.length, note: `${have} من ${job.skills.length} مهارات مطلوبة` },
    {
      id: 'years', label: 'الخبرة', weight: 20, share: job.years ? Math.min(1, p.years / job.years) : 1,
      note: p.years >= job.years ? 'خبرتك كافية' : `المطلوب ${job.years} سنوات ولديك ${p.years}`,
    },
    {
      id: 'city', label: 'الموقع', weight: 15, share: job.mode === 'remote' || job.city === p.city ? 1 : 0,
      note: job.mode === 'remote' ? 'العمل عن بعد' : job.city === p.city ? 'في مدينتك' : `خارج مدينتك: ${job.city}`,
    },
    {
      id: 'salary', label: 'الراتب', weight: 10, share: p.salary <= job.max ? 1 : job.max / p.salary,
      note: p.salary <= job.max ? 'يغطي توقعك' : 'أقل من توقعك',
    },
  ];
}
const matchOf = (job: Job, p: Profile) => Math.round(factors(job, p).reduce((a, f) => a + f.weight * f.share, 0));

interface Filters {
  query: string;
  city: string;
  mode: Mode | 'all';
  min: number;
}
const NO_FILTERS: Filters = { query: '', city: '', mode: 'all', min: 0 };
const passes = (job: Job, f: Filters, p: Profile) =>
  (!f.query.trim() || `${job.title} ${job.company} ${job.skills.join(' ')}`.includes(f.query.trim())) &&
  (!f.city || job.city === f.city) &&
  (f.mode === 'all' || job.mode === f.mode) &&
  matchOf(job, p) >= f.min;

const ago = (days: number) => (days === 0 ? 'اليوم' : `منذ ${arCount(days, 'يوم', 'يومين', 'أيام', 'يوماً')}`);
const pay = (job: Job) => `${job.min.toLocaleString('en-US')} إلى ${sar(job.max)}`;
const dayName = (iso: string) => gDate(iso, { weekday: 'long', day: 'numeric', month: 'long' });

/* ───────── signature: segmented match ring ───────── */
const R = 26;
const C = 2 * Math.PI * R;

/** one arc per factor, sized by its weight and filled by the matched share */
function Ring({ job, profile, size = 66 }: { job: Job; profile: Profile; size?: number }) {
  const parts = factors(job, profile);
  const total = matchOf(job, profile);
  let offset = 0;
  return (
    <span className={x.ring} style={{ width: size, height: size }} role="img" aria-label={`نسبة التوافق ${total}%`}>
      <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true">
        {parts.map((f) => {
          const len = (f.weight / 100) * C - 3;
          const start = offset;
          offset += (f.weight / 100) * C;
          return (
            <g key={f.id}>
              <circle className={x.track} cx="32" cy="32" r={R} strokeDasharray={`${len} ${C}`} strokeDashoffset={-start} />
              {f.share > 0 && (
                <circle
                  className={f.share === 1 ? x.full : x.part}
                  cx="32" cy="32" r={R} strokeDasharray={`${len * f.share} ${C}`} strokeDashoffset={-start}
                />
              )}
            </g>
          );
        })}
      </svg>
      <b className={s.num}>{total}%</b>
    </span>
  );
}

interface Ctx {
  profile: Profile;
  apps: Application[];
  saved: string[];
  toggleSave: (id: string) => void;
  href: (p: Page, param?: string) => string;
  go: (p: Page, param?: string) => void;
}

function JobCard({ job, ctx }: { job: Job; ctx: Ctx }) {
  const saved = ctx.saved.includes(job.id);
  const applied = ctx.apps.some((a) => a.job === job.id);
  return (
    <li className={x.card}>
      <Link to={ctx.href('job', job.id)} go={() => ctx.go('job', job.id)} className={x.cardLink}>
        <Ring job={job} profile={ctx.profile} />
        <span className={x.cardText}>
          <strong>{job.title}</strong>
          <span>{job.company}</span>
          <small>{job.city}، {MODES[job.mode]}</small>
        </span>
      </Link>
      <div className={x.cardFoot}>
        <span className={x.pay}>{pay(job)}</span>
        {applied ? (
          <span className={x.sent}><Icon name="check" size={15} /> قدّمت</span>
        ) : (
          <small>{ago(job.days)}</small>
        )}
        <button
          type="button" className={x.iconBtn} aria-pressed={saved} onClick={() => ctx.toggleSave(job.id)}
          aria-label={saved ? `إزالة ${job.title} من المحفوظات` : `حفظ ${job.title}`}
        >
          <Icon name="heart" size={20} className={saved ? x.filled : undefined} />
        </button>
      </div>
    </li>
  );
}

/* ───────── feed ───────── */
function Feed({ ctx, filters, setFilters, openFilters, onAlert }: {
  ctx: Ctx;
  filters: Filters;
  setFilters: (f: Filters) => void;
  openFilters: () => void;
  onAlert: () => void;
}) {
  const [sort, setSort] = useState<'match' | 'new'>('match');
  const list = JOBS.filter((j) => passes(j, filters, ctx.profile)).sort((a, b) =>
    sort === 'new' ? a.days - b.days : matchOf(b, ctx.profile) - matchOf(a, ctx.profile),
  );
  const active = (filters.city ? 1 : 0) + (filters.mode !== 'all' ? 1 : 0) + (filters.min ? 1 : 0);
  const done = completeness(ctx.profile);
  return (
    <>
      <header className={x.hero}>
        <p className={x.brand}>وظيفة</p>
        <h1>وظائف تناسب ملفك يا {ctx.profile.name.split(' ')[0]}</h1>
        <div className={x.search}>
          <Icon name="search" size={20} />
          <input
            type="search" aria-label="ابحث عن مسمى أو جهة أو مهارة" placeholder="مسمى أو جهة أو مهارة"
            value={filters.query} onChange={(e) => setFilters({ ...filters, query: e.target.value })}
          />
          <button type="button" className={x.filterBtn} onClick={openFilters} aria-label={`التصفية، ${active} مفعّلة`}>
            <Icon name="sliders" size={20} />
            {active > 0 && <b>{active}</b>}
          </button>
        </div>
      </header>
      <div className={x.body}>
        {done < GATE && (
          <Link to={ctx.href('profile')} go={() => ctx.go('profile')} className={x.nudge}>
            <span>
              <strong>ملفك مكتمل بنسبة <span className={s.num}>{done}%</span></strong>
              <small>أكمله إلى {GATE}% لتفعيل التقديم السريع</small>
            </span>
            <Icon name="chevL" />
          </Link>
        )}
        <div className={s.spread}>
          <p className={x.count} aria-live="polite">{list.length ? arCount(list.length, 'وظيفة واحدة', 'وظيفتان', 'وظائف', 'وظيفة') : 'لا نتائج'}</p>
          <div className={s.segmented} role="group" aria-label="الترتيب">
            <button type="button" aria-pressed={sort === 'match'} onClick={() => setSort('match')}>الأنسب</button>
            <button type="button" aria-pressed={sort === 'new'} onClick={() => setSort('new')}>الأحدث</button>
          </div>
        </div>
        {list.length ? (
          <ul className={`${x.list} ${s.stagger}`}>{list.map((j) => <JobCard key={j.id} job={j} ctx={ctx} />)}</ul>
        ) : (
          <Empty
            icon="search" title="لا توجد وظائف بهذه المعايير" hint="جرّب كلمة أخرى أو خفف التصفية."
            action={<button type="button" className={s.btnPrimary} onClick={() => setFilters(NO_FILTERS)}>مسح البحث والتصفية</button>}
          />
        )}
        <button type="button" className={s.btn} onClick={onAlert}>
          <Icon name="bell" /> نبّهني بوظائف مثل هذه
        </button>
        <p className={x.legend}>حلقة التوافق مقسمة إلى المهارات والخبرة والموقع والراتب، وتتغير مع تعديل ملفك. البيانات كلها تجريبية.</p>
      </div>
    </>
  );
}

function FilterForm({ filters, apply }: { filters: Filters; apply: (f: Filters) => void }) {
  const [draft, setDraft] = useState(filters);
  return (
    <form className={s.stack} onSubmit={(e) => { e.preventDefault(); apply(draft); }}>
      <label className={s.field}>
        <span>المدينة</span>
        <select className={s.input} value={draft.city} onChange={(e) => setDraft({ ...draft, city: e.target.value })}>
          <option value="">كل المدن</option>
          {CITIES.map((c) => <option key={c}>{c}</option>)}
        </select>
      </label>
      <fieldset className={x.fieldset}>
        <legend>نمط العمل</legend>
        <div className={x.chips}>
          {(['all', 'onsite', 'hybrid', 'remote'] as const).map((m) => (
            <button key={m} type="button" className={x.chip} aria-pressed={draft.mode === m} onClick={() => setDraft({ ...draft, mode: m })}>
              {m === 'all' ? 'الكل' : MODES[m]}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset className={x.fieldset}>
        <legend>أقل نسبة توافق</legend>
        <div className={x.chips}>
          {[0, 50, 70, 85].map((n) => (
            <button key={n} type="button" className={x.chip} aria-pressed={draft.min === n} onClick={() => setDraft({ ...draft, min: n })}>
              {n ? <span className={s.num}>{n}%</span> : 'أي نسبة'}
            </button>
          ))}
        </div>
      </fieldset>
      <button type="submit" className={s.btnPrimary}>عرض النتائج</button>
      <button type="button" className={s.btn} onClick={() => apply({ ...NO_FILTERS, query: filters.query })}>إزالة التصفية</button>
    </form>
  );
}

/* ───────── job page ───────── */
function JobPage({ job, ctx, onApply }: { job: Job; ctx: Ctx; onApply: () => void }) {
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
        <Ring job={job} profile={ctx.profile} size={120} />
        <h1>{job.title}</h1>
        <p>{job.company}</p>
        <ul className={x.facts}>
          <li><Icon name="pin" size={15} />{job.city}، {MODES[job.mode]}</li>
          <li><Icon name="money" size={15} />{pay(job)}</li>
          <li><Icon name="briefcase" size={15} />{arCount(job.years, 'سنة خبرة', 'سنتا خبرة', 'سنوات خبرة', 'سنة خبرة')}</li>
        </ul>
      </header>
      <div className={x.body}>
        <section className={x.panel}>
          <h2>لماذا هذه النسبة</h2>
          <ul className={x.factors}>
            {factors(job, ctx.profile).map((f) => (
              <li key={f.id}>
                <span className={f.share === 1 ? x.okMark : x.gapMark}><Icon name={f.share === 1 ? 'check' : 'minus'} size={14} /></span>
                <span>
                  <strong>{f.label}</strong>
                  <small>{f.note}</small>
                </span>
                <span className={`${s.num} ${x.points}`}>{Math.round(f.weight * f.share)}/{f.weight}</span>
              </li>
            ))}
          </ul>
          <ul className={x.chips} aria-label="المهارات المطلوبة">
            {job.skills.map((k) => (
              <li key={k} className={ctx.profile.skills.includes(k) ? x.has : x.lacks}>
                {k}
                <span className={x.srOnly}>{ctx.profile.skills.includes(k) ? '، لديك' : '، تنقصك'}</span>
                {ctx.profile.skills.includes(k) && <Icon name="check" size={14} />}
              </li>
            ))}
          </ul>
        </section>
        <section className={x.panel}>
          <h2>عن الوظيفة</h2>
          <p>{job.about}</p>
          <ul className={x.tasks}>{job.tasks.map((t) => <li key={t}>{t}</li>)}</ul>
          <small>نُشرت {ago(job.days)}</small>
        </section>
      </div>
      <div className={x.applyBar}>
        {mine ? (
          <Link to={ctx.href('apps')} go={() => ctx.go('apps')} className={s.btn}>
            <Icon name="check" /> قدّمت في {gDate(mine.date)}، تابع الطلب
          </Link>
        ) : done < GATE ? (
          <div className={x.gate}>
            <p>
              <Icon name="lock" size={16} /> التقديم السريع مقفل. ملفك <span className={s.num}>{done}%</span> والمطلوب <span className={s.num}>{GATE}%</span>
              {missing.length > 0 && <small>ينقصك: {missing.map((m) => m.label).join('، ')}</small>}
            </p>
            <Link to={ctx.href('profile')} go={() => ctx.go('profile')} className={s.btnPrimary}>أكمل الملف</Link>
          </div>
        ) : (
          <button type="button" className={s.btnPrimary} onClick={onApply}>
            <Icon name="send" /> تقديم سريع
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
    <form className={s.stack} onSubmit={send} noValidate>
      <p className={x.sendCard}>
        <Icon name="doc" />
        <span>
          <strong>{profile.cv}</strong>
          <small>{profile.name}، <span className={s.num}>{profile.phone}</span></small>
        </span>
      </p>
      <label className={s.field}>
        <span>رسالة إلى {job.company} (اختيارية)</span>
        <textarea className={s.input} rows={4} value={note} onChange={(e) => setNote(e.target.value)} />
        <small className={s.num}>{note.length}/300</small>
      </label>
      <label className={x.check}>
        <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
        <span>بيانات ملفي صحيحة ومحدثة</span>
      </label>
      {error && <p className={x.error} role="alert">{error}</p>}
      <button type="submit" className={s.btnPrimary} disabled={pending}>{pending ? 'جارٍ الإرسال' : 'إرسال الطلب'}</button>
    </form>
  );
}

/* ───────── applications ───────── */
const slotsFor = (): Slot[] => [
  { date: addDays(todayIso(), 2), time: 10 * 60 },
  { date: addDays(todayIso(), 3), time: 13 * 60 + 30 },
  { date: addDays(todayIso(), 5), time: 16 * 60 },
];

type Confirm = { kind: 'withdraw' | 'cancel' | 'accept' | 'decline'; app: Application };

function Pipeline({ stage }: { stage: Stage }) {
  const at = STAGES.findIndex((t) => t.id === stage);
  return (
    <ol className={x.pipe} aria-label={`مرحلة الطلب: ${STAGES[at].label}`}>
      {STAGES.map((t, i) => (
        <li key={t.id} className={i <= at ? x.reached : undefined} aria-current={i === at ? 'step' : undefined}>
          <i>{i <= at && <Icon name="check" size={12} />}</i>
          {t.label}
        </li>
      ))}
    </ol>
  );
}

function Apps({ ctx, advance, pick, ask }: {
  ctx: Ctx;
  advance: () => void;
  pick: (id: string, slot: Slot) => void;
  ask: (c: Confirm) => void;
}) {
  const [tab, setTab] = useState<Stage | 'all'>('all');
  const shown = ctx.apps.filter((a) => tab === 'all' || a.stage === tab);
  const meetings = ctx.apps
    .filter((a): a is Application & { slot: Slot } => !!a.slot && a.stage === 'interview' && a.slot.date >= todayIso())
    .sort((a, b) => a.slot.date.localeCompare(b.slot.date) || a.slot.time - b.slot.time);
  const canAdvance = ctx.apps.some((a) => a.stage === 'applied' || a.stage === 'viewed' || (a.stage === 'interview' && a.slot));
  return (
    <>
      <header className={x.top}>
        <h1>طلباتي</h1>
        <p>من الإرسال حتى العرض</p>
      </header>
      <div className={x.body}>
        <section className={x.agenda}>
          <h2><Icon name="calendar" /> مقابلاتك القادمة</h2>
          {meetings.length ? (
            <ul>
              {meetings.map((a) => (
                <li key={a.id}>
                  <b className={x.day}>
                    <span className={s.num}>{Number(a.slot.date.slice(8))}</span>
                    {gDate(a.slot.date, { month: 'short' })}
                  </b>
                  <span>
                    <strong>{jobById(a.job)?.title}</strong>
                    <small>{timeLabel(a.slot.time)}، مكالمة مرئية، {a.slot.date === todayIso() ? 'اليوم' : arCount(daysBetween(todayIso(), a.slot.date), 'بعد يوم', 'بعد يومين', 'أيام متبقية', 'يوماً متبقياً')}</small>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p>لا مواعيد مؤكدة. اختر موعداً من طلب وصل إلى مرحلة المقابلة.</p>
          )}
        </section>
        <div className={x.chips} role="group" aria-label="تصفية حسب المرحلة">
          {[{ id: 'all' as const, label: 'الكل' }, ...STAGES].map((t) => (
            <button key={t.id} type="button" className={x.chip} aria-pressed={tab === t.id} onClick={() => setTab(t.id)}>
              {t.label} <span className={s.num}>{ctx.apps.filter((a) => t.id === 'all' || a.stage === t.id).length}</span>
            </button>
          ))}
        </div>
        {shown.length === 0 ? (
          <Empty
            icon="briefcase"
            title={ctx.apps.length ? 'لا طلبات في هذه المرحلة' : 'لم تقدم على أي وظيفة بعد'}
            action={
              ctx.apps.length ? (
                <button type="button" className={s.btn} onClick={() => setTab('all')}>عرض كل الطلبات</button>
              ) : (
                <Link to={ctx.href('feed')} go={() => ctx.go('feed')} className={s.btnPrimary}>تصفح الوظائف</Link>
              )
            }
          />
        ) : (
          <ul className={x.list}>
            {shown.map((a) => {
              const job = jobById(a.job);
              if (!job) return null;
              return (
                <li key={a.id} className={x.card}>
                  <Link to={ctx.href('job', job.id)} go={() => ctx.go('job', job.id)} className={x.cardLink}>
                    <Ring job={job} profile={ctx.profile} size={56} />
                    <span className={x.cardText}>
                      <strong>{job.title}</strong>
                      <span>{job.company}</span>
                      <small>أُرسل {gDate(a.date)}</small>
                    </span>
                  </Link>
                  <Pipeline stage={a.stage} />
                  {a.note && <p className={x.quote}>رسالتك: {a.note}</p>}
                  {a.stage === 'interview' && !a.slot && (
                    <div className={x.slots}>
                      <strong>اختر موعد المقابلة</strong>
                      {slotsFor().map((slot) => (
                        <button key={slot.date} type="button" className={x.chip} onClick={() => pick(a.id, slot)}>
                          {dayName(slot.date)}، {timeLabel(slot.time)}
                        </button>
                      ))}
                    </div>
                  )}
                  {a.stage === 'interview' && a.slot && (
                    <div className={x.booked}>
                      <p><Icon name="clock" size={16} /> {dayName(a.slot.date)}، {timeLabel(a.slot.time)}</p>
                      <button type="button" className={s.btn} onClick={() => ask({ kind: 'cancel', app: a })}>تغيير الموعد</button>
                    </div>
                  )}
                  {a.stage === 'offer' && (
                    <div className={x.offer}>
                      <p>
                        <strong>{a.accepted ? 'قبلت العرض' : 'وصلك عرض وظيفي'}</strong>
                        <span>راتب شهري {sar(job.max - 1000)}، المباشرة {gDate(addDays(a.date, 45))}</span>
                      </p>
                      {!a.accepted && (
                        <div className={s.row}>
                          <button type="button" className={s.btnPrimary} onClick={() => ask({ kind: 'accept', app: a })}>قبول العرض</button>
                          <button type="button" className={s.btn} onClick={() => ask({ kind: 'decline', app: a })}>اعتذار</button>
                        </div>
                      )}
                    </div>
                  )}
                  {a.stage !== 'offer' && (
                    <button type="button" className={x.textBtn} onClick={() => ask({ kind: 'withdraw', app: a })}>سحب الطلب</button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <div className={x.sim}>
          <button type="button" className={s.btn} disabled={!canAdvance} onClick={advance}>
            <Icon name="refresh" /> محاكاة رد جهة العمل
          </button>
          <small>{canAdvance ? 'يقدّم أحدث طلب مرحلة واحدة' : 'لا يوجد طلب ينتظر رداً. اختر موعد المقابلة أولاً إن لزم.'}</small>
        </div>
      </div>
    </>
  );
}

/* ───────── saved and alerts ───────── */
function Saved({ ctx, alerts, toggleAlert, removeAlert, openAlert }: {
  ctx: Ctx;
  alerts: Alert[];
  toggleAlert: (id: string) => void;
  removeAlert: (id: string) => void;
  openAlert: (a: Alert) => void;
}) {
  const [view, setView] = useState<'jobs' | 'alerts'>('jobs');
  const jobs = JOBS.filter((j) => ctx.saved.includes(j.id));
  return (
    <>
      <header className={x.top}>
        <h1>المحفوظات والتنبيهات</h1>
        <p>ما تريد العودة إليه</p>
      </header>
      <div className={x.body}>
        <div className={s.segmented} role="group" aria-label="العرض">
          <button type="button" aria-pressed={view === 'jobs'} onClick={() => setView('jobs')}>الوظائف المحفوظة</button>
          <button type="button" aria-pressed={view === 'alerts'} onClick={() => setView('alerts')}>التنبيهات</button>
        </div>
        {view === 'jobs' ? (
          jobs.length ? (
            <ul className={x.list}>{jobs.map((j) => <JobCard key={j.id} job={j} ctx={ctx} />)}</ul>
          ) : (
            <Empty
              icon="heart" title="لا وظائف محفوظة" hint="اضغط رمز القلب على أي وظيفة لتحتفظ بها."
              action={<Link to={ctx.href('feed')} go={() => ctx.go('feed')} className={s.btnPrimary}>تصفح الوظائف</Link>}
            />
          )
        ) : alerts.length ? (
          <ul className={x.list}>
            {alerts.map((a) => {
              const n = JOBS.filter((j) => passes(j, a, ctx.profile)).length;
              return (
                <li key={a.id} className={x.alert}>
                  <div className={s.grow}>
                    <strong>{a.name}</strong>
                    <small>{a.on ? 'مفعّل' : 'متوقف'}، يطابق <span className={s.num}>{n}</span> من الوظائف الحالية</small>
                  </div>
                  <button type="button" role="switch" aria-checked={a.on} className={x.switch} onClick={() => toggleAlert(a.id)} aria-label={`تنبيه ${a.name}`}>
                    <i />
                  </button>
                  <div className={x.alertActions}>
                    <button type="button" className={s.btn} onClick={() => openAlert(a)}>عرض النتائج</button>
                    <button type="button" className={x.iconBtn} onClick={() => removeAlert(a.id)} aria-label={`حذف تنبيه ${a.name}`}>
                      <Icon name="trash" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <Empty
            icon="bell" title="لا تنبيهات" hint="ابحث من الصفحة الرئيسية ثم اطلب تنبيهاً بنتائج مشابهة."
            action={<Link to={ctx.href('feed')} go={() => ctx.go('feed')} className={s.btnPrimary}>ابدأ بحثاً</Link>}
          />
        )}
      </div>
    </>
  );
}

/* ───────── profile ───────── */
// Accepts Arabic-Indic keyboard input but always stores and shows Latin digits.
const toNumber = (v: string) => Number(v.replace(/[٠-٩۰-۹]/g, (d) => String(d.charCodeAt(0) & 0xf)).replace(/\D/g, ''));
function ProfileForm({ profile, save }: { profile: Profile; save: (p: Profile) => void }) {
  const [draft, setDraft] = useState(profile);
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const done = completeness(draft);
  const errors = {
    name: draft.name.trim().length > 2 ? '' : 'اكتب اسمك الكامل.',
    phone: !draft.phone || /^05\d{8}$/.test(draft.phone) ? '' : 'رقم الجوال 10 أرقام ويبدأ بـ 05.',
    salary: draft.salary >= 0 && draft.salary <= 100000 ? '' : 'أدخل راتباً بين 0 و100,000.',
    years: draft.years >= 0 && draft.years <= 40 ? '' : 'سنوات الخبرة بين 0 و40.',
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
        <div className={x.meter}>
          <div role="progressbar" aria-valuenow={done} aria-valuemin={0} aria-valuemax={100} aria-label="اكتمال الملف">
            <i style={{ transform: `scaleX(${done / 100})` }} />
            <em style={{ insetInlineStart: `${GATE}%` }} />
          </div>
          <p>
            <b className={s.num}>{done}%</b> {done >= GATE ? 'التقديم السريع متاح بعد الحفظ' : `تبقى ${GATE - done} نقطة لفتح التقديم السريع`}
          </p>
        </div>
      </header>
      <form className={x.body} onSubmit={submit} noValidate>
        <ul className={x.todo}>
          {checks(draft).filter((c) => !c.done).map((c) => (
            <li key={c.id}><Icon name="plus" size={14} /> {c.label} <span className={s.num}>+{c.weight}</span></li>
          ))}
        </ul>
        <section className={x.panel}>
          <h2>البيانات الأساسية</h2>
          <label className={s.field}>
            <span>الاسم</span>
            <input className={s.input} value={draft.name} onChange={(e) => set({ name: e.target.value })} />
            {err('name')}
          </label>
          <label className={s.field}>
            <span>المسمى المهني</span>
            <input className={s.input} value={draft.headline} onChange={(e) => set({ headline: e.target.value })} />
          </label>
          <label className={s.field}>
            <span>الجوال</span>
            <input
              className={s.input} dir="ltr" inputMode="numeric" placeholder="05XXXXXXXX" maxLength={10}
              value={draft.phone} onChange={(e) => set({ phone: e.target.value.replace(/\D/g, '') })}
            />
            {err('phone')}
          </label>
          <label className={s.field}>
            <span>المدينة</span>
            <select className={s.input} value={draft.city} onChange={(e) => set({ city: e.target.value })}>
              {CITIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <div className={x.pair}>
            <label className={s.field}>
              <span>سنوات الخبرة</span>
              <input className={s.input} type="text" inputMode="numeric" maxLength={2} value={draft.years} onChange={(e) => set({ years: toNumber(e.target.value) })} />
              {err('years')}
            </label>
            <label className={s.field}>
              <span>الراتب المتوقع (ر.س)</span>
              <input className={s.input} type="text" inputMode="numeric" maxLength={6} value={draft.salary} onChange={(e) => set({ salary: toNumber(e.target.value) })} />
              {err('salary')}
            </label>
          </div>
          <label className={s.field}>
            <span>نبذة عنك</span>
            <textarea className={s.input} rows={4} value={draft.summary} onChange={(e) => set({ summary: e.target.value })} placeholder="ما الذي تجيده، وما الذي تبحث عنه؟" />
            <small><span className={s.num}>{draft.summary.trim().length}</span> حرفاً</small>
          </label>
        </section>
        <section className={x.panel}>
          <h2>المهارات</h2>
          <div className={x.chips}>
            {SKILLS.map((k) => {
              const on = draft.skills.includes(k);
              return (
                <button key={k} type="button" className={x.chip} aria-pressed={on} onClick={() => set({ skills: on ? draft.skills.filter((v) => v !== k) : [...draft.skills, k] })}>
                  {on && <Icon name="check" size={14} />}{k}
                </button>
              );
            })}
          </div>
        </section>
        <section className={x.panel}>
          <h2>السيرة الذاتية</h2>
          {draft.cv ? (
            <div className={s.spread}>
              <span className={x.file}><Icon name="doc" /> {draft.cv}</span>
              <button type="button" className={s.btn} onClick={() => set({ cv: '' })}>إزالة</button>
            </div>
          ) : (
            <button type="button" className={x.drop} onClick={() => set({ cv: 'السيرة الذاتية.pdf' })}>
              <Icon name="plus" /> إرفاق ملف تجريبي
              <small>لا يُرفع أي ملف من جهازك</small>
            </button>
          )}
        </section>
        <button type="submit" className={s.btnPrimary} disabled={pending}>{pending ? 'جارٍ الحفظ' : 'حفظ الملف'}</button>
      </form>
    </>
  );
}

/* ───────── app ───────── */
export default function Wazifa() {
  const { page, param, go, href } = useRoute('wazifa', PAGES, PAGES[0]);
  const [profile, setProfile] = usePersisted<Profile>('wazifa:profile', SEED_PROFILE);
  const [apps, setApps] = usePersisted<Application[]>('wazifa:apps', seedApps);
  const [saved, setSaved] = usePersisted<string[]>('wazifa:saved', SEED_SAVED);
  const [alerts, setAlerts] = usePersisted<Alert[]>('wazifa:alerts', SEED_ALERTS);
  const [filters, setFilters] = useState(NO_FILTERS);
  const [sheet, setSheet] = useState<'filters' | 'apply' | null>(null);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [removed, setRemoved] = useState<Alert | null>(null);
  const [toast, say] = useToast();

  const job = page === 'job' ? jobById(param) : undefined;
  const titles: Record<Page, string> = { feed: 'الوظائف', job: job?.title ?? 'وظيفة غير موجودة', apps: 'طلباتي', saved: 'المحفوظات', profile: 'ملفي' };
  useTitle(`${titles[page]} — وظيفة`);

  const toggleSave = (id: string) => {
    const had = saved.includes(id);
    setSaved(had ? saved.filter((v) => v !== id) : [...saved, id]);
    say(had ? 'أزيلت من المحفوظات' : 'حُفظت الوظيفة');
  };
  const ctx: Ctx = { profile, apps, saved, toggleSave, href, go };
  const patchApp = (id: string, patch: Partial<Application>) => setApps((list) => list.map((a) => (a.id === id ? { ...a, ...patch } : a)));

  const advance = () => {
    const target = [...apps].reverse().find((a) => a.stage === 'applied' || a.stage === 'viewed' || (a.stage === 'interview' && a.slot));
    if (!target) return;
    const next: Stage = target.stage === 'applied' ? 'viewed' : target.stage === 'viewed' ? 'interview' : 'offer';
    patchApp(target.id, { stage: next });
    const label = next === 'viewed' ? 'شوهد طلبك' : next === 'interview' ? 'دعوة إلى مقابلة' : 'وصلك عرض وظيفي';
    say(`${label}: ${jobById(target.job)?.title}`);
  };

  const createAlert = () => {
    const name = [filters.query.trim(), filters.city, filters.mode !== 'all' ? MODES[filters.mode] : '', filters.min ? `${filters.min}% فأعلى` : '']
      .filter(Boolean)
      .join('، ') || 'كل الوظائف';
    if (alerts.some((a) => a.name === name)) return say('هذا التنبيه موجود لديك', 'err');
    setAlerts([...alerts, { ...filters, id: uid(), name, on: true }]);
    say(`أُنشئ تنبيه: ${name}`);
  };

  const runConfirm = () => {
    if (!confirm) return;
    const { kind, app } = confirm;
    if (kind === 'cancel') patchApp(app.id, { slot: undefined });
    else if (kind === 'accept') patchApp(app.id, { accepted: true });
    else setApps(apps.filter((a) => a.id !== app.id));
    say({ cancel: 'أُلغي الموعد، اختر غيره', accept: 'قبلت العرض، مبارك', decline: 'أُرسل اعتذارك', withdraw: 'سُحب الطلب' }[kind]);
    setConfirm(null);
  };
  const copy = {
    withdraw: ['سحب الطلب', 'لن تظهر بياناتك لهذه الجهة ضمن المتقدمين.', 'سحب الطلب'],
    cancel: ['تغيير الموعد', 'سيُلغى الموعد الحالي لتختار موعداً آخر.', 'إلغاء الموعد'],
    accept: ['قبول العرض', 'سيُبلَّغ صاحب العمل بموافقتك في هذه التجربة.', 'تأكيد القبول'],
    decline: ['الاعتذار عن العرض', 'سيُغلق الطلب ولا يمكن استعادته.', 'تأكيد الاعتذار'],
  };

  const tabPage: Page = page === 'job' ? 'feed' : page;
  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      aside={
        <div className={x.aside}>
          <p className={x.brand}>وظيفة</p>
          <h2>اعرف مدى توافقك قبل أن تقدّم</h2>
          <p>أكمل ملفك وشاهد حلقة التوافق تمتلئ على كل وظيفة. الجهات والوظائف هنا خيالية.</p>
        </div>
      }
      tabs={
        <TabBar<Page>
          current={tabPage} href={href} go={go}
          items={[
            { id: 'feed', label: 'الوظائف', icon: 'search' },
            { id: 'apps', label: 'طلباتي', icon: 'briefcase', count: apps.filter((a) => (a.stage === 'interview' && !a.slot) || (a.stage === 'offer' && !a.accepted)).length },
            { id: 'saved', label: 'المحفوظات', icon: 'heart' },
            { id: 'profile', label: 'ملفي', icon: 'user' },
          ]}
        />
      }
      overlay={
        <>
          {sheet === 'filters' && (
            <Sheet title="تصفية الوظائف" onClose={() => setSheet(null)}>
              <FilterForm filters={filters} apply={(f) => { setFilters(f); setSheet(null); }} />
            </Sheet>
          )}
          {sheet === 'apply' && job && (
            <Sheet title={`التقديم على ${job.title}`} onClose={() => setSheet(null)}>
              <ApplyForm
                job={job}
                profile={profile}
                submit={(note) => {
                  setApps([...apps, { id: uid(), job: job.id, stage: 'applied', date: todayIso(), note }]);
                  setSheet(null);
                  say('أُرسل طلبك');
                  go('apps');
                }}
              />
            </Sheet>
          )}
          {confirm && (
            <Dialog title={copy[confirm.kind][0]} onClose={() => setConfirm(null)}>
              <p>{copy[confirm.kind][1]}</p>
              <div className={s.row}>
                <button type="button" className={confirm.kind === 'accept' ? s.btnPrimary : s.btnDanger} onClick={runConfirm}>{copy[confirm.kind][2]}</button>
                <button type="button" className={s.btn} onClick={() => setConfirm(null)}>تراجع</button>
              </div>
            </Dialog>
          )}
          {removed && (
            <div className={x.undo} role="status">
              <span>حُذف تنبيه {removed.name}</span>
              <button type="button" onClick={() => { setAlerts([...alerts, removed]); setRemoved(null); }}>تراجع</button>
              <button type="button" onClick={() => setRemoved(null)} aria-label="إخفاء"><Icon name="x" /></button>
            </div>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      {page === 'feed' && <Feed ctx={ctx} filters={filters} setFilters={setFilters} openFilters={() => setSheet('filters')} onAlert={createAlert} />}
      {page === 'job' &&
        (job ? (
          <JobPage job={job} ctx={ctx} onApply={() => setSheet('apply')} />
        ) : (
          <div className={x.body}>
            <h1>الوظيفة غير موجودة</h1>
            <Empty icon="alert" title="ربما أُغلق الإعلان" action={<Link to={href('feed')} go={() => go('feed')} className={s.btnPrimary}>العودة إلى الوظائف</Link>} />
          </div>
        ))}
      {page === 'apps' && <Apps ctx={ctx} advance={advance} pick={(id, slot) => { patchApp(id, { slot }); say('تأكد موعد المقابلة'); }} ask={setConfirm} />}
      {page === 'saved' && (
        <Saved
          ctx={ctx}
          alerts={alerts}
          toggleAlert={(id) => setAlerts(alerts.map((a) => (a.id === id ? { ...a, on: !a.on } : a)))}
          removeAlert={(id) => {
            setRemoved(alerts.find((a) => a.id === id) ?? null);
            setAlerts(alerts.filter((a) => a.id !== id));
          }}
          openAlert={(a) => {
            setFilters({ query: a.query, city: a.city, mode: a.mode, min: a.min });
            go('feed');
          }}
        />
      )}
      {page === 'profile' && (
        <ProfileForm
          profile={profile}
          save={(p) => {
            setProfile(p);
            say(completeness(p) >= GATE ? 'حُفظ الملف، التقديم السريع متاح' : 'حُفظ الملف');
          }}
        />
      )}
    </PhoneStage>
  );
}
