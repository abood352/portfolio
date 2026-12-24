import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/500.css';
import '@fontsource/tajawal/700.css';
import '@fontsource/noto-kufi-arabic/700.css';
import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react';
import x from './ghaseel.module.css';
import { PhoneStage, arCount, gDate, sar, timeLabel, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, usePersisted, useRoute, useTitle, useToast, useStartBlank } from '../kit';
import { Dialog, Link, Toast } from '../ui';

const PAGES = ['home', 'new', 'schedule', 'orders', 'order', 'care', 'settings'] as const;
type Page = (typeof PAGES)[number];
type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;
type Notify = (text: string, tone?: 'ok' | 'err') => void;

/* ───────── catalog ───────── */
type Service = 'wash' | 'iron' | 'dry';

interface Garment {
  id: string;
  name: string;
  /** price per piece; missing service means we do not offer it */
  price: Partial<Record<Service, number>>;
}

const SERVICES: { id: Service; label: string; hint: string }[] = [
  { id: 'wash', label: 'غسيل وكي', hint: 'غسيل بالماء ثم كي' },
  { id: 'iron', label: 'كي فقط', hint: 'للملابس النظيفة' },
  { id: 'dry', label: 'تنظيف جاف', hint: 'للأقمشة الحساسة' },
];

const GARMENTS: Garment[] = [
  { id: 'thobe', name: 'ثوب', price: { wash: 8, iron: 4, dry: 17.25 } },
  { id: 'thobekid', name: 'ثوب ولادي', price: { wash: 5, iron: 3, dry: 11 } },
  { id: 'shmagh', name: 'شماغ أو غترة', price: { wash: 5, iron: 2.5, dry: 9 } },
  { id: 'bisht', name: 'بشت', price: { dry: 57.5 } },
  { id: 'shirt', name: 'قميص', price: { wash: 6.5, iron: 3.5, dry: 12 } },
  { id: 'pants', name: 'بنطال', price: { wash: 7, iron: 3.5, dry: 12 } },
  { id: 'abaya', name: 'عباءة', price: { wash: 15, iron: 8.5, dry: 24 } },
  { id: 'jacket', name: 'جاكيت', price: { iron: 9.5, dry: 27 } },
  { id: 'sheet', name: 'ملاءة سرير', price: { wash: 11, iron: 6.5 } },
  { id: 'duvet', name: 'لحاف', price: { wash: 38, dry: 52 } },
];

const BY_ID = new Map(GARMENTS.map((g) => [g.id, g]));
const MAX_QTY = 30;
const FREE_DELIVERY = 80;
const EXPRESS_RATE = 0.5;
const VAT = 0.15;

/** prices are VAT inclusive; orders keep a copy so later price edits do not change old invoices */
interface Rates {
  prices: Record<string, Partial<Record<Service, number>>>;
  fee: number;
}

interface Shop extends Rates {
  name: string;
  whatsapp: string;
  minimum: number;
}

const DEFAULT_SHOP: Shop = {
  name: 'مغسلة غسيل',
  whatsapp: '',
  minimum: 30,
  fee: 12,
  prices: Object.fromEntries(GARMENTS.map((g) => [g.id, g.price])),
};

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
  rates: Rates;
  cancelled: boolean;
  sample?: boolean;
}

/** what the customer typed before, offered again next time */
interface Profile {
  addresses: string[];
  phone: string;
}

const WINDOWS = [8 * 60, 11 * 60, 16 * 60, 20 * 60];
const WINDOW_LENGTH = 120;

const STAGES = [
  { title: 'الموعد محجوز', note: 'يتصل المندوب قبل وصوله' },
  { title: 'استلمنا الملابس', note: 'عددنا القطع وعلقنا عليها رقم الطلب' },
  { title: 'داخل الغسالة', note: 'الغسيل حسب تفضيلاتك' },
  { title: 'الكي والتجهيز', note: 'كي ثم طي أو تعليق' },
  { title: 'في الطريق إليك', note: 'المندوب متجه إلى عنوانك' },
  { title: 'تم التسليم', note: 'سلّمها المندوب' },
];
const DONE = STAGES.length - 1;

const ADDRESSES = ['البيت: حي الياسمين، شارع القمرية، فيلا 27، الدور العلوي', 'الدوام: حي الملقا، طريق أنس بن مالك، مبنى 3910، مكتب 212، عند الاستقبال'];
const SAMPLE_PROFILE: Profile = { addresses: ADDRESSES, phone: '0551284730' };

/* ───────── derived ───────── */
const money = (n: number) => sar(n, 2);
/** bare amount for table cells whose column header already names the currency */
const amount = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const round = (n: number) => Math.round(n * 100) / 100;
const pieces = (b: Basket) => Object.values(b).reduce((a, n) => a + n, 0);
const piecesLabel = (n: number) => arCount(n, 'قطعة واحدة', 'قطعتان', 'قطع', 'قطعة');
const serviceLabel = (id: Service) => SERVICES.find((v) => v.id === id)?.label ?? '';
/** local calendar day: the UTC date is wrong between midnight and 3 am in Riyadh */
function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function lines(rates: Rates, basket: Basket) {
  return Object.entries(basket).flatMap(([key, qty]) => {
    const [gid, service] = key.split('.') as [string, Service];
    const garment = BY_ID.get(gid);
    const price = rates.prices[gid]?.[service];
    if (!garment || price === undefined || qty <= 0) return [];
    return [{ key, garment, service, qty, total: round(price * qty) }];
  });
}

function priceOf(rates: Rates, basket: Basket, express: boolean) {
  const items = round(lines(rates, basket).reduce((a, l) => a + l.total, 0));
  const rush = express ? round(items * EXPRESS_RATE) : 0;
  const delivery = items === 0 || items + rush >= FREE_DELIVERY ? 0 : rates.fee;
  const total = round(items + rush + delivery);
  return { items, rush, delivery, total, vat: round((total * VAT) / (1 + VAT)) };
}

const timeOf = (day: string, minutes: number) => new Date(`${day}T00:00:00`).getTime() + minutes * 60_000;

/** the status follows the booked pickup and delivery windows */
function stageOf(o: Order) {
  const now = Date.now();
  const picked = timeOf(o.pickup.day, o.pickup.from + WINDOW_LENGTH);
  const out = timeOf(o.delivery.day, o.delivery.from);
  if (now >= timeOf(o.delivery.day, o.delivery.from + WINDOW_LENGTH)) return DONE;
  if (now >= out) return 4;
  if (now >= (picked + out) / 2) return 3;
  if (now >= picked + 3 * 3_600_000) return 2;
  return now >= picked ? 1 : 0;
}

const isLive = (o: Order) => !o.cancelled && stageOf(o) < DONE;
const slotLabel = (slot: Slot) => `${gDate(slot.day, { weekday: 'long', day: 'numeric', month: 'long' })}، ${timeLabel(slot.from)} إلى ${timeLabel(slot.from + WINDOW_LENGTH)}`;
/** minutes from today 00:00, used to compare slots */
const slotMinutes = (slot: Slot) => Math.round((Date.parse(slot.day) - Date.parse(todayIso())) / 60_000) + slot.from;
const minGap = (express: boolean) => (express ? 24 : 48) * 60;
function slotPassed(slot: Slot) {
  const now = new Date();
  return slot.day === todayIso() && slot.from <= now.getHours() * 60 + now.getMinutes();
}

const pickupDays = () => [0, 1, 2, 3].map((n) => addDays(todayIso(), n));
const deliveryDays = () => [1, 2, 3, 4, 5, 6].map((n) => addDays(todayIso(), n));

/** keeps the chosen windows while they are still valid, otherwise takes the nearest ones */
function resolveSlots(express: boolean, pickupChoice: Slot | null, deliveryChoice: Slot | null) {
  const all = (days: string[]) => days.flatMap((day) => WINDOWS.map((from) => ({ day, from })));
  const pickup = pickupChoice && pickupDays().includes(pickupChoice.day) && !slotPassed(pickupChoice) ? pickupChoice : (all(pickupDays()).find((v) => !slotPassed(v)) ?? { day: pickupDays()[1], from: WINDOWS[0] });
  const tooSoon = (v: Slot) => slotMinutes(v) - slotMinutes(pickup) < minGap(express);
  const delivery = deliveryChoice && deliveryDays().includes(deliveryChoice.day) && !tooSoon(deliveryChoice) ? deliveryChoice : (all(deliveryDays()).find((v) => !tooSoon(v)) ?? { day: deliveryDays()[5], from: WINDOWS[3] });
  return { pickup, delivery, tooSoon };
}

function seedOrders(): Order[] {
  const day = (n: number) => addDays(todayIso(), n);
  const base = { address: ADDRESSES[0], phone: SAMPLE_PROFILE.phone, rates: { prices: DEFAULT_SHOP.prices, fee: DEFAULT_SHOP.fee }, cancelled: false, sample: true };
  const care: Care = { starch: 'light', finish: 'hang', scent: 'lavender', note: '' };
  const past = (id: string, ago: number, basket: Basket, express: boolean): Order => ({
    ...base,
    id,
    basket,
    express,
    care,
    pickup: { day: day(-ago), from: WINDOWS[0] },
    delivery: { day: day(-ago + (express ? 1 : 2)), from: WINDOWS[2] },
  });
  return [
    {
      ...base,
      id: 'G-10427',
      basket: { 'thobe.wash': 4, 'shmagh.wash': 2, 'abaya.dry': 1 },
      express: false,
      care: { ...care, note: 'بقعة زيت على صدر الثوب الأبيض، وزر الكم اليسار مفكوك لا ينكوي عليه' },
      pickup: { day: day(-1), from: WINDOWS[2] },
      delivery: { day: day(1), from: WINDOWS[2] },
    },
    past('G-10301', 9, { 'shirt.iron': 6, 'pants.wash': 3, 'duvet.wash': 1 }, false),
    { ...past('G-10240', 16, { 'bisht.dry': 1, 'thobe.iron': 3 }, true), address: ADDRESSES[1], cancelled: true },
    past('G-10188', 23, { 'thobe.iron': 7, 'shmagh.iron': 4, 'thobekid.wash': 3 }, true),
    past('G-10119', 32, { 'shirt.wash': 5, 'pants.iron': 2 }, false),
    past('G-10035', 41, { 'sheet.wash': 4, 'jacket.dry': 1, 'thobe.wash': 5 }, false),
  ];
}

/** wa.me wants the country code without a plus or a leading zero */
function waNumber(raw: string) {
  const d = raw.replace(/\D/g, '').replace(/^00/, '');
  return d.startsWith('05') ? `966${d.slice(1)}` : d;
}

function orderText(shop: Shop, o: Order) {
  const p = priceOf(o.rates, o.basket, o.express);
  return [
    `${shop.name}، طلب ${o.id}${o.cancelled ? ' (ملغى)' : ''}`,
    ...lines(o.rates, o.basket).map((l) => `${l.qty} × ${l.garment.name}، ${serviceLabel(l.service)}: ${money(l.total)}`),
    ...(o.express ? [`مستعجل: ${money(p.rush)}`] : []),
    `التوصيل: ${money(p.delivery)}`,
    `الإجمالي: ${money(p.total)} شامل الضريبة`,
    `الاستلام: ${slotLabel(o.pickup)}`,
    `التسليم: ${slotLabel(o.delivery)}`,
    `العنوان: ${o.address}`,
    `الجوال: ${o.phone}`,
    `العناية: ${STARCH.find((v) => v.id === o.care.starch)?.label}، ${FINISH.find((v) => v.id === o.care.finish)?.label}، ${SCENT.find((v) => v.id === o.care.scent)?.label}`,
    ...(o.care.note ? [`ملاحظة: ${o.care.note}`] : []),
  ].join('\n');
}

/* ───────── shared markup ───────── */
function Choices<T extends string>({ legend, options, value, onChange }: { legend: string; options: { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  const name = useId();
  return (
    <div className={x.choiceRow} role="radiogroup" aria-label={legend}>
      <span>{legend}</span>
      <div>
        {options.map((o) => (
          <label key={o.id} className={x.radio}>
            <input type="radio" name={name} checked={value === o.id} onChange={() => onChange(o.id)} />
            {o.label}
          </label>
        ))}
      </div>
    </div>
  );
}

function Header({ title, back }: { title: string; back?: { to: string; go: () => void; label: string } }) {
  return (
    <header className={x.header}>
      {back && (
        <Link to={back.to} go={back.go} className={x.back}>
          <Icon name="arrowR" size={16} />
          {back.label}
        </Link>
      )}
      <h1>{title}</h1>
    </header>
  );
}

function Nothing({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className={x.nothing}>
      <strong>{title}</strong>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}

function Receipt({ rates, basket, express }: Draft & { rates: Rates }) {
  const p = priceOf(rates, basket, express);
  const rows: [string, string][] = [['الغسيل والكي', money(p.items)]];
  if (express) rows.push(['مستعجل', money(p.rush)]);
  rows.push(['التوصيل', p.delivery === 0 ? 'مجانًا' : money(p.delivery)]);
  return (
    <dl className={x.receipt}>
      {rows.map(([name, value]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{value}</dd>
        </div>
      ))}
      <div className={x.total}>
        <dt>الإجمالي شامل الضريبة</dt>
        <dd>{money(p.total)}</dd>
      </div>
      <div>
        <dt>منها ضريبة القيمة المضافة 15%</dt>
        <dd>{money(p.vat)}</dd>
      </div>
    </dl>
  );
}

/* ───────── pages ───────── */
function Home({ shop, orders, href, go, reorder }: { shop: Shop; orders: Order[]; href: Href; go: Go; reorder: (o: Order) => void }) {
  const live = orders.find(isLive);
  const last = orders.find((o) => !isLive(o) && !o.cancelled);
  return (
    <div className={x.page}>
      <Header title={`${shop.name}، الرياض`} />
      {live ? (
        <section className={x.card}>
          <h2>الطلب الحالي</h2>
          <div className={x.body}>
            <dl className={x.details}>
              <dt>رقم الطلب</dt>
              <dd className={x.num}>{live.id}</dd>
              <dt>المرحلة</dt>
              <dd>
                <strong>{STAGES[stageOf(live)].title}</strong>، {piecesLabel(pieces(live.basket))}
              </dd>
              <dt>التسليم</dt>
              <dd>{slotLabel(live.delivery)}</dd>
            </dl>
            <Link to={href('order', live.id)} go={() => go('order', live.id)} className={x.primary}>
              تتبع الطلب
            </Link>
          </div>
        </section>
      ) : (
        <section className={x.card}>
          <h2>الطلب الحالي</h2>
          <div className={x.body}>
            <p>ما عندك طلب مفتوح.</p>
            <Link to={href('new')} go={() => go('new')} className={x.primary}>
              طلب جديد
            </Link>
          </div>
        </section>
      )}
      <section className={x.card}>
        <h2>سعر القطعة بالريال، شامل الضريبة</h2>
        <div className={x.scrollX}>
          <table className={x.table}>
            <thead>
              <tr>
                <th scope="col">القطعة</th>
                {SERVICES.map((v) => (
                  <th key={v.id} scope="col">
                    {v.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {GARMENTS.map((g) => (
                <tr key={g.id}>
                  <th scope="row">{g.name}</th>
                  {SERVICES.map((v) => {
                    const p = shop.prices[g.id]?.[v.id];
                    return (
                      <td key={v.id} className={p === undefined ? x.none : x.num}>
                        {p === undefined ? 'لا يوجد' : amount(p)}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className={x.body}>
          <p className={x.muted}>
            {shop.fee ? `التوصيل ${money(shop.fee)}، ومجاني من ${money(FREE_DELIVERY)}.` : 'التوصيل مجاني.'}
          </p>
          <Link to={href('settings')} go={() => go('settings')} className={x.inline}>
            أسعار وإعدادات المغسلة
          </Link>
        </div>
      </section>
      {last && (
        <section className={x.card}>
          <h2>آخر طلب</h2>
          <div className={x.body}>
            <ul className={x.plain}>
              {lines(last.rates, last.basket).map((l) => (
                <li key={l.key}>
                  <span>
                    {l.garment.name} <small>{serviceLabel(l.service)}</small>
                  </span>
                  <b className={x.num}>{l.qty}</b>
                </li>
              ))}
            </ul>
            <button type="button" className={x.ghost} onClick={() => reorder(last)}>
              أضف نفس القطع
            </button>
          </div>
        </section>
      )}
    </div>
  );
}

function NewOrder({ shop, draft, setDraft, clear, href, go }: { shop: Shop; draft: Draft; setDraft: (f: (d: Draft) => Draft) => void; clear: () => void; href: Href; go: Go }) {
  const [service, setService] = useState<Service>('wash');
  const [error, setError] = useState('');
  const price = priceOf(shop, draft.basket, draft.express);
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
    if (count === 0) setError('أضف قطعة واحدة على الأقل.');
    else if (price.items < shop.minimum) setError(`الحد الأدنى للطلب ${money(shop.minimum)} بدون التوصيل.`);
    else go('schedule');
  };

  const shown = GARMENTS.filter((g) => shop.prices[g.id]?.[service] !== undefined);

  return (
    <div className={x.page}>
      <Header title="طلب جديد" />
      <div className={x.tabs3} role="group" aria-label="نوع الخدمة">
        {SERVICES.map((v) => {
          const n = lines(shop, draft.basket).reduce((a, l) => (l.service === v.id ? a + l.qty : a), 0);
          return (
            <button key={v.id} type="button" aria-pressed={service === v.id} title={v.hint} onClick={() => setService(v.id)}>
              {v.label}
              {n > 0 && <span className={x.num}> ({n})</span>}
            </button>
          );
        })}
      </div>
      <div className={`${x.scrollX} ${x.sheet}`}>
        <table className={`${x.table} ${x.items}`}>
          <thead>
            <tr>
              <th scope="col">القطعة</th>
              <th scope="col">السعر</th>
              <th scope="col">العدد</th>
              <th scope="col">المجموع</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((g) => {
              const key = `${g.id}.${service}`;
              const qty = draft.basket[key] ?? 0;
              const unit = shop.prices[g.id]?.[service] ?? 0;
              return (
                <tr key={key} className={qty ? x.picked : undefined}>
                  <th scope="row">{g.name}</th>
                  <td className={x.num}>{amount(unit)}</td>
                  <td>
                    <div className={x.stepper}>
                      <button type="button" aria-label={`أنقص ${g.name}`} disabled={!qty} onClick={() => change(key, -1)}>
                        <Icon name="minus" size={16} />
                      </button>
                      <output className={x.num} aria-live="polite">
                        {qty}
                      </output>
                      <button type="button" aria-label={`أضف ${g.name}`} disabled={qty >= MAX_QTY} onClick={() => change(key, 1)}>
                        <Icon name="plus" size={16} />
                      </button>
                    </div>
                  </td>
                  <td className={x.num}>{qty ? amount(round(unit * qty)) : ''}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <label className={x.express}>
        <input type="checkbox" checked={draft.express} onChange={() => setDraft((d) => ({ ...d, express: !d.express }))} />
        <span>
          <strong>مستعجل: تسليم بعد 24 ساعة</strong>
          <small>يضاف 50% على سعر القطع. العادي 48 ساعة.</small>
        </span>
      </label>
      {count > 0 ? (
        <section className={x.card}>
          <h2>الفاتورة</h2>
          <div className={x.body}>
            <ul className={x.plain}>
              {lines(shop, draft.basket).map((l) => (
                <li key={l.key}>
                  <span>
                    <b className={x.num}>{l.qty}</b> × {l.garment.name} <small>{serviceLabel(l.service)}</small>
                  </span>
                  <span>{money(l.total)}</span>
                </li>
              ))}
            </ul>
            <Receipt rates={shop} basket={draft.basket} express={draft.express} />
            <div className={x.actions}>
              <Link to={href('care', 'basket')} go={() => go('care', 'basket')} className={x.inline}>
                عدّل تفضيلات العناية
              </Link>
              <button type="button" className={x.textLink} onClick={clear}>
                أفرغ السلة
              </button>
            </div>
          </div>
        </section>
      ) : (
        <Nothing title="السلة فارغة" hint="أضف قطعة لتظهر الفاتورة." />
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
        </button>
      </div>
    </div>
  );
}

function SlotPicker({ legend, days, value, onChange, blocked }: { legend: string; days: string[]; value: Slot; onChange: (v: Slot) => void; blocked: (v: Slot) => boolean }) {
  const name = useId();
  return (
    <fieldset className={x.slots}>
      <legend>{legend}</legend>
      <div className={x.scrollX}>
        <table className={`${x.table} ${x.grid}`}>
          <thead>
            <tr>
              <th scope="col">اليوم</th>
              {WINDOWS.map((from) => (
                <th key={from} scope="col">
                  {timeLabel(from)}
                  <small>إلى {timeLabel(from + WINDOW_LENGTH)}</small>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {days.map((day) => {
              const dayName = day === todayIso() ? 'اليوم' : gDate(day, { weekday: 'long' });
              const date = gDate(day, { day: 'numeric', month: 'short' });
              return (
                <tr key={day}>
                  <th scope="row">
                    {dayName}
                    <small>{date}</small>
                  </th>
                  {WINDOWS.map((from) => (
                    <td key={from}>
                      {blocked({ day, from }) ? (
                        <span className={x.blocked}>غير متاح</span>
                      ) : (
                        <label className={x.cell}>
                          <input type="radio" name={name} aria-label={`${dayName} ${date}، ${timeLabel(from)}`} checked={value.day === day && value.from === from} onChange={() => onChange({ day, from })} />
                        </label>
                      )}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </fieldset>
  );
}

type NewOrderData = Omit<Order, 'id' | 'cancelled' | 'sample'>;

function Schedule({ shop, profile, draft, care, href, go, place }: { shop: Shop; profile: Profile; draft: Draft; care: Care; href: Href; go: Go; place: (o: NewOrderData) => void }) {
  const [pending, run] = usePending();
  const [pickupChoice, setPickup] = useState<Slot | null>(null);
  const [deliveryChoice, setDelivery] = useState<Slot | null>(null);
  const [address, setAddress] = useState(profile.addresses[0] ?? 'other');
  const [custom, setCustom] = useState('');
  const [phone, setPhone] = useState(profile.phone);
  const [tried, setTried] = useState(false);

  if (priceOf(shop, draft.basket, draft.express).items < shop.minimum) {
    return (
      <div className={x.page}>
        <Header title="الموعد" />
        <Nothing
          title={pieces(draft.basket) ? 'الطلب أقل من الحد الأدنى' : 'السلة فارغة'}
          hint={`الحد الأدنى ${money(shop.minimum)}.`}
          action={
            <Link to={href('new')} go={() => go('new')} className={x.primary}>
              أضف القطع
            </Link>
          }
        />
      </div>
    );
  }

  const { pickup, delivery, tooSoon } = resolveSlots(draft.express, pickupChoice, deliveryChoice);
  const finalAddress = address === 'other' ? custom.trim() : address;
  const addressError = finalAddress.length < 10 ? 'اكتب الحي والشارع ورقم المبنى.' : '';
  const phoneError = /^05\d{8}$/.test(phone) ? '' : 'رقم الجوال 10 أرقام ويبدأ بـ 05.';

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (addressError || phoneError) return;
    run(() => place({ basket: draft.basket, express: draft.express, care, pickup, delivery, address: finalAddress, phone, rates: { prices: shop.prices, fee: shop.fee } }));
  };

  return (
    <form className={x.page} onSubmit={submit} noValidate>
      <Header title="الموعد والعنوان" back={{ to: href('new'), go: () => go('new'), label: 'القطع' }} />
      <SlotPicker legend="موعد الاستلام" days={pickupDays()} value={pickup} onChange={setPickup} blocked={slotPassed} />
      <SlotPicker legend="موعد التسليم" days={deliveryDays()} value={delivery} onChange={setDelivery} blocked={tooSoon} />
      <p className={x.muted}>أقرب تسليم بعد {draft.express ? '24' : '48'} ساعة من الاستلام.</p>
      <section className={x.card}>
        <h2>العنوان والجوال</h2>
        <div className={x.body}>
        {profile.addresses.length > 0 && (
          <label className={x.field}>
            <span>العنوان</span>
            <select className={x.input} value={address} onChange={(e) => setAddress(e.target.value)}>
              {profile.addresses.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
              <option value="other">عنوان آخر</option>
            </select>
          </label>
        )}
        {address === 'other' && (
          <label className={x.field}>
            <span>العنوان الجديد</span>
            <input className={x.input} value={custom} maxLength={120} autoComplete="street-address" onChange={(e) => setCustom(e.target.value)} aria-invalid={tried && !!addressError} />
          </label>
        )}
        {tried && addressError && <p className={x.error}>{addressError}</p>}
        <label className={x.field}>
          <span>رقم الجوال</span>
          <input className={`${x.input} ${x.ltr}`} inputMode="numeric" autoComplete="tel-national" value={phone} maxLength={10} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))} aria-invalid={tried && !!phoneError} />
        </label>
        {tried && phoneError && <p className={x.error}>{phoneError}</p>}
        </div>
      </section>
      <section className={x.card}>
        <h2>الملخص</h2>
        <div className={x.body}>
        <p className={x.muted}>
          {piecesLabel(pieces(draft.basket))}، {STARCH.find((v) => v.id === care.starch)?.label}، {FINISH.find((v) => v.id === care.finish)?.label}. الدفع نقدا أو بالبطاقة عند التسليم.
        </p>
        <Receipt rates={shop} basket={draft.basket} express={draft.express} />
        </div>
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
  const found = orders.filter((o) => !q || o.id.toLowerCase().includes(q) || lines(o.rates, o.basket).some((l) => l.garment.name.includes(q)));
  return (
    <div className={x.page}>
      <Header title="طلباتي" />
      {orders.length > 0 && (
        <label className={x.field}>
          <span>ابحث برقم الطلب أو اسم القطعة</span>
          <input className={x.input} type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
      )}
      {found.length === 0 ? (
        <Nothing
          title={orders.length ? 'لا توجد نتائج' : 'ما عندك طلبات'}
          hint={orders.length ? 'جرب: ثوب، عباءة، G-10427.' : undefined}
          action={
            orders.length ? (
              <button type="button" className={x.ghost} onClick={() => setQuery('')}>
                امسح البحث
              </button>
            ) : (
              <Link to={href('new')} go={() => go('new')} className={x.primary}>
                احجز استلام
              </Link>
            )
          }
        />
      ) : (
        <div className={`${x.scrollX} ${x.sheet}`}>
          <table className={`${x.table} ${x.orders}`}>
            <thead>
              <tr>
                <th scope="col">الرقم</th>
                <th scope="col" className={x.wideOnly}>الاستلام</th>
                <th scope="col" className={x.wideOnly}>القطع</th>
                <th scope="col">الإجمالي (ر.س)</th>
                <th scope="col">الحالة</th>
                <th scope="col">
                  <span className={x.hidden}>إعادة الطلب</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {found.map((o) => (
                <tr key={o.id}>
                  <th scope="row">
                    <Link to={href('order', o.id)} go={() => go('order', o.id)} className={`${x.inline} ${x.num}`}>
                      {o.id}
                    </Link>
                  </th>
                  <td className={x.wideOnly}>{gDate(o.pickup.day)}</td>
                  <td className={`${x.wideOnly} ${x.num}`}>{pieces(o.basket)}</td>
                  <td className={x.num}>{amount(priceOf(o.rates, o.basket, o.express).total)}</td>
                  <td className={o.cancelled ? x.stOff : isLive(o) ? x.stLive : x.stDone}>{o.cancelled ? 'ملغى' : STAGES[stageOf(o)].title}</td>
                  <td>
                    <button type="button" className={x.textLink} aria-label={`أعد الطلب ${o.id}`} onClick={() => reorder(o)}>
                      أعد الطلب
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function OrderPage({ shop, order, update, href, go, reorder, notify }: { shop: Shop; order: Order | undefined; update: (id: string, f: (o: Order) => Order) => void; href: Href; go: Go; reorder: (o: Order) => void; notify: Notify }) {
  const [asking, setAsking] = useState(false);
  const [editing, setEditing] = useState(false);
  const [pickupChoice, setPickup] = useState<Slot | null>(null);
  const [deliveryChoice, setDelivery] = useState<Slot | null>(null);
  const back = { to: href('orders'), go: () => go('orders'), label: 'طلباتي' };

  if (!order) {
    return (
      <div className={x.page}>
        <Header title="الطلب غير موجود" back={back} />
        <Nothing
          title="ما لقينا هذا الطلب"
          action={
            <Link to={href('orders')} go={() => go('orders')} className={x.primary}>
              كل الطلبات
            </Link>
          }
        />
      </div>
    );
  }

  const stage = stageOf(order);
  const changeable = !order.cancelled && stage === 0;
  const slots = resolveSlots(order.express, pickupChoice ?? order.pickup, deliveryChoice ?? order.delivery);
  const text = orderText(shop, order);
  const total = pieces(order.basket);
  // every piece gets a running tag number, so each line owns a range of tags
  let tagged = 0;
  const tagLines = lines(order.rates, order.basket).map((l) => {
    const first = tagged + 1;
    tagged += l.qty;
    return { ...l, tags: l.qty > 1 ? `${first}-${tagged}` : `${first}` };
  });
  const copy = () => {
    Promise.resolve()
      .then(() => navigator.clipboard.writeText(text))
      .then(
        () => notify('نسخنا الطلب'),
        () => notify('تعذر النسخ من هذا المتصفح', 'err'),
      );
  };

  return (
    <div className={x.page}>
      <Header title={`الطلب ${order.id}`} back={back} />
      <section className={x.ticket} aria-label={`تذكرة الطلب ${order.id}`}>
        <div className={x.stub}>
          <span>رقم الطلب</span>
          <strong className={x.num}>{order.id}</strong>
          <span>{piecesLabel(total)}</span>
        </div>
        <div className={x.slip}>
          <p className={x.state} aria-live="polite">
            <strong className={order.cancelled ? x.stOff : stage === DONE ? x.stDone : x.stLive}>{order.cancelled ? 'ألغي هذا الطلب' : STAGES[stage].title}</strong>
            <span>{order.cancelled ? 'ما انحسب عليك أي مبلغ.' : STAGES[stage].note}</span>
          </p>
          <table className={x.table}>
            <thead>
              <tr>
                <th scope="col">القطعة</th>
                <th scope="col">أرقام العلامات</th>
                <th scope="col">ر.س</th>
              </tr>
            </thead>
            <tbody>
              {tagLines.map((l) => (
                <tr key={l.key}>
                  <th scope="row">
                    {l.garment.name}
                    <small>{serviceLabel(l.service)}</small>
                  </th>
                  <td>
                    <bdi dir="ltr">{l.tags}</bdi> من <bdi>{total}</bdi>
                  </td>
                  <td className={x.num}>{amount(l.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <Receipt rates={order.rates} basket={order.basket} express={order.express} />
        </div>
      </section>
      <div className={x.share}>
        <a className={x.primary} href={`https://wa.me/${waNumber(shop.whatsapp)}?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">
          أرسل بالواتساب
        </a>
        <button type="button" className={x.ghost} onClick={copy}>
          انسخ الطلب
        </button>
      </div>
      {!order.cancelled && (
        <section className={x.card}>
          <h2>مراحل الطلب</h2>
          <table className={`${x.table} ${x.timeline}`}>
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">المرحلة</th>
                <th scope="col">الحالة</th>
              </tr>
            </thead>
            <tbody>
              {STAGES.map((st, i) => {
                const done = i < stage || stage === DONE;
                return (
                  <tr key={st.title} className={!done && i === stage ? x.now : undefined} aria-current={i === stage ? 'step' : undefined}>
                    <td className={x.num}>{i + 1}</td>
                    <th scope="row">{st.title}</th>
                    <td className={done ? x.stDone : i === stage ? x.stLive : x.none}>{done ? 'اكتملت' : i === stage ? 'الحالية' : 'قادمة'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}
      <section className={x.card}>
        <h2>تفاصيل الطلب</h2>
        <div className={x.body}>
          <dl className={x.details}>
            <dt>الاستلام</dt>
            <dd>{slotLabel(order.pickup)}</dd>
            <dt>التسليم</dt>
            <dd>{slotLabel(order.delivery)}</dd>
            <dt>العنوان</dt>
            <dd>{order.address}</dd>
            <dt>الجوال</dt>
            <dd className={x.num}>{order.phone}</dd>
            <dt>العناية</dt>
            <dd>
              {STARCH.find((v) => v.id === order.care.starch)?.label}، {FINISH.find((v) => v.id === order.care.finish)?.label}، {SCENT.find((v) => v.id === order.care.scent)?.label}
              {order.care.note && <span className={x.noteLine}>{order.care.note}</span>}
            </dd>
          </dl>
        </div>
      </section>
      <button type="button" className={`${x.ghost} ${x.wide}`} onClick={() => reorder(order)}>
        أضف نفس القطع
      </button>
      {changeable && !editing && (
        <button type="button" className={`${x.ghost} ${x.wide}`} onClick={() => setEditing(true)}>
          غيّر الموعد
        </button>
      )}
      {changeable && editing && (
        <section className={x.reschedule}>
          <SlotPicker legend="موعد الاستلام" days={pickupDays()} value={slots.pickup} onChange={setPickup} blocked={slotPassed} />
          <SlotPicker legend="موعد التسليم" days={deliveryDays()} value={slots.delivery} onChange={setDelivery} blocked={slots.tooSoon} />
          <div className={x.actions}>
            <button
              type="button"
              className={x.primary}
              onClick={() => {
                update(order.id, (o) => ({ ...o, pickup: slots.pickup, delivery: slots.delivery }));
                setEditing(false);
                notify('تغيّر الموعد');
              }}
            >
              احفظ الموعد
            </button>
            <button type="button" className={x.ghost} onClick={() => setEditing(false)}>
              تراجع
            </button>
          </div>
        </section>
      )}
      {changeable && (
        <button type="button" className={`${x.danger} ${x.wide}`} onClick={() => setAsking(true)}>
          ألغِ الطلب
        </button>
      )}
      {asking && (
        <Dialog title="إلغاء الطلب؟" onClose={() => setAsking(false)}>
          <p>ينلغي موعد الاستلام المحجوز.</p>
          <div className={x.actions}>
            <button
              type="button"
              className={x.danger}
              onClick={() => {
                update(order.id, (o) => ({ ...o, cancelled: true }));
                setAsking(false);
                notify('ألغي الطلب');
              }}
            >
              ألغِ الطلب
            </button>
            <button type="button" className={x.ghost} onClick={() => setAsking(false)}>
              أبق الطلب
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

function CarePage({ care, save, back }: { care: Care; save: (c: Care) => void; back?: { to: string; go: () => void; label: string } }) {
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
      <Header title="تفضيلات العناية" back={back} />
      <Choices legend="نشا الثوب والشماغ" options={STARCH} value={form.starch} onChange={(starch) => setForm({ ...form, starch })} />
      <Choices legend="طريقة التسليم" options={FINISH} value={form.finish} onChange={(finish) => setForm({ ...form, finish })} />
      <Choices legend="العطر" options={SCENT} value={form.scent} onChange={(scent) => setForm({ ...form, scent })} />
      <label className={x.field}>
        <span>ملاحظة للمغسلة</span>
        <textarea className={x.input} rows={3} value={form.note} placeholder="مثال: بقعة قهوة على كم القميص الأبيض" onChange={(e) => setForm({ ...form, note: e.target.value })} aria-invalid={!!noteError} />
        <small className={x.muted}>
          <span className={x.num}>{form.note.length}</span> من 120 حرفا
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

function SettingsPage({ shop, save, href, go }: { shop: Shop; save: (s: Shop) => void; href: Href; go: Go }) {
  const toText = (from: Shop) => ({
    name: from.name,
    whatsapp: from.whatsapp,
    minimum: String(from.minimum),
    fee: String(from.fee),
    prices: Object.fromEntries(GARMENTS.flatMap((g) => SERVICES.map((v) => [`${g.id}.${v.id}`, String(from.prices[g.id]?.[v.id] ?? '')]))),
  });
  const [form, setForm] = useState(() => toText(shop));
  const [error, setError] = useState('');
  const bad = (v: string) => v.trim() === '' || !(Number(v) >= 0 && Number(v) <= 1000);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const wa = form.whatsapp.trim();
    if (!form.name.trim()) return setError('اكتب اسم المغسلة.');
    if (wa && !/^\d{10,15}$/.test(waNumber(wa))) return setError('رقم الواتساب مثل 05xxxxxxxx أو مع رمز الدولة.');
    if (bad(form.minimum) || bad(form.fee)) return setError('الحد الأدنى ورسوم التوصيل أرقام من 0 إلى 1000.');
    if (Object.values(form.prices).some((v) => v !== '' && (bad(v) || Number(v) === 0))) return setError('السعر أكبر من 0 ولا يزيد عن 1000. اترك الخانة فارغة إذا ما تقدم الخدمة.');
    if (Object.values(form.prices).every((v) => v === '')) return setError('أضف سعرا واحدا على الأقل.');
    const prices = Object.fromEntries(
      GARMENTS.map((g) => [g.id, Object.fromEntries(SERVICES.flatMap((v) => (form.prices[`${g.id}.${v.id}`] ? [[v.id, round(Number(form.prices[`${g.id}.${v.id}`]))]] : [])))]),
    );
    setError('');
    save({ name: form.name.trim(), whatsapp: wa, minimum: Number(form.minimum), fee: Number(form.fee), prices });
  };

  const field = (label: string, key: 'name' | 'whatsapp' | 'minimum' | 'fee', mode: 'text' | 'tel' | 'decimal') => (
    <label className={x.field}>
      <span>{label}</span>
      <input className={x.input} inputMode={mode} maxLength={40} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
    </label>
  );

  return (
    <form className={x.page} onSubmit={submit} noValidate>
      <Header title="أسعار وإعدادات المغسلة" back={{ to: href('home'), go: () => go('home'), label: 'الرئيسية' }} />
      <section className={x.card}>
        <h2>المغسلة</h2>
        <div className={x.body}>
        {field('اسم المغسلة', 'name', 'text')}
        {field('رقم واتساب المغسلة', 'whatsapp', 'tel')}
        {field('الحد الأدنى للطلب (ر.س)', 'minimum', 'decimal')}
        {field('رسوم التوصيل (ر.س)', 'fee', 'decimal')}
        </div>
      </section>
      <section className={x.card}>
        <h2>سعر القطعة شامل الضريبة (ر.س)</h2>
        <div className={x.body}>
        {GARMENTS.map((g) => (
          <fieldset key={g.id} className={x.priceRow}>
            <legend>{g.name}</legend>
            {SERVICES.map((v) => (
              <label key={v.id}>
                <span>{v.label}</span>
                <input className={x.input} inputMode="decimal" value={form.prices[`${g.id}.${v.id}`]} onChange={(e) => setForm({ ...form, prices: { ...form.prices, [`${g.id}.${v.id}`]: e.target.value } })} />
              </label>
            ))}
          </fieldset>
        ))}
        </div>
      </section>
      {error && (
        <p className={x.error} role="alert">
          {error}
        </p>
      )}
      <button type="submit" className={`${x.primary} ${x.wide}`}>
        احفظ الإعدادات
      </button>
      <button type="button" className={`${x.ghost} ${x.wide}`} onClick={() => setForm({ ...toText(DEFAULT_SHOP), name: form.name, whatsapp: form.whatsapp })}>
        استرجع الأسعار الأصلية
      </button>
    </form>
  );
}

const TITLES: Record<Page, string> = { home: 'الرئيسية', new: 'طلب جديد', schedule: 'الموعد', orders: 'طلباتي', order: 'تتبع الطلب', care: 'العناية', settings: 'الإعدادات' };

export default function Ghaseel() {
  const { page, param, go, href } = useRoute('ghaseel', PAGES, PAGES[0]);
  const [orders, setOrders] = usePersisted<Order[]>('ghaseel:orders:v3', seedOrders);
  const [draft, setDraft] = usePersisted<Draft>('ghaseel:draft', { basket: {}, express: false });
  const [care, setCare] = usePersisted<Care>('ghaseel:care', { starch: 'light', finish: 'hang', scent: 'lavender', note: '' });
  const [shop, setShop] = usePersisted<Shop>('ghaseel:shop', DEFAULT_SHOP);
  const [profile, setProfile] = usePersisted<Profile>('ghaseel:profile', SAMPLE_PROFILE);
  const [undo, setUndo] = useState<{ text: string; draft: Draft } | null>(null);
  const [, setClock] = useState(0);
  const [toast, notify] = useToast();
  useTitle(`${TITLES[page]} | غسيل`);

  // order status is read from the clock, so redraw as time passes
  useEffect(() => {
    const timer = setInterval(() => setClock((n) => n + 1), 30_000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => setUndo(null), 8000);
    return () => clearTimeout(timer);
  }, [undo]);

  const update = (id: string, f: (o: Order) => Order) => setOrders((all) => all.map((o) => (o.id === id ? f(o) : o)));

  const reorder = (o: Order) => {
    const basket = Object.fromEntries(lines(shop, o.basket).map((l) => [l.key, l.qty]));
    if (pieces(draft.basket)) setUndo({ text: 'استبدلنا قطع السلة', draft });
    else notify('أضفنا القطع إلى السلة');
    setDraft({ basket, express: o.express });
    go('new');
  };

  const clear = () => {
    setUndo({ text: 'أفرغنا السلة', draft });
    setDraft({ basket: {}, express: false });
  };

  const place = (data: NewOrderData) => {
    const id = `G-${Math.max(10000, ...orders.map((o) => Number(o.id.slice(2)))) + 1}`;
    setOrders((all) => [{ ...data, id, cancelled: false }, ...all]);
    setProfile((p) => ({ ...p, phone: data.phone, addresses: [data.address, ...p.addresses.filter((a) => a !== data.address)].slice(0, 5) }));
    setDraft({ basket: {}, express: false });
    setUndo(null);
    notify('تأكد الطلب');
    go('order', id);
  };

  // drop the seeded orders, addresses and phone; anything the visitor entered stays
  useStartBlank(() => {
    setOrders((all) => all.filter((o) => !o.sample));
    setProfile((p) => ({ phone: p.phone === SAMPLE_PROFILE.phone ? '' : p.phone, addresses: p.addresses.filter((a) => !ADDRESSES.includes(a)) }));
    setUndo(null);
  });

  const current: Page = page === 'order' ? 'orders' : page === 'schedule' ? 'new' : page === 'settings' ? 'home' : page;

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      tabs={
        <div className={x.topbar}>
          <p className={x.brand}>غسيل</p>
          <nav aria-label="أقسام التطبيق">
            {(
              [
                ['home', 'الرئيسية', 0],
                ['new', 'طلب جديد', pieces(draft.basket)],
                ['orders', 'طلباتي', orders.filter(isLive).length],
                ['care', 'العناية', 0],
              ] as const
            ).map(([id, label, n]) => (
              <Link key={id} to={href(id)} go={() => go(id)} current={current === id}>
                {label}
                {n > 0 && <span className={x.num}> ({n})</span>}
              </Link>
            ))}
          </nav>
        </div>
      }
      overlay={
        <>
          <Toast toast={toast} />
          {undo && (
            <div className={x.undo} role="status">
              <span>{undo.text}</span>
              <button
                type="button"
                onClick={() => {
                  setDraft(undo.draft);
                  setUndo(null);
                }}
              >
                تراجع
              </button>
            </div>
          )}
        </>
      }
    >
      {page === 'home' && <Home shop={shop} orders={orders} href={href} go={go} reorder={reorder} />}
      {page === 'new' && <NewOrder shop={shop} draft={draft} setDraft={setDraft} clear={clear} href={href} go={go} />}
      {page === 'schedule' && <Schedule shop={shop} profile={profile} draft={draft} care={care} href={href} go={go} place={place} />}
      {page === 'orders' && <Orders orders={orders} href={href} go={go} reorder={reorder} />}
      {page === 'order' && <OrderPage key={param} shop={shop} order={orders.find((o) => o.id === param)} update={update} href={href} go={go} reorder={reorder} notify={notify} />}
      {page === 'care' && (
        <CarePage
          care={care}
          back={param === 'basket' ? { to: href('new'), go: () => go('new'), label: 'السلة' } : undefined}
          save={(c) => {
            setCare(c);
            notify('حفظنا تفضيلاتك');
          }}
        />
      )}
      {page === 'settings' && (
        <SettingsPage
          shop={shop}
          href={href}
          go={go}
          save={(next) => {
            setShop(next);
            setDraft((d) => ({ ...d, basket: Object.fromEntries(lines(next, d.basket).map((l) => [l.key, l.qty])) }));
            setUndo(null);
            notify('حفظنا الإعدادات');
          }}
        />
      )}
      <footer className={x.foot}>
        استلام يومي 8 ص إلى 10 م. الحد الأدنى {money(shop.minimum)}.
      </footer>
    </PhoneStage>
  );
}
