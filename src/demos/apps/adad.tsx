import '@fontsource/almarai/400.css';
import '@fontsource/almarai/700.css';
import '@fontsource/rubik/400.css';
import '@fontsource/rubik/500.css';
import { useEffect, useState, type FormEvent } from 'react';
import x from './adad.module.css';
import { arCount, gDate, sar, usePending } from '../gulf';
import { addDays, daysBetween, fmt, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast } from '../ui';

const PAGES = ['home', 'usage', 'bill', 'reading', 'tips'] as const;
type Page = (typeof PAGES)[number];
type Utility = 'power' | 'water';
type Go = (page: Page, param?: string) => void;
type Href = (page: Page, param?: string) => string;
type Say = (text: string, tone?: 'ok' | 'err') => void;

/* ───────── fictional tariffs ───────── */
const VAT = 0.15;

interface Tariff {
  tiers: { upTo: number; rate: number }[];
  service: number;
}
/** stored form of a tariff: the open-ended top tier cannot survive JSON */
interface Rates {
  limits: [number, number];
  rates: [number, number, number];
  service: number;
}
interface Spec {
  label: string;
  unit: string;
  digits: number;
  decimals: number;
  perDayMax: number;
  base: number;
  /** typical consumption by calendar month, January first */
  months: number[];
  tariff: Rates;
}

const SPECS: Record<Utility, Spec> = {
  power: {
    label: 'الكهرباء',
    unit: 'ك.و.س',
    digits: 5,
    decimals: 0,
    perDayMax: 200,
    base: 48237,
    months: [1091, 1136, 1394, 1652, 1943, 2319, 2746, 2887, 2613, 2178, 1724, 1283],
    tariff: { limits: [1000, 2000], rates: [0.18, 0.24, 0.32], service: 12 },
  },
  water: {
    label: 'المياه',
    unit: 'م³',
    digits: 4,
    decimals: 1,
    perDayMax: 3,
    base: 1912,
    months: [21.4, 21.9, 23.6, 25.2, 26.5, 29.3, 32, 33.2, 31.4, 28.1, 24.8, 22.1],
    tariff: { limits: [15, 30], rates: [1.2, 2.5, 4.5], service: 8 },
  },
};
const UTILITIES: Utility[] = ['power', 'water'];
const TIER_NAMES = ['الشريحة الأولى', 'الشريحة الثانية', 'الشريحة الثالثة'];
const qty = (u: Utility, n: number) => fmt(n, SPECS[u].decimals);
const money = (n: number) => sar(n, 2);
const round1 = (n: number) => Math.round(n * 10) / 10;
const days = (n: number) => arCount(n, 'يوماً واحداً', 'يومين', 'أيام', 'يوماً');

/** accept Arabic-Indic and Persian digits and the Arabic decimal separator */
const latin = (text: string) =>
  text
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0))
    .replace(/٫/g, '.')
    .replace(/[٬,\s]/g, '');

/** calendar-month step, clamping the day to the target month's length */
function addMonths(iso: string, n: number) {
  const [y, m, d] = iso.split('-').map(Number);
  const last = new Date(Date.UTC(y, m + n, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10);
}
const monthOf = (iso: string) => Number(iso.slice(5, 7)) - 1;

const tariffOf = (r: Rates): Tariff => ({
  tiers: r.rates.map((rate, i) => ({ rate, upTo: r.limits[i] ?? Infinity })),
  service: r.service,
});

function costOf(tariff: Tariff, units: number) {
  let from = 0;
  const tiers = tariff.tiers.map((t) => {
    const used = Math.max(0, Math.min(units, t.upTo) - from);
    const row = { from, upTo: t.upTo, rate: t.rate, used, amount: used * t.rate };
    from = t.upTo;
    return row;
  });
  const subtotal = tiers.reduce((a, t) => a + t.amount, 0) + tariff.service;
  return { tiers, service: tariff.service, vat: subtotal * VAT, total: subtotal * (1 + VAT) };
}

/* ───────── account ───────── */
interface Reading {
  id: string;
  utility: Utility;
  value: number;
  date: string;
  estimated?: boolean;
}
interface Payment {
  date: string;
  ref: string;
  method: string;
}
type Payments = Record<string, Payment>;
interface Bill {
  id: string;
  no: string;
  from: string;
  issued: string;
  /** previous and current meter reading */
  power: [number, number];
  water: [number, number];
}
interface Account {
  /** true once the visitor enters their own meter */
  custom: boolean;
  meter: string;
  cycleStart: string;
  opening: Record<Utility, number>;
  rates: Record<Utility, Rates>;
  bills: Bill[];
  readings: Reading[];
  payments: Payments;
}

const SAMPLE_METER = 'KFM2208-61437';
const SAMPLE_ACCOUNT = '3004718296';
const BILL_NOS = ['310482957716', '310476120394', '310468802157', '310459911538', '310453377904', '310444718263', '310438590471'];
/** paid sample bills, b3 onwards: days after issue, method, reference */
const PAID: [number, string, string][] = [
  [6, 'سداد', 'TX-84Q1KD7'],
  [19, 'مدى', 'TX-27MXA90'],
  [3, 'سداد', 'TX-60PLT3C'],
  [24, 'سداد', 'TX-19VHE52'],
  [11, 'مدى', 'TX-73ZRB08'],
];

const defaultRates = (): Record<Utility, Rates> => ({ power: SPECS.power.tariff, water: SPECS.water.tariff });

function sampleAccount(): Account {
  let start = addDays(todayIso(), -16);
  if (Number(start.slice(8)) > 28) start = `${start.slice(0, 8)}28`;
  const at = { power: SPECS.power.base, water: SPECS.water.base };
  const bills = BILL_NOS.map((no, i): Bill => {
    const from = addMonths(start, -i - 1);
    const back = (u: Utility): [number, number] => {
      const curr = at[u];
      at[u] = round1(curr - SPECS[u].months[monthOf(from)]);
      return [at[u], curr];
    };
    return { id: `b${i + 1}`, no, from, issued: addMonths(start, -i), power: back('power'), water: back('water') };
  });
  const seeds: Record<Utility, [number, number][]> = {
    power: [
      [6, 0.97],
      [13, 1.05],
    ],
    water: [
      [4, 1.08],
      [11, 1.02],
    ],
  };
  const readings = UTILITIES.flatMap((u) =>
    seeds[u].map(([day, f], i): Reading => {
      const spec = SPECS[u];
      const value = spec.base + (spec.months[monthOf(start)] * day * f) / 30;
      return { id: `r-${u}-${i}`, utility: u, value: Number(value.toFixed(spec.decimals)), date: addDays(start, day), estimated: u === 'water' && i === 0 };
    }),
  );
  const payments = Object.fromEntries(
    PAID.map(([offset, method, ref], i) => [bills[i + 2].id, { date: addDays(bills[i + 2].issued, offset), method, ref }]),
  );
  return {
    custom: false,
    meter: SAMPLE_METER,
    cycleStart: start,
    opening: { power: SPECS.power.base, water: SPECS.water.base },
    rates: defaultRates(),
    bills,
    readings,
    payments,
  };
}

/** first-use state: no meter yet, nothing recorded */
const blankAccount = (): Account => ({
  custom: true,
  meter: '',
  cycleStart: todayIso(),
  opening: { power: 0, water: 0 },
  rates: defaultRates(),
  bills: [],
  readings: [],
  payments: {},
});

/** where the current cycle stands, derived from the latest submitted reading */
function cycleOf(u: Utility, account: Account) {
  const start = account.cycleStart;
  const len = daysBetween(start, addMonths(start, 1));
  const tariff = tariffOf(account.rates[u]);
  const last = account.readings.filter((r) => r.utility === u).at(-1);
  const opening = account.opening[u];
  const value = last?.value ?? opening;
  const date = last?.date ?? start;
  const used = round1(value - opening);
  const span = daysBetween(start, date);
  const prev = account.bills[0];
  const daily = last && span > 0 ? used / span : prev ? (prev[u][1] - prev[u][0]) / len : 0;
  const left = Math.max(0, len - span);
  const projected = round1(used + daily * left);
  return { value, date, used, daily, projected, len, left, tariff, cost: costOf(tariff, projected).total };
}
type Cycle = ReturnType<typeof cycleOf>;
type Cycles = Record<Utility, Cycle>;

/** turn every finished calendar-month cycle into a bill and open the next one */
function closeCycles(account: Account): Account {
  let next = account;
  while (todayIso() >= addMonths(next.cycleStart, 1)) {
    const end = addMonths(next.cycleStart, 1);
    const current = { ...next, readings: next.readings.filter((r) => r.date <= end) };
    const close = (u: Utility): [number, number] => [next.opening[u], round1(next.opening[u] + cycleOf(u, current).projected)];
    const power = close('power');
    const water = close('water');
    const used = power[1] > power[0] || water[1] > water[0];
    const bill: Bill = { id: uid(), no: `3105${end.replace(/-/g, '').slice(2)}${next.meter.slice(-2)}`, from: next.cycleStart, issued: end, power, water };
    next = {
      ...next,
      cycleStart: end,
      opening: { power: power[1], water: water[1] },
      bills: used ? [bill, ...next.bills] : next.bills,
      readings: next.readings.filter((r) => r.date > end),
    };
  }
  return next;
}

/* ───────── bills ───────── */
const unitsOf = (b: Bill, u: Utility) => round1(b[u][1] - b[u][0]);
const dueOf = (b: Bill) => addDays(b.issued, 21);
const totalOf = (b: Bill, rates: Account['rates']) =>
  UTILITIES.reduce((a, u) => a + costOf(tariffOf(rates[u]), unitsOf(b, u)).total, 0);
const lateDays = (b: Bill) => Math.max(0, daysBetween(dueOf(b), todayIso()));
const statusOf = (b: Bill, paid?: Payment) =>
  paid ? 'مسددة' : lateDays(b) ? `متأخرة ${days(lateDays(b))}` : `تاريخ الاستحقاق ${gDate(dueOf(b))}`;
const periodOf = (from: string, to: string) => `من ${gDate(from)} إلى ${gDate(to)}`;
const accountLine = (a: Account) => (a.custom ? `عداد ${a.meter}` : `حساب ${SAMPLE_ACCOUNT} · عداد ${a.meter}`);

/** plain-text summary meant to be pasted into a chat */
function summaryText(a: Account, title: string, from: string, to: string, readings: Record<Utility, [number, number]>, due?: string) {
  let vat = 0;
  let total = 0;
  const lines = UTILITIES.flatMap((u) => {
    const [prev, curr] = readings[u];
    const cost = costOf(tariffOf(a.rates[u]), round1(curr - prev));
    vat += cost.vat;
    total += cost.total;
    return [
      `${SPECS[u].label}: ${qty(u, curr - prev)} ${SPECS[u].unit}`,
      `قراءة سابقة ${qty(u, prev)}، قراءة ${due ? 'حالية' : 'متوقعة'} ${qty(u, curr)}`,
    ];
  });
  return [
    title,
    accountLine(a),
    `الدورة ${periodOf(from, to)}`,
    ...lines,
    `ضريبة القيمة المضافة: ${money(vat)}`,
    `الإجمالي: ${money(total)}`,
    due ? `تاريخ الاستحقاق: ${gDate(due)}` : 'تقدير قبل إصدار الفاتورة',
  ].join('\n');
}

function copyText(text: string, say: Say) {
  const fail = () => say('تعذر النسخ من هذا المتصفح', 'err');
  if (!navigator.clipboard) return fail();
  navigator.clipboard.writeText(text).then(() => say('نُسخ الملخص'), fail);
}

function exportCsv(a: Account) {
  const rows = [['التاريخ', 'الخدمة', 'القراءة', 'الفرق', 'التكلفة التقديرية (ر.س)']];
  for (const u of UTILITIES) {
    const tariff = tariffOf(a.rates[u]);
    let prev = a.opening[u];
    for (const r of a.readings.filter((item) => item.utility === u)) {
      const cost = costOf(tariff, r.value - a.opening[u]).total - costOf(tariff, prev - a.opening[u]).total;
      rows.push([r.date, SPECS[u].label, String(r.value), String(round1(r.value - prev)), cost.toFixed(2)]);
      prev = r.value;
    }
  }
  const url = URL.createObjectURL(new Blob(['\ufeff' + rows.map((r) => r.join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'adad-readings.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const METHODS = [
  { id: 'sadad', label: 'سداد', hint: 'من حسابك المصرفي', short: 'سداد' },
  { id: 'mada', label: 'مدى تنتهي بـ 7046', hint: 'البطاقة المحفوظة', short: 'مدى' },
];

/* ───────── saving tips ───────── */
interface Tip {
  id: string;
  utility: Utility;
  title: string;
  text: string;
  /** units saved over a full cycle */
  save: number;
}

const TIPS: Tip[] = [
  { id: 'ac', utility: 'power', title: 'رفع حرارة المكيف درجتين', text: 'ضبطه على 24 بدلاً من 22 في غرف الجلوس والنوم.', save: 220 },
  { id: 'heater', utility: 'power', title: 'إطفاء سخان الماء ليلاً', text: 'تشغيله ساعة قبل الحاجة بدل تركه طوال اليوم.', save: 110 },
  { id: 'filters', utility: 'power', title: 'تنظيف مرشحات المكيف كل أسبوعين', text: 'المرشح المسدود يطيل عمل الضاغط.', save: 70 },
  { id: 'standby', utility: 'power', title: 'فصل الأجهزة في وضع الانتظار', text: 'موزع بمفتاح واحد يكفي لركن التلفاز.', save: 35 },
  { id: 'shower', utility: 'water', title: 'تقصير الاستحمام دقيقتين', text: 'لكل فرد في المنزل، مرة في اليوم.', save: 2.6 },
  { id: 'aerator', utility: 'water', title: 'تركيب مرشّدات على الصنابير', text: 'قطعة تخلط الهواء بالماء وتقلل التدفق.', save: 1.8 },
  { id: 'leak', utility: 'water', title: 'فحص خزان المرحاض من التسرب', text: 'قطرة ملوّن طعام في الخزان ثم انتظار ربع ساعة.', save: 1.4 },
];
/** units a tip can still save in the days left after the last reading */
const leftover = (tip: Tip, c: Cycle) => (tip.save * c.left) / c.len;
const savingOf = (tip: Tip, cycles: Cycles) => {
  const c = cycles[tip.utility];
  return c.cost - costOf(c.tariff, Math.max(c.used, c.projected - leftover(tip, c))).total;
};

/** total savings of the chosen tips; tiers make this differ from the sum of single tips */
function planOf(chosen: string[], cycles: Cycles) {
  return UTILITIES.reduce((sum, u) => {
    const c = cycles[u];
    const units = TIPS.filter((t) => t.utility === u && chosen.includes(t.id)).reduce((a, t) => a + leftover(t, c), 0);
    return sum + c.cost - costOf(c.tariff, Math.max(c.used, c.projected - units)).total;
  }, 0);
}

/* ───────── small pieces ───────── */
function Switch<T extends string>({ label, options, value, onChange }: { label: string; options: [T, string][]; value: T; onChange: (v: T) => void }) {
  return (
    <div className={x.switch} role="group" aria-label={label}>
      {options.map(([id, text]) => (
        <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}>
          {text}
        </button>
      ))}
    </div>
  );
}
const UTILITY_OPTIONS: [Utility, string][] = UTILITIES.map((u) => [u, SPECS[u].label]);

/** meter register: one flat drum per digit, the fraction drum inverted */
function Drums({ value, u, label }: { value: number; u: Utility; label: string }) {
  const { digits, decimals } = SPECS[u];
  const whole = Math.round(value * 10 ** decimals);
  const chars = String(Math.max(0, whole)).padStart(digits + decimals, '0').slice(-(digits + decimals)).split('');
  return (
    <span className={x.drums} role="img" aria-label={`${label}: ${fmt(value, decimals)} ${SPECS[u].unit}`}>
      {chars.map((c, i) => (
        <span key={chars.length - i} className={`${x.drum} ${decimals > 0 && i >= digits ? x.drumFraction : ''}`} aria-hidden="true">
          {c}
        </span>
      ))}
    </span>
  );
}

function NotFound({ href, go }: { href: Href; go: Go }) {
  return (
    <div className={x.page}>
      <h1 className={x.title}>الفاتورة غير موجودة</h1>
      <p>لا توجد فاتورة بهذا الرقم في هذا الحساب.</p>
      <Link to={href('bill')} go={() => go('bill')} className={x.link}>العودة إلى الفواتير</Link>
    </div>
  );
}

/* ───────── home ───────── */
function Home({ account, cycles, budget, chosen, onBudget, onSetup, say, href, go }: {
  account: Account;
  cycles: Cycles;
  budget: Budget;
  chosen: string[];
  onBudget: () => void;
  onSetup: () => void;
  say: Say;
  href: Href;
  go: Go;
}) {
  const estimate = cycles.power.cost + cycles.water.cost;
  const over = estimate - budget.limit;
  const left = Math.max(1, cycles.power.left);
  const power = cycles.power;
  const rate = power.tariff.tiers.find((t) => power.projected <= t.upTo)?.rate ?? 0;
  const cutUnits = rate ? over / (1 + VAT) / rate / left : 0;
  const unpaid = account.bills.filter((b) => !account.payments[b.id]);
  const rows = unpaid.length ? unpaid : account.bills.slice(0, 1);
  const plan = planOf(chosen, cycles);
  const end = addMonths(account.cycleStart, 1);
  const summary = () => {
    const pair = (k: Utility): [number, number] => [account.opening[k], round1(account.opening[k] + cycles[k].projected)];
    copyText(summaryText(account, 'تقدير فاتورة الدورة الحالية', account.cycleStart, end, { power: pair('power'), water: pair('water') }), say);
  };
  const warn = budget.alert && over > 0;
  return (
    <div className={x.page}>
      <div className={x.head}>
        <h1 className={x.title}>دورة {periodOf(account.cycleStart, end)}</h1>
        <div className={x.tools}>
          <button type="button" className={x.btn} onClick={onBudget}>تعديل الميزانية</button>
          <button type="button" className={x.btn} onClick={summary}>نسخ الملخص</button>
          <button type="button" className={x.btn} onClick={onSetup}>تعديل بيانات العداد</button>
        </div>
      </div>
      <div className={x.wrap}>
        <table className={x.table}>
          <thead>
            <tr>
              <th scope="col">الخدمة</th>
              <th scope="col" className={x.wideOnly}>القراءة السابقة</th>
              <th scope="col">آخر قراءة</th>
              <th scope="col" className={x.wideOnly}>المستهلك</th>
              <th scope="col">المتوقع</th>
              <th scope="col" className={x.end}>التكلفة التقديرية</th>
            </tr>
          </thead>
          <tbody>
            {UTILITIES.map((u) => (
              <tr key={u}>
                <th scope="row">
                  {SPECS[u].label}
                  <small>{SPECS[u].unit}</small>
                </th>
                <td className={`${x.num} ${x.wideOnly}`}>{qty(u, account.opening[u])}</td>
                <td>
                  <Drums value={cycles[u].value} u={u} label={`قراءة ${SPECS[u].label}`} />
                  <small>{gDate(cycles[u].date)}</small>
                </td>
                <td className={`${x.num} ${x.wideOnly}`}>{qty(u, cycles[u].used)}</td>
                <td className={x.num}>{qty(u, cycles[u].projected)}</td>
                <td className={`${x.end} ${x.money}`}>{money(cycles[u].cost)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <dl className={x.totals}>
        <div>
          <dt>فاتورة الدورة المتوقعة</dt>
          <dd className={x.money}>{money(estimate)}</dd>
        </div>
        <div>
          <dt>ميزانية الدورة</dt>
          <dd className={x.money}>{money(budget.limit)}</dd>
        </div>
      </dl>
      <p className={warn ? x.warnLine : x.okLine}>
        {warn
          ? `أعلى من الميزانية بمبلغ ${money(over)}. الخفض المطلوب ${money(over / left)} يومياً${cutUnits > 0 ? `، نحو ${fmt(cutUnits, 1)} ك.و.س في اليوم` : ''}.`
          : over > 0
            ? `التنبيه متوقف، والمتوقع أعلى من الميزانية بمبلغ ${money(over)}.`
            : `ضمن الميزانية، المتبقي ${money(-over)}.`}{' '}
        <Link to={href('tips')} go={() => go('tips')} className={x.link}>{chosen.length ? `توفير الخطة ${money(plan)}` : 'خفض الفاتورة'}</Link>
      </p>
      {rows.length === 0 && <p className={x.empty}>لا توجد فواتير بعد. تصدر أول فاتورة في {gDate(end)}.</p>}
      {rows.length > 0 && (
        <ul className={x.dueList}>
          {rows.map((b) => {
            const paid = account.payments[b.id];
            return (
              <li key={b.id}>
                <span>
                  <b>فاتورة دورة {gDate(b.from, { month: 'long' })}</b>
                  <small className={paid ? x.paidText : lateDays(b) ? x.lateText : x.dueText}>{paid ? `مسددة في ${gDate(paid.date)}` : statusOf(b)}</small>
                </span>
                <strong className={x.money}>{money(totalOf(b, account.rates))}</strong>
                <Link to={href('bill', b.id)} go={() => go('bill', b.id)} className={paid ? x.btn : x.btnPrimary}>{paid ? 'عرض' : 'سداد'}</Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/* ───────── usage ───────── */
/** on narrow screens the chart scrolls, so start at the newest cycle (left edge in RTL) */
const showNewest = (el: HTMLDivElement | null) => {
  if (el) el.scrollLeft = -el.scrollWidth;
};

function Usage({ u, setU, account, cycles }: { u: Utility; setU: (u: Utility) => void; account: Account; cycles: Cycles }) {
  const spec = SPECS[u];
  const points = [
    ...account.bills
      .slice(0, 12)
      .map((b) => ({ units: unitsOf(b, u), date: b.from, now: false }))
      .reverse(),
    { units: cycles[u].projected, date: account.cycleStart, now: true },
  ];
  // the sample account also has older months with no bill on file
  if (!account.custom) {
    for (let i = account.bills.length + 1; i <= 12; i++) {
      const date = addMonths(account.cycleStart, -i);
      points.unshift({ units: spec.months[monthOf(date)], date, now: false });
    }
  }
  const [pick, setPick] = useState(points.length - 1);
  const typical = spec.months[monthOf(account.cycleStart)];
  const similar = round1(typical * 1.07);
  const efficient = round1(typical * 0.76);
  const max = Math.max(1, ...points.map((p) => p.units), account.custom ? 0 : similar) * 1.08;
  const rows = points.map((p, i) => {
    const prev = i > 0 ? points[i - 1].units : 0;
    return { ...p, i, change: prev ? ((p.units - prev) / prev) * 100 : null };
  });
  const mine = cycles[u].projected;
  const marks = [
    { label: 'شقتك (متوقع)', value: mine },
    { label: 'متوسط الحي', value: similar },
    { label: 'الأقل استهلاكاً في الحي', value: efficient },
  ];
  const diff = ((mine - similar) / similar) * 100;
  const month = (date: string) => gDate(date, { month: 'long', year: 'numeric' });
  return (
    <div className={x.page}>
      <div className={x.head}>
        <h1 className={x.title}>سجل الاستهلاك</h1>
        <Switch label="نوع الخدمة" options={UTILITY_OPTIONS} value={u} onChange={setU} />
      </div>
      <div className={x.split}>
        <div className={x.wrap}>
          <table className={x.table}>
            <thead>
              <tr>
                <th scope="col">الدورة</th>
                <th scope="col">{spec.unit}</th>
                <th scope="col">التكلفة</th>
                <th scope="col" className={x.end}>التغير</th>
              </tr>
            </thead>
            <tbody>
              {[...rows].reverse().map((p) => (
                <tr key={p.date} className={pick === p.i ? x.selected : ''}>
                  <th scope="row">
                    <button type="button" className={x.rowPick} aria-pressed={pick === p.i} onClick={() => setPick(p.i)}>
                      {month(p.date)}
                      {p.now ? ' (تقدير)' : ''}
                    </button>
                  </th>
                  <td className={x.num}>{qty(u, p.units)}</td>
                  <td className={x.money}>{money(costOf(cycles[u].tariff, p.units).total)}</td>
                  <td className={x.end}>
                    <bdi dir="ltr">{p.change === null ? '' : `${p.change >= 0 ? '+' : '-'}${fmt(Math.abs(p.change), 1)}%`}</bdi>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <figure className={x.figure}>
          <div className={x.chartScroll} ref={showNewest}>
            <div className={x.chart}>
              {points.map((p, i) => (
                <button
                  key={p.date}
                  type="button"
                  aria-pressed={pick === i}
                  aria-label={`${month(p.date)}: ${qty(u, p.units)} ${spec.unit}${p.now ? '، تقدير' : ''}`}
                  onClick={() => setPick(i)}
                >
                  <i className={p.now ? x.estimate : ''} style={{ height: `${(p.units / max) * 180}px` }} />
                  <small>{p.date.slice(5, 7)}</small>
                </button>
              ))}
            </div>
          </div>
          <figcaption aria-live="polite">
            {month(points[pick].date)}: <span className={x.num}>{qty(u, points[pick].units)}</span> {spec.unit}
          </figcaption>
        </figure>
      </div>
      {account.custom && account.bills.length === 0 && <p className={x.empty}>يظهر السجل بعد إغلاق أول دورة.</p>}
      {!account.custom && (
        <section>
          <h2>شقق 4 غرف في الحي</h2>
          <table className={x.table}>
            <tbody>
              {marks.map((m) => (
                <tr key={m.label}>
                  <th scope="row">{m.label}</th>
                  <td className={x.end}>
                    <span className={x.num}>{qty(u, m.value)}</span> {spec.unit}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className={diff > 0 ? x.warnLine : x.okLine}>
            استهلاك الشقة {diff > 0 ? 'أعلى' : 'أقل'} من المتوسط بنسبة <span className={x.num}>{fmt(Math.abs(diff), 1)}%</span>.
          </p>
        </section>
      )}
    </div>
  );
}

/* ───────── bills ───────── */
function Bills({ account, cycles, href, go }: { account: Account; cycles: Cycles; href: Href; go: Go }) {
  const { payments } = account;
  const [filter, setFilter] = useState<'all' | 'due'>('all');
  const bills = account.bills.filter((b) => filter === 'all' || !payments[b.id]);
  return (
    <div className={x.page}>
      <div className={x.head}>
        <h1 className={x.title}>الفواتير</h1>
        <Switch
          label="تصفية الفواتير"
          options={[
            ['all', 'الكل'],
            ['due', 'غير المسددة'],
          ]}
          value={filter}
          onChange={setFilter}
        />
      </div>
      <div className={x.wrap}>
        <table className={x.table}>
          <thead>
            <tr>
              <th scope="col" className={x.wideOnly}>رقم الفاتورة</th>
              <th scope="col">الدورة</th>
              <th scope="col" className={x.wideOnly}>الاستحقاق</th>
              <th scope="col" className={x.wideOnly}>تاريخ السداد</th>
              <th scope="col">المبلغ</th>
              <th scope="col">الحالة</th>
            </tr>
          </thead>
          <tbody>
            <tr className={x.estimateRow}>
              <td className={x.wideOnly}>لم تصدر</td>
              <td>{gDate(account.cycleStart, { month: 'long', year: 'numeric' })}</td>
              <td className={x.wideOnly}>تصدر في {gDate(addMonths(account.cycleStart, 1))}</td>
              <td className={x.wideOnly} />
              <td className={x.money}>{money(cycles.power.cost + cycles.water.cost)}</td>
              <td>تقدير</td>
            </tr>
            {bills.map((b) => {
              const paid = payments[b.id];
              return (
                <tr key={b.id}>
                  <td className={`${x.mono} ${x.wideOnly}`}>{b.no}</td>
                  <td>
                    <Link to={href('bill', b.id)} go={() => go('bill', b.id)} className={x.link}>{gDate(b.from, { month: 'long', year: 'numeric' })}</Link>
                  </td>
                  <td className={x.wideOnly}>{gDate(dueOf(b))}</td>
                  <td className={x.wideOnly}>{paid ? gDate(paid.date) : ''}</td>
                  <td className={x.money}>{money(totalOf(b, account.rates))}</td>
                  <td className={paid ? x.paidText : lateDays(b) ? x.lateText : x.dueText}>{paid ? 'مسددة' : lateDays(b) ? `متأخرة ${days(lateDays(b))}` : 'مستحقة'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {bills.length === 0 && (
        <div className={x.empty}>
          <p>{account.bills.length ? 'لا توجد فواتير مستحقة.' : 'لا توجد فواتير بعد.'}</p>
          <button type="button" className={x.btn} onClick={() => setFilter('all')}>عرض كل الفواتير</button>
        </div>
      )}
    </div>
  );
}

function Breakdown({ u, readings, rates }: { u: Utility; readings: [number, number]; rates: Rates }) {
  const units = round1(readings[1] - readings[0]);
  const spec = SPECS[u];
  const cost = costOf(tariffOf(rates), units);
  return (
    <tbody>
      <tr className={x.group}>
        <th colSpan={4} scope="colgroup">
          {spec.label}
          <small>
            قراءة سابقة <span className={x.num}>{qty(u, readings[0])}</span>، قراءة حالية <span className={x.num}>{qty(u, readings[1])}</span>، الاستهلاك{' '}
            <span className={x.num}>{qty(u, units)}</span> {spec.unit}
          </small>
        </th>
      </tr>
      {cost.tiers.map((t, i) => (
        <tr key={i} className={t.used ? '' : x.idle}>
          <td>
            {TIER_NAMES[i]}
            <small>{t.upTo === Infinity ? `فوق ${fmt(t.from)}` : `حتى ${fmt(t.upTo)}`} {spec.unit}</small>
          </td>
          <td className={x.num}>{qty(u, t.used)}</td>
          <td className={x.num}>{t.rate.toFixed(2)}</td>
          <td className={`${x.end} ${x.money}`}>{money(t.amount)}</td>
        </tr>
      ))}
      <tr>
        <td colSpan={3}>رسوم خدمة العداد</td>
        <td className={`${x.end} ${x.money}`}>{money(cost.service)}</td>
      </tr>
      <tr>
        <td colSpan={3}>ضريبة القيمة المضافة 15%</td>
        <td className={`${x.end} ${x.money}`}>{money(cost.vat)}</td>
      </tr>
      <tr className={x.sumRow}>
        <td colSpan={3}>إجمالي {spec.label}</td>
        <td className={`${x.end} ${x.money}`}>{money(cost.total)}</td>
      </tr>
    </tbody>
  );
}

function BillDetail({ bill, account, onPay, say, href, go }: { bill: Bill; account: Account; onPay: () => void; say: Say; href: Href; go: Go }) {
  const payment = account.payments[bill.id];
  return (
    <div className={x.page}>
      <Link to={href('bill')} go={() => go('bill')} className={x.link}>كل الفواتير</Link>
      <div className={x.head}>
        <h1 className={x.title}>فاتورة {gDate(bill.from, { month: 'long', year: 'numeric' })}</h1>
        <div className={x.tools}>
          <button type="button" className={x.btn} onClick={() => copyText(summaryText(account, `فاتورة ${bill.no}`, bill.from, bill.issued, bill, dueOf(bill)), say)}>نسخ الملخص</button>
          {!payment && <button type="button" className={x.btnPrimary} onClick={onPay}>سداد</button>}
        </div>
      </div>
      <dl className={x.docHead}>
        <div>
          <dt>رقم الفاتورة</dt>
          <dd className={x.mono}>{bill.no}</dd>
        </div>
        <div>
          <dt>الدورة</dt>
          <dd>{periodOf(bill.from, bill.issued)}</dd>
        </div>
        <div>
          <dt>تاريخ الاستحقاق</dt>
          <dd>{gDate(dueOf(bill))}</dd>
        </div>
        <div>
          <dt>الحالة</dt>
          <dd className={payment ? x.paidText : lateDays(bill) ? x.lateText : x.dueText}>{payment ? 'مسددة' : lateDays(bill) ? `متأخرة ${days(lateDays(bill))}` : 'مستحقة'}</dd>
        </div>
        {payment && (
          <>
            <div>
              <dt>رقم العملية</dt>
              <dd className={x.mono}>{payment.ref}</dd>
            </div>
            <div>
              <dt>السداد</dt>
              <dd>
                {payment.method}، {gDate(payment.date)}
              </dd>
            </div>
          </>
        )}
      </dl>
      <div className={x.wrap}>
        <table className={x.table}>
          <thead>
            <tr>
              <th scope="col">الشريحة</th>
              <th scope="col">الوحدات</th>
              <th scope="col">السعر</th>
              <th scope="col" className={x.end}>المبلغ</th>
            </tr>
          </thead>
          <Breakdown u="power" readings={bill.power} rates={account.rates.power} />
          <Breakdown u="water" readings={bill.water} rates={account.rates.water} />
        </table>
      </div>
      <dl className={x.totals}>
        <div>
          <dt>إجمالي الفاتورة</dt>
          <dd className={x.grand}>{money(totalOf(bill, account.rates))}</dd>
        </div>
      </dl>
    </div>
  );
}

function PayDialog({ total, onClose, onPaid }: { total: number; onClose: () => void; onPaid: (p: Payment) => void }) {
  const [method, setMethod] = useState('');
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const chosen = METHODS.find((m) => m.id === method);
    if (!chosen) return setError('اختر وسيلة السداد.');
    run(() => onPaid({ date: todayIso(), ref: `TX-${uid().toUpperCase()}`, method: chosen.short }), 1100);
  };
  return (
    <Dialog title="تأكيد السداد" onClose={onClose}>
      <form onSubmit={submit} className={x.form} noValidate>
        <p className={x.grand}>{money(total)}</p>
        <fieldset aria-describedby={error ? 'adad-pay-error' : undefined}>
          <legend>وسيلة السداد</legend>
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
        {error && <p id="adad-pay-error" className={x.error} role="alert">{error}</p>}
        <p className={x.muted}>لا يُخصم أي مبلغ.</p>
        <div className={x.actions}>
          <button type="submit" className={x.btnPrimary} disabled={pending}>{pending ? 'جارٍ السداد…' : `سداد ${money(total)}`}</button>
          <button type="button" className={x.btn} onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Dialog>
  );
}

/* ───────── budget ───────── */
interface Budget {
  limit: number;
  alert: boolean;
}

function BudgetDialog({ budget, estimate, onClose, onSave }: { budget: Budget; estimate: number; onClose: () => void; onSave: (b: Budget) => void }) {
  const [limit, setLimit] = useState(String(budget.limit));
  const [alert, setAlert] = useState(budget.alert);
  const n = Number(latin(limit));
  const valid = Number.isFinite(n) && n >= 100 && n <= 5000;
  return (
    <Dialog title="ميزانية الدورة" onClose={onClose}>
      <form
        className={x.form}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) onSave({ limit: n, alert });
        }}
      >
        <label className={x.field}>
          <span>الحد الشهري للكهرباء والمياه (ر.س)</span>
          <input inputMode="numeric" dir="ltr" value={limit} onChange={(e) => setLimit(e.target.value)} aria-invalid={!valid} />
        </label>
        {!valid && <p className={x.error} role="alert">أدخل مبلغاً بين 100.00 و5,000.00 ر.س.</p>}
        <input type="range" min={100} max={5000} step={10} value={valid ? n : budget.limit} onChange={(e) => setLimit(e.target.value)} aria-label="الحد الشهري" className={x.range} />
        <p className={x.muted}>المتوقع لهذه الدورة {money(estimate)}.</p>
        <label className={x.choice}>
          <input type="checkbox" checked={alert} onChange={(e) => setAlert(e.target.checked)} />
          <span>
            <b>تنبيه عند توقع التجاوز</b>
            <small>يظهر التنبيه في الصفحة الرئيسية</small>
          </span>
        </label>
        <div className={x.actions}>
          <button type="submit" className={x.btnPrimary} disabled={!valid}>حفظ الميزانية</button>
          <button type="button" className={x.btn} onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Dialog>
  );
}

/* ───────── own meter ───────── */
function SetupDialog({ account, onClose, onSave }: { account: Account; onClose: () => void; onSave: (a: Account) => void }) {
  const [form, setForm] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {
      meter: account.custom ? account.meter : '',
      start: account.custom && account.meter ? account.cycleStart : todayIso(),
    };
    for (const u of UTILITIES) {
      const r = account.rates[u];
      init[`${u}-open`] = account.custom && account.meter ? String(account.opening[u]) : '';
      init[`${u}-l1`] = String(r.limits[0]);
      init[`${u}-l2`] = String(r.limits[1]);
      r.rates.forEach((rate, i) => (init[`${u}-r${i}`] = String(rate)));
      init[`${u}-fee`] = String(r.service);
    }
    return init;
  });
  const [error, setError] = useState('');
  const num = (key: string) => {
    const text = latin(form[key]);
    return /^\d+(\.\d+)?$/.test(text) ? Number(text) : NaN;
  };
  const field = (key: string, label: string, type = 'text') => (
    <label className={x.field}>
      <span>{label}</span>
      <input
        type={type}
        inputMode={type === 'text' && key !== 'meter' ? 'decimal' : undefined}
        max={type === 'date' ? todayIso() : undefined}
        dir="ltr"
        value={form[key]}
        onChange={(e) => {
          setForm((f) => ({ ...f, [key]: e.target.value }));
          setError('');
        }}
      />
    </label>
  );
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const meter = form.meter.trim();
    if (!meter) return setError('أدخل رقم العداد.');
    if (!form.start || form.start > todayIso() || addMonths(form.start, 1) <= todayIso()) return setError('اختر بداية دورة خلال آخر شهر، لا في المستقبل.');
    const opening = { power: num('power-open'), water: num('water-open') };
    if (UTILITIES.some((u) => !(opening[u] < 10 ** SPECS[u].digits))) return setError('أدخل القراءة الافتتاحية للكهرباء (حتى 5 خانات) وللمياه (حتى 4 خانات).');
    const rates = defaultRates();
    for (const u of UTILITIES) {
      const r: Rates = {
        limits: [num(`${u}-l1`), num(`${u}-l2`)],
        rates: [num(`${u}-r0`), num(`${u}-r1`), num(`${u}-r2`)],
        service: num(`${u}-fee`),
      };
      if (![...r.limits, ...r.rates, r.service].every(Number.isFinite) || r.limits[1] <= r.limits[0]) {
        return setError(`راجع تعرفة ${SPECS[u].label}: أرقام فقط، وحد الشريحة الثانية أكبر من الأولى.`);
      }
      rates[u] = r;
    }
    const same = account.custom && account.meter === meter && account.cycleStart === form.start && UTILITIES.every((u) => account.opening[u] === opening[u]);
    onSave(same ? { ...account, rates } : { custom: true, meter, cycleStart: form.start, opening, rates, bills: [], readings: [], payments: {} });
  };
  return (
    <Dialog title="بيانات العداد" onClose={onClose}>
      <form onSubmit={submit} className={x.form} noValidate>
        <p className={x.muted}>تغيير رقم العداد أو الدورة أو القراءة الافتتاحية يحذف القراءات والفواتير المعروضة.</p>
        {field('meter', 'رقم العداد')}
        {field('start', 'بداية الدورة', 'date')}
        {UTILITIES.map((u) => (
          <fieldset key={u} className={x.tariffSet}>
            <legend>{SPECS[u].label}</legend>
            {field(`${u}-open`, `القراءة الافتتاحية (${SPECS[u].unit})`)}
            {field(`${u}-l1`, `حد الشريحة الأولى (${SPECS[u].unit})`)}
            {field(`${u}-l2`, `حد الشريحة الثانية (${SPECS[u].unit})`)}
            {TIER_NAMES.map((name, i) => (
              <div key={name}>{field(`${u}-r${i}`, `سعر ${name} (ر.س)`)}</div>
            ))}
            {field(`${u}-fee`, 'رسوم الخدمة (ر.س)')}
          </fieldset>
        ))}
        {error && <p className={x.error} role="alert">{error}</p>}
        <div className={x.actions}>
          <button type="submit" className={x.btnPrimary}>حفظ</button>
          <button type="button" className={x.btn} onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Dialog>
  );
}

/* ───────── meter reading ───────── */
function ReadingForm({ u, cycle, onSend }: { u: Utility; cycle: Cycle; onSend: (value: number) => void }) {
  const spec = SPECS[u];
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [sure, setSure] = useState(false);
  const [pending, run] = usePending();
  const clean = latin(text);
  const value = Number(clean);
  const pattern = spec.decimals ? /^\d{1,4}(\.\d)?$/ : /^\d{1,5}$/;
  const typed = pattern.test(clean);
  const gap = Math.max(1, daysBetween(cycle.date, todayIso()));
  const high = typed && value > cycle.value + gap * spec.perDayMax;
  const low = typed && value < cycle.value;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!text) return setError('اكتب الأرقام الظاهرة على العداد.');
    if (!typed) return setError(spec.decimals ? 'أرقام فقط، حتى 4 خانات وخانة عشرية واحدة.' : 'أرقام فقط، حتى 5 خانات.');
    if (low) return setError(`القراءة أقل من السابقة (${qty(u, cycle.value)}). راجع الأرقام.`);
    if (high && !sure) return setError('الرقم أعلى من المعتاد. تحقق من العداد ثم أكد أدناه.');
    run(() => {
      onSend(value);
      setText('');
      setSure(false);
    }, 900);
  };
  const shown = typed ? value : cycle.value;
  return (
    <form onSubmit={submit} className={x.form} noValidate>
      <div className={x.sum}>
        <span>السابقة</span>
        <Drums value={cycle.value} u={u} label="القراءة السابقة" />
        <span>الجديدة</span>
        <Drums value={shown} u={u} label="القراءة الجديدة" />
        <span className={x.diffLabel}>الفرق</span>
        <span className={x.diff}>
          <Drums value={typed && !low ? round1(value - cycle.value) : 0} u={u} label="الفرق" />
        </span>
      </div>
      <p className={x.muted}>
        القراءة السابقة بتاريخ {gDate(cycle.date)}، بوحدة {spec.unit}
      </p>
      <label className={x.field}>
        <span>القراءة الحالية ({spec.unit})</span>
        <input
          className={x.bigInput}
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
      {error && <p id="adad-reading-error" className={x.error} role="alert">{error}</p>}
      {high && (
        <label className={x.choice}>
          <input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} />
          <span>
            <b>قرأت العداد مرتين والرقم صحيح</b>
          </span>
        </label>
      )}
      <button type="submit" className={x.btnPrimary} disabled={pending}>{pending ? 'جارٍ التسجيل…' : 'تسجيل القراءة'}</button>
    </form>
  );
}

function ReadingPage({ u, setU, cycles, account, setReadings, say }: {
  u: Utility;
  setU: (u: Utility) => void;
  cycles: Cycles;
  account: Account;
  setReadings: (next: (prev: Reading[]) => Reading[]) => void;
  say: Say;
}) {
  const { readings } = account;
  const [removed, setRemoved] = useState<Reading | null>(null);
  const mine = readings.filter((r) => r.utility === u).reverse();
  return (
    <div className={x.page}>
      <div className={x.head}>
        <h1 className={x.title}>تسجيل قراءة</h1>
        <Switch
          label="نوع الخدمة"
          options={UTILITY_OPTIONS}
          value={u}
          onChange={(next) => {
            setU(next);
            setRemoved(null);
          }}
        />
      </div>
      <div className={x.split}>
        <ReadingForm
          key={u}
          u={u}
          cycle={cycles[u]}
          onSend={(value) => {
            setReadings((list) => [...list, { id: uid(), utility: u, value, date: todayIso() }]);
            setRemoved(null);
            say('سُجلت القراءة وتحدّث التقدير');
          }}
        />
        <section>
          <div className={x.head}>
            <h2>القراءات المسجلة</h2>
            {readings.length > 0 && <button type="button" className={x.btn} onClick={() => exportCsv(account)}>تصدير CSV</button>}
          </div>
          {removed && (
            <div className={x.undo} role="status">
              <span>حُذفت القراءة</span>
              <button
                type="button"
                className={x.btn}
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
            <p className={x.empty}>لا توجد قراءة في هذه الدورة. {account.bills.length ? 'التقدير مبني على الدورة السابقة.' : 'سجل قراءة ليظهر التقدير.'}</p>
          ) : (
            <div className={x.wrap}>
              <table className={x.table}>
                <thead>
                  <tr>
                    <th scope="col">التاريخ</th>
                    <th scope="col">القراءة ({SPECS[u].unit})</th>
                    <th scope="col" className={x.end}>إجراء</th>
                  </tr>
                </thead>
                <tbody>
                  {mine.map((r, i) => (
                    <tr key={r.id}>
                      <td>
                        {gDate(r.date)}
                        {r.estimated && <small>تقديرية، العداد مغلق</small>}
                      </td>
                      <td className={x.num}>{qty(u, r.value)}</td>
                      <td className={x.end}>
                        {i === 0 && (
                          <button
                            type="button"
                            className={x.btn}
                            aria-label="حذف آخر قراءة"
                            onClick={() => {
                              setReadings((list) => list.filter((item) => item.id !== r.id));
                              setRemoved(r);
                            }}
                          >
                            حذف
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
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
      <div className={x.head}>
        <h1 className={x.title}>خطة التوفير</h1>
        <Switch label="تصفية النصائح" options={[['all', 'الكل'], ...UTILITY_OPTIONS]} value={filter} onChange={setFilter} />
      </div>
      <p className={x.muted}>
        التوفير محسوب على المدة المتبقية بعد آخر قراءة: الكهرباء {days(cycles.power.left)}، المياه {days(cycles.water.left)}.
      </p>
      <div className={x.wrap}>
        <table className={x.table}>
          <thead>
            <tr>
              <th scope="col">ضمن الخطة</th>
              <th scope="col">الإجراء</th>
              <th scope="col" className={x.wideOnly}>التفاصيل</th>
              <th scope="col" className={x.end}>التوفير</th>
            </tr>
          </thead>
          <tbody>
            {TIPS.filter((t) => filter === 'all' || t.utility === filter).map((t) => {
              const on = chosen.includes(t.id);
              return (
                <tr key={t.id} className={on ? x.picked : ''}>
                  <td>
                    <label className={x.check}>
                      <input type="checkbox" checked={on} onChange={() => toggle(t.id)} aria-label={t.title} />
                    </label>
                  </td>
                  <td>
                    <b>{t.title}</b>
                    <small>{SPECS[t.utility].label}</small>
                    <small className={x.phoneOnly}>{t.text}</small>
                  </td>
                  <td className={x.wideOnly}>{t.text}</td>
                  <td className={`${x.end} ${x.money}`}>{money(savingOf(t, cycles))}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <dl className={x.totals} aria-live="polite">
        <div>
          <dt>الفاتورة المتوقعة دون الخطة</dt>
          <dd className={x.money}>{money(estimate)}</dd>
        </div>
        <div>
          <dt>توفير الخطة</dt>
          <dd className={x.money}>{money(plan)}</dd>
        </div>
        <div>
          <dt>الفاتورة المتوقعة مع الخطة</dt>
          <dd className={x.grand}>{money(estimate - plan)}</dd>
        </div>
      </dl>
    </div>
  );
}

/* ───────── app ───────── */
const TABS: { id: Page; label: string }[] = [
  { id: 'home', label: 'العداد' },
  { id: 'usage', label: 'الاستهلاك' },
  { id: 'bill', label: 'الفواتير' },
  { id: 'reading', label: 'قراءة' },
  { id: 'tips', label: 'التوفير' },
];
const TITLES: Record<Page, string> = { home: 'العداد', usage: 'الاستهلاك', bill: 'الفواتير', reading: 'قراءة العداد', tips: 'خطة التوفير' };

export default function Adad() {
  const { page, param, go, href } = useRoute<Page>('adad', PAGES, 'home');
  useTitle(`${TITLES[page]} | عدّاد`);
  const [account, setAccount] = usePersisted<Account>('adad:account-v2', sampleAccount);
  // the seed is date based: store it on first visit so dates stay fixed, and close finished cycles
  useEffect(() => setAccount((a) => ({ ...closeCycles(a) })), [setAccount]);
  const [budget, setBudget] = usePersisted<Budget>('adad:budget', { limit: 620, alert: true });
  const [chosen, setChosen] = usePersisted<string[]>('adad:tips', []);
  const [u, setU] = useState<Utility>('power');
  const [sheet, setSheet] = useState<'budget' | 'pay' | 'setup' | null>(null);
  const [toast, say] = useToast();
  useEffect(() => setSheet(null), [page, param]);
  // a meter the visitor entered is theirs and stays
  useStartBlank(() => {
    setAccount((a) => (a.custom ? a : blankAccount()));
    setSheet(null);
  });
  const needsMeter = account.custom && !account.meter;
  const cycles: Cycles = { power: cycleOf('power', account), water: cycleOf('water', account) };
  const bill = page === 'bill' && param ? account.bills.find((b) => b.id === param) : undefined;
  const unpaid = account.bills.filter((b) => !account.payments[b.id]).length;
  let view;
  switch (page) {
    case 'home':
      view = <Home account={account} cycles={cycles} budget={budget} chosen={chosen} onBudget={() => setSheet('budget')} onSetup={() => setSheet('setup')} say={say} href={href} go={go} />;
      break;
    case 'usage':
      view = <Usage key={`${u}-${account.meter}`} u={u} setU={setU} account={account} cycles={cycles} />;
      break;
    case 'bill':
      if (!param) view = <Bills account={account} cycles={cycles} href={href} go={go} />;
      else if (bill) view = <BillDetail bill={bill} account={account} onPay={() => setSheet('pay')} say={say} href={href} go={go} />;
      else view = <NotFound href={href} go={go} />;
      break;
    case 'reading':
      view = <ReadingPage u={u} setU={setU} cycles={cycles} account={account} setReadings={(next) => setAccount((a) => ({ ...a, readings: next(a.readings) }))} say={say} />;
      break;
    case 'tips':
      view = <Tips cycles={cycles} chosen={chosen} toggle={(id) => setChosen((list) => (list.includes(id) ? list.filter((t) => t !== id) : [...list, id]))} />;
      break;
  }
  if (needsMeter && page !== 'tips') {
    view = (
      <div className={x.page}>
        <h1 className={x.title}>أضف عدادك</h1>
        <div className={x.empty}>
          <p>أدخل رقم العداد والقراءة الافتتاحية لتبدأ متابعة الاستهلاك.</p>
          <button type="button" className={x.btnPrimary} onClick={() => setSheet('setup')}>أضف بيانات العداد</button>
        </div>
      </div>
    );
  }
  return (
    <div className={x.theme}>
      <header className={x.bar}>
        <div className={x.ident}>
          <span className={x.brand}>عدّاد</span>
          {!needsMeter && (
            <>
              <span>{account.custom ? 'عداد' : 'حساب'}</span>
              <span className={x.mono}>{account.custom ? account.meter : SAMPLE_ACCOUNT}</span>
              <span>{account.custom ? 'عدادك، التعرفة كما أدخلتها' : 'شقة 12، حي الياسمين، الرياض'}</span>
            </>
          )}
        </div>
        <nav aria-label="أقسام التطبيق">
          {TABS.map((t) => (
            <Link key={t.id} to={href(t.id)} go={() => go(t.id)} current={page === t.id}>
              {t.label}
              {t.id === 'bill' && unpaid > 0 && ` (${unpaid})`}
            </Link>
          ))}
        </nav>
      </header>
      <main key={`${page}/${param}`} className={x.scroll} data-demo-scroll>
        {view}
      </main>
      {sheet === 'budget' && (
        <BudgetDialog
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
      {sheet === 'setup' && (
        <SetupDialog
          account={account}
          onClose={() => setSheet(null)}
          onSave={(next) => {
            setAccount(next);
            setSheet(null);
            say('حُفظت بيانات العداد');
          }}
        />
      )}
      {sheet === 'pay' && bill && !account.payments[bill.id] && (
        <PayDialog
          total={totalOf(bill, account.rates)}
          onClose={() => setSheet(null)}
          onPaid={(p) => {
            setAccount((a) => ({ ...a, payments: { ...a.payments, [bill.id]: p } }));
            setSheet(null);
            say('سُجل السداد');
          }}
        />
      )}
      <Toast toast={toast} />
    </div>
  );
}
