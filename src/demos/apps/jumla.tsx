import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/500.css';
import '@fontsource/tajawal/700.css';
import '@fontsource/noto-kufi-arabic/700.css';
import { useEffect, useState, type FormEvent } from 'react';
import x from './jumla.module.css';
import { Sheet, arCount, gDate, sar, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, daysBetween, todayIso, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Link, Toast } from '../ui';

const PAGES = ['market', 'supplier', 'cart', 'invoices', 'invoice'] as const;
type Page = (typeof PAGES)[number];

const VAT = 0.15;
const CREDIT_LIMIT = 15000;
const CREDIT_DAYS = 30;
const MAX_QTY = 99;

/* ───────── catalog ───────── */
interface Tier {
  from: number;
  price: number;
}
interface Product {
  id: string;
  supplier: string;
  name: string;
  pack: string;
  tiers: Tier[];
  sku: string;
  /** days from today until the item is back in stock */
  outFor?: number;
}
interface Supplier {
  id: string;
  name: string;
  trade: string;
  city: string;
  min: number;
  lead: number;
  series: { prefix: string; last: number; width: number };
}

const SUPPLIERS: Supplier[] = [
  { id: 'waha', name: 'مؤسسة عبدالله السحيباني للمواد الغذائية', trade: 'أرز وزيوت ومعلبات', city: 'الرياض، السلي', min: 875, lead: 1, series: { prefix: 'WH-26-', last: 4417, width: 5 } },
  { id: 'rawafid', name: 'روافد نجد للمرطبات', trade: 'مياه وعصائر', city: 'الرياض، الفيصلية', min: 460, lead: 1, series: { prefix: 'RW-', last: 118206, width: 6 } },
  { id: 'naqaa', name: 'شركة الخليوي للمنظفات', trade: 'منظفات وورقيات', city: 'الخرج', min: 690, lead: 2, series: { prefix: 'NQ-', last: 7731, width: 4 } },
  { id: 'sanabel', name: 'سنابل للحلويات', trade: 'بسكويت وحلويات', city: 'الدرعية', min: 340, lead: 2, series: { prefix: 'SB-', last: 2649, width: 4 } },
];

const tiers = (...steps: [number, number][]): Tier[] => steps.map(([from, price]) => ({ from, price }));

const PRODUCTS: Product[] = [
  { id: 'rice', supplier: 'waha', sku: 'SH-10482', name: 'أرز بسمتي هندي سيلا «الديرة»', pack: '4 أكياس × 5 كجم', tiers: tiers([1, 171.5], [5, 163.75], [12, 154]) },
  { id: 'oil', supplier: 'waha', sku: 'SH-10517', name: 'زيت دوار الشمس «نقاء الحقل»', pack: '12 عبوة × 1.5 لتر', tiers: tiers([1, 134.5], [6, 128.25], [15, 121]) },
  { id: 'tuna', supplier: 'waha', sku: 'SH-10630', name: 'تونة قطع فاتحة بزيت الصويا «مرسى»', pack: '48 علبة × 185 جم', tiers: tiers([1, 217], [4, 208.5], [10, 196]), outFor: 9 },
  { id: 'sugar', supplier: 'waha', sku: 'SH-10204', name: 'سكر أبيض ناعم «البيدر»', pack: '10 أكياس × 2 كجم', tiers: tiers([1, 86.25], [8, 82.5], [20, 78]) },
  { id: 'paste', supplier: 'waha', sku: 'SH-10741', name: 'معجون طماطم مركز «بستاني»', pack: '50 علبة × 135 جم', tiers: tiers([1, 64.75], [5, 61], [12, 56.5]) },
  { id: 'water', supplier: 'rawafid', sku: 'RW-20033', name: 'مياه شرب «عين نجد»', pack: '40 عبوة × 330 مل', tiers: tiers([1, 18.75], [10, 17.25], [30, 15.9]) },
  { id: 'water-l', supplier: 'rawafid', sku: 'RW-20041', name: 'مياه شرب عائلية «عين نجد»', pack: '12 عبوة × 1.5 لتر', tiers: tiers([1, 14.25], [10, 13.1], [25, 11.85]) },
  { id: 'mango', supplier: 'rawafid', sku: 'RW-20318', name: 'نكتار مانجو «قطاف»', pack: '27 عبوة × 200 مل', tiers: tiers([1, 34.5], [6, 31.75], [18, 28.9]) },
  { id: 'soda', supplier: 'rawafid', sku: 'RW-20507', name: 'مشروب غازي ليمون «فوّار»', pack: '30 علبة × 320 مل', tiers: tiers([1, 52], [5, 49.25], [15, 45.5]) },
  { id: 'tissue', supplier: 'naqaa', sku: 'NQ-31008', name: 'مناديل ورقية طبقتين «ناعم»', pack: '30 علبة × 150 منديل', tiers: tiers([1, 78.5], [6, 73.25], [16, 67]) },
  { id: 'dish', supplier: 'naqaa', sku: 'NQ-31145', name: 'سائل جلي بالليمون «لمعة»', pack: '12 عبوة × 1 لتر', tiers: tiers([1, 72.5], [3, 69.75], [8, 66], [20, 61.4]) },
  { id: 'powder', supplier: 'naqaa', sku: 'NQ-31262', name: 'مسحوق غسيل للغسالات العادية «ثلج»', pack: '6 أكياس × 2.5 كجم', tiers: tiers([1, 118.5], [4, 112], [10, 104.75]) },
  { id: 'bags', supplier: 'naqaa', sku: 'NQ-31390', name: 'أكياس نفايات مقاس 55 جالون', pack: '24 لفة', tiers: tiers([1, 96], [5, 91.5], [12, 84.25]) },
  { id: 'biscuit', supplier: 'sanabel', sku: 'SB-40012', name: 'بسكويت شاي «سنابل الدار»', pack: '24 علبة × 12 قطعة', tiers: tiers([1, 58.5], [5, 54], [14, 49.75]) },
  { id: 'wafer', supplier: 'sanabel', sku: 'SB-40027', name: 'ويفر بالشوكولاتة «كرنشة»', pack: '12 علبة × 24 قطعة', tiers: tiers([1, 92], [4, 86.5], [12, 79.25]) },
  { id: 'dates', supplier: 'sanabel', sku: 'SB-40105', name: 'معمول بتمر السكري', pack: '16 علبة × 16 قطعة', tiers: tiers([1, 104.5], [6, 97.75], [15, 89]) },
  { id: 'gum', supplier: 'sanabel', sku: 'SB-40233', name: 'حلوى طوفي مشكلة', pack: 'غير محدد', tiers: tiers([1, 74], [10, 66.5]) },
];

const productById = new Map(PRODUCTS.map((p) => [p.id, p]));
const supplierById = new Map(SUPPLIERS.map((v) => [v.id, v]));

const SLOTS = [
  { id: 'early', label: '8 إلى 11 صباحاً' },
  { id: 'noon', label: '11 إلى 2 ظهراً' },
  { id: 'eve', label: '4 إلى 7 مساءً' },
];

/* ───────── orders and money ───────── */
type Cart = Record<string, number>;
interface OrderLine {
  id: string;
  qty: number;
  price: number;
}
interface Invoice {
  no: string;
  supplier: string;
  date: string;
  due: string;
  lines: OrderLine[];
  delivery: string;
  slot: string;
  method: 'credit' | 'cash';
  paidOn: string;
  /** amount paid so far on a partially paid invoice */
  part: number;
  /** mobile of whoever receives the goods, may be empty */
  receiver: string;
  note: string;
}
interface Shop {
  name: string;
  district: string;
  phone: string;
}
const SHOP: Shop = { name: 'بقالة الركن', district: 'حي النرجس', phone: '0551834276' };
const CUSTOMER_NO = '30871';
/** invoice numbers used by earlier links */
const OLD_NUMBERS: Record<string, string> = { 'JM-5208': 'RW-118206', 'JM-5177': 'WH-26-04417', 'JM-5093': 'NQ-7731', 'JM-4981': 'SB-2649', 'JM-4904': 'WH-26-04302' };

const unitPrice = (p: Product, qty: number) => p.tiers.reduce((price, t) => (qty >= t.from ? t.price : price), p.tiers[0].price);
const money = (n: number) => sar(n, 2);
const round = (n: number) => Math.round(n * 100) / 100;
const subtotalOf = (lines: OrderLine[]) => round(lines.reduce((a, l) => a + l.price * l.qty, 0));
const totalOf = (lines: OrderLine[]) => round(subtotalOf(lines) * (1 + VAT));
const cartons = (n: number) => arCount(n, 'كرتون واحد', 'كرتونان', 'كراتين', 'كرتوناً');
const cartLines = (cart: Cart, supplier: string): OrderLine[] =>
  PRODUCTS.filter((p) => p.supplier === supplier && !p.outFor && cart[p.id] > 0).map((p) => ({ id: p.id, qty: cart[p.id], price: unitPrice(p, cart[p.id]) }));
const savingOf = (lines: OrderLine[]) =>
  round(lines.reduce((a, l) => a + ((productById.get(l.id)?.tiers[0].price ?? l.price) - l.price) * l.qty, 0));

/** first day on or after date + lead that is not a Friday */
function workingDay(date: string, lead: number) {
  let d = addDays(date, lead);
  while (new Date(d).getUTCDay() === 5) d = addDays(d, 1);
  return d;
}

function seedInvoices(): Invoice[] {
  type Extra = Partial<Pick<Invoice, 'slot' | 'method' | 'receiver' | 'note'>> & { paidAfter?: number; left?: number };
  const make = (no: string, supplier: string, ago: number, items: [string, number][], { paidAfter, left, ...extra }: Extra = {}): Invoice => {
    const date = addDays(todayIso(), -ago);
    const lines = items.flatMap(([id, qty]) => {
      const p = productById.get(id);
      return p ? [{ id, qty, price: unitPrice(p, qty) }] : [];
    });
    const delivery = workingDay(date, supplierById.get(supplier)?.lead ?? 1);
    return {
      no,
      supplier,
      date,
      due: extra.method === 'cash' ? delivery : addDays(date, CREDIT_DAYS),
      lines,
      delivery,
      slot: 'early',
      method: 'credit',
      paidOn: paidAfter ? addDays(date, paidAfter) : '',
      part: left ? round(totalOf(lines) - left) : 0,
      receiver: SHOP.phone,
      note: '',
      ...extra,
    };
  };
  return [
    make('RW-118206', 'rawafid', 6, [['water', 24], ['mango', 6], ['soda', 5]], { slot: 'noon' }),
    make('SB-2663', 'sanabel', 15, [['gum', 4], ['biscuit', 3]], { method: 'cash', receiver: '' }),
    make('WH-26-04417', 'waha', 24, [['rice', 12], ['oil', 6], ['tuna', 3], ['sugar', 8]], { slot: 'eve', left: 612.35 }),
    make('NQ-7731', 'naqaa', 37, [['tissue', 6], ['dish', 5], ['powder', 3]], { note: 'نقص 1 كرتون مسحوق' }),
    make('RW-118044', 'rawafid', 45, [['water-l', 20], ['water', 12]], { slot: 'noon', paidAfter: 11 }),
    make('SB-2649', 'sanabel', 49, [['biscuit', 5], ['dates', 4], ['wafer', 2]], { slot: 'eve', paidAfter: 29 }),
    make('WH-26-04302', 'waha', 62, [['rice', 8], ['paste', 6], ['oil', 5]], { paidAfter: 34, receiver: '0503917462' }),
    make('RW-117902', 'rawafid', 73, [['mango', 18], ['water-l', 11]], { slot: 'noon', paidAfter: 27 }),
    make('NQ-7604', 'naqaa', 88, [['bags', 5], ['dish', 3]], { method: 'cash' }),
  ];
}

/** cash invoices are settled by the driver on delivery */
const paidDate = (inv: Invoice) => inv.paidOn || (inv.method === 'cash' && inv.delivery < todayIso() ? inv.delivery : '');
const balanceOf = (inv: Invoice) => (paidDate(inv) ? 0 : round(totalOf(inv.lines) - inv.part));

const statusOf = (inv: Invoice) => {
  const paid = paidDate(inv);
  if (paid) return { key: 'paid', label: `مسددة ${gDate(paid)}` };
  if (inv.method === 'cash') return { key: 'open', label: `نقداً عند الاستلام ${gDate(inv.delivery)}` };
  const left = daysBetween(todayIso(), inv.due);
  if (left < 0) return { key: 'late', label: `متأخرة ${arCount(-left, 'يوماً واحداً', 'يومين', 'أيام', 'يوماً')}` };
  if (left === 0) return { key: 'soon', label: `تستحق اليوم ${gDate(inv.due)}` };
  return { key: left <= 7 ? 'soon' : 'open', label: `تستحق بعد ${arCount(left, 'يوم', 'يومين', 'أيام', 'يوماً')}` };
};

/** next four working days a supplier can deliver on (Friday off) */
function deliveryDays(lead: number) {
  const days: string[] = [];
  for (let i = lead; days.length < 4; i++) {
    const d = addDays(todayIso(), i);
    if (new Date(d).getUTCDay() !== 5) days.push(d);
  }
  return days;
}

/* ───────── sharing and export ───────── */
const slotLabel = (id: string) => SLOTS.find((o) => o.id === id)?.label ?? '';

function orderText(shop: Shop, supplier: string, lines: OrderLine[], when?: { delivery: string; slot: string }) {
  const sum = subtotalOf(lines);
  const total = totalOf(lines);
  return [
    `طلب ${shop.name}، ${shop.district} (عميل ${CUSTOMER_NO})`,
    `المورد: ${supplierById.get(supplier)?.name}`,
    ...lines.map((l) => {
      const p = productById.get(l.id);
      return `${l.qty} × ${p?.name} (${p?.pack}) بسعر ${money(l.price)}`;
    }),
    `المجموع: ${money(sum)}`,
    `ضريبة 15%: ${money(round(total - sum))}`,
    `الإجمالي: ${money(total)}`,
    ...(when ? [`التوصيل: ${gDate(when.delivery, { weekday: 'long', day: 'numeric', month: 'long' })}، ${slotLabel(when.slot)}`] : []),
    ...(shop.phone ? [`المستلم: ${shop.phone}`] : []),
  ].join('\n');
}

function downloadStatement(invoices: Invoice[]) {
  const cell = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const rows = invoices.map((i) => {
    const sum = subtotalOf(i.lines);
    const total = totalOf(i.lines);
    const left = balanceOf(i);
    return [i.no, supplierById.get(i.supplier)?.name ?? '', i.date, i.due, sum, round(total - sum), total, round(total - left), left, statusOf(i).label];
  });
  const column = (n: number) => round(rows.reduce((a, row) => a + Number(row[n]), 0));
  const table = [
    ['رقم الفاتورة', 'المورد', 'التاريخ', 'الاستحقاق', 'المجموع', 'الضريبة', 'الإجمالي', 'المدفوع', 'المتبقي', 'الحالة'],
    ...rows,
    ['الإجمالي', '', '', '', column(4), column(5), column(6), column(7), column(8), ''],
  ];
  const url = URL.createObjectURL(new Blob(['\uFEFF' + table.map((row) => row.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `statement-${CUSTOMER_NO}-${todayIso()}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ───────── pieces ───────── */
/** warehouse tally: one bundle per five cartons, four upright strokes crossed by a diagonal */
function Tally({ qty }: { qty: number }) {
  if (qty <= 0) return null;
  const bundles = Math.min(5, Math.ceil(qty / 5));
  return (
    <span className={x.tally} aria-hidden="true">
      {Array.from({ length: bundles }, (_, b) => {
        const n = Math.min(5, qty - b * 5);
        return (
          <span key={b} className={x.bundle}>
            {Array.from({ length: Math.min(4, n) }, (_, i) => (
              <span key={i} className={x.stroke} />
            ))}
            {n === 5 && <span className={x.slash} />}
          </span>
        );
      })}
      {qty > 25 && <span className={x.over}>+{qty - 25}</span>}
    </span>
  );
}

function Counter({ name, qty, off, onChange }: { name: string; qty: number; off?: boolean; onChange: (n: number) => void }) {
  const clamp = (n: number) => Math.max(0, Math.min(MAX_QTY, Math.floor(n) || 0));
  return (
    <span className={x.counter}>
      <button type="button" onClick={() => onChange(clamp(qty - 1))} disabled={off || qty === 0} aria-label={`إنقاص كرتون من ${name}`}>
        <Icon name="minus" size={14} />
      </button>
      <input type="text" inputMode="numeric" value={qty} disabled={off} onChange={(e) => onChange(clamp(Number(e.target.value.replace(/\D/g, ''))))} aria-label={`عدد كراتين ${name}`} />
      <button type="button" onClick={() => onChange(clamp(qty + 1))} disabled={off || qty >= MAX_QTY} aria-label={`إضافة كرتون من ${name}`}>
        <Icon name="plus" size={14} />
      </button>
    </span>
  );
}

function minText(supplier: Supplier, sum: number) {
  return sum >= supplier.min ? 'اكتمل الحد الأدنى' : `باقي ${money(round(supplier.min - sum))}`;
}

function Blank({ title, hint, action }: { title: string; hint?: string; action?: React.ReactNode }) {
  return (
    <div className={x.blank}>
      <strong>{title}</strong>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}

function TopBar({ title, back, children }: { title: string; back?: { to: string; go: () => void; label: string }; children?: React.ReactNode }) {
  return (
    <header className={x.pageBar}>
      {back && (
        <Link to={back.to} go={back.go} className={x.back}>
          <Icon name="arrowR" size={15} />
          <span>{back.label}</span>
        </Link>
      )}
      <h1>{title}</h1>
      {children && <div className={x.tools}>{children}</div>}
    </header>
  );
}

/* ───────── checkout ───────── */
interface CheckoutData {
  delivery: string;
  slot: string;
  method: 'credit' | 'cash';
  receiver: string;
}

function Checkout({ supplier, total, available, blockedBy, savedPhone, onDone }: { supplier: Supplier; total: number; available: number; blockedBy: string; savedPhone: string; onDone: (d: CheckoutData) => void }) {
  const canCredit = !blockedBy && total <= available;
  const [delivery, setDelivery] = useState('');
  const [slot, setSlot] = useState('');
  const [method, setMethod] = useState<'credit' | 'cash'>(canCredit ? 'credit' : 'cash');
  const [phone, setPhone] = useState(savedPhone);
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const days = deliveryDays(supplier.lead);
  const errors = {
    delivery: delivery ? '' : 'اختر يوم التوصيل',
    slot: slot ? '' : 'اختر فترة الاستلام',
    phone: /^05\d{8}$/.test(phone) ? '' : 'أدخل رقم جوال من 10 أرقام يبدأ بـ 05',
  };

  function submit(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    if (errors.delivery || errors.slot || errors.phone) return;
    run(() => onDone({ delivery, slot, method, receiver: phone }), 900);
  }

  return (
    <form className={x.checkout} onSubmit={submit} noValidate>
      <fieldset>
        <legend>يوم التوصيل</legend>
        <div className={x.days}>
          {days.map((d) => (
            <button key={d} type="button" aria-pressed={delivery === d} onClick={() => setDelivery(d)}>
              <span>{gDate(d, { weekday: 'long' })}</span>
              <strong>{gDate(d, { day: 'numeric', month: 'short' })}</strong>
            </button>
          ))}
        </div>
        {tried && errors.delivery && <p className={x.error} role="alert">{errors.delivery}</p>}
      </fieldset>
      <fieldset>
        <legend>فترة الاستلام</legend>
        <div className={x.options}>
          {SLOTS.map((o) => (
            <button key={o.id} type="button" aria-pressed={slot === o.id} onClick={() => setSlot(o.id)}>
              {slot === o.id && <Icon name="check" size={15} />}
              {o.label}
            </button>
          ))}
        </div>
        {tried && errors.slot && <p className={x.error} role="alert">{errors.slot}</p>}
      </fieldset>
      <fieldset>
        <legend>طريقة الدفع</legend>
        <div className={x.options}>
          <button type="button" aria-pressed={method === 'credit'} disabled={!canCredit} onClick={() => setMethod('credit')}>
            {method === 'credit' && <Icon name="check" size={15} />}
            آجل {CREDIT_DAYS} يوماً
          </button>
          <button type="button" aria-pressed={method === 'cash'} onClick={() => setMethod('cash')}>
            {method === 'cash' && <Icon name="check" size={15} />}
            نقداً عند الاستلام
          </button>
        </div>
        {!canCredit && <p className={x.hint}>{blockedBy ? `سدد ${blockedBy} أولا` : `المتاح من الحد ${money(Math.max(0, available))}`}</p>}
      </fieldset>
      <label className={x.field}>
        <span>جوال مستلم البضاعة</span>
        <input
          className={x.input}
          type="tel"
          inputMode="numeric"
          dir="ltr"
          placeholder="05xxxxxxxx"
          maxLength={10}
          value={phone}
          onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
          aria-invalid={tried && !!errors.phone}
        />
      </label>
      {tried && errors.phone && <p className={x.error} role="alert">{errors.phone}</p>}
      <button type="submit" className={`${x.primary} ${x.wide}`} disabled={pending}>
        {pending ? 'جارٍ إرسال الطلب' : `أرسل ${money(total)}`}
      </button>
    </form>
  );
}

/* ───────── shop details ───────── */
function ShopForm({ shop, onSave }: { shop: Shop; onSave: (v: Shop) => void }) {
  const [draft, setDraft] = useState(shop);
  const [tried, setTried] = useState(false);
  const error = !draft.name.trim() ? 'أدخل اسم المحل' : !draft.district.trim() ? 'أدخل الحي' : draft.phone && !/^05\d{8}$/.test(draft.phone) ? 'الجوال 10 أرقام يبدأ بـ 05' : '';
  return (
    <form
      className={x.checkout}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        if (!error) onSave({ name: draft.name.trim(), district: draft.district.trim(), phone: draft.phone });
      }}
    >
      <label className={x.field}>
        <span>اسم المحل</span>
        <input className={x.input} value={draft.name} maxLength={40} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
      </label>
      <label className={x.field}>
        <span>الحي</span>
        <input className={x.input} value={draft.district} maxLength={40} onChange={(e) => setDraft({ ...draft, district: e.target.value })} />
      </label>
      <label className={x.field}>
        <span>جوال المستلم</span>
        <input className={x.input} type="tel" inputMode="numeric" dir="ltr" placeholder="05xxxxxxxx" maxLength={10} value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value.replace(/\D/g, '') })} />
      </label>
      {tried && error && <p className={x.error} role="alert">{error}</p>}
      <button type="submit" className={`${x.primary} ${x.wide}`}>
        احفظ
      </button>
    </form>
  );
}

/* ───────── app ───────── */
export default function Jumla() {
  const { page, param, go, href } = useRoute<Page>('jumla', PAGES, 'market');
  const [cart, setCart] = usePersisted<Cart>('jumla:cart-v2', { rice: 6, oil: 2, water: 12 });
  const [invoices, setInvoices] = usePersisted<Invoice[]>('jumla:invoices-v2', seedInvoices);
  const [shop, setShop] = usePersisted<Shop>('jumla:shop', SHOP);
  const [editingShop, setEditingShop] = useState(false);
  const [cancelling, setCancelling] = useState('');
  const [removed, setRemoved] = useState<{ id: string; qty: number } | null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'due' | 'paid'>('due');
  const [checkout, setCheckout] = useState('');
  const [paying, setPaying] = useState('');
  const [clearing, setClearing] = useState('');
  const [paymentPending, runPayment] = usePending();
  const [toast, show] = useToast();
  useStartBlank(() => {
    const seeded = new Set(seedInvoices().map((i) => i.no));
    setInvoices((list) => list.filter((i) => !seeded.has(i.no)));
    setCart({});
    setRemoved(null);
    setPaying('');
    setCancelling('');
    setCheckout('');
    setClearing('');
    show('حُذفت الفواتير والسلة');
  });
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [page, param]);

  const unpaid = invoices.filter((i) => !paidDate(i));
  const used = round(unpaid.filter((i) => i.method === 'credit').reduce((a, i) => a + balanceOf(i), 0));
  const lateList = unpaid.filter((i) => statusOf(i).key === 'late').sort((a, b) => a.due.localeCompare(b.due));
  const late = round(lateList.reduce((a, i) => a + balanceOf(i), 0));
  const cartCount = Object.entries(cart).filter(([id, q]) => q > 0 && !productById.get(id)?.outFor).length;

  const supplier = page === 'supplier' ? supplierById.get(param) : undefined;
  const invoice = page === 'invoice' ? invoices.find((i) => i.no === (OLD_NUMBERS[param] ?? param)) : undefined;
  const titles: Record<Page, string> = { market: 'الموردون', supplier: supplier?.name ?? 'مورد', cart: 'السلة', invoices: 'الفواتير', invoice: invoice?.no ?? 'فاتورة' };
  useTitle(`${titles[page]} | جملة`);

  const setQty = (id: string, qty: number) =>
    setCart((c) => {
      const next = { ...c, [id]: qty };
      if (qty === 0) delete next[id];
      return next;
    });

  const checkoutSupplier = supplierById.get(checkout);
  const checkoutLines = checkoutSupplier ? cartLines(cart, checkoutSupplier.id) : [];
  const payInvoice = invoices.find((i) => i.no === paying);

  function copyOrder(supplierId: string, lines: OrderLine[], when?: { delivery: string; slot: string }) {
    const fail = () => show('تعذر النسخ');
    if (!navigator.clipboard) return fail();
    navigator.clipboard.writeText(orderText(shop, supplierId, lines, when)).then(() => show('نُسخ'), fail);
  }

  function cancelOrder() {
    const inv = invoices.find((i) => i.no === cancelling);
    setCancelling('');
    if (!inv) return;
    setInvoices((list) => list.filter((i) => i.no !== inv.no));
    show(`أُلغي الطلب ${inv.no}`);
    go('invoices');
  }

  function placeOrder(d: CheckoutData) {
    if (!checkoutSupplier) return;
    const { prefix, last, width } = checkoutSupplier.series;
    const used = invoices.filter((i) => i.supplier === checkoutSupplier.id).map((i) => Number(i.no.slice(prefix.length)) || 0);
    const no = prefix + String(Math.max(last, ...used) + 1).padStart(width, '0');
    const made: Invoice = {
      no,
      supplier: checkoutSupplier.id,
      date: todayIso(),
      due: d.method === 'credit' ? addDays(todayIso(), CREDIT_DAYS) : d.delivery,
      lines: checkoutLines,
      paidOn: '',
      part: 0,
      note: '',
      ...d,
    };
    setInvoices((list) => [made, ...list]);
    setCart((c) => Object.fromEntries(Object.entries(c).filter(([id]) => productById.get(id)?.supplier !== made.supplier)));
    setCheckout('');
    setFilter('due');
    show(`أُرسل الطلب ${no}`);
    go('invoice', no);
  }

  function reorder(inv: Invoice) {
    setCart((c) => {
      const next = { ...c };
      for (const l of inv.lines) if (!productById.get(l.id)?.outFor) next[l.id] = Math.max(next[l.id] ?? 0, l.qty);
      return next;
    });
    show('حُدثت كميات السلة');
    go('cart');
  }

  function confirmPay() {
    runPayment(() => {
      setInvoices((list) => list.map((i) => (i.no === paying ? { ...i, paidOn: todayIso() } : i)));
      setPaying('');
      show('سُجل السداد');
    }, 900);
  }

  const q = query.trim();
  const matches = q ? PRODUCTS.filter((p) => p.name.includes(q) || supplierById.get(p.supplier)?.name.includes(q)) : [];

  const supplierLink = (id: string, label: React.ReactNode) => (
    <Link to={href('supplier', id)} go={() => go('supplier', id)} className={x.rowLink}>
      {label}
    </Link>
  );

  function marketPage() {
    return (
      <>
        <TopBar title="الموردون">
          <label className={x.search}>
            <Icon name="search" size={15} />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث عن صنف أو مورد" aria-label="ابحث عن صنف أو مورد" />
          </label>
        </TopBar>
        {q ? (
          matches.length ? (
            <div className={x.wrap}>
              <table className={x.table}>
                <thead>
                  <tr>
                    <th>الصنف</th>
                    <th>العبوة</th>
                    <th>المورد</th>
                    <th>أقل سعر</th>
                  </tr>
                </thead>
                <tbody>
                  {matches.map((p) => {
                    const best = p.tiers[p.tiers.length - 1];
                    return (
                      <tr key={p.id}>
                        <td>{supplierLink(p.supplier, p.name)}</td>
                        <td data-label="العبوة">{p.pack}</td>
                        <td data-label="المورد">{supplierById.get(p.supplier)?.name}</td>
                        <td data-label="أقل سعر">
                          {money(best.price)} من {cartons(best.from)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <Blank
              title="لا نتائج مطابقة"
              hint="ابحث باسم الصنف أو المورد."
              action={
                <button type="button" className={x.btn} onClick={() => setQuery('')}>
                  امسح البحث
                </button>
              }
            />
          )
        ) : (
          <div className={x.wrap}>
            <table className={x.table}>
              <thead>
                <tr>
                  <th>المورد</th>
                  <th>الأصناف</th>
                  <th>المدينة</th>
                  <th>التوصيل</th>
                  <th>الحد الأدنى</th>
                  <th>في السلة</th>
                </tr>
              </thead>
              <tbody>
                {SUPPLIERS.map((v) => {
                  const sum = subtotalOf(cartLines(cart, v.id));
                  return (
                    <tr key={v.id}>
                      <td>{supplierLink(v.id, v.name)}</td>
                      <td data-label="الأصناف">{v.trade}</td>
                      <td data-label="المدينة">{v.city}</td>
                      <td data-label="التوصيل">{v.lead === 1 ? 'من الغد' : 'خلال يومين'}</td>
                      <td data-label="الحد الأدنى">{money(v.min)}</td>
                      <td data-label="في السلة">
                        {sum > 0 ? (
                          <>
                            {money(sum)}
                            <small className={sum >= v.min ? x.met : x.short}>{minText(v, sum)}</small>
                          </>
                        ) : (
                          <span className={x.muted}>لا شيء</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </>
    );
  }

  function supplierPage() {
    if (!supplier) return notFound('هذا المورد غير موجود', 'market', 'عد إلى الموردين');
    const sum = subtotalOf(cartLines(cart, supplier.id));
    const items = PRODUCTS.filter((p) => p.supplier === supplier.id);
    const columns = Math.max(...items.map((p) => p.tiers.length));
    return (
      <>
        <TopBar title={supplier.name} back={{ to: href('market'), go: () => go('market'), label: 'الموردون' }}>
          <span className={x.muted}>
            {supplier.trade}، {supplier.city}
          </span>
        </TopBar>
        <div className={x.wrap}>
          <table className={x.table}>
            <thead>
              <tr>
                <th>الصنف</th>
                <th>العبوة</th>
                <th colSpan={columns}>سعر الكرتون حسب الكمية</th>
                <th>الكمية</th>
                <th className={x.end}>المجموع</th>
              </tr>
            </thead>
            <tbody>
              {items.map((p) => {
                const qty = p.outFor ? 0 : (cart[p.id] ?? 0);
                const next = p.outFor ? undefined : p.tiers.find((step) => step.from > qty);
                return (
                  <tr key={p.id}>
                    <td>
                      <strong>{p.name}</strong>
                      <small className={x.sku}>{p.sku}</small>
                    </td>
                    <td data-label="العبوة">{p.pack}</td>
                    {Array.from({ length: columns }, (_, i) => {
                      const step = p.tiers[i];
                      if (!step) return <td key={i} className={x.tierNone} />;
                      const end = p.tiers[i + 1]?.from;
                      const on = qty >= step.from && (!end || qty < end);
                      return (
                        <td key={i} className={`${x.tier} ${on ? x.tierOn : ''}`} aria-current={on ? 'true' : undefined}>
                          <small>
                            <span className={x.num}>{end ? `${step.from}-${end - 1}` : `${step.from}+`}</span> كرتون
                          </small>
                          {money(step.price)}
                        </td>
                      );
                    })}
                    <td className={x.qtyCell}>
                      <span className={x.qty}>
                        <Counter name={p.name} qty={qty} off={!!p.outFor} onChange={(n) => setQty(p.id, n)} />
                        <Tally qty={qty} />
                      </span>
                      {p.outFor ? <small className={x.out}>غير متوفر حتى {gDate(addDays(todayIso(), p.outFor))}</small> : null}
                      {next && (
                        <button type="button" className={x.jump} onClick={() => setQty(p.id, next.from)}>
                          ارفعها إلى <span className={x.num}>{next.from}</span>
                        </button>
                      )}
                    </td>
                    <td className={x.end} data-label="المجموع">
                      {qty > 0 ? money(round(unitPrice(p, qty) * qty)) : <span className={x.muted}>0.00</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className={x.foot}>
          <span>
            المجموع <b>{money(sum)}</b>
          </span>
          <span>الحد الأدنى {money(supplier.min)}</span>
          <span className={sum >= supplier.min ? x.met : x.short}>{minText(supplier, sum)}</span>
          {sum > 0 && (
            <Link to={href('cart')} go={() => go('cart')} className={x.primary}>
              راجع السلة
            </Link>
          )}
        </div>
      </>
    );
  }

  function cartPage() {
    const groups = SUPPLIERS.map((v) => ({ v, lines: cartLines(cart, v.id) })).filter((g) => g.lines.length);
    return (
      <>
        <TopBar title="السلة" />
        {removed && !cart[removed.id] && (
          <div className={x.undo} role="status">
            <span>حُذف {productById.get(removed.id)?.name}</span>
            <button
              type="button"
              className={x.textBtn}
              onClick={() => {
                setQty(removed.id, removed.qty);
                setRemoved(null);
              }}
            >
              تراجع
            </button>
          </div>
        )}
        {!groups.length && (
          <Blank
            title="السلة فارغة"
            hint="أضف من مورد أو كرر فاتورة."
            action={
              <Link to={href('market')} go={() => go('market')} className={x.primary}>
                تصفح الموردين
              </Link>
            }
          />
        )}
        {groups.map(({ v, lines }) => {
          const sum = subtotalOf(lines);
          const saving = savingOf(lines);
          const ready = sum >= v.min;
          return (
            <section key={v.id} className={x.order}>
              <div className={x.orderHead}>
                <h2>{supplierLink(v.id, v.name)}</h2>
                <button type="button" className={x.iconBtn} aria-label={`إفراغ طلب ${v.name}`} onClick={() => setClearing(v.id)}>
                  <Icon name="trash" size={16} />
                </button>
              </div>
              <div className={x.wrap}>
                <table className={x.table}>
                  <thead>
                    <tr>
                      <th>الصنف</th>
                      <th>سعر الكرتون</th>
                      <th>الكمية</th>
                      <th className={x.end}>المجموع</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lines.map((l) => {
                      const p = productById.get(l.id);
                      if (!p) return null;
                      return (
                        <tr key={l.id}>
                          <td>
                            <strong>{p.name}</strong>
                            <small>{p.pack}</small>
                          </td>
                          <td data-label="سعر الكرتون">{money(l.price)}</td>
                          <td className={x.qtyCell}>
                            <span className={x.qty}>
                              <Counter
                                name={p.name}
                                qty={l.qty}
                                onChange={(n) => {
                                  if (n === 0) setRemoved({ id: p.id, qty: l.qty });
                                  setQty(p.id, n);
                                }}
                              />
                              <Tally qty={l.qty} />
                            </span>
                          </td>
                          <td className={x.end} data-label="المجموع">{money(round(l.price * l.qty))}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr>
                      <th colSpan={3}>المجموع</th>
                      <td className={x.end}>{money(sum)}</td>
                    </tr>
                    {saving > 0 && (
                      <tr className={x.met}>
                        <th colSpan={3}>خصم الكمية</th>
                        <td className={x.end}>{money(saving)}</td>
                      </tr>
                    )}
                    <tr>
                      <th colSpan={3}>ضريبة القيمة المضافة 15%</th>
                      <td className={x.end}>{money(round(totalOf(lines) - sum))}</td>
                    </tr>
                    <tr className={x.grand}>
                      <th colSpan={3}>الإجمالي</th>
                      <td className={x.end}>{money(totalOf(lines))}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
              <div className={x.foot}>
                <span className={ready ? x.met : x.short}>
                  الحد الأدنى {money(v.min)}، {minText(v, sum)}
                </span>
                <button type="button" className={x.copyBtn} onClick={() => copyOrder(v.id, lines)}>
                  انسخ الطلب للواتساب
                </button>
                <button type="button" className={x.primary} disabled={!ready} onClick={() => setCheckout(v.id)}>
                  متابعة الطلب
                </button>
              </div>
            </section>
          );
        })}
      </>
    );
  }

  function invoicesPage() {
    const list = invoices.filter((i) => (filter === 'due' ? !paidDate(i) : !!paidDate(i)));
    if (filter === 'due') list.sort((a, b) => a.due.localeCompare(b.due));
    const listTotal = round(list.reduce((a, i) => a + (filter === 'due' ? balanceOf(i) : totalOf(i.lines)), 0));
    return (
      <>
        <TopBar title="الفواتير">
          {invoices.length > 0 && (
            <button type="button" className={x.textBtn} onClick={() => downloadStatement(invoices)}>
              كشف حساب CSV
            </button>
          )}
        </TopBar>
        <div className={x.tabs}>
          <button type="button" aria-pressed={filter === 'due'} onClick={() => setFilter('due')}>
            غير مسددة ({unpaid.length})
          </button>
          <button type="button" aria-pressed={filter === 'paid'} onClick={() => setFilter('paid')}>
            مسددة ({invoices.length - unpaid.length})
          </button>
        </div>
        {list.length ? (
          <div className={x.wrap}>
            <table className={x.table}>
              <thead>
                <tr>
                  <th>رقم</th>
                  <th>المورد</th>
                  <th>التاريخ</th>
                  <th>الاستحقاق</th>
                  <th className={x.end}>المبلغ</th>
                  <th>الحالة</th>
                </tr>
              </thead>
              <tbody>
                {list.map((inv) => {
                  const st = statusOf(inv);
                  return (
                    <tr key={inv.no}>
                      <td>
                        <Link to={href('invoice', inv.no)} go={() => go('invoice', inv.no)} className={x.rowLink}>
                          <span className={x.num}>{inv.no}</span>
                        </Link>
                      </td>
                      <td data-label="المورد">{supplierById.get(inv.supplier)?.name}</td>
                      <td data-label="التاريخ">{gDate(inv.date)}</td>
                      <td data-label="الاستحقاق">{gDate(inv.due)}</td>
                      <td className={x.end} data-label="المبلغ">
                        {money(balanceOf(inv) || totalOf(inv.lines))}
                        {!paidDate(inv) && inv.part > 0 && <small>المتبقي من {money(totalOf(inv.lines))}</small>}
                      </td>
                      <td className={x[st.key]}>{st.label}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className={x.grand}>
                  <th colSpan={4}>{filter === 'due' ? 'إجمالي غير المسدد' : 'إجمالي المسدد'}</th>
                  <td className={x.end}>{money(listTotal)}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        ) : (
          <Blank title={filter === 'due' ? 'لا مبالغ مستحقة' : 'لا فواتير مسددة بعد'} hint={filter === 'due' ? `الحد المتاح ${money(round(CREDIT_LIMIT - used))}` : undefined} />
        )}
      </>
    );
  }

  function invoicePage() {
    if (!invoice) return notFound('لم نجد هذه الفاتورة', 'invoices', 'عد إلى الفواتير');
    const st = statusOf(invoice);
    const sum = subtotalOf(invoice.lines);
    const total = totalOf(invoice.lines);
    const left = balanceOf(invoice);
    const paid = paidDate(invoice);
    const count = invoice.lines.reduce((a, l) => a + l.qty, 0);
    const seller = supplierById.get(invoice.supplier);
    return (
      <>
        <TopBar title={`فاتورة ${invoice.no}`} back={{ to: href('invoices'), go: () => go('invoices'), label: 'الفواتير' }}>
          {!paid && invoice.method === 'credit' && (
            <button type="button" className={x.primary} onClick={() => setPaying(invoice.no)}>
              سدد {money(left)}
            </button>
          )}
          <button type="button" className={x.btn} onClick={() => reorder(invoice)}>
            كرر الطلب
          </button>
          <button type="button" className={x.copyBtn} onClick={() => copyOrder(invoice.supplier, invoice.lines, invoice)}>
            انسخ الطلب للواتساب
          </button>
          {!paid && !invoice.part && invoice.delivery > todayIso() && (
            <button type="button" className={x.textBtn} onClick={() => setCancelling(invoice.no)}>
              ألغ الطلب
            </button>
          )}
        </TopBar>
        <article className={x.paper}>
          <div className={x.parties}>
            <div>
              <span className={x.muted}>البائع</span>
              <strong>{seller?.name}</strong>
              <span>{seller?.city}</span>
            </div>
            <div>
              <span className={x.muted}>المشتري</span>
              <strong>{shop.name}</strong>
              <span>
                {shop.district}، عميل <span className={x.num}>{CUSTOMER_NO}</span>
              </span>
            </div>
          </div>
          <dl className={x.facts}>
            <div>
              <dt>الحالة</dt>
              <dd className={x[st.key]}>{st.label}</dd>
            </div>
            <div>
              <dt>تاريخ الطلب</dt>
              <dd>{gDate(invoice.date)}</dd>
            </div>
            <div>
              <dt>التوصيل</dt>
              <dd>
                {gDate(invoice.delivery)}، {slotLabel(invoice.slot)}
              </dd>
            </div>
            <div>
              <dt>جوال المستلم</dt>
              <dd>{invoice.receiver ? <span className={x.num}>{invoice.receiver}</span> : 'لا يوجد رقم'}</dd>
            </div>
            <div>
              <dt>{paid ? 'سُددت في' : 'تاريخ الاستحقاق'}</dt>
              <dd>{gDate(paid || invoice.due)}</dd>
            </div>
            <div>
              <dt>الدفع</dt>
              <dd>{invoice.method === 'credit' ? 'آجل' : 'نقداً عند الاستلام'}</dd>
            </div>
          </dl>
          <div className={x.wrap}>
            <table className={x.table}>
              <thead>
                <tr>
                  <th>الصنف</th>
                  <th>الكمية</th>
                  <th>سعر الكرتون</th>
                  <th className={x.end}>المجموع</th>
                </tr>
              </thead>
              <tbody>
                {invoice.lines.map((l) => (
                  <tr key={l.id}>
                    <td>
                      <strong>{productById.get(l.id)?.name}</strong>
                      <small className={x.sku}>{productById.get(l.id)?.sku}</small>
                    </td>
                    <td data-label="الكمية">
                      <span className={x.qty}>
                        <span className={x.num}>{l.qty}</span>
                        <Tally qty={l.qty} />
                      </span>
                    </td>
                    <td data-label="سعر الكرتون">{money(l.price)}</td>
                    <td className={x.end} data-label="المجموع">{money(round(l.qty * l.price))}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th colSpan={3}>المجموع ({cartons(count)})</th>
                  <td className={x.end}>{money(sum)}</td>
                </tr>
                <tr>
                  <th colSpan={3}>ضريبة القيمة المضافة 15%</th>
                  <td className={x.end}>{money(round(total - sum))}</td>
                </tr>
                <tr className={x.grand}>
                  <th colSpan={3}>الإجمالي</th>
                  <td className={x.end}>{money(total)}</td>
                </tr>
                {!paid && invoice.part > 0 && (
                  <>
                    <tr>
                      <th colSpan={3}>المدفوع</th>
                      <td className={x.end}>{money(invoice.part)}</td>
                    </tr>
                    <tr>
                      <th colSpan={3}>المتبقي</th>
                      <td className={x.end}>{money(left)}</td>
                    </tr>
                  </>
                )}
              </tfoot>
            </table>
          </div>
          {invoice.note && <p className={x.note}>ملاحظة التسليم: {invoice.note}</p>}
        </article>
      </>
    );
  }

  function notFound(title: string, to: Page, label: string) {
    return (
      <>
        <h1 className={x.srOnly}>{title}</h1>
        <Blank
          title={title}
          action={
            <Link to={href(to)} go={() => go(to)} className={x.primary}>
              {label}
            </Link>
          }
        />
      </>
    );
  }

  const tab: Page = page === 'supplier' ? 'market' : page === 'invoice' ? 'invoices' : page;
  const views: Record<Page, () => React.ReactNode> = { market: marketPage, supplier: supplierPage, cart: cartPage, invoices: invoicesPage, invoice: invoicePage };

  const nav: { id: Page; label: string; count: number }[] = [
    { id: 'market', label: 'الموردون', count: SUPPLIERS.length },
    { id: 'cart', label: 'السلة', count: cartCount },
    { id: 'invoices', label: 'الفواتير', count: unpaid.length },
  ];

  return (
    <div className={x.theme}>
      <header className={x.appBar}>
        <strong className={x.brand}>جملة</strong>
        <button type="button" className={x.shopLink} onClick={() => setEditingShop(true)} aria-label={`بيانات المحل: ${shop.name}`}>
          {shop.name}، {shop.district}
        </button>
        <nav aria-label="أقسام التطبيق">
          {nav.map((n) => (
            <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={tab === n.id} className={x.navLink}>
              {n.label} <span className={x.num}>{n.count}</span>
            </Link>
          ))}
        </nav>
      </header>
      <main className={x.main}>{views[page]()}</main>
      <footer className={x.status} aria-label="الحد الائتماني">
        <span>
          المستخدم <b>{money(used)}</b>
        </span>
        <span>
          الحد <b>{money(CREDIT_LIMIT)}</b>
        </span>
        <span>
          المتاح <b>{money(Math.max(0, round(CREDIT_LIMIT - used)))}</b>
        </span>
        {late > 0 ? (
          <Link to={href('invoice', lateList[0].no)} go={() => go('invoice', lateList[0].no)} className={x.overdue}>
            متأخر <b>{money(late)}</b>
          </Link>
        ) : (
          <span>لا متأخرات</span>
        )}
      </footer>
      {checkoutSupplier && checkoutLines.length > 0 && (
        <Sheet title={`توصيل ${checkoutSupplier.name}`} onClose={() => setCheckout('')}>
          <Checkout supplier={checkoutSupplier} total={totalOf(checkoutLines)} available={round(CREDIT_LIMIT - used)} blockedBy={lateList[0]?.no ?? ''} savedPhone={shop.phone} onDone={placeOrder} />
        </Sheet>
      )}
      {payInvoice && (
        <Sheet title="تأكيد السداد" onClose={() => !paymentPending && setPaying('')}>
          <p>
            تسجيل سداد {money(balanceOf(payInvoice))} للفاتورة <span className={x.num}>{payInvoice.no}</span>. لا يُخصم أي مبلغ من هنا.
          </p>
          <div className={x.row}>
            <button type="button" className={x.primary} onClick={confirmPay} disabled={paymentPending}>
              {paymentPending ? 'جارٍ التسجيل' : 'سدد'}
            </button>
            <button type="button" className={x.btn} onClick={() => setPaying('')} disabled={paymentPending}>
              تراجع
            </button>
          </div>
        </Sheet>
      )}
      {clearing && (
        <Sheet title="إفراغ طلب المورد" onClose={() => setClearing('')}>
          <p>ستُحذف كل أصناف {supplierById.get(clearing)?.name} من السلة.</p>
          <div className={x.row}>
            <button
              type="button"
              className={x.danger}
              onClick={() => {
                setCart((c) => Object.fromEntries(Object.entries(c).filter(([id]) => productById.get(id)?.supplier !== clearing)));
                setClearing('');
                show('أُفرغ الطلب');
              }}
            >
              احذف
            </button>
            <button type="button" className={x.btn} onClick={() => setClearing('')}>
              تراجع
            </button>
          </div>
        </Sheet>
      )}
      {editingShop && (
        <Sheet title="بيانات المحل" onClose={() => setEditingShop(false)}>
          <ShopForm
            shop={shop}
            onSave={(v) => {
              setShop(v);
              setEditingShop(false);
              show('حُفظت البيانات');
            }}
          />
        </Sheet>
      )}
      {cancelling && (
        <Sheet title="إلغاء الطلب" onClose={() => setCancelling('')}>
          <p>
            إلغاء الطلب <span className={x.num}>{cancelling}</span> قبل التوصيل.
          </p>
          <div className={x.row}>
            <button type="button" className={x.danger} onClick={cancelOrder}>
              ألغ الطلب
            </button>
            <button type="button" className={x.btn} onClick={() => setCancelling('')}>
              تراجع
            </button>
          </div>
        </Sheet>
      )}
      <Toast toast={toast} />
    </div>
  );
}
