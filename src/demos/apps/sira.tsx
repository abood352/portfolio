import '@fontsource/almarai/400.css';
import '@fontsource/almarai/700.css';
import '@fontsource/noto-naskh-arabic/700.css';
import { useEffect, useId, useRef, useState, type ChangeEvent, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { arCount, gDate, usePending } from '../gulf';
import { Link } from '../ui';
import x from './sira.module.css';

const PAGES = ['cvs', 'editor', 'design', 'score', 'preview'] as const;
type Page = (typeof PAGES)[number];

type ListKey = 'experience' | 'education' | 'skills' | 'languages';
type SectionKey = 'profile' | ListKey;
type Template = 'classic' | 'modern' | 'band';
type Lang = 'ar' | 'en';

interface Entry {
  id: string;
  /** job title, degree, skill or language */
  title: string;
  /** company or school */
  place: string;
  from: string;
  to: string;
  note: string;
  /** 1-5 for skills and languages */
  level: number;
}

interface Cv {
  id: string;
  label: string;
  updated: string;
  lang: Lang;
  template: Template;
  accent: string;
  name: string;
  headline: string;
  email: string;
  phone: string;
  city: string;
  summary: string;
  order: ListKey[];
  hidden: ListKey[];
  experience: Entry[];
  education: Entry[];
  skills: Entry[];
  languages: Entry[];
}

const SECTION: Record<SectionKey, { ar: string; en: string }> = {
  profile: { ar: 'البيانات الشخصية', en: 'Profile' },
  experience: { ar: 'الخبرات', en: 'Experience' },
  education: { ar: 'التعليم', en: 'Education' },
  skills: { ar: 'المهارات', en: 'Skills' },
  languages: { ar: 'اللغات', en: 'Languages' },
};
const ADD_LABEL: Record<ListKey, string> = { experience: 'أضف خبرة', education: 'أضف مؤهلاً', skills: 'أضف مهارة', languages: 'أضف لغة' };
const LEVELS = ['مبتدئ', 'أساسي', 'متوسط', 'متقدم', 'متقن'];
const LEVELS_EN = ['Beginner', 'Basic', 'Intermediate', 'Advanced', 'Fluent'];
const ACCENTS = [
  { c: '#14315c', n: 'كحلي' },
  { c: '#1f5582', n: 'أزرق' },
  { c: '#0f5f58', n: 'فيروزي داكن' },
  { c: '#7a1f2b', n: 'عنابي' },
  { c: '#8a3b12', n: 'طوبي' },
];
const TEMPLATES: { id: Template; name: string; hint: string }[] = [
  { id: 'classic', name: 'ديوان', hint: 'عمود واحد · جهات حكومية' },
  { id: 'modern', name: 'عمودان', hint: 'عمود جانبي للمهارات' },
  { id: 'band', name: 'ترويسة', hint: 'شريط علوي وخط زمني' },
];

const SEED_IDS = ['cv-lama', 'cv-faisal', 'cv-qahtani'];
/** Arabic-Indic and Persian digits to Latin */
const latin = (v: string) => v.replace(/[٠-٩۰-۹]/g, (d) => String(d.charCodeAt(0) & 0xf));
/** accepts spaces, dashes, +966 and Arabic digits */
const normPhone = (v: string) => latin(v).replace(/[\s\-()]/g, '').replace(/^(\+|00)?966/, '0').replace(/^00(?=5)/, '0');
const phoneOk = (v: string) => /^05\d{8}$/.test(normPhone(v));
const byDate = (list: Entry[]) => [...list].sort((a, b) => b.from.localeCompare(a.from));
const range = (e: Entry, lang: Lang) => (e.from ? `${e.from} - ${e.to || (lang === 'en' ? 'Present' : 'الآن')}` : '');

/** keywords looked up in a job ad: first item is the label, the rest are aliases */
const KEYWORDS: string[][] = [
  ['Excel', 'اكسل', 'إكسل', 'spreadsheets'],
  ['Power BI', 'powerbi'],
  ['SQL'],
  ['SAP'],
  ['ERP'],
  ['Figma', 'فيجما'],
  ['HTML', 'HTML وCSS'],
  ['CSS', 'وCSS'],
  ['بحث المستخدم', 'user research', 'أبحاث المستخدم'],
  ['النماذج التفاعلية', 'prototyping', 'prototypes'],
  ['أنظمة التصميم', 'نظام التصميم', 'design systems', 'design system'],
  ['قابلية الاستخدام', 'usability'],
  ['إمكانية الوصول', 'accessibility'],
  ['تحليل البيانات', 'data analysis', 'data analytics'],
  ['إدارة المشاريع', 'project management'],
  ['Agile', 'أجايل'],
  ['Scrum'],
  ['خدمة العملاء', 'customer service'],
  ['التواصل', 'communication'],
  ['العمل الجماعي', 'teamwork'],
  ['Demand planning', 'تخطيط الطلب'],
  ['Inventory', 'المخزون', 'إدارة المخزون'],
  ['Procurement', 'المشتريات'],
  ['Logistics', 'الخدمات اللوجستية'],
  ['المحاسبة', 'accounting'],
  ['ضريبة القيمة المضافة', 'VAT'],
  ['القوائم المالية', 'financial statements'],
  ['التسويات البنكية', 'bank reconciliation'],
  ['الإنجليزية', 'english', 'اللغة الإنجليزية'],
];
const norm = (text: string) =>
  ` ${latin(text)
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .split(/[^\p{L}\p{N}+#]+/u)
    .map((w) => w.replace(/^(?:وال|بال|ال)(?=.{2})/, ''))
    .filter(Boolean)
    .join(' ')} `;

function matchAd(cv: Cv, ad: string) {
  const open = (k: ListKey) => (cv.hidden.includes(k) ? [] : cv[k]);
  const mine = norm([cv.headline, cv.summary, ...open('skills').map((e) => e.title), ...open('languages').map((e) => e.title), ...open('experience').map((e) => `${e.title} ${e.note}`)].join(' · '));
  const adText = norm(ad);
  const listed = cv.skills.filter((e) => e.title.trim() && !KEYWORDS.some((g) => g.some((a) => norm(a) === norm(e.title)))).map((e) => [e.title]);
  const wanted = [...KEYWORDS, ...listed].filter((g) => g.some((a) => adText.includes(norm(a))));
  const found = wanted.filter((g) => g.some((a) => mine.includes(norm(a)))).map((g) => g[0]);
  return { found, missing: wanted.map((g) => g[0]).filter((w) => !found.includes(w)) };
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const isEntry = (v: unknown) => isObj(v) && ['id', 'title', 'place', 'from', 'to', 'note'].every((k) => typeof v[k] === 'string') && [1, 2, 3, 4, 5].includes(v.level as number);
const LIST_KEYS: ListKey[] = ['experience', 'education', 'skills', 'languages'];
const isCv = (v: unknown): v is Cv =>
  isObj(v) &&
  ['id', 'label', 'updated', 'accent', 'name', 'headline', 'email', 'phone', 'city', 'summary'].every((k) => typeof v[k] === 'string') &&
  !Number.isNaN(Date.parse(v.updated as string)) &&
  (v.lang === 'ar' || v.lang === 'en') &&
  TEMPLATES.some((t) => t.id === v.template) &&
  [v.order, v.hidden].every((a) => Array.isArray(a) && a.every((k) => LIST_KEYS.includes(k as ListKey))) &&
  LIST_KEYS.every((k) => Array.isArray(v[k]) && (v[k] as unknown[]).every(isEntry));

function cvText(cv: Cv) {
  const blocks = [[cv.name, cv.headline].filter(Boolean), [cv.email, normPhone(cv.phone), cv.city].filter(Boolean), cv.summary ? [cv.summary] : []];
  cv.order
    .filter((k) => !cv.hidden.includes(k) && cv[k].length)
    .forEach((k) => {
      const levels = cv.lang === 'en' ? LEVELS_EN : LEVELS;
      const lines = cv[k].flatMap((e) =>
        k === 'skills' || k === 'languages' ? [`${e.title}: ${levels[e.level - 1]}`] : [e.title, [e.place, range(e, cv.lang)].filter(Boolean).join('، '), ...e.note.split('\n').map((l) => l.trim() && `- ${l.trim()}`)].filter(Boolean),
      );
      blocks.push([SECTION[k][cv.lang], ...lines]);
    });
  return blocks
    .filter((b) => b.length)
    .map((b) => b.join('\n'))
    .join('\n\n');
}

const entry = (title: string, place = '', from = '', to = '', note = '', level = 3): Entry => ({ id: uid(), title, place, from, to, note, level });
const blank = (label: string): Cv => ({
  id: `cv-${uid()}`,
  label,
  updated: todayIso(),
  lang: 'ar',
  template: 'classic',
  accent: ACCENTS[0].c,
  name: '',
  headline: '',
  email: '',
  phone: '',
  city: '',
  summary: '',
  order: ['experience', 'education', 'skills', 'languages'],
  hidden: [],
  experience: [],
  education: [],
  skills: [],
  languages: [],
});

const seed = (): Cv[] => [
  {
    ...blank('مصممة منتجات - طلب بنك (نسخة 3)'),
    id: 'cv-lama',
    updated: addDays(todayIso(), -3),
    template: 'modern',
    name: 'لمى عبدالعزيز الحربي',
    headline: 'مصممة منتجات رقمية',
    email: 'l.alharbi92@example.com',
    phone: '0553817264',
    city: 'الرياض',
    summary: 'مصممة منتجات بخبرة في نماذج التسجيل وأنظمة التصميم. أبحث عن دور في خدمات مالية أو حكومية.',
    experience: [
      entry('مصممة منتجات أولى', 'استوديو المدار', '2023', '', 'قلّصت التسجيل من 9 خطوات إلى 4، وارتفع الإكمال من 41% إلى 67%\nمكتبة من 38 مكوّناً تستخدمها 3 فرق'),
      entry('مصممة واجهات', 'شركة رواسي التقنية', '2020', '2023', 'صممت لوحة متابعة الطلبات لفرق العمليات.'),
      entry('تدريب تعاوني، تصميم واجهات', 'شركة رواسي التقنية', '2019', '2020'),
    ],
    education: [entry('بكالوريوس نظم المعلومات', 'جامعة الواحة الأهلية', '2016', '2020')],
    skills: [entry('بحث المستخدم', '', '', '', '', 4), entry('النماذج التفاعلية', '', '', '', '', 5), entry('أنظمة التصميم', '', '', '', '', 4), entry('HTML وCSS', '', '', '', '', 3)],
    languages: [entry('العربية', '', '', '', '', 5), entry('الإنجليزية', '', '', '', '', 4)],
  },
  {
    ...blank('Supply chain - Jeddah port operator'),
    id: 'cv-faisal',
    updated: addDays(todayIso(), -19),
    lang: 'en',
    template: 'band',
    accent: '#0f5f58',
    name: 'Faisal Alotaibi',
    headline: 'Supply Chain Analyst',
    email: 'faisal@example.com',
    phone: '0504718306',
    city: 'Jeddah',
    summary: 'Analyst focused on stock accuracy and delivery planning across regional warehouses.',
    experience: [entry('Operations Analyst', 'Sahel Logistics House', '2022', '', 'Weekly demand sheet covering 1,284 SKUs across 4 branches\nCut urgent inter-branch transfers from 23 to 9 a month')],
    education: [entry('BSc Industrial Engineering', 'North Coast University', '2017', '2022')],
    skills: [entry('Demand planning', '', '', '', '', 4), entry('Spreadsheets', '', '', '', '', 5)],
    languages: [entry('Arabic', '', '', '', '', 5), entry('English', '', '', '', '', 4)],
  },
  {
    ...blank('محاسب'),
    id: 'cv-qahtani',
    updated: addDays(todayIso(), -74),
    name: 'عبدالرحمن بن محمد آل الشيخ القحطاني',
    headline: 'محاسب',
    city: 'الدمام',
    experience: [entry('محاسب', 'مؤسسة سواحل الشرق للتجارة', '2022', '', 'إقفال شهري وتسويات بنكية.')],
    skills: [entry('Excel', '', '', '', '', 4), entry('ضريبة القيمة المضافة', '', '', '', '', 3)],
  },
];

interface Check {
  ok: boolean;
  points: number;
  title: string;
  tip: string;
  section: SectionKey;
}

function checks(cv: Cv): Check[] {
  const emailOk = /^\S+@\S+\.\S+$/.test(cv.email);
  const words = cv.summary.trim().split(/\s+/).filter(Boolean).length;
  // hidden sections are not on the paper, so they earn nothing
  const open = (k: ListKey) => (cv.hidden.includes(k) ? [] : cv[k]);
  const experience = open('experience');
  const noted = experience.filter((e) => e.note.trim()).length;
  return [
    { ok: !!cv.name.trim() && !!cv.headline.trim(), points: 10, title: 'الاسم والمسمى الوظيفي', tip: 'اكتب اسمك والمسمى الذي تتقدم إليه.', section: 'profile' },
    { ok: emailOk && phoneOk(cv.phone), points: 15, title: 'بريد وجوال', tip: 'أضف بريداً مثل name@example.com وجوالاً من 10 أرقام يبدأ بـ 05.', section: 'profile' },
    { ok: !!cv.city.trim(), points: 5, title: 'المدينة', tip: 'أضف مدينتك.', section: 'profile' },
    { ok: words >= 15 && words <= 60, points: 15, title: 'ملخص من 15 إلى 60 كلمة', tip: `${arCount(words, 'كلمة واحدة', 'كلمتان', 'كلمات', 'كلمة')}، المطلوب 15-60.`, section: 'profile' },
    { ok: experience.length >= 2, points: 15, title: 'خبرتان على الأقل', tip: 'أضف التدريب التعاوني أو العمل التطوعي.', section: 'experience' },
    { ok: experience.length > 0 && noted === experience.length, points: 10, title: 'وصف لكل خبرة', tip: `الخبرات الموصوفة: ${noted} من ${experience.length}.`, section: 'experience' },
    { ok: /[\d٠-٩]/.test(experience.map((e) => e.note).join(' ')), points: 10, title: 'إنجاز بالأرقام', tip: 'مثال: خفّضت وقت التسليم من 5 أيام إلى 3.', section: 'experience' },
    { ok: open('education').length >= 1, points: 8, title: 'المؤهل', tip: 'أضف آخر مؤهل.', section: 'education' },
    { ok: open('skills').length >= 4, points: 7, title: 'أربع مهارات', tip: `المهارات المضافة: ${open('skills').length}، المطلوب 4.`, section: 'skills' },
    { ok: open('languages').length >= 2, points: 5, title: 'لغتان', tip: 'أضف اللغات ومستوى كل منها.', section: 'languages' },
  ];
}
const scoreOf = (cv: Cv) => checks(cv).reduce((a, c) => a + (c.ok ? c.points : 0), 0);
const verdict = (n: number) => (n >= 90 ? 'مكتملة' : n >= 60 ? 'جيدة وتحتاج لمسات' : 'ناقصة');

/* ───────── ورقة A4: كل المقاسات نسبة إلى عرض الورقة ───────── */
function Sheet({ cv, highlight, onOverflow }: { cv: Cv; highlight?: string; onOverflow?: (over: boolean) => void }) {
  const paper = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const report = useRef(onOverflow);
  useEffect(() => {
    report.current = onOverflow;
  }, [onOverflow]);
  useEffect(() => {
    const p = paper.current;
    const b = body.current;
    if (!p || !b) return;
    const ro = new ResizeObserver(() => report.current?.(b.scrollHeight > p.clientHeight + 2));
    ro.observe(b);
    ro.observe(p);
    return () => ro.disconnect();
  }, []);

  const en = cv.lang === 'en';
  const visible = cv.order.filter((k) => !cv.hidden.includes(k) && cv[k].length > 0);
  const side = cv.template === 'modern' ? visible.filter((k): boolean => k === 'skills' || k === 'languages') : [];
  const main = visible.filter((k) => !side.includes(k));
  const contact = [cv.email, normPhone(cv.phone), cv.city].filter(Boolean);

  const block = (k: ListKey) => (
    <section key={k} className={x.sec}>
      <h3>{SECTION[k][cv.lang]}</h3>
      {k === 'experience' || k === 'education' ? (
        <ul className={x.entries}>
          {cv[k].map((e) => (
            <li key={e.id} className={e.id === highlight ? x.live : undefined}>
              <div className={x.entryHead}>
                <strong>{e.title || (en ? 'Title' : 'المسمى')}</strong>
                <span>{range(e, cv.lang)}</span>
              </div>
              <em>{e.place}</em>
              {e.note && (
                <ul className={x.points}>
                  {e.note.split('\n').filter(Boolean).map((l, i) => (
                    <li key={i}>{l}</li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <ul className={x.levels}>
          {cv[k].map((e) => (
            <li key={e.id} className={e.id === highlight ? x.live : undefined}>
              <span>{e.title || '...'}</span>
              <small>{(en ? LEVELS_EN : LEVELS)[e.level - 1]}</small>
            </li>
          ))}
        </ul>
      )}
    </section>
  );

  return (
    <div className={x.paper} ref={paper} dir={en ? 'ltr' : 'rtl'} lang={cv.lang} style={{ '--ink': cv.accent } as CSSProperties}>
      <div ref={body} className={`${x.doc} ${x[cv.template]}`}>
        <header className={x.docHead}>
          <h2>{cv.name || (en ? 'Your name' : 'اسمك هنا')}</h2>
          <p>{cv.headline || (en ? 'Job title' : 'المسمى الوظيفي')}</p>
          <ul>
            {contact.map((c) => (
              <li key={c}>
                <bdi>{c}</bdi>
              </li>
            ))}
          </ul>
        </header>
        <div className={x.docBody}>
          <div className={x.docMain}>
            {cv.summary && <p className={x.summary}>{cv.summary}</p>}
            {main.map(block)}
          </div>
          {side.length > 0 && <div className={x.docSide}>{side.map(block)}</div>}
        </div>
      </div>
    </div>
  );
}

/** Centimetre rulers along the paper edges (A4 is 21 x 29.7 cm), zero on the reading side */
function Ruled({ lang, over, children }: { lang: Lang; over: boolean; children: ReactNode }) {
  // one tick per centimetre, a longer numbered one every five
  const ticks = (max: number, side: 'insetInlineStart' | 'insetBlockStart') =>
    Array.from({ length: Math.floor(max) + 1 }, (_, n) => (
      <span key={n} className={n % 5 === 0 ? x.major : undefined} style={{ [side]: `${(n / max) * 100}%` }}>
        {n % 5 === 0 && <b>{n}</b>}
      </span>
    ));
  return (
    <div className={x.ruled} dir={lang === 'en' ? 'ltr' : 'rtl'}>
      <div className={x.rulerTop} aria-hidden="true">
        {ticks(21, 'insetInlineStart')}
      </div>
      <div className={x.rulerSide} aria-hidden="true">
        {ticks(29.7, 'insetBlockStart')}
      </div>
      <div className={x.ruledPaper}>
        {children}
        {over && (
          <p className={x.pageEnd} dir="rtl">
            نهاية الصفحة 1
          </p>
        )}
      </div>
    </div>
  );
}

function LangSwitch({ value, onChange }: { value: Lang; onChange: (l: Lang) => void }) {
  return (
    <div className={x.seg} role="group" aria-label="اتجاه المعاينة">
      <button type="button" aria-pressed={value === 'ar'} onClick={() => onChange('ar')}>
        عربي
      </button>
      <button type="button" aria-pressed={value === 'en'} onClick={() => onChange('en')}>
        English
      </button>
    </div>
  );
}

function Field({ label, value, onChange, onBlur, error, ltr, area, type = 'text' }: { label: string; value: string; onChange: (v: string) => void; onBlur?: () => void; error?: string; ltr?: boolean; area?: boolean; type?: string }) {
  const id = useId();
  const shared = {
    id,
    className: x.input,
    value,
    dir: ltr ? 'ltr' : 'auto',
    'aria-invalid': !!error,
    'aria-describedby': error ? `${id}-err` : undefined,
    onChange: (e: { target: { value: string } }) => onChange(e.target.value),
    onBlur,
  };
  return (
    <label className={`${x.field} ${area ? x.wide : ''}`} htmlFor={id}>
      <span>{label}</span>
      {area ? <textarea rows={4} {...shared} /> : <input type={type} {...shared} />}
      {error && (
        <small className={x.err} id={`${id}-err`}>
          {error}
        </small>
      )}
    </label>
  );
}

/* ───────── نموذج عنصر واحد (خبرة، مؤهل، مهارة، لغة) ───────── */
function EntryForm({ kind, draft, onDraft, onSave, onCancel }: { kind: ListKey; draft: Entry; onDraft: (e: Entry) => void; onSave: () => void; onCancel: () => void }) {
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const dated = kind === 'experience' || kind === 'education';
  const year = (v: string) => /^(19|20)\d\d$/.test(v);
  const errors = {
    title: draft.title.trim() ? '' : 'املأ هذا الحقل',
    place: dated && !draft.place.trim() ? 'اكتب اسم الجهة' : '',
    from: dated && !year(draft.from) ? 'سنة من 4 أرقام، مثل 2023' : '',
    to: dated && draft.to && (!year(draft.to) || draft.to < draft.from) ? 'سنة من 4 أرقام لا تسبق البداية' : '',
  };
  const set = (patch: Partial<Entry>) => onDraft({ ...draft, ...patch });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (Object.values(errors).some(Boolean)) return;
    run(onSave, 500);
  };
  const titles: Record<ListKey, string> = { experience: 'المسمى الوظيفي', education: 'المؤهل', skills: 'المهارة', languages: 'اللغة' };
  return (
    <form className={x.entryForm} onSubmit={submit} noValidate>
      <div className={x.formGrid}>
        <Field label={titles[kind]} value={draft.title} onChange={(title) => set({ title })} error={tried ? errors.title : ''} />
        {dated ? (
          <>
            <Field label={kind === 'experience' ? 'جهة العمل' : 'الجهة التعليمية'} value={draft.place} onChange={(place) => set({ place })} error={tried ? errors.place : ''} />
            <Field label="من سنة" ltr value={draft.from} onChange={(from) => set({ from: latin(from).trim() })} error={tried ? errors.from : ''} />
            <Field label="إلى سنة (فارغ = حتى الآن)" ltr value={draft.to} onChange={(to) => set({ to: latin(to).trim() })} error={tried ? errors.to : ''} />
            <Field label="الإنجازات، سطر لكل إنجاز" area value={draft.note} onChange={(note) => set({ note })} />
          </>
        ) : (
          <label className={x.field}>
            <span>المستوى</span>
            <select className={x.input} value={draft.level} onChange={(e) => set({ level: Number(e.target.value) })}>
              {LEVELS.map((l, i) => (
                <option key={l} value={i + 1}>
                  {l}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <div className={x.row}>
        <button className={x.btnPrimary} disabled={pending}>
          {pending ? 'جارٍ الحفظ' : 'احفظ'}
        </button>
        <button type="button" className={x.btn} onClick={onCancel} disabled={pending}>
          إلغاء
        </button>
      </div>
    </form>
  );
}

export default function Sira() {
  const { page, param, go, href } = useRoute<Page>('sira', PAGES, 'cvs');
  const [cvs, setCvs] = usePersisted<Cv[]>('sira:cvs-v2', seed);
  const [toast, say] = useToast();
  const [section, setSection] = useState<SectionKey>('profile');
  const [draft, setDraft] = useState<{ cv: string; kind: ListKey; entry: Entry } | null>(null);
  const [removed, setRemoved] = useState<{ cv: string; kind: ListKey; entry: Entry; index: number } | null>(null);
  const [gone, setGone] = useState<{ text: string; items: { cv: Cv; index: number }[] } | null>(null);
  const [ad, setAd] = useState('');
  const [nameTouched, setNameTouched] = useState('');
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!gone) return;
    const t = setTimeout(() => setGone(null), 10000);
    return () => clearTimeout(t);
  }, [gone]);
  const [mobileView, setMobileView] = useState<'form' | 'paper'>('form');
  const [over, setOver] = useState(false);
  const [query, setQuery] = useState('');
  const [newName, setNewName] = useState('');
  const [newError, setNewError] = useState('');
  const [creating, create] = usePending();

  const current = param ? cvs.find((c) => c.id === param) : cvs[0];
  const titles: Record<Page, string> = { cvs: 'سيرتي', editor: 'المحرر', design: 'القوالب', score: 'الاكتمال', preview: 'المعاينة' };
  // on the preview page the tab title becomes the PDF file name
  useTitle(page === 'preview' && current?.name ? [current.name, current.headline].filter(Boolean).join(' - ') : `${titles[page]} | سيرة`);

  const patch = (id: string, change: Partial<Cv>) => setCvs((list) => list.map((c) => (c.id === id ? { ...c, ...change, updated: todayIso() } : c)));

  const submitNew = (e: FormEvent) => {
    e.preventDefault();
    if (newName.trim().length < 3) {
      setNewError('اكتب اسماً من 3 أحرف على الأقل');
      return;
    }
    create(() => {
      const cv = blank(newName.trim());
      setCvs((l) => [cv, ...l]);
      setNewName('');
      setSection('profile');
      go('editor', cv.id);
      say('أُنشئت');
    });
  };

  const duplicate = (cv: Cv) => {
    setCvs((l) => [{ ...cv, id: `cv-${uid()}`, label: `${cv.label} (نسخة)`, updated: todayIso() }, ...l]);
    say('نُسخت السيرة');
  };

  const list = cvs.filter((c) => `${c.label} ${c.name} ${c.headline}`.toLowerCase().includes(query.trim().toLowerCase()));

  const removeCvs = (ids: string[], text: string) => {
    const items = cvs.map((cv, index) => ({ cv, index })).filter((i) => ids.includes(i.cv.id));
    if (!items.length) return;
    setCvs((l) => l.filter((c) => !ids.includes(c.id)));
    setGone({ text, items });
  };
  const restore = () => {
    if (!gone) return;
    setCvs((l) => {
      const next = [...l];
      gone.items.forEach((i) => {
        if (!next.some((c) => c.id === i.cv.id)) next.splice(i.index, 0, i.cv);
      });
      return next;
    });
    setGone(null);
  };
  useStartBlank(() => {
    setCvs((l) => l.filter((c) => !SEED_IDS.includes(c.id)));
    setDraft(null);
    setRemoved(null);
    setGone(null);
    go('cvs');
  });
  const backup = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(cvs, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `sira-backup-${todayIso()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const restoreFile = (e: ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    e.target.value = '';
    if (!picked) return;
    picked
      .text()
      .then((text) => {
        const data: unknown = JSON.parse(text);
        if (!Array.isArray(data) || !data.length || !data.every(isCv)) throw new Error('shape');
        setCvs((l) => [...data, ...l.filter((c) => !data.some((d) => d.id === c.id))]);
        say(`استُوردت ${arCount(data.length, 'سيرة', 'سيرتان', 'سير', 'سيرة')}`);
      })
      .catch(() => say('اختر ملف JSON نزّلته من زر النسخة الاحتياطية', 'err'));
  };

  const home = (
    <div className={x.page}>
      <h1>سيرك المحفوظة</h1>
      <div className={x.listBar}>
        <input className={`${x.input} ${x.search}`} type="search" aria-label="ابحث في سيرك" placeholder="ابحث بالاسم أو المسمى" value={query} onChange={(e) => setQuery(e.target.value)} />
        <form className={x.newForm} onSubmit={submitNew} noValidate>
          <input
            className={x.input}
            aria-label="اسم السيرة الجديدة"
            aria-describedby={newError ? 'sira-new-err' : undefined}
            placeholder="مثال: محاسب أول"
            value={newName}
            aria-invalid={!!newError}
            onChange={(e) => {
              setNewName(e.target.value);
              setNewError('');
            }}
          />
          <button className={x.btnPrimary} disabled={creating}>
            {creating ? 'جارٍ الإنشاء' : 'سيرة جديدة'}
          </button>
        </form>
      </div>
      {newError && (
        <p className={x.err} id="sira-new-err" role="alert">
          {newError}
        </p>
      )}
      {cvs.length === 0 ? (
        <p className={x.empty}>لا توجد سيرة محفوظة. اكتب اسماً في الأعلى، أو استورد نسخة احتياطية.</p>
      ) : list.length === 0 ? (
        <div className={x.empty}>
          <p>لا نتائج لهذا البحث</p>
          <button type="button" className={x.btn} onClick={() => setQuery('')}>
            امسح البحث
          </button>
        </div>
      ) : (
        <div className={x.tableWrap}>
          <table className={x.table}>
            <thead>
              <tr>
                <th scope="col">الاسم</th>
                <th scope="col">اللغة</th>
                <th scope="col">القالب</th>
                <th scope="col">آخر تعديل</th>
                <th scope="col">الاكتمال</th>
                <th scope="col">
                  <span className={x.sr}>إجراءات</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {list.map((cv) => (
                <tr key={cv.id}>
                  <td className={x.cellName}>
                    <Link to={href('editor', cv.id)} go={() => go('editor', cv.id)}>
                      <bdi>{cv.label}</bdi>
                    </Link>
                  </td>
                  <td>{cv.lang === 'en' ? 'الإنجليزية' : 'العربية'}</td>
                  <td>{TEMPLATES.find((t) => t.id === cv.template)?.name}</td>
                  <td>{gDate(cv.updated)}</td>
                  <td>
                    <Link to={href('score', cv.id)} go={() => go('score', cv.id)}>
                      <span className={x.num}>{scoreOf(cv)}</span> من <span className={x.num}>100</span>
                    </Link>
                  </td>
                  <td className={x.cellActions}>
                    <Link to={href('preview', cv.id)} go={() => go('preview', cv.id)} className={x.textBtn}>
                      معاينة
                    </Link>
                    <button type="button" className={x.textBtn} onClick={() => duplicate(cv)} aria-label={`انسخ ${cv.label}`}>
                      نسخ
                    </button>
                    <button type="button" className={x.textBtn} onClick={() => removeCvs([cv.id], `حُذفت «${cv.label}»`)} aria-label={`احذف ${cv.label}`}>
                      حذف
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className={x.foot}>
        <p>{arCount(cvs.length, 'سيرة', 'سيرتان', 'سير', 'سيرة')}</p>
        <div className={x.backupBar}>
          <button type="button" className={x.textBtn} onClick={backup} disabled={!cvs.length}>
            تنزيل نسخة احتياطية
          </button>
          <button type="button" className={x.textBtn} onClick={() => file.current?.click()}>
            استيراد
          </button>
          <input ref={file} type="file" accept=".json,application/json" hidden onChange={restoreFile} />
        </div>
      </div>
    </div>
  );

  let content: ReactNode = home;

  if (page !== 'cvs' && !current) {
    content = (
      <div className={x.narrow}>
        <h1>{cvs.length ? 'السيرة غير موجودة' : 'لا توجد سيرة محفوظة'}</h1>
        <Link to={href('cvs')} go={() => go('cvs')} className={x.btnPrimary}>
          {cvs.length ? 'افتح سيرك المحفوظة' : 'أنشئ سيرة'}
        </Link>
      </div>
    );
  } else if (current && page === 'editor') {
    const cv = current;
    const editing = draft && draft.cv === cv.id && draft.kind === section ? draft : null;
    const shown: Cv = editing
      ? {
          ...cv,
          [editing.kind]: cv[editing.kind].some((e) => e.id === editing.entry.id) ? cv[editing.kind].map((e) => (e.id === editing.entry.id ? editing.entry : e)) : [...cv[editing.kind], editing.entry],
        }
      : cv;
    const move = (k: ListKey, by: number) => {
      const order = [...cv.order];
      const i = order.indexOf(k);
      [order[i], order[i + by]] = [order[i + by], order[i]];
      patch(cv.id, { order });
    };
    const save = () => {
      if (!editing) return;
      const next = shown[editing.kind];
      patch(cv.id, { [editing.kind]: editing.kind === 'experience' || editing.kind === 'education' ? byDate(next) : next });
      setDraft(null);
      say('حُفظ');
    };
    const remove = (kind: ListKey, e: Entry, index: number) => {
      patch(cv.id, { [kind]: cv[kind].filter((i) => i.id !== e.id) });
      setRemoved({ cv: cv.id, kind, entry: e, index });
      if (draft?.entry.id === e.id) setDraft(null);
    };
    const undo = () => {
      if (!removed) return;
      const next = [...cv[removed.kind]];
      next.splice(removed.index, 0, removed.entry);
      patch(cv.id, { [removed.kind]: next });
      setRemoved(null);
    };
    const emailError = cv.email && !/^\S+@\S+\.\S+$/.test(cv.email) ? 'صيغة البريد غير صحيحة' : '';
    const phoneError = cv.phone && !phoneOk(cv.phone) ? 'الجوال 10 أرقام ويبدأ بـ 05' : '';
    const sections: SectionKey[] = ['profile', ...cv.order];

    content = (
      <div className={x.studio}>
        <div className={x.mobileSwitch}>
          <div className={x.seg} role="group" aria-label="طريقة العرض">
            <button aria-pressed={mobileView === 'form'} onClick={() => setMobileView('form')}>
              التحرير
            </button>
            <button aria-pressed={mobileView === 'paper'} onClick={() => setMobileView('paper')}>
              الورقة
            </button>
          </div>
        </div>
        <div className={`${x.panel} ${mobileView === 'paper' ? x.off : ''}`}>
          <div className={x.spread}>
            <h1>{cv.label}</h1>
            <Link to={href('score', cv.id)} go={() => go('score', cv.id)} className={x.scoreLink}>
              <span>
                <span className={x.num}>{scoreOf(cv)}</span> من <span className={x.num}>100</span>، {verdict(scoreOf(cv))}
              </span>
            </Link>
          </div>
          <ol className={x.order} aria-label="أقسام السيرة وترتيبها">
            {sections.map((k) => {
              const i = k === 'profile' ? -1 : cv.order.indexOf(k);
              const off = k !== 'profile' && cv.hidden.includes(k);
              return (
                <li key={k} className={section === k ? x.on : undefined}>
                  <button
                    className={x.secBtn}
                    aria-pressed={section === k}
                    onClick={() => {
                      setSection(k);
                      setRemoved(null);
                    }}
                  >
                    {SECTION[k].ar}
                    {k !== 'profile' && <small>{off ? 'مخفي' : <span className={x.num}>{cv[k].length}</span>}</small>}
                  </button>
                  {k !== 'profile' && (
                    <>
                      <button className={x.mini} disabled={i === 0} onClick={() => move(k, -1)} aria-label={`ارفع قسم ${SECTION[k].ar}`}>
                        <Icon name="chevD" size={16} className={x.flip} />
                      </button>
                      <button className={x.mini} disabled={i === cv.order.length - 1} onClick={() => move(k, 1)} aria-label={`أنزل قسم ${SECTION[k].ar}`}>
                        <Icon name="chevD" size={16} />
                      </button>
                      <button className={x.mini} aria-pressed={!off} onClick={() => patch(cv.id, { hidden: off ? cv.hidden.filter((h) => h !== k) : [...cv.hidden, k] })} aria-label={`إظهار قسم ${SECTION[k].ar} في الورقة`}>
                        <Icon name={off ? 'x' : 'eye'} size={16} />
                      </button>
                    </>
                  )}
                </li>
              );
            })}
          </ol>

          {section === 'profile' ? (
            <div className={x.formGrid}>
              <Field label="الاسم الكامل" value={cv.name} onChange={(name) => {
                setNameTouched(cv.id);
                patch(cv.id, { name });
              }} error={!cv.name.trim() && nameTouched === cv.id ? 'اكتب اسمك الكامل' : ''} />
              <Field label="المسمى الوظيفي" value={cv.headline} onChange={(headline) => patch(cv.id, { headline })} />
              <Field label="البريد الإلكتروني" type="email" ltr value={cv.email} onChange={(email) => patch(cv.id, { email })} error={emailError} />
              <Field label="رقم الجوال" type="tel" ltr value={cv.phone} onChange={(phone) => patch(cv.id, { phone })} onBlur={() => phoneOk(cv.phone) && cv.phone !== normPhone(cv.phone) && patch(cv.id, { phone: normPhone(cv.phone) })} error={phoneError} />
              <Field label="المدينة" value={cv.city} onChange={(city) => patch(cv.id, { city })} />
              <Field label="الملخص المهني" area value={cv.summary} onChange={(summary) => patch(cv.id, { summary })} />
            </div>
          ) : (
            <div className={x.stack}>
              {removed && removed.cv === cv.id && removed.kind === section && (
                <div className={x.undo} role="status">
                  <span>حُذف «{removed.entry.title}»</span>
                  <button className={x.btn} onClick={undo}>
                    تراجع
                  </button>
                </div>
              )}
              {cv[section].length === 0 && !editing && <p className={x.empty}>قسم {SECTION[section].ar} فارغ، ولن يظهر على الورقة حتى تضيف عنصراً.</p>}
              <ul className={x.items}>
                {cv[section].map((e, i) =>
                  editing?.entry.id === e.id ? null : (
                    <li key={e.id}>
                      <div>
                        <strong>{e.title}</strong>
                        <small>{section === 'skills' || section === 'languages' ? LEVELS[e.level - 1] : `${e.place} · ${e.from} - ${e.to || 'الآن'}`}</small>
                      </div>
                      <button className={x.mini} onClick={() => setDraft({ cv: cv.id, kind: section, entry: e })} aria-label={`عدّل ${e.title}`}>
                        <Icon name="edit" size={16} />
                      </button>
                      <button className={x.mini} onClick={() => remove(section, e, i)} aria-label={`احذف ${e.title}`}>
                        <Icon name="trash" size={16} />
                      </button>
                    </li>
                  ),
                )}
              </ul>
              {editing ? (
                <EntryForm key={editing.entry.id} kind={section} draft={editing.entry} onDraft={(e) => setDraft({ ...editing, entry: e })} onSave={save} onCancel={() => setDraft(null)} />
              ) : (
                <button className={x.add} onClick={() => setDraft({ cv: cv.id, kind: section, entry: entry('') })}>
                  <Icon name="plus" size={18} />
                  {ADD_LABEL[section]}
                </button>
              )}
            </div>
          )}
        </div>

        <div className={`${x.desk} ${mobileView === 'form' ? x.off : ''}`}>
          <div className={x.deskBar}>
            <LangSwitch value={cv.lang} onChange={(lang) => patch(cv.id, { lang })} />
            <span className={over ? x.warnNote : x.okNote} role="status">
              <Icon name={over ? 'alert' : 'check'} size={16} />
              {over ? 'المحتوى يتجاوز صفحة واحدة' : 'يتسع في صفحة A4 واحدة'}
            </span>
          </div>
          <div className={x.stage}>
            <Ruled lang={cv.lang} over={over}>
              <Sheet cv={shown} highlight={editing?.entry.id} onOverflow={setOver} />
            </Ruled>
          </div>
        </div>
      </div>
    );
  } else if (current && page === 'design') {
    const cv = current;
    content = (
      <div className={x.page}>
        <h1>القالب واللون</h1>
        <div className={x.design}>
          <div className={x.designSide}>
            <ul className={x.templates}>
              {TEMPLATES.map((t) => (
                <li key={t.id}>
                  <button
                    type="button"
                    aria-pressed={cv.template === t.id}
                    onClick={() => {
                      patch(cv.id, { template: t.id });
                      say(`طُبّق قالب ${t.name}`);
                    }}
                  >
                    <span>
                      <strong>{t.name}</strong>
                      <small>{t.hint}</small>
                    </span>
                    {cv.template === t.id && <em>مستخدم</em>}
                  </button>
                </li>
              ))}
            </ul>
            <fieldset className={x.swatches}>
              <legend>لون العناوين</legend>
              {ACCENTS.map((a) => (
                <button type="button" key={a.c} aria-label={a.n} title={a.n} aria-pressed={cv.accent === a.c} style={{ background: a.c }} onClick={() => patch(cv.id, { accent: a.c })}>
                  {cv.accent === a.c && <Icon name="check" size={18} />}
                </button>
              ))}
            </fieldset>
            <LangSwitch value={cv.lang} onChange={(lang) => patch(cv.id, { lang })} />
          </div>
          <div className={x.proofPaper}>
            <Sheet cv={cv} />
          </div>
        </div>
      </div>
    );
  } else if (current && page === 'score') {
    const cv = current;
    const all = checks(cv);
    const value = scoreOf(cv);
    const missing = all.filter((c) => !c.ok).sort((a, b) => b.points - a.points);
    content = (
      <div className={x.narrow}>
        <h1>اكتمال السيرة</h1>
        <p className={x.scoreTop}>
          <strong className={x.num}>{value}</strong>
          <span>
            من <span className={x.num}>100</span>، {verdict(value)}. تحقق <span className={x.num}>{all.length - missing.length}</span> من <span className={x.num}>{all.length}</span> بنود.
          </span>
        </p>
        {missing.length > 0 ? (
          <>
            <h2>البنود الناقصة</h2>
            <ul className={x.tips}>
              {missing.map((c) => (
                <li key={c.title}>
                  <div>
                    <strong>{c.title}</strong>
                    <p>{c.tip}</p>
                  </div>
                  <Link
                    to={href('editor', cv.id)}
                    go={() => {
                      setSection(c.section);
                      setMobileView('form');
                      go('editor', cv.id);
                    }}
                    className={x.btn}
                  >
                    أكمل
                  </Link>
                  <b className={x.num}>+{c.points}</b>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className={x.empty}>كل البنود متحققة. راجع الورقة قبل إرسالها.</p>
        )}
        <section className={x.match} aria-labelledby="sira-ad">
          <h2 id="sira-ad">مطابقة الإعلان الوظيفي</h2>
          <label className={x.field}>
            <span>الصق نص الإعلان</span>
            <textarea className={x.input} rows={5} dir="auto" value={ad} onChange={(e) => setAd(e.target.value)} />
          </label>
          {ad.trim() &&
            (() => {
              const m = matchAd(cv, ad);
              return m.found.length + m.missing.length === 0 ? (
                <p role="status">لا توجد كلمات من القائمة في هذا النص. الصق قسم المتطلبات والمهارات.</p>
              ) : (
                <div className={x.matchCols}>
                  <div>
                    <h3>مذكور في سيرتك ({m.found.length})</h3>
                    <ul className={x.words}>
                      {m.found.map((w) => (
                        <li key={w}>
                          <Icon name="check" size={14} />
                          <bdi>{w}</bdi>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h3>مطلوب وغير مذكور ({m.missing.length})</h3>
                    <ul className={x.words}>
                      {m.missing.map((w) => (
                        <li key={w}>
                          <bdi>{w}</bdi>
                          <button
                            type="button"
                            className={x.textBtn}
                            aria-label={`أضف ${w} للمهارات`}
                            onClick={() => {
                              patch(cv.id, { skills: [...cv.skills, entry(w)], hidden: cv.hidden.filter((h) => h !== 'skills') });
                              say(`أُضيفت للمهارات: ${w}`);
                            }}
                          >
                            أضفه للمهارات
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              );
            })()}
        </section>
        {missing.length < all.length && (
          <>
            <h2>المتحقق</h2>
            <ul className={x.done}>
              {all
                .filter((c) => c.ok)
                .map((c) => (
                  <li key={c.title}>
                    <Icon name="check" size={16} />
                    {c.title}
                  </li>
                ))}
            </ul>
          </>
        )}
      </div>
    );
  } else if (current && page === 'preview') {
    const cv = current;
    const copy = () => {
      if (!navigator.clipboard) {
        say('انسخ من الورقة يدوياً، المتصفح لا يتيح النسخ', 'err');
        return;
      }
      navigator.clipboard.writeText(cvText(cv)).then(
        () => say('نُسخ نص السيرة'),
        () => say('اسمح بالوصول للحافظة ثم أعد المحاولة', 'err'),
      );
    };
    content = (
      <div className={x.proof}>
        <div className={x.toolbar}>
          <h1>{cv.label}</h1>
          <LangSwitch value={cv.lang} onChange={(lang) => patch(cv.id, { lang })} />
          <button className={x.btnPrimary} onClick={() => window.print()}>
            <Icon name="doc" size={16} />
            حفظ PDF / طباعة
          </button>
          <button className={x.btn} onClick={copy}>
            <Icon name="copy" size={16} />
            انسخ النص
          </button>
        </div>
        <div className={x.proofPaper}>
          <Sheet cv={cv} onOverflow={setOver} />
        </div>
        {over && (
          <p className={x.warnNote} role="status">
            <Icon name="alert" size={16} />
            المحتوى يتجاوز صفحة واحدة، وسيُطبع الباقي في صفحة ثانية
          </p>
        )}
        <p className={x.note}>تغيير اللغة يقلب اتجاه الورقة والعناوين، ولا يترجم ما كتبته.</p>
        {createPortal(
          <div className={`${x.theme} ${x.printRoot}`} data-sira-print dir="rtl">
            <style>{'@page { size: A4; margin: 10mm 0 0; } @page :first { margin: 0; }'}</style>
            <Sheet cv={cv} />
          </div>,
          document.body,
        )}
      </div>
    );
  }

  const nav: { id: Page; label: string }[] = [
    { id: 'cvs', label: 'سيرك' },
    { id: 'editor', label: 'المحرر' },
    { id: 'design', label: 'القوالب' },
    { id: 'score', label: 'الاكتمال' },
    { id: 'preview', label: 'المعاينة' },
  ];

  return (
    <div className={x.theme}>
      <header className={x.top}>
        <span className={x.brand}>
          سيرة
        </span>
        <nav aria-label="أقسام سيرة">
          {nav.map((n) => {
            const target = n.id === 'cvs' ? undefined : current?.id;
            return (
              <Link key={n.id} to={href(n.id, target)} go={() => go(n.id, target)} current={page === n.id}>
                {n.label}
              </Link>
            );
          })}
        </nav>
      </header>
      <main key={page}>
        {content}
      </main>
      {gone && (
        <div className={x.snack} role="status">
          <span>{gone.text}</span>
          <button type="button" onClick={restore}>
            تراجع
          </button>
        </div>
      )}
      {toast && (
        <div key={toast.n} className={`${x.toast} ${toast.tone === 'err' ? x.toastErr : ''}`} role="status">
          {toast.text}
        </div>
      )}
    </div>
  );
}
