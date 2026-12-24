import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { trapTab } from '../../lib/focusTrap';
import { arCount, gDate, sar, timeLabel, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, daysBetween, fmt, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Link, Toast, type Tone } from '../ui';
import x from './bawaba.module.css';

/* ───────── النوع والبيانات ───────── */
const pages = ['txns', 'links', 'payouts', 'disputes', 'developers'] as const;
type Page = (typeof pages)[number];
const pageMeta: Record<Page, { label: string; icon: IconName }> = {
  txns: { label: 'العمليات', icon: 'receipt' },
  links: { label: 'روابط الدفع', icon: 'link' },
  payouts: { label: 'التحويلات', icon: 'wallet' },
  disputes: { label: 'الاعتراضات', icon: 'flag' },
  developers: { label: 'المطوّرون', icon: 'settings' },
};

type Method = 'mada' | 'visa' | 'master' | 'apple' | 'transfer';
const methodLabel: Record<Method, string> = { mada: 'مدى', visa: 'فيزا', master: 'ماستركارد', apple: 'Apple Pay', transfer: 'تحويل بنكي' };

interface Refund {
  id: string; amount: number; reason: string; date: string;
}
interface Txn {
  id: string; customer: string; phone: string; city: string;
  method: Method; last4: string; amount: number; date: string;
  time: number; failed?: boolean; refunds: Refund[]; source: string; order: number;
}
interface PayLink {
  id: string; title: string; amount: number; addVat: boolean;
  note: string; days: number; created: string; single: boolean;
  active: boolean; paid: number;
}
interface Dispute {
  id: string; txnId: string; reason: string; opened: string;
  due: string; status: 'open' | 'submitted' | 'accepted'; docs: string[]; tracking: string;
  note: string;
}
interface Hook {
  id: string; type: string; ref: string; amount: number;
  date: string; time: number; code: number; attempts: number;
}

const round = (n: number) => Math.round(n * 100) / 100;
const refundedOf = (t: Txn) => round(t.refunds.reduce((a, r) => a + r.amount, 0));
/** Gateway fee before VAT: mada 1%, everything else 2.2% + 1 SAR. */
const feeOf = (t: Txn) => (t.failed ? 0 : round(t.method === 'mada' ? t.amount * 0.01 : t.amount * 0.022 + 1));
const feeVatOf = (t: Txn) => round(feeOf(t) * 0.15);
const netOf = (t: Txn) => (t.failed ? 0 : round(t.amount - refundedOf(t) - feeOf(t) - feeVatOf(t)));
const nowMinutes = () => new Date().getHours() * 60 + new Date().getMinutes();

type Status = 'paid' | 'partial' | 'refunded' | 'failed';
const statusOf = (t: Txn): Status => {
  if (t.failed) return 'failed';
  const back = refundedOf(t);
  if (back <= 0) return 'paid';
  return back >= t.amount ? 'refunded' : 'partial';
};
const statusMeta: Record<Status, { label: string; t: Tone }> = {
  paid: { label: 'ناجحة', t: 'ok' },
  partial: { label: 'استرداد جزئي', t: 'warn' },
  refunded: { label: 'مستردة', t: 'info' },
  failed: { label: 'مرفوضة', t: 'bad' },
};
/** Card terminal number printed on the slip. */
const terminalNo = '60418273';
const approvalOf = (t: Txn) => String((Number(t.id.slice(3)) * 7919) % 1000000).padStart(6, '0');

const people: [string, string, string][] = [
  ['نورة العتيبي', '0551284630', 'الرياض'],
  ['سلطان الحربي', '0503917724', 'الرياض'],
  ['ريم القحطاني', '0567720915', 'الرياض'],
  ['فيصل الدوسري', '0534406182', 'الخبر'],
  ['لمى الشهري', '0598163347', 'الرياض'],
  ['ماجد الزهراني', '0542259081', 'الرياض'],
  ['هيفاء المطيري', '0509074416', 'الرياض'],
  ['تركي الغامدي', '0556638270', 'الرياض'],
  ['جود السبيعي', '0531902658', 'الرياض'],
  ['مؤسسة عبدالرحمن بن سليمان آل الشيخ لتنظيم المناسبات', '0505581937', 'الرياض'],
  ['أمل الشمري', '0544016372', 'الرياض'],
  ['عبدالله العنزي', '0559327104', 'الرياض'],
  ['شهد البقمي', '0533870519', 'الرياض'],
  ['بندر الرشيدي', '', 'الرياض'],
  ['دانة الخالدي', '0562048873', 'الدمام'],
  ['إبراهيم السلمي', '0508813465', 'الرياض'],
  ['أسيل الجهني', '0591746208', 'جدة'],
  ['مشعل العجمي', '0547702931', 'الرياض'],
  ['غادة الفيفي', '0536159084', 'الرياض'],
  ['يزيد التميمي', '0553902716', 'الرياض'],
  ['روان المالكي', '0504468237', 'الرياض'],
  ['خالد البلوي', '0568231590', 'الرياض'],
  ['منيرة الهاجري', '0539015642', 'الرياض'],
  ['نواف الشراري', '0596674028', 'الرياض'],
  ['أروى الأحمدي', '0548390175', 'الرياض'],
  ['صالح اليامي', '0502756813', 'الرياض'],
  ['لين الصاعدي', '0557184369', 'الرياض'],
];
const methods: Method[] = ['mada', 'mada', 'apple', 'visa', 'mada', 'apple', 'mada', 'master', 'transfer', 'mada', 'apple'];

/** Sales per day, today first (60 in total over 30 days). */
const perDay = [6, 3, 1, 4, 0, 2, 2, 5, 1, 0, 3, 2, 1, 4, 2, 0, 1, 3, 2, 5, 1, 1, 0, 2, 3, 1, 2, 0, 1, 2];
const amounts = [
  287.5, 1850, 460, 217.35, 319.4, 284.5,
  287.5, 172.5, 640, 1284.5, 460, 95.45, 345, 217.35, 1850, 402.5, 189.75, 287.5, 730.25,
  258.75, 460, 126.5, 2415, 172.5, 287.5, 339.25, 517.5, 92, 1150, 287.5, 217.35, 460, 603.75,
  149.5, 287.5, 1380, 201.25, 460, 373.75, 85.1, 287.5, 2070, 316.25, 172.5, 460, 241.5, 977.5,
  287.5, 143.75, 1725, 230, 460, 287.5, 115, 822.25, 195.5, 287.5, 1092.5, 460, 264.5,
];

const seedTxns = (): Txn[] => {
  const now = nowMinutes();
  let i = 0;
  return perDay.flatMap((count, ago) =>
    Array.from({ length: count }, (_, k): Txn => {
      const n = i++;
      // repeat buyers: every third sale comes from one of the first six customers
      const [customer, phone, city] = people[n % 3 === 2 ? n % 6 : (n * 7) % people.length];
      const date = addDays(todayIso(), -ago);
      // today's sales never sit in the future
      const time = ago === 0 ? Math.floor((now * (count - k)) / (count + 1)) : 1300 - k * 150 - ((n * 17) % 50);
      const refunds: Refund[] =
        n === 10 ? [{ id: 'rf-1', amount: 460, reason: 'وصل الورد ذابلاً', date: addDays(date, 1) }]
          : n === 29 ? [{ id: 'rf-2', amount: 100, reason: 'تأخر التوصيل', date }] : [];
      return {
        id: `TX-${58420 - n * 4 - (n % 4)}`,
        order: 1112 - n - Math.floor(n / 9),
        customer, phone, city,
        method: methods[n % methods.length],
        last4: String(1000 + ((n * 1373) % 9000)),
        amount: amounts[n], date, time,
        failed: n === 13 || n === 37,
        refunds,
        source: n % 4 === 0 ? 'رابط دفع' : 'المتجر الإلكتروني',
      };
    }),
  );
};

const seedLinks = (): PayLink[] => [
  { id: 'q7m2ka', title: 'بوكيه جوري أحمر 24 وردة', amount: 287.5, addVat: false, note: 'يشمل بطاقة إهداء', days: 7, created: addDays(todayIso(), -2), single: false, active: true, paid: 4 },
  { id: 'd4x9pe', title: 'عربون تنسيق كوشة، حفل الخميس', amount: 1850, addVat: false, note: '', days: 3, created: addDays(todayIso(), -6), single: true, active: false, paid: 0 },
  { id: 'z1h6rt', title: 'اشتراك ورد أسبوعي، شهر', amount: 460, addVat: false, note: 'أربع توصيلات', days: 14, created: addDays(todayIso(), -1), single: false, active: true, paid: 2 },
];

// sample sales the seeded disputes and events point at (indexes into the seed)
const disputed = { late: 19, unknown: 27, repeat: 46 };

const seedDisputes = (): Dispute[] => {
  const t = seedTxns();
  return [
    { id: 'dp-301', txnId: t[disputed.late].id, reason: 'العميل يقول إن الطلب لم يصل', opened: addDays(todayIso(), -3), due: addDays(todayIso(), 4), status: 'open', docs: [], tracking: '', note: '' },
    { id: 'dp-298', txnId: t[disputed.unknown].id, reason: 'العميل لا يتعرّف على العملية', opened: addDays(todayIso(), -5), due: addDays(todayIso(), 2), status: 'open', docs: [], tracking: '', note: '' },
    { id: 'dp-287', txnId: t[disputed.repeat].id, reason: 'خصم مكرر بحسب العميل', opened: addDays(todayIso(), -12), due: addDays(todayIso(), -5), status: 'submitted', docs: ['فاتورة الطلب'], tracking: 'SH-55120', note: 'العمليتان لطلبين مختلفين بفاتورتين منفصلتين.' },
  ];
};

const seedHooks = (): Hook[] => {
  const t = seedTxns();
  const unknown = t[disputed.unknown];
  const ev = (id: string, type: string, v: Txn): Hook => ({ id, type, ref: v.id, amount: v.amount, date: v.date, time: v.time, code: 200, attempts: 1 });
  return [
    ev('ev-9012', 'payment.succeeded', t[0]),
    ev('ev-9011', 'payment.succeeded', t[1]),
    { id: 'ev-9010', type: 'dispute.opened', ref: 'dp-298', amount: unknown.amount, date: addDays(todayIso(), -5), time: 640, code: 500, attempts: 3 },
    ev('ev-9009', 'payment.failed', t[13]),
  ];
};

const makeHook = (type: string, ref: string, amount: number): Hook => ({
  id: `ev-${uid()}`,
  type,
  ref,
  amount,
  date: todayIso(),
  time: nowMinutes(),
  code: 200,
  attempts: 1,
});

/* ───────── CSV ───────── */
function exportCsv(rows: Txn[], name: string) {
  const head = ['التاريخ', 'رقم العملية', 'رقم الطلب', 'العميل', 'الوسيلة', 'الإجمالي', 'الرسوم', 'ضريبة الرسوم', 'المسترد', 'الصافي'];
  // quote every cell and neutralise spreadsheet formulas typed into a name
  const cell = (v: string) => {
    const safe = /^[=+@\t\r-]/.test(v) && !/^[+-]?\d+(\.\d+)?$/.test(v) ? `'${v}` : v;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const lines = rows.map((t) =>
    [t.date, t.id, String(t.order), t.customer, methodLabel[t.method], ...[t.failed ? 0 : t.amount, feeOf(t), feeVatOf(t), refundedOf(t), netOf(t)].map((n) => n.toFixed(2))].map(cell).join(','),
  );
  const url = URL.createObjectURL(new Blob(['\uFEFF' + [head.map(cell).join(','), ...lines].join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ───────── متجري وتسجيل دفعة ───────── */
interface Store { name: string; iban: string }
const seedStore: Store = { name: 'متجر ورد الخزامى', iban: 'SA4420000001234567894821' };

function StoreDialog({ store, onSave, onClose }: { store: Store; onSave: (v: Store) => void; onClose: () => void }) {
  const [name, setName] = useState(store.name);
  const [iban, setIban] = useState(store.iban);
  const [tried, setTried] = useState(false);
  const clean = iban.replace(/\s/g, '').toUpperCase();
  const nameError = name.trim().length < 2 ? 'اكتب اسم المتجر' : '';
  const ibanError = /^SA\d{22}$/.test(clean) ? '' : 'الآيبان: SA ثم 22 رقماً';
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!nameError && !ibanError) onSave({ name: name.trim(), iban: clean });
  };
  return (
    <Drawer centered title="متجري" onClose={onClose}>
      <form className={x.stack} onSubmit={submit} noValidate>
        <Field label="اسم المتجر" error={tried ? nameError : ''}><input className={x.input} value={name} maxLength={50} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="الآيبان" error={tried ? ibanError : ''}><input className={x.input} dir="ltr" value={iban} onChange={(e) => setIban(e.target.value)} /></Field>
        <div className={x.tools}>
          <button type="submit" className={x.primary}>احفظ</button>
          <button type="button" className={x.btn} onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Drawer>
  );
}

type Manual = { amount: number; method: Method; customer: string; phone: string };

function PaymentDialog({ onSave, onClose }: { onSave: (v: Manual) => void; onClose: () => void }) {
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<Method>('mada');
  const [customer, setCustomer] = useState('');
  const [phone, setPhone] = useState('');
  const [tried, setTried] = useState(false);
  const value = round(Number(amount));
  const amountError = value > 0 && value <= 100000 ? '' : 'المبلغ بين 0.01 و 100,000';
  const nameError = customer.trim().length < 2 ? 'اكتب اسم العميل' : '';
  const phoneError = !phone.trim() || /^05\d{8}$/.test(phone.trim()) ? '' : 'الجوال: 05 ثم 8 أرقام';
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!amountError && !nameError && !phoneError) onSave({ amount: value, method, customer: customer.trim(), phone: phone.trim() });
  };
  return (
    <Drawer centered title="تسجيل دفعة" onClose={onClose}>
      <form className={x.stack} onSubmit={submit} noValidate>
        <Field label="المبلغ بالريال" error={tried ? amountError : ''}><input className={x.input} inputMode="decimal" dir="ltr" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
        <Field label="الوسيلة">
          <select className={x.input} value={method} onChange={(e) => setMethod(e.target.value as Method)}>
            {(Object.keys(methodLabel) as Method[]).map((k) => (<option key={k} value={k}>{methodLabel[k]}</option>))}
          </select>
        </Field>
        <Field label="العميل" error={tried ? nameError : ''}><input className={x.input} value={customer} maxLength={60} onChange={(e) => setCustomer(e.target.value)} /></Field>
        <Field label="الجوال (اختياري)" error={tried ? phoneError : ''}><input className={x.input} inputMode="tel" dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
        <div className={x.tools}>
          <button type="submit" className={x.primary}>سجّل</button>
          <button type="button" className={x.btn} onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Drawer>
  );
}

/* ───────── عناصر مشتركة ───────── */
/** Status is coloured text only, no container. */
function State({ t, children }: { t: Tone; children: ReactNode }) {
  return <span className={x[t]}>{children}</span>;
}

function StatusTag({ status }: { status: Status }) {
  const m = statusMeta[status];
  return <State t={m.t}>{m.label}</State>;
}

function Missing({ text, to, go }: { text: string; to: string; go: () => void }) {
  return (
    <div className={x.empty}><p>{text}</p><Link to={to} go={go} className={x.btn}>العودة إلى القائمة</Link></div>
  );
}

function Field({ label, error, wide, children }: { label: string; error?: string; wide?: boolean; children: ReactNode }) {
  return (
    <label className={wide ? `${x.field} ${x.wide}` : x.field}><span>{label}</span>{children} {error && ( <em className={x.error} role="alert">{error}</em>)}</label>
  );
}

/** Modal layer: a side drawer for record details, or a centred dialog for short forms and confirmations. */
function Drawer({ title, centered, onClose, children }: { title: string; centered?: boolean; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  }, [onClose]);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>('button')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close.current();
      else if (ref.current) trapTab(e, ref.current);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      previous?.focus?.();
    };
  }, []);
  return (
    <div className={centered ? `${x.scrim} ${x.center}` : x.scrim} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={centered ? x.dialog : x.drawer} role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        <div className={x.spread}><h2>{title}</h2><button type="button" className={x.iconBtn} onClick={onClose} aria-label="إغلاق"><Icon name="x" /></button></div>
        {children}
      </div>
    </div>
  );
}

/* ───────── تفاصيل العملية والاسترداد ───────── */
function RefundForm({ txn, onRefund }: { txn: Txn; onRefund: (amount: number, reason: string) => void }) {
  const left = round(txn.amount - refundedOf(txn));
  const [mode, setMode] = useState<'full' | 'partial'>('full');
  const [value, setValue] = useState('');
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [pending, run] = usePending();
  const amount = mode === 'full' ? left : round(Number(value));
  const amountError = mode === 'partial' && !(amount > 0 && amount <= left) ? `أدخل مبلغاً بين 0.01 و ${fmt(left, 2)}` : '';
  const reasonError = reason ? '' : 'اختر سبب الاسترداد';

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (amountError || reasonError) return;
    if (!confirm) {
      setConfirm(true);
      return;
    }
    run(() => {
      onRefund(amount, reason);
      setConfirm(false);
      setTried(false);
      setValue('');
      setReason('');
    });
  };

  return (
    <form className={`${x.stack} ${x.refund}`} onSubmit={submit} noValidate>
      <h3>استرداد المبلغ</h3>
      <div className={x.segmented} role="group" aria-label="نوع الاسترداد">
        <button type="button" aria-pressed={mode === 'full'} onClick={() => { setMode('full'); setConfirm(false); }}>كامل المتبقي</button>
        <button type="button" aria-pressed={mode === 'partial'} onClick={() => { setMode('partial'); setConfirm(false); }}>جزء من المبلغ</button>
      </div>
      {mode === 'partial' && (
        <Field label={`المبلغ بالريال (المتاح ${fmt(left, 2)})`} error={tried ? amountError : ''}>
          <input className={x.input} inputMode="decimal" dir="ltr" value={value} onChange={(e) => { setValue(e.target.value); setConfirm(false); }} />
        </Field>
      )}
      <Field label="السبب" error={tried ? reasonError : ''}>
        <select className={x.input} value={reason} onChange={(e) => { setReason(e.target.value); setConfirm(false); }}>
          <option value="">اختر السبب</option>
          <option>وصل الورد ذابلاً</option>
          <option>تأخر التوصيل</option>
          <option>إلغاء الطلب</option>
          <option>طلب ناقص</option>
          <option>دفعة مكررة</option>
        </select>
      </Field>
      {confirm && (
        <p className={x.notice} role="alert">سيُعاد {sar(amount, 2)} إلى {txn.customer}، ويُخصم من تحويلك القادم. لا يمكن التراجع.</p>
      )}
      <div className={x.tools}>
        <button type="submit" className={confirm ? x.danger : x.primary} disabled={pending}>
          {pending ? 'جارٍ الاسترداد' : confirm ? `أكّد ${sar(amount, 2)}` : 'استرد'}
        </button>
        {confirm && !pending && (
          <button type="button" className={x.btn} onClick={() => setConfirm(false)}>تراجع</button>
        )}
      </div>
    </form>
  );
}

/** The slip as the card terminal prints it, so a merchant can match it line by line. */
function Slip({ txn, store }: { txn: Txn; store: string }) {
  const back = refundedOf(txn);
  return (
    <div className={x.slip}>
      <p className={x.slipHead}><b>{store}</b><span>رقم الجهاز <bdi>{terminalNo}</bdi></span></p>
      <dl>
        <div><dt>الوقت</dt><dd>{gDate(txn.date, { day: 'numeric', month: 'short', year: 'numeric' })}، {timeLabel(txn.time)}</dd></div>
        <div><dt>الوسيلة</dt><dd>{methodLabel[txn.method]}{txn.method !== 'transfer' && txn.last4 && <> <bdi dir="ltr">**** {txn.last4}</bdi></>}</dd></div>
        {!txn.failed && <div><dt>رمز الموافقة</dt><dd><bdi>{approvalOf(txn)}</bdi></dd></div>}
      </dl>
      {txn.failed ? (
        <>
          <dl><div><dt>المبلغ</dt><dd>{sar(txn.amount, 2)}</dd></div></dl>
          <p className={x.declined}>مرفوضة</p>
        </>
      ) : (
        <dl>
          <div><dt>المدفوع</dt><dd>{sar(txn.amount, 2)}</dd></div>
          <div><dt>رسوم البوابة</dt><dd>{sar(-feeOf(txn), 2)}</dd></div>
          <div><dt>ضريبة الرسوم 15%</dt><dd>{sar(-feeVatOf(txn), 2)}</dd></div>
          <div><dt>المسترد</dt><dd>{sar(back ? -back : 0, 2)}</dd></div>
          <div className={x.net}><dt>الصافي</dt><dd>{sar(netOf(txn), 2)}</dd></div>
        </dl>
      )}
    </div>
  );
}

function TxnDetail({ txn, store, dispute, disputeHref, openDispute, onRefund }: { txn: Txn; store: string; dispute?: Dispute; disputeHref: string; openDispute: () => void; onRefund: (amount: number, reason: string) => void }) {
  const status = statusOf(txn);
  return (
    <div className={x.stack}>
      <p className={x.bigAmount}><strong>{sar(txn.amount, 2)}</strong><StatusTag status={status} /></p>
      <dl className={x.facts}>
        <div><dt>العميل</dt><dd>{txn.customer}، {txn.city}</dd></div>
        <div><dt>الجوال</dt><dd className={x.num}>{txn.phone || 'غير مسجّل'}</dd></div>
        <div><dt>المصدر</dt><dd>{txn.source}، طلب #{txn.order}</dd></div>
      </dl>
      <Slip txn={txn} store={store} />
      {txn.refunds.length > 0 && (
        <ul className={x.history}>{txn.refunds.map((r) => ( <li key={r.id}><span>{r.reason}، {gDate(r.date)}</span><b>{sar(r.amount, 2)}</b></li>))}</ul>
      )}
      {dispute && (
        <Link to={disputeHref} go={openDispute} className={x.noticeLink}>على هذه العملية اعتراض رقم {dispute.id}. افتحه للمتابعة.</Link>
      )}
      {txn.failed ? (
        <p className={x.notice}>رفض البنك المصدر العملية. لم يُخصم من العميل شيء.</p>
      ) : status === 'refunded' ? (
        <p className={x.notice}>استُرد المبلغ كاملاً.</p>
      ) : dispute && dispute.status !== 'accepted' ? (
        <p className={x.notice}>الاسترداد متوقف ما دام الاعتراض قائماً.</p>
      ) : (
        <RefundForm txn={txn} onRefund={onRefund} />
      )}
    </div>
  );
}

/* ───────── العمليات ───────── */
/** Search form of a string: lower case, no thousands separators, unified hamza, yaa and taa. */
const norm = (v: string) => v.toLowerCase().replace(/,/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[ؤئ]/g, 'ء');
type Sort = 'new' | 'old' | 'high' | 'low';
const stamp = (t: Txn) => `${t.date} ${String(t.time).padStart(4, '0')}`;
const sorters: Record<Sort, (a: Txn, b: Txn) => number> = {
  new: (a, b) => stamp(b).localeCompare(stamp(a)),
  old: (a, b) => stamp(a).localeCompare(stamp(b)),
  high: (a, b) => b.amount - a.amount,
  low: (a, b) => a.amount - b.amount,
};

const dayName = (date: string) => {
  const ago = daysBetween(date, todayIso());
  return ago === 0 ? 'اليوم' : ago === 1 ? 'أمس' : gDate(date, { weekday: 'long', day: 'numeric', month: 'long' });
};

function TxnList({ txns, href, go, onAdd }: { txns: Txn[]; href: (id: string) => string; go: (id: string) => void; onAdd: () => void }) {
  const [sort, setSort] = useState<Sort>('new');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<Status | 'all'>('all');
  const [method, setMethod] = useState<Method | 'all'>('all');
  const [period, setPeriod] = useState(30);
  const rows = txns.filter(
    (t) =>
      (status === 'all' || statusOf(t) === status) &&
      (method === 'all' || t.method === method) &&
      daysBetween(t.date, todayIso()) < period &&
      norm(`${t.id} ${t.order} ${t.customer} ${t.phone} ${t.city} ${t.amount.toFixed(2)}`).includes(norm(query.trim())),
  ).sort(sorters[sort]);
  const dirty = query !== '' || status !== 'all' || method !== 'all' || period !== 30;
  const clear = () => {
    setQuery('');
    setStatus('all');
    setMethod('all');
    setPeriod(30);
  };
  const sum = rows.reduce((a, t) => a + (t.failed ? 0 : t.amount - refundedOf(t)), 0);

  // day headings only make sense while the list is in date order
  const groups: { date: string; items: Txn[] }[] = [];
  rows.forEach((t) => {
    const date = sort === 'new' || sort === 'old' ? t.date : '';
    const last = groups[groups.length - 1];
    if (last && last.date === date) last.items.push(t);
    else groups.push({ date, items: [t] });
  });

  if (txns.length === 0) {
    return (
      <div className={x.empty}><p>لا توجد عمليات.</p><button type="button" className={x.primary} onClick={onAdd}>تسجيل دفعة</button></div>
    );
  }

  return (
    <div className={x.stack}>
      <div className={x.filters}>
        <Field label="بحث بالاسم أو الجوال أو رقم العملية" wide><input className={x.input} type="search" value={query} onChange={(e) => setQuery(e.target.value)} /></Field>
        <Field label="الحالة">
          <select className={x.input} value={status} onChange={(e) => setStatus(e.target.value as Status | 'all')}>
            <option value="all">كل الحالات</option>
            {(Object.keys(statusMeta) as Status[]).map((k) => (
              <option key={k} value={k}>{statusMeta[k].label}</option>
            ))}
          </select>
        </Field>
        <Field label="وسيلة الدفع">
          <select className={x.input} value={method} onChange={(e) => setMethod(e.target.value as Method | 'all')}>
            <option value="all">كل الوسائل</option>
            {(Object.keys(methodLabel) as Method[]).map((k) => (
              <option key={k} value={k}>{methodLabel[k]}</option>
            ))}
          </select>
        </Field>
        <Field label="الفترة">
          <select className={x.input} value={period} onChange={(e) => setPeriod(Number(e.target.value))}>
            <option value={1}>اليوم</option>
            <option value={7}>آخر 7 أيام</option>
            <option value={30}>آخر 30 يوماً</option>
            <option value={100000}>كل الفترات</option>
          </select>
        </Field>
        <Field label="الترتيب">
          <select className={x.input} value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
            <option value="new">الأحدث</option>
            <option value="old">الأقدم</option>
            <option value="high">الأعلى مبلغاً</option>
            <option value="low">الأقل مبلغاً</option>
          </select>
        </Field>
      </div>
      <div className={x.spread}>
        <p className={x.muted} role="status">{rows.length ? `${arCount(rows.length, 'عملية واحدة', 'عمليتان', 'عمليات', 'عملية')}، بإجمالي ${sar(sum, 2)}` : 'لا نتائج'}</p>
        <div className={x.tools}>
          {dirty && (
            <button type="button" className={x.textBtn} onClick={clear}>امسح التصفية</button>
          )}
          <button type="button" className={x.btn} disabled={!rows.length} onClick={() => exportCsv(rows, `transactions-${todayIso()}.csv`)}>تصدير CSV</button>
          <button type="button" className={x.primary} onClick={onAdd}>تسجيل دفعة</button>
        </div>
      </div>
      {rows.length === 0 ? (
        <div className={x.empty}><p>لا توجد عمليات تطابق بحثك.</p><button type="button" className={x.btn} onClick={clear}>عرض كل العمليات</button></div>
      ) : (
        groups.map((g) => (
          <section key={g.date || 'all'} className={x.group}>
            <h2 className={x.label}>
              <span>{g.date ? dayName(g.date) : 'حسب المبلغ'}</span>
              <span>صافي {sar(g.items.reduce((a, t) => a + netOf(t), 0), 2)}</span>
            </h2>
            <ul className={x.list}>
              {g.items.map((t) => (
                <li key={t.id}>
                  <Link to={href(t.id)} go={() => go(t.id)} className={x.row}>
                    <span className={x.who}>
                      <span>{t.customer}</span>
                      <small>{methodLabel[t.method]}، {!g.date && `${gDate(t.date, { day: 'numeric', month: 'short' })}، `}{timeLabel(t.time)}</small>
                    </span>
                    <span className={x.end}>
                      <span className={x.money}>{sar(t.amount, 2)}</span>
                      <small><StatusTag status={statusOf(t)} /></small>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}

/* ───────── روابط الدفع ───────── */
function PayPreview({ store, title, total, addVat, note, days, single }: { title: string; total: number; addVat: boolean; note: string; days: number; single: boolean; store: string }) {
  return (
    <figure className={x.preview}>
      <figcaption>ما يراه العميل</figcaption>
      <p>{store}</p>
      <h3>{title || 'اسم المنتج أو الخدمة'}</h3>
      {note && <p>{note}</p>}
      <strong>{sar(total, 2)}</strong>
      <small>{addVat ? 'شامل ضريبة القيمة المضافة 15%' : 'السعر النهائي'}</small>
      <span className={x.fakePay} aria-hidden="true">ادفع الآن</span>
      <small>صالح حتى {gDate(addDays(todayIso(), days))}{single ? '، لدفعة واحدة' : ''}</small>
    </figure>
  );
}

const emptyDraft = { title: '', amount: '', note: '', days: 7, addVat: true, single: false };

function Links({ store, links, onCreate, onToggle, onRenew, onDelete, onRestore, onPay, onCopy }: { store: Store; links: PayLink[]; onCreate: (l: PayLink) => void; onToggle: (id: string) => void; onRenew: (id: string) => void; onDelete: (id: string) => void; onRestore: (l: PayLink) => void; onPay: (l: PayLink) => void; onCopy: (text: string) => void }) {
  const [deleted, setDeleted] = useState<PayLink | null>(null);
  const [draft, setDraft] = useState(emptyDraft);
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const [paying, runPay] = usePending();
  const [payingId, setPayingId] = useState('');
  const amount = Number(draft.amount);
  const total = amount > 0 ? round(draft.addVat ? amount * 1.15 : amount) : 0;
  const titleError = draft.title.trim().length < 3 ? 'اكتب اسماً من 3 أحرف على الأقل' : '';
  const amountError = !(amount >= 5 && amount <= 50000) ? 'المبلغ بين 5 و 50,000 ريال' : '';
  const set = (patch: Partial<typeof emptyDraft>) => setDraft((d) => ({ ...d, ...patch }));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (titleError || amountError) return;
    run(() => {
      onCreate({ id: uid(), title: draft.title.trim(), amount, addVat: draft.addVat, note: draft.note.trim(), days: draft.days, created: todayIso(), single: draft.single, active: true, paid: 0 });
      setDraft(emptyDraft);
      setTried(false);
    });
  };

  return (
    <div className={x.stack}>
      <section className={x.group}>
        <h2 className={x.label}>الروابط</h2>
        {deleted && (
          <div className={x.undo} role="status">
            <span>حُذف «{deleted.title}»</span>
            <button type="button" className={x.textBtn} onClick={() => { onRestore(deleted); setDeleted(null); }}>تراجع</button>
          </div>
        )}
        {links.length === 0 ? (
          <div className={x.empty}>لا توجد روابط. أنشئ أول رابط من النموذج أدناه.</div>
        ) : (
          <ul className={x.list}>
            {links.map((l) => {
              const expired = addDays(l.created, l.days) < todayIso();
              const used = l.single && l.paid > 0;
              const open = l.active && !expired && !used;
              const price = round(l.addVat ? l.amount * 1.15 : l.amount);
              const message = `${store.name}\n${l.title}\nالمبلغ: ${sar(price, 2)}\nالتحويل على الآيبان: ${store.iban}\nصالح حتى ${gDate(addDays(l.created, l.days))}`;
              return (
                <li key={l.id} className={x.linkItem}>
                  <div className={x.linkHead}>
                    <span className={x.who}>
                      <span>{l.title}</span>
                      <small>{l.paid ? `دُفع ${arCount(l.paid, 'مرة واحدة', 'مرتين', 'مرات', 'مرة')}` : 'لم يُدفع بعد'}</small>
                    </span>
                    <span className={x.end}>
                      <span className={x.money}>{sar(price, 2)}</span>
                      <small><State t={open ? 'ok' : used ? 'info' : 'warn'}>{open ? 'مفعّل' : used ? 'مدفوع' : expired ? 'منتهٍ' : 'موقوف'}</State></small>
                    </span>
                  </div>
                  <div className={x.actions}>
                    <button type="button" className={x.textBtn} onClick={() => onCopy(message)} disabled={expired}>نسخ رسالة واتساب</button>
                    {expired && !used ? (
                      <button type="button" className={x.textBtn} onClick={() => onRenew(l.id)}>تجديد</button>
                    ) : (
                      <button type="button" className={x.textBtn} onClick={() => onToggle(l.id)} disabled={used}>{l.active ? 'أوقف' : 'فعّل'}</button>
                    )}
                    <button
                      type="button"
                      className={x.textBtn}
                      disabled={!open || paying}
                      onClick={() => {
                        setPayingId(l.id);
                        runPay(() => onPay(l), 900);
                      }}
                    >
                      {paying && payingId === l.id ? 'جارٍ الدفع' : 'تجربة دفع'}
                    </button>
                    <button type="button" className={x.textBtn} onClick={() => { onDelete(l.id); setDeleted(l); }}>احذف</button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className={x.group}>
        <h2 className={x.label}>رابط جديد</h2>
        <div className={x.creator}>
          <form className={x.panel} onSubmit={submit} noValidate>
            <Field label="وصف الطلب" error={tried ? titleError : ''}><input className={x.input} value={draft.title} maxLength={60} onChange={(e) => set({ title: e.target.value })} /></Field>
            <div className={x.pair}>
              <Field label="المبلغ بالريال" error={tried ? amountError : ''}>
                <input className={x.input} inputMode="decimal" dir="ltr" value={draft.amount} onChange={(e) => set({ amount: e.target.value })} />
              </Field>
              <Field label="مدة الصلاحية">
                <select className={x.input} value={draft.days} onChange={(e) => set({ days: Number(e.target.value) })}>
                  <option value={1}>يوم واحد</option>
                  <option value={3}>3 أيام</option>
                  <option value={7}>7 أيام</option>
                  <option value={14}>14 يوماً</option>
                </select>
              </Field>
            </div>
            <Field label="ملاحظة للعميل (اختيارية)"><input className={x.input} value={draft.note} maxLength={90} onChange={(e) => set({ note: e.target.value })} /></Field>
            <label className={x.check}><input type="checkbox" checked={draft.addVat} onChange={(e) => set({ addVat: e.target.checked })} />أضف ضريبة 15% على المبلغ</label>
            <label className={x.check}><input type="checkbox" checked={draft.single} onChange={(e) => set({ single: e.target.checked })} />يُدفع مرة واحدة فقط</label>
            <button type="submit" className={x.primary} disabled={pending}>{pending ? 'جارٍ الإنشاء' : 'أنشئ الرابط'}</button>
          </form>
          <PayPreview store={store.name} title={draft.title} total={total} addVat={draft.addVat} note={draft.note} days={draft.days} single={draft.single} />
        </div>
      </section>
    </div>
  );
}

/* ───────── التحويلات ───────── */
type Schedule = 'daily' | 'weekly';
function payoutDay(date: string, schedule: Schedule) {
  const settled = addDays(date, 2);
  if (schedule === 'daily') return settled;
  const weekday = new Date(`${settled}T12:00:00Z`).getUTCDay();
  return addDays(settled, (7 - weekday) % 7);
}

/** First payout run strictly after a given date. */
const nextRun = (date: string, schedule: Schedule) => payoutDay(addDays(date, -1), schedule);

interface Line { key: string; txn: Txn; label: string; amount: number }

function Payouts({ txns, disputes, iban, schedule, setSchedule, href, go }: { txns: Txn[]; disputes: Dispute[]; iban: string; schedule: Schedule; setSchedule: (v: Schedule) => void; href: (id: string) => string; go: (id: string) => void }) {
  const [open, setOpen] = useState('');
  const groups = new Map<string, Line[]>();
  const add = (day: string, line: Line) => groups.set(day, [...(groups.get(day) ?? []), line]);
  let heldSum = 0;
  txns.filter((t) => !t.failed).forEach((t) => {
    const day = payoutDay(t.date, schedule);
    const hold = disputes.find((d) => d.txnId === t.id && d.status !== 'accepted');
    if (hold) {
      heldSum += netOf(t);
      // an unsent sale waits; money already sent is taken back from a later payout
      if (day > hold.opened) return;
    }
    add(day, { key: t.id, txn: t, label: t.customer, amount: round(t.amount - feeOf(t) - feeVatOf(t)) });
    if (hold) add(nextRun(hold.opened, schedule), { key: `h-${t.id}`, txn: t, label: `حجز اعتراض، ${t.customer}`, amount: -netOf(t) });
    t.refunds.forEach((r) => {
      const after = nextRun(r.date, schedule);
      add(after > day ? after : day, { key: r.id, txn: t, label: `استرداد، ${t.customer}`, amount: -r.amount });
    });
  });
  const list = [...groups]
    .map(([day, items]) => ({ day, items, total: round(items.reduce((a, v) => a + v.amount, 0)), sent: day <= todayIso() }))
    .sort((a, b) => b.day.localeCompare(a.day));
  const waiting = list.filter((p) => !p.sent).reduce((a, p) => a + p.total, 0);

  return (
    <div className={x.stack}>
      <p className={x.sentence}>
        بانتظار التسوية <b>{sar(waiting, 2)}</b>، ومحجوز بسبب الاعتراضات <b>{sar(heldSum, 2)}</b>. التحويل إلى الحساب المنتهي بـ <bdi className={x.num}>{iban.slice(-4)}</bdi>.
      </p>
      <div className={x.spread}>
        <h2 className={x.label}>جدول التحويلات</h2>
        <div className={x.segmented} role="group" aria-label="تكرار التحويل">
          <button type="button" aria-pressed={schedule === 'daily'} onClick={() => setSchedule('daily')}>يومياً</button>
          <button type="button" aria-pressed={schedule === 'weekly'} onClick={() => setSchedule('weekly')}>كل أحد</button>
        </div>
      </div>
      {list.length === 0 ? (
        <div className={x.empty}>لا توجد تحويلات. تظهر بعد أول عملية ناجحة.</div>
      ) : (
        <ol className={x.list}>
          {list.map((p) => (
            <li key={p.day}>
              <button type="button" className={x.row} aria-expanded={open === p.day} onClick={() => setOpen(open === p.day ? '' : p.day)}>
                <span className={x.who}>
                  <span>{gDate(p.day, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
                  <small>{arCount(new Set(p.items.map((v) => v.txn.id)).size, 'عملية واحدة', 'عمليتان', 'عمليات', 'عملية')}</small>
                </span>
                <span className={x.end}>
                  <span className={x.money}>{sar(p.total, 2)}</span>
                  <small><State t={p.sent ? 'ok' : 'warn'}>{p.sent ? 'حُوّل' : 'مجدول'}</State></small>
                </span>
                <Icon name="chevD" size={16} className={open === p.day ? x.flip : undefined} />
              </button>
              {open === p.day && (
                <div className={x.opened}>
                  <ul className={x.history}>
                    {p.items.map((v) => (
                      <li key={v.key}><Link to={href(v.txn.id)} go={() => go(v.txn.id)} className={x.inline}>{v.label} <bdi className={x.num}>{v.txn.id}</bdi></Link><b>{sar(v.amount, 2)}</b></li>
                    ))}
                  </ul>
                  <button type="button" className={x.textBtn} onClick={() => exportCsv([...new Set(p.items.map((v) => v.txn))], `payout-${p.day}.csv`)}>تصدير CSV</button>
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/* ───────── الاعتراضات ───────── */
const docTypes = ['فاتورة الطلب', 'إثبات التسليم من شركة الشحن', 'محادثة مع العميل', 'سياسة الاسترجاع المعروضة للعميل'];
const disputeStatus: Record<Dispute['status'], { label: string; t: Tone }> = {
  open: { label: 'بحاجة إلى ردّك', t: 'warn' },
  submitted: { label: 'قيد المراجعة', t: 'info' },
  accepted: { label: 'قُبل الاعتراض', t: 'bad' },
};
const stepNames = ['المستندات', 'توضيحك', 'المراجعة'];

function DisputeCase({ dispute, txn, onSave, onSubmit, onAccept }: { dispute: Dispute; txn: Txn; onSave: (patch: Partial<Dispute>) => void; onSubmit: () => void; onAccept: () => void }) {
  const [step, setStep] = useState(0);
  const [tried, setTried] = useState(false);
  const [asking, setAsking] = useState(false);
  const [pending, run] = usePending();
  const docsError = dispute.docs.length === 0 ? 'اختر مستنداً واحداً على الأقل' : '';
  const noteError = dispute.note.trim().length < 20 ? 'اكتب 20 حرفاً على الأقل توضّح فيها ما حدث' : '';
  const left = daysBetween(todayIso(), dispute.due);

  const next = () => {
    setTried(true);
    if ((step === 0 && docsError) || (step === 1 && noteError)) return;
    setTried(false);
    setStep(step + 1);
  };

  return (
    <article className={x.stack}>
      <div className={x.spread}><h2>اعتراض <span className={x.num}>{dispute.id}</span></h2><State t={disputeStatus[dispute.status].t}>{disputeStatus[dispute.status].label}</State></div>
      <p>{dispute.reason}. المبلغ {sar(txn.amount, 2)} من {txn.customer}.</p>
      {dispute.status === 'open' ? (
        <>
          <p className={x.notice}>{left < 0 ? `انتهت مهلة الرد ${gDate(dispute.due)}` : `آخر موعد للرد ${gDate(dispute.due)}`}</p>
          <p className={x.stepLine} role="status">الخطوة {step + 1} من 3: {stepNames[step]}</p>
          {step === 0 && (
            <fieldset className={x.fieldset}>
              <legend>ما المستندات المتوفرة لديك؟</legend>
              {docTypes.map((d) => (
                <label key={d} className={x.check}>
                  <input type="checkbox" checked={dispute.docs.includes(d)} onChange={(e) => onSave({ docs: e.target.checked ? [...dispute.docs, d] : dispute.docs.filter((v) => v !== d) })} />
                  {d}
                </label>
              ))}
              {tried && docsError && <em className={x.error} role="alert">{docsError}</em>}
            </fieldset>
          )}
          {step === 1 && (
            <>
              <Field label="رقم الشحنة (اختياري)"><input className={x.input} dir="ltr" value={dispute.tracking} onChange={(e) => onSave({ tracking: e.target.value })} /></Field>
              <Field label="رد المتجر" error={tried ? noteError : ''}>
                <textarea className={x.input} rows={4} value={dispute.note} onChange={(e) => onSave({ note: e.target.value })} />
              </Field>
            </>
          )}
          {step === 2 && (
            <dl className={x.facts}>
              <div><dt>المستندات</dt><dd>{dispute.docs.join('، ')}</dd></div>
              <div><dt>رقم الشحنة</dt><dd className={x.num}>{dispute.tracking || 'لا يوجد'}</dd></div>
              <div><dt>رد المتجر</dt><dd>{dispute.note}</dd></div>
            </dl>
          )}
          <div className={x.spread}>
            <div className={x.tools}>
              {step < 2 ? (
                <button type="button" className={x.primary} onClick={next}>التالي</button>
              ) : (
                <button type="button" className={x.primary} disabled={pending} onClick={() => run(onSubmit, 900)}>{pending ? 'جارٍ الإرسال' : 'أرسل الأدلة'}</button>
              )}
              {step > 0 && (
                <button type="button" className={x.btn} onClick={() => setStep(step - 1)} disabled={pending}>السابق</button>
              )}
            </div>
            <button type="button" className={x.danger} onClick={() => setAsking(true)} disabled={pending}>اقبل الاعتراض</button>
          </div>
        </>
      ) : (
        <p className={x.notice}>
          {dispute.status === 'submitted'
            ? `أُرسلت الأدلة (${dispute.docs.join('، ')}). يبقى المبلغ محجوزاً حتى صدور القرار.`
            : 'قُبل الاعتراض. أُعيد المبلغ إلى العميل ويُخصم من التحويل القادم.'}
        </p>
      )}
      {asking && (
        <Drawer centered title="قبول الاعتراض؟" onClose={() => setAsking(false)}>
          <p>سيُعاد {sar(round(txn.amount - refundedOf(txn)), 2)} إلى العميل، ولا يمكن التراجع عن ذلك.</p>
          <div className={x.tools}>
            <button type="button" className={x.danger} onClick={() => { onAccept(); setAsking(false); }}>اقبل واسترد</button>
            <button type="button" className={x.btn} onClick={() => setAsking(false)}>إلغاء</button>
          </div>
        </Drawer>
      )}
    </article>
  );
}

/* ───────── المطوّرون ───────── */
const keySeed = { publishable: 'pk_test_8Kd2mQ7vXr4Lp9', secret: 'sk_test_3Nf6hT1zWc8Yb5' };
const mask = (k: string) => `${k.slice(0, 12)}${'•'.repeat(10)}${k.slice(-4)}`;
const payloadOf = (h: Hook) => JSON.stringify({ id: h.id, type: h.type, data: { reference: h.ref, amount: h.amount, currency: 'SAR' }, test_mode: true }, null, 2);

function Developers({ hooks, onResend, onCopy, onRotated }: { hooks: Hook[]; onResend: (id: string) => void; onCopy: (text: string) => void; onRotated: () => void }) {
  const [keys, setKeys] = usePersisted('bawaba:keys:v2', keySeed);
  const [endpoint, setEndpoint] = usePersisted('bawaba:endpoint', 'khuzama-store.example/hooks/payments');
  const [draft, setDraft] = useState(endpoint);
  const [shown, setShown] = useState(false);
  const [asking, setAsking] = useState(false);
  const [filter, setFilter] = useState<'all' | 'failed'>('all');
  const [open, setOpen] = useState('');
  const [error, setError] = useState('');
  const [saving, runSave] = usePending();
  const [sending, runSend] = usePending();
  const [saved, setSaved] = useState(false);
  const rows = hooks.filter((h) => filter === 'all' || h.code !== 200);

  const save = (e: FormEvent) => {
    e.preventDefault();
    setSaved(false);
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+\/\S*$/i.test(draft.trim())) {
      setError('اكتب نطاقاً يتبعه مسار، مثل store.example/hooks');
      return;
    }
    setError('');
    runSave(() => {
      setEndpoint(draft.trim());
      setSaved(true);
    });
  };

  return (
    <div className={x.stack}>
      <section className={x.group}>
        <h2 className={x.label}><span>مفاتيح الربط</span><State t="info">وضع تجريبي</State></h2>
        <div className={x.list}>
          <div className={x.keyRow}>
            <span>المفتاح العام</span>
            <code className={x.code}>{keys.publishable}</code>
            <button type="button" className={x.textBtn} onClick={() => onCopy(keys.publishable)}>نسخ</button>
          </div>
          <div className={x.keyRow}>
            <span>المفتاح السري</span>
            <code className={x.code}>{shown ? keys.secret : mask(keys.secret)}</code>
            <button type="button" className={x.textBtn} aria-pressed={shown} onClick={() => setShown(!shown)}>{shown ? 'إخفاء' : 'إظهار'}</button>
          </div>
          <div className={x.keyAction}>
            <button type="button" className={x.textDanger} onClick={() => setAsking(true)}>دوّر المفتاح السري</button>
          </div>
        </div>
      </section>

      <section className={x.group}>
        <h2 className={x.label}>عنوان استقبال الإشعارات</h2>
        <form className={x.panel} onSubmit={save} noValidate>
          <Field label="النطاق والمسار" error={error}><input className={x.input} dir="ltr" value={draft} onChange={(e) => { setDraft(e.target.value); setSaved(false); }} /></Field>
          <div className={x.tools}>
            <button type="submit" className={x.primary} disabled={saving || draft.trim() === endpoint}>{saving ? 'جارٍ الحفظ' : 'احفظ'}</button>
            {saved && <span className={x.muted} role="status">حُفظ العنوان</span>}
          </div>
        </form>
      </section>

      <div className={x.spread}>
        <h2 className={x.label}>سجل الإشعارات</h2>
        <div className={x.segmented} role="group" aria-label="تصفية السجل">
          <button type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>الكل</button>
          <button type="button" aria-pressed={filter === 'failed'} onClick={() => setFilter('failed')}>الفاشلة</button>
        </div>
      </div>
      {rows.length === 0 ? (
        <div className={x.empty}>
          <p>{filter === 'failed' ? 'لا توجد إشعارات فاشلة.' : 'لا توجد إشعارات.'}</p>
          {filter === 'failed' && <button type="button" className={x.btn} onClick={() => setFilter('all')}>عرض كل الإشعارات</button>}
        </div>
      ) : (
        <ul className={x.list}>
          {rows.map((h) => (
            <li key={h.id}>
              <button type="button" className={x.logRow} aria-expanded={open === h.id} onClick={() => setOpen(open === h.id ? '' : h.id)}>
                <span className={h.code === 200 ? x.ok : x.bad}>{h.code}</span>
                <code>{h.type}</code>
                <span className={x.muted}>{gDate(h.date, { day: 'numeric', month: 'short' })}، {timeLabel(h.time)}</span>
              </button>
              {open === h.id && (
                <div className={x.payload}>
                  <pre dir="ltr">{payloadOf(h)}</pre>
                  <div className={x.spread}>
                    <span>عدد المحاولات: <b className={x.num}>{h.attempts}</b></span>
                    <button type="button" className={x.btn} disabled={sending} onClick={() => runSend(() => onResend(h.id))}>
                      {sending ? 'جارٍ الإرسال' : 'أعد الإرسال'}
                    </button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {asking && (
        <Drawer centered title="تدوير المفتاح السري؟" onClose={() => setAsking(false)}>
          <p>يتوقف المفتاح الحالي فوراً، وعليك تحديثه في متجرك.</p>
          <div className={x.tools}>
            <button
              type="button"
              className={x.danger}
              onClick={() => {
                setKeys({ ...keys, secret: `sk_test_${uid()}${uid()}` });
                setShown(false);
                setAsking(false);
                onRotated();
              }}
            >
              دوّر المفتاح
            </button>
            <button type="button" className={x.btn} onClick={() => setAsking(false)}>إلغاء</button>
          </div>
        </Drawer>
      )}
    </div>
  );
}

/* ───────── التطبيق ───────── */
export default function Bawaba() {
  const { page, param, go, href } = useRoute<Page>('bawaba', pages, pages[0]);
  const [txns, setTxns] = usePersisted<Txn[]>('bawaba:txns:v2', seedTxns);
  const [links, setLinks] = usePersisted<PayLink[]>('bawaba:links:v2', seedLinks);
  const [disputes, setDisputes] = usePersisted<Dispute[]>('bawaba:disputes:v2', seedDisputes);
  const [hooks, setHooks] = usePersisted<Hook[]>('bawaba:hooks:v2', seedHooks);
  const [schedule, setSchedule] = usePersisted<Schedule>('bawaba:schedule:v2', 'weekly');
  const [store, setStore] = usePersisted<Store>('bawaba:store', seedStore);
  const [dialog, setDialog] = useState<'' | 'store' | 'pay'>('');
  const [toast, show] = useToast();
  useTitle(`${pageMeta[page].label} | بوابة`);
  // removes the seeded records and keeps whatever was added here
  useStartBlank(() => {
    const sales = new Set(seedTxns().map((t) => t.id));
    const linkIds = new Set(seedLinks().map((l) => l.id));
    const events = new Set(seedHooks().map((h) => h.id));
    setTxns((list) => list.filter((t) => !sales.has(t.id)));
    setLinks((list) => list.filter((l) => !linkIds.has(l.id)));
    setDisputes([]);
    setHooks((list) => list.filter((h) => !events.has(h.id) && !sales.has(h.ref)));
    setDialog('');
    go('txns');
  });

  const today = txns.filter((t) => t.date === todayIso() && !t.failed);
  const todayTotal = today.reduce((a, t) => a + t.amount - refundedOf(t), 0);
  // earliest scheduled run that has sales in it, else the next run on the calendar
  const upcoming = txns.filter((t) => !t.failed).map((t) => payoutDay(t.date, schedule)).filter((d) => d > todayIso()).sort();
  const nextPayout = upcoming[0] ?? payoutDay(todayIso(), schedule);
  const openCount = disputes.filter((d) => d.status === 'open').length;

  const log = (type: string, ref: string, amount: number) => setHooks((h) => [makeHook(type, ref, amount), ...h]);

  const refund = (txnId: string, amount: number, reason: string) => {
    setTxns((list) => list.map((t) => (t.id === txnId ? { ...t, refunds: [...t.refunds, { id: uid(), amount, reason, date: todayIso() }] } : t)));
    log('refund.created', txnId, amount);
    show(`استُرد ${sar(amount, 2)}`);
  };

  const newId = () => `TX-${Math.max(58420, ...txns.map((t) => Number(t.id.slice(3)))) + 3}`;
  const newOrder = () => Math.max(1046, ...txns.map((t) => t.order)) + 1;

  const record = (v: Manual) => {
    const id = newId();
    setTxns((list) => [{ ...v, id, order: newOrder(), city: 'الرياض', last4: '', date: todayIso(), time: nowMinutes(), refunds: [], source: 'تسجيل يدوي' }, ...list]);
    log('payment.succeeded', id, v.amount);
    setDialog('');
    show(`سُجّلت ${sar(v.amount, 2)}`);
  };

  const pay = (l: PayLink) => {
    const [customer, phone, city] = people[l.paid % people.length];
    const amount = round(l.addVat ? l.amount * 1.15 : l.amount);
    const id = newId();
    setTxns((list) => [{ id, customer, phone, city, method: 'mada', order: newOrder(), last4: '4096', amount, date: todayIso(), time: nowMinutes(), refunds: [], source: 'رابط دفع' }, ...list]);
    setLinks((list) => list.map((v) => (v.id === l.id ? { ...v, paid: v.paid + 1 } : v)));
    log('payment.succeeded', id, amount);
    show(`وصلت دفعة بمبلغ ${sar(amount, 2)}`);
  };

  const copy = (text: string) => {
    const done = () => show('نُسخ إلى الحافظة');
    const fail = () => show('تعذّر النسخ، انسخ النص يدوياً', 'err');
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, fail);
    else fail();
  };

  const patchDispute = (id: string, patch: Partial<Dispute>) => setDisputes((list) => list.map((d) => (d.id === id ? { ...d, ...patch } : d)));

  const txn = page === 'txns' && param ? txns.find((t) => t.id === param) ?? (/^tx-[0-9]+$/.test(param) ? txns[0] : undefined) : undefined; // old lower-case links open the latest sale
  const dispute = page === 'disputes' ? disputes.find((d) => d.id === (param || disputes.find((v) => v.status === 'open')?.id || disputes[0]?.id)) : undefined;
  const disputeTxn = dispute && txns.find((t) => t.id === dispute.txnId);
  const txnDispute = txn && disputes.find((d) => d.txnId === txn.id);

  const navLinks = pages.map((p) => (
    <Link key={p} to={href(p)} go={() => go(p)} current={page === p} className={x.navLink}>
      <Icon name={pageMeta[p].icon} size={20} />
      <span>{pageMeta[p].label}</span>
      {p === 'disputes' && openCount > 0 && <b className={x.badge}>{openCount}</b>}
    </Link>
  ));

  return (
    <div className={x.theme}>
      <header className={x.head}>
        <div className={x.bar}>
          <span className={x.brand}><svg viewBox="0 0 32 32" width="22" height="22" aria-hidden="true"><path d="M4 29V14a12 12 0 0 1 24 0v15h-7V15a5 5 0 0 0-10 0v14z" /></svg>بوابة</span>
          <nav className={x.nav} aria-label="أقسام لوحة التاجر">{navLinks}</nav>
          <button type="button" className={x.merchant} onClick={() => setDialog('store')}>متجري: {store.name}</button>
        </div>
      </header>

      <main className={x.main}>
        <h1>{pageMeta[page].label}</h1>
        {page === 'txns' && (
          <p className={x.sentence}>
            اليوم <b>{sar(todayTotal, 2)}</b> من {today.length ? arCount(today.length, 'عملية واحدة', 'عمليتين', 'عمليات', 'عملية') : 'دون عمليات'}. التحويل القادم {gDate(nextPayout, { weekday: 'long', day: 'numeric', month: 'long' })}.
          </p>
        )}
        {page === 'txns' && <TxnList txns={txns} onAdd={() => setDialog('pay')} href={(id) => href('txns', id)} go={(id) => go('txns', id)} />}
        {page === 'links' && (
          <Links
            store={store}
            onRenew={(id) => setLinks((list) => list.map((l) => (l.id === id ? { ...l, created: todayIso(), active: true } : l)))}
            onDelete={(id) => setLinks((list) => list.filter((l) => l.id !== id))}
            onRestore={(l) => setLinks((list) => [l, ...list])}
            links={links}
            onCreate={(l) => {
              setLinks((list) => [l, ...list]);
              show('أُنشئ الرابط، وتجده أول القائمة');
            }}
            onToggle={(id) => setLinks((list) => list.map((l) => (l.id === id ? { ...l, active: !l.active } : l)))}
            onPay={pay}
            onCopy={copy}
          />
        )}
        {page === 'payouts' && <Payouts txns={txns} disputes={disputes} iban={store.iban} schedule={schedule} setSchedule={setSchedule} href={(id) => href('txns', id)} go={(id) => go('txns', id)} />}
        {page === 'disputes' &&
          (disputes.length === 0 ? (
            <div className={x.empty}>لا توجد اعتراضات.</div>
          ) : (
            <div className={x.split}>
              <ul className={`${x.list} ${x.cases}`}>
                {disputes.map((d) => (
                  <li key={d.id}>
                    <Link to={href('disputes', d.id)} go={() => go('disputes', d.id)} current={dispute?.id === d.id} className={x.caseLink}>
                      <span>{d.reason}</span>
                      <small className={x.num}>{d.id}</small>
                      <small><State t={disputeStatus[d.status].t}>{disputeStatus[d.status].label}</State></small>
                    </Link>
                  </li>
                ))}
              </ul>
              {dispute && disputeTxn ? (
                <DisputeCase
                  key={dispute.id}
                  dispute={dispute}
                  txn={disputeTxn}
                  onSave={(patch) => patchDispute(dispute.id, patch)}
                  onSubmit={() => {
                    patchDispute(dispute.id, { status: 'submitted' });
                    go('disputes', dispute.id);
                    log('dispute.evidence_submitted', dispute.id, disputeTxn.amount);
                    show('أُرسلت الأدلة للمراجعة');
                  }}
                  onAccept={() => {
                    patchDispute(dispute.id, { status: 'accepted' });
                    go('disputes', dispute.id);
                    const left = round(disputeTxn.amount - refundedOf(disputeTxn));
                    if (left > 0) refund(disputeTxn.id, left, 'قبول اعتراض');
                  }}
                />
              ) : (
                <Missing text="لم نجد هذا الاعتراض." to={href('disputes')} go={() => go('disputes')} />
              )}
            </div>
          ))}
        {page === 'developers' && (
          <Developers
            hooks={hooks}
            onCopy={copy}
            onRotated={() => show('أُنشئ مفتاح سري جديد')}
            onResend={(id) => {
              setHooks((list) => list.map((h) => (h.id === id ? { ...h, code: 200, attempts: h.attempts + 1 } : h)));
              show('أُعيد إرسال الإشعار');
            }}
          />
        )}
      </main>

      <nav className={x.mobileNav} aria-label="التنقل السفلي">{navLinks}</nav>

      {page === 'txns' && param && (
        <Drawer title={txn ? `عملية ${txn.id}` : 'عملية غير موجودة'} onClose={() => go('txns')}>
          {txn ? (
            <TxnDetail
              key={txn.id}
              txn={txn}
              store={store.name}
              dispute={txnDispute}
              disputeHref={href('disputes', txnDispute?.id)}
              openDispute={() => go('disputes', txnDispute?.id)}
              onRefund={(amount, reason) => refund(txn.id, amount, reason)}
            />
          ) : (
            <Missing text="لم نجد عملية بهذا الرقم." to={href('txns')} go={() => go('txns')} />
          )}
        </Drawer>
      )}
      {dialog === 'pay' && <PaymentDialog onSave={record} onClose={() => setDialog('')} />}
      {dialog === 'store' && (
        <StoreDialog
          store={store}
          onClose={() => setDialog('')}
          onSave={(v) => {
            setStore(v);
            setDialog('');
            show('حُفظت بيانات المتجر');
          }}
        />
      )}
      <div className={x.toastHost}><Toast toast={toast} /></div>
    </div>
  );
}
