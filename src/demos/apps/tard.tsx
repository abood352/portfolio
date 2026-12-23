import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import '@fontsource/noto-kufi-arabic/700.css';
import { useId, useState, type FormEvent } from 'react';
import { arCount, Empty, gDate, sar, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, s, Tag, Toast, type Tone } from '../ui';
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

const STORE = { name: 'متجر رواق للهدايا', city: 'الرياض', district: 'حي الملقا', phone: '0550001200' };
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

const STATUS: Record<Status, { label: string; tone: Tone; icon: IconName; text: string }> = {
  created: { label: 'بانتظار الاستلام', tone: 'warn', icon: 'doc', text: 'صدرت البوليصة من المتجر' },
  picked: { label: 'استلمها الناقل', tone: 'info', icon: 'inbox', text: 'استلم المندوب الطرد من المتجر' },
  transit: { label: 'في الطريق', tone: 'info', icon: 'truck', text: 'غادر الطرد مركز الفرز' },
  out: { label: 'خرجت للتوصيل', tone: 'info', icon: 'pin', text: 'الطرد مع مندوب التوصيل' },
  delivered: { label: 'تم التسليم', tone: 'ok', icon: 'check', text: 'استلم العميل الطرد' },
};
const FLOW: Status[] = ['created', 'picked', 'transit', 'out', 'delivered'];
const statusOf = (sh: Shipment) => sh.events[sh.events.length - 1].status;

const RET: Record<ReturnStatus, { label: string; tone: Tone; next?: string }> = {
  requested: { label: 'طلب جديد', tone: 'warn', next: 'جدولة استلام من العميل' },
  pickup: { label: 'الاستلام مجدول', tone: 'info', next: 'تأكيد وصوله للمتجر' },
  received: { label: 'وصل للمتجر', tone: 'info', next: 'تأكيد رد المبلغ' },
  refunded: { label: 'رُدّ المبلغ', tone: 'ok' },
};
const RET_FLOW: ReturnStatus[] = ['requested', 'pickup', 'received', 'refunded'];

const SEED_ADDRESSES: Address[] = [
  { id: 'a1', name: 'نورة القحطاني', phone: '0551234876', city: 'جدة', district: 'حي الروضة', street: 'شارع الأمل 14' },
  { id: 'a2', name: 'فيصل الدوسري', phone: '0539087214', city: 'الدمام', district: 'حي الشاطئ', street: 'شارع النخيل 8' },
  { id: 'a3', name: 'ريم العتيبي', phone: '0504412390', city: 'الرياض', district: 'حي الياسمين', street: 'طريق الندى 31' },
  { id: 'a4', name: 'سلطان الشهري', phone: '0567783120', city: 'أبها', district: 'حي المنسك', street: 'شارع السحاب 5' },
  { id: 'a5', name: 'هند الحربي', phone: '0582204467', city: 'المدينة المنورة', district: 'حي العزيزية', street: 'شارع الورد 22' },
];

function seedShipments(): Shipment[] {
  const today = todayIso();
  const rows: [string, number, string, number, number, string, number, string?][] = [
    // id, address, carrier, weight, cod, contents, reached step, settled
    ['s1008', 2, 'sahm', 1.2, 245, 'صندوق هدية عطرية', 0],
    ['s1007', 0, 'nawras', 3, 0, 'طقم أكواب خزفية', 2],
    ['s1006', 3, 'qafila', 8.5, 610, 'مصباح طاولة نحاسي', 3],
    ['s1005', 1, 'sahm', 0.8, 180, 'دفاتر جلدية', 4],
    ['s1004', 4, 'qafila', 5, 420, 'سلة قهوة ودلة', 4],
    ['s1003', 0, 'nawras', 2.4, 355, 'مبخرة خشبية', 4],
    ['s1002', 2, 'barq', 1, 0, 'بطاقات ومغلفات', 4],
    ['s1001', 1, 'sahm', 2, 290, 'إطار صور محفور', 4, 'b1'],
  ];
  return rows.map(([id, a, carrier, weight, cod, contents, step, settled], i) => {
    const start = addDays(today, -Math.min(i + (step > 0 ? 2 : 0), 10));
    const to = SEED_ADDRESSES[a];
    return {
      id,
      tracking: `${carrierOf(carrier).code}${7204100 + Number(id.slice(1)) * 37}`,
      to,
      carrier,
      weight,
      billed: weight,
      cost: rate(carrierOf(carrier), weight, to.city, cod > 0),
      cod,
      contents,
      settled,
      events: FLOW.slice(0, step + 1).map((status, k) => {
        const d = addDays(start, k);
        return { status, date: d > today ? today : d, time: ['10:15', '14:40', '08:05', '09:30', '13:20'][k] };
      }),
    };
  });
}

const seedReturns = (): Return[] => [
  { id: 'r1', shipmentId: 's1002', reason: REASONS[2], note: '', status: 'pickup', date: addDays(todayIso(), -1) },
];
const seedBatches = (): Batch[] => [
  { id: 'b1', carrier: 'sahm', date: addDays(todayIso(), -3), count: 1, expected: 278, received: 278, note: '' },
];

function rate(c: Carrier, billed: number, city: string, cod: boolean) {
  const zone = city === STORE.city ? 1 : 1.25;
  const net = (c.base + c.perKg * Math.max(0, Math.ceil(billed) - 1)) * zone + (cod ? c.codFee : 0);
  return Math.round(net * 1.15 * 100) / 100;
}
const remit = (sh: Shipment) => sh.cod - carrierOf(sh.carrier).codFee;
const money = (n: number) => sar(n, Number.isInteger(n) ? 0 : 2);
const parcels = (n: number) => (n === 0 ? 'لا طرود' : arCount(n, 'طرد واحد', 'طردان', 'طرود', 'طرداً'));

/* ───────── البوليصة: العنصر المميّز ───────── */
const WIDTHS = ['2122', '2221', '1213', '1312', '2131', '3112', '1132', '3211', '1231', '2311'];

function Barcode({ value }: { value: string }) {
  const code = `25${[...value].map((ch) => WIDTHS[ch.charCodeAt(0) % 10]).join('')}52`;
  let at = 0;
  const bars: { x: number; w: number }[] = [];
  [...code].forEach((d, i) => {
    const w = Number(d);
    if (i % 2 === 0) bars.push({ x: at, w });
    at += w;
  });
  return (
    <svg className={x.barcode} viewBox={`0 0 ${at} 40`} preserveAspectRatio="none" role="img" aria-label={`رمز شريطي لرقم التتبع ${value}`}>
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

function Label({ data }: { data: LabelData }) {
  const { to, carrier, tracking, billed, cod, contents } = data;
  return (
    <figure className={x.label} aria-label="معاينة بوليصة الشحن">
      <div className={x.labelTop}>
        <strong>{carrier?.name ?? 'اختر الناقل'}</strong>
        <span>{carrier ? `التسليم خلال ${carrier.days[0]} - ${carrier.days[1]} أيام` : 'لم يحدد بعد'}</span>
      </div>
      <div className={x.route}>
        <div>
          <small>من</small>
          <b>{STORE.city}</b>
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
            <span className={s.num}>{to.phone}</span>
          </>
        )}
      </div>
      <div className={x.party}>
        <small>المرسل</small>
        <span>
          {STORE.name}، {STORE.district}
        </span>
      </div>
      <dl className={x.facts}>
        <div>
          <dt>الوزن المحتسب</dt>
          <dd>
            <span className={s.num}>{billed > 0 ? billed : 0}</span> كغ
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
        <Barcode value={tracking} />
        <span className={s.num}>{tracking}</span>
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
const EMPTY_DRAFT: Draft = { to: 'a1', weight: '2', l: '30', w: '22', h: '15', contents: 'صندوق هدية', cod: false, amount: '', carrier: '' };

type Errors = Partial<Record<string, string>>;
const Err = ({ id, text }: { id: string; text?: string }) =>
  text ? (
    <em className={x.error} id={id}>{text}</em>
  ) : null;

function Field({ label, value, set, error, ...rest }: { label: string; value: string; set: (v: string) => void; error?: string; inputMode?: 'decimal' | 'tel'; placeholder?: string }) {
  const id = useId();
  return (
    <label className={s.field}>
      <span>{label}</span>
      <input className={s.input} value={value} onChange={(e) => set(e.target.value)} aria-invalid={!!error} aria-describedby={error ? id : undefined} {...rest} />
      <Err id={id} text={error} />
    </label>
  );
}

function AddressDialog({ onClose, onSave }: { onClose: () => void; onSave: (a: Address) => void }) {
  const [a, setA] = useState<Address>({ id: '', name: '', phone: '', city: CITIES[0], district: '', street: '' }); const [errors, setErrors] = useState<Errors>({});
  const set = (k: keyof Address) => (v: string) => setA((p) => ({ ...p, [k]: v }));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next: Errors = {};
    if (a.name.trim().length < 3) next.name = 'اكتب اسم المستلم كاملاً';
    if (!/^05\d{8}$/.test(a.phone)) next.phone = 'رقم جوال من 10 أرقام يبدأ بـ 05';
    if (!a.district.trim()) next.district = 'الحي مطلوب';
    if (!a.street.trim()) next.street = 'الشارع ورقم المبنى مطلوبان';
    setErrors(next);
    if (Object.keys(next).length === 0) onSave({ ...a, id: uid() });
  };
  return (
    <Dialog title="عنوان جديد" onClose={onClose}>
      <form className={s.stack} onSubmit={submit} noValidate>
        <Field label="اسم المستلم" value={a.name} set={set('name')} error={errors.name} />
        <Field label="رقم الجوال" value={a.phone} set={set('phone')} error={errors.phone} inputMode="tel" placeholder="05xxxxxxxx" />
        <label className={s.field}>
          <span>المدينة</span>
          <select className={s.input} value={a.city} onChange={(e) => set('city')(e.target.value)}>
            {CITIES.map((c) => (<option key={c}>{c}</option>))}
          </select>
        </label>
        <Field label="الحي" value={a.district} set={set('district')} error={errors.district} />
        <Field label="الشارع ورقم المبنى" value={a.street} set={set('street')} error={errors.street} />
        <div className={s.row}>
          <button type="submit" className={s.btnPrimary}>حفظ العنوان</button>
          <button type="button" className={s.btn} onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Dialog>
  );
}

function NewShipment({ addresses, onAddress, onIssue }: { addresses: Address[]; onAddress: () => void; onIssue: (sh: Shipment) => void }) {
  const [d, setD] = usePersisted<Draft>('tard:draft', EMPTY_DRAFT);
  const [query, setQuery] = useState(''); const [errors, setErrors] = useState<Errors>({});
  const [pending, run] = usePending();
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((p) => ({ ...p, [k]: v }));

  const to = addresses.find((a) => a.id === d.to);
  const num = (v: string) => (Number(v) > 0 ? Number(v) : 0);
  const volumetric = (num(d.l) * num(d.w) * num(d.h)) / 5000;
  const billed = Math.round(Math.max(num(d.weight), volumetric) * 10) / 10;
  const cod = d.cod ? num(d.amount) : 0;
  const ready = !!to && num(d.weight) > 0 && volumetric > 0;
  const quotes = CARRIERS.map((c) => ({ c, price: rate(c, billed, to?.city ?? '', d.cod), fits: billed <= c.maxKg }));
  const fitting = quotes.filter((q) => q.fits);
  const cheapest = Math.min(...fitting.map((q) => q.price));
  const fastest = Math.min(...fitting.map((q) => q.c.days[1]));
  const chosen = ready ? fitting.find((q) => q.c.id === d.carrier) : undefined;
  const found = addresses.filter((a) => `${a.name} ${a.city} ${a.phone}`.includes(query.trim()));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next: Errors = {};
    if (!to) next.to = 'اختر المستلم من دفتر العناوين';
    if (!num(d.weight)) next.weight = 'أدخل وزناً أكبر من صفر';
    if (!num(d.l)) next.l = 'أدخل الطول';
    if (!num(d.w)) next.w = 'أدخل العرض';
    if (!num(d.h)) next.h = 'أدخل الارتفاع';
    if (!d.contents.trim()) next.contents = 'صف محتوى الطرد';
    if (d.cod && (cod < 20 || cod > 5000)) next.amount = 'المبلغ بين 20 و5,000 ر.س';
    if (!chosen) next.carrier = 'اختر ناقلاً يناسب وزن الطرد';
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
          <legend>إلى من؟</legend>
          <div className={s.row}>
            <label className={`${s.field} ${s.grow}`}>
              <span>ابحث في دفتر العناوين</span>
              <input className={s.input} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="الاسم أو المدينة أو الجوال" />
            </label>
            <button type="button" className={`${s.btn} ${x.alignEnd}`} onClick={onAddress}>
              <Icon name="plus" />
              عنوان جديد
            </button>
          </div>
          {found.length ? (
            <div className={x.book}>
              {found.map((a) => (
                <button type="button" key={a.id} className={x.addr} aria-pressed={d.to === a.id} onClick={() => set('to', a.id)}>
                  <Icon name={d.to === a.id ? 'check' : 'pin'} />
                  <span>
                    <strong>{a.name}</strong>
                    <small>
                      {a.city}، {a.district}
                    </small>
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <Empty
              icon="search"
              title="لا يوجد عنوان مطابق"
              action={
                <button type="button" className={s.btn} onClick={() => setQuery('')}>مسح البحث</button>
              }
            />
          )}
          <Err id="tard-to" text={errors.to} />
        </fieldset>

        <fieldset className={x.block}>
          <legend>ما الذي ترسله؟</legend>
          <div className={x.dims}>
            <Field label="الوزن (كغ)" value={d.weight} set={(v) => set('weight', v)} error={errors.weight} inputMode="decimal" />
            <Field label="الطول (سم)" value={d.l} set={(v) => set('l', v)} error={errors.l} inputMode="decimal" />
            <Field label="العرض (سم)" value={d.w} set={(v) => set('w', v)} error={errors.w} inputMode="decimal" />
            <Field label="الارتفاع (سم)" value={d.h} set={(v) => set('h', v)} error={errors.h} inputMode="decimal" />
          </div>
          <p className={x.hint}>
            الوزن الحجمي <span className={s.num}>{volumetric.toFixed(1)}</span> كغ. يحتسب الناقل الأكبر بين الوزنين:{' '}
            <b>
              <span className={s.num}>{billed}</span> كغ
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
          <legend>مع من ترسله؟</legend>
          {ready ? (
            <div className={x.quotes}>
              {quotes.map(({ c, price, fits }) => (
                <label key={c.id} className={`${x.quote} ${chosen?.c.id === c.id ? x.quoteOn : ''} ${fits ? '' : x.quoteOff}`}>
                  <input type="radio" name="tard-carrier" checked={d.carrier === c.id && fits} disabled={!fits} onChange={() => set('carrier', c.id)} />
                  <span className={s.grow}>
                    <strong>{c.name}</strong>
                    <small>{fits ? `من ${c.days[0]} إلى ${c.days[1]} أيام` : `لا يقبل أكثر من ${c.maxKg} كغ`}</small>
                  </span>
                  {fits && price === cheapest && <Tag t="ok">الأوفر</Tag>}
                  {fits && c.days[1] === fastest && <Tag t="info">الأسرع</Tag>}
                  {fits && <b className={x.price}>{money(price)}</b>}
                </label>
              ))}
            </div>
          ) : (
            <p className={x.hint}>اختر المستلم وأدخل الوزن والأبعاد لتظهر أسعار الناقلين.</p>
          )}
          <Err id="tard-carrier" text={errors.carrier} />
        </fieldset>
      </div>

      <aside className={x.table} aria-label="البوليصة والتكلفة">
        <Label data={{ to: to ?? {}, carrier: chosen?.c, tracking: `${chosen?.c.code ?? 'TRD'}0000000`, billed, cod, contents: d.contents }} />
        <div className={x.issue}>
          <p>
            تكلفة الشحن شاملة الضريبة 15%
            <strong>{chosen ? money(chosen.price) : 'اختر ناقلاً'}</strong>
          </p>
          <button type="submit" className={`${s.btnPrimary} ${x.amber}`} disabled={pending}>
            <Icon name="printer" />
            {pending ? 'جارٍ إصدار البوليصة…' : 'إصدار البوليصة'}
          </button>
        </div>
      </aside>
    </form>
  );
}

/* ───────── قائمة الشحنات ───────── */
type Route = ReturnType<typeof useRoute<Page>>;
type Filter = 'all' | 'waiting' | 'moving' | 'delivered';
const FILTERS: [Filter, string, (st: Status) => boolean][] = [
  ['all', 'الكل', () => true],
  ['waiting', 'بانتظار الاستلام', (st) => st === 'created'],
  ['moving', 'في الطريق', (st) => st === 'picked' || st === 'transit' || st === 'out'],
  ['delivered', 'المسلّمة', (st) => st === 'delivered'],
];

function Shipments({ list, route }: { list: Shipment[]; route: Route }) {
  const [filter, setFilter] = useState<Filter>('all'); const [query, setQuery] = useState('');
  const test = FILTERS.find((f) => f[0] === filter)![2];
  const q = query.trim().toLowerCase();
  const rows = list.filter((sh) => test(statusOf(sh)) && `${sh.tracking} ${sh.to.name} ${sh.to.city}`.toLowerCase().includes(q));
  return (
    <div className={x.page}>
      <h1>الشحنات</h1>
      <div className={x.tools}>
        <div className={x.chips}>
          {FILTERS.map(([id, label, f]) => (
            <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}>
              {label}
              <span className={s.num}>{list.filter((sh) => f(statusOf(sh))).length}</span>
            </button>
          ))}
        </div>
        <label className={`${s.field} ${x.search}`}>
          <span>بحث</span>
          <input className={s.input} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="رقم التتبع أو المستلم أو المدينة" />
        </label>
      </div>
      {rows.length ? (
        <div className={x.scroller}>
          <table className={x.grid}>
            <thead>
              <tr>
                <th>رقم التتبع</th>
                <th>المستلم</th>
                <th>الناقل</th>
                <th>التحصيل</th>
                <th>الحالة</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((sh) => {
                const st = STATUS[statusOf(sh)];
                return (
                  <tr key={sh.id}>
                    <td data-label="رقم التتبع">
                      <Link className={x.track} to={route.href('shipment', sh.id)} go={() => route.go('shipment', sh.id)}>
                        <Icon name="barcode" />
                        <span className={s.num}>{sh.tracking}</span>
                      </Link>
                    </td>
                    <td data-label="المستلم">
                      <span>
                        {sh.to.name}{' '}
                        <small>{sh.to.city}</small>
                      </span>
                    </td>
                    <td data-label="الناقل">{carrierOf(sh.carrier).name}</td>
                    <td data-label="التحصيل">{sh.cod ? money(sh.cod) : 'مدفوع مسبقاً'}</td>
                    <td data-label="الحالة">
                      <Tag t={st.tone}><Icon name={st.icon} size={14} /> {st.label}</Tag>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty
          icon="search"
          title="لا توجد شحنات مطابقة"
          hint="جرّب رقم تتبع آخر أو اعرض كل الحالات."
          action={
            <button
              type="button"
              className={s.btn}
              onClick={() => {
                setQuery('');
                setFilter('all');
              }}
            >
              مسح البحث والتصفية
            </button>
          }
        />
      )}
    </div>
  );
}

/* ───────── تفاصيل الشحنة والتتبع ───────── */
function Missing({ title, route }: { title: string; route: Route }) {
  return (
    <div className={x.page}>
      <h1>{title}</h1>
      <Empty
        icon="alert"
        title="ربما أُلغيت الشحنة أو أن الرابط غير صحيح"
        action={
          <Link className={s.btnPrimary} to={route.href('shipments')} go={() => route.go('shipments')}>العودة إلى الشحنات</Link>
        }
      />
    </div>
  );
}

function Detail({ sh, hasReturn, route, onAdvance, onCancel, say }: { sh: Shipment; hasReturn: boolean; route: Route; onAdvance: () => void; onCancel: () => void; say: (t: string, tone?: 'ok' | 'err') => void }) {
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
          شحنة <span className={s.num}>{sh.tracking}</span>
        </h1>
        <div className={s.row}>
          <Tag t={STATUS[now].tone}>{STATUS[now].label}</Tag>
          <button type="button" className={s.btn} onClick={copy}>
            <Icon name="copy" />
            نسخ رقم التتبع
          </button>
        </div>
        <ol className={x.timeline} aria-label="مراحل التتبع">
          {FLOW.map((st, i) => {
            const ev = sh.events.find((e) => e.status === st);
            return (
              <li key={st} className={ev ? (i === step ? x.current : x.done) : undefined} aria-current={i === step ? 'step' : undefined}>
                <i>
                  <Icon name={STATUS[st].icon} size={16} />
                </i>
                <div>
                  <strong>{STATUS[st].text}</strong>
                  <small>
                    {ev ? (
                      <>
                        {gDate(ev.date)}، الساعة <span className={s.num}>{ev.time}</span>
                      </>
                    ) : (
                      'لم تتم بعد'
                    )}
                  </small>
                </div>
              </li>
            );
          })}
        </ol>
        <div className={s.row}>
          {now !== 'delivered' && (
            <button type="button" className={s.btnPrimary} onClick={onAdvance}>
              <Icon name="play" />
              محاكاة التحديث التالي
            </button>
          )}
          {now === 'created' && (<button type="button" className={s.btnDanger} onClick={onCancel}>إلغاء الشحنة</button>)}
          {now === 'delivered' && (
            <Link className={s.btn} to={route.href('returns', hasReturn ? undefined : sh.id)} go={() => route.go('returns', hasReturn ? undefined : sh.id)}>
              <Icon name="refresh" />
              {hasReturn ? 'متابعة المرتجع' : 'طلب مرتجع'}
            </Link>
          )}
        </div>
        <p className={x.hint}>
          تكلفة الشحن {money(sh.cost)} شاملة الضريبة.
          {sh.cod > 0 && (sh.settled ? ' سُوّي مبلغ التحصيل.' : ` صافي التحصيل المستحق للمتجر ${money(remit(sh))}.`)}
        </p>
      </div>
      <aside className={x.table} aria-label="البوليصة"><Label data={{ to: sh.to, carrier, tracking: sh.tracking, billed: sh.billed, cod: sh.cod, contents: sh.contents }} /></aside>
    </div>
  );
}

/* ───────── المرتجعات ───────── */
function Returns({ returns, list, preset, route, onCreate, onAdvance }: { returns: Return[]; list: Shipment[]; preset: string; route: Route; onCreate: (r: Return) => void; onAdvance: (id: string) => void }) {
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
        <section aria-label="طلبات الإرجاع" className={s.stack}>
          {returns.length === 0 && <Empty icon="refresh" title="لا توجد مرتجعات" hint="عند طلب العميل إرجاع طرد مسلّم، سجّله من النموذج المجاور." />}
          {returns.map((r) => {
            const sh = list.find((v) => v.id === r.shipmentId);
            if (!sh) return null;
            const at = RET_FLOW.indexOf(r.status);
            return (
              <article key={r.id} className={x.return}>
                <div className={s.spread}>
                  <h2>{sh.to.name}</h2>
                  <Tag t={RET[r.status].tone}>{RET[r.status].label}</Tag>
                </div>
                <p>
                  {r.reason}
                  {r.note && `: ${r.note}`}
                </p>
                <p className={x.hint}>
                  <Link className={x.track} to={route.href('shipment', sh.id)} go={() => route.go('shipment', sh.id)}>
                    <span className={s.num}>{sh.tracking}</span>
                  </Link>{' '}
                  سُجّل في {gDate(r.date)}
                </p>
                <div className={x.steps} role="img" aria-label={`المرحلة ${at + 1} من ${RET_FLOW.length}: ${RET[r.status].label}`}>
                  {RET_FLOW.map((st, i) => (<i key={st} className={i <= at ? x.filled : undefined} />))}
                </div>
                {RET[r.status].next && (<button type="button" className={s.btn} onClick={() => onAdvance(r.id)}>{RET[r.status].next}</button>)}
              </article>
            );
          })}
        </section>
        <form className={x.panel} onSubmit={submit} noValidate>
          <h2>تسجيل مرتجع</h2>
          {eligible.length ? (
            <>
              <label className={s.field}>
                <span>الشحنة المسلّمة</span>
                <select className={s.input} value={picked} onChange={(e) => setPicked(e.target.value)} aria-invalid={!!errors.shipment}>
                  <option value="">اختر شحنة</option>
                  {eligible.map((sh) => (<option key={sh.id} value={sh.id}>{sh.to.name} - {sh.tracking}</option>))}
                </select>
                <Err id="tard-rs" text={errors.shipment} />
              </label>
              <label className={s.field}>
                <span>سبب الإرجاع</span>
                <select className={s.input} value={reason} onChange={(e) => setReason(e.target.value)} aria-invalid={!!errors.reason}>
                  <option value="">اختر السبب</option>
                  {REASONS.map((v) => (<option key={v}>{v}</option>))}
                </select>
                <Err id="tard-rr" text={errors.reason} />
              </label>
              <label className={s.field}>
                <span>ملاحظة (اختياري)</span>
                <textarea className={s.input} rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
              </label>
              <button type="submit" className={s.btnPrimary} disabled={pending}>{pending ? 'جارٍ التسجيل…' : 'تسجيل المرتجع'}</button>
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
function CarrierDue({ carrier, rows, route, onSettle }: { carrier: Carrier; rows: Shipment[]; route: Route; onSettle: (ids: string[], batch: Batch) => void }) {
  const [skip, setSkip] = useState<string[]>([]); const [received, setReceived] = useState('');
  const [note, setNote] = useState(''); const [errors, setErrors] = useState<Errors>({});
  const [pending, run] = usePending();
  const chosen = rows.filter((sh) => !skip.includes(sh.id));
  const expected = Math.round(chosen.reduce((a, sh) => a + remit(sh), 0) * 100) / 100;
  const diff = received.trim() === '' || Number.isNaN(Number(received)) ? null : Math.round((Number(received) - expected) * 100) / 100;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next: Errors = {};
    if (!chosen.length) next.rows = 'حدد شحنة واحدة على الأقل';
    if (diff === null || Number(received) < 0) next.received = 'أدخل المبلغ الوارد في كشف الناقل';
    else if (diff !== 0 && !note.trim()) next.note = 'يوجد فرق، اكتب سببه قبل الاعتماد';
    setErrors(next);
    if (Object.keys(next).length) return;
    run(() => {
      onSettle(
        chosen.map((sh) => sh.id),
        { id: uid(), carrier: carrier.id, date: todayIso(), count: chosen.length, expected, received: Number(received), note: note.trim() },
      );
      setReceived('');
      setNote('');
      setSkip([]);
    });
  };
  return (
    <form className={x.panel} onSubmit={submit} noValidate>
      <div className={s.spread}>
        <h2>{carrier.name}</h2>
        <span className={x.hint}>رسوم التحصيل {money(carrier.codFee)} للطرد</span>
      </div>
      <ul className={x.due}>
        {rows.map((sh) => (
          <li key={sh.id}>
            <label className={x.check}>
              <input type="checkbox" checked={!skip.includes(sh.id)} onChange={() => setSkip((p) => (p.includes(sh.id) ? p.filter((v) => v !== sh.id) : [...p, sh.id]))} />
              <span>
                {sh.to.name}
                <small>
                  <span className={s.num}>{sh.tracking}</span>
                </small>
              </span>
            </label>
            <Link className={x.track} to={route.href('shipment', sh.id)} go={() => route.go('shipment', sh.id)}>{money(remit(sh))}</Link>
          </li>
        ))}
      </ul>
      <Err id="tard-rows" text={errors.rows} />
      <p className={x.total}>المتوقع من الناقل <strong>{money(expected)}</strong></p>
      <Field label={`المبلغ المستلم من ${carrier.name}`} value={received} set={setReceived} error={errors.received} inputMode="decimal" />
      {diff !== null && (
        <p className={diff === 0 ? x.match : x.mismatch} role="status">
          <Icon name={diff === 0 ? 'check' : 'alert'} />
          {diff === 0 ? 'المبلغ مطابق' : `${diff < 0 ? 'ناقص' : 'زائد'} ${money(Math.abs(diff))}`}
        </p>
      )}
      {diff !== null && diff !== 0 && <Field label="سبب الفرق" value={note} set={setNote} error={errors.note} />}
      <button type="submit" className={s.btnPrimary} disabled={pending}>{pending ? 'جارٍ الاعتماد…' : 'اعتماد التسوية'}</button>
    </form>
  );
}

function Cod({ list, batches, returns, route, onSettle }: { list: Shipment[]; batches: Batch[]; returns: Return[]; route: Route; onSettle: (ids: string[], batch: Batch) => void }) {
  const open = list.filter((sh) => sh.cod > 0 && !sh.settled && !returns.some((r) => r.shipmentId === sh.id));
  const due = open.filter((sh) => statusOf(sh) === 'delivered');
  const moving = open.filter((sh) => statusOf(sh) !== 'delivered');
  const sum = (rows: Shipment[]) => rows.reduce((a, sh) => a + remit(sh), 0);
  return (
    <div className={x.page}>
      <h1>تسوية الدفع عند الاستلام</h1>
      <p className={x.balance}>
        <span>
          حُصّل ولم يُحوَّل بعد <strong>{money(sum(due))}</strong> من {parcels(due.length)}
        </span>
        <span>
          لم يُسلَّم بعد <strong>{money(sum(moving))}</strong> في {parcels(moving.length)}
        </span>
      </p>
      <div className={x.split}>
        <div className={s.stack}>
          {due.length === 0 && <Empty icon="check" title="لا توجد مبالغ بانتظار التسوية" hint="تظهر هنا شحنات التحصيل فور تسليمها." />}
          {CARRIERS.map((c) => {
            const rows = due.filter((sh) => sh.carrier === c.id);
            return rows.length ? <CarrierDue key={c.id} carrier={c} rows={rows} route={route} onSettle={onSettle} /> : null;
          })}
        </div>
        <section className={x.panel} aria-label="التسويات السابقة">
          <h2>التسويات السابقة</h2>
          {batches.length === 0 && <p className={x.hint}>لم تُعتمد أي تسوية بعد.</p>}
          {batches.map((b) => (
            <div key={b.id} className={x.batch}>
              <div className={s.spread}>
                <strong>{carrierOf(b.carrier).name}</strong>
                <strong>{money(b.received)}</strong>
              </div>
              <small>
                {gDate(b.date)}، {parcels(b.count)}
              </small>
              <small>{b.received === b.expected ? 'مطابقة' : `بفرق ${money(Math.abs(b.received - b.expected))}: ${b.note}`}</small>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}

/* ───────── التطبيق ───────── */
const NAV: { id: Page; label: string; icon: IconName }[] = [
  { id: 'new', label: 'شحنة جديدة', icon: 'plus' },
  { id: 'shipments', label: 'الشحنات', icon: 'truck' },
  { id: 'returns', label: 'المرتجعات', icon: 'refresh' },
  { id: 'cod', label: 'التحصيل', icon: 'money' },
];
const TITLES: Record<Page, string> = { new: 'شحنة جديدة', shipments: 'الشحنات', shipment: 'تتبع الشحنة', returns: 'المرتجعات', cod: 'تسوية التحصيل' };

export default function Tard() {
  const route = useRoute<Page>('tard', PAGES, 'new');
  const { page, param, go, href } = route;
  useTitle(`${TITLES[page]} — طرد`);
  const [addresses, setAddresses] = usePersisted<Address[]>('tard:addresses', SEED_ADDRESSES);
  const [list, setList] = usePersisted<Shipment[]>('tard:shipments', seedShipments);
  const [returns, setReturns] = usePersisted<Return[]>('tard:returns', seedReturns);
  const [batches, setBatches] = usePersisted<Batch[]>('tard:batches', seedBatches);
  const [toast, say] = useToast();
  const [adding, setAdding] = useState(false); const [canceling, setCanceling] = useState<string | null>(null);

  const current = list.find((sh) => sh.id === param);
  const badParam = !!param && (page === 'shipment' || page === 'returns') && !current;

  const advance = (id: string) => {
    const sh = list.find((v) => v.id === id);
    if (!sh) return;
    const next = FLOW[FLOW.indexOf(statusOf(sh)) + 1];
    if (!next) return;
    setList((p) => p.map((v) => (v.id === id ? { ...v, events: [...v.events, { status: next, date: todayIso(), time: new Date().toTimeString().slice(0, 5) }] } : v)));
    say(`تحديث التتبع: ${STATUS[next].label}`);
  };

  let body;
  if (badParam || (page === 'shipment' && !current)) body = <Missing title="لم نعثر على الشحنة" route={route} />;
  else if (page === 'shipments') body = <Shipments list={list} route={route} />;
  else if (page === 'shipment' && current)
    body = <Detail key={current.id} sh={current} hasReturn={returns.some((r) => r.shipmentId === current.id)} route={route} onAdvance={() => advance(current.id)} onCancel={() => setCanceling(current.id)} say={say} />;
  else if (page === 'returns')
    body = (
      <Returns
        key={param}
        returns={returns}
        list={list}
        preset={param}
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
        onAddress={() => setAdding(true)}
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
        <Link className={x.brand} to={href('new')} go={() => go('new')}>
          <svg viewBox="0 0 32 32" width="34" height="34" aria-hidden="true">
            <path d="M4 9 16 3l12 6v14l-12 6-12-6z" fill="currentColor" />
            <path d="M10 6 22 12v7l-4-2v-7L6 8z" className={x.tape} />
          </svg>
          <span>طرد</span>
        </Link>
        <nav aria-label="أقسام المنصة">
          {NAV.map((n) => (
            <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={page === n.id || (page === 'shipment' && n.id === 'shipments')}>
              <Icon name={n.icon} />
              <span>{n.label}</span>
            </Link>
          ))}
        </nav>
        <p className={x.store}>{STORE.name}</p>
      </header>
      <main key={`${page}/${param}`} className={x.main}>{body}</main>
      {adding && (
        <AddressDialog
          onClose={() => setAdding(false)}
          onSave={(a) => {
            setAddresses((p) => [a, ...p]);
            setAdding(false);
            say('حُفظ العنوان في الدفتر');
          }}
        />
      )}
      {canceling && (
        <Dialog title="إلغاء الشحنة؟" onClose={() => setCanceling(null)}>
          <p>ستُحذف البوليصة ولن يستلم الناقل هذا الطرد.</p>
          <div className={s.row}>
            <button
              type="button"
              className={s.btnDanger}
              onClick={() => {
                setList((p) => p.filter((sh) => sh.id !== canceling));
                setCanceling(null);
                say('أُلغيت الشحنة');
                go('shipments');
              }}
            >
              نعم، ألغِ الشحنة
            </button>
            <button type="button" className={s.btn} onClick={() => setCanceling(null)}>الإبقاء عليها</button>
          </div>
        </Dialog>
      )}
      <Toast toast={toast} />
    </div>
  );
}
