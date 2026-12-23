import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/500.css';
import '@fontsource/tajawal/700.css';
import '@fontsource/tajawal/800.css';
import '@fontsource/reem-kufi/700.css';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import x from './nisab.module.css';
import { Empty, PhoneStage, Sheet, TabBar, arCount, gDate, hijri, sar, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, daysBetween, fmt, todayIso, uid, useCountUp, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';

const PAGES = ['scale', 'assets', 'result', 'year', 'log'] as const;
type Page = (typeof PAGES)[number];

const RATE = 0.025;
const GOLD_GRAMS = 85;
const SILVER_GRAMS = 595;
/* approximate length of a lunar year in days */
const LUNAR_YEAR = 354;

type Group = 'cash' | 'metals' | 'stocks' | 'trade' | 'receivables' | 'debts';
type Metal = 'gold' | 'silver';
type ToastFn = (text: string, tone?: 'ok' | 'err') => void;

interface Entry {
  id: string;
  group: Group;
  name: string;
  amount: number;
  metal?: Metal;
  grams?: number;
  karat?: number;
  units?: number;
  price?: number;
  counted?: boolean;
}
interface Prices {
  gold: number;
  silver: number;
  basis: Metal;
}
interface Payment {
  id: string;
  date: string;
  amount: number;
  to: string;
  method: string;
  note: string;
  cycle: string;
}

const STEPS: { id: Group; label: string; title: string; hint: string; icon: IconName; example: string }[] = [
  { id: 'cash', label: 'النقد', title: 'ما معك من نقد', hint: 'الرصيد في الحسابات والنقد المحفوظ في البيت.', icon: 'money', example: 'حساب التوفير' },
  { id: 'metals', label: 'الذهب والفضة', title: 'الذهب والفضة بالوزن', hint: 'أدخل الوزن بالغرام والعيار، ويحسب التطبيق القيمة من سعر الغرام.', icon: 'award', example: 'سبيكة ادخار' },
  { id: 'stocks', label: 'الأسهم', title: 'الأسهم والصناديق', hint: 'عدد الوحدات وسعر الوحدة يوم الحساب.', icon: 'chart', example: 'صندوق أسهم محلي' },
  { id: 'trade', label: 'البضاعة', title: 'بضاعة معدة للبيع', hint: 'قيمة المخزون بسعر البيع يوم الحساب.', icon: 'briefcase', example: 'مخزون متجر العطور' },
  { id: 'receivables', label: 'الديون لك', title: 'مبالغ لك عند الآخرين', hint: 'علّم على ما تتوقع سداده حتى يدخل في الحساب.', icon: 'inbox', example: 'سلفة لصديق' },
  { id: 'debts', label: 'الديون عليك', title: 'ديون عليك حان سدادها', hint: 'تُخصم من المجموع. أدخل المستحق قريبا فقط.', icon: 'receipt', example: 'قسط مستحق' },
];

const KARATS: Record<Metal, { value: number; label: string }[]> = {
  gold: [
    { value: 24, label: 'عيار 24' },
    { value: 22, label: 'عيار 22' },
    { value: 21, label: 'عيار 21' },
    { value: 18, label: 'عيار 18' },
  ],
  silver: [
    { value: 999, label: 'نقاء 999' },
    { value: 925, label: 'نقاء 925' },
  ],
};

const METHODS = ['تحويل بنكي', 'نقدا', 'عبر جهة خيرية'];

const SEED_PRICES: Prices = { gold: 420, silver: 4.2, basis: 'gold' };

const SEED_ENTRIES: Entry[] = [
  { id: 'c1', group: 'cash', name: 'حساب التوفير', amount: 38500 },
  { id: 'c2', group: 'cash', name: 'نقد في البيت', amount: 2200 },
  { id: 'm1', group: 'metals', name: 'سبيكة ادخار', amount: 0, metal: 'gold', grams: 20, karat: 24 },
  { id: 'm2', group: 'metals', name: 'طقم فضة', amount: 0, metal: 'silver', grams: 310, karat: 925 },
  { id: 's1', group: 'stocks', name: 'صندوق أسهم محلي', amount: 0, units: 420, price: 27.5 },
  { id: 'r1', group: 'receivables', name: 'سلفة لفهد العتيبي', amount: 4000, counted: true },
  { id: 'r2', group: 'receivables', name: 'مبلغ متعثر من مشروع قديم', amount: 6000, counted: false },
  { id: 'd1', group: 'debts', name: 'قسط السيارة المستحق', amount: 2350 },
];

const seedStart = () => addDays(todayIso(), -312);

function seedPayments(): Payment[] {
  const start = seedStart();
  const prev = addDays(start, -LUNAR_YEAR);
  return [
    { id: 'p-103', date: addDays(todayIso(), -40), amount: 500, to: 'أسرة متعففة في الحي', method: 'نقدا', note: 'دفعة معجلة من زكاة هذا الحول', cycle: start },
    { id: 'p-102', date: addDays(start, -3), amount: 1200, to: 'جمعية كفالة الأسر', method: 'تحويل بنكي', note: 'الدفعة الثانية', cycle: prev },
    { id: 'p-101', date: addDays(start, -18), amount: 800, to: 'سلمان القحطاني', method: 'تحويل بنكي', note: '', cycle: prev },
  ];
}

/* ───────── calculation ───────── */
function valueOf(e: Entry, p: Prices) {
  if (e.group === 'metals') {
    const karat = e.karat ?? 0;
    return e.metal === 'silver' ? (e.grams ?? 0) * (karat / 999) * p.silver : (e.grams ?? 0) * (karat / 24) * p.gold;
  }
  if (e.group === 'stocks') return (e.units ?? 0) * (e.price ?? 0);
  if (e.group === 'receivables' && !e.counted) return 0;
  return e.amount;
}

function calc(entries: Entry[], p: Prices) {
  const groups = STEPS.map((st) => ({
    ...st,
    total: entries.filter((e) => e.group === st.id).reduce((a, e) => a + valueOf(e, p), 0),
  }));
  const debts = groups.find((g) => g.id === 'debts')?.total ?? 0;
  const assets = groups.reduce((a, g) => (g.id === 'debts' ? a : a + g.total), 0);
  const net = Math.max(0, assets - debts);
  const nisab = p.basis === 'gold' ? GOLD_GRAMS * p.gold : SILVER_GRAMS * p.silver;
  const reached = net >= nisab && net > 0;
  const zakat = reached ? Math.round(net * RATE * 100) / 100 : 0;
  return { groups, assets, debts, net, nisab, reached, zakat };
}
type Calc = ReturnType<typeof calc>;

const money = (n: number) => sar(n, Number.isInteger(n) ? 0 : 2);
const full = (iso: string) => gDate(iso, { day: 'numeric', month: 'long', year: 'numeric' });
const basisText = (b: Metal) => (b === 'gold' ? `${GOLD_GRAMS} غرام ذهب` : `${SILVER_GRAMS} غرام فضة`);
const daysText = (n: number) => arCount(n, 'يوم واحد', 'يومان', 'أيام', 'يوما');

/** Accepts Latin or Arabic digits; returns NaN for anything else. */
function toNumber(raw: string) {
  const clean = raw
    .trim()
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
    .replace(/٫/g, '.')
    .replace(/[,٬]/g, '');
  return /^\d+(\.\d+)?$/.test(clean) ? Number(clean) : NaN;
}

/* ───────── small pieces ───────── */
function Head({ title, sub, children }: { title: string; sub: string; children?: ReactNode }) {
  return (
    <header className={x.head}>
      <div>
        <h1>{title}</h1>
        <p>{sub}</p>
      </div>
      {children}
    </header>
  );
}

function Field({ label, value, onChange, error, numeric, placeholder }: { label: string; value: string; onChange: (v: string) => void; error?: string; numeric?: boolean; placeholder?: string }) {
  return (
    <label className={s.field}>
      <span>{label}</span>
      <input
        className={s.input}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        inputMode={numeric ? 'decimal' : undefined}
        placeholder={placeholder}
        aria-invalid={error ? true : undefined}
      />
      {error && (
        <small className={x.error} role="alert">
          {error}
        </small>
      )}
    </label>
  );
}

function BalanceScale({ net, nisab }: { net: number; nisab: number }) {
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSettled(true), 120);
    return () => clearTimeout(t);
  }, []);
  const ratio = nisab > 0 ? net / nisab : 0;
  const angle = settled ? Math.max(-13, Math.min(13, (ratio - 1) * 13)) : 0;
  const rad = (angle * Math.PI) / 180;
  const dx = 112 * Math.cos(rad);
  const dy = 112 * Math.sin(rad);
  const coins = net > 0 ? Math.max(1, Math.min(9, Math.round(ratio * 3))) : 0;
  const state = net >= nisab && net > 0 ? 'مالك بلغ النصاب' : 'مالك أقل من النصاب';
  return (
    <svg className={x.scale} viewBox="0 0 340 214" role="img" aria-label={`ميزان: ${state}. صافي المال ${fmt(net)} ريال مقابل نصاب ${fmt(nisab)} ريال`}>
      <path className={x.stand} d="M170 46V190M128 200h84M142 190h56" />
      <g className={x.beam} style={{ transform: `rotate(${angle}deg)` }}>
        <path d="M58 46H282" />
        <circle cx="58" cy="46" r="5" />
        <circle cx="282" cy="46" r="5" />
      </g>
      <circle className={x.pivot} cx="170" cy="46" r="10" />
      {/* right pan: the visitor's wealth */}
      <g className={x.pan} style={{ transform: `translate(${170 + dx}px, ${46 + dy}px)` }}>
        <path className={x.chain} d="M0 0-38 80M0 0 38 80" />
        {Array.from({ length: coins }, (_, i) => {
          const row = i < 4 ? 0 : i < 7 ? 1 : 2;
          const col = row === 0 ? i - 1.5 : row === 1 ? i - 5 : i - 7.5;
          return <ellipse key={i} className={x.coin} cx={col * 16} cy={75 - row * 9} rx="9" ry="5" />;
        })}
        <path className={x.dish} d="M-46 80h92q-8 22-46 22t-46-22z" />
      </g>
      {/* left pan: the threshold weight */}
      <g className={x.pan} style={{ transform: `translate(${170 - dx}px, ${46 - dy}px)` }}>
        <path className={x.chain} d="M0 0-38 80M0 0 38 80" />
        <path className={x.weight} d="M-13 58h26l7 22h-40zM-5 58v-6h10v6" />
        <path className={x.dish} d="M-46 80h92q-8 22-46 22t-46-22z" />
      </g>
    </svg>
  );
}

/* ───────── pages ───────── */
function ScalePage({ result, prices, setPrices, start, paid, href, go, toast }: { result: Calc; prices: Prices; setPrices: (p: Prices) => void; start: string; paid: number; href: (p: Page, q?: string) => string; go: (p: Page, q?: string) => void; toast: ToastFn }) {
  const [editing, setEditing] = useState(false);
  const net = useCountUp(result.net, 600);
  const left = daysBetween(todayIso(), addDays(start, LUNAR_YEAR));
  const gap = Math.abs(result.net - result.nisab);
  return (
    <>
      <section className={x.hero}>
        <Head title="نصاب" sub="ميزان مالك مقابل النصاب" />
        <BalanceScale net={result.net} nisab={result.nisab} />
        <div className={x.pans}>
          <div>
            <span>صافي مالك</span>
            <strong className={s.num}>{fmt(Math.round(net))}</strong> ر.س
          </div>
          <div>
            <span>النصاب ({basisText(prices.basis)})</span>
            <strong className={s.num}>{fmt(Math.round(result.nisab))}</strong> ر.س
          </div>
        </div>
        <p className={x.verdict}>
          <Icon name={result.reached ? 'check' : 'minus'} />
          {result.reached ? `بلغ مالك النصاب وزاد عليه ${money(Math.round(gap))}` : `ينقص مالك عن النصاب ${money(Math.round(gap))}`}
        </p>
      </section>

      <div className={x.body}>
        <section className={x.card}>
          <div className={x.split}>
            <div>
              <h2>{result.reached ? 'زكاتك التقديرية' : 'لا زكاة في هذا التقدير'}</h2>
              <p className={x.big}>{money(result.zakat)}</p>
              <p className={x.muted}>{paid > 0 ? `دفعت منها ${money(paid)}` : 'لم تسجل أي دفعة لهذا الحول'}</p>
            </div>
            <div className={x.days}>
              <strong className={s.num}>{Math.max(0, left)}</strong>
              <span>{left > 0 ? 'يوما على الحول' : 'حال الحول'}</span>
            </div>
          </div>
          <div className={x.actions}>
            <Link to={href('assets', 'cash')} go={() => go('assets', 'cash')} className={s.btnPrimary}>
              حدّث أموالي
            </Link>
            <Link to={href('result')} go={() => go('result')} className={s.btn}>
              تفصيل الحساب
            </Link>
          </div>
        </section>

        <section className={x.card}>
          <div className={x.split}>
            <h2>سعر الغرام ومعيار النصاب</h2>
            <button type="button" className={s.btn} onClick={() => setEditing(true)}>
              <Icon name="edit" /> تعديل
            </button>
          </div>
          <dl className={x.rows}>
            <div>
              <dt>ذهب عيار 24</dt>
              <dd>{sar(prices.gold, 2)}</dd>
            </div>
            <div>
              <dt>فضة نقية</dt>
              <dd>{sar(prices.silver, 2)}</dd>
            </div>
          </dl>
          <p className={x.muted}>أسعار افتراضية تعدلها بنفسك، وليست أسعارا مباشرة من السوق.</p>
        </section>

        <p className={x.note}>
          <Icon name="alert" />
          تطبيق تعليمي تقديري وليس فتوى. في المسائل المختلف فيها راجع جهة شرعية موثوقة.
        </p>
      </div>
      {editing && (
        <PriceSheet
          prices={prices}
          onClose={() => setEditing(false)}
          onSave={(p) => {
            setPrices(p);
            setEditing(false);
            toast('حُدّث السعر وأُعيد وزن الميزان');
          }}
        />
      )}
    </>
  );
}

function PriceSheet({ prices, onClose, onSave }: { prices: Prices; onClose: () => void; onSave: (p: Prices) => void }) {
  const [gold, setGold] = useState(String(prices.gold));
  const [silver, setSilver] = useState(String(prices.silver));
  const [basis, setBasis] = useState<Metal>(prices.basis);
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const g = toNumber(gold);
  const v = toNumber(silver);
  const goldError = g > 0 && g <= 5000 ? '' : 'أدخل سعرا بين 1 و5,000 ريال';
  const silverError = v > 0 && v <= 200 ? '' : 'أدخل سعرا أكبر من صفر ولا يتجاوز 200 ريال';
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (goldError || silverError) return;
    run(() => onSave({ gold: g, silver: v, basis }), 500);
  };
  return (
    <Sheet title="سعر الغرام ومعيار النصاب" onClose={onClose}>
      <form className={x.form} onSubmit={submit} noValidate>
        <Field label="غرام الذهب عيار 24 (ر.س)" value={gold} onChange={setGold} numeric error={tried ? goldError : ''} />
        <Field label="غرام الفضة (ر.س)" value={silver} onChange={setSilver} numeric error={tried ? silverError : ''} />
        <fieldset className={x.choices}>
          <legend>قارن مالي بنصاب</legend>
          {(['gold', 'silver'] as const).map((m) => (
            <button key={m} type="button" aria-pressed={basis === m} onClick={() => setBasis(m)}>
              {basis === m && <Icon name="check" />}
              {m === 'gold' ? 'الذهب' : 'الفضة'}
            </button>
          ))}
        </fieldset>
        <button type="submit" className={s.btnPrimary} disabled={pending}>
          {pending ? 'جار الحفظ…' : 'احفظ السعر'}
        </button>
      </form>
    </Sheet>
  );
}

function AssetsPage({ step, entries, setEntries, prices, result, href, go }: { step: Group; entries: Entry[]; setEntries: (fn: (list: Entry[]) => Entry[]) => void; prices: Prices; result: Calc; href: (p: Page, q?: string) => string; go: (p: Page, q?: string) => void }) {
  const index = STEPS.findIndex((st) => st.id === step);
  const info = STEPS[index];
  const list = entries.filter((e) => e.group === step);
  const [removed, setRemoved] = useState<Entry | null>(null);
  const prev = STEPS[index - 1];
  const next = STEPS[index + 1];
  return (
    <div className={x.body}>
      <Head title={info.title} sub={info.hint} />
      <nav className={x.steps} aria-label="خطوات إدخال المال">
        {STEPS.map((st, i) => (
          <Link key={st.id} to={href('assets', st.id)} go={() => go('assets', st.id)} current={st.id === step} className={x.step}>
            <span>{i + 1}</span>
            {st.label}
          </Link>
        ))}
      </nav>

      {list.length === 0 ? (
        <Empty icon={info.icon} title="لا يوجد شيء هنا بعد" hint="أضف أول بند من النموذج أدناه، أو انتقل للخطوة التالية إن لم ينطبق عليك." />
      ) : (
        <ul className={x.list}>
          {list.map((e) => (
            <li key={e.id} className={x.item}>
              <div>
                <strong>{e.name}</strong>
                {e.group === 'metals' && (
                  <small>
                    {e.metal === 'gold' ? 'ذهب' : 'فضة'}، {fmt(e.grams ?? 0, Number.isInteger(e.grams) ? 0 : 2)} غرام، {e.metal === 'gold' ? 'عيار' : 'نقاء'} {e.karat}
                  </small>
                )}
                {e.group === 'stocks' && (
                  <small>
                    {fmt(e.units ?? 0)} وحدة بسعر {sar(e.price ?? 0, 2)}
                  </small>
                )}
                {e.group === 'receivables' && (
                  <label className={x.check}>
                    <input type="checkbox" checked={!!e.counted} onChange={() => setEntries((all) => all.map((o) => (o.id === e.id ? { ...o, counted: !o.counted } : o)))} />
                    {e.counted ? 'محتسب' : 'غير محتسب'}
                  </label>
                )}
              </div>
              <b className={x.value}>{money(Math.round(e.group === 'receivables' ? e.amount : valueOf(e, prices)))}</b>
              <button
                type="button"
                className={x.iconBtn}
                aria-label={`حذف ${e.name}`}
                onClick={() => {
                  setRemoved(e);
                  setEntries((all) => all.filter((o) => o.id !== e.id));
                }}
              >
                <Icon name="trash" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {removed && removed.group === step && (
        <div className={x.undo} role="status">
          <span>حُذف «{removed.name}»</span>
          <button
            type="button"
            className={s.btn}
            onClick={() => {
              setEntries((all) => [...all, removed]);
              setRemoved(null);
            }}
          >
            تراجع
          </button>
        </div>
      )}

      <AddEntry key={step} group={step} example={info.example} prices={prices} onAdd={(e) => setEntries((all) => [...all, e])} />

      <footer className={x.foot}>
        <div className={x.running}>
          <span>صافي المال حتى الآن</span>
          <strong>{money(Math.round(result.net))}</strong>
        </div>
        <div className={x.actions}>
          {prev && (
            <Link to={href('assets', prev.id)} go={() => go('assets', prev.id)} className={s.btn}>
              <Icon name="arrowR" /> السابق
            </Link>
          )}
          {next ? (
            <Link to={href('assets', next.id)} go={() => go('assets', next.id)} className={s.btnPrimary}>
              التالي: {next.label} <Icon name="arrowL" />
            </Link>
          ) : (
            <Link to={href('result')} go={() => go('result')} className={s.btnPrimary}>
              اعرض النتيجة <Icon name="arrowL" />
            </Link>
          )}
        </div>
      </footer>
    </div>
  );
}

function AddEntry({ group, example, prices, onAdd }: { group: Group; example: string; prices: Prices; onAdd: (e: Entry) => void }) {
  const [name, setName] = useState('');
  const [first, setFirst] = useState('');
  const [second, setSecond] = useState('');
  const [metal, setMetal] = useState<Metal>('gold');
  const [karat, setKarat] = useState(21);
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const a = toNumber(first);
  const b = toNumber(second);
  const nameError = name.trim() ? '' : 'اكتب اسما يميز هذا البند';
  const firstError = a > 0 && a <= 1e9 ? '' : 'أدخل رقما أكبر من صفر';
  const secondError = group !== 'stocks' || (b > 0 && b <= 1e6) ? '' : 'أدخل سعر الوحدة';
  const draft: Entry = {
    id: 'draft',
    group,
    name: name.trim(),
    amount: group === 'metals' || group === 'stocks' ? 0 : a || 0,
    ...(group === 'metals' ? { metal, karat, grams: a || 0 } : {}),
    ...(group === 'stocks' ? { units: a || 0, price: b || 0 } : {}),
    ...(group === 'receivables' ? { counted: true } : {}),
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (nameError || firstError || secondError) return;
    run(() => {
      onAdd({ ...draft, id: uid() });
      setName('');
      setFirst('');
      setSecond('');
      setTried(false);
    }, 350);
  };
  const preview = valueOf(draft, prices);
  return (
    <form className={`${x.card} ${x.form}`} onSubmit={submit} noValidate>
      <h2>أضف بندا</h2>
      {group === 'metals' && (
        <fieldset className={x.choices}>
          <legend>المعدن</legend>
          {(['gold', 'silver'] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={metal === m}
              onClick={() => {
                setMetal(m);
                setKarat(m === 'gold' ? 21 : 925);
              }}
            >
              {metal === m && <Icon name="check" />}
              {m === 'gold' ? 'ذهب' : 'فضة'}
            </button>
          ))}
        </fieldset>
      )}
      <Field label="الاسم" value={name} onChange={setName} placeholder={`مثلا: ${example}`} error={tried ? nameError : ''} />
      <div className={x.pair}>
        <Field label={group === 'metals' ? 'الوزن بالغرام' : group === 'stocks' ? 'عدد الوحدات' : 'المبلغ (ر.س)'} value={first} onChange={setFirst} numeric error={tried ? firstError : ''} />
        {group === 'stocks' && <Field label="سعر الوحدة (ر.س)" value={second} onChange={setSecond} numeric error={tried ? secondError : ''} />}
        {group === 'metals' && (
          <label className={s.field}>
            <span>{metal === 'gold' ? 'العيار' : 'النقاء'}</span>
            <select className={s.input} value={karat} onChange={(e) => setKarat(Number(e.target.value))}>
              {KARATS[metal].map((k) => (
                <option key={k.value} value={k.value}>
                  {k.label}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {(group === 'metals' || group === 'stocks') && preview > 0 && <p className={x.muted}>القيمة المقدرة: {money(Math.round(preview))}</p>}
      <button type="submit" className={s.btnPrimary} disabled={pending}>
        <Icon name="plus" /> {pending ? 'جار الإضافة…' : 'أضف'}
      </button>
    </form>
  );
}

function ResultPage({ result, prices, paid, href, go }: { result: Calc; prices: Prices; paid: number; href: (p: Page, q?: string) => string; go: (p: Page, q?: string) => void }) {
  const top = Math.max(1, ...result.groups.map((g) => g.total));
  const remaining = Math.max(0, result.zakat - paid);
  return (
    <div className={x.body}>
      <Head title="تفصيل الحساب" sub="من أين جاء الرقم، خطوة بخطوة." />
      <section className={`${x.card} ${x.total}`}>
        <span>الزكاة التقديرية</span>
        <p>{money(result.zakat)}</p>
        <small>{result.reached ? `2.5% من ${money(Math.round(result.net))}` : `الصافي أقل من النصاب البالغ ${money(Math.round(result.nisab))}`}</small>
      </section>

      <section className={x.card}>
        <h2>مكونات الوعاء</h2>
        <ul className={x.bars}>
          {result.groups.map((g) => (
            <li key={g.id}>
              <Link to={href('assets', g.id)} go={() => go('assets', g.id)} className={x.barRow}>
                <span>
                  <Icon name={g.icon} />
                  {g.label}
                </span>
                <b>
                  {g.id === 'debts' && g.total > 0 ? 'يُخصم ' : ''}
                  {money(Math.round(g.total))}
                </b>
                <i aria-hidden="true">
                  <i className={g.id === 'debts' ? x.minusBar : undefined} style={{ transform: `scaleX(${g.total / top})` }} />
                </i>
              </Link>
            </li>
          ))}
        </ul>
        <dl className={x.rows}>
          <div>
            <dt>مجموع الأموال</dt>
            <dd>{money(Math.round(result.assets))}</dd>
          </div>
          <div>
            <dt>الديون المخصومة</dt>
            <dd>{money(Math.round(result.debts))}</dd>
          </div>
          <div>
            <dt>الصافي</dt>
            <dd>{money(Math.round(result.net))}</dd>
          </div>
          <div>
            <dt>النصاب ({basisText(prices.basis)})</dt>
            <dd>{money(Math.round(result.nisab))}</dd>
          </div>
        </dl>
      </section>

      {result.reached && (
        <section className={x.card}>
          <dl className={x.rows}>
            <div>
              <dt>المدفوع لهذا الحول</dt>
              <dd>{money(paid)}</dd>
            </div>
            <div>
              <dt>المتبقي</dt>
              <dd>{money(remaining)}</dd>
            </div>
          </dl>
          <Link to={href('log', remaining > 0 ? 'new' : undefined)} go={() => go('log', remaining > 0 ? 'new' : undefined)} className={s.btnPrimary}>
            {remaining > 0 ? 'سجّل دفعة' : 'اكتمل المبلغ، افتح السجل'}
          </Link>
        </section>
      )}
      <p className={x.note}>
        <Icon name="alert" />
        حساب مبسط للتعليم: قد تختلف معاملة الأسهم طويلة الأجل وحلي الاستعمال والديون المؤجلة، فاسأل مختصا.
      </p>
    </div>
  );
}

function YearPage({ result, start, paid, onStart, toast }: { result: Calc; start: string; paid: number; onStart: (iso: string, fresh: boolean) => void; toast: ToastFn }) {
  const [draft, setDraft] = useState(start);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);
  const today = todayIso();
  const due = addDays(start, LUNAR_YEAR);
  const passed = Math.max(0, Math.min(LUNAR_YEAR, daysBetween(start, today)));
  const left = daysBetween(today, due);
  const months = (passed / LUNAR_YEAR) * 12;
  const complete = result.reached && paid >= result.zakat;
  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!draft) return setError('اختر تاريخا');
    if (draft > today) return setError('لا يمكن أن يبدأ الحول في المستقبل');
    if (daysBetween(draft, today) > LUNAR_YEAR * 2) return setError('اختر تاريخا خلال السنتين الماضيتين');
    setError('');
    onStart(draft, false);
    toast('حُدّث تاريخ بداية الحول');
  };
  return (
    <div className={x.body}>
      <Head title="الحول" sub="اثنا عشر شهرا قمريا من يوم بلوغ النصاب." />
      <section className={`${x.card} ${x.yearCard}`}>
        <div className={x.ring}>
          <svg viewBox="0 0 120 120" role="img" aria-label={`مضى ${passed} يوما من ${LUNAR_YEAR}`}>
            {Array.from({ length: 12 }, (_, i) => (
              <circle key={i} className={i < Math.floor(months) ? x.segOn : i < months ? x.segNow : x.seg} cx="60" cy="60" r="52" pathLength={360} strokeDasharray="25 335" strokeDashoffset={-i * 30} />
            ))}
          </svg>
          <div>
            <strong className={s.num}>{Math.max(0, left)}</strong>
            <span>{left > 0 ? 'يوما متبقيا' : 'حال الحول'}</span>
          </div>
        </div>
        <dl className={x.rows}>
          <div>
            <dt>بداية الحول</dt>
            <dd>
              {hijri(start)}
              <small>{full(start)}</small>
            </dd>
          </div>
          <div>
            <dt>موعد الزكاة المقدر</dt>
            <dd>
              {hijri(due)}
              <small>{full(due)}</small>
            </dd>
          </div>
          <div>
            <dt>اليوم</dt>
            <dd>{hijri(today)}</dd>
          </div>
        </dl>
        <p className={x.muted}>
          {left > 0 ? `بقي ${daysText(left)}، مضى منها ${daysText(passed)}.` : 'أخرج ما تبقى من زكاتك ثم ابدأ حولا جديدا.'}
          {!result.reached && ' مالك الآن دون النصاب، وقد ينقطع الحول بذلك فراجع مختصا.'}
        </p>
      </section>

      <form className={`${x.card} ${x.form}`} onSubmit={save} noValidate>
        <h2>تعديل بداية الحول</h2>
        <label className={s.field}>
          <span>التاريخ الميلادي</span>
          <input type="date" className={s.input} value={draft} max={today} onChange={(e) => setDraft(e.target.value)} aria-invalid={error ? true : undefined} />
          {error && (
            <small className={x.error} role="alert">
              {error}
            </small>
          )}
        </label>
        {draft && draft <= today && <p className={x.muted}>يوافق {hijri(draft)}</p>}
        <button type="submit" className={s.btnPrimary} disabled={draft === start}>
          احفظ التاريخ
        </button>
      </form>

      <button type="button" className={s.btn} onClick={() => setConfirm(true)}>
        <Icon name="refresh" /> ابدأ حولا جديدا من اليوم
      </button>
      {confirm && (
        <Dialog title="بدء حول جديد" onClose={() => setConfirm(false)}>
          <p>
            {complete ? 'اكتملت دفعات هذا الحول.' : 'لم تكتمل دفعات الحول الحالي بحسب السجل.'} سيبدأ العد من اليوم، وتبقى الدفعات السابقة محفوظة.
          </p>
          <div className={x.actions}>
            <button
              type="button"
              className={s.btnPrimary}
              onClick={() => {
                onStart(today, true);
                setDraft(today);
                setError('');
                setConfirm(false);
                toast('بدأ حول جديد من اليوم');
              }}
            >
              ابدأ الحول
            </button>
            <button type="button" className={s.btn} onClick={() => setConfirm(false)}>
              إلغاء
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

function PaymentSheet({ remaining, onClose, onSave }: { remaining: number; onClose: () => void; onSave: (p: Omit<Payment, 'id' | 'cycle'>) => void }) {
  const [amount, setAmount] = useState(remaining > 0 ? String(remaining) : '');
  const [to, setTo] = useState('');
  const [date, setDate] = useState(todayIso);
  const [method, setMethod] = useState(METHODS[0]);
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const n = toNumber(amount);
  const amountError = n > 0 && n <= 1e8 ? '' : 'أدخل مبلغا أكبر من صفر';
  const toError = to.trim() ? '' : 'اكتب لمن دفعت';
  const dateError = date && date <= todayIso() ? '' : 'اختر تاريخا لا يتجاوز اليوم';
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (amountError || toError || dateError) return;
    run(() => onSave({ amount: Math.round(n * 100) / 100, to: to.trim(), date, method, note: note.trim() }));
  };
  return (
    <Sheet title="تسجيل دفعة" onClose={onClose}>
      <form className={x.form} onSubmit={submit} noValidate>
        <Field label="المبلغ (ر.س)" value={amount} onChange={setAmount} numeric error={tried ? amountError : ''} />
        <Field label="المستفيد" value={to} onChange={setTo} placeholder="مثلا: أسرة من الجيران" error={tried ? toError : ''} />
        <label className={s.field}>
          <span>تاريخ الدفع</span>
          <input type="date" className={s.input} value={date} max={todayIso()} onChange={(e) => setDate(e.target.value)} />
          {tried && dateError && (
            <small className={x.error} role="alert">
              {dateError}
            </small>
          )}
        </label>
        <label className={s.field}>
          <span>طريقة الدفع</span>
          <select className={s.input} value={method} onChange={(e) => setMethod(e.target.value)}>
            {METHODS.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </label>
        <Field label="ملاحظة (اختياري)" value={note} onChange={setNote} />
        <p className={x.muted}>يُحفظ للتذكير فقط، ولا يُحوَّل أي مبلغ.</p>
        <button type="submit" className={s.btnPrimary} disabled={pending}>
          {pending ? 'جار الحفظ…' : 'سجّل الدفعة'}
        </button>
      </form>
    </Sheet>
  );
}

function LogPage({ payments, start, result, paid, href, go }: { payments: Payment[]; start: string; result: Calc; paid: number; href: (p: Page, q?: string) => string; go: (p: Page, q?: string) => void }) {
  const [query, setQuery] = useState('');
  const shown = payments.filter((p) => `${p.to} ${p.method} ${p.note}`.includes(query.trim())).sort((a, b) => b.date.localeCompare(a.date));
  const share = result.zakat > 0 ? Math.min(1, paid / result.zakat) : 0;
  return (
    <div className={x.body}>
      <Head title="سجل الدفعات" sub="ما أخرجته، ولمن، ومتى." />
      <section className={x.card}>
        <div className={x.split}>
          <div>
            <h2>المدفوع لهذا الحول</h2>
            <p className={x.big}>{money(paid)}</p>
          </div>
          <Link to={href('log', 'new')} go={() => go('log', 'new')} className={s.btnPrimary}>
            <Icon name="plus" /> دفعة
          </Link>
        </div>
        <div className={x.meter} role="progressbar" aria-label="نسبة المدفوع من الزكاة المقدرة" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)}>
          <i style={{ transform: `scaleX(${share})` }} />
        </div>
        <p className={x.muted}>{result.reached ? `من أصل ${money(result.zakat)}، المتبقي ${money(Math.max(0, result.zakat - paid))}` : 'لا زكاة مقدرة حاليا لأن المال دون النصاب.'}</p>
      </section>

      {payments.length === 0 ? (
        <Empty icon="receipt" title="السجل فارغ" hint="كل دفعة تسجلها تظهر هنا وتُخصم من المتبقي." />
      ) : (
        <>
          <label className={s.field}>
            <span>ابحث بالمستفيد أو الملاحظة</span>
            <input type="search" className={s.input} value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          {shown.length === 0 ? (
            <Empty
              icon="search"
              title="لا توجد دفعة مطابقة"
              action={
                <button type="button" className={s.btn} onClick={() => setQuery('')}>
                  امسح البحث
                </button>
              }
            />
          ) : (
            <ul className={x.list}>
              {shown.map((p) => (
                <li key={p.id}>
                  <Link to={href('log', p.id)} go={() => go('log', p.id)} className={x.payRow}>
                    <span>
                      <strong>{p.to}</strong>
                      <small>
                        {full(p.date)}، {p.cycle === start ? 'الحول الحالي' : 'حول سابق'}
                      </small>
                    </span>
                    <b className={x.value}>{money(p.amount)}</b>
                    <Icon name="chevL" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

function PaymentPage({ payment, current, onDelete, href, go }: { payment?: Payment; current: boolean; onDelete: (id: string) => void; href: (p: Page, q?: string) => string; go: (p: Page, q?: string) => void }) {
  const [confirm, setConfirm] = useState(false);
  const back = (
    <Link to={href('log')} go={() => go('log')} className={s.btn}>
      <Icon name="arrowR" /> السجل
    </Link>
  );
  if (!payment) {
    return (
      <div className={x.body}>
        <Head title="الدفعة غير موجودة" sub="ربما حُذفت أو أن الرابط غير صحيح." />
        <Empty icon="search" title="لا يوجد إيصال بهذا الرقم" action={back} />
      </div>
    );
  }
  return (
    <div className={x.body}>
      <Head title="تفاصيل الدفعة" sub={current ? 'ضمن الحول الحالي' : 'من حول سابق'}>
        {back}
      </Head>
      <section className={x.receipt}>
        <p>{money(payment.amount)}</p>
        <dl className={x.rows}>
          <div>
            <dt>المستفيد</dt>
            <dd>{payment.to}</dd>
          </div>
          <div>
            <dt>التاريخ</dt>
            <dd>
              {hijri(payment.date)}
              <small>{full(payment.date)}</small>
            </dd>
          </div>
          <div>
            <dt>الطريقة</dt>
            <dd>{payment.method}</dd>
          </div>
          <div>
            <dt>ملاحظة</dt>
            <dd>{payment.note || 'بلا ملاحظة'}</dd>
          </div>
        </dl>
      </section>
      <button type="button" className={s.btnDanger} onClick={() => setConfirm(true)}>
        <Icon name="trash" /> احذف الدفعة
      </button>
      {confirm && (
        <Dialog title="حذف الدفعة" onClose={() => setConfirm(false)}>
          <p>
            ستُحذف دفعة {money(payment.amount)} إلى {payment.to} ولا يمكن استرجاعها.
          </p>
          <div className={x.actions}>
            <button type="button" className={s.btnDanger} onClick={() => onDelete(payment.id)}>
              احذف
            </button>
            <button type="button" className={s.btn} onClick={() => setConfirm(false)}>
              إلغاء
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

const TABS: { id: Page; label: string; icon: IconName }[] = [
  { id: 'scale', label: 'الميزان', icon: 'home' },
  { id: 'assets', label: 'أموالي', icon: 'wallet' },
  { id: 'result', label: 'النتيجة', icon: 'pie' },
  { id: 'year', label: 'الحول', icon: 'calendar' },
  { id: 'log', label: 'السجل', icon: 'receipt' },
];

export default function Nisab() {
  const { page, param, go, href } = useRoute('nisab', PAGES, PAGES[0]);
  const [entries, setEntries] = usePersisted<Entry[]>('nisab:entries', SEED_ENTRIES);
  const [prices, setPrices] = usePersisted<Prices>('nisab:prices', SEED_PRICES);
  const [start, setStart] = usePersisted<string>('nisab:start', seedStart);
  const [payments, setPayments] = usePersisted<Payment[]>('nisab:payments', seedPayments);
  const [toast, showToast] = useToast();
  useTitle(`${TABS.find((t) => t.id === page)?.label ?? ''} — نصاب`);

  const result = calc(entries, prices);
  const paid = payments.filter((p) => p.cycle === start).reduce((a, p) => a + p.amount, 0);
  const step = STEPS.find((st) => st.id === (param || 'cash'));
  const adding = page === 'log' && param === 'new';
  const detail = page === 'log' && !!param && param !== 'new';

  const changeStart = (iso: string, fresh: boolean) => {
    /* correcting the date keeps this year's payments attached to it */
    if (!fresh) setPayments((all) => all.map((p) => (p.cycle === start ? { ...p, cycle: iso } : p)));
    /* a new year gets its own key, even when it starts on the same day */
    setStart(fresh && iso === start ? addDays(iso, -1) : iso);
  };
  const removePayment = (id: string) => {
    setPayments((all) => all.filter((p) => p.id !== id));
    showToast('حُذفت الدفعة');
    go('log');
  };

  let view: ReactNode;
  if (page === 'scale') {
    view = <ScalePage result={result} prices={prices} setPrices={setPrices} start={start} paid={paid} href={href} go={go} toast={showToast} />;
  } else if (page === 'assets') {
    view = step ? (
      <AssetsPage step={step.id} entries={entries} setEntries={setEntries} prices={prices} result={result} href={href} go={go} />
    ) : (
      <div className={x.body}>
        <Head title="الخطوة غير موجودة" sub="الرابط لا يطابق أي خطوة في الإدخال." />
        <Empty
          icon="compass"
          title="ابدأ من خطوة النقد"
          action={
            <Link to={href('assets', 'cash')} go={() => go('assets', 'cash')} className={s.btnPrimary}>
              اذهب إلى النقد
            </Link>
          }
        />
      </div>
    );
  } else if (page === 'result') {
    view = <ResultPage result={result} prices={prices} paid={paid} href={href} go={go} />;
  } else if (page === 'year') {
    view = <YearPage result={result} start={start} paid={paid} onStart={changeStart} toast={showToast} />;
  } else if (detail) {
    const payment = payments.find((p) => p.id === param);
    view = <PaymentPage payment={payment} current={payment?.cycle === start} onDelete={removePayment} href={href} go={go} />;
  } else {
    view = <LogPage payments={payments} start={start} result={result} paid={paid} href={href} go={go} />;
  }

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${adding ? '' : param}`}
      aside={
        <div className={x.aside}>
          <p>نصاب</p>
          <span>ضع مالك في كفة والنصاب في الأخرى، ثم تابع حولك ودفعاتك. تطبيق تعليمي تقديري.</span>
        </div>
      }
      tabs={<TabBar items={TABS} current={page} href={(p) => href(p)} go={(p) => go(p)} />}
      overlay={
        <>
          {adding && (
            <PaymentSheet
              remaining={Math.max(0, Math.round((result.zakat - paid) * 100) / 100)}
              onClose={() => go('log')}
              onSave={(p) => {
                setPayments((all) => [{ ...p, id: `p-${uid()}`, cycle: start }, ...all]);
                showToast('سُجلت الدفعة');
                go('log');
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
