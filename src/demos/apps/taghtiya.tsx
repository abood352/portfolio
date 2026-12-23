import '@fontsource/cairo/400.css';
import '@fontsource/cairo/600.css';
import '@fontsource/cairo/700.css';
import '@fontsource/reem-kufi/700.css';
import { useId, useState, type FormEvent, type ReactNode } from 'react';
import x from './taghtiya.module.css';
import { Empty, PhoneStage, Sheet, TabBar, gDate, sar, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';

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
  mark: string;
  factor: number;
  repair: 'agency' | 'approved';
  days: number;
  note: string;
}
const INSURERS: Insurer[] = [
  { id: 'sahel', name: 'درع الساحل', mark: 'س', factor: 1, repair: 'approved', days: 5, note: 'شبكة ورش معتمدة في المدن الرئيسية' },
  { id: 'najd', name: 'مظلة نجد', mark: 'ن', factor: 1.14, repair: 'agency', days: 7, note: 'إصلاح الشامل في ورش الوكالة' },
  { id: 'waha', name: 'أمان الواحة', mark: 'و', factor: 0.92, repair: 'approved', days: 9, note: 'السعر الأخف وإصلاح أبطأ قليلا' },
  { id: 'rakaz', name: 'ركاز للتأمين', mark: 'ر', factor: 1.07, repair: 'agency', days: 4, note: 'أسرع اعتماد للمطالبات' },
];

interface Addon {
  id: string;
  label: string;
  hint: string;
  price: number;
  fullOnly?: boolean;
}
const ADDONS: Addon[] = [
  { id: 'road', label: 'مساعدة على الطريق', hint: 'سحب وبطارية وإطار', price: 95 },
  { id: 'driver', label: 'حوادث السائق', hint: 'تعويض إصابة السائق', price: 70 },
  { id: 'extra', label: 'سائق إضافي', hint: 'فرد آخر من العائلة', price: 120 },
  { id: 'gulf', label: 'دول الخليج', hint: 'تمتد التغطية خارج المملكة', price: 140 },
  { id: 'rent', label: 'سيارة بديلة', hint: 'حتى 10 أيام أثناء الإصلاح', price: 260, fullOnly: true },
  { id: 'glass', label: 'الزجاج والمرايا', hint: 'بلا تحمل', price: 110, fullOnly: true },
  { id: 'nature', label: 'السيول والبرد', hint: 'أضرار الكوارث الطبيعية', price: 160, fullOnly: true },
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

const seedPolicies = (): Policy[] => [
  {
    id: 'p-seed',
    number: 'TG-48213',
    insurer: 'sahel',
    cover: 'full',
    addons: ['road', 'glass'],
    deductible: 1000,
    total: 2386,
    start: addDays(todayIso(), -340),
    end: addDays(todayIso(), 25),
    plate: 'ر ن د 4821',
    car: 'رمال كثيب 4×4 2021',
    holder: 'نورة القحطاني',
  },
];
const seedClaims = (): Claim[] => [
  { id: 'c-seed', number: 'CL-7304', policyId: 'p-seed', kind: 'glass', zones: ['front'], date: addDays(todayIso(), -4), story: 'حصاة على طريق الدمام أحدثت شرخا في الزجاج الأمامي.', stage: 2, filed: addDays(todayIso(), -3) },
];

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

function basePrice(p: Profile, ins: Insurer, cover: Cover) {
  const age = p.age < 25 ? 1.35 : p.age < 30 ? 1.12 : 1;
  const clean = 1 - Math.min(p.clean, 4) * 0.05;
  const raw = cover === 'third' ? 690 : 780 + p.value * 0.024 + (YEAR - p.year) * 25;
  return Math.round(raw * age * clean * (CITY_FACTOR[p.city] ?? 1) * ins.factor);
}

function priceOf(p: Profile, ins: Insurer, cover: Cover, addons: string[], deductible: number) {
  const d = cover === 'full' ? (DEDUCTIBLES.find((o) => o.value === deductible)?.factor ?? 1) : 1;
  const base = Math.round(basePrice(p, ins, cover) * d);
  const extras = ADDONS.filter((a) => addons.includes(a.id) && (cover === 'full' || !a.fullOnly));
  const extra = extras.reduce((t, a) => t + a.price, 0);
  const vat = Math.round((base + extra) * VAT);
  return { base, extras, extra, vat, total: base + extra + vat };
}
/* ───────── the coverage shield ───────── */
const SHIELD = 'M80 6 148 30v52c0 46-29 76-68 92C41 158 12 128 12 82V30Z';

function Shield({ cover, count, size = 150 }: { cover: Cover; count: number; size?: number }) {
  const clip = useId();
  const total = cover === 'full' ? ADDONS.length : ADDONS.filter((a) => !a.fullOnly).length;
  const base = cover === 'full' ? 55 : 25;
  const step = (100 - base) / total;
  const pct = Math.round(base + step * count);
  // the shield spans y 6..174
  const H = 168;
  const baseH = (base / 100) * H;
  const bandH = (step / 100) * H;
  // below this size the caption is unreadable, so only the percentage is drawn, larger
  const compact = size < 120;
  return (
    <svg className={x.shield} width={size} height={size * 1.125} viewBox="0 0 160 180" role="img" aria-label={`اكتمال التغطية ${pct} بالمئة، ${count} من ${total} إضافات`}>
      <clipPath id={clip}><path d={SHIELD} /></clipPath>
      <path d={SHIELD} className={x.shieldBack} />
      <g clipPath={`url(#${clip})`}>
        <rect x="0" y={174 - baseH} width="160" height={baseH + 4} className={x.shieldBase} />
        {Array.from({ length: total }, (_, i) => (
          <rect key={i} x="0" y={174 - baseH - bandH * (i + 1)} width="160" height={bandH - 2} className={`${x.band} ${i < count ? x.bandOn : ''} ${i % 2 ? x.bandAlt : ''}`} />
        ))}
      </g>
      <path d={SHIELD} className={x.shieldLine} />
      <text x="80" y={compact ? 100 : 88} className={`${x.shieldPct} ${compact ? x.shieldPctCompact : ''}`} direction="ltr">{pct}%</text>
      {!compact && <text x="80" y="110" className={x.shieldWord}>تغطيتك</text>}
    </svg>
  );
}

function Plate({ text }: { text: string }) {
  return (
    <span className={x.plate}><i>السعودية</i><b>{text}</b></span>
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
const SAMPLE: Draft = {
  make: 'نسيم', model: 'سهيل 1.6', year: String(YEAR - 3), value: '62000', city: 'الرياض',
  letters: 'ب ح د', digits: '2735', name: 'فيصل العتيبي', age: '31', mobile: '0551234567', clean: '2',
};

function validate(d: Draft) {
  const e: Partial<Draft> = {};
  if (!d.make) e.make = 'اختر الشركة المصنعة';
  if (!d.model) e.model = 'اختر الطراز';
  if (!d.city) e.city = 'اختر المدينة';
  if (!(+d.value >= 10000 && +d.value <= 900000)) e.value = 'بين 10000 و900000 ريال';
  if (!/^[\u0621-\u064A]( ?[\u0621-\u064A]){2}$/.test(d.letters.trim())) e.letters = 'ثلاثة أحرف عربية';
  if (!/^\d{1,4}$/.test(d.digits)) e.digits = 'من 1 إلى 4 أرقام';
  if (d.name.trim().split(/\s+/).length < 2) e.name = 'اكتب الاسم الأول واسم العائلة';
  if (!(+d.age >= 18 && +d.age <= 80)) e.age = 'العمر بين 18 و80';
  if (!/^05\d{8}$/.test(d.mobile)) e.mobile = 'رقم يبدأ بـ 05 من 10 خانات';
  return e;
}

function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <label className={s.field}>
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
    className: s.input,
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
      <header className={x.hero}>
        <div><h1>تغطية</h1><p>أدخل بيانات سيارتك مرة واحدة، وقارن ثمانية عروض.</p></div>
        <Shield cover="full" count={tried ? 7 - Math.min(7, Object.keys(errors).length) : 3} size={96} />
      </header>
      <button type="button" className={x.textBtn} onClick={() => setD(SAMPLE)}>املأ ببيانات تجريبية</button>

      <fieldset className={x.card}>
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
          <Field label="القيمة التقديرية بالريال" error={errors.value}><input {...bind('value')} inputMode="numeric" dir="ltr" /></Field>
          <Field label="حروف اللوحة" error={errors.letters}><input {...bind('letters')} maxLength={5} placeholder="ب ح د" /></Field>
          <Field label="أرقام اللوحة" error={errors.digits}><input {...bind('digits')} inputMode="numeric" maxLength={4} dir="ltr" /></Field>
        </div>
      </fieldset>

      <fieldset className={x.card}>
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

      <button type="submit" className={`${s.btnPrimary} ${x.big}`} disabled={pending}>{pending ? 'نحسب الأسعار…' : 'اعرض العروض'}</button>
    </form>
  );
}
/* ───────── quotes list ───────── */
type Filter = 'all' | Cover;

function Quotes({ profile, href, go }: { profile: Profile; href: Href; go: Go }) {
  const [filter, setFilter] = useState<Filter>('all');
  const [agency, setAgency] = useState(false);
  const [sort, setSort] = useState<'price' | 'speed'>('price');
  const list = INSURERS.flatMap((ins) => (['third', 'full'] as const).map((cover) => ({ ins, cover, p: priceOf(profile, ins, cover, [], 1000) })))
    .filter((q) => (filter === 'all' || q.cover === filter) && (!agency || (q.cover === 'full' && q.ins.repair === 'agency')))
    .sort((a, b) => (sort === 'price' ? a.p.total - b.p.total : a.ins.days - b.ins.days || a.p.total - b.p.total));
  const cheapest = Math.min(...list.map((q) => q.p.total));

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
        <select className={`${s.input} ${x.sort}`} aria-label="ترتيب العروض" value={sort} onChange={(e) => setSort(e.target.value as 'price' | 'speed')}>
          <option value="price">الأقل سعرا</option>
          <option value="speed">الأسرع إصلاحا</option>
        </select>
      </div>

      {list.length === 0 ? (
        <Empty
          icon="filter"
          title="لا عروض تطابق اختيارك"
          hint="ورش الوكالة متاحة في التأمين الشامل فقط."
          action={
            <button
              type="button"
              className={s.btn}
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
              <Link to={href('offer', `${ins.id}-${cover}`)} go={() => go('offer', `${ins.id}-${cover}`)} className={`${x.quote} ${cover === 'full' ? x.quoteFull : ''}`}>
                <span className={x.mark} aria-hidden="true">{ins.mark}</span>
                <span className={x.qBody}>
                  <strong>{ins.name}</strong>
                  <span className={x.kind}><Icon name={cover === 'full' ? 'shield' : 'users'} size={14} />{coverName(cover)}</span>
                  <small>{cover === 'full' && ins.repair === 'agency' ? 'ورش الوكالة' : 'ورش معتمدة'}، إصلاح خلال {ins.days} أيام</small>
                </span>
                <span className={x.qPrice}><b>{sar(p.total)}</b><small>{p.total === cheapest ? 'الأرخص هنا' : 'سنويا'}</small></span>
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
      <header className={x.offerHead}><Shield cover={cover} count={p.extras.length} /><div><h1>{ins.name}</h1><p className={x.coverName}>تأمين {coverName(cover)}</p><p>{ins.note}</p></div></header>

      <section className={x.card}>
        <h2>ما يشمله الأساس</h2>
        <ul className={x.includes}>
          <li><Icon name="check" size={16} />أضرار الغير حتى {sar(10_000_000)}</li>
          {cover === 'full' ? (
            <>
              <li><Icon name="check" size={16} />أضرار سيارتك من التصادم والحريق والسرقة</li>
              <li><Icon name="check" size={16} />حتى القيمة التقديرية {sar(profile.value)}</li>
            </>
          ) : (
            <li className={x.no}><Icon name="x" size={16} />أضرار سيارتك غير مشمولة</li>
          )}
        </ul>
      </section>

      {cover === 'full' && (
        <section className={x.card}>
          <h2>مبلغ التحمل</h2>
          <div className={x.seg} role="group" aria-label="مبلغ التحمل عند المطالبة">
            {DEDUCTIBLES.map((o) => (
              <button key={o.value} type="button" aria-pressed={deductible === o.value} onClick={() => onDeductible(o.value)}>{sar(o.value)}</button>
            ))}
          </div>
          <p className={x.fine}>كلما ارتفع التحمل انخفض القسط.</p>
        </section>
      )}

      <section className={x.card}>
        <h2>إضافات تملأ الدرع</h2>
        <ul className={x.addons}>
          {open.map((a) => {
            const on = addons.includes(a.id);
            return (
              <li key={a.id}>
                <button type="button" className={x.addon} aria-pressed={on} onClick={() => onToggle(a.id)}>
                  <span className={x.tick}><Icon name={on ? 'check' : 'plus'} size={16} /></span>
                  <span className={x.qBody}><strong>{a.label}</strong><small>{a.hint}</small></span>
                  <span className={x.addPrice}>{sar(a.price)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <dl className={x.sum}><div><dt>القسط الأساسي</dt><dd>{sar(p.base)}</dd></div><div><dt>الإضافات</dt><dd>{sar(p.extra)}</dd></div><div><dt>ضريبة 15%</dt><dd>{sar(p.vat)}</dd></div></dl>
      <div className={x.buyBar}>
        <div aria-live="polite"><small>الإجمالي السنوي</small><strong key={p.total}>{sar(p.total)}</strong></div>
        <button type="button" className={s.btnPrimary} onClick={onBuy}>اشتر الوثيقة</button>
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
      className={s.stack}
      onSubmit={(e) => {
        e.preventDefault();
        if (!agree) {
          setError('أكد صحة البيانات قبل الدفع');
          return;
        }
        run(() => onDone(startIn), 1200);
      }}
    >
      <p>{ins.name} باسم {profile.name}</p>
      <label className={s.field}>
        <span>بداية التغطية</span>
        <select className={s.input} value={startIn} onChange={(e) => setStartIn(+e.target.value)}>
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
      <p className={x.fine}>دفع تجريبي: لا تطلب أي بيانات بطاقة ولا يخصم مبلغ.</p>
      <button type="submit" className={`${s.btnPrimary} ${x.big}`} disabled={pending}>{pending ? 'نصدر الوثيقة…' : `ادفع ${sar(total)}`}</button>
    </form>
  );
}
/* ───────── policy card ───────── */
function PolicyCard({ policy }: { policy: Policy }) {
  const ins = insurerOf(policy.insurer);
  const left = Math.ceil((new Date(policy.end).getTime() - new Date(todayIso()).getTime()) / 86_400_000);
  const status = policy.cancelled ? 'ملغاة' : left < 0 ? 'منتهية' : left <= 30 ? `تنتهي خلال ${left} يوما` : 'سارية';
  return (
    <article className={`${x.policy} ${policy.cancelled ? x.policyOff : ''}`}>
      <div className={x.policyTop}><div><strong>{ins?.name}</strong><span>تأمين {coverName(policy.cover)}</span></div><Shield cover={policy.cover} count={policy.addons.length} size={72} /></div>
      <div className={x.policyMid}><Plate text={policy.plate} /><span>{policy.car}</span><span>{policy.holder}</span></div>
      <dl className={x.policyFoot}>
        <div><dt>رقم الوثيقة</dt><dd dir="ltr">{policy.number}</dd></div>
        <div><dt>من</dt><dd>{gDate(policy.start, { day: 'numeric', month: 'short', year: 'numeric' })}</dd></div>
        <div><dt>إلى</dt><dd>{gDate(policy.end, { day: 'numeric', month: 'short', year: 'numeric' })}</dd></div>
      </dl>
      <p className={x.status}><Icon name={policy.cancelled ? 'x' : left <= 30 ? 'alert' : 'check'} size={16} />{status}</p>
    </article>
  );
}

function Policies({ policies, param, href, go, onCancel }: { policies: Policy[]; param: string; href: Href; go: Go; onCancel: (id: string) => void }) {
  const chosen = param ? policies.find((p) => p.id === param) : policies[0];
  if (param && !chosen)
    return (
      <div className={x.page}>
        <h1 className={x.title}>الوثيقة غير موجودة</h1>
        <Empty icon="doc" title="لا توجد وثيقة بهذا الرقم" action={<Back to={href('policy')} go={() => go('policy')} label="وثائقي" />} />
      </div>
    );
  return (
    <div className={x.page}>
      <header className={x.head}><h1>وثائقي</h1></header>
      {!chosen ? (
        <Empty
          icon="shield"
          title="لا وثائق بعد"
          hint="قارن العروض واشتر أول وثيقة."
          action={
            <Link to={href('start')} go={() => go('start')} className={s.btnPrimary}>ابدأ المقارنة</Link>
          }
        />
      ) : (
        <>
          <PolicyCard policy={chosen} />
          <section className={x.card}>
            <h2>الإضافات</h2>
            {chosen.addons.length ? (
              <ul className={x.chips}>
                {ADDONS.filter((a) => chosen.addons.includes(a.id)).map((a) => (
                  <li key={a.id}>{a.label}</li>
                ))}
              </ul>
            ) : (
              <p className={x.fine}>هذه الوثيقة بلا إضافات.</p>
            )}
            <p>القسط المدفوع {sar(chosen.total)} {chosen.cover === 'full' && `، التحمل ${sar(chosen.deductible)}`}</p>
          </section>
          {!chosen.cancelled && (
            <div className={x.actions}>
              <Link to={href('claim', 'new')} go={() => go('claim', 'new')} className={s.btnPrimary}>قدم مطالبة</Link>
              <button type="button" className={s.btn} onClick={() => onCancel(chosen.id)}>إلغاء الوثيقة</button>
            </div>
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
                        <span>{p.car}<small>{p.cancelled ? 'ملغاة' : `${insurerOf(p.insurer)?.name}، ${coverName(p.cover)}`}</small></span>
                        <Icon name="chevL" size={18} />
                      </Link>
                    </li>
                  ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
/* ───────── claim wizard and status ───────── */
function Wizard({ policies, onSubmit }: { policies: Policy[]; onSubmit: (c: Omit<Claim, 'id' | 'number' | 'stage' | 'filed'>) => void }) {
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
    if (step === 0 && (!date || date > todayIso())) return 'اختر تاريخا لا يتجاوز اليوم';
    if (step === 0 && date < policy.start) return 'التاريخ يسبق بداية الوثيقة';
    if (step === 1 && !kind) return 'اختر نوع الحادث';
    if (step === 1 && policy.cover === 'third' && kind !== 'crash') return 'وثيقة ضد الغير تغطي التصادم فقط';
    if (step === 2 && !zones.length) return 'حدد موضعا واحدا على الأقل';
    if (step === 2 && story.trim().length < 15) return 'صف ما حدث في 15 حرفا على الأقل';
    return '';
  };
  const next = (e: FormEvent) => {
    e.preventDefault();
    const msg = check();
    setError(msg);
    if (msg) return;
    if (step < 3) setStep(step + 1);
    else run(() => onSubmit({ policyId, date, kind, zones, story: story.trim() }), 1100);
  };
  const toggle = (id: string) => {
    setZones((z) => (z.includes(id) ? z.filter((v) => v !== id) : [...z, id]));
    setError('');
  };

  return (
    <form className={x.wizard} onSubmit={next} noValidate>
      <ol className={x.steps} aria-label="خطوات المطالبة">
        {steps.map((t, i) => (
          <li key={t} aria-current={i === step ? 'step' : undefined} className={i < step ? x.done : ''}><i>{i < step ? <Icon name="check" size={14} /> : i + 1}</i>{t}</li>
        ))}
      </ol>

      {step === 0 && (
        <div className={x.card}>
          <Field label="الوثيقة">
            <select className={s.input} value={policyId} onChange={(e) => setPolicyId(e.target.value)}>
              {policies.map((p) => (
                <option key={p.id} value={p.id}>{p.car}، {coverName(p.cover)}</option>
              ))}
            </select>
          </Field>
          <Field label="تاريخ الحادث"><input type="date" className={s.input} value={date} max={todayIso()} onChange={(e) => setDate(e.target.value)} /></Field>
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
              <Icon name={k.id === 'theft' ? 'lock' : k.id === 'flood' ? 'snow' : k.id === 'glass' ? 'zap' : 'car'} size={24} />
              {k.label}
            </button>
          ))}
        </div>
      )}
      {step === 2 && (
        <div className={x.card}>
          <h2>أين الضرر؟</h2>
          <div className={x.carMap}>
            {ZONES.map((z) => (
              <button key={z.id} type="button" className={x[`zone_${z.id}`]} aria-pressed={zones.includes(z.id)} onClick={() => toggle(z.id)}>
                {zones.includes(z.id) && <Icon name="check" size={14} />}
                {z.label}
              </button>
            ))}
          </div>
          <Field label="ماذا حدث؟"><textarea className={s.input} rows={3} value={story} maxLength={300} onChange={(e) => setStory(e.target.value)} /></Field>
        </div>
      )}
      {step === 3 && (
        <dl className={x.review}>
          <div><dt>السيارة</dt><dd>{policy.car}</dd></div>
          <div><dt>التاريخ</dt><dd>{gDate(date)}</dd></div>
          <div><dt>النوع</dt><dd>{KINDS.find((k) => k.id === kind)?.label}</dd></div>
          <div><dt>الموضع</dt><dd>{ZONES.filter((z) => zones.includes(z.id)).map((z) => z.label).join('، ')}</dd></div>
          <div><dt>الوصف</dt><dd>{story}</dd></div>
          <div><dt>التحمل المتوقع</dt><dd>{policy.cover === 'full' ? sar(policy.deductible) : 'لا يوجد'}</dd></div>
        </dl>
      )}

      {error && (
        <em className={x.err} role="alert">{error}</em>
      )}
      <div className={x.actions}>
        <button type="submit" className={s.btnPrimary} disabled={pending}>{pending ? 'نرسل المطالبة…' : step === 3 ? 'أرسل المطالبة' : 'التالي'}</button>
        {step > 0 && (
          <button
            type="button"
            className={s.btn}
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

function ClaimStatus({ claim, policy, onAdvance, onWithdraw }: { claim: Claim; policy?: Policy; onAdvance: () => void; onWithdraw: () => void }) {
  const done = claim.stage >= STAGES.length - 1;
  return (
    <>
      <header className={x.claimHead}>
        <h1>
          مطالبة <span dir="ltr">{claim.number}</span>
        </h1>
        <p>{KINDS.find((k) => k.id === claim.kind)?.label}، {policy?.car}، بتاريخ {gDate(claim.date)}</p>
        <p className={x.fine}>{claim.story}</p>
      </header>
      <ol className={x.track}>
        {STAGES.map((st, i) => (
          <li key={st.label} className={i < claim.stage || done ? x.past : i === claim.stage ? x.now : ''} aria-current={i === claim.stage ? 'step' : undefined}>
            <i>{i < claim.stage || done ? <Icon name="check" size={14} /> : i + 1}</i>
            <div><strong>{st.label}</strong><small>{i === claim.stage && !done ? `الحالية: ${st.hint}` : st.hint}</small></div>
          </li>
        ))}
      </ol>
      {!done && (
        <div className={x.actions}>
          <button type="button" className={s.btnPrimary} onClick={onAdvance}>حاكِ المرحلة التالية</button>
          {claim.stage < 2 && (
            <button type="button" className={s.btn} onClick={onWithdraw}>سحب المطالبة</button>
          )}
        </div>
      )}
    </>
  );
}
/* ───────── app ───────── */
export default function Taghtiya() {
  const { page, param, go, href } = useRoute('taghtiya', PAGES, PAGES[0]);
  const [profile, setProfile] = usePersisted<Profile | null>('taghtiya:profile', null);
  const [policies, setPolicies] = usePersisted<Policy[]>('taghtiya:policies', seedPolicies);
  const [claims, setClaims] = usePersisted<Claim[]>('taghtiya:claims', seedClaims);
  const [addons, setAddons] = usePersisted<string[]>('taghtiya:addons', []);
  const [deductible, setDeductible] = usePersisted<number>('taghtiya:deductible', 1000);
  const [buying, setBuying] = useState(false);
  const [confirm, setConfirm] = useState<{ type: 'policy' | 'claim'; id: string } | null>(null);
  const [toast, show] = useToast();

  const titles: Record<Page, string> = { start: 'بيانات السيارة', quotes: 'العروض', offer: 'تفاصيل العرض', policy: 'وثائقي', claim: 'المطالبات' };
  useTitle(`${titles[page]} — تغطية`);

  const [insId, coverId] = param.split('-');
  const ins = page === 'offer' ? insurerOf(insId) : undefined;
  const cover: Cover | undefined = coverId === 'third' || coverId === 'full' ? coverId : undefined;
  const active = policies.filter((p) => !p.cancelled && p.end >= todayIso());
  const openClaims = claims.filter((c) => c.stage < STAGES.length - 1).length;

  const buy = (startIn: number) => {
    if (!profile || !ins || !cover) return;
    const quote = priceOf(profile, ins, cover, addons, deductible);
    const start = addDays(todayIso(), startIn);
    const id = `p-${uid()}`;
    setPolicies((list) => [
      {
        id,
        number: `TG-${50000 + list.length * 137}`,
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
    setClaims((list) => [{ ...data, id, number: `CL-${Math.max(7304, ...list.map((c) => Number(c.number.slice(3)))) + 53}`, stage: 0, filed: todayIso() }, ...list]);
    show('استلمنا مطالبتك');
    go('claim', id);
  };

  const doConfirm = () => {
    if (!confirm) return;
    if (confirm.type === 'policy') {
      setPolicies((list) => list.map((p) => (p.id === confirm.id ? { ...p, cancelled: true } : p)));
      show('ألغيت الوثيقة');
    } else {
      setClaims((list) => list.filter((c) => c.id !== confirm.id));
      show('سحبت المطالبة');
      go('claim');
    }
    setConfirm(null);
  };

  const needProfile = (
    <div className={x.page}>
      <h1 className={x.title}>لا عروض بعد</h1>
      <Empty
        icon="car"
        title="أدخل بيانات سيارتك أولا"
        hint="نحسب العروض من بيانات السيارة والسائق."
        action={
          <Link to={href('start')} go={() => go('start')} className={s.btnPrimary}>أدخل البيانات</Link>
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
  else if (page === 'quotes') body = profile ? <Quotes profile={profile} href={href} go={go} /> : needProfile;
  else if (page === 'offer') {
    if (!profile) body = needProfile;
    else if (!ins || !cover)
      body = (
        <div className={x.page}>
          <h1 className={x.title}>العرض غير موجود</h1>
          <Empty icon="tag" title="لم نجد هذا العرض" action={<Back to={href('quotes')} go={() => go('quotes')} label="كل العروض" />} />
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
  } else if (page === 'policy') body = <Policies policies={policies} param={param} href={href} go={go} onCancel={(id) => setConfirm({ type: 'policy', id })} />;
  else
    body = (
      <div className={x.page}>
        {param === 'new' ? (
          <>
            <Back to={href('claim')} go={() => go('claim')} label="المطالبات" />
            <h1 className={x.title}>مطالبة جديدة</h1>
            {active.length ? (
              <Wizard policies={active} onSubmit={fileClaim} />
            ) : (
              <Empty
                icon="shield"
                title="تحتاج وثيقة سارية"
                action={
                  <Link to={href('start')} go={() => go('start')} className={s.btnPrimary}>قارن العروض</Link>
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
              onAdvance={() => {
                setClaims((list) => list.map((c) => (c.id === claim.id ? { ...c, stage: c.stage + 1 } : c)));
                show(`المرحلة: ${STAGES[claim.stage + 1].label}`);
              }}
              onWithdraw={() => setConfirm({ type: 'claim', id: claim.id })}
            />
          </>
        ) : (
          <>
            <header className={x.head}><h1>{param ? 'المطالبة غير موجودة' : 'المطالبات'}</h1></header>
            <Link to={href('claim', 'new')} go={() => go('claim', 'new')} className={`${s.btnPrimary} ${x.big}`}>ابدأ مطالبة جديدة</Link>
            {claims.length === 0 ? (
              <Empty icon="doc" title="لا مطالبات" hint="عند وقوع حادث قدم مطالبتك من هنا." />
            ) : (
              <ul className={x.rows}>
                {claims.map((c) => (
                  <li key={c.id}>
                    <Link to={href('claim', c.id)} go={() => go('claim', c.id)} className={x.rowLink}>
                      <span>
                        {KINDS.find((k) => k.id === c.kind)?.label} <span dir="ltr">{c.number}</span>
                        <small>{STAGES[c.stage].label}، قدمت {gDate(c.filed)}</small>
                        <span className={x.meter} aria-hidden="true"><i style={{ transform: `scaleX(${(c.stage + 1) / STAGES.length})` }} /></span>
                      </span>
                      <Icon name="chevL" size={18} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    );

  const offerPrice = profile && ins && cover ? priceOf(profile, ins, cover, addons, deductible).total : 0;

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      aside={
        <div className={x.aside}>
          <p className={x.asideName}>تغطية</p>
          <p>مقارنة تأمين السيارات: عروض ضد الغير وشامل، وإضافات تملأ درعك، ومطالبة تتابعها خطوة بخطوة.</p>
          <Shield cover="full" count={5} size={170} />
        </div>
      }
      tabs={
        <TabBar<Page>
          current={page === 'offer' ? 'quotes' : page}
          href={(p) => href(p)}
          go={(p) => go(p)}
          items={[
            { id: 'start', label: 'سيارتي', icon: 'car' },
            { id: 'quotes', label: 'العروض', icon: 'tag' },
            { id: 'policy', label: 'وثائقي', icon: 'shield' },
            { id: 'claim', label: 'المطالبات', icon: 'doc', count: openClaims },
          ]}
        />
      }
      overlay={
        <>
          {buying && profile && ins && cover && (
            <Sheet title="إتمام الشراء" onClose={() => setBuying(false)}><Checkout profile={profile} ins={ins} total={offerPrice} onDone={buy} /></Sheet>
          )}
          {confirm && (
            <Dialog title={confirm.type === 'policy' ? 'إلغاء الوثيقة؟' : 'سحب المطالبة؟'} onClose={() => setConfirm(null)}>
              <p>{confirm.type === 'policy' ? 'تتوقف التغطية فورا ولا يمكن استعادة الوثيقة.' : 'تحذف المطالبة من قائمتك نهائيا.'}</p>
              <div className={x.actions}>
                <button type="button" className={s.btn} onClick={() => setConfirm(null)}>تراجع</button>
                <button type="button" className={s.btnDanger} onClick={doConfirm}>{confirm.type === 'policy' ? 'ألغ الوثيقة' : 'اسحب المطالبة'}</button>
              </div>
            </Dialog>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      {body}
    </PhoneStage>
  );
}
