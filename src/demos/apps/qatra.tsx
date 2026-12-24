import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/500.css';
import '@fontsource/tajawal/700.css';
import '@fontsource/tajawal/800.css';
import '@fontsource/reem-kufi/600.css';
import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react';
import x from './qatra.module.css';
import { PhoneStage, Sheet, arCount, gDate, sar, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, daysBetween, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Link, Toast, s } from '../ui';

const PAGES = ['home', 'calendar', 'plan', 'track', 'wallet'] as const;
type Page = (typeof PAGES)[number];

type SizeId = 'g19' | 'g11' | 'g5';
interface Size {
  id: SizeId;
  name: string;
  liters: number;
  returnable: boolean;
  note: string;
}
const SIZES: Size[] = [
  { id: 'g19', name: 'قارورة 19 لتر', liters: 19, returnable: true, note: 'مسترجعة' },
  { id: 'g11', name: 'قارورة 11 لتر', liters: 11, returnable: true, note: 'مسترجعة' },
  { id: 'g5', name: 'عبوة 5 لتر', liters: 5, returnable: false, note: 'بدون إرجاع' },
];
const sizeOf = (id: SizeId) => SIZES.find((z) => z.id === id) ?? SIZES[0];

const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const SHORT_DAYS = ['أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];
const SLOTS = ['8 ص إلى 12 ظ', '4 م إلى 8 م'];
const EXTRA_FEE = 5;
const LITERS_PER_PERSON = 3;
const WEEKS = 5;
const MAX_QTY = 6;

interface Trip { date: string; tick: number; running: boolean; }
interface Plan {
  size: SizeId;
  qty: number;
  days: number[];
  people: number;
  slot: number;
}
interface Stock { liters: number; asOf: string; }
interface Done { qty: number; size: SizeId; cost: number; returned: number; }
interface Profile { address: string; supplier: string; whatsapp: string; prices: Record<SizeId, number>; }
/** state before the latest recorded delivery, used to take it back */
interface Undo { date: string; txId: string; cost: number; empties: number; stock: Stock; }
interface Tx { id: string; date: string; label: string; amount: number; }
interface Data {
  profile: Profile;
  /** first day the current schedule applies; earlier days are never reported as unrecorded */
  since: string;
  undo: Undo | null;
  plan: Plan;
  stock: Stock;
  balance: number;
  empties: number;
  skipped: string[];
  extras: Record<string, number>;
  done: Record<string, Done>;
  pausedUntil: string | null;
  txs: Tx[];
}

const weekday = (iso: string) => new Date(`${iso}T00:00:00`).getDay();
const money = (n: number) => sar(n, 2);
const round = (n: number) => Math.round(n * 100) / 100;
const litersUnit = (n: number) => (n % 100 >= 3 && n % 100 <= 10 ? 'لترات' : n % 100 >= 11 ? 'لتراً' : 'لتر');
const liters = (n: number) => `${n} ${litersUnit(n)}`;
const pack = (qty: number, size: SizeId) => `${qty}×${sizeOf(size).liters}ل`;
/** accepts Arabic and Persian digits and the Arabic decimal mark */
const latinDigits = (v: string) =>
  v.trim().replace(/[٠-٩۰-۹]/g, (c) => String(c.charCodeAt(0) & 0xf)).replace('٫', '.');
const bottles = (n: number) => arCount(n, 'قارورة واحدة', 'قارورتان', 'قوارير', 'قارورة');
const daysText = (n: number) => arCount(n, 'يوماً واحداً', 'يومين', 'أيام', 'يوماً');
const longDate = (iso: string) => gDate(iso, { weekday: 'long', day: 'numeric', month: 'long' });

function seed(): Data {
  const t = todayIso();
  const w = weekday(t);
  // two delivery days a week, the nearer one falls today so tracking is live on first visit
  const days = [w, (w + 3) % 7].sort((a, b) => a - b);
  const at = (n: number) => addDays(t, n);
  const got = (qty: number, size: SizeId, cost: number, returned: number): Done => ({ qty, size, cost, returned });
  const rows: [number, string, number][] = [
    [-4, 'سند 04771، 2×19ل', -23],
    [-7, 'سند 04689، 1×5ل', -4.75],
    [-11, 'تحويل بنكي', 75],
    [-14, 'سند 04603، 1×19ل (ناقص واحدة من المستودع)', -11.5],
    [-18, 'بدل قارورة مكسورة', -25],
    [-21, 'سند 04517، 3×19ل (واحدة إضافية)', -34.5],
    [-25, 'سند 04452، 2×19ل', -23],
    [-28, 'سند 04388، 2×19ل', -23],
    [-29, 'شحن مدى', 150],
  ];
  return {
    profile: {
      address: 'النرجس، شارع 14، فيلا 22، الباب الجانبي',
      supplier: 'قطرة، شمال الرياض',
      whatsapp: '',
      prices: { g19: 11.5, g11: 8, g5: 4.75 },
    },
    since: at(-28),
    undo: null,
    plan: { size: 'g19', qty: 2, days, people: 4, slot: 1 },
    stock: { liters: 43, asOf: t },
    balance: 80.25,
    empties: 3,
    skipped: [at(-18), at(-11)],
    extras: {},
    done: {
      [at(-28)]: got(2, 'g19', 23, 2),
      [at(-25)]: got(2, 'g19', 23, 2),
      [at(-21)]: got(3, 'g19', 34.5, 3),
      [at(-14)]: got(1, 'g19', 11.5, 1),
      [at(-7)]: got(1, 'g5', 4.75, 0),
      [at(-4)]: got(2, 'g19', 23, 2),
    },
    pausedUntil: null,
    txs: rows.map(([n, label, amount], i) => ({ id: `tx-${rows.length - i}`, date: at(n), label, amount })),
  };
}

interface DayInfo {
  date: string;
  planQty: number;
  extra: number;
  qty: number;
  skipped: boolean;
  paused: boolean;
  done?: Done;
  /** a past delivery day with nothing recorded */
  missed: boolean;
  cost: number;
}

/** what happens on a given date, derived from the plan and the user's overrides */
function dayInfo(d: Data, date: string): DayInfo {
  const today = todayIso();
  const done = d.done[date];
  const planned = date >= d.since && d.plan.days.includes(weekday(date)) ? d.plan.qty : 0;
  const paused = d.pausedUntil !== null && date >= today && date < d.pausedUntil;
  const skipped = planned > 0 && !paused && d.skipped.includes(date);
  const extra = d.extras[date] ?? 0;
  const planQty = paused || skipped ? 0 : planned;
  const due = done ? 0 : planQty + extra;
  const qty = date >= today ? due : 0;
  const missed = date < today && due > 0;
  const price = d.profile.prices[d.plan.size];
  const cost = qty * price + (qty > 0 && extra > 0 && planQty === 0 ? EXTRA_FEE : 0);
  return { date, planQty: planned, extra, qty, skipped, paused: paused && planned > 0, done, missed, cost };
}

function nextDelivery(d: Data): DayInfo | null {
  const today = todayIso();
  for (let i = 0; i < 90; i++) {
    const info = dayInfo(d, addDays(today, i));
    if (info.qty > 0) return info;
  }
  return null;
}

const dailyUse = (p: Plan) => p.people * LITERS_PER_PERSON;
const stockNow = (d: Data) => Math.max(0, d.stock.liters - dailyUse(d.plan) * Math.max(0, daysBetween(d.stock.asOf, todayIso())));

/* ───────── SVG art ───────── */
const BODY =
  'M78 12h44a6 6 0 0 1 6 6v14c0 3-2 5-4 6v12c26 8 48 22 48 46v12c-6 4-6 12 0 16v24c-6 4-6 12 0 16v24c-6 4-6 12 0 16v30c0 16-12 26-28 26H56c-16 0-28-10-28-26v-30c6-4 6-12 0-16v-24c6-4 6-12 0-16v-24c6-4 6-12 0-16V96c0-24 22-38 48-46V38c-2-1-4-3-4-6V18a6 6 0 0 1 6-6z';

/** water level is a share of one week; each tick marks one full day of supply */
function Gallon({ ratio, days, label }: { ratio: number; days: number; label: string }) {
  const clip = useId();
  const level = 256 - Math.min(1, Math.max(0, ratio)) * 190;
  return (
    <svg className={x.gallon} viewBox="0 0 200 266" role="img" aria-label={label}>
      <clipPath id={clip}>
        <path d={BODY} />
      </clipPath>
      <path d={BODY} className={x.glass} />
      <rect x="0" y={level} width="200" height={266 - level} clipPath={`url(#${clip})`} className={x.water} />
      <path d={BODY} className={x.outline} />
      {Array.from({ length: Math.min(7, days) }, (_, i) => (
        <path key={i} d={`M32 ${256 - ((i + 1) / 7) * 190}h26`} className={x.tick} />
      ))}
      <rect x="74" y="4" width="52" height="14" rx="2" className={x.cap} />
    </svg>
  );
}

function Bottle({ small, empty }: { small?: boolean; empty?: boolean }) {
  return (
    <svg className={`${x.bottle} ${small ? x.bottleSmall : ''} ${empty ? x.bottleEmpty : ''}`} viewBox="0 0 24 36" aria-hidden="true">
      <path d="M9 1h6v5c4 1.500 6 4 6 8v18a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V14c0-4 2-6.500 6-8z" />
      <path className={x.ribs} d="M3 19h18M3 27h18" />
    </svg>
  );
}

function Stepper({ value, min, max, onChange, label }: { value: number; min: number; max: number; onChange: (v: number) => void; label: string }) {
  return (
    <div className={x.stepper} role="group" aria-label={label}>
      <button type="button" onClick={() => onChange(value - 1)} disabled={value <= min} aria-label={`إنقاص ${label}`}>
        <Icon name="minus" size={18} />
      </button>
      <output className={s.num}>{value}</output>
      <button type="button" onClick={() => onChange(value + 1)} disabled={value >= max} aria-label={`زيادة ${label}`}>
        <Icon name="plus" size={18} />
      </button>
    </div>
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

/** delivery coupon: the stub carries the bottle count and is torn off once received */
function Coupon({ state, qty, children }: { state: 'due' | 'done' | 'skipped'; qty: number; children: ReactNode }) {
  return (
    <div className={x.coupon} data-state={state}>
      <div className={x.couponBody}>{children}</div>
      {state !== 'done' && (
        <div className={x.stub}>
          <strong className={s.num}>{qty}</strong>
          <span>{qty === 1 ? 'قارورة' : qty === 2 ? 'قارورتان' : qty <= 10 ? 'قوارير' : 'قارورة'}</span>
          {state === 'skipped' && <span className={x.srOnly}>متخطاة</span>}
        </div>
      )}
    </div>
  );
}

function orderText(d: Data, info: DayInfo) {
  return [
    'طلب ماء',
    `التاريخ: ${longDate(info.date)}`,
    `الوقت: ${SLOTS[d.plan.slot]}`,
    `الكمية: ${pack(info.qty, d.plan.size)}`,
    `الفوارغ: ${d.empties}`,
    ...(d.profile.address ? [`العنوان: ${d.profile.address}`] : []),
    `المجموع: ${money(info.cost)}`,
  ].join('\n');
}

/** wa.me wants the international form; with no saved number WhatsApp asks for the contact */
function waLink(phone: string, text: string) {
  const n = latinDigits(phone).replace(/\D/g, '').replace(/^0(?=5)/, '966');
  return `https://wa.me/${n}?text=${encodeURIComponent(text)}`;
}

type Update = (fn: (d: Data) => Data) => void;
interface Ctx {
  data: Data;
  update: Update;
  show: (text: string, tone?: 'ok' | 'err') => void;
  href: (p: Page, param?: string) => string;
  go: (p: Page, param?: string) => void;
}

/* ───────── handover ───────── */
function Handover({ info, data, update, show }: { info: DayInfo } & Pick<Ctx, 'data' | 'update' | 'show'>) {
  const [got, setGot] = useState(info.qty);
  const [back, setBack] = useState<number | null>(null);
  const size = sizeOf(data.plan.size);
  const price = data.profile.prices[size.id];
  const returned = Math.min(back ?? info.qty, data.empties);
  // the extra delivery fee stays, only the bottles actually received are charged
  const cost = round(info.cost - (info.qty - got) * price);
  const short = round(cost - data.balance);
  const receive = () => {
    const id = uid();
    const missing = info.qty - got;
    update((d) => ({
      ...d,
      balance: round(d.balance - cost),
      empties: d.empties - returned + (size.returnable ? got : 0),
      stock: { liters: stockNow(d) + got * size.liters, asOf: todayIso() },
      done: { ...d.done, [info.date]: { qty: got, size: size.id, cost, returned } },
      txs: [{ id, date: info.date, label: `سند استلام، ${pack(got, size.id)}${missing > 0 ? ` (ناقص ${missing})` : ''}`, amount: -cost }, ...d.txs],
      undo: { date: info.date, txId: id, cost, empties: d.empties, stock: d.stock },
    }));
    show(`سُجّل استلام ${pack(got, size.id)}`);
  };
  return (
    <div className={x.handover}>
      <div className={x.sectionHead}>
        <span>المستلم ({size.liters}ل)</span>
        <Stepper value={got} min={1} max={info.qty} label="القوارير المستلمة" onChange={setGot} />
      </div>
      <div className={x.sectionHead}>
        <span>فوارغ للمندوب</span>
        <Stepper value={returned} min={0} max={data.empties} label="الفوارغ المسلّمة" onChange={setBack} />
      </div>
      {short > 0 && (
        <p className={x.error} role="alert">
          ناقص {money(short)} في الرصيد
        </p>
      )}
      <button type="button" className={`${x.btn} ${x.primary} ${x.cta}`} disabled={short > 0} onClick={receive}>
        استلمت
      </button>
    </div>
  );
}

/* ───────── home ───────── */
function Home({ data, update, show, href, go, onProfile }: Ctx & { onProfile: () => void }) {
  const stock = stockNow(data);
  const daily = dailyUse(data.plan);
  const left = Math.floor(stock / daily);
  const ratio = stock / (daily * 7);
  const next = nextDelivery(data);
  const today = todayIso();
  const last = data.undo;
  const lastDone = last ? data.done[last.date] : undefined;
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      show('نُسخ الطلب');
    } catch {
      show('تعذّر النسخ من هذا المتصفح', 'err');
    }
  };
  const undo = () => {
    if (!last) return;
    update((d) => {
      const done = { ...d.done };
      delete done[last.date];
      return { ...d, done, balance: round(d.balance + last.cost), empties: last.empties, stock: last.stock, txs: d.txs.filter((tx) => tx.id !== last.txId), undo: null };
    });
    show('أُلغي آخر استلام');
  };
  const low = left < 3;
  const setStock = (liters: number) => update((d) => ({ ...d, stock: { liters: Math.min(190, Math.max(0, liters)), asOf: todayIso() } }));
  return (
    <div className={x.page}>
      <header className={x.top}>
        <div className={x.sectionHead}>
          <h1>البيت</h1>
          <button type="button" className={x.profileLink} onClick={onProfile}>
            بياناتي
          </button>
        </div>
        <p>
          <Icon name="pin" size={14} />{' '}
          {data.profile.address || (
            <button type="button" className={x.textLink} onClick={onProfile}>
              أضف عنوانك
            </button>
          )}
        </p>
      </header>

      <section className={x.ticket} aria-labelledby="qatra-next">
        {next ? (
          <>
            <Coupon state="due" qty={next.qty}>
              <h2 id="qatra-next">التوصيل القادم</h2>
              <p className={x.ticketDate}>{next.date === today ? 'اليوم' : longDate(next.date)}</p>
              <p><span className={s.num}>{pack(next.qty, data.plan.size)}</span>، {SLOTS[data.plan.slot]}</p>
            </Coupon>
            {next.date === today && <Handover key={`${next.date}-${next.qty}`} info={next} data={data} update={update} show={show} />}
            <div className={x.ticketActions}>
              <button type="button" className={x.btn} onClick={() => copy(orderText(data, next))}>
                انسخ الطلب
              </button>
              <a className={x.btn} href={waLink(data.profile.whatsapp, orderText(data, next))} target="_blank" rel="noreferrer">
                واتساب
              </a>
            </div>
            <div className={x.ticketActions}>
              <Link to={href('track')} go={() => go('track')} className={x.btn}>
                <Icon name="truck" size={18} /> تتبّع
              </Link>
              <Link to={href('calendar', next.date)} go={() => go('calendar', next.date)} className={x.btn}>
                عدّل
              </Link>
            </div>
          </>
        ) : (
          <>
            <h2 id="qatra-next" className={x.srOnly}>التوصيل القادم</h2>
            <Blank
              title="لا توصيل مجدول"
              hint={data.pausedUntil ? `متوقف حتى ${longDate(data.pausedUntil)}` : undefined}
              action={
                <Link to={href('calendar')} go={() => go('calendar')} className={x.btn}>
                  افتح التقويم
                </Link>
              }
            />
          </>
        )}
      </section>

      {last && lastDone && (
        <div className={x.lastRow}>
          <span>
            آخر استلام {gDate(last.date)}: <span className={s.num}>{pack(lastDone.qty, lastDone.size)}</span>
          </span>
          <button type="button" className={`${x.btn} ${x.sm}`} onClick={undo}>
            تراجع
          </button>
        </div>
      )}

      <section className={x.hero} aria-label="المخزون في البيت">
        <Gallon ratio={ratio} days={left} label={`في البيت نحو ${liters(Math.round(stock))}`} />
        <div className={x.reading}>
          <p><span className={`${x.big} ${s.num}`}>{Math.round(stock)}</span> {litersUnit(Math.round(stock))}</p>
          <p className={low ? x.low : undefined}>
            {low && <Icon name="alert" size={16} />}
            {left === 0 ? 'يكفي أقل من يوم' : `يكفي ${daysText(left)} تقريباً`}
          </p>
          <p className={x.hint}>الاستهلاك <span className={s.num}>{liters(daily)}</span> يومياً</p>
          <div className={x.adjust} role="group" aria-label="صحّح الكمية الموجودة">
            <button type="button" onClick={() => setStock(stock - 5)} disabled={stock <= 0} aria-label="أقل بخمسة لترات">
              <Icon name="minus" size={18} />
            </button>
            <span>صحّح الكمية</span>
            <button type="button" onClick={() => setStock(stock + 5)} disabled={stock >= 190} aria-label="أكثر بخمسة لترات">
              <Icon name="plus" size={18} />
            </button>
          </div>
        </div>
      </section>

      <section className={x.empties} aria-labelledby="qatra-empty">
        <div className={x.sectionHead}>
          <h2 id="qatra-empty">فوارغ للإرجاع</h2>
          <Stepper value={data.empties} min={0} max={12} label="عدد الفوارغ" onChange={(v) => update((d) => ({ ...d, empties: v }))} />
        </div>
        {data.empties > 0 ? (
          <div className={x.rack} aria-hidden="true">
            {Array.from({ length: data.empties }, (_, i) => (
              <Bottle key={i} empty />
            ))}
          </div>
        ) : (
          <p className={x.hint}>لا فوارغ</p>
        )}
      </section>

      <Link to={href('wallet')} go={() => go('wallet')} className={x.walletRow}>
        <span>رصيد المحفظة</span>
        <strong>{money(data.balance)}</strong>
        <Icon name="chevL" size={18} />
      </Link>
    </div>
  );
}

/* ───────── calendar ───────── */
function statusOf(i: DayInfo) {
  if (i.done) return `استلمت ${pack(i.done.qty, i.done.size)}`;
  if (i.missed) return 'لم يُسجّل';
  if (i.qty > 0) return i.extra > 0 ? `${bottles(i.qty)} تشمل إضافية` : bottles(i.qty);
  if (i.paused) return 'متوقف';
  if (i.skipped) return 'متخطى';
  return 'لا توصيل';
}

function DayPanel({ info, data, update, show }: { info: DayInfo } & Pick<Ctx, 'data' | 'update' | 'show'>) {
  const today = todayIso();
  const price = data.profile.prices[data.plan.size];
  const [extra, setExtra] = useState(1);
  const past = info.date < today;
  const skip = (on: boolean) => {
    update((d) => ({ ...d, skipped: on ? [...d.skipped, info.date] : d.skipped.filter((x2) => x2 !== info.date) }));
    show(on ? `تخطّيت ${longDate(info.date)}` : `رجع توصيل ${longDate(info.date)}`);
  };
  const setExtras = (n: number) => {
    update((d) => {
      const extras = { ...d.extras };
      if (n > 0) extras[info.date] = n;
      else delete extras[info.date];
      return { ...d, extras };
    });
    show(n > 0 ? `أضيف ${pack(n, data.plan.size)}` : 'أزيل الإضافي');
  };
  return (
    <section className={x.dayPanel} aria-live="polite">
      <h2>{longDate(info.date)}</h2>
      {info.done || info.skipped || info.missed || info.qty > 0 ? (
        <Coupon
          state={info.done ? 'done' : info.skipped && info.qty === 0 ? 'skipped' : 'due'}
          qty={info.qty || (info.skipped ? 0 : info.planQty) + info.extra || info.planQty}
        >
          <p>{statusOf(info)}</p>
        </Coupon>
      ) : (
        <p>{statusOf(info)}</p>
      )}
      {info.done ? (
        <p className={x.hint}>فوارغ مرتجعة <span className={s.num}>{info.done.returned}</span>، القيمة {money(info.done.cost)}</p>
      ) : past ? (
        null
      ) : (
        <>
          {info.qty > 0 && (
            <p className={x.hint}>يُخصم من المحفظة {money(info.cost)}</p>
          )}
          {info.planQty > 0 && !info.paused && (
            <button type="button" className={`${x.btn} ${info.skipped ? x.primary : ''}`} onClick={() => skip(!info.skipped)}>
              {info.skipped ? 'أعده' : 'تخطَّ'}
            </button>
          )}
          {info.extra > 0 ? (
            <button type="button" className={`${x.btn} ${x.danger}`} onClick={() => setExtras(0)}>
              احذف الإضافي ({pack(info.extra, data.plan.size)})
            </button>
          ) : (
            <div className={x.extraRow}>
              <Stepper value={extra} min={1} max={MAX_QTY} label="قوارير التوصيل الإضافي" onChange={setExtra} />
              <button type="button" className={`${x.btn} ${x.primary}`} onClick={() => setExtras(extra)}>
                أضف بقيمة {money(extra * price + (info.planQty > 0 && !info.skipped && !info.paused ? 0 : EXTRA_FEE))}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

function Calendar({ data, update, show, href, go, param, onPause }: Ctx & { param: string; onPause: () => void }) {
  const today = todayIso();
  const start = addDays(today, -weekday(today) - 7);
  const cells = Array.from({ length: WEEKS * 7 }, (_, i) => dayInfo(data, addDays(start, i)));
  const picked = param ? cells.find((c) => c.date === param) : cells.find((c) => c.date === today);
  return (
    <div className={x.page}>
      <header className={x.top}>
        <h1>تقويم التوصيل</h1>
        <p>من {gDate(start)} إلى {gDate(addDays(start, WEEKS * 7 - 1))}</p>
      </header>

      {data.pausedUntil && data.pausedUntil > today && (
        <div className={x.pauseBar}>
          <Icon name="pause" size={20} />
          <span>الاشتراك متوقف حتى {longDate(data.pausedUntil)}</span>
          <button
            type="button"
            className={x.btn}
            onClick={() => {
              update((d) => ({ ...d, pausedUntil: null }));
              show('رجع التوصيل');
            }}
          >
            استأنف
          </button>
        </div>
      )}

      <div className={x.grid}>
        {SHORT_DAYS.map((d) => (
          <span key={d} className={x.dayName} aria-hidden="true">
            {d}
          </span>
        ))}
        {cells.map((c) => {
          const kind = c.done ? x.cDone : c.qty > 0 && c.extra > 0 ? x.cExtra : c.qty > 0 ? x.cDue : c.missed ? x.cMissed : c.skipped ? x.cSkip : c.paused ? x.cPause : '';
          return (
            <Link
              key={c.date}
              to={href('calendar', c.date)}
              go={() => go('calendar', c.date)}
              current={picked?.date === c.date}
              className={`${x.cell} ${kind} ${c.date < today ? x.cPast : ''} ${c.date === today ? x.cToday : ''}`}
            >
              <span className={s.num}>{Number(c.date.slice(8))}</span>
              <span className={x.mark} aria-hidden="true">
                {c.done ? (
                  <Icon name="check" size={14} />
                ) : c.qty > 0 ? (
                  <>
                    {c.extra > 0 && '+'}
                    <Bottle small />
                    {c.qty}
                  </>
                ) : c.missed ? (
                    '؟'
                  ) : c.skipped ? (
                  <Icon name="x" size={14} />
                ) : c.paused ? (
                  <Icon name="pause" size={12} />
                ) : null}
              </span>
              <span className={x.srOnly}>
                {longDate(c.date)}: {statusOf(c)}
              </span>
            </Link>
          );
        })}
      </div>
      <ul className={x.legend} aria-label="دليل الرموز">
        <li><Bottle small /> مجدول</li>
        <li><Icon name="check" size={14} /> استلمت</li>
        <li>؟ لم يُسجّل</li>
        <li><Icon name="x" size={14} /> متخطى</li>
        <li><Icon name="pause" size={12} /> متوقف</li>
      </ul>
      {!(data.pausedUntil && data.pausedUntil > today) && (
        <button type="button" className={x.btn} onClick={onPause}>
          <Icon name="pause" size={18} /> أوقف للسفر
        </button>
      )}

      {picked ? (
        <DayPanel key={picked.date} info={picked} data={data} update={update} show={show} />
      ) : (
        <Blank
          title="هذا اليوم خارج التقويم"
          action={
            <Link to={href('calendar')} go={() => go('calendar')} className={x.btn}>
              اليوم
            </Link>
          }
        />
      )}
    </div>
  );
}

function PauseForm({ onDone }: { onDone: (until: string) => void }) {
  const today = todayIso();
  const [until, setUntil] = useState(addDays(today, 7));
  const [error, setError] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!until || until <= today) return setError('اختر تاريخ عودة بعد اليوم');
    if (daysBetween(today, until) > 60) return setError('أقصى مدة للإيقاف 60 يوماً');
    onDone(until);
  };
  return (
    <form className={x.form} onSubmit={submit} noValidate>
      <p>يقف المجدول حتى تاريخ العودة، ويبقى الإضافي</p>
      <div className={x.chips}>
        {[7, 14, 28].map((n) => (
          <button
            key={n}
            type="button"
            className={x.chip}
            aria-pressed={until === addDays(today, n)}
            onClick={() => {
              setUntil(addDays(today, n));
              setError('');
            }}
          >
            {n === 7 ? 'أسبوع' : n === 14 ? 'أسبوعان' : '4 أسابيع'}
          </button>
        ))}
      </div>
      <label className={x.field}>
        يعود التوصيل في
        <input
          type="date"
          value={until}
          min={addDays(today, 1)}
          aria-invalid={!!error}
          onChange={(e) => {
            setUntil(e.target.value);
            setError('');
          }}
        />
      </label>
      {error && (
        <p className={x.error} role="alert">
          {error}
        </p>
      )}
      <button type="submit" className={`${x.btn} ${x.primary}`}>أوقف</button>
    </form>
  );
}

/* ───────── plan builder ───────── */
function PlanPage({ data, update, show, go }: Ctx) {
  const [draft, setDraft] = useState<Plan>(data.plan);
  const [pending, run] = usePending();
  const size = sizeOf(draft.size);
  const times = draft.days.length;
  const weekLiters = times * draft.qty * size.liters;
  const need = dailyUse(draft) * 7;
  const price = data.profile.prices[size.id];
  const weekCost = times * draft.qty * price;
  const cover = Math.min(100, (weekLiters / need) * 100);
  const changed = JSON.stringify(draft) !== JSON.stringify(data.plan);
  const toggle = (day: number) =>
    setDraft((p) => ({ ...p, days: p.days.includes(day) ? p.days.filter((v) => v !== day) : [...p.days, day].sort((a, b) => a - b) }));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!times) return;
    run(() => {
      // freeze today's stock before the consumption rate changes
      update((d) => ({ ...d, plan: draft, stock: { liters: stockNow(d), asOf: todayIso() }, since: todayIso() }));
      show('حُفظت الخطة');
      go('calendar');
    });
  };
  return (
    <form className={x.page} onSubmit={submit} noValidate>
      <header className={x.top}>
        <h1>خطة الاشتراك</h1>
      </header>

      <fieldset className={x.group}>
        <legend>حجم العبوة</legend>
        <div className={x.sizes}>
          {SIZES.map((z) => (
            <label key={z.id} className={x.size}>
              <input type="radio" name="size" checked={draft.size === z.id} onChange={() => setDraft((p) => ({ ...p, size: z.id }))} />
              <span className={x.sizeArt} style={{ height: 22 + z.liters }}>
                <Bottle />
              </span>
              <span className={x.sizeName}>
                <strong>{z.name}</strong>
                <small>{z.note}</small>
              </span>
              <span className={x.price}>{money(data.profile.prices[z.id])}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className={x.sectionHead}>
        <span>العدد في كل توصيل</span>
        <Stepper value={draft.qty} min={1} max={MAX_QTY} label="العدد في كل توصيل" onChange={(qty) => setDraft((p) => ({ ...p, qty }))} />
      </div>
      <div className={x.sectionHead}>
        <span>أفراد المنزل</span>
        <Stepper value={draft.people} min={1} max={12} label="أفراد المنزل" onChange={(people) => setDraft((p) => ({ ...p, people }))} />
      </div>

      <fieldset className={x.group}>
        <legend>أيام التوصيل، {times ? arCount(times, 'مرة في الأسبوع', 'مرتان في الأسبوع', 'مرات في الأسبوع', 'مرة في الأسبوع') : 'لم تختر أي يوم'}</legend>
        <div className={x.weekdays}>
          {DAYS.map((d, i) => (
            <button key={d} type="button" className={x.chip} aria-pressed={draft.days.includes(i)} aria-label={d} onClick={() => toggle(i)}>
              {SHORT_DAYS[i]}
            </button>
          ))}
        </div>
        {!times && (
          <p className={x.error} role="alert">
            اختر يوماً واحداً على الأقل
          </p>
        )}
      </fieldset>

      <fieldset className={x.group}>
        <legend>وقت الوصول</legend>
        <div className={x.seg}>
          {SLOTS.map((label, i) => (
            <button key={label} type="button" aria-pressed={draft.slot === i} onClick={() => setDraft((p) => ({ ...p, slot: i }))}>
              {label}
            </button>
          ))}
        </div>
      </fieldset>

      <section className={x.summary} aria-live="polite">
        <div className={x.coverTrack} role="img" aria-label={`الخطة تغطي ${Math.round(cover)} بالمئة من استهلاك الأسبوع`}>
          <i style={{ transform: `scaleX(${cover / 100})` }} />
        </div>
        <p className={weekLiters < need ? x.low : undefined}>
          {weekLiters < need ? <Icon name="alert" size={16} /> : <Icon name="check" size={16} />}
          {weekLiters < need
            ? `ناقص ${liters(need - weekLiters)} في الأسبوع`
            : `زيادة ${liters(weekLiters - need)} في الأسبوع`}
        </p>
        <table className={x.costs}>
          <tbody>
            <tr>
              <th scope="row">أسبوعياً</th>
              <td>{money(weekCost)}</td>
            </tr>
            <tr>
              <th scope="row">كل 4 أسابيع</th>
              <td>{money(weekCost * 4)}</td>
            </tr>
            <tr>
              <th scope="row">منها ضريبة 15%</th>
              <td>{money(round((weekCost * 4 * 15) / 115))}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <button type="submit" className={`${x.btn} ${x.primary} ${x.cta}`} disabled={!changed || !times || pending}>
        {pending ? 'جارٍ الحفظ' : changed ? 'احفظ' : 'محفوظة'}
      </button>
      {changed && (
        <button type="button" className={x.btn} onClick={() => setDraft(data.plan)}>
          تراجع
        </button>
      )}
    </form>
  );
}

/* ───────── tracking ───────── */
const ROUTE: [number, number][] = [[30, 150], [30, 100], [130, 100], [130, 45], [240, 45], [240, 120], [285, 120]];

function along(t: number): [number, number] {
  const lengths = ROUTE.slice(1).map((p, i) => Math.hypot(p[0] - ROUTE[i][0], p[1] - ROUTE[i][1]));
  let rest = t * lengths.reduce((a, b) => a + b, 0);
  for (let i = 0; i < lengths.length; i++) {
    if (rest <= lengths[i]) {
      const k = rest / lengths[i];
      return [ROUTE[i][0] + (ROUTE[i + 1][0] - ROUTE[i][0]) * k, ROUTE[i][1] + (ROUTE[i + 1][1] - ROUTE[i][1]) * k];
    }
    rest -= lengths[i];
  }
  return ROUTE[ROUTE.length - 1];
}

const STEPS = ['تأكيد الطلب', 'تحميل القوارير', 'المندوب في الطريق', 'وصل إلى بابك'];

function Track({ data, update, show, href, go, trip, setTrip }: Ctx & { trip: Trip; setTrip: (fn: (t: Trip) => Trip) => void }) {
  const next = nextDelivery(data);
  if (!next) {
    return (
      <div className={x.page}>
        <header className={x.top}>
          <h1>تتبّع التوصيل</h1>
        </header>
        <Blank
          title="لا يوجد توصيل لتتبّعه"
          action={
            <Link to={href('calendar')} go={() => go('calendar')} className={`${x.btn} ${x.primary}`}>
              افتح التقويم
            </Link>
          }
        />
      </div>
    );
  }

  const isToday = next.date === todayIso();
  const current = trip.date === next.date ? trip : { date: next.date, tick: 0, running: false };
  const { tick, running } = current;
  const arrived = tick >= 100;
  const step = arrived ? 3 : tick >= 25 ? 2 : tick > 0 || running ? 1 : -1;
  const [tx, ty] = along(Math.max(0, tick - 25) / 75);
  const km = (((100 - Math.max(25, tick)) / 75) * 3.2).toFixed(1);

  return (
    <div className={x.page}>
      <header className={x.top}>
        <h1>تتبّع التوصيل</h1>
        <p>{isToday ? 'اليوم' : longDate(next.date)}، {SLOTS[data.plan.slot]}</p>
      </header>

      <div className={x.eta} role="status">
        <strong>{arrived ? 'المندوب عند الباب' : step >= 0 ? `باقي ${km} كم` : 'لم ينطلق'}</strong>
        {isToday && !arrived && (
          <button type="button" className={`${x.btn} ${x.sm}`} onClick={() => setTrip(() => ({ ...current, running: !running }))}>
            {running ? (
              <>
                <Icon name="pause" size={14} /> إيقاف
              </>
            ) : tick > 0 ? (
              'متابعة'
            ) : (
              'عرض خط السير'
            )}
          </button>
        )}
      </div>

      <section className={x.handover} aria-labelledby="qatra-hand">
        <h2 id="qatra-hand">التسليم</h2>
        <p><span className={s.num}>{pack(next.qty, data.plan.size)}</span>، يُخصم من المحفظة {money(next.cost)}</p>
        {isToday ? (
          <>
            <Handover key={`${next.date}-${next.qty}`} info={next} data={data} update={update} show={show} />
            {next.cost > data.balance && (
              <Link to={href('wallet')} go={() => go('wallet')} className={x.textLink}>
                اشحن المحفظة
              </Link>
            )}
          </>
        ) : (
          <p className={x.hint}>تسجيل الاستلام يوم التوصيل فقط</p>
        )}
      </section>

      <ol className={x.steps}>
        {STEPS.map((label, i) => (
          <li key={label} data-state={i < step || arrived ? 'done' : i === step ? 'now' : 'wait'} aria-current={i === step ? 'step' : undefined}>
            <span aria-hidden="true">{(i < step || arrived) && <Icon name="check" size={14} />}</span>
            {label}
            <span className={x.srOnly}>{i < step || arrived ? 'اكتمل' : i === step ? 'جارٍ الآن' : 'لم يبدأ'}</span>
          </li>
        ))}
      </ol>

      <div className={x.driver}>
        <span>المندوب</span>
        <strong>شفيق الرحمن</strong>
        <span>
          ديّنا <bdi>ر ب س 4127</bdi>
        </span>
      </div>

      <svg className={x.map} viewBox="0 0 320 180" role="img" aria-label={`عرض خط السير: ${step < 0 ? 'لم يبدأ' : STEPS[step]}`}>
        <path className={x.streets} d="M0 100h320M0 45h320M130 0v180M240 0v180M30 0v180M0 150h320" />
        <polyline className={x.path} points={ROUTE.map((p) => p.join(',')).join(' ')} />
        <g transform="translate(285 120)">
          <circle r="13" className={x.homePin} />
          <path d="M-7 1l7-6 7 6M-5 0v6h10V0" className={x.homeGlyph} />
        </g>
        <g transform={`translate(${tx} ${ty})`}>
          <circle r="14" className={x.truckDot} />
          <path d="M0-8c4 5 6 8 6 10a6 6 0 0 1-12 0c0-2 2-5 6-10z" className={x.truckDrop} />
        </g>
      </svg>
    </div>
  );
}

/* ───────── wallet ───────── */
const AMOUNTS = [50, 100, 200];

function Wallet({ data, update, show }: Ctx) {
  const [amount, setAmount] = useState('100');
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<'all' | 'in' | 'out'>('all');
  const [pending, run] = usePending();
  // newest first: walk back from the current balance, before any filtering
  let running = data.balance;
  const ledger = data.txs.map((t) => {
    const after = running;
    running = round(running - t.amount);
    return { ...t, after };
  });
  const list = ledger.filter((t) => filter === 'all' || (filter === 'in' ? t.amount > 0 : t.amount < 0));
  const next = nextDelivery(data);
  const perDelivery = data.plan.qty * data.profile.prices[data.plan.size];
  const covers = Math.floor(data.balance / perDelivery);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const n = Number(latinDigits(amount));
    if (!Number.isInteger(n) || n < 20 || n > 1000) return setError('المبلغ من 20 إلى 1000 ر.س بلا كسور');
    run(() => {
      update((d) => ({
        ...d,
        balance: round(d.balance + n),
        txs: [{ id: uid(), date: todayIso(), label: 'شحن مدى', amount: n }, ...d.txs],
      }));
      show(`أضيف ${money(n)} إلى رصيدك`);
    });
  };

  return (
    <div className={x.page}>
      <header className={x.top}>
        <h1>المحفظة</h1>
      </header>

      <section className={x.balance}>
        <p className={x.balanceLine}>
          <span>الرصيد المتاح</span>
          <strong>{money(data.balance)}</strong>
        </p>
        <p>{covers > 0 ? `يغطي ${arCount(covers, 'توصيلاً واحداً', 'توصيلين', 'توصيلات', 'توصيلاً')}` : 'لا يغطي التوصيل القادم'}</p>
        {next && next.cost > data.balance && (
          <p><Icon name="alert" size={16} /> ناقص {money(next.cost - data.balance)} للتوصيل القادم</p>
        )}
      </section>

      <section className={x.history} aria-labelledby="qatra-tx">
        <h2 id="qatra-tx">الحركات</h2>
        <div className={x.seg}>
          {([['all', 'الكل'], ['in', 'الشحن'], ['out', 'التوصيل']] as const).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}>
              {label}
            </button>
          ))}
        </div>
        {list.length ? (
          <div className={x.ledgerWrap}>
            <table className={x.ledger}>
              <thead>
                <tr>
                  <th scope="col">التاريخ</th>
                  <th scope="col">البند</th>
                  <th scope="col">المبلغ ر.س</th>
                  <th scope="col">الرصيد</th>
                </tr>
              </thead>
              <tbody>
                {list.map((t) => (
                  <tr key={t.id}>
                    <td>{gDate(t.date, { day: 'numeric', month: 'numeric' })}</td>
                    <td>{t.label}</td>
                    <td className={t.amount > 0 ? x.plus : undefined}>
                      <span className={s.num}>
                        {t.amount > 0 ? '+' : '-'}
                        {Math.abs(t.amount).toFixed(2)}
                      </span>
                    </td>
                    <td>
                      <span className={s.num}>{t.after.toFixed(2)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Blank title={filter === 'in' ? 'لا شحن مسجّل' : filter === 'out' ? 'لم تسجّل أي استلام' : 'لا حركات بعد'} />
        )}
      </section>

      <form className={x.form} onSubmit={submit} noValidate>
        <h2>شحن الرصيد</h2>
        <div className={x.chips}>
          {AMOUNTS.map((n) => (
            <button
              key={n}
              type="button"
              className={x.chip}
              aria-pressed={latinDigits(amount) === String(n)}
              onClick={() => {
                setAmount(String(n));
                setError('');
              }}
            >
              {money(n)}
            </button>
          ))}
        </div>
        <label className={x.field}>
          مبلغ آخر
          <input
            inputMode="numeric"
            value={amount}
            aria-invalid={!!error}
            onChange={(e) => {
              setAmount(e.target.value);
              setError('');
            }}
          />
        </label>
        {error && (
          <p className={x.error} role="alert">
            {error}
          </p>
        )}
        <button type="submit" className={`${x.btn} ${x.primary}`} disabled={pending}>
          {pending ? 'جارٍ الشحن' : 'اشحن'}
        </button>
      </form>

    </div>
  );
}

/* ───────── my data ───────── */
function ProfileForm({ data, onSave }: { data: Data; onSave: (patch: Partial<Data>) => void }) {
  const [v, setV] = useState(() => ({
    address: data.profile.address,
    supplier: data.profile.supplier,
    whatsapp: data.profile.whatsapp,
    g19: data.profile.prices.g19.toFixed(2),
    g11: data.profile.prices.g11.toFixed(2),
    g5: data.profile.prices.g5.toFixed(2),
    stock: String(Math.round(stockNow(data))),
    empties: String(data.empties),
    balance: data.balance.toFixed(2),
  }));
  const [error, setError] = useState('');
  const field = (key: keyof typeof v, label: string, mode: 'text' | 'tel' | 'decimal' = 'text') => (
    <label className={x.field}>
      {label}
      <input
        inputMode={mode}
        value={v[key]}
        onChange={(e) => {
          setV((p) => ({ ...p, [key]: e.target.value }));
          setError('');
        }}
      />
    </label>
  );
  const read = (): Partial<Data> | null => {
    const num = (raw: string) => (latinDigits(raw) === '' ? NaN : Number(latinDigits(raw)));
    const [g19, g11, g5, stock, empties, balance] = [v.g19, v.g11, v.g5, v.stock, v.empties, v.balance].map(num);
    const phone = latinDigits(v.whatsapp).replace(/\s/g, '');
    const fail = (text: string) => {
      setError(text);
      return null;
    };
    if (!v.address.trim() || !v.supplier.trim()) return fail('العنوان واسم المورّد مطلوبان');
    if (phone && !/^05\d{8}$/.test(phone)) return fail('رقم الواتساب 10 أرقام يبدأ بـ 05');
    if (![g19, g11, g5].every((n) => n >= 0.25 && n <= 500)) return fail('السعر من 0.25 إلى 500 ر.س');
    if (!(stock >= 0 && stock <= 190)) return fail('المخزون من 0 إلى 190 لتراً');
    if (!(Number.isInteger(empties) && empties >= 0 && empties <= 12)) return fail('الفوارغ من 0 إلى 12');
    if (!(balance >= 0 && balance <= 100000)) return fail('الرصيد رقم من 0 فأكثر');
    return {
      profile: { address: v.address.trim(), supplier: v.supplier.trim(), whatsapp: phone, prices: { g19: round(g19), g11: round(g11), g5: round(g5) } },
      stock: { liters: stock, asOf: todayIso() },
      empties,
      balance: round(balance),
    };
  };
  return (
    <form
      className={x.form}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const patch = read();
        if (patch) onSave(patch);
      }}
    >
      {field('address', 'العنوان')}
      {field('supplier', 'المورّد')}
      {field('whatsapp', 'واتساب المورّد', 'tel')}
      <div className={x.priceRow}>
        {field('g19', 'سعر 19ل', 'decimal')}
        {field('g11', 'سعر 11ل', 'decimal')}
        {field('g5', 'سعر 5ل', 'decimal')}
      </div>
      <div className={x.priceRow}>
        {field('stock', 'المخزون (ل)', 'decimal')}
        {field('empties', 'الفوارغ', 'decimal')}
        {field('balance', 'الرصيد ر.س', 'decimal')}
      </div>
      {error && (
        <p className={x.error} role="alert">
          {error}
        </p>
      )}
      <button type="submit" className={`${x.btn} ${x.primary}`}>احفظ</button>
    </form>
  );
}

/* ───────── app ───────── */
const TITLES: Record<Page, string> = { home: 'الرئيسية', calendar: 'التقويم', plan: 'الخطة', track: 'التتبّع', wallet: 'المحفظة' };

const TABS: [Page, IconName][] = [
  ['home', 'home'],
  ['calendar', 'calendar'],
  ['plan', 'sliders'],
  ['track', 'truck'],
  ['wallet', 'wallet'],
];

export default function Qatra() {
  const { page, param, go, href } = useRoute<Page>('qatra', PAGES, 'home');
  const [data, update] = usePersisted<Data>('qatra:data:v2', seed);
  const [toast, show] = useToast();
  const [pausing, setPausing] = useState(false);
  const [editing, setEditing] = useState(false);
  // route preview lives here so it survives tab changes
  const [trip, setTrip] = useState<Trip>({ date: '', tick: 0, running: false });
  const moving = trip.running && trip.tick < 100;
  useEffect(() => {
    if (!moving) return;
    const t = setInterval(() => setTrip((v) => ({ ...v, tick: Math.min(100, v.tick + 2) })), 500);
    return () => clearInterval(t);
  }, [moving]);
  useTitle(`قطرة | ${TITLES[page]}`);
  const ctx: Ctx = { data, update, show, href, go };
  // seeded movements are numbered tx-1, tx-2; receipts and top-ups made here have random ids and stay
  useStartBlank(() => {
    const sample = seed();
    const today = todayIso();
    update((d) => {
      const txs = d.txs.filter((tx) => !/^tx-\d+$/.test(tx.id));
      const done = Object.fromEntries(Object.entries(d.done).filter(([date]) => txs.some((tx) => tx.date === date && tx.amount < 0)));
      const { address, supplier } = d.profile;
      return {
        ...d,
        profile: { ...d.profile, address: address === sample.profile.address ? '' : address, supplier: supplier === sample.profile.supplier ? '' : supplier },
        since: today,
        undo: null,
        stock: d.stock.liters === sample.stock.liters ? { liters: 0, asOf: today } : d.stock,
        balance: Math.max(0, round(txs.reduce((a, tx) => a + tx.amount, 0))),
        empties: Object.keys(done).length ? d.empties : 0,
        skipped: d.skipped.filter((date) => date >= today),
        extras: Object.fromEntries(Object.entries(d.extras).filter(([date]) => date >= today)),
        done,
        txs,
      };
    });
    setTrip({ date: '', tick: 0, running: false });
    setEditing(false);
  });

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={page}
      aside={
        <div className={x.brand}>
          <Bottle />
          <p className={x.brandName}>قطرة</p>
          <p>توصيل ماء للمنازل، الرياض</p>
        </div>
      }
      tabs={
        <nav className={x.tabbar} aria-label="أقسام التطبيق">
          {TABS.map(([id, icon]) => (
            <Link key={id} to={href(id)} go={() => go(id)} current={page === id} className={x.tab}>
              <Icon name={icon} size={20} />
              <span>{TITLES[id]}</span>
            </Link>
          ))}
        </nav>
      }
      overlay={
        <>
          {pausing && (
            <Sheet title="إيقاف مؤقت" onClose={() => setPausing(false)}>
              <PauseForm
                onDone={(until) => {
                  update((d) => ({ ...d, pausedUntil: until }));
                  setPausing(false);
                  show(`متوقف حتى ${longDate(until)}`);
                }}
              />
            </Sheet>
          )}
          {editing && (
            <Sheet title="بياناتي" onClose={() => setEditing(false)}>
              <ProfileForm
                data={data}
                onSave={(patch) => {
                  update((d) => ({ ...d, ...patch, undo: null }));
                  setEditing(false);
                  show('حُفظت بياناتك');
                }}
              />
            </Sheet>
          )}
          <div className={x.toasts} data-tone={toast?.tone}>
            <Toast toast={toast} />
          </div>
        </>
      }
    >
      {page === 'home' && <Home {...ctx} onProfile={() => setEditing(true)} />}
      {page === 'calendar' && <Calendar {...ctx} param={param} onPause={() => setPausing(true)} />}
      {page === 'plan' && <PlanPage {...ctx} />}
      {page === 'track' && <Track {...ctx} trip={trip} setTrip={setTrip} />}
      {page === 'wallet' && <Wallet {...ctx} />}
    </PhoneStage>
  );
}
