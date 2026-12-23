import '@fontsource/cairo/400.css';
import '@fontsource/cairo/600.css';
import '@fontsource/cairo/700.css';
import '@fontsource/cairo/800.css';
import '@fontsource/lalezar/400.css';
import { useState, type FormEvent } from 'react';
import x from './jumla.module.css';
import { Empty, PhoneStage, Sheet, TabBar, arCount, gDate, sar, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, daysBetween, todayIso, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';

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
}
interface Supplier {
  id: string;
  name: string;
  trade: string;
  city: string;
  min: number;
  lead: number;
  mark: string;
}

const SUPPLIERS: Supplier[] = [
  { id: 'waha', name: 'مستودعات الواحة', trade: 'أرز وزيوت ومعلبات', city: 'الرياض، السلي', min: 900, lead: 1, mark: 'و' },
  { id: 'rawafid', name: 'روافد المشروبات', trade: 'مياه وعصائر', city: 'الرياض، الفيصلية', min: 450, lead: 1, mark: 'ر' },
  { id: 'naqaa', name: 'بيت النقاء للتوزيع', trade: 'منظفات وورقيات', city: 'الخرج', min: 700, lead: 2, mark: 'ن' },
  { id: 'sanabel', name: 'سنابل للحلويات', trade: 'بسكويت وحلويات', city: 'الدرعية', min: 350, lead: 2, mark: 'س' },
];

const tiers = (a: number, b: number, c: number): Tier[] => [
  { from: 1, price: a },
  { from: 5, price: b },
  { from: 12, price: c },
];

const PRODUCTS: Product[] = [
  { id: 'rice', supplier: 'waha', name: 'أرز بسمتي', pack: '4 أكياس × 5 كجم', tiers: tiers(168, 159, 149) },
  { id: 'oil', supplier: 'waha', name: 'زيت دوار الشمس', pack: '12 عبوة × 1.5 لتر', tiers: tiers(132, 126, 118) },
  { id: 'tuna', supplier: 'waha', name: 'تونة قطع', pack: '48 علبة × 185 جم', tiers: tiers(215, 204, 192) },
  { id: 'sugar', supplier: 'waha', name: 'سكر أبيض ناعم', pack: '10 أكياس × 2 كجم', tiers: tiers(86, 82, 77) },
  { id: 'paste', supplier: 'waha', name: 'معجون طماطم', pack: '50 علبة × 135 جم', tiers: tiers(64, 60, 55) },
  { id: 'water', supplier: 'rawafid', name: 'مياه شرب صغيرة', pack: '40 عبوة × 330 مل', tiers: tiers(19, 17.5, 15.5) },
  { id: 'water-l', supplier: 'rawafid', name: 'مياه شرب عائلية', pack: '12 عبوة × 1.5 لتر', tiers: tiers(14, 13, 11.5) },
  { id: 'mango', supplier: 'rawafid', name: 'عصير مانجو', pack: '27 عبوة × 200 مل', tiers: tiers(34, 31.5, 28) },
  { id: 'soda', supplier: 'rawafid', name: 'مشروب غازي ليمون', pack: '30 علبة × 320 مل', tiers: tiers(52, 49, 45) },
  { id: 'tissue', supplier: 'naqaa', name: 'مناديل ورقية', pack: '30 علبة × 150 منديل', tiers: tiers(78, 73, 66) },
  { id: 'dish', supplier: 'naqaa', name: 'سائل جلي', pack: '12 عبوة × 1 لتر', tiers: tiers(72, 68, 61) },
  { id: 'powder', supplier: 'naqaa', name: 'مسحوق غسيل', pack: '6 أكياس × 2.5 كجم', tiers: tiers(118, 111, 102) },
  { id: 'bags', supplier: 'naqaa', name: 'أكياس نفايات', pack: '24 لفة', tiers: tiers(96, 90, 83) },
  { id: 'biscuit', supplier: 'sanabel', name: 'بسكويت شاي', pack: '24 علبة × 12 قطعة', tiers: tiers(58, 54, 49) },
  { id: 'wafer', supplier: 'sanabel', name: 'ويفر بالشوكولاتة', pack: '12 علبة × 24 قطعة', tiers: tiers(92, 86, 79) },
  { id: 'dates', supplier: 'sanabel', name: 'معمول بالتمر', pack: '16 علبة × 16 قطعة', tiers: tiers(104, 98, 89) },
  { id: 'gum', supplier: 'sanabel', name: 'حلوى طوفي', pack: '20 كيس × 250 جم', tiers: tiers(74, 69, 63) },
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
}

const unitPrice = (p: Product, qty: number) => p.tiers.reduce((price, t) => (qty >= t.from ? t.price : price), p.tiers[0].price);
const money = (n: number) => sar(n, Number.isInteger(n) ? 0 : 2);
const round = (n: number) => Math.round(n * 100) / 100;
const subtotalOf = (lines: OrderLine[]) => round(lines.reduce((a, l) => a + l.price * l.qty, 0));
const totalOf = (lines: OrderLine[]) => round(subtotalOf(lines) * (1 + VAT));
const cartons = (n: number) => arCount(n, 'كرتون واحد', 'كرتونان', 'كراتين', 'كرتوناً');
const cartLines = (cart: Cart, supplier: string): OrderLine[] =>
  PRODUCTS.filter((p) => p.supplier === supplier && cart[p.id] > 0).map((p) => ({ id: p.id, qty: cart[p.id], price: unitPrice(p, cart[p.id]) }));
const savingOf = (lines: OrderLine[]) =>
  round(lines.reduce((a, l) => a + ((productById.get(l.id)?.tiers[0].price ?? l.price) - l.price) * l.qty, 0));

function seedInvoices(): Invoice[] {
  const make = (no: string, supplier: string, ago: number, items: [string, number][], paid: boolean): Invoice => {
    const date = addDays(todayIso(), -ago);
    return {
      no,
      supplier,
      date,
      due: addDays(date, CREDIT_DAYS),
      lines: items.flatMap(([id, qty]) => {
        const p = productById.get(id);
        return p ? [{ id, qty, price: unitPrice(p, qty) }] : [];
      }),
      delivery: addDays(date, 1),
      slot: 'early',
      method: 'credit',
      paidOn: paid ? addDays(date, 18) : '',
    };
  };
  return [
    make('JM-5208', 'rawafid', 6, [['water', 24], ['mango', 6], ['soda', 5]], false),
    make('JM-5177', 'waha', 24, [['rice', 12], ['oil', 6], ['tuna', 3], ['sugar', 8]], false),
    make('JM-5093', 'naqaa', 37, [['tissue', 6], ['dish', 5], ['powder', 3]], false),
    make('JM-4981', 'sanabel', 49, [['biscuit', 5], ['dates', 4], ['wafer', 2]], true),
    make('JM-4904', 'waha', 62, [['rice', 8], ['paste', 6], ['oil', 5]], true),
  ];
}

const statusOf = (inv: Invoice) => {
  if (inv.paidOn) return { key: 'paid', label: 'مسددة', icon: 'check' as const };
  const left = daysBetween(todayIso(), inv.due);
  if (left < 0) return { key: 'late', label: `متأخرة ${arCount(-left, 'يوماً', 'يومين', 'أيام', 'يوماً')}`, icon: 'alert' as const };
  if (left === 0) return { key: 'soon', label: 'تستحق اليوم', icon: 'clock' as const };
  return { key: left <= 7 ? 'soon' : 'open', label: `تستحق بعد ${arCount(left, 'يوم', 'يومين', 'أيام', 'يوماً')}`, icon: 'clock' as const };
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

/* ───────── pieces ───────── */
function CartonPile({ qty }: { qty: number }) {
  const shown = Math.min(qty, 12);
  return (
    <div className={x.pile} aria-hidden="true">
      <svg viewBox="0 0 92 66" width="92" height="66">
        <path className={x.pallet} d="M2 56h88v4H2zM8 60h10v5H8zM41 60h10v5H41zM74 60h10v5H74z" />
        {shown === 0 && <rect className={x.ghost} x="35" y="38" width="22" height="17" rx="2" />}
        {Array.from({ length: shown }, (_, i) => {
          const px = 2 + (i % 4) * 22;
          const py = 38 - Math.floor(i / 4) * 18;
          return (
            <g key={i} className={x.box}>
              <rect x={px} y={py} width="21" height="17" rx="2" />
              <path d={`M${px + 7.5} ${py}h6v7h-6z`} />
            </g>
          );
        })}
      </svg>
      {qty > 12 && <b className={s.num}>+{qty - 12}</b>}
    </div>
  );
}

function Stepper({ product, qty, onChange }: { product: Product; qty: number; onChange: (n: number) => void }) {
  const clamp = (n: number) => Math.max(0, Math.min(MAX_QTY, Math.floor(n) || 0));
  const next = product.tiers.find((t) => t.from > qty);
  const price = unitPrice(product, qty);
  return (
    <div className={x.stepper}>
      <ul className={x.tiers} aria-label={`أسعار ${product.name} حسب الكمية`}>
        {product.tiers.map((t, i) => {
          const end = product.tiers[i + 1]?.from;
          const on = qty >= t.from && (!end || qty < end);
          return (
            <li key={t.from} className={on ? x.tierOn : undefined} aria-current={on ? 'true' : undefined}>
              <span>
                {on && <Icon name="check" size={12} />}
                <span className={s.num}>{end ? `${t.from}-${end - 1}` : `${t.from}+`}</span> كرتون
              </span>
              <strong>{money(t.price)}</strong>
            </li>
          );
        })}
      </ul>
      <div className={x.pileRow}>
        <CartonPile qty={qty} />
        <div className={x.counter}>
          <button type="button" onClick={() => onChange(clamp(qty - 1))} disabled={qty === 0} aria-label={`إنقاص كرتون من ${product.name}`}>
            <Icon name="minus" />
          </button>
          <input
            type="text"
            inputMode="numeric"
            value={qty}
            onChange={(e) => onChange(clamp(Number(e.target.value.replace(/\D/g, ''))))}
            aria-label={`عدد كراتين ${product.name}`}
          />
          <button type="button" className={x.plus} onClick={() => onChange(clamp(qty + 1))} disabled={qty >= MAX_QTY} aria-label={`إضافة كرتون من ${product.name}`}>
            <Icon name="plus" />
          </button>
        </div>
      </div>
      <div className={x.lineFoot}>
        {next ? (
          <button type="button" className={x.jump} onClick={() => onChange(next.from)}>
            أكمل إلى <span className={s.num}>{next.from}</span> ليصبح الكرتون {money(next.price)}
          </button>
        ) : (
          <span className={x.best}>
            <Icon name="check" size={14} /> حصلت على أقل سعر
          </span>
        )}
        {qty > 0 && <strong>{money(round(price * qty))}</strong>}
      </div>
    </div>
  );
}

function MinMeter({ supplier, sum }: { supplier: Supplier; sum: number }) {
  const done = sum >= supplier.min;
  return (
    <div className={`${x.meter} ${done ? x.met : ''}`}>
      <div className={x.meterText}>
        <span>
          {done && <Icon name="check" size={14} />}
          {done ? 'اكتمل الحد الأدنى' : `باقي ${money(round(supplier.min - sum))} للحد الأدنى`}
        </span>
        <span>
          <span className={s.num}>{money(sum)}</span> من {money(supplier.min)}
        </span>
      </div>
      <div
        className={x.track}
        role="progressbar"
        aria-label={`تقدم الحد الأدنى لدى ${supplier.name}`}
        aria-valuemin={0}
        aria-valuemax={supplier.min}
        aria-valuenow={Math.min(sum, supplier.min)}
      >
        <i style={{ transform: `scaleX(${Math.min(1, sum / supplier.min)})` }} />
      </div>
    </div>
  );
}

function CreditCard({ used, late }: { used: number; late: number }) {
  const free = round(CREDIT_LIMIT - used);
  return (
    <section className={x.credit} aria-label="الحد الائتماني">
      <div>
        <span>المتاح للشراء الآجل</span>
        <strong>{money(Math.max(0, free))}</strong>
      </div>
      <div className={x.creditTrack} role="progressbar" aria-label="المستخدم من الحد الائتماني" aria-valuemin={0} aria-valuemax={CREDIT_LIMIT} aria-valuenow={used}>
        <i style={{ transform: `scaleX(${Math.min(1, used / CREDIT_LIMIT)})` }} />
      </div>
      <p>
        المستخدم {money(used)} من حد {money(CREDIT_LIMIT)}
      </p>
      {late > 0 && (
        <p className={x.creditLate}>
          <Icon name="alert" size={15} /> متأخر عن السداد {money(late)}
        </p>
      )}
    </section>
  );
}

function TopBar({ title, sub, back }: { title: string; sub?: string; back?: { to: string; go: () => void; label: string } }) {
  return (
    <header className={x.top}>
      {back && (
        <Link to={back.to} go={back.go} className={x.back}>
          <Icon name="arrowR" />
          <span>{back.label}</span>
        </Link>
      )}
      <h1>{title}</h1>
      {sub && <p>{sub}</p>}
    </header>
  );
}

/* ───────── checkout ───────── */
interface CheckoutData {
  delivery: string;
  slot: string;
  method: 'credit' | 'cash';
}

function Checkout({ supplier, total, available, onDone }: { supplier: Supplier; total: number; available: number; onDone: (d: CheckoutData) => void }) {
  const canCredit = total <= available;
  const [delivery, setDelivery] = useState('');
  const [slot, setSlot] = useState('');
  const [method, setMethod] = useState<'credit' | 'cash'>(canCredit ? 'credit' : 'cash');
  const [phone, setPhone] = useState('');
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
    run(() => onDone({ delivery, slot, method }), 900);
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
        {!canCredit && <p className={x.hint}>قيمة الطلب تتجاوز المتاح من حدك ({money(Math.max(0, available))}). سدد فاتورة أو ادفع عند الاستلام.</p>}
      </fieldset>
      <label className={s.field}>
        <span>جوال مستلم البضاعة</span>
        <input
          className={s.input}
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
      <button type="submit" className={`${s.btnPrimary} ${x.wide}`} disabled={pending}>
        {pending ? 'جارٍ إرسال الطلب' : `أرسل الطلب بقيمة ${money(total)}`}
      </button>
    </form>
  );
}

/* ───────── app ───────── */
export default function Jumla() {
  const { page, param, go, href } = useRoute<Page>('jumla', PAGES, 'market');
  const [cart, setCart] = usePersisted<Cart>('jumla:cart', { rice: 6, oil: 2, water: 12 });
  const [invoices, setInvoices] = usePersisted<Invoice[]>('jumla:invoices', seedInvoices);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'due' | 'paid'>('due');
  const [checkout, setCheckout] = useState('');
  const [paying, setPaying] = useState('');
  const [clearing, setClearing] = useState('');
  const [paymentPending, runPayment] = usePending();
  const [toast, show] = useToast();

  const unpaid = invoices.filter((i) => !i.paidOn);
  const used = round(unpaid.filter((i) => i.method === 'credit').reduce((a, i) => a + totalOf(i.lines), 0));
  const lateList = unpaid.filter((i) => statusOf(i).key === 'late');
  const late = round(lateList.reduce((a, i) => a + totalOf(i.lines), 0));
  const cartCount = Object.values(cart).filter((q) => q > 0).length;

  const supplier = page === 'supplier' ? supplierById.get(param) : undefined;
  const invoice = page === 'invoice' ? invoices.find((i) => i.no === param) : undefined;
  const titles: Record<Page, string> = { market: 'الموردون', supplier: supplier?.name ?? 'مورد', cart: 'السلة', invoices: 'الفواتير', invoice: invoice?.no ?? 'فاتورة' };
  useTitle(`${titles[page]} — جملة`);

  const setQty = (id: string, qty: number) =>
    setCart((c) => {
      const next = { ...c, [id]: qty };
      if (qty === 0) delete next[id];
      return next;
    });

  const checkoutSupplier = supplierById.get(checkout);
  const checkoutLines = checkoutSupplier ? cartLines(cart, checkoutSupplier.id) : [];
  const payInvoice = invoices.find((i) => i.no === paying);

  function placeOrder(d: CheckoutData) {
    if (!checkoutSupplier) return;
    const last = Math.max(5208, ...invoices.map((i) => Number(i.no.slice(3))));
    const no = `JM-${last + 1}`;
    const made: Invoice = {
      no,
      supplier: checkoutSupplier.id,
      date: todayIso(),
      due: d.method === 'credit' ? addDays(todayIso(), CREDIT_DAYS) : d.delivery,
      lines: checkoutLines,
      paidOn: '',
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
      for (const l of inv.lines) next[l.id] = Math.max(next[l.id] ?? 0, l.qty);
      return next;
    });
    show('أضيفت كميات الفاتورة إلى السلة بأسعار اليوم');
    go('cart');
  }

  function confirmPay() {
    runPayment(() => {
      setInvoices((list) => list.map((i) => (i.no === paying ? { ...i, paidOn: todayIso() } : i)));
      setPaying('');
      show('سُجل السداد وعاد المبلغ إلى حدك');
    }, 900);
  }

  const q = query.trim();
  const matches = q ? PRODUCTS.filter((p) => p.name.includes(q) || supplierById.get(p.supplier)?.name.includes(q)) : [];

  function invoiceCard(inv: Invoice) {
    const st = statusOf(inv);
    return (
      <li key={inv.no}>
        <Link to={href('invoice', inv.no)} go={() => go('invoice', inv.no)} className={x.invoiceCard}>
          <span className={x.invoiceMain}>
            <strong>{supplierById.get(inv.supplier)?.name}</strong>
            <span>
              <span className={s.num}>{inv.no}</span>، {gDate(inv.date)}
            </span>
          </span>
          <span className={x.invoiceSide}>
            <strong>{money(totalOf(inv.lines))}</strong>
            <span className={`${x.stamp} ${x[st.key]}`}>
              <Icon name={st.icon} size={13} />
              {st.label}
            </span>
          </span>
        </Link>
      </li>
    );
  }

  function marketPage() {
    return (
      <>
        <header className={x.hero}>
          <h1>جملة</h1>
          <p>بقالة الركن، حي النرجس</p>
          <label className={x.search}>
            <Icon name="search" />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث عن صنف أو مورد" aria-label="ابحث عن صنف أو مورد" />
          </label>
        </header>
        <div className={x.body}>
          {q ? (
            matches.length ? (
              <ul className={x.results}>
                {matches.map((p) => (
                  <li key={p.id}>
                    <Link to={href('supplier', p.supplier)} go={() => go('supplier', p.supplier)} className={x.result}>
                      <span>
                        <strong>{p.name}</strong>
                        <small>{supplierById.get(p.supplier)?.name}</small>
                      </span>
                      <span>من {money(p.tiers[p.tiers.length - 1].price)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty
                icon="search"
                title="لا نتائج مطابقة"
                hint="جرّب اسم صنف مثل أرز أو مياه."
                action={
                  <button type="button" className={s.btn} onClick={() => setQuery('')}>
                    امسح البحث
                  </button>
                }
              />
            )
          ) : (
            <>
              <CreditCard used={used} late={late} />
              <h2>موردوك</h2>
              <ul className={x.suppliers}>
                {SUPPLIERS.map((v) => {
                  const sum = subtotalOf(cartLines(cart, v.id));
                  return (
                    <li key={v.id}>
                      <Link to={href('supplier', v.id)} go={() => go('supplier', v.id)} className={x.supplier}>
                        <span className={x.mark} aria-hidden="true">{v.mark}</span>
                        <span className={x.supplierText}>
                          <strong>{v.name}</strong>
                          <span>{v.trade}</span>
                          <small>
                            <Icon name="truck" size={13} />
                            {v.lead === 1 ? 'توصيل من الغد' : 'توصيل خلال يومين'}، الحد الأدنى {money(v.min)}
                          </small>
                        </span>
                        <Icon name="chevL" />
                      </Link>
                      {sum > 0 && <MinMeter supplier={v} sum={sum} />}
                    </li>
                  );
                })}
              </ul>
              {unpaid.length > 0 && (
                <>
                  <h2>أقرب استحقاق</h2>
                  <ul className={x.invoices}>{[...unpaid].sort((a, b) => a.due.localeCompare(b.due)).slice(0, 2).map(invoiceCard)}</ul>
                </>
              )}
            </>
          )}
        </div>
      </>
    );
  }

  function supplierPage() {
    if (!supplier) return notFound('هذا المورد غير موجود', 'market', 'عد إلى الموردين');
    const sum = subtotalOf(cartLines(cart, supplier.id));
    return (
      <>
        <TopBar title={supplier.name} sub={`${supplier.trade}، ${supplier.city}`} back={{ to: href('market'), go: () => go('market'), label: 'الموردون' }} />
        <div className={x.sticky}>
          <MinMeter supplier={supplier} sum={sum} />
          {sum > 0 && (
            <Link to={href('cart')} go={() => go('cart')} className={x.toCart}>
              راجع السلة
              <Icon name="chevL" size={16} />
            </Link>
          )}
        </div>
        <div className={x.body}>
          <ul className={x.products}>
            {PRODUCTS.filter((p) => p.supplier === supplier.id).map((p) => (
              <li key={p.id} className={x.product}>
                <h2>{p.name}</h2>
                <p>{p.pack}</p>
                <Stepper product={p} qty={cart[p.id] ?? 0} onChange={(n) => setQty(p.id, n)} />
              </li>
            ))}
          </ul>
        </div>
      </>
    );
  }

  function cartPage() {
    const groups = SUPPLIERS.map((v) => ({ v, lines: cartLines(cart, v.id) })).filter((g) => g.lines.length);
    return (
      <>
        <TopBar title="السلة" sub="كل مورد يصلك بطلب وفاتورة مستقلين" />
        <div className={x.body}>
          {!groups.length && (
            <Empty
              icon="cart"
              title="السلة فارغة"
              hint="أضف كراتين من أحد الموردين أو أعد طلب فاتورة سابقة."
              action={
                <Link to={href('market')} go={() => go('market')} className={s.btnPrimary}>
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
              <section key={v.id} className={x.group}>
                <div className={s.spread}>
                  <h2>{v.name}</h2>
                  <button type="button" className={x.iconBtn} aria-label={`إفراغ طلب ${v.name}`} onClick={() => setClearing(v.id)}>
                    <Icon name="trash" />
                  </button>
                </div>
                <MinMeter supplier={v} sum={sum} />
                <ul className={x.lines}>
                  {lines.map((l) => {
                    const p = productById.get(l.id);
                    if (!p) return null;
                    return (
                      <li key={l.id}>
                        <span className={x.lineText}>
                          <strong>{p.name}</strong>
                          <small>
                            {money(l.price)} للكرتون، {money(round(l.price * l.qty))}
                          </small>
                        </span>
                        <span className={x.mini}>
                          <button type="button" aria-label={`إنقاص كرتون من ${p.name}`} onClick={() => setQty(p.id, l.qty - 1)}>
                            <Icon name="minus" size={16} />
                          </button>
                          <b className={s.num}>{l.qty}</b>
                          <button type="button" aria-label={`إضافة كرتون من ${p.name}`} disabled={l.qty >= MAX_QTY} onClick={() => setQty(p.id, l.qty + 1)}>
                            <Icon name="plus" size={16} />
                          </button>
                        </span>
                      </li>
                    );
                  })}
                </ul>
                <dl className={x.sums}>
                  <div>
                    <dt>المجموع</dt>
                    <dd>{money(sum)}</dd>
                  </div>
                  {saving > 0 && (
                    <div className={x.saving}>
                      <dt>وفّرت بأسعار الكمية</dt>
                      <dd>{money(saving)}</dd>
                    </div>
                  )}
                  <div>
                    <dt>ضريبة القيمة المضافة 15%</dt>
                    <dd>{money(round(totalOf(lines) - sum))}</dd>
                  </div>
                  <div className={x.grand}>
                    <dt>الإجمالي</dt>
                    <dd>{money(totalOf(lines))}</dd>
                  </div>
                </dl>
                <button type="button" className={`${s.btnPrimary} ${x.wide}`} disabled={!ready} onClick={() => setCheckout(v.id)}>
                  {ready ? 'حدد موعد التوصيل' : `أضف ${money(round(v.min - sum))} لإتمام الطلب`}
                </button>
                {!ready && (
                  <Link to={href('supplier', v.id)} go={() => go('supplier', v.id)} className={x.more}>
                    أضف أصنافاً من {v.name}
                  </Link>
                )}
              </section>
            );
          })}
        </div>
      </>
    );
  }

  function invoicesPage() {
    const list = invoices.filter((i) => (filter === 'due' ? !i.paidOn : !!i.paidOn));
    if (filter === 'due') list.sort((a, b) => a.due.localeCompare(b.due));
    return (
      <>
        <TopBar title="الفواتير" sub="السداد وإعادة الطلب من مكان واحد" />
        <div className={x.body}>
          <CreditCard used={used} late={late} />
          <div className={`${s.segmented} ${x.segment}`}>
            <button type="button" aria-pressed={filter === 'due'} onClick={() => setFilter('due')}>
              غير مسددة ({unpaid.length})
            </button>
            <button type="button" aria-pressed={filter === 'paid'} onClick={() => setFilter('paid')}>
              مسددة ({invoices.length - unpaid.length})
            </button>
          </div>
          {list.length ? (
            <ul className={x.invoices}>{list.map(invoiceCard)}</ul>
          ) : (
            <Empty icon="receipt" title={filter === 'due' ? 'لا مبالغ مستحقة' : 'لا فواتير مسددة بعد'} hint={filter === 'due' ? 'حدك الائتماني متاح بالكامل.' : 'تظهر هنا بعد أول سداد.'} />
          )}
        </div>
      </>
    );
  }

  function invoicePage() {
    if (!invoice) return notFound('لم نجد هذه الفاتورة', 'invoices', 'عد إلى الفواتير');
    const st = statusOf(invoice);
    const sum = subtotalOf(invoice.lines);
    const total = totalOf(invoice.lines);
    const count = invoice.lines.reduce((a, l) => a + l.qty, 0);
    return (
      <>
        <TopBar title={`فاتورة ${invoice.no}`} sub={supplierById.get(invoice.supplier)?.name} back={{ to: href('invoices'), go: () => go('invoices'), label: 'الفواتير' }} />
        <div className={x.body}>
          <article className={x.paper}>
            <div className={s.spread}>
              <span className={`${x.stamp} ${x[st.key]}`}>
                <Icon name={st.icon} size={13} />
                {st.label}
              </span>
              <span>{cartons(count)}</span>
            </div>
            <dl className={x.facts}>
              <div>
                <dt>تاريخ الطلب</dt>
                <dd>{gDate(invoice.date)}</dd>
              </div>
              <div>
                <dt>التوصيل</dt>
                <dd>
                  {gDate(invoice.delivery)}، {SLOTS.find((o) => o.id === invoice.slot)?.label}
                </dd>
              </div>
              <div>
                <dt>{invoice.paidOn ? 'سُددت في' : 'تاريخ الاستحقاق'}</dt>
                <dd>{gDate(invoice.paidOn || invoice.due)}</dd>
              </div>
              <div>
                <dt>الدفع</dt>
                <dd>{invoice.method === 'credit' ? 'آجل' : 'نقداً عند الاستلام'}</dd>
              </div>
            </dl>
            <ul className={x.items}>
              {invoice.lines.map((l) => (
                <li key={l.id}>
                  <span>
                    <strong>{productById.get(l.id)?.name}</strong>
                    <small>
                      <span className={s.num}>{l.qty}</span> × {money(l.price)}
                    </small>
                  </span>
                  <span>{money(round(l.qty * l.price))}</span>
                </li>
              ))}
            </ul>
            <dl className={x.sums}>
              <div>
                <dt>المجموع</dt>
                <dd>{money(sum)}</dd>
              </div>
              <div>
                <dt>ضريبة القيمة المضافة 15%</dt>
                <dd>{money(round(total - sum))}</dd>
              </div>
              <div className={x.grand}>
                <dt>الإجمالي</dt>
                <dd>{money(total)}</dd>
              </div>
            </dl>
          </article>
          {!invoice.paidOn && (
            <button type="button" className={`${s.btnPrimary} ${x.wide}`} onClick={() => setPaying(invoice.no)}>
              سدد {money(total)}
            </button>
          )}
          <button type="button" className={`${s.btn} ${x.wide}`} onClick={() => reorder(invoice)}>
            <Icon name="refresh" size={18} />
            أعد طلب هذه الكميات
          </button>
        </div>
      </>
    );
  }

  function notFound(title: string, to: Page, label: string) {
    return (
      <div className={x.body}>
        <h1 className={x.srOnly}>{title}</h1>
        <Empty
          icon="alert"
          title={title}
          action={
            <Link to={href(to)} go={() => go(to)} className={s.btnPrimary}>
              {label}
            </Link>
          }
        />
      </div>
    );
  }

  const tab: Page = page === 'supplier' ? 'market' : page === 'invoice' ? 'invoices' : page;
  const views: Record<Page, () => React.ReactNode> = { market: marketPage, supplier: supplierPage, cart: cartPage, invoices: invoicesPage, invoice: invoicePage };

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      aside={
        <div className={x.aside}>
          <CartonPile qty={11} />
          <strong>جملة</strong>
          <p>اطلب بضاعة بقالتك بالكرتون. كلما زادت الكمية نزل سعر الكرتون، وفواتيرك الآجلة أمامك.</p>
        </div>
      }
      tabs={
        <TabBar<Page>
          current={tab}
          href={(p) => href(p)}
          go={(p) => go(p)}
          items={[
            { id: 'market', label: 'الموردون', icon: 'building' },
            { id: 'cart', label: 'السلة', icon: 'cart', count: cartCount },
            { id: 'invoices', label: 'الفواتير', icon: 'receipt', count: lateList.length },
          ]}
        />
      }
      overlay={
        <>
          {checkoutSupplier && checkoutLines.length > 0 && (
            <Sheet title={`توصيل ${checkoutSupplier.name}`} onClose={() => setCheckout('')}>
              <Checkout supplier={checkoutSupplier} total={totalOf(checkoutLines)} available={round(CREDIT_LIMIT - used)} onDone={placeOrder} />
            </Sheet>
          )}
          {payInvoice && (
            <Dialog title="تأكيد السداد" onClose={() => !paymentPending && setPaying('')}>
              <p>
                سيُسجل سداد {money(totalOf(payInvoice.lines))} للفاتورة <span className={s.num}>{payInvoice.no}</span>. هذا نموذج تجريبي ولا يُخصم أي مبلغ.
              </p>
              <div className={s.row}>
                <button type="button" className={s.btnPrimary} onClick={confirmPay} disabled={paymentPending}>
                  {paymentPending ? 'جارٍ التسجيل' : 'أكد السداد'}
                </button>
                <button type="button" className={s.btn} onClick={() => setPaying('')} disabled={paymentPending}>
                  تراجع
                </button>
              </div>
            </Dialog>
          )}
          {clearing && (
            <Dialog title="إفراغ طلب المورد" onClose={() => setClearing('')}>
              <p>ستُحذف كل أصناف {supplierById.get(clearing)?.name} من السلة.</p>
              <div className={s.row}>
                <button
                  type="button"
                  className={s.btnDanger}
                  onClick={() => {
                    setCart((c) => Object.fromEntries(Object.entries(c).filter(([id]) => productById.get(id)?.supplier !== clearing)));
                    setClearing('');
                    show('أُفرغ الطلب');
                  }}
                >
                  احذف الأصناف
                </button>
                <button type="button" className={s.btn} onClick={() => setClearing('')}>
                  تراجع
                </button>
              </div>
            </Dialog>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      {views[page]()}
    </PhoneStage>
  );
}
