import '@fontsource/almarai/400.css';
import '@fontsource/almarai/700.css';
import '@fontsource/noto-naskh-arabic/700.css';
import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { arCount, gDate, sar, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, daysBetween, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, type Tone } from '../ui';
import x from './tard.module.css';

const PAGES = ['new', 'shipments', 'shipment', 'returns', 'cod'] as const;
type Page = (typeof PAGES)[number];

/* ───────── البيانات ───────── */
interface Address {
  id: string;
  name: string;
  phone: string;
  city: string;
  district: string;
  street: string;
}

type Status = 'created' | 'picked' | 'transit' | 'out' | 'delivered';
interface Ev {
  status: Status;
  date: string;
  time: string;
}
interface Shipment {
  id: string;
  tracking: string;
  to: Address;
  carrier: string;
  weight: number;
  billed: number;
  cost: number;
  cod: number;
  contents: string;
  events: Ev[];
  settled?: string;
  cancelled?: boolean;
}

type ReturnStatus = 'requested' | 'pickup' | 'received' | 'refunded';
interface Return {
  id: string;
  shipmentId: string;
  reason: string;
  note: string;
  status: ReturnStatus;
  date: string;
}

interface Batch {
  id: string;
  carrier: string;
  date: string;
  count: number;
  expected: number;
  received: number;
  note: string;
}

interface Store {
  name: string;
  city: string;
  district: string;
  phone: string;
}
const STORE: Store = { name: 'متجر رواق للهدايا', city: 'الرياض', district: 'حي الملقا', phone: '0550001200' };
const CITIES = ['الرياض', 'جدة', 'الدمام', 'مكة المكرمة', 'المدينة المنورة', 'أبها', 'تبوك', 'بريدة'];
const REASONS = ['المقاس أو المواصفات غير مناسبة', 'وصل المنتج متضرراً', 'وصل منتج مختلف', 'تراجع العميل عن الشراء'];

interface Carrier {
  id: string;
  name: string;
  code: string;
  base: number;
  perKg: number;
  codFee: number;
  days: [number, number];
  maxKg: number;
}
const CARRIERS: Carrier[] = [
  { id: 'sahm', name: 'سهم السريع', code: 'SHM', base: 24, perKg: 3.5, codFee: 12, days: [1, 2], maxKg: 30 },
  { id: 'qafila', name: 'قافلة', code: 'QFL', base: 17, perKg: 2, codFee: 9, days: [3, 5], maxKg: 70 },
  { id: 'nawras', name: 'نورس للشحن', code: 'NWR', base: 20, perKg: 2.75, codFee: 10, days: [2, 3], maxKg: 40 },
  { id: 'barq', name: 'برق المدن', code: 'BRQ', base: 14, perKg: 4.5, codFee: 8, days: [2, 4], maxKg: 10 },
];
const carrierOf = (id: string) => CARRIERS.find((c) => c.id === id) ?? CARRIERS[0];

const STATUS: Record<Status, { label: string; tone: Tone; text: string }> = {
  created: { label: 'بانتظار الاستلام', tone: 'warn', text: 'أصدر المتجر البوليصة' },
  picked: { label: 'استلمها الناقل', tone: 'info', text: 'استلم المندوب الطرد من المتجر' },
  transit: { label: 'في الطريق', tone: 'info', text: 'غادر الطرد مركز الفرز' },
  out: { label: 'خرجت للتوصيل', tone: 'info', text: 'الطرد مع مندوب التوصيل' },
  delivered: { label: 'تم التسليم', tone: 'ok', text: 'استلم العميل الطرد' },
};
const FLOW: Status[] = ['created', 'picked', 'transit', 'out', 'delivered'];
const statusOf = (sh: Shipment) => sh.events[sh.events.length - 1].status;
const withCarrier = (sh: Shipment) => !sh.cancelled && ['picked', 'transit', 'out'].includes(statusOf(sh));
const isLate = (sh: Shipment) => withCarrier(sh) && daysBetween(sh.events[sh.events.length - 1].date, todayIso()) > carrierOf(sh.carrier).days[1];
const badge = (sh: Shipment): { label: string; tone: Tone } => (sh.cancelled ? { label: 'ملغاة', tone: 'bad' } : STATUS[statusOf(sh)]);

const RET: Record<ReturnStatus, { label: string; tone: Tone; next?: string }> = {
  requested: { label: 'طلب جديد', tone: 'warn', next: 'جدوِل الاستلام من العميل' },
  pickup: { label: 'الاستلام مجدول', tone: 'info', next: 'أكّد وصول المرتجع' },
  received: { label: 'وصل للمتجر', tone: 'info', next: 'أكّد رد المبلغ' },
  refunded: { label: 'رُدّ المبلغ', tone: 'ok' },
};
const RET_FLOW: ReturnStatus[] = ['requested', 'pickup', 'received', 'refunded'];

const SEED_ADDRESSES: Address[] = [
  { id: 'a1', name: 'نورة القحطاني', phone: '0551234876', city: 'جدة', district: 'حي الروضة', street: 'شارع الأمل 14' },
  { id: 'a2', name: 'فيصل الدوسري', phone: '0539087214', city: 'الدمام', district: 'حي الشاطئ', street: 'شارع النخيل 8' },
  { id: 'a3', name: 'ريم العتيبي', phone: '0504412390', city: 'الرياض', district: 'حي الياسمين', street: 'طريق الندى 31' },
  { id: 'a4', name: 'سلطان الشهري', phone: '0567783120', city: 'أبها', district: 'حي المنسك', street: 'شارع السحاب 5' },
  { id: 'a5', name: 'هند الحربي', phone: '0582204467', city: 'المدينة المنورة', district: 'حي العزيزية', street: 'شارع الورد 22' },
  { id: 'a6', name: 'مؤسسة عبدالرحمن بن محمد آل الشيخ للهدايا والتغليف', phone: '0553318902', city: 'بريدة', district: 'حي الريان', street: 'طريق الملك عبدالعزيز، مبنى 112، الدور الثاني' },
  { id: 'a7', name: 'ماجد الغامدي', phone: '', city: 'تبوك', district: 'حي المروج', street: 'شارع الأمير سلطان 9' },
];

// id, tracking, address, carrier, kg, COD, contents, [days ago, time] per reached step, settled batch
type SeedRow = [string, string, number, string, number, number, string, [number, string][], string?];
const SEED_ROWS: SeedRow[] = [
  ['s1015', 'SHM8841207', 2, 'sahm', 1.2, 247.5, 'صندوق هدية عطرية', [[0, '09:12']]],
  ['s1014', 'QFL5527038', 5, 'qafila', 12, 0, 'كراتين تغليف مطبوعة', [[0, '11:38']]],
  ['s1013', 'BRQ6093318', 4, 'barq', 0.6, 0, 'أساور فضية', [[0, '16:47']]],
  ['s1012', 'NWR3019564', 0, 'nawras', 3, 0, 'طقم أكواب خزفية', [[7, '10:05'], [6, '15:22'], [6, '21:40']]],
  ['s1011', 'QFL5519472', 3, 'qafila', 8.5, 1284.5, 'مصباح طاولة نحاسي', [[3, '13:51'], [2, '09:26'], [1, '18:03'], [0, '08:19']]],
  ['s1010', 'SHM8836590', 1, 'sahm', 0.8, 186, 'دفاتر جلدية', [[2, '12:14'], [2, '17:45'], [1, '06:58'], [1, '09:41'], [1, '14:07']]],
  ['s1009', 'BRQ6088021', 6, 'barq', 1.5, 96.25, 'شموع معطرة', [[2, '19:33']]],
  ['s1008', 'QFL5508816', 4, 'qafila', 5, 438.75, 'سلة قهوة ودلة', [[9, '09:47'], [8, '11:02'], [7, '07:36'], [5, '10:12'], [5, '16:29']]],
  ['s1007', 'SHM8825143', 2, 'sahm', 2.2, 164.5, 'علبة تمر فاخر', [[8, '14:18'], [8, '18:55'], [7, '05:44'], [6, '08:31'], [6, '12:48']]],
  ['s1006', 'NWR3011287', 5, 'nawras', 6, 0, 'طقم ضيافة', [[11, '10:39'], [10, '13:16'], [10, '22:04'], [8, '09:53'], [8, '15:37']]],
  ['s1005', 'SHM8812076', 3, 'sahm', 1, 212, 'ساعة حائط خشبية', [[13, '16:21'], [12, '10:48'], [12, '20:13'], [11, '11:27'], [11, '13:59']]],
  ['s1004', 'BRQ6041755', 2, 'barq', 1, 0, 'بطاقات ومغلفات', [[15, '08:42'], [15, '15:09'], [14, '04:57'], [13, '12:35'], [13, '17:24']]],
  ['s1003', 'NWR2998431', 0, 'nawras', 2.4, 352, 'مبخرة خشبية', [[18, '11:54'], [17, '09:17'], [17, '19:42'], [15, '10:26'], [15, '14:44']], 'b2'],
  ['s1002', 'QFL5471209', 4, 'qafila', 3.3, 0, 'وسادة مطرزة', [[21, '13:07'], [20, '10:33'], [19, '07:12'], [17, '09:08'], [17, '18:51']]],
  ['s1001', 'SHM8779634', 1, 'sahm', 2, 289, 'إطار صور محفور', [[23, '17:36'], [22, '11:41'], [22, '21:19'], [21, '09:34'], [21, '12:02']], 'b1'],
];

function seedShipments(): Shipment[] {
  const today = todayIso();
  return SEED_ROWS.map(([id, tracking, a, carrier, weight, cod, contents, steps, settled]) => {
    const to = SEED_ADDRESSES[a];
    return {
      id,
      tracking,
      to,
      carrier,
      weight,
      billed: weight,
      cost: rate(carrierOf(carrier), weight, to.city, cod > 0, STORE.city),
      cod,
      contents,
      settled,
      events: steps.map(([ago, time], k) => ({ status: FLOW[k], date: addDays(today, -ago), time })),
    };
  });
}

const seedReturns = (): Return[] => [
  { id: 'r1', shipmentId: 's1004', reason: REASONS[2], note: '', status: 'pickup', date: addDays(todayIso(), -11) },
];
const seedBatches = (): Batch[] => [
  { id: 'b2', carrier: 'nawras', date: addDays(todayIso(), -9), count: 1, expected: 342, received: 332, note: 'خصم إعادة محاولة توصيل' },
  { id: 'b1', carrier: 'sahm', date: addDays(todayIso(), -16), count: 1, expected: 277, received: 277, note: '' },
];

function rate(c: Carrier, billed: number, city: string, cod: boolean, origin: string) {
  const zone = city === origin ? 1 : 1.25;
  const net = (c.base + c.perKg * Math.max(0, Math.ceil(billed) - 1)) * zone + (cod ? c.codFee : 0);
  return Math.round(net * 1.15 * 100) / 100;
}
const remit = (sh: Shipment) => sh.cod - carrierOf(sh.carrier).codFee;
const money = (n: number) => sar(n, Number.isInteger(n) ? 0 : 2);
const parcels = (n: number) => arCount(n, 'طرد واحد', 'طردان', 'طرود', 'طرداً');
// genitive form for use after a preposition
const ofParcels = (n: number) => arCount(n, 'طرد واحد', 'طردين', 'طرود', 'طرداً');
const daysText = ([a, b]: [number, number]) => `${a} - ${b} ${b >= 3 && b <= 10 ? 'أيام' : 'يوم'}`;

// accepts Arabic-Indic digits and Arabic separators
const latin = (v: string) =>
  v
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[,٬](?=\d{3}(\D|$))/g, '')
    .replace(/[,٫،]/g, '.')
    .trim();
const num = (v: string) => {
  const n = Number(latin(v));
  return n > 0 ? n : 0;
};
const mobile = (v: string) => latin(v).replace(/[\s().-]/g, '').replace(/^(\+|00)?966(?=5)/, '0');
const PHONE_RE = /^05\d{8}$/;
const PHONE_ERR = 'أدخل جوالاً يبدأ بـ 05 من 10 أرقام';

/* ───────── البوليصة ───────── */
// Code 39: nine elements per character (bar, space, ...), w = wide
const CODE39: Record<string, string> = Object.fromEntries(
  [...'0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ*'].map((ch, i) => [
    ch,
    (
      'nnnwwnwnn wnnwnnnnw nnwwnnnnw wnwwnnnnn nnnwwnnnw wnnwwnnnn nnwwwnnnn nnnwnnwnw wnnwnnwnn nnwwnnwnn ' +
      'wnnnnwnnw nnwnnwnnw wnwnnwnnn nnnnwwnnw wnnnwwnnn nnwnwwnnn nnnnnwwnw wnnnnwwnn nnwnnwwnn nnnnwwwnn ' +
      'wnnnnnnww nnwnnnnww wnwnnnnwn nnnnwnnww wnnnwnnwn nnwnwnnwn nnnnnnwww wnnnnnwwn nnwnnnwwn nnnnwnwwn ' +
      'wwnnnnnnw nwwnnnnnw wwwnnnnnn nwnnwnnnw wwnnwnnnn nwwnwnnnn nwnnwnwnn'
    ).split(' ')[i],
  ]),
);

function Barcode({ value }: { value: string }) {
  const bars: { x: number; w: number }[] = [];
  let at = 10; // quiet zone
  for (const ch of `*${value.toUpperCase()}*`) {
    [...(CODE39[ch] ?? '')].forEach((e, i) => {
      const w = e === 'w' ? 3 : 1;
      if (i % 2 === 0) bars.push({ x: at, w });
      at += w;
    });
    at += 1; // gap between characters
  }
  return (
    <svg className={x.barcode} viewBox={`0 0 ${at + 9} 40`} preserveAspectRatio="none" role="img" aria-label={`رمز شريطي لرقم التتبع ${value}`}>
      {bars.map((b) => (<rect key={b.x} x={b.x} y="0" width={b.w} height="40" />))}
    </svg>
  );
}

interface LabelData {
  to: Partial<Address>;
  carrier?: Carrier;
  tracking: string;
  billed: number;
  cod: number;
  contents: string;
}

function Status({ tone, children }: { tone: Tone; children: string }) {
  return <span className={`${x.status} ${x[tone]}`}>{children}</span>;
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

function Label({ data, store }: { data: LabelData; store: Store }) {
  const { to, carrier, tracking, billed, cod, contents } = data;
  return (
    <figure className={x.label} aria-label="معاينة بوليصة الشحن">
      <div className={x.labelTop}>
        <strong>{carrier?.name ?? 'اختر الناقل'}</strong>
        <span>{carrier ? `التسليم خلال ${daysText(carrier.days)}` : 'لم يحدد بعد'}</span>
      </div>
      <div className={x.route}>
        <div>
          <small>من</small>
          <b>{store.city}</b>
        </div>
        <Icon name="arrowL" size={28} />
        <div>
          <small>إلى</small>
          <b>{to.city || '؟'}</b>
        </div>
      </div>
      <div className={x.party}>
        <small>المستلم</small>
        <strong>{to.name || 'اختر عنواناً من الدفتر'}</strong>
        {to.name && (
          <>
            <span>
              {to.district}، {to.street}
            </span>
            <span className={x.num}>{to.phone || 'بلا جوال'}</span>
          </>
        )}
      </div>
      <div className={x.party}>
        <small>المرسل</small>
        <span>
          {store.name}، {store.district}، {store.city}
        </span>
        <span className={x.num}>{store.phone}</span>
      </div>
      <dl className={x.facts}>
        <div>
          <dt>الوزن المحتسب</dt>
          <dd>
            <span className={x.num}>{billed > 0 ? billed : 0}</span> كغ
          </dd>
        </div>
        <div>
          <dt>المحتوى</dt>
          <dd>{contents || 'غير مذكور'}</dd>
        </div>
        <div className={cod > 0 ? x.codOn : undefined}>
          <dt>{cod > 0 ? 'يُحصّل عند الاستلام' : 'الدفع'}</dt>
          <dd>{cod > 0 ? money(cod) : 'مدفوع مسبقاً'}</dd>
        </div>
      </dl>
      <div className={x.code}>
        {tracking ? (
          <>
            <Barcode value={tracking} />
            <span className={x.num}>{tracking}</span>
          </>
        ) : (
          <p>يصدر رقم التتبع مع البوليصة</p>
        )}
      </div>
      <div className={x.stub}>
        <strong>كعب المرسل</strong>
        <dl>
          <div>
            <dt>رقم التتبع</dt>
            <dd className={tracking ? x.num : undefined}>{tracking || 'عند الإصدار'}</dd>
          </div>
          <div>
            <dt>المستلم</dt>
            <dd>{to.name || 'لم يحدد'}</dd>
          </div>
          <div>
            <dt>مبلغ التحصيل</dt>
            <dd>{cod > 0 ? money(cod) : 'لا يوجد'}</dd>
          </div>
        </dl>
      </div>
    </figure>
  );
}

/* ───────── صفحة إنشاء الشحنة ───────── */
interface Draft {
  to: string;
  weight: string;
  l: string;
  w: string;
  h: string;
  contents: string;
  cod: boolean;
  amount: string;
  carrier: string;
}
const EMPTY_DRAFT: Draft = { to: '', weight: '', l: '', w: '', h: '', contents: '', cod: false, amount: '', carrier: '' };

type Errors = Partial<Record<string, string>>;
const Err = ({ id, text }: { id: string; text?: string }) =>
  text ? (
    <em className={x.error} id={id}>{text}</em>
  ) : null;

function Field({ label, value, set, error, ...rest }: { label: string; value: string; set: (v: string) => void; error?: string; inputMode?: 'decimal' | 'tel' | 'numeric'; placeholder?: string }) {
  const id = useId();
  return (
    <label className={x.field}>
      <span>{label}</span>
      <input className={x.input} value={value} onChange={(e) => set(e.target.value)} aria-invalid={!!error} aria-describedby={error ? id : undefined} {...rest} />
      <Err id={id} text={error} />
    </label>
  );
}

function AddressDialog({ initial, onClose, onSave }: { initial?: Address; onClose: () => void; onSave: (a: Address) => void }) {
  const [a, setA] = useState<Address>(initial ?? { id: '', name: '', phone: '', city: CITIES[0], district: '', street: '' }); const [errors, setErrors] = useState<Errors>({});
  const set = (k: keyof Address) => (v: string) => setA((p) => ({ ...p, [k]: v }));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next: Errors = {};
    if (a.name.trim().length < 3) next.name = 'أدخل اسم المستلم كاملاً';
    const phone = mobile(a.phone);
    if (!PHONE_RE.test(phone)) next.phone = PHONE_ERR;
    if (!a.district.trim()) next.district = 'أدخل الحي';
    if (!a.street.trim()) next.street = 'أدخل الشارع ورقم المبنى';
    setErrors(next);
    if (Object.keys(next).length === 0) onSave({ ...a, phone, id: a.id || uid() });
  };
  return (
    <Dialog title={initial ? 'تعديل العنوان' : 'عنوان جديد'} onClose={onClose}>
      <form className={x.stack} onSubmit={submit} noValidate>
        <Field label="اسم المستلم" value={a.name} set={set('name')} error={errors.name} />
        <Field label="رقم الجوال" value={a.phone} set={set('phone')} error={errors.phone} inputMode="tel" placeholder="05xxxxxxxx" />
        <label className={x.field}>
          <span>المدينة</span>
          <select className={x.input} value={a.city} onChange={(e) => set('city')(e.target.value)}>
            {CITIES.map((c) => (<option key={c}>{c}</option>))}
          </select>
        </label>
        <Field label="الحي" value={a.district} set={set('district')} error={errors.district} />
        <Field label="الشارع ورقم المبنى" value={a.street} set={set('street')} error={errors.street} />
        <div className={x.row}>
          <button type="submit" className={`${x.btn} ${x.primary}`}>احفظ العنوان</button>
          <button type="button" className={x.btn} onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Dialog>
  );
}

function NewShipment({ addresses, store, onAddress, onEdit, onDelete, onIssue }: { addresses: Address[]; store: Store; onAddress: () => void; onEdit: (a: Address) => void; onDelete: (a: Address) => void; onIssue: (sh: Shipment) => void }) {
  const [d, setD] = usePersisted<Draft>('tard:draft2', EMPTY_DRAFT);
  const [query, setQuery] = useState(''); const [errors, setErrors] = useState<Errors>({});
  const [pending, run] = usePending();
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((p) => ({ ...p, [k]: v }));

  const to = addresses.find((a) => a.id === d.to);
  const volumetric = (num(d.l) * num(d.w) * num(d.h)) / 5000;
  const billed = Math.round(Math.max(num(d.weight), volumetric) * 10) / 10;
  const cod = d.cod ? num(d.amount) : 0;
  const ready = !!to && num(d.weight) > 0 && volumetric > 0;
  const quotes = CARRIERS.map((c) => ({ c, price: rate(c, billed, to?.city ?? '', d.cod, store.city), fits: billed <= c.maxKg }));
  const fitting = quotes.filter((q) => q.fits);
  const cheapest = Math.min(...fitting.map((q) => q.price));
  const fastest = Math.min(...fitting.map((q) => q.c.days[1]));
  const chosen = ready ? fitting.find((q) => q.c.id === d.carrier) : undefined;
  const found = addresses.filter((a) => `${a.name} ${a.city} ${a.phone}`.includes(query.trim()));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next: Errors = {};
    if (!to) next.to = 'اختر المستلم من دفتر العناوين';
    else if (!PHONE_RE.test(to.phone)) next.to = 'أضف جوال المستلم من «تعديل العنوان» قبل الإصدار';
    if (!num(d.weight)) next.weight = 'أدخل وزناً أكبر من صفر';
    if (!num(d.l)) next.l = 'أدخل الطول';
    if (!num(d.w)) next.w = 'أدخل العرض';
    if (!num(d.h)) next.h = 'أدخل الارتفاع';
    if (!d.contents.trim()) next.contents = 'أدخل محتوى الطرد';
    if (d.cod && (cod < 20 || cod > 5000)) next.amount = 'المبلغ بين 20 و5,000 ر.س';
    if (!chosen) next.carrier = ready && !fitting.length ? 'الوزن المحتسب أكبر من حد كل الناقلين، قسّم الطرد' : 'اختر ناقلاً يناسب وزن الطرد';
    setErrors(next);
    if (Object.keys(next).length || !to || !chosen) return;
    run(() => {
      const serial = uid();
      onIssue({
        id: `s${serial}`,
        tracking: `${chosen.c.code}${String(Date.now()).slice(-7)}`,
        to,
        carrier: chosen.c.id,
        weight: num(d.weight),
        billed,
        cost: chosen.price,
        cod,
        contents: d.contents.trim(),
        events: [{ status: 'created', date: todayIso(), time: new Date().toTimeString().slice(0, 5) }],
      });
      setD(EMPTY_DRAFT);
    });
  };

  return (
    <form className={x.compose} onSubmit={submit} noValidate>
      <div className={x.formCol}>
        <h1>شحنة جديدة</h1>

        <fieldset className={x.block}>
          <legend>المستلم</legend>
          {addresses.length === 0 ? (
            <Blank title="دفتر العناوين فارغ" action={<button type="button" className={x.btn} onClick={onAddress}>أضف أول عنوان</button>} />
          ) : (
            <>
          <div className={x.row}>
            <label className={`${x.field} ${x.grow}`}>
              <span>ابحث في دفتر العناوين</span>
              <input className={x.input} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="الاسم أو المدينة أو الجوال" />
            </label>
            <button type="button" className={`${x.btn} ${x.alignEnd}`} onClick={onAddress}>عنوان جديد</button>
          </div>
          {found.length ? (
            <div className={x.book}>
              {found.map((a) => (
                <button type="button" key={a.id} className={x.addr} aria-pressed={d.to === a.id} onClick={() => set('to', a.id)}>
                  <strong>{a.name}</strong>
                  <span>
                    {a.city}، {a.district}
                  </span>
                  {a.phone ? <span className={x.num}>{a.phone}</span> : <span className={x.noPhone}>بلا جوال</span>}
                </button>
              ))}
            </div>
          ) : (
            <Blank title="لا يوجد عنوان مطابق" action={<button type="button" className={x.btn} onClick={() => setQuery('')}>امسح البحث</button>} />
          )}
          {to && (
            <div className={x.addrTools}>
              {!to.phone && <p className={x.noPhone} role="status">{to.name}: بلا جوال، لا تصدر البوليصة قبل إضافته.</p>}
              <button type="button" className={x.btn} onClick={() => onEdit(to)}>تعديل العنوان</button>
              <button type="button" className={`${x.btn} ${x.danger}`} onClick={() => onDelete(to)}>حذف العنوان</button>
            </div>
          )}
            </>
          )}
          <Err id="tard-to" text={errors.to} />
        </fieldset>

        <fieldset className={x.block}>
          <legend>الطرد</legend>
          <div className={x.dims}>
            <Field label="الوزن (كغ)" value={d.weight} set={(v) => set('weight', v)} error={errors.weight} inputMode="decimal" />
            <Field label="الطول (سم)" value={d.l} set={(v) => set('l', v)} error={errors.l} inputMode="decimal" />
            <Field label="العرض (سم)" value={d.w} set={(v) => set('w', v)} error={errors.w} inputMode="decimal" />
            <Field label="الارتفاع (سم)" value={d.h} set={(v) => set('h', v)} error={errors.h} inputMode="decimal" />
          </div>
          <p className={x.hint}>
            الوزن الحجمي <span className={x.num}>{volumetric.toFixed(1)}</span> كغ. الوزن المحتسب{' '}
            <b>
              <span className={x.num}>{billed}</span> كغ
            </b>
          </p>
          <Field label="محتوى الطرد" value={d.contents} set={(v) => set('contents', v)} error={errors.contents} />
          <label className={x.check}>
            <input type="checkbox" checked={d.cod} onChange={(e) => set('cod', e.target.checked)} />
            الدفع عند الاستلام
          </label>
          {d.cod && <Field label="المبلغ المطلوب تحصيله (ر.س)" value={d.amount} set={(v) => set('amount', v)} error={errors.amount} inputMode="decimal" />}
        </fieldset>

        <fieldset className={x.block}>
          <legend>الناقل</legend>
          {ready ? (
            <div className={x.quotes}>
              {quotes.map(({ c, price, fits }) => (
                <label key={c.id} className={`${x.quote} ${fits ? '' : x.quoteOff}`}>
                  <input type="radio" name="tard-carrier" checked={d.carrier === c.id && fits} disabled={!fits} onChange={() => set('carrier', c.id)} />
                  <span className={x.grow}>
                    <strong>{c.name}</strong>
                    {fits && (price === cheapest || c.days[1] === fastest) && (
                      <small>{[price === cheapest && 'الأوفر', c.days[1] === fastest && 'الأسرع'].filter(Boolean).join('، ')}</small>
                    )}
                  </span>
                  <span className={x.days}>{fits ? daysText(c.days) : `حتى ${c.maxKg} كغ فقط`}</span>
                  <b className={x.price}>{fits ? money(price) : 'لا يقبله'}</b>
                </label>
              ))}
            </div>
          ) : (
            <p className={x.hint}>اختر المستلم وأدخل الوزن والأبعاد لعرض الأسعار.</p>
          )}
          <Err id="tard-carrier" text={errors.carrier} />
        </fieldset>
      </div>

      <aside className={x.table} aria-label="البوليصة والتكلفة">
        <Label store={store} data={{ to: to ?? {}, carrier: chosen?.c, tracking: '', billed, cod, contents: d.contents }} />
        <div className={x.issue}>
          <p>
            تكلفة الشحن شاملة الضريبة 15%
            <strong>{chosen ? money(chosen.price) : 'اختر ناقلاً'}</strong>
          </p>
          <button type="submit" className={`${x.btn} ${x.primary}`} disabled={pending}>
            {pending ? 'جارٍ إصدار البوليصة…' : 'أصدر البوليصة'}
          </button>
        </div>
      </aside>
    </form>
  );
}

/* ───────── قائمة الشحنات ───────── */
type Route = ReturnType<typeof useRoute<Page>>;
type Filter = 'all' | 'waiting' | 'moving' | 'delivered' | 'cancelled';
const FILTERS: [Filter, string, (sh: Shipment) => boolean][] = [
  ['all', 'الكل', () => true],
  ['waiting', 'بانتظار الاستلام', (sh) => !sh.cancelled && statusOf(sh) === 'created'],
  ['moving', 'مع الناقل', withCarrier],
  ['delivered', 'المسلّمة', (sh) => !sh.cancelled && statusOf(sh) === 'delivered'],
  ['cancelled', 'الملغاة', (sh) => !!sh.cancelled],
];

const createdAt = (sh: Shipment) => `${sh.events[0].date} ${sh.events[0].time}`;

function exportCsv(rows: Shipment[]) {
  // leading = + - @ would run as a formula in spreadsheet apps
  const cell = (v: string | number) => {
    const text = String(v);
    return `"${(typeof v === 'string' && /^[=+\-@]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
  };
  const head = ['رقم التتبع', 'التاريخ', 'المستلم', 'الجوال', 'المدينة', 'الناقل', 'الحالة', 'تكلفة الشحن', 'التحصيل', 'الصافي', 'سُوّيت'];
  const body = rows.map((sh) => [sh.tracking, sh.events[0].date, sh.to.name, sh.to.phone, sh.to.city, carrierOf(sh.carrier).name, badge(sh).label, sh.cost, sh.cod, sh.cod && !sh.cancelled ? remit(sh) : 0, sh.settled ? 'نعم' : 'لا']);
  const url = URL.createObjectURL(new Blob(['\ufeff' + [head, ...body].map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `tard-shipments-${todayIso()}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Shipments({ list, route }: { list: Shipment[]; route: Route }) {
  const [filter, setFilter] = useState<Filter>('all'); const [query, setQuery] = useState('');
  const [sort, setSort] = useState<'new' | 'cod'>('new');
  const test = FILTERS.find((f) => f[0] === filter)![2];
  const q = query.trim().toLowerCase();
  const rows = list
    .filter((sh) => test(sh) && `${sh.tracking} ${sh.to.name} ${sh.to.city}`.toLowerCase().includes(q))
    .sort((a, b) => (sort === 'cod' ? b.cod - a.cod : createdAt(b).localeCompare(createdAt(a))));
  return (
    <div className={x.page}>
      <h1>الشحنات</h1>
      <div className={x.tabs}>
        {FILTERS.map(([id, label, f]) => (
          <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}>
            {label} <span className={x.num}>{list.filter(f).length}</span>
          </button>
        ))}
      </div>
      <div className={x.tools}>
        <label className={`${x.field} ${x.search}`}>
          <span>بحث</span>
          <input className={x.input} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="رقم التتبع أو المستلم أو المدينة" />
        </label>
        <label className={`${x.field} ${x.sort}`}>
          <span>الترتيب</span>
          <select className={x.input} value={sort} onChange={(e) => setSort(e.target.value as 'new' | 'cod')}>
            <option value="new">الأحدث</option>
            <option value="cod">مبلغ التحصيل</option>
          </select>
        </label>
        <button type="button" className={x.btn} onClick={() => exportCsv(rows)} disabled={!rows.length}>تصدير CSV</button>
      </div>
      {list.length === 0 ? (
        <Blank title="لا توجد شحنات بعد" action={<Link className={`${x.btn} ${x.primary}`} to={route.href('new')} go={() => route.go('new')}>أنشئ أول شحنة</Link>} />
      ) : rows.length ? (
        <div className={x.scroller}>
          <table className={x.grid}>
            <thead>
              <tr>
                <th>رقم التتبع</th>
                <th>التاريخ</th>
                <th>المستلم</th>
                <th>المحتوى</th>
                <th>الناقل</th>
                <th>التحصيل</th>
                <th>الحالة</th>
                <th>آخر تحديث</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((sh) => {
                const st = badge(sh);
                return (
                  <tr key={sh.id}>
                    <td data-label="رقم التتبع">
                      <Link className={x.track} to={route.href('shipment', sh.id)} go={() => route.go('shipment', sh.id)}>
                        <span className={x.num}>{sh.tracking}</span>
                      </Link>
                    </td>
                    <td data-label="التاريخ">{gDate(sh.events[0].date)}</td>
                    <td data-label="المستلم">
                      <span>
                        {sh.to.name}{' '}
                        <small>{sh.to.city}</small>
                      </span>
                    </td>
                    <td data-label="المحتوى">{sh.contents}</td>
                    <td data-label="الناقل">{carrierOf(sh.carrier).name}</td>
                    <td data-label="التحصيل">{sh.cod ? money(sh.cod) : 'مدفوع مسبقاً'}</td>
                    <td data-label="الحالة">
                      <span>
                        <Status tone={st.tone}>{st.label}</Status>
                        {isLate(sh) && <small className={x.bad}>متأخرة</small>}
                      </span>
                    </td>
                    <td data-label="آخر تحديث">{gDate(sh.events[sh.events.length - 1].date)}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={5}>{arCount(rows.length, 'شحنة واحدة', 'شحنتان', 'شحنات', 'شحنة')}</td>
                <td data-label="مجموع التحصيل">{money(Math.round(rows.reduce((a, sh) => a + (sh.cancelled ? 0 : sh.cod), 0) * 100) / 100)}</td>
                <td colSpan={2} />
              </tr>
            </tfoot>
          </table>
        </div>
      ) : (
        <Blank
          title="لا توجد شحنات مطابقة"
          hint="غيّر كلمة البحث أو اختر «الكل»."
          action={
            <button
              type="button"
              className={x.btn}
              onClick={() => {
                setQuery('');
                setFilter('all');
              }}
            >
              امسح البحث والتصفية
            </button>
          }
        />
      )}
    </div>
  );
}

/* ───────── تفاصيل الشحنة والتتبع ───────── */
function Missing({ route }: { route: Route }) {
  return (
    <div className={x.page}>
      <h1>تتبع الشحنة</h1>
      <Blank
        title="لا توجد شحنة بهذا الرقم"
        action={
          <Link className={x.btn} to={route.href('shipments')} go={() => route.go('shipments')}>العودة إلى الشحنات</Link>
        }
      />
    </div>
  );
}

function Detail({ sh, store, hasReturn, route, onAdvance, onCancel, onRestore, say }: { sh: Shipment; store: Store; onRestore: () => void; hasReturn: boolean; route: Route; onAdvance: () => void; onCancel: () => void; say: (t: string, tone?: 'ok' | 'err') => void }) {
  const now = statusOf(sh);
  const step = FLOW.indexOf(now);
  const carrier = carrierOf(sh.carrier);
  const copy = () => {
    if (!navigator.clipboard) return say('النسخ غير متاح في هذا المتصفح', 'err');
    navigator.clipboard.writeText(sh.tracking).then(
      () => say('نُسخ رقم التتبع'),
      () => say('تعذر النسخ، حدد الرقم وانسخه يدوياً', 'err'),
    );
  };
  return (
    <div className={x.compose}>
      <div className={x.formCol}>
        <Link className={x.back} to={route.href('shipments')} go={() => route.go('shipments')}>
          <Icon name="arrowR" />
          كل الشحنات
        </Link>
        <h1>
          شحنة <span className={x.num}>{sh.tracking}</span>
        </h1>
        <div className={x.row}>
          <Status tone={badge(sh).tone}>{badge(sh).label}</Status>
          {isLate(sh) && <Status tone="bad">متأخرة</Status>}
          <button type="button" className={x.btn} onClick={copy}>نسخ رقم التتبع</button>
          {!sh.cancelled && (<button type="button" className={x.btn} onClick={() => window.print()}>طباعة البوليصة</button>)}
        </div>
        <ol className={x.timeline} aria-label="مراحل التتبع">
          {FLOW.map((st, i) => {
            const ev = sh.events.find((e) => e.status === st);
            return (
              <li key={st} className={ev ? (i === step ? x.current : undefined) : x.pending} aria-current={i === step ? 'step' : undefined}>
                <span>{ev ? gDate(ev.date) : 'لم تتم بعد'}</span>
                <span className={x.num}>{ev?.time}</span>
                <span>{STATUS[st].text}</span>
              </li>
            );
          })}
        </ol>
        <div className={x.row}>
          {sh.cancelled && <button type="button" className={x.btn} onClick={onRestore}>تراجع عن الإلغاء</button>}
          {!sh.cancelled && now !== 'delivered' && (
            <button type="button" className={x.btn} onClick={onAdvance}>تسجيل: {STATUS[FLOW[step + 1]].label}</button>
          )}
          {!sh.cancelled && now === 'created' && (<button type="button" className={`${x.btn} ${x.danger}`} onClick={onCancel}>إلغاء الشحنة</button>)}
          {now === 'delivered' && (
            <Link className={x.btn} to={route.href('returns', hasReturn ? undefined : sh.id)} go={() => route.go('returns', hasReturn ? undefined : sh.id)}>
              {hasReturn ? 'تابع المرتجع' : 'سجّل مرتجعاً'}
            </Link>
          )}
        </div>
        <p className={x.hint}>
          تكلفة الشحن {money(sh.cost)} شاملة الضريبة.
          {sh.cod > 0 && !sh.cancelled && (sh.settled ? ' سُوّي مبلغ التحصيل.' : ` صافي التحصيل المستحق للمتجر ${money(remit(sh))}.`)}
        </p>
      </div>
      <aside className={sh.cancelled ? x.table : `${x.table} ${x.printArea}`} aria-label="البوليصة">{!sh.cancelled && <style>{'@media print { @page { size: 100mm 150mm; margin: 0; } }'}</style>}<Label store={store} data={{ to: sh.to, carrier, tracking: sh.tracking, billed: sh.billed, cod: sh.cod, contents: sh.contents }} /></aside>
    </div>
  );
}

/* ───────── المرتجعات ───────── */
function Returns({ returns, list, preset, route, onCreate, onAdvance, onBack, onDrop }: { onBack: (id: string) => void; onDrop: (id: string) => void; returns: Return[]; list: Shipment[]; preset: string; route: Route; onCreate: (r: Return) => void; onAdvance: (id: string) => void }) {
  const eligible = list.filter((sh) => statusOf(sh) === 'delivered' && !returns.some((r) => r.shipmentId === sh.id));
  const [picked, setPicked] = useState(preset); const [reason, setReason] = useState('');
  const [note, setNote] = useState(''); const [errors, setErrors] = useState<Errors>({});
  const [pending, run] = usePending();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next: Errors = {};
    if (!eligible.some((sh) => sh.id === picked)) next.shipment = 'اختر شحنة مسلّمة';
    if (!reason) next.reason = 'اختر سبب الإرجاع';
    setErrors(next);
    if (Object.keys(next).length) return;
    run(() => {
      onCreate({ id: uid(), shipmentId: picked, reason, note: note.trim(), status: 'requested', date: todayIso() });
      setPicked('');
      setReason('');
      setNote('');
    });
  };
  return (
    <div className={x.page}>
      <h1>المرتجعات</h1>
      <div className={x.split}>
        <section aria-label="طلبات الإرجاع">
          {returns.length === 0 && <Blank title="لا توجد مرتجعات" hint="سجّل المرتجع بعد تسليم الشحنة." />}
          {returns.map((r) => {
            const sh = list.find((v) => v.id === r.shipmentId);
            if (!sh) return null;
            const at = RET_FLOW.indexOf(r.status);
            return (
              <article key={r.id} className={x.return}>
                <div className={x.spread}>
                  <h2>{sh.to.name}</h2>
                  <Status tone={RET[r.status].tone}>{RET[r.status].label}</Status>
                </div>
                <p>
                  {r.reason}
                  {r.note && `: ${r.note}`}
                </p>
                <p className={x.hint}>
                  <Link className={x.track} to={route.href('shipment', sh.id)} go={() => route.go('shipment', sh.id)}>
                    <span className={x.num}>{sh.tracking}</span>
                  </Link>{' '}
                  سُجّل في {gDate(r.date)}
                </p>
                <p className={x.hint}>
                  المرحلة <span className={x.num}>{at + 1}</span> من <span className={x.num}>{RET_FLOW.length}</span>
                </p>
                <div className={x.row}>
                  {RET[r.status].next && (<button type="button" className={x.btn} onClick={() => onAdvance(r.id)}>{RET[r.status].next}</button>)}
                  {at > 0 && (<button type="button" className={x.textBtn} onClick={() => onBack(r.id)}>تراجع خطوة</button>)}
                  {r.status !== 'refunded' && (<button type="button" className={x.textBtn} onClick={() => onDrop(r.id)}>ألغِ المرتجع</button>)}
                </div>
              </article>
            );
          })}
        </section>
        <form className={x.panel} onSubmit={submit} noValidate>
          <h2>تسجيل مرتجع</h2>
          {eligible.length ? (
            <>
              <label className={x.field}>
                <span>الشحنة المسلّمة</span>
                <select className={x.input} value={picked} onChange={(e) => setPicked(e.target.value)} aria-invalid={!!errors.shipment}>
                  <option value="">اختر شحنة</option>
                  {eligible.map((sh) => (<option key={sh.id} value={sh.id}>{sh.to.name} - {sh.tracking}</option>))}
                </select>
                <Err id="tard-rs" text={errors.shipment} />
              </label>
              <label className={x.field}>
                <span>سبب الإرجاع</span>
                <select className={x.input} value={reason} onChange={(e) => setReason(e.target.value)} aria-invalid={!!errors.reason}>
                  <option value="">اختر السبب</option>
                  {REASONS.map((v) => (<option key={v}>{v}</option>))}
                </select>
                <Err id="tard-rr" text={errors.reason} />
              </label>
              <label className={x.field}>
                <span>ملاحظة (اختياري)</span>
                <textarea className={x.input} rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
              </label>
              <button type="submit" className={`${x.btn} ${x.primary}`} disabled={pending}>{pending ? 'جارٍ التسجيل…' : 'سجّل المرتجع'}</button>
            </>
          ) : (
            <p className={x.hint}>لا توجد شحنات مسلّمة بلا مرتجع حالياً.</p>
          )}
        </form>
      </div>
    </div>
  );
}

/* ───────── تسوية الدفع عند الاستلام ───────── */
function CarrierDue({ carrier, rows, held, route, onSettle }: { held: string[]; carrier: Carrier; rows: Shipment[]; route: Route; onSettle: (ids: string[], batch: Batch) => void }) {
  const [skip, setSkip] = useState<string[]>([]); const [received, setReceived] = useState('');
  const [note, setNote] = useState(''); const [errors, setErrors] = useState<Errors>({});
  const [pending, run] = usePending();
  const chosen = rows.filter((sh) => !skip.includes(sh.id));
  const expected = Math.round(chosen.reduce((a, sh) => a + remit(sh), 0) * 100) / 100;
  const paid = latin(received) === '' ? NaN : Number(latin(received));
  const diff = Number.isNaN(paid) ? null : Math.round((paid - expected) * 100) / 100;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next: Errors = {};
    if (!chosen.length) next.rows = 'حدد شحنة واحدة على الأقل';
    if (diff === null || paid < 0) next.received = 'أدخل المبلغ الوارد في كشف الناقل';
    else if (diff !== 0 && !note.trim()) next.note = 'أدخل سبب الفرق قبل الاعتماد';
    setErrors(next);
    if (Object.keys(next).length) return;
    run(() => {
      onSettle(
        chosen.map((sh) => sh.id),
        { id: uid(), carrier: carrier.id, date: todayIso(), count: chosen.length, expected, received: paid, note: note.trim() },
      );
      setReceived('');
      setNote('');
      setSkip([]);
    });
  };
  return (
    <form className={x.account} onSubmit={submit} noValidate>
      <div className={x.spread}>
        <h2>{carrier.name}</h2>
        <span className={x.hint}>رسوم التحصيل {money(carrier.codFee)} للطرد</span>
      </div>
      <div className={x.scroller}>
        <table className={`${x.grid} ${x.statement}`}>
          <thead>
            <tr>
              <th>الشحنة</th>
              <th>المحصّل</th>
              <th>رسوم التحصيل</th>
              <th>الصافي</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((sh) => (
              <tr key={sh.id}>
                <td data-label="الشحنة">
                  <span>
                    <label className={x.check}>
                      <input type="checkbox" checked={!skip.includes(sh.id)} onChange={() => setSkip((p) => (p.includes(sh.id) ? p.filter((v) => v !== sh.id) : [...p, sh.id]))} />
                      <span>
                        {sh.to.name}
                        {held.includes(sh.id) && <small>عليها مرتجع</small>}
                      </span>
                    </label>
                    <Link className={x.track} to={route.href('shipment', sh.id)} go={() => route.go('shipment', sh.id)}>
                      <span className={x.num}>{sh.tracking}</span>
                    </Link>
                  </span>
                </td>
                <td data-label="المحصّل" className={x.amount}>{money(sh.cod)}</td>
                <td data-label="رسوم التحصيل" className={x.amount}>{money(carrier.codFee)}</td>
                <td data-label="الصافي" className={x.amount}>{money(remit(sh))}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={3}>المتوقع من الناقل</td>
              <td data-label="المتوقع من الناقل" className={x.amount}>{money(expected)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <Err id="tard-rows" text={errors.rows} />
      <Field label={`المبلغ المستلم من ${carrier.name}`} value={received} set={setReceived} error={errors.received} inputMode="decimal" />
      {diff !== null && (
        <p className={diff === 0 ? x.match : x.mismatch} role="status">
          {diff === 0 ? 'المبلغ مطابق' : `${diff < 0 ? 'ناقص' : 'زائد'} ${money(Math.abs(diff))}`}
        </p>
      )}
      {diff !== null && diff !== 0 && <Field label="سبب الفرق" value={note} set={setNote} error={errors.note} />}
      <button type="submit" className={`${x.btn} ${x.primary}`} disabled={pending}>{pending ? 'جارٍ الاعتماد…' : 'اعتمد التسوية'}</button>
    </form>
  );
}

function Cod({ list, batches, returns, route, onSettle, onUndo }: { onUndo: (b: Batch) => void; list: Shipment[]; batches: Batch[]; returns: Return[]; route: Route; onSettle: (ids: string[], batch: Batch) => void }) {
  const open = list.filter((sh) => sh.cod > 0 && !sh.settled && !sh.cancelled && !returns.some((r) => r.shipmentId === sh.id && r.status === 'refunded'));
  const held = returns.map((r) => r.shipmentId);
  const due = open.filter((sh) => statusOf(sh) === 'delivered');
  const moving = open.filter((sh) => statusOf(sh) !== 'delivered');
  const sum = (rows: Shipment[]) => Math.round(rows.reduce((a, sh) => a + remit(sh), 0) * 100) / 100;
  return (
    <div className={x.page}>
      <h1>تسوية التحصيل</h1>
      <p className={x.balance}>
        لدى الناقلين صافٍ مستحق <strong>{money(sum(due))}</strong>
        {due.length > 0 && ` من ${ofParcels(due.length)}`}، وما لم يُسلَّم بعد <strong>{money(sum(moving))}</strong>
        {moving.length > 0 && ` في ${ofParcels(moving.length)}`}.
      </p>
      <div className={x.split}>
        <div className={x.stack}>
          {due.length === 0 && <Blank title="لا توجد مبالغ بانتظار التسوية" hint="تظهر شحنات التحصيل هنا بعد تسليمها." />}
          {CARRIERS.map((c) => {
            const rows = due.filter((sh) => sh.carrier === c.id);
            return rows.length ? <CarrierDue key={c.id} carrier={c} held={held} rows={rows} route={route} onSettle={onSettle} /> : null;
          })}
        </div>
        <section className={x.panel} aria-label="التسويات السابقة">
          <h2>التسويات السابقة</h2>
          {batches.length === 0 && <p className={x.hint}>لم تُعتمد أي تسوية بعد.</p>}
          {batches.map((b) => (
            <div key={b.id} className={x.batch}>
              <div className={x.spread}>
                <strong>{carrierOf(b.carrier).name}</strong>
                <strong>{money(b.received)}</strong>
              </div>
              <small>
                {gDate(b.date)}، {parcels(b.count)}
              </small>
              <small>{b.received === b.expected ? 'مطابقة' : `بفرق ${money(Math.abs(b.received - b.expected))}: ${b.note}`}</small>
              <button type="button" className={x.textBtn} onClick={() => onUndo(b)}>تراجع عن التسوية</button>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}

/* ───────── بيانات المتجر ───────── */
function StoreDialog({ store, onClose, onSave }: { store: Store; onClose: () => void; onSave: (v: Store) => void }) {
  const [v, setV] = useState(store); const [errors, setErrors] = useState<Errors>({});
  const set = (k: keyof Store) => (value: string) => setV((p) => ({ ...p, [k]: value }));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next: Errors = {};
    const phone = mobile(v.phone);
    if (v.name.trim().length < 2) next.name = 'أدخل اسم المتجر';
    if (!v.district.trim()) next.district = 'أدخل الحي';
    if (!PHONE_RE.test(phone)) next.phone = PHONE_ERR;
    setErrors(next);
    if (!Object.keys(next).length) onSave({ name: v.name.trim(), city: v.city, district: v.district.trim(), phone });
  };
  return (
    <Dialog title="بيانات المتجر" onClose={onClose}>
      <form className={x.stack} onSubmit={submit} noValidate>
        <Field label="اسم المتجر" value={v.name} set={set('name')} error={errors.name} />
        <label className={x.field}>
          <span>المدينة</span>
          <select className={x.input} value={v.city} onChange={(e) => set('city')(e.target.value)}>
            {CITIES.map((c) => (<option key={c}>{c}</option>))}
          </select>
        </label>
        <Field label="الحي" value={v.district} set={set('district')} error={errors.district} />
        <Field label="رقم الجوال" value={v.phone} set={set('phone')} error={errors.phone} inputMode="tel" placeholder="05xxxxxxxx" />
        <div className={x.row}>
          <button type="submit" className={`${x.btn} ${x.primary}`}>احفظ البيانات</button>
          <button type="button" className={x.btn} onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Dialog>
  );
}

/* ───────── التطبيق ───────── */
const NAV: { id: Page; label: string }[] = [
  { id: 'new', label: 'شحنة جديدة' },
  { id: 'shipments', label: 'الشحنات' },
  { id: 'returns', label: 'المرتجعات' },
  { id: 'cod', label: 'التحصيل' },
];
const TITLES: Record<Page, string> = { new: 'شحنة جديدة', shipments: 'الشحنات', shipment: 'تتبع الشحنة', returns: 'المرتجعات', cod: 'تسوية التحصيل' };

export default function Tard() {
  const route = useRoute<Page>('tard', PAGES, 'new');
  const { page, param, go, href } = route;
  useTitle(`${TITLES[page]} | طرد`);
  const [addresses, setAddresses] = usePersisted<Address[]>('tard:addresses2', SEED_ADDRESSES);
  const [list, setList] = usePersisted<Shipment[]>('tard:shipments2', seedShipments);
  const [returns, setReturns] = usePersisted<Return[]>('tard:returns2', seedReturns);
  const [batches, setBatches] = usePersisted<Batch[]>('tard:batches2', seedBatches);
  const [toast, say] = useToast();
  const [store, setStore] = usePersisted<Store>('tard:store', STORE);
  const [editing, setEditing] = useState<Address | 'new' | null>(null); const [storeOpen, setStoreOpen] = useState(false);
  const [ask, setAsk] = useState<{ title: string; body: string; yes: string; act: () => void } | null>(null);
  const [epoch, setEpoch] = useState(0); // remounts the page after the sample records are cleared
  const setCancelled = (id: string, cancelled: boolean) => setList((p) => p.map((v) => (v.id === id ? { ...v, cancelled } : v)));
  useStartBlank(() => {
    // drop the seeded records and keep whatever the visitor added or edited
    const seededShipments = new Set(SEED_ROWS.map((r) => r[0]));
    const seededReturns = new Set(seedReturns().map((r) => r.id));
    const own = list.filter((sh) => !seededShipments.has(sh.id));
    const ownIds = new Set(own.map((sh) => sh.id));
    const settled = new Set(own.map((sh) => sh.settled));
    setAddresses((p) => p.filter((a) => !SEED_ADDRESSES.some((s) => JSON.stringify(s) === JSON.stringify(a))));
    setList(own);
    setReturns((p) => p.filter((r) => !seededReturns.has(r.id) && ownIds.has(r.shipmentId)));
    setBatches((p) => p.filter((b) => settled.has(b.id)));
    setStoreOpen(false);
    setEditing(null);
    setAsk(null);
    setEpoch((n) => n + 1);
    go('new');
    say('أصبحت القوائم فارغة');
  });

  const current = list.find((sh) => sh.id === param);
  const badParam = !!param && (page === 'shipment' || page === 'returns') && !current;

  const advance = (id: string) => {
    const sh = list.find((v) => v.id === id);
    if (!sh || sh.cancelled) return;
    const next = FLOW[FLOW.indexOf(statusOf(sh)) + 1];
    if (!next) return;
    setList((p) => p.map((v) => (v.id === id ? { ...v, events: [...v.events, { status: next, date: todayIso(), time: new Date().toTimeString().slice(0, 5) }] } : v)));
    say(`تحديث التتبع: ${STATUS[next].label}`);
  };

  let body;
  if (badParam || (page === 'shipment' && !current)) body = <Missing route={route} />;
  else if (page === 'shipments') body = <Shipments list={list} route={route} />;
  else if (page === 'shipment' && current)
    body = <Detail key={current.id} sh={current} store={store} onRestore={() => { setCancelled(current.id, false); say('أُعيدت الشحنة'); }} hasReturn={returns.some((r) => r.shipmentId === current.id)} route={route} onAdvance={() => advance(current.id)} onCancel={() => setAsk({ title: 'إلغاء الشحنة؟', body: 'لن يستلم الناقل هذا الطرد. تبقى الشحنة في قائمة الملغاة.', yes: 'ألغِ الشحنة', act: () => { setCancelled(current.id, true); say('أُلغيت الشحنة'); } })} say={say} />;
  else if (page === 'returns')
    body = (
      <Returns
        key={param}
        returns={returns}
        list={list}
        preset={param}
        onBack={(id) => setReturns((p) => p.map((r) => (r.id === id ? { ...r, status: RET_FLOW[Math.max(RET_FLOW.indexOf(r.status) - 1, 0)] } : r)))}
        onDrop={(id) => setAsk({ title: 'إلغاء المرتجع؟', body: 'يُحذف طلب الإرجاع ويمكن تسجيله من جديد.', yes: 'ألغِ المرتجع', act: () => setReturns((p) => p.filter((r) => r.id !== id)) })}
        route={route}
        onCreate={(r) => {
          setReturns((p) => [r, ...p]);
          say('سُجّل المرتجع');
          if (param) go('returns');
        }}
        onAdvance={(id) => {
          setReturns((p) => p.map((r) => (r.id === id ? { ...r, status: RET_FLOW[Math.min(RET_FLOW.indexOf(r.status) + 1, RET_FLOW.length - 1)] } : r)));
          say('حُدّثت حالة المرتجع');
        }}
      />
    );
  else if (page === 'cod')
    body = (
      <Cod
        list={list}
        batches={batches}
        returns={returns}
        route={route}
        onUndo={(b) =>
          setAsk({
            title: 'التراجع عن التسوية؟',
            body: `تعود شحنات تسوية ${carrierOf(b.carrier).name} إلى المبالغ المستحقة.`,
            yes: 'تراجع عن التسوية',
            act: () => {
              setList((p) => p.map((sh) => (sh.settled === b.id ? { ...sh, settled: undefined } : sh)));
              setBatches((p) => p.filter((v) => v.id !== b.id));
            },
          })
        }
        onSettle={(ids, batch) => {
          setList((p) => p.map((sh) => (ids.includes(sh.id) ? { ...sh, settled: batch.id } : sh)));
          setBatches((p) => [batch, ...p]);
          say(`اعتُمدت تسوية ${carrierOf(batch.carrier).name}`);
        }}
      />
    );
  else
    body = (
      <NewShipment
        addresses={addresses}
        store={store}
        onAddress={() => setEditing('new')}
        onEdit={setEditing}
        onDelete={(a) => setAsk({ title: 'حذف العنوان؟', body: `يُحذف عنوان ${a.name} من الدفتر. البوالص الصادرة لا تتغير.`, yes: 'احذف العنوان', act: () => setAddresses((p) => p.filter((v) => v.id !== a.id)) })}
        onIssue={(sh) => {
          setList((p) => [sh, ...p]);
          say('صدرت البوليصة');
          go('shipment', sh.id);
        }}
      />
    );

  return (
    <div className={x.theme}>
      <header className={x.header}>
        <Link className={x.brand} to={href('new')} go={() => go('new')}>طرد</Link>
        <nav aria-label="أقسام المنصة">
          {NAV.map((n) => (
            <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={page === n.id || (page === 'shipment' && n.id === 'shipments')}>
              {n.label}
            </Link>
          ))}
        </nav>
        <button type="button" className={x.store} onClick={() => setStoreOpen(true)} aria-haspopup="dialog">{store.name}</button>
      </header>
      <main key={`${page}/${param}/${epoch}`} className={x.main}>{body}</main>
      {editing && (
        <AddressDialog
          initial={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
          onSave={(a) => {
            setAddresses((p) => (p.some((v) => v.id === a.id) ? p.map((v) => (v.id === a.id ? a : v)) : [a, ...p]));
            setEditing(null);
            say('حُفظ العنوان في الدفتر');
          }}
        />
      )}
      {storeOpen && !ask && (
        <StoreDialog
          store={store}
          onClose={() => setStoreOpen(false)}
          onSave={(v) => {
            setStore(v);
            setStoreOpen(false);
            say('حُفظت بيانات المتجر');
          }}
        />
      )}
      {ask && (
        <Dialog title={ask.title} onClose={() => setAsk(null)}>
          <p>{ask.body}</p>
          <div className={x.row}>
            <button
              type="button"
              className={`${x.btn} ${x.danger}`}
              onClick={() => {
                ask.act();
                setAsk(null);
              }}
            >
              {ask.yes}
            </button>
            <button type="button" className={x.btn} onClick={() => setAsk(null)}>رجوع</button>
          </div>
        </Dialog>
      )}
      <div className={x.toastHost}>
        <Toast toast={toast} />
      </div>
    </div>
  );
}
