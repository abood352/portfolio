import '@fontsource/readex-pro/400.css';
import '@fontsource/readex-pro/500.css';
import '@fontsource/readex-pro/600.css';
import '@fontsource/noto-kufi-arabic/600.css';
import '@fontsource/noto-kufi-arabic/700.css';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import x from './masroof.module.css';
import { Sheet, arCount, gDate, sar, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, daysBetween, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Link, Toast } from '../ui';

const PAGES = ['envelopes', 'add', 'reports', 'bills', 'goals'] as const;
type Page = (typeof PAGES)[number];
type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;
type Notify = (text: string, tone?: 'ok' | 'err') => void;

/* ───────── model ───────── */
interface Envelope { id: string; name: string; icon: IconName; budget: number; since?: string; }
interface Tx { id: string; env: string; amount: number; note: string; date: string; bill?: string; }
interface Bill { id: string; name: string; amount: number; day: number; env: string; }
/** `due` is the target month, YYYY-MM */
interface Goal { id: string; name: string; target: number; saved: number; due: string; }
/** transfers between envelopes, keyed by month then envelope id */
type Moves = Record<string, Record<string, number>>;
/** what was done with last month's leftovers; `month` is the month that received them */
interface Rolled { month: string; carry: Record<string, number>; toGoals: Record<string, number>; }

const ICONS: { id: IconName; label: string }[] = [
  { id: 'cart', label: 'مقاضي' },
  { id: 'heart', label: 'صحة' },
  { id: 'car', label: 'سيارة' },
  { id: 'zap', label: 'فواتير' },
  { id: 'gift', label: 'هدايا' },
  { id: 'bag', label: 'تسوق' },
  { id: 'home', label: 'بيت' },
  { id: 'book', label: 'تعليم' },
];

const SEED_ENVELOPES: Envelope[] = [
  { id: 'grocery', name: 'مقاضي البيت', icon: 'cart', budget: 1850 },
  { id: 'dining', name: 'مطاعم وقهوة', icon: 'bag', budget: 675 },
  { id: 'fuel', name: 'وقود ومواصلات', icon: 'car', budget: 500 },
  { id: 'utilities', name: 'فواتير البيت', icon: 'zap', budget: 900 },
  { id: 'health', name: 'صحة وعناية', icon: 'heart', budget: 400 },
  { id: 'family', name: 'الأبناء والمدرسة', icon: 'book', budget: 600 },
  { id: 'fun', name: 'ترفيه وهدايا', icon: 'gift', budget: 450 },
];

const SEED_BILLS: Bill[] = [
  { id: 'power', name: 'الكهرباء', amount: 347.85, day: 5, env: 'utilities' },
  { id: 'net', name: 'إنترنت المنزل', amount: 287.5, day: 12, env: 'utilities' },
  { id: 'water-bill', name: 'المياه', amount: 74.75, day: 18, env: 'utilities' },
  { id: 'mobile', name: 'باقة الجوال', amount: 172.5, day: 25, env: 'utilities' },
  { id: 'gym', name: 'النادي الرياضي', amount: 180, day: 27, env: 'health' },
];

// local calendar date: toISOString would give yesterday just after midnight
const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const monthOf = (iso: string) => iso.slice(0, 7);
const monthIndex = (ym: string) => Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1;
const addMonths = (ym: string, n: number) => {
  const i = monthIndex(ym) + n;
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;
};
const monthsLeft = (due: string) => monthIndex(due) - monthIndex(monthOf(todayIso()));
const monthsText = (n: number) => arCount(n, 'شهر واحد', 'شهران', 'أشهر', 'شهراً');
const seedGoals = (): Goal[] => {
  const cur = monthOf(todayIso());
  return [
    { id: 'abha', name: 'رحلة العائلة إلى أبها', target: 6000, saved: 2400, due: addMonths(cur, 6) },
    { id: 'rainy', name: 'طوارئ', target: 15000, saved: 7236.5, due: addMonths(cur, 12) },
    { id: 'laptop', name: 'لابتوب سارة للجامعة', target: 3500, saved: 900, due: addMonths(cur, 4) },
  ];
};
const prevMonthEnd = (iso: string) => addDays(`${monthOf(iso)}-01`, -1);
const daysIn = (ym: string) => new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0).getDate();
const dayIso = (ym: string, day: number) => `${ym}-${String(day).padStart(2, '0')}`;
const monthLabel = (ym: string) => gDate(`${ym}-01`, { month: 'long', year: 'numeric' });
const round = (n: number) => Math.round(n * 100) / 100;
const money = (n: number) => sar(n, Number.isInteger(n) ? 0 : 2);
const total = (list: Tx[]) => round(list.reduce((a, t) => a + t.amount, 0));
const signed = (n: number) => (n < 0 ? `ناقص ${money(-n)}` : money(n));

function seedTx(): Tx[] {
  const today = todayIso();
  const day = Number(today.slice(8, 10));
  const ym = monthOf(today);
  const last = monthOf(prevMonthEnd(today));
  // [envelope, amount, days ago, note]
  const now: [string, number, number, string][] = [
    ['grocery', 317.42, 1, 'بنده، حي الياسمين'],
    ['grocery', 64, 3, 'خضار من السوق (كاش)'],
    ['grocery', 612.4, 9, 'التميمي، مقاضي أول الشهر'],
    ['dining', 19, 0, 'بارنز'],
    ['dining', 23, 0, ''],
    ['dining', 87, 2, 'البيك'],
    ['dining', 188, 6, 'غداء مع العيال'],
    ['dining', 134, 11, 'فطور برا'],
    ['fuel', 96.18, 2, 'الدريس، بنزين 91'],
    ['fuel', 104.5, 10, 'الدريس، بنزين 91'],
    ['health', 143.75, 4, 'النهدي، فيتامين د وشراب كحة'],
    ['family', 230, 5, 'قرطاسية ودفاتر العيال'],
    ['fun', 300, 1, 'عانية زواج ولد خالتي أبو عبدالعزيز'],
    ['fun', 75, 7, 'تذاكر الملاهي'],
  ];
  const recent = now.map(([env, amount, ago, note], i): Tx => ({ id: `t${i}`, env, amount, note, date: addDays(today, -ago) }));
  // every past bill is settled except the latest one, which stays overdue
  const past = SEED_BILLS.filter((b) => b.day < day).sort((a, b) => a.day - b.day);
  const paid = past.slice(0, -1).map((b): Tx => ({ id: `b-${b.id}`, env: b.env, amount: b.amount, note: b.name, date: dayIso(ym, b.day), bill: b.id }));
  // [envelope, amount, day of last month, note]
  const before: [string, number, number, string][] = [
    ['grocery', 702.3, 2, 'التميمي، مقاضي الشهر'],
    ['grocery', 438.9, 11, 'بنده'],
    ['grocery', 85, 17, 'خضار من السوق'],
    ['grocery', 389.75, 24, 'أسواق العثيم'],
    ['dining', 246, 6, 'عشاء يوم الخميس'],
    ['dining', 164.5, 13, 'شاورما ومعصوب'],
    ['dining', 318, 21, 'عزيمة الأهل'],
    ['fuel', 98.4, 4, 'بنزين 91'],
    ['fuel', 110.2, 15, 'بنزين 91'],
    ['fuel', 172, 26, 'غيار زيت'],
    ['utilities', 312.8, 5, 'الكهرباء'],
    ['utilities', 287.5, 12, 'إنترنت المنزل'],
    ['utilities', 69, 18, 'المياه'],
    ['utilities', 172.5, 25, 'باقة الجوال'],
    ['health', 58.6, 9, 'صيدلية'],
    ['health', 180, 27, 'النادي الرياضي'],
    ['health', 45, 20, 'حلاق'],
    ['family', 260, 3, 'رسوم رحلة المدرسة'],
    ['family', 119.5, 14, 'ملابس رياضة'],
    ['family', 75, 22, 'مصروف العيال'],
    ['fun', 120, 8, 'سينما'],
    ['fun', 135, 16, 'هدية نجاح نورة'],
    ['fun', 55, 23, 'اشتراك ألعاب'],
  ];
  const old = before.map(([env, amount, d, note], i): Tx => ({ id: `p${i}`, env, amount, note, date: dayIso(last, d) }));
  return [...recent, ...paid, ...old];
}

/* ───────── signature: the cash envelope as a gauge ───────── */
function Gauge({ ratio, over }: { ratio: number; over: boolean }) {
  const level = over ? 0 : Math.max(0, Math.min(1, ratio));
  const state = over ? x.isOver : level <= 0.2 ? x.isLow : '';
  return (
    <svg viewBox="0 0 40 26" width="40" height="26" className={`${x.gauge} ${state}`} aria-hidden="true">
      {level > 0 && <rect x="1" y={1 + 24 * (1 - level)} width="38" height={24 * level} className={x.cash} />}
      {over && <path d="M3 25L19 1M13 25L29 1M23 25L39 1" className={x.hatch} />}
      <path d="M1 1L20 14L39 1" className={x.flap} />
      <rect x=".5" y=".5" width="39" height="25" className={x.rim} />
    </svg>
  );
}

/** plain empty state: a sentence and, if useful, one action */
function Blank({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className={x.blank}>
      <p><strong>{title}</strong></p>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}

function statusOf(budget: number, spent: number, base = budget) {
  // no base budget and nothing transferred in means it has not been set yet
  const unset = base === 0 && budget === 0;
  const left = unset ? 0 : round(budget - spent);
  const ratio = budget > 0 ? left / budget : 0;
  const over = left < 0;
  const word = unset ? 'بلا ميزانية' : over ? 'متجاوز' : left === 0 ? 'خلص' : ratio <= 0.2 ? 'قارب يخلص' : 'باقي';
  return { left, ratio, over, word, unset };
}

interface View { envelopes: Envelope[]; budgetOf: (e: Envelope) => number; spentOf: (id: string) => number; month: Tx[]; }

/* ───────── sheets ───────── */
function EnvelopeForm({ initial, onSave, onDelete }: { initial?: Envelope; onSave: (name: string, budget: number, icon: IconName) => void; onDelete?: () => void }) {
  const [name, setName] = useState(initial?.name ?? '');
  const [budget, setBudget] = useState(initial?.budget ? String(initial.budget) : '');
  const [icon, setIcon] = useState<IconName>(initial?.icon ?? 'cart');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const value = Number(budget);
  const nameError = name.trim().length < 2 ? 'اكتب اسماً من حرفين على الأقل' : '';
  const budgetError = !(value >= 50 && value <= 100000) ? 'حدد ميزانية بين 50 و 100,000 ر.س' : '';
  const submit = (e: FormEvent) => {e.preventDefault(); setTried(true); if (!nameError && !budgetError) run(() => onSave(name.trim(), round(value), icon), 450); };
  return (
    <form className={x.stack} onSubmit={submit} noValidate>
      <label className={x.field}>
        <span>اسم الظرف</span>
        <input className={x.input} value={name} maxLength={28} onChange={(e) => setName(e.target.value)} aria-invalid={tried && !!nameError} />
        {tried && nameError && <em className={x.error}>{nameError}</em>}
      </label>
      <label className={x.field}>
        <span>الميزانية الشهرية بالريال</span>
        <input className={x.input} inputMode="decimal" value={budget} onChange={(e) => setBudget(e.target.value)} aria-invalid={tried && !!budgetError} />
        {tried && budgetError && <em className={x.error}>{budgetError}</em>}
      </label>
      <div className={x.picker} role="group" aria-label="رمز الظرف">
        {ICONS.map((i) => (
          <button type="button" key={i.id} className={x.pick} aria-pressed={icon === i.id} onClick={() => setIcon(i.id)}><Icon name={i.id} size={18} />{i.label}</button>
        ))}
      </div>
      <button className={x.primary} disabled={pending}>{pending ? 'جار الحفظ' : initial ? 'احفظ' : 'أضف الظرف'}</button>
      {onDelete && <button type="button" className={x.danger} onClick={onDelete}>احذف الظرف</button>}
    </form>
  );
}

function TransferForm({ from, view, onSave }: { from: Envelope; view: View; onSave: (to: string, amount: number) => void }) {
  const others = view.envelopes.filter((e) => e.id !== from.id);
  const [to, setTo] = useState(others[0]?.id ?? '');
  const [amount, setAmount] = useState('');
  const [tried, setTried] = useState(false);
  const max = Math.max(0, statusOf(view.budgetOf(from), view.spentOf(from.id), from.budget).left);
  const value = Number(amount);
  const error = !(value > 0) ? 'اكتب مبلغاً أكبر من صفر' : value > max ? `أقصى ما يمكن نقله ${money(max)}` : '';
  if (!others.length) return <Blank title="لا يوجد ظرف آخر" hint="أنشئ ظرفاً ثانياً لتنقل إليه." />;
  return (
    <form className={x.stack} noValidate onSubmit={(e) => {e.preventDefault(); setTried(true); if (!error) onSave(to, round(value)); }}>
      <p className={x.hint}>باقي {from.name}: {money(max)}. النقل لهذا الشهر فقط</p>
      <label className={x.field}>
        <span>إلى ظرف</span>
        <select className={x.input} value={to} onChange={(e) => setTo(e.target.value)}>
          {others.map((o) => (
            <option key={o.id} value={o.id}>{o.name}</option>
          ))}
        </select>
      </label>
      <label className={x.field}>
        <span>المبلغ</span>
        <input className={x.input} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} aria-invalid={tried && !!error} />
        {tried && error && <em className={x.error}>{error}</em>}
      </label>
      <button className={x.primary} disabled={max <= 0}>انقل</button>
    </form>
  );
}

function BillForm({ envelopes, initial, onSave, onDelete }: { envelopes: Envelope[]; initial?: Bill; onSave: (bill: Omit<Bill, 'id'>) => void; onDelete?: () => void }) {
  const [name, setName] = useState(initial?.name ?? '');
  const [amount, setAmount] = useState(initial ? String(initial.amount) : '');
  const [day, setDay] = useState(String(initial?.day ?? 1));
  const [env, setEnv] = useState(initial?.env ?? envelopes[0]?.id ?? '');
  const [tried, setTried] = useState(false);
  const value = Number(amount);
  const nameError = name.trim().length < 2 ? 'اكتب اسم الفاتورة' : '';
  const amountError = !(value > 0) ? 'اكتب مبلغاً أكبر من صفر' : '';
  return (
    <form className={x.stack} noValidate onSubmit={(e) => {e.preventDefault(); setTried(true); if (!nameError && !amountError && env) onSave({ name: name.trim(), amount: round(value), day: Number(day), env }); }}>
      <label className={x.field}>
        <span>اسم الفاتورة</span>
        <input className={x.input} value={name} maxLength={30} onChange={(e) => setName(e.target.value)} />
        {tried && nameError && <em className={x.error}>{nameError}</em>}
      </label>
      <label className={x.field}>
        <span>المبلغ الشهري</span>
        <input className={x.input} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        {tried && amountError && <em className={x.error}>{amountError}</em>}
      </label>
      <div className={x.two}>
        <label className={x.field}>
          <span>يوم الاستحقاق</span>
          <select className={x.input} value={day} onChange={(e) => setDay(e.target.value)}>
            {Array.from({ length: 28 }, (_, i) => (
              <option key={i} value={i + 1}>{i + 1}</option>
            ))}
          </select>
        </label>
        <label className={x.field}>
          <span>تخصم من</span>
          <select className={x.input} value={env} onChange={(e) => setEnv(e.target.value)}>
            {envelopes.map((o) => (
              <option key={o.id} value={o.id}>{o.name}</option>
            ))}
          </select>
        </label>
      </div>
      {tried && !env && <p className={x.error}>أضف ظرفاً أولاً.</p>}
      <button className={x.primary}>{initial ? 'احفظ' : 'أضف الفاتورة'}</button>
      {onDelete && <button type="button" className={x.danger} onClick={onDelete}>احذف الفاتورة</button>}
    </form>
  );
}

function TxForm({ tx, envelopes, onSave, onDelete }: { tx: Tx; envelopes: Envelope[]; onSave: (t: Tx) => void; onDelete: () => void }) {
  const [amount, setAmount] = useState(String(tx.amount));
  const [env, setEnv] = useState(tx.env);
  const [note, setNote] = useState(tx.note);
  const [date, setDate] = useState(tx.date);
  const [tried, setTried] = useState(false);
  const value = Number(amount);
  const amountError = !(value > 0 && value <= 999999) ? 'اكتب مبلغاً أكبر من صفر' : '';
  const dateError = !date || date > todayIso() ? 'اختر تاريخاً لا يتجاوز اليوم' : '';
  return (
    <form className={x.stack} noValidate onSubmit={(e) => {e.preventDefault(); setTried(true); if (!amountError && !dateError) onSave({ ...tx, amount: round(value), env, note: note.trim(), date }); }}>
      <label className={x.field}>
        <span>المبلغ</span>
        <input className={x.input} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} aria-invalid={tried && !!amountError} />
        {tried && amountError && <em className={x.error}>{amountError}</em>}
      </label>
      <label className={x.field}>
        <span>الظرف</span>
        <select className={x.input} value={env} onChange={(e) => setEnv(e.target.value)}>
          {envelopes.map((o) => (
            <option key={o.id} value={o.id}>{o.name}</option>
          ))}
        </select>
      </label>
      <label className={x.field}>
        <span>ملاحظة</span>
        <input className={x.input} value={note} maxLength={40} onChange={(e) => setNote(e.target.value)} />
      </label>
      <label className={x.field}>
        <span>التاريخ</span>
        <input type="date" className={x.input} value={date} max={todayIso()} onChange={(e) => setDate(e.target.value)} aria-invalid={tried && !!dateError} />
        {tried && dateError && <em className={x.error}>{dateError}</em>}
      </label>
      <button className={x.primary}>احفظ</button>
      <button type="button" className={x.danger} onClick={onDelete}>احذف المصروف</button>
    </form>
  );
}

/* ───────── home ───────── */
function Home({ view, href, go, rollPending, onNew }: { view: View; href: Href; go: Go; rollPending: boolean; onNew: () => void }) {
  const today = todayIso();
  const budget = round(view.envelopes.reduce((a, e) => a + view.budgetOf(e), 0));
  const spent = total(view.month);
  // the balance covers budgeted envelopes only, so it matches the column above it
  const left = round(view.envelopes.reduce((a, e) => a + statusOf(view.budgetOf(e), view.spentOf(e.id), e.budget).left, 0));
  const daysLeft = daysIn(monthOf(today)) - Number(today.slice(8, 10)) + 1;
  return (
    <>
      {rollPending && (
        <p className={x.notice}>
          باقي {gDate(prevMonthEnd(today), { month: 'long' })} ما ترحّل.{' '}
          <Link to={href('reports', 'rollover')} go={() => go('reports', 'rollover')}>رحّله الآن</Link>
        </p>
      )}
      <section className={x.panel}>
        <header className={x.panelHead}>
          <h1>أظرف {gDate(today, { month: 'long' })}</h1>
          <button type="button" className={x.btn} onClick={onNew}><Icon name="plus" size={16} />ظرف جديد</button>
        </header>
        {view.envelopes.length === 0 ? (
          <Blank title="لا توجد أظرف" />
        ) : (
          <div className={x.wrap}>
            <table className={x.table}>
              <thead>
                <tr><th scope="col">الظرف</th><th scope="col" className={`${x.num} ${x.wideOnly}`}>الميزانية</th><th scope="col" className={x.num}>المصروف</th><th scope="col" className={x.num}>المتبقي</th></tr>
              </thead>
              <tbody>
                {view.envelopes.map((e) => {
                  const st = statusOf(view.budgetOf(e), view.spentOf(e.id), e.budget);
                  return (
                    <tr key={e.id}>
                      <th scope="row">
                        <Link to={href('envelopes', e.id)} go={() => go('envelopes', e.id)} className={x.envLink}>
                          <Gauge ratio={st.ratio} over={st.over} />
                          <span>
                            <span><Icon name={e.icon} size={14} /> {e.name}</span>
                            <small className={x.narrowOnly}>{st.unset ? 'بلا ميزانية' : <>من {money(view.budgetOf(e))}</>}</small>
                          </span>
                        </Link>
                      </th>
                      <td className={`${x.num} ${x.wideOnly}`}>{st.unset ? <span className={x.muted}>بلا ميزانية</span> : <bdi>{money(view.budgetOf(e))}</bdi>}</td>
                      <td className={x.num}><bdi>{money(view.spentOf(e.id))}</bdi></td>
                      <td className={`${x.num} ${st.over ? x.overText : ''}`}>
                        {st.unset ? <span className={x.muted}>غير محدد</span> : <><bdi>{money(Math.abs(st.left))}</bdi>{st.over && <small>تجاوز</small>}</>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row">المجموع</th>
                  <td className={`${x.num} ${x.wideOnly}`}><bdi>{money(budget)}</bdi></td>
                  <td className={x.num}><bdi>{money(spent)}</bdi></td>
                  <td className={`${x.num} ${budget && left < 0 ? x.overText : ''}`}>{budget ? <><bdi>{money(Math.abs(left))}</bdi>{left < 0 && <small>تجاوز</small>}</> : null}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
        <p className={x.foot}>
          {budget
            ? <>المتاح لليوم {money(Math.max(0, Math.floor(left / daysLeft)))}، والمدة المتبقية {arCount(daysLeft, 'يوم واحد', 'يومان', 'أيام', 'يوماً')}.</>
            : 'حدد ميزانية كل ظرف ليظهر المتبقي.'}
        </p>
      </section>
    </>
  );
}

/* ───────── envelope detail ───────── */
function Detail({ envelope, view, href, go, onEdit, onTransfer, onOpenTx }: {
  envelope: Envelope; view: View; href: Href; go: Go; onEdit: () => void; onTransfer: () => void; onOpenTx: (t: Tx) => void;
}) {
  const budget = view.budgetOf(envelope);
  const st = statusOf(budget, view.spentOf(envelope.id), envelope.budget);
  const list = view.month.filter((t) => t.env === envelope.id).sort((a, b) => a.date.localeCompare(b.date));
  // running balance from the budget in date order, shown newest first
  const rows = list.reduce<{ t: Tx; balance: number }[]>((acc, t) => [...acc, { t, balance: round((acc[acc.length - 1]?.balance ?? budget) - t.amount) }], []).reverse();
  return (
    <>
      <nav className={x.crumbs} aria-label="مسار الصفحة">
        <Link to={href('envelopes')} go={() => go('envelopes')}>الأظرف</Link>
        <span aria-hidden="true">/</span>
        <span>{envelope.name}</span>
      </nav>
      <section className={x.panel}>
        <header className={x.panelHead}>
          <h1>{envelope.name}</h1>
        </header>
        <div className={x.balance}>
          <Gauge ratio={st.ratio} over={st.over} />
          <p>
            {st.unset ? 'مصروف هذا الشهر، بلا ميزانية' : st.over ? 'فوق ميزانية الظرف' : `${st.word} من ${money(budget)}`}
            {' '}<b className={st.over ? x.overText : undefined}><bdi>{money(st.unset ? view.spentOf(envelope.id) : Math.abs(st.left))}</bdi></b>
          </p>
        </div>
        <div className={x.toolbar}>
          {st.unset && <button type="button" className={x.primary} onClick={onEdit}>حدد الميزانية</button>}
          <button type="button" className={st.unset ? x.btn : x.primary} onClick={() => go('add', envelope.id)}><Icon name="plus" size={16} />مصروف</button>
          <button type="button" className={x.btn} onClick={onTransfer}><Icon name="swap" size={16} />نقل</button>
          <button type="button" className={x.btn} onClick={onEdit}><Icon name="edit" size={16} />تعديل</button>
        </div>
        {rows.length === 0 ? (
          <Blank title="لا مصاريف من هذا الظرف هذا الشهر" />
        ) : (
          <div className={x.wrap}>
            <table className={x.table}>
              <thead>
                <tr><th scope="col">التاريخ</th><th scope="col">البيان</th><th scope="col" className={x.num}>المبلغ</th>{!st.unset && <th scope="col" className={x.num}>الرصيد</th>}</tr>
              </thead>
              <tbody>
                {rows.map(({ t, balance }) => (
                  <tr key={t.id}>
                    <td className={x.nowrap}>{gDate(t.date, { day: 'numeric', month: 'short' })}</td>
                    <td><button type="button" className={x.rowBtn} onClick={() => onOpenTx(t)}>{t.note || envelope.name}</button></td>
                    <td className={x.num}><bdi>{money(t.amount)}</bdi></td>
                    {!st.unset && <td className={`${x.num} ${balance < 0 ? x.overText : ''}`}><bdi>{signed(balance)}</bdi></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

/* ───────── add ───────── */
const AMOUNT = /^\d{0,6}(\.\d{0,2})?$/;

function Add({ view, preset, onSave }: { view: View; preset: string; onSave: (t: Omit<Tx, 'id'>) => void }) {
  const [amount, setAmount] = useState('');
  const [env, setEnv] = useState(view.envelopes.some((e) => e.id === preset) ? preset : '');
  const [date, setDate] = useState(todayIso);
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const value = Number(amount) || 0;
  const chosen = view.envelopes.find((e) => e.id === env);
  const after = chosen ? statusOf(view.budgetOf(chosen), view.spentOf(chosen.id) + value, chosen.budget) : null;
  const error = value <= 0 ? 'أدخل مبلغاً أكبر من صفر.' : !chosen ? 'اختر الظرف الذي ستخصم منه.' : !date || date > todayIso() ? 'اختر تاريخاً لا يتجاوز اليوم.' : '';

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!chosen || error) return;
    run(() => onSave({ env: chosen.id, amount: round(value), note: note.trim(), date }), 550);
  };

  return (
    <section className={`${x.panel} ${x.narrowPanel}`}>
      <header className={x.panelHead}><h1>مصروف جديد</h1></header>
      <form className={`${x.stack} ${x.body}`} onSubmit={submit} noValidate>
        <label className={x.field}>
          <span>المبلغ بالريال</span>
          <input className={`${x.input} ${x.amount}`} inputMode="decimal" dir="ltr" value={amount} onChange={(e) => AMOUNT.test(e.target.value) && setAmount(e.target.value)} aria-invalid={tried && value <= 0} />
        </label>
        <label className={x.field}>
          <span>الظرف</span>
          <select className={x.input} value={env} onChange={(e) => setEnv(e.target.value)} aria-invalid={tried && !chosen}>
            <option value="">اختر الظرف</option>
            {view.envelopes.map((o) => {
              const st = statusOf(view.budgetOf(o), view.spentOf(o.id), o.budget);
              return <option key={o.id} value={o.id}>{o.name} ({st.unset ? 'بلا ميزانية' : signed(st.left)})</option>;
            })}
          </select>
        </label>
        <label className={x.field}>
          <span>التاريخ</span>
          <input type="date" className={x.input} value={date} max={todayIso()} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label className={x.field}>
          <span>ملاحظة (اختياري)</span>
          <input className={x.input} maxLength={40} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <div className={x.preview} aria-live="polite">
          {chosen && after && !after.unset ? (
            <>
              <Gauge ratio={after.ratio} over={after.over} />
              <p>{after.over ? 'سيتجاوز الظرف بمقدار ' : 'سيبقى '}<b className={after.over ? x.overText : undefined}><bdi>{money(Math.abs(after.left))}</bdi></b></p>
            </>
          ) : (
            <p>{chosen ? 'الظرف بلا ميزانية' : 'اختر ظرفاً لترى المتبقي فيه'}</p>
          )}
        </div>
        {tried && error && <p className={x.error} role="alert">{error}</p>}
        <button className={x.primary} disabled={pending}>{pending ? 'جار التسجيل' : 'سجّل المصروف'}</button>
      </form>
    </section>
  );
}

/* ───────── reports ───────── */
function Daily({ view }: { view: View }) {
  const days = [...new Set(view.month.map((t) => t.date))].sort((a, b) => b.localeCompare(a));
  return (
    <section className={x.panel}>
      <header className={x.panelHead}><h2>يوماً بيوم</h2></header>
      <div className={x.wrap}>
        <table className={x.table}>
          <thead><tr><th scope="col">اليوم</th><th scope="col">الحركات</th><th scope="col" className={x.num}>المبلغ</th></tr></thead>
          <tbody>
            {days.map((d) => {
              const items = view.month.filter((t) => t.date === d);
              return (
                <tr key={d}>
                  <th scope="row">{gDate(d, { weekday: 'short', day: 'numeric' })}</th>
                  <td>{items.map((t) => t.note || view.envelopes.find((e) => e.id === t.env)?.name || 'مصروف').join('، ')}</td>
                  <td className={x.num}><bdi>{money(total(items))}</bdi></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Spending({ view, href, go }: { view: View; href: Href; go: Go }) {
  const sum = total(view.month);
  const parts = view.envelopes
    .map((e) => ({ id: e.id, name: e.name, value: view.spentOf(e.id) }))
    .filter((p) => p.value > 0)
    .sort((a, b) => b.value - a.value);
  if (!parts.length) return <Blank title="لا مصاريف هذا الشهر" action={<button type="button" className={x.primary} onClick={() => go('add')}>سجّل مصروف</button>} />;
  return (
    <>
      <section className={x.panel}>
        <header className={x.panelHead}><h2>أين ذهب المصروف</h2></header>
        <div className={x.wrap}>
          <table className={x.table}>
            <thead><tr><th scope="col">الظرف</th><th scope="col">الحصة</th><th scope="col" className={x.num}>المبلغ</th></tr></thead>
            <tbody>
              {parts.map((p) => (
                <tr key={p.id}>
                  <th scope="row"><Link to={href('envelopes', p.id)} go={() => go('envelopes', p.id)} className={x.textLink}>{p.name}</Link></th>
                  <td className={x.share}>
                    <span className={x.bar} aria-hidden="true"><i style={{ inlineSize: `${(p.value / sum) * 100}%` }} /></span>
                    <bdi>{Math.round((p.value / sum) * 100)}%</bdi>
                  </td>
                  <td className={x.num}><bdi>{money(p.value)}</bdi></td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr><th scope="row">مجموع الشهر</th><td /><td className={x.num}><bdi>{money(sum)}</bdi></td></tr></tfoot>
          </table>
        </div>
      </section>
      <Daily view={view} />
    </>
  );
}

/** last month's balance per envelope, including envelopes that were not touched */
function lastMonthRows(envelopes: Envelope[], lastTx: Tx[], extraOf: (id: string) => number) {
  if (!lastTx.length) return [];
  const cur = monthOf(todayIso());
  return envelopes
    .filter((e) => e.budget > 0 && e.since !== cur)
    .map((e) => {
      const budget = round(e.budget + extraOf(e.id));
      const spent = total(lastTx.filter((t) => t.env === e.id));
      return { e, budget, spent, left: round(budget - spent) };
    });
}

function Rollover({ rows, goals, rolled, onApply, onUndo }: {
  rows: ReturnType<typeof lastMonthRows>; goals: Goal[]; rolled: Rolled | null; onApply: (r: Omit<Rolled, 'month'>, text: string) => void; onUndo: () => void;
}) {
  const [dest, setDest] = useState<Record<string, string>>({});
  const last = monthOf(prevMonthEnd(todayIso()));
  const carry: Record<string, number> = {};
  const toGoals: Record<string, number> = {};
  rows.forEach(({ e, left }) => {
    if (!left) return;
    const goal = left > 0 ? goals.find((g) => g.id === dest[e.id]) : undefined;
    // a goal only takes what it still needs; the rest stays in the envelope
    const moved = goal ? Math.max(0, Math.min(left, round(goal.target - goal.saved - (toGoals[goal.id] ?? 0)))) : 0;
    if (goal && moved) toGoals[goal.id] = round((toGoals[goal.id] ?? 0) + moved);
    if (round(left - moved)) carry[e.id] = round(left - moved);
  });
  const carried = round(Object.values(carry).reduce((a, n) => a + n, 0));
  const saved = round(Object.values(toGoals).reduce((a, n) => a + n, 0));

  if (rolled) {
    const c = round(Object.values(rolled.carry).reduce((a, n) => a + n, 0));
    const g = round(Object.values(rolled.toGoals).reduce((a, n) => a + n, 0));
    return (
      <section className={x.panel}>
        <header className={x.panelHead}><h2>رُحّل {monthLabel(last)}</h2></header>
        <div className={`${x.stack} ${x.body}`}>
          <p>صافي ما دخل أظرف هذا الشهر: {signed(c)}</p>
          <p>ما أضيف إلى أهداف الادخار: {money(g)}</p>
          <button type="button" className={x.btn} onClick={onUndo}><Icon name="refresh" size={16} />تراجع عن الترحيل</button>
        </div>
      </section>
    );
  }
  if (!rows.length) return <Blank title="لا يوجد ما يرحّل" hint="لا مصاريف في الشهر الماضي." />;
  return (
    <section className={x.panel}>
      <header className={x.panelHead}><h2>ملخص {monthLabel(last)}</h2></header>
      <p className={x.note}>ما بقي يعود إلى ظرفه أو ينتقل إلى هدف، وما تجاوز يُخصم من ظرف هذا الشهر.</p>
      <div className={x.wrap}>
        <table className={x.table}>
          <thead>
            <tr><th scope="col">الظرف</th><th scope="col" className={`${x.num} ${x.wideOnly}`}>المصروف</th><th scope="col" className={x.num}>الفرق</th><th scope="col">الوجهة</th></tr>
          </thead>
          <tbody>
            {rows.map(({ e, budget, spent, left }) => (
              <tr key={e.id}>
                <th scope="row">{e.name}<small className={x.narrowOnly}>صرف {money(spent)} من {money(budget)}</small></th>
                <td className={`${x.num} ${x.wideOnly}`}><bdi>{money(spent)}</bdi><small>من {money(budget)}</small></td>
                <td className={`${x.num} ${left < 0 ? x.overText : ''}`}><bdi>{money(Math.abs(left))}</bdi><small>{left < 0 ? 'تجاوز' : 'بقي'}</small></td>
                <td>
                  {left > 0 ? (
                    <select className={`${x.input} ${x.dest}`} aria-label={`وجهة المتبقي من ${e.name}`} value={dest[e.id] ?? ''} onChange={(ev) => setDest((d) => ({ ...d, [e.id]: ev.target.value }))}>
                      <option value="">يبقى في الظرف</option>
                      {goals.map((g) => (
                        <option key={g.id} value={g.id}>إلى هدف: {g.name}</option>
                      ))}
                    </select>
                  ) : (
                    <span className={x.muted}>{left < 0 ? 'يُخصم من الظرف' : 'لا شيء'}</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">المجموع</th>
              <td className={x.wideOnly} />
              <td colSpan={2}>إلى الأظرف {signed(carried)}، إلى الأهداف {money(saved)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <div className={x.toolbar}>
        <button type="button" className={x.primary} onClick={() => onApply({ carry, toGoals }, `يدخل ${signed(carried)} في أظرف هذا الشهر و${money(saved)} في أهداف الادخار.`)}>رحّل إلى هذا الشهر</button>
      </div>
    </section>
  );
}

/* ───────── export ───────── */
function csvCell(v: string) {
  // keep spreadsheet apps from reading a note as a formula
  const safe = /^[=+\-@]/.test(v) ? `'${v}` : v;
  return `"${safe.replace(/"/g, '""')}"`;
}

function Export({ txs, view, bills, notify }: { txs: Tx[]; view: View; bills: Bill[]; notify: Notify }) {
  const nameOf = (id: string) => view.envelopes.find((e) => e.id === id)?.name ?? '';
  const download = () => {
    const rows = [...txs].sort((a, b) => a.date.localeCompare(b.date)).map((t) => [t.date, csvCell(nameOf(t.env)), csvCell(t.note), t.amount.toFixed(2)].join(','));
    const url = URL.createObjectURL(new Blob(['\uFEFF' + ['التاريخ,الظرف,الملاحظة,المبلغ', ...rows].join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `masroof-${todayIso()}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const copy = () => {
    const lines = view.envelopes.map((e) => {
      const budget = view.budgetOf(e);
      const spent = view.spentOf(e.id);
      return budget ? `${e.name}: صرف ${money(spent)} من ${money(budget)}، باقي ${signed(round(budget - spent))}` : `${e.name}: صرف ${money(spent)}`;
    });
    const unpaid = bills.filter((b) => !view.month.some((t) => t.bill === b.id)).map((b) => `${b.name} ${money(b.amount)} (يوم ${b.day})`);
    const text = [`مصروف ${monthLabel(monthOf(todayIso()))}`, ...lines, `المجموع: ${money(total(view.month))}`, unpaid.length ? `فواتير غير مسددة: ${unpaid.join('، ')}` : 'كل الفواتير مسددة'].join('\n');
    Promise.resolve()
      .then(() => navigator.clipboard.writeText(text))
      .then(() => notify('نُسخ الملخص'), () => notify('تعذر النسخ من هذا المتصفح', 'err'));
  };
  return (
    <div className={x.exportRow}>
      <button type="button" className={x.btn} onClick={download} disabled={!txs.length}>تنزيل CSV</button>
      <button type="button" className={x.btn} onClick={copy}>نسخ ملخص الشهر</button>
    </div>
  );
}

/* ───────── bills ───────── */
const WEEK = ['أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];

function Bills({ bills, view, onPay, onUnpay, onNew, onEdit }: { bills: Bill[]; view: View; onPay: (b: Bill) => void; onUnpay: (b: Bill) => void; onNew: () => void; onEdit: (b: Bill) => void }) {
  const today = todayIso();
  const ym = monthOf(today);
  const [day, setDay] = useState<number | null>(null);
  const lead = new Date(`${ym}-01T00:00:00`).getDay();
  const paid = (b: Bill) => view.month.some((t) => t.bill === b.id);
  const shown = bills.filter((b) => day === null || b.day === day).sort((a, b) => a.day - b.day);
  const tail = (7 - ((lead + daysIn(ym)) % 7)) % 7;
  const due = round(bills.filter((b) => !paid(b)).reduce((a, b) => a + b.amount, 0));
  return (
    <>
      <header className={x.title}><h1>الفواتير المتكررة</h1><p>{due ? `باقي عليك هذا الشهر ${money(due)}` : bills.length ? 'كل فواتير هذا الشهر مسددة' : 'لا فواتير مسجلة'}</p></header>
      <div className={x.calendar}>
        {WEEK.map((w) => (
          <span key={w} className={x.weekday}>{w}</span>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <span key={`e${i}`} />
        ))}
        {Array.from({ length: daysIn(ym) }, (_, i) => {
          const d = i + 1;
          const here = bills.filter((b) => b.day === d);
          const allPaid = here.length > 0 && here.every(paid);
          return (
            <button
              type="button"
              key={d}
              className={`${x.day} ${dayIso(ym, d) === today ? x.today : ''}`}
              aria-pressed={day === d}
              aria-label={`${gDate(dayIso(ym, d))}${here.length ? `، ${here.map((b) => b.name).join(' و')}${allPaid ? '، مسددة' : '، غير مسددة'}` : '، بلا فواتير'}`}
              onClick={() => setDay(day === d ? null : d)}
            >
              <span>{d}</span>
              {here.length > 0 && <i className={allPaid ? x.markPaid : x.markDue}>{allPaid ? <Icon name="check" size={10} /> : here.length}</i>}
            </button>
          );
        })}
        {Array.from({ length: tail }, (_, i) => (
          <span key={`t${i}`} />
        ))}
      </div>
      <section className={x.panel}>
        <header className={x.panelHead}>
          <h2>{day === null ? 'فواتير الشهر' : `فواتير ${gDate(dayIso(ym, day))}`}</h2>
          <span className={x.row}>
            {day !== null && <button type="button" className={x.btn} onClick={() => setDay(null)}>عرض الكل</button>}
            <button type="button" className={x.btn} onClick={onNew}><Icon name="plus" size={16} />فاتورة جديدة</button>
          </span>
        </header>
        {shown.length === 0 ? (
          <Blank title={day === null ? 'لا توجد فواتير' : 'لا فواتير في هذا اليوم'} />
        ) : (
          <div className={x.wrap}>
            <table className={x.table}>
              <thead><tr><th scope="col">الفاتورة</th><th scope="col" className={x.num}>المبلغ</th><th scope="col"><span className={x.srOnly}>السداد</span></th></tr></thead>
              <tbody>
                {shown.map((b) => {
                  const done = paid(b);
                  const gap = daysBetween(today, dayIso(ym, b.day));
                  const state = done ? 'مسددة' : gap < 0 ? `متأخرة ${arCount(-gap, 'يوم واحد', 'يومين', 'أيام', 'يوماً')}` : gap === 0 ? 'تستحق اليوم' : `بعد ${arCount(gap, 'يوم واحد', 'يومين', 'أيام', 'يوماً')}`;
                  return (
                    <tr key={b.id}>
                      <td>
                        <button type="button" className={x.rowBtn} aria-label={`تعديل فاتورة ${b.name}، يوم ${b.day}، ${state}`} onClick={() => onEdit(b)}>{b.name}</button>
                        <small className={done ? x.okText : gap < 0 ? x.overText : undefined}>يوم {b.day}، {state}</small>
                      </td>
                      <td className={x.num}><bdi>{money(b.amount)}</bdi></td>
                      <td className={x.end}><button type="button" className={done ? x.btn : x.primary} onClick={() => (done ? onUnpay(b) : onPay(b))}>{done ? 'تراجع' : 'سدّد'}</button></td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot><tr><th scope="row">المجموع</th><td className={x.num}><bdi>{money(round(shown.reduce((a, b) => a + b.amount, 0)))}</bdi></td><td /></tr></tfoot>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

/* ───────── goals ───────── */
function GoalForm({ mode, goal, onSave }: { mode: 'new' | 'deposit' | 'edit'; goal?: Goal; onSave: (name: string, amount: number, months: number) => void }) {
  const deposit = mode === 'deposit';
  const [name, setName] = useState(goal?.name ?? '');
  const [amount, setAmount] = useState(mode === 'edit' && goal ? String(goal.target) : '');
  const [months, setMonths] = useState(String(mode === 'edit' && goal ? Math.max(1, monthsLeft(goal.due)) : 6));
  const [tried, setTried] = useState(false);
  const value = Number(amount);
  const room = deposit && goal ? round(goal.target - goal.saved) : 1_000_000;
  const least = mode === 'edit' && goal ? goal.saved : 0;
  const nameError = !deposit && name.trim().length < 2 ? 'اكتب اسم الهدف' : '';
  const amountError = !(value > 0) ? 'اكتب مبلغاً أكبر من صفر' : value > room ? `أقصى مبلغ ${money(room)}` : value < least ? `المبلغ لا يقل عن المجموع ${money(least)}` : '';
  const options = [...new Set([1, 2, 3, 4, 6, 9, 12, 18, 24, Number(months)])].sort((a, b) => a - b);
  return (
    <form className={x.stack} noValidate onSubmit={(e) => {e.preventDefault(); setTried(true); if (!nameError && !amountError) onSave(name.trim(), round(value), Number(months)); }}>
      {!deposit && (
        <label className={x.field}>
          <span>اسم الهدف</span>
          <input className={x.input} value={name} maxLength={32} onChange={(e) => setName(e.target.value)} />
          {tried && nameError && <em className={x.error}>{nameError}</em>}
        </label>
      )}
      <label className={x.field}>
        <span>{deposit ? 'المبلغ المضاف' : 'المبلغ المطلوب'}</span>
        <input className={x.input} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        {tried && amountError && <em className={x.error}>{amountError}</em>}
      </label>
      {!deposit && (
        <label className={x.field}>
          <span>خلال كم شهر</span>
          <select className={x.input} value={months} onChange={(e) => setMonths(e.target.value)}>
            {options.map((m) => (
              <option key={m} value={m}>{arCount(m, 'شهر', 'شهران', 'أشهر', 'شهراً')}</option>
            ))}
          </select>
        </label>
      )}
      <button className={x.primary}>{deposit ? 'أضف' : mode === 'edit' ? 'احفظ' : 'أضف الهدف'}</button>
    </form>
  );
}

function Goals({ goals, onNew, onDeposit, onEdit, onRemove }: { goals: Goal[]; onNew: () => void; onDeposit: (g: Goal) => void; onEdit: (g: Goal) => void; onRemove: (g: Goal) => void }) {
  const saved = round(goals.reduce((a, g) => a + g.saved, 0));
  const remaining = round(goals.reduce((a, g) => a + Math.max(0, g.target - g.saved), 0));
  return (
    <section className={x.panel}>
      <header className={x.panelHead}>
        <h1>أهداف الادخار</h1>
        <button type="button" className={x.btn} onClick={onNew}><Icon name="plus" size={16} />هدف جديد</button>
      </header>
      {goals.length === 0 ? (
        <Blank title="لا توجد أهداف" hint="اكتب المبلغ وعدد الأشهر" />
      ) : (
        <div className={x.wrap}>
          <table className={`${x.table} ${x.goalTable}`}>
            <thead>
              <tr><th scope="col">الهدف</th><th scope="col" className={x.num}>المجموع</th><th scope="col" className={x.num}>الباقي</th><th scope="col" className={x.num}>القسط</th><th scope="col"><span className={x.srOnly}>إجراءات</span></th></tr>
            </thead>
            <tbody>
              {goals.map((g) => {
                const rest = Math.max(0, round(g.target - g.saved));
                const months = monthsLeft(g.due);
                return (
                  <tr key={g.id}>
                    <th scope="row">{g.name}<small>{!rest ? 'اكتمل الهدف' : months > 0 ? `حتى ${monthLabel(g.due)}، باقي ${monthsText(months)}` : `حان الموعد ${monthLabel(g.due)}`}</small></th>
                    <td className={x.num} data-label="المجموع"><bdi>{money(g.saved)}</bdi><small>من {money(g.target)}</small></td>
                    <td className={x.num} data-label="الباقي"><bdi>{money(rest)}</bdi></td>
                    <td className={x.num} data-label="القسط">{rest && months > 0 ? <bdi>{money(Math.ceil(rest / months))}</bdi> : <span className={x.muted}>لا قسط</span>}</td>
                    <td className={x.goalActions}>
                      <span className={x.row}>
                        <button type="button" className={x.btn} disabled={!rest} onClick={() => onDeposit(g)}>أضف مبلغاً</button>
                        <button type="button" className={x.iconBtn} aria-label={`تعديل هدف ${g.name}`} onClick={() => onEdit(g)}><Icon name="edit" size={18} /></button>
                        <button type="button" className={x.iconBtn} aria-label={`حذف هدف ${g.name}`} onClick={() => onRemove(g)}><Icon name="trash" size={18} /></button>
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr><th scope="row">المجموع</th><td className={x.num}><bdi>{money(saved)}</bdi></td><td className={x.num}><bdi>{money(remaining)}</bdi></td><td /><td /></tr>
            </tfoot>
          </table>
        </div>
      )}
    </section>
  );
}

/* ───────── app ───────── */
type Open = { kind: 'newEnv' } | { kind: 'editEnv'; id: string } | { kind: 'move'; id: string } | { kind: 'bill' } | { kind: 'editBill'; id: string } | { kind: 'goal' } | { kind: 'editGoal'; id: string } | { kind: 'deposit'; id: string } | { kind: 'tx'; id: string } | null;
interface Confirm { verb: string; text: string; run: () => void; }

export default function Masroof() {
  const { page, param, go, href } = useRoute<Page>('masroof', PAGES, 'envelopes');
  const [envelopes, setEnvelopes] = usePersisted('masroof:v2:envelopes', SEED_ENVELOPES);
  const [txs, setTxs] = usePersisted('masroof:v2:tx', seedTx);
  const [bills, setBills] = usePersisted('masroof:v2:bills', SEED_BILLS);
  const [goals, setGoals] = usePersisted('masroof:v2:goals', seedGoals);
  const [rolledStore, setRolled] = usePersisted<Rolled | null>('masroof:v2:rolled', null);
  const [moves, setMoves] = usePersisted<Moves>('masroof:v2:moves', {});
  const [removed, setRemoved] = useState<Tx | null>(null);
  useEffect(() => {
    if (!removed) return;
    const t = setTimeout(() => setRemoved(null), 5000);
    return () => clearTimeout(t);
  }, [removed]);
  const [open, setOpen] = useState<Open>(null);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [toast, notify]: readonly [ReturnType<typeof useToast>[0], Notify] = useToast();

  // seeded records have fixed ids; anything added here got a random one and stays
  useStartBlank(() => {
    const seeded = (id: string) => /^([tp]\d+|b-.+)$/.test(id);
    setTxs((list) => list.filter((t) => !seeded(t.id)));
    setBills((list) => list.filter((b) => !SEED_BILLS.some((s) => s.id === b.id)));
    setGoals((list) => list.filter((g) => !seedGoals().some((s) => s.id === g.id)));
    // budgets the visitor edited differ from the sample ones and are kept
    setEnvelopes((list) => list.map((e) => (SEED_ENVELOPES.some((s) => s.id === e.id && s.budget === e.budget) ? { ...e, budget: 0 } : e)));
    setRolled(null);
    setMoves({});
    setRemoved(null);
    setOpen(null);
    setConfirm(null);
  });

  const today = todayIso();
  const cur = monthOf(today);
  const rolled = rolledStore?.month === cur ? rolledStore : null;
  const month = txs.filter((t) => monthOf(t.date) === cur);
  const last = monthOf(prevMonthEnd(today));
  const lastTx = txs.filter((t) => monthOf(t.date) === last);
  const lastRows = lastMonthRows(envelopes, lastTx, (id) => (moves[last]?.[id] ?? 0) + (rolledStore?.month === last ? (rolledStore.carry[id] ?? 0) : 0));
  const view: View = {
    envelopes,
    month,
    budgetOf: (e) => round(e.budget + (rolled?.carry[e.id] ?? 0) + (moves[cur]?.[e.id] ?? 0)),
    spentOf: (id) => total(month.filter((t) => t.env === id)),
  };
  const detail = page === 'envelopes' && param ? envelopes.find((e) => e.id === param) : undefined;
  const titles: Record<Page, string> = { envelopes: detail?.name ?? 'الأظرف', add: 'مصروف جديد', reports: 'التقارير', bills: 'الفواتير', goals: 'الادخار' };
  useTitle(`${titles[page]} | مصروف`);

  const close = () => setOpen(null);
  const target = open && 'id' in open ? envelopes.find((e) => e.id === open.id) : undefined;
  const goalTarget = open?.kind === 'deposit' || open?.kind === 'editGoal' ? goals.find((g) => g.id === open.id) : undefined;
  const billTarget = open?.kind === 'editBill' ? bills.find((b) => b.id === open.id) : undefined;
  const txTarget = open?.kind === 'tx' ? txs.find((t) => t.id === open.id) : undefined;
  const removeTx = (tx: Tx) => {
    setTxs((list) => list.filter((t) => t.id !== tx.id));
    setRemoved(tx);
    close();
  };
  const restoreTx = () => {
    if (removed) setTxs((list) => [...list, removed]);
    setRemoved(null);
  };
  const removeEnvelope = (env: Envelope) => {
    if (bills.some((b) => b.env === env.id)) {
      close();
      return notify('انقل فواتير هذا الظرف أو احذفها أولاً', 'err');
    }
    const count = txs.filter((t) => t.env === env.id).length;
    close();
    setConfirm({
      verb: 'احذف',
      text: count ? `حذف ظرف ${env.name} ومعه ${arCount(count, 'مصروف واحد', 'مصروفان', 'مصاريف', 'مصروفاً')}.` : `حذف ظرف ${env.name}. لا مصاريف فيه.`,
      run: () => {
        setEnvelopes((list) => list.filter((e) => e.id !== env.id));
        setTxs((list) => list.filter((t) => t.env !== env.id));
        setRemoved(null);
        go('envelopes');
        notify('حُذف الظرف');
      },
    });
  };
  const addTx = (t: Omit<Tx, 'id'>) => {setTxs((list) => [...list, { ...t, id: uid() }]); notify(monthOf(t.date) === cur ? `سُجّل ${money(t.amount)}` : `سُجّل ${money(t.amount)} في ${monthLabel(monthOf(t.date))}`); go('envelopes', t.env); };
  const payBill = (b: Bill) => {
    if (!envelopes.some((e) => e.id === b.env)) return notify('ظرف هذه الفاتورة غير موجود', 'err');
    setTxs((list) => [...list, { id: uid(), env: b.env, amount: b.amount, note: b.name, date: today, bill: b.id }]);
    notify(`سُدّدت ${b.name} من الظرف`);
  };
  const unpayBill = (b: Bill) => {setTxs((list) => list.filter((t) => !(t.bill === b.id && monthOf(t.date) === cur))); notify(`رجع مبلغ ${b.name} إلى الظرف`); };
  const applyRoll = (r: Omit<Rolled, 'month'>) => {
    setRolled({ ...r, month: cur });
    setGoals((list) => list.map((g) => ({ ...g, saved: round(g.saved + (r.toGoals[g.id] ?? 0)) })));
    notify('رُحّل الشهر');
  };
  const undoRoll = () => {if (!rolled) return; setGoals((list) => list.map((g) => ({ ...g, saved: Math.max(0, round(g.saved - (rolled.toGoals[g.id] ?? 0))) }))); setRolled(null); notify('أُلغي الترحيل'); };

  let screen;
  if (page === 'envelopes' && param) {
    screen = detail ? (
      <Detail
        envelope={detail}
        view={view}
        href={href}
        go={go}
        onEdit={() => setOpen({ kind: 'editEnv', id: detail.id })}
        onTransfer={() => setOpen({ kind: 'move', id: detail.id })}
        onOpenTx={(t) => setOpen({ kind: 'tx', id: t.id })}
      />
    ) : (
      <>
        <h1 className={x.srOnly}>ظرف غير موجود</h1>
        <Blank title="هذا الظرف غير موجود" action={<button type="button" className={x.primary} onClick={() => go('envelopes')}>العودة إلى الأظرف</button>} />
      </>
    );
  } else if (page === 'add') {
    screen = <Add key={param} view={view} preset={param} onSave={addTx} />;
  } else if (page === 'reports' && param && param !== 'rollover') {
    screen = (
      <>
        <h1 className={x.srOnly}>تقرير غير موجود</h1>
        <Blank title="هذا التقرير غير موجود" action={<button type="button" className={x.primary} onClick={() => go('reports')}>العودة إلى التقارير</button>} />
      </>
    );
  } else if (page === 'reports') {
    const roll = param === 'rollover';
    screen = (
      <>
        <header className={x.title}>
          <h1>التقارير</h1>
          <div className={x.when}>
            <Link to={href('reports')} go={() => go('reports')} current={!roll}>هذا الشهر</Link>
            <Link to={href('reports', 'rollover')} go={() => go('reports', 'rollover')} current={roll}>ترحيل الشهر</Link>
          </div>
        </header>
        {roll ? (
          <Rollover rows={lastRows} goals={goals} rolled={rolled} onApply={(r, text) => setConfirm({ verb: 'رحّل', text, run: () => applyRoll(r) })} onUndo={() => setConfirm({ verb: 'تراجع', text: 'ترجع الأظرف والأهداف كما كانت قبل الترحيل.', run: undoRoll })} />
        ) : (
          <Spending view={view} href={href} go={go} />
        )}
        {!roll && <Export txs={txs} view={view} bills={bills} notify={notify} />}
      </>
    );
  } else if (page === 'bills') {
    screen = (
      <Bills
        bills={bills}
        view={view}
        onPay={payBill}
        onUnpay={unpayBill}
        onNew={() => setOpen({ kind: 'bill' })}
        onEdit={(b) => setOpen({ kind: 'editBill', id: b.id })}
      />
    );
  } else if (page === 'goals') {
    screen = (
      <Goals
        goals={goals}
        onNew={() => setOpen({ kind: 'goal' })}
        onDeposit={(g) => setOpen({ kind: 'deposit', id: g.id })}
        onEdit={(g) => setOpen({ kind: 'editGoal', id: g.id })}
        onRemove={(g) =>
          setConfirm({verb: 'احذف', text: `حذف هدف ${g.name} وما جُمع له وقدره ${money(g.saved)}.`, run: () => { setGoals((list) => list.filter((i) => i.id !== g.id)); notify('حُذف الهدف'); }, })
        }
      />
    );
  } else {
    screen = <Home view={view} href={href} go={go} rollPending={!rolled && lastRows.some((r) => r.left !== 0)} onNew={() => setOpen({ kind: 'newEnv' })} />;
  }

  const dueCount = bills.filter((b) => b.day <= Number(today.slice(8, 10)) && !month.some((t) => t.bill === b.id)).length;
  const sections: { id: Page; label: string }[] = [
    { id: 'envelopes', label: 'الأظرف' },
    { id: 'add', label: 'إضافة' },
    { id: 'reports', label: 'التقارير' },
    { id: 'bills', label: 'الفواتير' },
    { id: 'goals', label: 'الادخار' },
  ];

  return (
    <div className={x.theme}>
      <header className={x.masthead}>
        <div className={x.inner}>
          <span className={x.brand}>مصروف</span>
          <span>{monthLabel(cur)}</span>
        </div>
      </header>
      <nav className={x.nav} aria-label="أقسام التطبيق">
        <div className={x.inner}>
          {sections.map((n) => (
            <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={page === n.id}>
              {n.label}{n.id === 'bills' && dueCount > 0 ? ` (${dueCount})` : ''}
            </Link>
          ))}
        </div>
      </nav>
      <main key={`${page}/${param}`} className={x.scroll} data-demo-scroll>
        <div className={x.content}>{screen}</div>
      </main>
      {open?.kind === 'newEnv' && (
        <Sheet title="ظرف جديد" onClose={close}>
          <EnvelopeForm
            onSave={(name, budget, icon) => {
              setEnvelopes((list) => [...list, { id: uid(), name, budget, icon, since: cur }]);
              close();
              notify('أضيف الظرف');
            }}
          />
        </Sheet>
      )}
      {open?.kind === 'editEnv' && target && (
        <Sheet title="تعديل الظرف" onClose={close}>
          <EnvelopeForm
            initial={target}
            onDelete={() => removeEnvelope(target)}
            onSave={(name, budget, icon) => {
              setEnvelopes((list) => list.map((e) => (e.id === target.id ? { ...e, name, budget, icon } : e)));
              close();
              notify('حُفظ التعديل');
            }}
          />
        </Sheet>
      )}
      {open?.kind === 'move' && target && (
        <Sheet title={`نقل من ${target.name}`} onClose={close}>
          <TransferForm
            from={target}
            view={view}
            onSave={(to, amount) => {
              setMoves((all) => {
                const m = all[cur] ?? {};
                return { ...all, [cur]: { ...m, [target.id]: round((m[target.id] ?? 0) - amount), [to]: round((m[to] ?? 0) + amount) } };
              });
              close();
              notify(`نُقل ${money(amount)}`);
            }}
          />
        </Sheet>
      )}
      {(open?.kind === 'bill' || billTarget) && (
        <Sheet title={billTarget ? 'تعديل الفاتورة' : 'فاتورة متكررة'} onClose={close}>
          <BillForm
            envelopes={envelopes}
            initial={billTarget}
            onSave={(b) => {
              setBills((list) => (billTarget ? list.map((i) => (i.id === billTarget.id ? { ...b, id: i.id } : i)) : [...list, { ...b, id: uid() }]));
              close();
              notify(billTarget ? 'حُفظ التعديل' : 'أضيفت الفاتورة');
            }}
            onDelete={billTarget && (() => {
              close();
              setConfirm({ verb: 'احذف', text: `حذف فاتورة ${billTarget.name} المتكررة. تبقى المبالغ المسددة في سجل الظرف.`, run: () => { setBills((list) => list.filter((i) => i.id !== billTarget.id)); notify('حُذفت الفاتورة'); } });
            })}
          />
        </Sheet>
      )}
      {(open?.kind === 'goal' || goalTarget) && (
        <Sheet title={open?.kind === 'goal' ? 'هدف جديد' : (goalTarget?.name ?? '')} onClose={close}>
          <GoalForm
            mode={open?.kind === 'deposit' ? 'deposit' : open?.kind === 'editGoal' ? 'edit' : 'new'}
            goal={goalTarget}
            onSave={(name, amount, months) => {
              const due = addMonths(cur, months);
              if (open?.kind === 'deposit') setGoals((list) => list.map((g) => (g.id === goalTarget?.id ? { ...g, saved: round(g.saved + amount) } : g)));
              else if (goalTarget) setGoals((list) => list.map((g) => (g.id === goalTarget.id ? { ...g, name, target: amount, due } : g)));
              else setGoals((list) => [...list, { id: uid(), name, target: amount, saved: 0, due }]);
              close();
              notify(open?.kind === 'deposit' ? `أضيف ${money(amount)}` : goalTarget ? 'حُفظ التعديل' : 'أضيف الهدف');
            }}
          />
        </Sheet>
      )}
      {txTarget && (
        <Sheet title="تعديل المصروف" onClose={close}>
          <TxForm
            tx={txTarget}
            envelopes={envelopes}
            onSave={(tx) => {
              setTxs((list) => list.map((t) => (t.id === tx.id ? tx : t)));
              close();
              notify('حُفظ التعديل');
            }}
            onDelete={() => removeTx(txTarget)}
          />
        </Sheet>
      )}
      {removed && (
        <div className={x.undo} role="status">
          <span>حُذف {money(removed.amount)}</span>
          <button type="button" onClick={restoreTx}>تراجع</button>
        </div>
      )}
      {confirm && (
        <Sheet title={confirm.verb} onClose={() => setConfirm(null)}>
          <p className={x.confirmText}>{confirm.text}</p>
          <div className={x.row}>
            <button type="button" className={x.danger} onClick={() => {confirm.run(); setConfirm(null); }}>{confirm.verb}</button>
            <button type="button" className={x.btn} onClick={() => setConfirm(null)}>إلغاء</button>
          </div>
        </Sheet>
      )}
      <Toast toast={toast} />
    </div>
  );
}
