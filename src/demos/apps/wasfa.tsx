import '@fontsource/almarai/400.css';
import '@fontsource/almarai/700.css';
import '@fontsource/noto-naskh-arabic/700.css';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import x from './wasfa.module.css';
import { PhoneStage, Sheet, arCount, gDate, sar, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, daysBetween, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, type Tone } from '../ui';

const PAGES = ['home', 'shop', 'product', 'cart', 'rx', 'track'] as const;
type Page = (typeof PAGES)[number];

const FEE = 14.95;
const FREE_FROM = 150;
const MAX_QTY = 6;
/* simulated clocks, in seconds */
const REVIEW_STEP = 3;
const REVIEW_END = REVIEW_STEP * 3;
const PACK_AT = 4;
const DRIVE_AT = 10;
const DELIVER_AT = 28;

/* ───────── catalog (all names are invented) ───────── */
type Cat = 'pain' | 'vitamins' | 'chronic' | 'care' | 'aid';
type Pack = 'box' | 'bottle' | 'tube' | 'blister';

interface Product {
  id: string;
  name: string;
  strength?: string;
  /** pack contents */
  size: string;
  sku: string;
  price: number;
  cat: Cat;
  pack: Pack;
  color: string;
  note: string;
  rx?: boolean;
  /** zero-rated medicine */
  med?: boolean;
  out?: boolean;
  /** tablets per pack and labelled tablets per day */
  units?: number;
  perDay?: number;
}

const CATS: { id: Cat | 'all'; label: string }[] = [
  { id: 'all', label: 'الكل' },
  { id: 'pain', label: 'مسكنات' },
  { id: 'vitamins', label: 'فيتامينات' },
  { id: 'chronic', label: 'أدوية مزمنة' },
  { id: 'care', label: 'عناية' },
  { id: 'aid', label: 'إسعافات' },
];

const PRODUCTS: Product[] = [
  { id: 'romax', name: 'روماكس', strength: '200 ملغ', size: '24 قرصا', sku: '201463', price: 18.4, cat: 'pain', med: true, units: 24, pack: 'box', color: '#e2725b', note: 'يؤخذ بعد الأكل.' },
  { id: 'panorin', name: 'بانورين', strength: '500 ملغ', size: '20 قرصا', sku: '201877', price: 11.25, cat: 'pain', med: true, units: 20, perDay: 2, pack: 'blister', color: '#4f8fd1', note: 'أقراص مغلفة في شريطين.' },
  { id: 'sayolin', name: 'سيولين', strength: '5 ملغ', size: '30 قرصا', sku: '204392', price: 63.85, cat: 'chronic', med: true, units: 30, perDay: 1, pack: 'box', color: '#5E6B52', rx: true, note: 'يصرف بوصفة. يتعارض مع روماكس.' },
  { id: 'glucara', name: 'جلوكارا', strength: '500 ملغ', size: '60 قرصا', sku: '204817', price: 47.6, cat: 'chronic', med: true, units: 60, perDay: 2, pack: 'bottle', color: '#0f8a7e', rx: true, note: 'يؤخذ بعد الأكل.' },
  { id: 'tensal', name: 'تنسال', strength: '10 ملغ', size: '28 قرصا', sku: '205126', price: 39.15, cat: 'chronic', med: true, units: 28, perDay: 1, pack: 'blister', color: '#d1495b', rx: true, note: 'أربعة أشرطة مرقمة.' },
  { id: 'vitd', name: 'فيتامين د', strength: '1000 وحدة', size: '90 كبسولة', sku: '310254', price: 71.95, cat: 'vitamins', units: 90, perDay: 1, pack: 'bottle', color: '#e6a21a', note: 'يؤخذ بعد الأكل.' },
  { id: 'iron', name: 'حديد لطيف', strength: '14 ملغ', size: '30 كبسولة', sku: '310688', price: 33.3, cat: 'vitamins', units: 30, perDay: 1, pack: 'box', color: '#a0522d', note: 'يحفظ دون 30°.' },
  { id: 'omega', name: 'أوميغا بحرية', strength: '1000 ملغ', size: '60 كبسولة', sku: '311042', price: 58.45, cat: 'vitamins', units: 60, perDay: 1, pack: 'bottle', color: '#2f7fb8', note: 'كبسولات هلامية.' },
  { id: 'magnes', name: 'مغنيسيوم', strength: '250 ملغ', size: '60 قرصا', sku: '311597', price: 44.75, cat: 'vitamins', out: true, units: 60, perDay: 1, pack: 'bottle', color: '#6b7f96', note: 'يحفظ دون 30°.' },
  { id: 'calm', name: 'مرطب هادئ', size: 'أنبوب 100 مل', sku: '420315', price: 29.9, cat: 'care', pack: 'tube', color: '#6bb6a8', note: 'لليدين والوجه، بلا عطر.' },
  { id: 'sun', name: 'واقي شمس خفيف', size: 'أنبوب 50 مل', sku: '420761', price: 66.7, cat: 'care', pack: 'tube', color: '#f08a3c', note: 'SPF 50، بلا عطر.' },
  { id: 'saline', name: 'محلول ملحي للأنف', strength: '0.9%', size: 'بخاخ 45 مل', sku: '421209', price: 14.35, cat: 'care', pack: 'bottle', color: '#7cc4e8', note: 'يحفظ دون 30°.' },
  { id: 'salinekid', name: 'محلول ملحي معقم للأنف للأطفال والرضع 0.9%', size: '20 أمبولة 5 مل', sku: '421534', price: 22.6, cat: 'care', pack: 'box', color: '#8fd0c4', note: 'أمبولات للاستعمال مرة واحدة.' },
  { id: 'plaster', name: 'لصقات جروح', size: '40 لصقة', sku: '530148', price: 9.2, cat: 'aid', pack: 'box', color: '#c99a6b', note: 'أربعة مقاسات.' },
  { id: 'thermo', name: 'ميزان حرارة رقمي', size: 'قطعة', sku: '530822', price: 36.8, cat: 'aid', pack: 'tube', color: '#5a6b7b', note: 'قراءة خلال ثوان مع تنبيه صوتي.' },
];

const byId = new Map(PRODUCTS.map((p) => [p.id, p]));
const spec = (p: Product) => [p.strength, p.size, `رمز ${p.sku}`].filter(Boolean).join(' · ');

/** the one demo clash */
const CLASH = ['romax', 'sayolin'] as const;

const SAMPLES = [
  { id: 'a', label: 'وصفة متابعة شهرية', doctor: 'د. ريم العتيبي', no: 'RX-25-07731', facility: 'مجمع عيادات الياسمين', ago: 19, refills: 2, of: 3, items: [{ id: 'glucara', qty: 1 }, { id: 'tensal', qty: 1 }] },
  { id: 'b', label: 'وصفة عيادة القلب', doctor: 'د. فيصل الحربي', no: 'RX-25-06418', facility: 'مستوصف حي الروضة', ago: 41, refills: 1, of: 3, items: [{ id: 'sayolin', qty: 1 }, { id: 'tensal', qty: 1 }] },
];
type Sample = (typeof SAMPLES)[number];

const DISTRICTS = [
  'حي الياسمين، شارع أنس بن مالك، مبنى 3742',
  'حي النرجس، شارع عثمان بن عفان، مبنى 2186',
  'حي الروضة، جدة، شارع الأمير سلطان، مبنى 7459',
  'حي الشاطئ، الدمام، شارع الخليج، مبنى 5031',
];
const PAYS = ['بطاقة عند الاستلام', 'نقدا عند الاستلام'];

/* ───────── state shapes ───────── */
interface Item {
  id: string;
  qty: number;
  /** quantity actually dispensed when less than ordered */
  sent?: number;
}
interface Recipient {
  name: string;
  phone: string;
  address: string;
  pay: string;
}
interface Order extends Recipient {
  no: string;
  date: string;
  items: Item[];
  fee: number;
  review: boolean;
  /** prescription that used one refill on this order */
  sample?: string;
  tick: number;
  status: 'live' | 'delivered' | 'cancelled' | 'partial';
}
interface Rx {
  sample: string;
  tick: number;
}
interface Reminder {
  id: string;
  product?: string;
  name: string;
  strength: string;
  /** tablets on hand on the `filled` date */
  tablets: number;
  /** tablets per day, 0 when no dose is recorded */
  daily: number;
  filled: string;
}

const med = (id: string, tablets: number, daily: number, ago: number): Reminder => {
  const p = byId.get(id)!;
  return { id: `m-${id}`, product: id, name: p.name, strength: p.strength ?? '', tablets, daily, filled: addDays(todayIso(), -ago) };
};
const seedReminders = (): Reminder[] => [med('glucara', 60, 2, 26), med('tensal', 28, 1, 5), med('sayolin', 30, 1, 33), med('vitd', 90, 1, 40), med('panorin', 12, 0, 3)];

const seedOrders = (): Order[] => {
  const to: Recipient = { name: 'نورة القحطاني', phone: '0551842973', address: DISTRICTS[0], pay: PAYS[0] };
  const order = (no: string, ago: number, status: Order['status'], items: Item[], fee = FEE): Order => ({ ...to, no, date: addDays(todayIso(), -ago), items, fee, review: false, tick: DELIVER_AT, status });
  return [
    order('WS-48217', 3, 'partial', [{ id: 'omega', qty: 2, sent: 1 }, { id: 'calm', qty: 1 }]),
    order('WS-47903', 16, 'delivered', [{ id: 'glucara', qty: 1 }, { id: 'saline', qty: 2 }]),
    { ...order('WS-47461', 33, 'cancelled', [{ id: 'sun', qty: 1 }]), phone: '' },
    order('WS-46888', 48, 'delivered', [{ id: 'vitd', qty: 1 }, { id: 'plaster', qty: 1 }]),
    order('WS-46052', 79, 'delivered', [{ id: 'tensal', qty: 1 }, { id: 'panorin', qty: 1 }]),
  ];
};

const elapsed = (r: Reminder) => Math.max(0, daysBetween(r.filled, todayIso()));
const onHand = (r: Reminder) => Math.max(0, r.tablets - elapsed(r) * r.daily);
const daysLeft = (r: Reminder) => (r.daily ? Math.max(0, Math.floor(r.tablets / r.daily) - elapsed(r)) : null);
const runOut = (r: Reminder) => (r.daily ? addDays(r.filled, Math.floor(r.tablets / r.daily)) : null);
const countLabel = (n: number) => arCount(n, 'يوم واحد', 'يومان', 'أيام', 'يوما');
const tabletText = (n: number) => (n === 0 ? '0 قرص' : arCount(n, 'قرص واحد', 'قرصان', 'أقراص', 'قرصا'));
const doseText = (n: number) => `${n === 0.5 ? 'نصف قرص' : tabletText(n)} يوميا`;
const leftText = (r: Reminder) => {
  const left = daysLeft(r);
  if (left === null) return 'بلا جرعة مسجلة';
  if (left > 0) return `بقي ${countLabel(left)}`;
  const over = elapsed(r) - Math.floor(r.tablets / r.daily);
  return over > 0 ? `نفد منذ ${countLabel(over)}` : 'ينفد اليوم';
};

/* all-day calendar event five days before the run-out date */
function downloadIcs(r: Reminder) {
  const end = runOut(r);
  if (!end) return;
  const early = addDays(end, -5);
  const day = (early < todayIso() ? todayIso() : early).replace(/-/g, '');
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Wasfa//Refill//AR', 'BEGIN:VEVENT', `UID:${r.id}-${day}@wasfa`, `DTSTAMP:${day}T000000Z`, `DTSTART;VALUE=DATE:${day}`, `SUMMARY:إعادة صرف ${r.name} ${r.strength}`, `DESCRIPTION:ينفد في ${end}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `wasfa-${r.id}.ics`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* qualifying medicines are zero-rated; prices of other items and delivery include 15% */
function totalsOf(items: Item[], fee: number) {
  let subtotal = 0;
  let taxable = fee;
  for (const i of items) {
    const p = byId.get(i.id);
    const line = (p?.price ?? 0) * (i.sent ?? i.qty);
    subtotal += line;
    if (!p?.med) taxable += line;
  }
  return { subtotal, total: subtotal + fee, vat: (taxable * 15) / 115 };
}

const norm = (v: string) => v.replace(/[\u064B-\u065F\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').toLowerCase();

const stageOf = (o: Order) => (o.tick >= DELIVER_AT ? 3 : o.tick >= DRIVE_AT ? 2 : o.tick >= PACK_AT ? 1 : 0);
const ORDER_STAGES = ['مستلم', 'قيد التجهيز', 'في الطريق', 'وصل'];
const statusOf = (o: Order) => (o.status === 'cancelled' ? 'ملغى' : o.status === 'partial' ? 'صُرف جزئيا' : o.status === 'delivered' ? 'مسلّم' : ORDER_STAGES[stageOf(o)]);
const toneOf = (o: Order): Tone => (o.status === 'cancelled' ? 'bad' : o.status === 'partial' ? 'warn' : o.status === 'delivered' ? 'ok' : 'info');
const RX_STAGES = ['الإرسال', 'قراءة الصيدلي', 'فحص التوفر', 'الاعتماد'];
const namesOf = (items: Item[]) => items.map((i) => byId.get(i.id)?.name).join('، ');
/* ───────── drawings ───────── */
function PackArt({ p, size = 64 }: { p: Product; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      {p.pack === 'box' && (
        <>
          <rect x="10" y="14" width="44" height="40" rx="3" fill="#fff" stroke="#E4DDD8" />
          <rect x="10" y="24" width="44" height="16" fill={p.color} />
          <rect x="16" y="45" width="22" height="3" rx="1.5" fill="#E4DDD8" />
        </>
      )}
      {p.pack === 'bottle' && (
        <>
          <rect x="22" y="6" width="20" height="10" rx="3" fill="#6B5F59" />
          <rect x="16" y="15" width="32" height="44" rx="9" fill="#fff" stroke="#E4DDD8" />
          <rect x="16" y="28" width="32" height="18" fill={p.color} />
        </>
      )}
      {p.pack === 'tube' && (
        <>
          <path d="M18 8h28l-5 40H23z" fill={p.color} />
          <rect x="24" y="48" width="16" height="10" rx="2" fill="#6B5F59" />
          <rect x="24" y="18" width="16" height="14" rx="3" fill="#fff" opacity=".85" />
        </>
      )}
      {p.pack === 'blister' && (
        <>
          <rect x="9" y="12" width="46" height="40" rx="6" fill="#E4DDD8" />
          {[0, 1, 2].map((c) =>
            [0, 1].map((r) => <rect key={`${c}-${r}`} x={14 + c * 13} y={17 + r * 17} width="10" height="13" rx="5" fill={p.color} />),
          )}
        </>
      )}
    </svg>
  );
}

/** the signature: a blister calendar, one cell per day (per week for supplies over 42 days) */
function Blister({ r }: { r: Reminder }) {
  const left = daysLeft(r);
  if (left === null) return null;
  const total = Math.floor(r.tablets / r.daily);
  const weekly = total > 42;
  const cells = weekly ? Math.ceil(total / 7) : total;
  if (cells < 1 || cells > 56) return null;
  const remain = Math.min(cells, weekly ? Math.ceil(left / 7) : left);
  return (
    <div className={x.blister}>
      <span className={`${x.cells} ${left <= 7 ? x.low : ''}`} role="img" aria-label={`${leftText(r)} من ${countLabel(total)}`}>
        {Array.from({ length: cells }, (_, i) => (
          <i key={i} className={i < cells - remain ? x.taken : x.full} />
        ))}
      </span>
      <small>{weekly ? 'كل خانة أسبوع' : 'كل خانة يوم'}</small>
    </div>
  );
}

function Stages({ names, at, done }: { names: string[]; at: number; done: boolean }) {
  return (
    <ol className={x.stages}>
      {names.map((n, i) => {
        const state = i < at || done ? 'done' : i === at ? 'now' : 'todo';
        return (
          <li key={n} className={x[state]} aria-current={state === 'now' ? 'step' : undefined}>
            <i>{state === 'done' && <Icon name="check" size={14} />}</i>
            <span>{n}</span>
          </li>
        );
      })}
    </ol>
  );
}

const ROUTE: [number, number][] = [[24, 122], [24, 76], [108, 76], [108, 36], [210, 36], [210, 96], [292, 96]];
function pointAt(t: number): [number, number] {
  const lens = ROUTE.slice(1).map((p, i) => Math.hypot(p[0] - ROUTE[i][0], p[1] - ROUTE[i][1]));
  let d = Math.max(0, Math.min(1, t)) * lens.reduce((a, b) => a + b, 0);
  for (let i = 0; i < lens.length; i++) {
    if (d <= lens[i]) {
      const k = d / lens[i];
      return [ROUTE[i][0] + (ROUTE[i + 1][0] - ROUTE[i][0]) * k, ROUTE[i][1] + (ROUTE[i + 1][1] - ROUTE[i][1]) * k];
    }
    d -= lens[i];
  }
  return ROUTE[ROUTE.length - 1];
}

function RouteMap({ tick }: { tick: number }) {
  const [cx, cy] = pointAt((tick - DRIVE_AT) / (DELIVER_AT - DRIVE_AT));
  const pts = ROUTE.map((p) => p.join(',')).join(' ');
  return (
    <svg className={x.map} viewBox="0 0 320 140" role="img" aria-label="خريطة تخطيطية لمسار المندوب من الصيدلية إلى العنوان">
      {[20, 58, 114].map((y) => <rect key={y} className={x.street} x="0" y={y} width="320" height="3" />)}
      {[64, 160, 252].map((v) => <rect key={v} className={x.street} x={v} y="0" width="3" height="140" />)}
      <polyline className={x.route} points={pts} />
      <rect className={x.shopMark} x="14" y="112" width="20" height="20" rx="3" />
      <path className={x.cross} d="M24 117v10M19 122h10" />
      <path className={x.pin} d="M292 78a10 10 0 0 1 10 10c0 7-10 14-10 14s-10-7-10-14a10 10 0 0 1 10-10z" />
      <circle className={x.courier} cx={cx} cy={cy} r="7" />
    </svg>
  );
}

/* ───────── shared pieces ───────── */
function Head({ title, sub, back }: { title: string; sub?: string; back?: { to: string; go: () => void } }) {
  return (
    <header className={x.head}>
      {back && (
        <Link to={back.to} go={back.go} className={x.back}>
          <Icon name="arrowR" />
          <span>رجوع</span>
        </Link>
      )}
      <h1>{title}</h1>
      {sub && <p>{sub}</p>}
    </header>
  );
}

function Blank({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className={x.blank}>
      <strong>{title}</strong>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}

function Status({ t, children }: { t: Tone; children: ReactNode }) {
  return <span className={`${x.status} ${x[t]}`}>{children}</span>;
}

function Stepper({ name, qty, max, set }: { name: string; qty: number; max: number; set: (q: number) => void }) {
  return (
    <span className={x.stepper}>
      <button type="button" onClick={() => set(qty + 1)} disabled={qty >= max} aria-label={`زيادة ${name}`}>
        <Icon name="plus" size={18} />
      </button>
      <b className={x.num}>{qty}</b>
      <button type="button" onClick={() => set(qty - 1)} aria-label={qty === 1 ? `حذف ${name}` : `إنقاص ${name}`}>
        <Icon name={qty === 1 ? 'trash' : 'minus'} size={18} />
      </button>
    </span>
  );
}

function ReminderForm({ initial, onSave }: { initial: Reminder | null; onSave: (r: Reminder) => void }) {
  const [product, setProduct] = useState(initial?.product ?? 'own');
  const [name, setName] = useState(initial?.name ?? '');
  const [strength, setStrength] = useState(initial?.strength ?? '');
  const [tablets, setTablets] = useState(initial ? String(onHand(initial)) : '');
  const [daily, setDaily] = useState(initial?.daily ? String(initial.daily) : '');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const own = product === 'own';
  const t = Number(tablets);
  const d = Number(daily);
  const eName = own && name.trim().length < 2 ? 'اكتب اسم الدواء كما على العبوة.' : '';
  const eTablets = tablets === '' || !(t >= 0 && t <= 1000) || !Number.isInteger(t * 2) ? 'اكتب عددا من 0 إلى 1000.' : '';
  const eDaily = daily !== '' && (!(d > 0 && d <= 20) || !Number.isInteger(d * 2)) ? 'اكتب 0.5 أو مضاعفاتها، أو اترك الخانة فارغة.' : '';
  const preview: Reminder = { id: initial?.id ?? '', name, strength, tablets: t, daily: d, filled: todayIso() };
  const end = !eTablets && !eDaily && daily ? runOut(preview) : null;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (eName || eTablets || eDaily) return;
    const p = byId.get(product);
    run(() => onSave({ ...preview, id: initial?.id ?? uid(), product: p?.id, name: p?.name ?? name.trim(), strength: p ? (p.strength ?? '') : strength.trim(), daily: daily ? d : 0 }), 500);
  };
  const field = (label: string, value: string, set: (v: string) => void, error: string, mode: 'text' | 'decimal' = 'text') => (
    <label className={x.field}>
      <span>{label}</span>
      <input className={x.input} inputMode={mode} value={value} onChange={(e) => set(e.target.value)} aria-invalid={tried && !!error} />
      {tried && error && <em className={x.err}>{error}</em>}
    </label>
  );
  return (
    <form className={x.stack} onSubmit={submit} noValidate>
      <label className={x.field}>
        <span>الدواء</span>
        <select className={x.input} value={product} onChange={(e) => setProduct(e.target.value)}>
          <option value="own">دوائي</option>
          {PRODUCTS.filter((p) => p.perDay).map((p) => (
            <option key={p.id} value={p.id}>{p.name}، {p.strength}</option>
          ))}
        </select>
      </label>
      {own && field('اسم الدواء', name, setName, eName)}
      {own && field('التركيز', strength, setStrength, '')}
      {field('الأقراص المتوفرة', tablets, setTablets, eTablets, 'decimal')}
      {field('أقراص في اليوم', daily, setDaily, eDaily, 'decimal')}
      {end && <p role="status">يكفي {countLabel(Math.floor(t / d))}، وينفد {gDate(end)}.</p>}
      <button type="submit" className={`${x.btn} ${x.primary}`} disabled={pending}>
        {pending ? 'جار الحفظ' : 'احفظ'}
      </button>
    </form>
  );
}
/* ───────── app ───────── */
export default function Wasfa() {
  const { page, param, go, href } = useRoute<Page>('wasfa', PAGES, PAGES[0]);
  const [cart, setCart] = usePersisted<Item[]>('wasfa:cart', []);
  const [orders, setOrders] = usePersisted<Order[]>('wasfa:orders-v3', seedOrders);
  const [reminders, setReminders] = usePersisted<Reminder[]>('wasfa:meds-v2', seedReminders);
  const [rx, setRx] = usePersisted<Rx | null>('wasfa:rx-v2', null);
  const [used, setUsed] = usePersisted<Record<string, number>>('wasfa:rx-used', {});
  const [saved, setSaved] = usePersisted<Recipient>('wasfa:recipient', { name: '', phone: '', address: '', pay: PAYS[0] });
  const [consult, setConsult] = usePersisted<boolean>('wasfa:consult', false);
  const [toast, show] = useToast();
  const [sheet, setSheet] = useState<{ edit: Reminder | null } | null>(null);
  const [drop, setDrop] = useState<Reminder | null>(null);

  const titles: Record<Page, string> = { home: 'أدويتك', shop: 'المتجر', product: 'تفاصيل الصنف', cart: 'السلة', rx: 'صرف بوصفة', track: 'الطلبات' };
  useTitle(`${titles[page]} | وصفة`);

  const running = orders.some((o) => o.status === 'live') || (!!rx && rx.tick < REVIEW_END);
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => {
      setOrders((list) => list.map((o) => (o.status === 'live' && o.tick < DELIVER_AT ? { ...o, tick: o.tick + 1 } : o)));
      setRx((r) => (r && r.tick < REVIEW_END ? { ...r, tick: r.tick + 1 } : r));
    }, 1000);
    return () => clearInterval(t);
  }, [running, setOrders, setRx]);

  /* delivery adds the delivered tablets to what is still on hand */
  useEffect(() => {
    const fresh = orders.filter((o) => o.status === 'live' && o.tick >= DELIVER_AT);
    if (!fresh.length) return;
    const got = fresh.flatMap((o) => o.items);
    setReminders((list) =>
      list.map((r) => {
        const added = got.filter((i) => i.id === r.product).reduce((a, i) => a + i.qty * (byId.get(i.id)?.units ?? 0), 0);
        return added ? { ...r, tablets: onHand(r) + added, filled: todayIso() } : r;
      }),
    );
    setOrders((list) => list.map((o) => (o.status === 'live' && o.tick >= DELIVER_AT ? { ...o, status: 'delivered' } : o)));
  }, [orders, setOrders, setReminders]);

  /* prescribed items: only the approved quantity, and only while refills remain */
  const approved = rx && rx.tick >= REVIEW_END ? SAMPLES.find((m) => m.id === rx.sample) : undefined;
  const maxOf = (p: Product) => {
    if (p.out) return 0;
    if (!p.rx) return MAX_QTY;
    if (!approved || (used[approved.id] ?? 0) >= approved.refills) return 0;
    return approved.items.find((i) => i.id === p.id)?.qty ?? 0;
  };

  // removes the seeded medicines and orders; anything the visitor added stays
  useStartBlank(() => {
    const seededMeds = new Set(seedReminders().map((r) => r.id));
    const seededOrders = new Set(seedOrders().map((o) => o.no));
    setReminders((l) => l.filter((r) => !seededMeds.has(r.id)));
    setOrders((l) => l.filter((o) => !seededOrders.has(o.no)));
  });

  const has = (id: string) => cart.some((i) => i.id === id);
  const clash = CLASH.every(has);
  const count = cart.reduce((a, i) => a + i.qty, 0);
  const { subtotal } = totalsOf(cart, 0);
  const fee = subtotal === 0 || subtotal >= FREE_FROM ? 0 : FEE;

  const setQty = (id: string, qty: number) => {
    const removed = qty <= 0;
    setCart((c) => (removed ? c.filter((i) => i.id !== id) : c.some((i) => i.id === id) ? c.map((i) => (i.id === id ? { ...i, qty } : i)) : [...c, { id, qty }]));
    if (removed && (CLASH as readonly string[]).includes(id)) setConsult(false);
  };
  const add = (p: Product) => {
    const q = cart.find((i) => i.id === p.id)?.qty ?? 0;
    if (q >= maxOf(p)) {
      show(p.out ? 'غير متوفر، اسأل الصيدلي عن بديل' : p.rx && !maxOf(p) ? 'أرسل وصفة لصرف هذا الدواء' : 'بلغت الحد الأعلى للكمية', 'err');
      return false;
    }
    setQty(p.id, q + 1);
    const other = CLASH.find((c) => c !== p.id);
    if ((CLASH as readonly string[]).includes(p.id) && other && has(other)) show('في سلتك دواءان متعارضان', 'err');
    else show(`أضيف ${p.name} إلى السلة`);
    return true;
  };

  const saveReminder = (r: Reminder) => {
    setReminders((list) => (list.some((i) => i.id === r.id) ? list.map((i) => (i.id === r.id ? r : i)) : [...list, r]));
    setSheet(null);
    show('حُفظ');
  };

  const copyList = async () => {
    const lines = reminders.map((r) => {
      const end = runOut(r);
      return `- ${[r.name, r.strength, r.daily ? doseText(r.daily) : 'الجرعة غير مسجلة', end ? `ينفد ${gDate(end)}` : ''].filter(Boolean).join('، ')}`;
    });
    try {
      await navigator.clipboard.writeText(['قائمة أدويتي:', ...lines].join('\n'));
      show('نُسخت القائمة');
    } catch {
      show('تعذر النسخ. اسمح للمتصفح بالوصول إلى الحافظة.', 'err');
    }
  };

  const reorder = (o: Order) => {
    const next = [...cart];
    let skipped = 0;
    o.items.forEach((i) => {
      const p = byId.get(i.id);
      const qty = p ? Math.min(i.qty, maxOf(p)) : 0;
      if (qty < i.qty) skipped++;
      if (qty && !next.some((n) => n.id === i.id)) next.push({ id: i.id, qty });
    });
    setCart(next);
    go('cart');
    show(skipped ? 'بعض الأصناف تحتاج وصفة أو غير متوفرة' : 'أضيفت الأصناف إلى السلة', skipped ? 'err' : 'ok');
  };

  const cancel = (no: string) => {
    const o = orders.find((i) => i.no === no);
    const sample = o?.sample;
    if (sample) setUsed((u) => ({ ...u, [sample]: Math.max(0, (u[sample] ?? 0) - 1) }));
    setOrders((l) => l.map((i) => (i.no === no ? { ...i, status: 'cancelled' } : i)));
    show(`أُلغي الطلب ${no}`);
  };

  const backTo = (p: Page) => ({ to: href(p), go: () => go(p) });

  const overlay = (
    <>
      {sheet && (
        <Sheet title={sheet.edit ? 'تعديل الدواء' : 'دواء جديد'} onClose={() => setSheet(null)}>
          <ReminderForm initial={sheet.edit} onSave={saveReminder} />
        </Sheet>
      )}
      {drop && (
        <Dialog title="حذف الدواء" onClose={() => setDrop(null)}>
          <p>يحذف {drop.name} من قائمة أدويتك.</p>
          <div className={x.actions}>
            <button type="button" className={`${x.btn} ${x.danger}`} onClick={() => { setReminders((l) => l.filter((r) => r.id !== drop.id)); setDrop(null); show('حُذف الدواء'); }}>احذف</button>
            <button type="button" className={x.btn} onClick={() => setDrop(null)}>أبقه</button>
          </div>
        </Dialog>
      )}
      <div className={toast?.tone === 'err' ? x.toastBad : x.toastSlot}>
        <Toast toast={toast} />
      </div>
    </>
  );

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      overlay={overlay}
      aside={
        <div className={x.aside}>
          <strong>وصفة</strong>
          <p>صرف الأدوية وتوصيلها</p>
          <small>المعلومات هنا لا تغني عن استشارة الطبيب أو الصيدلي</small>
        </div>
      }
      tabs={
        <nav className={x.tabs} aria-label="أقسام التطبيق">
          {(
            [
              ['home', 'أدويتي', 'home'],
              ['shop', 'المتجر', 'search'],
              ['rx', 'الوصفة', 'doc'],
              ['cart', 'السلة', 'cart'],
              ['track', 'الطلبات', 'truck'],
            ] as const
          ).map(([id, label, icon]) => (
            <Link key={id} to={href(id)} go={() => go(id)} current={(page === 'product' ? 'shop' : page) === id}>
              <Icon name={icon} size={20} />
              <span>{label}</span>
              {id === 'cart' && count > 0 && <b className={x.num}>{count}</b>}
            </Link>
          ))}
        </nav>
      }
    >
      <div className={x.page}>
        {page === 'home' && (
          <Home
            reminders={reminders}
            orders={orders}
            rx={rx}
            href={href}
            go={go}
            onReorder={(p) => { if (p.rx && !maxOf(p)) { show('أرسل وصفة لإعادة صرف هذا الدواء', 'err'); go('rx'); } else if (has(p.id) || add(p)) go('cart'); }}
            onEdit={(r) => setSheet({ edit: r })}
            onNew={() => setSheet({ edit: null })}
            onDrop={setDrop}
            onCopy={copyList}
            onCalendar={(r) => { downloadIcs(r); show('نُزل ملف التقويم'); }}
          />
        )}
        {page === 'shop' && <Shop cart={cart} maxOf={maxOf} add={add} setQty={setQty} href={href} go={go} />}
        {page === 'product' &&
          (byId.has(param) ? (
            <ProductPage
              p={byId.get(param)!}
              qty={cart.find((i) => i.id === param)?.qty ?? 0}
              max={maxOf(byId.get(param)!)}
              reminded={reminders.some((r) => r.product === param)}
              add={add}
              setQty={setQty}
              remind={(p) => saveReminder({ id: uid(), product: p.id, name: p.name, strength: p.strength ?? '', tablets: p.units ?? 30, daily: p.perDay ?? 0, filled: todayIso() })}
              back={backTo('shop')}
              href={href}
              go={go}
            />
          ) : (
            <>
              <Head title="الصنف غير موجود" back={backTo('shop')} />
              <Blank title="لا يوجد صنف بهذا الرمز" hint="ابحث عنه باسمه في المتجر." action={<Link to={href('shop')} go={() => go('shop')} className={`${x.btn} ${x.primary}`}>افتح المتجر</Link>} />
            </>
          ))}
        {page === 'cart' && (
          <Cart
            cart={cart}
            fee={fee}
            clash={clash}
            consult={consult}
            maxOf={maxOf}
            saved={saved}
            onConsult={() => { setConsult(true); show('يراجع الصيدلي الطلب قبل التجهيز'); }}
            setQty={setQty}
            href={href}
            go={go}
            onOrder={(to) => {
              let no = '';
              do no = `WS-${48300 + Math.floor(Math.random() * 1600)}`;
              while (orders.some((o) => o.no === no));
              const sample = approved && cart.some((i) => byId.get(i.id)?.rx) ? approved.id : undefined;
              if (sample) setUsed((u) => ({ ...u, [sample]: (u[sample] ?? 0) + 1 }));
              setSaved(to);
              setOrders((l) => [{ ...to, no, date: todayIso(), items: cart, fee, review: consult, sample, tick: 0, status: 'live' }, ...l]);
              setCart([]);
              setConsult(false);
              go('track', no);
              show(`استُلم الطلب ${no}`);
            }}
          />
        )}
        {page === 'rx' && (
          <RxPage
            rx={rx}
            used={used}
            onSend={(sample) => { setRx({ sample, tick: 0 }); show('استُلمت الوصفة'); }}
            onReset={() => setRx(null)}
            onAdd={(m) => {
              const ids = m.items.map((i) => i.id);
              setCart([...cart.filter((i) => !ids.includes(i.id)), ...m.items]);
              go('cart');
              show('أضيفت أدوية الوصفة إلى السلة');
            }}
          />
        )}
        {page === 'track' && <Track param={param} orders={orders} href={href} go={go} onCancel={cancel} onAgain={reorder} />}
        <p className={x.footer}>المعلومات هنا لا تغني عن استشارة الطبيب أو الصيدلي</p>
      </div>
    </PhoneStage>
  );
}
interface Nav {
  href: (p: Page, param?: string) => string;
  go: (p: Page, param?: string) => void;
}

/* ───────── home ───────── */
function Home({ reminders, orders, rx, href, go, onReorder, onEdit, onNew, onDrop, onCopy, onCalendar }: Nav & {
  reminders: Reminder[];
  orders: Order[];
  rx: Rx | null;
  onReorder: (p: Product) => void;
  onEdit: (r: Reminder) => void;
  onNew: () => void;
  onDrop: (r: Reminder) => void;
  onCopy: () => void;
  onCalendar: (r: Reminder) => void;
}) {
  const sorted = [...reminders].sort((a, b) => (daysLeft(a) ?? Infinity) - (daysLeft(b) ?? Infinity));
  const soon = reminders.filter((r) => (daysLeft(r) ?? Infinity) <= 7).length;
  const active = orders.find((o) => o.status === 'live');
  return (
    <>
      <header className={x.masthead}>
        <h1>وصفة</h1>
        <p>{gDate(todayIso(), { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        <p>{soon === 0 ? 'لا شيء ينتهي هذا الأسبوع' : soon === 1 ? 'دواء واحد ينتهي هذا الأسبوع' : soon === 2 ? 'دواءان ينتهيان هذا الأسبوع' : `أدوية تنتهي هذا الأسبوع: ${soon}`}</p>
        <div className={x.links}>
          <Link to={href('rx')} go={() => go('rx')}>ارفع وصفة</Link>
          <Link to={href('shop')} go={() => go('shop')}>المتجر</Link>
        </div>
      </header>

      {active && (
        <Link to={href('track', active.no)} go={() => go('track', active.no)} className={x.banner}>
          <span className={x.grow}>
            <b>طلب {statusOf(active)}</b>
            <small>المرحلة {stageOf(active) + 1} من 4، رقم <bdi>{active.no}</bdi></small>
          </span>
          <Icon name="chevL" />
        </Link>
      )}
      {rx && rx.tick < REVIEW_END && (
        <Link to={href('rx')} go={() => go('rx')} className={x.banner}>
          <span className={x.grow}><b>الصيدلي يراجع وصفتك</b></span>
          <Icon name="chevL" />
        </Link>
      )}

      <section aria-labelledby="ws-refill">
        <div className={x.sectionHead}>
          <h2 id="ws-refill">مواعيد إعادة الصرف</h2>
          <button type="button" className={x.btn} onClick={onNew}>
            <Icon name="plus" size={16} />
            أضف دواء
          </button>
        </div>
        {sorted.length === 0 ? (
          <Blank title="أضف أول دواء" hint="اكتب عدد الأقراص والجرعة لمعرفة تاريخ نفادها." action={<button type="button" className={`${x.btn} ${x.primary}`} onClick={onNew}>أضف دواء</button>} />
        ) : (
          <ul className={x.list}>
            {sorted.map((r) => {
              const p = r.product ? byId.get(r.product) : undefined;
              const left = daysLeft(r);
              const low = left !== null && left <= 7;
              const end = runOut(r);
              return (
                <li key={r.id} className={x.refill}>
                  <div className={x.refillTop}>
                    <div className={x.grow}>
                      {p ? <Link to={href('product', p.id)} go={() => go('product', p.id)} className={x.refillName}>{r.name}</Link> : <b className={x.refillName}>{r.name}</b>}
                      <small className={x.expiry}>{end ? `ينفد ${gDate(end)}` : 'سجل الجرعة لمعرفة تاريخ النفاد'}</small>
                    </div>
                    <span className={`${x.days} ${low ? x.daysLow : ''}`}>
                      {left !== null && left > 0 ? (
                        <>
                          <b className={x.num}>{left}</b>
                          <small>{left === 1 ? 'يوم باق' : left === 2 ? 'يومان باقيان' : left <= 10 ? 'أيام باقية' : 'يوما باقيا'}</small>
                        </>
                      ) : (
                        <small>{leftText(r)}</small>
                      )}
                    </span>
                  </div>
                  <Blister r={r} />
                  <dl className={x.label}>
                    <div><dt>التركيز</dt><dd>{r.strength || 'لم يسجل'}</dd></div>
                    <div><dt>الجرعة</dt><dd>{r.daily ? doseText(r.daily) : 'لم تسجل'}</dd></div>
                    <div><dt>الكمية</dt><dd>{tabletText(onHand(r))}</dd></div>
                    <div><dt>المرجع</dt><dd>{p ? `رمز ${p.sku}` : 'أدخلته بنفسك'}</dd></div>
                  </dl>
                  <div className={x.actions}>
                    {p && <button type="button" className={`${x.btn} ${low ? x.primary : ''}`} onClick={() => onReorder(p)}>اطلب</button>}
                    {end && <button type="button" className={x.btn} onClick={() => onCalendar(r)}><Icon name="calendar" size={16} />أضف للتقويم</button>}
                    <button type="button" className={x.iconBtn} onClick={() => onEdit(r)} aria-label={`تعديل ${r.name}`}><Icon name="edit" size={18} /></button>
                    <button type="button" className={x.iconBtn} onClick={() => onDrop(r)} aria-label={`حذف ${r.name}`}><Icon name="trash" size={18} /></button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {sorted.length > 0 && (
          <button type="button" className={`${x.btn} ${x.copy}`} onClick={onCopy}>
            <Icon name="copy" size={18} />
            انسخ قائمة أدويتي
          </button>
        )}
      </section>
    </>
  );
}
/* ───────── shop ───────── */
function Shop({ cart, maxOf, add, setQty, href, go }: Nav & {
  cart: Item[];
  maxOf: (p: Product) => number;
  add: (p: Product) => boolean;
  setQty: (id: string, q: number) => void;
}) {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<Cat | 'all'>('all');
  const term = norm(q.trim());
  const list = PRODUCTS.filter((p) => (cat === 'all' || p.cat === cat) && (!term || norm(`${p.name} ${p.note} ${p.sku}`).includes(term)));
  return (
    <>
      <Head title="المتجر" />
      <label className={x.search}>
        <Icon name="search" />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="اسم الدواء أو المنتج" aria-label="ابحث في المتجر" />
      </label>
      <div className={x.chips} role="group" aria-label="التصنيف">
        {CATS.map((c) => (
          <button key={c.id} type="button" aria-pressed={cat === c.id} onClick={() => setCat(c.id)}>{c.label}</button>
        ))}
      </div>
      {list.length === 0 ? (
        <Blank title="لا نتائج" hint="اكتب جزءا من الاسم أو رمز الصنف." action={<button type="button" className={x.btn} onClick={() => { setQ(''); setCat('all'); }}>امسح البحث</button>} />
      ) : (
        <ul className={x.list}>
          {list.map((p) => {
            const qty = cart.find((i) => i.id === p.id)?.qty ?? 0;
            const locked = p.rx && maxOf(p) === 0;
            return (
              <li key={p.id} className={x.row}>
                <Link to={href('product', p.id)} go={() => go('product', p.id)} className={x.rowLink}>
                  <PackArt p={p} size={40} />
                  <span className={x.grow}>
                    <b>{p.name}</b>
                    <small>{spec(p)}</small>
                    {p.rx && <small className={x.rxMark}>{locked ? 'بوصفة' : 'وصفتك معتمدة'}</small>}
                  </span>
                </Link>
                <div className={x.rowEnd}>
                  <strong className={x.cost}>{sar(p.price, 2)}</strong>
                  {p.out ? (
                    <Status t="bad">غير متوفر</Status>
                  ) : qty > 0 ? (
                    <Stepper name={p.name} qty={qty} max={maxOf(p)} set={(n) => setQty(p.id, n)} />
                  ) : locked ? (
                    <Link to={href('rx')} go={() => go('rx')} className={x.iconBtn}>
                      <Icon name="lock" size={18} />
                      <span className={x.srOnly}>أرسل وصفة لصرف {p.name}</span>
                    </Link>
                  ) : (
                    <button type="button" className={x.iconBtn} onClick={() => add(p)} aria-label={`أضف ${p.name} إلى السلة`}><Icon name="plus" size={18} /></button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

/* ───────── product ───────── */
function ProductPage({ p, qty, max, reminded, add, setQty, remind, back, href, go }: Nav & {
  p: Product;
  qty: number;
  max: number;
  reminded: boolean;
  add: (p: Product) => boolean;
  setQty: (id: string, q: number) => void;
  remind: (p: Product) => void;
  back: { to: string; go: () => void };
}) {
  const locked = p.rx && max === 0;
  return (
    <>
      <Head title={p.name} sub={spec(p)} back={back} />
      <div className={x.productTop}>
        <PackArt p={p} size={96} />
        <p className={x.price}>
          <b className={x.cost}>{sar(p.price, 2)}</b>
          <small>{p.med ? 'دواء بضريبة صفرية' : 'شامل الضريبة'}</small>
        </p>
      </div>
      <p>{p.note}</p>
      {p.rx && <p className={x.note}><Icon name="shield" /> {locked ? 'يصرف بعد مراجعة الصيدلي للوصفة.' : 'ضمن وصفتك المعتمدة.'}</p>}
      <div className={x.stack}>
        {p.out ? (
          <button type="button" className={x.btn} disabled>غير متوفر، اسأل الصيدلي عن بديل</button>
        ) : locked ? (
          <Link to={href('rx')} go={() => go('rx')} className={`${x.btn} ${x.primary}`}>أرسل وصفة</Link>
        ) : qty > 0 ? (
          <div className={x.spread}>
            <Stepper name={p.name} qty={qty} max={max} set={(n) => setQty(p.id, n)} />
            <Link to={href('cart')} go={() => go('cart')} className={`${x.btn} ${x.primary}`}>افتح السلة</Link>
          </div>
        ) : (
          <button type="button" className={`${x.btn} ${x.primary}`} onClick={() => add(p)}>أضف إلى السلة</button>
        )}
        {p.perDay && (
          <button type="button" className={x.btn} disabled={reminded} onClick={() => remind(p)}>
            <Icon name="bell" size={18} />
            {reminded ? 'في قائمة أدويتك' : 'أضف إلى أدويتي'}
          </button>
        )}
      </div>
    </>
  );
}
/* ───────── cart ───────── */
function Cart({ cart, fee, clash, consult, maxOf, saved, onConsult, setQty, onOrder, href, go }: Nav & {
  cart: Item[];
  fee: number;
  maxOf: (p: Product) => number;
  saved: Recipient;
  clash: boolean;
  consult: boolean;
  onConsult: () => void;
  setQty: (id: string, q: number) => void;
  onOrder: (to: Recipient) => void;
}) {
  const [name, setName] = useState(saved.name);
  const [phone, setPhone] = useState(saved.phone);
  const [address, setAddress] = useState(saved.address);
  const [pay, setPay] = useState(saved.pay);
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const eName = name.trim().length < 3 ? 'اكتب اسم المستلم.' : '';
  const ePhone = !/^05\d{8}$/.test(phone.trim()) ? 'رقم من 10 خانات يبدأ بـ 05.' : '';
  const eAddress = !address ? 'اختر العنوان.' : '';
  const over = cart.map((i) => byId.get(i.id)).filter((p, n): p is Product => !!p && cart[n].qty > maxOf(p));
  const blocked = (clash && !consult) || over.length > 0;
  const { subtotal, total, vat } = totalsOf(cart, fee);

  if (cart.length === 0)
    return (
      <>
        <Head title="السلة" />
        <Blank title="سلتك فارغة" hint="أضف من المتجر أو اصرف وصفة." action={<Link to={href('shop')} go={() => go('shop')} className={`${x.btn} ${x.primary}`}>افتح المتجر</Link>} />
      </>
    );

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (eName || ePhone || eAddress || blocked) return;
    run(() => onOrder({ name: name.trim(), phone: phone.trim(), address, pay }));
  };
  return (
    <>
      <Head title="السلة" />
      {clash && (
        <div className={x.clash} role="alert">
          <h2><Icon name="alert" /> روماكس وسيولين يتعارضان</h2>
          <p>احذف أحدهما، أو اطلب مراجعة الصيدلي قبل التجهيز.</p>
          {consult ? (
            <p><Status t="info">طلبت مراجعة الصيدلي</Status></p>
          ) : (
            <div className={x.actions}>
              {CLASH.map((id) => (
                <button key={id} type="button" className={x.btn} onClick={() => setQty(id, 0)}>احذف {byId.get(id)?.name}</button>
              ))}
              <button type="button" className={`${x.btn} ${x.primary}`} onClick={onConsult}>اطلب المراجعة</button>
            </div>
          )}
        </div>
      )}
      <ul className={x.list}>
        {cart.map((i) => {
          const p = byId.get(i.id);
          if (!p) return null;
          return (
            <li key={i.id} className={`${x.line} ${clash && (CLASH as readonly string[]).includes(i.id) ? x.lineWarn : ''}`}>
              <PackArt p={p} size={40} />
              <span className={x.grow}>
                <b>{p.name}</b>
                <small>{spec(p)}</small>
                <small>{sar(p.price * i.qty, 2)}</small>
              </span>
              <Stepper name={p.name} qty={i.qty} max={maxOf(p)} set={(n) => setQty(i.id, n)} />
            </li>
          );
        })}
      </ul>

      <div className={x.free}>
        <p>{fee ? `أضف بقيمة ${sar(FREE_FROM - subtotal, 2)} ليصبح التوصيل مجانيا` : 'التوصيل مجاني لهذا الطلب'}</p>
      </div>
      <dl className={x.totals}>
        <div><dt>المنتجات</dt><dd>{sar(subtotal, 2)}</dd></div>
        <div><dt>التوصيل</dt><dd>{sar(fee, 2)}</dd></div>
        <div className={x.grand}><dt>الإجمالي</dt><dd>{sar(total, 2)}</dd></div>
        <div><dt>منه ضريبة 15%</dt><dd>{sar(vat, 2)}</dd></div>
      </dl>

      <form className={x.form} onSubmit={submit} noValidate>
        <h2>عنوان التوصيل</h2>
        <label className={x.field}>
          <span>اسم المستلم</span>
          <input className={x.input} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" aria-invalid={tried && !!eName} />
          {tried && eName && <em className={x.err}>{eName}</em>}
        </label>
        <label className={x.field}>
          <span>الجوال</span>
          <input className={x.input} value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder="05XXXXXXXX" dir="ltr" aria-invalid={tried && !!ePhone} />
          {tried && ePhone && <em className={x.err}>{ePhone}</em>}
        </label>
        <label className={x.field}>
          <span>العنوان</span>
          <select className={x.input} value={address} onChange={(e) => setAddress(e.target.value)} aria-invalid={tried && !!eAddress}>
            <option value="">اختر العنوان</option>
            {DISTRICTS.map((d) => <option key={d}>{d}</option>)}
          </select>
          {tried && eAddress && <em className={x.err}>{eAddress}</em>}
        </label>
        <fieldset className={x.samples}>
          <legend>طريقة الدفع</legend>
          {PAYS.map((m) => (
            <label key={m}>
              <input type="radio" name="pay" checked={pay === m} onChange={() => setPay(m)} />
              <span>{m}</span>
            </label>
          ))}
        </fieldset>
        {clash && !consult && <p className={x.err}>احذف أحد الدواءين المتعارضين أو اطلب المراجعة.</p>}
        {over.map((p) => <p key={p.id} className={x.err}>{p.out ? `${p.name} غير متوفر. احذفه من السلة.` : `كمية ${p.name} تتجاوز الوصفة المعتمدة. أنقصها أو أرسل الوصفة.`}</p>)}
        <button type="submit" className={`${x.btn} ${x.primary}`} disabled={pending || blocked}>
          {pending ? 'جار إرسال الطلب' : `اطلب بمبلغ ${sar(total, 2)}`}
        </button>
      </form>
    </>
  );
}
/* ───────── prescription ───────── */
function RxPage({ rx, used, onSend, onReset, onAdd }: {
  rx: Rx | null;
  used: Record<string, number>;
  onSend: (sample: string) => void;
  onReset: () => void;
  onAdd: (sample: Sample) => void;
}) {
  const [sample, setSample] = useState('');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const chosen = SAMPLES.find((m) => m.id === rx?.sample);
  const refills = (m: Sample) => Math.max(0, m.refills - (used[m.id] ?? 0));
  const meta = (m: Sample) => (
    <>
      <small>وصفة <bdi>{m.no}</bdi>، {m.facility}</small>
      <small>{m.doctor}، صدرت {gDate(addDays(todayIso(), -m.ago))}</small>
      <small>إعادة الصرف المتبقية: {refills(m)} من {m.of}</small>
    </>
  );

  if (!rx || !chosen) {
    const submit = (e: FormEvent) => {
      e.preventDefault();
      setTried(true);
      if (!sample) return;
      run(() => onSend(sample), 1200);
    };
    return (
      <>
        <Head title="صرف بوصفة" />
        <form className={x.form} onSubmit={submit} noValidate>
          <fieldset className={x.samples}>
            <legend>اختر الوصفة</legend>
            {SAMPLES.map((m) => (
              <label key={m.id} className={sample === m.id ? x.picked : ''}>
                <input type="radio" name="sample" checked={sample === m.id} onChange={() => setSample(m.id)} />
                <span>
                  <b>{m.label}</b>
                  {meta(m)}
                </span>
              </label>
            ))}
          </fieldset>
          {tried && !sample && <p className={x.err}>اختر وصفة ثم أرسلها.</p>}
          <button type="submit" className={`${x.btn} ${x.primary}`} disabled={pending}>
            <Icon name="send" size={18} />
            {pending ? 'جار الإرسال' : 'أرسل الوصفة'}
          </button>
        </form>
      </>
    );
  }

  const done = rx.tick >= REVIEW_END;
  const at = Math.min(3, 1 + Math.floor(rx.tick / REVIEW_STEP));
  const messages = ['الصيدلي يقرأ الأسماء والجرعات.', 'فحص توفر الأدوية.', 'بانتظار اعتماد الصيدلي.'];
  const left = refills(chosen);
  const msg = !done ? messages[at - 1] : left ? 'اعتمدت الوصفة.' : 'استنفدت مرات الصرف. اطلب وصفة جديدة من الطبيب.';
  return (
    <>
      <Head title="صرف بوصفة" sub={chosen.label} />
      <div className={x.panel}>
        {meta(chosen)}
        <Stages names={RX_STAGES} at={at} done={done} />
        <p role="status"><Status t={done ? 'ok' : 'info'}>{done ? 'معتمدة' : 'قيد المراجعة'}</Status> {msg}</p>
      </div>
      <h2>أدوية الوصفة</h2>
      <ul className={x.list}>
        {chosen.items.map(({ id, qty }) => {
          const p = byId.get(id);
          if (!p) return null;
          return (
            <li key={id} className={x.line}>
              <PackArt p={p} size={40} />
              <span className={x.grow}>
                <b>{p.name}</b>
                <small>{spec(p)}</small>
                <small>الكمية {arCount(qty, 'عبوة واحدة', 'عبوتان', 'عبوات', 'عبوة')}، {sar(p.price, 2)} للعبوة</small>
              </span>
            </li>
          );
        })}
      </ul>
      <div className={x.stack}>
        {done && left > 0 && <button type="button" className={`${x.btn} ${x.primary}`} onClick={() => onAdd(chosen)}>اصرف إلى السلة</button>}
        <button type="button" className={x.btn} onClick={onReset}>{done ? 'اختر وصفة أخرى' : 'ألغ المراجعة'}</button>
      </div>
    </>
  );
}
/* ───────── delivery ───────── */
function Track({ param, orders, onCancel, onAgain, href, go }: Nav & { param: string; orders: Order[]; onCancel: (no: string) => void; onAgain: (o: Order) => void }) {
  const o = orders.find((i) => i.no === param);
  if (!param)
    return (
      <>
        <Head title="الطلبات" sub="من الأحدث إلى الأقدم" />
        {orders.length === 0 ? (
          <Blank title="لا طلبات بعد" action={<Link to={href('shop')} go={() => go('shop')} className={`${x.btn} ${x.primary}`}>اطلب من المتجر</Link>} />
        ) : (
          <ul className={x.list}>
            {orders.map((i) => (
              <li key={i.no}>
                <Link to={href('track', i.no)} go={() => go('track', i.no)} className={x.order}>
                  <span className={x.spread}>
                    <b dir="ltr">{i.no}</b>
                    <Status t={toneOf(i)}>{statusOf(i)}</Status>
                  </span>
                  <small>{namesOf(i.items)}</small>
                  <small>{gDate(i.date)}، {sar(totalsOf(i.items, i.fee).total, 2)}</small>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </>
    );
  const back = { to: href('track'), go: () => go('track') };
  if (!o)
    return (
      <>
        <Head title="الطلب غير موجود" back={back} />
        <Blank title="لا يوجد طلب بهذا الرقم" action={<Link to={back.to} go={back.go} className={`${x.btn} ${x.primary}`}>اعرض كل الطلبات</Link>} />
      </>
    );
  const stage = stageOf(o);
  const live = o.status === 'live';
  const eta = Math.max(1, Math.ceil((DELIVER_AT - o.tick) * 1.5));
  const t = totalsOf(o.items, o.fee);
  return (
    <>
      <Head title={`طلب ${statusOf(o)}`} sub={`رقم ${o.no}، ${gDate(o.date)}`} back={back} />
      {live && (
        <>
          <RouteMap tick={o.tick} />
          <div className={x.panel}>
            <Stages names={ORDER_STAGES} at={stage} done={false} />
            <p role="status">الوصول بعد {arCount(eta, 'دقيقة واحدة', 'دقيقتين', 'دقائق', 'دقيقة')} تقريبا.</p>
            {stage < 2 && <button type="button" className={x.btn} onClick={() => onCancel(o.no)}>ألغ الطلب</button>}
          </div>
        </>
      )}
      <dl className={x.totals}>
        <div><dt>المستلم</dt><dd>{o.name}</dd></div>
        <div><dt>الجوال</dt><dd>{o.phone ? <span dir="ltr">{o.phone}</span> : 'لم يسجل'}</dd></div>
        <div><dt>العنوان</dt><dd>{o.address}</dd></div>
        <div><dt>الدفع</dt><dd>{o.pay}</dd></div>
        {o.review && <div><dt>مراجعة الصيدلي</dt><dd>مطلوبة قبل التجهيز</dd></div>}
        {o.items.map((i) => (
          <div key={i.id}>
            <dt>{byId.get(i.id)?.name}{i.sent !== undefined && `، صرف ${i.sent} من ${i.qty}`}</dt>
            <dd><span className={x.num}>{i.sent ?? i.qty}</span> × {sar(byId.get(i.id)?.price ?? 0, 2)}</dd>
          </div>
        ))}
        <div><dt>المنتجات</dt><dd>{sar(t.subtotal, 2)}</dd></div>
        <div><dt>التوصيل</dt><dd>{sar(o.fee, 2)}</dd></div>
        <div className={x.grand}><dt>الإجمالي</dt><dd>{sar(t.total, 2)}</dd></div>
        <div><dt>منه ضريبة 15%</dt><dd>{sar(t.vat, 2)}</dd></div>
      </dl>
      {!live && <button type="button" className={`${x.btn} ${x.primary}`} onClick={() => onAgain(o)}>أعد الطلب</button>}
    </>
  );
}