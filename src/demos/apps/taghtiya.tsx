import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import '@fontsource/noto-kufi-arabic/700.css';
import '@fontsource/noto-kufi-arabic/800.css';
import { useState, type FormEvent, type ReactNode } from 'react';
import x from './taghtiya.module.css';
import { PhoneStage, Sheet, arCount, gDate, sar, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Link, Toast } from '../ui';

const PAGES = ['start', 'quotes', 'offer', 'policy', 'claim'] as const;
type Page = (typeof PAGES)[number];
type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;
type Cover = 'third' | 'full';

const VAT = 0.15;
const CARS: Record<string, string[]> = {
  'نسيم': ['سهيل 1.6', 'سهيل هاتشباك', 'ربيع'],
  'رمال': ['كثيب 4×4', 'واحة عائلية'],
  'صقر': ['جارح كوبيه', 'محلّق سيدان'],
  'مرسى': ['مد', 'ساحل بيك أب'],
};
const CITIES = ['الرياض', 'جدة', 'الدمام', 'مكة المكرمة', 'أبها', 'تبوك'];
const CITY_FACTOR: Record<string, number> = { 'الرياض': 1.12, 'جدة': 1.1, 'الدمام': 1.04, 'مكة المكرمة': 1.06, 'أبها': 0.96, 'تبوك': 0.93 };
const YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: 12 }, (_, i) => YEAR - i);

interface Insurer {
  id: string;
  name: string;
  factor: number;
  repair: 'agency' | 'approved';
  days: number;
  note: string;
}
const INSURERS: Insurer[] = [
  { id: 'sahel', name: 'درع الساحل', factor: 1, repair: 'approved', days: 5, note: 'ورش معتمدة في الرياض وجدة والدمام' },
  { id: 'najd', name: 'مظلة نجد', factor: 1.14, repair: 'agency', days: 7, note: 'الإصلاح في ورش الوكالة' },
  { id: 'waha', name: 'أمان الواحة', factor: 0.92, repair: 'approved', days: 9, note: 'الإصلاح في ورش معتمدة' },
  { id: 'rakaz', name: 'ركاز للتأمين', factor: 1.07, repair: 'agency', days: 4, note: 'الإصلاح في ورش الوكالة' },
];

interface Addon {
  id: string;
  label: string;
  hint: string;
  price: number;
  fullOnly?: boolean;
}
const ADDONS: Addon[] = [
  { id: 'road', label: 'مساعدة على الطريق', hint: 'سحب وبطارية وإطار', price: 94 },
  { id: 'driver', label: 'حوادث السائق', hint: 'تعويض إصابة السائق', price: 68 },
  { id: 'extra', label: 'سائق إضافي', hint: 'فرد آخر من العائلة', price: 117 },
  { id: 'gulf', label: 'دول الخليج', hint: 'تمتد التغطية خارج المملكة', price: 143 },
  { id: 'rent', label: 'سيارة بديلة', hint: 'حتى 10 أيام أثناء الإصلاح', price: 264, fullOnly: true },
  { id: 'glass', label: 'الزجاج والمرايا', hint: 'بلا تحمل', price: 109, fullOnly: true },
  { id: 'nature', label: 'السيول والبرد', hint: 'أضرار الكوارث الطبيعية', price: 158, fullOnly: true },
];
const DEDUCTIBLES = [
  { value: 500, factor: 1.09 },
  { value: 1000, factor: 1 },
  { value: 2000, factor: 0.9 },
];

interface Profile {
  make: string;
  model: string;
  year: number;
  value: number;
  city: string;
  letters: string;
  digits: string;
  name: string;
  age: number;
  mobile: string;
  clean: number;
}
interface Policy {
  id: string;
  number: string;
  insurer: string;
  cover: Cover;
  addons: string[];
  deductible: number;
  total: number;
  start: string;
  end: string;
  plate: string;
  car: string;
  holder: string;
  cancelled?: boolean;
  /** added by hand: tracked only, no claims or renewal. `insurer` holds the company name */
  external?: boolean;
}
interface Claim {
  id: string;
  number: string;
  policyId: string;
  kind: string;
  zones: string[];
  date: string;
  story: string;
  stage: number;
  filed: string;
}

const HOLDER = 'نورة بنت عبدالرحمن القحطاني';
const seedPolicies = (): Policy[] => [
  {
    id: 'p-seed',
    number: 'TG-MV-0386-118427',
    insurer: 'sahel',
    cover: 'full',
    addons: ['road', 'glass'],
    deductible: 1000,
    total: 2386.4,
    start: addDays(todayIso(), -340),
    end: addDays(todayIso(), 25),
    plate: 'ر ن د 4821',
    car: 'رمال كثيب 4×4 2021',
    holder: HOLDER,
  },
  {
    id: 'p-old',
    number: 'TG-TP-0112-090263',
    insurer: 'waha',
    cover: 'third',
    addons: [],
    deductible: 0,
    total: 862.5,
    start: addDays(todayIso(), -412),
    end: addDays(todayIso(), -47),
    plate: 'ح ص ط 1937',
    car: 'نسيم ربيع 2016',
    holder: HOLDER,
  },
];
const seedClaims = (): Claim[] => [
  { id: 'c-seed', number: 'CLM-26-041877', policyId: 'p-seed', kind: 'glass', zones: ['front'], date: addDays(todayIso(), -4), story: 'حجر من شاحنة على طريق الدمام، شرخ 20 سم أمام السائق', stage: 2, filed: addDays(todayIso(), -3) },
  { id: 'c-crash', number: 'CLM-26-029514', policyId: 'p-seed', kind: 'crash', zones: ['back'], date: addDays(todayIso(), -49), story: '', stage: 4, filed: addDays(todayIso(), -49) },
];
const SEED_IDS = ['p-seed', 'p-old', 'c-seed', 'c-crash'];

const KINDS = [
  { id: 'crash', label: 'تصادم' },
  { id: 'glass', label: 'كسر زجاج' },
  { id: 'theft', label: 'سرقة' },
  { id: 'flood', label: 'سيل أو برد' },
];
const ZONES = [
  { id: 'front', label: 'المقدمة' },
  { id: 'right', label: 'الجانب الأيمن' },
  { id: 'left', label: 'الجانب الأيسر' },
  { id: 'roof', label: 'السقف' },
  { id: 'back', label: 'المؤخرة' },
];
const STAGES = [
  { label: 'استلمنا المطالبة', hint: 'رقم المطالبة محفوظ في التطبيق' },
  { label: 'مراجعة المستندات', hint: 'تدقيق التقرير وبيانات الوثيقة' },
  { label: 'معاينة السيارة', hint: 'موعد في مركز المعاينة' },
  { label: 'اعتماد الإصلاح', hint: 'اختيار الورشة وبدء العمل' },
  { label: 'أغلقت المطالبة', hint: 'استلمت سيارتك' },
];

const insurerOf = (id: string) => INSURERS.find((i) => i.id === id);
const coverName = (c: Cover) => (c === 'full' ? 'شامل' : 'ضد الغير');
const insurerName = (p: Policy) => insurerOf(p.insurer)?.name ?? p.insurer;
const money = (n: number) => sar(n, 2);
const round2 = (n: number) => Math.round(n * 100) / 100;
const dayCount = (n: number) => arCount(n, 'يوم واحد', 'يومين', 'أيام', 'يوما');
const workDays = (n: number) => arCount(n, 'يوم عمل واحد', 'يومي عمل', 'أيام عمل', 'يوم عمل');
const daysLeft = (end: string) => Math.round((new Date(end).getTime() - new Date(todayIso()).getTime()) / 86_400_000);
const fullDate = (iso: string) => gDate(iso, { day: 'numeric', month: 'short', year: 'numeric' });
const isActive = (p: Policy) => !p.cancelled && !p.external && p.start <= todayIso() && p.end >= todayIso();

function statusOf(p: Policy) {
  const left = daysLeft(p.end);
  if (p.cancelled) return 'ملغاة';
  if (!p.external && p.start > todayIso()) return `تبدأ في ${fullDate(p.start)}`;
  if (left < 0) return `انتهت منذ ${dayCount(-left)}`;
  if (left === 0) return 'تنتهي اليوم';
  return left <= 30 ? `تنتهي خلال ${dayCount(left)}` : `سارية، باقي ${dayCount(left)}`;
}

/** Unused share of the premium, by days */
function refundOf(p: Policy) {
  const from = p.start > todayIso() ? p.start : todayIso();
  const term = Math.max(1, daysLeft(p.end) - daysLeft(p.start));
  const unused = Math.max(0, daysLeft(p.end) - daysLeft(from));
  return round2(p.total * Math.min(1, unused / term));
}

function deductibleText(p: Policy, kind: string) {
  if (p.cover !== 'full') return 'لا يوجد';
  if (kind === 'glass' && p.addons.includes('glass')) return 'بلا تحمل (منفعة الزجاج والمرايا)';
  return money(p.deductible);
}

function claimText(p: Policy | undefined, c: { number?: string; kind: string; zones: string[]; date: string; story: string }) {
  return [
    c.number && `رقم المطالبة: ${c.number}`,
    p && `رقم الوثيقة: ${p.number}`,
    p && `اللوحة: ${p.plate}`,
    `تاريخ الحادث: ${fullDate(c.date)}`,
    `نوع الحادث: ${KINDS.find((k) => k.id === c.kind)?.label ?? ''}`,
    c.zones.length > 0 && `مواضع الضرر: ${ZONES.filter((z) => c.zones.includes(z.id)).map((z) => z.label).join('، ')}`,
    c.story && `الوصف: ${c.story}`,
    p && `التحمل: ${deductibleText(p, c.kind)}`,
  ]
    .filter(Boolean)
    .join('\n');
}

function basePrice(p: Profile, ins: Insurer, cover: Cover) {
  const age = p.age < 25 ? 1.35 : p.age < 30 ? 1.12 : 1;
  const clean = 1 - Math.min(p.clean, 4) * 0.05;
  const raw = cover === 'third' ? 690 : 780 + p.value * 0.024 + (YEAR - p.year) * 25;
  return round2(raw * age * clean * (CITY_FACTOR[p.city] ?? 1) * ins.factor);
}

function priceOf(p: Profile, ins: Insurer, cover: Cover, addons: string[], deductible: number) {
  const d = cover === 'full' ? (DEDUCTIBLES.find((o) => o.value === deductible)?.factor ?? 1) : 1;
  const base = round2(basePrice(p, ins, cover) * d);
  const extras = ADDONS.filter((a) => addons.includes(a.id) && (cover === 'full' || !a.fullOnly));
  const extra = extras.reduce((t, a) => t + a.price, 0);
  const vat = round2((base + extra) * VAT);
  return { base, extras, extra, vat, total: round2(base + extra + vat) };
}
/* ───────── the number plate ───────── */
const LATIN: Record<string, string> = {
  'ا': 'A', 'ب': 'B', 'ح': 'J', 'د': 'D', 'ر': 'R', 'س': 'S', 'ص': 'X', 'ط': 'T', 'ع': 'E',
  'ق': 'G', 'ك': 'K', 'ل': 'L', 'م': 'Z', 'ن': 'N', 'ه': 'H', 'و': 'U', 'ى': 'V',
};

/** Splits free text such as "ر ن د 4821" into the letter and digit cells */
function Plate({ text }: { text: string }) {
  const digits = text.match(/\d+/g)?.join(' ') ?? '';
  const letters = text.replace(/\d+/g, ' ').trim().split(/\s+/).filter(Boolean);
  return (
    <span className={x.plate} role="img" aria-label={`لوحة ${text}`}>
      <span className={x.plateLetters}>
        {letters.map((l, i) => (
          <span key={i}><b>{l}</b><small>{LATIN[l]}</small></span>
        ))}
      </span>
      <span className={x.plateDigits} dir="ltr"><b>{digits}</b></span>
      <i>السعودية</i>
    </span>
  );
}

function Blank({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className={x.blank}>
      <h2>{title}</h2>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}

function Back({ to, go, label }: { to: string; go: () => void; label: string }) {
  return (
    <Link to={to} go={go} className={x.back}><Icon name="arrowR" size={18} />{label}</Link>
  );
}
/* ───────── start: vehicle and driver ───────── */
type Draft = Record<keyof Profile, string>;
const toDraft = (p: Profile | null): Draft => ({
  make: p?.make ?? '',
  model: p?.model ?? '',
  year: String(p?.year ?? YEAR - 3),
  value: p ? String(p.value) : '',
  city: p?.city ?? '',
  letters: p?.letters ?? '',
  digits: p?.digits ?? '',
  name: p?.name ?? '',
  age: p ? String(p.age) : '',
  mobile: p?.mobile ?? '',
  clean: String(p?.clean ?? 0),
});
function validate(d: Draft) {
  const e: Partial<Draft> = {};
  if (!d.make) e.make = 'اختر الشركة المصنعة';
  if (!d.model) e.model = 'اختر الطراز';
  if (!d.city) e.city = 'اختر المدينة';
  if (!(+d.value >= 10000 && +d.value <= 900000)) e.value = 'اكتب قيمة بين 10,000 و900,000 ر.س';
  if (!/^[ابحدرسصطعقكلمنهوى]( ?[ابحدرسصطعقكلمنهوى]){2}$/.test(d.letters.trim())) e.letters = 'ثلاثة من: ا ب ح د ر س ص ط ع ق ك ل م ن ه و ى';
  if (!/^\d{1,4}$/.test(d.digits)) e.digits = 'من 1 إلى 4 أرقام';
  if (d.name.trim().split(/\s+/).length < 2) e.name = 'اكتب الاسم الأول واسم العائلة';
  if (!(+d.age >= 18 && +d.age <= 80)) e.age = 'العمر بين 18 و80';
  if (!/^05\d{8}$/.test(d.mobile)) e.mobile = 'رقم يبدأ بـ 05 من 10 خانات';
  return e;
}

function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <label className={x.field}>
      <span>{label}</span>
      {children}
      {error && (
        <em className={x.err} role="alert">{error}</em>
      )}
    </label>
  );
}

function Start({ profile, onSave }: { profile: Profile | null; onSave: (p: Profile) => void }) {
  const [d, setD] = useState<Draft>(() => toDraft(profile));
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const errors: Partial<Draft> = tried ? validate(d) : {};
  const set = (k: keyof Draft, v: string) => setD((o) => ({ ...o, [k]: v, ...(k === 'make' ? { model: '' } : {}) }));
  const bind = (k: keyof Draft) => ({
    value: d[k],
    className: x.input,
    'aria-invalid': !!errors[k],
    onChange: (e: { target: { value: string } }) => set(k, e.target.value),
  });

  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    setTried(true);
    if (Object.keys(validate(d)).length) return;
    run(() =>
      onSave({
        make: d.make, model: d.model, year: +d.year, value: +d.value, city: d.city,
        letters: d.letters.replace(/ /g, '').split('').join(' '), digits: d.digits,
        name: d.name.trim(), age: +d.age, mobile: d.mobile, clean: +d.clean,
      }),
    );
  };

  return (
    <form className={x.page} onSubmit={submit} noValidate>
      <header className={x.titleRow}>
        <h1>تسعيرة سيارة</h1>
      </header>

      <div className={x.entry}>
        <label htmlFor="tg-letters">حروف اللوحة</label>
        <label htmlFor="tg-digits">أرقام اللوحة</label>
        <div className={`${x.plate} ${x.plateInput}`}>
          <span className={x.plateLetters}>
            <input id="tg-letters" {...bind('letters')} className={x.plateField} maxLength={5} placeholder="ب ح د" autoComplete="off" />
            <small dir="rtl" aria-hidden="true">
              {d.letters.replace(/ /g, '').split('').map((l, i) => <span key={i}>{LATIN[l]}</span>)}
            </small>
          </span>
          <span className={x.plateDigits}>
            <input id="tg-digits" {...bind('digits')} className={x.plateField} inputMode="numeric" maxLength={4} dir="ltr" placeholder="0000" autoComplete="off" />
          </span>
          <i>السعودية</i>
        </div>
        <em className={x.err} role="alert">{errors.letters}</em>
        <em className={x.err} role="alert">{errors.digits}</em>
      </div>

      <fieldset className={x.group}>
        <legend>السيارة</legend>
        <div className={x.two}>
          <Field label="الشركة المصنعة" error={errors.make}>
            <select {...bind('make')}>
              <option value="">اختر</option>
              {Object.keys(CARS).map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </Field>
          <Field label="الطراز" error={errors.model}>
            <select {...bind('model')} disabled={!d.make}>
              <option value="">{d.make ? 'اختر' : 'اختر المصنع أولا'}</option>
              {(CARS[d.make] ?? []).map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </Field>
          <Field label="سنة الصنع">
            <select {...bind('year')}>
              {YEARS.map((y) => (
                <option key={y}>{y}</option>
              ))}
            </select>
          </Field>
          <Field label="القيمة التقديرية (ر.س)" error={errors.value}><input {...bind('value')} inputMode="numeric" dir="ltr" /></Field>
        </div>
      </fieldset>

      <fieldset className={x.group}>
        <legend>السائق</legend>
        <div className={x.two}>
          <div className={x.wide}><Field label="الاسم" error={errors.name}><input {...bind('name')} autoComplete="off" /></Field></div>
          <Field label="العمر" error={errors.age}><input {...bind('age')} inputMode="numeric" dir="ltr" /></Field>
          <Field label="المدينة" error={errors.city}>
            <select {...bind('city')}>
              <option value="">اختر</option>
              {CITIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Field>
          <Field label="رقم الجوال" error={errors.mobile}><input {...bind('mobile')} inputMode="tel" maxLength={10} dir="ltr" placeholder="05xxxxxxxx" /></Field>
          <Field label="سنوات بلا مطالبات">
            <select {...bind('clean')}>
              {[0, 1, 2, 3, 4].map((n) => (
                <option key={n} value={n}>{n === 4 ? '4 أو أكثر' : n}</option>
              ))}
            </select>
          </Field>
        </div>
      </fieldset>

      <button type="submit" className={`${x.primary} ${x.big}`} disabled={pending}>{pending ? 'جار الحساب…' : 'اعرض العروض'}</button>
    </form>
  );
}
/* ───────── quotes list ───────── */
type Filter = 'all' | Cover;

type Copy = (text: string) => void;

function Quotes({ profile, addons, deductible, copy, href, go }: { profile: Profile; addons: string[]; deductible: number; copy: Copy; href: Href; go: Go }) {
  const [filter, setFilter] = useState<Filter>('all');
  const [agency, setAgency] = useState(false);
  const [sort, setSort] = useState<'price' | 'speed'>('price');
  const list = INSURERS.flatMap((ins) => (['third', 'full'] as const).map((cover) => ({ ins, cover, p: priceOf(profile, ins, cover, addons, deductible) })))
    .filter((q) => (filter === 'all' || q.cover === filter) && (!agency || (q.cover === 'full' && q.ins.repair === 'agency')))
    .sort((a, b) => (sort === 'price' ? a.p.total - b.p.total : (a.cover === 'full' ? a.ins.days : 99) - (b.cover === 'full' ? b.ins.days : 99) || a.p.total - b.p.total));
  const cheapest = Math.min(...list.map((q) => q.p.total));

  const picked = ADDONS.filter((a) => addons.includes(a.id)).map((a) => a.label);
  const comparison = () =>
    [
      `مقارنة تأمين: ${profile.make} ${profile.model} ${profile.year}`,
      ...list.map(({ ins, cover, p }) =>
        `${ins.name} | ${coverName(cover)}${cover === 'full' ? ` | تحمل ${money(deductible)}` : ''} | ${money(p.total)} شامل الضريبة`),
    ].join('\n');

  return (
    <div className={x.page}>
      <header className={x.head}>
        <h1>العروض</h1>
        <div className={x.carLine}>
          <span>{profile.make} {profile.model} {profile.year}</span>
          <Plate text={`${profile.letters} ${profile.digits}`} />
          <Link to={href('start')} go={() => go('start')} className={x.textLink}>تعديل</Link>
        </div>
      </header>
      <div className={x.seg} role="group" aria-label="نوع التأمين">
        {(['all', 'third', 'full'] as const).map((f) => (
          <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}>{f === 'all' ? 'الكل' : coverName(f)}</button>
        ))}
      </div>
      <div className={x.tools}>
        <label className={x.check}><input type="checkbox" checked={agency} onChange={(e) => setAgency(e.target.checked)} />ورش الوكالة فقط</label>
        <select className={`${x.input} ${x.sort}`} aria-label="ترتيب العروض" value={sort} onChange={(e) => setSort(e.target.value as 'price' | 'speed')}>
          <option value="price">الأقل سعرا</option>
          <option value="speed">الأسرع إصلاحا</option>
        </select>
      </div>

      <p className={x.basis}>
        الأسعار بتحمل {money(deductible)} للشامل، {picked.length ? `ومنافع: ${picked.join('، ')}` : 'دون منافع إضافية'}.
        {ADDONS.some((a) => a.fullOnly && addons.includes(a.id)) && ' منافع الشامل لا تحتسب على ضد الغير.'}
      </p>
      {list.length > 0 && <button type="button" className={x.textBtn} onClick={() => copy(comparison())}>انسخ المقارنة</button>}

      {list.length === 0 ? (
        <Blank
          title="لا عروض تطابق اختيارك"
          hint="ورش الوكالة متاحة في التأمين الشامل فقط."
          action={
            <button
              type="button"
              className={x.btn}
              onClick={() => {
                setFilter('all');
                setAgency(false);
              }}
            >
              امسح التصفية
            </button>
          }
        />
      ) : (
        <ul className={x.quotes}>
          {list.map(({ ins, cover, p }) => (
            <li key={`${ins.id}-${cover}`}>
              <Link to={href('offer', `${ins.id}-${cover}`)} go={() => go('offer', `${ins.id}-${cover}`)} className={x.quote}>
                <span className={x.qBody}>
                  <strong>{ins.name}</strong>
                  <small>{cover === 'full' ? `شامل، ${ins.repair === 'agency' ? 'ورش الوكالة' : 'ورش معتمدة'}، إصلاح خلال ${workDays(ins.days)}` : 'ضد الغير، أضرار الغير فقط'}</small>
                  {p.total === cheapest && <span className={x.cheap}>الأرخص في القائمة</span>}
                </span>
                <span className={x.qPrice}><b>{money(p.total)}</b><small>سنويا</small></span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className={x.fine}>الأسعار تقديرية لشركات خيالية وتشمل ضريبة القيمة المضافة 15%.</p>
    </div>
  );
}
/* ───────── offer: add-ons and price ───────── */
interface OfferProps {
  profile: Profile; ins: Insurer; cover: Cover; addons: string[]; deductible: number;
  onToggle: (id: string) => void; onDeductible: (v: number) => void; onBuy: () => void;
  href: Href; go: Go;
}

function Offer({ profile, ins, cover, addons, deductible, onToggle, onDeductible, onBuy, href, go }: OfferProps) {
  const p = priceOf(profile, ins, cover, addons, deductible);
  const open = ADDONS.filter((a) => cover === 'full' || !a.fullOnly);
  return (
    <div className={x.page}>
      <Back to={href('quotes')} go={() => go('quotes')} label="كل العروض" />
      <header className={x.head}>
        <h1>{ins.name}</h1>
        <p>تأمين {coverName(cover)}{cover === 'full' && `. ${ins.note}`}</p>
        <Plate text={`${profile.letters} ${profile.digits}`} />
      </header>

      {cover === 'full' && (
        <section className={x.stack}>
          <h2>مبلغ التحمل</h2>
          <div className={x.seg} role="group" aria-label="مبلغ التحمل عند المطالبة">
            {DEDUCTIBLES.map((o) => (
              <button key={o.value} type="button" aria-pressed={deductible === o.value} onClick={() => onDeductible(o.value)}>{money(o.value)}</button>
            ))}
          </div>
        </section>
      )}

      <section className={x.schedule}>
        <h2>التغطية الأساسية</h2>
        <ul className={x.includes}>
          <li>أضرار الغير حتى {money(10_000_000)}</li>
          {cover === 'full' ? (
            <>
              <li>أضرار سيارتك من التصادم والحريق والسرقة</li>
              <li>حتى القيمة التقديرية {money(profile.value)}</li>
            </>
          ) : (
            <li className={x.no}>أضرار سيارتك غير مشمولة</li>
          )}
        </ul>
        <h2>المنافع الإضافية</h2>
        <ul>
          {open.map((a) => (
            <li key={a.id}>
              <button type="button" className={x.addon} aria-pressed={addons.includes(a.id)} onClick={() => onToggle(a.id)}>
                <span className={x.tick} aria-hidden="true">{addons.includes(a.id) && <Icon name="check" size={16} />}</span>
                <span className={x.qBody}><strong>{a.label}</strong><small>{a.hint}</small></span>
                <span className={x.addPrice}>{money(a.price)}</span>
              </button>
            </li>
          ))}
        </ul>
        <dl className={x.sum}>
          <div><dt>القسط الأساسي</dt><dd>{money(p.base)}</dd></div>
          <div><dt>المنافع الإضافية</dt><dd>{money(p.extra)}</dd></div>
          <div><dt>ضريبة 15%</dt><dd>{money(p.vat)}</dd></div>
          <div className={x.total}><dt>الإجمالي</dt><dd>{money(p.total)}</dd></div>
        </dl>
      </section>

      <div className={x.buyBar}>
        <div aria-live="polite"><small>الإجمالي السنوي</small><strong>{money(p.total)}</strong></div>
        <button type="button" className={x.primary} onClick={onBuy}>أصدر الوثيقة</button>
      </div>
    </div>
  );
}

function Checkout({ profile, ins, total, onDone }: { profile: Profile; ins: Insurer; total: number; onDone: (startIn: number) => void }) {
  const [startIn, setStartIn] = useState(0);
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  return (
    <form
      className={x.stack}
      onSubmit={(e) => {
        e.preventDefault();
        if (!agree) {
          setError('ضع علامة على صحة البيانات قبل الإصدار');
          return;
        }
        run(() => onDone(startIn), 1200);
      }}
    >
      <p>{ins.name} باسم {profile.name}، {money(total)} شامل الضريبة</p>
      <label className={x.field}>
        <span>بداية التغطية</span>
        <select className={x.input} value={startIn} onChange={(e) => setStartIn(+e.target.value)}>
          {[0, 1, 7].map((n) => (
            <option key={n} value={n}>{gDate(addDays(todayIso(), n), { day: 'numeric', month: 'long', year: 'numeric' })}</option>
          ))}
        </select>
      </label>
      <label className={x.check}>
        <input
          type="checkbox"
          checked={agree}
          onChange={(e) => {
            setAgree(e.target.checked);
            setError('');
          }}
        />
        البيانات المدخلة صحيحة
      </label>
      {error && (
        <em className={x.err} role="alert">{error}</em>
      )}
      <p className={x.fine}>لا نطلب أي بيانات بطاقة ولا يُخصم مبلغ.</p>
      <button type="submit" className={`${x.primary} ${x.big}`} disabled={pending}>{pending ? 'جار الإصدار…' : 'أصدر الوثيقة'}</button>
    </form>
  );
}
/* ───────── policy card ───────── */
function PolicyCard({ policy }: { policy: Policy }) {
  const left = daysLeft(policy.end);
  const tone = policy.cancelled || left < 0 ? x.bad : !policy.external && policy.start > todayIso() ? x.muted : left <= 30 ? x.warn : x.ok;
  return (
    <article className={x.doc}>
      <div className={x.docTop}>
        <div><strong>{insurerName(policy)}</strong><span>{policy.external ? 'وثيقة مضافة يدويا' : `تأمين ${coverName(policy.cover)}`}</span></div>
        <span dir="ltr" className={x.docNo}>{policy.number}</span>
      </div>
      <div className={x.docPlate}><Plate text={policy.plate} /><p className={tone}>{statusOf(policy)}</p></div>
      <dl className={x.ruled}>
        <div><dt>السيارة</dt><dd>{policy.car}</dd></div>
        {policy.holder && <div><dt>المؤمن له</dt><dd>{policy.holder}</dd></div>}
        {!policy.external && <div><dt>من</dt><dd>{fullDate(policy.start)}</dd></div>}
        <div><dt>إلى</dt><dd>{fullDate(policy.end)}</dd></div>
      </dl>
    </article>
  );
}

function AddPolicy({ onAdd }: { onAdd: (p: Policy) => void }) {
  const [d, setD] = useState({ company: '', number: '', plate: '', car: '', total: '', end: '' });
  const [tried, setTried] = useState(false);
  const errors = {
    company: d.company.trim() ? '' : 'اكتب اسم شركة التأمين',
    number: d.number.trim() ? '' : 'اكتب رقم الوثيقة كما في المستند',
    plate: d.plate.trim() ? '' : 'اكتب حروف اللوحة وأرقامها',
    car: d.car.trim() ? '' : 'اكتب نوع السيارة وسنتها',
    total: +d.total > 0 ? '' : 'اكتب القسط بالأرقام',
    end: d.end ? '' : 'اختر تاريخ الانتهاء',
  };
  const bind = (k: keyof typeof d) => ({
    value: d[k],
    className: x.input,
    'aria-invalid': tried && !!errors[k],
    onChange: (e: { target: { value: string } }) => setD((o) => ({ ...o, [k]: e.target.value })),
  });
  const err = (k: keyof typeof d) => (tried ? errors[k] : '');
  return (
    <form
      className={x.stack}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        if (Object.values(errors).some(Boolean)) return;
        onAdd({
          id: `p-${uid()}`, external: true, insurer: d.company.trim(), number: d.number.trim(), plate: d.plate.trim(), car: d.car.trim(),
          total: round2(+d.total), end: d.end, start: '', holder: '', cover: 'full', addons: [], deductible: 0,
        });
      }}
    >
      <Field label="شركة التأمين" error={err('company')}><input {...bind('company')} autoComplete="off" /></Field>
      <Field label="رقم الوثيقة" error={err('number')}><input {...bind('number')} dir="ltr" autoComplete="off" /></Field>
      <Field label="اللوحة" error={err('plate')}><input {...bind('plate')} autoComplete="off" /></Field>
      <Field label="السيارة" error={err('car')}><input {...bind('car')} autoComplete="off" /></Field>
      <Field label="القسط السنوي (ر.س)" error={err('total')}><input {...bind('total')} inputMode="decimal" dir="ltr" /></Field>
      <Field label="تاريخ الانتهاء" error={err('end')}><input type="date" {...bind('end')} /></Field>
      <button type="submit" className={`${x.primary} ${x.big}`}>أضف الوثيقة</button>
    </form>
  );
}

interface PoliciesProps {
  policies: Policy[]; param: string; href: Href; go: Go; copy: Copy;
  onCancel: (id: string) => void; onRestore: (id: string) => void; onRenew: (id: string) => void;
  onAdd: (p: Policy) => void; onRemove: (id: string) => void;
}

function Policies({ policies, param, href, go, copy, onCancel, onRestore, onRenew, onAdd, onRemove }: PoliciesProps) {
  if (param === 'new')
    return (
      <div className={x.page}>
        <Back to={href('policy')} go={() => go('policy')} label="وثائقي" />
        <h1 className={x.title}>أضف وثيقتك الحالية</h1>
        <AddPolicy onAdd={onAdd} />
      </div>
    );
  const chosen = param ? policies.find((p) => p.id === param) : policies[0];
  if (param && !chosen)
    return (
      <div className={x.page}>
        <h1 className={x.title}>الوثيقة غير موجودة</h1>
        <Blank title="لا توجد وثيقة بهذا الرقم" action={<Back to={href('policy')} go={() => go('policy')} label="وثائقي" />} />
      </div>
    );
  return (
    <div className={x.page}>
      <header className={x.head}><h1>وثائقي</h1></header>
      {!chosen ? (
        <Blank
          title="لا وثائق بعد"
          hint="أصدر وثيقة من العروض أو أضف وثيقتك الحالية."
          action={
            <Link to={href('start')} go={() => go('start')} className={x.primary}>ابدأ المقارنة</Link>
          }
        />
      ) : (
        <>
          <PolicyCard policy={chosen} />
          <button
            type="button"
            className={x.textBtn}
            onClick={() => copy(`وثيقة ${chosen.number}\n${insurerName(chosen)}\n${chosen.car}، اللوحة ${chosen.plate}\nالقسط: ${money(chosen.total)}\nتنتهي في ${fullDate(chosen.end)}\nالحالة: ${statusOf(chosen)}`)}
          >
            انسخ للواتساب
          </button>
          {chosen.external ? (
            <div className={x.actions}>
              <button type="button" className={x.danger} onClick={() => onRemove(chosen.id)}>احذف الوثيقة</button>
            </div>
          ) : (
          <>
          <section className={x.schedule}>
            <h2>المنافع الإضافية</h2>
            {chosen.addons.length ? (
              <ul>
                {ADDONS.filter((a) => chosen.addons.includes(a.id)).map((a) => (
                  <li key={a.id} className={x.priced}><span>{a.label}</span><span>{money(a.price)}</span></li>
                ))}
              </ul>
            ) : (
              <p className={x.priced}>لا منافع إضافية على هذه الوثيقة.</p>
            )}
            <dl className={x.sum}>
              {chosen.cover === 'full' && <div><dt>التحمل</dt><dd>{money(chosen.deductible)}</dd></div>}
              <div className={x.total}><dt>القسط شامل الضريبة</dt><dd>{money(chosen.total)}</dd></div>
            </dl>
          </section>
          <div className={x.actions}>
            {isActive(chosen) && <Link to={href('claim', 'new')} go={() => go('claim', 'new')} className={x.primary}>قدم مطالبة</Link>}
            {!chosen.cancelled && daysLeft(chosen.end) <= 30 && !policies.some((q) => !q.cancelled && q.plate === chosen.plate && q.end > chosen.end) && (
              <button type="button" className={x.primary} onClick={() => onRenew(chosen.id)}>جدد</button>
            )}
            {!chosen.cancelled && daysLeft(chosen.end) >= 0 && <button type="button" className={x.danger} onClick={() => onCancel(chosen.id)}>ألغ الوثيقة</button>}
            {chosen.cancelled && <button type="button" className={x.btn} onClick={() => onRestore(chosen.id)}>تراجع عن الإلغاء</button>}
          </div>
          </>
          )}
          {policies.length > 1 && (
            <section>
              <h2 className={x.h2}>وثائق أخرى</h2>
              <ul className={x.rows}>
                {policies
                  .filter((p) => p.id !== chosen.id)
                  .map((p) => (
                    <li key={p.id}>
                      <Link to={href('policy', p.id)} go={() => go('policy', p.id)} className={x.rowLink}>
                        <span>{p.car}<small>{insurerName(p)}، {statusOf(p)}</small></span>
                        <Plate text={p.plate} />
                      </Link>
                    </li>
                  ))}
              </ul>
            </section>
          )}
        </>
      )}
      <Link to={href('policy', 'new')} go={() => go('policy', 'new')} className={x.textLink}>أضف وثيقتك الحالية</Link>
    </div>
  );
}
/* ───────── claim wizard and status ───────── */
function Wizard({ policies, copy, onSubmit }: { policies: Policy[]; copy: Copy; onSubmit: (c: Omit<Claim, 'id' | 'number' | 'stage' | 'filed'>) => void }) {
  const [step, setStep] = useState(0);
  const [policyId, setPolicyId] = useState(policies[0].id);
  const [date, setDate] = useState(todayIso());
  const [kind, setKind] = useState('');
  const [zones, setZones] = useState<string[]>([]);
  const [story, setStory] = useState('');
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const policy = policies.find((p) => p.id === policyId) ?? policies[0];
  const steps = ['الوثيقة', 'الحادث', 'الضرر', 'المراجعة'];

  const check = () => {
    if (step === 0 && (!date || date > todayIso())) return 'اختر تاريخ اليوم أو قبله';
    if (step === 0 && date < policy.start) return `اختر تاريخا من ${fullDate(policy.start)} أو بعده`;
    if (step === 1 && !kind) return 'اختر نوع الحادث';
    if (step === 1 && policy.cover === 'third' && kind !== 'crash') return 'وثيقة ضد الغير تغطي التصادم فقط';
    if (step === 1 && kind === 'flood' && !policy.addons.includes('nature')) return 'الوثيقة لا تشمل منفعة السيول والبرد، اختر وثيقة تشملها';
    if (step === 2 && kind !== 'theft' && !zones.length) return 'حدد موضعا واحدا على الأقل';
    if (step === 2 && story.trim().length < 15) return 'صف ما حدث في 15 حرفا على الأقل';
    return '';
  };
  const next = (e: FormEvent) => {
    e.preventDefault();
    const msg = check();
    setError(msg);
    if (msg) return;
    if (step < 3) setStep(step + 1);
    else run(() => onSubmit({ policyId, date, kind, zones: kind === 'theft' ? [] : zones, story: story.trim() }), 1100);
  };
  const toggle = (id: string) => {
    setZones((z) => (z.includes(id) ? z.filter((v) => v !== id) : [...z, id]));
    setError('');
  };

  return (
    <form className={x.wizard} onSubmit={next} noValidate>
      <p className={x.steps} aria-live="polite">{step + 1} من {steps.length}: {steps[step]}</p>

      {step === 0 && (
        <div className={x.stack}>
          <Field label="الوثيقة">
            <select className={x.input} value={policyId} onChange={(e) => setPolicyId(e.target.value)}>
              {policies.map((p) => (
                <option key={p.id} value={p.id}>{p.car}، {coverName(p.cover)}</option>
              ))}
            </select>
          </Field>
          <Field label="تاريخ الحادث"><input type="date" className={x.input} value={date} max={todayIso()} onChange={(e) => setDate(e.target.value)} /></Field>
        </div>
      )}
      {step === 1 && (
        <div className={x.kinds} role="group" aria-label="نوع الحادث">
          {KINDS.map((k) => (
            <button
              key={k.id}
              type="button"
              aria-pressed={kind === k.id}
              onClick={() => {
                setKind(k.id);
                setError('');
              }}
            >
              <span className={x.radio} aria-hidden="true" />
              {k.label}
            </button>
          ))}
        </div>
      )}
      {step === 2 && (
        <div className={x.stack}>
          {kind !== 'theft' && <h2>أين الضرر؟</h2>}
          {kind !== 'theft' && <div className={x.carMap}>
            {ZONES.map((z) => (
              <button key={z.id} type="button" className={x[`zone_${z.id}`]} aria-pressed={zones.includes(z.id)} onClick={() => toggle(z.id)}>
                {zones.includes(z.id) && <Icon name="check" size={14} />}
                {z.label}
              </button>
            ))}
          </div>}
          <Field label="ماذا حدث؟"><textarea className={x.input} rows={3} value={story} maxLength={300} onChange={(e) => setStory(e.target.value)} /></Field>
        </div>
      )}
      {step === 3 && (
        <>
        <dl className={x.review}>
          <div><dt>السيارة</dt><dd>{policy.car}</dd></div>
          <div><dt>التاريخ</dt><dd>{gDate(date)}</dd></div>
          <div><dt>النوع</dt><dd>{KINDS.find((k) => k.id === kind)?.label}</dd></div>
          {kind !== 'theft' && <div><dt>الموضع</dt><dd>{ZONES.filter((z) => zones.includes(z.id)).map((z) => z.label).join('، ')}</dd></div>}
          <div><dt>الوصف</dt><dd>{story}</dd></div>
          <div><dt>التحمل المتوقع</dt><dd>{deductibleText(policy, kind)}</dd></div>
        </dl>
        <button type="button" className={x.textBtn} onClick={() => copy(claimText(policy, { kind, zones: kind === 'theft' ? [] : zones, date, story: story.trim() }))}>انسخ بيانات البلاغ</button>
        </>
      )}

      {error && (
        <em className={x.err} role="alert">{error}</em>
      )}
      <div className={x.actions}>
        <button type="submit" className={x.primary} disabled={pending}>{pending ? 'جار الإرسال…' : step === 3 ? 'أرسل المطالبة' : 'التالي'}</button>
        {step > 0 && (
          <button
            type="button"
            className={x.btn}
            disabled={pending}
            onClick={() => {
              setStep(step - 1);
              setError('');
            }}
          >
            السابق
          </button>
        )}
      </div>
    </form>
  );
}

function ClaimStatus({ claim, policy, copy, onAdvance, onWithdraw }: { claim: Claim; policy?: Policy; copy: Copy; onAdvance: () => void; onWithdraw: () => void }) {
  const done = claim.stage >= STAGES.length - 1;
  return (
    <>
      <header className={x.claimHead}>
        <h1>
          مطالبة <span dir="ltr">{claim.number}</span>
        </h1>
        {policy && <Plate text={policy.plate} />}
        <p>{KINDS.find((k) => k.id === claim.kind)?.label}، {policy?.car}، بتاريخ {gDate(claim.date)}</p>
        {claim.story && <p className={x.fine}>{claim.story}</p>}
        <button type="button" className={x.textBtn} onClick={() => copy(claimText(policy, claim))}>انسخ بيانات البلاغ</button>
      </header>
      <ol className={x.track}>
        {STAGES.map((st, i) => (
          <li key={st.label} className={i < claim.stage || done ? x.past : i === claim.stage ? x.now : ''} aria-current={i === claim.stage ? 'step' : undefined}>
            <i>{i + 1}</i>
            <div><strong>{st.label}</strong><small>{i === claim.stage && !done ? `الحالية: ${st.hint}` : st.hint}</small></div>
          </li>
        ))}
      </ol>
      {!done && (
        <div className={x.actions}>
          <button type="button" className={x.textBtn} onClick={onAdvance}>تحديث الحالة</button>
          {claim.stage < 2 && (
            <button type="button" className={x.danger} onClick={onWithdraw}>اسحب المطالبة</button>
          )}
        </div>
      )}
    </>
  );
}
/* ───────── app ───────── */
export default function Taghtiya() {
  const { page, param, go, href } = useRoute('taghtiya', PAGES, PAGES[0]);
  const [profile, setProfile] = usePersisted<Profile | null>('taghtiya:profile-v2', null);
  const [policies, setPolicies] = usePersisted<Policy[]>('taghtiya:policies-v2', seedPolicies);
  const [claims, setClaims] = usePersisted<Claim[]>('taghtiya:claims-v2', seedClaims);
  const [addons, setAddons] = usePersisted<string[]>('taghtiya:addons-v2', []);
  const [deductible, setDeductible] = usePersisted<number>('taghtiya:deductible-v2', 1000);
  const [buying, setBuying] = useState(false);
  const [confirm, setConfirm] = useState<{ type: 'policy' | 'claim' | 'renew' | 'remove'; id: string } | null>(null);
  const [withdrawn, setWithdrawn] = useState<Claim | null>(null);
  const [toast, show] = useToast();
  const copy: Copy = (text) => {
    const failed = () => show('تعذر النسخ، اسمح بالوصول إلى الحافظة', 'err');
    if (!navigator.clipboard) return failed();
    navigator.clipboard.writeText(text).then(() => show('تم النسخ'), failed);
  };

  const titles: Record<Page, string> = { start: 'بيانات السيارة', quotes: 'العروض', offer: 'تفاصيل العرض', policy: 'وثائقي', claim: 'المطالبات' };
  useTitle(`${titles[page]} | تغطية`);

  const [insId, coverId] = param.split('-');
  const ins = page === 'offer' ? insurerOf(insId) : undefined;
  const cover: Cover | undefined = coverId === 'third' || coverId === 'full' ? coverId : undefined;
  const active = policies.filter(isActive);
  const target = policies.find((p) => p.id === confirm?.id);
  const openClaims = claims.filter((c) => c.stage < STAGES.length - 1).length;

  useStartBlank(() => {
    // seeded ids are known, so policies and claims the visitor added stay
    setPolicies((list) => list.filter((p) => !SEED_IDS.includes(p.id)));
    setClaims((list) => list.filter((c) => !SEED_IDS.includes(c.id) && !SEED_IDS.includes(c.policyId)));
    setWithdrawn(null);
    setConfirm(null);
    setBuying(false);
    go('policy');
  });

  const buy = (startIn: number) => {
    if (!profile || !ins || !cover) return;
    const quote = priceOf(profile, ins, cover, addons, deductible);
    const start = addDays(todayIso(), startIn);
    const id = `p-${uid()}`;
    setPolicies((list) => [
      {
        id,
        number: `TG-${cover === 'full' ? 'MV' : 'TP'}-0386-${118427 + (list.length + 1) * 137}`,
        insurer: ins.id,
        cover,
        addons: quote.extras.map((a) => a.id),
        deductible,
        total: quote.total,
        start,
        end: addDays(start, 365),
        plate: `${profile.letters} ${profile.digits}`,
        car: `${profile.make} ${profile.model} ${profile.year}`,
        holder: profile.name,
      },
      ...list,
    ]);
    setBuying(false);
    show('صدرت وثيقتك');
    go('policy', id);
  };

  const fileClaim = (data: Omit<Claim, 'id' | 'number' | 'stage' | 'filed'>) => {
    const id = `c-${uid()}`;
    setClaims((list) => [{ ...data, id, number: `CLM-${String(YEAR).slice(2)}-${String(Math.max(41877, ...list.map((c) => Number(c.number.slice(-6)))) + 53).padStart(6, '0')}`, stage: 0, filed: todayIso() }, ...list]);
    show('استلمنا مطالبتك');
    go('claim', id);
  };

  const doConfirm = () => {
    if (!confirm) return;
    if (confirm.type === 'policy') {
      setPolicies((list) => list.map((p) => (p.id === confirm.id ? { ...p, cancelled: true } : p)));
      show('ألغيت الوثيقة');
    } else if (confirm.type === 'renew' && target) {
      const next = addDays(target.end, 1);
      const start = next > todayIso() ? next : todayIso();
      const id = `p-${uid()}`;
      setPolicies((list) => [
        { ...target, id, number: `${target.number.slice(0, -6)}${String(118427 + (list.length + 1) * 137).padStart(6, '0')}`, start, end: addDays(start, 365) },
        ...list,
      ]);
      show('صدرت وثيقة التجديد');
      go('policy', id);
    } else if (confirm.type === 'remove') {
      setPolicies((list) => list.filter((p) => p.id !== confirm.id));
      show('حذفت الوثيقة');
      go('policy');
    } else if (confirm.type === 'claim') {
      setWithdrawn(claims.find((c) => c.id === confirm.id) ?? null);
      setClaims((list) => list.filter((c) => c.id !== confirm.id));
      go('claim');
    }
    setConfirm(null);
  };

  const needProfile = (
    <div className={x.page}>
      <h1 className={x.title}>لا عروض بعد</h1>
      <Blank
        title="أدخل بيانات سيارتك أولا"
        hint="نحسب العروض من بيانات السيارة والسائق."
        action={
          <Link to={href('start')} go={() => go('start')} className={x.primary}>أدخل البيانات</Link>
        }
      />
    </div>
  );

  const claim = claims.find((c) => c.id === param);
  let body;
  if (page === 'start')
    body = (
      <Start
        profile={profile}
        onSave={(p) => {
          setProfile(p);
          go('quotes');
        }}
      />
    );
  else if (page === 'quotes') body = profile ? <Quotes profile={profile} addons={addons} deductible={deductible} copy={copy} href={href} go={go} /> : needProfile;
  else if (page === 'offer') {
    if (!profile) body = needProfile;
    else if (!ins || !cover)
      body = (
        <div className={x.page}>
          <h1 className={x.title}>العرض غير موجود</h1>
          <Blank title="لم نجد هذا العرض" action={<Back to={href('quotes')} go={() => go('quotes')} label="كل العروض" />} />
        </div>
      );
    else
      body = (
        <Offer
          profile={profile}
          ins={ins}
          cover={cover}
          addons={addons}
          deductible={deductible}
          onToggle={(id) => setAddons((a) => (a.includes(id) ? a.filter((v) => v !== id) : [...a, id]))}
          onDeductible={setDeductible}
          onBuy={() => setBuying(true)}
          href={href}
          go={go}
        />
      );
  } else if (page === 'policy') body = (
    <Policies
      policies={policies}
      param={param}
      href={href}
      go={go}
      copy={copy}
      onCancel={(id) => setConfirm({ type: 'policy', id })}
      onRenew={(id) => setConfirm({ type: 'renew', id })}
      onRemove={(id) => setConfirm({ type: 'remove', id })}
      onRestore={(id) => {
        setPolicies((list) => list.map((p) => (p.id === id ? { ...p, cancelled: false } : p)));
        show('أعيدت الوثيقة');
      }}
      onAdd={(p) => {
        setPolicies((list) => [p, ...list]);
        show('أضيفت الوثيقة');
        go('policy', p.id);
      }}
    />
  );
  else
    body = (
      <div className={x.page}>
        {param === 'new' ? (
          <>
            <Back to={href('claim')} go={() => go('claim')} label="المطالبات" />
            <h1 className={x.title}>مطالبة جديدة</h1>
            {active.length ? (
              <Wizard policies={active} copy={copy} onSubmit={fileClaim} />
            ) : (
              <Blank
                title="تحتاج وثيقة سارية"
                action={
                  <Link to={href('start')} go={() => go('start')} className={x.primary}>قارن العروض</Link>
                }
              />
            )}
          </>
        ) : claim ? (
          <>
            <Back to={href('claim')} go={() => go('claim')} label="المطالبات" />
            <ClaimStatus
              claim={claim}
              policy={policies.find((p) => p.id === claim.policyId)}
              copy={copy}
              onAdvance={() => {
                setClaims((list) => list.map((c) => (c.id === claim.id ? { ...c, stage: c.stage + 1 } : c)));
                show(`${claim.number}: ${STAGES[claim.stage + 1].label}`);
              }}
              onWithdraw={() => setConfirm({ type: 'claim', id: claim.id })}
            />
          </>
        ) : (
          <>
            <header className={x.head}><h1>{param ? 'المطالبة غير موجودة' : 'المطالبات'}</h1></header>
            <Link to={href('claim', 'new')} go={() => go('claim', 'new')} className={`${x.primary} ${x.big}`}>ابدأ مطالبة جديدة</Link>
            {withdrawn && (
              <p className={x.undo} role="status">
                سحبت المطالبة <span dir="ltr">{withdrawn.number}</span>
                <button
                  type="button"
                  className={x.textBtn}
                  onClick={() => {
                    setClaims((list) => [withdrawn, ...list]);
                    setWithdrawn(null);
                  }}
                >
                  تراجع
                </button>
              </p>
            )}
            {claims.length === 0 ? (
              <Blank title="لا مطالبات" hint="ابدأ مطالبة عند وقوع حادث على وثيقة سارية." />
            ) : (
              <ul className={x.rows}>
                {claims.map((c) => (
                  <li key={c.id}>
                    <Link to={href('claim', c.id)} go={() => go('claim', c.id)} className={x.rowLink}>
                      <span>
                        {KINDS.find((k) => k.id === c.kind)?.label} <span dir="ltr">{c.number}</span>
                        <small>{STAGES[c.stage].label}، قدمت {gDate(c.filed)}</small>
                        <small>المرحلة {c.stage + 1} من {STAGES.length}</small>
                      </span>
                      {policies.some((p) => p.id === c.policyId) && <Plate text={policies.find((p) => p.id === c.policyId)!.plate} />}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    );

  const asidePlate = profile ? `${profile.letters} ${profile.digits}` : policies[0]?.plate;
  const offerPrice = profile && ins && cover ? priceOf(profile, ins, cover, addons, deductible).total : 0;

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      aside={
        <div className={x.aside}>
          <p className={x.asideName}>تغطية</p>
          {asidePlate && <Plate text={asidePlate} />}
          <p>تأمين مركبات: عروض، وثائق، مطالبات</p>
        </div>
      }
      tabs={
        <nav className={x.tabs} aria-label="أقسام التطبيق">
          {([
            ['start', 'سيارتي'],
            ['quotes', 'العروض'],
            ['policy', 'وثائقي'],
            ['claim', 'المطالبات'],
          ] as const).map(([id, label]) => (
            <Link key={id} to={href(id)} go={() => go(id)} current={(page === 'offer' ? 'quotes' : page) === id} className={x.tab}>
              {label}
              {id === 'claim' && openClaims > 0 && <b>{openClaims}</b>}
            </Link>
          ))}
        </nav>
      }
      overlay={
        <>
          {buying && profile && ins && cover && (
            <Sheet title="إصدار الوثيقة" onClose={() => setBuying(false)}><Checkout profile={profile} ins={ins} total={offerPrice} onDone={buy} /></Sheet>
          )}
          {confirm && (
            <Sheet title={{ policy: 'إلغاء الوثيقة؟', claim: 'سحب المطالبة؟', renew: 'تجديد الوثيقة؟', remove: 'حذف الوثيقة؟' }[confirm.type]} onClose={() => setConfirm(null)}>
              <p>
                {confirm.type === 'policy' && target && `تتوقف التغطية فور الإلغاء. المبلغ المسترد التقديري ${money(refundOf(target))} حسب الأيام المتبقية.`}
                {confirm.type === 'claim' && 'تزال المطالبة من قائمتك، ويمكنك التراجع بعدها.'}
                {confirm.type === 'renew' && target && `وثيقة جديدة لمدة سنة بقسط ${money(target.total)} شامل الضريبة. لا يُخصم مبلغ الآن.`}
                {confirm.type === 'remove' && 'تحذف من قائمتك ولا يمكن استعادتها.'}
              </p>
              <div className={x.actions}>
                <button type="button" className={x.btn} onClick={() => setConfirm(null)}>رجوع</button>
                <button type="button" className={confirm.type === 'renew' ? x.primary : x.danger} onClick={doConfirm}>
                  {{ policy: 'ألغ الوثيقة', claim: 'اسحب المطالبة', renew: 'جدد', remove: 'احذف' }[confirm.type]}
                </button>
              </div>
            </Sheet>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      {body}
    </PhoneStage>
  );
}
