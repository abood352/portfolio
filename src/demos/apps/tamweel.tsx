import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/noto-kufi-arabic/600.css';
import x from './tamweel.module.css';
import { useId, useState, type FormEvent, type PointerEvent, type ReactNode } from 'react';
import { arCount, gDate, sar, usePending } from '../gulf';
import { addDays, daysBetween, fmt, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast } from '../ui';

const PAGES = ['calc', 'offers', 'plan', 'eligibility', 'apply', 'requests'] as const;
type Page = (typeof PAGES)[number];
type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;
interface Nav {
  go: Go;
  href: Href;
}

type Sector = 'employee' | 'retired';
const SECTORS: Record<Sector, { label: string; cap: number }> = {
  employee: { label: 'موظف', cap: 1 / 3 },
  retired: { label: 'متقاعد', cap: 0.25 },
};

interface Inputs {
  amount: number;
  term: number;
  salary: number;
  obligations: number;
  sector: Sector;
}
const START: Inputs = { amount: 85000, term: 60, salary: 11750, obligations: 1420, sector: 'employee' };

interface Lender {
  id: string;
  name: string;
  rate: number;
  feePct: number;
  minSalary: number;
  maxAmount: number;
  maxTerm: number;
  days: number;
  perk: string;
  /** Offer typed in by the visitor: only its own max term applies. */
  custom?: boolean;
}

const LENDERS: Lender[] = [
  { id: 'sahab', name: 'سحاب للتمويل', rate: 4.89, feePct: 1, minSalary: 9000, maxAmount: 300000, maxTerm: 60, days: 3, perk: 'يشترط تحويل الراتب' },
  { id: 'rukn', name: 'ركن المال', rate: 5.62, feePct: 0.5, minSalary: 5000, maxAmount: 250000, maxTerm: 60, days: 2, perk: 'السداد المبكر: ربح 3 أشهر' },
  { id: 'nakheel', name: 'نخيل الائتمانية', rate: 6.35, feePct: 0, minSalary: 4000, maxAmount: 180000, maxTerm: 48, days: 1, perk: 'الحد الأدنى للراتب 4,000 ر.س' },
  { id: 'manara', name: 'منارة الخليج', rate: 4.37, feePct: 1, minSalary: 15000, maxAmount: 400000, maxTerm: 60, days: 5, perk: 'الحد الأدنى للراتب 15,000 ر.س' },
  { id: 'wadi', name: 'وادي التمويل', rate: 7.15, feePct: 0.75, minSalary: 3000, maxAmount: 100000, maxTerm: 36, days: 1, perk: 'للسعوديين فقط' },
];

interface Quote {
  lender: Lender;
  monthly: number;
  fee: number;
  total: number;
  cost: number;
  dbr: number;
  apr: number;
  reasons: string[];
  /** What the visitor can change to clear the first reason. */
  fix: string;
}

const payment = (p: number, rate: number, n: number) => {
  const r = rate / 1200;
  return (p * r) / (1 - Math.pow(1 + r, -n));
};

// annual percentage rate: the monthly rate that discounts the payments to the amount received, compounded over 12 months
function aprOf(net: number, monthly: number, n: number) {
  let lo = 0.0001;
  let hi = 200;
  for (let k = 0; k < 60; k++) {
    const mid = (lo + hi) / 2;
    if (payment(net, mid, n) > monthly) hi = mid;
    else lo = mid;
  }
  return (Math.pow(1 + lo / 1200, 12) - 1) * 100;
}

function quote(lender: Lender, i: Inputs): Quote {
  const monthly = payment(i.amount, lender.rate, i.term);
  const raw = (i.amount * lender.feePct) / 100;
  const fee = (lender.custom ? raw : Math.min(5000, raw)) * 1.15;
  const total = monthly * i.term + fee;
  const dbr = (monthly + i.obligations) / i.salary;
  const checks: [boolean, string, string][] = [
    [!lender.custom && i.salary < lender.minSalary, `الحد الأدنى للراتب ${sar(lender.minSalary)}`, 'تغيير المبلغ أو المدة لا يلغي هذا الشرط.'],
    [!lender.custom && i.amount > lender.maxAmount, `أعلى مبلغ ${sar(lender.maxAmount)}`, `قلّل المبلغ إلى ${sar(lender.maxAmount)}.`],
    [i.term > lender.maxTerm, `أطول مدة ${lender.maxTerm} شهراً`, `قصّر المدة إلى ${lender.maxTerm} شهراً.`],
    [dbr > SECTORS[i.sector].cap, `نسبة الاستقطاع أعلى من ${pct(SECTORS[i.sector].cap)}`, i.term < lender.maxTerm ? 'قلّل المبلغ أو أطل المدة.' : 'قلّل المبلغ أو الالتزامات.'],
  ];
  const failed = checks.filter((c) => c[0]);
  return { lender, monthly, fee, total, cost: total - i.amount, dbr, apr: aprOf(i.amount - fee, monthly, i.term), reasons: failed.map((c) => c[1]), fix: failed[0]?.[2] ?? '' };
}

interface Row {
  month: number;
  pay: number;
  interest: number;
  principal: number;
  balance: number;
}

function schedule(amount: number, rate: number, term: number, extra = 0): Row[] {
  const r = rate / 1200;
  const base = payment(amount, rate, term);
  const rows: Row[] = [];
  let balance = amount;
  for (let month = 1; month <= term && balance > 0.5; month++) {
    const interest = balance * r;
    const principal = Math.min(balance, base + extra - interest);
    balance -= principal;
    rows.push({ month, pay: principal + interest, interest, principal, balance: Math.max(0, balance) });
  }
  return rows;
}

const months = (n: number) => arCount(n, 'شهر واحد', 'شهرين', 'أشهر', 'شهراً');
const pct = (v: number) => `${fmt(v * 100, 1)}%`;
const rateText = (v: number) => `${fmt(v, 2)}%`;
const latinDigits = (v: string) => v.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0));

// installment n falls n months from today, capped at day 28 so no month is skipped
function dueDate(n: number) {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth() + n, Math.min(now.getDate(), 28));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const totals = (rows: Row[]) => rows.reduce((a, r) => ({ pay: a.pay + r.pay, principal: a.principal + r.principal, interest: a.interest + r.interest }), { pay: 0, principal: 0, interest: 0 });

type Tone = 'ok' | 'warn' | 'bad' | 'info';
function Status({ t, children }: { t: Tone; children: ReactNode }) {
  return <span className={x.status} data-tone={t}>{children}</span>;
}

/* Salary deduction strip: the whole salary, what is already taken, the new instalment and the sector cap. */
function DeductionStrip({ salary, obligations, installment, cap }: { salary: number; obligations: number; installment: number; cap: number }) {
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  const limit = salary * cap;
  const used = obligations + installment;
  const parts: [string, number][] = [
    ['old', Math.min(obligations, limit)],
    ['over', Math.max(0, obligations - limit)],
    ['new', Math.max(0, Math.min(used, limit) - obligations)],
    ['over', Math.max(0, used - Math.max(obligations, limit))],
  ];
  let filled = 0;
  const widths = parts.map(([kind, value]) => {
    const w = Math.min(clamp(value / salary), 1 - filled);
    filled += w;
    return { kind, w };
  });
  const over = used > limit;
  return (
    <figure className={x.strip}>
      <figcaption>
        <span>شريط الاستقطاع من راتب {sar(salary)}</span>
        <b data-over={over}>{pct(used / salary)}</b>
      </figcaption>
      <div className={x.stripTrack} role="img" aria-label={`الاستقطاع ${pct(used / salary)} من الراتب، وحد الاستقطاع ${pct(cap)}`}>
        <div className={x.stripBar}>
          {widths.map((p, i) => <i key={i} data-kind={p.kind} style={{ inlineSize: `${p.w * 100}%` }} />)}
        </div>
        <span className={x.stripTick} style={{ insetInlineStart: `${cap * 100}%` }} />
      </div>
      <p className={x.stripCap}>حد الاستقطاع {pct(cap)}، أي {sar(limit, 2)}</p>
      <ul className={x.stripKey}>
        <li data-kind="old"><span>التزامات قائمة</span><b>{sar(obligations)}</b></li>
        <li data-kind="new"><span>القسط الجديد</span><b>{sar(installment, 2)}</b></li>
        <li data-kind="rest"><span>المتبقي من الراتب</span><b>{sar(Math.max(0, salary - used), 2)}</b></li>
        {over && <li data-kind="over"><span>فوق الحد</span><b>{sar(used - limit, 2)}</b></li>}
      </ul>
    </figure>
  );
}

function UndoBar({ text, onUndo }: { text: string; onUndo: () => void }) {
  return (
    <div className={x.undo} role="status">
      <span>{text}</span>
      <button type="button" className={`${x.btn} ${x.sm}`} onClick={onUndo}>تراجع</button>
    </div>
  );
}

/* ───────── الرسم البياني ───────── */
const W = 640;
const H = 300;
const PAD = { l: 58, r: 14, t: 16, b: 30 };

function PayoffChart({ inputs, rate, extra, setExtra }: { inputs: Inputs; rate: number; extra: number; setExtra: (v: number) => void }) {
  const [at, setAt] = useState<number | null>(null);
  const base = schedule(inputs.amount, rate, inputs.term);
  const fast = schedule(inputs.amount, rate, inputs.term, extra);
  const month = Math.min(at ?? Math.round(inputs.term / 2), inputs.term);
  const px = (m: number) => PAD.l + (m / inputs.term) * (W - PAD.l - PAD.r);
  const py = (v: number) => PAD.t + (1 - v / inputs.amount) * (H - PAD.t - PAD.b);
  const line = (rows: Row[]) => `M${px(0)} ${py(inputs.amount)}` + rows.map((r) => ` L${px(r.month).toFixed(1)} ${py(r.balance).toFixed(1)}`).join('');
  const balanceAt = (rows: Row[]) => (month === 0 ? inputs.amount : (rows[month - 1]?.balance ?? 0));
  const interestSum = (rows: Row[]) => rows.reduce((a, r) => a + r.interest, 0);
  const saved = interestSum(base) - interestSum(fast);
  const paid = inputs.amount - balanceAt(fast);

  const scrub = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const vx = ((e.clientX - box.left) / box.width) * W;
    const m = Math.round(((vx - PAD.l) / (W - PAD.l - PAD.r)) * inputs.term);
    setAt(Math.max(0, Math.min(inputs.term, m)));
  };

  return (
    <section className={x.chartBox} aria-labelledby="tw-chart">
      <div className={x.chartHead}>
        <h2 id="tw-chart">منحنى السداد</h2>
        <ul className={x.legend}>
          <li><i className={x.keySolid} />الرصيد المتبقي</li>
          {extra > 0 && <li><i className={x.keyDash} />دون الدفعة الإضافية</li>}
        </ul>
      </div>
      <p className={x.readout} aria-live="polite">
        {month === 0 ? 'عند الصرف' : `بعد ${months(month)}`} يبقى {sar(balanceAt(fast))}، ويكون المسدد من الأصل {pct(paid / inputs.amount)}.
      </p>
      <svg
        className={x.chart}
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`الرصيد المتبقي بعد ${months(month)}: ${sar(balanceAt(fast))} من أصل ${sar(inputs.amount)}`}
        onPointerMove={scrub}
        onPointerDown={scrub}
      >
        {[0, 0.25, 0.5, 0.75, 1].map((f) => (
          <g key={f}>
            <line className={x.gridLine} x1={PAD.l} x2={W - PAD.r} y1={py(inputs.amount * f)} y2={py(inputs.amount * f)} />
            <text className={x.tick} x={PAD.l - 8} y={py(inputs.amount * f) + 4} textAnchor="end">
              {f === 0 ? '0' : `${fmt((inputs.amount * f) / 1000)}k`}
            </text>
          </g>
        ))}
        {Array.from({ length: Math.floor(inputs.term / 12) + 1 }, (_, y) => (
          <text key={y} className={x.tick} x={px(y * 12)} y={H - 8} textAnchor="middle">
            {y * 12}
          </text>
        ))}
        <path className={extra > 0 ? x.curveGhost : x.curve} d={line(base)} />
        {extra > 0 && <path className={x.curve} d={line(fast)} />}
        <line className={x.cursor} x1={px(month)} x2={px(month)} y1={PAD.t} y2={H - PAD.b} />
        <circle className={x.dot} cx={px(month)} cy={py(balanceAt(fast))} r={5} />
      </svg>
      <label className={x.scrubber}>
        <span>اختر الشهر</span>
        <input type="range" min={0} max={inputs.term} value={month} onChange={(e) => setAt(Number(e.target.value))} />
      </label>
      <div className={x.extra}>
        <label>
          <span>دفعة إضافية كل شهر <b>{sar(extra)}</b></span>
          <input type="range" min={0} max={3000} step={100} value={extra} onChange={(e) => setExtra(Number(e.target.value))} />
        </label>
        <p>
          {extra > 0
            ? `تنتهي بعد ${months(fast.length)} بدل ${months(base.length)}، والتوفير التقديري ${sar(saved)} قبل رسوم السداد المبكر.`
            : `المدة دون دفعة إضافية: ${months(base.length)}.`}
        </p>
      </div>
    </section>
  );
}

/* ───────── الحاسبة ───────── */
function Slider({ label, value, min, max, step, unit, onChange }: { label: string; value: number; min: number; max: number; step: number; unit: string; onChange: (v: number) => void }) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const typed = latinDigits(draft).replace(/[,٬\s]/g, '').replace('٫', '.');
    const n = Number(typed);
    if (typed && Number.isFinite(n)) onChange(Math.min(max, Math.max(min, Math.round(n))));
    setDraft(null);
  };
  return (
    <div className={x.slider}>
      <div>
        <label htmlFor={id}>{label}</label>
        <span className={x.typed}>
          <input
            id={id}
            inputMode="numeric"
            value={draft ?? fmt(value)}
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => e.key === 'Enter' && commit()}
          />
          <small>{unit}</small>
        </span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value} aria-label={label} aria-valuetext={`${fmt(value)} ${unit}`} onChange={(e) => { setDraft(null); onChange(Number(e.target.value)); }} />
    </div>
  );
}

type SetInputs = (patch: Partial<Inputs>) => void;

function SectorPick({ inputs, set }: { inputs: Inputs; set: SetInputs }) {
  return (
    <fieldset className={x.fieldset}>
      <legend>جهة العمل</legend>
      <div className={x.segmented}>
        {(Object.keys(SECTORS) as Sector[]).map((k) => (
          <button key={k} type="button" aria-pressed={inputs.sector === k} onClick={() => set({ sector: k })}>{SECTORS[k].label}</button>
        ))}
      </div>
    </fieldset>
  );
}

function Calculator({ inputs, set, lenders, go, href }: Nav & { inputs: Inputs; set: SetInputs; lenders: Lender[] }) {
  const [extra, setExtra] = useState(0);
  const quotes = lenders.map((l) => quote(l, inputs));
  const open = quotes.filter((q) => q.reasons.length === 0).sort((a, b) => a.total - b.total);
  const best = open[0];
  const shown = best ?? [...quotes].sort((a, b) => a.reasons.length - b.reasons.length || a.total - b.total)[0];
  return (
    <>
      <div className={x.intro}>
        <h1>حاسبة القسط</h1>
      </div>
      <div className={x.calcGrid}>
        <section className={x.panel} aria-label="بيانات التمويل">
          <Slider label="مبلغ التمويل" value={inputs.amount} min={10000} max={400000} step={500} unit="ر.س" onChange={(amount) => set({ amount })} />
          <Slider label="مدة السداد" value={inputs.term} min={12} max={60} step={6} unit="شهراً" onChange={(term) => set({ term })} />
          <Slider label="الراتب الشهري" value={inputs.salary} min={3000} max={50000} step={250} unit="ر.س" onChange={(salary) => set({ salary })} />
          <Slider label="التزامات شهرية قائمة" value={inputs.obligations} min={0} max={15000} step={10} unit="ر.س" onChange={(obligations) => set({ obligations })} />
          <SectorPick inputs={inputs} set={set} />
          <dl className={x.result}>
            <div className={x.main26}><dt>القسط الشهري</dt><dd>{sar(shown.monthly, 2)}</dd></div>
            <div><dt>الرسوم شاملة الضريبة</dt><dd>{sar(shown.fee, 2)}</dd></div>
            <div className={x.sum}><dt>الإجمالي</dt><dd>{sar(shown.total, 2)}</dd></div>
          </dl>
          <p className={x.note}>
            {best ? 'أوفر عرض متاح' : 'لا يوجد عرض متاح، الأرقام من'}: {shown.lender.name}، هامش ربح {rateText(shown.lender.rate)} متناقص.
          </p>
          {!best && <p className={x.warnText}>{shown.reasons[0]}. {shown.fix}</p>}
          <div className={x.row}>
            <Link className={x.primary} to={href('offers')} go={() => go('offers')}>
              قارن العروض ({open.length} متاحة)
            </Link>
            <Link className={x.btn} to={href('eligibility')} go={() => go('eligibility')}>
              فحص الأهلية
            </Link>
          </div>
        </section>
        <div className={x.work}>
          <div className={x.scroll} tabIndex={0} role="region" aria-label="القسط لدى كل جهة">
            <table className={x.mini}>
              <thead><tr><th>الجهة</th><th>الهامش</th><th>القسط</th><th>الإجمالي</th></tr></thead>
              <tbody>
                {quotes.map((q) => (
                  <tr key={q.lender.id} className={q.reasons.length ? x.unavailable : undefined} data-current={q === shown}>
                    <th scope="row">
                      <Link to={href('plan', q.lender.id)} go={() => go('plan', q.lender.id)}>{q.lender.name}</Link>
                      {q.reasons.length > 0 && <small>{q.reasons[0]}</small>}
                    </th>
                    <td><span className={x.num}>{rateText(q.lender.rate)}</span></td>
                    <td>{sar(q.monthly, 2)}</td>
                    <td className={q === best ? x.lowest : undefined}>{sar(q.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <DeductionStrip salary={inputs.salary} obligations={inputs.obligations} installment={shown.monthly} cap={SECTORS[inputs.sector].cap} />
          <PayoffChart inputs={inputs} rate={shown.lender.rate} extra={extra} setExtra={setExtra} />
        </div>
      </div>
    </>
  );
}

/* ───────── العروض ───────── */
type SortKey = 'total' | 'monthly' | 'rate' | 'apr' | 'days';
const SORTS: { id: SortKey; label: string }[] = [
  { id: 'total', label: 'الإجمالي' },
  { id: 'monthly', label: 'القسط' },
  { id: 'rate', label: 'الهامش' },
  { id: 'apr', label: 'معدل النسبة' },
  { id: 'days', label: 'سرعة الرد' },
];

function OfferForm({ onSave, onClose }: { onSave: (l: Lender) => void; onClose: () => void }) {
  const [f, setF] = useState({ name: '', rate: '', fee: '1', term: '60' });
  const [error, setError] = useState('');
  const put = (patch: Partial<typeof f>) => setF((v) => ({ ...v, ...patch }));
  const save = (e: FormEvent) => {
    e.preventDefault();
    const name = f.name.trim();
    const [rate, feePct, maxTerm] = [f.rate, f.fee, f.term].map((v) => (v.trim() ? Number(latinDigits(v).replace('٫', '.')) : NaN));
    if (name.length < 2) return setError('اكتب اسم البنك');
    if (!(rate >= 0.5 && rate <= 30)) return setError('هامش الربح السنوي بين 0.50% و 30%');
    if (!(feePct >= 0 && feePct <= 5)) return setError('الرسوم الإدارية بين 0% و 5%');
    if (!(Number.isInteger(maxTerm) && maxTerm >= 12 && maxTerm <= 60)) return setError('أطول مدة بين 12 و 60 شهراً');
    onSave({ id: `own-${uid()}`, name, rate, feePct, maxTerm, minSalary: 0, maxAmount: 0, days: 0, perk: `أطول مدة ${maxTerm} شهراً`, custom: true });
  };
  return (
    <Dialog title="أضف عرض بنكك" onClose={onClose}>
      <form className={x.offerForm} onSubmit={save} noValidate>
        <Field label="اسم البنك" value={f.name} onChange={(name) => put({ name })} />
        <Field label="هامش الربح السنوي %" value={f.rate} mode="decimal" onChange={(rate) => put({ rate })} />
        <Field label="الرسوم الإدارية % قبل الضريبة" value={f.fee} mode="decimal" onChange={(fee) => put({ fee })} />
        <Field label="أطول مدة بالأشهر" value={f.term} mode="numeric" onChange={(term) => put({ term })} />
        {error && <em className={x.error} role="alert">{error}</em>}
        <div className={x.row}>
          <button type="submit" className={x.primary}>أضف العرض</button>
          <button type="button" className={x.btn} onClick={onClose}>إغلاق</button>
        </div>
      </form>
    </Dialog>
  );
}

type Show = (text: string, tone?: 'ok' | 'err') => void;

function Offers({ inputs, lenders, setOwn, show, go, href }: Nav & { inputs: Inputs; lenders: Lender[]; setOwn: (patch: (all: Lender[]) => Lender[]) => void; show: Show }) {
  const [sort, setSort] = useState<SortKey>('total');
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [removed, setRemoved] = useState<Lender | null>(null);
  const val = (q: Quote) => (sort === 'rate' ? q.lender.rate : sort === 'days' ? q.lender.days || 99 : q[sort]);
  const all = lenders.map((l) => quote(l, inputs)).sort((a, b) => val(a) - val(b));
  const list = onlyOpen ? all.filter((q) => q.reasons.length === 0) : all;
  const closest = [...all].sort((a, b) => a.reasons.length - b.reasons.length || a.total - b.total)[0];
  const copy = () => {
    const text = [
      `مقارنة تمويل ${sar(inputs.amount)} على ${months(inputs.term)}`,
      ...list.map((q) => `${q.lender.name}: القسط ${sar(q.monthly, 2)}، الإجمالي ${sar(q.total, 2)}، معدل النسبة السنوي ${rateText(q.apr)}${q.reasons.length ? ' (غير متاح)' : ''}`),
    ].join('\n');
    Promise.resolve()
      .then(() => navigator.clipboard.writeText(text))
      .then(() => show('نُسخت المقارنة'), () => show('تعذر النسخ من هذا المتصفح', 'err'));
  };
  const lowest = Math.min(...all.filter((q) => q.reasons.length === 0).map((q) => q.total));
  const head = (id: SortKey, label: string) => (
    <th aria-sort={sort === id ? 'ascending' : undefined}>
      <button type="button" onClick={() => setSort(id)}>{label}</button>
    </th>
  );
  return (
    <>
      <div className={x.intro}>
        <h1>قارن العروض</h1>
        <p>
          المبلغ {sar(inputs.amount)} على {months(inputs.term)}، الراتب {sar(inputs.salary)}، الالتزامات {sar(inputs.obligations)}، جهة العمل: {SECTORS[inputs.sector].label}.{' '}
          <Link to={href('calc')} go={() => go('calc')}>عدّل القيم</Link>
        </p>
      </div>
      <div className={x.toolbar}>
        <label className={x.sortPick}>
          <span>الترتيب</span>
          <select className={x.input} value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
            {SORTS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>
        </label>
        <label className={x.check}>
          <input type="checkbox" checked={onlyOpen} onChange={(e) => setOnlyOpen(e.target.checked)} />
          المتاحة لي فقط
        </label>
        <div className={x.row}>
          <button type="button" className={x.primary} onClick={() => setAdding(true)}>أضف عرض بنكك</button>
          <button type="button" className={x.btn} onClick={copy} disabled={list.length === 0}>انسخ المقارنة</button>
        </div>
      </div>
      {removed && (
        <UndoBar text={`حُذف عرض ${removed.name}`} onUndo={() => { setOwn((o) => [...o, removed]); setRemoved(null); }} />
      )}
      {adding && <OfferForm onClose={() => setAdding(false)} onSave={(l) => { setOwn((o) => [...o, l]); setAdding(false); show(`أُضيف عرض ${l.name}`); }} />}
      {list.length === 0 ? (
        <div className={x.blank}>
          <p>لا يوجد عرض ينطبق على هذه القيم. {closest.reasons[0]}. {closest.fix}</p>
          <button type="button" className={x.btn} onClick={() => setOnlyOpen(false)}>اعرض كل العروض</button>
        </div>
      ) : (
        <div className={x.tableWrap} tabIndex={0} role="region" aria-label="جدول العروض">
          <table className={x.table}>
            <thead>
              <tr><th>الجهة</th>{head('rate', 'هامش الربح')}{head('apr', 'معدل النسبة السنوي')}{head('monthly', 'القسط الشهري')}{head('total', 'الإجمالي')}<th>تكلفة التمويل</th>{head('days', 'الرد')}<th>الحالة</th><th><span className={x.hidden}>إجراءات</span></th></tr>
            </thead>
            <tbody>
              {list.map((q) => (
                <tr key={q.lender.id} className={q.reasons.length ? x.unavailable : undefined}>
                  <td data-label="الجهة">
                    <span className={x.lender}>
                      <b>{q.lender.name} {q.lender.custom && <Status t="info">عرضك</Status>}</b>
                      {q.lender.perk && <small>{q.lender.perk}</small>}
                    </span>
                  </td>
                  <td data-label="هامش الربح"><span className={x.num}>{rateText(q.lender.rate)}</span></td>
                  <td data-label="معدل النسبة السنوي"><span className={x.num}>{rateText(q.apr)}</span></td>
                  <td data-label="القسط الشهري">{sar(q.monthly, 2)}</td>
                  <td data-label="الإجمالي" className={q.total === lowest && q.reasons.length === 0 ? x.lowest : undefined}>{sar(q.total)}</td>
                  <td data-label="تكلفة التمويل">{sar(q.cost)}</td>
                  <td data-label="الرد">{q.lender.custom ? 'غير محدد' : arCount(q.lender.days, 'يوم عمل', 'يوما عمل', 'أيام عمل', 'يوم عمل')}</td>
                  <td data-label="الحالة">
                    {q.reasons.length === 0 ? <Status t="ok">متاح</Status> : (
                      <span className={x.why}><Status t="warn">غير متاح</Status><small>{q.reasons.join('، ')}</small></span>
                    )}
                  </td>
                  <td className={x.actions}>
                    <Link className={x.textLink} to={href('plan', q.lender.id)} go={() => go('plan', q.lender.id)}>جدول السداد</Link>
                    {q.reasons.length === 0 && !q.lender.custom && (
                      <Link className={`${x.primary} ${x.sm}`} to={href('apply', q.lender.id)} go={() => go('apply', q.lender.id)}>جهّز الطلب</Link>
                    )}
                    {q.lender.custom && (
                      <button type="button" className={`${x.danger} ${x.sm}`} onClick={() => { setOwn((o) => o.filter((l) => l.id !== q.lender.id)); setRemoved(q.lender); }}>احذف</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className={x.note}>الإجمالي ومعدل النسبة السنوي يشملان الرسوم الإدارية وضريبتها 15%.</p>
    </>
  );
}

/* ───────── جدول السداد ───────── */
function Plan({ inputs, lender, lenders, go, href }: Nav & { inputs: Inputs; lender: Lender; lenders: Lender[] }) {
  const [year, setYear] = useState(1);
  const [extra, setExtra] = useState(0);
  const q = quote(lender, inputs);
  const rows = schedule(inputs.amount, lender.rate, inputs.term, extra);
  const years = Math.ceil(rows.length / 12);
  const current = Math.min(year, years);
  const inYear = totals(rows.slice((current - 1) * 12, current * 12));
  const all = totals(rows);
  const exportCsv = () => {
    const money = (n: number) => n.toFixed(2);
    const lines = [
      ['رقم القسط', 'تاريخ الاستحقاق', 'القسط', 'من الأصل', 'هامش الربح', 'المتبقي'],
      ...rows.map((r) => [r.month, dueDate(r.month), money(r.pay), money(r.principal), money(r.interest), money(r.balance)]),
      ['الإجمالي', '', money(all.pay), money(all.principal), money(all.interest), ''],
    ];
    const url = URL.createObjectURL(new Blob(['\uFEFF' + lines.map((l) => l.join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `tamweel-${lender.id}.csv`;
    a.click();
    // revoking in the same task can cancel the download in some browsers
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const totalRow = (label: string, t: typeof all, className: string) => (
    <tr className={className}>
      <th scope="row" colSpan={2}>{label}</th>
      <td>{sar(t.pay, 2)}</td>
      <td>{sar(t.principal, 2)}</td>
      <td>{sar(t.interest, 2)}</td>
      <td />
    </tr>
  );
  return (
    <>
      <div className={x.intro}>
        <h1>جدول السداد: {lender.name}</h1>
        <p>القسط {sar(q.monthly, 2)} على {months(inputs.term)}، هامش الربح {rateText(lender.rate)}، معدل النسبة السنوي {rateText(q.apr)}، رسوم إدارية شاملة الضريبة {sar(q.fee, 2)}، الإجمالي {sar(q.total, 2)}.</p>
      </div>
      <label className={x.pick}>
        <span>الجهة</span>
        <select className={x.input} value={lender.id} onChange={(e) => go('plan', e.target.value)}>
          {lenders.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </select>
      </label>
      <div className={x.toolbar}>
        <div className={x.segmented} role="group" aria-label="السنة">
          {Array.from({ length: years }, (_, i) => i + 1).map((y) => (
            <button key={y} type="button" aria-pressed={current === y} onClick={() => setYear(y)}>السنة {y}</button>
          ))}
        </div>
        <div className={x.row}>
          <button type="button" className={x.btn} onClick={exportCsv}>صدّر CSV</button>
          <button type="button" className={x.btn} onClick={() => window.print()}>اطبع</button>
          {q.reasons.length === 0 && !lender.custom && (
            <Link className={x.primary} to={href('apply', lender.id)} go={() => go('apply', lender.id)}>جهّز الطلب</Link>
          )}
        </div>
      </div>
      {q.reasons.length > 0 && <p className={x.warnText}>غير متاح: {q.reasons.join('، ')}</p>}
      <div className={x.scroll} tabIndex={0} role="region" aria-label="تفاصيل الأقساط">
        <table className={x.sched}>
          <thead><tr><th>الشهر</th><th>الاستحقاق</th><th>القسط</th><th>من الأصل</th><th>هامش الربح</th><th>المتبقي</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.month} className={Math.ceil(r.month / 12) === current ? undefined : x.offYear}>
                <td><span className={x.num}>{r.month}</span></td>
                <td>{gDate(dueDate(r.month), { day: 'numeric', month: 'short', year: 'numeric' })}</td>
                <td>{sar(r.pay, 2)}</td>
                <td>{sar(r.principal, 2)}</td>
                <td>{sar(r.interest, 2)}</td>
                <td>{sar(r.balance, 2)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            {totalRow(`إجمالي السنة ${current}`, inYear, x.yearTotal)}
            {totalRow('إجمالي الأقساط', all, x.allTotal)}
          </tfoot>
        </table>
      </div>
      {extra > 0 && <p className={x.note}>الجدول تقديري مع دفعة إضافية {sar(extra)} شهرياً، قبل رسوم السداد المبكر.</p>}
      <PayoffChart inputs={inputs} rate={lender.rate} extra={extra} setExtra={setExtra} />
    </>
  );
}

/* ───────── الأهلية ───────── */
function Eligibility({ inputs, set, lenders, go, href }: Nav & { inputs: Inputs; set: SetInputs; lenders: Lender[] }) {
  const cap = SECTORS[inputs.sector].cap;
  const room = Math.max(0, inputs.salary * cap - inputs.obligations);
  const best = LENDERS.filter((l) => inputs.salary >= l.minSalary).map((l) => {
    const r = l.rate / 1200;
    const term = Math.min(inputs.term, l.maxTerm);
    const max = Math.min(l.maxAmount, (room * (1 - Math.pow(1 + r, -term))) / r);
    return { l, term, max: Math.floor(max / 1000) * 1000 };
  }).sort((a, b) => b.max - a.max);
  // cheapest offer open to these inputs; when none is open, the lowest rate the salary qualifies for
  const open = lenders.map((l) => quote(l, inputs)).filter((q) => q.reasons.length === 0).sort((a, b) => a.total - b.total)[0]?.lender;
  const ref = open ?? [...(best.length ? best.map((b) => b.l) : LENDERS)].sort((a, b) => a.rate - b.rate)[0];
  const want = payment(inputs.amount, ref.rate, inputs.term);
  const lowest = Math.min(...LENDERS.map((l) => l.minSalary));
  const dbr = (inputs.obligations + want) / inputs.salary;
  const ok = dbr <= cap;
  const top = best[0]?.max ?? 0;
  return (
    <>
      <div className={x.intro}>
        <h1>فحص الأهلية</h1>
      </div>
      <div className={x.calcGrid}>
        <section className={x.panel} aria-label="بياناتك">
          <Slider label="الراتب الشهري" value={inputs.salary} min={3000} max={50000} step={250} unit="ر.س" onChange={(salary) => set({ salary })} />
          <Slider label="التزامات شهرية قائمة" value={inputs.obligations} min={0} max={15000} step={10} unit="ر.س" onChange={(obligations) => set({ obligations })} />
          <SectorPick inputs={inputs} set={set} />
        </section>
        <section className={x.verdict} aria-live="polite">
          <h2><Status t={ok ? 'ok' : 'bad'}>{ok ? 'ضمن الحد' : 'تجاوز الحد'}</Status></h2>
          <p>لمبلغ {sar(inputs.amount)} على {months(inputs.term)} بقسط {sar(want, 2)} بهامش {rateText(ref.rate)} ({ref.name}).</p>
          <DeductionStrip salary={inputs.salary} obligations={inputs.obligations} installment={want} cap={cap} />
          <dl className={x.facts}>
            <div><dt>المتاح لقسط جديد</dt><dd>{sar(room, 2)}</dd></div>
            <div><dt>أقصى مبلغ تقديري</dt><dd>{sar(top)}</dd></div>
            <div><dt>الجهة الأعلى سقفاً</dt><dd>{top > 0 ? best[0].l.name : 'لا توجد'}</dd></div>
          </dl>
          {top >= 10000 ? (
            <button
              type="button"
              className={x.primary}
              onClick={() => {
                set({ amount: Math.floor(Math.min(top, 400000) / 5000) * 5000, term: best[0].term });
                go('offers');
              }}
            >
              قارن بأقصى مبلغ
            </button>
          ) : (
            <p className={x.warnText}>
              {best.length === 0
                ? `الحد الأدنى للراتب ${sar(lowest)}.`
                : room <= 0
                  ? 'التزاماتك تبلغ حد الاستقطاع. خفّضها ثم أعد الفحص.'
                  : `المتاح للقسط ${sar(room, 2)} لا يكفي لأدنى مبلغ تمويل ${sar(10000)}.`}
            </p>
          )}
          <Link className={x.textLink} to={href('calc')} go={() => go('calc')}>العودة إلى الحاسبة</Link>
        </section>
      </div>
    </>
  );
}

/* ───────── الطلبات ───────── */
const STAGES = ['استلام الطلب', 'مراجعة المستندات', 'موافقة مبدئية', 'توقيع العقد', 'إيداع المبلغ'];

interface Request {
  ref: string;
  lenderId: string;
  amount: number;
  term: number;
  monthly: number;
  name: string;
  date: string;
  stage: number;
  cancelled?: boolean;
  /** Missing item the lender is waiting for. */
  note?: string;
}

const SEED = (): Request[] => {
  const seed = (ref: string, lenderId: string, rate: number, amount: number, term: number, name: string, age: number, stage: number, more?: Partial<Request>): Request => ({
    ref, lenderId, amount, term, monthly: payment(amount, rate, term), name, date: addDays(todayIso(), -age), stage, ...more,
  });
  return [
    seed('TMW-2612-0473', 'rukn', 5.62, 47500, 48, 'سلمان بن فهد العتيبي', 4, 1),
    seed('TMW-2611-0318', 'sahab', 4.89, 132750, 60, 'عبدالرحمن بن عبدالعزيز آل الشيخ', 23, 1, { note: 'ينقص تعريف بالراتب' }),
    seed('TMW-2610-0196', 'nakheel', 6.35, 28400, 24, 'نورة بنت سعد القحطاني', 57, 0, { cancelled: true }),
  ];
};

interface Form {
  name: string;
  mobile: string;
  nid: string;
  city: string;
  employer: string;
  tenure: string;
  agree: boolean;
}
const EMPTY: Form = { name: '', mobile: '', nid: '', city: '', employer: '', tenure: '', agree: false };
const CITIES = ['الرياض', 'جدة', 'الدمام', 'أبها', 'بريدة', 'تبوك'];
const STEPS = ['بياناتك', 'عملك', 'المراجعة'];

function validate(step: number, f: Form): Partial<Record<keyof Form, string>> {
  const e: Partial<Record<keyof Form, string>> = {};
  if (step === 0) {
    if (f.name.trim().split(/\s+/).length < 2) e.name = 'اكتب الاسم الأول واسم العائلة';
    if (!/^05\d{8}$/.test(f.mobile)) e.mobile = 'رقم الجوال 10 أرقام يبدأ بـ 05';
    if (!/^[12]\d{9}$/.test(f.nid)) e.nid = '10 أرقام تبدأ بـ 1 أو 2';
    if (!f.city) e.city = 'اختر المدينة';
  } else if (step === 1) {
    if (f.employer.trim().length < 2) e.employer = 'اكتب اسم جهة العمل';
    if (!(Number(f.tenure) >= 3)) e.tenure = 'أقل مدة خدمة 3 أشهر';
  } else if (!f.agree) {
    e.agree = 'وافق على الإقرار للمتابعة';
  }
  return e;
}

function Field({ label, error, value, onChange, type = 'text', mode }: { label: string; error?: string; value: string; onChange: (v: string) => void; type?: string; mode?: 'numeric' | 'tel' | 'decimal' }) {
  return (
    <label className={x.field}>
      <span>{label}</span>
      <input className={x.input} type={type} inputMode={mode} value={value} aria-invalid={!!error} onChange={(e) => onChange(mode ? latinDigits(e.target.value) : e.target.value)} />
      {error && <em className={x.error}>{error}</em>}
    </label>
  );
}

function Apply({ inputs, lender, onSubmit, go, href }: Nav & { inputs: Inputs; lender: Lender; onSubmit: (r: Request) => void }) {
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<Form>(EMPTY);
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const q = quote(lender, inputs);
  const errors = tried ? validate(step, form) : {};
  const put = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }));

  if (q.reasons.length > 0) {
    return (
      <div className={x.blank}>
        <h1>هذا العرض غير متاح لقيمك الحالية</h1>
        <p>{lender.name}: {q.reasons.join('، ')}.</p>
        <Link className={x.primary} to={href('offers')} go={() => go('offers')}>اختر عرضاً آخر</Link>
      </div>
    );
  }

  const next = (e: FormEvent) => {
    e.preventDefault();
    if (Object.keys(validate(step, form)).length) {
      setTried(true);
      return;
    }
    setTried(false);
    if (step < 2) {
      setStep(step + 1);
      return;
    }
    run(() => {
      onSubmit({ ref: `TMW-${todayIso().slice(2, 4)}${todayIso().slice(5, 7)}-${String(Math.floor(Math.random() * 10000)).padStart(4, '0')}`, lenderId: lender.id, amount: inputs.amount, term: inputs.term, monthly: q.monthly, name: form.name.trim(), date: todayIso(), stage: 0 });
    }, 900);
  };

  return (
    <div className={x.wizard}>
      <div className={x.intro}>
        <h1>طلب تمويل من {lender.name}</h1>
        <p>{sar(inputs.amount)} على {months(inputs.term)} بقسط {sar(q.monthly, 2)}.</p>
      </div>
      <p className={x.step} aria-live="polite">الخطوة {step + 1} من {STEPS.length}: {STEPS[step]}</p>
      <form className={x.form} onSubmit={next} noValidate>
        {step === 0 && (
          <div className={x.fields}>
            <Field label="الاسم الكامل" value={form.name} error={errors.name} onChange={(name) => put({ name })} />
            <Field label="رقم الجوال" value={form.mobile} mode="tel" error={errors.mobile} onChange={(mobile) => put({ mobile })} />
            <Field label="رقم الهوية" value={form.nid} mode="numeric" error={errors.nid} onChange={(nid) => put({ nid })} />
            <label className={x.field}>
              <span>المدينة</span>
              <select className={x.input} value={form.city} aria-invalid={!!errors.city} onChange={(e) => put({ city: e.target.value })}>
                <option value="">اختر</option>
                {CITIES.map((c) => <option key={c}>{c}</option>)}
              </select>
              {errors.city && <em className={x.error}>{errors.city}</em>}
            </label>
          </div>
        )}
        {step === 1 && (
          <div className={x.fields}>
            <Field label="جهة العمل" value={form.employer} error={errors.employer} onChange={(employer) => put({ employer })} />
            <Field label="مدة الخدمة بالأشهر" mode="numeric" value={form.tenure} error={errors.tenure} onChange={(tenure) => put({ tenure })} />
          </div>
        )}
        {step === 2 && (
          <>
            <dl className={x.facts}>
              <div><dt>الاسم</dt><dd>{form.name}</dd></div>
              <div><dt>الجوال</dt><dd className={x.num}>{form.mobile}</dd></div>
              <div><dt>المدينة</dt><dd>{form.city}</dd></div>
              <div><dt>جهة العمل</dt><dd>{form.employer}</dd></div>
              <div><dt>إجمالي السداد</dt><dd>{sar(q.total)}</dd></div>
            </dl>
            <DeductionStrip salary={inputs.salary} obligations={inputs.obligations} installment={q.monthly} cap={SECTORS[inputs.sector].cap} />
            <label className={x.check}>
              <input type="checkbox" checked={form.agree} onChange={(e) => put({ agree: e.target.checked })} />
              أقر بصحة البيانات المدخلة
            </label>
            {errors.agree && <em className={x.error}>{errors.agree}</em>}
          </>
        )}
        <div className={x.spread}>
          {step > 0 ? (
            <button type="button" className={x.btn} onClick={() => { setTried(false); setStep(step - 1); }} disabled={pending}>
              السابق
            </button>
          ) : (
            <Link className={x.btn} to={href('offers')} go={() => go('offers')}>إلغاء</Link>
          )}
          <button type="submit" className={x.primary} disabled={pending}>
            {pending ? 'جارٍ الحفظ' : step === 2 ? 'احفظ الطلب' : 'التالي'}
          </button>
        </div>
      </form>
    </div>
  );
}

function Requests({ list, onCancel, onRemove, onRestore, go, href }: Nav & { list: Request[]; onCancel: (ref: string) => void; onRemove: (ref: string) => void; onRestore: (r: Request, index: number) => void }) {
  const [asking, setAsking] = useState<string | null>(null);
  const [removed, setRemoved] = useState<{ request: Request; index: number } | null>(null);
  return (
    <>
      <div className={x.intro}>
        <h1>طلباتي</h1>
      </div>
      {removed && <UndoBar text={`حُذف الطلب ${removed.request.ref}`} onUndo={() => { onRestore(removed.request, removed.index); setRemoved(null); }} />}
      {list.length === 0 ? (
        <div className={x.blank}>
          <p>لا توجد طلبات بعد.</p>
          <Link className={x.primary} to={href('offers')} go={() => go('offers')}>قارن العروض</Link>
        </div>
      ) : (
        <ul className={x.requests}>
          {list.map((r) => {
            const done = r.stage === STAGES.length - 1;
            const state: [Tone, string] = r.cancelled ? ['bad', 'ملغى'] : done ? ['ok', 'مكتمل'] : ['info', STAGES[r.stage]];
            return (
              <li key={r.ref} className={x.request}>
                <div className={x.spread}>
                  <h2>{LENDERS.find((l) => l.id === r.lenderId)?.name}</h2>
                  <div className={x.tags}>
                    {r.note && !r.cancelled && daysBetween(r.date, todayIso()) > 14 && <Status t="bad">متأخر</Status>}
                    <Status t={state[0]}>{state[1]}</Status>
                  </div>
                </div>
                <p>{sar(r.amount)} على {months(r.term)}، القسط {sar(r.monthly, 2)}</p>
                <small>طلب <span className={x.ref}>{r.ref}</span> باسم {r.name}، {gDate(r.date)}</small>
                {r.note && !r.cancelled && <p className={x.warnText}>{r.note}</p>}
                {!r.cancelled && (
                  <details className={x.track}>
                    <summary>مراحل الطلب</summary>
                    <ol>
                      {STAGES.map((label, i) => (
                        <li key={label} data-state={i < r.stage || done ? 'done' : i === r.stage ? 'now' : 'next'} aria-current={i === r.stage ? 'step' : undefined}>
                          <span>{label}</span>
                          <small>{i === 0 ? gDate(r.date) : i < r.stage || done ? 'تمت' : i === r.stage ? 'الحالية' : 'لم تبدأ'}</small>
                        </li>
                      ))}
                    </ol>
                  </details>
                )}
                {!r.cancelled && !done && (
                  <div className={x.row}>
                    <button type="button" className={`${x.danger} ${x.sm}`} onClick={() => setAsking(r.ref)}>إلغاء الطلب</button>
                  </div>
                )}
                {r.cancelled && (
                  <div className={x.row}>
                    <button type="button" className={`${x.danger} ${x.sm}`} onClick={() => { setRemoved({ request: r, index: list.indexOf(r) }); onRemove(r.ref); }}>احذف</button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {asking && (
        <Dialog title="إلغاء الطلب" onClose={() => setAsking(null)}>
          <p>سيتوقف الطلب {asking} ولا يمكن استئنافه.</p>
          <div className={x.row}>
            <button type="button" className={x.btn} onClick={() => setAsking(null)}>أبقِ الطلب</button>
            <button type="button" className={x.danger} onClick={() => { onCancel(asking); setAsking(null); }}>ألغِ الطلب</button>
          </div>
        </Dialog>
      )}
    </>
  );
}

/* ───────── التطبيق ───────── */
const NAV: { id: Page; label: string }[] = [
  { id: 'calc', label: 'الحاسبة' },
  { id: 'offers', label: 'العروض' },
  { id: 'plan', label: 'جدول السداد' },
  { id: 'eligibility', label: 'الأهلية' },
  { id: 'requests', label: 'طلباتي' },
];
const TITLES: Record<Page, string> = { calc: 'الحاسبة', offers: 'العروض', plan: 'جدول السداد', eligibility: 'الأهلية', apply: 'طلب جديد', requests: 'طلباتي' };

export default function Tamweel() {
  const { page, param, go, href } = useRoute('tamweel', PAGES, PAGES[0]);
  const [inputs, setInputs] = usePersisted<Inputs>('tamweel:inputs-v2', START);
  const [requests, setRequests] = usePersisted<Request[]>('tamweel:requests-v2', SEED);
  const [own, setOwn] = usePersisted<Lender[]>('tamweel:own', []);
  const lenders = [...LENDERS, ...own];
  const active = requests.filter((r) => !r.cancelled).length;
  const [toast, show] = useToast();
  useTitle(`${TITLES[page]} | تمويل`);
  useStartBlank(() => {
    // the visitor's own offers and requests stay
    const seeded = new Set(SEED().map((r) => r.ref));
    setRequests((all) => all.filter((r) => !seeded.has(r.ref)));
  });
  const set: SetInputs = (patch) => setInputs((v) => ({ ...v, ...patch }));
  const nav = { go, href };

  const cheapest = lenders.map((l) => quote(l, inputs)).sort((a, b) => a.reasons.length - b.reasons.length || a.total - b.total)[0].lender;
  const lender = param ? lenders.find((l) => l.id === param) : cheapest;
  const needsLender = page === 'plan' || page === 'apply';

  return (
    <div className={x.theme}>
      <header className={x.header}>
        <Link className={x.brand} to={href('calc')} go={() => go('calc')}>
          تمويل
        </Link>
        <nav aria-label="أقسام الموقع">
          {NAV.map((n) => (
            <Link key={n.id} current={page === n.id} to={href(n.id)} go={() => go(n.id)}>
              {n.label}
              {n.id === 'requests' && active > 0 && <span className={x.num}>({active})</span>}
            </Link>
          ))}
        </nav>
      </header>
      <main className={x.main} key={`${page}/${param}`}>
        {needsLender && !lender ? (
          <div className={x.blank}>
            <h1>لم نجد هذه الجهة</h1>
            <Link className={x.primary} to={href('offers')} go={() => go('offers')}>عرض كل الجهات</Link>
          </div>
        ) : page === 'calc' ? (
          <Calculator inputs={inputs} set={set} lenders={lenders} {...nav} />
        ) : page === 'offers' ? (
          <Offers inputs={inputs} lenders={lenders} setOwn={setOwn} show={show} {...nav} />
        ) : page === 'plan' && lender ? (
          <Plan inputs={inputs} lender={lender} lenders={lenders} {...nav} />
        ) : page === 'eligibility' ? (
          <Eligibility inputs={inputs} set={set} lenders={lenders} {...nav} />
        ) : page === 'apply' && lender ? (
          <Apply
            inputs={inputs}
            lender={lender}
            {...nav}
            onSubmit={(r) => {
              setRequests((all) => [r, ...all]);
              show(`حُفظ الطلب ${r.ref}`);
              go('requests');
            }}
          />
        ) : (
          <Requests
            list={requests}
            {...nav}
            onCancel={(ref) => {
              setRequests((all) => all.map((r) => (r.ref === ref ? { ...r, cancelled: true } : r)));
              show('أُلغي الطلب');
            }}
            onRemove={(ref) => setRequests((all) => all.filter((r) => r.ref !== ref))}
            onRestore={(item, index) => setRequests((all) => [...all.slice(0, index), item, ...all.slice(index)])}
          />
        )}
      </main>
      <footer className={x.footer}>الأسعار إرشادية، وليست نصيحة مالية</footer>
      <Toast toast={toast} />
    </div>
  );
}
