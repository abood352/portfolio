import '@fontsource/almarai/400.css';
import '@fontsource/almarai/700.css';
import '@fontsource/rubik/600.css';
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { Icon } from '../icons';
import { addDays, daysBetween, todayIso, uid, usePersisted, useRoute, useTitle, useToast, useStartBlank } from '../kit';
import { Dialog, Link, Toast } from '../ui';
import { arCount, gDate, sar, timeLabel } from '../gulf';
import x from './tashira.module.css';

/* ───────── البيانات ───────── */
const pages = ['home', 'apply', 'track', 'fees'] as const;
type Page = (typeof pages)[number];
const pageNames: Record<Page, string> = { home: 'الوجهات', apply: 'طلب جديد', track: 'المعاملات', fees: 'عرض سعر' };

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
}

const destinations: Destination[] = [
  { id: 'fra', name: 'فرنسا (شنغن)', code: 'FRA', note: 'بصمة في المركز', days: 12, stay: { tourism: '30 يوماً', business: '90 يوماً', study: 'سنة دراسية' }, fee: { tourism: 527, business: 613, study: 748 } },
  { id: 'usa', name: 'الولايات المتحدة', code: 'USA', note: 'مقابلة في السفارة', days: 15, stay: { tourism: '6 أشهر', business: '6 أشهر', study: 'مدة الدراسة' }, fee: { tourism: 986, business: 986, study: 1317 } },
  { id: 'jpn', name: 'اليابان', code: 'JPN', note: 'تسليم أصل الجواز', days: 7, stay: { tourism: '30 يوماً', business: '90 يوماً', study: 'سنة دراسية' }, fee: { tourism: 217, business: 264, study: 386 } },
  { id: 'ind', name: 'الهند', code: 'IND', note: 'طلب إلكتروني وصورة', days: 5, stay: { tourism: '30 يوماً', business: '60 يوماً', study: '9 أشهر' }, fee: { tourism: 183, business: 337, study: 418 } },
];
// older links and bookmarks use the previous destination ids
const aliases: Record<string, string> = { marjan: 'fra', sanawbar: 'usa', shamal: 'jpn', tilal: 'ind' };
const findDest = (id: string) => destinations.find((d) => d.id === (aliases[id] ?? id));

interface Doc {
  id: string;
  name: string;
  hint: string;
}
const baseDocs: Doc[] = [
  { id: 'passport', name: 'صورة صفحة البيانات في الجواز', hint: 'صفحة الصورة كاملة دون انعكاس' },
  { id: 'photo', name: 'صورة شخصية بخلفية بيضاء', hint: 'آخر 6 أشهر، مقاس 4×6' },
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

const OFFICE_FEE = 120;
const COURIER_DAYS = 2;
const extras = [
  { id: 'express', name: 'معالجة مستعجلة', hint: '+250 للمسافر', price: 250 },
  { id: 'courier', name: 'توصيل الجواز', hint: 'مرة واحدة للطلب، خلال يومي عمل', price: 60 },
  { id: 'sms', name: 'تنبيهات SMS', hint: '+15 للمسافر', price: 15 },
];

function quote(dest: Destination, kind: Kind, chosen: string[], travelers = 1) {
  const visa = dest.fee[kind] * travelers;
  const service = OFFICE_FEE * travelers;
  const add = extras.filter((e) => chosen.includes(e.id)).map((e) => ({ name: e.name, amount: e.price * (e.id === 'courier' ? 1 : travelers) }));
  const taxable = service + add.reduce((a, b) => a + b.amount, 0);
  const vat = Math.round(taxable * 15) / 100;
  return { visa, service, add, vat, total: visa + taxable + vat };
}
const processingDays = (dest: Destination, chosen: string[]) => (chosen.includes('express') ? Math.ceil(dest.days / 2) : dest.days);

const centers = ['الرياض، حي العليا', 'جدة، حي الروضة', 'الدمام، حي الشاطئ'];
const slotMinutes = [540, 600, 660, 780, 840, 930];
const isWorkday = (iso: string) => new Date(`${iso}T12:00:00`).getDay() < 5;
/** Moves n office days (Sunday to Thursday) forward, or backward when n is negative. */
function addWorkdays(iso: string, n: number) {
  let d = iso;
  for (let left = Math.abs(n); left > 0; ) {
    d = addDays(d, Math.sign(n));
    if (isWorkday(d)) left--;
  }
  return d;
}
const workdays = () => Array.from({ length: 8 }, (_, i) => addWorkdays(todayIso(), i + 1));
const workLabel = (n: number) => arCount(n, 'يوم عمل واحد', 'يومي عمل', 'أيام عمل', 'يوم عمل');
const dayLabel = (n: number) => arCount(n, 'يوم واحد', 'يومين', 'أيام', 'يوماً');
const peopleLabel = (n: number) => arCount(n, 'مسافر واحد', 'مسافران', 'مسافرين', 'مسافراً');
const fullDate = (iso: string) => gDate(iso, { day: 'numeric', month: 'long', year: 'numeric' });
/** Earliest travel date that still leaves time for the first appointment, processing and delivery. */
const minTravel = (dest: Destination, chosen: string[]) => addWorkdays(workdays()[0], processingDays(dest, chosen) + (chosen.includes('courier') ? COURIER_DAYS : 0));
const readyDate = (date: string, days: number, chosen: string[]) => addWorkdays(date, days + (chosen.includes('courier') ? COURIER_DAYS : 0));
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

function validate(p: Person, earliest: string) {
  const e: Partial<Record<keyof Person, string>> = {};
  const today = todayIso();
  if (p.name.trim().split(/\s+/).length < 3) e.name = 'اكتب الاسم الثلاثي كما في الجواز.';
  if (!/^05\d{8}$/.test(p.phone)) e.phone = 'رقم جوال من 10 أرقام يبدأ بـ 05.';
  if (p.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email)) e.email = 'أدخل بريداً مثل name@example.com أو اترك الحقل فارغاً.';
  if (!p.birth || p.birth >= today) e.birth = 'اختر تاريخ ميلاد سابقاً لليوم.';
  if (!/^[A-Z0-9]{6,9}$/.test(p.passport)) e.passport = 'من 6 إلى 9 أحرف إنجليزية وأرقام، مثل K12345678.';
  if (!p.travel) e.travel = 'اختر تاريخ السفر.';
  else if (p.travel < earliest) e.travel = `أقرب تاريخ سفر ممكن هو ${fullDate(earliest)}. أخّر السفر، أو أضف المعالجة المستعجلة من «عرض سعر».`;
  if (!p.expiry) e.expiry = 'أدخل تاريخ انتهاء الجواز.';
  else if (p.travel && daysBetween(p.travel, p.expiry) < 180) e.expiry = `الجواز ينتهي قبل ${fullDate(addDays(p.travel, 180))}. جدّده أو أخّر السفر.`;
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
  travelers: number;
}
const emptyDraft: Draft = { dest: 'fra', kind: 'tourism', step: 0, person: emptyPerson, docs: {}, center: centers[0], date: '', time: 0, extras: [], travelers: 1 };

interface Application {
  id: string;
  name: string;
  phone: string;
  passport: string;
  travelers: number;
  extras: string[];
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
  /** Day each stage was stamped, by stage index. Absent in records saved by earlier versions. */
  stageDates?: string[];
}
const stages = [
  { name: 'استلمنا المعاملة', mark: 'استلام', text: 'البيانات والمستندات في المكتب.' },
  { name: 'موعد البصمة', mark: 'بصمة', text: 'تسليم الجواز والبصمة في المركز.' },
  { name: 'الملف لدى السفارة', mark: 'السفارة', text: 'بانتظار قرار السفارة.' },
  { name: 'صدر القرار', mark: 'قرار', text: 'رجع الجواز من السفارة.' },
  { name: 'استلام الجواز', mark: 'جاهز', text: 'استلام من المركز.' },
];
const stageText = (i: number, chosen: string[]) => (i === 4 && chosen.includes('courier') ? 'يوصله المندوب إلى العنوان.' : stages[i].text);

type Seed = Pick<Application, 'id' | 'name' | 'phone' | 'passport' | 'dest' | 'kind' | 'center' | 'time' | 'stage' | 'extras'> & { age: number; appt: number; travel: number; cancelled?: boolean };
const seeds: Seed[] = [
  { id: 'TS-2612-0019', name: 'ريم خالد الغامدي', phone: '0551234780', passport: 'V4471902', dest: 'fra', kind: 'tourism', center: centers[0], time: 660, stage: 0, extras: ['sms'], age: 3, appt: 3, travel: 41 },
  { id: 'TS-2612-0018', name: 'خالد عبدالله الغامدي', phone: '0551234780', passport: 'T9028415', dest: 'fra', kind: 'tourism', center: centers[0], time: 600, stage: 0, extras: ['sms', 'courier'], age: 3, appt: 3, travel: 41 },
  { id: 'TS-2612-0007', name: 'سارة محمد الحربي', phone: '0503318642', passport: 'R5530187', dest: 'ind', kind: 'business', center: centers[1], time: 780, stage: 0, extras: [], age: 12, appt: -4, travel: 26, cancelled: true },
  { id: 'TS-2611-0461', name: 'فيصل ماجد العتيبي', phone: '0547702193', passport: 'S1184630', dest: 'fra', kind: 'business', center: centers[2], time: 540, stage: 2, extras: ['sms'], age: 30, appt: -17, travel: 4 },
  { id: 'TS-2611-0437', name: 'نورة سعد القحطاني', phone: '', passport: 'U7265093', dest: 'usa', kind: 'study', center: centers[0], time: 840, stage: 3, extras: [], age: 24, appt: -9, travel: 38 },
  { id: 'TS-2611-0402', name: 'عبدالرحمن بن عبدالإله آل الشيخ مبارك الدوسري', phone: '0566120458', passport: 'P3390761', dest: 'jpn', kind: 'business', center: centers[0], time: 930, stage: 4, extras: ['courier', 'express'], age: 45, appt: -28, travel: 9 },
];
const seedApps = (): Application[] =>
  seeds.map(({ age, appt, travel, cancelled = false, ...a }) => {
    const dest = findDest(a.dest) ?? destinations[0];
    const date = addWorkdays(todayIso(), appt);
    const stamped = [addDays(todayIso(), -age), date, addWorkdays(date, 1), addWorkdays(date, 5), addWorkdays(date, 7)];
    return {
      ...a,
      stageDates: stamped.slice(0, a.stage + 1),
      travelers: 1,
      created: addDays(todayIso(), -age),
      date,
      travel: addDays(todayIso(), travel),
      total: quote(dest, a.kind, a.extras).total,
      days: processingDays(dest, a.extras),
      cancelled,
    };
  });

const statusOf = (a: Application) => (a.cancelled ? 'ملغاة' : stages[a.stage].name);
const isLate = (a: Application) => !a.cancelled && a.stage < 3 && readyDate(a.date, a.days, []) < todayIso();

/** Plain text the office sends to a client over WhatsApp. */
function waText(dest: Destination, kind: Kind, chosen: string[], travelers: number, app?: Application) {
  const q = quote(dest, kind, chosen, travelers);
  return [
    `تأشيرة ${kindNames[kind]}، ${dest.name}`,
    ...(app ? [`رقم المعاملة: ${app.id}`, `الموعد: ${fullDate(app.date)}، ${timeLabel(app.time)}`, `المركز: ${app.center}`, `الحالة: ${statusOf(app)}`] : []),
    '',
    'المستندات:',
    ...docsFor(kind).map((d) => `- ${d.name}`),
    '',
    `رسوم التأشيرة: ${sar(q.visa, 2)}`,
    `أتعاب المكتب: ${sar(q.service, 2)}`,
    ...q.add.map((a) => `${a.name}: ${sar(a.amount, 2)}`),
    `ضريبة القيمة المضافة 15%: ${sar(q.vat, 2)}`,
    `الإجمالي (${peopleLabel(travelers)}): ${sar(app ? app.total : q.total, 2)}`,
  ].join('\n');
}

function CopyButton({ text, onCopy }: { text: string; onCopy: (text: string) => void }) {
  return (
    <button type="button" className={x.btn} onClick={() => onCopy(text)}>
      <Icon name="doc" size={18} /> انسخ لواتساب
    </button>
  );
}

/* ───────── ختم الكاونتر ───────── */
function CounterStamp({ stage, date, center }: { stage: string; date?: string; center: string }) {
  return (
    <span className={x.stamp}>
      <strong>{stage}</strong>
      <span>{date ? gDate(date, { day: 'numeric', month: 'short', year: 'numeric' }) : 'التاريخ غير مسجل'}</span>
      <span>{center.split('،')[0]}</span>
    </span>
  );
}

function Nothing({ title, action }: { title: string; action: ReactNode }) {
  return (
    <div className={x.nothing}>
      <p>{title}</p>
      {action}
    </div>
  );
}

function NotFound({ to, go, text }: { to: string; go: () => void; text: string }) {
  return (
    <div className={x.wrap}>
      <h1 className={x.title}>لم نعثر على الصفحة</h1>
      <Nothing title={text} action={<Link to={to} go={go} className={x.primary}>العودة إلى القائمة</Link>} />
    </div>
  );
}

/* ───────── الرئيسية: التأشيرات المعروضة ───────── */
const listings = destinations.flatMap((dest) => kinds.map((kind) => ({ dest, kind, total: quote(dest, kind, []).total })));
const WIDE = '(min-width: 861px)';

function Home({ open, href, pick, close, start, onCopy }: { open: { dest: string; kind: Kind } | null; href: (id: string) => string; pick: (id: string, kind: Kind) => void; close: () => void; start: (id: string, kind: Kind) => void; onCopy: (text: string) => void }) {
  const [query, setQuery] = useState('');
  const [types, setTypes] = useState<Kind[]>([]);
  const [fast, setFast] = useState(false);
  const [sort, setSort] = useState<'price' | 'wait'>('price');
  const [filtersOpen, setFiltersOpen] = useState(() => window.matchMedia(WIDE).matches);
  useEffect(() => {
    const media = window.matchMedia(WIDE);
    const sync = () => setFiltersOpen(media.matches);
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);
  const term = query.trim().toLowerCase();
  const list = listings
    .filter((l) => (types.length === 0 || types.includes(l.kind)) && (!fast || l.dest.days <= 7) && `${l.dest.name} ${l.dest.code} ${l.dest.note} ${kindNames[l.kind]}`.toLowerCase().includes(term))
    .sort((a, b) => (sort === 'price' ? a.total - b.total : a.dest.days - b.dest.days || a.total - b.total));
  const cheapest = Math.min(...list.map((l) => l.total));
  const reset = () => {
    setQuery('');
    setTypes([]);
    setFast(false);
  };
  // route changes scroll the shell to the top; an inline row has to stay where it was
  const inPlace = (change: () => void) => {
    const kept = [...document.querySelectorAll('[data-demo-scroll]')].map((el) => [el, el.scrollTop] as const);
    change();
    kept.forEach(([el, top]) => el.scrollTo({ top }));
  };
  return (
    <div className={x.wrap}>
      <h1 className={x.title}>تأشيرات متاحة</h1>
      <div className={x.market}>
        <details className={x.filters} open={filtersOpen} onToggle={(e) => setFiltersOpen(e.currentTarget.open)}>
          <summary>التصفية</summary>
          <fieldset>
            <legend>نوع التأشيرة</legend>
            {kinds.map((k) => (
              <label key={k}>
                <input type="checkbox" checked={types.includes(k)} onChange={(e) => setTypes(e.target.checked ? [...types, k] : types.filter((v) => v !== k))} />
                {kindNames[k]}
              </label>
            ))}
          </fieldset>
          <fieldset>
            <legend>مدة المعالجة</legend>
            <label>
              <input type="checkbox" checked={fast} onChange={(e) => setFast(e.target.checked)} />
              7 أيام عمل أو أقل
            </label>
          </fieldset>
        </details>
        <section aria-label="التأشيرات">
          <div className={x.bar}>
            <input className={x.input} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث عن وجهة" aria-label="ابحث عن وجهة" />
            <p role="status">النتائج: <span className={x.num}>{list.length}</span></p>
            <select className={x.input} aria-label="ترتيب النتائج" value={sort} onChange={(e) => setSort(e.target.value as 'price' | 'wait')}>
              <option value="price">الأقل سعراً</option>
              <option value="wait">الأقصر انتظاراً</option>
            </select>
          </div>
          {list.length === 0 ? (
            <Nothing title="لا توجد تأشيرة تطابق البحث" action={<button type="button" className={x.btn} onClick={reset}>مسح البحث</button>} />
          ) : (
            <ul className={x.listings}>
              {list.map(({ dest, kind, total }) => {
                const shown = open?.dest === dest.id && open.kind === kind;
                return (
                  <li key={dest.id + kind} className={total === cheapest ? x.featured : ''}>
                    <a
                      className={x.row}
                      href={href(dest.id)}
                      aria-expanded={shown}
                      onClick={(e) => {
                        if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
                        e.preventDefault();
                        inPlace(() => (shown ? close() : pick(dest.id, kind)));
                      }}
                    >
                      <span className={x.rowTitle}>
                        <strong>{dest.name}، {kindNames[kind]}</strong>
                        <small>{total === cheapest && <b>أقل إجمالي</b>} {dest.note}</small>
                      </span>
                      <span className={x.rowStay}>الإقامة {dest.stay[kind]}</span>
                      <span className={x.rowWait}>{workLabel(dest.days)}</span>
                      <span className={x.price}>{sar(total, 2)}</span>
                    </a>
                    {shown && (
                      <div className={x.more}>
                        <h2>المستندات المطلوبة</h2>
                        <ul>
                          {docsFor(kind).map((d) => (
                            <li key={d.id}>{d.name}<small>{d.hint}</small></li>
                          ))}
                        </ul>
                        <p>صلاحية الجواز: 6 أشهر على الأقل بعد تاريخ السفر. السعر للفرد ويشمل أتعاب المكتب والضريبة.</p>
                        <div className={x.tools}>
                          <button type="button" className={x.primary} onClick={() => start(dest.id, kind)}>ابدأ الطلب</button>
                          <CopyButton text={waText(dest, kind, [], 1)} onCopy={onCopy} />
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

/* ───────── خطوات الطلب ───────── */
function Field({ label, error, children, hint }: { label: string; error?: string; children: ReactNode; hint?: string }) {
  return (
    <label className={x.field}>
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
        {!ok ? <>ينقصه {arCount(-spare, 'يوم واحد', 'يومان', 'أيام', 'يوماً')}. جدّده أو أخّر السفر.</> : spare === 0 ? <>يطابق الحد المطلوب.</> : <>يزيد على الحد المطلوب بمقدار {dayLabel(spare)}.</>}
      </p>
    </div>
  );
}

function PersonStep({ person, earliest, onChange, onNext }: { person: Person; earliest: string; onChange: (p: Person) => void; onNext: () => void }) {
  const [tried, setTried] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const errors = validate(person, earliest);
  const shown = tried ? errors : {};
  const bind = (k: keyof Person) => ({
    name: k,
    className: x.input,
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
        <Field label="البريد الإلكتروني (اختياري)" error={shown.email}><input {...bind('email')} type="email" dir="ltr" placeholder="name@example.com" /></Field>
        <Field label="تاريخ الميلاد" error={shown.birth}><input {...bind('birth')} type="date" max={todayIso()} /></Field>
        <Field label="رقم الجواز" error={shown.passport}><input {...bind('passport')} dir="ltr" maxLength={9} placeholder="K12345678" /></Field>
        <Field label="تاريخ السفر" error={shown.travel} hint={`أقرب تاريخ: ${gDate(earliest)}`}><input {...bind('travel')} type="date" min={earliest} /></Field>
        <Field label="تاريخ انتهاء الجواز" error={shown.expiry}><input {...bind('expiry')} type="date" /></Field>
      </div>
      <Validity travel={person.travel} expiry={person.expiry} />
      <div className={x.actions}>
        <span />
        <button type="submit" className={x.primary}>التالي: المستندات</button>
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
      <p className={x.lead}>أرفقت <span className={x.num}>{done}</span> من <span className={x.num}>{docs.length}</span>. PDF أو JPG أو PNG، حتى 5 ميغابايت.</p>
      <table className={x.docs}>
        <thead>
          <tr><th scope="col">المستند</th><th scope="col">الملف</th><th scope="col">الإجراء</th></tr>
        </thead>
        <tbody>
          {docs.map((d) => {
            const pct = progress[d.id];
            const file = files[d.id];
            return (
              <tr key={d.id}>
                <td>
                  <strong>{d.name}</strong>
                  <small>{d.hint}</small>
                </td>
                <td className={x.fileCell}>
                  {pct !== undefined ? (
                    <>
                      <div className={x.meter} role="progressbar" aria-label={`رفع ${d.name}`} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><i style={{ transform: `scaleX(${pct / 100})` }} /></div>
                      <span className={x.num}>{pct}%</span>
                    </>
                  ) : file ? (
                    <span className={x.good}><Icon name="check" size={16} /> <bdi>{file}</bdi></span>
                  ) : (
                    <span className={x.fine}>لم يُرفق</span>
                  )}
                  {errors[d.id] && <em className={x.err} role="alert">{errors[d.id]}</em>}
                </td>
                <td className={x.docActions}>
                  {pct !== undefined ? null : file ? (
                    <button type="button" className={x.btn} onClick={() => onFile(d.id, null)}>إزالة</button>
                  ) : (
                    <>
                      <label className={x.pick}>
                        اختيار ملف
                        <input type="file" accept=".pdf,.jpg,.jpeg,.png" aria-label={`اختيار ملف: ${d.name}`} onChange={(e) => choose(d.id, e.target)} />
                      </label>
                    </>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className={x.actions}>
        <button type="button" className={x.btn} onClick={onBack}><Icon name="arrowR" size={18} /> السابق</button>
        <button type="button" className={x.primary} disabled={done < docs.length || busy} onClick={onNext}>التالي: الموعد</button>
      </div>
    </div>
  );
}

interface Slot {
  center: string;
  date: string;
  time: number;
}

function slotState(value: Slot, apps: Application[], skip?: string) {
  const days = workdays();
  const date = days.includes(value.date) ? value.date : days[0];
  const taken = (t: number) => slotBusy(value.center, date, t) || apps.some((a) => a.id !== skip && !a.cancelled && a.center === value.center && a.date === date && a.time === t);
  return { days, date, taken, chosen: value.date === date && value.time > 0 && !taken(value.time) };
}

function SlotPicker({ value, apps, skip, onChange }: { value: Slot; apps: Application[]; skip?: string; onChange: (p: Partial<Slot>) => void }) {
  const { days, date, taken, chosen } = slotState(value, apps, skip);
  return (
    <>
      <Field label="المركز">
        <select className={x.input} value={value.center} onChange={(e) => onChange({ center: e.target.value, time: 0 })}>
          {centers.map((c) => <option key={c}>{c}</option>)}
        </select>
      </Field>
      <div className={x.when}>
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
          <button key={t} type="button" disabled={taken(t)} aria-pressed={chosen && value.time === t} onClick={() => onChange({ date, time: t })}>
            {timeLabel(t)}
            {taken(t) && <small>محجوز</small>}
          </button>
        ))}
      </div>
      </div>
    </>
  );
}

function SlotStep({ draft, apps, onChange, onBack, onNext }: { draft: Draft; apps: Application[]; onChange: (p: Partial<Draft>) => void; onBack: () => void; onNext: () => void }) {
  return (
    <div>
      <h2>موعد البصمة</h2>
      <SlotPicker value={draft} apps={apps} onChange={onChange} />
      <div className={x.actions}>
        <button type="button" className={x.btn} onClick={onBack}><Icon name="arrowR" size={18} /> السابق</button>
        <button type="button" className={x.primary} disabled={!slotState(draft, apps).chosen} onClick={onNext}>التالي: المراجعة</button>
      </div>
    </div>
  );
}

function QuoteLines({ q }: { q: ReturnType<typeof quote> }) {
  const lines = [{ name: 'رسوم التأشيرة', amount: q.visa }, { name: 'أتعاب المكتب', amount: q.service }, ...q.add, { name: 'ضريبة القيمة المضافة 15% على الأتعاب', amount: q.vat }];
  return (
    <table className={x.quote}>
      <tbody>
        {lines.map((l) => <tr key={l.name}><th scope="row">{l.name}</th><td>{sar(l.amount, 2)}</td></tr>)}
      </tbody>
      <tfoot>
        <tr><th scope="row">الإجمالي</th><td>{sar(q.total, 2)}</td></tr>
      </tfoot>
    </table>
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

function Travelers({ count, onChange }: { count: number; onChange: (n: number) => void }) {
  return (
    <div className={x.stepper}>
      <span>عدد المسافرين</span>
      <button type="button" aria-label="إنقاص المسافرين" disabled={count <= 1} onClick={() => onChange(count - 1)}><Icon name="minus" size={18} /></button>
      <output className={x.num}>{count}</output>
      <button type="button" aria-label="زيادة المسافرين" disabled={count >= 9} onClick={() => onChange(count + 1)}><Icon name="plus" size={18} /></button>
    </div>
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
  const ready = readyDate(draft.date, lead, draft.extras);
  const tight = ready > draft.person.travel;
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
        <div><dt>الجاهزية المتوقعة</dt><dd>{fullDate(ready)}</dd></div>
      </dl>
      {tight && <p className={`${x.validity} ${x.wrong}`} role="alert"><Icon name="alert" size={20} /> الجاهزية المتوقعة {fullDate(ready)}، بعد تاريخ السفر. اختر موعداً أبكر أو أضف المعالجة المستعجلة.</p>}
      <ExtraToggles chosen={draft.extras} onChange={(v) => onChange({ extras: v })} />
      <Travelers count={draft.travelers} onChange={(travelers) => onChange({ travelers })} />
      <QuoteLines q={quote(dest, draft.kind, draft.extras, draft.travelers)} />
      <label className={x.agree}>
        <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
        أقرّ بأن البيانات مطابقة للجواز، وأعلم أن القرار يعود لجهة الإصدار.
      </label>
      <div className={x.actions}>
        <button type="button" className={x.btn} onClick={onBack} disabled={pending}><Icon name="arrowR" size={18} /> السابق</button>
        <button type="button" className={x.primary} disabled={!agreed || tight || pending} onClick={send}>{pending ? 'جارٍ الإرسال…' : 'أرسل الطلب'}</button>
      </div>
      <p className={x.fine}>لا يُحصّل أي مبلغ من هذه الصفحة.</p>
    </div>
  );
}

const stepNames = ['البيانات', 'المستندات', 'الموعد', 'المراجعة'];

function Apply({ onClear, draft, apps, setDraft, onSubmit, href, go }: { onClear: () => void; draft: Draft; apps: Application[]; setDraft: (f: (d: Draft) => Draft) => void; onSubmit: () => void; href: string; go: () => void }) {
  const dest = findDest(draft.dest) ?? destinations[0];
  const patch = (p: Partial<Draft>) => setDraft((d) => ({ ...d, ...p }));
  const earliest = minTravel(dest, draft.extras);
  // لا يُسمح بتجاوز خطوة لم تعد بياناتها صالحة (تغيّرت الوجهة أو مضى التاريخ)
  let max = 0;
  if (Object.keys(validate(draft.person, earliest)).length === 0) max = 1;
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
      <p className={x.headLinks}>
        <span>{dest.name}</span>
        <Link to={href} go={go} className={x.textLink}>غيّر الوجهة أو النوع</Link>
        {(fields.some((k) => draft.person[k]) || Object.keys(draft.docs).length > 0) && <button type="button" className={x.textBtn} onClick={onClear}>امسح النموذج</button>}
      </p>
      <ol className={x.steps}>
        {stepNames.map((n, i) => (
          <li key={n}>
            <button type="button" disabled={i > max} aria-current={i === step ? 'step' : undefined} onClick={() => to(i)}>
              {i + 1}. {n}
              {i < max && i !== step && <Icon name="check" size={16} />}
            </button>
          </li>
        ))}
      </ol>
      <div className={x.applyGrid}>
      <aside className={x.side} aria-label="ملخص الطلب">
        <dl>
          <div><dt>الوجهة</dt><dd>{dest.name}، {kindNames[draft.kind]}</dd></div>
          <div><dt>الموعد</dt><dd>{max === 3 || (draft.time > 0 && workdays().includes(draft.date)) ? <>{gDate(draft.date)}، {timeLabel(draft.time)}</> : 'لم يُحدد'}</dd></div>
          <div><dt>الإجمالي</dt><dd className={x.price}>{sar(quote(dest, draft.kind, draft.extras, draft.travelers).total, 2)}</dd></div>
        </dl>
      </aside>
      <div>
        {step === 0 && <PersonStep person={draft.person} earliest={earliest} onChange={(person) => patch({ person })} onNext={() => to(1)} />}
        {step === 1 && <DocsStep kind={draft.kind} files={draft.docs} onFile={(id, name) => setDraft((d) => { const docs = { ...d.docs }; if (name) docs[id] = name; else delete docs[id]; return { ...d, docs }; })} onBack={() => to(0)} onNext={() => to(2)} />}
        {step === 2 && <SlotStep draft={draft} apps={apps} onChange={patch} onBack={() => to(1)} onNext={() => to(3)} />}
        {step === 3 && <ReviewStep draft={draft} dest={dest} onChange={patch} onBack={() => to(2)} onSubmit={onSubmit} />}
      </div>
      </div>
    </div>
  );
}

/* ───────── التتبع ───────── */
function exportCsv(apps: Application[]) {
  // a leading =, +, - or @ would be read as a formula by spreadsheet apps
  const cell = (v: string) => `"${v.replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  const rows = [
    ['رقم المعاملة', 'الاسم', 'الجوال', 'الوجهة', 'النوع', 'تاريخ السفر', 'الحالة', 'الإجمالي'],
    ...apps.map((a) => [a.id, a.name, a.phone, findDest(a.dest)?.name ?? '', kindNames[a.kind], a.travel, statusOf(a), a.total.toFixed(2)]),
  ];
  const url = URL.createObjectURL(new Blob(['\uFEFF' + rows.map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `tashira-${todayIso()}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

function TrackList({ apps, href, go, newHref, goNew }: { apps: Application[]; href: (id: string) => string; go: (id: string) => void; newHref: string; goNew: () => void }) {
  const [query, setQuery] = useState('');
  const t = query.trim().toLowerCase();
  const list = apps.filter((a) => (a.id + a.name + a.phone + (findDest(a.dest)?.name ?? '') + (findDest(a.dest)?.code ?? '')).toLowerCase().includes(t));
  return (
    <div className={x.wrap}>
      <h1 className={x.title}>المعاملات</h1>
      {apps.length > 0 && (
        <p className={x.headLinks}>
          <button type="button" className={x.textBtn} onClick={() => exportCsv(apps)}>تصدير CSV</button>
        </p>
      )}
      {apps.length === 0 ? (
        <Nothing title="لا توجد معاملات" action={<Link to={newHref} go={goNew} className={x.primary}>طلب جديد</Link>} />
      ) : (
        <>
          <input className={`${x.input} ${x.find}`} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="رقم المعاملة أو الاسم أو الجوال" aria-label="ابحث في المعاملات" />
          {list.length === 0 ? (
            <Nothing title="لا يوجد طلب مطابق" action={<button type="button" className={x.btn} onClick={() => setQuery('')}>مسح البحث</button>} />
          ) : (
            <div className={x.scroll}>
              <table className={x.tickets}>
                <thead>
                  <tr>{['رقم المعاملة', 'المسافر', 'الوجهة', 'الموعد', 'الحالة', 'الإجمالي'].map((h) => <th key={h} scope="col">{h}</th>)}</tr>
                </thead>
                <tbody>
                  {list.map((a) => (
                    <tr key={a.id} onClick={(e) => { if (!(e.target as HTMLElement).closest('a')) go(a.id); }}>
                      <td className={x.cNum}><Link to={href(a.id)} go={() => go(a.id)}><bdi>{a.id}</bdi></Link></td>
                      <td className={x.cWho}>{a.name}</td>
                      <td className={x.cDest}>{findDest(a.dest)?.name}، {kindNames[a.kind]}</td>
                      <td className={x.cDate}>{gDate(a.date)}، {timeLabel(a.time)}</td>
                      <td className={`${x.cStatus} ${a.cancelled ? x.wrong : ''}`}>
                        {statusOf(a)}
                        {isLate(a) && <small className={x.wrong}>تجاوزت مدة المعالجة</small>}
                      </td>
                      <td className={x.cTotal}>{sar(a.total, 2)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <th scope="row" colSpan={5}>إجمالي المعروض دون الملغى</th>
                    <td>{sar(list.reduce((n, a) => n + (a.cancelled ? 0 : a.total), 0), 2)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function TrackDetail({ app, apps, backHref, back, onAdvance, onCancel, onRestore, onMove, onCopy }: { app: Application; apps: Application[]; backHref: string; back: () => void; onAdvance: () => void; onCancel: () => void; onRestore: () => void; onMove: (slot: Slot) => void; onCopy: (text: string) => void }) {
  const [asking, setAsking] = useState(false);
  const [slot, setSlot] = useState<Slot | null>(null);
  const dest = findDest(app.dest) ?? destinations[0];
  const last = app.stage === stages.length - 1;
  const ready = readyDate(app.date, app.days, app.extras);
  const movedLate = slot !== null && readyDate(slotState(slot, apps, app.id).date, app.days, app.extras) > app.travel;
  return (
    <div className={x.wrap}>
      <Link to={backHref} go={back} className={x.textLink}><Icon name="arrowR" size={18} /> كل المعاملات</Link>
      <h1 className={x.title}>المعاملة <bdi>{app.id}</bdi></h1>
      <p className={x.lead}>{app.name}، {dest.name}، تأشيرة {kindNames[app.kind]}. الحالة: <strong>{statusOf(app)}</strong></p>
      {isLate(app) && <p className={`${x.validity} ${x.wrong}`} role="status"><Icon name="alert" size={20} /> كان الجواز متوقعاً {fullDate(ready)}. تابع مع المركز، السفر {fullDate(app.travel)}.</p>}
      <div className={x.tools}>
        <CopyButton text={waText(dest, app.kind, app.extras, app.travelers, app)} onCopy={onCopy} />
        <button type="button" className={x.btn} onClick={() => window.print()}><Icon name="doc" size={18} /> اطبع الإيصال</button>
        {!app.cancelled && app.stage === 0 && <button type="button" className={x.btn} onClick={() => setSlot({ center: app.center, date: app.date, time: app.time })}>تغيير الموعد</button>}
      </div>

      <table className={x.stages}>
        <thead>
          <tr><th scope="col">المرحلة</th><th scope="col">الختم</th></tr>
        </thead>
        <tbody>
          {stages.map((st, i) => {
            const reached = i <= app.stage;
            return (
              <tr key={st.name}>
                <th scope="row">
                  {st.name}
                  <small>{stageText(i, app.extras)}</small>
                </th>
                <td>
                  {reached ? <CounterStamp stage={st.mark} date={app.stageDates?.[i]} center={app.center} /> : app.cancelled && <span className={x.wrong}>ملغى</span>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <dl className={x.summary}>
        <div><dt>تاريخ التقديم</dt><dd>{gDate(app.created)}</dd></div>
        <div><dt>موعد البصمة</dt><dd>{gDate(app.date)}، {timeLabel(app.time)}</dd></div>
        <div><dt>المركز</dt><dd>{app.center}</dd></div>
        <div><dt>الجاهزية المتوقعة</dt><dd>{fullDate(ready)}</dd></div>
        <div><dt>تاريخ السفر</dt><dd>{gDate(app.travel)}</dd></div>
        <div><dt>مدة المعالجة</dt><dd>{workLabel(app.days)}</dd></div>
        <div><dt>الجوال</dt><dd>{app.phone ? <bdi>{app.phone}</bdi> : 'غير مسجّل'}</dd></div>
        <div><dt>الاستلام</dt><dd>{app.extras.includes('courier') ? 'توصيل بالمندوب' : 'من المركز'}</dd></div>
        <div><dt>تنبيهات SMS</dt><dd>{app.extras.includes('sms') ? 'مفعّلة' : 'غير مفعّلة'}</dd></div>
        <div><dt>الإجمالي</dt><dd>{sar(app.total, 2)}</dd></div>
      </dl>

      {app.cancelled ? (
        <div className={x.actions}>
          <span />
          <button type="button" className={x.primary} onClick={onRestore}>استعد المعاملة</button>
        </div>
      ) : (
        <div className={x.actions}>
          {app.stage < 2 ? <button type="button" className={x.danger} onClick={() => setAsking(true)}>ألغِ المعاملة</button> : <span className={x.fine}>لا إلغاء بعد وصول الملف إلى السفارة.</span>}
          <button type="button" className={x.primary} disabled={last} onClick={onAdvance}>{last ? 'اكتملت المعاملة' : `حدّث الحالة: ${stages[app.stage + 1].name}`}</button>
        </div>
      )}
      {asking && (
        <Dialog title="إلغاء المعاملة؟" onClose={() => setAsking(false)}>
          <p>يُلغى موعد {fullDate(app.date)} ويتاح وقته لغيرك.</p>
          <div className={x.actions}>
            <button type="button" className={x.btn} onClick={() => setAsking(false)}>رجوع</button>
            <button type="button" className={x.danger} onClick={() => { onCancel(); setAsking(false); }}>ألغِ المعاملة</button>
          </div>
        </Dialog>
      )}
      {slot && (
        <Dialog title="تغيير الموعد" onClose={() => setSlot(null)}>
          <SlotPicker value={slot} apps={apps} skip={app.id} onChange={(p) => setSlot({ ...slot, ...p })} />
          {movedLate && <p className={x.err} role="alert">الجاهزية بعد تاريخ السفر. اختر يوماً أبكر.</p>}
          <div className={x.actions}>
            <button type="button" className={x.btn} onClick={() => setSlot(null)}>رجوع</button>
            <button type="button" className={x.primary} disabled={movedLate || !slotState(slot, apps, app.id).chosen} onClick={() => { onMove(slot); setSlot(null); }}>احفظ الموعد</button>
          </div>
        </Dialog>
      )}

      <section className={x.slip}>
        <h2>إيصال معاملة تأشيرة</h2>
        <dl className={x.slipList}>
          <div><dt>رقم المعاملة</dt><dd><bdi>{app.id}</bdi></dd></div>
          <div><dt>الاسم</dt><dd>{app.name}</dd></div>
          <div><dt>الجواز</dt><dd><bdi>{app.passport}</bdi></dd></div>
          <div><dt>الوجهة</dt><dd>{dest.name}، {kindNames[app.kind]}</dd></div>
          <div><dt>المسافرون</dt><dd>{app.travelers}</dd></div>
          <div><dt>الموعد</dt><dd>{fullDate(app.date)}، {timeLabel(app.time)}</dd></div>
          <div><dt>المركز</dt><dd>{app.center}</dd></div>
        </dl>
        <h3>المستندات</h3>
        <ul>{docsFor(app.kind).map((d) => <li key={d.id}>{d.name}</li>)}</ul>
        <h3>الرسوم</h3>
        <QuoteLines q={quote(dest, app.kind, app.extras, app.travelers)} />
        <p>مكتب خدمات خاص، لا يتبع أي سفارة. الأسعار والمتطلبات تقريبية.</p>
      </section>
    </div>
  );
}

/* ───────── الرسوم ───────── */
function Fees({ initial, onStart, onCopy }: { initial: Draft; onStart: (dest: string, kind: Kind, chosen: string[], travelers: number) => void; onCopy: (text: string) => void }) {
  const [dest, setDest] = useState((findDest(initial.dest) ?? destinations[0]).id);
  const [kind, setKind] = useState<Kind>(initial.kind);
  const [count, setCount] = useState(initial.travelers);
  const [chosen, setChosen] = useState<string[]>(initial.extras);
  const d = findDest(dest) ?? destinations[0];
  return (
    <div className={x.wrap}>
      <h1 className={x.title}>عرض سعر</h1>
      <p className={x.lead}>للمسافر الواحد دون خدمات إضافية، بالريال السعودي. اختر خانة لحساب العدد والخدمات.</p>
      <div className={x.scroll}>
        <table className={x.matrix}>
          <thead>
            <tr>
              <th scope="col">الوجهة</th>
              {kinds.map((k) => <th key={k} scope="col">{kindNames[k]}</th>)}
            </tr>
          </thead>
          <tbody>
            {destinations.map((o) => (
              <tr key={o.id}>
                <th scope="row">{o.name}</th>
                {kinds.map((k) => (
                  <td key={k}>
                    <button type="button" aria-pressed={o.id === dest && k === kind} aria-label={`${o.name}، ${kindNames[k]}: ${sar(quote(o, k, []).total, 2)}`} onClick={() => { setDest(o.id); setKind(k); }}>
                      {quote(o, k, []).total.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </button>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className={x.calc}>
        <div>
          <h2>{d.name}، {kindNames[kind]}</h2>
          <Travelers count={count} onChange={setCount} />
          <ExtraToggles chosen={chosen} onChange={setChosen} />
        </div>
        <div>
          <h2>أسعار المكتب</h2>
          <p className={x.lead}>{peopleLabel(count)}، المعالجة {workLabel(processingDays(d, chosen))}</p>
          <QuoteLines q={quote(d, kind, chosen, count)} />
          <div className={x.tools}>
            <button type="button" className={x.primary} onClick={() => onStart(dest, kind, chosen, count)}>ابدأ الطلب</button>
            <CopyButton text={waText(d, kind, chosen, count)} onCopy={onCopy} />
          </div>
        </div>
      </div>
    </div>
  );
}

/* ───────── الجذر ───────── */
export default function Tashira() {
  const { page, param, go, href } = useRoute<Page>('tashira', pages, pages[0]);
  const [draft, setDraft] = usePersisted<Draft>('tashira:draft:v2', emptyDraft);
  const [apps, setApps] = usePersisted<Application[]>('tashira:apps:v2', seedApps);
  const [toast, showToast] = useToast();
  useTitle(`${pageNames[page]} | تأشيرة`);
  const [undo, setUndo] = useState<{ text: string; run: () => void } | null>(null);
  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), 8000);
    return () => clearTimeout(t);
  }, [undo]);
  const copy = (text: string) => {
    const failed = () => showToast('تعذّر النسخ. اسمح للمتصفح باستخدام الحافظة.', 'err');
    if (!navigator.clipboard) return failed();
    navigator.clipboard.writeText(text).then(() => showToast('نُسخ النص. الصقه في واتساب.'), failed);
  };
  useStartBlank(() => {
    // applications the visitor sent have their own ids; the draft is always theirs
    setApps((list) => list.filter((a) => !seeds.some((s) => s.id === a.id)));
    setUndo(null);
  });
  const activeCount = apps.filter((a) => !a.cancelled).length;

  const homeParam = page === 'home' ? param : '';
  const opened = homeParam ? findDest(homeParam) : undefined;
  const app = page === 'track' && param ? apps.find((a) => a.id === param) : undefined;
  const patchApp = (id: string, p: Partial<Application>) => setApps((list) => list.map((a) => (a.id === id ? { ...a, ...p } : a)));

  const start = (dest: string, kind: Kind, chosen = draft.extras, travelers = draft.travelers) => {
    setDraft((d) => ({ ...d, dest, kind, extras: chosen, travelers, step: 0 }));
    go('apply');
  };

  const submit = () => {
    const dest = findDest(draft.dest) ?? destinations[0];
    const prefix = `TS-${todayIso().slice(2, 4)}${todayIso().slice(5, 7)}-`;
    let serial = 20 + (hash(uid()) % 900);
    while (apps.some((a) => a.id === prefix + String(serial).padStart(4, '0'))) serial++;
    const id = prefix + String(serial).padStart(4, '0');
    const next: Application = {
      id,
      name: draft.person.name.trim(),
      phone: draft.person.phone,
      passport: draft.person.passport,
      travelers: draft.travelers,
      extras: draft.extras,
      dest: dest.id,
      kind: draft.kind,
      created: todayIso(),
      travel: draft.person.travel,
      center: draft.center,
      date: draft.date,
      time: draft.time,
      total: quote(dest, draft.kind, draft.extras, draft.travelers).total,
      days: processingDays(dest, draft.extras),
      stage: 0,
      cancelled: false,
      stageDates: [todayIso()],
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
          تأشيرة
        </Link>
        <nav aria-label="أقسام الموقع">
          {pages.map((p) => (
            <Link key={p} to={href(p)} go={() => go(p)} current={p === page} className={x.navLink}>
              {pageNames[p]}
              {p === 'track' && activeCount > 0 && <span className={x.num}>({activeCount})</span>}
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
              open={opened ? { dest: opened.id, kind: draft.kind } : null}
              href={(id) => href('home', id)}
              pick={(id, kind) => {
                setDraft((d) => ({ ...d, dest: id, kind }));
                go('home', id);
              }}
              close={() => go('home')}
              start={(id, kind) => start(id, kind)}
              onCopy={copy}
            />
          ))}
        {page === 'apply' && <Apply onClear={() => {
          const previous = draft;
          setDraft(() => ({ ...emptyDraft, dest: previous.dest, kind: previous.kind }));
          setUndo({ text: 'مُسح النموذج', run: () => setDraft(() => previous) });
        }} draft={draft} apps={apps} setDraft={setDraft} onSubmit={submit} href={href('home')} go={() => go('home')} />}
        {page === 'track' &&
          (!param ? (
            <TrackList apps={apps} href={(id) => href('track', id)} go={(id) => go('track', id)} newHref={href('apply')} goNew={() => go('apply')} />
          ) : app ? (
            <TrackDetail
              key={app.id}
              app={app}
              apps={apps}
              onCopy={copy}
              onRestore={() => {
                patchApp(app.id, { cancelled: false });
                showToast('رجعت المعاملة. تأكد من الموعد.');
              }}
              onMove={(slot) => {
                const previous = { center: app.center, date: app.date, time: app.time };
                patchApp(app.id, slot);
                setUndo({ text: 'تغيّر الموعد', run: () => patchApp(app.id, previous) });
              }}
              backHref={href('track')}
              back={() => go('track')}
              onAdvance={() => {
                const stage = Math.min(app.stage + 1, stages.length - 1);
                const stageDates = Array.from({ length: stage + 1 }, (_, i) => app.stageDates?.[i] ?? '');
                stageDates[stage] = todayIso();
                patchApp(app.id, { stage, stageDates });
                showToast(`الحالة الآن: ${stages[stage].name}`);
              }}
              onCancel={() => {
                patchApp(app.id, { cancelled: true });
                setUndo({ text: 'أُلغيت المعاملة', run: () => patchApp(app.id, { cancelled: false }) });
              }}
            />
          ) : (
            <NotFound to={href('track')} go={() => go('track')} text="لا توجد معاملة بهذا الرقم" />
          ))}
        {page === 'fees' && <Fees initial={draft} onStart={start} onCopy={copy} />}
      </main>

      <footer className={x.foot}>مكتب خدمات خاص، لا يتبع أي سفارة. الأسعار والمتطلبات تقريبية.</footer>
      {undo && (
        <div className={x.undo} role="status">
          <span>{undo.text}</span>
          <button type="button" onClick={() => { undo.run(); setUndo(null); }}>تراجع</button>
        </div>
      )}
      <Toast toast={toast} />
    </div>
  );
}
