import '@fontsource/readex-pro/300.css';
import '@fontsource/readex-pro/400.css';
import '@fontsource/readex-pro/500.css';
import '@fontsource/readex-pro/600.css';
import '@fontsource/readex-pro/700.css';
import { useEffect, useId, useState, type FormEvent } from 'react';
import x from './qatra.module.css';
import { Empty, PhoneStage, Sheet, TabBar, arCount, gDate, sar, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, daysBetween, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Link, Toast, s } from '../ui';

const PAGES = ['home', 'calendar', 'plan', 'track', 'wallet'] as const;
type Page = (typeof PAGES)[number];

type SizeId = 'g19' | 'g11' | 'g5';
interface Size {
  id: SizeId;
  name: string;
  liters: number;
  price: number;
  returnable: boolean;
  note: string;
}
const SIZES: Size[] = [
  { id: 'g19', name: 'قارورة 19 لتر', liters: 19, price: 11, returnable: true, note: 'للبرادة، تُعاد فارغة' },
  { id: 'g11', name: 'قارورة 11 لتر', liters: 11, price: 8, returnable: true, note: 'أخف في الحمل، تُعاد فارغة' },
  { id: 'g5', name: 'عبوة 5 لتر', liters: 5, price: 4.5, returnable: false, note: 'للمطبخ، لا تُعاد' },
];
const sizeOf = (id: SizeId) => SIZES.find((z) => z.id === id) ?? SIZES[0];

const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const SHORT_DAYS = ['أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];
const SLOTS = ['8 ص إلى 12 ظ', '4 م إلى 8 م'];
const EXTRA_FEE = 5;
const LITERS_PER_PERSON = 3;
const WEEKS = 5;
const MAX_QTY = 6;

interface Plan {
  size: SizeId;
  qty: number;
  days: number[];
  people: number;
  slot: number;
}
interface Stock { liters: number; asOf: string; }
interface Done { qty: number; size: SizeId; cost: number; returned: number; }
interface Tx { id: string; date: string; label: string; amount: number; }
interface Data {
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
const money = (n: number) => sar(n, Number.isInteger(n) ? 0 : 2);
const bottles = (n: number) => arCount(n, 'قارورة واحدة', 'قارورتان', 'قوارير', 'قارورة');
const daysText = (n: number) => arCount(n, 'يوم واحد', 'يومان', 'أيام', 'يوماً');
const longDate = (iso: string) => gDate(iso, { weekday: 'long', day: 'numeric', month: 'long' });

function seed(): Data {
  const t = todayIso();
  const w = weekday(t);
  // two delivery days a week, the nearer one falls today so tracking is live on first visit
  const days = [w, (w + 3) % 7].sort((a, b) => a - b);
  return {
    plan: { size: 'g19', qty: 2, days, people: 4, slot: 1 },
    stock: { liters: 41, asOf: t },
    balance: 118,
    empties: 3,
    skipped: [],
    extras: {},
    done: {
      [addDays(t, -4)]: { qty: 2, size: 'g19', cost: 22, returned: 2 },
    },
    pausedUntil: null,
    txs: [
      { id: 'tx-2', date: addDays(t, -4), label: 'توصيل قارورتين', amount: -22 },
      { id: 'tx-1', date: addDays(t, -9), label: 'شحن المحفظة', amount: 140 },
    ],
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
  cost: number;
}

/** what happens on a given date, derived from the plan and the user's overrides */
function dayInfo(d: Data, date: string): DayInfo {
  const today = todayIso();
  const done = d.done[date];
  const planned = date >= today && d.plan.days.includes(weekday(date)) ? d.plan.qty : 0;
  const paused = d.pausedUntil !== null && date >= today && date < d.pausedUntil;
  const skipped = planned > 0 && !paused && d.skipped.includes(date);
  const extra = date >= today ? (d.extras[date] ?? 0) : 0;
  const planQty = paused || skipped ? 0 : planned;
  const qty = done ? 0 : planQty + extra;
  const price = sizeOf(d.plan.size).price;
  const cost = qty * price + (qty > 0 && extra > 0 && planQty === 0 ? EXTRA_FEE : 0);
  return { date, planQty: planned, extra, qty, skipped, paused: paused && planned > 0, done, cost };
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

function Gallon({ ratio, label }: { ratio: number; label: string }) {
  const clip = useId();
  const level = 256 - Math.min(1, Math.max(0, ratio)) * 190;
  return (
    <svg className={x.gallon} viewBox="0 0 200 266" role="img" aria-label={label}>
      <clipPath id={clip}>
        <path d={BODY} />
      </clipPath>
      <path d={BODY} className={x.glass} />
      <g clipPath={`url(#${clip})`}>
        <g className={x.water} style={{ transform: `translateY(${level}px)` }}>
          <path className={x.waveBack} d="M-200 4q25-10 50 0t50 0 50 0 50 0 50 0 50 0 50 0 50 0v290h-400z" />
          <path className={x.waveFront} d="M-200 8q25 10 50 0t50 0 50 0 50 0 50 0 50 0 50 0 50 0v290h-400z" />
        </g>
      </g>
      <path d={BODY} className={x.outline} />
      <path d="M46 104c2-16 14-26 30-32" className={x.shine} />
      <path d="M46 128v92" className={x.shine} />
      <rect x="74" y="4" width="52" height="14" rx="4" className={x.cap} />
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

type Update = (fn: (d: Data) => Data) => void;
interface Ctx {
  data: Data;
  update: Update;
  show: (text: string, tone?: 'ok' | 'err') => void;
  href: (p: Page, param?: string) => string;
  go: (p: Page, param?: string) => void;
}

/* ───────── home ───────── */
function Home({ data, update, href, go }: Ctx) {
  const stock = stockNow(data);
  const daily = dailyUse(data.plan);
  const left = Math.floor(stock / daily);
  const ratio = stock / (daily * 7);
  const next = nextDelivery(data);
  const size = sizeOf(data.plan.size);
  const low = left < 3;
  const setStock = (liters: number) => update((d) => ({ ...d, stock: { liters: Math.min(190, Math.max(0, liters)), asOf: todayIso() } }));
  return (
    <div className={x.page}>
      <header className={x.top}>
        <h1>ماء بيتك</h1>
        <p><Icon name="pin" size={14} /> حي النرجس، الرياض</p>
      </header>

      <section className={x.hero} aria-label="المخزون في البيت">
        <Gallon ratio={ratio} label={`في البيت نحو ${Math.round(stock)} لتراً`} />
        <div className={x.reading}>
          <p className={x.big}><span className={s.num}>{Math.round(stock)}</span> لتر</p>
          <p className={low ? x.low : undefined}>
            {low && <Icon name="alert" size={16} />}
            {left === 0 ? 'أوشك الماء على النفاد' : `يكفي ${daysText(left)} تقريباً`}
          </p>
          <p className={x.hint}>على أساس <span className={s.num}>{daily}</span> لتر يومياً</p>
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

      <section className={x.ticket} aria-labelledby="qatra-next">
        <h2 id="qatra-next">التوصيل القادم</h2>
        {next ? (
          <>
            <p className={x.ticketDate}>{next.date === todayIso() ? 'اليوم' : longDate(next.date)}</p>
            <p>{bottles(next.qty)} {size.liters} لتر، {SLOTS[data.plan.slot]}</p>
            <div className={x.ticketActions}>
              <Link to={href('track')} go={() => go('track')} className={`${s.btn} ${s.btnPrimary}`}>
                <Icon name="truck" size={18} /> تتبّع التوصيل
              </Link>
              <Link to={href('calendar', next.date)} go={() => go('calendar', next.date)} className={s.btn}>
                تعديل هذا اليوم
              </Link>
            </div>
          </>
        ) : (
          <Empty
            icon="calendar"
            title="لا توصيل مجدول"
            hint={data.pausedUntil ? `الاشتراك متوقف حتى ${longDate(data.pausedUntil)}` : 'أضف توصيلاً من التقويم'}
            action={
              <Link to={href('calendar')} go={() => go('calendar')} className={s.btn}>
                فتح التقويم
              </Link>
            }
          />
        )}
      </section>

      <section className={x.empties} aria-labelledby="qatra-empty">
        <div className={x.sectionHead}>
          <h2 id="qatra-empty">فوارغ للإرجاع</h2>
          <Stepper value={data.empties} min={0} max={12} label="عدد الفوارغ" onChange={(v) => update((d) => ({ ...d, empties: v }))} />
        </div>
        {data.empties > 0 ? (
          <>
            <div className={x.rack} aria-hidden="true">
              {Array.from({ length: data.empties }, (_, i) => (
                <Bottle key={i} empty />
              ))}
            </div>
            <p className={x.hint}>ضعها عند الباب، ويأخذها المندوب مع التوصيل القادم.</p>
          </>
        ) : (
          <p className={x.hint}>لا فوارغ عندك الآن.</p>
        )}
      </section>

      <Link to={href('wallet')} go={() => go('wallet')} className={x.walletRow}>
        <Icon name="wallet" size={22} />
        <span>رصيد المحفظة</span>
        <strong>{money(data.balance)}</strong>
        <Icon name="chevL" size={18} />
      </Link>
    </div>
  );
}

/* ───────── calendar ───────── */
function statusOf(i: DayInfo) {
  if (i.done) return 'تم التسليم';
  if (i.qty > 0) return i.extra > 0 ? `${bottles(i.qty)} تشمل إضافية` : bottles(i.qty);
  if (i.paused) return 'متوقف';
  if (i.skipped) return 'تم تخطيه';
  return 'لا توصيل';
}

function DayPanel({ info, data, update, show }: { info: DayInfo } & Pick<Ctx, 'data' | 'update' | 'show'>) {
  const today = todayIso();
  const price = sizeOf(data.plan.size).price;
  const [extra, setExtra] = useState(1);
  const past = info.date < today;
  const skip = (on: boolean) => {
    update((d) => ({ ...d, skipped: on ? [...d.skipped, info.date] : d.skipped.filter((x2) => x2 !== info.date) }));
    show(on ? 'تم تخطي توصيل هذا اليوم' : 'أعيد التوصيل إلى جدولك');
  };
  const setExtras = (n: number) => {
    update((d) => {
      const extras = { ...d.extras };
      if (n > 0) extras[info.date] = n;
      else delete extras[info.date];
      return { ...d, extras };
    });
    show(n > 0 ? 'أضيف التوصيل الإضافي' : 'أزيل التوصيل الإضافي');
  };
  return (
    <section className={x.dayPanel} aria-live="polite">
      <h2>{longDate(info.date)}</h2>
      <p>{statusOf(info)}</p>
      {info.done ? (
        <p className={x.hint}>استلمت {bottles(info.done.qty)} وأرجعت <span className={s.num}>{info.done.returned}</span> فارغة، بقيمة {money(info.done.cost)}.</p>
      ) : past ? (
        <p className={x.hint}>هذا اليوم مضى ولا يمكن تعديله.</p>
      ) : (
        <>
          {info.qty > 0 && (
            <p className={x.hint}>المبلغ عند التسليم {money(info.cost)}</p>
          )}
          {info.planQty > 0 && !info.paused && (
            <button type="button" className={`${s.btn} ${info.skipped ? s.btnPrimary : ''}`} onClick={() => skip(!info.skipped)}>
              {info.skipped ? 'إلغاء التخطي' : 'تخطي هذا اليوم'}
            </button>
          )}
          {info.extra > 0 ? (
            <button type="button" className={`${s.btn} ${s.btnDanger}`} onClick={() => setExtras(0)}>
              إزالة التوصيل الإضافي ({bottles(info.extra)})
            </button>
          ) : (
            <div className={x.extraRow}>
              <Stepper value={extra} min={1} max={MAX_QTY} label="قوارير التوصيل الإضافي" onChange={setExtra} />
              <button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={() => setExtras(extra)}>
                توصيل إضافي بقيمة {money(extra * price + (info.planQty > 0 && !info.skipped && !info.paused ? 0 : EXTRA_FEE))}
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
  const start = addDays(today, -weekday(today));
  const cells = Array.from({ length: WEEKS * 7 }, (_, i) => dayInfo(data, addDays(start, i)));
  const picked = param ? cells.find((c) => c.date === param) : cells.find((c) => c.date === today);
  return (
    <div className={x.page}>
      <header className={x.top}>
        <h1>تقويم التوصيل</h1>
        <p>من {gDate(start)} إلى {gDate(addDays(start, WEEKS * 7 - 1))}</p>
      </header>

      {data.pausedUntil && data.pausedUntil > today ? (
        <div className={x.pauseBar}>
          <Icon name="pause" size={20} />
          <span>الاشتراك متوقف حتى {longDate(data.pausedUntil)}</span>
          <button
            type="button"
            className={`${s.btn} ${s.sm}`}
            onClick={() => {
              update((d) => ({ ...d, pausedUntil: null }));
              show('استؤنف الاشتراك');
            }}
          >
            استئناف
          </button>
        </div>
      ) : (
        <button type="button" className={s.btn} onClick={onPause}>
          <Icon name="pause" size={18} /> إيقاف مؤقت للسفر
        </button>
      )}

      <div className={x.grid}>
        {SHORT_DAYS.map((d) => (
          <span key={d} className={x.dayName} aria-hidden="true">
            {d}
          </span>
        ))}
        {cells.map((c) => {
          const kind = c.done ? x.cDone : c.qty > 0 ? x.cDue : c.skipped ? x.cSkip : c.paused ? x.cPause : '';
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
        <li><Icon name="check" size={14} /> تم</li>
        <li><Icon name="x" size={14} /> تخطي</li>
        <li><Icon name="pause" size={12} /> متوقف</li>
      </ul>

      {picked ? (
        <DayPanel key={picked.date} info={picked} data={data} update={update} show={show} />
      ) : (
        <Empty
          icon="calendar"
          title="هذا اليوم خارج التقويم"
          hint="اختر يوماً من الأسابيع المعروضة."
          action={
            <Link to={href('calendar')} go={() => go('calendar')} className={s.btn}>
              العودة إلى اليوم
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
      <p>لن يصلك أي توصيل مجدول قبل تاريخ العودة، والتوصيلات الإضافية تبقى كما هي.</p>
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
      <label className={s.field}>
        يعود التوصيل في
        <input
          className={s.input}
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
      <button type="submit" className={`${s.btn} ${s.btnPrimary}`}>تأكيد الإيقاف</button>
    </form>
  );
}

/* ───────── plan builder ───────── */
function PlanPage({ data, update, show, href, go }: Ctx) {
  const [draft, setDraft] = useState<Plan>(data.plan);
  const [pending, run] = usePending();
  const size = sizeOf(draft.size);
  const times = draft.days.length;
  const weekLiters = times * draft.qty * size.liters;
  const need = dailyUse(draft) * 7;
  const weekCost = times * draft.qty * size.price;
  const cover = Math.min(100, (weekLiters / need) * 100);
  const changed = JSON.stringify(draft) !== JSON.stringify(data.plan);
  const toggle = (day: number) =>
    setDraft((p) => ({ ...p, days: p.days.includes(day) ? p.days.filter((v) => v !== day) : [...p.days, day].sort((a, b) => a - b) }));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!times) return;
    run(() => {
      // freeze today's stock before the consumption rate changes
      update((d) => ({ ...d, plan: draft, stock: { liters: stockNow(d), asOf: todayIso() } }));
      show('حُفظت خطتك وتحدّث التقويم');
      go('calendar');
    });
  };
  return (
    <form className={x.page} onSubmit={submit} noValidate>
      <header className={x.top}>
        <h1>خطة الاشتراك</h1>
        <p>غيّر ما تشاء، ولا يُحفظ شيء قبل الضغط على الزر.</p>
      </header>

      <fieldset className={x.group}>
        <legend>حجم العبوة</legend>
        <div className={x.sizes}>
          {SIZES.map((z) => (
            <label key={z.id} className={x.size}>
              <input type="radio" name="size" checked={draft.size === z.id} onChange={() => setDraft((p) => ({ ...p, size: z.id }))} />
              <span className={x.sizeArt} style={{ transform: `scale(${0.6 + z.liters / 48})` }}>
                <Bottle />
              </span>
              <strong>{z.name}</strong>
              <small>{z.note}</small>
              <span>{money(z.price)}</span>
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
        <div className={s.segmented}>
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
            ? `ينقصك نحو ${need - weekLiters} لتراً في الأسبوع`
            : `تكفي استهلاككم ويزيد ${weekLiters - need} لتراً`}
        </p>
        <dl>
          <div>
            <dt>أسبوعياً</dt>
            <dd>{money(weekCost)}</dd>
          </div>
          <div>
            <dt>كل 4 أسابيع</dt>
            <dd>{money(weekCost * 4)}</dd>
          </div>
          <div>
            <dt>شامل ضريبة 15%</dt>
            <dd>{money(Math.round(((weekCost * 4 * 15) / 115) * 100) / 100)}</dd>
          </div>
        </dl>
      </section>

      <button type="submit" className={`${s.btn} ${s.btnPrimary} ${x.cta}`} disabled={!changed || !times || pending}>
        {pending ? 'جارٍ الحفظ' : changed ? 'حفظ الخطة' : 'الخطة محفوظة'}
      </button>
      {changed && (
        <button type="button" className={s.btn} onClick={() => setDraft(data.plan)}>
          تراجع عن التغييرات
        </button>
      )}
      <Link to={href('home')} go={() => go('home')} className={x.textLink}>
        العودة إلى الرئيسية
      </Link>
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

function Track({ data, update, show, href, go }: Ctx) {
  const next = nextDelivery(data);
  const [tick, setTick] = useState(0);
  const [running, setRunning] = useState(() => next?.date === todayIso());
  const [back, setBack] = useState<number | null>(null);
  const [pending, run] = usePending();
  const arrived = tick >= 100;

  useEffect(() => {
    if (!running || arrived) return;
    const t = setInterval(() => setTick((v) => Math.min(100, v + 2)), 500);
    return () => clearInterval(t);
  }, [running, arrived]);

  if (!next) {
    return (
      <div className={x.page}>
        <header className={x.top}>
          <h1>تتبّع التوصيل</h1>
        </header>
        <Empty
          icon="truck"
          title="لا يوجد توصيل لتتبّعه"
          hint="جدول توصيلاً إضافياً أو استأنف اشتراكك."
          action={
            <Link to={href('calendar')} go={() => go('calendar')} className={`${s.btn} ${s.btnPrimary}`}>
              فتح التقويم
            </Link>
          }
        />
      </div>
    );
  }

  const size = sizeOf(data.plan.size);
  const maxBack = data.empties;
  const returned = Math.min(back ?? Math.min(data.empties, next.qty), maxBack);
  const step = arrived ? 3 : tick >= 25 ? 2 : tick > 0 ? 1 : 0;
  const [tx, ty] = along(Math.max(0, tick - 25) / 75);
  const short = next.cost > data.balance;
  const eta = Math.max(1, Math.ceil((100 - tick) / 4));

  const receive = () =>
    run(() => {
      update((d) => ({
        ...d,
        balance: Math.round((d.balance - next.cost) * 100) / 100,
        empties: Math.max(0, d.empties - returned) + (size.returnable ? next.qty : 0),
        stock: { liters: stockNow(d) + next.qty * size.liters, asOf: todayIso() },
        done: { ...d.done, [next.date]: { qty: next.qty, size: size.id, cost: next.cost, returned } },
        txs: [{ id: uid(), date: todayIso(), label: `توصيل ${bottles(next.qty)}`, amount: -next.cost }, ...d.txs],
      }));
      show('تم الاستلام وامتلأ مخزونك');
      go('home');
    });

  return (
    <div className={x.page}>
      <header className={x.top}>
        <h1>تتبّع التوصيل</h1>
        <p>{next.date === todayIso() ? 'اليوم' : longDate(next.date)}، {SLOTS[data.plan.slot]}</p>
      </header>

      <svg className={x.map} viewBox="0 0 320 180" role="img" aria-label={`خريطة توضيحية: ${STEPS[step]}`}>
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

      {next.date !== todayIso() && tick === 0 && !running && (
        <p className={x.note}>التوصيل ليس اليوم. يمكنك تشغيل محاكاة ليوم التوصيل.</p>
      )}

      <div className={x.eta} role="status">
        <strong>{arrived ? 'المندوب عند الباب' : running || tick > 0 ? `يصل خلال ${eta} دقيقة تقريباً` : 'في انتظار الانطلاق'}</strong>
        {!arrived && (
          <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => setRunning((v) => !v)}>
            {running ? (
              <>
                <Icon name="pause" size={14} /> إيقاف
              </>
            ) : tick > 0 ? (
              'متابعة'
            ) : (
              'تشغيل المحاكاة'
            )}
          </button>
        )}
      </div>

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
        <span className={x.driverFace} aria-hidden="true">
          س
        </span>
        <div>
          <strong>سامي الحربي</strong>
          <small>
            مندوب التوصيل، <bdi className={s.num}>05X XXX 4127</bdi>
          </small>
        </div>
      </div>

      <section className={x.handover} aria-labelledby="qatra-hand">
        <h2 id="qatra-hand">التسليم</h2>
        <p>{bottles(next.qty)} {size.liters} لتر، المبلغ {money(next.cost)}</p>
        <div className={x.sectionHead}>
          <span>فوارغ تسلّمها للمندوب</span>
          <Stepper value={returned} min={0} max={maxBack} label="الفوارغ المسلّمة" onChange={setBack} />
        </div>
        {short && (
          <p className={x.error} role="alert">
            رصيدك {money(data.balance)} لا يكفي.{' '}
            <Link to={href('wallet')} go={() => go('wallet')}>
              اشحن المحفظة
            </Link>
          </p>
        )}
        <button type="button" className={`${s.btn} ${s.btnPrimary} ${x.cta}`} disabled={!arrived || short || pending} onClick={receive}>
          {pending ? 'جارٍ التأكيد' : arrived ? 'تأكيد الاستلام' : 'يُفعّل عند وصول المندوب'}
        </button>
      </section>
    </div>
  );
}

/* ───────── wallet ───────── */
const AMOUNTS = [50, 100, 200];

function Wallet({ data, update, show, href, go }: Ctx) {
  const [amount, setAmount] = useState('100');
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<'all' | 'in' | 'out'>('all');
  const [pending, run] = usePending();
  const list = data.txs.filter((t) => filter === 'all' || (filter === 'in' ? t.amount > 0 : t.amount < 0));
  const next = nextDelivery(data);
  const perDelivery = data.plan.qty * sizeOf(data.plan.size).price;
  const covers = Math.floor(data.balance / perDelivery);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const n = Number(amount);
    if (!Number.isInteger(n) || n < 20 || n > 1000) return setError('أدخل مبلغاً صحيحاً بين 20 و1000 ريال');
    run(() => {
      update((d) => ({
        ...d,
        balance: d.balance + n,
        txs: [{ id: uid(), date: todayIso(), label: 'شحن المحفظة', amount: n }, ...d.txs],
      }));
      show(`أضيف ${money(n)} إلى رصيدك`);
    });
  };

  return (
    <div className={x.page}>
      <header className={x.top}>
        <h1>المحفظة</h1>
        <p>شحن تجريبي، لا يُسحب أي مبلغ حقيقي.</p>
      </header>

      <section className={x.balance}>
        <p>الرصيد المتاح</p>
        <p className={x.big}>{money(data.balance)}</p>
        <p>{covers > 0 ? `يغطي ${arCount(covers, 'توصيلاً واحداً', 'توصيلين', 'توصيلات', 'توصيلاً')} من خطتك` : 'لا يغطي التوصيل القادم'}</p>
        {next && next.cost > data.balance && (
          <p><Icon name="alert" size={16} /> ينقصك {money(next.cost - data.balance)} للتوصيل القادم</p>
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
              aria-pressed={amount === String(n)}
              onClick={() => {
                setAmount(String(n));
                setError('');
              }}
            >
              {money(n)}
            </button>
          ))}
        </div>
        <label className={s.field}>
          مبلغ آخر
          <input
            className={s.input}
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
        <button type="submit" className={`${s.btn} ${s.btnPrimary}`} disabled={pending}>
          {pending ? 'جارٍ الشحن' : 'شحن المحفظة'}
        </button>
      </form>

      <section className={x.history} aria-labelledby="qatra-tx">
        <h2 id="qatra-tx">الحركات</h2>
        <div className={s.segmented}>
          {( [ ['all', 'الكل'], ['in', 'الشحن'], ['out', 'التوصيل'], ] as const ).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}>
              {label}
            </button>
          ))}
        </div>
        {list.length ? (
          <ul className={x.txs}>
            {list.map((t) => (
              <li key={t.id}>
                <span className={x.txIcon}>
                  <Icon name={t.amount > 0 ? 'plus' : 'truck'} size={18} />
                </span>
                <div>
                  <strong>{t.label}</strong>
                  <small>{gDate(t.date)}</small>
                </div>
                <bdi dir="ltr" className={t.amount > 0 ? x.plus : undefined}>
                  {t.amount > 0 ? '+' : '-'}
                  {Math.abs(t.amount)}
                </bdi>
              </li>
            ))}
          </ul>
        ) : (
          <Empty icon="wallet" title="لا حركات هنا بعد" />
        )}
      </section>
      <Link to={href('home')} go={() => go('home')} className={x.textLink}>
        العودة إلى الرئيسية
      </Link>
    </div>
  );
}

/* ───────── app ───────── */
const TITLES: Record<Page, string> = { home: 'الرئيسية', calendar: 'التقويم', plan: 'الخطة', track: 'التتبّع', wallet: 'المحفظة' };

export default function Qatra() {
  const { page, param, go, href } = useRoute<Page>('qatra', PAGES, 'home');
  const [data, update] = usePersisted<Data>('qatra:data', seed);
  const [toast, show] = useToast();
  const [pausing, setPausing] = useState(false);
  useTitle(`${TITLES[page]} — قطرة`);
  const ctx: Ctx = { data, update, show, href, go };

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={page}
      aside={
        <div className={x.brand}>
          <Bottle />
          <p className={x.brandName}>قطرة</p>
          <p>اشتراك ماء يعرف متى ينفد ما في بيتك.</p>
        </div>
      }
      tabs={
        <TabBar<Page>
          current={page}
          href={href}
          go={go}
          items={[
            { id: 'home', label: 'الرئيسية', icon: 'home' },
            { id: 'calendar', label: 'التقويم', icon: 'calendar' },
            { id: 'plan', label: 'الخطة', icon: 'sliders' },
            { id: 'track', label: 'التتبّع', icon: 'truck' },
            { id: 'wallet', label: 'المحفظة', icon: 'wallet' },
          ]}
        />
      }
      overlay={
        <>
          {pausing && (
            <Sheet title="إيقاف مؤقت" onClose={() => setPausing(false)}>
              <PauseForm
                onDone={(until) => {
                  update((d) => ({ ...d, pausedUntil: until }));
                  setPausing(false);
                  show('أوقف الاشتراك مؤقتاً');
                }}
              />
            </Sheet>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      {page === 'home' && <Home {...ctx} />}
      {page === 'calendar' && <Calendar {...ctx} param={param} onPause={() => setPausing(true)} />}
      {page === 'plan' && <PlanPage {...ctx} />}
      {page === 'track' && <Track {...ctx} />}
      {page === 'wallet' && <Wallet {...ctx} />}
    </PhoneStage>
  );
}
