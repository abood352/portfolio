import '@fontsource/noto-kufi-arabic/600.css';
import '@fontsource/noto-kufi-arabic/700.css';
import '@fontsource/noto-naskh-arabic/400.css';
import '@fontsource/noto-naskh-arabic/600.css';
import '@fontsource/noto-naskh-arabic/700.css';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import x from './nisab.module.css';
import { PhoneStage, Sheet, arCount, gDate, hijri, sar } from '../gulf';
import { Icon } from '../icons';
import { addDays, daysBetween, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Link, Toast } from '../ui';

const PAGES = ['scale', 'assets', 'result', 'year', 'log'] as const;
type Page = (typeof PAGES)[number];

const RATE = 0.025;
const GOLD_GRAMS = 85;
const SILVER_GRAMS = 595;
/* fallback length of a lunar year when the calendar lookup finds no match */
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
  /* part of this payment that settled an unpaid amount from an earlier year */
  toCarry?: number;
}
interface Book {
  entries: Entry[];
  prices: Prices;
  priceDate: string;
  start: string;
  cycle: string;
  /* total left unpaid when earlier years were closed */
  owed: number;
  payments: Payment[];
  /* set on first load so the seeded dates are stored and stay fixed */
  pinned: boolean;
}
interface Removed {
  entry: Entry;
  index: number;
}

const STEPS: { id: Group; label: string; title: string; hint: string; example: string }[] = [
  { id: 'cash', label: 'النقد', title: 'النقد', hint: '', example: 'حساب التوفير' },
  { id: 'metals', label: 'الذهب والفضة', title: 'الذهب والفضة', hint: 'القيمة من الوزن والعيار وسعر الغرام.', example: 'سبيكة ادخار' },
  { id: 'stocks', label: 'الأسهم', title: 'الأسهم والصناديق', hint: '', example: 'صندوق أسهم محلي' },
  { id: 'trade', label: 'البضاعة', title: 'عروض التجارة', hint: '', example: 'مخزون متجر العطور' },
  { id: 'receivables', label: 'الديون لك', title: 'ديون لك', hint: 'الدين المرجو يدخل الوعاء، وغير المرجو لا يدخل.', example: 'سلفة لصديق' },
  { id: 'debts', label: 'الديون عليك', title: 'ديون عليك', hint: 'المستحق قريبا فقط، ويُخصم من الوعاء.', example: 'قسط مستحق' },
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

/* local calendar date: toISOString() is UTC and lags a day after midnight in Riyadh */
function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const hijriParts = new Intl.DateTimeFormat('en-US-u-ca-islamic-umalqura-nu-latn', { year: 'numeric', month: 'numeric', day: 'numeric' });
function hijriNumbers(iso: string) {
  const parts = hijriParts.formatToParts(new Date(`${iso}T12:00:00`));
  const get = (type: string) => parseInt(parts.find((p) => p.type === type)?.value ?? '', 10);
  return { y: get('year'), m: get('month'), d: get('day') };
}

/** Same Hijri day and month, one Hijri year later. */
function hawlEnd(start: string) {
  const from = hijriNumbers(start);
  for (let n = 352; n <= 357; n++) {
    const iso = addDays(start, n);
    const h = hijriNumbers(iso);
    if (h.y === from.y + 1 && h.m === from.m && h.d === from.d) return iso;
  }
  return addDays(start, LUNAR_YEAR);
}

function seedBook(): Book {
  const now = today();
  const start = addDays(now, -312);
  return {
    entries: [
      { id: 'c1', group: 'cash', name: 'حساب الراتب', amount: 38214.6 },
      { id: 'c2', group: 'cash', name: 'نقد بالخزنة', amount: 1870 },
      { id: 'm1', group: 'metals', name: 'غوايش ادخار، لا تُلبس', amount: 0, metal: 'gold', grams: 18.6, karat: 21 },
      { id: 'm3', group: 'metals', name: 'فضة', amount: 0, metal: 'silver', grams: 312.4, karat: 925 },
      { id: 's1', group: 'stocks', name: 'صندوق مؤشر الأسهم السعودية', amount: 0, units: 417, price: 26.85 },
      { id: 't1', group: 'trade', name: 'بضاعة محل العطور (جرد المستودع)', amount: 14260 },
      { id: 'r1', group: 'receivables', name: 'قرض لأبي ريان (سعد بن محمد الدوسري) يسدده على دفعات', amount: 3650, counted: true },
      { id: 'r2', group: 'receivables', name: 'عربون لمقاول لم ينفذ', amount: 6200, counted: false },
      { id: 'd1', group: 'debts', name: 'قسط السيارة', amount: 2318.75 },
      { id: 'd2', group: 'debts', name: 'فاتورة الكهرباء', amount: 412.6 },
    ],
    prices: { gold: 511.35, silver: 6.18, basis: 'gold' },
    priceDate: addDays(now, -6),
    start,
    cycle: 'h-now',
    owed: 0,
    payments: [
      { id: 'p-7f3a', date: addDays(now, -38), amount: 1140, to: 'جمعية البر', method: 'تحويل بنكي', note: 'حوالة 4417', cycle: 'h-now' },
      { id: 'p-c18d', date: addDays(start, -9), amount: 785.5, to: 'أم خالد (حي النسيم)', method: 'نقدا', note: 'سُلّمت لابنها', cycle: 'h-prev' },
      { id: 'p-29be', date: addDays(start, -26), amount: 465, to: 'سلمان القحطاني', method: 'تحويل بنكي', note: '', cycle: 'h-prev' },
    ],
    pinned: false,
  };
}

/* ───────── calculation ───────── */
const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

function rawValue(e: Entry, p: Prices) {
  if (e.group === 'metals') {
    const karat = e.karat ?? 0;
    return e.metal === 'silver' ? (e.grams ?? 0) * (karat / 999) * p.silver : (e.grams ?? 0) * (karat / 24) * p.gold;
  }
  if (e.group === 'stocks') return (e.units ?? 0) * (e.price ?? 0);
  if (e.group === 'receivables' && !e.counted) return 0;
  return e.amount;
}

/* rounded per entry so the shown lines always add up to the shown totals */
const valueOf = (e: Entry, p: Prices) => round2(rawValue(e, p));

function calc(entries: Entry[], p: Prices) {
  const groups = STEPS.map((st) => ({
    ...st,
    total: round2(entries.filter((e) => e.group === st.id).reduce((a, e) => a + valueOf(e, p), 0)),
  }));
  const debts = groups.find((g) => g.id === 'debts')?.total ?? 0;
  const assets = round2(groups.reduce((a, g) => (g.id === 'debts' ? a : a + g.total), 0));
  const net = round2(Math.max(0, assets - debts));
  const nisab = round2(p.basis === 'gold' ? GOLD_GRAMS * p.gold : SILVER_GRAMS * p.silver);
  const reached = net >= nisab && net > 0;
  const zakat = reached ? round2(net * RATE) : 0;
  return { groups, assets, debts, net, nisab, reached, zakat };
}
type Calc = ReturnType<typeof calc>;

const money = (n: number) => sar(n, Number.isInteger(n) ? 0 : 2);
/* weights and units keep their fractions */
const qty = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 3 });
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
function Head({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) {
  return (
    <header className={x.head}>
      <div>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {children}
    </header>
  );
}

function Field({ label, value, onChange, error, numeric, placeholder }: { label: string; value: string; onChange: (v: string) => void; error?: string; numeric?: boolean; placeholder?: string }) {
  return (
    <label className={x.field}>
      <span>{label}</span>
      <input
        className={x.input}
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

/** Flat track from the right up to the net worth, with a fixed mark at the nisab. */
function NisabRuler({ net, nisab, basis, empty }: { net: number; nisab: number; basis: Metal; empty: boolean }) {
  const max = 1.15 * Math.max(net, nisab);
  const at = (nisab / max) * 100;
  const gap = money(round2(Math.abs(net - nisab)));
  const over = net >= nisab && net > 0;
  return (
    <div className={x.ruler}>
      <div className={x.track} role="img" aria-label={`خط النصاب: صافي المال ${money(net)}، والنصاب ${money(nisab)}`}>
        <i className={x.fill} style={{ inlineSize: `${(net / max) * 100}%` }} />
        <i className={x.mark} style={{ insetInlineStart: `${at}%` }} />
      </div>
      <div className={x.markLabel} style={at < 50 ? { marginInlineStart: `${at}%`, textAlign: 'start' } : { marginInlineEnd: `${100 - at}%`, textAlign: 'end' }}>
        <span>{basisText(basis)}</span>
        <b className={x.amount}>{money(nisab)}</b>
      </div>
      {!empty && <p>{over ? `صافي مالك ${money(net)}، يزيد على النصاب ${gap}.` : `صافي مالك ${money(net)}، ينقص عن النصاب ${gap}.`}</p>}
    </div>
  );
}

/* ───────── pages ───────── */
function ScalePage({ result, prices, priceDate, setPrices, empty, start, paid, carry, href, go, toast }: { result: Calc; prices: Prices; priceDate: string; setPrices: (p: Prices) => void; empty: boolean; start: string; paid: number; carry: number; href: (p: Page, q?: string) => string; go: (p: Page, q?: string) => void; toast: ToastFn }) {
  const [editing, setEditing] = useState(false);
  const left = daysBetween(today(), hawlEnd(start));
  const remaining = round2(Math.max(0, result.zakat - paid) + carry);
  return (
    <>
      <div className={x.body}>
        <section>
          <Head title="زكاة هذا الحول" />
          <p className={x.due}>{money(result.zakat)}</p>
          <p className={x.summary}>
            {empty ? 'لم تُدخل أموالك بعد.' : `أُخرج ${money(paid)}، المتبقي ${money(remaining)}، ${left > 0 ? `بقي على الحول ${daysText(left)}` : 'وقد حال الحول'}.`}
          </p>
          {carry > 0 && <p className={x.muted}>من المتبقي {money(carry)} من حول سابق.</p>}
        </section>

        <section>
          <h2>خط النصاب</h2>
          <NisabRuler net={result.net} nisab={result.nisab} basis={prices.basis} empty={empty} />
          <Link to={href('result')} go={() => go('result')} className={x.textLink}>
            تفصيل الحساب
          </Link>
        </section>

        <section>
          <h2>المال حسب نوعه</h2>
          <ul className={x.list}>
            {result.groups.map((g) => (
              <li key={g.id}>
                <Link to={href('assets', g.id)} go={() => go('assets', g.id)} className={x.ledgerRow}>
                  <span>{g.label}</span>
                  <b className={x.amount}>{money(g.total)}</b>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <div className={x.split}>
            <h2>سعر الغرام</h2>
            <button type="button" className={x.textBtn} onClick={() => setEditing(true)}>
              تعديل
            </button>
          </div>
          <dl className={x.rows}>
            <div>
              <dt>ذهب عيار 24</dt>
              <dd className={x.amount}>{sar(prices.gold, 2)}</dd>
            </div>
            <div>
              <dt>فضة نقية</dt>
              <dd className={x.amount}>{sar(prices.silver, 2)}</dd>
            </div>
          </dl>
          <p className={x.muted}>سعر تدخله بنفسك، وآخر تعديل {full(priceDate)}.</p>
        </section>
        <p className={x.muted}>تقدير وليس فتوى. قد تختلف معاملة الأسهم طويلة الأجل وحلي الاستعمال والديون المؤجلة.</p>
      </div>
      {editing && (
        <PriceSheet
          prices={prices}
          onClose={() => setEditing(false)}
          onSave={(p) => {
            setPrices(p);
            setEditing(false);
            toast('حُفظ السعر');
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
  const g = toNumber(gold);
  const v = toNumber(silver);
  const goldError = g > 0 && g <= 5000 ? '' : 'أدخل سعرا بين 1 و5,000 ريال';
  const silverError = v > 0 && v <= 200 ? '' : 'أدخل سعرا أكبر من صفر ولا يتجاوز 200 ريال';
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (goldError || silverError) return;
    onSave({ gold: g, silver: v, basis });
  };
  return (
    <Sheet title="سعر الغرام ومعيار النصاب" onClose={onClose}>
      <form className={x.form} onSubmit={submit} noValidate>
        <Field label="غرام الذهب عيار 24 (ر.س)" value={gold} onChange={setGold} numeric error={tried ? goldError : ''} />
        <Field label="غرام الفضة (ر.س)" value={silver} onChange={setSilver} numeric error={tried ? silverError : ''} />
        <fieldset className={x.choices}>
          <legend>معيار النصاب</legend>
          {(['gold', 'silver'] as const).map((m) => (
            <button key={m} type="button" aria-pressed={basis === m} onClick={() => setBasis(m)}>
              {basis === m && <Icon name="check" />}
              {m === 'gold' ? 'الذهب' : 'الفضة'}
            </button>
          ))}
        </fieldset>
        <button type="submit" className={x.primary}>
          احفظ السعر
        </button>
      </form>
    </Sheet>
  );
}

function AssetsPage({ step, entries, setEntries, removed, setRemoved, prices, result, href, go }: { step: Group; entries: Entry[]; setEntries: (fn: (list: Entry[]) => Entry[]) => void; removed: Removed[]; setRemoved: (fn: (list: Removed[]) => Removed[]) => void; prices: Prices; result: Calc; href: (p: Page, q?: string) => string; go: (p: Page, q?: string) => void }) {
  const index = STEPS.findIndex((st) => st.id === step);
  const info = STEPS[index];
  const list = entries.filter((e) => e.group === step);
  const [editId, setEditId] = useState('');
  const editing = list.find((e) => e.id === editId);
  const last = [...removed].reverse().find((r) => r.entry.group === step);
  const prev = STEPS[index - 1];
  const next = STEPS[index + 1];
  const steps = useRef<HTMLElement>(null);
  useEffect(() => {
    steps.current?.querySelector('[aria-current]')?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  }, []);
  return (
    <div className={x.body}>
      <Head title={info.title} sub={info.hint} />
      <nav ref={steps} className={x.steps} aria-label="خطوات إدخال المال">
        {STEPS.map((st) => (
          <Link key={st.id} to={href('assets', st.id)} go={() => go('assets', st.id)} current={st.id === step} className={x.step}>
            {st.label}
          </Link>
        ))}
      </nav>

      <ul className={x.list}>
        {list.length === 0 && <li className={x.none}>لا بنود هنا. أضف بندا، أو انتقل للخطوة التالية.</li>}
        {list.map((e) => (
            <li key={e.id} className={x.item}>
              <div>
                <button type="button" className={x.pick} aria-pressed={editId === e.id} onClick={() => setEditId(e.id)}>
                  <strong>{e.name}</strong>
                  {e.group === 'metals' && (
                    <small>
                      {e.metal === 'gold' ? 'ذهب' : 'فضة'}، {qty(e.grams ?? 0)} غرام، {e.metal === 'gold' ? 'عيار' : 'نقاء'} {e.karat}
                    </small>
                  )}
                  {e.group === 'stocks' && (
                    <small>
                      {qty(e.units ?? 0)} وحدة، سعر الوحدة {money(e.price ?? 0)}
                    </small>
                  )}
                </button>
                {e.group === 'receivables' && (
                  <label className={x.check}>
                    <input type="checkbox" checked={!!e.counted} onChange={() => setEntries((all) => all.map((o) => (o.id === e.id ? { ...o, counted: !o.counted } : o)))} />
                    {e.counted ? 'مرجو، يدخل الوعاء' : 'غير مرجو، خارج الوعاء'}
                  </label>
                )}
              </div>
              <b className={x.amount}>{money(e.group === 'receivables' ? e.amount : valueOf(e, prices))}</b>
              <button
                type="button"
                className={x.iconBtn}
                aria-label={`حذف ${e.name}`}
                onClick={() => {
                  setRemoved((all) => [...all, { entry: e, index: entries.indexOf(e) }]);
                  if (editId === e.id) setEditId('');
                  setEntries((all) => all.filter((o) => o.id !== e.id));
                }}
              >
                <Icon name="trash" />
              </button>
            </li>
        ))}
        <li className={x.netRow}>
          <span>صافي المال حتى الآن</span>
          <b className={x.amount}>{money(result.net)}</b>
        </li>
      </ul>

      {last && (
        <div className={x.undo} role="status">
          <span>حُذف «{last.entry.name}»</span>
          <button
            type="button"
            className={x.btn}
            onClick={() => {
              setEntries((all) => [...all.slice(0, last.index), last.entry, ...all.slice(last.index)]);
              setRemoved((all) => all.filter((r) => r !== last));
            }}
          >
            تراجع
          </button>
        </div>
      )}

      <AddEntry
        key={`${step}:${editing?.id ?? ''}`}
        group={step}
        example={info.example}
        prices={prices}
        editing={editing}
        onCancel={() => setEditId('')}
        onSave={(e) => {
          setEntries((all) => (all.some((o) => o.id === e.id) ? all.map((o) => (o.id === e.id ? e : o)) : [...all, e]));
          setEditId('');
        }}
      />

      <div className={x.actions}>
        {prev && (
          <Link to={href('assets', prev.id)} go={() => go('assets', prev.id)} className={x.btn}>
            السابق
          </Link>
        )}
        {next ? (
          <Link to={href('assets', next.id)} go={() => go('assets', next.id)} className={x.btn}>
            التالي: {next.label}
          </Link>
        ) : (
          <Link to={href('result')} go={() => go('result')} className={x.btn}>
            اعرض النتيجة
          </Link>
        )}
      </div>
    </div>
  );
}

function AddEntry({ group, example, prices, editing, onSave, onCancel }: { group: Group; example: string; prices: Prices; editing?: Entry; onSave: (e: Entry) => void; onCancel: () => void }) {
  const [name, setName] = useState(editing?.name ?? '');
  const [first, setFirst] = useState(editing ? String((group === 'metals' ? editing.grams : group === 'stocks' ? editing.units : editing.amount) ?? '') : '');
  const [second, setSecond] = useState(editing?.price ? String(editing.price) : '');
  const [metal, setMetal] = useState<Metal>(editing?.metal ?? 'gold');
  const [karat, setKarat] = useState(editing?.karat ?? 21);
  const [tried, setTried] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const editingId = editing?.id;
  useEffect(() => {
    if (!editingId) return;
    form.current?.scrollIntoView({ block: 'nearest' });
    form.current?.querySelector('input')?.focus({ preventScroll: true });
  }, [editingId]);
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
    ...(group === 'receivables' ? { counted: editing ? !!editing.counted : true } : {}),
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (nameError || firstError || secondError) return;
    onSave({ ...draft, id: editing?.id ?? uid() });
    setName('');
    setFirst('');
    setSecond('');
    setTried(false);
  };
  const preview = valueOf(draft, prices);
  return (
    <form ref={form} className={x.form} onSubmit={submit} noValidate>
      <h2>{editing ? 'تعديل البند' : 'بند جديد'}</h2>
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
          <label className={x.field}>
            <span>{metal === 'gold' ? 'العيار' : 'النقاء'}</span>
            <select className={x.input} value={karat} onChange={(e) => setKarat(Number(e.target.value))}>
              {KARATS[metal].map((k) => (
                <option key={k.value} value={k.value}>
                  {k.label}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {(group === 'metals' || group === 'stocks') && preview > 0 && <p className={x.muted}>القيمة: {money(preview)}</p>}
      <button type="submit" className={x.primary}>
        {editing ? 'حفظ التعديل' : 'أضف'}
      </button>
      {editing && (
        <button type="button" className={x.cancel} onClick={onCancel}>
          إلغاء
        </button>
      )}
    </form>
  );
}

function ResultPage({ result, prices, paid, carry, empty, href, go, toast }: { toast: ToastFn; carry: number; empty: boolean; result: Calc; prices: Prices; paid: number; href: (p: Page, q?: string) => string; go: (p: Page, q?: string) => void }) {
  const remaining = round2(Math.max(0, result.zakat - paid) + carry);
  const [fallback, setFallback] = useState('');
  const copy = () => {
    const now = today();
    const text = [
      'كشف الزكاة',
      `${hijri(now)}، ${full(now)}`,
      `سعر غرام الذهب عيار 24: ${money(prices.gold)}`,
      `سعر غرام الفضة: ${money(prices.silver)}`,
      `النصاب (${basisText(prices.basis)}): ${money(result.nisab)}`,
      '',
      ...result.groups.map((g) => `${g.label}: ${money(g.total)}`),
      `صافي الوعاء: ${money(result.net)}`,
      `الزكاة: ${money(result.zakat)}`,
      `المخرج: ${money(paid)}`,
      ...(carry > 0 ? [`متبقٍ من حول سابق: ${money(carry)}`] : []),
      `المتبقي: ${money(remaining)}`,
    ].join('\n');
    const fail = () => setFallback(text);
    if (!navigator.clipboard) return fail();
    navigator.clipboard.writeText(text).then(() => {
      setFallback('');
      toast('نُسخ');
    }, fail);
  };
  const row = (label: ReactNode, value: string, className?: string) => (
    <div className={className}>
      <dt>{label}</dt>
      <dd className={x.amount}>{value}</dd>
    </div>
  );
  const groupLink = (id: Group, label: string) => (
    <Link to={href('assets', id)} go={() => go('assets', id)} className={x.sumLink}>
      {label}
    </Link>
  );
  return (
    <div className={x.body}>
      <Head title="تفصيل الحساب" />
      {empty && <p className={x.summary}>لم تُدخل أموالك بعد.</p>}
      <dl className={x.rows}>
        {result.groups.filter((g) => g.id !== 'debts').map((g) => (
          <div key={g.id}>
            <dt>{groupLink(g.id, g.label)}</dt>
            <dd className={x.amount}>{money(g.total)}</dd>
          </div>
        ))}
        {row('مجموع الأموال', money(result.assets), x.totalRow)}
        {row(groupLink('debts', 'تُخصم الديون عليك'), money(result.debts))}
        {row('صافي الوعاء', money(result.net), x.totalRow)}
        {row(`النصاب (${basisText(prices.basis)})`, money(result.nisab))}
        {row('نسبة الزكاة', result.reached ? '× 2.5%' : 'دون النصاب')}
        {row('الزكاة', money(result.zakat), x.totalRow)}
        {row('المخرج لهذا الحول', money(paid))}
        {carry > 0 && row('متبقٍ من حول سابق', money(carry))}
        {row('المتبقي', money(remaining), x.totalRow)}
      </dl>

      <section>
        <h2>خط النصاب</h2>
        <NisabRuler net={result.net} nisab={result.nisab} basis={prices.basis} empty={empty} />
      </section>

      <div className={x.actions}>
        {(result.reached || carry > 0) && (
          <Link to={href('log', remaining > 0 ? 'new' : undefined)} go={() => go('log', remaining > 0 ? 'new' : undefined)} className={x.primary}>
            {remaining > 0 ? 'سجّل دفعة' : 'افتح السجل'}
          </Link>
        )}
        <button type="button" className={x.btn} onClick={copy}>
          نسخ كشف الزكاة
        </button>
      </div>
      {fallback && (
        <label className={x.field}>
          <span>تعذر النسخ. حدد النص وانسخه.</span>
          <textarea className={`${x.input} ${x.statement}`} readOnly rows={12} value={fallback} onFocus={(e) => e.target.select()} />
        </label>
      )}
      <p className={x.muted}>تقدير وليس فتوى. قد تختلف معاملة الأسهم طويلة الأجل وحلي الاستعمال والديون المؤجلة.</p>
    </div>
  );
}

function YearPage({ result, start, paid, carry, onStart, toast }: { result: Calc; start: string; paid: number; carry: number; onStart: (iso: string, fresh: boolean) => void; toast: ToastFn }) {
  const [draft, setDraft] = useState(start);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);
  const now = today();
  const due = hawlEnd(start);
  const length = daysBetween(start, due);
  const passed = Math.max(0, Math.min(length, daysBetween(start, now)));
  const left = daysBetween(now, due);
  const months = (passed / length) * 12;
  /* only a completed hawl above the nisab leaves anything to carry over */
  const closes = result.reached && left <= 0;
  const unpaid = round2(Math.max(0, result.zakat - paid) + carry);
  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!draft) return setError('اختر تاريخا');
    if (draft > now) return setError('لا يمكن أن يبدأ الحول في المستقبل');
    if (daysBetween(draft, now) > LUNAR_YEAR * 2) return setError('اختر تاريخا خلال السنتين الماضيتين');
    setError('');
    onStart(draft, false);
    toast('حُفظ التاريخ');
  };
  return (
    <div className={x.body}>
      <Head title="الحول" />
      <section>
        <p className={x.summary}>
          {left > 0 ? (passed === 0 ? `بدأ الحول اليوم، وبقي ${daysText(left)}.` : `بقي ${daysText(left)}، ومضى ${daysText(passed)}.`) : 'حال الحول. أخرج المتبقي ثم ابدأ حولا جديدا.'}
          {!result.reached && ' المال الآن دون النصاب، وقد ينقطع الحول بذلك.'}
        </p>
        <div className={x.months} role="img" aria-label={`مضى ${passed} يوما من ${length}`}>
          {Array.from({ length: 12 }, (_, i) => (
            <span key={i} className={i < Math.floor(months) ? x.past : i === Math.floor(months) ? x.current : undefined}>
              {i + 1}
            </span>
          ))}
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
            <dt>موعد الإخراج</dt>
            <dd>
              {hijri(due)}
              <small>{full(due)}</small>
            </dd>
          </div>
          <div>
            <dt>اليوم</dt>
            <dd>{hijri(now)}</dd>
          </div>
        </dl>
      </section>

      <form className={x.form} onSubmit={save} noValidate>
        <h2>تعديل بداية الحول</h2>
        <label className={x.field}>
          <span>التاريخ الميلادي</span>
          <input type="date" className={x.input} value={draft} max={now} onChange={(e) => setDraft(e.target.value)} aria-invalid={error ? true : undefined} />
          {error && (
            <small className={x.error} role="alert">
              {error}
            </small>
          )}
        </label>
        {draft && draft <= now && <p className={x.muted}>يوافق {hijri(draft)}</p>}
        <button type="submit" className={x.primary} disabled={draft === start}>
          احفظ التاريخ
        </button>
      </form>

      <button type="button" className={x.btn} onClick={() => setConfirm(true)}>
        ابدأ حولا جديدا من اليوم
      </button>
      {confirm && (
        <Sheet title="بدء حول جديد" onClose={() => setConfirm(false)}>
          <div className={x.form}>
            <p>
              {closes
                ? unpaid > 0
                  ? `المتبقي ${money(unpaid)} يُرحّل بوصفه متبقيا من حول سابق.`
                  : 'لا متبقي على هذا الحول.'
                : left > 0
                  ? 'لم يحل الحول بعد، فلا يُرحّل من زكاته شيء.'
                  : 'المال دون النصاب، فلا زكاة تُرحّل.'}{' '}
              يبدأ العد من اليوم، وتبقى الدفعات في السجل.
            </p>
            <div className={x.actions}>
              <button
                type="button"
                className={x.primary}
                onClick={() => {
                  onStart(now, true);
                  setDraft(now);
                  setError('');
                  setConfirm(false);
                  toast('بدأ حول جديد من اليوم');
                }}
              >
                ابدأ الحول
              </button>
              <button type="button" className={x.btn} onClick={() => setConfirm(false)}>
                إلغاء
              </button>
            </div>
          </div>
        </Sheet>
      )}
    </div>
  );
}

function PaymentSheet({ remaining, onClose, onSave }: { remaining: number; onClose: () => void; onSave: (p: Omit<Payment, 'id' | 'cycle' | 'toCarry'>) => void }) {
  const [amount, setAmount] = useState(remaining > 0 ? String(remaining) : '');
  const [to, setTo] = useState('');
  const [date, setDate] = useState(today);
  const [method, setMethod] = useState(METHODS[0]);
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  const n = toNumber(amount);
  const amountError = n > 0 && n <= 1e8 ? '' : 'أدخل مبلغا أكبر من صفر';
  const toError = to.trim() ? '' : 'اكتب لمن دفعت';
  const dateError = date && date <= today() ? '' : 'اختر تاريخا لا يتجاوز اليوم';
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (amountError || toError || dateError) return;
    onSave({ amount: round2(n), to: to.trim(), date, method, note: note.trim() });
  };
  return (
    <Sheet title="تسجيل دفعة" onClose={onClose}>
      <form className={x.form} onSubmit={submit} noValidate>
        <Field label="المبلغ (ر.س)" value={amount} onChange={setAmount} numeric error={tried ? amountError : ''} />
        <Field label="المستفيد" value={to} onChange={setTo} placeholder="مثلا: أسرة من الجيران" error={tried ? toError : ''} />
        <label className={x.field}>
          <span>تاريخ الدفع</span>
          <input type="date" className={x.input} value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
          {tried && dateError && (
            <small className={x.error} role="alert">
              {dateError}
            </small>
          )}
        </label>
        <label className={x.field}>
          <span>طريقة الدفع</span>
          <select className={x.input} value={method} onChange={(e) => setMethod(e.target.value)}>
            {METHODS.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </label>
        <Field label="ملاحظة (اختياري)" value={note} onChange={setNote} />
        <p className={x.muted}>يُحفظ للتذكير فقط، ولا يُحوَّل أي مبلغ.</p>
        <button type="submit" className={x.primary}>
          سجّل الدفعة
        </button>
      </form>
    </Sheet>
  );
}

function LogPage({ payments, cycle, carry, result, paid, href, go }: { payments: Payment[]; cycle: string; carry: number; result: Calc; paid: number; href: (p: Page, q?: string) => string; go: (p: Page, q?: string) => void }) {
  const [query, setQuery] = useState('');
  const shown = payments.filter((p) => `${p.to} ${p.method} ${p.note}`.includes(query.trim())).sort((a, b) => b.date.localeCompare(a.date));
  return (
    <div className={x.body}>
      <Head title="سجل الدفعات" />
      <div className={x.split}>
        <p className={x.summary}>
          {result.reached ? `المخرج لهذا الحول ${money(paid)} من ${money(result.zakat)}، المتبقي ${money(round2(Math.max(0, result.zakat - paid) + carry))}.` : `المخرج لهذا الحول ${money(paid)}. المال دون النصاب، لا زكاة.`}
          {carry > 0 && (result.reached ? ` منه ${money(carry)} من حول سابق.` : ` ومتبقٍ من حول سابق ${money(carry)}.`)}
        </p>
        <Link to={href('log', 'new')} go={() => go('log', 'new')} className={x.primary}>
          دفعة
        </Link>
      </div>

      {payments.length === 0 ? (
        <p className={x.blank}>السجل فارغ. سجّل أول دفعة لتُخصم من المتبقي.</p>
      ) : (
        <>
          <label className={x.field}>
            <span>ابحث بالمستفيد أو الملاحظة</span>
            <input type="search" className={x.input} value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          {shown.length === 0 ? (
            <div className={x.blank}>
              <p>لا توجد دفعة مطابقة.</p>
              <button type="button" className={x.btn} onClick={() => setQuery('')}>
                امسح البحث
              </button>
            </div>
          ) : (
            <ul className={x.list}>
              {shown.map((p) => (
                <li key={p.id}>
                  <Link to={href('log', p.id)} go={() => go('log', p.id)} className={x.payRow}>
                    <span>
                      <strong>{p.to}</strong>
                      <small>
                        {full(p.date)}، {p.cycle === cycle ? 'الحول الحالي' : 'حول سابق'}
                      </small>
                    </span>
                    <b className={x.amount}>{money(p.amount)}</b>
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
    <Link to={href('log')} go={() => go('log')} className={x.btn}>
      العودة إلى السجل
    </Link>
  );
  if (!payment) {
    return (
      <div className={x.body}>
        <Head title="الدفعة غير موجودة" />
        <p className={x.blank}>لا يوجد إيصال بهذا الرقم. ربما حُذفت الدفعة.</p>
        {back}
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
      <button type="button" className={x.danger} onClick={() => setConfirm(true)}>
        احذف الدفعة
      </button>
      {confirm && (
        <Sheet title="حذف الدفعة" onClose={() => setConfirm(false)}>
          <div className={x.form}>
            <p>
              ستُحذف دفعة {money(payment.amount)} إلى {payment.to} ولا يمكن استرجاعها.
            </p>
            <div className={x.actions}>
              <button type="button" className={x.danger} onClick={() => onDelete(payment.id)}>
                احذف
              </button>
              <button type="button" className={x.btn} onClick={() => setConfirm(false)}>
                إلغاء
              </button>
            </div>
          </div>
        </Sheet>
      )}
    </div>
  );
}

const TABS: { id: Page; label: string }[] = [
  { id: 'scale', label: 'الزكاة' },
  { id: 'assets', label: 'أموالي' },
  { id: 'result', label: 'النتيجة' },
  { id: 'year', label: 'الحول' },
  { id: 'log', label: 'السجل' },
];

export default function Nisab() {
  const { page, param, go, href } = useRoute('nisab', PAGES, PAGES[0]);
  const [book, setBook] = usePersisted<Book>('nisab:book', seedBook);
  const [removed, setRemoved] = useState<Removed[]>([]);
  const [toast, showToast] = useToast();
  useTitle(`${TABS.find((t) => t.id === page)?.label ?? ''} | نصاب`);
  useEffect(() => {
    setBook((b) => (b.pinned ? b : { ...b, pinned: true }));
  }, [setBook]);

  const { entries, prices, start, cycle, payments } = book;
  const result = calc(entries, prices);
  const paid = round2(payments.filter((p) => p.cycle === cycle).reduce((a, p) => a + p.amount - (p.toCarry ?? 0), 0));
  const carry = round2(Math.max(0, book.owed - payments.reduce((a, p) => a + (p.toCarry ?? 0), 0)));
  const due = round2(Math.max(0, result.zakat - paid) + carry);
  const empty = entries.length === 0;
  const setEntries = (fn: (list: Entry[]) => Entry[]) => setBook((b) => ({ ...b, entries: fn(b.entries) }));
  const step = STEPS.find((st) => st.id === (param || 'cash'));
  const adding = page === 'log' && param === 'new';
  const detail = page === 'log' && !!param && param !== 'new';

  const changeStart = (iso: string, fresh: boolean) => {
    /* a completed hawl opens a new cycle, carrying the unpaid amount only if it reached the nisab; otherwise only the start date moves */
    const closes = fresh && today() >= hawlEnd(start);
    const unpaid = result.reached ? Math.max(0, result.zakat - paid) : 0;
    setBook((b) => (closes ? { ...b, start: iso, cycle: `h-${uid()}`, owed: round2(b.owed + unpaid) } : { ...b, start: iso }));
  };
  useStartBlank(() => {
    const seeded = seedBook();
    const entryIds = new Set(seeded.entries.map((e) => e.id));
    const paymentIds = new Set(seeded.payments.map((p) => p.id));
    setBook((b) => {
      const own = b.payments.filter((p) => !paymentIds.has(p.id)).map((p) => ({ ...p, toCarry: 0 }));
      const year = own.length ? {} : { start: today(), cycle: `h-${uid()}` };
      return { ...b, ...year, entries: b.entries.filter((e) => !entryIds.has(e.id)), payments: own, owed: 0 };
    });
    setRemoved([]);
    go('assets', 'cash');
  });
  const removePayment = (id: string) => {
    setBook((b) => ({ ...b, payments: b.payments.filter((p) => p.id !== id) }));
    showToast('حُذفت الدفعة');
    go('log');
  };

  let view: ReactNode;
  if (page === 'scale') {
    view = <ScalePage result={result} prices={prices} priceDate={book.priceDate} setPrices={(p) => setBook((b) => ({ ...b, prices: p, priceDate: today() }))} empty={empty} start={start} paid={paid} carry={carry} href={href} go={go} toast={showToast} />;
  } else if (page === 'assets') {
    view = step ? (
      <AssetsPage step={step.id} entries={entries} setEntries={setEntries} removed={removed} setRemoved={setRemoved} prices={prices} result={result} href={href} go={go} />
    ) : (
      <div className={x.body}>
        <Head title="الخطوة غير موجودة" />
        <p className={x.blank}>الرابط لا يطابق أي خطوة.</p>
        <Link to={href('assets', 'cash')} go={() => go('assets', 'cash')} className={x.primary}>
          اذهب إلى النقد
        </Link>
      </div>
    );
  } else if (page === 'result') {
    view = <ResultPage result={result} prices={prices} paid={paid} carry={carry} empty={empty} toast={showToast} href={href} go={go} />;
  } else if (page === 'year') {
    view = <YearPage key={start} result={result} start={start} paid={paid} carry={carry} onStart={changeStart} toast={showToast} />;
  } else if (detail) {
    const payment = payments.find((p) => p.id === param);
    view = <PaymentPage payment={payment} current={payment?.cycle === cycle} onDelete={removePayment} href={href} go={go} />;
  } else {
    view = <LogPage payments={payments} cycle={cycle} carry={carry} result={result} paid={paid} href={href} go={go} />;
  }

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${adding ? '' : param}`}
      aside={
        <div className={x.aside}>
          <p>نصاب</p>
          <span>حاسبة زكاة المال وسجل إخراجها.</span>
        </div>
      }
      tabs={
        <nav className={x.tabs} aria-label="أقسام التطبيق">
          {TABS.map((tab) => (
            <Link key={tab.id} to={href(tab.id)} go={() => go(tab.id)} current={page === tab.id} className={x.tab}>
              {tab.label}
            </Link>
          ))}
        </nav>
      }
      overlay={
        <>
          {adding && (
            <PaymentSheet
              remaining={due}
              onClose={() => go('log')}
              onSave={(p) => {
                setBook((b) => ({ ...b, payments: [{ ...p, id: `p-${uid()}`, cycle, toCarry: Math.min(carry, p.amount) }, ...b.payments] }));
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
