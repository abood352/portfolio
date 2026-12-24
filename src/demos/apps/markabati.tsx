import '@fontsource/noto-naskh-arabic/700.css';
import '@fontsource/readex-pro/400.css';
import '@fontsource/readex-pro/500.css';
import '@fontsource/readex-pro/600.css';
import { useState, type FormEvent, type ReactNode } from 'react';
import x from './markabati.module.css';
import { PhoneStage, Sheet, TabBar, arCount, gDate, sar, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, daysBetween, fmt, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Link, Toast } from '../ui';

const PAGES = ['home', 'doc', 'service', 'fuel', 'violations'] as const;
type Page = (typeof PAGES)[number];

/* ───────── model ───────── */
type DocType = 'registration' | 'insurance' | 'inspection';

interface Vehicle {
  id: string;
  name: string;
  plate: string;
  year: number;
  odo: number;
  docs: Record<DocType, string>;
  sample?: boolean;
  slot?: { date: string; time: string; center: string };
}
interface ServiceRec {
  id: string;
  vid: string;
  kind: string;
  date: string;
  km: number;
  cost: number;
  shop?: string;
}
interface Fill {
  id: string;
  vid: string;
  date: string;
  km: number;
  liters: number;
  cost: number;
  grade: string;
  full: boolean;
  /** set when the fill before this one was deleted, so no rate is computed across the hole */
  gap?: boolean;
}
interface Violation {
  id: string;
  vid: string;
  date: string;
  title: string;
  place: string;
  amount: number;
  paidOn?: string;
  ref?: string;
}
interface Renewal {
  id: string;
  vid: string;
  type: DocType;
  date: string;
  until?: string;
  total: number;
  detail: string;
}

const DOC_TYPES: DocType[] = ['registration', 'insurance', 'inspection'];
const DOCS: Record<DocType, { name: string; short: string; icon: IconName; termDays: number }> = {
  registration: { name: 'الاستمارة', short: 'الاستمارة', icon: 'doc', termDays: 365 },
  insurance: { name: 'وثيقة التأمين', short: 'التأمين', icon: 'shield', termDays: 365 },
  inspection: { name: 'الفحص الدوري', short: 'الفحص', icon: 'wrench', termDays: 365 },
};

interface Option {
  id: string;
  label: string;
  note: string;
  price: number;
  days: number;
}
const OPTIONS: Record<DocType, Option[]> = {
  registration: [
    { id: 'r1', label: 'تجديد لسنة', note: 'رسوم الاستمارة، سنة', price: 100, days: 365 },
    { id: 'r3', label: 'تجديد لثلاث سنوات', note: 'دفعة واحدة', price: 270, days: 1095 },
  ],
  insurance: [
    { id: 'i-basic', label: 'تأمين ضد الغير', note: 'تغطية أضرار الطرف الآخر', price: 780, days: 365 },
    { id: 'i-plus', label: 'ضد الغير مع مساعدة الطريق', note: 'سحب السيارة حتى 150 كم', price: 960, days: 365 },
    { id: 'i-full', label: 'شامل', note: 'يغطي سيارتك', price: 2150, days: 365 },
  ],
  inspection: [
    { id: 'n-north', label: 'مركز الفحص شمال الرياض', note: 'انتظار متوقع 20 دقيقة', price: 100, days: 365 },
    { id: 'n-east', label: 'مركز الفحص شرق الرياض', note: 'انتظار متوقع 35 دقيقة', price: 100, days: 365 },
  ],
};
const SLOTS = ['8:00 ص', '10:30 ص', '1:00 م', '4:30 م'];
const VAT = 0.15;

const SERVICES: { id: string; name: string; every: number; cost: number; months?: number }[] = [
  { id: 'oil', name: 'غيار زيت وفلتر', every: 10000, cost: 240, months: 6 },
  { id: 'tires', name: 'تدوير الإطارات', every: 20000, cost: 90 },
  { id: 'brakes', name: 'فحص الفرامل', every: 30000, cost: 320 },
  { id: 'filter', name: 'فلتر هواء المكيف', every: 15000, cost: 110 },
];
const serviceOf = (id: string) => SERVICES.find((k) => k.id === id) ?? SERVICES[0];

const GRADES = [
  { id: '91', label: 'بنزين 91', price: 2.18 },
  { id: '95', label: 'بنزين 95', price: 2.33 },
];

/* ───────── seed ───────── */
const ago = (days: number) => addDays(todayIso(), -days);
const ahead = (days: number) => addDays(todayIso(), days);

const fillCost = (liters: number, grade: string) => Math.round(liters * (GRADES.find((g) => g.id === grade)?.price ?? 0) * 100) / 100;

function seedVehicles(): Vehicle[] {
  return [
    { id: 'sedan', sample: true, name: 'كامري أبو فهد', plate: '4821 ح ك م', year: 2022, odo: 68214, docs: { registration: ahead(21), insurance: ahead(204), inspection: ahead(-6) } },
    { id: 'pickup', sample: true, name: 'ونيت هايلكس حق المزرعة', plate: '7306 ر ص ن', year: 2019, odo: 141512, docs: { registration: ahead(248), insurance: ahead(12), inspection: ahead(167) } },
    { id: 'compact', sample: true, name: 'يارس نورة', plate: '1954 د ه ل', year: 2024, odo: 17813, docs: { registration: ahead(330), insurance: ahead(296), inspection: ahead(301) } },
  ];
}

function seedServices(): ServiceRec[] {
  return [
    { id: 's1', vid: 'sedan', kind: 'oil', date: ago(151), km: 59380, cost: 241.5, shop: 'ورشة النخيل' },
    { id: 's2', vid: 'sedan', kind: 'tires', date: ago(214), km: 55630, cost: 86.25, shop: 'ورشة النخيل' },
    { id: 's3', vid: 'sedan', kind: 'brakes', date: ago(240), km: 54060, cost: 345, shop: 'مركز السليم للصيانة' },
    { id: 's4', vid: 'sedan', kind: 'filter', date: ago(120), km: 61140, cost: 103.5, shop: '' },
    { id: 's5', vid: 'pickup', kind: 'oil', date: ago(130), km: 136430, cost: 264.5, shop: 'ورشة الدرعية' },
    { id: 's6', vid: 'pickup', kind: 'brakes', date: ago(90), km: 137990, cost: 412, shop: 'ورشة الدرعية' },
    { id: 's7', vid: 'compact', kind: 'oil', date: ago(40), km: 16170, cost: 218.5, shop: 'مركز السليم للصيانة' },
  ];
}

function seedFills(): Fill[] {
  type Row = [days: number, dist: number, liters: number, grade?: string, partial?: boolean];
  const make = (vid: string, start: number, rows: Row[]): Fill[] => {
    let km = start;
    return rows.map(([days, dist, liters, grade = '91', partial], i) => {
      km += dist;
      return { id: `${vid}-f${i}`, vid, date: ago(days), km, liters, grade, full: !partial, cost: fillCost(liters, grade) };
    });
  };
  return [
    ...make('sedan', 64887, [[58, 0, 42], [49, 520, 41.6], [41, 505, 43.1], [32, 540, 42.4, '95'], [23, 210, 18.4, '91', true], [14, 800, 62.3], [5, 510, 43.6]]),
    ...make('pickup', 139786, [[44, 0, 60], [33, 460, 58.4], [21, 430, 61.2], [9, 470, 57.9]]),
    ...make('compact', 16893, [[20, 0, 33], [6, 510, 31.2]]),
  ];
}

function seedViolations(): Violation[] {
  return [
    { id: '6104827395', vid: 'sedan', date: ago(9), title: 'تجاوز السرعة (رصد آلي)', place: 'طريق الملك فهد، الرياض', amount: 300 },
    { id: '6097351842', vid: 'sedan', date: ago(64), title: 'الوقوف في مكان غير مخصص', place: 'حي العليا، الرياض', amount: 150 },
    { id: '5981204476', vid: 'sedan', date: ago(140), title: 'تأخر تجديد الفحص الدوري', place: 'الرياض', amount: 100, paidOn: ago(131), ref: 'PAY-K3T9Q2M' },
    { id: '6101558093', vid: 'pickup', date: ago(18), title: 'حمولة بارزة خارج الصندوق', place: 'طريق الخرج', amount: 200 },
  ];
}

/* ───────── derived helpers ───────── */
type Level = 'ok' | 'warn' | 'bad';
const daysLeft = (iso: string) => daysBetween(todayIso(), iso);
const levelOf = (days: number): Level => (days < 0 ? 'bad' : days <= 30 ? 'warn' : 'ok');
const dayWord = (n: number) => arCount(n, 'يوم واحد', 'يومين', 'أيام', 'يوم');
const statusText = (days: number, type: DocType) => {
  const fem = type === 'registration';
  if (days < 0) return `${fem ? 'منتهية' : 'منتهي'} من ${dayWord(-days)}`;
  return days === 0 ? `${fem ? 'تنتهي' : 'ينتهي'} اليوم` : `باقي ${dayWord(days)}`;
};
const money = (n: number) => sar(n, 2);
const PLATE = /^\d{1,4}\s*[\u0621-\u064A](\s*[\u0621-\u064A]){2}$/;
const fullDate = (iso: string) => gDate(iso, { day: 'numeric', month: 'long', year: 'numeric' });

function nextServices(services: ServiceRec[], v: Vehicle) {
  return SERVICES.map((k) => {
    const last = services.filter((r) => r.vid === v.id && r.kind === k.id).sort((a, b) => b.km - a.km)[0];
    const at = last ? last.km + k.every : Math.ceil((v.odo + 1) / k.every) * k.every;
    const remaining = at - v.odo;
    // time-based interval (oil): whichever of distance or months comes first
    const due = last && k.months ? addDays(last.date, Math.round(k.months * 30.4)) : null;
    const days = due ? daysLeft(due) : null;
    const level: Level = remaining <= 0 || (days !== null && days < 0) ? 'bad' : remaining <= 1500 || (days !== null && days <= 30) ? 'warn' : 'ok';
    const text =
      days !== null && days < 0 ? `متأخرة ${dayWord(-days)}`
      : remaining <= 0 ? `متأخرة ${fmt(-remaining)} كم`
      : days !== null && days <= 30 ? `باقي ${dayWord(days)}`
      : `بعد ${fmt(remaining)} كم`;
    return { ...k, last, at, remaining, due, level, text };
  }).sort((a, b) => ['bad', 'warn', 'ok'].indexOf(a.level) - ['bad', 'warn', 'ok'].indexOf(b.level) || a.remaining - b.remaining);
}

/** fills sorted by odometer; consumption (L/100km) is measured from one full fill to the next */
function withRates(fills: Fill[], vid: string) {
  const list = fills.filter((f) => f.vid === vid).sort((a, b) => a.km - b.km);
  let base: number | null = null;
  let liters = 0;
  let cost = 0;
  return list.map((f) => {
    if (f.gap) base = null;
    liters += f.liters;
    cost += f.cost;
    let rate: number | null = null;
    let dist = 0;
    let spent = 0;
    if (f.full) {
      if (base !== null && f.km > base) {
        dist = f.km - base;
        rate = (liters / dist) * 100;
        spent = cost;
      }
      base = f.km;
      liters = 0;
      cost = 0;
    }
    return { ...f, dist, rate, spent };
  });
}

/* ───────── document parts ───────── */
function Status({ level, children }: { level: Level; children: ReactNode }) {
  return (
    <span className={`${x.status} ${x[level]}`}><Icon name={level === 'ok' ? 'check' : level === 'warn' ? 'clock' : 'alert'} size={14} />{children}</span>
  );
}

const shortDate = (iso: string) => gDate(iso, { day: 'numeric', month: 'numeric', year: 'numeric' });

function Head({ title, sub, back, children }: { title: string; sub?: string; back?: ReactNode; children?: ReactNode }) {
  return (
    <header className={x.head}>
      {back}
      <div className={x.headText}><h1>{title}</h1>{sub && <p>{sub}</p>}</div>
      <div className={x.headTools}>
        {children}
        <button type="button" className={x.printBtn} onClick={() => window.print()}>طباعة</button>
      </div>
    </header>
  );
}

function FieldError({ text }: { text?: string }) {
  return text ? (
    <em className={x.error} role="alert">{text}</em>
  ) : null;
}

/* ───────── forms ───────── */
function OdoForm({ current, onSave }: { current: number; onSave: (km: number) => void }) {
  const [value, setValue] = useState(String(current));
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const km = Number(value);
    if (!/^\d+$/.test(value) || km < 1) return setError('أدخل قراءة العداد بالكيلومتر');
    if (km > 999999) return setError('القراءة أكبر من حد العداد');
    setError('');
    run(() => onSave(km), 500);
  };
  return (
    <form className={x.stack} onSubmit={submit} noValidate>
      <label className={x.field}><span>قراءة العداد الآن (كم)</span><input className={x.input} inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value)} aria-invalid={!!error} /><FieldError text={error} /></label>
      {value !== '' && Number(value) < current && <p className={x.hint}>أقل من القراءة المسجلة {fmt(current)} كم، تُحفظ كتصحيح.</p>}
      <button className={`${x.primary} ${x.tall}`} disabled={pending}>{pending ? 'جارٍ الحفظ' : 'حفظ القراءة'}</button>
    </form>
  );
}

function ServiceForm({ vehicle, onSave }: { vehicle: Vehicle; onSave: (r: ServiceRec) => void }) {
  const [kind, setKind] = useState('oil');
  const [date, setDate] = useState(todayIso());
  const [km, setKm] = useState(String(vehicle.odo));
  const [cost, setCost] = useState('');
  const [shop, setShop] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, run] = usePending();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const err: Record<string, string> = {};
    if (!date || date > todayIso()) err.date = 'اختر تاريخاً لا يتجاوز اليوم';
    if (!(Number(km) > 0 && Number(km) <= 999999)) err.km = 'أدخل قراءة عداد صحيحة';
    if (!(Number(cost) > 0)) err.cost = 'أدخل التكلفة بالريال';
    setErrors(err);
    if (Object.keys(err).length) return;
    run(() => onSave({ id: uid(), vid: vehicle.id, kind, date, km: Math.round(Number(km)), cost: Number(cost), shop: shop.trim() }));
  };
  return (
    <form className={x.stack} onSubmit={submit} noValidate>
      <label className={x.field}>
        <span>نوع الخدمة</span>
        <select className={x.input} value={kind} onChange={(e) => setKind(e.target.value)}>
          {SERVICES.map((k) => (
            <option key={k.id} value={k.id}>{k.name}</option>
          ))}
        </select>
      </label>
      <div className={x.two}>
        <label className={x.field}><span>التاريخ</span><input className={x.input} type="date" max={todayIso()} value={date} onChange={(e) => setDate(e.target.value)} /><FieldError text={errors.date} /></label>
        <label className={x.field}><span>العداد (كم)</span><input className={x.input} inputMode="numeric" value={km} onChange={(e) => setKm(e.target.value)} /><FieldError text={errors.km} /></label>
      </div>
      <label className={x.field}><span>التكلفة (ر.س)</span><input className={x.input} inputMode="decimal" placeholder={String(serviceOf(kind).cost)} value={cost} onChange={(e) => setCost(e.target.value)} /><FieldError text={errors.cost} /></label>
      <label className={x.field}><span>الورشة (اختياري)</span><input className={x.input} value={shop} onChange={(e) => setShop(e.target.value)} /></label>
      <button className={`${x.primary} ${x.tall}`} disabled={pending}>{pending ? 'جارٍ الحفظ' : 'سجّل الخدمة'}</button>
    </form>
  );
}

function FuelForm({ vehicle, fills, onSave }: { vehicle: Vehicle; fills: Fill[]; onSave: (f: Fill) => void }) {
  const lastKm = fills.length ? Math.max(...fills.map((f) => f.km)) : Math.max(0, vehicle.odo - 1);
  const [date, setDate] = useState(todayIso());
  const [full, setFull] = useState(true);
  const [km, setKm] = useState('');
  const [liters, setLiters] = useState('');
  const [grade, setGrade] = useState(GRADES[0].id);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, run] = usePending();
  const cost = fillCost(Number(liters) || 0, grade);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const err: Record<string, string> = {};
    const k = Number(km);
    const before = Math.max(0, ...fills.filter((f) => f.date < date).map((f) => f.km));
    const after = Math.min(1000000, ...fills.filter((f) => f.date > date).map((f) => f.km));
    if (!date || date > todayIso()) err.date = 'اختر تاريخاً لا يتجاوز اليوم';
    if (!(Number.isInteger(k) && k > before && k < after && !fills.some((f) => f.km === k))) err.km = after <= 999999 ? `القراءة بين ${fmt(before)} و${fmt(after)} كم` : `القراءة أكبر من ${fmt(before)} كم`;
    if (!(Number(liters) >= 1 && Number(liters) <= 150)) err.liters = 'أدخل كمية بين 1 و150 لتراً';
    setErrors(err);
    if (Object.keys(err).length) return;
    run(() => onSave({ id: uid(), vid: vehicle.id, date, km: k, liters: Number(liters), cost, grade, full }));
  };
  return (
    <form className={x.stack} onSubmit={submit} noValidate>
      <label className={x.field}><span>التاريخ</span><input className={x.input} type="date" max={todayIso()} value={date} onChange={(e) => setDate(e.target.value)} /><FieldError text={errors.date} /></label>
      <label className={x.field}><span>قراءة العداد عند التعبئة (كم)</span><input className={x.input} inputMode="numeric" placeholder={String(lastKm + 450)} value={km} onChange={(e) => setKm(e.target.value)} /><FieldError text={errors.km} /></label>
      <label className={x.field}><span>الكمية (لتر)</span><input className={x.input} inputMode="decimal" value={liters} onChange={(e) => setLiters(e.target.value)} /><FieldError text={errors.liters} /></label>
      <div className={x.seg} role="group" aria-label="نوع الوقود">
        {GRADES.map((g) => (
          <button type="button" key={g.id} aria-pressed={grade === g.id} onClick={() => setGrade(g.id)}>{g.label}</button>
        ))}
      </div>
      <label className={x.agree}><input type="checkbox" checked={full} onChange={(e) => setFull(e.target.checked)} /><span>تعبئة كاملة</span></label>
      <p className={x.total}><span>المبلغ</span><strong className={x.num}>{sar(cost, 2)}</strong></p>
      <button className={`${x.primary} ${x.tall}`} disabled={pending}>{pending ? 'جارٍ الحفظ' : 'سجّل التفويلة'}</button>
    </form>
  );
}

function VehicleForm({ initial, onSave }: { initial?: Vehicle; onSave: (v: Vehicle) => void }) {
  const [name, setName] = useState(initial?.name ?? '');
  const [plate, setPlate] = useState(initial?.plate ?? '');
  const [year, setYear] = useState(initial ? String(initial.year) : '');
  const [odo, setOdo] = useState(initial ? String(initial.odo) : '');
  const [docs, setDocs] = useState<Record<DocType, string>>(initial?.docs ?? { registration: '', insurance: '', inspection: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, run] = usePending();
  const thisYear = Number(todayIso().slice(0, 4));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const err: Record<string, string> = {};
    if (name.trim().length < 2) err.name = 'اكتب اسماً تعرف به المركبة';
    if (!PLATE.test(plate.trim())) err.plate = 'مثال: 1234 ب ح د';
    if (!(Number(year) >= 1980 && Number(year) <= thisYear + 1)) err.year = 'سنة صنع غير صحيحة';
    if (!(/^\d{1,6}$/.test(odo))) err.odo = 'أدخل قراءة العداد';
    DOC_TYPES.forEach((t) => {
      if (!docs[t]) err[t] = 'حدد تاريخ الانتهاء';
    });
    setErrors(err);
    if (Object.keys(err).length) return;
    run(() => onSave({ ...initial, id: initial?.id ?? uid(), name: name.trim(), plate: plate.trim(), year: Number(year), odo: Number(odo), docs }));
  };
  return (
    <form className={x.stack} onSubmit={submit} noValidate>
      <label className={x.field}><span>اسم المركبة</span><input className={x.input} value={name} onChange={(e) => setName(e.target.value)} /><FieldError text={errors.name} /></label>
      <label className={x.field}><span>رقم اللوحة</span><input className={x.input} value={plate} placeholder="1234 ب ح د" onChange={(e) => setPlate(e.target.value)} /><FieldError text={errors.plate} /></label>
      <div className={x.two}>
        <label className={x.field}><span>سنة الصنع</span><input className={x.input} inputMode="numeric" value={year} onChange={(e) => setYear(e.target.value)} /><FieldError text={errors.year} /></label>
        <label className={x.field}><span>العداد (كم)</span><input className={x.input} inputMode="numeric" value={odo} onChange={(e) => setOdo(e.target.value)} /><FieldError text={errors.odo} /></label>
      </div>
      {DOC_TYPES.map((t) => (
        <label className={x.field} key={t}><span>انتهاء {DOCS[t].name}</span><input className={x.input} type="date" value={docs[t]} onChange={(e) => setDocs({ ...docs, [t]: e.target.value })} /><FieldError text={errors[t]} /></label>
      ))}
      <button className={`${x.primary} ${x.tall}`} disabled={pending}>{pending ? 'جارٍ الحفظ' : initial ? 'احفظ التعديل' : 'سجّل المركبة'}</button>
    </form>
  );
}

function ViolationForm({ vid, taken, onSave }: { vid: string; taken: string[]; onSave: (v: Violation) => void }) {
  const [title, setTitle] = useState('');
  const [place, setPlace] = useState('');
  const [date, setDate] = useState(todayIso());
  const [amount, setAmount] = useState('');
  const [number, setNumber] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const err: Record<string, string> = {};
    if (title.trim().length < 3) err.title = 'اكتب نوع المخالفة';
    if (!date || date > todayIso()) err.date = 'اختر تاريخاً لا يتجاوز اليوم';
    if (!(Number(amount) > 0)) err.amount = 'أدخل المبلغ بالريال';
    if (number && !/^\d{10}$/.test(number)) err.number = 'رقم المخالفة 10 أرقام';
    else if (taken.includes(number)) err.number = 'هذا الرقم مسجل من قبل';
    setErrors(err);
    if (Object.keys(err).length) return;
    const id = number || String(Math.floor(1e9 + Math.random() * 9e9));
    onSave({ id, vid, date, title: title.trim(), place: place.trim(), amount: Number(amount) });
  };
  return (
    <form className={x.stack} onSubmit={submit} noValidate>
      <label className={x.field}><span>نوع المخالفة</span><input className={x.input} value={title} onChange={(e) => setTitle(e.target.value)} /><FieldError text={errors.title} /></label>
      <label className={x.field}><span>المكان (اختياري)</span><input className={x.input} value={place} onChange={(e) => setPlace(e.target.value)} /></label>
      <div className={x.two}>
        <label className={x.field}><span>التاريخ</span><input className={x.input} type="date" max={todayIso()} value={date} onChange={(e) => setDate(e.target.value)} /><FieldError text={errors.date} /></label>
        <label className={x.field}><span>المبلغ (ر.س)</span><input className={x.input} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /><FieldError text={errors.amount} /></label>
      </div>
      <label className={x.field}><span>رقم المخالفة (اختياري)</span><input className={x.input} inputMode="numeric" value={number} onChange={(e) => setNumber(e.target.value)} /><FieldError text={errors.number} /></label>
      <button className={`${x.primary} ${x.tall}`}>سجّل المخالفة</button>
    </form>
  );
}

function PayForm({ items, onPaid }: { items: Violation[]; onPaid: () => void }) {
  const [method, setMethod] = useState('wallet');
  const [pending, run] = usePending();
  const total = items.reduce((a, v) => a + v.amount, 0);
  return (
    <div className={x.stack}>
      <ul className={x.lines}>
        {items.map((v) => (
          <li key={v.id}><span>{v.title}</span><b className={x.num}>{sar(v.amount)}</b></li>
        ))}
      </ul>
      <p className={x.total}><span>الإجمالي</span><strong className={x.num}>{sar(total)}</strong></p>
      <div className={x.seg} role="group" aria-label="طريقة الدفع">
        <button type="button" aria-pressed={method === 'wallet'} onClick={() => setMethod('wallet')}>محفظة</button>
        <button type="button" aria-pressed={method === 'card'} onClick={() => setMethod('card')}>بطاقة</button>
      </div>
      <button type="button" className={`${x.primary} ${x.tall}`} disabled={pending} onClick={() => run(onPaid, 1100)}>{pending ? 'جارٍ الدفع' : `سدّد ${sar(total)}`}</button>
    </div>
  );
}

/* ───────── renewal flow ───────── */
function Renew({ type, vehicle, unpaid, onDone, goDoc, goViolations }: {
  type: DocType;
  vehicle: Vehicle;
  unpaid: number;
  onDone: (r: Renewal, slot?: Vehicle['slot']) => void;
  goDoc: (t: DocType) => ReactNode;
  goViolations: ReactNode;
}) {
  const [choice, setChoice] = useState(OPTIONS[type][0].id);
  const [day, setDay] = useState(ahead(1));
  const [slot, setSlot] = useState('');
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const opt = OPTIONS[type].find((o) => o.id === choice) ?? OPTIONS[type][0];
  const vat = Math.round(opt.price * VAT * 100) / 100;
  const total = opt.price + vat;

  const blockers: { text: string; fix: ReactNode }[] = [];
  if (type === 'registration') {
    if (daysLeft(vehicle.docs.insurance) < 0) blockers.push({ text: 'التأمين منتهٍ', fix: goDoc('insurance') });
    if (daysLeft(vehicle.docs.inspection) < 0) blockers.push({ text: 'الفحص الدوري منتهٍ', fix: goDoc('inspection') });
    if (unpaid > 0) blockers.push({ text: `مخالفات غير مسددة: ${unpaid}`, fix: goViolations });
  }

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (type === 'inspection' && (!day || day < todayIso())) return setError('اختر يوماً من اليوم فصاعداً');
    if (type === 'inspection' && !slot) return setError('اختر موعداً للفحص');
    if (!agree) return setError('أكد صحة بيانات المركبة للمتابعة');
    setError('');
    run(() => {
      // early renewal extends from the current expiry; an expired document restarts from today
      const base = daysLeft(vehicle.docs[type]) > 0 ? vehicle.docs[type] : todayIso();
      onDone({
        id: `RN-${uid().toUpperCase()}`,
        vid: vehicle.id,
        type,
        date: todayIso(),
        // an inspection is only booked here; its expiry moves when the result is recorded
        until: type === 'inspection' ? undefined : addDays(base, opt.days),
        total,
        detail: type === 'inspection' ? `${opt.label}، ${gDate(day)} ${slot}` : opt.label,
      }, type === 'inspection' ? { date: day, time: slot, center: opt.label } : undefined);
    }, 1400);
  };

  if (blockers.length) {
    return (
      <section className={x.panel}>
        <h2>أكمل هذه المتطلبات أولاً</h2>
        <ul className={x.blockers}>
          {blockers.map((b) => (
            <li key={b.text}><Status level="bad">{b.text}</Status>{b.fix}</li>
          ))}
        </ul>
      </section>
    );
  }

  return (
    <form className={x.panel} onSubmit={submit} noValidate>
      <h2>{type === 'inspection' ? 'احجز موعد الفحص' : 'تجديد'}</h2>
      <fieldset className={x.options}>
        <legend className={x.srOnly}>خيارات التجديد</legend>
        {OPTIONS[type].map((o) => (
          <label key={o.id} className={x.option}>
            <input type="radio" name="renew" checked={choice === o.id} onChange={() => setChoice(o.id)} />
            <span className={x.grow}><b>{o.label}</b><small>{o.note}</small></span>
            <span className={x.num}>{sar(o.price)}</span>
          </label>
        ))}
      </fieldset>
      {type === 'inspection' && (
        <>
          <label className={x.field}><span>يوم الفحص</span><input className={x.input} type="date" min={todayIso()} value={day} onChange={(e) => setDay(e.target.value)} /></label>
          <div className={x.slots} role="group" aria-label="وقت الموعد">
            {SLOTS.map((t) => (
              <button type="button" key={t} aria-pressed={slot === t} onClick={() => setSlot(t)}>{t}</button>
            ))}
          </div>
        </>
      )}
      <dl className={x.sum}>
        <div><dt>الرسوم</dt><dd className={x.num}>{sar(opt.price, 2)}</dd></div>
        <div><dt>ضريبة القيمة المضافة 15%</dt><dd className={x.num}>{sar(vat, 2)}</dd></div>
        <div><dt>الإجمالي</dt><dd className={x.num}>{sar(total, 2)}</dd></div>
      </dl>
      <label className={x.agree}><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} /><span>أؤكد أن البيانات تخص المركبة <b>{vehicle.plate}</b></span></label>
      <FieldError text={error} />
      <button className={`${x.primary} ${x.tall}`} disabled={pending}>{pending ? 'جارٍ الدفع' : `سدّد ${money(total)}`}</button>
    </form>
  );
}

/* ───────── chart ───────── */
/** "d/m" for the LTR chart axis; the Arabic formatter adds RTL marks that scramble it. */
const dayMonth = (iso: string) => gDate(iso, { day: 'numeric', month: 'numeric' }).replace(/\u200f/g, '');

function RateChart({ points }: { points: { id: string; date: string; rate: number }[] }) {
  if (points.length < 2) return <p className={x.hint}>المنحنى يظهر بعد ثلاث تفويلات كاملة</p>;
  const rates = points.map((p) => p.rate);
  const min = Math.min(...rates) - 0.5;
  const max = Math.max(...rates) + 0.5;
  const px = (i: number) => 34 + (i * 270) / (points.length - 1);
  const py = (r: number) => 110 - ((r - min) / (max - min)) * 90;
  const avg = rates.reduce((a, b) => a + b, 0) / rates.length;
  const line = points.map((p, i) => `${px(i)},${py(p.rate)}`).join(' ');
  return (
    <svg viewBox="0 0 320 136" className={x.chart} role="img" aria-label={`استهلاك الوقود لآخر ${points.length} تعبئات بمتوسط ${avg.toFixed(1)} لتر لكل 100 كم`}>
      {[min + 0.5, avg, max - 0.5].map((v, i) => (
        <g key={i}>
          <line x1="30" x2="310" y1={py(v)} y2={py(v)} className={i === 1 ? x.avgLine : x.grid} />
          {(i === 1 || max - min > 1.6) && <text x="2" y={py(v) + 3}>{v.toFixed(1)}</text>}
        </g>
      ))}
      <polyline points={line} className={x.line} />
      {points.map((p, i) => (
        <g key={p.id}>
          <circle cx={px(i)} cy={py(p.rate)} r="4" className={x.dot}><title>{`${gDate(p.date)}: ${p.rate.toFixed(1)}`}</title></circle>
          {(i === 0 || i === points.length - 1) && <text x={px(i)} y="130" textAnchor="middle">{dayMonth(p.date)}</text>}
        </g>
      ))}
    </svg>
  );
}

/* ───────── app ───────── */
type SheetState = null | 'vehicles' | 'addVehicle' | 'odo' | 'service' | 'fuel' | 'pay' | 'edit' | 'violation';

export default function Markabati() {
  const { page, param, go, href } = useRoute<Page>('markabati', PAGES, 'home');
  const [vehicles, setVehicles] = usePersisted<Vehicle[]>('markabati:v2:vehicles', seedVehicles);
  const [activeId, setActive] = usePersisted('markabati:v2:active', 'sedan');
  const [services, setServices] = usePersisted<ServiceRec[]>('markabati:v2:services', seedServices);
  const [fills, setFills] = usePersisted<Fill[]>('markabati:v2:fills', seedFills);
  const [violations, setViolations] = usePersisted<Violation[]>('markabati:v2:violations', seedViolations);
  const [renewals, setRenewals] = usePersisted<Renewal[]>('markabati:v2:renewals', []);
  const [sheet, setSheet] = useState<SheetState>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [filter, setFilter] = useState<'open' | 'paid'>('open');
  const [removing, setRemoving] = useState(false);
  const [undo, setUndo] = useState<{ text: string; restore: () => void } | null>(null);
  const [receipt, setReceipt] = useState<string>('');
  const [toast, showToast] = useToast();

  const v = vehicles.find((c) => c.id === activeId) ?? vehicles[0];
  const docType = DOC_TYPES.find((t) => t === param);
  const titles: Record<Page, string> = {
    home: 'لوحة المركبة',
    doc: docType ? DOCS[docType].name : 'وثيقة غير موجودة',
    service: 'سجل الصيانة',
    fuel: 'الوقود',
    violations: 'المخالفات',
  };
  useTitle(`${titles[page]} | مركبتي`);

  useStartBlank(() => {
    const seeded = new Set(vehicles.filter((c) => c.sample).map((c) => c.id));
    const keep = <T extends { vid: string }>(list: T[]) => list.filter((i) => !seeded.has(i.vid));
    setVehicles((list) => list.filter((c) => !c.sample));
    setServices(keep);
    setFills(keep);
    setViolations(keep);
    setRenewals(keep);
    setSheet(null);
    setPicked([]);
    setRemoving(false);
    setUndo(null);
    setReceipt('');
    go('home');
  });

  // first use: nothing to show until a vehicle is registered
  if (!v) {
    const registerFirst = (c: Vehicle) => {
      setVehicles([c]);
      setActive(c.id);
      go('home');
      showToast(`انسجلت ${c.name}`);
    };
    return (
      <PhoneStage className={x.theme} overlay={<Toast toast={toast} />}>
        <div className={x.page}>
          <Head title="سجّل مركبتك" />
          <VehicleForm onSave={registerFirst} />
        </div>
      </PhoneStage>
    );
  }

  const open = violations.filter((i) => i.vid === v.id && !i.paidOn);
  const paid = violations.filter((i) => i.vid === v.id && i.paidOn);
  const upcoming = nextServices(services, v);
  const next = upcoming[0];
  const history = services.filter((r) => r.vid === v.id).sort((a, b) => b.date.localeCompare(a.date));
  const rated = withRates(fills, v.id);
  const points = rated.flatMap((f) => (f.rate === null ? [] : [{ id: f.id, date: f.date, rate: f.rate }])).slice(-8);
  const avgRate = points.length ? points.reduce((a, p) => a + p.rate, 0) / points.length : 0;
  const dist = rated.reduce((a, f) => a + f.dist, 0);
  const costPerKm = dist ? rated.reduce((a, f) => a + f.spent, 0) / dist : 0;
  const selected = open.filter((i) => picked.includes(i.id));

  const patchVehicle = (id: string, patch: Partial<Vehicle>) => setVehicles((list) => list.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  const pickVehicle = (id: string) => {
    setActive(id);
    setPicked([]);
    setUndo(null);
    setReceipt('');
    setSheet(null);
  };
  const close = () => setSheet(null);

  const removeService = (r: ServiceRec) => {
    setServices((list) => list.filter((i) => i.id !== r.id));
    setUndo({ text: `حُذف سجل ${serviceOf(r.kind).name}`, restore: () => setServices((list) => [...list, r]) });
  };
  const removeFill = (f: Fill) => {
    const after = rated[rated.findIndex((i) => i.id === f.id) + 1];
    setFills((list) => list.filter((i) => i.id !== f.id).map((i) => (i.id === after?.id ? { ...i, gap: true } : i)));
    setUndo({ text: 'حُذفت التعبئة', restore: () => setFills((list) => [...list.map((i) => (i.id === after?.id ? { ...i, gap: after.gap } : i)), f]) });
  };

  const finishRenewal = (r: Renewal, slot?: Vehicle['slot']) => {
    patchVehicle(r.vid, slot ? { slot } : { docs: { ...v.docs, [r.type]: r.until ?? v.docs[r.type] } });
    setRenewals((list) => [r, ...list]);
    setReceipt(r.id);
    showToast(slot ? 'انحجز الموعد' : 'تم التجديد');
    document.querySelectorAll('[data-demo-scroll]').forEach((el) => el.scrollTo({ top: 0 }));
  };

  const inspectionResult = (passed: boolean) => {
    if (!v.slot) return;
    patchVehicle(v.id, { slot: undefined, docs: passed ? { ...v.docs, inspection: addDays(v.slot.date, 365) } : v.docs });
    showToast(passed ? 'انسجل الفحص ناجح' : 'انسجل الفحص راسب');
  };

  const addVehicle = (c: Vehicle) => {
    setVehicles((list) => [...list, c]);
    pickVehicle(c.id);
    showToast(`انسجلت ${c.name}`);
  };

  const removeVehicle = () => {
    const gone = v;
    const at = vehicles.findIndex((c) => c.id === v.id);
    const own = <T extends { vid: string }>(list: T[]) => list.filter((i) => i.vid === v.id);
    const before = { services: own(services), fills: own(fills), violations: own(violations), renewals: own(renewals) };
    const rest = vehicles.filter((c) => c.id !== v.id);
    setVehicles(rest);
    setServices((l) => l.filter((i) => i.vid !== v.id));
    setFills((l) => l.filter((i) => i.vid !== v.id));
    setViolations((l) => l.filter((i) => i.vid !== v.id));
    setRenewals((l) => l.filter((i) => i.vid !== v.id));
    setRemoving(false);
    pickVehicle(rest[0].id);
    setUndo({
      text: `انحذفت ${v.name}`,
      restore: () => {
        setVehicles((list) => [...list.slice(0, at), gone, ...list.slice(at)]);
        setServices((list) => [...list, ...before.services]);
        setFills((list) => [...list, ...before.fills]);
        setViolations((list) => [...list, ...before.violations]);
        setRenewals((list) => [...before.renewals, ...list]);
        setActive(gone.id);
      },
    });
  };

  const copyFile = async () => {
    const lines = [
      `ملف السيارة: ${v.name} (${v.year})`,
      `اللوحة: ${v.plate}`,
      `العداد: ${fmt(v.odo)} كم`,
      ...DOC_TYPES.map((t) => `${DOCS[t].name} حتى ${fullDate(v.docs[t])}`),
      '',
      'سجل الصيانة:',
      ...(history.length ? [] : ['لا توجد خدمات مسجلة']),
      ...history.map((r) => `- ${fullDate(r.date)}: ${serviceOf(r.kind).name}، ${fmt(r.km)} كم، ${money(r.cost)}${r.shop ? `، ${r.shop}` : ''}`),
      `إجمالي الصيانة: ${money(history.reduce((a, r) => a + r.cost, 0))}`,
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      showToast('انتسخ');
    } catch {
      showToast('تعذر النسخ', 'err');
    }
  };

  const addToCalendar = (t: DocType) => {
    const day = (iso: string) => iso.replace(/-/g, '');
    const ics = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//markabati//AR', 'BEGIN:VEVENT',
      `UID:${v.id}-${t}-${day(v.docs[t])}@markabati`,
      `DTSTAMP:${day(todayIso())}T000000Z`,
      `DTSTART;VALUE=DATE:${day(v.docs[t])}`,
      `SUMMARY:انتهاء ${DOCS[t].name}، ${v.name}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:تجديد', 'TRIGGER:-P14D', 'END:VALARM',
      'END:VEVENT', 'END:VCALENDAR',
    ].join('\r\n');
    const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `markabati-${t}.ics`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const payViolations = () => {
    const ref = `PAY-${uid().toUpperCase()}`;
    const ids = selected.map((i) => i.id);
    setViolations((list) => list.map((i) => (ids.includes(i.id) ? { ...i, paidOn: todayIso(), ref } : i)));
    setPicked([]);
    close();
    showToast(`تم السداد، المرجع ${ref}`);
  };

  const vehicleChip = (
    <button type="button" className={x.chip} onClick={() => setSheet('vehicles')} aria-label={`تغيير المركبة، الحالية ${v.name}`}><Icon name="car" size={18} /><span>{v.name}</span><Icon name="chevD" size={14} /></button>
  );

  const undoBar = undo && (
    <div className={x.undo} role="status"><span>{undo.text}</span><button type="button" onClick={() => { undo.restore(); setUndo(null); }}>تراجع</button></div>
  );

  const docLink = (t: DocType) => (
    <Link to={href('doc', t)} go={() => go('doc', t)} className={x.fix}>جدّد {DOCS[t].short}<Icon name="chevL" size={14} /></Link>
  );

  let body: ReactNode;
  if (page === 'home') {
    body = (
      <>
        <Head title="دفتر المركبة">{vehicleChip}</Head>
        <section className={x.identity} aria-label="بيانات المركبة">
          <dl className={x.facts}>
            <div><dt>المركبة</dt><dd>{v.name}</dd></div>
            <div><dt>اللوحة</dt><dd className={x.num}>{v.plate}</dd></div>
            <div><dt>الموديل</dt><dd className={x.num}>{v.year}</dd></div>
          </dl>
          <div className={x.odoRow}>
            <p><span>قراءة العداد</span><strong className={x.odo}>{fmt(v.odo)}</strong> كم</p>
            <button type="button" className={x.btn} onClick={() => setSheet('odo')}>تحديث العداد</button>
          </div>
        </section>
        <div className={x.scrollX}>
          <table className={x.table}>
            <caption className={x.srOnly}>صلاحية الوثائق</caption>
            <thead><tr><th scope="col">الوثيقة</th><th scope="col">تنتهي في</th><th scope="col">الحالة</th><th scope="col">تجديد</th></tr></thead>
            <tbody>
              {DOC_TYPES.map((t) => {
                const d = daysLeft(v.docs[t]);
                return (
                  <tr key={t}>
                    <th scope="row">{DOCS[t].name}</th>
                    <td className={x.num}>{shortDate(v.docs[t])}</td>
                    <td><Status level={levelOf(d)}>{statusText(d, t)}</Status></td>
                    <td><Link to={href('doc', t)} go={() => go('doc', t)} className={x.fix}>جدّد<span className={x.srOnly}> {DOCS[t].short}</span></Link></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <ul className={x.ruled}>
          <li>
            <span className={x.grow}><b>الخدمة القادمة: {next.name}</b><small>عند {fmt(next.at)} كم</small></span>
            <Status level={next.level}>{next.text}</Status>
            <Link to={href('service')} go={() => go('service')} className={x.fix}>السجل</Link>
          </li>
          <li>
            {open.length === 0 ? (
              <span className={x.grow}>لا توجد مخالفات غير مسددة</span>
            ) : (
              <>
                <span className={x.grow}><b>مخالفات غير مسددة: {open.length}</b><small>{sar(open.reduce((a, i) => a + i.amount, 0))}</small></span>
                <Link to={href('violations')} go={() => go('violations')} className={x.fix}>سدّد</Link>
              </>
            )}
          </li>
        </ul>
      </>
    );
  } else if (page === 'doc') {
    const back = (
      <Link to={href('home')} go={() => { setReceipt(''); go('home'); }} className={x.back}><Icon name="arrowR" /><span className={x.srOnly}>رجوع للوحة</span></Link>
    );
    if (!docType) {
      body = (
        <>
          <Head title="وثيقة غير موجودة" back={back} />
          <div className={x.empty}>
            <p>لا توجد وثيقة بهذا الرابط</p>
            <Link to={href('home')} go={() => go('home')} className={x.primary}>العودة إلى اللوحة</Link>
          </div>
        </>
      );
    } else {
      const d = daysLeft(v.docs[docType]);
      const mine = renewals.filter((r) => r.vid === v.id && r.type === docType);
      const done = mine.find((r) => r.id === receipt);
      body = (
        <>
          <Head title={DOCS[docType].name} sub={`${v.name}، ${v.plate}`} back={back} />
          <div className={x.expiry}>
            <p><Status level={levelOf(d)}>{statusText(d, docType)}</Status>، تاريخ الانتهاء {fullDate(v.docs[docType])}</p>
            <button type="button" className={x.btn} onClick={() => addToCalendar(docType)}>أضف للتقويم</button>
          </div>
          {done ? (
            <section className={`${x.panel} ${x.receipt}`} role="status">
              <h2>{done.until ? 'تم التجديد' : 'موعد محجوز'}</h2>
              <p>{done.until ? <>حتى <b>{fullDate(done.until)}</b></> : done.detail}</p>
              <p className={x.hint}>
                مرجع العملية <span dir="ltr">{done.id}</span>، المبلغ {money(done.total)}
              </p>
              <Link to={href('home')} go={() => { setReceipt(''); go('home'); }} className={`${x.primary} ${x.tall}`}>العودة إلى اللوحة</Link>
              <button type="button" className={`${x.btn} ${x.tall}`} onClick={() => window.print()}>اطبع الإيصال</button>
            </section>
          ) : docType === 'inspection' && v.slot ? (
            <section className={x.panel}>
              <h2>موعد محجوز</h2>
              <p>{v.slot.center}، {fullDate(v.slot.date)} {v.slot.time}</p>
              {v.slot.date > todayIso() && <p className={x.hint}>تسجيل النتيجة يوم الموعد</p>}
              <b>تسجيل النتيجة</b>
              <div className={x.row}>
                <button type="button" className={`${x.primary} ${x.tall}`} disabled={v.slot.date > todayIso()} onClick={() => inspectionResult(true)}>ناجح</button>
                <button type="button" className={`${x.btn} ${x.tall}`} disabled={v.slot.date > todayIso()} onClick={() => inspectionResult(false)}>راسب</button>
                <button type="button" className={`${x.btn} ${x.tall}`} onClick={() => patchVehicle(v.id, { slot: undefined })}>إلغاء الموعد</button>
              </div>
            </section>
          ) : (
            <Renew
              key={`${v.id}-${docType}`}
              type={docType}
              vehicle={v}
              unpaid={open.length}
              onDone={finishRenewal}
              goDoc={docLink}
              goViolations={
                <Link to={href('violations')} go={() => go('violations')} className={x.fix}>سدّد المخالفات<Icon name="chevL" size={14} /></Link>
              }
            />
          )}
          <section className={x.block}>
            <h2>التجديدات السابقة</h2>
            {mine.length === 0 ? (
              <p className={x.hint}>لا يوجد تجديد مسجل</p>
            ) : (
              <ul className={x.ruled}>
                {mine.map((r) => (
                  <li key={r.id}>
                    <span className={x.grow}>
                      <b>{r.detail}</b>
                      <small>
                        {fullDate(r.date)}{r.until ? `، حتى ${fullDate(r.until)}` : ''}
                      </small>
                    </span>
                    <span className={x.num}>{sar(r.total, 2)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      );
    }
  } else if (page === 'service') {
    body = (
      <>
        <Head title="سجل الصيانة" sub={`${v.name}، العداد ${fmt(v.odo)} كم`}>{vehicleChip}</Head>
        <div className={x.actions}>
          <button type="button" className={x.primary} onClick={() => setSheet('service')}>سجّل خدمة</button>
          <button type="button" className={`${x.btn} ${x.copyFile}`} onClick={copyFile}>انسخ ملف السيارة</button>
        </div>
        <section className={x.block}>
          <h2>الخانات القادمة</h2>
          <ul className={x.stamps}>
            {upcoming.map((u) => (
              <li key={u.id} className={`${x.blank} ${x[u.level]}`}>
                <b>{u.name}</b>
                <span className={x.num}>تُختم عند {fmt(u.at)} كم</span>
                <Status level={u.level}>{u.text}</Status>
                <small>كل {fmt(u.every)} كم{u.months ? ` أو ${u.months} أشهر` : ''}{u.due ? `، قبل ${fullDate(u.due)}` : ''}</small>
              </li>
            ))}
          </ul>
        </section>
        <section className={x.block}>
          <h2>الخدمات المختومة</h2>
          {history.length === 0 ? (
            <p className={x.empty}>ما فيه خدمات مسجلة. ابدأ بآخر غيار زيت.</p>
          ) : (
            <ol className={x.stamps}>
              {history.map((r) => (
                <li key={r.id} className={x.done}>
                  <b>{serviceOf(r.kind).name}</b>
                  <span className={x.num}>{fullDate(r.date)}</span>
                  <span className={x.num}>{fmt(r.km)} كم</span>
                  <span className={x.num}>{money(r.cost)}</span>
                  {r.shop ? <span className={x.stamp}>{r.shop}</span> : <small>الورشة: لم تُسجل</small>}
                  <button type="button" className={x.iconBtn} onClick={() => removeService(r)} aria-label={`حذف ${serviceOf(r.kind).name} بتاريخ ${fullDate(r.date)}`}><Icon name="trash" size={18} /></button>
                </li>
              ))}
            </ol>
          )}
        </section>
      </>
    );
  } else if (page === 'fuel') {
    body = (
      <>
        <Head title="الوقود" sub={v.name}>{vehicleChip}</Head>
        <p className={x.summary}>
          {avgRate ? <>المتوسط <b className={x.num}>{avgRate.toFixed(1)}</b> لتر/100 كم، <b className={x.num}>{costPerKm.toFixed(2)}</b> ر.س للكيلومتر</> : 'المتوسط يظهر بعد تعبئتين كاملتين'}
        </p>
        <div className={x.actions}>
          <button type="button" className={x.primary} onClick={() => setSheet('fuel')}>سجّل تفويلة</button>
        </div>
        {rated.length === 0 ? (
          <p className={x.empty}>ما فيه تعبئات مسجلة</p>
        ) : (
          <div className={x.scrollX}>
            <table className={`${x.table} ${x.fills}`}>
              <caption className={x.srOnly}>التعبئات</caption>
              <thead><tr><th scope="col">التاريخ</th><th scope="col">العداد</th><th scope="col">لتر</th><th scope="col">ر.س</th><th scope="col">ل/100</th><th scope="col"><span className={x.srOnly}>حذف</span></th></tr></thead>
              <tbody>
                {[...rated].reverse().map((f) => (
                  <tr key={f.id}>
                    <th scope="row">{shortDate(f.date)}<small>{f.grade}{f.full ? '' : '، جزئية'}</small></th>
                    <td>{fmt(f.km)}</td>
                    <td>{f.liters}</td>
                    <td>{f.cost.toFixed(2)}</td>
                    <td>{f.rate === null ? <span className={x.muted}>لا يُحسب</span> : f.rate.toFixed(1)}</td>
                    <td><button type="button" className={x.iconBtn} onClick={() => removeFill(f)} aria-label={`حذف تعبئة ${fullDate(f.date)}`}><Icon name="trash" size={18} /></button></td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row" colSpan={2}>المجموع</th>
                  <td>{rated.reduce((a, f) => a + f.liters, 0).toFixed(1)}</td>
                  <td>{rated.reduce((a, f) => a + f.cost, 0).toFixed(2)}</td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
        <section className={x.block}>
          <h2>منحنى الاستهلاك</h2>
          <RateChart points={points} />
          {points.length >= 2 && <p className={x.hint}>الخط المتقطع: المتوسط</p>}
        </section>
      </>
    );
  } else {
    const shown = filter === 'open' ? open : paid;
    body = (
      <>
        <Head title="المخالفات" sub={v.name}>{vehicleChip}</Head>
        <div className={x.block}>
          <div className={x.seg} role="group" aria-label="حالة المخالفات">
            <button type="button" aria-pressed={filter === 'open'} onClick={() => setFilter('open')}>
              غير مسددة ({open.length})
            </button>
            <button type="button" aria-pressed={filter === 'paid'} onClick={() => setFilter('paid')}>
              مسددة ({paid.length})
            </button>
          </div>
          {shown.length === 0 ? (
            <p className={x.empty}>{filter === 'open' ? 'لا توجد مخالفات غير مسددة' : 'ما فيه سداد مسجل'}</p>
          ) : (
            <ul className={x.tickets}>
              {shown.map((i) => (
                <li key={i.id}>
                  <label className={x.ticket}>
                    {filter === 'open' && <input type="checkbox" checked={picked.includes(i.id)} onChange={() => setPicked((p) => (p.includes(i.id) ? p.filter((id) => id !== i.id) : [...p, i.id]))} />}
                    <span className={x.grow}>
                      <b>{i.title}</b>
                      <small>
                        {i.place ? `${i.place}، ` : ''}{fullDate(i.date)}
                      </small>
                      <small dir="ltr">{i.id}</small>
                      {!i.paidOn && daysLeft(i.date) < -30 && <Status level="bad">متأخرة</Status>}
                      {i.paidOn && (
                        <Status level="ok">
                          سُددت {gDate(i.paidOn)} <span dir="ltr">{i.ref}</span>
                        </Status>
                      )}
                    </span>
                    <strong className={x.num}>{sar(i.amount)}</strong>
                  </label>
                </li>
              ))}
            </ul>
          )}
          {filter === 'open' && open.length > 0 && (
            <div className={x.payBar}>
              <button type="button" className={`${x.btn} ${x.tall}`} onClick={() => setPicked(selected.length === open.length ? [] : open.map((i) => i.id))}>{selected.length === open.length ? 'إلغاء التحديد' : 'تحديد الكل'}</button>
              <button type="button" className={`${x.primary} ${x.tall} ${x.grow}`} disabled={!selected.length} onClick={() => setSheet('pay')}>
                {selected.length ? `سدّد ${sar(selected.reduce((a, i) => a + i.amount, 0))}` : 'حدد مخالفة'}
              </button>
            </div>
          )}
          <button type="button" className={`${x.btn} ${x.tall} ${x.addViolation}`} onClick={() => setSheet('violation')}><Icon name="plus" size={16} />سجّل مخالفة</button>
        </div>
      </>
    );
  }

  const overlay = (
    <>
      {sheet === 'vehicles' && (
        <Sheet title="مركباتي" onClose={close}>
          <div className={x.stack}>
            {vehicles.map((c) => (
              <button type="button" key={c.id} className={x.vehicle} aria-pressed={c.id === v.id} onClick={() => pickVehicle(c.id)}>
                <Icon name="car" />
                <span className={x.grow}>
                  <b>{c.name}</b>
                  <small>
                    {c.plate}، {c.year}
                  </small>
                </span>
                {c.id === v.id && <Icon name="check" />}
              </button>
            ))}
            <button type="button" className={`${x.primary} ${x.tall}`} onClick={() => setSheet('addVehicle')}><Icon name="plus" size={16} />سجّل مركبة</button>
            <button type="button" className={`${x.btn} ${x.tall}`} onClick={() => setSheet('edit')}><Icon name="edit" size={16} />تعديل {v.name}</button>
            <button type="button" className={`${x.danger} ${x.tall}`} disabled={vehicles.length < 2} onClick={() => { close(); setRemoving(true); }}>حذف {v.name}</button>
            {vehicles.length < 2 && <p className={x.hint}>المركبة الوحيدة ما تنحذف</p>}
          </div>
        </Sheet>
      )}
      {sheet === 'addVehicle' && <Sheet title="مركبة جديدة" onClose={close}><VehicleForm onSave={addVehicle} /></Sheet>}
      {sheet === 'edit' && <Sheet title="تعديل المركبة" onClose={close}><VehicleForm initial={v} onSave={(c) => { patchVehicle(c.id, c); close(); showToast('انحفظ التعديل'); }} /></Sheet>}
      {sheet === 'violation' && <Sheet title="مخالفة جديدة" onClose={close}><ViolationForm vid={v.id} taken={violations.map((i) => i.id)} onSave={(i) => { setViolations((list) => [i, ...list]); setFilter('open'); close(); showToast('انسجلت المخالفة'); }} /></Sheet>}
      {sheet === 'odo' && <Sheet title="تحديث العداد" onClose={close}><OdoForm current={v.odo} onSave={(km) => { patchVehicle(v.id, { odo: km }); close(); showToast('انحفظت قراءة العداد'); }} /></Sheet>}
      {sheet === 'service' && (
        <Sheet title="خدمة جديدة" onClose={close}>
          <ServiceForm vehicle={v} onSave={(r) => { setServices((list) => [...list, r]); if (r.km > v.odo) patchVehicle(v.id, { odo: r.km }); close(); showToast('انسجلت الخدمة'); }} />
        </Sheet>
      )}
      {sheet === 'fuel' && (
        <Sheet title="تعبئة وقود" onClose={close}>
          <FuelForm
            vehicle={v}
            fills={rated}
            onSave={(f) => {
              setFills((list) => [...list, f]);
              if (f.km > v.odo) patchVehicle(v.id, { odo: f.km });
              close();
              showToast('انسجلت التفويلة');
            }}
          />
        </Sheet>
      )}
      {sheet === 'pay' && selected.length > 0 && <Sheet title="سداد المخالفات" onClose={close}><PayForm items={selected} onPaid={payViolations} /></Sheet>}
      {removing && (
        <Sheet title={`حذف ${v.name}؟`} onClose={() => setRemoving(false)}>
          <div className={x.stack}>
            <p>تنحذف المركبة وسجلاتها</p>
            <div className={x.row}>
              <button type="button" className={x.danger} onClick={removeVehicle}>حذف</button>
              <button type="button" className={x.btn} onClick={() => setRemoving(false)}>إلغاء</button>
            </div>
          </div>
        </Sheet>
      )}
      <Toast toast={toast} />
    </>
  );

  const sections: { id: Page; label: string; icon: IconName; count?: number }[] = [
    { id: 'home', label: 'اللوحة', icon: 'home' },
    { id: 'service', label: 'الصيانة', icon: 'wrench' },
    { id: 'fuel', label: 'الوقود', icon: 'fuel' },
    { id: 'violations', label: 'المخالفات', icon: 'alert', count: open.length },
  ];
  const current = page === 'doc' ? 'home' : page;
  const goSection = (p: Page) => {
    setUndo(null);
    setReceipt('');
    go(p);
  };
  const aside = (
    <div className={x.margin}>
      <nav aria-label="أقسام الدفتر">
        {sections.map((item) => (
          <Link key={item.id} to={href(item.id)} go={() => goSection(item.id)} current={current === item.id} className={x.section}>
            <span>{item.label}</span>
            {!!item.count && <span className={x.num}>{item.count}</span>}
          </Link>
        ))}
      </nav>
      <div className={x.fleet} role="group" aria-label="المركبات">
        {vehicles.map((c) => (
          <button type="button" key={c.id} aria-pressed={c.id === v.id} onClick={() => pickVehicle(c.id)}>
            <span>{c.name}</span>
            <small>{c.plate}</small>
          </button>
        ))}
        <button type="button" className={x.ownLink} onClick={() => setSheet('vehicles')}>إدارة المركبات</button>
      </div>
      <button type="button" className={x.btn} onClick={() => window.print()}>طباعة</button>
    </div>
  );

  return (
    <PhoneStage
      className={x.theme}
      aside={aside}
      scrollKey={`${page}-${param}`}
      tabs={
        <TabBar<Page> items={sections} current={current} href={(p) => href(p)} go={goSection} />
      }
      overlay={overlay}
    >
      <div className={x.page}>{undoBar}{body}</div>
    </PhoneStage>
  );
}
