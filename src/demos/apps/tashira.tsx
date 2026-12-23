import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import '@fontsource/reem-kufi/600.css';
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { Icon } from '../icons';
import { addDays, daysBetween, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';
import { Empty, gDate, sar, timeLabel } from '../gulf';
import x from './tashira.module.css';

/* ───────── البيانات ───────── */
const pages = ['home', 'apply', 'track', 'fees'] as const;
type Page = (typeof pages)[number];
const pageNames: Record<Page, string> = { home: 'الوجهات', apply: 'طلب جديد', track: 'تتبّع الطلبات', fees: 'الرسوم' };

type Kind = 'tourism' | 'business' | 'study';
const kindNames: Record<Kind, string> = { tourism: 'سياحية', business: 'أعمال', study: 'دراسية' };
const kinds: Kind[] = ['tourism', 'business', 'study'];

interface Destination {
  id: string;
  name: string;
  code: string;
  note: string;
  days: number;
  stay: Record<Kind, string>;
  fee: Record<Kind, number>;
  stamp: 'round' | 'box' | 'oval';
}

const destinations: Destination[] = [
  { id: 'marjan', name: 'جزر المرجان', code: 'MRJ', note: 'أرخبيل دافئ للعطلات القصيرة', days: 5, stay: { tourism: '30 يوماً', business: '14 يوماً', study: '6 أشهر' }, fee: { tourism: 220, business: 340, study: 610 }, stamp: 'round' },
  { id: 'sanawbar', name: 'مملكة الصنوبر', code: 'SNB', note: 'جبال وغابات ومدن جامعية', days: 12, stay: { tourism: '60 يوماً', business: '90 يوماً', study: 'سنة دراسية' }, fee: { tourism: 390, business: 520, study: 880 }, stamp: 'box' },
  { id: 'shamal', name: 'اتحاد الشمال', code: 'NTH', note: 'مؤتمرات ومعارض على مدار السنة', days: 15, stay: { tourism: '45 يوماً', business: '90 يوماً', study: 'سنة دراسية' }, fee: { tourism: 450, business: 560, study: 940 }, stamp: 'oval' },
  { id: 'tilal', name: 'جمهورية التلال', code: 'TLL', note: 'مزارع وقرى تاريخية هادئة', days: 7, stay: { tourism: '30 يوماً', business: '30 يوماً', study: '9 أشهر' }, fee: { tourism: 180, business: 260, study: 520 }, stamp: 'round' },
];
const findDest = (id: string) => destinations.find((d) => d.id === id);

interface Doc {
  id: string;
  name: string;
  hint: string;
}
const baseDocs: Doc[] = [
  { id: 'passport', name: 'صورة صفحة البيانات في الجواز', hint: 'صفحة الصورة كاملة دون انعكاس' },
  { id: 'photo', name: 'صورة شخصية بخلفية بيضاء', hint: 'حديثة، مقاس 4×6' },
  { id: 'bank', name: 'كشف حساب لآخر 3 أشهر', hint: 'باسم مقدّم الطلب' },
];
const kindDocs: Record<Kind, Doc[]> = {
  tourism: [{ id: 'booking', name: 'حجز الإقامة والعودة', hint: 'حجز مبدئي يكفي' }],
  business: [
    { id: 'invite', name: 'خطاب دعوة من الجهة المستضيفة', hint: 'يذكر مدة الزيارة وغرضها' },
    { id: 'work', name: 'خطاب تعريف من جهة العمل', hint: 'يذكر المسمى الوظيفي' },
  ],
  study: [
    { id: 'admission', name: 'خطاب القبول الدراسي', hint: 'يذكر تاريخ بدء الدراسة' },
    { id: 'cert', name: 'آخر مؤهل دراسي', hint: 'نسخة مترجمة' },
  ],
};
const docsFor = (k: Kind) => [...baseDocs, ...kindDocs[k]];

const SERVICE_FEE = 120;
const extras = [
  { id: 'express', name: 'معالجة مستعجلة', hint: 'تختصر مدة المعالجة إلى النصف تقريباً', price: 250 },
  { id: 'courier', name: 'توصيل الجواز إلى العنوان', hint: 'خلال يومي عمل بعد الجاهزية', price: 60 },
  { id: 'sms', name: 'تنبيهات برسائل نصية', hint: 'رسالة عند كل مرحلة', price: 15 },
];

function quote(dest: Destination, kind: Kind, chosen: string[], travelers = 1) {
  const visa = dest.fee[kind] * travelers;
  const service = SERVICE_FEE * travelers;
  const add = extras.filter((e) => chosen.includes(e.id)).map((e) => ({ name: e.name, amount: e.price * (e.id === 'courier' ? 1 : travelers) }));
  const taxable = service + add.reduce((a, b) => a + b.amount, 0);
  const vat = Math.round(taxable * 15) / 100;
  return { visa, service, add, vat, total: visa + taxable + vat };
}
const processingDays = (dest: Destination, chosen: string[]) => (chosen.includes('express') ? Math.ceil(dest.days / 2) : dest.days);

const centers = ['الرياض، حي العليا', 'جدة، حي الروضة', 'الدمام، حي الشاطئ'];
const slotMinutes = [540, 600, 660, 780, 840, 930];
const workdays = () => {
  const list: string[] = [];
  for (let i = 1; list.length < 8; i++) {
    const d = addDays(todayIso(), i);
    const wd = new Date(`${d}T12:00:00`).getDay();
    if (wd !== 5 && wd !== 6) list.push(d);
  }
  return list;
};
const hash = (t: string) => [...t].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9973, 7);
const slotBusy = (center: string, date: string, time: number) => hash(center + date + time) % 4 === 0;

interface Person {
  name: string;
  phone: string;
  email: string;
  birth: string;
  passport: string;
  expiry: string;
  travel: string;
}
const fields: (keyof Person)[] = ['name', 'phone', 'email', 'birth', 'passport', 'expiry', 'travel'];
const emptyPerson: Person = { name: '', phone: '', email: '', birth: '', passport: '', expiry: '', travel: '' };

function validate(p: Person, minLead: number) {
  const e: Partial<Record<keyof Person, string>> = {};
  const today = todayIso();
  if (p.name.trim().split(/\s+/).length < 3) e.name = 'اكتب الاسم الثلاثي كما في الجواز.';
  if (!/^05\d{8}$/.test(p.phone)) e.phone = 'رقم جوال من 10 أرقام يبدأ بـ 05.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email)) e.email = 'أدخل بريداً مثل name@example.com.';
  if (!p.birth || p.birth >= today) e.birth = 'اختر تاريخ ميلاد سابقاً لليوم.';
  if (!/^[A-Z]\d{8}$/.test(p.passport)) e.passport = 'حرف إنجليزي يليه 8 أرقام، مثل K12345678.';
  if (!p.travel) e.travel = 'اختر تاريخ السفر.';
  else if (daysBetween(today, p.travel) < minLead) e.travel = `أقرب تاريخ سفر ممكن هو ${gDate(addDays(today, minLead))}.`;
  if (!p.expiry) e.expiry = 'أدخل تاريخ انتهاء الجواز.';
  else if (p.travel && daysBetween(p.travel, p.expiry) < 180) e.expiry = `يجب أن يبقى الجواز صالحاً 6 أشهر بعد السفر، أي حتى ${gDate(addDays(p.travel, 180), { day: 'numeric', month: 'long', year: 'numeric' })} على الأقل.`;
  return e;
}

interface Draft {
  dest: string;
  kind: Kind;
  step: number;
  person: Person;
  docs: Record<string, string>;
  center: string;
  date: string;
  time: number;
  extras: string[];
}
const emptyDraft: Draft = { dest: 'marjan', kind: 'tourism', step: 0, person: emptyPerson, docs: {}, center: centers[0], date: '', time: 0, extras: [] };

interface Application {
  id: string;
  name: string;
  dest: string;
  kind: Kind;
  created: string;
  travel: string;
  center: string;
  date: string;
  time: number;
  total: number;
  days: number;
  stage: number;
  cancelled: boolean;
}
const stages = [
  { name: 'استُلم الطلب', mark: 'استلام', text: 'وصلتنا بياناتك ومستنداتك.' },
  { name: 'حضور الموعد', mark: 'حضور', text: 'تسليم الجواز والبصمة في المركز.' },
  { name: 'قيد المراجعة', mark: 'مراجعة', text: 'الملف لدى جهة القرار.' },
  { name: 'صدر القرار', mark: 'قرار', text: 'صدرت التأشيرة على الجواز.' },
  { name: 'الجواز جاهز', mark: 'جاهز', text: 'استلم الجواز من المركز.' },
];

const seedApps = (): Application[] => [
  { id: 'TS-48213', name: 'نورة سعد القحطاني', dest: 'sanawbar', kind: 'study', created: addDays(todayIso(), -9), travel: addDays(todayIso(), 34), center: centers[0], date: addDays(todayIso(), -6), time: 600, total: 1018, days: 12, stage: 2, cancelled: false },
  { id: 'TS-47730', name: 'فيصل ماجد العتيبي', dest: 'marjan', kind: 'tourism', created: addDays(todayIso(), -21), travel: addDays(todayIso(), 6), center: centers[1], date: addDays(todayIso(), -18), time: 780, total: 358, days: 5, stage: 4, cancelled: false },
];

/* ───────── الأختام ───────── */
function Stamp({ top, main, bottom, shape, ink = 'navy', press }: { top: string; main: string; bottom: string; shape: Destination['stamp']; ink?: 'navy' | 'teal' | 'red'; press?: boolean }) {
  return (
    <svg className={`${x.stamp} ${x[ink]} ${press ? x.press : ''}`} viewBox="0 0 160 160" aria-hidden="true">
      {shape === 'round' && (
        <>
          <circle cx="80" cy="80" r="72" strokeWidth="4" />
          <circle cx="80" cy="80" r="63" strokeWidth="1.5" strokeDasharray="3 4" />
        </>
      )}
      {shape === 'box' && (
        <>
          <rect x="10" y="22" width="140" height="116" rx="10" strokeWidth="4" />
          <rect x="18" y="30" width="124" height="100" rx="5" strokeWidth="1.5" />
        </>
      )}
      {shape === 'oval' && (
        <>
          <ellipse cx="80" cy="80" rx="75" ry="58" strokeWidth="4" />
          <ellipse cx="80" cy="80" rx="66" ry="49" strokeWidth="1.5" />
        </>
      )}
      <path d="M34 62h92M34 102h92" strokeWidth="1.5" />
      <text x="80" y="52" fontSize="13">{top}</text>
      <text x="80" y="90" fontSize={main.length > 9 ? 18 : 25} className={x.stampMain}>{main}</text>
      <text x="80" y="120" fontSize="13" direction="ltr">{bottom}</text>
    </svg>
  );
}

function NotFound({ to, go, text }: { to: string; go: () => void; text: string }) {
  return (
    <div className={x.wrap}>
      <h1 className={x.title}>لم نعثر على الصفحة</h1>
      <Empty icon="search" title={text} action={<Link to={to} go={go} className={`${s.btn} ${s.btnPrimary}`}>العودة إلى القائمة</Link>} />
    </div>
  );
}

/* ───────── الرئيسية: الوجهة ونوع التأشيرة ───────── */
function Home({ selected, kind, onKind, href, pick, start }: { selected: Destination; kind: Kind; onKind: (k: Kind) => void; href: (id: string) => string; pick: (id: string) => void; start: () => void }) {
  const [query, setQuery] = useState('');
  const list = destinations.filter((d) => (d.name + d.note).includes(query.trim()));
  const q = quote(selected, kind, []);
  return (
    <div className={x.wrap}>
      <header className={x.intro}>
        <h1 className={x.title}>اختر وجهتك، ونرتّب لك أوراق التأشيرة</h1>
        <p>متطلبات واضحة قبل أن تبدأ، وطلب من أربع خطوات، وتتبّع لكل مرحلة. خدمة وسيطة تجريبية وليست جهة حكومية.</p>
      </header>
      <div className={x.finder}>
        <section aria-label="الوجهات">
          <label className={x.search}>
            <Icon name="search" size={18} />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث عن وجهة" aria-label="ابحث عن وجهة" />
          </label>
          {list.length === 0 ? (
            <Empty icon="search" title="لا توجد وجهة بهذا الاسم" action={<button type="button" className={s.btn} onClick={() => setQuery('')}>مسح البحث</button>} />
          ) : (
            <ul className={x.destList}>
              {list.map((d) => (
                <li key={d.id}>
                  <Link to={href(d.id)} go={() => pick(d.id)} current={d.id === selected.id} className={x.dest}>
                    <span className={x.code} dir="ltr">{d.code}</span>
                    <span>
                      <strong>{d.name}</strong>
                      <small>{d.note}</small>
                    </span>
                    {d.id === selected.id && <Icon name="check" size={18} />}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={x.passport} aria-label={`متطلبات ${selected.name}`}>
          <div className={x.leaf}>
            <h2>{selected.name}</h2>
            <div className={x.kinds} role="group" aria-label="نوع التأشيرة">
              {kinds.map((k) => (
                <button key={k} type="button" aria-pressed={k === kind} onClick={() => onKind(k)}>
                  {kindNames[k]}
                </button>
              ))}
            </div>
            <dl className={x.facts}>
              <div><dt>مدة الإقامة</dt><dd>{selected.stay[kind]}</dd></div>
              <div><dt>المعالجة</dt><dd><span className={s.num}>{selected.days}</span> أيام عمل</dd></div>
              <div><dt>الإجمالي للفرد</dt><dd>{sar(q.total)}</dd></div>
            </dl>
            <div className={x.stampSlot}>
              <Stamp key={selected.id + kind} shape={selected.stamp} top="تأشيرة" main={kindNames[kind]} bottom={selected.code} ink={kind === 'study' ? 'teal' : kind === 'business' ? 'red' : 'navy'} press />
            </div>
          </div>
          <div className={x.leaf}>
            <h3>المستندات المطلوبة</h3>
            <ul className={x.reqs}>
              {docsFor(kind).map((d) => (
                <li key={d.id}>
                  <Icon name="doc" size={18} />
                  <span>{d.name}<small>{d.hint}</small></span>
                </li>
              ))}
            </ul>
            <p className={x.rule}>يشترط أن يبقى الجواز صالحاً 6 أشهر على الأقل بعد تاريخ السفر.</p>
            <button type="button" className={`${s.btn} ${s.btnPrimary} ${x.wide}`} onClick={start}>
              ابدأ الطلب <Icon name="arrowL" size={18} />
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}

/* ───────── خطوات الطلب ───────── */
function Field({ label, error, children, hint }: { label: string; error?: string; children: ReactNode; hint?: string }) {
  return (
    <label className={`${s.field} ${x.field}`}>
      <span>{label}</span>
      {children}
      {error ? <em className={x.err} role="alert">{error}</em> : hint && <small>{hint}</small>}
    </label>
  );
}

function Validity({ travel, expiry }: { travel: string; expiry: string }) {
  if (!travel || !expiry) return null;
  const need = addDays(travel, 180);
  const ok = expiry >= need;
  const spare = daysBetween(need, expiry);
  return (
    <div className={`${x.validity} ${ok ? x.good : x.wrong}`} role="status">
      <Icon name={ok ? 'check' : 'alert'} size={20} />
      <p>
        <strong>{ok ? 'صلاحية الجواز مقبولة' : 'صلاحية الجواز لا تكفي'}</strong>
        {ok ? <>يزيد على الحد المطلوب بمقدار <span className={s.num}>{spare}</span> يوماً.</> : <>ينقصه <span className={s.num}>{-spare}</span> يوماً. جدّد الجواز أو عدّل تاريخ السفر.</>}
      </p>
    </div>
  );
}

function PersonStep({ person, minLead, onChange, onNext }: { person: Person; minLead: number; onChange: (p: Person) => void; onNext: () => void }) {
  const [tried, setTried] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const errors = validate(person, minLead);
  const shown = tried ? errors : {};
  const bind = (k: keyof Person) => ({
    name: k,
    className: s.input,
    value: person[k],
    'aria-invalid': !!shown[k],
    onChange: (e: ChangeEvent<HTMLInputElement>) => {
      const v = e.target.value;
      // حقل التاريخ يقبل سنة من 6 خانات تُسقط حساب التواريخ
      if (e.target.type === 'date' && v.length > 10) return;
      onChange({ ...person, [k]: k === 'passport' ? v.toUpperCase() : v });
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    const first = fields.find((k) => errors[k]);
    if (!first) onNext();
    else form.current?.querySelector<HTMLInputElement>(`input[name="${first}"]`)?.focus();
  };
  return (
    <form ref={form} onSubmit={submit} noValidate>
      <h2>بيانات المسافر</h2>
      <div className={x.grid}>
        <Field label="الاسم كما في الجواز" error={shown.name}><input {...bind('name')} autoComplete="off" placeholder="عبدالله محمد الشهري" /></Field>
        <Field label="رقم الجوال" error={shown.phone}><input {...bind('phone')} inputMode="numeric" dir="ltr" maxLength={10} placeholder="05XXXXXXXX" /></Field>
        <Field label="البريد الإلكتروني" error={shown.email}><input {...bind('email')} type="email" dir="ltr" placeholder="name@example.com" /></Field>
        <Field label="تاريخ الميلاد" error={shown.birth}><input {...bind('birth')} type="date" max={todayIso()} /></Field>
        <Field label="رقم الجواز" error={shown.passport}><input {...bind('passport')} dir="ltr" maxLength={9} placeholder="K12345678" /></Field>
        <Field label="تاريخ السفر" error={shown.travel} hint={`بعد ${minLead} يوماً على الأقل`}><input {...bind('travel')} type="date" min={addDays(todayIso(), minLead)} /></Field>
        <Field label="تاريخ انتهاء الجواز" error={shown.expiry}><input {...bind('expiry')} type="date" /></Field>
      </div>
      <Validity travel={person.travel} expiry={person.expiry} />
      <div className={x.actions}>
        <span />
        <button type="submit" className={`${s.btn} ${s.btnPrimary}`}>متابعة إلى المستندات</button>
      </div>
    </form>
  );
}

function DocsStep({ kind, files, onFile, onBack, onNext }: { kind: Kind; files: Record<string, string>; onFile: (id: string, name: string | null) => void; onBack: () => void; onNext: () => void }) {
  const [progress, setProgress] = useState<Record<string, number>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const timers = useRef(new Map<string, ReturnType<typeof setInterval>>());
  const save = useRef(onFile);
  useEffect(() => {
    save.current = onFile;
  }, [onFile]);
  useEffect(() => {
    const map = timers.current;
    return () => map.forEach(clearInterval);
  }, []);
  const docs = docsFor(kind);
  const done = docs.filter((d) => files[d.id]).length;
  const busy = Object.keys(progress).length > 0;

  const upload = (id: string, name: string) => {
    let value = 0;
    setErrors((e) => ({ ...e, [id]: '' }));
    setProgress((p) => ({ ...p, [id]: 0 }));
    timers.current.set(
      id,
      setInterval(() => {
        value += 12 + (hash(name) % 9);
        if (value < 100) {
          setProgress((p) => ({ ...p, [id]: value }));
          return;
        }
        clearInterval(timers.current.get(id));
        setProgress((p) => {
          const next = { ...p };
          delete next[id];
          return next;
        });
        save.current(id, name);
      }, 180),
    );
  };
  const choose = (id: string, input: HTMLInputElement) => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!/\.(pdf|jpe?g|png)$/i.test(file.name)) setErrors((e) => ({ ...e, [id]: 'الصيغ المقبولة: PDF أو JPG أو PNG.' }));
    else if (file.size > 5 * 1024 * 1024) setErrors((e) => ({ ...e, [id]: 'حجم الملف أكبر من 5 ميغابايت. اختر نسخة أصغر.' }));
    else upload(id, file.name);
  };

  return (
    <div>
      <h2>المستندات</h2>
      <p className={x.lead}>أرفقت <span className={s.num}>{done}</span> من <span className={s.num}>{docs.length}</span>. الملفات لا تغادر متصفحك، ويُحفظ اسمها فقط.</p>
      <ul className={x.docList}>
        {docs.map((d) => {
          const pct = progress[d.id];
          const file = files[d.id];
          return (
            <li key={d.id} className={file ? x.docDone : ''}>
              <span className={x.tick}><Icon name={file ? 'check' : 'doc'} size={20} /></span>
              <div className={x.docBody}>
                <strong>{d.name}</strong>
                {pct !== undefined ? (
                  <div className={x.meter} role="progressbar" aria-label={`رفع ${d.name}`} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><i style={{ transform: `scaleX(${pct / 100})` }} /></div>
                ) : (
                  <small>{file ? <>تم الرفع: <bdi>{file}</bdi></> : d.hint}</small>
                )}
                {errors[d.id] && <em className={x.err} role="alert">{errors[d.id]}</em>}
              </div>
              <div className={x.docActions}>
                {pct !== undefined ? (
                  <span className={s.num}>{pct}%</span>
                ) : file ? (
                  <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => onFile(d.id, null)}>إزالة</button>
                ) : (
                  <>
                    <label className={x.pick}>
                      اختيار ملف
                      <input type="file" accept=".pdf,.jpg,.jpeg,.png" aria-label={`اختيار ملف: ${d.name}`} onChange={(e) => choose(d.id, e.target)} />
                    </label>
                    <button type="button" className={x.textBtn} onClick={() => upload(d.id, `${d.id}-sample.pdf`)}>ملف تجريبي</button>
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <div className={x.actions}>
        <button type="button" className={s.btn} onClick={onBack}><Icon name="arrowR" size={18} /> السابق</button>
        <button type="button" className={`${s.btn} ${s.btnPrimary}`} disabled={done < docs.length || busy} onClick={onNext}>متابعة إلى الموعد</button>
      </div>
    </div>
  );
}

function SlotStep({ draft, apps, onChange, onBack, onNext }: { draft: Draft; apps: Application[]; onChange: (p: Partial<Draft>) => void; onBack: () => void; onNext: () => void }) {
  const days = workdays();
  const date = days.includes(draft.date) ? draft.date : days[0];
  const taken = (t: number) => slotBusy(draft.center, date, t) || apps.some((a) => !a.cancelled && a.center === draft.center && a.date === date && a.time === t);
  const chosen = draft.date === date && draft.time > 0 && !taken(draft.time);
  return (
    <div>
      <h2>موعد التسليم</h2>
      <Field label="المركز">
        <select className={s.input} value={draft.center} onChange={(e) => onChange({ center: e.target.value, time: 0 })}>
          {centers.map((c) => <option key={c}>{c}</option>)}
        </select>
      </Field>
      <div className={x.days} role="group" aria-label="اليوم">
        {days.map((d) => (
          <button key={d} type="button" aria-pressed={d === date} onClick={() => onChange({ date: d, time: 0 })}>
            <small>{gDate(d, { weekday: 'long' })}</small>
            <strong>{gDate(d, { day: 'numeric', month: 'short' })}</strong>
          </button>
        ))}
      </div>
      <div className={x.slots} role="group" aria-label="الوقت">
        {slotMinutes.map((t) => (
          <button key={t} type="button" disabled={taken(t)} aria-pressed={chosen && draft.time === t} onClick={() => onChange({ date, time: t })}>
            {timeLabel(t)}
            {taken(t) && <small>محجوز</small>}
          </button>
        ))}
      </div>
      <div className={x.actions}>
        <button type="button" className={s.btn} onClick={onBack}><Icon name="arrowR" size={18} /> السابق</button>
        <button type="button" className={`${s.btn} ${s.btnPrimary}`} disabled={!chosen} onClick={onNext}>مراجعة الطلب</button>
      </div>
    </div>
  );
}

function QuoteLines({ q }: { q: ReturnType<typeof quote> }) {
  return (
    <dl className={x.quote}>
      <div><dt>رسوم التأشيرة</dt><dd>{sar(q.visa, 2)}</dd></div>
      <div><dt>أتعاب الخدمة</dt><dd>{sar(q.service, 2)}</dd></div>
      {q.add.map((a) => <div key={a.name}><dt>{a.name}</dt><dd>{sar(a.amount, 2)}</dd></div>)}
      <div><dt>ضريبة القيمة المضافة 15% على الخدمات</dt><dd>{sar(q.vat, 2)}</dd></div>
      <div className={x.total}><dt>الإجمالي</dt><dd>{sar(q.total, 2)}</dd></div>
    </dl>
  );
}

function ExtraToggles({ chosen, onChange }: { chosen: string[]; onChange: (v: string[]) => void }) {
  return (
    <fieldset className={x.extras}>
      <legend>خدمات اختيارية</legend>
      {extras.map((e) => (
        <label key={e.id}>
          <input type="checkbox" checked={chosen.includes(e.id)} onChange={(ev) => onChange(ev.target.checked ? [...chosen, e.id] : chosen.filter((i) => i !== e.id))} />
          <span>{e.name}<small>{e.hint}</small></span>
          <b>{sar(e.price)}</b>
        </label>
      ))}
    </fieldset>
  );
}

function ReviewStep({ draft, dest, onChange, onBack, onSubmit }: { draft: Draft; dest: Destination; onChange: (p: Partial<Draft>) => void; onBack: () => void; onSubmit: () => void }) {
  const [agreed, setAgreed] = useState(false);
  const [pending, setPending] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const send = () => {
    setPending(true);
    timer.current = setTimeout(onSubmit, 900);
  };
  const lead = processingDays(dest, draft.extras);
  const tight = daysBetween(draft.date, draft.person.travel) < lead;
  return (
    <div>
      <h2>المراجعة والرسوم</h2>
      <dl className={x.summary}>
        <div><dt>المسافر</dt><dd>{draft.person.name}</dd></div>
        <div><dt>الجواز</dt><dd><bdi>{draft.person.passport}</bdi></dd></div>
        <div><dt>الوجهة</dt><dd>{dest.name}، {kindNames[draft.kind]}</dd></div>
        <div><dt>السفر</dt><dd>{gDate(draft.person.travel)}</dd></div>
        <div><dt>الموعد</dt><dd>{gDate(draft.date)}، {timeLabel(draft.time)}</dd></div>
        <div><dt>المركز</dt><dd>{draft.center}</dd></div>
      </dl>
      {tight && <p className={`${x.validity} ${x.wrong}`} role="alert"><Icon name="alert" size={20} /> المدة بين الموعد والسفر أقل من مدة المعالجة ({lead} أيام). اختر موعداً أبكر أو أضف المعالجة المستعجلة.</p>}
      <ExtraToggles chosen={draft.extras} onChange={(v) => onChange({ extras: v })} />
      <QuoteLines q={quote(dest, draft.kind, draft.extras)} />
      <label className={x.agree}>
        <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
        أقرّ بأن البيانات مطابقة للجواز، وأعلم أن القرار يعود لجهة الإصدار.
      </label>
      <div className={x.actions}>
        <button type="button" className={s.btn} onClick={onBack} disabled={pending}><Icon name="arrowR" size={18} /> السابق</button>
        <button type="button" className={`${s.btn} ${s.btnPrimary}`} disabled={!agreed || tight || pending} onClick={send}>{pending ? 'جارٍ الإرسال…' : 'إرسال الطلب'}</button>
      </div>
      <p className={x.fine}>لا يتم أي دفع حقيقي في هذا النموذج.</p>
    </div>
  );
}

const stepNames = ['البيانات', 'المستندات', 'الموعد', 'المراجعة'];

function Apply({ draft, apps, setDraft, onSubmit, href, go }: { draft: Draft; apps: Application[]; setDraft: (f: (d: Draft) => Draft) => void; onSubmit: () => void; href: string; go: () => void }) {
  const dest = findDest(draft.dest) ?? destinations[0];
  const patch = (p: Partial<Draft>) => setDraft((d) => ({ ...d, ...p }));
  const lead = processingDays(dest, draft.extras) + 2;
  // لا يُسمح بتجاوز خطوة لم تعد بياناتها صالحة (تغيّرت الوجهة أو مضى التاريخ)
  let max = 0;
  if (Object.keys(validate(draft.person, lead)).length === 0) max = 1;
  if (max === 1 && docsFor(draft.kind).every((d) => draft.docs[d.id])) max = 2;
  if (max === 2 && draft.time > 0 && workdays().includes(draft.date)) max = 3;
  const step = Math.min(draft.step, max);
  const to = (n: number) => {
    patch({ step: n });
    document.querySelectorAll('[data-demo-scroll]').forEach((el) => el.scrollTo({ top: 0 }));
  };
  return (
    <div className={x.wrap}>
      <h1 className={x.title}>طلب تأشيرة {kindNames[draft.kind]}</h1>
      <p className={x.lead}>{dest.name}. <Link to={href} go={go} className={x.textLink}>تغيير الوجهة أو النوع</Link></p>
      <ol className={x.steps}>
        {stepNames.map((n, i) => (
          <li key={n}>
            <button type="button" disabled={i > max} aria-current={i === step ? 'step' : undefined} onClick={() => to(i)}>
              <span>{i < max && i !== step ? <Icon name="check" size={16} /> : i + 1}</span>
              {n}
            </button>
          </li>
        ))}
      </ol>
      <div className={x.sheet}>
        {step === 0 && <PersonStep person={draft.person} minLead={lead} onChange={(person) => patch({ person })} onNext={() => to(1)} />}
        {step === 1 && <DocsStep kind={draft.kind} files={draft.docs} onFile={(id, name) => setDraft((d) => { const docs = { ...d.docs }; if (name) docs[id] = name; else delete docs[id]; return { ...d, docs }; })} onBack={() => to(0)} onNext={() => to(2)} />}
        {step === 2 && <SlotStep draft={draft} apps={apps} onChange={patch} onBack={() => to(1)} onNext={() => to(3)} />}
        {step === 3 && <ReviewStep draft={draft} dest={dest} onChange={patch} onBack={() => to(2)} onSubmit={onSubmit} />}
      </div>
    </div>
  );
}

/* ───────── التتبع ───────── */
const statusOf = (a: Application) => (a.cancelled ? 'ملغى' : stages[a.stage].name);

function TrackList({ apps, href, go, newHref, goNew }: { apps: Application[]; href: (id: string) => string; go: (id: string) => void; newHref: string; goNew: () => void }) {
  const [query, setQuery] = useState('');
  const t = query.trim().toLowerCase();
  const list = apps.filter((a) => (a.id + a.name + (findDest(a.dest)?.name ?? '')).toLowerCase().includes(t));
  return (
    <div className={x.wrap}>
      <h1 className={x.title}>طلباتك</h1>
      {apps.length === 0 ? (
        <Empty icon="doc" title="لا توجد طلبات بعد" hint="ابدأ طلباً وستظهر مراحله هنا." action={<Link to={newHref} go={goNew} className={`${s.btn} ${s.btnPrimary}`}>طلب جديد</Link>} />
      ) : (
        <>
          <label className={x.search}>
            <Icon name="search" size={18} />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="رقم الطلب أو الاسم أو الوجهة" aria-label="ابحث في الطلبات" />
          </label>
          {list.length === 0 && <Empty icon="search" title="لا يوجد طلب مطابق" action={<button type="button" className={s.btn} onClick={() => setQuery('')}>مسح البحث</button>} />}
          <ul className={x.tickets}>
            {list.map((a) => (
              <li key={a.id}>
                <Link to={href(a.id)} go={() => go(a.id)} className={`${x.ticket} ${a.cancelled ? x.void : ''}`}>
                  <span>
                    <strong>{findDest(a.dest)?.name}، {kindNames[a.kind]}</strong>
                    <small>{a.name}</small>
                    <small><bdi>{a.id}</bdi></small>
                  </span>
                  <span className={x.status}>
                    {statusOf(a)}
                    {!a.cancelled && <span className={x.pips} aria-hidden="true">{stages.map((st, i) => <i key={st.name} className={i <= a.stage ? x.on : ''} />)}</span>}
                  </span>
                  <Icon name="chevL" size={18} />
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function TrackDetail({ app, backHref, back, onAdvance, onCancel }: { app: Application; backHref: string; back: () => void; onAdvance: () => void; onCancel: () => void }) {
  const [asking, setAsking] = useState(false);
  const dest = findDest(app.dest) ?? destinations[0];
  const last = app.stage === stages.length - 1;
  return (
    <div className={x.wrap}>
      <Link to={backHref} go={back} className={x.textLink}><Icon name="arrowR" size={18} /> كل الطلبات</Link>
      <h1 className={x.title}>الطلب <bdi>{app.id}</bdi></h1>
      <p className={x.lead}>{app.name}، {dest.name}، تأشيرة {kindNames[app.kind]}. الحالة: <strong>{statusOf(app)}</strong></p>

      <ol className={x.pageStamps}>
        {stages.map((st, i) => {
          const reached = !app.cancelled && i <= app.stage;
          return (
            <li key={st.name} className={reached ? x.reached : ''}>
              <div className={x.stampBox}>
                {reached ? <Stamp shape={(['round', 'box', 'oval'] as const)[i % 3]} top={dest.code} main={st.mark} bottom={app.id} ink={i === 4 ? 'teal' : i % 2 ? 'red' : 'navy'} press={i === app.stage} /> : <span className={x.blank}>{i + 1}</span>}
              </div>
              <div>
                <strong>{st.name}</strong>
                <small>{st.text}</small>
                <em>{reached ? 'مكتملة' : app.cancelled ? 'متوقفة' : 'بانتظارها'}</em>
              </div>
            </li>
          );
        })}
      </ol>

      <dl className={x.summary}>
        <div><dt>تاريخ التقديم</dt><dd>{gDate(app.created)}</dd></div>
        <div><dt>الموعد</dt><dd>{gDate(app.date)}، {timeLabel(app.time)}</dd></div>
        <div><dt>المركز</dt><dd>{app.center}</dd></div>
        <div><dt>تاريخ السفر</dt><dd>{gDate(app.travel)}</dd></div>
        <div><dt>مدة المعالجة</dt><dd><span className={s.num}>{app.days}</span> أيام عمل</dd></div>
        <div><dt>الإجمالي</dt><dd>{sar(app.total, 2)}</dd></div>
      </dl>

      {!app.cancelled && (
        <div className={x.actions}>
          {app.stage < 2 ? <button type="button" className={`${s.btn} ${s.btnDanger}`} onClick={() => setAsking(true)}>إلغاء الطلب</button> : <span className={x.fine}>لا يمكن الإلغاء بعد دخول الطلب مرحلة المراجعة.</span>}
          <button type="button" className={`${s.btn} ${s.btnPrimary}`} disabled={last} onClick={onAdvance}>{last ? 'اكتملت المراحل' : 'محاكاة المرحلة التالية'}</button>
        </div>
      )}
      {asking && (
        <Dialog title="إلغاء الطلب؟" onClose={() => setAsking(false)}>
          <p>سيُلغى موعدك ويتحرر وقته، ولا يمكن استئناف هذا الطلب.</p>
          <div className={x.actions}>
            <button type="button" className={s.btn} onClick={() => setAsking(false)}>الإبقاء على الطلب</button>
            <button type="button" className={`${s.btn} ${s.btnDanger}`} onClick={() => { onCancel(); setAsking(false); }}>إلغاء الطلب</button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

/* ───────── الرسوم ───────── */
function Fees({ onStart }: { onStart: (dest: string, kind: Kind, chosen: string[]) => void }) {
  const [dest, setDest] = useState(destinations[0].id);
  const [kind, setKind] = useState<Kind>('tourism');
  const [count, setCount] = useState(1);
  const [chosen, setChosen] = useState<string[]>([]);
  const d = findDest(dest) ?? destinations[0];
  return (
    <div className={x.wrap}>
      <h1 className={x.title}>احسب الرسوم قبل أن تبدأ</h1>
      <p className={x.lead}>أسعار تجريبية. رسوم التأشيرة منفصلة عن أتعاب الخدمة.</p>
      <div className={x.calc}>
        <div className={x.sheet}>
          <Field label="الوجهة">
            <select className={s.input} value={dest} onChange={(e) => setDest(e.target.value)}>
              {destinations.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
          </Field>
          <Field label="نوع التأشيرة">
            <select className={s.input} value={kind} onChange={(e) => setKind(e.target.value as Kind)}>
              {kinds.map((k) => <option key={k} value={k}>{kindNames[k]}</option>)}
            </select>
          </Field>
          <div className={x.stepper}>
            <span>عدد المسافرين</span>
            <button type="button" aria-label="إنقاص المسافرين" disabled={count <= 1} onClick={() => setCount(count - 1)}><Icon name="minus" size={18} /></button>
            <output className={s.num}>{count}</output>
            <button type="button" aria-label="زيادة المسافرين" disabled={count >= 9} onClick={() => setCount(count + 1)}><Icon name="plus" size={18} /></button>
          </div>
          <ExtraToggles chosen={chosen} onChange={setChosen} />
        </div>
        <div className={x.receipt}>
          <h2>التقدير</h2>
          <p>{d.name}، {kindNames[kind]}، معالجة {processingDays(d, chosen)} أيام عمل</p>
          <QuoteLines q={quote(d, kind, chosen, count)} />
          <button type="button" className={`${s.btn} ${s.btnPrimary} ${x.wide}`} onClick={() => onStart(dest, kind, chosen)}>ابدأ الطلب بهذا الاختيار</button>
          {count > 1 && <small>يُقدَّم طلب مستقل لكل مسافر.</small>}
        </div>
      </div>
    </div>
  );
}

/* ───────── الجذر ───────── */
export default function Tashira() {
  const { page, param, go, href } = useRoute<Page>('tashira', pages, pages[0]);
  const [draft, setDraft] = usePersisted<Draft>('tashira:draft', emptyDraft);
  const [apps, setApps] = usePersisted<Application[]>('tashira:apps', seedApps);
  const [toast, showToast] = useToast();
  useTitle(`${pageNames[page]} — تأشيرة`);

  const homeParam = page === 'home' ? param : '';
  const selected = findDest(homeParam || draft.dest) ?? destinations[0];
  const app = page === 'track' && param ? apps.find((a) => a.id === param) : undefined;
  const patchApp = (id: string, p: Partial<Application>) => setApps((list) => list.map((a) => (a.id === id ? { ...a, ...p } : a)));

  const start = (dest: string, kind: Kind, chosen = draft.extras) => {
    setDraft((d) => ({ ...d, dest, kind, extras: chosen, step: 0 }));
    go('apply');
  };

  const submit = () => {
    const dest = findDest(draft.dest) ?? destinations[0];
    let id = `TS-${48300 + (hash(uid()) % 1500)}`;
    while (apps.some((a) => a.id === id)) id = `TS-${Number(id.slice(3)) + 1}`;
    const next: Application = {
      id,
      name: draft.person.name.trim(),
      dest: dest.id,
      kind: draft.kind,
      created: todayIso(),
      travel: draft.person.travel,
      center: draft.center,
      date: draft.date,
      time: draft.time,
      total: quote(dest, draft.kind, draft.extras).total,
      days: processingDays(dest, draft.extras),
      stage: 0,
      cancelled: false,
    };
    setApps((list) => [next, ...list]);
    setDraft(() => ({ ...emptyDraft, dest: draft.dest, kind: draft.kind }));
    showToast(`أُرسل الطلب ${id}`);
    go('track', id);
  };

  return (
    <div className={x.theme}>
      <header className={x.top}>
        <Link to={href('home')} go={() => go('home')} className={x.brand}>
          <span className={x.mark} aria-hidden="true">ت</span>
          <span>تأشيرة<small>خدمة خاصة تجريبية</small></span>
        </Link>
        <nav aria-label="أقسام الموقع">
          {pages.map((p) => (
            <Link key={p} to={href(p)} go={() => go(p)} current={p === page} className={x.navLink}>
              {pageNames[p]}
              {p === 'track' && apps.length > 0 && <span className={x.count}>{apps.filter((a) => !a.cancelled).length}</span>}
            </Link>
          ))}
        </nav>
      </header>

      <main>
        {page === 'home' &&
          (homeParam && !findDest(homeParam) ? (
            <NotFound to={href('home')} go={() => go('home')} text="لا توجد وجهة بهذا الرمز" />
          ) : (
            <Home
              selected={selected}
              kind={draft.kind}
              onKind={(kind) => setDraft((d) => ({ ...d, kind, dest: selected.id }))}
              href={(id) => href('home', id)}
              pick={(id) => {
                setDraft((d) => ({ ...d, dest: id }));
                go('home', id);
              }}
              start={() => start(selected.id, draft.kind)}
            />
          ))}
        {page === 'apply' && <Apply draft={draft} apps={apps} setDraft={setDraft} onSubmit={submit} href={href('home')} go={() => go('home')} />}
        {page === 'track' &&
          (!param ? (
            <TrackList apps={apps} href={(id) => href('track', id)} go={(id) => go('track', id)} newHref={href('apply')} goNew={() => go('apply')} />
          ) : app ? (
            <TrackDetail
              key={app.id}
              app={app}
              backHref={href('track')}
              back={() => go('track')}
              onAdvance={() => {
                patchApp(app.id, { stage: Math.min(app.stage + 1, stages.length - 1) });
                showToast(`انتقل الطلب إلى: ${stages[Math.min(app.stage + 1, stages.length - 1)].name}`);
              }}
              onCancel={() => {
                patchApp(app.id, { cancelled: true });
                showToast('أُلغي الطلب');
              }}
            />
          ) : (
            <NotFound to={href('track')} go={() => go('track')} text="لا يوجد طلب بهذا الرقم" />
          ))}
        {page === 'fees' && <Fees onStart={start} />}
      </main>

      <footer className={x.foot}>تأشيرة خدمة خيالية للعرض فقط، ولا تتبع أي سفارة أو جهة رسمية. الوجهات والأسعار من نسج الخيال.</footer>
      <Toast toast={toast} />
    </div>
  );
}
