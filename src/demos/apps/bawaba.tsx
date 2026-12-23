import '@fontsource/readex-pro/400.css';
import '@fontsource/readex-pro/500.css';
import '@fontsource/readex-pro/700.css';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { trapTab } from '../../lib/focusTrap';
import { arCount, gDate, sar, timeLabel, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, daysBetween, fmt, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, s, Tag, Toast, type Tone } from '../ui';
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

type Method = 'debit' | 'credit' | 'wallet' | 'transfer';
const methodLabel: Record<Method, string> = { debit: 'بطاقة خصم', credit: 'بطاقة ائتمانية', wallet: 'محفظة رقمية', transfer: 'تحويل بنكي' };

interface Refund {
  id: string; amount: number; reason: string; date: string;
}
interface Txn {
  id: string; customer: string; phone: string; city: string;
  method: Method; last4: string; amount: number; date: string;
  time: number; failed?: boolean; refunds: Refund[]; source: string;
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
const feeOf = (t: Txn) => (t.failed ? 0 : round(t.amount * 0.022 + 1));
const netOf = (t: Txn) => (t.failed ? 0 : round(t.amount - refundedOf(t) - feeOf(t)));
const nowMinutes = () => new Date().getHours() * 60 + new Date().getMinutes();

type Status = 'paid' | 'partial' | 'refunded' | 'failed';
const statusOf = (t: Txn): Status => {
  if (t.failed) return 'failed';
  const back = refundedOf(t);
  if (back <= 0) return 'paid';
  return back >= t.amount ? 'refunded' : 'partial';
};
const statusMeta: Record<Status, { label: string; t: Tone; icon: IconName }> = {
  paid: { label: 'ناجحة', t: 'ok', icon: 'check' },
  partial: { label: 'استرداد جزئي', t: 'warn', icon: 'refresh' },
  refunded: { label: 'مستردة', t: 'info', icon: 'swap' },
  failed: { label: 'مرفوضة', t: 'bad', icon: 'x' },
};

const people: [string, string, string][] = [
  ['نورة العتيبي', '0551284630', 'الرياض'],
  ['سلطان الحربي', '0503917724', 'جدة'],
  ['ريم القحطاني', '0567720915', 'الدمام'],
  ['فيصل الدوسري', '0534406182', 'الخبر'],
  ['لمى الشهري', '0598163347', 'أبها'],
  ['ماجد الزهراني', '0542259081', 'الطائف'],
  ['هيفاء المطيري', '0509074416', 'بريدة'],
  ['تركي الغامدي', '0556638270', 'المدينة المنورة'],
  ['جود السبيعي', '0531902658', 'تبوك'],
];
const methods: Method[] = ['debit', 'credit', 'wallet', 'debit', 'transfer', 'debit', 'credit'];
const amounts = [249, 1180, 86.5, 430, 2650, 175, 92, 760, 318.75, 1420, 59, 540, 890, 205, 3100, 128, 465, 74, 1999, 350, 612, 143, 980, 267];

const seedTxns = (): Txn[] =>
  amounts.map((amount, i) => {
    const [customer, phone, city] = people[(i * 4) % people.length];
    const date = addDays(todayIso(), -Math.floor(i / 3));
    return {
      id: `tx-${7420 - i}`,
      customer,
      phone,
      city,
      method: methods[i % methods.length],
      last4: String(1000 + ((i * 1373) % 9000)),
      amount,
      date,
      time: 1290 - (i % 3) * 215 - ((i * 17) % 50),
      failed: i === 6 || i === 17,
      refunds:
        i === 4
          ? [{ id: 'rf-1', amount: 400, reason: 'منتج ناقص من الطلب', date }]
          : i === 11
            ? [{ id: 'rf-2', amount: 540, reason: 'إلغاء الطلب', date }]
            : [],
      source: i % 4 === 0 ? 'رابط دفع' : 'المتجر الإلكتروني',
    };
  });

const seedLinks = (): PayLink[] => [
  { id: 'q7m2ka', title: 'طقم ضيافة خشبي', amount: 320, addVat: true, note: 'يشمل التغليف', days: 7, created: addDays(todayIso(), -2), single: false, active: true, paid: 4 },
  { id: 'd4x9pe', title: 'دفعة أولى لتفصيل المجلس', amount: 2500, addVat: false, note: '', days: 3, created: addDays(todayIso(), -6), single: true, active: true, paid: 0 },
  { id: 'z1h6rt', title: 'ورشة صناعة الشموع', amount: 185, addVat: true, note: 'مقعد واحد', days: 14, created: addDays(todayIso(), -1), single: false, active: false, paid: 2 },
];

const seedDisputes = (): Dispute[] => [
  { id: 'dp-301', txnId: 'tx-7410', reason: 'العميل يقول إن الطلب لم يصل', opened: addDays(todayIso(), -3), due: addDays(todayIso(), 4), status: 'open', docs: [], tracking: '', note: '' },
  { id: 'dp-298', txnId: 'tx-7405', reason: 'العميل لا يتعرّف على العملية', opened: addDays(todayIso(), -5), due: addDays(todayIso(), 2), status: 'open', docs: [], tracking: '', note: '' },
  { id: 'dp-287', txnId: 'tx-7399', reason: 'خصم مكرر بحسب العميل', opened: addDays(todayIso(), -12), due: addDays(todayIso(), -5), status: 'submitted', docs: ['فاتورة الطلب'], tracking: 'SH-55120', note: 'العمليتان لطلبين مختلفين بفاتورتين منفصلتين.' },
];

const seedHooks = (): Hook[] => [
  { id: 'ev-9012', type: 'payment.succeeded', ref: 'tx-7420', amount: 249, date: todayIso(), time: 1281, code: 200, attempts: 1 },
  { id: 'ev-9011', type: 'payment.succeeded', ref: 'tx-7419', amount: 1180, date: todayIso(), time: 1052, code: 200, attempts: 1 },
  { id: 'ev-9010', type: 'dispute.opened', ref: 'dp-298', amount: 92, date: addDays(todayIso(), -5), time: 640, code: 500, attempts: 3 },
  { id: 'ev-9009', type: 'payment.failed', ref: 'tx-7414', amount: 92, date: addDays(todayIso(), -2), time: 910, code: 200, attempts: 1 },
];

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

/* ───────── الترويسة الحيّة ───────── */
const basePoints = [18, 22, 19, 27, 31, 28, 36, 42, 39, 47, 44, 52, 58, 55, 63, 61, 70, 66, 74, 79, 76, 85, 82, 90];

function LiveHeader({ todayTotal, todayCount }: { todayTotal: number; todayCount: number }) {
  const [paused, setPaused] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [live, setLive] = useState({ points: basePoints, extra: 0, step: 0 });
  useEffect(() => {
    if (paused) return;
    const t = setInterval(() => {
      setLive((l) => {
        const step = l.step + 1;
        const bump = 18 + ((step * 47) % 130);
        const last = l.points[l.points.length - 1];
        const next = Math.max(20, Math.min(96, last + ((step * 29) % 23) - 10));
        return { points: [...l.points.slice(1), next], extra: l.extra + bump, step };
      });
    }, 2200);
    return () => clearInterval(t);
  }, [paused]);

  const coords = live.points.map((p, i) => [(i / (live.points.length - 1)) * 300, 68 - p * 0.62] as const);
  const line = coords.map(([px, py], i) => `${i ? 'L' : 'M'}${px.toFixed(1)} ${py.toFixed(1)}`).join(' ');
  const [lx, ly] = coords[coords.length - 1];

  return (
    <div className={x.pulse}>
      <div className={x.figure}>
        <span>حجم مبيعات اليوم</span>
        <strong>{sar(todayTotal + live.extra, 2)}</strong>
        <small>{arCount(todayCount, 'عملية واحدة', 'عمليتان', 'عمليات', 'عملية')} مسجّلة، والزيادة الحيّة محاكاة للعرض</small>
      </div>
      <svg className={x.spark} viewBox="0 0 306 74" preserveAspectRatio="none" role="img" aria-label="منحنى حجم المبيعات خلال الدقائق الأخيرة">
        <path d={`${line} L300 74 L0 74 Z`} className={x.sparkFill} />
        <path d={line} className={x.sparkLine} vectorEffect="non-scaling-stroke" />
        <circle cx={lx} cy={ly} r="3.5" className={x.sparkDot} />
      </svg>
      <button type="button" className={x.ghost} onClick={() => setPaused((p) => !p)} aria-pressed={paused}>
        <Icon name={paused ? 'play' : 'pause'} size={16} />
        {paused ? 'استئناف' : 'إيقاف مؤقت'}
      </button>
    </div>
  );
}

/* ───────── عناصر مشتركة ───────── */
function StatusTag({ status }: { status: Status }) {
  const m = statusMeta[status];
  return (
    <Tag t={m.t}><Icon name={m.icon} size={13} /> {m.label}</Tag>
  );
}

function Missing({ text, to, go }: { text: string; to: string; go: () => void }) {
  return (
    <div className={s.empty}><p>{text}</p><Link to={to} go={go} className={s.btn}>العودة إلى القائمة</Link></div>
  );
}

function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <label className={s.field}><span>{label}</span>{children} {error && ( <em className={x.error} role="alert">{error}</em>)}</label>
  );
}

function Drawer({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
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
    <div className={x.scrim} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={x.drawer} role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        <div className={s.spread}><h2>{title}</h2><button type="button" className={`${s.btn} ${x.iconBtn}`} onClick={onClose} aria-label="إغلاق التفاصيل"><Icon name="x" /></button></div>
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
    <form className={`${s.stack} ${x.refund}`} onSubmit={submit} noValidate>
      <h3>استرداد المبلغ</h3>
      <div className={s.segmented} role="group" aria-label="نوع الاسترداد">
        <button type="button" aria-pressed={mode === 'full'} onClick={() => { setMode('full'); setConfirm(false); }}>كامل المتبقي</button>
        <button type="button" aria-pressed={mode === 'partial'} onClick={() => { setMode('partial'); setConfirm(false); }}>جزء من المبلغ</button>
      </div>
      {mode === 'partial' && (
        <Field label={`المبلغ بالريال (المتاح ${fmt(left, 2)})`} error={tried ? amountError : ''}>
          <input className={s.input} inputMode="decimal" dir="ltr" value={value} onChange={(e) => { setValue(e.target.value); setConfirm(false); }} />
        </Field>
      )}
      <Field label="السبب" error={tried ? reasonError : ''}>
        <select className={s.input} value={reason} onChange={(e) => { setReason(e.target.value); setConfirm(false); }}>
          <option value="">اختر السبب</option>
          <option>إلغاء الطلب</option>
          <option>منتج تالف</option>
          <option>منتج ناقص من الطلب</option>
          <option>دفعة مكررة</option>
        </select>
      </Field>
      {confirm && (
        <p className={x.notice} role="alert">سيُعاد {sar(amount, 2)} إلى {txn.customer}، ويُخصم من تحويلك القادم. لا يمكن التراجع بعد التأكيد.</p>
      )}
      <div className={s.row}>
        <button type="submit" className={`${confirm ? s.btnDanger : s.btn} ${confirm ? '' : s.btnPrimary}`} disabled={pending}>
          {pending ? 'جارٍ الاسترداد' : confirm ? `تأكيد استرداد ${fmt(amount, 2)}` : 'متابعة الاسترداد'}
        </button>
        {confirm && !pending && (
          <button type="button" className={s.btn} onClick={() => setConfirm(false)}>تراجع</button>
        )}
      </div>
    </form>
  );
}

function TxnDetail({ txn, dispute, disputeHref, openDispute, onRefund }: { txn: Txn; dispute?: Dispute; disputeHref: string; openDispute: () => void; onRefund: (amount: number, reason: string) => void }) {
  const status = statusOf(txn);
  const back = refundedOf(txn);
  return (
    <div className={s.stack}>
      <div className={x.bigAmount}><strong>{sar(txn.amount, 2)}</strong><StatusTag status={status} /></div>
      <dl className={x.facts}>
        <div><dt>العميل</dt><dd>{txn.customer}، {txn.city}</dd></div>
        <div><dt>الجوال</dt><dd className={s.num}>{txn.phone}</dd></div>
        <div><dt>الوسيلة</dt><dd>{methodLabel[txn.method]} تنتهي بـ <span className={s.num}>{txn.last4}</span></dd></div>
        <div><dt>الوقت</dt><dd>{gDate(txn.date)}، {timeLabel(txn.time)}</dd></div>
        <div><dt>المصدر</dt><dd>{txn.source}</dd></div>
      </dl>
      {!txn.failed && (
        <dl className={x.ledger}>
          <div><dt>المبلغ المدفوع</dt><dd>{sar(txn.amount, 2)}</dd></div>
          <div><dt>رسوم البوابة</dt><dd>{sar(-feeOf(txn), 2)}</dd></div>
          <div><dt>المسترد</dt><dd>{sar(back ? -back : 0, 2)}</dd></div>
          <div className={x.total}><dt>صافي حسابك</dt><dd>{sar(netOf(txn), 2)}</dd></div>
        </dl>
      )}
      {txn.refunds.length > 0 && (
        <ul className={x.history}>{txn.refunds.map((r) => ( <li key={r.id}><span>{r.reason}، {gDate(r.date)}</span><b>{sar(r.amount, 2)}</b></li>))}</ul>
      )}
      {dispute && (
        <Link to={disputeHref} go={openDispute} className={x.notice}>على هذه العملية اعتراض رقم {dispute.id}. افتحه للمتابعة.</Link>
      )}
      {txn.failed ? (
        <p className={x.notice}>رفض البنك المصدر هذه العملية، ولم يُخصم أي مبلغ من العميل.</p>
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
function TxnList({ txns, href, go }: { txns: Txn[]; href: (id: string) => string; go: (id: string) => void }) {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<Status | 'all'>('all');
  const [method, setMethod] = useState<Method | 'all'>('all');
  const [period, setPeriod] = useState(30);
  const rows = txns.filter(
    (t) =>
      (status === 'all' || statusOf(t) === status) &&
      (method === 'all' || t.method === method) &&
      daysBetween(t.date, todayIso()) < period &&
      `${t.id} ${t.customer} ${t.phone} ${t.city} ${t.amount}`.includes(query.trim()),
  );
  const dirty = query !== '' || status !== 'all' || method !== 'all' || period !== 30;
  const clear = () => {
    setQuery('');
    setStatus('all');
    setMethod('all');
    setPeriod(30);
  };
  const sum = rows.reduce((a, t) => a + (t.failed ? 0 : t.amount - refundedOf(t)), 0);

  return (
    <div className={s.stack}>
      <div className={x.filters}>
        <Field label="بحث بالاسم أو الجوال أو رقم العملية"><input className={s.input} type="search" value={query} onChange={(e) => setQuery(e.target.value)} /></Field>
        <Field label="الحالة">
          <select className={s.input} value={status} onChange={(e) => setStatus(e.target.value as Status | 'all')}>
            <option value="all">كل الحالات</option>
            {(Object.keys(statusMeta) as Status[]).map((k) => (
              <option key={k} value={k}>{statusMeta[k].label}</option>
            ))}
          </select>
        </Field>
        <Field label="وسيلة الدفع">
          <select className={s.input} value={method} onChange={(e) => setMethod(e.target.value as Method | 'all')}>
            <option value="all">كل الوسائل</option>
            {(Object.keys(methodLabel) as Method[]).map((k) => (
              <option key={k} value={k}>{methodLabel[k]}</option>
            ))}
          </select>
        </Field>
        <Field label="الفترة">
          <select className={s.input} value={period} onChange={(e) => setPeriod(Number(e.target.value))}>
            <option value={1}>اليوم</option>
            <option value={7}>آخر 7 أيام</option>
            <option value={30}>آخر 30 يوماً</option>
          </select>
        </Field>
      </div>
      <div className={s.spread}>
        <p className={x.muted} role="status">{rows.length ? `${arCount(rows.length, 'عملية واحدة', 'عمليتان', 'عمليات', 'عملية')}، بإجمالي ${sar(sum, 2)}` : 'لا نتائج'}</p>
        {dirty && (
          <button type="button" className={`${s.btn} ${s.sm}`} onClick={clear}>مسح عوامل التصفية</button>
        )}
      </div>
      {rows.length === 0 ? (
        <div className={s.empty}><p>لا توجد عمليات تطابق بحثك.</p><button type="button" className={s.btn} onClick={clear}>عرض كل العمليات</button></div>
      ) : (
        <ul className={x.rows}>
          {rows.map((t) => (
            <li key={t.id}>
              <Link to={href(t.id)} go={() => go(t.id)} className={x.row}>
                <span className={x.who}><b>{t.customer}</b><small className={s.num}>{t.id}</small></span>
                <span className={x.when}>{gDate(t.date, { day: 'numeric', month: 'short' })}، {timeLabel(t.time)}</span>
                <span className={x.how}>{methodLabel[t.method]}</span>
                <span className={x.state}><StatusTag status={statusOf(t)} /></span>
                <span className={x.money}>{sar(t.amount, 2)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ───────── روابط الدفع ───────── */
function PayPreview({ title, total, addVat, note, days, single }: { title: string; total: number; addVat: boolean; note: string; days: number; single: boolean }) {
  return (
    <figure className={x.preview}>
      <figcaption>كما يراها العميل</figcaption>
      <div className={x.sheet}>
        <span className={x.shop}>متجر ورد الخزامى</span>
        <h3>{title || 'اسم المنتج أو الخدمة'}</h3>
        {note && <p>{note}</p>}
        <strong>{sar(total, 2)}</strong>
        <small>{addVat ? 'شامل ضريبة القيمة المضافة 15%' : 'السعر النهائي'}</small>
        <span className={x.fakePay} aria-hidden="true">ادفع الآن</span>
        <small>صالح حتى {gDate(addDays(todayIso(), days))} {single ? '، لدفعة واحدة' : ''}</small>
      </div>
    </figure>
  );
}

const emptyDraft = { title: '', amount: '', note: '', days: 7, addVat: true, single: false };

function Links({ links, onCreate, onToggle, onPay, onCopy }: { links: PayLink[]; onCreate: (l: PayLink) => void; onToggle: (id: string) => void; onPay: (l: PayLink) => void; onCopy: (text: string) => void }) {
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
    <div className={s.stack}>
      <div className={x.creator}>
        <form className={`${s.stack} ${x.panel}`} onSubmit={submit} noValidate>
          <h2>رابط جديد</h2>
          <Field label="ماذا تبيع؟" error={tried ? titleError : ''}><input className={s.input} value={draft.title} maxLength={60} onChange={(e) => set({ title: e.target.value })} /></Field>
          <div className={s.formGrid}>
            <Field label="المبلغ بالريال" error={tried ? amountError : ''}>
              <input className={s.input} inputMode="decimal" dir="ltr" value={draft.amount} onChange={(e) => set({ amount: e.target.value })} />
            </Field>
            <Field label="مدة الصلاحية">
              <select className={s.input} value={draft.days} onChange={(e) => set({ days: Number(e.target.value) })}>
                <option value={1}>يوم واحد</option>
                <option value={3}>3 أيام</option>
                <option value={7}>7 أيام</option>
                <option value={14}>14 يوماً</option>
              </select>
            </Field>
          </div>
          <Field label="ملاحظة للعميل (اختيارية)"><input className={s.input} value={draft.note} maxLength={90} onChange={(e) => set({ note: e.target.value })} /></Field>
          <label className={x.check}><input type="checkbox" checked={draft.addVat} onChange={(e) => set({ addVat: e.target.checked })} />أضف ضريبة 15% على المبلغ</label>
          <label className={x.check}><input type="checkbox" checked={draft.single} onChange={(e) => set({ single: e.target.checked })} />يُدفع مرة واحدة فقط</label>
          <button type="submit" className={`${s.btn} ${s.btnPrimary}`} disabled={pending}>{pending ? 'جارٍ إنشاء الرابط' : 'إنشاء الرابط'}</button>
        </form>
        <PayPreview title={draft.title} total={total} addVat={draft.addVat} note={draft.note} days={draft.days} single={draft.single} />
      </div>

      <h2>روابطك</h2>
      {links.length === 0 ? (
        <div className={s.empty}>لا توجد روابط بعد. أنشئ أول رابط من النموذج أعلاه.</div>
      ) : (
        <ul className={x.cards}>
          {links.map((l) => {
            const expired = addDays(l.created, l.days) < todayIso();
            const used = l.single && l.paid > 0;
            const open = l.active && !expired && !used;
            const price = round(l.addVat ? l.amount * 1.15 : l.amount);
            const url = `pay.bawaba.example/l/${l.id}`;
            return (
              <li key={l.id} className={x.panel}>
                <div className={s.spread}><b>{l.title}</b><Tag t={open ? 'ok' : used ? 'info' : 'warn'}>{open ? 'مفعّل' : used ? 'مدفوع' : expired ? 'منتهٍ' : 'موقوف'}</Tag></div>
                <code className={x.code}>{url}</code>
                <p className={x.muted}>{sar(price, 2)}، {l.paid ? `دُفع ${arCount(l.paid, 'مرة واحدة', 'مرتين', 'مرات', 'مرة')}` : 'لم يُدفع بعد'}</p>
                <div className={s.row}>
                  <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => onCopy(url)}><Icon name="copy" size={15} /> نسخ</button>
                  <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => onToggle(l.id)} disabled={expired || used}>{l.active ? 'إيقاف الرابط' : 'تفعيل الرابط'}</button>
                  <button
                    type="button"
                    className={`${s.btn} ${s.sm} ${s.btnPrimary}`}
                    disabled={!open || paying}
                    onClick={() => {
                      setPayingId(l.id);
                      runPay(() => onPay(l), 900);
                    }}
                  >
                    {paying && payingId === l.id ? 'جارٍ الدفع' : 'تجربة دفع'}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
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

function Payouts({ txns, held, schedule, setSchedule, href, go }: { txns: Txn[]; held: Set<string>; schedule: Schedule; setSchedule: (v: Schedule) => void; href: (id: string) => string; go: (id: string) => void }) {
  const [open, setOpen] = useState('');
  const groups = new Map<string, Txn[]>();
  txns.filter((t) => !t.failed && !held.has(t.id)).forEach((t) => {
    const day = payoutDay(t.date, schedule);
    groups.set(day, [...(groups.get(day) ?? []), t]);
  });
  const list = [...groups]
    .map(([day, items]) => ({ day, items, total: round(items.reduce((a, t) => a + netOf(t), 0)), sent: day <= todayIso() }))
    .sort((a, b) => b.day.localeCompare(a.day));
  const waiting = list.filter((p) => !p.sent).reduce((a, p) => a + p.total, 0);
  const heldSum = txns.filter((t) => held.has(t.id)).reduce((a, t) => a + netOf(t), 0);

  return (
    <div className={s.stack}>
      <div className={x.summary}>
        <p><span>بانتظار التحويل</span><strong>{sar(waiting, 2)}</strong></p>
        <p><span>محجوز بسبب الاعتراضات</span><strong>{sar(heldSum, 2)}</strong></p>
        <p><span>الحساب المستلم</span><strong>ينتهي بـ <bdi className={s.num}>4821</bdi></strong></p>
      </div>
      <div className={s.spread}>
        <h2>جدول التحويلات</h2>
        <div className={s.segmented} role="group" aria-label="تكرار التحويل">
          <button type="button" aria-pressed={schedule === 'daily'} onClick={() => setSchedule('daily')}>يومياً</button>
          <button type="button" aria-pressed={schedule === 'weekly'} onClick={() => setSchedule('weekly')}>كل أحد</button>
        </div>
      </div>
      {list.length === 0 ? (
        <div className={s.empty}>لا توجد تحويلات بعد. تظهر هنا بعد أول عملية ناجحة.</div>
      ) : (
        <ol className={x.timeline}>
          {list.map((p) => (
            <li key={p.day} className={p.sent ? x.sent : x.waiting}>
              <button type="button" className={x.payout} aria-expanded={open === p.day} onClick={() => setOpen(open === p.day ? '' : p.day)}>
                <span>
                  <b>{gDate(p.day, { weekday: 'long', day: 'numeric', month: 'long' })}</b>
                  <small>{p.sent ? 'حُوّل إلى حسابك' : 'مجدول'}، {arCount(p.items.length, 'عملية واحدة', 'عمليتان', 'عمليات', 'عملية')}</small>
                </span>
                <span className={x.money}>{sar(p.total, 2)}</span>
                <Icon name="chevD" className={open === p.day ? x.flip : undefined} />
              </button>
              {open === p.day && (
                <ul className={x.history}>
                  {p.items.map((t) => (
                    <li key={t.id}><Link to={href(t.id)} go={() => go(t.id)} className={x.inline}>{t.customer} <span className={s.num}>{t.id}</span></Link><b>{sar(netOf(t), 2)}</b></li>
                  ))}
                </ul>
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
const stepNames = ['المستندات', 'توضيحك', 'المراجعة والإرسال'];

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
    <article className={`${s.stack} ${x.panel}`}>
      <div className={s.spread}><h2>اعتراض <span className={s.num}>{dispute.id}</span></h2><Tag t={disputeStatus[dispute.status].t}>{disputeStatus[dispute.status].label}</Tag></div>
      <p>{dispute.reason}. المبلغ {sar(txn.amount, 2)} من {txn.customer}.</p>
      {dispute.status === 'open' ? (
        <>
          <p className={x.notice}>{left > 0 ? `المهلة المتبقية للرد: ${arCount(left, 'يوم واحد', 'يومان', 'أيام', 'يوماً')}` : 'تنتهي مهلة الرد اليوم'}</p>
          <ol className={x.steps}>
            {stepNames.map((n, i) => (
              <li key={n} aria-current={i === step ? 'step' : undefined} className={i < step ? x.done : ''}><span>{i < step ? <Icon name="check" size={14} /> : i + 1}</span>{n}</li>
            ))}
          </ol>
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
              <Field label="رقم الشحنة (اختياري)"><input className={s.input} dir="ltr" value={dispute.tracking} onChange={(e) => onSave({ tracking: e.target.value })} /></Field>
              <Field label="ماذا حدث من وجهة نظرك؟" error={tried ? noteError : ''}>
                <textarea className={s.input} rows={4} value={dispute.note} onChange={(e) => onSave({ note: e.target.value })} />
              </Field>
            </>
          )}
          {step === 2 && (
            <dl className={x.facts}>
              <div><dt>المستندات</dt><dd>{dispute.docs.join('، ')}</dd></div>
              <div><dt>رقم الشحنة</dt><dd className={s.num}>{dispute.tracking || 'لا يوجد'}</dd></div>
              <div><dt>التوضيح</dt><dd>{dispute.note}</dd></div>
            </dl>
          )}
          <div className={s.spread}>
            <div className={s.row}>
              {step < 2 ? (
                <button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={next}>التالي</button>
              ) : (
                <button type="button" className={`${s.btn} ${s.btnPrimary}`} disabled={pending} onClick={() => run(onSubmit, 900)}>{pending ? 'جارٍ الإرسال' : 'إرسال الأدلة'}</button>
              )}
              {step > 0 && (
                <button type="button" className={s.btn} onClick={() => setStep(step - 1)} disabled={pending}>السابق</button>
              )}
            </div>
            <button type="button" className={s.btnDanger} onClick={() => setAsking(true)} disabled={pending}>قبول الاعتراض</button>
          </div>
        </>
      ) : (
        <p className={x.notice}>
          {dispute.status === 'submitted'
            ? `أُرسلت الأدلة (${dispute.docs.join('، ')}). يبقى المبلغ محجوزاً حتى صدور القرار.`
            : 'قبلت الاعتراض، فأُعيد المبلغ إلى العميل وخُصم من حسابك.'}
        </p>
      )}
      {asking && (
        <Dialog title="قبول الاعتراض؟" onClose={() => setAsking(false)}>
          <p>سيُعاد {sar(round(txn.amount - refundedOf(txn)), 2)} إلى العميل، ولا يمكن التراجع عن ذلك.</p>
          <div className={s.row}>
            <button type="button" className={s.btnDanger} onClick={() => { onAccept(); setAsking(false); }}>قبول وإعادة المبلغ</button>
            <button type="button" className={s.btn} onClick={() => setAsking(false)}>إلغاء</button>
          </div>
        </Dialog>
      )}
    </article>
  );
}

/* ───────── المطوّرون ───────── */
const keySeed = { publishable: 'pk_test_FAKE_8Kd2mQ7vXr4Lp9', secret: 'sk_test_FAKE_3Nf6hT1zWc8Yb5' };
const mask = (k: string) => `${k.slice(0, 12)}${'•'.repeat(10)}${k.slice(-4)}`;
const payloadOf = (h: Hook) => JSON.stringify({ id: h.id, type: h.type, data: { reference: h.ref, amount: h.amount, currency: 'SAR' }, test_mode: true }, null, 2);

function Developers({ hooks, onResend, onCopy, onRotated }: { hooks: Hook[]; onResend: (id: string) => void; onCopy: (text: string) => void; onRotated: () => void }) {
  const [keys, setKeys] = usePersisted('bawaba:keys', keySeed);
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
    <div className={s.stack}>
      <section className={`${s.stack} ${x.panel}`}>
        <div className={s.spread}><h2>مفاتيح الربط</h2><Tag t="info">وضع تجريبي، مفاتيح وهمية</Tag></div>
        <div className={x.keyRow}>
          <span>المفتاح العام</span>
          <code className={x.code}>{keys.publishable}</code>
          <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => onCopy(keys.publishable)}>نسخ</button>
        </div>
        <div className={x.keyRow}>
          <span>المفتاح السري</span>
          <code className={x.code}>{shown ? keys.secret : mask(keys.secret)}</code>
          <button type="button" className={`${s.btn} ${s.sm}`} aria-pressed={shown} onClick={() => setShown(!shown)}><Icon name="eye" size={15} /> {shown ? 'إخفاء' : 'إظهار'}</button>
        </div>
        <button type="button" className={s.btnDanger} onClick={() => setAsking(true)}>تدوير المفتاح السري</button>
      </section>

      <form className={`${s.stack} ${x.panel}`} onSubmit={save} noValidate>
        <h2>عنوان استقبال الإشعارات</h2>
        <Field label="النطاق والمسار" error={error}><input className={s.input} dir="ltr" value={draft} onChange={(e) => { setDraft(e.target.value); setSaved(false); }} /></Field>
        <div className={s.row}>
          <button type="submit" className={`${s.btn} ${s.btnPrimary}`} disabled={saving || draft.trim() === endpoint}>{saving ? 'جارٍ الحفظ' : 'حفظ العنوان'}</button>
          {saved && <span className={x.muted} role="status">حُفظ العنوان</span>}
        </div>
      </form>

      <div className={s.spread}>
        <h2>سجل الإشعارات</h2>
        <div className={s.segmented} role="group" aria-label="تصفية السجل">
          <button type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>الكل</button>
          <button type="button" aria-pressed={filter === 'failed'} onClick={() => setFilter('failed')}>الفاشلة</button>
        </div>
      </div>
      {rows.length === 0 ? (
        <div className={s.empty}><p>لا توجد إشعارات فاشلة.</p><button type="button" className={s.btn} onClick={() => setFilter('all')}>عرض كل الإشعارات</button></div>
      ) : (
        <ul className={x.log}>
          {rows.map((h) => (
            <li key={h.id}>
              <button type="button" className={x.logRow} aria-expanded={open === h.id} onClick={() => setOpen(open === h.id ? '' : h.id)}>
                <span className={h.code === 200 ? x.codeOk : x.codeBad}><Icon name={h.code === 200 ? 'check' : 'alert'} size={14} /> {h.code}</span>
                <code>{h.type}</code>
                <span className={x.muted}>{gDate(h.date, { day: 'numeric', month: 'short' })}، {timeLabel(h.time)}</span>
              </button>
              {open === h.id && (
                <div className={x.payload}>
                  <pre dir="ltr">{payloadOf(h)}</pre>
                  <div className={s.spread}>
                    <span>عدد المحاولات: <b className={s.num}>{h.attempts}</b></span>
                    <button type="button" className={`${s.btn} ${s.sm}`} disabled={sending} onClick={() => runSend(() => onResend(h.id))}>
                      {sending ? 'جارٍ الإرسال' : 'إعادة الإرسال'}
                    </button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {asking && (
        <Dialog title="تدوير المفتاح السري؟" onClose={() => setAsking(false)}>
          <p>يتوقف المفتاح الحالي فوراً، وعليك تحديثه في متجرك.</p>
          <div className={s.row}>
            <button
              type="button"
              className={s.btnDanger}
              onClick={() => {
                setKeys({ ...keys, secret: `sk_test_FAKE_${uid()}${uid()}` });
                setShown(false);
                setAsking(false);
                onRotated();
              }}
            >
              تدوير المفتاح
            </button>
            <button type="button" className={s.btn} onClick={() => setAsking(false)}>إلغاء</button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

/* ───────── التطبيق ───────── */
export default function Bawaba() {
  const { page, param, go, href } = useRoute<Page>('bawaba', pages, pages[0]);
  const [txns, setTxns] = usePersisted<Txn[]>('bawaba:txns', seedTxns);
  const [links, setLinks] = usePersisted<PayLink[]>('bawaba:links', seedLinks);
  const [disputes, setDisputes] = usePersisted<Dispute[]>('bawaba:disputes', seedDisputes);
  const [hooks, setHooks] = usePersisted<Hook[]>('bawaba:hooks', seedHooks);
  const [schedule, setSchedule] = usePersisted<Schedule>('bawaba:schedule', 'daily');
  const [toast, show] = useToast();
  useTitle(`${pageMeta[page].label} — بوابة`);

  const today = txns.filter((t) => t.date === todayIso() && !t.failed);
  const todayTotal = today.reduce((a, t) => a + t.amount - refundedOf(t), 0);
  const openCount = disputes.filter((d) => d.status === 'open').length;
  const held = new Set(disputes.filter((d) => d.status !== 'accepted').map((d) => d.txnId));

  const log = (type: string, ref: string, amount: number) => setHooks((h) => [makeHook(type, ref, amount), ...h]);

  const refund = (txnId: string, amount: number, reason: string) => {
    setTxns((list) => list.map((t) => (t.id === txnId ? { ...t, refunds: [...t.refunds, { id: uid(), amount, reason, date: todayIso() }] } : t)));
    log('refund.created', txnId, amount);
    show(`استُرد ${sar(amount, 2)}`);
  };

  const pay = (l: PayLink) => {
    const [customer, phone, city] = people[l.paid % people.length];
    const amount = round(l.addVat ? l.amount * 1.15 : l.amount);
    const id = `tx-${Math.max(...txns.map((t) => Number(t.id.slice(3)))) + 1}`;
    setTxns((list) => [{ id, customer, phone, city, method: 'debit', last4: '4096', amount, date: todayIso(), time: nowMinutes(), refunds: [], source: 'رابط دفع' }, ...list]);
    setLinks((list) => list.map((v) => (v.id === l.id ? { ...v, paid: v.paid + 1 } : v)));
    log('payment.succeeded', id, amount);
    show(`وصلت دفعة تجريبية بمبلغ ${sar(amount, 2)}`);
  };

  const copy = (text: string) => {
    const done = () => show('نُسخ إلى الحافظة');
    const fail = () => show('تعذّر النسخ، انسخ النص يدوياً', 'err');
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, fail);
    else fail();
  };

  const patchDispute = (id: string, patch: Partial<Dispute>) => setDisputes((list) => list.map((d) => (d.id === id ? { ...d, ...patch } : d)));

  const txn = page === 'txns' && param ? txns.find((t) => t.id === param) : undefined;
  const dispute = page === 'disputes' ? disputes.find((d) => d.id === (param || disputes.find((v) => v.status === 'open')?.id || disputes[0]?.id)) : undefined;
  const disputeTxn = dispute && txns.find((t) => t.id === dispute.txnId);
  const txnDispute = txn && disputes.find((d) => d.txnId === txn.id);

  const navLinks = pages.map((p) => (
    <Link key={p} to={href(p)} go={() => go(p)} current={page === p} className={x.navLink}>
      <Icon name={pageMeta[p].icon} size={19} />
      <span>{pageMeta[p].label}</span>
      {p === 'disputes' && openCount > 0 && <b className={x.badge}>{openCount}</b>}
    </Link>
  ));

  return (
    <div className={x.theme}>
      <header className={x.head}>
        <div className={x.bar}>
          <span className={x.brand}><svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true"><path d="M4 29V14a12 12 0 0 1 24 0v15h-7V15a5 5 0 0 0-10 0v14z" /></svg>بوابة</span>
          <nav className={x.nav} aria-label="أقسام لوحة التاجر">{navLinks}</nav>
          <span className={x.merchant}>متجر ورد الخزامى</span>
        </div>
        <LiveHeader todayTotal={todayTotal} todayCount={today.length} />
      </header>

      <main className={x.main} key={page}>
        <h1>{pageMeta[page].label}</h1>
        {page === 'txns' && <TxnList txns={txns} href={(id) => href('txns', id)} go={(id) => go('txns', id)} />}
        {page === 'links' && (
          <Links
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
        {page === 'payouts' && <Payouts txns={txns} held={held} schedule={schedule} setSchedule={setSchedule} href={(id) => href('txns', id)} go={(id) => go('txns', id)} />}
        {page === 'disputes' &&
          (disputes.length === 0 ? (
            <div className={s.empty}>لا توجد اعتراضات على عملياتك.</div>
          ) : (
            <div className={x.split}>
              <ul className={x.cases}>
                {disputes.map((d) => (
                  <li key={d.id}>
                    <Link to={href('disputes', d.id)} go={() => go('disputes', d.id)} current={dispute?.id === d.id} className={x.caseLink}>
                      <b className={s.num}>{d.id}</b>
                      <span>{d.reason}</span>
                      <Tag t={disputeStatus[d.status].t}>{disputeStatus[d.status].label}</Tag>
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
            onRotated={() => show('صار لديك مفتاح سري جديد')}
            onResend={(id) => {
              setHooks((list) => list.map((h) => (h.id === id ? { ...h, code: 200, attempts: h.attempts + 1 } : h)));
              show('أُعيد إرسال الإشعار بنجاح');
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
      <Toast toast={toast} />
    </div>
  );
}
