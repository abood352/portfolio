import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import { useState, type FormEvent, type ReactNode } from 'react';
import x from './markabati.module.css';
import { Empty, PhoneStage, Sheet, TabBar, arCount, gDate, sar, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, daysBetween, fmt, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';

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
}
interface ServiceRec {
  id: string;
  vid: string;
  kind: string;
  date: string;
  km: number;
  cost: number;
  shop: string;
}
interface Fill {
  id: string;
  vid: string;
  date: string;
  km: number;
  liters: number;
  cost: number;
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
  until: string;
  total: number;
  detail: string;
}

const DOC_TYPES: DocType[] = ['registration', 'insurance', 'inspection'];
const DOCS: Record<DocType, { name: string; short: string; icon: IconName; termDays: number }> = {
  registration: { name: 'رخصة السير', short: 'الرخصة', icon: 'doc', termDays: 365 },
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
    { id: 'r1', label: 'تجديد لسنة', note: 'رسم تجريبي للعرض', price: 100, days: 365 },
    { id: 'r3', label: 'تجديد لثلاث سنوات', note: 'دفعة واحدة', price: 270, days: 1095 },
  ],
  insurance: [
    { id: 'i-basic', label: 'ضد الغير', note: 'تغطية أضرار الطرف الآخر', price: 780, days: 365 },
    { id: 'i-plus', label: 'ضد الغير مع مساعدة الطريق', note: 'سحب السيارة حتى 150 كم', price: 960, days: 365 },
    { id: 'i-full', label: 'شامل', note: 'يغطي سيارتك أيضاً', price: 2150, days: 365 },
  ],
  inspection: [
    { id: 'n-north', label: 'مركز الفحص شمال الرياض', note: 'انتظار متوقع 20 دقيقة', price: 100, days: 365 },
    { id: 'n-east', label: 'مركز الفحص شرق الرياض', note: 'انتظار متوقع 35 دقيقة', price: 100, days: 365 },
  ],
};
const SLOTS = ['8:00 ص', '10:30 ص', '1:00 م', '4:30 م'];
const VAT = 0.15;

const SERVICES: { id: string; name: string; every: number; cost: number }[] = [
  { id: 'oil', name: 'زيت المحرك والفلتر', every: 10000, cost: 240 },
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

function seedVehicles(): Vehicle[] {
  return [
    { id: 'sedan', name: 'سيدان العائلة', plate: '4821 ح ك م', year: 2022, odo: 68450, docs: { registration: ahead(21), insurance: ahead(204), inspection: ahead(-6) } },
    { id: 'pickup', name: 'ونيت المزرعة', plate: '7306 ر ص ن', year: 2019, odo: 142300, docs: { registration: ahead(248), insurance: ahead(12), inspection: ahead(167) } },
    { id: 'compact', name: 'سيارة نورة', plate: '1954 د ه ل', year: 2024, odo: 17820, docs: { registration: ahead(330), insurance: ahead(296), inspection: ahead(301) } },
  ];
}

function seedServices(): ServiceRec[] {
  return [
    { id: 's1', vid: 'sedan', kind: 'oil', date: ago(62), km: 59600, cost: 235, shop: 'ورشة النخيل' },
    { id: 's2', vid: 'sedan', kind: 'tires', date: ago(150), km: 52000, cost: 90, shop: 'ورشة النخيل' },
    { id: 's3', vid: 'sedan', kind: 'brakes', date: ago(240), km: 45500, cost: 340, shop: 'مركز السليم للصيانة' },
    { id: 's4', vid: 'sedan', kind: 'filter', date: ago(120), km: 55200, cost: 105, shop: 'ورشة النخيل' },
    { id: 's5', vid: 'pickup', kind: 'oil', date: ago(130), km: 131900, cost: 260, shop: 'ورشة الدرعية' },
    { id: 's6', vid: 'pickup', kind: 'brakes', date: ago(90), km: 136000, cost: 410, shop: 'ورشة الدرعية' },
    { id: 's7', vid: 'compact', kind: 'oil', date: ago(40), km: 15000, cost: 220, shop: 'مركز السليم للصيانة' },
  ];
}

function seedFills(): Fill[] {
  const make = (vid: string, start: number, rows: [number, number, number][]): Fill[] => {
    let km = start;
    return rows.map(([days, dist, liters], i) => {
      km += dist;
      return { id: `${vid}-f${i}`, vid, date: ago(days), km, liters, cost: Math.round(liters * 2.18 * 100) / 100 };
    });
  };
  return [
    ...make('sedan', 64900, [[58, 0, 42], [49, 520, 41.6], [41, 505, 43.1], [32, 540, 42.4], [23, 480, 41.9], [14, 530, 40.8], [5, 510, 43.6]]),
    ...make('pickup', 139800, [[44, 0, 60], [33, 460, 58.4], [21, 430, 61.2], [9, 470, 57.9]]),
    ...make('compact', 16900, [[20, 0, 33], [6, 510, 31.2]]),
  ];
}

function seedViolations(): Violation[] {
  return [
    { id: 'MK-55218', vid: 'sedan', date: ago(9), title: 'تجاوز السرعة المحددة', place: 'طريق الملك فهد، الرياض', amount: 300 },
    { id: 'MK-54870', vid: 'sedan', date: ago(27), title: 'الوقوف في مكان غير مخصص', place: 'حي العليا، الرياض', amount: 150 },
    { id: 'MK-50111', vid: 'sedan', date: ago(140), title: 'تأخر تجديد الفحص الدوري', place: 'الرياض', amount: 100, paidOn: ago(131), ref: 'PAY-30417' },
    { id: 'MK-55002', vid: 'pickup', date: ago(18), title: 'حمولة بارزة خارج الصندوق', place: 'طريق الخرج', amount: 200 },
  ];
}

/* ───────── derived helpers ───────── */
type Level = 'ok' | 'warn' | 'bad';
const daysLeft = (iso: string) => daysBetween(todayIso(), iso);
const levelOf = (days: number): Level => (days < 0 ? 'bad' : days <= 30 ? 'warn' : 'ok');
const dayWord = (n: number) => arCount(n, 'يوم واحد', 'يومان', 'أيام', 'يوماً');
const statusText = (days: number) => (days < 0 ? `منتهية منذ ${dayWord(-days)}` : days === 0 ? 'تنتهي اليوم' : `باقٍ ${dayWord(days)}`);
const fullDate = (iso: string) => gDate(iso, { day: 'numeric', month: 'long', year: 'numeric' });

function nextServices(services: ServiceRec[], v: Vehicle) {
  return SERVICES.map((k) => {
    const last = services.filter((r) => r.vid === v.id && r.kind === k.id).sort((a, b) => b.km - a.km)[0];
    const at = last ? last.km + k.every : Math.ceil((v.odo + 1) / k.every) * k.every;
    return { ...k, last, at, remaining: at - v.odo };
  }).sort((a, b) => a.remaining - b.remaining);
}

/** fills sorted by odometer, with consumption (L/100km) derived from the previous fill */
function withRates(fills: Fill[], vid: string) {
  const list = fills.filter((f) => f.vid === vid).sort((a, b) => a.km - b.km);
  return list.map((f, i) => {
    const dist = i ? f.km - list[i - 1].km : 0;
    return { ...f, dist, rate: dist > 0 ? (f.liters / dist) * 100 : null };
  });
}

/* ───────── gauges (signature) ───────── */
const polar = (deg: number, r: number) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return `${(60 + r * Math.cos(a)).toFixed(2)} ${(60 + r * Math.sin(a)).toFixed(2)}`;
};
const ARC = `M ${polar(-135, 48)} A 48 48 0 1 1 ${polar(135, 48)}`;

function Gauge({ value, level, label, big, small, needle = true }: { value: number; level: Level; label: string; big: string; small: string; needle?: boolean }) {
  const f = Math.max(0, Math.min(1, value));
  return (
    <svg viewBox="0 0 120 112" className={`${x.gauge} ${x[level]}`} role="img" aria-label={label}>
      <path d={ARC} className={x.track} pathLength={100} />
      <path d={ARC} className={x.fill} pathLength={100} strokeDasharray={`${f * 100} 100`} opacity={f === 0 ? 0 : 1} />
      {Array.from({ length: 11 }, (_, i) => (
        <line key={i} className={x.tick} x1="60" y1="19" x2="60" y2={i % 5 === 0 ? 27 : 23} transform={`rotate(${-135 + i * 27} 60 60)`} />
      ))}
      {needle && <g className={x.needle} style={{ transform: `rotate(${-135 + 270 * f}deg)` }}><path d="M58.4 60 L60 24 L61.6 60 Z" /></g>}
      <circle cx="60" cy="60" r="4.5" className={x.hub} />
      <text x="60" y="90" className={x.gaugeBig} textAnchor="middle">{big}</text>
      <text x="60" y="105" className={x.gaugeSmall} textAnchor="middle">{small}</text>
    </svg>
  );
}

function Odometer({ km }: { km: number }) {
  return (
    <div className={x.odo} role="img" aria-label={`قراءة العداد ${fmt(km)} كيلومتر`}>
      {String(km).padStart(6, '0').split('').map((d, i) => (
        <span key={i} aria-hidden="true">{d}</span>
      ))}
      <small aria-hidden="true">كم</small>
    </div>
  );
}

function Status({ level, children }: { level: Level; children: ReactNode }) {
  return (
    <span className={`${x.status} ${x[level]}`}><Icon name={level === 'ok' ? 'check' : level === 'warn' ? 'clock' : 'alert'} size={14} />{children}</span>
  );
}

function Head({ title, sub, back, children }: { title: string; sub?: string; back?: ReactNode; children?: ReactNode }) {
  return (
    <header className={x.head}>{back}<div className={s.grow}><h1>{title}</h1>{sub && <p>{sub}</p>}</div>{children}</header>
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
    if (!Number.isInteger(km) || km < current) return setError(`أدخل رقماً صحيحاً لا يقل عن ${fmt(current)}`);
    if (km > 999999) return setError('القراءة أكبر من حد العداد');
    setError('');
    run(() => onSave(km), 500);
  };
  return (
    <form className={s.stack} onSubmit={submit} noValidate>
      <label className={s.field}><span>قراءة العداد الآن (كم)</span><input className={s.input} inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value)} aria-invalid={!!error} /><FieldError text={error} /></label>
      <button className={`${s.btnPrimary} ${x.tall}`} disabled={pending}>{pending ? 'جارٍ الحفظ' : 'حفظ القراءة'}</button>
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
    if (shop.trim().length < 2) err.shop = 'اكتب اسم الورشة';
    setErrors(err);
    if (Object.keys(err).length) return;
    run(() => onSave({ id: uid(), vid: vehicle.id, kind, date, km: Math.round(Number(km)), cost: Number(cost), shop: shop.trim() }));
  };
  return (
    <form className={s.stack} onSubmit={submit} noValidate>
      <label className={s.field}>
        <span>نوع الخدمة</span>
        <select className={s.input} value={kind} onChange={(e) => setKind(e.target.value)}>
          {SERVICES.map((k) => (
            <option key={k.id} value={k.id}>{k.name}</option>
          ))}
        </select>
      </label>
      <div className={x.two}>
        <label className={s.field}><span>التاريخ</span><input className={s.input} type="date" max={todayIso()} value={date} onChange={(e) => setDate(e.target.value)} /><FieldError text={errors.date} /></label>
        <label className={s.field}><span>العداد (كم)</span><input className={s.input} inputMode="numeric" value={km} onChange={(e) => setKm(e.target.value)} /><FieldError text={errors.km} /></label>
      </div>
      <label className={s.field}><span>التكلفة (ر.س)</span><input className={s.input} inputMode="decimal" placeholder={String(serviceOf(kind).cost)} value={cost} onChange={(e) => setCost(e.target.value)} /><FieldError text={errors.cost} /></label>
      <label className={s.field}><span>الورشة</span><input className={s.input} value={shop} onChange={(e) => setShop(e.target.value)} /><FieldError text={errors.shop} /></label>
      <button className={`${s.btnPrimary} ${x.tall}`} disabled={pending}>{pending ? 'جارٍ الحفظ' : 'إضافة إلى السجل'}</button>
    </form>
  );
}

function FuelForm({ vehicle, lastKm, onSave }: { vehicle: Vehicle; lastKm: number; onSave: (f: Fill) => void }) {
  const [km, setKm] = useState('');
  const [liters, setLiters] = useState('');
  const [grade, setGrade] = useState(GRADES[0].id);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, run] = usePending();
  const price = GRADES.find((g) => g.id === grade)?.price ?? 0;
  const cost = Math.round((Number(liters) || 0) * price * 100) / 100;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const err: Record<string, string> = {};
    const k = Number(km);
    if (!(Number.isInteger(k) && k > lastKm && k <= 999999)) err.km = `يجب أن تزيد القراءة على ${fmt(lastKm)}`;
    if (!(Number(liters) > 0 && Number(liters) <= 150)) err.liters = 'أدخل كمية بين 1 و150 لتراً';
    setErrors(err);
    if (Object.keys(err).length) return;
    run(() => onSave({ id: uid(), vid: vehicle.id, date: todayIso(), km: k, liters: Number(liters), cost }));
  };
  return (
    <form className={s.stack} onSubmit={submit} noValidate>
      <label className={s.field}><span>قراءة العداد عند التعبئة (كم)</span><input className={s.input} inputMode="numeric" placeholder={String(lastKm + 450)} value={km} onChange={(e) => setKm(e.target.value)} /><FieldError text={errors.km} /></label>
      <label className={s.field}><span>الكمية (لتر)</span><input className={s.input} inputMode="decimal" value={liters} onChange={(e) => setLiters(e.target.value)} /><FieldError text={errors.liters} /></label>
      <div className={s.segmented} role="group" aria-label="نوع الوقود">
        {GRADES.map((g) => (
          <button type="button" key={g.id} aria-pressed={grade === g.id} onClick={() => setGrade(g.id)}>{g.label}</button>
        ))}
      </div>
      <p className={x.total}><span>المبلغ</span><strong className={s.num}>{sar(cost, 2)}</strong></p>
      <button className={`${s.btnPrimary} ${x.tall}`} disabled={pending}>{pending ? 'جارٍ الحفظ' : 'تسجيل التعبئة'}</button>
    </form>
  );
}

function VehicleForm({ onSave }: { onSave: (v: Vehicle) => void }) {
  const [name, setName] = useState('');
  const [plate, setPlate] = useState('');
  const [year, setYear] = useState('');
  const [odo, setOdo] = useState('');
  const [docs, setDocs] = useState<Record<DocType, string>>({ registration: '', insurance: '', inspection: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, run] = usePending();
  const thisYear = Number(todayIso().slice(0, 4));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const err: Record<string, string> = {};
    if (name.trim().length < 2) err.name = 'اكتب اسماً تعرف به المركبة';
    if (!/^\d{1,4}\s*[\u0621-\u064A](\s*[\u0621-\u064A]){2}$/.test(plate.trim())) err.plate = 'مثال: 1234 ب ح د';
    if (!(Number(year) >= 1980 && Number(year) <= thisYear + 1)) err.year = 'سنة صنع غير صحيحة';
    if (!(/^\d{1,6}$/.test(odo))) err.odo = 'أدخل قراءة العداد';
    DOC_TYPES.forEach((t) => {
      if (!docs[t]) err[t] = 'حدد تاريخ الانتهاء';
    });
    setErrors(err);
    if (Object.keys(err).length) return;
    run(() => onSave({ id: uid(), name: name.trim(), plate: plate.trim(), year: Number(year), odo: Number(odo), docs }));
  };
  return (
    <form className={s.stack} onSubmit={submit} noValidate>
      <label className={s.field}><span>اسم المركبة</span><input className={s.input} value={name} onChange={(e) => setName(e.target.value)} /><FieldError text={errors.name} /></label>
      <label className={s.field}><span>رقم اللوحة</span><input className={s.input} value={plate} placeholder="1234 ب ح د" onChange={(e) => setPlate(e.target.value)} /><FieldError text={errors.plate} /></label>
      <div className={x.two}>
        <label className={s.field}><span>سنة الصنع</span><input className={s.input} inputMode="numeric" value={year} onChange={(e) => setYear(e.target.value)} /><FieldError text={errors.year} /></label>
        <label className={s.field}><span>العداد (كم)</span><input className={s.input} inputMode="numeric" value={odo} onChange={(e) => setOdo(e.target.value)} /><FieldError text={errors.odo} /></label>
      </div>
      {DOC_TYPES.map((t) => (
        <label className={s.field} key={t}><span>انتهاء {DOCS[t].name}</span><input className={s.input} type="date" value={docs[t]} onChange={(e) => setDocs({ ...docs, [t]: e.target.value })} /><FieldError text={errors[t]} /></label>
      ))}
      <button className={`${s.btnPrimary} ${x.tall}`} disabled={pending}>{pending ? 'جارٍ الإضافة' : 'إضافة المركبة'}</button>
    </form>
  );
}

function PayForm({ items, onPaid }: { items: Violation[]; onPaid: () => void }) {
  const [method, setMethod] = useState('wallet');
  const [pending, run] = usePending();
  const total = items.reduce((a, v) => a + v.amount, 0);
  return (
    <div className={s.stack}>
      <ul className={x.lines}>
        {items.map((v) => (
          <li key={v.id}><span>{v.title}</span><b className={s.num}>{sar(v.amount)}</b></li>
        ))}
      </ul>
      <p className={x.total}><span>الإجمالي</span><strong className={s.num}>{sar(total)}</strong></p>
      <div className={s.segmented} role="group" aria-label="طريقة الدفع التجريبية">
        <button type="button" aria-pressed={method === 'wallet'} onClick={() => setMethod('wallet')}>محفظة تجريبية</button>
        <button type="button" aria-pressed={method === 'card'} onClick={() => setMethod('card')}>بطاقة تجريبية</button>
      </div>
      <p className={x.hint}>دفع تجريبي: لا يُخصم أي مبلغ ولا تُطلب بيانات بطاقة.</p>
      <button type="button" className={`${s.btnPrimary} ${x.tall}`} disabled={pending} onClick={() => run(onPaid, 1100)}>{pending ? 'جارٍ الدفع' : `ادفع ${sar(total)}`}</button>
    </div>
  );
}

/* ───────── renewal flow ───────── */
function Renew({ type, vehicle, unpaid, onDone, goDoc, goViolations }: {
  type: DocType;
  vehicle: Vehicle;
  unpaid: number;
  onDone: (r: Renewal) => void;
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
      const base = daysLeft(vehicle.docs[type]) > 0 && type !== 'inspection' ? vehicle.docs[type] : type === 'inspection' ? day : todayIso();
      onDone({
        id: `RN-${uid().toUpperCase()}`,
        vid: vehicle.id,
        type,
        date: todayIso(),
        until: addDays(base, opt.days),
        total,
        detail: type === 'inspection' ? `${opt.label}، ${gDate(day)} ${slot}` : opt.label,
      });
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
      <h2>{type === 'inspection' ? 'احجز الفحص وجدده' : 'جدد الآن'}</h2>
      <fieldset className={x.options}>
        <legend className={x.srOnly}>خيارات التجديد</legend>
        {OPTIONS[type].map((o) => (
          <label key={o.id} className={x.option}>
            <input type="radio" name="renew" checked={choice === o.id} onChange={() => setChoice(o.id)} />
            <span className={s.grow}><b>{o.label}</b><small>{o.note}</small></span>
            <span className={s.num}>{sar(o.price)}</span>
          </label>
        ))}
      </fieldset>
      {type === 'inspection' && (
        <>
          <label className={s.field}><span>يوم الفحص</span><input className={s.input} type="date" min={todayIso()} value={day} onChange={(e) => setDay(e.target.value)} /></label>
          <div className={x.slots} role="group" aria-label="وقت الموعد">
            {SLOTS.map((t) => (
              <button type="button" key={t} aria-pressed={slot === t} onClick={() => setSlot(t)}>{t}</button>
            ))}
          </div>
          <p className={x.hint}>في هذا العرض تُسجل نتيجة الفحص ناجحة فور الدفع.</p>
        </>
      )}
      <dl className={x.sum}>
        <div><dt>الرسوم</dt><dd className={s.num}>{sar(opt.price, 2)}</dd></div>
        <div><dt>ضريبة القيمة المضافة 15%</dt><dd className={s.num}>{sar(vat, 2)}</dd></div>
        <div><dt>الإجمالي</dt><dd className={s.num}>{sar(total, 2)}</dd></div>
      </dl>
      <label className={x.agree}><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} /><span>أؤكد أن البيانات تخص المركبة <b>{vehicle.plate}</b></span></label>
      <FieldError text={error} />
      <button className={`${s.btnPrimary} ${x.tall}`} disabled={pending}>{pending ? 'جارٍ تنفيذ التجديد' : `دفع تجريبي ${sar(total, 2)}`}</button>
    </form>
  );
}

/* ───────── chart ───────── */
/** "d/m" for the LTR chart axis; the Arabic formatter adds RTL marks that scramble it. */
const dayMonth = (iso: string) => gDate(iso, { day: 'numeric', month: 'numeric' }).replace(/\u200f/g, '');

function RateChart({ points }: { points: { id: string; date: string; rate: number }[] }) {
  if (points.length < 2) return <p className={x.hint}>سجل تعبئتين أو أكثر لرسم منحنى الاستهلاك.</p>;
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
type SheetState = null | 'vehicles' | 'addVehicle' | 'odo' | 'service' | 'fuel' | 'pay';

export default function Markabati() {
  const { page, param, go, href } = useRoute<Page>('markabati', PAGES, 'home');
  const [vehicles, setVehicles] = usePersisted<Vehicle[]>('markabati:vehicles', seedVehicles);
  const [activeId, setActive] = usePersisted('markabati:active', 'sedan');
  const [services, setServices] = usePersisted<ServiceRec[]>('markabati:services', seedServices);
  const [fills, setFills] = usePersisted<Fill[]>('markabati:fills', seedFills);
  const [violations, setViolations] = usePersisted<Violation[]>('markabati:violations', seedViolations);
  const [renewals, setRenewals] = usePersisted<Renewal[]>('markabati:renewals', []);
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
  useTitle(`${titles[page]} — مركبتي`);

  const open = violations.filter((i) => i.vid === v.id && !i.paidOn);
  const paid = violations.filter((i) => i.vid === v.id && i.paidOn);
  const upcoming = nextServices(services, v);
  const next = upcoming[0];
  const history = services.filter((r) => r.vid === v.id).sort((a, b) => b.date.localeCompare(a.date));
  const rated = withRates(fills, v.id);
  const points = rated.flatMap((f) => (f.rate === null ? [] : [{ id: f.id, date: f.date, rate: f.rate }])).slice(-8);
  const avgRate = points.length ? points.reduce((a, p) => a + p.rate, 0) / points.length : 0;
  const dist = rated.reduce((a, f) => a + f.dist, 0);
  const costPerKm = dist ? rated.slice(1).reduce((a, f) => a + f.cost, 0) / dist : 0;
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
    setFills((list) => list.filter((i) => i.id !== f.id));
    setUndo({ text: 'حُذفت التعبئة', restore: () => setFills((list) => [...list, f]) });
  };

  const finishRenewal = (r: Renewal) => {
    patchVehicle(r.vid, { docs: { ...v.docs, [r.type]: r.until } });
    setRenewals((list) => [r, ...list]);
    setReceipt(r.id);
    showToast(`تم تجديد ${DOCS[r.type].name}`);
    document.querySelectorAll('[data-demo-scroll]').forEach((el) => el.scrollTo({ top: 0 }));
  };

  const payViolations = () => {
    const ref = `PAY-${uid().toUpperCase()}`;
    const ids = selected.map((i) => i.id);
    setViolations((list) => list.map((i) => (ids.includes(i.id) ? { ...i, paidOn: todayIso(), ref } : i)));
    setPicked([]);
    close();
    showToast(`تم السداد التجريبي، المرجع ${ref}`);
  };

  const vehicleChip = (
    <button type="button" className={x.chip} onClick={() => setSheet('vehicles')} aria-label={`تغيير المركبة، الحالية ${v.name}`}><Icon name="car" size={18} /><span>{v.name}</span><Icon name="chevD" size={14} /></button>
  );

  const undoBar = undo && (
    <div className={x.undo} role="status"><span>{undo.text}</span><button type="button" onClick={() => { undo.restore(); setUndo(null); }}>تراجع</button></div>
  );

  const docLink = (t: DocType) => (
    <Link to={href('doc', t)} go={() => go('doc', t)} className={x.fix}>جدد {DOCS[t].short}<Icon name="chevL" size={14} /></Link>
  );

  let body: ReactNode;
  if (page === 'home') {
    const nextLevel: Level = next.remaining <= 0 ? 'bad' : next.remaining <= 1500 ? 'warn' : 'ok';
    body = (
      <>
        <Head title="مركبتي" sub={`${v.plate}، موديل ${v.year}`}>{vehicleChip}</Head>
        <section className={x.cluster} aria-label="عداد المركبة">
          <Odometer km={v.odo} />
          <Gauge
            value={1 - next.remaining / next.every}
            level={nextLevel}
            label={`الخدمة القادمة ${next.name}، ${next.remaining > 0 ? `بعد ${fmt(next.remaining)} كيلومتر` : 'مستحقة الآن'}`}
            big={fmt(Math.max(0, next.remaining))}
            small={next.remaining > 0 ? 'كم للخدمة' : 'الخدمة مستحقة'}
          />
          <p className={x.clusterNote}>
            {next.name} عند <span className={s.num}>{fmt(next.at)}</span> كم
          </p>
          <button type="button" className={x.ghost} onClick={() => setSheet('odo')}><Icon name="edit" size={16} />تحديث العداد</button>
        </section>
        <section className={x.block}>
          <h2>صلاحية الوثائق</h2>
          <ul className={x.rings}>
            {DOC_TYPES.map((t) => {
              const d = daysLeft(v.docs[t]);
              return (
                <li key={t}>
                  <Link to={href('doc', t)} go={() => go('doc', t)} className={x.ring}>
                    <Gauge value={d / DOCS[t].termDays} level={levelOf(d)} needle={false} label={`${DOCS[t].name}: ${statusText(d)}`} big={String(Math.abs(d))} small={d < 0 ? 'يوم تأخير' : 'يوم باقٍ'} />
                    <b>{DOCS[t].short}</b>
                    <Status level={levelOf(d)}>{d < 0 ? 'منتهية' : d <= 30 ? 'قريباً' : 'سارية'}</Status>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
        <section className={x.block}>
          <h2>يحتاج انتباهك</h2>
          {open.length === 0 && DOC_TYPES.every((t) => daysLeft(v.docs[t]) > 30) && next.remaining > 1500 ? (
            <Empty icon="check" title="كل شيء على ما يرام" hint="لا وثائق قريبة الانتهاء ولا مخالفات ولا صيانة مستحقة." />
          ) : (
            <ul className={x.list}>
              {DOC_TYPES.filter((t) => daysLeft(v.docs[t]) <= 30).map((t) => (
                <li key={t} className={x.item}>
                  <span className={`${x.icon} ${x[levelOf(daysLeft(v.docs[t]))]}`}><Icon name={DOCS[t].icon} /></span>
                  <span className={s.grow}><b>{DOCS[t].name}</b><small>{statusText(daysLeft(v.docs[t]))}</small></span>
                  {docLink(t)}
                </li>
              ))}
              {open.length > 0 && (
                <li className={x.item}>
                  <span className={`${x.icon} ${x.bad}`}><Icon name="alert" /></span>
                  <span className={s.grow}><b>مخالفات غير مسددة: {open.length}</b><small>{sar(open.reduce((a, i) => a + i.amount, 0))}</small></span>
                  <Link to={href('violations')} go={() => go('violations')} className={x.fix}>سدد<Icon name="chevL" size={14} /></Link>
                </li>
              )}
              {next.remaining <= 1500 && (
                <li className={x.item}>
                  <span className={`${x.icon} ${x.warn}`}><Icon name="wrench" /></span>
                  <span className={s.grow}><b>{next.name}</b><small>{next.remaining > 0 ? `بعد ${fmt(next.remaining)} كم` : 'مستحقة الآن'}</small></span>
                  <Link to={href('service')} go={() => go('service')} className={x.fix}>السجل<Icon name="chevL" size={14} /></Link>
                </li>
              )}
            </ul>
          )}
        </section>
      </>
    );
  } else if (page === 'doc') {
    const back = (
      <Link to={href('home')} go={() => { setReceipt(''); go('home'); }} className={x.back}><Icon name="arrowR" /><span className={x.srOnly}>العودة إلى اللوحة</span></Link>
    );
    if (!docType) {
      body = (
        <>
          <Head title="وثيقة غير موجودة" back={back} />
          <Empty icon="doc" title="لا توجد وثيقة بهذا الرابط" action={ <Link to={href('home')} go={() => go('home')} className={s.btnPrimary}> العودة إلى اللوحة </Link> } />
        </>
      );
    } else {
      const d = daysLeft(v.docs[docType]);
      const mine = renewals.filter((r) => r.vid === v.id && r.type === docType);
      const done = mine.find((r) => r.id === receipt);
      body = (
        <>
          <Head title={DOCS[docType].name} sub={`${v.name}، ${v.plate}`} back={back} />
          <section className={`${x.cluster} ${x.compact}`}>
            <Gauge value={d / DOCS[docType].termDays} level={levelOf(d)} label={statusText(d)} big={String(Math.abs(d))} small={d < 0 ? 'يوم تأخير' : 'يوم باقٍ'} />
            <p className={x.clusterNote}>
              {statusText(d)}، تاريخ الانتهاء {fullDate(v.docs[docType])}
            </p>
          </section>
          {done ? (
            <section className={`${x.panel} ${x.receipt} ${s.enter}`} role="status">
              <Icon name="check" size={28} />
              <h2>تم التجديد</h2>
              <p>سارية حتى <b>{fullDate(done.until)}</b></p>
              <p className={x.hint}>
                مرجع العملية <span dir="ltr">{done.id}</span>، المبلغ {sar(done.total, 2)}. إيصال تجريبي.
              </p>
              <Link to={href('home')} go={() => { setReceipt(''); go('home'); }} className={`${s.btnPrimary} ${x.tall}`}>العودة إلى اللوحة</Link>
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
                <Link to={href('violations')} go={() => go('violations')} className={x.fix}>سدد المخالفات<Icon name="chevL" size={14} /></Link>
              }
            />
          )}
          <section className={x.block}>
            <h2>عمليات التجديد السابقة</h2>
            {mine.length === 0 ? (
              <p className={x.hint}>لم تجدد هذه الوثيقة من التطبيق بعد.</p>
            ) : (
              <ul className={x.list}>
                {mine.map((r) => (
                  <li key={r.id} className={x.item}>
                    <span className={s.grow}>
                      <b>{r.detail}</b>
                      <small>
                        {fullDate(r.date)}، حتى {fullDate(r.until)}
                      </small>
                    </span>
                    <span className={s.num}>{sar(r.total, 2)}</span>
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
        <Head title="سجل الصيانة" sub={`العداد ${fmt(v.odo)} كم`}>{vehicleChip}</Head>
        <section className={x.block}>
          <h2>المواعيد القادمة بالكيلومتر</h2>
          <ul className={x.meters}>
            {upcoming.map((u) => {
              const lvl: Level = u.remaining <= 0 ? 'bad' : u.remaining <= 1500 ? 'warn' : 'ok';
              return (
                <li key={u.id}>
                  <div className={s.spread}><b>{u.name}</b><Status level={lvl}>{u.remaining > 0 ? `بعد ${fmt(u.remaining)} كم` : `متأخرة ${fmt(-u.remaining)} كم`}</Status></div>
                  <div className={`${x.meter} ${x[lvl]}`} aria-hidden="true"><i style={{ transform: `scaleX(${Math.max(0.02, Math.min(1, 1 - u.remaining / u.every))})` }} /></div>
                  <small>عند {fmt(u.at)} كم، كل {fmt(u.every)} كم</small>
                </li>
              );
            })}
          </ul>
        </section>
        <section className={x.block}>
          <div className={s.spread}><h2>ما تم إنجازه</h2><button type="button" className={`${s.btnPrimary} ${x.tall}`} onClick={() => setSheet('service')}><Icon name="plus" size={16} />إضافة خدمة</button></div>
          {undoBar}
          {history.length === 0 ? (
            <Empty icon="wrench" title="لا يوجد سجل صيانة" hint="أضف أول خدمة ليحسب التطبيق الموعد التالي." />
          ) : (
            <ol className={x.timeline}>
              {history.map((r) => (
                <li key={r.id}>
                  <div className={s.grow}>
                    <b>{serviceOf(r.kind).name}</b>
                    <small>
                      {fullDate(r.date)}، {r.shop}
                    </small>
                    <small>
                      {fmt(r.km)} كم، {sar(r.cost)}
                    </small>
                  </div>
                  <button type="button" className={x.iconBtn} onClick={() => removeService(r)} aria-label={`حذف ${serviceOf(r.kind).name} بتاريخ ${fullDate(r.date)}`}><Icon name="trash" /></button>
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
        <Head title="الوقود" sub="الاستهلاك محسوب بين تعبئتين متتاليتين">{vehicleChip}</Head>
        <section className={`${x.cluster} ${x.split}`}>
          <Gauge value={avgRate / 20} level={avgRate > 12 ? 'warn' : 'ok'} label={`متوسط الاستهلاك ${avgRate.toFixed(1)} لتر لكل 100 كيلومتر`} big={avgRate ? avgRate.toFixed(1) : '0'} small="لتر / 100 كم" />
          <Gauge value={costPerKm} level="ok" label={`تكلفة الكيلومتر ${costPerKm.toFixed(2)} ريال`} big={costPerKm.toFixed(2)} small="ر.س لكل كم" />
        </section>
        <section className={x.block}><h2>منحنى الاستهلاك</h2><div className={x.panel}><RateChart points={points} />{points.length >= 2 && <p className={x.hint}>الخط المتقطع هو المتوسط. الأقل أفضل.</p>}</div></section>
        <section className={x.block}>
          <div className={s.spread}><h2>التعبئات</h2><button type="button" className={`${s.btnPrimary} ${x.tall}`} onClick={() => setSheet('fuel')}><Icon name="plus" size={16} />تعبئة جديدة</button></div>
          {undoBar}
          {rated.length === 0 ? (
            <Empty icon="fuel" title="لا توجد تعبئات" hint="سجل تعبئتين لمعرفة استهلاك مركبتك." />
          ) : (
            <ul className={x.list}>
              {[...rated].reverse().map((f) => (
                <li key={f.id} className={x.item}>
                  <span className={s.grow}>
                    <b>
                      {f.liters} لتر، {sar(f.cost, 2)}
                    </b>
                    <small>
                      {fullDate(f.date)}، العداد {fmt(f.km)}
                    </small>
                  </span>
                  <span className={x.rate}>{f.rate === null ? 'بداية' : <span className={s.num}>{f.rate.toFixed(1)}</span>}</span>
                  <button type="button" className={x.iconBtn} onClick={() => removeFill(f)} aria-label={`حذف تعبئة ${fullDate(f.date)}`}><Icon name="trash" /></button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </>
    );
  } else {
    const shown = filter === 'open' ? open : paid;
    body = (
      <>
        <Head title="المخالفات" sub="بيانات تجريبية غير مرتبطة بأي جهة">{vehicleChip}</Head>
        <div className={x.block}>
          <div className={s.segmented} role="group" aria-label="حالة المخالفات">
            <button type="button" aria-pressed={filter === 'open'} onClick={() => setFilter('open')}>
              غير مسددة ({open.length})
            </button>
            <button type="button" aria-pressed={filter === 'paid'} onClick={() => setFilter('paid')}>
              مسددة ({paid.length})
            </button>
          </div>
          {shown.length === 0 ? (
            <Empty icon="check" title={filter === 'open' ? 'لا مخالفات عليك' : 'لا مدفوعات بعد'} hint={filter === 'open' ? 'سجل هذه المركبة خالٍ.' : 'تظهر هنا المخالفات بعد سدادها.'} />
          ) : (
            <ul className={x.tickets}>
              {shown.map((i) => (
                <li key={i.id}>
                  <label className={x.ticket}>
                    {filter === 'open' && <input type="checkbox" checked={picked.includes(i.id)} onChange={() => setPicked((p) => (p.includes(i.id) ? p.filter((id) => id !== i.id) : [...p, i.id]))} />}
                    <span className={s.grow}>
                      <b>{i.title}</b>
                      <small>
                        {i.place}، {fullDate(i.date)}
                      </small>
                      <small dir="ltr">{i.id}</small>
                      {i.paidOn && (
                        <Status level="ok">
                          سُددت {gDate(i.paidOn)} <span dir="ltr">{i.ref}</span>
                        </Status>
                      )}
                    </span>
                    <strong className={s.num}>{sar(i.amount)}</strong>
                  </label>
                </li>
              ))}
            </ul>
          )}
          {filter === 'open' && open.length > 0 && (
            <div className={x.payBar}>
              <button type="button" className={`${s.btn} ${x.tall}`} onClick={() => setPicked(selected.length === open.length ? [] : open.map((i) => i.id))}>{selected.length === open.length ? 'إلغاء التحديد' : 'تحديد الكل'}</button>
              <button type="button" className={`${s.btnPrimary} ${x.tall} ${s.grow}`} disabled={!selected.length} onClick={() => setSheet('pay')}>
                {selected.length ? `سداد ${sar(selected.reduce((a, i) => a + i.amount, 0))}` : 'حدد مخالفة للسداد'}
              </button>
            </div>
          )}
        </div>
      </>
    );
  }

  const overlay = (
    <>
      {sheet === 'vehicles' && (
        <Sheet title="مركباتي" onClose={close}>
          <div className={s.stack}>
            {vehicles.map((c) => (
              <button type="button" key={c.id} className={x.vehicle} aria-pressed={c.id === v.id} onClick={() => pickVehicle(c.id)}>
                <Icon name="car" />
                <span className={s.grow}>
                  <b>{c.name}</b>
                  <small>
                    {c.plate}، {c.year}
                  </small>
                </span>
                {c.id === v.id && <Icon name="check" />}
              </button>
            ))}
            <button type="button" className={`${s.btnPrimary} ${x.tall}`} onClick={() => setSheet('addVehicle')}><Icon name="plus" size={16} />إضافة مركبة</button>
            <button type="button" className={`${s.btnDanger} ${x.tall}`} disabled={vehicles.length < 2} onClick={() => { close(); setRemoving(true); }}>حذف {v.name}</button>
            {vehicles.length < 2 && <p className={x.hint}>لا يمكن حذف المركبة الوحيدة.</p>}
          </div>
        </Sheet>
      )}
      {sheet === 'addVehicle' && <Sheet title="مركبة جديدة" onClose={close}><VehicleForm onSave={(c) => { setVehicles((list) => [...list, c]); pickVehicle(c.id); showToast(`أضيفت ${c.name}`); }} /></Sheet>}
      {sheet === 'odo' && <Sheet title="تحديث العداد" onClose={close}><OdoForm current={v.odo} onSave={(km) => { patchVehicle(v.id, { odo: km }); close(); showToast('حُدثت قراءة العداد'); }} /></Sheet>}
      {sheet === 'service' && (
        <Sheet title="خدمة جديدة" onClose={close}>
          <ServiceForm vehicle={v} onSave={(r) => { setServices((list) => [...list, r]); if (r.km > v.odo) patchVehicle(v.id, { odo: r.km }); close(); showToast('أضيفت الخدمة وحُسب الموعد التالي'); }} />
        </Sheet>
      )}
      {sheet === 'fuel' && (
        <Sheet title="تعبئة وقود" onClose={close}>
          <FuelForm
            vehicle={v}
            lastKm={rated.length ? rated[rated.length - 1].km : Math.max(0, v.odo - 1)}
            onSave={(f) => {
              setFills((list) => [...list, f]);
              if (f.km > v.odo) patchVehicle(v.id, { odo: f.km });
              close();
              showToast('سُجلت التعبئة');
            }}
          />
        </Sheet>
      )}
      {sheet === 'pay' && selected.length > 0 && <Sheet title="سداد المخالفات" onClose={close}><PayForm items={selected} onPaid={payViolations} /></Sheet>}
      {removing && (
        <Dialog title={`حذف ${v.name}؟`} onClose={() => setRemoving(false)}>
          <p>ستُحذف المركبة وسجلاتها من هذا العرض.</p>
          <div className={s.row}>
            <button
              type="button"
              className={`${s.btnDanger} ${x.tall}`}
              onClick={() => {
                const rest = vehicles.filter((c) => c.id !== v.id);
                setVehicles(rest);
                setServices((l) => l.filter((i) => i.vid !== v.id));
                setFills((l) => l.filter((i) => i.vid !== v.id));
                setViolations((l) => l.filter((i) => i.vid !== v.id));
                setRenewals((l) => l.filter((i) => i.vid !== v.id));
                setRemoving(false);
                pickVehicle(rest[0].id);
                showToast('حُذفت المركبة');
              }}
            >
              حذف
            </button>
            <button type="button" className={`${s.btn} ${x.tall}`} onClick={() => setRemoving(false)}>إلغاء</button>
          </div>
        </Dialog>
      )}
      <Toast toast={toast} />
    </>
  );

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}-${param}`}
      aside={
        <div className={x.aside}><Gauge value={0.72} level="warn" label="رسم عداد" big="مركبتي" small="ملف المركبة" /><p>وثائق السيارة وصيانتها ووقودها ومخالفاتها في لوحة عدادات واحدة.</p></div>
      }
      tabs={
        <TabBar<Page>
          items={[
            { id: 'home', label: 'اللوحة', icon: 'home' },
            { id: 'service', label: 'الصيانة', icon: 'wrench' },
            { id: 'fuel', label: 'الوقود', icon: 'fuel' },
            { id: 'violations', label: 'المخالفات', icon: 'alert', count: open.length },
          ]}
          current={page === 'doc' ? 'home' : page}
          href={(p) => href(p)}
          go={(p) => {
            setUndo(null);
            setReceipt('');
            go(p);
          }}
        />
      }
      overlay={overlay}
    >
      <div className={x.page}>{body}</div>
    </PhoneStage>
  );
}
