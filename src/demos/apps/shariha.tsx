import '@fontsource/almarai/400.css';
import '@fontsource/almarai/700.css';
import '@fontsource/noto-kufi-arabic/600.css';
import { useState, type FormEvent, type ReactNode } from 'react';
import x from './shariha.module.css';
import { PhoneStage, Sheet, arCount, gDate, sar, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast } from '../ui';

const PAGES = ['home', 'plan', 'lines', 'bills', 'travel', 'moves'] as const;
type Page = (typeof PAGES)[number];

const APP = 'شريحة';
const VAT = 0.15;
const LINE_FEE = 35;
const MAX_LINES = 5;
const CARD = 'مدى •••• 4417';
const ESIM_CODE = 'LPA:1$smdp.shariha.example$K7Q2-9DMX-44TA';

/* ───────── model ───────── */
interface Plan {
  data: number;
  minutes: number;
  sms: number;
  social: boolean;
}
interface Line {
  id: string;
  name: string;
  relation: string;
  number: string;
  used: number;
  cap: number;
  paused: boolean;
  /** GB gifted from the main plan, returned when the line is cancelled */
  gifted?: number;
}
interface Me {
  used: number;
  minutes: number;
  sms: number;
  bonus: number;
}
interface Move {
  id: string;
  label: string;
  date: string;
  amount: number;
}
interface Wallet {
  balance: number;
  moves: Move[];
}
interface BillItem {
  label: string;
  amount: number;
}
interface Bill {
  id: string;
  from: string;
  due: string;
  items: BillItem[];
  paidOn: string | null;
  method?: 'wallet' | 'card';
  txn?: string;
}
interface Account {
  name: string;
  number: string;
  renewDay: number;
}
interface Pass {
  id: string;
  zone: ZoneId;
  title: string;
  lineId: string;
  start: string;
  days: number;
  price: number;
}

const ME_ID = 'me';
const seedAccount = (): Account => ({ name: 'نوف الحربي', number: '055 120 4318', renewDay: Number(addDays(todayIso(), 9).slice(8)) });

const SEED_PLAN: Plan = { data: 40, minutes: 600, sms: 100, social: false };
const SEED_ME: Me = { used: 31.63, minutes: 387, sms: 8, bonus: 0 };
const SEED_LINES: Line[] = [
  { id: 'abdulrahman', name: 'عبدالرحمن', relation: 'ابن', number: '053 877 1092', used: 13.82, cap: 15, paused: false },
  { id: 'umfaisal', name: 'أم فيصل', relation: 'والدة', number: '056 201 9447', used: 3.07, cap: 20, paused: true },
  { id: 'lama', name: 'لمى عبدالله الحربي', relation: 'ابنة', number: '050 448 2176', used: 0.6, cap: 5, paused: false },
];

const seedWallet = (): Wallet => {
  const t = todayIso();
  return {
    balance: 137.25,
    moves: [
      { id: 'm1', label: 'سداد فاتورة', date: addDays(t, -8), amount: -257.6 },
      { id: 'm2', label: `شحن ${CARD}`, date: addDays(t, -12), amount: 85 },
      { id: 'm3', label: 'تجوال الخليج 2 جيجابايت', date: addDays(t, -17), amount: -29 },
      { id: 'm4', label: 'بيانات 2 جيجابايت', date: addDays(t, -23), amount: -12 },
      { id: 'm5', label: 'شحن Apple Pay', date: addDays(t, -31), amount: 50 },
    ],
  };
};

const seedBills = (): Bill[] => {
  const t = todayIso();
  const base = (label?: string, extra = 0): BillItem[] => [
    { label: 'باقة الخط الرئيسي', amount: 119 },
    { label: '3 خطوط إضافية', amount: LINE_FEE * 3 },
    ...(label ? [{ label, amount: extra }] : []),
  ];
  return [
    { id: '4471-208-9316', from: addDays(t, -51), due: addDays(t, -3), items: base('مكالمات خارج الباقة', 18.4), paidOn: null },
    { id: '4471-197-0542', from: addDays(t, -81), due: addDays(t, -33), items: base(), paidOn: addDays(t, -8), method: 'wallet', txn: '80316524' },
    { id: '4471-186-7720', from: addDays(t, -111), due: addDays(t, -63), items: base('تجوال بيانات، الإمارات', 46.75), paidOn: addDays(t, -66), method: 'card', txn: '79042188' },
  ];
};

const planPrice = (p: Plan) => Math.round(29 + p.data * 1.6 + (p.minutes / 100) * 4 + (p.sms / 100) * 2 + (p.social ? 19 : 0));
const subtotal = (items: BillItem[]) => items.reduce((a, i) => a + i.amount, 0);
const withVat = (n: number) => Math.round(n * (1 + VAT) * 100) / 100;
const money = (n: number) => sar(n, Number.isInteger(n) ? 0 : 2);
const riyals = (n: number) => sar(n, 2);
const gb = (n: number) => (Math.round(n * 100) / 100).toLocaleString('en-US');
const billTotal = (b: Bill) => withVat(subtotal(b.items));
const isOverdue = (b: Bill) => !b.paidOn && b.due < todayIso();
const days = (n: number) => arCount(n, 'يوم واحد', 'يومين', 'أيام', 'يوماً');

/** next date (strictly after today) that falls on the renewal day, clamped to short months */
function nextRenewal(day: number) {
  const today = todayIso();
  const [y, m] = today.split('-').map(Number);
  const at = (offset: number) => {
    const last = new Date(Date.UTC(y, m + offset, 0)).getUTCDate();
    return new Date(Date.UTC(y, m - 1 + offset, Math.min(day, last))).toISOString().slice(0, 10);
  };
  const date = at(0) > today ? at(0) : at(1);
  return { date, left: Math.round((Date.parse(date) - Date.parse(today)) / 86_400_000) };
}

function downloadCsv(moves: Move[]) {
  const rows = [['التاريخ', 'الحركة', 'المبلغ (ر.س)'], ...moves.map((m) => [m.date, m.label, m.amount.toFixed(2)])];
  // quote every cell and neutralise spreadsheet formulas in text cells
  const cell = (v: string) => `"${(/^[=+@]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
  const url = URL.createObjectURL(new Blob(['\uFEFF' + rows.map((row) => row.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'shariha-balance.csv';
  link.click();
  URL.revokeObjectURL(url);
}

/** Arabic keyboards type their own digits and decimal mark; inputs are parsed as Latin */
const latin = (v: string) => v.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/٫/g, '.');

/* ───────── billing-cycle ruler ───────── */
const CYCLE = 30;

/** day inside the current 30-day cycle, counted from the latest bill; undefined with no bills */
function cycleDay(from?: string) {
  if (!from) return undefined;
  const since = Math.round((Date.parse(todayIso()) - Date.parse(from)) / 86_400_000);
  return (((since % CYCLE) + CYCLE) % CYCLE) + 1;
}

function Ruler({ used, total, day }: { used: number; total: number; day?: number }) {
  const share = total > 0 ? Math.max(0, Math.min(100, (used / total) * 100)) : 100;
  const at = day ? (day / CYCLE) * 100 : 0;
  const tone = share >= 100 ? 'bad' : day && share > at ? 'warn' : undefined;
  const pace = tone === 'bad' ? 'نفدت بيانات هذه الدورة' : tone === 'warn' ? 'الاستهلاك أسرع من أيام الدورة' : day ? 'الاستهلاك ضمن أيام الدورة' : '';
  const label = [`استهلكت ${Math.round(share)}% من البيانات`, day ? `اليوم ${day} من ${CYCLE}` : '', pace].filter(Boolean).join('، ');
  return (
    <div className={x.ruler} data-tone={tone}>
      <div role="img" aria-label={label}>
        <div className={x.scale}>
          <div className={x.ticks}>
            {Array.from({ length: CYCLE }, (_, i) => <span key={i} />)}
          </div>
          <i className={x.used} style={{ width: `${share}%` }} />
          {day && <i className={x.mark} style={{ insetInlineStart: `${at}%` }} />}
        </div>
        {day && (
          <span className={x.markLabel} style={{ marginInlineStart: `clamp(0px, calc(${at}% - 54px), calc(100% - 108px))` }}>
            اليوم {day} من {CYCLE}
          </span>
        )}
      </div>
      {pace && <p className={x.pace}>{pace}</p>}
    </div>
  );
}

function Nothing({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className={x.nothing}>
      <strong>{title}</strong>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}

function Head({ title, back, children }: { title: ReactNode; back?: ReactNode; children?: ReactNode }) {
  return (
    <header className={x.head}>
      {back}
      <h1>{title}</h1>
      {children}
    </header>
  );
}

function Slider({ label, value, min, max, step, unit, onChange }: { label: string; value: number; min: number; max: number; step: number; unit: string; onChange: (n: number) => void }) {
  return (
    <label className={x.slider}>
      <span className={x.sliderTop}>
        <span>{label}</span>
        <span>
          <b className={x.num}>{value.toLocaleString('en-US')}</b> {unit}
        </span>
      </span>
      <span className={x.range}>
        <i style={{ width: `calc(10px + (100% - 20px) * ${Math.max(0, Math.min(1, (value - min) / (max - min)))})` }} />
        <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      </span>
    </label>
  );
}

type Say = (text: string, tone?: 'ok' | 'err') => void;

/* ───────── sheets ───────── */
const AMOUNTS = [30, 50, 100, 200];

function RechargeSheet({ onClose, onDone }: { onClose: () => void; onDone: (amount: number) => void }) {
  const [amount, setAmount] = useState('50');
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const n = Number(latin(amount));
    if (!Number.isInteger(n) || n < 10 || n > 1000) {
      setError('أدخل مبلغاً صحيحاً بين 10 و1,000 ر.س');
      return;
    }
    run(() => onDone(n));
  };
  return (
    <Sheet title="شحن الرصيد" onClose={onClose}>
      <form className={x.stack} onSubmit={submit} noValidate>
        <div className={x.chips} role="group" aria-label="مبالغ سريعة">
          {AMOUNTS.map((a) => (
            <button key={a} type="button" className={x.chip} aria-pressed={amount === String(a)} onClick={() => { setAmount(String(a)); setError(''); }}>
              {money(a)}
            </button>
          ))}
        </div>
        <label className={x.field}>
          <span>المبلغ (ر.س)</span>
          <input className={x.input} inputMode="numeric" dir="ltr" value={amount} aria-invalid={!!error} onChange={(e) => { setAmount(e.target.value); setError(''); }} />
        </label>
        {error && <p className={x.error} role="alert">{error}</p>}
        <p className={x.note}>الدفع من {CARD}</p>
        <button type="submit" className={x.btnPrimary} disabled={pending}>
          {pending ? 'جارٍ الشحن…' : Number(latin(amount)) > 0 ? `اشحن ${money(Number(latin(amount)))}` : 'اشحن الرصيد'}
        </button>
      </form>
    </Sheet>
  );
}

const ADDONS = [
  { gb: 2, price: 12 },
  { gb: 5, price: 25 },
  { gb: 12, price: 49 },
];

function AddonSheet({ balance, onClose, onBuy, onRecharge }: { balance: number; onClose: () => void; onBuy: (gbs: number, price: number) => void; onRecharge: () => void }) {
  const [pick, setPick] = useState(1);
  const [pending, run] = usePending();
  const addon = ADDONS[pick];
  const short = balance < addon.price;
  return (
    <Sheet title="بيانات إضافية" onClose={onClose}>
      <div className={x.stack}>
        <div className={x.options} role="group" aria-label="اختر الحزمة">
          {ADDONS.map((a, i) => (
            <button key={a.gb} type="button" className={x.option} aria-pressed={pick === i} onClick={() => setPick(i)}>
              <b>
                <span className={x.num}>{a.gb}</span> جيجابايت
              </b>
              <span>{money(a.price)}</span>
            </button>
          ))}
        </div>
        <p className={x.note}>الأسعار شاملة ضريبة القيمة المضافة. رصيدك {money(balance)}</p>
        {short ? (
          <>
            <p className={x.error} role="alert">الرصيد لا يكفي. ينقصك {money(addon.price - balance)}.</p>
            <button type="button" className={x.btnPrimary} onClick={onRecharge}>اشحن الرصيد</button>
          </>
        ) : (
          <button type="button" className={x.btnPrimary} disabled={pending} onClick={() => run(() => onBuy(addon.gb, addon.price))}>
            {pending ? 'جارٍ التفعيل…' : `أضف ${addon.gb} جيجابايت بمبلغ ${money(addon.price)}`}
          </button>
        )}
      </div>
    </Sheet>
  );
}

/* ───────── eSIM activation ───────── */
const NUMBERS = ['054 733 0126', '053 390 8815', '055 961 2204'];
const STEPS = ['المستخدم', 'الرقم', 'الجهاز', 'التفعيل'];
const RELATIONS = ['زوج', 'ابن', 'ابنة', 'والد', 'والدة', 'آخر'];

function QrArt({ seed }: { seed: string }) {
  const n = 21;
  const base = [...seed].reduce((a, c) => a + c.charCodeAt(0), 7);
  const finder = (r: number, c: number) => (r < 8 && c < 8) || (r < 8 && c > n - 9) || (r > n - 9 && c < 8);
  const cells: ReactNode[] = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!finder(r, c) && (r * 31 + c * 17 + r * c * 7 + base) % 5 < 2) cells.push(<rect key={`${r}-${c}`} x={c} y={r} width="1" height="1" />);
    }
  }
  return (
    <svg className={x.qr} viewBox="-2 -2 25 25" role="img" aria-label="رمز تفعيل توضيحي غير قابل للمسح">
      {cells}
      {[[0, 0], [n - 7, 0], [0, n - 7]].map(([cx, cy]) => (
        <g key={`${cx}-${cy}`}>
          <path fillRule="evenodd" d={`M${cx} ${cy}h7v7h-7zM${cx + 1} ${cy + 1}v5h5v-5z`} />
          <rect x={cx + 2} y={cy + 2} width="3" height="3" />
        </g>
      ))}
    </svg>
  );
}

function Activate({ back, taken, onDone, say }: { back: ReactNode; taken: string[]; onDone: (line: Line) => void; say: Say }) {
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [relation, setRelation] = useState('ابن');
  const [number, setNumber] = useState('');
  const [cap, setCap] = useState(10);
  const [checks, setChecks] = useState([false, false]);
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const free = NUMBERS.filter((n) => !taken.includes(n));

  const next = (e: FormEvent) => {
    e.preventDefault();
    if (step === 0 && name.trim().length < 2) return setError('اكتب اسم مستخدم الخط (حرفان على الأقل).');
    if (step === 1 && !number) return setError('اختر رقماً للخط الجديد.');
    if (step === 2 && !checks.every(Boolean)) return setError('أكّد البندين قبل المتابعة.');
    setError('');
    if (step < 3) return setStep(step + 1);
    run(() => onDone({ id: uid(), name: name.trim(), relation, number, used: 0, cap, paused: false }), 1800);
  };

  const copy = () => {
    navigator.clipboard?.writeText(ESIM_CODE).then(
      () => say('نُسخ رمز التفعيل'),
      () => say('تعذّر النسخ، انقل الرمز يدوياً', 'err'),
    );
  };

  return (
    <>
      <Head title="تفعيل شريحة إلكترونية" back={back} />
      <div className={x.steps}>
        <p>الخطوة {step + 1} من 4: {STEPS[step]}</p>
        <div aria-hidden="true">
          {STEPS.map((label, i) => <i key={label} data-on={i <= step || undefined} />)}
        </div>
      </div>
      <form className={`${x.body} ${x.stack}`} onSubmit={next} noValidate>
        {step === 0 && (
          <>
            <label className={x.field}>
              <span>اسم المستخدم</span>
              <input className={x.input} value={name} maxLength={24} aria-invalid={!!error} onChange={(e) => { setName(e.target.value); setError(''); }} />
            </label>
            <label className={x.field}>
              <span>صلة القرابة</span>
              <select className={x.input} value={relation} onChange={(e) => setRelation(e.target.value)}>
                {RELATIONS.map((r) => <option key={r}>{r}</option>)}
              </select>
            </label>
          </>
        )}
        {step === 1 && (
          <>
            <div className={x.options} role="group" aria-label="الأرقام المتاحة">
              {free.map((n) => (
                <button key={n} type="button" className={x.option} aria-pressed={number === n} onClick={() => { setNumber(n); setError(''); }}>
                  <b className={x.num}>{n}</b>
                  <span>{number === n ? 'محدد' : 'متاح'}</span>
                </button>
              ))}
            </div>
            <Slider label="حد البيانات الشهري" value={cap} min={2} max={50} step={1} unit="جيجابايت" onChange={setCap} />
            <p className={x.note}>يضاف {money(LINE_FEE)} شهرياً قبل الضريبة إلى فاتورتك.</p>
          </>
        )}
        {step === 2 && (
          <div className={x.checks}>
            {['جهاز المستخدم يدعم الشريحة الإلكترونية', 'الجهاز متصل بشبكة واي فاي'].map((label, i) => (
              <label key={label}>
                <input type="checkbox" checked={checks[i]} onChange={(e) => { setChecks(checks.map((c, j) => (j === i ? e.target.checked : c))); setError(''); }} />
                <span>{label}</span>
              </label>
            ))}
          </div>
        )}
        {step === 3 && (
          <div className={x.activate}>
            <p>افتح إعدادات الشبكة في جهاز {name.trim()} ثم امسح الرمز.</p>
            <QrArt seed={number} />
            <button type="button" className={x.code} onClick={copy} aria-label="نسخ رمز التفعيل">
              <span dir="ltr">{ESIM_CODE}</span>
              <Icon name="copy" size={16} />
            </button>
          </div>
        )}
        {error && <p className={x.error} role="alert">{error}</p>}
        <div className={x.actions}>
          {step > 0 && (
            <button type="button" className={x.btn} disabled={pending} onClick={() => { setStep(step - 1); setError(''); }}>السابق</button>
          )}
          <button type="submit" className={`${x.btnPrimary} ${x.grow}`} disabled={pending || (step === 1 && !free.length)}>
            {step < 3 ? 'التالي' : pending ? 'جارٍ تثبيت الشريحة…' : 'مسحت الرمز، فعّل الخط'}
          </button>
        </div>
        <p className={x.srStatus} role="status">{pending ? 'جارٍ تثبيت الشريحة' : ''}</p>
      </form>
    </>
  );
}

/* ───────── line detail ───────── */
function LineDetail({ line, spare, day, back, onChange, onGift, onRemove }: { line: Line; spare: number; day?: number; back: ReactNode; onChange: (l: Line) => void; onGift: () => void; onRemove: () => void }) {
  const left = Math.max(0, line.cap - line.used);
  return (
    <>
      <Head title={`خط ${line.name}`} back={back} />
      <section className={x.cycle}>
        <p className={x.figure}><b className={x.num}>{gb(left)}</b> جيجابايت متبقية من {line.cap}</p>
        <Ruler used={line.used} total={line.cap} day={day} />
        <p className={x.cycleMeta}>{line.relation}، <span className={x.num}>{line.number}</span>، {line.paused ? 'البيانات موقوفة' : 'البيانات تعمل'}</p>
      </section>
      <div className={`${x.body} ${x.stack}`}>
        <Slider label="حد البيانات الشهري" value={line.cap} min={2} max={50} step={1} unit="جيجابايت" onChange={(cap) => onChange({ ...line, cap })} />
        {line.used > line.cap && <p className={x.error} role="alert">الاستهلاك تجاوز الحد الجديد، لن تعمل البيانات حتى الدورة القادمة.</p>}
        <button type="button" className={x.action} aria-pressed={line.paused} onClick={() => onChange({ ...line, paused: !line.paused })}>
          <Icon name={line.paused ? 'play' : 'pause'} />
          <span>{line.paused ? 'استئناف البيانات' : 'إيقاف البيانات مؤقتاً'}</span>
        </button>
        <button type="button" className={x.action} disabled={spare < 1} onClick={onGift}>
          <Icon name="gift" />
          <span>أهدِ 1 جيجابايت من باقتي</span>
          <small>{spare < 1 ? 'رصيدك من البيانات لا يكفي' : `متبقي لك ${gb(spare)}`}</small>
        </button>
        <button type="button" className={x.btnDanger} onClick={onRemove}>
          <Icon name="trash" size={16} /> إلغاء الخط
        </button>
      </div>
    </>
  );
}

/* ───────── plan builder ───────── */
function Builder({ plan, onApply }: { plan: Plan; onApply: (p: Plan) => void }) {
  const [draft, setDraft] = useState(plan);
  const [confirm, setConfirm] = useState(false);
  const price = planPrice(draft);
  const diff = price - planPrice(plan);
  const changed = draft.data !== plan.data || draft.minutes !== plan.minutes || draft.sms !== plan.sms || draft.social !== plan.social;
  return (
    <>
      <Head title="تغيير الباقة" />
      <div className={`${x.body} ${x.stack}`}>
        <Slider label="البيانات" value={draft.data} min={1} max={Math.max(150, plan.data)} step={1} unit="جيجابايت" onChange={(data) => setDraft({ ...draft, data })} />
        <Slider label="دقائق المكالمات" value={draft.minutes} min={100} max={2000} step={100} unit="دقيقة" onChange={(minutes) => setDraft({ ...draft, minutes })} />
        <Slider label="الرسائل النصية" value={draft.sms} min={0} max={500} step={50} unit="رسالة" onChange={(sms) => setDraft({ ...draft, sms })} />
        <label className={x.toggle}>
          <input type="checkbox" checked={draft.social} onChange={(e) => setDraft({ ...draft, social: e.target.checked })} />
          <span>
            <b>تطبيقات التواصل بلا احتساب</b>
            <small>{money(19)} شهرياً قبل الضريبة</small>
          </span>
        </label>
      </div>
      <div className={x.priceBar}>
        <dl>
          <div>
            <dt>السعر الشهري</dt>
            <dd>{money(price)}</dd>
          </div>
          <div>
            <dt>الفرق</dt>
            <dd>{diff === 0 ? 'لا يوجد' : <><span className={x.num}>{diff > 0 ? '+' : '−'}{Math.abs(diff)}</span> ر.س</>}</dd>
          </div>
          <div>
            <dt>مع الضريبة</dt>
            <dd>{money(withVat(price))}</dd>
          </div>
        </dl>
        {confirm ? (
          <div role="group" aria-label="تأكيد تغيير الباقة">
            <p>تُطبّق الباقة الآن بسعر {money(price)} شهرياً قبل الضريبة.</p>
            <div className={x.actions}>
              <button type="button" className={x.btnPrimary} onClick={() => { setConfirm(false); onApply(draft); }}>أكّد التغيير</button>
              <button type="button" className={x.btn} onClick={() => setConfirm(false)}>رجوع</button>
            </div>
          </div>
        ) : (
          <div className={x.actions}>
            <button type="button" className={x.btn} disabled={!changed} onClick={() => setDraft(plan)}>تراجع</button>
            <button type="button" className={`${x.btnPrimary} ${x.grow}`} disabled={!changed} onClick={() => setConfirm(true)}>غيّر الباقة</button>
          </div>
        )}
      </div>
    </>
  );
}

/* ───────── roaming ───────── */
type ZoneId = 'gulf' | 'europe' | 'asia';
const ZONES: { id: ZoneId; label: string; places: string; passes: { gb: number; days: number; price: number }[] }[] = [
  { id: 'gulf', label: 'الخليج', places: 'الإمارات، قطر، الكويت، البحرين، عُمان', passes: [{ gb: 2, days: 3, price: 29 }, { gb: 8, days: 10, price: 79 }, { gb: 20, days: 30, price: 169 }] },
  { id: 'europe', label: 'أوروبا', places: 'فرنسا، إيطاليا، إسبانيا، سويسرا، النمسا', passes: [{ gb: 3, days: 7, price: 69 }, { gb: 10, days: 15, price: 149 }, { gb: 25, days: 30, price: 289 }] },
  { id: 'asia', label: 'آسيا', places: 'ماليزيا، إندونيسيا، تايلند، تركيا، اليابان', passes: [{ gb: 3, days: 7, price: 59 }, { gb: 10, days: 15, price: 129 }, { gb: 25, days: 30, price: 249 }] },
];

function Travel({ passes, owners, balance, onBuy, onCancel, onRecharge }: { passes: Pass[]; owners: { id: string; name: string }[]; balance: number; onBuy: (p: Pass) => void; onCancel: (p: Pass) => void; onRecharge: () => void }) {
  const today = todayIso();
  const [zoneId, setZone] = useState<ZoneId>('gulf');
  const [pick, setPick] = useState(1);
  const [lineId, setLine] = useState(ME_ID);
  const [start, setStart] = useState(addDays(today, 1));
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const zone = ZONES.find((z) => z.id === zoneId) ?? ZONES[0];
  const pass = zone.passes[pick];
  const short = balance < pass.price;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!start || start < today) return setError('اختر تاريخ سفر من اليوم فصاعداً.');
    if (passes.some((p) => p.lineId === lineId && p.zone === zoneId && p.start < addDays(start, pass.days) && start < addDays(p.start, p.days)))
      return setError('توجد باقة لنفس الخط والوجهة في هذه الأيام.');
    setError('');
    run(() => onBuy({ id: uid(), zone: zoneId, title: `${zone.label} ${pass.gb} جيجابايت`, lineId, start, days: pass.days, price: pass.price }));
  };

  return (
    <>
      <Head title="باقات التجوال" />
      <form className={`${x.body} ${x.stack}`} onSubmit={submit} noValidate>
        <div className={x.chips} role="group" aria-label="الوجهة">
          {ZONES.map((z) => (
            <button key={z.id} type="button" className={x.chip} aria-pressed={zoneId === z.id} onClick={() => { setZone(z.id); setError(''); }}>{z.label}</button>
          ))}
        </div>
        <p className={x.note}>تشمل: {zone.places}. الأسعار شاملة ضريبة القيمة المضافة.</p>
        <fieldset className={x.passes}>
          <legend className={x.srStatus}>الباقة</legend>
          {zone.passes.map((p, i) => (
            <label key={p.days} className={x.pass}>
              <input type="radio" name="pass" checked={pick === i} onChange={() => { setPick(i); setError(''); }} />
              <span><b className={x.num}>{p.gb}</b> جيجابايت</span>
              <span>{arCount(p.days, 'يوم', 'يومان', 'أيام', 'يوماً')}</span>
              <strong>{money(p.price)}</strong>
            </label>
          ))}
        </fieldset>
        <label className={x.field}>
          <span>الخط</span>
          <select className={x.input} value={lineId} onChange={(e) => { setLine(e.target.value); setError(''); }}>
            {owners.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        </label>
        <label className={x.field}>
          <span>تاريخ بدء الباقة</span>
          <span className={x.date}>
            <input type="date" className={x.input} value={start} min={today} aria-invalid={!!error} onClick={(e) => e.currentTarget.showPicker?.()} onChange={(e) => { setStart(e.target.value); setError(''); }} />
            <span aria-hidden="true">{start ? gDate(start, { day: 'numeric', month: 'long', year: 'numeric' }) : 'اختر التاريخ'}</span>
          </span>
        </label>
        {error && <p className={x.error} role="alert">{error}</p>}
        {short ? (
          <>
            <p className={x.error}>رصيدك {money(balance)}، ينقصك {money(pass.price - balance)}.</p>
            <button type="button" className={x.btnPrimary} onClick={onRecharge}>اشحن الرصيد</button>
          </>
        ) : (
          <button type="submit" className={x.btnPrimary} disabled={pending}>{pending ? 'جارٍ الحجز…' : `اشترِ من الرصيد بمبلغ ${money(pass.price)}`}</button>
        )}
      </form>
      <section className={x.body}>
        <h2>باقاتي</h2>
        {passes.length === 0 ? (
          <Nothing title="لا توجد باقات تجوال" hint="اختر وجهتك أعلاه لتظهر الباقة هنا." />
        ) : (
          <ul className={x.list}>
            {passes.map((p) => (
              <li key={p.id} className={x.row}>
                <span className={x.grow}>
                  <b>{p.title}</b>
                  <small>
                    {owners.find((o) => o.id === p.lineId)?.name ?? 'خط ملغى'}، تبدأ {gDate(p.start)}
                  </small>
                </span>
                {p.start > today ? (
                  <button type="button" className={`${x.btnDanger} ${x.sm}`} onClick={() => onCancel(p)}>إلغاء</button>
                ) : (
                  <em>{addDays(p.start, p.days) > today ? 'بدأت، لا تُسترد' : 'منتهية'}</em>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

/* ───────── bill detail ───────── */
function BillDetail({ bill, balance, back, onPay, say }: { bill: Bill; balance: number; back: ReactNode; onPay: (from: 'wallet' | 'card') => void; say: Say }) {
  const [method, setMethod] = useState<'wallet' | 'card'>('card');
  const [pending, run] = usePending();
  const sub = subtotal(bill.items);
  const total = withVat(sub);
  const short = method === 'wallet' && balance < total;
  const vat = Math.round((total - sub) * 100) / 100;
  const status = bill.paidOn ? `سُددت في ${gDate(bill.paidOn)}` : `تاريخ الاستحقاق ${gDate(bill.due)}`;
  const copy = () => {
    const text = [
      `فاتورة ${APP} رقم ${bill.id}`,
      ...bill.items.map((i) => `${i.label}: ${riyals(i.amount)}`),
      `ضريبة القيمة المضافة 15%: ${riyals(vat)}`,
      `الإجمالي: ${riyals(total)}`,
      status,
    ].join('\n');
    const fail = () => say('تعذّر النسخ من هذا المتصفح', 'err');
    if (!navigator.clipboard) return fail();
    navigator.clipboard.writeText(text).then(() => say('نُسخت الفاتورة'), fail);
  };
  return (
    <>
      <Head title={`فاتورة ${gDate(bill.from, { month: 'long' })}`} back={back} />
      <div className={`${x.body} ${x.stack}`}>
        <dl className={`${x.receipt} ${x.printable}`}>
          <div>
            <dt>رقم الفاتورة</dt>
            <dd dir="ltr">{bill.id}</dd>
          </div>
          {bill.items.map((i) => (
            <div key={i.label}>
              <dt>{i.label}</dt>
              <dd>{riyals(i.amount)}</dd>
            </div>
          ))}
          <div>
            <dt>ضريبة القيمة المضافة 15%</dt>
            <dd>{riyals(vat)}</dd>
          </div>
          <div className={x.total}>
            <dt>الإجمالي</dt>
            <dd>{riyals(total)}</dd>
          </div>
          <div>
            <dt>{bill.paidOn ? 'تاريخ السداد' : 'تاريخ الاستحقاق'}</dt>
            <dd>{gDate(bill.paidOn ?? bill.due)}</dd>
          </div>
          {bill.paidOn && bill.method && (
            <div>
              <dt>طريقة الدفع</dt>
              <dd>{bill.method === 'card' ? CARD : 'من الرصيد'}</dd>
            </div>
          )}
          {bill.paidOn && bill.txn && (
            <div>
              <dt>رقم العملية</dt>
              <dd dir="ltr">{bill.txn}</dd>
            </div>
          )}
        </dl>
        <div className={x.textLinks}>
          <button type="button" className={x.textLink} onClick={copy}>نسخ للواتساب</button>
          <button type="button" className={x.textLink} onClick={() => window.print()}>طباعة / PDF</button>
        </div>
        {bill.paidOn ? (
          <p className={x.paid}>
            <Icon name="check" /> سُددت في {gDate(bill.paidOn)}
          </p>
        ) : (
          <>
            {isOverdue(bill) && <p className={x.error}><span className={x.lateTag}>متأخرة</span> استحقت في {gDate(bill.due)}</p>}
            <div className={x.chips} role="group" aria-label="طريقة السداد">
              <button type="button" className={x.chip} aria-pressed={method === 'card'} onClick={() => setMethod('card')}>{CARD}</button>
              <button type="button" className={x.chip} aria-pressed={method === 'wallet'} onClick={() => setMethod('wallet')}>من الرصيد</button>
            </div>
            {short && <p className={x.error} role="alert">رصيدك {money(balance)}، ينقصك {riyals(total - balance)}.</p>}
            <button type="button" className={x.btnPrimary} disabled={pending || short} onClick={() => run(() => onPay(method), 900)}>
              {pending ? 'جارٍ السداد…' : `سدّد ${riyals(total)}`}
            </button>
          </>
        )}
      </div>
    </>
  );
}

/* ───────── own numbers ───────── */
/* ───────── balance history ───────── */
const FILTERS = [
  { id: 'all', label: 'الكل' },
  { id: 'in', label: 'شحن' },
  { id: 'out', label: 'خصم' },
] as const;

function MoveList({ moves }: { moves: Move[] }) {
  return (
    <ul className={x.list}>
      {moves.map((m) => (
        <li key={m.id} className={x.row}>
          <span className={x.grow}>
            <b>{m.label}</b>
            <small>{gDate(m.date)}</small>
          </span>
          <em className={m.amount > 0 ? x.in : undefined}>
            <span className={x.num}>{m.amount > 0 ? '+' : '−'}{Math.abs(m.amount).toFixed(2)}</span> ر.س
          </em>
        </li>
      ))}
    </ul>
  );
}

function History({ moves, back }: { moves: Move[]; back: ReactNode }) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['id']>('all');
  const shown = moves.filter((m) => filter === 'all' || (filter === 'in' ? m.amount > 0 : m.amount < 0));
  const sum = (sign: 1 | -1) => moves.reduce((a, m) => (m.amount * sign > 0 ? a + Math.abs(m.amount) : a), 0);
  return (
    <>
      <Head title="حركات الرصيد" back={back} />
      <div className={`${x.body} ${x.stack}`}>
        <dl className={x.receipt}>
          <div>
            <dt>إجمالي الشحن</dt>
            <dd>{riyals(sum(1))}</dd>
          </div>
          <div>
            <dt>إجمالي الخصم</dt>
            <dd>{riyals(sum(-1))}</dd>
          </div>
        </dl>
        <div className={x.chips} role="group" aria-label="نوع الحركة">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" className={x.chip} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>{f.label}</button>
          ))}
        </div>
        {shown.length === 0 ? <Nothing title="لا توجد حركات" /> : <MoveList moves={shown} />}
        <button type="button" className={x.btn} disabled={!shown.length} onClick={() => downloadCsv(shown)}>تصدير CSV</button>
      </div>
    </>
  );
}

/* ───────── app ───────── */
type SheetKind = 'recharge' | 'addon' | null;
type Ask = { kind: 'line'; line: Line } | { kind: 'pass'; pass: Pass } | null;

const TITLES: Record<Page, string> = { home: 'الرئيسية', plan: 'باقتي', lines: 'العائلة', bills: 'الفواتير', travel: 'التجوال', moves: 'حركات الرصيد' };

export default function Shariha() {
  const { page, param, go, href } = useRoute<Page>('shariha', PAGES, 'home');
  useTitle(`${APP}: ${TITLES[page]}`);
  const [plan, setPlan] = usePersisted<Plan>('shariha:plan', SEED_PLAN);
  const [me, setMe] = usePersisted<Me>('shariha:me2', SEED_ME);
  const [lines, setLines] = usePersisted<Line[]>('shariha:lines2', SEED_LINES);
  const [wallet, setWallet] = usePersisted<Wallet>('shariha:wallet2', seedWallet);
  const [bills, setBills] = usePersisted<Bill[]>('shariha:bills2', seedBills);
  const [passes, setPasses] = usePersisted<Pass[]>('shariha:passes', []);
  const [account] = usePersisted<Account>('shariha:account', seedAccount);
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [ask, setAsk] = useState<Ask>(null);
  const [toast, say] = useToast();

  // clears seeded lines, bills, movements and usage; what the visitor added or bought stays
  useStartBlank(() => {
    const seeded = seedWallet();
    const seededLines = new Set(SEED_LINES.map((l) => l.id));
    const seededMoves = new Set(seeded.moves.map((m) => m.id));
    const seededBills = new Set(seedBills().map((b) => b.id));
    setLines((all) => all.filter((l) => !seededLines.has(l.id)));
    setBills((all) => all.filter((b) => !seededBills.has(b.id)));
    setPasses((all) => all.filter((p) => !seededLines.has(p.lineId)));
    setWallet((w) => {
      const moves = w.moves.filter((m) => !seededMoves.has(m.id));
      return { balance: Math.max(0, Math.round(moves.reduce((sum, m) => sum + m.amount, 0) * 100) / 100), moves };
    });
    setMe((m) => ({ used: 0, minutes: 0, sms: 0, bonus: m.bonus }));
    setSheet(null);
    setAsk(null);
  });

  const dataTotal = Math.max(0, plan.data + me.bonus);
  const dataLeft = Math.max(0, dataTotal - me.used);
  const unpaid = bills.filter((b) => !b.paidOn);
  const day = cycleDay(bills[0]?.from);
  const estimate = withVat(planPrice(plan) + lines.length * LINE_FEE);
  const owners = [{ id: ME_ID, name: account.name }, ...lines.map((l) => ({ id: l.id, name: l.name }))];

  const move = (amount: number, label: string) =>
    setWallet((w) => ({ balance: Math.round((w.balance + amount) * 100) / 100, moves: [{ id: uid(), label, date: todayIso(), amount }, ...w.moves] }));
  // with bills on file the renewal follows the ruler's 30-day cycle, otherwise the day the visitor entered
  const renewal = day ? { date: addDays(todayIso(), CYCLE + 1 - day), left: CYCLE + 1 - day } : nextRenewal(account.renewDay);
  const perDay = dataLeft / renewal.left;
  const backTo = (p: Page, label: string) => (
    <Link to={href(p)} go={() => go(p)} className={x.back}>
      <Icon name="arrowR" size={18} /> {label}
    </Link>
  );
  const missing = (p: Page, title: string, label: string) => (
    <>
      <Head title={title} />
      <Nothing title="ربما حُذف أو أن الرابط غير صحيح" action={backTo(p, label)} />
    </>
  );

  let view: ReactNode;
  if (page === 'home') {
    view = (
      <>
        <Head title={<span className={x.num}>{account.number}</span>}>
          <span className={x.owner}>{account.name}</span>
        </Head>
        {unpaid.length > 0 && (
          <ul className={`${x.list} ${x.body}`}>
            {unpaid.map((b) => (
              <li key={b.id}>
                <Link to={href('bills', b.id)} go={() => go('bills', b.id)} className={x.row}>
                  <span className={x.grow}>
                    <b>فاتورة بمبلغ {riyals(billTotal(b))}</b>
                    <small className={isOverdue(b) ? x.lateTag : x.dueTag}>
                      {isOverdue(b) ? 'متأخرة، استحقت في' : 'تستحق في'} {gDate(b.due)}
                    </small>
                  </span>
                  <Icon name="chevL" size={18} />
                </Link>
              </li>
            ))}
          </ul>
        )}
        <section className={x.cycle}>
          <p className={x.figure}><b className={x.num}>{gb(dataLeft)}</b> جيجابايت متبقية</p>
          <Ruler used={me.used} total={dataTotal} day={day} />
          <p className={x.cycleMeta}>تتجدد باقتك {gDate(renewal.date)}، بعد {days(renewal.left)}. لديك {gb(perDay)} جيجابايت لليوم.</p>
        </section>
        <div className={`${x.body} ${x.stack}`}>
          <div className={x.tableWrap}>
            <table className={x.table}>
              <thead>
                <tr>
                  <th scope="col">البند</th>
                  <th scope="col">المستخدم</th>
                  <th scope="col">المتبقي</th>
                  <th scope="col">الإجمالي</th>
                </tr>
              </thead>
              <tbody>
                {[
                  { label: 'البيانات (جيجابايت)', used: me.used, left: dataLeft, total: dataTotal },
                  { label: 'الدقائق', used: me.minutes, left: Math.max(0, plan.minutes - me.minutes), total: plan.minutes },
                  { label: 'الرسائل', used: me.sms, left: Math.max(0, plan.sms - me.sms), total: plan.sms },
                ].map((r) => (
                  <tr key={r.label}>
                    <th scope="row">{r.label}</th>
                    <td className={x.num}>{gb(r.used)}</td>
                    <td className={x.num}>{gb(r.left)}</td>
                    <td className={x.num}>{gb(r.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className={x.balance}>
            <span>
              <small>رصيدك</small>
              <b>{money(wallet.balance)}</b>
            </span>
            <button type="button" className={x.btnPrimary} onClick={() => setSheet('recharge')}>شحن</button>
          </div>
          <ul className={x.list}>
            <li>
              <button type="button" className={x.row} onClick={() => setSheet('addon')}>
                <span className={x.grow}>بيانات إضافية</span>
                <Icon name="chevL" size={18} />
              </button>
            </li>
            <li>
              <Link to={href('lines', 'new')} go={() => go('lines', 'new')} className={x.row}>
                <span className={x.grow}>شريحة إلكترونية</span>
                <Icon name="chevL" size={18} />
              </Link>
            </li>
            <li>
              <Link to={href('travel')} go={() => go('travel')} className={x.row}>
                <span className={x.grow}>باقات التجوال</span>
                <Icon name="chevL" size={18} />
              </Link>
            </li>
          </ul>
          <section>
            <h2>آخر حركات الرصيد</h2>
            {wallet.moves.length === 0 ? (
              <Nothing title="لا توجد حركات بعد" />
            ) : (
              <>
                <MoveList moves={wallet.moves.slice(0, 4)} />
                <Link to={href('moves')} go={() => go('moves')} className={x.textLink}>كل الحركات</Link>
              </>
            )}
          </section>
        </div>
      </>
    );
  } else if (page === 'moves') {
    view = <History moves={wallet.moves} back={backTo('home', 'الرئيسية')} />;
  } else if (page === 'plan') {
    view = <Builder plan={plan} onApply={(p) => { setPlan(p); say('تغيّرت الباقة'); go('home'); }} />;
  } else if (page === 'lines') {
    const line = lines.find((l) => l.id === param);
    const full = lines.length >= MAX_LINES || NUMBERS.every((n) => lines.some((l) => l.number === n));
    if (param === 'new' && !full) {
      view = (
        <Activate
          back={backTo('lines', 'العائلة')}
          taken={lines.map((l) => l.number)}
          say={say}
          onDone={(l) => { setLines((all) => [...all, l]); say(`فُعّل خط ${l.name}`); go('lines', l.id); }}
        />
      );
    } else if (line) {
      view = (
        <LineDetail
          key={line.id}
          line={line}
          spare={dataLeft}
          day={day}
          back={backTo('lines', 'العائلة')}
          onChange={(next) => setLines((all) => all.map((l) => (l.id === next.id ? next : l)))}
          onGift={() => {
            setMe({ ...me, bonus: me.bonus - 1 });
            setLines((all) => all.map((l) => (l.id === line.id ? { ...l, cap: l.cap + 1, gifted: (l.gifted ?? 0) + 1 } : l)));
            say(`أُضيف 1 جيجابايت إلى خط ${line.name}`);
          }}
          onRemove={() => setAsk({ kind: 'line', line })}
        />
      );
    } else if (param && param !== 'new') {
      view = missing('lines', 'الخط غير موجود', 'العائلة');
    } else {
      view = (
        <>
          <Head title="خطوط العائلة" />
          <div className={`${x.body} ${x.stack}`}>
            <p className={x.note}>{money(LINE_FEE)} شهرياً لكل خط إضافي قبل الضريبة.</p>
            {lines.length === 0 ? (
              <Nothing title="لا توجد خطوط إضافية" hint="أضف خطاً لأحد أفراد العائلة بشريحة إلكترونية." />
            ) : (
              <ul className={x.list}>
                {lines.map((l) => (
                  <li key={l.id}>
                    <Link to={href('lines', l.id)} go={() => go('lines', l.id)} className={x.row}>
                      <span className={x.grow}>
                        <b>{l.name}</b>
                        <small>{l.relation}، <span className={x.num}>{l.number}</span></small>
                      </span>
                      <span className={x.end}>
                        {l.paused ? <span className={x.dueTag}>موقوف مؤقتاً</span> : <>متبقي <span className={x.num}>{gb(Math.max(0, l.cap - l.used))}</span> من {l.cap} ج.ب</>}
                      </span>
                      <Icon name="chevL" size={18} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {full ? (
              <p className={x.note}>وصلت إلى الحد الأقصى للخطوط المتاحة.</p>
            ) : (
              <Link to={href('lines', 'new')} go={() => go('lines', 'new')} className={x.btnPrimary}>
                <Icon name="plus" size={18} /> أضف خطاً بشريحة إلكترونية
              </Link>
            )}
          </div>
        </>
      );
    }
  } else if (page === 'bills') {
    const bill = bills.find((b) => b.id === param);
    if (bill) {
      view = (
        <BillDetail
          key={bill.id}
          bill={bill}
          balance={wallet.balance}
          back={backTo('bills', 'الفواتير')}
          say={say}
          onPay={(from) => {
            if (from === 'wallet') move(-billTotal(bill), 'سداد فاتورة');
            const txn = String(Math.floor(10_000_000 + Math.random() * 90_000_000));
            setBills((all) => all.map((b) => (b.id === bill.id ? { ...b, paidOn: todayIso(), method: from, txn } : b)));
            say('سُددت الفاتورة');
          }}
        />
      );
    } else if (param) {
      view = missing('bills', 'الفاتورة غير موجودة', 'الفواتير');
    } else {
      view = (
        <>
          <Head title="الفواتير" />
          <div className={x.body}>
            <ul className={x.list}>
              <li className={x.row}>
                <span className={x.grow}>
                  <b>الدورة الحالية (تقديري)</b>
                  <small>الباقة {money(planPrice(plan))}، والخطوط الإضافية {money(lines.length * LINE_FEE)}</small>
                </span>
                <span className={x.end}>
                  <b>{riyals(estimate)}</b>
                  <small>شاملة الضريبة</small>
                </span>
              </li>
              {bills.map((b) => (
                <li key={b.id}>
                  <Link to={href('bills', b.id)} go={() => go('bills', b.id)} className={x.row}>
                    <span className={x.grow}>
                      <b>فاتورة {gDate(b.from, { month: 'long' })}</b>
                      <small className={b.paidOn ? x.paidTag : isOverdue(b) ? x.lateTag : x.dueTag}>{b.paidOn ? 'مسددة' : isOverdue(b) ? 'متأخرة' : 'غير مسددة'}</small>
                    </span>
                    <span className={x.end}>{riyals(billTotal(b))}</span>
                    <Icon name="chevL" size={18} />
                  </Link>
                </li>
              ))}
            </ul>
            {bills.length === 0 && <Nothing title="لا توجد فواتير سابقة" hint="تظهر فاتورتك هنا بعد أول دورة." />}
          </div>
        </>
      );
    }
  } else {
    view = (
      <Travel
        passes={passes}
        owners={owners}
        balance={wallet.balance}
        onRecharge={() => setSheet('recharge')}
        onBuy={(p) => { setPasses((all) => [p, ...all]); move(-p.price, `تجوال ${p.title}`); say('أُضيفت باقة التجوال'); }}
        onCancel={(pass) => setAsk({ kind: 'pass', pass })}
      />
    );
  }

  // what comes back when a line is cancelled: unused gifted GB and passes that have not started
  const refundable = ask?.kind === 'line' ? passes.filter((p) => p.lineId === ask.line.id && p.start > todayIso()) : [];
  const refund = refundable.reduce((a, p) => a + p.price, 0);
  const returned = ask?.kind === 'line' ? Math.round(Math.min(ask.line.gifted ?? 0, Math.max(0, ask.line.cap - ask.line.used)) * 100) / 100 : 0;

  const confirmAsk = () => {
    if (ask?.kind === 'line') {
      if (returned) setMe({ ...me, bonus: me.bonus + returned });
      if (refund) {
        setPasses((all) => all.filter((p) => !refundable.some((q) => q.id === p.id)));
        move(refund, 'استرداد تجوال خط ملغى');
      }
      setLines((all) => all.filter((l) => l.id !== ask.line.id));
      say(`أُلغي خط ${ask.line.name}`);
      go('lines');
    } else if (ask?.kind === 'pass') {
      setPasses((all) => all.filter((p) => p.id !== ask.pass.id));
      move(ask.pass.price, `استرداد تجوال ${ask.pass.title}`);
      say('أُلغيت الباقة وأُعيد المبلغ إلى رصيدك');
    }
    setAsk(null);
  };

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      aside={
        <div className={x.aside}>
          <p className={x.brand}>{APP}</p>
        </div>
      }
      tabs={
        <nav className={x.tabs} aria-label="أقسام التطبيق">
          {(['home', 'plan', 'lines', 'bills', 'travel'] as const).map((p) => (
            <Link key={p} to={href(p)} go={() => go(p)} current={p === (page === 'moves' ? 'home' : page)} className={x.tab}>
              {TITLES[p]}
              {p === 'bills' && unpaid.length > 0 && <span className={x.count}>({unpaid.length})</span>}
            </Link>
          ))}
        </nav>
      }
      overlay={
        <>
          {sheet === 'recharge' && (
            <RechargeSheet onClose={() => setSheet(null)} onDone={(n) => { move(n, `شحن ${CARD}`); setSheet(null); say(`شُحن رصيدك بمبلغ ${money(n)}`); }} />
          )}
          {sheet === 'addon' && (
            <AddonSheet
              balance={wallet.balance}
              onClose={() => setSheet(null)}
              onRecharge={() => setSheet('recharge')}
              onBuy={(gbs, price) => { move(-price, `بيانات ${gbs} جيجابايت`); setMe({ ...me, bonus: me.bonus + gbs }); setSheet(null); say('أُضيفت البيانات إلى باقتك'); }}
            />
          )}
          {ask && (
            <Dialog title={ask.kind === 'line' ? `إلغاء خط ${ask.line.name}` : 'إلغاء باقة التجوال'} onClose={() => setAsk(null)}>
              <p>{ask.kind === 'line' ? 'يتوقف الرقم وتُزال رسومه من الدورة الحالية.' : `يعود ${money(ask.pass.price)} إلى رصيدك.`}</p>
              {!!refund && <p>يعود {money(refund)} من باقات التجوال إلى رصيدك.</p>}
              {!!returned && <p>يعود {gb(returned)} جيجابايت إلى باقتك.</p>}
              <div className={x.actions}>
                <button type="button" className={x.btnDanger} onClick={confirmAsk}>أكّد الإلغاء</button>
                <button type="button" className={x.btn} onClick={() => setAsk(null)}>تراجع</button>
              </div>
            </Dialog>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      <main className={x.page}>{view}</main>
    </PhoneStage>
  );
}
