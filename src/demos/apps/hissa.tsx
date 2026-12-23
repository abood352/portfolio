import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/500.css';
import '@fontsource/tajawal/700.css';
import '@fontsource/tajawal/800.css';
import '@fontsource/reem-kufi/700.css';
import { useEffect, useState, type CSSProperties, type FormEvent } from 'react';
import x from './hissa.module.css';
import { Empty, PhoneStage, Sheet, TabBar, arCount, gDate, sar, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, fmt, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Bar, CountUp, Dialog, Link, Toast, s } from '../ui';

const PAGES = ['market', 'property', 'portfolio', 'calendar'] as const;
type Page = (typeof PAGES)[number];

const START_CASH = 25000;
const TOPUP = 5000;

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
  every: 1 | 3 | 6;
  payDay: number;
  investors: number;
  about: string;
  occupancy: number;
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
    id: 'rimal', name: 'شقق الرمال', city: 'الرياض', district: 'حي الياسمين', kind: 'home', floors: 8,
    goal: 4_200_000, raised: 2_986_000, price: 500, minShares: 2, yieldPct: 7.4, growthPct: 3.5, years: 5,
    closesIn: 12, every: 3, payDay: 5, investors: 612, occupancy: 94,
    about: 'مبنى شقق من ثمانية أدوار بعقود تأجير سنوية، قريب من مدارس ومحاور رئيسية.',
    risks: ['قد يتأخر تجديد بعض العقود فينخفض التوزيع.', 'أعمال صيانة المصاعد مقررة في السنة الثانية.'],
  },
  {
    id: 'noor', name: 'مكاتب النور', city: 'جدة', district: 'حي الشاطئ', kind: 'office', floors: 10,
    goal: 6_500_000, raised: 2_470_000, price: 1000, minShares: 1, yieldPct: 8.6, growthPct: 2.5, years: 6,
    closesIn: 27, every: 6, payDay: 15, investors: 298, occupancy: 81,
    about: 'برج مكاتب صغير بمساحات مرنة لشركات ناشئة، مع مواقف في القبو.',
    risks: ['الطلب على المكاتب يتأثر بدورة السوق.', 'نسبة الإشغال الحالية أقل من المباني السكنية.'],
  },
  {
    id: 'waha', name: 'محلات الواحة', city: 'الدمام', district: 'حي الفيصلية', kind: 'retail', floors: 4,
    goal: 2_800_000, raised: 2_537_000, price: 500, minShares: 2, yieldPct: 9.1, growthPct: 1.5, years: 4,
    closesIn: 4, every: 1, payDay: 1, investors: 471, occupancy: 90,
    about: 'مجمع محلات على شارع تجاري: صيدلية ومقهى ومتاجر خدمات يومية.',
    risks: ['خروج مستأجر كبير يؤثر في الدخل لأشهر.', 'أعمال الطريق المحتملة قد تقلل الحركة.'],
  },
  {
    id: 'bustan', name: 'مستودعات البستان', city: 'الرياض', district: 'جنوب المدينة', kind: 'logistics', floors: 5,
    goal: 5_000_000, raised: 1_150_000, price: 1000, minShares: 1, yieldPct: 8.2, growthPct: 3, years: 7,
    closesIn: 41, every: 3, payDay: 20, investors: 143, occupancy: 100,
    about: 'خمسة مستودعات مؤجرة لمشغّل توزيع واحد بعقد طويل.',
    risks: ['الاعتماد على مستأجر واحد يرفع أثر أي إخلال.', 'مدة الاستثمار أطول ويصعب الخروج المبكر.'],
  },
  {
    id: 'sidra', name: 'دارات السدرة', city: 'الخبر', district: 'حي العليا', kind: 'home', floors: 6,
    goal: 3_100_000, raised: 3_100_000, price: 500, minShares: 2, yieldPct: 6.8, growthPct: 4, years: 5,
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
}

const seedHoldings = (): Holding[] => [
  { no: 'HS-1041', propId: 'sidra', shares: 24, date: addDays(todayIso(), -210) },
  { no: 'HS-1188', propId: 'rimal', shares: 16, date: addDays(todayIso(), -96) },
  { no: 'HS-1302', propId: 'waha', shares: 10, date: addDays(todayIso(), -48) },
];

/* ───────── derived ───────── */
const raisedOf = (p: Property, orders: Holding[]) =>
  Math.min(p.goal, p.raised + orders.filter((o) => o.propId === p.id).reduce((a, o) => a + o.shares * p.price, 0));
const pctOf = (p: Property, raised: number) => (raised / p.goal) * 100;
const sharesLeft = (p: Property, raised: number) => Math.floor((p.goal - raised) / p.price);
const isOpen = (p: Property, raised: number) => p.closesIn > 0 && sharesLeft(p, raised) > 0;
const costOf = (h: Holding) => h.shares * (byId.get(h.propId)?.price ?? 0);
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

function payoutsOf(holdings: Holding[]): Payout[] {
  return MONTH_OFFSETS.flatMap((off) => {
    const key = monthKey(off);
    const month = Number(key.slice(5));
    return holdings.flatMap((h) => {
      const p = byId.get(h.propId);
      if (!p || month % p.every !== 0) return [];
      const iso = `${key}-${pad(p.payDay)}`;
      if (iso < addDays(h.date, 30)) return [];
      return [{ key: `${h.no}-${key}`, iso, propId: p.id, amount: (costOf(h) * p.yieldPct * p.every) / 1200 }];
    });
  });
}

/* ───────── signature: the building that fills with funding ───────── */
const FLOOR_H = 22;

function Building({ floors, pct, extra = 0, label, mini }: { floors: number; pct: number; extra?: number; label: string; mini?: boolean }) {
  const top = 30;
  const height = top + floors * FLOOR_H + 14;
  const share = (i: number, value: number) => Math.max(0, Math.min(1, (value / 100) * floors - i));
  const baseY = top + floors * FLOOR_H;
  return (
    <svg className={mini ? x.buildingMini : x.building} viewBox={`0 0 160 ${height}`} role="img" aria-label={label}>
      <path d={`M70 ${top} V14 H90 V${top}`} className={x.roofBox} />
      <line x1="80" y1="14" x2="80" y2="3" className={x.mast} />
      {Array.from({ length: floors }, (_, i) => {
        const y = baseY - (i + 1) * FLOOR_H;
        const filled = share(i, pct);
        const planned = share(i, pct + extra) - filled;
        return (
          <g key={i}>
            <rect x="24" y={y} width="112" height={FLOOR_H} className={x.floorBg} />
            <rect x="24" y={y} width="112" height={FLOOR_H} className={x.floorFill} style={{ transform: `scaleY(${filled})`, animationDelay: `${i * 70}ms` }} />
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

function Countdown({ days }: { days: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const end = new Date(`${addDays(todayIso(), days)}T21:00:00`).getTime();
  const left = Math.max(0, Math.floor((end - now) / 1000));
  const parts = [
    { label: 'يوم', value: Math.floor(left / 86400) },
    { label: 'ساعة', value: Math.floor(left / 3600) % 24 },
    { label: 'دقيقة', value: Math.floor(left / 60) % 60 },
    { label: 'ثانية', value: left % 60 },
  ];
  return (
    <div className={x.countdown}>
      <span>يغلق الاكتتاب بعد</span>
      <dl>
        {parts.map((p) => (
          <div key={p.label}>
            <dt>{p.label}</dt>
            <dd className={s.num}>{pad(p.value)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/* ───────── market ───────── */
type SortId = 'closing' | 'yield' | 'funded';

function Market({ orders, href, open }: { orders: Holding[]; href: (id: string) => string; open: (id: string) => void }) {
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<Kind | 'all'>('all');
  const [sort, setSort] = useState<SortId>('closing');
  const list = PROPERTIES.filter((p) => (kind === 'all' || p.kind === kind) && `${p.name} ${p.city} ${p.district}`.includes(query.trim())).sort((a, b) => {
    const ra = raisedOf(a, orders);
    const rb = raisedOf(b, orders);
    const closed = Number(!isOpen(a, ra)) - Number(!isOpen(b, rb));
    if (closed) return closed;
    if (sort === 'yield') return b.yieldPct - a.yieldPct;
    if (sort === 'funded') return pctOf(b, rb) - pctOf(a, ra);
    return a.closesIn - b.closesIn;
  });
  return (
    <div className={x.page}>
      <header className={x.hero}>
        <p className={x.brand}>حصة</p>
        <h1>تملّك دوراً من مبنى، حصة بعد حصة</h1>
        <p>نموذج تجريبي: العقارات والأرقام كلها خيالية، ولا يوجد استثمار حقيقي.</p>
      </header>

      <div className={x.filters}>
        <label className={x.search}>
          <Icon name="search" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث باسم العقار أو المدينة" aria-label="بحث في الفرص" />
        </label>
        <div className={x.chips} role="group" aria-label="نوع العقار">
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
            <option value="yield">أعلى عائد افتراضي</option>
            <option value="funded">الأكثر تمويلاً</option>
          </select>
        </label>
      </div>

      {list.length === 0 ? (
        <Empty
          icon="search"
          title="لا توجد فرصة مطابقة"
          hint="جرّب اسم مدينة أخرى أو اعرض كل الأنواع."
          action={
            <button type="button" className={s.btn} onClick={() => { setQuery(''); setKind('all'); }}>
              مسح البحث
            </button>
          }
        />
      ) : (
        <ul className={x.cards}>
          {list.map((p) => {
            const raised = raisedOf(p, orders);
            const pct = pctOf(p, raised);
            const live = isOpen(p, raised);
            return (
              <li key={p.id}>
                <Link to={href(p.id)} go={() => open(p.id)} className={x.card}>
                  <Building mini floors={p.floors} pct={pct} label={`${p.name}: ممول ${pctText(pct)}`} />
                  <span className={x.cardBody}>
                    <strong>{p.name}</strong>
                    <span className={x.muted}>{kindLabel(p.kind)} في {p.city}، {p.district}</span>
                    <span className={x.cardFacts}>
                      <span>عائد افتراضي <b className={s.num}>{p.yieldPct}%</b></span>
                      <span>الحصة <b>{sar(p.price)}</b></span>
                    </span>
                    <Bar value={pct} color="var(--gold)" />
                    <span className={s.spread}>
                      <span>ممول <b className={s.num}>{pctText(pct)}</b></span>
                      <span className={live ? x.pill : x.pillDone}>
                        <Icon name={live ? 'clock' : 'check'} size={14} />
                        {live ? `باقٍ ${daysText(p.closesIn)}` : 'اكتمل التمويل'}
                      </span>
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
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
  orders,
  cash,
  onInvest,
  back,
  backHref,
}: {
  p: Property;
  orders: Holding[];
  cash: number;
  onInvest: (shares: number) => void;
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
  const sliderMax = Math.max(p.minShares, Math.min(left, Math.max(40, Math.floor(cash / p.price))));
  const error = !text
    ? 'اكتب عدد الحصص.'
    : !/^\d+$/.test(text)
      ? 'عدد الحصص رقم صحيح بلا كسور.'
      : shares < p.minShares
        ? `الحد الأدنى ${sharesText(p.minShares)}.`
        : shares > left
          ? `المتبقي في هذه الفرصة ${sharesText(left)} فقط.`
          : amount > cash
            ? `رصيدك ${sar(cash)} لا يكفي. أضف رصيداً من المحفظة أو قلّل العدد.`
            : '';
  const result = project(p, Math.max(p.minShares, shares) * p.price, years, scenario);
  const planned = live && !error ? (amount / p.goal) * 100 : 0;
  const step = (d: number) => setText(String(Math.max(p.minShares, Math.min(sliderMax, shares + d))));

  function submit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (!error) onInvest(shares);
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
        <div className={x.stageSide}>
          <strong className={s.num}><CountUp value={pct} digits={1} />%</strong>
          <span>من {sar(p.goal)}</span>
          <span>جُمع {sar(raised)}</span>
          {planned > 0 && (
            <span className={x.planNote}>
              <i /> حصتك المقترحة <b className={s.num}>+{fmt(planned, 2)}%</b>
            </span>
          )}
        </div>
      </section>

      {live ? <Countdown days={p.closesIn} /> : (
        <p className={x.done}>
          <Icon name="check" /> اكتمل تمويل هذه الفرصة ولم تعد تستقبل حصصاً.
        </p>
      )}

      <dl className={x.facts}>
        <div><dt>عائد سنوي افتراضي</dt><dd><span className={s.num}>{p.yieldPct}%</span></dd></div>
        <div><dt>مدة الاستثمار</dt><dd>{yearsText(p.years)}</dd></div>
        <div><dt>الإشغال</dt><dd><span className={s.num}>{p.occupancy}%</span></dd></div>
        <div><dt>المستثمرون</dt><dd><span className={s.num}>{fmt(p.investors)}</span></dd></div>
        <div><dt>التوزيع</dt><dd>{p.every === 1 ? 'شهري' : p.every === 3 ? 'ربع سنوي' : 'نصف سنوي'}</dd></div>
        <div><dt>سعر الحصة</dt><dd>{sar(p.price)}</dd></div>
      </dl>
      <p className={x.about}>{p.about}</p>

      <form className={x.calc} onSubmit={submit} noValidate>
        <h2>حاسبة الحصص</h2>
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
          {touched && error && live ? error : `المبلغ ${sar(amount)} من رصيدك البالغ ${sar(cash)}`}
        </p>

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
          <div className={x.resultMain}><dt>الإجمالي المفترض</dt><dd>{sar(result.total)}</dd></div>
        </dl>
        <Chart points={result.points} amount={Math.max(p.minShares, shares) * p.price} />
        <p className={x.disclaimer}>حساب توضيحي بأرقام تجريبية. ليس توقعاً ولا وعداً بعائد ولا نصيحة مالية.</p>

        <button type="submit" className={`${s.btnPrimary} ${x.wide}`} disabled={!live || (touched && !!error)}>
          {live ? 'متابعة الاستثمار' : 'الاكتتاب مغلق'}
        </button>
      </form>

      <section className={x.risks}>
        <h2>مخاطر هذه الفرصة</h2>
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
  'أعلم أن هذا نموذج تجريبي ولا يُخصم أي مال حقيقي.',
];

function InvestFlow({ p, shares, done, pending, onConfirm, onPortfolio, onClose }: {
  p: Property;
  shares: number;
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
  const all = acks.every(Boolean);

  if (done) {
    return (
      <Sheet key="done" title="تم تسجيل حصصك" onClose={onClose}>
        <div className={x.success}>
          <Building floors={p.floors} pct={done.pct} label={`ممول الآن ${pctText(done.pct)}`} />
          <p>
            أضفنا {sharesText(shares)} من {p.name} إلى محفظتك. صار التمويل <b className={s.num}>{pctText(done.pct)}</b>.
          </p>
          <p className={x.muted}>رقم العملية <span className={s.num}>{done.no}</span></p>
          <button type="button" className={`${s.btnPrimary} ${x.wide}`} onClick={onPortfolio}>عرض محفظتي</button>
          <button type="button" className={`${s.btn} ${x.wide}`} onClick={onClose}>البقاء في صفحة العقار</button>
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet title={step === 1 ? 'مراجعة الطلب' : 'الإقرار بالمخاطر'} onClose={onClose}>
      <p className={x.stepNote}>الخطوة {step} من 2</p>
      {step === 1 ? (
        <div className={s.stack}>
          <dl className={x.review}>
            <div><dt>العقار</dt><dd>{p.name}</dd></div>
            <div><dt>عدد الحصص</dt><dd className={s.num}>{shares}</dd></div>
            <div><dt>سعر الحصة</dt><dd>{sar(p.price)}</dd></div>
            <div><dt>رسوم الاكتتاب</dt><dd>لا رسوم في النموذج</dd></div>
            <div className={x.reviewTotal}><dt>الإجمالي</dt><dd>{sar(amount)}</dd></div>
          </dl>
          <button type="button" className={`${s.btnPrimary} ${x.wide}`} onClick={() => setStep(2)}>متابعة إلى الإقرار</button>
        </div>
      ) : (
        <form
          className={s.stack}
          onSubmit={(e) => {
            e.preventDefault();
            setTried(true);
            if (all) onConfirm();
          }}
        >
          {ACKS.map((text, i) => (
            <label key={text} className={x.ack}>
              <input type="checkbox" checked={acks[i]} onChange={(e) => setAcks((a) => a.map((v, j) => (j === i ? e.target.checked : v)))} />
              <span>{text}</span>
            </label>
          ))}
          {tried && !all && <p className={x.error} role="alert">وافق على البنود الثلاثة قبل التأكيد.</p>}
          <button type="submit" className={`${s.btnPrimary} ${x.wide}`} disabled={pending}>
            {pending ? 'جارٍ التسجيل…' : `تأكيد استثمار ${sar(amount)}`}
          </button>
          <button type="button" className={`${s.btn} ${x.wide}`} onClick={() => setStep(1)} disabled={pending}>رجوع للمراجعة</button>
        </form>
      )}
    </Sheet>
  );
}

/* ───────── portfolio ───────── */
const SLICE_COLORS = ['#1b3a4b', '#c9a227', '#4d8296', '#7a5f0a', '#9db8c3'];
type GroupBy = 'property' | 'city' | 'kind';

function Donut({ holdings }: { holdings: Holding[] }) {
  const [by, setBy] = useState<GroupBy>('property');
  const [active, setActive] = useState('');
  const groups = new Map<string, number>();
  for (const h of holdings) {
    const p = byId.get(h.propId);
    if (!p) continue;
    const key = by === 'property' ? p.name : by === 'city' ? p.city : kindLabel(p.kind);
    groups.set(key, (groups.get(key) ?? 0) + costOf(h));
  }
  const total = [...groups.values()].reduce((a, b) => a + b, 0);
  let offset = 0;
  const slices = [...groups.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([label, value], i) => {
      const share = (value / total) * 100;
      const slice = { label, value, share, offset, color: SLICE_COLORS[i % SLICE_COLORS.length] };
      offset += share;
      return slice;
    });
  const picked = slices.find((sl) => sl.label === active);
  return (
    <section className={x.alloc}>
      <h2>توزيع المحفظة</h2>
      <div className={x.segment} role="group" aria-label="تجميع التوزيع">
        {([['property', 'العقار'], ['city', 'المدينة'], ['kind', 'النوع']] as const).map(([id, label]) => (
          <button key={id} type="button" aria-pressed={by === id} onClick={() => { setBy(id); setActive(''); }}>
            {label}
          </button>
        ))}
      </div>
      <div className={x.donut}>
        <svg viewBox="0 0 42 42" role="img" aria-label={slices.map((sl) => `${sl.label} ${fmt(sl.share)}%`).join('، ')}>
          {slices.map((sl) => (
            <circle
              key={sl.label}
              cx="21"
              cy="21"
              r="15.915"
              pathLength={100}
              stroke={sl.color}
              className={picked?.label === sl.label ? x.sliceOn : x.slice}
              strokeDasharray={`${Math.max(0, sl.share - 0.8)} ${100 - Math.max(0, sl.share - 0.8)}`}
              strokeDashoffset={-sl.offset}
              transform="rotate(-90 21 21)"
            />
          ))}
        </svg>
        <p aria-live="polite">
          <strong>{picked ? `${fmt(picked.share)}%` : fmt(total)}</strong>
          <span>{picked ? picked.label : 'ر.س مستثمرة'}</span>
        </p>
      </div>
      <ul className={x.legend}>
        {slices.map((sl) => (
          <li key={sl.label}>
            <button type="button" aria-pressed={active === sl.label} onClick={() => setActive(active === sl.label ? '' : sl.label)}>
              <i style={{ background: sl.color } as CSSProperties} />
              <span>{sl.label}</span>
              <b className={s.num}>{fmt(sl.share, 1)}%</b>
              <span>{sar(sl.value)}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Portfolio({ holdings, orders, cash, onTopup, onCancel, hrefOf, open, marketHref, goMarket }: {
  holdings: Holding[];
  orders: Holding[];
  cash: number;
  onTopup: () => void;
  onCancel: (no: string) => void;
  hrefOf: (id: string) => string;
  open: (id: string) => void;
  marketHref: string;
  goMarket: () => void;
}) {
  const invested = holdings.reduce((a, h) => a + costOf(h), 0);
  const annual = holdings.reduce((a, h) => a + (costOf(h) * (byId.get(h.propId)?.yieldPct ?? 0)) / 100, 0);
  return (
    <div className={x.page}>
      <header className={x.wallet}>
        <h1>محفظتي</h1>
        <p className={x.big}><CountUp value={invested} format={(n) => sar(n)} /></p>
        <p>مستثمرة في عقارات خيالية، بتوزيع سنوي افتراضي {sar(annual)}</p>
        <div className={x.cashRow}>
          <span>الرصيد المتاح <b>{sar(cash)}</b></span>
          <button type="button" onClick={onTopup}>
            <Icon name="plus" size={16} /> أضف {sar(TOPUP)}
          </button>
        </div>
      </header>

      {holdings.length === 0 ? (
        <Empty icon="building" title="لا توجد حصص بعد" hint="اختر فرصة وجرّب الحاسبة." action={<Link to={marketHref} go={goMarket} className={s.btnPrimary}>استعرض الفرص</Link>} />
      ) : (
        <>
          <Donut holdings={holdings} />
          <section>
            <h2>حصصي</h2>
            <ul className={x.list}>
              {[...holdings].reverse().map((h) => {
                const p = byId.get(h.propId);
                if (!p) return null;
                const cancellable = orders.some((o) => o.no === h.no) && p.closesIn > 0;
                return (
                  <li key={h.no}>
                    <Link to={hrefOf(p.id)} go={() => open(p.id)} className={x.holding}>
                      <Building mini floors={p.floors} pct={pctOf(p, raisedOf(p, orders))} label={`${p.name}: ممول ${pctText(pctOf(p, raisedOf(p, orders)))}`} />
                      <span>
                        <strong>{p.name}</strong>
                        <span className={x.muted}>{sharesText(h.shares)} منذ {fullDate(h.date)}</span>
                      </span>
                      <b>{sar(costOf(h))}</b>
                    </Link>
                    {cancellable && (
                      <button type="button" className={x.cancel} onClick={() => onCancel(h.no)}>
                        إلغاء الطلب {h.no} قبل إغلاق الاكتتاب
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}

/* ───────── distributions calendar ───────── */
function Calendar({ holdings, marketHref, goMarket }: { holdings: Holding[]; marketHref: string; goMarket: () => void }) {
  const payouts = payoutsOf(holdings);
  const months = MONTH_OFFSETS.map((off) => {
    const key = monthKey(off);
    const items = payouts.filter((p) => p.iso.startsWith(key)).sort((a, b) => a.iso.localeCompare(b.iso));
    return { key, items, sum: items.reduce((a, i) => a + i.amount, 0) };
  });
  const [selected, setSelected] = useState(() => monthKey(0));
  const month = months.find((m) => m.key === selected) ?? months[2];
  const max = Math.max(1, ...months.map((m) => m.sum));
  const today = todayIso();
  const next = payouts.filter((p) => p.iso >= today).sort((a, b) => a.iso.localeCompare(b.iso))[0];
  return (
    <div className={x.page}>
      <header className={x.title}>
        <h1>تقويم التوزيعات</h1>
        <p className={x.muted}>
          {next ? `أقرب توزيع متوقع ${sar(next.amount)} في ${gDate(next.iso)}.` : 'لا توزيعات قادمة بعد.'} المبالغ تجريبية.
        </p>
      </header>
      {holdings.length === 0 ? (
        <Empty icon="calendar" title="التقويم فارغ" hint="تظهر التوزيعات بعد امتلاك أول حصة." action={<Link to={marketHref} go={goMarket} className={s.btnPrimary}>استعرض الفرص</Link>} />
      ) : (
        <>
          <div className={x.months} role="group" aria-label="اختر الشهر">
            {months.map((m) => (
              <button key={m.key} type="button" aria-pressed={m.key === month.key} onClick={() => setSelected(m.key)} aria-label={`${gDate(`${m.key}-01`, { month: 'long', year: 'numeric' })}: ${sar(m.sum)}`}>
                <span className={x.monthBar}><i style={{ transform: `scaleY(${m.sum / max})` }} /></span>
                <span>{gDate(`${m.key}-01`, { month: 'short' })}</span>
              </button>
            ))}
          </div>
          <section className={x.monthPanel} aria-live="polite">
            <div className={s.spread}>
              <h2>{gDate(`${month.key}-01`, { month: 'long', year: 'numeric' })}</h2>
              <b>{sar(month.sum)}</b>
            </div>
            {month.items.length === 0 ? (
              <Empty icon="calendar" title="لا توزيعات في هذا الشهر" hint="اختر شهراً آخر من الأعمدة أعلاه." />
            ) : (
              <ul className={x.payouts}>
                {month.items.map((i) => (
                  <li key={i.key}>
                    <span className={x.day}>
                      <b className={s.num}>{Number(i.iso.slice(8))}</b>
                      {gDate(i.iso, { month: 'short' })}
                    </span>
                    <span>
                      <strong>{byId.get(i.propId)?.name}</strong>
                      <span className={i.iso < today ? x.pillDone : x.pill}>
                        <Icon name={i.iso < today ? 'check' : 'clock'} size={13} />
                        {i.iso < today ? 'أضيف تجريبياً' : 'متوقع'}
                      </span>
                    </span>
                    <b>{sar(i.amount)}</b>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}

const TITLES: Record<Page, string> = { market: 'الفرص', property: 'تفاصيل الفرصة', portfolio: 'محفظتي', calendar: 'التوزيعات' };

export default function Hissa() {
  const { page, param, go, href } = useRoute<Page>('hissa', PAGES, PAGES[0]);
  const [orders, setOrders] = usePersisted<Holding[]>('hissa:orders', []);
  const [seed] = usePersisted<Holding[]>('hissa:seed', seedHoldings);
  const [topup, setTopup] = usePersisted<number>('hissa:topup', 0);
  const [invest, setInvest] = useState<{ propId: string; shares: number } | null>(null);
  const [done, setDone] = useState<{ no: string; pct: number } | null>(null);
  const [cancel, setCancel] = useState('');
  const [pending, run] = usePending();
  const [toast, show] = useToast();
  useTitle(`${TITLES[page]} — حصة`);

  const holdings = [...seed, ...orders];
  const cash = START_CASH + topup - orders.reduce((a, o) => a + costOf(o), 0);
  const current = byId.get(param);
  const investing = invest ? byId.get(invest.propId) : undefined;

  const closeSheet = () => {
    setInvest(null);
    setDone(null);
  };
  useEffect(() => {
    setInvest(null);
    setDone(null);
    setCancel('');
  }, [page, param]);

  function confirmInvest() {
    if (!invest || !investing) return;
    const { propId, shares } = invest;
    run(() => {
      const order: Holding = { no: `HS-${uid().toUpperCase()}`, propId, shares, date: todayIso() };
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
          <Building floors={7} pct={68} label="رسم مبنى يمتلئ دوراً بعد دور" />
          <p className={x.brand}>حصة</p>
          <p>استثمار عقاري جزئي: تابع تمويل المبنى دوراً دوراً، واحسب حصتك قبل أن تقرر.</p>
          <p className={x.muted}>كل العقارات والأرقام خيالية لأغراض العرض فقط.</p>
        </div>
      }
      tabs={
        <TabBar<Page>
          current={page === 'property' ? 'market' : page}
          href={(id) => href(id)}
          go={(id) => go(id)}
          items={[
            { id: 'market', label: 'الفرص', icon: 'building' },
            { id: 'portfolio', label: 'محفظتي', icon: 'pie' },
            { id: 'calendar', label: 'التوزيعات', icon: 'calendar' },
          ]}
        />
      }
      overlay={
        <>
          {invest && investing && (
            <InvestFlow
              p={investing}
              shares={invest.shares}
              done={done}
              pending={pending}
              onConfirm={confirmInvest}
              onPortfolio={() => { closeSheet(); go('portfolio'); }}
              onClose={() => { if (!pending) closeSheet(); }}
            />
          )}
          {cancelled && (
            <Dialog title="إلغاء طلب الاستثمار؟" onClose={() => setCancel('')}>
              <p>
                سيعود مبلغ {sar(costOf(cancelled))} إلى رصيدك وتُحذف {sharesText(cancelled.shares)} من {byId.get(cancelled.propId)?.name}.
              </p>
              <div className={s.row}>
                <button
                  type="button"
                  className={s.btnDanger}
                  onClick={() => {
                    setOrders((list) => list.filter((o) => o.no !== cancel));
                    setCancel('');
                    show('أُلغي الطلب وعاد المبلغ إلى رصيدك');
                  }}
                >
                  إلغاء الطلب
                </button>
                <button type="button" className={s.btn} onClick={() => setCancel('')}>الإبقاء عليه</button>
              </div>
            </Dialog>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      {page === 'market' && <Market orders={orders} href={propHref} open={openProp} />}
      {page === 'property' &&
        (current ? (
          <PropertyView
            key={current.id}
            p={current}
            orders={orders}
            cash={cash}
            onInvest={(shares) => { setDone(null); setInvest({ propId: current.id, shares }); }}
            back={() => go('market')}
            backHref={href('market')}
          />
        ) : (
          <div className={x.page}>
            <h1 className={x.notFoundTitle}>تفاصيل الفرصة</h1>
            <Empty icon="building" title="لم نجد هذه الفرصة" hint="ربما تغيّر الرابط." action={<Link to={href('market')} go={() => go('market')} className={s.btnPrimary}>العودة إلى الفرص</Link>} />
          </div>
        ))}
      {page === 'portfolio' && (
        <Portfolio
          holdings={holdings}
          orders={orders}
          cash={cash}
          onTopup={() => { setTopup((t) => t + TOPUP); show(`أضيف ${sar(TOPUP)} إلى رصيدك التجريبي`); }}
          onCancel={setCancel}
          hrefOf={propHref}
          open={openProp}
          marketHref={href('market')}
          goMarket={() => go('market')}
        />
      )}
      {page === 'calendar' && <Calendar holdings={holdings} marketHref={href('market')} goMarket={() => go('market')} />}
    </PhoneStage>
  );
}
