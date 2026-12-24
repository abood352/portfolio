import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/500.css';
import '@fontsource/tajawal/700.css';
import '@fontsource/noto-naskh-arabic/700.css';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import x from './hissa.module.css';
import { PhoneStage, Sheet, arCount, gDate, sar, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, daysBetween, fmt, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Link, Toast } from '../ui';

const PAGES = ['market', 'property', 'portfolio', 'calendar'] as const;
type Page = (typeof PAGES)[number];

const START_CASH = 18350;
const FEE_PCT = 2;
const VAT = 0.15;
const TOPUP_MAX = 100_000;

/* ───────── data (all invented) ───────── */
type Kind = 'home' | 'office' | 'retail' | 'logistics';

interface Property {
  id: string;
  name: string;
  city: string;
  district: string;
  kind: Kind;
  floors: number;
  goal: number;
  raised: number;
  price: number;
  minShares: number;
  yieldPct: number;
  growthPct: number;
  years: number;
  closesIn: number;
  every: 1 | 3 | 6 | 12;
  /** month the payout cycle is counted from (own holdings) */
  anchor?: number;
  payDay: number;
  investors: number;
  about: string;
  occupancy: number | null;
  risks: string[];
}

const KINDS: { id: Kind; label: string }[] = [
  { id: 'home', label: 'سكني' },
  { id: 'office', label: 'مكتبي' },
  { id: 'retail', label: 'تجاري' },
  { id: 'logistics', label: 'لوجستي' },
];
const kindLabel = (k: Kind) => KINDS.find((i) => i.id === k)?.label ?? '';

const PROPERTIES: Property[] = [
  {
    id: 'rimal', name: 'عمارة الياسمين 14', city: 'الرياض', district: 'حي الياسمين', kind: 'home', floors: 8,
    goal: 4_185_000, raised: 2_947_500, price: 500, minShares: 2, yieldPct: 7.4, growthPct: 3.5, years: 5,
    closesIn: 12, every: 3, payDay: 5, investors: 612, occupancy: 94,
    about: 'مبنى شقق من ثمانية أدوار بعقود تأجير سنوية، قريب من مدارس ومحاور رئيسية.',
    risks: ['قد يتأخر تجديد بعض العقود فينخفض التوزيع.', 'أعمال صيانة المصاعد مقررة في السنة الثانية.'],
  },
  {
    id: 'noor', name: 'مبنى الشاطئ للمكاتب', city: 'جدة', district: 'حي الشاطئ', kind: 'office', floors: 10,
    goal: 6_420_000, raised: 2_317_000, price: 1000, minShares: 1, yieldPct: 8.6, growthPct: 2.5, years: 6,
    closesIn: 27, every: 6, payDay: 15, investors: 298, occupancy: 81,
    about: 'مكاتب بمساحات من 60 إلى 240 متراً في عشرة أدوار، مع مواقف في القبو.',
    risks: ['الطلب على المكاتب يتأثر بدورة السوق.', 'بعض الأدوار تنتظر مستأجرين جدداً.'],
  },
  {
    id: 'waha', name: 'محلات شارع الخزان', city: 'الدمام', district: 'الفيصلية', kind: 'retail', floors: 4,
    goal: 2_765_000, raised: 2_539_500, price: 500, minShares: 2, yieldPct: 9.1, growthPct: 1.5, years: 4,
    closesIn: 4, every: 1, payDay: 1, investors: 471, occupancy: 90,
    about: 'مجمع محلات على شارع تجاري: صيدلية ومقهى ومتاجر خدمات يومية.',
    risks: ['خروج مستأجر كبير يؤثر في الدخل لأشهر.', 'أعمال الطريق المحتملة قد تقلل الحركة.'],
  },
  {
    id: 'bustan', name: 'مستودعات السلي 3 و4 و7', city: 'الرياض', district: 'حي السلي', kind: 'logistics', floors: 5,
    goal: 5_130_000, raised: 1_084_000, price: 1000, minShares: 1, yieldPct: 8.2, growthPct: 3, years: 7,
    closesIn: 41, every: 3, payDay: 20, investors: 143, occupancy: null,
    about: 'ثلاثة مستودعات مؤجرة لمشغّل توزيع واحد بعقد طويل.',
    risks: ['الاعتماد على مستأجر واحد يرفع أثر أي إخلال.', 'مدة الاستثمار أطول ويصعب الخروج المبكر.'],
  },
  {
    id: 'sidra', name: 'دارات العليا السكنية، المرحلة الثانية', city: 'الخبر', district: 'حي العليا', kind: 'home', floors: 6,
    goal: 3_085_000, raised: 3_085_000, price: 500, minShares: 2, yieldPct: 6.8, growthPct: 4, years: 5,
    closesIn: 0, every: 3, payDay: 10, investors: 704, occupancy: 97,
    about: 'شقق عائلية واسعة قرب الواجهة البحرية، اكتمل تمويلها.',
    risks: ['تكاليف الرطوبة الساحلية قد ترفع مصاريف الصيانة.'],
  },
];
const byId = new Map(PROPERTIES.map((p) => [p.id, p]));

interface Holding {
  no: string;
  propId: string;
  shares: number;
  date: string;
  /** subscription fee including VAT */
  fee?: number;
  /** closing date of the offering: payouts start after it */
  from?: string;
}

/** A holding the visitor records from outside the sample offerings. */
interface OwnHolding {
  no: string;
  name: string;
  city: string;
  kind: Kind;
  shares: number;
  price: number;
  yieldPct: number;
  every: 1 | 3 | 6 | 12;
  payDay: number;
  date: string;
}

const asProperty = (o: OwnHolding): Property => ({
  id: o.no, name: o.name, city: o.city, district: '', kind: o.kind, floors: 4, goal: 1, raised: 1,
  price: o.price, minShares: 1, yieldPct: o.yieldPct, growthPct: 0, years: 1, closesIn: 0, every: o.every,
  anchor: Number(o.date.slice(5, 7)), payDay: o.payDay, investors: 0, about: '', occupancy: null, risks: [],
});
const ownToHolding = (o: OwnHolding): Holding => ({ no: o.no, propId: o.no, shares: o.shares, date: o.date });

const seedHoldings = (): Holding[] => [
  { no: 'SUB-26-04817', propId: 'sidra', shares: 23, date: addDays(todayIso(), -300) },
  { no: 'SUB-26-06132', propId: 'rimal', shares: 17, date: addDays(todayIso(), -200) },
  { no: 'SUB-26-07455', propId: 'waha', shares: 6, date: addDays(todayIso(), -130) },
];
const newRef = () => `SUB-${todayIso().slice(2, 4)}-${String(Math.floor(Math.random() * 100000)).padStart(5, '0')}`;

/* usePersisted skips the first write; values relative to "today" must be stored on the first visit. */
function useKept<T>(key: string, initial: () => T) {
  const [value, setValue] = usePersisted<T>(key, initial);
  useEffect(() => setValue((v) => structuredClone(v)), [setValue]);
  return [value, setValue] as const;
}

/* ───────── derived ───────── */
const raisedOf = (p: Property, orders: Holding[]) =>
  Math.min(p.goal, p.raised + orders.filter((o) => o.propId === p.id).reduce((a, o) => a + o.shares * p.price, 0));
const pctOf = (p: Property, raised: number) => (raised / p.goal) * 100;
const sharesLeft = (p: Property, raised: number) => Math.floor((p.goal - raised) / p.price);
const isOpen = (p: Property, raised: number) => p.closesIn > 0 && sharesLeft(p, raised) > 0;
const costOf = (h: Holding) => h.shares * (byId.get(h.propId)?.price ?? 0);
const paidOf = (h: Holding) => costOf(h) + (h.fee ?? 0);
const feeOf = (amount: number, rate: number) => Math.round(amount * rate * (1 + VAT)) / 100;
const money = (n: number) => sar(n, Number.isInteger(n) ? 0 : 2);
const norm = (v: string) => v.replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').trim();
const everyLabel = (n: number) => (n === 1 ? 'شهري' : n === 3 ? 'ربع سنوي' : n === 6 ? 'نصف سنوي' : 'سنوي');
const pctText = (n: number) => `${fmt(Math.floor(n * 10) / 10, 1)}%`;
const daysText = (n: number) => arCount(n, 'يوم واحد', 'يومان', 'أيام', 'يوماً');
const sharesText = (n: number) => arCount(n, 'حصة واحدة', 'حصتان', 'حصص', 'حصة');
const yearsText = (n: number) => arCount(n, 'سنة واحدة', 'سنتين', 'سنوات', 'سنة');
const fullDate = (iso: string) => gDate(iso, { day: 'numeric', month: 'long', year: 'numeric' });

const SCENARIOS = [
  { id: 'low', label: 'متحفظ', yieldX: 0.65, growthAdd: -3 },
  { id: 'base', label: 'أساسي', yieldX: 1, growthAdd: 0 },
  { id: 'high', label: 'متفائل', yieldX: 1.12, growthAdd: 1.5 },
] as const;
type ScenarioId = (typeof SCENARIOS)[number]['id'];

function project(p: Property, amount: number, years: number, scenario: ScenarioId) {
  const sc = SCENARIOS.find((i) => i.id === scenario) ?? SCENARIOS[1];
  const annual = (amount * p.yieldPct * sc.yieldX) / 100;
  const growth = (p.growthPct + sc.growthAdd) / 100;
  const points = Array.from({ length: years }, (_, i) => ({
    year: i + 1,
    income: annual * (i + 1),
    value: amount * Math.pow(1 + growth, i + 1),
  }));
  const last = points[points.length - 1];
  return { annual, points, income: last.income, value: last.value, total: last.income + last.value };
}

/* ───────── calendar ───────── */
interface Payout {
  key: string;
  iso: string;
  propId: string;
  amount: number;
}

const pad = (n: number) => String(n).padStart(2, '0');
const monthKey = (offset: number) => {
  const now = new Date(`${todayIso()}T00:00:00`);
  const d = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
};
const MONTH_OFFSETS = [-2, -1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

function payoutsOf(holdings: Holding[], offsets = MONTH_OFFSETS): Payout[] {
  return offsets.flatMap((off) => {
    const key = monthKey(off);
    const month = Number(key.slice(5));
    return holdings.flatMap((h) => {
      const p = byId.get(h.propId);
      if (!p || (month - (p.anchor ?? 0) + 12) % p.every !== 0) return [];
      const iso = `${key}-${pad(p.payDay)}`;
      const start = h.from && h.from > h.date ? h.from : h.date;
      if (iso < addDays(start, 30)) return [];
      return [{ key: `${h.no}-${key}`, iso, propId: p.id, amount: (costOf(h) * p.yieldPct * p.every) / 1200 }];
    });
  });
}

/** The most recent shop payout is recorded as overdue in the sample data. */
function lateKey(holdings: Holding[]) {
  const today = todayIso();
  return payoutsOf(holdings).filter((p) => p.propId === 'waha' && p.iso <= today).sort((a, b) => a.iso.localeCompare(b.iso)).pop()?.key;
}
const PAST_OFFSETS = Array.from({ length: 36 }, (_, i) => -i);
function receivedOf(holdings: Holding[]) {
  const today = todayIso();
  const late = lateKey(holdings);
  return payoutsOf(holdings, PAST_OFFSETS).filter((p) => p.iso <= today && p.key !== late).reduce((a, p) => a + p.amount, 0);
}

/* ───────── signature: the building that fills with funding ───────── */
const FLOOR_H = 22;

function Building({ floors, pct, extra = 0, label }: { floors: number; pct: number; extra?: number; label: string }) {
  const top = 30;
  const height = top + floors * FLOOR_H + 14;
  const share = (i: number, value: number) => Math.max(0, Math.min(1, (value / 100) * floors - i));
  const baseY = top + floors * FLOOR_H;
  return (
    <svg className={x.building} viewBox={`0 0 160 ${height}`} role="img" aria-label={label}>
      <path d={`M70 ${top} V14 H90 V${top}`} className={x.roofBox} />
      <line x1="80" y1="14" x2="80" y2="3" className={x.mast} />
      {Array.from({ length: floors }, (_, i) => {
        const y = baseY - (i + 1) * FLOOR_H;
        const filled = share(i, pct);
        const planned = share(i, pct + extra) - filled;
        return (
          <g key={i}>
            <rect x="24" y={y} width="112" height={FLOOR_H} className={x.floorBg} />
            <rect x="24" y={y} width="112" height={FLOOR_H} className={x.floorFill} style={{ transform: `scaleY(${filled})` }} />
            {planned > 0.001 && <rect x="25" y={y + FLOOR_H * (1 - filled - planned)} width="110" height={Math.max(2, FLOOR_H * planned)} className={x.floorPlan} />}
            {[34, 55, 76, 97, 118].map((wx, w) => (
              <rect key={wx} x={wx} y={y + 6} width="10" height="11" rx="1" className={filled > w / 5 + 0.1 ? x.winLit : x.win} />
            ))}
            <line x1="20" y1={y} x2="140" y2={y} className={x.slab} />
          </g>
        );
      })}
      <line x1="6" y1={baseY} x2="154" y2={baseY} className={x.ground} />
      <path d={`M68 ${baseY} v-12 h24 v12`} className={x.door} />
    </svg>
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

/* ───────── market ───────── */
type SortId = 'closing' | 'yield' | 'funded';

function Market({ props, orders, cash, href, open }: { props: Property[]; orders: Holding[]; cash: number; href: (id: string) => string; open: (id: string) => void }) {
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<Kind | 'all'>('all');
  const [sort, setSort] = useState<SortId>('closing');
  const list = props.filter((p) => (kind === 'all' || p.kind === kind) && norm(`${p.name} ${p.city} ${p.district} ${kindLabel(p.kind)}`).includes(norm(query))).sort((a, b) => {
    const ra = raisedOf(a, orders);
    const rb = raisedOf(b, orders);
    const closed = Number(!isOpen(a, ra)) - Number(!isOpen(b, rb));
    if (closed) return closed;
    if (sort === 'yield') return b.yieldPct - a.yieldPct;
    if (sort === 'funded') return pctOf(b, rb) - pctOf(a, ra);
    return a.closesIn - b.closesIn;
  });
  const openOnes = props.filter((p) => isOpen(p, raisedOf(p, orders)));
  const remaining = openOnes.reduce((a, p) => a + p.goal - raisedOf(p, orders), 0);
  return (
    <div className={x.page}>
      <header className={x.head}>
        <h1>الفرص المفتوحة</h1>
        <p>رصيدك <b>{money(cash)}</b></p>
      </header>
      <p className={x.summary}>
        <b>{openOnes.length}</b> قيد الاكتتاب، والمتبقي فيها <b>{sar(remaining)}</b>
      </p>

      <div className={x.filters}>
        <label className={x.search}>
          <Icon name="search" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث باسم العقار أو المدينة" aria-label="بحث في الفرص" />
        </label>
        <div className={x.kinds} role="group" aria-label="نوع العقار">
          {[{ id: 'all' as const, label: 'الكل' }, ...KINDS].map((k) => (
            <button key={k.id} type="button" aria-pressed={kind === k.id} onClick={() => setKind(k.id)}>
              {k.label}
            </button>
          ))}
        </div>
        <label className={x.sort}>
          <span>الترتيب</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as SortId)}>
            <option value="closing">الأقرب إغلاقاً</option>
            <option value="yield">أعلى عائد مستهدف</option>
            <option value="funded">الأكثر تمويلاً</option>
          </select>
        </label>
      </div>

      {list.length === 0 ? (
        <Blank
          title="لا توجد فرصة مطابقة"
          hint="ابحث باسم مدينة أخرى أو اعرض كل الأنواع."
          action={
            <button type="button" className={x.secondary} onClick={() => { setQuery(''); setKind('all'); }}>
              مسح البحث
            </button>
          }
        />
      ) : (
        <ul className={x.rows}>
          {list.map((p) => {
            const raised = raisedOf(p, orders);
            const live = isOpen(p, raised);
            return (
              <li key={p.id}>
                <Link to={href(p.id)} go={() => open(p.id)} className={`${x.row} ${x[p.kind]}`}>
                  <span className={x.strip} aria-hidden="true" />
                  <span className={x.rowBody}>
                    <strong>{p.name}</strong>
                    <span className={x.muted}>{kindLabel(p.kind)}، {p.district}، {p.city}</span>
                    <span className={x.rowFacts}>
                      <span>العائد المستهدف <b>{p.yieldPct}%</b></span>
                      <span>الحصة <b>{sar(p.price)}</b></span>
                      <span>ممول <b>{pctText(pctOf(p, raised))}</b></span>
                      <span className={live ? x.closing : x.funded}>
                        {live ? `يغلق ${gDate(addDays(todayIso(), p.closesIn))}` : sharesLeft(p, raised) > 0 ? 'أُغلق الاكتتاب' : 'اكتمل التمويل'}
                      </span>
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <p className={x.footNote}>لا تحصيل أموال.</p>
    </div>
  );
}

/* ───────── property + calculator ───────── */
function Chart({ points, amount }: { points: { year: number; income: number; value: number }[]; amount: number }) {
  const max = Math.max(...points.map((p) => p.income + p.value), amount);
  const w = 320 / points.length;
  const last = points[points.length - 1];
  return (
    <figure className={x.chart}>
      <svg viewBox="0 0 320 130" role="img" aria-label={`بعد ${yearsText(last.year)}: قيمة الحصص ${sar(last.value)} وتوزيعات متراكمة ${sar(last.income)}`}>
        {points.map((p, i) => {
          const vh = (p.value / max) * 104;
          const ih = (p.income / max) * 104;
          return (
            <g key={p.year}>
              <rect x={i * w + w * 0.2} y={110 - vh} width={w * 0.6} height={vh} className={x.chartValue} />
              <rect x={i * w + w * 0.2} y={110 - vh - ih - 1.5} width={w * 0.6} height={ih} className={x.chartIncome} />
              <text x={i * w + w / 2} y="125" textAnchor="middle">{p.year}</text>
            </g>
          );
        })}
        <line x1="0" x2="320" y1={110 - (amount / max) * 104} y2={110 - (amount / max) * 104} className={x.chartBase} />
      </svg>
      <figcaption>
        <span><i className={x.keyValue} />قيمة الحصص</span>
        <span><i className={x.keyIncome} />التوزيعات المتراكمة</span>
        <span><i className={x.keyBase} />مبلغك</span>
      </figcaption>
    </figure>
  );
}

function PropertyView({
  p,
  seedShares,
  orders,
  cash,
  onInvest,
  back,
  backHref,
}: {
  p: Property;
  seedShares: number;
  orders: Holding[];
  cash: number;
  onInvest: (shares: number, rate: number) => void;
  back: () => void;
  backHref: string;
}) {
  const raised = raisedOf(p, orders);
  const pct = pctOf(p, raised);
  const left = sharesLeft(p, raised);
  const live = isOpen(p, raised);
  const [text, setText] = useState(String(Math.max(p.minShares, 4)));
  const [years, setYears] = useState(p.years);
  const [scenario, setScenario] = useState<ScenarioId>('base');
  const [touched, setTouched] = useState(false);

  const shares = /^\d+$/.test(text) ? Number(text) : 0;
  const amount = shares * p.price;
  const [rateText, setRateText] = useState(String(FEE_PCT));
  const rate = Number(rateText);
  const rateError = rateText.trim() === '' || !(rate >= 0 && rate <= 10) ? 'نسبة الرسوم بين 0 و10%.' : '';
  const fee = rateError ? 0 : feeOf(amount, rate);
  const total = amount + fee;
  const valid = shares >= p.minShares && shares <= left;
  const owned = seedShares + orders.filter((o) => o.propId === p.id).reduce((a, o) => a + o.shares, 0);
  const sliderMax = Math.max(p.minShares, Math.min(left, Math.max(40, Math.floor(cash / p.price))));
  const error = !text
    ? 'اكتب عدد الحصص.'
    : !/^\d+$/.test(text)
      ? 'عدد الحصص رقم صحيح بلا كسور.'
      : shares < p.minShares
        ? `الحد الأدنى ${sharesText(p.minShares)}.`
        : shares > left
          ? `المتبقي في هذه الفرصة ${sharesText(left)} فقط.`
          : total > cash
            ? `رصيدك ${money(cash)} لا يغطي ${money(total)}. أضف رصيداً من محفظتي أو قلّل العدد.`
            : '';
  const result = project(p, Math.max(p.minShares, shares) * p.price, years, scenario);
  const planned = live && !error ? (amount / p.goal) * 100 : 0;
  const step = (d: number) => setText(String(Math.max(p.minShares, Math.min(sliderMax, shares + d))));

  function submit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (!error && !rateError) onInvest(shares, rate);
  }

  return (
    <div className={x.page}>
      <Link to={backHref} go={back} className={x.back}>
        <Icon name="arrowR" /> كل الفرص
      </Link>
      <header className={x.title}>
        <h1>{p.name}</h1>
        <p className={x.muted}>
          <Icon name="pin" size={15} /> {p.city}، {p.district}
        </p>
      </header>

      <section className={x.stage} aria-label="تقدم التمويل">
        <Building floors={p.floors} pct={pct} extra={planned} label={`مبنى من ${p.floors} أدوار، ممول ${pctText(pct)}`} />
        <dl className={x.funding}>
          <div><dt>نسبة التمويل</dt><dd className={x.total}>{pctText(pct)}</dd></div>
          <div><dt>جُمع</dt><dd>{sar(raised)}</dd></div>
          <div><dt>من هدف</dt><dd>{sar(p.goal)}</dd></div>
          {planned > 0 && (
            <div className={x.planNote}><dt>حصتك المقترحة</dt><dd>+{fmt(planned, 2)}%</dd></div>
          )}
        </dl>
      </section>

      {live ? (
        <p className={x.deadline}>
          يغلق الاكتتاب <b>{fullDate(addDays(todayIso(), p.closesIn))}</b>، 9:00 م، باقٍ {daysText(p.closesIn)}
        </p>
      ) : (
        <p className={x.done}>
          <Icon name="check" /> {left > 0 ? 'أُغلق الاكتتاب.' : 'اكتمل تمويل الفرصة وأُغلق الاكتتاب.'}
        </p>
      )}

      <dl className={x.facts}>
        <div><dt>العائد المستهدف</dt><dd><span className={x.num}>{p.yieldPct}%</span></dd></div>
        <div><dt>مدة الاستثمار</dt><dd>{yearsText(p.years)}</dd></div>
        <div><dt>الإشغال</dt><dd>{p.occupancy === null ? 'غير مذكور' : <span className={x.num}>{p.occupancy}%</span>}</dd></div>
        <div><dt>المستثمرون</dt><dd><span className={x.num}>{fmt(p.investors)}</span></dd></div>
        <div><dt>التوزيع</dt><dd>{everyLabel(p.every)}</dd></div>
        <div><dt>سعر الحصة</dt><dd>{sar(p.price)}</dd></div>
      </dl>
      <p className={x.about}>{p.about}</p>

      {!live ? (
        <section className={x.calc}>
          <h2>ملخص الإغلاق</h2>
          <dl className={x.review}>
            <div><dt>المبلغ المجموع</dt><dd>{sar(raised)}</dd></div>
            <div><dt>المكتتبون</dt><dd className={x.num}>{fmt(p.investors)}</dd></div>
            <div><dt>حصصك فيها</dt><dd>{owned ? sharesText(owned) : 'لا حصص'}</dd></div>
          </dl>
        </section>
      ) : (
      <form className={x.calc} onSubmit={submit} noValidate>
        <h2>احسب اكتتابك</h2>
        <label className={x.fieldLabel} htmlFor="hissa-shares">عدد الحصص</label>
        <div className={x.stepper}>
          <button type="button" onClick={() => step(-1)} disabled={shares <= p.minShares} aria-label="حصة أقل">
            <Icon name="minus" />
          </button>
          <input id="hissa-shares" inputMode="numeric" value={text} onChange={(e) => { setText(e.target.value.trim()); setTouched(true); }} aria-invalid={touched && !!error} aria-describedby="hissa-shares-note" />
          <button type="button" onClick={() => step(1)} disabled={shares >= sliderMax} aria-label="حصة أكثر">
            <Icon name="plus" />
          </button>
        </div>
        <input type="range" className={x.range} min={p.minShares} max={sliderMax} value={Math.min(sliderMax, Math.max(p.minShares, shares))} onChange={(e) => setText(e.target.value)} aria-label="عدد الحصص بالسحب" />
        <p id="hissa-shares-note" className={touched && error && live ? x.error : x.muted}>
          {touched && error && live ? error : `قيمة الحصص ${sar(amount)}، رصيدك ${money(cash)}`}
        </p>

        <label className={x.rate}>
          <span>رسوم الاكتتاب %</span>
          <input type="number" min={0} max={10} step={0.5} value={rateText} onChange={(e) => setRateText(e.target.value)} aria-invalid={!!rateError} />
        </label>
        {rateError && <p className={x.error} role="alert">{rateError}</p>}
        {!valid && <p className={x.muted}>أدخل عدد حصص من {p.minShares} إلى {fmt(left)} لعرض الحساب.</p>}
        {valid && (
          <>
        <dl className={x.review}>
          <div><dt>الرسوم مع ضريبة 15%</dt><dd>{money(fee)}</dd></div>
          <div className={x.reviewTotal}><dt>المطلوب سداده</dt><dd>{money(total)}</dd></div>
          <div><dt>صافي العائد على المطلوب</dt><dd className={x.num}>{fmt((amount * p.yieldPct) / total, 2)}%</dd></div>
        </dl>
        <div className={x.segment} role="group" aria-label="سيناريو العائد">
          {SCENARIOS.map((sc) => (
            <button key={sc.id} type="button" aria-pressed={scenario === sc.id} onClick={() => setScenario(sc.id)}>
              {sc.label}
            </button>
          ))}
        </div>
        <label className={x.years}>
          <span>بعد <b>{yearsText(years)}</b></span>
          <input type="range" className={x.range} min={1} max={p.years} value={years} onChange={(e) => setYears(Number(e.target.value))} />
        </label>

        <dl className={x.results}>
          <div><dt>توزيع سنوي</dt><dd>{sar(result.annual)}</dd></div>
          <div><dt>توزيعات متراكمة</dt><dd>{sar(result.income)}</dd></div>
          <div><dt>قيمة الحصص</dt><dd>{sar(result.value)}</dd></div>
          <div className={x.resultMain}><dt>القيمة مع التوزيعات</dt><dd>{sar(result.total)}</dd></div>
        </dl>
        <Chart points={result.points} amount={amount} />
        <p className={x.disclaimer}>العائد مستهدف وغير مضمون. لا تحصيل أموال.</p>
          </>
        )}

        <button type="submit" className={`${x.primary} ${x.wide}`} disabled={(touched && !!error) || !!rateError}>
          اكتتب
        </button>
      </form>
      )}

      <section className={x.risks}>
        <h2>المخاطر</h2>
        <ul>
          {p.risks.map((r) => (
            <li key={r}><Icon name="alert" size={17} />{r}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/* ───────── invest sheet ───────── */
const ACKS = [
  'أفهم أن قيمة العقار وعوائده قد تنخفض وأنني قد أخسر جزءاً من رأس المال.',
  'أفهم أن بيع الحصص قبل نهاية المدة قد لا يكون متاحاً.',
  'أعلم أنه لا يُحصّل أي مال في هذا التطبيق.',
];

function InvestFlow({ p, shares, rate, done, pending, onConfirm, onPortfolio, onClose }: {
  p: Property;
  shares: number;
  rate: number;
  done: { no: string; pct: number } | null;
  pending: boolean;
  onConfirm: () => void;
  onPortfolio: () => void;
  onClose: () => void;
}) {
  const [step, setStep] = useState<1 | 2>(1);
  const [acks, setAcks] = useState<boolean[]>(() => ACKS.map(() => false));
  const [tried, setTried] = useState(false);
  const amount = shares * p.price;
  const fee = feeOf(amount, rate);
  const all = acks.every(Boolean);

  if (done) {
    return (
      <Sheet key="done" title="سُجّل الطلب" onClose={onClose}>
        <div className={x.success}>
          <Building floors={p.floors} pct={done.pct} label={`ممول الآن ${pctText(done.pct)}`} />
          <p>
            {sharesText(shares)} من {p.name}. التمويل الآن <b className={x.num}>{pctText(done.pct)}</b>.
          </p>
          <p className={x.muted}>رقم الطلب <span className={x.num}>{done.no}</span></p>
          <button type="button" className={`${x.primary} ${x.wide}`} onClick={onPortfolio}>عرض محفظتي</button>
          <button type="button" className={`${x.secondary} ${x.wide}`} onClick={onClose}>البقاء في صفحة العقار</button>
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet title={step === 1 ? 'مراجعة الطلب' : 'الإقرار بالمخاطر'} onClose={onClose}>
      <p className={x.stepNote}>الخطوة {step} من 2</p>
      {step === 1 ? (
        <div className={x.stack}>
          <dl className={x.review}>
            <div><dt>العقار</dt><dd>{p.name}</dd></div>
            <div><dt>عدد الحصص</dt><dd className={x.num}>{shares}</dd></div>
            <div><dt>سعر الحصة</dt><dd>{sar(p.price)}</dd></div>
            <div><dt>قيمة الحصص</dt><dd>{money(amount)}</dd></div>
            <div><dt>الرسوم {rate}% مع الضريبة</dt><dd>{money(fee)}</dd></div>
            <div className={x.reviewTotal}><dt>المطلوب سداده</dt><dd>{money(amount + fee)}</dd></div>
          </dl>
          <button type="button" className={`${x.primary} ${x.wide}`} onClick={() => setStep(2)}>متابعة إلى الإقرار</button>
        </div>
      ) : (
        <form
          className={x.stack}
          onSubmit={(e) => {
            e.preventDefault();
            setTried(true);
            if (all) onConfirm();
          }}
        >
          <div className={x.acks}>
          {ACKS.map((text, i) => (
            <label key={text} className={x.ack}>
              <input type="checkbox" checked={acks[i]} onChange={(e) => setAcks((a) => a.map((v, j) => (j === i ? e.target.checked : v)))} />
              <span>{text}</span>
            </label>
          ))}
          </div>
          {tried && !all && <p className={x.error} role="alert">وافق على البنود الثلاثة قبل التأكيد.</p>}
          <button type="submit" className={`${x.primary} ${x.wide}`} disabled={pending}>
            {pending ? 'جارٍ التسجيل…' : `اكتتب بمبلغ ${money(amount + fee)}`}
          </button>
          <button type="button" className={`${x.secondary} ${x.wide}`} onClick={() => setStep(1)} disabled={pending}>رجوع للمراجعة</button>
        </form>
      )}
    </Sheet>
  );
}

/* ───────── portfolio ───────── */
type GroupBy = 'property' | 'city' | 'kind';

function Allocation({ holdings }: { holdings: Holding[] }) {
  const [by, setBy] = useState<GroupBy>('property');
  const groups = new Map<string, number>();
  for (const h of holdings) {
    const p = byId.get(h.propId);
    if (!p) continue;
    const key = by === 'property' ? p.name : by === 'city' ? p.city : kindLabel(p.kind);
    groups.set(key, (groups.get(key) ?? 0) + costOf(h));
  }
  const total = [...groups.values()].reduce((a, b) => a + b, 0);
  const rows = [...groups.entries()].sort((a, b) => b[1] - a[1]);
  const head = by === 'property' ? 'العقار' : by === 'city' ? 'المدينة' : 'النوع';
  return (
    <section>
      <h2>توزيع المحفظة</h2>
      <div className={x.segment} role="group" aria-label="تجميع التوزيع">
        {([['property', 'العقار'], ['city', 'المدينة'], ['kind', 'النوع']] as const).map(([id, label]) => (
          <button key={id} type="button" aria-pressed={by === id} onClick={() => setBy(id)}>
            {label}
          </button>
        ))}
      </div>
      <div className={x.tableWrap}>
        <table className={x.table}>
          <thead>
            <tr><th scope="col">{head}</th><th scope="col">المبلغ</th><th scope="col">النسبة</th></tr>
          </thead>
          <tbody>
            {rows.map(([label, value]) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                <td>{sar(value)}</td>
                <td>{fmt((value / total) * 100, 1)}%</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr><th scope="row">الإجمالي</th><td>{sar(total)}</td><td>100%</td></tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}

/** Payout coupons for one holding, one cell per month, like the sheet attached to a bearer certificate. */
function Coupons({ holding, late, real }: { holding: Holding; late?: string; real: boolean }) {
  const p = byId.get(holding.propId);
  if (!p) return null;
  const payouts = payoutsOf([holding]);
  const today = todayIso();
  return (
    <ul className={`${x.coupons} ${x[p.kind]}`} aria-label={`قسائم توزيع ${p.name}`}>
      {MONTH_OFFSETS.map((off) => {
        const key = monthKey(off);
        const item = payouts.find((i) => i.iso.startsWith(key));
        if (!item) return <li key={key} aria-hidden="true" />;
        const month = gDate(`${key}-01`, { month: 'short' });
        const isLate = item.key === late;
        const past = item.iso <= today;
        const state = isLate ? 'متأخر' : !past ? 'متوقع' : real ? 'حلّ موعده' : 'صُرفت';
        return (
          <li key={key} className={isLate ? x.couponLate : past ? x.couponPaid : x.couponDue}>
            <span aria-hidden="true">{month}</span>
            <b aria-hidden="true">{isLate || past ? state : fmt(item.amount, Number.isInteger(item.amount) ? 0 : 2)}</b>
            <span className={x.srOnly}>
              {gDate(`${key}-01`, { month: 'long', year: 'numeric' })}: {money(item.amount)}، {state}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function statementText(holdings: Holding[]) {
  const today = todayIso();
  const next = payoutsOf(holdings).filter((p) => p.iso >= today).sort((a, b) => a.iso.localeCompare(b.iso))[0];
  return [
    `كشف محفظة حصة، ${fullDate(today)}`,
    ...holdings.map((h) => `${byId.get(h.propId)?.name}: ${sharesText(h.shares)}، ${sar(costOf(h))}`),
    `الإجمالي: ${sar(holdings.reduce((a, h) => a + costOf(h), 0))}`,
    next ? `أقرب توزيع: ${money(next.amount)} في ${fullDate(next.iso)} (${byId.get(next.propId)?.name})` : 'لا توزيعات قادمة.',
  ].join('\n');
}

function downloadCsv(holdings: Holding[]) {
  const cell = (v: string | number) => {
    const text = String(v);
    // a leading =, +, - or @ would run as a formula in spreadsheet apps
    return `"${(/^[=+\-@]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
  };
  const today = todayIso();
  const rows: (string | number)[][] = [
    ['العقار', 'رقم الطلب', 'الحصص', 'المبلغ ر.س', 'تاريخ الشراء'],
    ...holdings.map((h) => [byId.get(h.propId)?.name ?? '', h.no, h.shares, costOf(h), h.date]),
    [],
    ['تاريخ التوزيع', 'العقار', 'المبلغ ر.س'],
    ...payoutsOf(holdings, Array.from({ length: 13 }, (_, i) => i))
      .filter((p) => p.iso >= today && p.iso < addDays(today, 365))
      .sort((a, b) => a.iso.localeCompare(b.iso))
      .map((p) => [p.iso, byId.get(p.propId)?.name ?? '', p.amount.toFixed(2)]),
  ];
  const url = URL.createObjectURL(new Blob(['\uFEFF' + rows.map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'hissa-portfolio.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function OwnForm({ onAdd }: { onAdd: (o: OwnHolding) => void }) {
  const blank = { name: '', city: '', kind: 'home', shares: '', price: '', yieldPct: '', every: '3', payDay: '1', date: todayIso() };
  const [f, setF] = useState(blank);
  const [error, setError] = useState('');
  const bind = (key: keyof typeof blank) => ({
    value: f[key],
    onChange: (e: { target: { value: string } }) => setF((v) => ({ ...v, [key]: e.target.value })),
  });
  function submit(e: FormEvent) {
    e.preventDefault();
    const shares = Number(f.shares);
    const price = Number(f.price);
    const yieldPct = Number(f.yieldPct);
    const payDay = Number(f.payDay);
    const bad = !f.name.trim() || !f.city.trim()
      ? 'اكتب اسم العقار والمدينة.'
      : !Number.isInteger(shares) || shares < 1
        ? 'عدد الحصص رقم صحيح من 1 فأكثر.'
        : !(price > 0)
          ? 'اكتب سعر الحصة بالريال.'
          : f.yieldPct === '' || !(yieldPct >= 0 && yieldPct <= 40)
            ? 'العائد بين 0 و40%.'
            : !Number.isInteger(payDay) || payDay < 1 || payDay > 28
              ? 'يوم التوزيع من 1 إلى 28.'
              : !f.date || f.date > todayIso()
                ? 'تاريخ الشراء اليوم أو قبله.'
                : '';
    setError(bad);
    if (bad) return;
    onAdd({ no: `OWN-${uid()}`, name: f.name.trim(), city: f.city.trim(), kind: f.kind as Kind, shares, price, yieldPct, every: Number(f.every) as OwnHolding['every'], payDay, date: f.date });
    setF(blank);
  }
  return (
    <form className={x.ownForm} onSubmit={submit} noValidate>
      <h2>أضف حصة تملكها</h2>
      <label>اسم العقار<input {...bind('name')} /></label>
      <label>المدينة<input {...bind('city')} /></label>
      <label>النوع<select {...bind('kind')}>{KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}</select></label>
      <label>عدد الحصص<input inputMode="numeric" {...bind('shares')} /></label>
      <label>سعر الحصة ر.س<input inputMode="decimal" {...bind('price')} /></label>
      <label>العائد السنوي %<input inputMode="decimal" {...bind('yieldPct')} /></label>
      <label>دورية التوزيع<select {...bind('every')}>{[1, 3, 6, 12].map((n) => <option key={n} value={n}>{everyLabel(n)}</option>)}</select></label>
      <label>يوم التوزيع<input inputMode="numeric" {...bind('payDay')} /></label>
      <label>تاريخ الشراء<input type="date" max={todayIso()} {...bind('date')} /></label>
      {error && <p className={x.error} role="alert">{error}</p>}
      <button type="submit" className={`${x.primary} ${x.wide}`}>أضف الحصة</button>
    </form>
  );
}

function Portfolio({ holdings, orders, cash, received, real, setReal, onAddOwn, onRemoveOwn, removedName, onUndo, onTopup, onCopy, onCancel, hrefOf, open, marketHref, goMarket }: {
  holdings: Holding[];
  orders: Holding[];
  cash: number;
  received: number;
  real: boolean;
  setReal: (v: boolean) => void;
  onAddOwn: (o: OwnHolding) => void;
  onRemoveOwn: (no: string) => void;
  removedName: string;
  onUndo: () => void;
  onTopup: () => void;
  onCopy: () => void;
  onCancel: (no: string) => void;
  hrefOf: (id: string) => string;
  open: (id: string) => void;
  marketHref: string;
  goMarket: () => void;
}) {
  const invested = holdings.reduce((a, h) => a + costOf(h), 0);
  const annual = holdings.reduce((a, h) => a + (costOf(h) * (byId.get(h.propId)?.yieldPct ?? 0)) / 100, 0);
  const late = real ? undefined : lateKey(holdings);
  return (
    <div className={x.page}>
      <header className={x.head}>
        <h1>محفظتي</h1>
      </header>

      <div className={x.segment} role="group" aria-label="نوع المحفظة">
        <button type="button" aria-pressed={!real} onClick={() => setReal(false)}>اكتتاباتي</button>
        <button type="button" aria-pressed={real} onClick={() => setReal(true)}>حصص خارج المنصة</button>
      </div>

      <dl className={x.ledger}>
        <div><dt>المبلغ المستثمر</dt><dd className={x.total}>{sar(invested)}</dd></div>
        <div><dt>التوزيع السنوي المستهدف</dt><dd>{sar(annual)}</dd></div>
        {!real && (
          <>
            <div><dt>صُرف لك</dt><dd>{money(received)}</dd></div>
            <div><dt>الرصيد المتاح</dt><dd>{money(cash)}</dd></div>
          </>
        )}
      </dl>
      {!real && (
        <button type="button" className={x.secondary} onClick={onTopup}>
          <Icon name="plus" size={16} /> أضف رصيداً
        </button>
      )}

      {removedName && (
        <p className={x.undo} role="status">
          <span>حُذفت {removedName}</span>
          <button type="button" className={x.secondary} onClick={onUndo}>تراجع</button>
        </p>
      )}

      {holdings.length === 0 ? (
        real ? (
          <Blank title="لا حصص مسجلة" hint="أضف حصة تملكها لترى توزيعها ومواعيدها. تُحفظ في متصفحك فقط." />
        ) : (
          <Blank title="لا توجد حصص بعد" hint="اختر فرصة واحسب اكتتابك." action={<Link to={marketHref} go={goMarket} className={x.primary}>فرص الاكتتاب</Link>} />
        )
      ) : (
        <>
          <section>
            <h2>حصصي وقسائم التوزيع</h2>
            <ul className={x.holdings}>
              {[...holdings].reverse().map((h) => {
                const p = byId.get(h.propId);
                if (!p) return null;
                const body = (
                  <>
                    <span>
                      <strong>{p.name}</strong>
                      <span className={x.muted}>{sharesText(h.shares)} منذ {fullDate(h.date)}</span>
                    </span>
                    <b>{sar(costOf(h))}</b>
                  </>
                );
                const cancellable = !real && orders.some((o) => o.no === h.no) && !!h.from && h.from > todayIso();
                return (
                  <li key={h.no}>
                    {real ? (
                      <div className={x.holding}>{body}</div>
                    ) : (
                      <Link to={hrefOf(p.id)} go={() => open(p.id)} className={x.holding}>{body}</Link>
                    )}
                    <Coupons holding={h} late={late} real={real} />
                    {(real || cancellable) && (
                      <button type="button" className={x.cancel} onClick={() => (real ? onRemoveOwn(h.no) : onCancel(h.no))}>
                        {real ? `احذف ${p.name}` : `ألغِ الطلب ${h.no}`}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
            <div className={x.exports}>
              <button type="button" className={x.secondary} onClick={onCopy}>انسخ كشف المحفظة</button>
              <button type="button" className={x.secondary} onClick={() => downloadCsv(holdings)}>صدّر CSV</button>
            </div>
          </section>
          <Allocation holdings={holdings} />
        </>
      )}
      {real && <OwnForm onAdd={onAddOwn} />}
      {!real && <p className={x.footNote}>لا تحصيل أموال.</p>}
    </div>
  );
}

function TopupSheet({ added, onAdd, onReset, onClose }: { added: number; onAdd: (n: number) => void; onReset: () => void; onClose: () => void }) {
  const [text, setText] = useState('5000');
  const [tried, setTried] = useState(false);
  const n = Number(text);
  const room = TOPUP_MAX - added;
  const error = room < 1
    ? 'بلغ الرصيد المضاف حده الأعلى.'
    : !Number.isInteger(n) || n < 1 || n > room ? `المبلغ من 1 إلى ${sar(room)}.` : '';
  return (
    <Sheet title="أضف رصيداً" onClose={onClose}>
      <form
        className={x.stack}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          setTried(true);
          if (!error) onAdd(n);
        }}
      >
        <label className={x.rate}>
          <span>المبلغ ر.س</span>
          <input inputMode="numeric" value={text} onChange={(e) => setText(e.target.value.trim())} aria-invalid={tried && !!error} />
        </label>
        {tried && error && <p className={x.error} role="alert">{error}</p>}
        <button type="submit" className={`${x.primary} ${x.wide}`}>أضف</button>
        {added > 0 && <button type="button" className={`${x.secondary} ${x.wide}`} onClick={onReset}>احذف المضاف {sar(added)}</button>}
      </form>
    </Sheet>
  );
}

/* ───────── distributions calendar ───────── */
const WEEKDAYS = ['أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];

function Calendar({ holdings, real, marketHref, goMarket }: { holdings: Holding[]; real: boolean; marketHref: string; goMarket: () => void }) {
  const payouts = payoutsOf(holdings);
  const [index, setIndex] = useState(() => MONTH_OFFSETS.indexOf(0));
  const key = monthKey(MONTH_OFFSETS[index]);
  const items = payouts.filter((p) => p.iso.startsWith(key)).sort((a, b) => a.iso.localeCompare(b.iso));
  const sum = items.reduce((a, i) => a + i.amount, 0);
  const today = todayIso();
  const late = real ? undefined : lateKey(holdings);
  const next = payouts.filter((p) => p.iso >= today).sort((a, b) => a.iso.localeCompare(b.iso))[0];
  const year = Number(key.slice(0, 4));
  const month = Number(key.slice(5));
  const lead = new Date(year, month - 1, 1).getDay();
  const length = new Date(year, month, 0).getDate();
  const title = gDate(`${key}-01`, { month: 'long', year: 'numeric' });
  return (
    <div className={x.page}>
      <header className={x.head}>
        <h1>تقويم التوزيعات</h1>
      </header>
      <p className={x.summary}>{next ? `أقرب توزيع ${money(next.amount)} في ${gDate(next.iso)}` : 'لا توزيعات قادمة'}</p>
      {holdings.length === 0 ? (
        <Blank title="التقويم فارغ" hint="تظهر التوزيعات بعد أول حصة." action={<Link to={marketHref} go={goMarket} className={x.primary}>فرص الاكتتاب</Link>} />
      ) : (
        <>
          <div className={x.monthNav}>
            <button type="button" onClick={() => setIndex(index - 1)} disabled={index === 0} aria-label="الشهر السابق">
              <Icon name="arrowR" />
            </button>
            <h2 aria-live="polite">{title}</h2>
            <button type="button" onClick={() => setIndex(index + 1)} disabled={index === MONTH_OFFSETS.length - 1} aria-label="الشهر التالي">
              <Icon name="arrowL" />
            </button>
          </div>
          {/* the list under the grid carries the same information as text */}
          <div className={x.month} aria-hidden="true">
            {WEEKDAYS.map((d) => <span key={d} className={x.weekday}>{d}</span>)}
            {Array.from({ length: lead }, (_, i) => <span key={`lead-${i}`} />)}
            {Array.from({ length }, (_, i) => {
              const iso = `${key}-${pad(i + 1)}`;
              const hit = items.find((p) => p.iso === iso);
              const kind = hit ? byId.get(hit.propId)?.kind : undefined;
              return (
                <span key={iso} className={[x.date, kind ? x[kind] : '', kind ? x.payDate : '', iso === today ? x.today : ''].join(' ')}>
                  {i + 1}
                </span>
              );
            })}
          </div>
          {items.length === 0 ? (
            <p className={x.blankLine}>لا توزيعات في هذا الشهر.</p>
          ) : (
            <div className={x.tableWrap}>
              <table className={x.table}>
                <thead>
                  <tr><th scope="col">اليوم</th><th scope="col">العقار</th><th scope="col">المبلغ</th></tr>
                </thead>
                <tbody>
                  {items.map((i) => (
                    <tr key={i.key}>
                      <td>{gDate(i.iso, { day: 'numeric', month: 'short' })}</td>
                      <th scope="row">
                        {byId.get(i.propId)?.name}
                        <span className={i.key === late ? x.stateLate : i.iso <= today ? x.stateDone : x.state}>
                          {i.key === late ? 'متأخر' : i.iso > today ? 'متوقع' : real ? 'حلّ موعده' : 'صُرف'}
                        </span>
                      </th>
                      <td>{money(i.amount)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr><th scope="row" colSpan={2}>مجموع الشهر</th><td>{money(sum)}</td></tr>
                </tfoot>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}

const TITLES: Record<Page, string> = { market: 'الفرص', property: 'تفاصيل الفرصة', portfolio: 'محفظتي', calendar: 'التوزيعات' };

export default function Hissa() {
  const { page, param, go, href } = useRoute<Page>('hissa', PAGES, PAGES[0]);
  const [orders, setOrders] = usePersisted<Holding[]>('hissa:orders2', []);
  const [seed, setSeed] = useKept<Holding[]>('hissa:seed2', seedHoldings);
  const [{ from: opened }] = useKept<{ from: string }>('hissa:opened', () => ({ from: todayIso() }));
  const [topup, setTopup] = usePersisted<number>('hissa:topup', 0);
  const [own, setOwn] = usePersisted<OwnHolding[]>('hissa:own', []);
  const [real, setReal] = usePersisted<boolean>('hissa:real', false);
  const [opening, setOpening] = usePersisted<number>('hissa:opening', START_CASH);
  const [removed, setRemoved] = useState<OwnHolding | null>(null);
  const [adding, setAdding] = useState(false);
  const [invest, setInvest] = useState<{ propId: string; shares: number; rate: number } | null>(null);
  const [done, setDone] = useState<{ no: string; pct: number } | null>(null);
  const [cancel, setCancel] = useState('');
  const [pending, run] = usePending();
  const [toast, show] = useToast();
  useTitle(`حصة | ${TITLES[page]}`);

  for (const o of own) byId.set(o.no, asProperty(o));
  // closing dates are fixed from the first visit, so countdowns advance
  const gone = Math.max(0, daysBetween(opened, todayIso()));
  const props = PROPERTIES.map((p) => ({ ...p, closesIn: Math.max(0, p.closesIn - gone) }));
  const sample = [...seed, ...orders];
  const holdings = real ? own.map(ownToHolding) : sample;
  const received = receivedOf(sample);
  const cash = Math.round((opening + topup + received - orders.reduce((a, o) => a + paidOf(o), 0)) * 100) / 100;
  const current = props.find((p) => p.id === param);
  const investing = invest ? props.find((p) => p.id === invest.propId) : undefined;

  const closeSheet = () => {
    setInvest(null);
    setDone(null);
  };
  useEffect(() => {
    setInvest(null);
    setDone(null);
    setCancel('');
    setAdding(false);
  }, [page, param]);

  useStartBlank(() => {
    setSeed([]);
    // the opening balance stays while it is paying for the visitor's own orders
    if (!orders.length) setOpening(0);
  });

  function confirmInvest() {
    if (!invest || !investing) return;
    const { propId, shares, rate } = invest;
    run(() => {
      const order: Holding = { no: newRef(), propId, shares, date: todayIso(), fee: feeOf(shares * investing.price, rate), from: addDays(opened, byId.get(propId)?.closesIn ?? 0) };
      setOrders((list) => [...list, order]);
      setDone({ no: order.no, pct: pctOf(investing, raisedOf(investing, [...orders, order])) });
    }, 900);
  }

  const openProp = (id: string) => go('property', id);
  const propHref = (id: string) => href('property', id);
  const cancelled = orders.find((o) => o.no === cancel);

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}-${param}`}
      aside={
        <div className={x.aside}>
          <p className={x.brand}>حصة</p>
          <p>لا تحصيل أموال في هذا التطبيق.</p>
        </div>
      }
      tabs={
        <nav className={x.tabs} aria-label="أقسام التطبيق">
          {(['market', 'portfolio', 'calendar'] as const).map((id) => (
            <Link key={id} to={href(id)} go={() => go(id)} current={(page === 'property' ? 'market' : page) === id} className={x.tab}>
              {TITLES[id]}
            </Link>
          ))}
        </nav>
      }
      overlay={
        <>
          {invest && investing && (
            <InvestFlow
              p={investing}
              shares={invest.shares}
              rate={invest.rate}
              done={done}
              pending={pending}
              onConfirm={confirmInvest}
              onPortfolio={() => { closeSheet(); go('portfolio'); }}
              onClose={() => { if (!pending) closeSheet(); }}
            />
          )}
          {cancelled && (
            <Sheet title="إلغاء طلب الاكتتاب؟" onClose={() => setCancel('')}>
              <p>
                يعود {money(paidOf(cancelled))} إلى رصيدك وتُحذف {sharesText(cancelled.shares)} من {byId.get(cancelled.propId)?.name}.
              </p>
              <div className={x.actions}>
                <button
                  type="button"
                  className={x.danger}
                  onClick={() => {
                    setOrders((list) => list.filter((o) => o.no !== cancel));
                    setCancel('');
                    show('أُلغي الطلب وعاد المبلغ إلى رصيدك');
                  }}
                >
                  ألغِ الطلب
                </button>
                <button type="button" className={x.secondary} onClick={() => setCancel('')}>أبقِ الطلب</button>
              </div>
            </Sheet>
          )}
          {adding && (
            <TopupSheet
              added={topup}
              onClose={() => setAdding(false)}
              onAdd={(n) => { setTopup((v) => v + n); setAdding(false); show(`أضيف ${sar(n)} إلى رصيدك`); }}
              onReset={() => { setTopup(0); setAdding(false); show('حُذف الرصيد المضاف'); }}
            />
          )}
          <Toast toast={toast} />
        </>
      }
    >
      {page === 'market' && <Market props={props} orders={orders} cash={cash} href={propHref} open={openProp} />}
      {page === 'property' &&
        (current ? (
          <PropertyView
            key={current.id}
            p={current}
            seedShares={seed.find((h) => h.propId === current.id)?.shares ?? 0}
            orders={orders}
            cash={cash}
            onInvest={(shares, rate) => { setDone(null); setInvest({ propId: current.id, shares, rate }); }}
            back={() => go('market')}
            backHref={href('market')}
          />
        ) : (
          <div className={x.page}>
            <h1 className={x.notFoundTitle}>تفاصيل الفرصة</h1>
            <Blank title="لم نجد هذه الفرصة" hint="ربما تغيّر الرابط." action={<Link to={href('market')} go={() => go('market')} className={x.primary}>العودة إلى الفرص</Link>} />
          </div>
        ))}
      {page === 'portfolio' && (
        <Portfolio
          holdings={holdings}
          orders={orders}
          cash={cash}
          received={received}
          real={real}
          setReal={(v) => { setReal(v); setRemoved(null); }}
          onAddOwn={(o) => { setOwn((list) => [...list, o]); setRemoved(null); show('أضيفت الحصة'); }}
          onRemoveOwn={(no) => { setRemoved(own.find((o) => o.no === no) ?? null); setOwn((list) => list.filter((o) => o.no !== no)); }}
          removedName={real ? (removed?.name ?? '') : ''}
          onUndo={() => { if (removed) setOwn((list) => [...list, removed]); setRemoved(null); }}
          onTopup={() => setAdding(true)}
          onCopy={() => {
            const failed = () => show('تعذّر النسخ من هذا المتصفح', 'err');
            if (!navigator.clipboard) failed();
            else navigator.clipboard.writeText(statementText(holdings)).then(() => show('نُسخ الكشف'), failed);
          }}
          onCancel={setCancel}
          hrefOf={propHref}
          open={openProp}
          marketHref={href('market')}
          goMarket={() => go('market')}
        />
      )}
      {page === 'calendar' && <Calendar key={String(real)} real={real} holdings={holdings} marketHref={href('market')} goMarket={() => go('market')} />}
    </PhoneStage>
  );
}
