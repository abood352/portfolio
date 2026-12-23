import '@fontsource/rubik/400.css';
import '@fontsource/rubik/500.css';
import '@fontsource/rubik/700.css';
import '@fontsource/rubik/800.css';
import { useEffect, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import x from './shariha.module.css';
import { Empty, PhoneStage, Sheet, TabBar, arCount, gDate, sar, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';

const PAGES = ['home', 'plan', 'lines', 'bills', 'travel'] as const;
type Page = (typeof PAGES)[number];

const APP = 'شريحة';
const VAT = 0.15;
const LINE_FEE = 35;
const MAX_LINES = 5;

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
const ME_NAME = 'نوف الحربي';
const ME_NUMBER = '0551 204 318';

const SEED_PLAN: Plan = { data: 40, minutes: 600, sms: 100, social: false };
const SEED_ME: Me = { used: 27.4, minutes: 214, sms: 31, bonus: 0 };
const SEED_LINES: Line[] = [
  { id: 'salem', name: 'سالم', relation: 'ابن', number: '0538 771 092', used: 13.8, cap: 15, paused: false },
  { id: 'reem', name: 'ريم', relation: 'ابنة', number: '0562 019 447', used: 4.1, cap: 20, paused: false },
];

const seedWallet = (): Wallet => ({
  balance: 180,
  moves: [
    { id: 'm1', label: 'شحن رصيد', date: addDays(todayIso(), -3), amount: 100 },
    { id: 'm2', label: 'حزمة بيانات 5 جيجابايت', date: addDays(todayIso(), -9), amount: -25 },
  ],
});

const seedBills = (): Bill[] => {
  const t = todayIso();
  const base = (extra: number): BillItem[] => [
    { label: 'باقة الخط الرئيسي', amount: 129 },
    { label: 'خطان إضافيان', amount: LINE_FEE * 2 },
    ...(extra ? [{ label: 'مكالمات خارج الباقة', amount: extra }] : []),
  ];
  return [
    { id: 'SH-3108', from: addDays(t, -38), due: addDays(t, 6), items: base(12.5), paidOn: null },
    { id: 'SH-2976', from: addDays(t, -68), due: addDays(t, -24), items: base(0), paidOn: addDays(t, -27) },
    { id: 'SH-2841', from: addDays(t, -98), due: addDays(t, -54), items: base(4), paidOn: addDays(t, -55) },
  ];
};

const planPrice = (p: Plan) => Math.round(29 + p.data * 1.6 + (p.minutes / 100) * 4 + (p.sms / 100) * 2 + (p.social ? 19 : 0));
const subtotal = (items: BillItem[]) => items.reduce((a, i) => a + i.amount, 0);
const withVat = (n: number) => Math.round(n * (1 + VAT) * 100) / 100;
const money = (n: number) => sar(n, Number.isInteger(n) ? 0 : 2);
const gb = (n: number) => (Math.round(n * 10) / 10).toLocaleString('en-US');

/* ───────── gauge rings ───────── */
interface RingSpec {
  label: string;
  left: number;
  total: number;
  unit: string;
}

function Rings({ rings, size, center, sub }: { rings: RingSpec[]; size: number; center: string; sub: string }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const raf = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(raf);
  }, []);
  const label = rings.map((r) => `${r.label}: متبقي ${gb(r.left)} من ${gb(r.total)} ${r.unit}`).join('، ');
  return (
    <div className={x.gauge} style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg viewBox="0 0 200 200" aria-hidden="true">
        {rings.map((r, i) => {
          const radius = 90 - i * 17;
          const c = 2 * Math.PI * radius;
          const ratio = r.total > 0 ? Math.max(0, Math.min(1, r.left / r.total)) : 0;
          return (
            <g key={r.label} className={x[`ring${i}`]}>
              <circle className={x.track} cx="100" cy="100" r={radius} />
              <circle className={x.arc} cx="100" cy="100" r={radius} strokeDasharray={c} strokeDashoffset={shown ? c * (1 - ratio) : c} />
            </g>
          );
        })}
      </svg>
      <div className={x.gaugeText} aria-hidden="true">
        <strong className={s.num}>{center}</strong>
        <span>{sub}</span>
      </div>
    </div>
  );
}

function Head({ title, back, children }: { title: string; back?: ReactNode; children?: ReactNode }) {
  return (
    <header className={x.head}>
      {back}
      <h1>{title}</h1>
      {children}
    </header>
  );
}

function Meter({ value, max, label }: { value: number; max: number; label: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className={x.meter} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}>
      <i style={{ transform: `scaleX(${pct / 100})` }} />
    </div>
  );
}

function Slider({ label, value, min, max, step, unit, onChange }: { label: string; value: number; min: number; max: number; step: number; unit: string; onChange: (n: number) => void }) {
  const fill = `${((value - min) / (max - min)) * 100}%`;
  return (
    <label className={x.slider}>
      <span className={x.sliderTop}>
        <span>{label}</span>
        <span>
          <b className={s.num}>{value.toLocaleString('en-US')}</b> {unit}
        </span>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} style={{ '--fill': fill } as CSSProperties} onChange={(e) => onChange(Number(e.target.value))} />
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
    const n = Number(amount);
    if (!Number.isInteger(n) || n < 10 || n > 1000) {
      setError('أدخل مبلغاً صحيحاً بين 10 و1,000 ر.س');
      return;
    }
    run(() => onDone(n));
  };
  return (
    <Sheet title="شحن الرصيد" onClose={onClose}>
      <form className={s.stack} onSubmit={submit} noValidate>
        <div className={x.chips} role="group" aria-label="مبالغ سريعة">
          {AMOUNTS.map((a) => (
            <button key={a} type="button" className={x.chip} aria-pressed={amount === String(a)} onClick={() => { setAmount(String(a)); setError(''); }}>
              {money(a)}
            </button>
          ))}
        </div>
        <label className={s.field}>
          <span>مبلغ آخر بالريال</span>
          <input className={s.input} inputMode="numeric" dir="ltr" value={amount} aria-invalid={!!error} onChange={(e) => { setAmount(e.target.value); setError(''); }} />
        </label>
        {error && <p className={x.error} role="alert">{error}</p>}
        <p className={x.note}>الدفع ببطاقة تجريبية محفوظة، ولا يُخصم أي مبلغ حقيقي.</p>
        <button type="submit" className={s.btnPrimary} disabled={pending}>
          {pending ? 'جارٍ الشحن…' : 'اشحن الرصيد'}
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
      <div className={s.stack}>
        <div className={x.options} role="group" aria-label="اختر الحزمة">
          {ADDONS.map((a, i) => (
            <button key={a.gb} type="button" className={x.option} aria-pressed={pick === i} onClick={() => setPick(i)}>
              <b>
                <span className={s.num}>{a.gb}</span> جيجابايت
              </b>
              <span>{money(a.price)}</span>
            </button>
          ))}
        </div>
        <p className={x.note}>تُخصم من رصيدك الحالي: {money(balance)}</p>
        {short ? (
          <>
            <p className={x.error} role="alert">الرصيد لا يكفي. ينقصك {money(addon.price - balance)}.</p>
            <button type="button" className={s.btnPrimary} onClick={onRecharge}>اشحن الرصيد</button>
          </>
        ) : (
          <button type="button" className={s.btnPrimary} disabled={pending} onClick={() => run(() => onBuy(addon.gb, addon.price))}>
            {pending ? 'جارٍ التفعيل…' : `أضف الحزمة مقابل ${money(addon.price)}`}
          </button>
        )}
      </div>
    </Sheet>
  );
}

/* ───────── eSIM activation ───────── */
const NUMBERS = ['0547 330 126', '0533 908 815', '0559 612 204'];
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
  const code = `SHR-${number.replace(/\s/g, '').slice(-6)}-ESIM`;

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
    navigator.clipboard?.writeText(code).then(
      () => say('نُسخ رمز التفعيل'),
      () => say('تعذّر النسخ، انقل الرمز يدوياً', 'err'),
    );
  };

  return (
    <>
      <Head title="تفعيل شريحة إلكترونية" back={back} />
      <ol className={x.steps}>
        {STEPS.map((label, i) => (
          <li key={label} aria-current={i === step ? 'step' : undefined} data-done={i < step || undefined}>
            <span>{i < step ? <Icon name="check" size={14} /> : i + 1}</span>
            {label}
          </li>
        ))}
      </ol>
      <form className={`${x.body} ${s.stack}`} onSubmit={next} noValidate>
        {step === 0 && (
          <>
            <label className={s.field}>
              <span>اسم المستخدم</span>
              <input className={s.input} value={name} maxLength={24} aria-invalid={!!error} onChange={(e) => { setName(e.target.value); setError(''); }} />
            </label>
            <label className={s.field}>
              <span>صلة القرابة</span>
              <select className={s.input} value={relation} onChange={(e) => setRelation(e.target.value)}>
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
                  <b className={s.num}>{n}</b>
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
              <span dir="ltr">{code}</span>
              <Icon name="copy" size={16} />
            </button>
          </div>
        )}
        {error && <p className={x.error} role="alert">{error}</p>}
        <div className={s.row}>
          {step > 0 && (
            <button type="button" className={s.btn} disabled={pending} onClick={() => { setStep(step - 1); setError(''); }}>السابق</button>
          )}
          <button type="submit" className={`${s.btnPrimary} ${s.grow}`} disabled={pending || (step === 1 && !free.length)}>
            {step < 3 ? 'التالي' : pending ? 'جارٍ تثبيت الشريحة…' : 'مسحت الرمز، فعّل الخط'}
          </button>
        </div>
        <p className={x.srStatus} role="status">{pending ? 'جارٍ تثبيت الشريحة' : ''}</p>
      </form>
    </>
  );
}

/* ───────── line detail ───────── */
function LineDetail({ line, spare, back, onChange, onGift, onRemove }: { line: Line; spare: number; back: ReactNode; onChange: (l: Line) => void; onGift: () => void; onRemove: () => void }) {
  const left = Math.max(0, line.cap - line.used);
  return (
    <>
      <Head title={`خط ${line.name}`} back={back} />
      <section className={x.sim}>
        <Rings size={190} center={gb(left)} sub="جيجابايت متبقية" rings={[{ label: 'البيانات', left, total: line.cap, unit: 'جيجابايت' }]} />
        <p className={s.num}>{line.number}</p>
        <p>{line.paused ? 'البيانات موقوفة' : 'البيانات تعمل'}</p>
      </section>
      <div className={`${x.body} ${s.stack}`}>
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
        <button type="button" className={s.btnDanger} onClick={onRemove}>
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
      <Head title="فصّل باقتك" />
      <section className={x.sim}>
        <p className={x.price}>
          <b className={s.num}>{price}</b>
          <span>ر.س شهرياً قبل الضريبة</span>
        </p>
        <p>
          {!changed ? 'هذه باقتك الحالية' : diff === 0 ? 'بنفس سعر باقتك الحالية' : `${diff > 0 ? 'أعلى' : 'أقل'} من باقتك الحالية بمقدار ${money(Math.abs(diff))}`}
        </p>
        <p>مع الضريبة {money(withVat(price))}</p>
      </section>
      <div className={`${x.body} ${s.stack}`}>
        <Slider label="البيانات" value={draft.data} min={5} max={150} step={5} unit="جيجابايت" onChange={(data) => setDraft({ ...draft, data })} />
        <Slider label="دقائق المكالمات" value={draft.minutes} min={100} max={2000} step={100} unit="دقيقة" onChange={(minutes) => setDraft({ ...draft, minutes })} />
        <Slider label="الرسائل النصية" value={draft.sms} min={0} max={500} step={50} unit="رسالة" onChange={(sms) => setDraft({ ...draft, sms })} />
        <label className={x.toggle}>
          <input type="checkbox" checked={draft.social} onChange={(e) => setDraft({ ...draft, social: e.target.checked })} />
          <span>
            <b>تطبيقات التواصل بلا احتساب</b>
            <small>{money(19)} إضافية شهرياً</small>
          </span>
        </label>
        <div className={s.row}>
          <button type="button" className={s.btn} disabled={!changed} onClick={() => setDraft(plan)}>تراجع</button>
          <button type="button" className={`${s.btnPrimary} ${s.grow}`} disabled={!changed} onClick={() => setConfirm(true)}>اعتمد الباقة</button>
        </div>
      </div>
      {confirm && (
        <div className={x.confirm} role="group" aria-label="تأكيد تغيير الباقة">
          <p>تُطبّق الباقة الآن بسعر {money(price)} شهرياً قبل الضريبة.</p>
          <div className={s.row}>
            <button type="button" className={s.btnPrimary} onClick={() => { setConfirm(false); onApply(draft); }}>أكّد التغيير</button>
            <button type="button" className={s.btn} onClick={() => setConfirm(false)}>ليس الآن</button>
          </div>
        </div>
      )}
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
      <form className={`${x.body} ${s.stack}`} onSubmit={submit} noValidate>
        <div className={x.chips} role="group" aria-label="الوجهة">
          {ZONES.map((z) => (
            <button key={z.id} type="button" className={x.chip} aria-pressed={zoneId === z.id} onClick={() => { setZone(z.id); setError(''); }}>{z.label}</button>
          ))}
        </div>
        <p className={x.note}>تشمل: {zone.places}</p>
        <div className={x.tickets} role="group" aria-label="الباقة">
          {zone.passes.map((p, i) => (
            <button key={p.days} type="button" className={x.ticket} aria-pressed={pick === i} onClick={() => { setPick(i); setError(''); }}>
              <span>
                <b className={s.num}>{p.gb}</b> جيجابايت
              </span>
              <span>{arCount(p.days, 'يوم', 'يومان', 'أيام', 'يوماً')}</span>
              <strong>{money(p.price)}</strong>
            </button>
          ))}
        </div>
        <label className={s.field}>
          <span>الخط</span>
          <select className={s.input} value={lineId} onChange={(e) => { setLine(e.target.value); setError(''); }}>
            {owners.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        </label>
        <label className={s.field}>
          <span>تاريخ بدء الباقة</span>
          <span className={x.date}>
            <input type="date" className={s.input} value={start} min={today} aria-invalid={!!error} onClick={(e) => e.currentTarget.showPicker?.()} onChange={(e) => { setStart(e.target.value); setError(''); }} />
            <span aria-hidden="true">{start ? gDate(start, { day: 'numeric', month: 'long', year: 'numeric' }) : 'اختر التاريخ'}</span>
          </span>
        </label>
        {error && <p className={x.error} role="alert">{error}</p>}
        {short ? (
          <>
            <p className={x.error}>رصيدك {money(balance)} ولا يكفي لهذه الباقة.</p>
            <button type="button" className={s.btnPrimary} onClick={onRecharge}>اشحن الرصيد</button>
          </>
        ) : (
          <button type="submit" className={s.btnPrimary} disabled={pending}>{pending ? 'جارٍ الحجز…' : `اشترِ من الرصيد بمبلغ ${money(pass.price)}`}</button>
        )}
      </form>
      <section className={x.body}>
        <h2>باقاتي</h2>
        {passes.length === 0 ? (
          <Empty icon="plane" title="لا توجد باقات تجوال" hint="اختر وجهتك أعلاه لتظهر الباقة هنا." />
        ) : (
          <ul className={x.list}>
            {passes.map((p) => (
              <li key={p.id} className={x.row}>
                <span className={s.grow}>
                  <b>{p.title}</b>
                  <small>
                    {owners.find((o) => o.id === p.lineId)?.name ?? 'خط ملغى'}، تبدأ {gDate(p.start)}
                  </small>
                </span>
                {p.start > today ? (
                  <button type="button" className={`${s.btnDanger} ${s.sm}`} onClick={() => onCancel(p)}>إلغاء</button>
                ) : (
                  <em>{addDays(p.start, p.days) > today ? 'سارية' : 'منتهية'}</em>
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
function BillDetail({ bill, balance, back, onPay }: { bill: Bill; balance: number; back: ReactNode; onPay: (from: 'wallet' | 'card') => void }) {
  const [method, setMethod] = useState<'wallet' | 'card'>('card');
  const [pending, run] = usePending();
  const sub = subtotal(bill.items);
  const total = withVat(sub);
  const short = method === 'wallet' && balance < total;
  return (
    <>
      <Head title={`فاتورة ${gDate(bill.from, { month: 'long' })}`} back={back} />
      <div className={`${x.body} ${s.stack}`}>
        <dl className={x.receipt}>
          <div>
            <dt>رقم الفاتورة</dt>
            <dd dir="ltr">{bill.id}</dd>
          </div>
          {bill.items.map((i) => (
            <div key={i.label}>
              <dt>{i.label}</dt>
              <dd>{money(i.amount)}</dd>
            </div>
          ))}
          <div>
            <dt>ضريبة القيمة المضافة 15%</dt>
            <dd>{money(Math.round((total - sub) * 100) / 100)}</dd>
          </div>
          <div className={x.total}>
            <dt>الإجمالي</dt>
            <dd>{money(total)}</dd>
          </div>
        </dl>
        {bill.paidOn ? (
          <p className={x.paid}>
            <Icon name="check" /> سُددت في {gDate(bill.paidOn)}
          </p>
        ) : (
          <>
            <p className={x.note}>تستحق في {gDate(bill.due)}</p>
            <div className={x.chips} role="group" aria-label="طريقة السداد">
              <button type="button" className={x.chip} aria-pressed={method === 'card'} onClick={() => setMethod('card')}>بطاقة تجريبية</button>
              <button type="button" className={x.chip} aria-pressed={method === 'wallet'} onClick={() => setMethod('wallet')}>من الرصيد</button>
            </div>
            {short && <p className={x.error} role="alert">رصيدك {money(balance)} لا يغطي الفاتورة.</p>}
            <button type="button" className={s.btnPrimary} disabled={pending || short} onClick={() => run(() => onPay(method), 900)}>
              {pending ? 'جارٍ السداد…' : `سدّد ${money(total)}`}
            </button>
          </>
        )}
      </div>
    </>
  );
}

/* ───────── app ───────── */
type SheetKind = 'recharge' | 'addon' | null;
type Ask = { kind: 'line'; line: Line } | { kind: 'pass'; pass: Pass } | null;

const TITLES: Record<Page, string> = { home: 'الرئيسية', plan: 'باقتي', lines: 'العائلة', bills: 'الفواتير', travel: 'التجوال' };

export default function Shariha() {
  const { page, param, go, href } = useRoute<Page>('shariha', PAGES, 'home');
  useTitle(`${TITLES[page]} — ${APP}`);
  const [plan, setPlan] = usePersisted<Plan>('shariha:plan', SEED_PLAN);
  const [me, setMe] = usePersisted<Me>('shariha:me', SEED_ME);
  const [lines, setLines] = usePersisted<Line[]>('shariha:lines', SEED_LINES);
  const [wallet, setWallet] = usePersisted<Wallet>('shariha:wallet', seedWallet);
  const [bills, setBills] = usePersisted<Bill[]>('shariha:bills', seedBills);
  const [passes, setPasses] = usePersisted<Pass[]>('shariha:passes', []);
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [ask, setAsk] = useState<Ask>(null);
  const [toast, say] = useToast();

  const dataTotal = Math.max(0, plan.data + me.bonus);
  const dataLeft = Math.max(0, dataTotal - me.used);
  const unpaid = bills.filter((b) => !b.paidOn);
  const estimate = withVat(planPrice(plan) + lines.length * LINE_FEE);
  const owners = [{ id: ME_ID, name: ME_NAME }, ...lines.map((l) => ({ id: l.id, name: l.name }))];

  const move = (amount: number, label: string) =>
    setWallet((w) => ({ balance: Math.round((w.balance + amount) * 100) / 100, moves: [{ id: uid(), label, date: todayIso(), amount }, ...w.moves].slice(0, 8) }));

  const backTo = (p: Page, label: string) => (
    <Link to={href(p)} go={() => go(p)} className={x.back}>
      <Icon name="arrowR" size={18} /> {label}
    </Link>
  );
  const missing = (p: Page, title: string, label: string) => (
    <>
      <Head title={title} />
      <Empty icon="search" title="ربما حُذف أو أن الرابط غير صحيح" action={backTo(p, label)} />
    </>
  );

  let view: ReactNode;
  if (page === 'home') {
    view = (
      <>
        <Head title={`أهلاً ${ME_NAME.split(' ')[0]}`}>
          <span className={`${x.number} ${s.num}`}>{ME_NUMBER}</span>
        </Head>
        <section className={x.sim}>
          <Rings
            size={250}
            center={gb(dataLeft)}
            sub="جيجابايت متبقية"
            rings={[
              { label: 'البيانات', left: dataLeft, total: dataTotal, unit: 'جيجابايت' },
              { label: 'الدقائق', left: Math.max(0, plan.minutes - me.minutes), total: plan.minutes, unit: 'دقيقة' },
              { label: 'الرسائل', left: Math.max(0, plan.sms - me.sms), total: plan.sms, unit: 'رسالة' },
            ]}
          />
          <ul className={x.legend}>
            <li className={x.ring0}><i />البيانات<b>{gb(dataLeft)} من {gb(dataTotal)}</b></li>
            <li className={x.ring1}><i />الدقائق<b>{Math.max(0, plan.minutes - me.minutes)} من {plan.minutes}</b></li>
            <li className={x.ring2}><i />الرسائل<b>{Math.max(0, plan.sms - me.sms)} من {plan.sms}</b></li>
          </ul>
        </section>
        <div className={`${x.body} ${s.stack}`}>
          <div className={x.balance}>
            <span>
              <small>رصيدك</small>
              <b>{money(wallet.balance)}</b>
            </span>
            <button type="button" className={s.btnPrimary} onClick={() => setSheet('recharge')}>شحن</button>
          </div>
          <div className={x.quick}>
            <button type="button" onClick={() => setSheet('addon')}><Icon name="zap" />بيانات إضافية</button>
            <Link to={href('lines', 'new')} go={() => go('lines', 'new')}><Icon name="phone" />شريحة إلكترونية</Link>
            <Link to={href('travel')} go={() => go('travel')}><Icon name="plane" />تجوال</Link>
          </div>
          {unpaid.map((b) => (
            <Link key={b.id} to={href('bills', b.id)} go={() => go('bills', b.id)} className={x.due}>
              <Icon name="alert" />
              <span className={s.grow}>
                <b>فاتورة بمبلغ {money(withVat(subtotal(b.items)))}</b>
                <small>تستحق في {gDate(b.due)}</small>
              </span>
              <Icon name="chevL" size={18} />
            </Link>
          ))}
          <h2>آخر حركات الرصيد</h2>
          {wallet.moves.length === 0 ? (
            <Empty icon="wallet" title="لا توجد حركات بعد" />
          ) : (
            <ul className={x.list}>
              {wallet.moves.slice(0, 4).map((m) => (
                <li key={m.id} className={x.row}>
                  <span className={s.grow}>
                    <b>{m.label}</b>
                    <small>{gDate(m.date)}</small>
                  </span>
                  <em>{m.amount > 0 ? 'إضافة' : 'خصم'} {money(Math.abs(m.amount))}</em>
                </li>
              ))}
            </ul>
          )}
        </div>
      </>
    );
  } else if (page === 'plan') {
    view = <Builder plan={plan} onApply={(p) => { setPlan(p); say('اعتُمدت الباقة الجديدة'); go('home'); }} />;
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
          back={backTo('lines', 'العائلة')}
          onChange={(next) => setLines((all) => all.map((l) => (l.id === next.id ? next : l)))}
          onGift={() => {
            setMe({ ...me, bonus: me.bonus - 1 });
            setLines((all) => all.map((l) => (l.id === line.id ? { ...l, cap: l.cap + 1 } : l)));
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
          <div className={`${x.body} ${s.stack}`}>
            <p className={x.note}>{money(LINE_FEE)} شهرياً لكل خط إضافي قبل الضريبة.</p>
            {lines.length === 0 ? (
              <Empty icon="users" title="لا توجد خطوط إضافية" hint="أضف خطاً لأحد أفراد العائلة بشريحة إلكترونية." />
            ) : (
              <ul className={x.list}>
                {lines.map((l) => (
                  <li key={l.id}>
                    <Link to={href('lines', l.id)} go={() => go('lines', l.id)} className={x.member}>
                      <span className={x.chipCard} aria-hidden="true">{l.name[0]}</span>
                      <span className={s.grow}>
                        <b>{l.name}</b>
                        <small>
                          {l.paused ? 'موقوف مؤقتاً' : `متبقي ${gb(Math.max(0, l.cap - l.used))} من ${l.cap} جيجابايت`}
                        </small>
                        <Meter value={l.used} max={l.cap} label={`استهلاك ${l.name}`} />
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
              <Link to={href('lines', 'new')} go={() => go('lines', 'new')} className={s.btnPrimary}>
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
          onPay={(from) => {
            if (from === 'wallet') move(-withVat(subtotal(bill.items)), `سداد فاتورة ${gDate(bill.from, { month: 'long' })}`);
            setBills((all) => all.map((b) => (b.id === bill.id ? { ...b, paidOn: todayIso() } : b)));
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
          <section className={x.sim}>
            <p>المتوقع للدورة الحالية</p>
            <p className={x.price}>
              <b className={s.num}>{estimate.toLocaleString('en-US')}</b>
              <span>ر.س شاملة الضريبة</span>
            </p>
            <p>
              الباقة {money(planPrice(plan))}، والخطوط الإضافية {money(lines.length * LINE_FEE)}
            </p>
          </section>
          <div className={x.body}>
            {bills.length === 0 ? (
              <Empty icon="receipt" title="لا توجد فواتير سابقة" />
            ) : (
              <ul className={x.list}>
                {bills.map((b) => (
                  <li key={b.id}>
                    <Link to={href('bills', b.id)} go={() => go('bills', b.id)} className={x.row}>
                      <span className={s.grow}>
                        <b>فاتورة {gDate(b.from, { month: 'long' })}</b>
                        <small>{money(withVat(subtotal(b.items)))}</small>
                      </span>
                      <em className={b.paidOn ? x.paidTag : x.dueTag}>{b.paidOn ? 'مسددة' : 'غير مسددة'}</em>
                      <Icon name="chevL" size={18} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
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

  const confirmAsk = () => {
    if (ask?.kind === 'line') {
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
          <span className={x.logo} aria-hidden="true" />
          <p className={x.brand}>{APP}</p>
          <p>رصيدك وبياناتك وخطوط عائلتك في حلقة واحدة واضحة. مشغّل خيالي ببيانات تجريبية.</p>
        </div>
      }
      tabs={
        <TabBar<Page>
          current={page}
          href={(p) => href(p)}
          go={(p) => go(p)}
          items={[
            { id: 'home', label: TITLES.home, icon: 'home' },
            { id: 'plan', label: TITLES.plan, icon: 'sliders' },
            { id: 'lines', label: TITLES.lines, icon: 'users' },
            { id: 'bills', label: TITLES.bills, icon: 'receipt', count: unpaid.length },
            { id: 'travel', label: TITLES.travel, icon: 'plane' },
          ]}
        />
      }
      overlay={
        <>
          {sheet === 'recharge' && (
            <RechargeSheet onClose={() => setSheet(null)} onDone={(n) => { move(n, 'شحن رصيد'); setSheet(null); say(`شُحن رصيدك بمبلغ ${money(n)}`); }} />
          )}
          {sheet === 'addon' && (
            <AddonSheet
              balance={wallet.balance}
              onClose={() => setSheet(null)}
              onRecharge={() => setSheet('recharge')}
              onBuy={(gbs, price) => { move(-price, `حزمة بيانات ${gbs} جيجابايت`); setMe({ ...me, bonus: me.bonus + gbs }); setSheet(null); say('أُضيفت البيانات إلى باقتك'); }}
            />
          )}
          {ask && (
            <Dialog title={ask.kind === 'line' ? `إلغاء خط ${ask.line.name}` : 'إلغاء باقة التجوال'} onClose={() => setAsk(null)}>
              <p>{ask.kind === 'line' ? 'سيتوقف الرقم وتُزال رسومه من الدورة الحالية.' : `يعود ${money(ask.pass.price)} إلى رصيدك.`}</p>
              <div className={s.row}>
                <button type="button" className={s.btnDanger} onClick={confirmAsk}>أكّد الإلغاء</button>
                <button type="button" className={s.btn} onClick={() => setAsk(null)}>تراجع</button>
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
