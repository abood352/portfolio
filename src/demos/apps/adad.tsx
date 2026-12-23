import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import '@fontsource/reem-kufi/700.css';
import { useEffect, useState, type FormEvent } from 'react';
import x from './adad.module.css';
import { Empty, PhoneStage, Sheet, TabBar, gDate, sar, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, daysBetween, fmt, todayIso, uid, useCountUp, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Link, Toast, s } from '../ui';

const PAGES = ['home', 'usage', 'bill', 'reading', 'tips'] as const;
type Page = (typeof PAGES)[number];
type Utility = 'power' | 'water';
type Go = (page: Page, param?: string) => void;
type Href = (page: Page, param?: string) => string;
type Say = (text: string, tone?: 'ok' | 'err') => void;

/* ───────── fictional tariffs ───────── */
const VAT = 0.15;
const CYCLE = 30;
const ELAPSED = 18;

interface Spec {
  label: string;
  unit: string;
  tiers: { upTo: number; rate: number }[];
  service: number;
  dialMax: number;
  digits: number;
  decimals: number;
  perDayMax: number;
  base: number;
  /** consumption of past cycles, most recent first */
  past: number[];
  similar: number;
  efficient: number;
}

const SPECS: Record<Utility, Spec> = {
  power: {
    label: 'الكهرباء',
    unit: 'ك.و.س',
    tiers: [{ upTo: 1000, rate: 0.18 }, { upTo: 2000, rate: 0.24 }, { upTo: Infinity, rate: 0.32 }],
    service: 12,
    dialMax: 3000,
    digits: 5,
    decimals: 0,
    perDayMax: 200,
    base: 48230,
    past: [1940, 2180, 2610, 2890, 2740, 2320, 1720, 1280, 1090, 1140, 1390, 1650],
    similar: 2050,
    efficient: 1450,
  },
  water: {
    label: 'المياه',
    unit: 'م³',
    tiers: [{ upTo: 15, rate: 1.2 }, { upTo: 30, rate: 2.5 }, { upTo: Infinity, rate: 4.5 }],
    service: 8,
    dialMax: 45,
    digits: 4,
    decimals: 1,
    perDayMax: 3,
    base: 1912,
    past: [26.5, 28.1, 31.4, 33.2, 32, 29.3, 24.8, 22.1, 21.4, 21.9, 23.6, 25.2],
    similar: 27,
    efficient: 19,
  },
};
const UTILITIES: Utility[] = ['power', 'water'];
const TIER_NAMES = ['الشريحة الأولى', 'الشريحة الثانية', 'الشريحة الثالثة'];
const qty = (u: Utility, n: number) => fmt(n, SPECS[u].decimals);
const money = (n: number) => sar(n, 2);

function costOf(u: Utility, units: number) {
  const spec = SPECS[u];
  let from = 0;
  const tiers = spec.tiers.map((t) => {
    const used = Math.max(0, Math.min(units, t.upTo) - from);
    const row = { from, upTo: t.upTo, rate: t.rate, used, amount: used * t.rate };
    from = t.upTo;
    return row;
  });
  const subtotal = tiers.reduce((a, t) => a + t.amount, 0) + spec.service;
  return { tiers, service: spec.service, vat: subtotal * VAT, total: subtotal * (1 + VAT) };
}

/* ───────── readings ───────── */
interface Reading {
  id: string;
  utility: Utility;
  value: number;
  date: string;
}

const seedReadings = (): Reading[] => [
  { id: 'r-power', utility: 'power', value: 49280, date: addDays(todayIso(), -4) },
  { id: 'r-water', utility: 'water', value: 1926.2, date: addDays(todayIso(), -4) },
];
const cycleStart = () => addDays(todayIso(), -ELAPSED);

/** where the current cycle stands, derived from the latest submitted reading */
function cycleOf(u: Utility, readings: Reading[]) {
  const spec = SPECS[u];
  const last = readings.filter((r) => r.utility === u).at(-1);
  const value = last?.value ?? spec.base;
  const date = last?.date ?? cycleStart();
  const used = Math.round((value - spec.base) * 10) / 10;
  const span = daysBetween(cycleStart(), date);
  const daily = last && span > 0 ? used / span : spec.past[0] / CYCLE;
  const projected = Math.round((used + daily * Math.max(0, CYCLE - span)) * 10) / 10;
  return { value, date, used, daily, projected, cost: costOf(u, projected).total };
}
type Cycle = ReturnType<typeof cycleOf>;
type Cycles = Record<Utility, Cycle>;

/* ───────── bills ───────── */
interface Payment {
  date: string;
  ref: string;
  method: string;
}
type Payments = Record<string, Payment>;
const BILL_IDS = ['b1', 'b2', 'b3', 'b4', 'b5', 'b6'];

function billOf(id: string) {
  const i = BILL_IDS.indexOf(id);
  if (i < 0) return null;
  const issued = addDays(cycleStart(), -CYCLE * i);
  const power = SPECS.power.past[i];
  const water = SPECS.water.past[i];
  return {
    id,
    no: `AD-${7318 - i * 41}`,
    issued,
    due: addDays(issued, 21),
    power,
    water,
    total: costOf('power', power).total + costOf('water', water).total,
  };
}
type Bill = NonNullable<ReturnType<typeof billOf>>;

const seedPayments = (): Payments =>
  Object.fromEntries(
    BILL_IDS.slice(1).map((id, i) => [id, { date: addDays(cycleStart(), -CYCLE * (i + 1) + 6), ref: `TX-${5120 - i * 37}`, method: 'بطاقة تجريبية' }]),
  );
const METHODS = [
  { id: 'card', label: 'بطاقة تجريبية محفوظة', hint: 'تنتهي بالرقم 4321' },
  { id: 'wallet', label: 'رصيد عدّاد التجريبي', hint: 'رصيد افتراضي للعرض' },
];

/* ───────── saving tips ───────── */
interface Tip {
  id: string;
  utility: Utility;
  title: string;
  text: string;
  save: number;
}

const TIPS: Tip[] = [
  { id: 'ac', utility: 'power', title: 'ارفع حرارة المكيف درجتين', text: 'اضبطه على 24 بدلاً من 22 في غرف الجلوس والنوم.', save: 220 },
  { id: 'heater', utility: 'power', title: 'أطفئ سخان الماء ليلاً', text: 'شغّله ساعة قبل الحاجة بدل تركه يعمل طوال اليوم.', save: 110 },
  { id: 'filters', utility: 'power', title: 'نظّف مرشحات المكيف كل أسبوعين', text: 'المرشح المسدود يطيل عمل الضاغط.', save: 70 },
  { id: 'standby', utility: 'power', title: 'افصل الأجهزة في وضع الانتظار', text: 'موزع بمفتاح واحد يكفي لركن التلفاز.', save: 35 },
  { id: 'shower', utility: 'water', title: 'قصّر الاستحمام دقيقتين', text: 'لكل فرد في المنزل، مرة في اليوم.', save: 2.6 },
  { id: 'aerator', utility: 'water', title: 'ركّب مرشّدات على الصنابير', text: 'قطعة صغيرة تخلط الهواء بالماء وتقلل التدفق.', save: 1.8 },
  { id: 'leak', utility: 'water', title: 'افحص خزان المرحاض من التسرب', text: 'ضع قطرة ملوّن طعام في الخزان وانتظر ربع ساعة.', save: 1.4 },
];
const savingOf = (tip: Tip, cycles: Cycles) => {
  const now = cycles[tip.utility].projected;
  return costOf(tip.utility, now).total - costOf(tip.utility, Math.max(0, now - tip.save)).total;
};

/** total savings of the chosen tips; tiers make this differ from the sum of single tips */
function planOf(chosen: string[], cycles: Cycles) {
  return UTILITIES.reduce((sum, u) => {
    const units = TIPS.filter((t) => t.utility === u && chosen.includes(t.id)).reduce((a, t) => a + t.save, 0);
    return sum + cycles[u].cost - costOf(u, Math.max(0, cycles[u].projected - units)).total;
  }, 0);
}

/* ───────── small pieces ───────── */
function Drop({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3c3.6 4.4 6 7.6 6 11a6 6 0 0 1-12 0c0-3.4 2.4-6.6 6-11Z" />
    </svg>
  );
}
const UtilityIcon = ({ u, size }: { u: Utility; size?: number }) => (u === 'power' ? <Icon name="zap" size={size ?? 18} /> : <Drop size={size} />);

function Switch({ value, onChange }: { value: Utility; onChange: (u: Utility) => void }) {
  return (
    <div className={x.switch} role="group" aria-label="نوع الخدمة">
      {UTILITIES.map((u) => (
        <button key={u} type="button" data-u={u} aria-pressed={value === u} onClick={() => onChange(u)}>
          <UtilityIcon u={u} />
          {SPECS[u].label}
        </button>
      ))}
    </div>
  );
}

/** mechanical counter: each drum rolls to its digit */
function Drums({ value, u, label }: { value: number; u: Utility; label: string }) {
  const { digits, decimals } = SPECS[u];
  const whole = Math.round(value * 10 ** decimals);
  const chars = String(Math.max(0, whole)).padStart(digits + decimals, '0').slice(-(digits + decimals)).split('');
  return (
    <span className={x.drums} role="img" aria-label={`${label}: ${fmt(value, decimals)} ${SPECS[u].unit}`}>
      {chars.map((c, i) => (
        <span key={chars.length - i} className={`${x.drum} ${decimals > 0 && i >= digits ? x.drumFraction : ''}`} aria-hidden="true">
          <span className={x.reel} style={{ transform: `translateY(-${Number(c) * 10}%)` }}>
            {'0123456789'.split('').map((d) => (
              <i key={d}>{d}</i>
            ))}
          </span>
        </span>
      ))}
    </span>
  );
}

const angleOf = (units: number, max: number) => -135 + Math.min(1, Math.max(0, units / max)) * 270;

function polar(angle: number, r: number) {
  const rad = (angle * Math.PI) / 180;
  return [150 + r * Math.sin(rad), 150 - r * Math.cos(rad)] as const;
}

function arc(a: number, b: number, r: number) {
  const [x1, y1] = polar(a, r);
  const [x2, y2] = polar(b, r);
  return `M${x1} ${y1}A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${x2} ${y2}`;
}

/** the signature: a meter face whose arc is split into tariff tiers */
function MeterDial({ u, cycle }: { u: Utility; cycle: Cycle }) {
  const spec = SPECS[u];
  const needle = useCountUp(cycle.used, 1100);
  const bounds = [0, ...spec.tiers.map((t) => Math.min(t.upTo, spec.dialMax))];
  const [gx1, gy1] = polar(angleOf(cycle.projected, spec.dialMax), 100);
  const [gx2, gy2] = polar(angleOf(cycle.projected, spec.dialMax), 132);
  return (
    <div className={x.meter} data-u={u}>
      <svg
        viewBox="0 0 300 300"
        className={x.dial}
        role="img"
        aria-label={`استهلاك الدورة ${qty(u, cycle.used)} ${spec.unit}، والمتوقع ${qty(u, cycle.projected)} ${spec.unit} من تدريج حده ${fmt(spec.dialMax)}`}
      >
        <circle cx="150" cy="150" r="147" className={x.bezel} />
        <circle cx="150" cy="150" r="136" className={x.face} />
        {spec.tiers.map((t, i) => (
          <path key={t.rate} d={arc(angleOf(bounds[i], spec.dialMax) + 0.8, angleOf(bounds[i + 1], spec.dialMax) - 0.8, 118)} className={x[`zone${i}`]} />
        ))}
        {Array.from({ length: 31 }, (_, i) => {
          const a = -135 + i * 9;
          const [x1, y1] = polar(a, 108);
          const [x2, y2] = polar(a, i % 5 === 0 ? 96 : 102);
          return <line key={a} x1={x1} y1={y1} x2={x2} y2={y2} className={i % 5 === 0 ? x.tickMajor : x.tick} />;
        })}
        {bounds.map((b) => {
          const [tx, ty] = polar(angleOf(b, spec.dialMax), 82);
          return (
            <text key={b} x={tx} y={ty + 4} className={x.scale}>{fmt(b)}</text>
          );
        })}
        <line x1={gx1} y1={gy1} x2={gx2} y2={gy2} className={x.ghost} />
        <g transform={`rotate(${angleOf(needle, spec.dialMax)} 150 150)`}><path d="M147 164 L150 40 L153 164 Z" className={x.needle} /></g>
        <circle cx="150" cy="150" r="9" className={x.hub} />
      </svg>
      <div className={x.window}>
        <Drums value={cycle.value} u={u} label="قراءة العداد" />
        <small>{spec.unit}</small>
      </div>
    </div>
  );
}

function NotFound({ href, go }: { href: Href; go: Go }) {
  return (
    <div className={x.page}>
      <h1 className={x.title}>الفاتورة غير موجودة</h1>
      <Empty
        icon="receipt"
        title="لا توجد فاتورة بهذا الرقم"
        action={
          <Link to={href('bill')} go={() => go('bill')} className={s.btnPrimary}>العودة إلى الفواتير</Link>
        }
      />
    </div>
  );
}

/* ───────── home ───────── */
function Home({ u, setU, cycles, budget, payments, chosen, onBudget, href, go }: {
  u: Utility;
  setU: (u: Utility) => void;
  cycles: Cycles;
  budget: Budget;
  payments: Payments;
  chosen: string[];
  onBudget: () => void;
  href: Href;
  go: Go;
}) {
  const cycle = cycles[u];
  const estimate = cycles.power.cost + cycles.water.cost;
  const over = estimate - budget.limit;
  const daysLeft = CYCLE - ELAPSED;
  const due = billOf('b1') as Bill;
  const plan = planOf(chosen, cycles);
  return (
    <div className={x.page}>
      <header className={x.top}>
        <div>
          <h1 className={x.brand}>عدّاد</h1>
          <p>منزل سلمان الحربي، حي الياسمين</p>
        </div>
        <button type="button" className={x.iconBtn} onClick={onBudget} aria-label="ضبط الميزانية الشهرية"><Icon name="sliders" size={20} /></button>
      </header>
      <Switch value={u} onChange={setU} />
      <MeterDial key={u} u={u} cycle={cycle} />
      <dl className={x.pair}>
        <div>
          <dt>استهلكت منذ {gDate(cycleStart())}</dt>
          <dd>
            <span className={s.num}>{qty(u, cycle.used)}</span> {SPECS[u].unit}
          </dd>
        </div>
        <div>
          <dt>المتوقع بنهاية الدورة (الخط المتقطع)</dt>
          <dd>
            <span className={s.num}>{qty(u, cycle.projected)}</span> {SPECS[u].unit}
          </dd>
        </div>
      </dl>
      <section className={`${x.budget} ${budget.alert && over > 0 ? x.budgetOver : ''}`} aria-labelledby="adad-budget">
        <div className={s.spread}>
          <h2 id="adad-budget">فاتورة الدورة المتوقعة</h2>
          <strong>{money(estimate)}</strong>
        </div>
        <div className={x.track} role="img" aria-label={`${fmt((estimate / budget.limit) * 100)} بالمئة من الميزانية`}>
          <i style={{ transform: `scaleX(${Math.min(1, estimate / budget.limit)})` }} />
        </div>
        {budget.alert && over > 0 ? (
          <p className={x.warnLine}>
            <Icon name="alert" size={18} />
            <span>تجاوزت ميزانيتك ({sar(budget.limit)}) بمبلغ {money(over)}. تحتاج إلى خفض نحو {money(over / daysLeft)} يومياً.</span>
          </p>
        ) : (
          <p className={x.okLine}>
            <Icon name={over > 0 ? 'bell' : 'check'} size={18} />
            <span>
              {over > 0 ? `التنبيه متوقف، والمتوقع أعلى من ميزانيتك ${sar(budget.limit)}.` : `ضمن ميزانيتك ${sar(budget.limit)}، ويبقى ${money(-over)}.`}
            </span>
          </p>
        )}
        <div className={s.row}>
          <button type="button" className={`${s.btn} ${x.tall}`} onClick={onBudget}>تعديل الميزانية</button>
          <Link to={href('tips')} go={() => go('tips')} className={`${s.btn} ${x.tall}`}>{chosen.length ? `خطتك توفر ${money(plan)}` : 'كيف أوفر؟'}</Link>
        </div>
      </section>
      <Link to={href('bill', due.id)} go={() => go('bill', due.id)} className={x.row}>
        <span className={x.rowIcon}><Icon name={payments[due.id] ? 'check' : 'receipt'} size={20} /></span>
        <span className={s.grow}>
          <b>{payments[due.id] ? 'فاتورتك الأخيرة مسددة' : 'فاتورة مستحقة'}</b>
          <small>{payments[due.id] ? `دُفعت في ${gDate(payments[due.id].date)}` : `آخر موعد ${gDate(due.due)}`}</small>
        </span>
        <strong>{money(due.total)}</strong>
        <Icon name="chevL" />
      </Link>
      <Link to={href('reading')} go={() => go('reading')} className={x.row}>
        <span className={x.rowIcon}><Icon name="edit" size={20} /></span>
        <span className={s.grow}>
          <b>أرسل قراءة العداد</b>
          <small>آخر قراءة {gDate(cycle.date)}</small>
        </span>
        <Icon name="chevL" />
      </Link>
    </div>
  );
}

/* ───────── usage ───────── */
function Usage({ u, setU, cycles }: { u: Utility; setU: (u: Utility) => void; cycles: Cycles }) {
  const spec = SPECS[u];
  const points = [
    ...spec.past.map((units, i) => ({ units, date: addDays(cycleStart(), -CYCLE * i), now: false })).reverse(),
    { units: cycles[u].projected, date: addDays(cycleStart(), CYCLE), now: true },
  ];
  const [pick, setPick] = useState(points.length - 1);
  const max = Math.max(...points.map((p) => p.units), spec.similar) * 1.08;
  const sel = points[pick];
  const prev = pick > 0 ? points[pick - 1] : null;
  const change = prev ? ((sel.units - prev.units) / prev.units) * 100 : 0;
  const mine = cycles[u].projected;
  const scaleMax = Math.max(mine, spec.similar) * 1.2;
  const marks = [
    { key: 'me', label: 'منزلك (متوقع)', value: mine },
    { key: 'similar', label: 'متوسط المنازل المشابهة', value: spec.similar },
    { key: 'efficient', label: 'المنازل الأقل استهلاكاً', value: spec.efficient },
  ];
  const diff = ((mine - spec.similar) / spec.similar) * 100;
  return (
    <div className={x.page}>
      <h1 className={x.title}>استهلاكك خلال سنة</h1>
      <Switch value={u} onChange={setU} />
      <section className={x.card}>
        <div className={x.readout} aria-live="polite">
          <strong>
            <span className={s.num}>{qty(u, sel.units)}</span> {spec.unit}
          </strong>
          <span>{sel.now ? 'الدورة الحالية (تقدير)' : `دورة ${gDate(sel.date, { month: 'long', year: 'numeric' })}`}، {money(costOf(u, sel.units).total)}</span>
          {prev && (
            <small>
              {change >= 0 ? 'أعلى' : 'أقل'} من الدورة السابقة بنسبة <span className={s.num}>{fmt(Math.abs(change))}%</span>
            </small>
          )}
        </div>
        <div className={x.chart} data-u={u}>
          <span className={x.avgLine} style={{ bottom: `calc(22px + ${spec.similar / max} * 150px)` }} aria-hidden="true" />
          {points.map((p, i) => (
            <button
              key={p.date}
              type="button"
              aria-pressed={pick === i}
              aria-label={`${gDate(p.date, { month: 'long', year: 'numeric' })}: ${qty(u, p.units)} ${spec.unit}${p.now ? '، تقدير' : ''}`}
              onClick={() => setPick(i)}
            >
              <i className={p.now ? x.estimate : ''} style={{ height: `${(p.units / max) * 150}px` }} />
              <small>{p.date.slice(5, 7)}</small>
            </button>
          ))}
        </div>
        <div className={s.spread}>
          <button type="button" className={x.iconBtn} disabled={pick === 0} onClick={() => setPick(pick - 1)} aria-label="الدورة السابقة"><Icon name="chevR" /></button>
          <span className={x.legend}>الخط المتقطع: متوسط المنازل المشابهة</span>
          <button type="button" className={x.iconBtn} disabled={pick === points.length - 1} onClick={() => setPick(pick + 1)} aria-label="الدورة التالية">
            <Icon name="chevL" />
          </button>
        </div>
      </section>
      <section className={x.card}>
        <h2>مقارنة بمنازل مشابهة</h2>
        <p className={x.muted}>شقق من أربع غرف يسكنها خمسة أفراد في الحي نفسه، بأرقام افتراضية.</p>
        <ul className={x.compare}>
          {marks.map((m) => (
            <li key={m.key} data-who={m.key}>
              <div className={s.spread}>
                <span>{m.label}</span>
                <b>
                  <span className={s.num}>{qty(u, m.value)}</span> {spec.unit}
                </b>
              </div>
              <div className={x.track}><i style={{ transform: `scaleX(${m.value / scaleMax})` }} /></div>
            </li>
          ))}
        </ul>
        <p className={diff > 0 ? x.warnLine : x.okLine}>
          <Icon name={diff > 0 ? 'alert' : 'check'} size={18} />
          <span>
            منزلك {diff > 0 ? 'أعلى' : 'أقل'} من المتوسط بنسبة <span className={s.num}>{fmt(Math.abs(diff))}%</span>.
          </span>
        </p>
      </section>
    </div>
  );
}

/* ───────── bills ───────── */
function Bills({ cycles, payments, href, go }: { cycles: Cycles; payments: Payments; href: Href; go: Go }) {
  const [filter, setFilter] = useState<'all' | 'due'>('all');
  const bills = BILL_IDS.map((id) => billOf(id) as Bill).filter((b) => filter === 'all' || !payments[b.id]);
  return (
    <div className={x.page}>
      <h1 className={x.title}>الفواتير</h1>
      <section className={x.upcoming}>
        <span>الدورة الحالية تصدر في {gDate(addDays(cycleStart(), CYCLE))}</span>
        <strong>{money(cycles.power.cost + cycles.water.cost)}</strong>
        <small>تقدير يتغير مع كل قراءة ترسلها</small>
      </section>
      <div className={x.switch} role="group" aria-label="تصفية الفواتير">
        <button type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>الكل</button>
        <button type="button" aria-pressed={filter === 'due'} onClick={() => setFilter('due')}>غير المسددة</button>
      </div>
      {bills.length === 0 ? (
        <Empty
          icon="check"
          title="لا توجد فواتير مستحقة"
          hint="كل فواتيرك مسددة."
          action={
            <button type="button" className={`${s.btn} ${x.tall}`} onClick={() => setFilter('all')}>عرض كل الفواتير</button>
          }
        />
      ) : (
        <ul className={x.list}>
          {bills.map((b) => (
            <li key={b.id}>
              <Link to={href('bill', b.id)} go={() => go('bill', b.id)} className={x.row}>
                <span className={s.grow}>
                  <b>دورة {gDate(b.issued, { month: 'long', year: 'numeric' })}</b>
                  <small className={payments[b.id] ? x.paidText : x.dueText}>
                    <Icon name={payments[b.id] ? 'check' : 'clock'} size={13} />
                    {payments[b.id] ? 'مسددة' : `مستحقة حتى ${gDate(b.due)}`}
                  </small>
                </span>
                <strong>{money(b.total)}</strong>
                <Icon name="chevL" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Breakdown({ u, units }: { u: Utility; units: number }) {
  const spec = SPECS[u];
  const cost = costOf(u, units);
  return (
    <section className={x.card}>
      <div className={s.spread}>
        <h2 className={x.iconHead} data-u={u}>
          <UtilityIcon u={u} />
          {spec.label}
        </h2>
        <span>
          <span className={s.num}>{qty(u, units)}</span> {spec.unit}
        </span>
      </div>
      <ul className={x.tiers}>
        {cost.tiers.map((t, i) => (
          <li key={t.rate} className={t.used ? '' : x.tierIdle}>
            <span className={x.tierName}>
              <i className={x[`swatch${i}`]} aria-hidden="true" />
              {TIER_NAMES[i]}
              <small>{t.upTo === Infinity ? `فوق ${fmt(t.from)}` : `حتى ${fmt(t.upTo)}`} {spec.unit}</small>
            </span>
            <span className={x.tierMath}>
              <small>
                <span className={s.num}>{`${qty(u, t.used)} × ${t.rate.toFixed(2)}`}</span>
              </small>
              <b>{money(t.amount)}</b>
            </span>
          </li>
        ))}
      </ul>
      <dl className={x.sums}>
        <div>
          <dt>رسوم خدمة العداد</dt>
          <dd>{money(cost.service)}</dd>
        </div>
        <div>
          <dt>ضريبة القيمة المضافة 15%</dt>
          <dd>{money(cost.vat)}</dd>
        </div>
        <div className={x.sumTotal}>
          <dt>إجمالي {spec.label}</dt>
          <dd>{money(cost.total)}</dd>
        </div>
      </dl>
    </section>
  );
}

function BillDetail({ bill, payment, onPay, href, go }: { bill: Bill; payment?: Payment; onPay: () => void; href: Href; go: Go }) {
  return (
    <div className={x.page}>
      <Link to={href('bill')} go={() => go('bill')} className={x.back}>
        <Icon name="arrowR" />
        كل الفواتير
      </Link>
      <h1 className={x.title}>فاتورة {gDate(bill.issued, { month: 'long', year: 'numeric' })}</h1>
      <section className={x.total}>
        <span>
          رقم <span className={s.num}>{bill.no}</span>
        </span>
        <strong>{money(bill.total)}</strong>
        {payment ? (
          <span className={x.stamp}>
            <Icon name="check" size={16} />
            مسددة
          </span>
        ) : (
          <span>تستحق في {gDate(bill.due)}</span>
        )}
      </section>
      {payment ? (
        <section className={x.card}>
          <h2>إيصال الدفع التجريبي</h2>
          <dl className={x.sums}>
            <div>
              <dt>رقم العملية</dt>
              <dd className={s.num}>{payment.ref}</dd>
            </div>
            <div>
              <dt>تاريخ الدفع</dt>
              <dd>{gDate(payment.date)}</dd>
            </div>
            <div>
              <dt>الوسيلة</dt>
              <dd>{payment.method}</dd>
            </div>
          </dl>
        </section>
      ) : (
        <button type="button" className={`${s.btnPrimary} ${x.wide}`} onClick={onPay}>
          <Icon name="wallet" />
          ادفع الفاتورة
        </button>
      )}
      <Breakdown u="power" units={bill.power} />
      <Breakdown u="water" units={bill.water} />
    </div>
  );
}

function PaySheet({ bill, onClose, onPaid }: { bill: Bill; onClose: () => void; onPaid: (p: Payment) => void }) {
  const [method, setMethod] = useState('');
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const chosen = METHODS.find((m) => m.id === method);
    if (!chosen) return setError('اختر وسيلة دفع للمتابعة.');
    run(() => onPaid({ date: todayIso(), ref: `TX-${uid().toUpperCase()}`, method: chosen.label }), 1100);
  };
  return (
    <Sheet title="تأكيد الدفع" onClose={onClose}>
      <form onSubmit={submit} className={x.sheetForm} noValidate>
        <p className={x.payAmount}>{money(bill.total)}</p>
        <fieldset aria-describedby={error ? 'adad-pay-error' : undefined}>
          <legend>وسيلة الدفع</legend>
          {METHODS.map((m) => (
            <label key={m.id} className={x.choice}>
              <input
                type="radio"
                name="adad-method"
                checked={method === m.id}
                onChange={() => {
                  setMethod(m.id);
                  setError('');
                }}
              />
              <span>
                <b>{m.label}</b>
                <small>{m.hint}</small>
              </span>
            </label>
          ))}
        </fieldset>
        {error && (
          <p id="adad-pay-error" className={x.error} role="alert">{error}</p>
        )}
        <button type="submit" className={`${s.btnPrimary} ${x.wide}`} disabled={pending}>{pending ? 'جارٍ الدفع…' : `ادفع ${money(bill.total)}`}</button>
        <p className={x.muted}>دفع تجريبي للعرض فقط، لا يُخصم أي مبلغ.</p>
      </form>
    </Sheet>
  );
}

/* ───────── budget ───────── */
interface Budget {
  limit: number;
  alert: boolean;
}

function BudgetSheet({ budget, estimate, onClose, onSave }: { budget: Budget; estimate: number; onClose: () => void; onSave: (b: Budget) => void }) {
  const [limit, setLimit] = useState(String(budget.limit));
  const [alert, setAlert] = useState(budget.alert);
  const n = Number(limit);
  const valid = Number.isFinite(n) && n >= 100 && n <= 5000;
  return (
    <Sheet title="ميزانية الدورة" onClose={onClose}>
      <form
        className={x.sheetForm}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) onSave({ limit: n, alert });
        }}
      >
        <label className={s.field}>
          <span>الحد الشهري للكهرباء والمياه (ر.س)</span>
          <input className={`${s.input} ${x.tall}`} inputMode="numeric" dir="ltr" value={limit} onChange={(e) => setLimit(e.target.value)} aria-invalid={!valid} />
        </label>
        {!valid && (
          <p className={x.error} role="alert">أدخل مبلغاً بين 100 و5,000 ريال بأرقام لاتينية.</p>
        )}
        <input type="range" min={100} max={2000} step={10} value={valid ? n : budget.limit} onChange={(e) => setLimit(e.target.value)} aria-label="الحد الشهري" className={x.range} />
        <p className={x.muted}>المتوقع لهذه الدورة {money(estimate)}.</p>
        <label className={x.choice}>
          <input type="checkbox" checked={alert} onChange={(e) => setAlert(e.target.checked)} />
          <span>
            <b>نبهني عند توقع التجاوز</b>
            <small>يظهر التنبيه في الصفحة الرئيسية</small>
          </span>
        </label>
        <button type="submit" className={`${s.btnPrimary} ${x.wide}`} disabled={!valid}>حفظ الميزانية</button>
      </form>
    </Sheet>
  );
}

/* ───────── meter reading ───────── */
function ReadingForm({ u, cycle, onSend }: { u: Utility; cycle: Cycle; onSend: (value: number) => void }) {
  const spec = SPECS[u];
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [sure, setSure] = useState(false);
  const [pending, run] = usePending();
  const value = Number(text);
  const pattern = spec.decimals ? /^\d{1,4}(\.\d)?$/ : /^\d{1,5}$/;
  const typed = pattern.test(text);
  const gap = Math.max(1, daysBetween(cycle.date, todayIso()));
  const high = typed && value > cycle.value + gap * spec.perDayMax;
  const low = typed && value < cycle.value;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!text) return setError('اكتب الأرقام الظاهرة على العداد.');
    if (!typed) return setError(spec.decimals ? 'استخدم أرقاماً لاتينية، حتى 4 خانات وخانة عشرية واحدة.' : 'استخدم أرقاماً لاتينية، حتى 5 خانات.');
    if (low) return setError(`القراءة أقل من السابقة (${qty(u, cycle.value)}). راجع الأرقام.`);
    if (high && !sure) return setError('الرقم أعلى من المعتاد. تحقق من العداد ثم أكد أدناه.');
    run(() => {
      onSend(value);
      setText('');
      setSure(false);
    }, 900);
  };
  return (
    <form onSubmit={submit} className={x.card} noValidate>
      <div className={x.preview} data-u={u}>
        <Drums value={typed ? value : cycle.value} u={u} label="معاينة العداد" />
        <small>
          السابقة <span className={s.num}>{qty(u, cycle.value)}</span> بتاريخ {gDate(cycle.date)}
        </small>
      </div>
      <label className={s.field}>
        <span>القراءة الحالية ({spec.unit})</span>
        <input
          className={`${s.input} ${x.bigInput}`}
          inputMode="decimal"
          dir="ltr"
          autoComplete="off"
          value={text}
          onChange={(e) => {
            setText(e.target.value.trim());
            setError('');
            setSure(false);
          }}
          aria-invalid={!!error}
          aria-describedby={error ? 'adad-reading-error' : undefined}
        />
      </label>
      {typed && !low && (
        <p className={x.muted}>
          الفرق عن السابقة <span className={s.num}>{qty(u, value - cycle.value)}</span> {spec.unit}
        </p>
      )}
      {error && (
        <p id="adad-reading-error" className={x.error} role="alert">{error}</p>
      )}
      {high && (
        <label className={x.choice}>
          <input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} />
          <span>
            <b>قرأت العداد مرتين والرقم صحيح</b>
          </span>
        </label>
      )}
      <button type="submit" className={`${s.btnPrimary} ${x.wide}`} disabled={pending}>{pending ? 'جارٍ الإرسال…' : 'أرسل القراءة'}</button>
    </form>
  );
}

function ReadingPage({ u, setU, cycles, readings, setReadings, say }: {
  u: Utility;
  setU: (u: Utility) => void;
  cycles: Cycles;
  readings: Reading[];
  setReadings: (next: Reading[] | ((prev: Reading[]) => Reading[])) => void;
  say: Say;
}) {
  const [removed, setRemoved] = useState<Reading | null>(null);
  const mine = readings.filter((r) => r.utility === u).reverse();
  return (
    <div className={x.page}>
      <h1 className={x.title}>إرسال قراءة العداد</h1>
      <Switch
        value={u}
        onChange={(next) => {
          setU(next);
          setRemoved(null);
        }}
      />
      <ReadingForm
        key={u}
        u={u}
        cycle={cycles[u]}
        onSend={(value) => {
          setReadings((list) => [...list, { id: uid(), utility: u, value, date: todayIso() }]);
          setRemoved(null);
          say('أُرسلت القراءة وتحدّث التقدير');
        }}
      />
      <section className={x.card}>
        <h2>قراءاتك المرسلة</h2>
        {removed && (
          <div className={x.undo} role="status">
            <span>حُذفت القراءة</span>
            <button
              type="button"
              className={`${s.btn} ${x.tall}`}
              onClick={() => {
                setReadings((list) => [...list, removed]);
                setRemoved(null);
              }}
            >
              تراجع
            </button>
          </div>
        )}
        {mine.length === 0 ? (
          <Empty icon="edit" title="لم ترسل قراءة في هذه الدورة" hint="التقدير الآن مبني على استهلاك الدورة السابقة." />
        ) : (
          <ul className={x.history}>
            {mine.map((r, i) => (
              <li key={r.id}>
                <span className={s.grow}>
                  <b className={s.num}>{qty(u, r.value)}</b>
                  <small>{gDate(r.date)}</small>
                </span>
                {i === 0 && (
                  <button
                    type="button"
                    className={x.iconBtn}
                    aria-label="حذف آخر قراءة"
                    onClick={() => {
                      setReadings((list) => list.filter((item) => item.id !== r.id));
                      setRemoved(r);
                    }}
                  >
                    <Icon name="trash" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/* ───────── tips ───────── */
function Tips({ cycles, chosen, toggle }: { cycles: Cycles; chosen: string[]; toggle: (id: string) => void }) {
  const [filter, setFilter] = useState<'all' | Utility>('all');
  const estimate = cycles.power.cost + cycles.water.cost;
  const plan = planOf(chosen, cycles);
  return (
    <div className={x.page}>
      <h1 className={x.title}>خطة التوفير</h1>
      <section className={x.upcoming} aria-live="polite">
        <span>{chosen.length ? 'فاتورتك المتوقعة مع الخطة' : 'اختر عادة لترى أثرها على فاتورتك'}</span>
        <strong>{money(estimate - plan)}</strong>
        <small>{chosen.length ? `توفير تقديري ${money(plan)} من ${money(estimate)}` : 'التقديرات للعرض وتختلف بين المنازل'}</small>
      </section>
      <div className={x.switch} role="group" aria-label="تصفية النصائح">
        {(['all', ...UTILITIES] as const).map((f) => (
          <button key={f} type="button" data-u={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>{f === 'all' ? 'الكل' : SPECS[f].label}</button>
        ))}
      </div>
      <ul className={x.list}>
        {TIPS.filter((t) => filter === 'all' || t.utility === filter).map((t) => {
          const on = chosen.includes(t.id);
          return (
            <li key={t.id} className={`${x.tip} ${on ? x.tipOn : ''}`}>
              <span className={x.tipIcon} data-u={t.utility}>
                <UtilityIcon u={t.utility} />
                <span className={x.srOnly}>{SPECS[t.utility].label}</span>
              </span>
              <div>
                <h2>{t.title}</h2>
                <p>{t.text}</p>
                <small>يوفر نحو {money(savingOf(t, cycles))} في الدورة</small>
              </div>
              <button type="button" className={`${on ? s.btnPrimary : s.btn} ${x.tall}`} aria-pressed={on} onClick={() => toggle(t.id)}>
                <Icon name={on ? 'check' : 'plus'} />
                {on ? 'ضمن خطتي' : 'أضف لخطتي'}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ───────── app ───────── */
const TABS: { id: Page; label: string; icon: 'home' | 'chart' | 'receipt' | 'edit' | 'bulb' }[] = [
  { id: 'home', label: 'العداد', icon: 'home' },
  { id: 'usage', label: 'الاستهلاك', icon: 'chart' },
  { id: 'bill', label: 'الفواتير', icon: 'receipt' },
  { id: 'reading', label: 'قراءة', icon: 'edit' },
  { id: 'tips', label: 'التوفير', icon: 'bulb' },
];
const TITLES: Record<Page, string> = { home: 'العداد', usage: 'الاستهلاك', bill: 'الفواتير', reading: 'قراءة العداد', tips: 'خطة التوفير' };

export default function Adad() {
  const { page, param, go, href } = useRoute<Page>('adad', PAGES, 'home');
  useTitle(`${TITLES[page]} — عدّاد`);
  const [readings, setReadings] = usePersisted<Reading[]>('adad:readings', seedReadings);
  const [payments, setPayments] = usePersisted<Payments>('adad:payments', seedPayments);
  const [budget, setBudget] = usePersisted<Budget>('adad:budget', { limit: 620, alert: true });
  const [chosen, setChosen] = usePersisted<string[]>('adad:tips', []);
  const [u, setU] = useState<Utility>('power');
  const [sheet, setSheet] = useState<'budget' | 'pay' | null>(null);
  const [toast, say] = useToast();
  useEffect(() => setSheet(null), [page, param]);
  const cycles: Cycles = { power: cycleOf('power', readings), water: cycleOf('water', readings) };
  const bill = page === 'bill' && param ? billOf(param) : null;
  const unpaid = BILL_IDS.filter((id) => !payments[id]).length;
  let view;
  switch (page) {
    case 'home':
      view = <Home u={u} setU={setU} cycles={cycles} budget={budget} payments={payments} chosen={chosen} onBudget={() => setSheet('budget')} href={href} go={go} />;
      break;
    case 'usage':
      view = <Usage key={u} u={u} setU={setU} cycles={cycles} />;
      break;
    case 'bill':
      if (!param) view = <Bills cycles={cycles} payments={payments} href={href} go={go} />;
      else if (bill) view = <BillDetail bill={bill} payment={payments[bill.id]} onPay={() => setSheet('pay')} href={href} go={go} />;
      else view = <NotFound href={href} go={go} />;
      break;
    case 'reading':
      view = <ReadingPage u={u} setU={setU} cycles={cycles} readings={readings} setReadings={setReadings} say={say} />;
      break;
    case 'tips':
      view = <Tips cycles={cycles} chosen={chosen} toggle={(id) => setChosen((list) => (list.includes(id) ? list.filter((t) => t !== id) : [...list, id]))} />;
      break;
  }
  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      aside={
        <div className={x.aside}>
          <p>عدّاد</p>
          <span>تابع كهرباء منزلك ومياهه قبل أن تصل الفاتورة. مزود خدمة وأرقام افتراضية للعرض.</span>
        </div>
      }
      tabs={<TabBar items={TABS.map((t) => (t.id === 'bill' ? { ...t, count: unpaid } : t))} current={page} href={(p) => href(p)} go={(p) => go(p)} />}
      overlay={
        <>
          {sheet === 'budget' && (
            <BudgetSheet
              budget={budget}
              estimate={cycles.power.cost + cycles.water.cost}
              onClose={() => setSheet(null)}
              onSave={(next) => {
                setBudget(next);
                setSheet(null);
                say('حُفظت الميزانية');
              }}
            />
          )}
          {sheet === 'pay' && bill && !payments[bill.id] && (
            <PaySheet
              bill={bill}
              onClose={() => setSheet(null)}
              onPaid={(p) => {
                setPayments((all) => ({ ...all, [bill.id]: p }));
                setSheet(null);
                say('تم الدفع التجريبي');
              }}
            />
          )}
          <Toast toast={toast} />
        </>
      }
    >
      {view}
    </PhoneStage>
  );
}
