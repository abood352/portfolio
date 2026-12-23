import '@fontsource/baloo-bhaijaan-2/400.css';
import '@fontsource/baloo-bhaijaan-2/600.css';
import '@fontsource/baloo-bhaijaan-2/800.css';
import '@fontsource/lalezar/400.css';
import { useEffect, useState, type FormEvent } from 'react';
import x from './ghaseel.module.css';
import { Empty, PhoneStage, TabBar, arCount, gDate, sar, timeLabel, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, todayIso, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';

const PAGES = ['home', 'new', 'schedule', 'orders', 'order', 'care'] as const;
type Page = (typeof PAGES)[number];
type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;
type Notify = (text: string, tone?: 'ok' | 'err') => void;

/* ───────── catalog ───────── */
type Service = 'wash' | 'iron' | 'dry';
type Shape = 'thobe' | 'shirt' | 'pants' | 'abaya' | 'scarf' | 'jacket' | 'sheet' | 'duvet';

interface Garment {
  id: string;
  name: string;
  shape: Shape;
  /** price per piece; missing service means we do not offer it */
  price: Partial<Record<Service, number>>;
}

const SERVICES: { id: Service; label: string; hint: string }[] = [
  { id: 'wash', label: 'غسيل وكي', hint: 'غسيل بالماء ثم كي' },
  { id: 'iron', label: 'كي فقط', hint: 'للملابس النظيفة' },
  { id: 'dry', label: 'تنظيف جاف', hint: 'للأقمشة الحساسة' },
];

const GARMENTS: Garment[] = [
  { id: 'thobe', name: 'ثوب', shape: 'thobe', price: { wash: 9, iron: 5, dry: 16 } },
  { id: 'shmagh', name: 'شماغ أو غترة', shape: 'scarf', price: { wash: 6, iron: 3, dry: 10 } },
  { id: 'shirt', name: 'قميص', shape: 'shirt', price: { wash: 7, iron: 4, dry: 13 } },
  { id: 'pants', name: 'بنطال', shape: 'pants', price: { wash: 8, iron: 4, dry: 14 } },
  { id: 'abaya', name: 'عباءة', shape: 'abaya', price: { wash: 14, iron: 8, dry: 22 } },
  { id: 'jacket', name: 'سترة أو جاكيت', shape: 'jacket', price: { iron: 9, dry: 26 } },
  { id: 'sheet', name: 'ملاءة سرير', shape: 'sheet', price: { wash: 12, iron: 7 } },
  { id: 'duvet', name: 'لحاف', shape: 'duvet', price: { wash: 34, dry: 45 } },
];

const BY_ID = new Map(GARMENTS.map((g) => [g.id, g]));
const MAX_QTY = 30;
const MIN_ORDER = 30;
const FREE_DELIVERY = 80;
const DELIVERY_FEE = 12;
const EXPRESS_RATE = 0.5;
const VAT = 0.15;

/** basket keys are `garment.service` */
type Basket = Record<string, number>;

interface Draft {
  basket: Basket;
  express: boolean;
}

interface Care {
  starch: 'none' | 'light' | 'firm';
  finish: 'fold' | 'hang';
  scent: 'lavender' | 'plain';
  note: string;
}

const STARCH: { id: Care['starch']; label: string }[] = [
  { id: 'none', label: 'بدون نشا' },
  { id: 'light', label: 'نشا خفيف' },
  { id: 'firm', label: 'نشا ثقيل' },
];
const FINISH: { id: Care['finish']; label: string }[] = [
  { id: 'hang', label: 'على علاقة' },
  { id: 'fold', label: 'مطوي' },
];
const SCENT: { id: Care['scent']; label: string }[] = [
  { id: 'lavender', label: 'برائحة الخزامى' },
  { id: 'plain', label: 'بدون عطر' },
];

interface Slot {
  day: string;
  from: number;
}

interface Order {
  id: string;
  basket: Basket;
  express: boolean;
  care: Care;
  pickup: Slot;
  delivery: Slot;
  address: string;
  phone: string;
  /** simulation clock, seconds */
  tick: number;
  paused: boolean;
  cancelled: boolean;
}

const WINDOWS = [8 * 60, 11 * 60, 16 * 60, 20 * 60];
const WINDOW_LENGTH = 120;

const STAGES = [
  { title: 'الموعد محجوز', note: 'سيتصل المندوب قبل وصوله', at: 0 },
  { title: 'استلمنا الملابس', note: 'عددنا القطع ووضعنا عليها بطاقة طلبك', at: 6 },
  { title: 'داخل الغسالة', note: 'الغسيل حسب تفضيلاتك', at: 12 },
  { title: 'الكي والتجهيز', note: 'كي ثم طي أو تعليق', at: 30 },
  { title: 'في الطريق إليك', note: 'المندوب متجه إلى عنوانك', at: 40 },
  { title: 'تم التسليم', note: 'نتمنى أن تكون راضيا', at: 50 },
];
const END = STAGES[STAGES.length - 1].at;

const ADDRESSES = ['حي الياسمين، شارع الندى، مبنى 14، الرياض', 'حي الملقا، برج المكتب، الدور 3، الرياض'];

/* ───────── derived ───────── */
const money = (n: number) => sar(n, Number.isInteger(n) ? 0 : 2);
const pieces = (b: Basket) => Object.values(b).reduce((a, n) => a + n, 0);
const piecesLabel = (n: number) => arCount(n, 'قطعة واحدة', 'قطعتان', 'قطع', 'قطعة');

function lines(basket: Basket) {
  return Object.entries(basket).flatMap(([key, qty]) => {
    const [gid, service] = key.split('.') as [string, Service];
    const garment = BY_ID.get(gid);
    const price = garment?.price[service];
    if (!garment || price === undefined || qty <= 0) return [];
    return [{ key, garment, service, qty, total: price * qty }];
  });
}

function priceOf(basket: Basket, express: boolean) {
  const items = lines(basket).reduce((a, l) => a + l.total, 0);
  const rush = express ? items * EXPRESS_RATE : 0;
  const delivery = items === 0 || items + rush >= FREE_DELIVERY ? 0 : DELIVERY_FEE;
  const vat = Math.round((items + rush + delivery) * VAT * 100) / 100;
  return { items, rush, delivery, vat, total: items + rush + delivery + vat };
}

const stageOf = (tick: number) => STAGES.reduce((found, st, i) => (tick >= st.at ? i : found), 0);
const isLive = (o: Order) => !o.cancelled && o.tick < END;
const slotLabel = (slot: Slot) => `${gDate(slot.day, { weekday: 'long', day: 'numeric', month: 'long' })}، ${timeLabel(slot.from)} إلى ${timeLabel(slot.from + WINDOW_LENGTH)}`;
/** minutes from today 00:00, used to compare slots */
const slotMinutes = (slot: Slot) => Math.round((Date.parse(slot.day) - Date.parse(todayIso())) / 60_000) + slot.from;
const minGap = (express: boolean) => (express ? 24 : 48) * 60;
function slotPassed(slot: Slot) {
  const now = new Date();
  return slot.day === todayIso() && slot.from <= now.getHours() * 60 + now.getMinutes();
}

function seedOrders(): Order[] {
  const base = { address: ADDRESSES[0], phone: '0551284730', paused: false, cancelled: false };
  return [
    {
      ...base,
      id: 'GH-4821',
      basket: { 'thobe.wash': 4, 'shmagh.wash': 2, 'abaya.dry': 1 },
      express: false,
      care: { starch: 'light', finish: 'hang', scent: 'lavender', note: '' },
      pickup: { day: addDays(todayIso(), -1), from: WINDOWS[2] },
      delivery: { day: addDays(todayIso(), 1), from: WINDOWS[2] },
      tick: 17,
    },
    {
      ...base,
      id: 'GH-4610',
      basket: { 'shirt.iron': 6, 'pants.wash': 3, 'duvet.wash': 1 },
      express: false,
      care: { starch: 'none', finish: 'fold', scent: 'plain', note: '' },
      pickup: { day: addDays(todayIso(), -12), from: WINDOWS[0] },
      delivery: { day: addDays(todayIso(), -10), from: WINDOWS[1] },
      tick: END,
    },
  ];
}

/* ───────── drawings ───────── */
const SHAPES: Record<Shape, string> = {
  thobe: 'M9 3h6l5 4-2 4-2-1 1 11H7L8 10 6 11 4 7z',
  shirt: 'M8 3l4 3 4-3 5 4-2 4-3-1v10H8V10l-3 1-2-4z',
  pants: 'M7 3h10l2 18h-5l-2-11-2 11H5z',
  abaya: 'M10 3h4l3 3 4 8-3 2-2-4 3 9H5l3-9-2 4-3-2 4-8z',
  scarf: 'M3 5h18l-9 15zM3 5l4 12M21 5l-4 12',
  jacket: 'M8 3l4 7 4-7 5 4v13h-4v-8 8H7v-8 8H3V7z',
  sheet: 'M3 6h18v13H3zM3 10h18M7 6v4',
  duvet: 'M4 4h16v16H4zM4 12h16M12 4v16',
};

function GarmentArt({ shape }: { shape: Shape }) {
  return (
    <svg className={x.art} viewBox="0 0 24 24" aria-hidden="true">
      <path d={SHAPES[shape]} />
    </svg>
  );
}

/** washing machine door: water level is the progress, clothes tumble while running */
function Drum({ progress, running, label }: { progress: number; running: boolean; label: string }) {
  const pct = Math.round(Math.max(0, Math.min(1, progress)) * 100);
  const level = 172 - pct * 1.4;
  return (
    <div className={`${x.drum} ${running ? x.running : ''}`} role="img" aria-label={`${label}، اكتمل ${pct} بالمئة`}>
      <svg viewBox="0 0 200 200" aria-hidden="true">
        <defs>
          <clipPath id="ghaseel-glass">
            <circle cx="100" cy="100" r="74" />
          </clipPath>
        </defs>
        <circle cx="100" cy="100" r="96" className={x.door} />
        <circle cx="100" cy="100" r="80" className={x.gasket} />
        <circle cx="100" cy="100" r="74" className={x.glass} />
        <g clipPath="url(#ghaseel-glass)">
          <g style={{ transform: `translateY(${level}px)` }} className={x.level}>
            <path className={x.waveBack} d="M-120 6q30-14 60 0t60 0t60 0t60 0t60 0t60 0V220H-120z" />
            <path className={x.waveFront} d="M-120 10q30 14 60 0t60 0t60 0t60 0t60 0t60 0V220H-120z" />
          </g>
          <g className={x.tumble}>
            <path className={x.clothA} d="M70 52l12-6 12 6-5 9-4-2v22H79V59l-4 2z" />
            <path className={x.clothB} d="M128 112c14-6 28 6 20 16s-10 2-22 8-20-4-12-12 6-9 14-12z" />
            <path className={x.clothC} d="M56 118h20l4 30H68l-4-18-4 18H48z" />
          </g>
          <circle cx="62" cy="96" r="5" className={x.bubble} />
          <circle cx="136" cy="70" r="8" className={x.bubble} />
          <circle cx="118" cy="148" r="4" className={x.bubble} />
        </g>
        <path d="M48 78a58 58 0 0 1 34-36" className={x.shine} />
        <rect x="182" y="86" width="12" height="28" rx="6" className={x.handle} />
      </svg>
      <strong className={x.pct}>
        <span className={s.num}>{pct}</span>%
      </strong>
    </div>
  );
}

function Choices<T extends string>({ legend, options, value, onChange }: { legend: string; options: { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <fieldset className={x.choices}>
      <legend>{legend}</legend>
      <div>
        {options.map((o) => (
          <button key={o.id} type="button" className={x.chip} aria-pressed={value === o.id} onClick={() => onChange(o.id)}>
            {value === o.id && <Icon name="check" size={14} />}
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function Header({ title, sub, back }: { title: string; sub?: string; back?: { to: string; go: () => void; label: string } }) {
  return (
    <header className={x.header}>
      {back && (
        <Link to={back.to} go={back.go} className={x.back}>
          <Icon name="arrowR" size={18} />
          {back.label}
        </Link>
      )}
      <h1>{title}</h1>
      {sub && <p>{sub}</p>}
    </header>
  );
}

function Receipt({ basket, express }: Draft) {
  const p = priceOf(basket, express);
  const rows: [string, number][] = [['الغسيل والكي', p.items]];
  if (express) rows.push(['الخدمة المستعجلة', p.rush]);
  rows.push(['التوصيل', p.delivery], ['ضريبة القيمة المضافة 15%', p.vat]);
  return (
    <dl className={x.receipt}>
      {rows.map(([name, value]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{name === 'التوصيل' && value === 0 ? 'مجانا' : money(value)}</dd>
        </div>
      ))}
      <div className={x.total}>
        <dt>الإجمالي التقديري</dt>
        <dd>{money(p.total)}</dd>
      </div>
    </dl>
  );
}

/* ───────── pages ───────── */
function Home({ orders, href, go, reorder }: { orders: Order[]; href: Href; go: Go; reorder: (o: Order) => void }) {
  const live = orders.find(isLive);
  const last = orders.find((o) => !isLive(o) && !o.cancelled);
  return (
    <div className={x.page}>
      <Header title="غسيلك علينا" sub="نستلم من بابك ونعيده نظيفا ومكويا" />
      {live ? (
        <section className={x.hero}>
          <Drum progress={live.tick / END} running={!live.paused} label={STAGES[stageOf(live.tick)].title} />
          <h2>{STAGES[stageOf(live.tick)].title}</h2>
          <p>
            الطلب <span className={s.num}>{live.id}</span>، {piecesLabel(pieces(live.basket))}
          </p>
          <p>التسليم {slotLabel(live.delivery)}</p>
          <Link to={href('order', live.id)} go={() => go('order', live.id)} className={x.primary}>
            تتبع الطلب
            <Icon name="chevL" size={16} />
          </Link>
        </section>
      ) : (
        <section className={x.hero}>
          <Drum progress={0} running={false} label="الغسالة فارغة" />
          <h2>الغسالة فارغة</h2>
          <p>لا يوجد طلب قيد التنفيذ</p>
          <Link to={href('new')} go={() => go('new')} className={x.primary}>
            ابدأ طلبا جديدا
          </Link>
        </section>
      )}
      {last && (
        <section className={x.card}>
          <h2>كرر طلبك السابق</h2>
          <ul className={x.plain}>
            {lines(last.basket).map((l) => (
              <li key={l.key}>
                <span>
                  {l.garment.name} <small>{SERVICES.find((v) => v.id === l.service)?.label}</small>
                </span>
                <b className={s.num}>{l.qty}</b>
              </li>
            ))}
          </ul>
          <button type="button" className={x.ghost} onClick={() => reorder(last)}>
            <Icon name="refresh" size={18} />
            أضف نفس القطع
          </button>
        </section>
      )}
      <section className={x.card}>
        <h2>أسعار القطعة قبل الضريبة</h2>
        <ul className={x.plain}>
          {GARMENTS.slice(0, 5).map((g) => (
            <li key={g.id}>
              <span>{g.name}</span>
              <span>من {money(Math.min(...Object.values(g.price)))}</span>
            </li>
          ))}
        </ul>
        <p className={x.muted}>التوصيل مجاني للطلبات من {money(FREE_DELIVERY)} فأكثر.</p>
      </section>
    </div>
  );
}

function NewOrder({ draft, setDraft, href, go }: { draft: Draft; setDraft: (f: (d: Draft) => Draft) => void; href: Href; go: Go }) {
  const [service, setService] = useState<Service>('wash');
  const [error, setError] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const price = priceOf(draft.basket, draft.express);
  const count = pieces(draft.basket);

  const change = (key: string, delta: number) => {
    setError('');
    setDraft((d) => {
      const basket = { ...d.basket };
      const next = Math.min(MAX_QTY, (basket[key] ?? 0) + delta);
      if (next <= 0) delete basket[key];
      else basket[key] = next;
      return { ...d, basket };
    });
  };

  const next = () => {
    if (count === 0) setError('أضف قطعة واحدة على الأقل قبل اختيار الموعد.');
    else if (price.items < MIN_ORDER) setError(`الحد الأدنى للطلب ${money(MIN_ORDER)} قبل التوصيل والضريبة.`);
    else go('schedule');
  };

  const shown = GARMENTS.filter((g) => g.price[service] !== undefined);

  return (
    <div className={x.page}>
      <Header title="طلب جديد" sub="اختر الخدمة ثم عد القطع. يمكنك الجمع بين أكثر من خدمة." />
      <div className={x.tabs3} role="group" aria-label="نوع الخدمة">
        {SERVICES.map((v) => {
          const n = lines(draft.basket).reduce((a, l) => (l.service === v.id ? a + l.qty : a), 0);
          return (
            <button key={v.id} type="button" aria-pressed={service === v.id} onClick={() => setService(v.id)}>
              <span>{v.label}</span>
              <small>{n ? piecesLabel(n) : v.hint}</small>
            </button>
          );
        })}
      </div>
      <ul className={x.items}>
        {shown.map((g) => {
          const key = `${g.id}.${service}`;
          const qty = draft.basket[key] ?? 0;
          return (
            <li key={key} className={qty ? x.picked : undefined}>
              <GarmentArt shape={g.shape} />
              <div>
                <strong>{g.name}</strong>
                <small>{money(g.price[service] ?? 0)} للقطعة</small>
              </div>
              <div className={x.stepper}>
                <button type="button" aria-label={`أنقص ${g.name}`} disabled={!qty} onClick={() => change(key, -1)}>
                  <Icon name="minus" size={18} />
                </button>
                <output className={s.num} aria-live="polite">
                  {qty}
                </output>
                <button type="button" aria-label={`أضف ${g.name}`} disabled={qty >= MAX_QTY} onClick={() => change(key, 1)}>
                  <Icon name="plus" size={18} />
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      <button type="button" className={x.express} aria-pressed={draft.express} onClick={() => setDraft((d) => ({ ...d, express: !d.express }))}>
        <Icon name="zap" size={22} />
        <span>
          <strong>خدمة مستعجلة خلال 24 ساعة</strong>
          <small>تضيف 50% على سعر القطع. العادية خلال 48 ساعة.</small>
        </span>
        <b>{draft.express ? 'مفعلة' : 'غير مفعلة'}</b>
      </button>
      {count > 0 ? (
        <section className={x.card}>
          <h2>تقدير السعر</h2>
          <ul className={x.plain}>
            {lines(draft.basket).map((l) => (
              <li key={l.key}>
                <span>
                  <b className={s.num}>{l.qty}</b> × {l.garment.name} <small>{SERVICES.find((v) => v.id === l.service)?.label}</small>
                </span>
                <span>{money(l.total)}</span>
              </li>
            ))}
          </ul>
          <Receipt basket={draft.basket} express={draft.express} />
          <p className={x.muted}>
            <Link to={href('care')} go={() => go('care')} className={x.inline}>
              عدل تفضيلات العناية
            </Link>
          </p>
          <button type="button" className={x.ghost} onClick={() => setConfirmClear(true)}>
            <Icon name="trash" size={18} />
            أفرغ السلة
          </button>
        </section>
      ) : (
        <Empty icon="bag" title="السلة فارغة" hint="اضغط زر الإضافة بجانب أي قطعة ليظهر السعر التقديري." />
      )}
      {error && (
        <p className={x.error} role="alert">
          {error}
        </p>
      )}
      <div className={x.bar}>
        <div>
          <small>{count ? piecesLabel(count) : 'لم تضف قطعا'}</small>
          <strong>{money(price.total)}</strong>
        </div>
        <button type="button" className={x.primary} onClick={next}>
          اختر الموعد
          <Icon name="chevL" size={16} />
        </button>
      </div>
      {confirmClear && (
        <Dialog title="إفراغ السلة؟" onClose={() => setConfirmClear(false)}>
          <p>ستحذف كل القطع التي عددتها.</p>
          <div className={x.actions}>
            <button
              type="button"
              className={`${s.btn} ${s.btnDanger}`}
              onClick={() => {
                setDraft(() => ({ basket: {}, express: false }));
                setConfirmClear(false);
              }}
            >
              أفرغ السلة
            </button>
            <button type="button" className={s.btn} onClick={() => setConfirmClear(false)}>
              تراجع
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

function SlotPicker({ legend, days, value, onChange, blocked }: { legend: string; days: string[]; value: Slot; onChange: (v: Slot) => void; blocked: (v: Slot) => boolean }) {
  return (
    <fieldset className={x.slots}>
      <legend>{legend}</legend>
      <div className={x.days}>
        {days.map((day) => (
          <button key={day} type="button" aria-pressed={value.day === day} disabled={WINDOWS.every((from) => blocked({ day, from }))} onClick={() => onChange({ day, from: WINDOWS.find((from) => !blocked({ day, from })) ?? value.from })}>
            <small>{day === todayIso() ? 'اليوم' : gDate(day, { weekday: 'long' })}</small>
            <b>{gDate(day, { day: 'numeric', month: 'short' })}</b>
          </button>
        ))}
      </div>
      <div className={x.windows}>
        {WINDOWS.map((from) => (
          <button key={from} type="button" aria-pressed={value.from === from && !blocked(value)} disabled={blocked({ day: value.day, from })} onClick={() => onChange({ day: value.day, from })}>
            {timeLabel(from)} إلى {timeLabel(from + WINDOW_LENGTH)}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function Schedule({ draft, care, href, go, place }: { draft: Draft; care: Care; href: Href; go: Go; place: (o: Omit<Order, 'id' | 'tick' | 'paused' | 'cancelled'>) => void }) {
  const [pending, run] = usePending();
  const pickupDays = [0, 1, 2, 3].map((n) => addDays(todayIso(), n));
  const deliveryDays = [1, 2, 3, 4, 5, 6].map((n) => addDays(todayIso(), n));
  const allSlots = (days: string[]) => days.flatMap((day) => WINDOWS.map((from) => ({ day, from })));
  const [pickupChoice, setPickup] = useState<Slot | null>(null);
  const [deliveryChoice, setDelivery] = useState<Slot | null>(null);
  const [address, setAddress] = useState(ADDRESSES[0]);
  const [custom, setCustom] = useState('');
  const [phone, setPhone] = useState('0551284730');
  const [tried, setTried] = useState(false);

  if (priceOf(draft.basket, draft.express).items < MIN_ORDER) {
    return (
      <div className={x.page}>
        <Header title="الموعد" />
        <Empty
          icon="bag"
          title={pieces(draft.basket) ? "الطلب أقل من الحد الأدنى" : "لا توجد قطع لجدولتها"}
          hint={`أضف قطعا بقيمة ${money(MIN_ORDER)} على الأقل ثم عد لاختيار الموعد.`}
          action={
            <Link to={href('new')} go={() => go('new')} className={x.primary}>
              أضف القطع
            </Link>
          }
        />
      </div>
    );
  }

  const pickup = pickupChoice && !slotPassed(pickupChoice) ? pickupChoice : (allSlots(pickupDays).find((v) => !slotPassed(v)) ?? { day: pickupDays[1], from: WINDOWS[0] });
  const tooSoon = (v: Slot) => slotMinutes(v) - slotMinutes(pickup) < minGap(draft.express);
  const delivery = deliveryChoice && !tooSoon(deliveryChoice) ? deliveryChoice : (allSlots(deliveryDays).find((v) => !tooSoon(v)) ?? { day: deliveryDays[5], from: WINDOWS[3] });

  const finalAddress = address === 'other' ? custom.trim() : address;
  const addressError = finalAddress.length < 10 ? 'اكتب الحي والشارع ورقم المبنى.' : '';
  const phoneError = /^05\d{8}$/.test(phone) ? '' : 'رقم الجوال 10 أرقام ويبدأ بـ 05.';

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (addressError || phoneError) return;
    run(() => place({ basket: draft.basket, express: draft.express, care, pickup, delivery, address: finalAddress, phone }));
  };

  return (
    <form className={x.page} onSubmit={submit} noValidate>
      <Header title="متى نمر عليك؟" back={{ to: href('new'), go: () => go('new'), label: 'القطع' }} />
      <SlotPicker legend="موعد الاستلام" days={pickupDays} value={pickup} onChange={setPickup} blocked={slotPassed} />
      <SlotPicker legend="موعد التسليم" days={deliveryDays} value={delivery} onChange={setDelivery} blocked={tooSoon} />
      <p className={x.muted}>أقرب تسليم بعد {draft.express ? '24' : '48'} ساعة من الاستلام.</p>
      <section className={x.card}>
        <label className={s.field}>
          <span>العنوان</span>
          <select className={s.input} value={address} onChange={(e) => setAddress(e.target.value)}>
            {ADDRESSES.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
            <option value="other">عنوان آخر</option>
          </select>
        </label>
        {address === 'other' && (
          <label className={s.field}>
            <span>العنوان الجديد</span>
            <input className={s.input} value={custom} maxLength={90} onChange={(e) => setCustom(e.target.value)} aria-invalid={tried && !!addressError} />
          </label>
        )}
        {tried && addressError && <p className={x.error}>{addressError}</p>}
        <label className={s.field}>
          <span>رقم الجوال</span>
          <input className={`${s.input} ${x.ltr}`} inputMode="numeric" autoComplete="off" value={phone} maxLength={10} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))} aria-invalid={tried && !!phoneError} />
        </label>
        {tried && phoneError && <p className={x.error}>{phoneError}</p>}
      </section>
      <section className={x.card}>
        <h2>الملخص</h2>
        <p className={x.muted}>
          {piecesLabel(pieces(draft.basket))}، {STARCH.find((v) => v.id === care.starch)?.label}، {FINISH.find((v) => v.id === care.finish)?.label}. الدفع نقدا أو بالبطاقة عند التسليم.
        </p>
        <Receipt basket={draft.basket} express={draft.express} />
      </section>
      <button type="submit" className={`${x.primary} ${x.wide}`} disabled={pending}>
        {pending ? 'جار تأكيد الطلب' : 'أكد الطلب'}
      </button>
    </form>
  );
}

function Orders({ orders, href, go, reorder }: { orders: Order[]; href: Href; go: Go; reorder: (o: Order) => void }) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const found = orders.filter((o) => !q || o.id.toLowerCase().includes(q) || lines(o.basket).some((l) => l.garment.name.includes(q)));
  return (
    <div className={x.page}>
      <Header title="طلباتي" />
      <label className={s.field}>
        <span>ابحث برقم الطلب أو اسم القطعة</span>
        <input className={s.input} type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      {found.length === 0 ? (
        <Empty
          icon="search"
          title={orders.length ? 'لا توجد نتائج' : 'لا توجد طلبات بعد'}
          hint={orders.length ? 'جرب كلمة أخرى مثل ثوب أو عباءة.' : 'طلبك الأول يظهر هنا.'}
          action={
            orders.length ? (
              <button type="button" className={x.ghost} onClick={() => setQuery('')}>
                امسح البحث
              </button>
            ) : (
              <Link to={href('new')} go={() => go('new')} className={x.primary}>
                طلب جديد
              </Link>
            )
          }
        />
      ) : (
        <ul className={x.orders}>
          {found.map((o) => (
            <li key={o.id} className={x.tagCard}>
              <Link to={href('order', o.id)} go={() => go('order', o.id)} className={x.orderLink}>
                <strong className={s.num}>{o.id}</strong>
                <span className={`${x.status} ${o.cancelled ? x.stOff : isLive(o) ? x.stLive : x.stDone}`}>
                  <Icon name={o.cancelled ? 'x' : isLive(o) ? 'clock' : 'check'} size={14} />
                  {o.cancelled ? 'ملغى' : STAGES[stageOf(o.tick)].title}
                </span>
                <small>
                  {gDate(o.pickup.day)}، {piecesLabel(pieces(o.basket))}، {money(priceOf(o.basket, o.express).total)}
                </small>
              </Link>
              <button type="button" className={x.ghost} onClick={() => reorder(o)}>
                <Icon name="refresh" size={16} />
                أعد الطلب
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function OrderPage({ order, update, href, go, reorder, notify }: { order: Order | undefined; update: (id: string, f: (o: Order) => Order) => void; href: Href; go: Go; reorder: (o: Order) => void; notify: Notify }) {
  const [asking, setAsking] = useState(false);
  const running = !!order && isLive(order) && !order.paused;
  const id = order?.id;

  useEffect(() => {
    if (!running || !id) return;
    const timer = setInterval(() => update(id, (o) => ({ ...o, tick: Math.min(END, o.tick + 1) })), 1000);
    return () => clearInterval(timer);
  }, [running, id, update]);

  const back = { to: href('orders'), go: () => go('orders'), label: 'طلباتي' };

  if (!order) {
    return (
      <div className={x.page}>
        <Header title="الطلب غير موجود" back={back} />
        <Empty
          icon="search"
          title="لم نعثر على هذا الطلب"
          hint="ربما تغير الرابط أو أعيدت البيانات."
          action={
            <Link to={href('orders')} go={() => go('orders')} className={x.primary}>
              عرض كل الطلبات
            </Link>
          }
        />
      </div>
    );
  }

  const stage = stageOf(order.tick);
  return (
    <div className={x.page}>
      <Header title={`الطلب ${order.id}`} back={back} />
      {order.cancelled ? (
        <section className={x.card}>
          <h2>ألغي هذا الطلب</h2>
          <p className={x.muted}>لم يحتسب عليك أي مبلغ.</p>
        </section>
      ) : (
        <section className={x.hero}>
          <Drum progress={order.tick / END} running={running} label={STAGES[stage].title} />
          <h2 aria-live="polite">{STAGES[stage].title}</h2>
          <p>{STAGES[stage].note}</p>
          {isLive(order) && (
            <>
              <button type="button" className={x.ghost} onClick={() => update(order.id, (o) => ({ ...o, paused: !o.paused }))}>
                <Icon name={order.paused ? 'play' : 'pause'} size={16} />
                {order.paused ? 'استأنف المحاكاة' : 'أوقف المحاكاة مؤقتا'}
              </button>
              <p className={x.muted}>المراحل هنا محاكاة سريعة للتجربة.</p>
            </>
          )}
        </section>
      )}
      {!order.cancelled && (
        <ol className={x.timeline}>
          {STAGES.map((st, i) => (
            <li key={st.title} className={i < stage || order.tick >= END ? x.done : i === stage ? x.now : undefined} aria-current={i === stage ? 'step' : undefined}>
              <span className={x.dot}>{i < stage || order.tick >= END ? <Icon name="check" size={14} /> : <b className={s.num}>{i + 1}</b>}</span>
              <div>
                <strong>{st.title}</strong>
                <small>{i < stage || order.tick >= END ? 'اكتملت' : i === stage ? 'المرحلة الحالية' : 'قادمة'}</small>
              </div>
            </li>
          ))}
        </ol>
      )}
      <section className={x.card}>
        <h2>تفاصيل الطلب</h2>
        <dl className={x.details}>
          <dt>الاستلام</dt>
          <dd>{slotLabel(order.pickup)}</dd>
          <dt>التسليم</dt>
          <dd>{slotLabel(order.delivery)}</dd>
          <dt>العنوان</dt>
          <dd>{order.address}</dd>
          <dt>العناية</dt>
          <dd>
            {STARCH.find((v) => v.id === order.care.starch)?.label}، {FINISH.find((v) => v.id === order.care.finish)?.label}، {SCENT.find((v) => v.id === order.care.scent)?.label}
            {order.care.note && <span className={x.noteLine}>{order.care.note}</span>}
          </dd>
        </dl>
        <ul className={x.plain}>
          {lines(order.basket).map((l) => (
            <li key={l.key}>
              <span>
                <b className={s.num}>{l.qty}</b> × {l.garment.name} <small>{SERVICES.find((v) => v.id === l.service)?.label}</small>
              </span>
              <span>{money(l.total)}</span>
            </li>
          ))}
        </ul>
        <Receipt basket={order.basket} express={order.express} />
      </section>
      <button type="button" className={`${x.ghost} ${x.wide}`} onClick={() => reorder(order)}>
        <Icon name="refresh" size={18} />
        اطلب نفس القطع مجددا
      </button>
      {isLive(order) && stage === 0 && (
        <button type="button" className={`${s.btn} ${s.btnDanger} ${x.wide}`} onClick={() => setAsking(true)}>
          ألغ الطلب
        </button>
      )}
      {asking && (
        <Dialog title="إلغاء الطلب؟" onClose={() => setAsking(false)}>
          <p>سيلغى موعد الاستلام المحجوز.</p>
          <div className={x.actions}>
            <button
              type="button"
              className={`${s.btn} ${s.btnDanger}`}
              onClick={() => {
                update(order.id, (o) => ({ ...o, cancelled: true }));
                setAsking(false);
                notify('ألغي الطلب');
              }}
            >
              ألغ الطلب
            </button>
            <button type="button" className={s.btn} onClick={() => setAsking(false)}>
              أبق الطلب
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

function CarePage({ care, save }: { care: Care; save: (c: Care) => void }) {
  const [form, setForm] = useState<Care>(care);
  const [pending, run] = usePending();
  const noteError = form.note.length > 120 ? 'اختصر الملاحظة إلى 120 حرفا.' : /\d{8,}/.test(form.note) ? 'لا تكتب أرقام جوال أو بطاقات في الملاحظة.' : '';
  const dirty = JSON.stringify(form) !== JSON.stringify(care);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!noteError) run(() => save({ ...form, note: form.note.trim() }), 500);
  };
  return (
    <form className={x.page} onSubmit={submit}>
      <Header title="تفضيلات العناية" sub="تطبق على كل طلب جديد تؤكده." />
      <Choices legend="نشا الثوب والشماغ" options={STARCH} value={form.starch} onChange={(starch) => setForm({ ...form, starch })} />
      <Choices legend="طريقة التسليم" options={FINISH} value={form.finish} onChange={(finish) => setForm({ ...form, finish })} />
      <Choices legend="العطر" options={SCENT} value={form.scent} onChange={(scent) => setForm({ ...form, scent })} />
      <label className={s.field}>
        <span>ملاحظة للمغسلة</span>
        <textarea className={s.input} rows={3} value={form.note} placeholder="مثال: بقعة قهوة على كم القميص الأبيض" onChange={(e) => setForm({ ...form, note: e.target.value })} aria-invalid={!!noteError} />
        <small className={x.muted}>
          <span className={s.num}>{form.note.length}</span> من 120 حرفا
        </small>
      </label>
      {noteError && (
        <p className={x.error} role="alert">
          {noteError}
        </p>
      )}
      <button type="submit" className={`${x.primary} ${x.wide}`} disabled={pending || !dirty || !!noteError}>
        {pending ? 'جار الحفظ' : dirty ? 'احفظ التفضيلات' : 'التفضيلات محفوظة'}
      </button>
    </form>
  );
}

const TITLES: Record<Page, string> = { home: 'الرئيسية', new: 'طلب جديد', schedule: 'الموعد', orders: 'طلباتي', order: 'تتبع الطلب', care: 'العناية' };

export default function Ghaseel() {
  const { page, param, go, href } = useRoute('ghaseel', PAGES, PAGES[0]);
  const [orders, setOrders] = usePersisted<Order[]>('ghaseel:orders', seedOrders);
  const [draft, setDraft] = usePersisted<Draft>('ghaseel:draft', { basket: {}, express: false });
  const [care, setCare] = usePersisted<Care>('ghaseel:care', { starch: 'light', finish: 'hang', scent: 'lavender', note: '' });
  const [toast, notify] = useToast();
  useTitle(`${TITLES[page]} — غسيل`);

  const [update] = useState(() => (id: string, f: (o: Order) => Order) => setOrders((all) => all.map((o) => (o.id === id ? f(o) : o))));

  const reorder = (o: Order) => {
    setDraft({ basket: { ...o.basket }, express: o.express });
    notify('أضفنا قطع الطلب إلى السلة');
    go('new');
  };

  const place = (data: Omit<Order, 'id' | 'tick' | 'paused' | 'cancelled'>) => {
    const id = `GH-${Math.max(4800, ...orders.map((o) => Number(o.id.slice(3)))) + 1}`;
    setOrders((all) => [{ ...data, id, tick: 0, paused: false, cancelled: false }, ...all]);
    setDraft({ basket: {}, express: false });
    notify('تم تأكيد طلبك');
    go('order', id);
  };

  const current: Page = page === 'order' ? 'orders' : page === 'schedule' ? 'new' : page;

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      aside={
        <div className={x.aside}>
          <p className={x.brand}>غسيل</p>
          <p>مغسلة عند الطلب: عد قطعك، حدد موعدين، وتابع دوران الغسالة حتى يصلك كل شيء إلى الباب.</p>
          <p>تجربة واجهة ببيانات خيالية.</p>
        </div>
      }
      tabs={
        <TabBar<Page>
          current={current}
          href={(p) => href(p)}
          go={(p) => go(p)}
          items={[
            { id: 'home', label: 'الرئيسية', icon: 'home' },
            { id: 'new', label: 'طلب جديد', icon: 'plus', count: pieces(draft.basket) },
            { id: 'orders', label: 'طلباتي', icon: 'receipt', count: orders.filter(isLive).length },
            { id: 'care', label: 'العناية', icon: 'sliders' },
          ]}
        />
      }
      overlay={<Toast toast={toast} />}
    >
      {page === 'home' && <Home orders={orders} href={href} go={go} reorder={reorder} />}
      {page === 'new' && <NewOrder draft={draft} setDraft={setDraft} href={href} go={go} />}
      {page === 'schedule' && <Schedule draft={draft} care={care} href={href} go={go} place={place} />}
      {page === 'orders' && <Orders orders={orders} href={href} go={go} reorder={reorder} />}
      {page === 'order' && <OrderPage order={orders.find((o) => o.id === param)} update={update} href={href} go={go} reorder={reorder} notify={notify} />}
      {page === 'care' && (
        <CarePage
          care={care}
          save={(c) => {
            setCare(c);
            notify('حفظت تفضيلاتك');
          }}
        />
      )}
    </PhoneStage>
  );
}
