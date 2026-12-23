import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import '@fontsource/noto-naskh-arabic/700.css';
import { useEffect, useId, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { Icon } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Empty, gDate, usePending } from '../gulf';
import { Dialog, Link, s, Toast } from '../ui';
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
  { c: '#2563eb', n: 'أزرق' },
  { c: '#0f172a', n: 'كحلي' },
  { c: '#0f766e', n: 'فيروزي داكن' },
  { c: '#7c2d6e', n: 'برقوقي' },
  { c: '#9f3412', n: 'طوبي' },
];
const TEMPLATES: { id: Template; name: string; hint: string }[] = [
  { id: 'classic', name: 'ديوان', hint: 'عمود واحد بعناوين نسخية، للجهات الرسمية والأكاديمية' },
  { id: 'modern', name: 'عمودان', hint: 'المهارات واللغات في عمود جانبي ملوّن' },
  { id: 'band', name: 'ترويسة', hint: 'شريط لوني للاسم وخط زمني للخبرات' },
];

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
    ...blank('مصممة منتجات'),
    id: 'cv-lama',
    updated: addDays(todayIso(), -1),
    template: 'modern',
    name: 'لمى عبدالعزيز الحربي',
    headline: 'مصممة منتجات رقمية',
    email: 'lama@example.com',
    phone: '0551234870',
    city: 'الرياض',
    summary: 'أصمم خدمات رقمية عربية واضحة من البحث مع المستخدمين حتى التسليم للمطورين. أهتم بالنماذج الطويلة وتبسيطها وبأنظمة التصميم التي تعيش بعد إطلاقها.',
    experience: [
      entry('مصممة منتجات أولى', 'استوديو المدار', '2023', '', 'أعدت تصميم رحلة التسجيل فاختُصرت من 9 خطوات إلى 4.\nأسست مكتبة مكونات يستخدمها 3 فرق.'),
      entry('مصممة واجهات', 'شركة رواسي التقنية', '2020', '2023', 'صممت لوحة متابعة الطلبات لفرق العمليات.'),
    ],
    education: [entry('بكالوريوس نظم المعلومات', 'جامعة الواحة الأهلية', '2016', '2020')],
    skills: [entry('بحث المستخدم', '', '', '', '', 4), entry('النماذج التفاعلية', '', '', '', '', 5), entry('أنظمة التصميم', '', '', '', '', 4), entry('HTML وCSS', '', '', '', '', 3)],
    languages: [entry('العربية', '', '', '', '', 5), entry('الإنجليزية', '', '', '', '', 4)],
  },
  {
    ...blank('Operations analyst'),
    id: 'cv-faisal',
    updated: addDays(todayIso(), -6),
    lang: 'en',
    template: 'band',
    accent: '#0f766e',
    name: 'Faisal Alotaibi',
    headline: 'Supply Chain Analyst',
    email: 'faisal@example.com',
    phone: '0509876214',
    city: 'Jeddah',
    summary: 'Analyst focused on stock accuracy and delivery planning across regional warehouses.',
    experience: [entry('Operations Analyst', 'Sahel Logistics House', '2022', '', 'Built a weekly demand sheet used by 4 branches.\nCut urgent transfers by reviewing reorder points.')],
    education: [entry('BSc Industrial Engineering', 'North Coast University', '2017', '2022')],
    skills: [entry('Demand planning', '', '', '', '', 4), entry('Spreadsheets', '', '', '', '', 5)],
    languages: [entry('Arabic', '', '', '', '', 5), entry('English', '', '', '', '', 4)],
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
  const noted = cv.experience.filter((e) => e.note.trim()).length;
  return [
    { ok: !!cv.name.trim() && !!cv.headline.trim(), points: 10, title: 'الاسم والمسمى الوظيفي', tip: 'اكتب اسمك والمسمى الذي تتقدم إليه.', section: 'profile' },
    { ok: emailOk && /^05\d{8}$/.test(cv.phone), points: 15, title: 'وسيلتا تواصل صحيحتان', tip: 'أضف بريداً صحيحاً ورقم جوال يبدأ بـ 05.', section: 'profile' },
    { ok: !!cv.city.trim(), points: 5, title: 'المدينة', tip: 'أضف مدينتك ليعرف صاحب العمل مكانك.', section: 'profile' },
    { ok: words >= 15 && words <= 60, points: 15, title: 'ملخص من 15 إلى 60 كلمة', tip: `الملخص الآن ${words} كلمة. قل ما تتقنه وما تبحث عنه.`, section: 'profile' },
    { ok: cv.experience.length >= 2, points: 15, title: 'خبرتان على الأقل', tip: 'التدريب التعاوني والعمل التطوعي يُحتسبان خبرة.', section: 'experience' },
    { ok: cv.experience.length > 0 && noted === cv.experience.length, points: 10, title: 'وصف لكل خبرة', tip: 'اكتب سطراً أو سطرين عن أثر عملك في كل وظيفة.', section: 'experience' },
    { ok: /\d/.test(cv.experience.map((e) => e.note).join(' ')), points: 10, title: 'إنجاز بالأرقام', tip: 'مثال: خفّضت وقت التسليم من 5 أيام إلى 3.', section: 'experience' },
    { ok: cv.education.length >= 1, points: 8, title: 'مؤهل تعليمي', tip: 'أضف آخر مؤهل حصلت عليه.', section: 'education' },
    { ok: cv.skills.length >= 4, points: 7, title: 'أربع مهارات', tip: 'اختر المهارات المطلوبة في الإعلان الوظيفي.', section: 'skills' },
    { ok: cv.languages.length >= 2, points: 5, title: 'لغتان', tip: 'أضف اللغات ومستوى كل منها.', section: 'languages' },
  ];
}
const scoreOf = (cv: Cv) => checks(cv).reduce((a, c) => a + (c.ok ? c.points : 0), 0);
const verdict = (n: number) => (n >= 90 ? 'جاهزة للإرسال' : n >= 60 ? 'جيدة وتحتاج لمسات' : 'ناقصة');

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
  const contact = [cv.email, cv.phone, cv.city].filter(Boolean);

  const block = (k: ListKey) => (
    <section key={k} className={x.sec}>
      <h3>{SECTION[k][cv.lang]}</h3>
      {k === 'experience' || k === 'education' ? (
        <ul className={x.entries}>
          {cv[k].map((e) => (
            <li key={e.id} className={e.id === highlight ? x.live : undefined}>
              <div className={x.entryHead}>
                <strong>{e.title || (en ? 'Title' : 'المسمى')}</strong>
                <span>{e.from && `${e.from} - ${e.to || (en ? 'Present' : 'الآن')}`}</span>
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
              {k === 'languages' ? (
                <small>{(en ? LEVELS_EN : LEVELS)[e.level - 1]}</small>
              ) : (
                <span className={x.meter} role="img" aria-label={`${(en ? LEVELS_EN : LEVELS)[e.level - 1]}`}>
                  <i style={{ width: `${e.level * 20}%` }} />
                </span>
              )}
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

function LangSwitch({ value, onChange }: { value: Lang; onChange: (l: Lang) => void }) {
  return (
    <div className={s.segmented} role="group" aria-label="اتجاه المعاينة">
      <button type="button" aria-pressed={value === 'ar'} onClick={() => onChange('ar')}>
        عربي
      </button>
      <button type="button" aria-pressed={value === 'en'} onClick={() => onChange('en')}>
        English
      </button>
    </div>
  );
}

function Field({ label, value, onChange, error, ltr, area, type = 'text' }: { label: string; value: string; onChange: (v: string) => void; error?: string; ltr?: boolean; area?: boolean; type?: string }) {
  const id = useId();
  const shared = {
    id,
    className: s.input,
    value,
    dir: ltr ? 'ltr' : 'auto',
    'aria-invalid': !!error,
    'aria-describedby': error ? `${id}-err` : undefined,
    onChange: (e: { target: { value: string } }) => onChange(e.target.value),
  };
  return (
    <label className={`${s.field} ${area ? x.wide : ''}`} htmlFor={id}>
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
    title: draft.title.trim() ? '' : 'هذا الحقل مطلوب',
    place: dated && !draft.place.trim() ? 'اكتب اسم الجهة' : '',
    from: dated && !year(draft.from) ? 'سنة من 4 أرقام' : '',
    to: dated && draft.to && (!year(draft.to) || draft.to < draft.from) ? 'سنة لا تسبق البداية' : '',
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
      <div className={s.formGrid}>
        <Field label={titles[kind]} value={draft.title} onChange={(title) => set({ title })} error={tried ? errors.title : ''} />
        {dated ? (
          <>
            <Field label={kind === 'experience' ? 'جهة العمل' : 'الجهة التعليمية'} value={draft.place} onChange={(place) => set({ place })} error={tried ? errors.place : ''} />
            <Field label="من سنة" ltr value={draft.from} onChange={(from) => set({ from })} error={tried ? errors.from : ''} />
            <Field label="إلى سنة (فارغ = حتى الآن)" ltr value={draft.to} onChange={(to) => set({ to })} error={tried ? errors.to : ''} />
            <Field label="الإنجازات، سطر لكل إنجاز" area value={draft.note} onChange={(note) => set({ note })} />
          </>
        ) : (
          <label className={s.field}>
            <span>المستوى</span>
            <select className={s.input} value={draft.level} onChange={(e) => set({ level: Number(e.target.value) })}>
              {LEVELS.map((l, i) => (
                <option key={l} value={i + 1}>
                  {l}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <div className={s.row}>
        <button className={s.btnPrimary} disabled={pending}>
          {pending ? 'جارٍ الحفظ' : 'احفظ'}
        </button>
        <button type="button" className={s.btn} onClick={onCancel} disabled={pending}>
          إلغاء
        </button>
      </div>
    </form>
  );
}

function Ring({ value, size = 56 }: { value: number; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" role="img" aria-label={`اكتمال السيرة ${value} من 100`} className={x.ring}>
      <circle cx="20" cy="20" r="17" className={x.ringBg} />
      <circle cx="20" cy="20" r="17" pathLength="100" strokeDasharray={`${value} 100`} className={x.ringFg} transform="rotate(-90 20 20)" />
      <text x="20" y="24" textAnchor="middle">
        {value}
      </text>
    </svg>
  );
}

export default function Sira() {
  const { page, param, go, href } = useRoute<Page>('sira', PAGES, 'cvs');
  const [cvs, setCvs] = usePersisted<Cv[]>('sira:cvs', seed);
  const [toast, say] = useToast();
  const [section, setSection] = useState<SectionKey>('profile');
  const [draft, setDraft] = useState<{ cv: string; kind: ListKey; entry: Entry } | null>(null);
  const [removed, setRemoved] = useState<{ cv: string; kind: ListKey; entry: Entry; index: number } | null>(null);
  const [doomed, setDoomed] = useState<Cv | null>(null);
  const [mobileView, setMobileView] = useState<'form' | 'paper'>('form');
  const [over, setOver] = useState(false);
  const [query, setQuery] = useState('');
  const [newName, setNewName] = useState('');
  const [newError, setNewError] = useState('');
  const [creating, create] = usePending();

  const current = param ? cvs.find((c) => c.id === param) : cvs[0];
  const titles: Record<Page, string> = { cvs: 'سيرتي', editor: 'المحرر', design: 'القوالب', score: 'الاكتمال', preview: 'المعاينة' };
  useTitle(`${titles[page]} — سيرة`);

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
      say('أنشئت السيرة، ابدأ ببياناتك');
    });
  };

  const duplicate = (cv: Cv) => {
    setCvs((l) => [{ ...cv, id: `cv-${uid()}`, label: `${cv.label} (نسخة)`, updated: todayIso() }, ...l]);
    say('نُسخت السيرة');
  };

  const list = cvs.filter((c) => `${c.label} ${c.name}`.toLowerCase().includes(query.trim().toLowerCase()));

  const home = (
    <div className={x.home}>
      <header className={x.hero}>
        <div>
          <h1>ورقتك تكتمل وأنت تكتب</h1>
          <p>أنشئ سيرة بالعربية أو الإنجليزية، ورتّب أقسامها، وشاهد صفحة A4 كما ستُسلّم.</p>
          <form className={x.newForm} onSubmit={submitNew} noValidate>
            <label className={s.grow}>
              <span className={x.sr}>اسم السيرة الجديدة</span>
              <input
                className={s.input}
                placeholder="مثال: محاسب أول"
                value={newName}
                aria-invalid={!!newError}
                onChange={(e) => {
                  setNewName(e.target.value);
                  setNewError('');
                }}
              />
            </label>
            <button className={s.btnPrimary} disabled={creating}>
              <Icon name="plus" size={18} />
              {creating ? 'جارٍ الإنشاء' : 'سيرة جديدة'}
            </button>
          </form>
          {newError && (
            <p className={x.err} role="alert">
              {newError}
            </p>
          )}
        </div>
        {cvs[0] && (
          <div className={x.heroPaper} aria-hidden="true">
            <Sheet cv={cvs[0]} />
          </div>
        )}
      </header>
      <section aria-labelledby="sira-mine">
        <div className={s.spread}>
          <h2 id="sira-mine">سيرك المحفوظة</h2>
          <label>
            <span className={x.sr}>ابحث في سيرك</span>
            <input className={s.input} type="search" placeholder="ابحث بالاسم" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
        </div>
        {cvs.length === 0 ? (
          <Empty icon="doc" title="لا توجد سيرة بعد" hint="اكتب اسماً في الأعلى لإنشاء أول سيرة." />
        ) : list.length === 0 ? (
          <Empty
            icon="search"
            title="لا نتائج لهذا البحث"
            action={
              <button className={s.btn} onClick={() => setQuery('')}>
                امسح البحث
              </button>
            }
          />
        ) : (
          <ul className={x.shelf}>
            {list.map((cv) => (
              <li key={cv.id} className={x.card}>
                <Link to={href('editor', cv.id)} go={() => go('editor', cv.id)} className={x.thumb}>
                  <span className={x.sr}>حرّر {cv.label}</span>
                  <div aria-hidden="true">
                    <Sheet cv={cv} />
                  </div>
                </Link>
                <div className={x.cardInfo}>
                  <div>
                    <strong>{cv.label}</strong>
                    <small>عُدّلت {gDate(cv.updated)}</small>
                  </div>
                  <Link to={href('score', cv.id)} go={() => go('score', cv.id)}>
                    <Ring value={scoreOf(cv)} size={46} />
                  </Link>
                </div>
                <div className={s.row}>
                  <Link to={href('preview', cv.id)} go={() => go('preview', cv.id)} className={s.btn}>
                    <Icon name="eye" size={16} />
                    معاينة
                  </Link>
                  <button className={s.btn} onClick={() => duplicate(cv)} aria-label={`انسخ ${cv.label}`}>
                    <Icon name="copy" size={16} />
                  </button>
                  <button className={s.btn} onClick={() => setDoomed(cv)} aria-label={`احذف ${cv.label}`}>
                    <Icon name="trash" size={16} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );

  let content: ReactNode = home;

  if (page !== 'cvs' && !current) {
    content = (
      <div className={x.narrow}>
        <h1>السيرة غير موجودة</h1>
        <Empty
          icon="doc"
          title="ربما حُذفت هذه السيرة"
          action={
            <Link to={href('cvs')} go={() => go('cvs')} className={s.btnPrimary}>
              العودة إلى سيرك
            </Link>
          }
        />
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
      patch(cv.id, { [editing.kind]: shown[editing.kind] });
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
    const phoneError = cv.phone && !/^05\d{8}$/.test(cv.phone) ? 'رقم من 10 خانات يبدأ بـ 05' : '';
    const sections: SectionKey[] = ['profile', ...cv.order];

    content = (
      <div className={x.studio}>
        <div className={x.mobileSwitch}>
          <div className={s.segmented} role="group" aria-label="طريقة العرض">
            <button aria-pressed={mobileView === 'form'} onClick={() => setMobileView('form')}>
              التحرير
            </button>
            <button aria-pressed={mobileView === 'paper'} onClick={() => setMobileView('paper')}>
              الورقة
            </button>
          </div>
        </div>
        <div className={`${x.panel} ${mobileView === 'paper' ? x.off : ''}`}>
          <div className={s.spread}>
            <h1>{cv.label}</h1>
            <Link to={href('score', cv.id)} go={() => go('score', cv.id)} className={x.scoreLink}>
              <Ring value={scoreOf(cv)} size={48} />
              <span>{verdict(scoreOf(cv))}</span>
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
                    {k !== 'profile' && <small>{off ? 'مخفي' : <span className={s.num}>{cv[k].length}</span>}</small>}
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
            <div className={s.formGrid}>
              <Field label="الاسم الكامل" value={cv.name} onChange={(name) => patch(cv.id, { name })} error={cv.name.trim() ? '' : 'الاسم مطلوب'} />
              <Field label="المسمى الوظيفي" value={cv.headline} onChange={(headline) => patch(cv.id, { headline })} />
              <Field label="البريد الإلكتروني" type="email" ltr value={cv.email} onChange={(email) => patch(cv.id, { email })} error={emailError} />
              <Field label="رقم الجوال" type="tel" ltr value={cv.phone} onChange={(phone) => patch(cv.id, { phone })} error={phoneError} />
              <Field label="المدينة" value={cv.city} onChange={(city) => patch(cv.id, { city })} />
              <Field label="الملخص المهني" area value={cv.summary} onChange={(summary) => patch(cv.id, { summary })} />
            </div>
          ) : (
            <div className={s.stack}>
              {removed && removed.cv === cv.id && removed.kind === section && (
                <div className={x.undo} role="status">
                  <span>حُذف «{removed.entry.title}»</span>
                  <button className={s.btn} onClick={undo}>
                    تراجع
                  </button>
                </div>
              )}
              {cv[section].length === 0 && !editing && <Empty icon="plus" title={`قسم ${SECTION[section].ar} فارغ`} hint="لن يظهر على الورقة حتى تضيف عنصراً." />}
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
            <Sheet cv={shown} highlight={editing?.entry.id} onOverflow={setOver} />
          </div>
        </div>
      </div>
    );
  } else if (current && page === 'design') {
    const cv = current;
    content = (
      <div className={x.wrap}>
        <h1>القالب واللون</h1>
        <p className={x.lead}>يتغير شكل «{cv.label}» فوراً ويبقى المحتوى كما هو.</p>
        <div className={x.toolbar}>
          <fieldset className={x.swatches}>
            <legend>لون التمييز</legend>
            {ACCENTS.map((a) => (
              <button key={a.c} aria-pressed={cv.accent === a.c} onClick={() => patch(cv.id, { accent: a.c })}>
                <i style={{ background: a.c }} />
                {a.n}
                {cv.accent === a.c && <Icon name="check" size={14} />}
              </button>
            ))}
          </fieldset>
          <LangSwitch value={cv.lang} onChange={(lang) => patch(cv.id, { lang })} />
        </div>
        <ul className={x.templates}>
          {TEMPLATES.map((t) => (
            <li key={t.id} className={cv.template === t.id ? x.picked : undefined}>
              <div className={x.tplPaper} aria-hidden="true">
                <Sheet cv={{ ...cv, template: t.id }} />
              </div>
              <h2>{t.name}</h2>
              <p>{t.hint}</p>
              <button
                className={cv.template === t.id ? s.btnPrimary : s.btn}
                aria-pressed={cv.template === t.id}
                onClick={() => {
                  patch(cv.id, { template: t.id });
                  say(`طُبّق قالب ${t.name}`);
                }}
              >
                {cv.template === t.id ? 'القالب الحالي' : 'استخدم القالب'}
              </button>
            </li>
          ))}
        </ul>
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
        <div className={x.scoreTop}>
          <Ring value={value} size={140} />
          <div>
            <strong>{verdict(value)}</strong>
            <p>
              <span className={s.num}>{all.length - missing.length}</span> من <span className={s.num}>{all.length}</span> معايير متحققة في «{cv.label}». الدرجة مؤشر على الاكتمال فقط ولا تضمن قبولاً.
            </p>
          </div>
        </div>
        {missing.length > 0 ? (
          <>
            <h2>ما ينقص، الأعلى أثراً أولاً</h2>
            <ul className={x.tips}>
              {missing.map((c) => (
                <li key={c.title}>
                  <b className={s.num}>+{c.points}</b>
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
                    className={s.btn}
                  >
                    أكمل
                  </Link>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <Empty icon="award" title="اكتملت كل المعايير" hint="راجع الورقة مرة أخيرة قبل إرسالها." />
        )}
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
      const lines = [cv.name, cv.headline, [cv.email, cv.phone, cv.city].join(' | '), cv.summary];
      cv.order
        .filter((k) => !cv.hidden.includes(k) && cv[k].length)
        .forEach((k) => {
          lines.push('', SECTION[k][cv.lang], ...cv[k].map((e) => [e.title, e.place, e.from && `${e.from} - ${e.to || (cv.lang === 'en' ? 'Present' : 'الآن')}`, e.note].filter(Boolean).join(' | ')));
        });
      if (!navigator.clipboard) {
        say('تعذر النسخ في هذا المتصفح', 'err');
        return;
      }
      navigator.clipboard.writeText(lines.join('\n')).then(
        () => say('نُسخ نص السيرة'),
        () => say('تعذر النسخ، حاول مرة أخرى', 'err'),
      );
    };
    content = (
      <div className={x.proof}>
        <div className={x.toolbar}>
          <h1>{cv.label}</h1>
          <LangSwitch value={cv.lang} onChange={(lang) => patch(cv.id, { lang })} />
          <button className={s.btnPrimary} onClick={copy}>
            <Icon name="copy" size={16} />
            انسخ النص
          </button>
        </div>
        <p className={x.lead}>تبديل الاتجاه يترجم عناوين الأقسام، أما النص الذي كتبته فيبقى كما هو.</p>
        <div className={x.proofPaper}>
          <Sheet cv={cv} />
        </div>
      </div>
    );
  }

  const nav: { id: Page; label: string }[] = [
    { id: 'cvs', label: 'سيرتي' },
    { id: 'editor', label: 'المحرر' },
    { id: 'design', label: 'القوالب' },
    { id: 'score', label: 'الاكتمال' },
    { id: 'preview', label: 'المعاينة' },
  ];

  return (
    <div className={x.theme}>
      <header className={x.top}>
        <span className={x.brand}>
          <i aria-hidden="true" />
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
      <main key={page} className={s.enter}>
        {content}
      </main>
      {doomed && (
        <Dialog title="حذف السيرة" onClose={() => setDoomed(null)}>
          <p>ستُحذف «{doomed.label}» بكل أقسامها ولا يمكن استرجاعها.</p>
          <div className={s.row}>
            <button
              className={s.btnDanger}
              onClick={() => {
                setCvs((l) => l.filter((c) => c.id !== doomed.id));
                setDoomed(null);
                say('حُذفت السيرة');
              }}
            >
              احذف
            </button>
            <button className={s.btn} onClick={() => setDoomed(null)}>
              إلغاء
            </button>
          </div>
        </Dialog>
      )}
      <Toast toast={toast} />
    </div>
  );
}
