import '@fontsource/cairo/400.css';
import '@fontsource/cairo/600.css';
import '@fontsource/cairo/700.css';
import '@fontsource/reem-kufi/600.css';
import x from './tamweel.module.css';
import { useState, type FormEvent, type PointerEvent } from 'react';
import { arCount, gDate, sar, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, fmt, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, s, Tag, Toast, type Tone } from '../ui';

const PAGES = ['calc', 'offers', 'plan', 'eligibility', 'apply', 'requests'] as const;
type Page = (typeof PAGES)[number];
type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;
interface Nav {
  go: Go;
  href: Href;
}

type Sector = 'gov' | 'private' | 'retired';
const SECTORS: Record<Sector, { label: string; cap: number }> = {
  gov: { label: 'حكومي', cap: 0.33 },
  private: { label: 'خاص', cap: 0.33 },
  retired: { label: 'متقاعد', cap: 0.25 },
};

interface Inputs {
  amount: number;
  term: number;
  salary: number;
  obligations: number;
  sector: Sector;
}
const START: Inputs = { amount: 120000, term: 48, salary: 14000, obligations: 900, sector: 'private' };

interface Lender {
  id: string;
  name: string;
  mark: string;
  rate: number;
  feePct: number;
  minSalary: number;
  maxAmount: number;
  maxTerm: number;
  days: number;
  perk: string;
}

const LENDERS: Lender[] = [
  { id: 'sahab', name: 'سحاب للتمويل', mark: 'س', rate: 4.9, feePct: 1, minSalary: 9000, maxAmount: 300000, maxTerm: 60, days: 3, perk: 'تأجيل قسط واحد كل سنة' },
  { id: 'rukn', name: 'ركن المال', mark: 'ر', rate: 5.6, feePct: 0.5, minSalary: 5000, maxAmount: 250000, maxTerm: 60, days: 2, perk: 'رسوم إدارية منخفضة' },
  { id: 'nakheel', name: 'نخيل الائتمانية', mark: 'ن', rate: 6.2, feePct: 0, minSalary: 4000, maxAmount: 180000, maxTerm: 48, days: 1, perk: 'بلا رسوم إدارية' },
  { id: 'manara', name: 'منارة الخليج', mark: 'م', rate: 4.4, feePct: 1, minSalary: 15000, maxAmount: 400000, maxTerm: 60, days: 5, perk: 'أقل هامش للرواتب المرتفعة' },
  { id: 'wadi', name: 'وادي التمويل', mark: 'و', rate: 7.1, feePct: 0.75, minSalary: 3000, maxAmount: 100000, maxTerm: 36, days: 1, perk: 'يقبل الرواتب من 3,000' },
];

interface Quote {
  lender: Lender;
  monthly: number;
  fee: number;
  total: number;
  cost: number;
  dbr: number;
  reasons: string[];
}

const payment = (p: number, rate: number, n: number) => {
  const r = rate / 1200;
  return (p * r) / (1 - Math.pow(1 + r, -n));
};

function quote(lender: Lender, i: Inputs): Quote {
  const monthly = payment(i.amount, lender.rate, i.term);
  const fee = Math.min(5000, (i.amount * lender.feePct) / 100) * 1.15;
  const total = monthly * i.term + fee;
  const dbr = (monthly + i.obligations) / i.salary;
  const reasons: string[] = [];
  if (i.salary < lender.minSalary) reasons.push(`أدنى راتب ${sar(lender.minSalary)}`);
  if (i.amount > lender.maxAmount) reasons.push(`أعلى مبلغ ${sar(lender.maxAmount)}`);
  if (i.term > lender.maxTerm) reasons.push(`أطول مدة ${lender.maxTerm} شهراً`);
  if (dbr > SECTORS[i.sector].cap) reasons.push('القسط يتجاوز حد الاستقطاع');
  return { lender, monthly, fee, total, cost: total - i.amount, dbr, reasons };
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

const months = (n: number) => arCount(n, 'شهر واحد', 'شهران', 'أشهر', 'شهراً');
const pct = (v: number) => `${fmt(v * 100, 1)}%`;

/* ───────── الرسم البياني ───────── */
const W = 640;
const H = 300;
const PAD = { l: 58, r: 14, t: 16, b: 30 };

function PayoffChart({ inputs, rate }: { inputs: Inputs; rate: number }) {
  const [extra, setExtra] = useState(0);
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
    <section className={x.chartCard} aria-labelledby="tw-chart">
      <div className={x.chartHead}>
        <h2 id="tw-chart">منحنى السداد</h2>
        <ul className={x.legend}>
          <li><i className={x.keySolid} />الرصيد المتبقي</li>
          {extra > 0 && <li><i className={x.keyDash} />مع الدفعة الإضافية</li>}
        </ul>
      </div>
      <dl className={x.readout} aria-live="polite">
        <div><dt>الشهر</dt><dd className={s.num}>{month}</dd></div>
        <div><dt>المتبقي</dt><dd>{sar(balanceAt(fast))}</dd></div>
        <div><dt>سُدد من الأصل</dt><dd className={s.num}>{pct(paid / inputs.amount)}</dd></div>
      </dl>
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
        <path className={x.area} d={`${line(fast)} L${px(fast.length)} ${py(0)} L${px(0)} ${py(0)} Z`} />
        <path className={extra > 0 ? x.curveGhost : x.curve} d={line(base)} pathLength={extra > 0 ? undefined : 1} />
        {extra > 0 && <path className={x.curveFast} d={line(fast)} />}
        <line className={x.cursor} x1={px(month)} x2={px(month)} y1={PAD.t} y2={H - PAD.b} />
        <circle className={x.dot} cx={px(month)} cy={py(balanceAt(fast))} r={7} />
      </svg>
      <label className={x.scrubber}>
        <span>حرّك على المنحنى أو استخدم المؤشر لاختيار الشهر</span>
        <input type="range" min={0} max={inputs.term} value={month} onChange={(e) => setAt(Number(e.target.value))} />
      </label>
      <div className={x.extra}>
        <label>
          <span>دفعة إضافية كل شهر <b>{sar(extra)}</b></span>
          <input type="range" min={0} max={3000} step={100} value={extra} onChange={(e) => setExtra(Number(e.target.value))} />
        </label>
        <p>
          {extra > 0
            ? `تنتهي بعد ${months(fast.length)} بدل ${months(base.length)}، وتوفر تقريباً ${sar(saved)} من تكلفة التمويل.`
            : 'جرّب إضافة مبلغ لترى كم شهراً يختصر من المدة.'}
        </p>
      </div>
    </section>
  );
}

/* ───────── الحاسبة ───────── */
function Slider({ label, value, min, max, step, show, onChange }: { label: string; value: number; min: number; max: number; step: number; show: string; onChange: (v: number) => void }) {
  return (
    <label className={x.slider}>
      <span>
        {label}
        <b>{show}</b>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} aria-valuetext={show} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}

type SetInputs = (patch: Partial<Inputs>) => void;

function Calculator({ inputs, set, go, href }: Nav & { inputs: Inputs; set: SetInputs }) {
  const quotes = LENDERS.map((l) => quote(l, inputs));
  const open = quotes.filter((q) => q.reasons.length === 0).sort((a, b) => a.total - b.total);
  const best = open[0];
  const shown = best ?? [...quotes].sort((a, b) => a.total - b.total)[0];
  return (
    <>
      <div className={x.intro}>
        <h1>اعرف قسطك قبل أن توقّع</h1>
        <p>غيّر المبلغ والمدة والراتب، وقارن خمس جهات تمويل افتراضية على منحنى سداد واحد.</p>
      </div>
      <div className={x.calcGrid}>
        <section className={x.panel} aria-label="بيانات التمويل">
          <Slider label="مبلغ التمويل" value={inputs.amount} min={10000} max={400000} step={5000} show={sar(inputs.amount)} onChange={(amount) => set({ amount })} />
          <Slider label="مدة السداد" value={inputs.term} min={12} max={60} step={6} show={months(inputs.term)} onChange={(term) => set({ term })} />
          <Slider label="الراتب الشهري" value={inputs.salary} min={3000} max={50000} step={500} show={sar(inputs.salary)} onChange={(salary) => set({ salary })} />
          <div className={x.result}>
            <span>{best ? 'القسط الشهري لأوفر عرض متاح' : 'لا يوجد عرض متاح بهذه القيم'}</span>
            <strong>{sar(shown.monthly)}</strong>
            <small>
              {shown.lender.name}، هامش {shown.lender.rate}% متناقص، إجمالي {sar(shown.total)}
            </small>
            {!best && <small className={x.warnText}>{shown.reasons[0]}. قلّل المبلغ أو أطل المدة.</small>}
          </div>
          <div className={s.row}>
            <Link className={s.btnPrimary} to={href('offers')} go={() => go('offers')}>
              قارن العروض ({open.length} متاحة)
            </Link>
            <Link className={s.btn} to={href('eligibility')} go={() => go('eligibility')}>
              افحص أهليتك
            </Link>
          </div>
        </section>
        <PayoffChart inputs={inputs} rate={shown.lender.rate} />
      </div>
    </>
  );
}

/* ───────── العروض ───────── */
type SortKey = 'total' | 'monthly' | 'rate' | 'days';
const SORTS: { id: SortKey; label: string }[] = [
  { id: 'total', label: 'الإجمالي' },
  { id: 'monthly', label: 'القسط' },
  { id: 'rate', label: 'الهامش' },
  { id: 'days', label: 'سرعة الرد' },
];

function Offers({ inputs, go, href }: Nav & { inputs: Inputs }) {
  const [sort, setSort] = useState<SortKey>('total');
  const [onlyOpen, setOnlyOpen] = useState(false);
  const val = (q: Quote) => (sort === 'rate' ? q.lender.rate : sort === 'days' ? q.lender.days : q[sort]);
  const all = LENDERS.map((l) => quote(l, inputs)).sort((a, b) => val(a) - val(b));
  const list = onlyOpen ? all.filter((q) => q.reasons.length === 0) : all;
  const worst = Math.max(...all.map((q) => q.cost));
  return (
    <>
      <div className={x.intro}>
        <h1>قارن العروض</h1>
        <p>
          لمبلغ {sar(inputs.amount)} على {months(inputs.term)} وراتب {sar(inputs.salary)}.{' '}
          <Link to={href('calc')} go={() => go('calc')}>عدّل القيم</Link>
        </p>
      </div>
      <div className={x.toolbar}>
        <div className={s.segmented} role="group" aria-label="ترتيب العروض">
          {SORTS.map((o) => (
            <button key={o.id} type="button" aria-pressed={sort === o.id} onClick={() => setSort(o.id)}>{o.label}</button>
          ))}
        </div>
        <label className={x.check}>
          <input type="checkbox" checked={onlyOpen} onChange={(e) => setOnlyOpen(e.target.checked)} />
          المتاحة لي فقط
        </label>
      </div>
      {list.length === 0 ? (
        <div className={x.blank}>
          <p>لا يوجد عرض ينطبق على هذه القيم. قلّل المبلغ أو أطل المدة.</p>
          <button type="button" className={s.btn} onClick={() => setOnlyOpen(false)}>اعرض كل العروض</button>
        </div>
      ) : (
        <div className={x.tableWrap}>
          <table className={x.table}>
            <thead>
              <tr><th>الجهة</th><th>الهامش السنوي</th><th>القسط الشهري</th><th>الإجمالي</th><th>تكلفة التمويل</th><th>الحالة</th><th><span className={x.hidden}>إجراءات</span></th></tr>
            </thead>
            <tbody>
              {list.map((q) => (
                <tr key={q.lender.id}>
                  <td data-label="الجهة">
                    <span className={x.lender}>
                      <i aria-hidden="true">{q.lender.mark}</i>
                      <span><b>{q.lender.name}</b><small>{q.lender.perk}</small></span>
                    </span>
                  </td>
                  <td data-label="الهامش السنوي"><span className={s.num}>{q.lender.rate}%</span></td>
                  <td data-label="القسط الشهري"><b>{sar(q.monthly)}</b></td>
                  <td data-label="الإجمالي">{sar(q.total)}</td>
                  <td data-label="تكلفة التمويل">
                    <span className={x.cost}>{sar(q.cost)}<i style={{ inlineSize: `${(q.cost / worst) * 100}%` }} /></span>
                  </td>
                  <td data-label="الحالة">
                    {q.reasons.length === 0 ? <Tag t="ok">متاح</Tag> : (
                      <span className={x.why}><Tag t="warn">غير متاح</Tag><small>{q.reasons.join('، ')}</small></span>
                    )}
                  </td>
                  <td className={x.actions}>
                    <Link className={`${s.btn} ${s.sm}`} to={href('plan', q.lender.id)} go={() => go('plan', q.lender.id)}>جدول السداد</Link>
                    {q.reasons.length === 0 && (
                      <Link className={`${s.btnPrimary} ${s.sm}`} to={href('apply', q.lender.id)} go={() => go('apply', q.lender.id)}>قدّم الطلب</Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className={x.note}>الأرقام للعرض التوضيحي فقط. الإجمالي يشمل الرسوم الإدارية وضريبتها 15%.</p>
    </>
  );
}

/* ───────── جدول السداد ───────── */
function Plan({ inputs, lender, go, href }: Nav & { inputs: Inputs; lender: Lender }) {
  const [year, setYear] = useState(1);
  const q = quote(lender, inputs);
  const rows = schedule(inputs.amount, lender.rate, inputs.term);
  const years = Math.ceil(rows.length / 12);
  const current = Math.min(year, years);
  const slice = rows.slice((current - 1) * 12, current * 12);
  return (
    <>
      <div className={x.intro}>
        <h1>جدول السداد: {lender.name}</h1>
        <p>قسط {sar(q.monthly)} على {months(inputs.term)}، رسوم إدارية شاملة الضريبة {sar(q.fee)}، وإجمالي {sar(q.total)}.</p>
      </div>
      <div className={x.lenderPick} role="group" aria-label="اختر الجهة">
        {LENDERS.map((l) => (
          <Link key={l.id} className={x.chip} current={l.id === lender.id} to={href('plan', l.id)} go={() => go('plan', l.id)}>{l.name}</Link>
        ))}
      </div>
      <PayoffChart inputs={inputs} rate={lender.rate} />
      <div className={x.toolbar}>
        <div className={s.segmented} role="group" aria-label="السنة">
          {Array.from({ length: years }, (_, i) => i + 1).map((y) => (
            <button key={y} type="button" aria-pressed={current === y} onClick={() => setYear(y)}>السنة {y}</button>
          ))}
        </div>
        {q.reasons.length === 0 ? (
          <Link className={s.btnPrimary} to={href('apply', lender.id)} go={() => go('apply', lender.id)}>قدّم على هذا العرض</Link>
        ) : (
          <span className={x.warnText}>غير متاح: {q.reasons.join('، ')}</span>
        )}
      </div>
      <div className={x.scroll} tabIndex={0} role="region" aria-label="تفاصيل الأقساط">
        <table className={x.sched}>
          <thead><tr><th>الشهر</th><th>القسط</th><th>من الأصل</th><th>هامش الربح</th><th>المتبقي</th><th>تركيبة القسط</th></tr></thead>
          <tbody>
            {slice.map((r) => (
              <tr key={r.month}>
                <td><span className={s.num}>{r.month}</span></td>
                <td>{sar(r.pay)}</td>
                <td>{sar(r.principal)}</td>
                <td>{sar(r.interest)}</td>
                <td>{sar(r.balance)}</td>
                <td>
                  <span className={x.mix} role="img" aria-label={`الأصل ${pct(r.principal / r.pay)}`}>
                    <i style={{ inlineSize: `${(r.principal / r.pay) * 100}%` }} />
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

/* ───────── الأهلية ───────── */
function Eligibility({ inputs, set, go, href }: Nav & { inputs: Inputs; set: SetInputs }) {
  const cap = SECTORS[inputs.sector].cap;
  const room = Math.max(0, inputs.salary * cap - inputs.obligations);
  const best = LENDERS.filter((l) => inputs.salary >= l.minSalary).map((l) => {
    const r = l.rate / 1200;
    const term = Math.min(inputs.term, l.maxTerm);
    const max = Math.min(l.maxAmount, (room * (1 - Math.pow(1 + r, -term))) / r);
    return { l, term, max: Math.floor(max / 1000) * 1000 };
  }).sort((a, b) => b.max - a.max);
  const want = payment(inputs.amount, 5.6, inputs.term);
  const dbr = (inputs.obligations + want) / inputs.salary;
  const ok = dbr <= cap;
  const top = best[0]?.max ?? 0;
  return (
    <>
      <div className={x.intro}>
        <h1>هل أنت مؤهل؟</h1>
        <p>نقيس نسبة التزاماتك الشهرية مع القسط الجديد إلى راتبك.</p>
      </div>
      <div className={x.calcGrid}>
        <section className={x.panel} aria-label="بياناتك">
          <Slider label="الراتب الشهري" value={inputs.salary} min={3000} max={50000} step={500} show={sar(inputs.salary)} onChange={(salary) => set({ salary })} />
          <Slider label="التزامات شهرية قائمة" value={inputs.obligations} min={0} max={15000} step={100} show={sar(inputs.obligations)} onChange={(obligations) => set({ obligations })} />
          <fieldset className={x.fieldset}>
            <legend>جهة العمل</legend>
            <div className={s.segmented}>
              {(Object.keys(SECTORS) as Sector[]).map((k) => (
                <button key={k} type="button" aria-pressed={inputs.sector === k} onClick={() => set({ sector: k })}>{SECTORS[k].label}</button>
              ))}
            </div>
          </fieldset>
        </section>
        <section className={x.verdict} aria-live="polite">
          <Tag t={ok ? 'ok' : 'bad'}>{ok ? 'ضمن الحد' : 'تجاوز الحد'}</Tag>
          <strong className={s.num}>{pct(dbr)}</strong>
          <p>نسبة الاستقطاع لمبلغ {sar(inputs.amount)} بقسط تقديري {sar(want)}. الحد التوضيحي لفئتك {pct(cap)}.</p>
          <div className={x.gauge} role="img" aria-label={`نسبة الاستقطاع ${pct(dbr)} من حد ${pct(cap)}`}>
            <i data-over={!ok} style={{ inlineSize: `${Math.min(100, (dbr / 0.6) * 100)}%` }} />
            <b style={{ insetInlineStart: `${(cap / 0.6) * 100}%` }} />
          </div>
          <dl className={x.facts}>
            <div><dt>المتاح لقسط جديد</dt><dd>{sar(room)}</dd></div>
            <div><dt>أقصى مبلغ تقديري</dt><dd>{sar(top)}</dd></div>
            <div><dt>الجهة الأعلى سقفاً</dt><dd>{top > 0 ? best[0].l.name : 'لا توجد'}</dd></div>
          </dl>
          {top >= 10000 ? (
            <button
              type="button"
              className={s.btnPrimary}
              onClick={() => {
                set({ amount: Math.floor(Math.min(top, 400000) / 5000) * 5000, term: best[0].term });
                go('offers');
              }}
            >
              استخدم أقصى مبلغ وقارن
            </button>
          ) : (
            <p className={x.warnText}>التزاماتك لا تترك مجالاً لقسط جديد. خفّضها ثم أعد الفحص.</p>
          )}
          <Link to={href('calc')} go={() => go('calc')}>العودة إلى الحاسبة</Link>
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
}

const SEED = (): Request[] => [
  { ref: 'TM-40318', lenderId: 'rukn', amount: 60000, term: 36, monthly: payment(60000, 5.6, 36), name: 'سلمان العتيبي', date: addDays(todayIso(), -3), stage: 1 },
];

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
    if (!/^[12]\d{9}$/.test(f.nid)) e.nid = '10 أرقام تبدأ بـ 1 أو 2 (استخدم رقماً وهمياً)';
    if (!f.city) e.city = 'اختر المدينة';
  } else if (step === 1) {
    if (f.employer.trim().length < 2) e.employer = 'اكتب اسم جهة العمل';
    if (!(Number(f.tenure) >= 3)) e.tenure = 'أقل مدة خدمة 3 أشهر';
  } else if (!f.agree) {
    e.agree = 'وافق على الإقرار للمتابعة';
  }
  return e;
}

function Field({ label, error, value, onChange, type = 'text', mode }: { label: string; error?: string; value: string; onChange: (v: string) => void; type?: string; mode?: 'numeric' | 'tel' }) {
  return (
    <label className={s.field}>
      <span>{label}</span>
      <input className={s.input} type={type} inputMode={mode} value={value} aria-invalid={!!error} onChange={(e) => onChange(e.target.value)} />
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
        <Link className={s.btnPrimary} to={href('offers')} go={() => go('offers')}>اختر عرضاً آخر</Link>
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
      onSubmit({ ref: `TM-${uid().toUpperCase().slice(0, 5)}`, lenderId: lender.id, amount: inputs.amount, term: inputs.term, monthly: q.monthly, name: form.name.trim(), date: todayIso(), stage: 0 });
    }, 900);
  };

  return (
    <div className={x.wizard}>
      <div className={x.intro}>
        <h1>طلب تمويل من {lender.name}</h1>
        <p>{sar(inputs.amount)} على {months(inputs.term)} بقسط {sar(q.monthly)}. هذا نموذج تجريبي، لا تدخل بيانات حقيقية.</p>
      </div>
      <ol className={x.steps}>
        {STEPS.map((label, i) => (
          <li key={label} data-state={i < step ? 'done' : i === step ? 'now' : 'next'} aria-current={i === step ? 'step' : undefined}>
            <b>{i < step ? <Icon name="check" size={14} /> : i + 1}</b>
            {label}
          </li>
        ))}
      </ol>
      <form className={x.panel} onSubmit={next} noValidate>
        {step === 0 && (
          <div className={x.fields}>
            <Field label="الاسم الكامل" value={form.name} error={errors.name} onChange={(name) => put({ name })} />
            <Field label="رقم الجوال" value={form.mobile} mode="tel" error={errors.mobile} onChange={(mobile) => put({ mobile })} />
            <Field label="رقم الهوية" value={form.nid} mode="numeric" error={errors.nid} onChange={(nid) => put({ nid })} />
            <label className={s.field}>
              <span>المدينة</span>
              <select className={s.input} value={form.city} aria-invalid={!!errors.city} onChange={(e) => put({ city: e.target.value })}>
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
            <Field label="مدة الخدمة بالأشهر" type="number" mode="numeric" value={form.tenure} error={errors.tenure} onChange={(tenure) => put({ tenure })} />
          </div>
        )}
        {step === 2 && (
          <>
            <dl className={x.facts}>
              <div><dt>الاسم</dt><dd>{form.name}</dd></div>
              <div><dt>الجوال</dt><dd className={s.num}>{form.mobile}</dd></div>
              <div><dt>المدينة</dt><dd>{form.city}</dd></div>
              <div><dt>جهة العمل</dt><dd>{form.employer}</dd></div>
              <div><dt>نسبة الاستقطاع</dt><dd className={s.num}>{pct(q.dbr)}</dd></div>
              <div><dt>إجمالي السداد</dt><dd>{sar(q.total)}</dd></div>
            </dl>
            <label className={x.check}>
              <input type="checkbox" checked={form.agree} onChange={(e) => put({ agree: e.target.checked })} />
              أقر بأن البيانات تجريبية وصحيحة لأغراض العرض
            </label>
            {errors.agree && <em className={x.error}>{errors.agree}</em>}
          </>
        )}
        <div className={s.spread}>
          {step > 0 ? (
            <button type="button" className={s.btn} onClick={() => { setTried(false); setStep(step - 1); }} disabled={pending}>
              <Icon name="arrowR" size={16} /> السابق
            </button>
          ) : (
            <Link className={s.btn} to={href('offers')} go={() => go('offers')}>إلغاء</Link>
          )}
          <button type="submit" className={s.btnPrimary} disabled={pending}>
            {pending ? 'جارٍ الإرسال' : step === 2 ? 'أرسل الطلب' : 'التالي'}
          </button>
        </div>
      </form>
    </div>
  );
}

function Requests({ list, onAdvance, onCancel, go, href }: Nav & { list: Request[]; onAdvance: (ref: string) => void; onCancel: (ref: string) => void }) {
  const [asking, setAsking] = useState<string | null>(null);
  return (
    <>
      <div className={x.intro}>
        <h1>طلباتي</h1>
        <p>تابع مرحلة كل طلب. زر المحاكاة ينقل الطلب إلى المرحلة التالية.</p>
      </div>
      {list.length === 0 ? (
        <div className={x.blank}>
          <p>لا توجد طلبات بعد.</p>
          <Link className={s.btnPrimary} to={href('offers')} go={() => go('offers')}>اختر عرضاً وقدّم</Link>
        </div>
      ) : (
        <ul className={x.requests}>
          {list.map((r) => {
            const done = r.stage === STAGES.length - 1;
            const state: [Tone, string] = r.cancelled ? ['bad', 'ملغى'] : done ? ['ok', 'مكتمل'] : ['info', STAGES[r.stage]];
            return (
              <li key={r.ref} className={x.request}>
                <div className={s.spread}>
                  <div>
                    <h2>{LENDERS.find((l) => l.id === r.lenderId)?.name}</h2>
                    <small>طلب <span className={s.num}>{r.ref}</span> باسم {r.name}، {gDate(r.date)}</small>
                  </div>
                  <Tag t={state[0]}>{state[1]}</Tag>
                </div>
                <p>{sar(r.amount)} على {months(r.term)}، القسط {sar(r.monthly)}</p>
                {!r.cancelled && (
                  <ol className={x.track}>
                    {STAGES.map((label, i) => (
                      <li key={label} data-state={i < r.stage || done ? 'done' : i === r.stage ? 'now' : 'next'} aria-current={i === r.stage ? 'step' : undefined}>
                        {label}
                        <span className={x.hidden}>{i < r.stage || done ? '، تمت' : i === r.stage ? '، الحالية' : '، لم تبدأ'}</span>
                      </li>
                    ))}
                  </ol>
                )}
                {!r.cancelled && !done && (
                  <div className={s.row}>
                    <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => onAdvance(r.ref)}>محاكاة المرحلة التالية</button>
                    <button type="button" className={`${s.btnDanger} ${s.sm}`} onClick={() => setAsking(r.ref)}>إلغاء الطلب</button>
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
          <div className={s.row}>
            <button type="button" className={s.btn} onClick={() => setAsking(null)}>تراجع</button>
            <button type="button" className={s.btnDanger} onClick={() => { onCancel(asking); setAsking(null); }}>نعم، ألغِ الطلب</button>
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
  const [inputs, setInputs] = usePersisted<Inputs>('tamweel:inputs', START);
  const [requests, setRequests] = usePersisted<Request[]>('tamweel:requests', SEED);
  const [toast, show] = useToast();
  useTitle(`${TITLES[page]} — تمويل`);
  const set: SetInputs = (patch) => setInputs((v) => ({ ...v, ...patch }));
  const nav = { go, href };

  const cheapest = LENDERS.map((l) => quote(l, inputs)).sort((a, b) => a.reasons.length - b.reasons.length || a.total - b.total)[0].lender;
  const lender = param ? LENDERS.find((l) => l.id === param) : cheapest;
  const needsLender = page === 'plan' || page === 'apply';

  const update = (ref: string, patch: (r: Request) => Request) => setRequests((all) => all.map((r) => (r.ref === ref ? patch(r) : r)));

  return (
    <div className={x.theme}>
      <header className={x.header}>
        <Link className={x.brand} to={href('calc')} go={() => go('calc')}>
          <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true">
            <rect width="30" height="30" rx="9" />
            <path d="M7 8c3 9 8 13 16 14" />
            <circle cx="23" cy="22" r="3" />
          </svg>
          تمويل
        </Link>
        <nav aria-label="أقسام الموقع">
          {NAV.map((n) => (
            <Link key={n.id} current={page === n.id} to={href(n.id)} go={() => go(n.id)}>
              {n.label}
              {n.id === 'requests' && requests.length > 0 && <b className={s.num}>{requests.length}</b>}
            </Link>
          ))}
        </nav>
      </header>
      <main className={x.main} key={`${page}/${param}`}>
        {needsLender && !lender ? (
          <div className={x.blank}>
            <h1>لم نجد هذه الجهة</h1>
            <Link className={s.btnPrimary} to={href('offers')} go={() => go('offers')}>عرض كل الجهات</Link>
          </div>
        ) : page === 'calc' ? (
          <Calculator inputs={inputs} set={set} {...nav} />
        ) : page === 'offers' ? (
          <Offers inputs={inputs} {...nav} />
        ) : page === 'plan' && lender ? (
          <Plan inputs={inputs} lender={lender} {...nav} />
        ) : page === 'eligibility' ? (
          <Eligibility inputs={inputs} set={set} {...nav} />
        ) : page === 'apply' && lender ? (
          <Apply
            inputs={inputs}
            lender={lender}
            {...nav}
            onSubmit={(r) => {
              setRequests((all) => [r, ...all]);
              show(`أرسلنا الطلب ${r.ref}`);
              go('requests');
            }}
          />
        ) : (
          <Requests
            list={requests}
            {...nav}
            onAdvance={(ref) => {
              update(ref, (r) => ({ ...r, stage: Math.min(STAGES.length - 1, r.stage + 1) }));
              show('انتقل الطلب إلى المرحلة التالية');
            }}
            onCancel={(ref) => {
              update(ref, (r) => ({ ...r, cancelled: true }));
              show('أُلغي الطلب');
            }}
          />
        )}
      </main>
      <footer className={x.footer}>تمويل موقع مقارنة تجريبي. الجهات والأسعار والحدود كلها افتراضية وليست نصيحة مالية.</footer>
      <Toast toast={toast} />
    </div>
  );
}
