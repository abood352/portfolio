import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import { useEffect, useState, type FormEvent } from 'react';
import x from './wasfa.module.css';
import { Empty, PhoneStage, Sheet, TabBar, arCount, gDate, sar, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, daysBetween, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Tag, Toast, s, type Tone } from '../ui';

const PAGES = ['home', 'shop', 'product', 'cart', 'rx', 'track'] as const;
type Page = (typeof PAGES)[number];

const FEE = 12;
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
  form: string;
  price: number;
  cat: Cat;
  pack: Pack;
  color: string;
  note: string;
  rx?: boolean;
  /** days one pack lasts at the labelled demo dose */
  days?: number;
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
  { id: 'romax', name: 'روماكس', form: '24 قرصا', price: 18, cat: 'pain', pack: 'box', color: '#e2725b', note: 'مسكن تجريبي للعرض. يطلق تنبيها عند جمعه مع سيولين في السلة.' },
  { id: 'panorin', name: 'بانورين', form: '20 قرصا', price: 11, cat: 'pain', pack: 'blister', color: '#4f8fd1', note: 'أقراص مغلفة في شريطين.' },
  { id: 'sayolin', name: 'سيولين', form: '30 قرصا', price: 64, cat: 'chronic', pack: 'box', color: '#9b5fb5', rx: true, days: 30, note: 'دواء تجريبي يصرف بوصفة. يطلق تنبيها عند جمعه مع روماكس.' },
  { id: 'glucara', name: 'جلوكارا', form: '60 قرصا', price: 48, cat: 'chronic', pack: 'bottle', color: '#0f8a7e', rx: true, days: 30, note: 'عبوة شهر بجرعة قرصين في اليوم حسب الوصفة التجريبية.' },
  { id: 'tensal', name: 'تنسال', form: '28 قرصا', price: 39, cat: 'chronic', pack: 'blister', color: '#d1495b', rx: true, days: 28, note: 'شريط أسبوعي مرقم، أربعة أشرطة.' },
  { id: 'vitd', name: 'فيتامين د يومي', form: '90 كبسولة', price: 72, cat: 'vitamins', pack: 'bottle', color: '#e6a21a', days: 90, note: 'كبسولات صغيرة سهلة البلع.' },
  { id: 'iron', name: 'حديد لطيف', form: '30 كبسولة', price: 33, cat: 'vitamins', pack: 'box', color: '#a0522d', days: 30, note: 'علبة شهر.' },
  { id: 'omega', name: 'أوميغا بحرية', form: '60 كبسولة', price: 58, cat: 'vitamins', pack: 'bottle', color: '#2f7fb8', days: 60, note: 'كبسولات هلامية.' },
  { id: 'calm', name: 'مرطب هادئ', form: '100 مل', price: 29, cat: 'care', pack: 'tube', color: '#6bb6a8', note: 'مرطب بلا عطر لليدين والوجه.' },
  { id: 'sun', name: 'واقي شمس خفيف', form: '50 مل', price: 67, cat: 'care', pack: 'tube', color: '#f08a3c', note: 'قوام خفيف لأيام الصيف.' },
  { id: 'saline', name: 'محلول ملحي للأنف', form: '45 مل', price: 14, cat: 'care', pack: 'bottle', color: '#7cc4e8', note: 'بخاخ صغير يسهل حمله.' },
  { id: 'plaster', name: 'لصقات جروح', form: '40 لصقة', price: 9, cat: 'aid', pack: 'box', color: '#c99a6b', note: 'مقاسات متعددة في علبة واحدة.' },
  { id: 'thermo', name: 'ميزان حرارة رقمي', form: 'قطعة', price: 36, cat: 'aid', pack: 'tube', color: '#5a6b7b', note: 'قراءة خلال ثوان مع تنبيه صوتي.' },
];

const byId = new Map(PRODUCTS.map((p) => [p.id, p]));
/** the one demo clash */
const CLASH = ['romax', 'sayolin'] as const;

const SAMPLES = [
  { id: 'a', label: 'وصفة متابعة شهرية', doctor: 'د. ريم العتيبي', items: ['glucara', 'tensal'] },
  { id: 'b', label: 'وصفة عيادة القلب', doctor: 'د. فيصل الحربي', items: ['sayolin', 'tensal'] },
];

const DISTRICTS = ['حي الياسمين، الرياض', 'حي النرجس، الرياض', 'حي الروضة، جدة', 'حي الشاطئ، الدمام'];

/* ───────── state shapes ───────── */
interface Item {
  id: string;
  qty: number;
}
interface Order {
  no: string;
  date: string;
  items: Item[];
  total: number;
  district: string;
  pay: string;
  tick: number;
  paused: boolean;
  restocked: boolean;
}
interface Rx {
  sample: string;
  tick: number;
  paused: boolean;
}
interface Reminder {
  id: string;
  product: string;
  filled: string;
  days: number;
}

const seedReminders = (): Reminder[] => [
  { id: 'r1', product: 'glucara', filled: addDays(todayIso(), -26), days: 30 },
  { id: 'r2', product: 'vitd', filled: addDays(todayIso(), -40), days: 90 },
  { id: 'r3', product: 'tensal', filled: addDays(todayIso(), -15), days: 28 },
];
const seedOrders = (): Order[] => [
  { no: 'WS-3101', date: addDays(todayIso(), -26), items: [{ id: 'glucara', qty: 1 }, { id: 'saline', qty: 2 }], total: 88, district: DISTRICTS[0], pay: 'بطاقة عند الاستلام', tick: DELIVER_AT, paused: false, restocked: true },
];

const daysLeft = (r: Reminder) => Math.max(0, r.days - daysBetween(r.filled, todayIso()));
const stageOf = (o: Order) => (o.tick >= DELIVER_AT ? 3 : o.tick >= DRIVE_AT ? 2 : o.tick >= PACK_AT ? 1 : 0);
const ORDER_STAGES = ['مستلم', 'قيد التجهيز', 'في الطريق', 'وصل'];
const RX_STAGES = ['الرفع', 'قراءة الصيدلي', 'فحص التوفر', 'الاعتماد'];
const namesOf = (items: Item[]) => items.map((i) => byId.get(i.id)?.name).join('، ');
const countLabel = (n: number) => arCount(n, 'يوم واحد', 'يومان', 'أيام', 'يوما');

/* ───────── drawings ───────── */
function PackArt({ p, size = 64 }: { p: Product; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      {p.pack === 'box' && (
        <>
          <rect x="10" y="14" width="44" height="40" rx="5" fill="#fff" stroke="#cfe3df" />
          <rect x="10" y="24" width="44" height="16" fill={p.color} />
          <rect x="16" y="45" width="22" height="3" rx="1.5" fill="#b9d2cd" />
        </>
      )}
      {p.pack === 'bottle' && (
        <>
          <rect x="22" y="6" width="20" height="10" rx="3" fill="#33514d" />
          <rect x="16" y="15" width="32" height="44" rx="9" fill="#fff" stroke="#cfe3df" />
          <rect x="16" y="28" width="32" height="18" fill={p.color} />
        </>
      )}
      {p.pack === 'tube' && (
        <>
          <path d="M18 8h28l-5 40H23z" fill={p.color} />
          <rect x="24" y="48" width="16" height="10" rx="2" fill="#33514d" />
          <rect x="24" y="18" width="16" height="14" rx="3" fill="#fff" opacity=".85" />
        </>
      )}
      {p.pack === 'blister' && (
        <>
          <rect x="9" y="12" width="46" height="40" rx="6" fill="#d9e4e6" />
          {[0, 1, 2].map((c) =>
            [0, 1].map((r) => <rect key={`${c}-${r}`} x={14 + c * 13} y={17 + r * 17} width="10" height="13" rx="5" fill={p.color} />),
          )}
        </>
      )}
    </svg>
  );
}

/** the signature: a foil blister strip where filled cells are pills still in the pack */
function Strip({ cells, filled, label, low }: { cells: number; filled: number; label: string; low?: boolean }) {
  return (
    <span className={`${x.strip} ${low ? x.low : ''}`} role="img" aria-label={label}>
      {Array.from({ length: cells }, (_, i) => (
        <i key={i} className={i < filled ? x.pill : x.popped} />
      ))}
    </span>
  );
}

function Stages({ names, at, done }: { names: string[]; at: number; done: boolean }) {
  return (
    <ol className={x.stages}>
      {names.map((n, i) => {
        const state = i < at || done ? 'done' : i === at ? 'now' : 'todo';
        return (
          <li key={n} className={x[state]} aria-current={state === 'now' ? 'step' : undefined}>
            <i>{state === 'done' && <Icon name="check" size={16} />}</i>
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
      {[20, 58, 114].map((y) => <rect key={y} x="0" y={y} width="320" height="3" fill="#d3e8e3" />)}
      {[64, 160, 252].map((v) => <rect key={v} x={v} y="0" width="3" height="140" fill="#d3e8e3" />)}
      <polyline points={pts} fill="none" stroke="#0f8a7e" strokeWidth="4" strokeDasharray="2 8" strokeLinecap="round" />
      <rect x="14" y="112" width="20" height="20" rx="5" fill="#123b36" />
      <path d="M24 117v10M19 122h10" stroke="#fff" strokeWidth="3" />
      <path d="M292 78a10 10 0 0 1 10 10c0 7-10 14-10 14s-10-7-10-14a10 10 0 0 1 10-10z" fill="#c4512f" />
      <circle cx={cx} cy={cy} r="9" fill="#fff" stroke="#0a6f65" strokeWidth="5" />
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

function Stepper({ name, qty, set }: { name: string; qty: number; set: (q: number) => void }) {
  return (
    <span className={x.stepper}>
      <button type="button" onClick={() => set(qty + 1)} disabled={qty >= MAX_QTY} aria-label={`زيادة ${name}`}>
        <Icon name="plus" size={18} />
      </button>
      <b className={s.num}>{qty}</b>
      <button type="button" onClick={() => set(qty - 1)} aria-label={qty === 1 ? `حذف ${name}` : `إنقاص ${name}`}>
        <Icon name={qty === 1 ? 'trash' : 'minus'} size={18} />
      </button>
    </span>
  );
}

function ReminderForm({ initial, onSave }: { initial: Reminder | null; onSave: (r: Reminder) => void }) {
  const [product, setProduct] = useState(initial?.product ?? '');
  const [days, setDays] = useState(initial ? String(initial.days) : '30');
  const [left, setLeft] = useState(initial ? String(daysLeft(initial)) : '30');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const d = Number(days);
  const l = Number(left);
  const eProduct = !product ? 'اختر الدواء.' : '';
  const eDays = !Number.isInteger(d) || d < 7 || d > 180 ? 'مدة العبوة بين 7 و180 يوما.' : '';
  const eLeft = left === '' || !Number.isInteger(l) || l < 0 || l > d ? 'المتبقي بين 0 ومدة العبوة.' : '';
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (eProduct || eDays || eLeft) return;
    run(() => onSave({ id: initial?.id ?? uid(), product, days: d, filled: addDays(todayIso(), l - d) }), 500);
  };
  return (
    <form className={s.stack} onSubmit={submit} noValidate>
      <label className={s.field}>
        <span>الدواء</span>
        <select className={s.input} value={product} onChange={(e) => setProduct(e.target.value)} aria-invalid={tried && !!eProduct}>
          <option value="">اختر من القائمة</option>
          {PRODUCTS.filter((p) => p.days).map((p) => (
            <option key={p.id} value={p.id}>{p.name}، {p.form}</option>
          ))}
        </select>
        {tried && eProduct && <em className={x.err}>{eProduct}</em>}
      </label>
      <label className={s.field}>
        <span>مدة العبوة بالأيام</span>
        <input className={s.input} inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} aria-invalid={tried && !!eDays} />
        {tried && eDays && <em className={x.err}>{eDays}</em>}
      </label>
      <label className={s.field}>
        <span>كم يوما بقي معك؟</span>
        <input className={s.input} inputMode="numeric" value={left} onChange={(e) => setLeft(e.target.value)} aria-invalid={tried && !!eLeft} />
        {tried && eLeft && <em className={x.err}>{eLeft}</em>}
      </label>
      <button type="submit" className={`${s.btn} ${s.btnPrimary}`} disabled={pending}>
        {pending ? 'جار الحفظ' : 'حفظ التذكير'}
      </button>
    </form>
  );
}

/* ───────── app ───────── */
export default function Wasfa() {
  const { page, param, go, href } = useRoute<Page>('wasfa', PAGES, PAGES[0]);
  const [cart, setCart] = usePersisted<Item[]>('wasfa:cart', []);
  const [orders, setOrders] = usePersisted<Order[]>('wasfa:orders', seedOrders);
  const [reminders, setReminders] = usePersisted<Reminder[]>('wasfa:reminders', seedReminders);
  const [rx, setRx] = usePersisted<Rx | null>('wasfa:rx', null);
  const [allowed, setAllowed] = usePersisted<string[]>('wasfa:allowed', []);
  const [consult, setConsult] = usePersisted<boolean>('wasfa:consult', false);
  const [toast, show] = useToast();
  const [sheet, setSheet] = useState<{ edit: Reminder | null } | null>(null);
  const [drop, setDrop] = useState<Reminder | null>(null);

  const titles: Record<Page, string> = { home: 'الرئيسية', shop: 'المتجر', product: 'تفاصيل المنتج', cart: 'السلة', rx: 'طلب بوصفة', track: 'التوصيل' };
  useTitle(`${titles[page]} — وصفة`);

  const running = orders.some((o) => !o.paused && o.tick < DELIVER_AT) || (!!rx && !rx.paused && rx.tick < REVIEW_END);
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => {
      setOrders((list) => list.map((o) => (!o.paused && o.tick < DELIVER_AT ? { ...o, tick: o.tick + 1 } : o)));
      setRx((r) => (r && !r.paused && r.tick < REVIEW_END ? { ...r, tick: r.tick + 1 } : r));
    }, 1000);
    return () => clearInterval(t);
  }, [running, setOrders, setRx]);

  /* approval unlocks the prescribed items */
  const approved = !!rx && rx.tick >= REVIEW_END;
  useEffect(() => {
    if (!approved) return;
    const items = SAMPLES.find((m) => m.id === rx.sample)?.items ?? [];
    setAllowed((a) => (items.every((i) => a.includes(i)) ? a : [...new Set([...a, ...items])]));
  }, [approved, rx, setAllowed]);

  /* a delivered order restarts the matching refill reminders */
  useEffect(() => {
    const fresh = orders.filter((o) => o.tick >= DELIVER_AT && !o.restocked);
    if (!fresh.length) return;
    const ids = new Set(fresh.flatMap((o) => o.items.map((i) => i.id)));
    setReminders((list) => list.map((r) => (ids.has(r.product) ? { ...r, filled: todayIso() } : r)));
    setOrders((list) => list.map((o) => (o.tick >= DELIVER_AT ? { ...o, restocked: true } : o)));
  }, [orders, setOrders, setReminders]);

  const has = (id: string) => cart.some((i) => i.id === id);
  const clash = CLASH.every(has);
  const count = cart.reduce((a, i) => a + i.qty, 0);
  const subtotal = cart.reduce((a, i) => a + (byId.get(i.id)?.price ?? 0) * i.qty, 0);
  const fee = subtotal === 0 || subtotal >= FREE_FROM ? 0 : FEE;

  const setQty = (id: string, qty: number) => {
    const removed = qty <= 0;
    setCart((c) => (removed ? c.filter((i) => i.id !== id) : c.some((i) => i.id === id) ? c.map((i) => (i.id === id ? { ...i, qty: Math.min(MAX_QTY, qty) } : i)) : [...c, { id, qty }]));
    if (removed && (CLASH as readonly string[]).includes(id)) setConsult(false);
  };
  const add = (p: Product) => {
    if (p.rx && !allowed.includes(p.id)) {
      show('هذا الدواء يحتاج وصفة معتمدة أولا', 'err');
      return false;
    }
    const q = cart.find((i) => i.id === p.id)?.qty ?? 0;
    if (q >= MAX_QTY) {
      show('بلغت الحد الأعلى لهذا المنتج', 'err');
      return false;
    }
    setQty(p.id, q + 1);
    const other = CLASH.find((c) => c !== p.id);
    if ((CLASH as readonly string[]).includes(p.id) && other && has(other)) show('تنبيه: في سلتك دواءان متعارضان', 'err');
    else show(`أضيف ${p.name} إلى السلة`);
    return true;
  };

  const saveReminder = (r: Reminder) => {
    setReminders((list) => (list.some((i) => i.id === r.id) ? list.map((i) => (i.id === r.id ? r : i)) : [...list, r]));
    setSheet(null);
    show('حفظنا التذكير');
  };

  const backTo = (p: Page) => ({ to: href(p), go: () => go(p) });

  const overlay = (
    <>
      {sheet && (
        <Sheet title={sheet.edit ? 'تعديل التذكير' : 'تذكير جديد'} onClose={() => setSheet(null)}>
          <ReminderForm initial={sheet.edit} onSave={saveReminder} />
        </Sheet>
      )}
      {drop && (
        <Dialog title="حذف التذكير" onClose={() => setDrop(null)}>
          <p>لن نذكرك بموعد إعادة صرف {byId.get(drop.product)?.name}.</p>
          <div className={s.row}>
            <button type="button" className={`${s.btn} ${s.btnDanger}`} onClick={() => { setReminders((l) => l.filter((r) => r.id !== drop.id)); setDrop(null); show('حذفنا التذكير'); }}>حذف التذكير</button>
            <button type="button" className={s.btn} onClick={() => setDrop(null)}>إبقاؤه</button>
          </div>
        </Dialog>
      )}
      <Toast toast={toast} />
    </>
  );

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      overlay={overlay}
      aside={
        <div className={x.aside}>
          <Strip cells={10} filled={7} label="شعار وصفة: شريط أقراص" />
          <strong>وصفة</strong>
          <p>صيدلية إلكترونية تريك ما بقي من دوائك قبل أن ينفد.</p>
          <small>نموذج للعرض فقط. الأسماء والأدوية متخيلة، ولا يقدم أي نصيحة طبية.</small>
        </div>
      }
      tabs={
        <TabBar<Page>
          current={page === 'product' ? 'shop' : page}
          href={href}
          go={go}
          items={[
            { id: 'home', label: 'الرئيسية', icon: 'home' },
            { id: 'shop', label: 'المتجر', icon: 'search' },
            { id: 'rx', label: 'الوصفة', icon: 'doc' },
            { id: 'cart', label: 'السلة', icon: 'cart', count },
            { id: 'track', label: 'التوصيل', icon: 'truck' },
          ]}
        />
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
            onReorder={(p) => { if (p.rx && !allowed.includes(p.id)) { show('جدد وصفتك لإعادة صرف هذا الدواء', 'err'); go('rx'); } else if (add(p)) go('cart'); }}
            onEdit={(r) => setSheet({ edit: r })}
            onNew={() => setSheet({ edit: null })}
            onDrop={setDrop}
          />
        )}
        {page === 'shop' && <Shop cart={cart} allowed={allowed} add={add} setQty={setQty} href={href} go={go} />}
        {page === 'product' &&
          (byId.has(param) ? (
            <ProductPage
              p={byId.get(param)!}
              qty={cart.find((i) => i.id === param)?.qty ?? 0}
              allowed={allowed.includes(param)}
              reminded={reminders.some((r) => r.product === param)}
              add={add}
              setQty={setQty}
              remind={(p) => { saveReminder({ id: uid(), product: p.id, days: p.days ?? 30, filled: todayIso() }); }}
              back={backTo('shop')}
              href={href}
              go={go}
            />
          ) : (
            <>
              <Head title="المنتج غير موجود" back={backTo('shop')} />
              <Empty icon="search" title="لا يوجد منتج بهذا الرمز" hint="ربما تغير الرابط." action={<Link to={href('shop')} go={() => go('shop')} className={`${s.btn} ${s.btnPrimary}`}>تصفح المتجر</Link>} />
            </>
          ))}
        {page === 'cart' && (
          <Cart
            cart={cart}
            subtotal={subtotal}
            fee={fee}
            clash={clash}
            consult={consult}
            onConsult={() => { setConsult(true); show('سيراجع الصيدلي الطلب قبل التجهيز'); }}
            setQty={setQty}
            href={href}
            go={go}
            onOrder={(district, pay) => {
              const no = `WS-${3101 + orders.length}`;
              setOrders((l) => [{ no, date: todayIso(), items: cart, total: subtotal + fee, district, pay, tick: 0, paused: false, restocked: false }, ...l]);
              setCart([]);
              setConsult(false);
              go('track', no);
              show('أرسلنا طلبك إلى الصيدلية');
            }}
          />
        )}
        {page === 'rx' && (
          <RxPage
            rx={rx}
            onSend={(sample) => { setRx({ sample, tick: 0, paused: false }); show('رفعنا الصورة التجريبية'); }}
            onPause={() => setRx((r) => r && { ...r, paused: !r.paused })}
            onReset={() => setRx(null)}
            onAdd={(ids) => {
              const next = [...cart];
              ids.forEach((id) => { if (!next.some((i) => i.id === id)) next.push({ id, qty: 1 }); });
              setCart(next);
              go('cart');
              show('أضفنا أدوية الوصفة إلى السلة');
            }}
          />
        )}
        {page === 'track' && (
          <Track
            param={param}
            orders={orders}
            href={href}
            go={go}
            onPause={(no) => setOrders((l) => l.map((o) => (o.no === no ? { ...o, paused: !o.paused } : o)))}
          />
        )}
      </div>
    </PhoneStage>
  );
}

interface Nav {
  href: (p: Page, param?: string) => string;
  go: (p: Page, param?: string) => void;
}

/* ───────── home ───────── */
function Home({ reminders, orders, rx, href, go, onReorder, onEdit, onNew, onDrop }: Nav & {
  reminders: Reminder[];
  orders: Order[];
  rx: Rx | null;
  onReorder: (p: Product) => void;
  onEdit: (r: Reminder) => void;
  onNew: () => void;
  onDrop: (r: Reminder) => void;
}) {
  const sorted = [...reminders].sort((a, b) => daysLeft(a) - daysLeft(b));
  const active = orders.find((o) => o.tick < DELIVER_AT);
  return (
    <>
      <header className={x.hero}>
        <h1>دواؤك، محسوب بالأيام</h1>
        <p>{gDate(todayIso(), { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        <div className={x.heroLinks}>
          <Link to={href('rx')} go={() => go('rx')}>
            <Icon name="camera" />
            <span>ارفع وصفة</span>
          </Link>
          <Link to={href('shop')} go={() => go('shop')}>
            <Icon name="search" />
            <span>ابحث في المتجر</span>
          </Link>
        </div>
      </header>

      {active && (
        <Link to={href('track', active.no)} go={() => go('track', active.no)} className={x.banner}>
          <Icon name="truck" />
          <span className={s.grow}>
            <b>طلبك {ORDER_STAGES[stageOf(active)]}</b>
            <Strip cells={4} filled={stageOf(active) + 1} label={`المرحلة ${stageOf(active) + 1} من 4`} />
          </span>
          <Icon name="chevL" />
        </Link>
      )}
      {rx && rx.tick < REVIEW_END && (
        <Link to={href('rx')} go={() => go('rx')} className={x.banner}>
          <Icon name="doc" />
          <span className={s.grow}><b>الصيدلي يراجع وصفتك</b></span>
          <Icon name="chevL" />
        </Link>
      )}

      <section aria-labelledby="ws-refill">
        <div className={x.sectionHead}>
          <h2 id="ws-refill">مواعيد إعادة الصرف</h2>
          <button type="button" className={`${s.btn} ${s.sm}`} onClick={onNew}>
            <Icon name="plus" size={16} />
            تذكير
          </button>
        </div>
        {sorted.length === 0 ? (
          <Empty icon="bell" title="لا توجد تذكيرات" hint="أضف دواءك لنحسب لك الأيام المتبقية." />
        ) : (
          <ul className={x.list}>
            {sorted.map((r) => {
              const p = byId.get(r.product);
              if (!p) return null;
              const left = daysLeft(r);
              const low = left <= 7;
              return (
                <li key={r.id} className={x.refill}>
                  <div className={x.refillTop}>
                    <Link to={href('product', p.id)} go={() => go('product', p.id)} className={x.refillName}>{p.name}</Link>
                    <span className={low ? x.daysLow : x.days}>{left === 0 ? 'نفد' : `بقي ${countLabel(left)}`}</span>
                  </div>
                  <Strip cells={14} filled={Math.ceil((left / r.days) * 14)} low={low} label={`بقي ${left} من ${r.days} يوما`} />
                  <p className={x.meta}>
                    {low && <Tag t="warn">اطلبه الآن</Tag>} ينتهي {gDate(addDays(todayIso(), left))}
                  </p>
                  <div className={x.actions}>
                    <button type="button" className={`${s.btn} ${s.sm} ${low ? s.btnPrimary : ''}`} onClick={() => onReorder(p)}>إعادة الطلب</button>
                    <button type="button" className={x.iconBtn} onClick={() => onEdit(r)} aria-label={`تعديل تذكير ${p.name}`}><Icon name="edit" size={18} /></button>
                    <button type="button" className={x.iconBtn} onClick={() => onDrop(r)} aria-label={`حذف تذكير ${p.name}`}><Icon name="trash" size={18} /></button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}

/* ───────── shop ───────── */
function Shop({ cart, allowed, add, setQty, href, go }: Nav & {
  cart: Item[];
  allowed: string[];
  add: (p: Product) => boolean;
  setQty: (id: string, q: number) => void;
}) {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<Cat | 'all'>('all');
  const term = q.trim();
  const list = PRODUCTS.filter((p) => (cat === 'all' || p.cat === cat) && (!term || p.name.includes(term) || p.note.includes(term)));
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
        <Empty icon="search" title="لا نتائج" hint="جرب اسما آخر أو تصنيفا مختلفا." action={<button type="button" className={s.btn} onClick={() => { setQ(''); setCat('all'); }}>مسح البحث</button>} />
      ) : (
        <ul className={x.grid}>
          {list.map((p) => {
            const qty = cart.find((i) => i.id === p.id)?.qty ?? 0;
            const locked = p.rx && !allowed.includes(p.id);
            return (
              <li key={p.id} className={x.card}>
                <Link to={href('product', p.id)} go={() => go('product', p.id)} className={x.cardLink}>
                  <span className={x.art}><PackArt p={p} size={72} /></span>
                  <b>{p.name}</b>
                  <small>{p.form}</small>
                </Link>
                {p.rx && <span className={x.rxMark}>{locked ? 'يحتاج وصفة' : 'وصفتك معتمدة'}</span>}
                <div className={x.cardFoot}>
                  <strong>{sar(p.price)}</strong>
                  {qty > 0 ? (
                    <Stepper name={p.name} qty={qty} set={(n) => setQty(p.id, n)} />
                  ) : locked ? (
                    <Link to={href('rx')} go={() => go('rx')} className={x.addBtn}>
                      <Icon name="lock" size={18} />
                      <span className={x.srOnly}>ارفع وصفة لطلب {p.name}</span>
                    </Link>
                  ) : (
                    <button type="button" className={x.addBtn} onClick={() => add(p)} aria-label={`أضف ${p.name} إلى السلة`}><Icon name="plus" /></button>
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
function ProductPage({ p, qty, allowed, reminded, add, setQty, remind, back, href, go }: Nav & {
  p: Product;
  qty: number;
  allowed: boolean;
  reminded: boolean;
  add: (p: Product) => boolean;
  setQty: (id: string, q: number) => void;
  remind: (p: Product) => void;
  back: { to: string; go: () => void };
}) {
  const locked = p.rx && !allowed;
  return (
    <>
      <Head title={p.name} sub={p.form} back={back} />
      <div className={x.showcase}><PackArt p={p} size={150} /></div>
      <p className={x.price}>{sar(p.price)} <small>شامل الضريبة</small></p>
      <p>{p.note}</p>
      {p.rx && <p className={x.note}><Icon name="shield" /> {locked ? 'يصرف هذا الدواء بعد مراجعة الصيدلي لوصفتك.' : 'وصفتك معتمدة، يمكنك إضافته.'}</p>}
      <div className={s.stack}>
        {locked ? (
          <Link to={href('rx')} go={() => go('rx')} className={`${s.btn} ${s.btnPrimary}`}>ارفع وصفة</Link>
        ) : qty > 0 ? (
          <div className={s.spread}>
            <Stepper name={p.name} qty={qty} set={(n) => setQty(p.id, n)} />
            <Link to={href('cart')} go={() => go('cart')} className={`${s.btn} ${s.btnPrimary}`}>إلى السلة</Link>
          </div>
        ) : (
          <button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={() => add(p)}>أضف إلى السلة</button>
        )}
        {p.days && (
          <button type="button" className={s.btn} disabled={reminded} onClick={() => remind(p)}>
            <Icon name="bell" size={18} />
            {reminded ? 'التذكير مفعل' : `ذكرني بعد ${countLabel(p.days)}`}
          </button>
        )}
      </div>
    </>
  );
}

/* ───────── cart ───────── */
function Cart({ cart, subtotal, fee, clash, consult, onConsult, setQty, onOrder, href, go }: Nav & {
  cart: Item[];
  subtotal: number;
  fee: number;
  clash: boolean;
  consult: boolean;
  onConsult: () => void;
  setQty: (id: string, q: number) => void;
  onOrder: (district: string, pay: string) => void;
}) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [district, setDistrict] = useState('');
  const [pay, setPay] = useState('بطاقة عند الاستلام');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const eName = name.trim().length < 3 ? 'اكتب اسم المستلم.' : '';
  const ePhone = !/^05\d{8}$/.test(phone.trim()) ? 'رقم من 10 خانات يبدأ بـ 05.' : '';
  const eDistrict = !district ? 'اختر الحي.' : '';
  const blocked = clash && !consult;

  if (cart.length === 0)
    return (
      <>
        <Head title="السلة" />
        <Empty icon="cart" title="سلتك فارغة" hint="أضف منتجا من المتجر أو ارفع وصفة." action={<Link to={href('shop')} go={() => go('shop')} className={`${s.btn} ${s.btnPrimary}`}>تصفح المتجر</Link>} />
      </>
    );

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (eName || ePhone || eDistrict || blocked) return;
    run(() => onOrder(district, pay));
  };
  const total = subtotal + fee;
  return (
    <>
      <Head title="السلة" />
      {clash && (
        <div className={x.clash} role="alert">
          <h2><Icon name="alert" /> روماكس وسيولين لا يجتمعان</h2>
          <p>تنبيه تجريبي للعرض وليس نصيحة طبية. احذف أحدهما، أو اطلب مراجعة الصيدلي قبل التجهيز.</p>
          {consult ? (
            <p><Tag t="info">طلبت مراجعة الصيدلي</Tag></p>
          ) : (
            <div className={x.actions}>
              {CLASH.map((id) => (
                <button key={id} type="button" className={`${s.btn} ${s.sm}`} onClick={() => setQty(id, 0)}>احذف {byId.get(id)?.name}</button>
              ))}
              <button type="button" className={`${s.btn} ${s.sm} ${s.btnPrimary}`} onClick={onConsult}>اطلب المراجعة</button>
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
              <PackArt p={p} size={52} />
              <span className={s.grow}>
                <b>{p.name}</b>
                <small>{sar(p.price * i.qty)}</small>
              </span>
              <Stepper name={p.name} qty={i.qty} set={(n) => setQty(i.id, n)} />
            </li>
          );
        })}
      </ul>

      <div className={x.free}>
        <p>{fee ? `أضف بقيمة ${sar(FREE_FROM - subtotal)} ليصبح التوصيل مجانيا` : 'التوصيل مجاني لهذا الطلب'}</p>
        <Strip cells={10} filled={Math.floor(Math.min(1, subtotal / FREE_FROM) * 10)} label="التقدم نحو التوصيل المجاني" />
      </div>
      <dl className={x.totals}>
        <div><dt>المنتجات</dt><dd>{sar(subtotal)}</dd></div>
        <div><dt>التوصيل</dt><dd>{sar(fee)}</dd></div>
        <div className={x.grand}><dt>الإجمالي</dt><dd>{sar(total)}</dd></div>
        <div><dt>منه ضريبة 15%</dt><dd>{sar((total * 15) / 115, 2)}</dd></div>
      </dl>

      <form className={x.form} onSubmit={submit} noValidate>
        <h2>عنوان التوصيل</h2>
        <label className={s.field}>
          <span>اسم المستلم</span>
          <input className={s.input} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" aria-invalid={tried && !!eName} />
          {tried && eName && <em className={x.err}>{eName}</em>}
        </label>
        <label className={s.field}>
          <span>الجوال</span>
          <input className={s.input} value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder="05XXXXXXXX" dir="ltr" aria-invalid={tried && !!ePhone} />
          {tried && ePhone && <em className={x.err}>{ePhone}</em>}
        </label>
        <label className={s.field}>
          <span>الحي</span>
          <select className={s.input} value={district} onChange={(e) => setDistrict(e.target.value)} aria-invalid={tried && !!eDistrict}>
            <option value="">اختر الحي</option>
            {DISTRICTS.map((d) => <option key={d}>{d}</option>)}
          </select>
          {tried && eDistrict && <em className={x.err}>{eDistrict}</em>}
        </label>
        <div className={x.chips} role="group" aria-label="طريقة الدفع">
          {['بطاقة عند الاستلام', 'نقدا عند الاستلام'].map((m) => (
            <button key={m} type="button" aria-pressed={pay === m} onClick={() => setPay(m)}>{m}</button>
          ))}
        </div>
        {blocked && <p className={x.err}>عالج تعارض الدواءين أعلاه لإتمام الطلب.</p>}
        <button type="submit" className={`${s.btn} ${s.btnPrimary}`} disabled={pending || blocked}>
          {pending ? 'جار إرسال الطلب' : `تأكيد الطلب ${sar(total)}`}
        </button>
      </form>
    </>
  );
}

/* ───────── prescription ───────── */
function RxPage({ rx, onSend, onPause, onReset, onAdd }: {
  rx: Rx | null;
  onSend: (sample: string) => void;
  onPause: () => void;
  onReset: () => void;
  onAdd: (ids: string[]) => void;
}) {
  const [sample, setSample] = useState('');
  const [agree, setAgree] = useState(false);
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const chosen = SAMPLES.find((m) => m.id === rx?.sample);

  if (!rx || !chosen) {
    const submit = (e: FormEvent) => {
      e.preventDefault();
      setTried(true);
      if (!sample || !agree) return;
      run(() => onSend(sample), 1200);
    };
    return (
      <>
        <Head title="طلب بوصفة" sub="رفع تجريبي: لا تلتقط ولا ترسل أي صورة حقيقية." />
        <form className={x.form} onSubmit={submit} noValidate>
          <fieldset className={x.samples}>
            <legend>اختر صورة وصفة تجريبية</legend>
            {SAMPLES.map((m) => (
              <label key={m.id} className={sample === m.id ? x.picked : ''}>
                <input type="radio" name="sample" checked={sample === m.id} onChange={() => setSample(m.id)} />
                <svg width="56" height="70" viewBox="0 0 56 70" aria-hidden="true">
                  <rect x="1" y="1" width="54" height="68" rx="5" fill="#fff" stroke="#b9d2cd" />
                  <path d="M10 14h24M10 24h36M10 32h30M10 40h34" stroke="#8fb5ae" strokeWidth="3" />
                  <path d="M14 58c6-10 10 6 16-2s8 0 12-2" fill="none" stroke="#123b36" strokeWidth="1.5" />
                </svg>
                <span>
                  <b>{m.label}</b>
                  <small>{m.doctor}</small>
                </span>
              </label>
            ))}
          </fieldset>
          {tried && !sample && <p className={x.err}>اختر صورة أولا.</p>}
          <label className={x.check}>
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
            <span>أفهم أن هذا نموذج ولا يصرف أي دواء.</span>
          </label>
          {tried && !agree && <p className={x.err}>يلزم تأكيد هذا البند.</p>}
          <button type="submit" className={`${s.btn} ${s.btnPrimary}`} disabled={pending}>
            <Icon name="camera" size={18} />
            {pending ? 'جار الرفع' : 'ارفع الوصفة'}
          </button>
        </form>
      </>
    );
  }

  const done = rx.tick >= REVIEW_END;
  const at = Math.min(3, 1 + Math.floor(rx.tick / REVIEW_STEP));
  const messages: [Tone, string][] = [
    ['info', 'الصيدلي يقرأ الأسماء والجرعات.'],
    ['info', 'نتأكد من توفر الأدوية.'],
    ['info', 'الصيدلي يعتمد الوصفة.'],
  ];
  const [t, msg] = done ? (['ok', 'اعتمدت الوصفة، الأدوية متاحة لك.'] as [Tone, string]) : messages[at - 1];
  return (
    <>
      <Head title="طلب بوصفة" sub={`${chosen.label}، ${chosen.doctor}`} />
      <div className={x.panel}>
        <Stages names={RX_STAGES} at={at} done={done} />
        <p role="status"><Tag t={t}>{done ? 'معتمدة' : rx.paused ? 'متوقفة مؤقتا' : 'قيد المراجعة'}</Tag> {msg}</p>
        {!done && (
          <button type="button" className={`${s.btn} ${s.sm}`} onClick={onPause} aria-pressed={rx.paused}>
            <Icon name={rx.paused ? 'play' : 'pause'} size={16} />
            {rx.paused ? 'استئناف المحاكاة' : 'إيقاف مؤقت'}
          </button>
        )}
      </div>
      <h2>أدوية الوصفة</h2>
      <ul className={x.list}>
        {chosen.items.map((id) => {
          const p = byId.get(id);
          if (!p) return null;
          return (
            <li key={id} className={x.line}>
              <PackArt p={p} size={52} />
              <span className={s.grow}>
                <b>{p.name}</b>
                <small>{p.form}، {sar(p.price)}</small>
              </span>
              <Tag t={done ? 'ok' : 'warn'}>{done ? 'متوفر' : 'بانتظار'}</Tag>
            </li>
          );
        })}
      </ul>
      <div className={s.stack}>
        {done && <button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={() => onAdd(chosen.items)}>أضف أدوية الوصفة إلى السلة</button>}
        <button type="button" className={s.btn} onClick={onReset}>{done ? 'ارفع وصفة أخرى' : 'إلغاء المراجعة'}</button>
      </div>
    </>
  );
}

/* ───────── delivery ───────── */
function Track({ param, orders, onPause, href, go }: Nav & { param: string; orders: Order[]; onPause: (no: string) => void }) {
  const o = orders.find((i) => i.no === param);
  if (!param)
    return (
      <>
        <Head title="التوصيل" sub="طلباتك من الأحدث إلى الأقدم" />
        {orders.length === 0 ? (
          <Empty icon="truck" title="لا طلبات بعد" action={<Link to={href('shop')} go={() => go('shop')} className={`${s.btn} ${s.btnPrimary}`}>ابدأ الطلب</Link>} />
        ) : (
          <ul className={x.list}>
            {orders.map((i) => (
              <li key={i.no}>
                <Link to={href('track', i.no)} go={() => go('track', i.no)} className={x.order}>
                  <span className={s.spread}>
                    <b dir="ltr">{i.no}</b>
                    <Tag t={stageOf(i) === 3 ? 'ok' : 'info'}>{ORDER_STAGES[stageOf(i)]}</Tag>
                  </span>
                  <small>{namesOf(i.items)}</small>
                  <Strip cells={4} filled={stageOf(i) + 1} label={`المرحلة ${stageOf(i) + 1} من 4`} />
                  <small>{gDate(i.date)}، {sar(i.total)}</small>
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
        <Empty icon="truck" title="لا يوجد طلب بهذا الرقم" action={<Link to={back.to} go={back.go} className={`${s.btn} ${s.btnPrimary}`}>كل الطلبات</Link>} />
      </>
    );
  const stage = stageOf(o);
  const done = stage === 3;
  const eta = Math.max(1, Math.ceil((DELIVER_AT - o.tick) * 1.5));
  return (
    <>
      <Head title={done ? 'وصل طلبك' : `طلبك ${ORDER_STAGES[stage]}`} sub={`رقم ${o.no}`} back={back} />
      <RouteMap tick={o.tick} />
      <div className={x.panel}>
        <Stages names={ORDER_STAGES} at={stage} done={done} />
        <p role="status">
          {done ? 'سلمنا الطلب، وحدثنا تذكيرات إعادة الصرف للأدوية فيه.' : `الوصول التقريبي بعد ${eta} دقيقة (محاكاة مسرعة).`}
        </p>
        {!done && (
          <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => onPause(o.no)} aria-pressed={o.paused}>
            <Icon name={o.paused ? 'play' : 'pause'} size={16} />
            {o.paused ? 'استئناف المحاكاة' : 'إيقاف مؤقت'}
          </button>
        )}
      </div>
      <dl className={x.totals}>
        <div><dt>العنوان</dt><dd>{o.district}</dd></div>
        <div><dt>الدفع</dt><dd>{o.pay}</dd></div>
        {o.items.map((i) => (
          <div key={i.id}><dt>{byId.get(i.id)?.name}</dt><dd><span className={s.num}>{i.qty}</span> × {sar(byId.get(i.id)?.price ?? 0)}</dd></div>
        ))}
        <div className={x.grand}><dt>الإجمالي</dt><dd>{sar(o.total)}</dd></div>
      </dl>
    </>
  );
}
