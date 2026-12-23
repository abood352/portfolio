import '@fontsource/readex-pro/400.css';
import '@fontsource/readex-pro/500.css';
import '@fontsource/readex-pro/600.css';
import '@fontsource/readex-pro/700.css';
import { useEffect, useState, type CSSProperties, type FormEvent } from 'react';
import x from './masroof.module.css';
import { Empty, PhoneStage, Sheet, TabBar, arCount, gDate, sar, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, daysBetween, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';

const PAGES = ['envelopes', 'add', 'reports', 'bills', 'goals'] as const;
type Page = (typeof PAGES)[number];
type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;
type Notify = (text: string, tone?: 'ok' | 'err') => void;

/* ───────── model ───────── */
interface Envelope { id: string; name: string; icon: IconName; budget: number; hue: string; }
interface Tx { id: string; env: string; amount: number; note: string; date: string; bill?: string; }
interface Bill { id: string; name: string; amount: number; day: number; env: string; }
interface Goal { id: string; name: string; target: number; saved: number; months: number; }
/** what was done with last month's leftovers; `month` is the month that received them */
interface Rolled { month: string; carry: Record<string, number>; toGoals: Record<string, number>; }

const HUES = ['#283593', '#1f8a80', '#8e4a9e', '#b0561d', '#2a6fb0', '#a33a5b', '#5d7a22', '#6b5b4b'];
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
  { id: 'grocery', name: 'مقاضي البيت', icon: 'cart', budget: 1800, hue: HUES[0] },
  { id: 'dining', name: 'مطاعم وقهوة', icon: 'bag', budget: 700, hue: HUES[3] },
  { id: 'fuel', name: 'وقود ومواصلات', icon: 'car', budget: 500, hue: HUES[4] },
  { id: 'utilities', name: 'فواتير البيت', icon: 'zap', budget: 900, hue: HUES[1] },
  { id: 'health', name: 'صحة وعناية', icon: 'heart', budget: 400, hue: HUES[5] },
  { id: 'family', name: 'الأبناء والمدرسة', icon: 'book', budget: 600, hue: HUES[6] },
  { id: 'fun', name: 'ترفيه وهدايا', icon: 'gift', budget: 450, hue: HUES[2] },
];

const SEED_BILLS: Bill[] = [
  { id: 'power', name: 'الكهرباء', amount: 320, day: 5, env: 'utilities' },
  { id: 'net', name: 'إنترنت المنزل', amount: 289, day: 12, env: 'utilities' },
  { id: 'water-bill', name: 'المياه', amount: 95, day: 18, env: 'utilities' },
  { id: 'mobile', name: 'باقة الجوال', amount: 172, day: 25, env: 'utilities' },
  { id: 'gym', name: 'النادي الرياضي', amount: 180, day: 27, env: 'health' },
];

const SEED_GOALS: Goal[] = [
  { id: 'umrah', name: 'رحلة العائلة إلى أبها', target: 6000, saved: 2400, months: 6 },
  { id: 'rainy', name: 'مبلغ للطوارئ', target: 15000, saved: 7250, months: 12 },
  { id: 'laptop', name: 'حاسب لسارة', target: 3500, saved: 900, months: 4 },
];

const monthOf = (iso: string) => iso.slice(0, 7);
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
    ['grocery', 412, 1, 'تموين الأسبوع'],
    ['grocery', 96.5, 3, 'خضار وفواكه'],
    ['grocery', 538, 9, 'تموين الشهر'],
    ['dining', 42, 0, 'قهوة الصباح'],
    ['dining', 215, 2, 'عشاء العائلة'],
    ['dining', 188, 6, 'غداء الجمعة'],
    ['dining', 134, 11, 'فطور خارج البيت'],
    ['fuel', 112, 2, 'تعبئة وقود'],
    ['fuel', 108, 10, 'تعبئة وقود'],
    ['health', 165, 4, 'صيدلية'],
    ['family', 230, 5, 'قرطاسية المدرسة'],
    ['fun', 260, 1, 'هدية زواج'],
    ['fun', 175, 7, 'تذاكر الملاهي'],
  ];
  const recent = now.map(([env, amount, ago, note], i): Tx => ({ id: `t${i}`, env, amount, note, date: dayIso(ym, Math.max(1, day - ago)) }));
  const paid = SEED_BILLS.filter((b) => b.day < day).map((b): Tx => ({ id: `b-${b.id}`, env: b.env, amount: b.amount, note: b.name, date: dayIso(ym, b.day), bill: b.id }));
  const before: [string, number, number][] = [
    ['grocery', 1655, 8],
    ['dining', 812, 14],
    ['fuel', 390, 6],
    ['utilities', 868, 12],
    ['health', 190, 20],
    ['family', 455, 3],
    ['fun', 310, 22],
  ];
  const old = before.map(([env, amount, d]): Tx => ({ id: `p-${env}`, env, amount, note: 'مصاريف الشهر الماضي', date: dayIso(last, d) }));
  return [...recent, ...paid, ...old];
}

/* ───────── signature: the envelope that drains ───────── */
function EnvelopeArt({ ratio, over, className }: { ratio: number; over: boolean; className?: string }) {
  const level = over ? 1 : Math.max(0, Math.min(1, ratio));
  const state = over ? x.isOver : level <= 0.2 ? x.isLow : '';
  return (
    <svg viewBox="0 0 120 84" className={`${x.art} ${state} ${className ?? ''}`} aria-hidden="true">
      <rect x="2" y="2" width="116" height="80" rx="9" className={x.paper} />
      <g className={x.cash} style={{ transform: `scaleY(${level})` }}><rect x="2" y="2" width="116" height="80" rx="9" className={x.cashFill} /><path d="M6 7H114" className={x.cashEdge} /></g>
      {over && <path d="M12 76L46 10M38 76L72 10M64 76L98 10M90 76L114 30" className={x.hatch} />}
      <path d="M3 79L46 43M117 79L74 43" className={x.fold} />
      <path d="M4 5L52 44Q60 50 68 44L116 5" className={x.flap} />
      <rect x="2" y="2" width="116" height="80" rx="9" className={x.rim} />
    </svg>
  );
}

function statusOf(budget: number, spent: number) {
  const left = round(budget - spent);
  const ratio = budget > 0 ? left / budget : 0;
  const over = left < 0;
  const word = over ? 'تجاوزت الظرف' : left === 0 ? 'فارغ' : ratio <= 0.2 ? 'قارب على النفاد' : 'متاح';
  return { left, ratio, over, word };
}

interface View { envelopes: Envelope[]; budgetOf: (e: Envelope) => number; spentOf: (id: string) => number; month: Tx[]; }

/* ───────── sheets ───────── */
function EnvelopeForm({ initial, onSave }: { initial?: Envelope; onSave: (name: string, budget: number, icon: IconName) => void }) {
  const [name, setName] = useState(initial?.name ?? '');
  const [budget, setBudget] = useState(initial ? String(initial.budget) : '');
  const [icon, setIcon] = useState<IconName>(initial?.icon ?? 'cart');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const value = Number(budget);
  const nameError = name.trim().length < 2 ? 'اكتب اسماً من حرفين على الأقل' : '';
  const budgetError = !(value >= 50 && value <= 100000) ? 'حدد ميزانية بين 50 و 100,000 ر.س' : '';
  const submit = (e: FormEvent) => {e.preventDefault(); setTried(true); if (!nameError && !budgetError) run(() => onSave(name.trim(), round(value), icon), 450); };
  return (
    <form className={s.stack} onSubmit={submit} noValidate>
      <label className={s.field}>
        <span>اسم الظرف</span>
        <input className={s.input} value={name} maxLength={28} onChange={(e) => setName(e.target.value)} aria-invalid={tried && !!nameError} />
        {tried && nameError && <em className={x.error}>{nameError}</em>}
      </label>
      <label className={s.field}>
        <span>الميزانية الشهرية بالريال</span>
        <input className={s.input} inputMode="decimal" value={budget} onChange={(e) => setBudget(e.target.value)} aria-invalid={tried && !!budgetError} />
        {tried && budgetError && <em className={x.error}>{budgetError}</em>}
      </label>
      <div className={x.chips} role="group" aria-label="رمز الظرف">
        {ICONS.map((i) => (
          <button type="button" key={i.id} className={x.chip} aria-pressed={icon === i.id} onClick={() => setIcon(i.id)}><Icon name={i.id} size={18} />{i.label}</button>
        ))}
      </div>
      <button className={s.btnPrimary} disabled={pending}>{pending ? 'جار الحفظ' : initial ? 'احفظ التعديل' : 'أنشئ الظرف'}</button>
    </form>
  );
}

function TransferForm({ from, view, onSave }: { from: Envelope; view: View; onSave: (to: string, amount: number) => void }) {
  const others = view.envelopes.filter((e) => e.id !== from.id);
  const [to, setTo] = useState(others[0]?.id ?? '');
  const [amount, setAmount] = useState('');
  const [tried, setTried] = useState(false);
  const available = Math.max(0, statusOf(view.budgetOf(from), view.spentOf(from.id)).left);
  const max = Math.min(available, from.budget);
  const value = Number(amount);
  const error = !(value > 0) ? 'اكتب مبلغاً أكبر من صفر' : value > max ? `أقصى ما يمكن نقله ${money(max)}` : '';
  if (!others.length) return <Empty icon="wallet" title="لا يوجد ظرف آخر" hint="أنشئ ظرفاً ثانياً لتنقل إليه." />;
  return (
    <form className={s.stack} noValidate onSubmit={(e) => {e.preventDefault(); setTried(true); if (!error) onSave(to, round(value)); }}>
      <p className={x.hint}>المتاح للنقل من {from.name}: {money(max)}</p>
      <label className={s.field}>
        <span>إلى ظرف</span>
        <select className={s.input} value={to} onChange={(e) => setTo(e.target.value)}>
          {others.map((o) => (
            <option key={o.id} value={o.id}>{o.name}</option>
          ))}
        </select>
      </label>
      <label className={s.field}>
        <span>المبلغ</span>
        <input className={s.input} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} aria-invalid={tried && !!error} />
        {tried && error && <em className={x.error}>{error}</em>}
      </label>
      <button className={s.btnPrimary} disabled={max <= 0}>انقل المبلغ</button>
    </form>
  );
}

function BillForm({ envelopes, onSave }: { envelopes: Envelope[]; onSave: (bill: Omit<Bill, 'id'>) => void }) {
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [day, setDay] = useState('1');
  const [env, setEnv] = useState(envelopes[0]?.id ?? '');
  const [tried, setTried] = useState(false);
  const value = Number(amount);
  const nameError = name.trim().length < 2 ? 'اكتب اسم الفاتورة' : '';
  const amountError = !(value > 0) ? 'اكتب مبلغاً أكبر من صفر' : '';
  return (
    <form className={s.stack} noValidate onSubmit={(e) => {e.preventDefault(); setTried(true); if (!nameError && !amountError) onSave({ name: name.trim(), amount: round(value), day: Number(day), env }); }}>
      <label className={s.field}>
        <span>اسم الفاتورة</span>
        <input className={s.input} value={name} maxLength={30} onChange={(e) => setName(e.target.value)} />
        {tried && nameError && <em className={x.error}>{nameError}</em>}
      </label>
      <label className={s.field}>
        <span>المبلغ الشهري</span>
        <input className={s.input} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        {tried && amountError && <em className={x.error}>{amountError}</em>}
      </label>
      <div className={x.two}>
        <label className={s.field}>
          <span>يوم الاستحقاق</span>
          <select className={s.input} value={day} onChange={(e) => setDay(e.target.value)}>
            {Array.from({ length: 28 }, (_, i) => (
              <option key={i} value={i + 1}>{i + 1}</option>
            ))}
          </select>
        </label>
        <label className={s.field}>
          <span>تخصم من</span>
          <select className={s.input} value={env} onChange={(e) => setEnv(e.target.value)}>
            {envelopes.map((o) => (
              <option key={o.id} value={o.id}>{o.name}</option>
            ))}
          </select>
        </label>
      </div>
      <button className={s.btnPrimary}>أضف الفاتورة</button>
    </form>
  );
}

/* ───────── home ───────── */
function Home({ view, href, go, rollPending, onNew }: { view: View; href: Href; go: Go; rollPending: boolean; onNew: () => void }) {
  const today = todayIso();
  const budget = round(view.envelopes.reduce((a, e) => a + view.budgetOf(e), 0));
  const spent = total(view.month);
  const left = round(budget - spent);
  const daysLeft = daysIn(monthOf(today)) - Number(today.slice(8, 10)) + 1;
  return (
    <>
      <header className={x.hero}>
        <h1>أظرف {gDate(today, { month: 'long' })}</h1>
        <p className={x.heroLabel}>{left < 0 ? 'تجاوزت ميزانية الشهر بمقدار' : 'المتبقي لك هذا الشهر'}</p>
        <p className={x.heroAmount}>{money(Math.abs(left))}</p>
        <div className={x.meter} role="img" aria-label={`صرفت ${money(spent)} من ${money(budget)}`}><i style={{ transform: `scaleX(${budget ? Math.max(0, Math.min(1, left / budget)) : 0})` }} /></div>
        <p className={x.heroFoot}>
          <span>صرفت {money(spent)} من {money(budget)}</span>
          <span>{money(Math.max(0, Math.floor(left / daysLeft)))} لكل يوم، لمدة {arCount(daysLeft, 'يوم واحد', 'يومين', 'أيام', 'يوماً')}</span>
        </p>
      </header>
      {rollPending && (
        <Link to={href('reports', 'rollover')} go={() => go('reports', 'rollover')} className={x.notice}>
          <Icon name="refresh" />
          <span>في أظرف الشهر الماضي مبالغ تنتظر قرارك. راجع الترحيل.</span>
          <Icon name="chevL" />
        </Link>
      )}
      {view.envelopes.length === 0 ? (
        <Empty icon="wallet" title="لا توجد أظرف" hint="أنشئ أول ظرف ووزّع عليه ميزانيتك." />
      ) : (
        <ul className={x.grid}>
          {view.envelopes.map((e) => {
            const st = statusOf(view.budgetOf(e), view.spentOf(e.id));
            return (
              <li key={e.id}>
                <Link to={href('envelopes', e.id)} go={() => go('envelopes', e.id)} className={x.envelope}>
                  <EnvelopeArt ratio={st.ratio} over={st.over} />
                  <span className={x.envName}><Icon name={e.icon} size={16} />{e.name}</span>
                  <strong className={st.over ? x.overText : undefined}>{money(Math.abs(st.left))}</strong>
                  <small>{st.over ? st.word : `${st.word} من ${money(view.budgetOf(e))}`}</small>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <div className={x.pad}><button type="button" className={`${s.btn} ${x.wide}`} onClick={onNew}><Icon name="plus" />ظرف جديد</button></div>
    </>
  );
}

/* ───────── envelope detail ───────── */
function Detail({ envelope, view, href, go, onEdit, onTransfer, onDeleteTx }: {
  envelope: Envelope; view: View; href: Href; go: Go; onEdit: () => void; onTransfer: () => void; onDeleteTx: (t: Tx) => void;
}) {
  const st = statusOf(view.budgetOf(envelope), view.spentOf(envelope.id));
  const list = view.month.filter((t) => t.env === envelope.id).sort((a, b) => b.date.localeCompare(a.date));
  return (
    <>
      <header className={x.bar}>
        <Link to={href('envelopes')} go={() => go('envelopes')} className={x.back}><Icon name="arrowR" /><span className={x.srOnly}>رجوع إلى الأظرف</span></Link>
        <h1>{envelope.name}</h1>
      </header>
      <div className={x.big}>
        <EnvelopeArt ratio={st.ratio} over={st.over} className={x.artBig} />
        <strong className={st.over ? x.overText : undefined}>{money(Math.abs(st.left))}</strong>
        <p>{st.over ? 'فوق ميزانية الظرف' : `${st.word} من ${money(view.budgetOf(envelope))}`}</p>
      </div>
      <div className={x.actions}>
        <button type="button" className={s.btnPrimary} onClick={() => go('add', envelope.id)}><Icon name="plus" />مصروف</button>
        <button type="button" className={s.btn} onClick={onTransfer}><Icon name="swap" />نقل</button>
        <button type="button" className={s.btn} onClick={onEdit}><Icon name="edit" />تعديل</button>
      </div>
      <section className={x.section}>
        <h2>حركات هذا الشهر</h2>
        {list.length === 0 ? (
          <Empty icon="receipt" title="لم تصرف من هذا الظرف بعد" hint="أي مصروف تسجله سيظهر هنا." />
        ) : (
          <ul className={x.list}>
            {list.map((t) => (
              <li key={t.id}>
                <div className={x.grow}><strong>{t.note || envelope.name}</strong><small>{gDate(t.date)}</small></div>
                <b>{money(t.amount)}</b>
                <button type="button" className={x.iconBtn} aria-label={`حذف ${t.note || 'المصروف'} بمبلغ ${money(t.amount)}`} onClick={() => onDeleteTx(t)}><Icon name="trash" /></button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

/* ───────── fast add ───────── */
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'del'];
const WHEN = [
  { ago: 0, label: 'اليوم' },
  { ago: 1, label: 'أمس' },
  { ago: 2, label: 'قبل يومين' },
];

function press(current: string, key: string) {
  if (key === 'del') return current.slice(0, -1);
  if (key === '.') return current.includes('.') ? current : `${current || '0'}.`;
  const next = current === '0' ? key : current + key;
  return /^\d{0,6}(\.\d{0,2})?$/.test(next) ? next : current;
}

function Add({ view, preset, onSave }: { view: View; preset: string; onSave: (t: Omit<Tx, 'id'>) => void }) {
  const [amount, setAmount] = useState('');
  const [env, setEnv] = useState(view.envelopes.some((e) => e.id === preset) ? preset : '');
  const [ago, setAgo] = useState(0);
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const value = Number(amount) || 0;
  const chosen = view.envelopes.find((e) => e.id === env);
  const after = chosen ? statusOf(view.budgetOf(chosen), view.spentOf(chosen.id) + value) : null;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      const key = e.key === 'Backspace' ? 'del' : e.key;
      if (KEYS.includes(key)) setAmount((a) => press(a, key));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!chosen || value <= 0) return;
    // a date in the previous month would leave this month's envelope untouched
    const today = todayIso();
    const picked = addDays(today, -ago);
    const date = monthOf(picked) === monthOf(today) ? picked : `${monthOf(today)}-01`;
    run(() => onSave({ env: chosen.id, amount: round(value), note: note.trim(), date }), 550);
  };

  return (
    <form className={x.add} onSubmit={submit} noValidate>
      <h1 className={x.srOnly}>مصروف جديد</h1>
      <div className={x.display}>
        <output aria-live="polite" aria-label="المبلغ"><span className={amount ? undefined : x.ghost}>{amount || '0'}</span><small>ر.س</small></output>
        <div className={x.preview}>
          {chosen && after ? (
            <>
              <EnvelopeArt ratio={after.ratio} over={after.over} className={x.artSmall} />
              <p>{after.over ? 'سيتجاوز الظرف بمقدار ' : 'سيبقى في الظرف '}<b>{money(Math.abs(after.left))}</b></p>
            </>
          ) : (
            <p>اختر ظرفاً لترى ما سيبقى فيه.</p>
          )}
        </div>
      </div>
      <div className={x.strip} role="group" aria-label="الظرف">
        {view.envelopes.map((e) => (
          <button type="button" key={e.id} className={x.chip} aria-pressed={env === e.id} onClick={() => setEnv(e.id)}><Icon name={e.icon} size={16} />{e.name}</button>
        ))}
      </div>
      <div className={x.meta}>
        <div className={x.when} role="group" aria-label="التاريخ">
          {WHEN.map((w) => (
            <button type="button" key={w.ago} aria-pressed={ago === w.ago} onClick={() => setAgo(w.ago)}>{w.label}</button>
          ))}
        </div>
        <input className={s.input} placeholder="ملاحظة (اختياري)" aria-label="ملاحظة" maxLength={40} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      <div className={x.keypad}>
        {KEYS.map((k) => (
          <button type="button" key={k} onClick={() => setAmount((a) => press(a, k))} aria-label={k === 'del' ? 'مسح آخر رقم' : k === '.' ? 'فاصلة عشرية' : k}>
            {k === 'del' ? <Icon name="x" size={22} /> : k}
          </button>
        ))}
      </div>
      {tried && (value <= 0 || !chosen) && (
        <p className={x.error} role="alert">{value <= 0 ? 'أدخل مبلغاً أكبر من صفر.' : 'اختر الظرف الذي ستخصم منه.'}</p>
      )}
      <button className={`${s.btnPrimary} ${x.wide}`} disabled={pending}>{pending ? 'جار التسجيل' : 'سجّل المصروف'}</button>
    </form>
  );
}

/* ───────── reports ───────── */
function Donut({ parts, sum }: { parts: { id: string; value: number; hue: string }[]; sum: number }) {
  let offset = 0;
  return (
    <svg viewBox="0 0 120 120" className={x.donut} role="img" aria-label={`توزيع مصروف الشهر على الأظرف، المجموع ${money(sum)}`}>
      <circle cx="60" cy="60" r="46" className={x.donutBase} />
      {parts.map((p) => {
        const share = (p.value / sum) * 100;
        const start = offset;
        offset += share;
        return (
          <circle
            key={p.id}
            cx="60"
            cy="60"
            r="46"
            pathLength={100}
            fill="none"
            stroke={p.hue}
            strokeWidth="18"
            strokeDasharray={`${Math.max(0.1, share - 0.6)} 100`}
            strokeDashoffset={-start}
            transform="rotate(-90 60 60)"
          />
        );
      })}
    </svg>
  );
}

function Daily({ view }: { view: View }) {
  const today = todayIso();
  const count = Number(today.slice(8, 10));
  const ym = monthOf(today);
  const [day, setDay] = useState(count);
  const sums = Array.from({ length: count }, (_, i) => total(view.month.filter((t) => t.date === dayIso(ym, i + 1))));
  const peak = Math.max(1, ...sums);
  const items = view.month.filter((t) => t.date === dayIso(ym, day));
  const slot = 300 / daysIn(ym);
  return (
    <section className={x.section}>
      <h2>المصروف اليومي</h2>
      <div className={x.chart}>
        <svg viewBox="0 0 300 100" role="img" aria-label={`أعلى يوم في الشهر ${money(peak)}، ومتوسط اليوم ${money(Math.round(total(view.month) / count))}`}>
          {sums.map((v, i) => {
            const h = v ? Math.max(3, (v / peak) * 94) : 1;
            return <rect key={i} x={i * slot + 1} y={98 - h} width={slot - 2} height={h} rx="2" className={i + 1 === day ? x.barOn : x.barOff} />;
          })}
        </svg>
        <input type="range" min={1} max={count} value={day} disabled={count < 2} onChange={(e) => setDay(Number(e.target.value))} aria-label="اختر اليوم" aria-valuetext={gDate(dayIso(ym, day))} style={{ width: `${(count / daysIn(ym)) * 100}%` }} />
      </div>
      <p className={x.dayTitle}><span>{gDate(dayIso(ym, day), { weekday: 'long', day: 'numeric', month: 'long' })}</span><b>{money(sums[day - 1] ?? 0)}</b></p>
      {items.length === 0 ? (
        <p className={x.hint}>لا توجد حركات في هذا اليوم.</p>
      ) : (
        <ul className={x.list}>
          {items.map((t) => (
            <li key={t.id}><div className={x.grow}><strong>{t.note || 'مصروف'}</strong><small>{view.envelopes.find((e) => e.id === t.env)?.name}</small></div><b>{money(t.amount)}</b></li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Spending({ view, href, go }: { view: View; href: Href; go: Go }) {
  const sum = total(view.month);
  const parts = view.envelopes
    .map((e) => ({ id: e.id, name: e.name, hue: e.hue, value: view.spentOf(e.id) }))
    .filter((p) => p.value > 0)
    .sort((a, b) => b.value - a.value);
  if (!parts.length) return <Empty icon="pie" title="لا مصاريف هذا الشهر" hint="سجّل أول مصروف ليظهر التوزيع." />;
  return (
    <>
      <section className={x.section}>
        <h2>أين ذهب المصروف</h2>
        <div className={x.donutWrap}><Donut parts={parts} sum={sum} /><p><b>{money(sum)}</b><small>مجموع الشهر</small></p></div>
        <ul className={x.legend}>
          {parts.map((p) => (
            <li key={p.id}>
              <Link to={href('envelopes', p.id)} go={() => go('envelopes', p.id)}>
                <i style={{ background: p.hue } as CSSProperties} />
                <span>{p.name}</span>
                <small>{Math.round((p.value / sum) * 100)}%</small>
                <b>{money(p.value)}</b>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <Daily view={view} />
    </>
  );
}

function Rollover({ envelopes, lastTx, goals, rolled, onApply, onUndo }: {
  envelopes: Envelope[]; lastTx: Tx[]; goals: Goal[]; rolled: Rolled | null; onApply: (r: Omit<Rolled, 'month'>, text: string) => void; onUndo: () => void;
}) {
  const [dest, setDest] = useState<Record<string, string>>({});
  const rows = envelopes
    .map((e) => {
      const spent = total(lastTx.filter((t) => t.env === e.id));
      return { e, spent, left: spent ? round(e.budget - spent) : 0 };
    })
    .filter((r) => r.spent > 0);
  const last = monthOf(prevMonthEnd(todayIso()));
  const carry: Record<string, number> = {};
  const toGoals: Record<string, number> = {};
  rows.forEach(({ e, left }) => {
    if (!left) return;
    const goal = left > 0 ? dest[e.id] : '';
    if (goal && goals.some((g) => g.id === goal)) toGoals[goal] = round((toGoals[goal] ?? 0) + left);
    else carry[e.id] = left;
  });
  const carried = round(Object.values(carry).reduce((a, n) => a + n, 0));
  const saved = round(Object.values(toGoals).reduce((a, n) => a + n, 0));

  if (rolled) {
    const c = round(Object.values(rolled.carry).reduce((a, n) => a + n, 0));
    const g = round(Object.values(rolled.toGoals).reduce((a, n) => a + n, 0));
    return (
      <section className={x.done}>
        <Icon name="check" size={34} />
        <h2>تم ترحيل {monthLabel(last)}</h2>
        <p>صافي ما دخل أظرف هذا الشهر: {signed(c)}</p>
        <p>ما أضيف إلى أهداف الادخار: {money(g)}</p>
        <button type="button" className={s.btn} onClick={onUndo}><Icon name="refresh" />تراجع عن الترحيل</button>
      </section>
    );
  }
  if (!rows.length) return <Empty icon="calendar" title="لا يوجد ما يرحّل" hint="لم تُسجّل مصاريف في الشهر الماضي." />;
  return (
    <section className={x.section}>
      <h2>ملخص {monthLabel(last)}</h2>
      <p className={x.hint}>ما بقي يعود إلى ظرفه أو ينتقل إلى هدف، وما تجاوز يُخصم من ظرف هذا الشهر.</p>
      <ul className={x.rolls}>
        {rows.map(({ e, spent, left }) => (
          <li key={e.id}>
            <div className={x.rollHead}><strong>{e.name}</strong><b className={left < 0 ? x.overText : undefined}>{left < 0 ? `تجاوز ${money(-left)}` : `بقي ${money(left)}`}</b></div>
            <small>صرفت {money(spent)} من {money(e.budget)}</small>
            {left > 0 && (
              <select className={s.input} aria-label={`وجهة المتبقي من ${e.name}`} value={dest[e.id] ?? ''} onChange={(ev) => setDest((d) => ({ ...d, [e.id]: ev.target.value }))}>
                <option value="">يبقى في الظرف</option>
                {goals.map((g) => (
                  <option key={g.id} value={g.id}>ادخره في: {g.name}</option>
                ))}
              </select>
            )}
          </li>
        ))}
      </ul>
      <div className={x.rollSum}><span>إلى الأظرف {signed(carried)}</span><span>إلى الأهداف {money(saved)}</span></div>
      <button type="button" className={`${s.btnPrimary} ${x.wide}`} onClick={() => onApply({ carry, toGoals }, `سيدخل ${signed(carried)} في أظرف هذا الشهر و${money(saved)} في أهداف الادخار. يمكنك التراجع لاحقاً.`)}>رحّل إلى هذا الشهر</button>
    </section>
  );
}

/* ───────── bills ───────── */
const WEEK = ['أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];

function Bills({ bills, view, onPay, onUnpay, onNew, onRemove }: { bills: Bill[]; view: View; onPay: (b: Bill) => void; onUnpay: (b: Bill) => void; onNew: () => void; onRemove: (b: Bill) => void }) {
  const today = todayIso();
  const ym = monthOf(today);
  const [day, setDay] = useState<number | null>(null);
  const lead = new Date(`${ym}-01T00:00:00`).getDay();
  const paid = (b: Bill) => view.month.some((t) => t.bill === b.id);
  const shown = bills.filter((b) => day === null || b.day === day).sort((a, b) => a.day - b.day);
  const due = round(bills.filter((b) => !paid(b)).reduce((a, b) => a + b.amount, 0));
  return (
    <>
      <header className={x.title}><h1>الفواتير المتكررة</h1><p>{due ? `بقي على هذا الشهر ${money(due)}` : 'كل فواتير هذا الشهر مسددة'}</p></header>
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
      </div>
      <section className={x.section}>
        <div className={s.spread}>
          <h2>{day === null ? 'فواتير الشهر' : `فواتير ${gDate(dayIso(ym, day))}`}</h2>
          {day !== null && (
            <button type="button" className={`${s.btn} ${s.sm} ${x.tall}`} onClick={() => setDay(null)}>عرض الكل</button>
          )}
        </div>
        {shown.length === 0 ? (
          <Empty icon="receipt" title={day === null ? 'لا توجد فواتير' : 'لا فواتير في هذا اليوم'} hint="أضف فاتورة لتذكيرك بموعدها." />
        ) : (
          <ul className={x.list}>
            {shown.map((b) => {
              const done = paid(b);
              const gap = daysBetween(today, dayIso(ym, b.day));
              const state = done ? 'مسددة' : gap < 0 ? 'متأخرة' : gap === 0 ? 'تستحق اليوم' : `بعد ${arCount(gap, 'يوم واحد', 'يومين', 'أيام', 'يوماً')}`;
              return (
                <li key={b.id}>
                  <div className={x.grow}><strong>{b.name}</strong><small className={!done && gap < 0 ? x.overText : undefined}>يوم {b.day}، {state}</small></div>
                  <b>{money(b.amount)}</b>
                  <button type="button" className={`${done ? s.btn : s.btnPrimary} ${s.sm} ${x.tall}`} onClick={() => (done ? onUnpay(b) : onPay(b))}>{done ? 'تراجع' : 'سدّد'}</button>
                  <button type="button" className={x.iconBtn} aria-label={`حذف فاتورة ${b.name}`} onClick={() => onRemove(b)}><Icon name="trash" /></button>
                </li>
              );
            })}
          </ul>
        )}
        <button type="button" className={`${s.btn} ${x.wide}`} onClick={onNew}><Icon name="plus" />فاتورة جديدة</button>
      </section>
    </>
  );
}

/* ───────── goals ───────── */
function GoalForm({ goal, onSave }: { goal?: Goal; onSave: (name: string, amount: number, months: number) => void }) {
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [months, setMonths] = useState('6');
  const [tried, setTried] = useState(false);
  const value = Number(amount);
  const room = goal ? round(goal.target - goal.saved) : 1_000_000;
  const nameError = !goal && name.trim().length < 2 ? 'اكتب اسم الهدف' : '';
  const amountError = !(value > 0) ? 'اكتب مبلغاً أكبر من صفر' : value > room ? `أقصى مبلغ ${money(room)}` : '';
  return (
    <form className={s.stack} noValidate onSubmit={(e) => {e.preventDefault(); setTried(true); if (!nameError && !amountError) onSave(name.trim(), round(value), Number(months)); }}>
      {!goal && (
        <label className={s.field}>
          <span>اسم الهدف</span>
          <input className={s.input} value={name} maxLength={32} onChange={(e) => setName(e.target.value)} />
          {tried && nameError && <em className={x.error}>{nameError}</em>}
        </label>
      )}
      <label className={s.field}>
        <span>{goal ? 'المبلغ المضاف' : 'المبلغ المطلوب'}</span>
        <input className={s.input} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        {tried && amountError && <em className={x.error}>{amountError}</em>}
      </label>
      {!goal && (
        <label className={s.field}>
          <span>خلال كم شهر</span>
          <select className={s.input} value={months} onChange={(e) => setMonths(e.target.value)}>
            {[3, 4, 6, 9, 12, 18, 24].map((m) => (
              <option key={m} value={m}>{arCount(m, 'شهر', 'شهران', 'أشهر', 'شهراً')}</option>
            ))}
          </select>
        </label>
      )}
      <button className={s.btnPrimary}>{goal ? 'أضف إلى الهدف' : 'أنشئ الهدف'}</button>
    </form>
  );
}

function Goals({ goals, onNew, onDeposit, onRemove }: { goals: Goal[]; onNew: () => void; onDeposit: (g: Goal) => void; onRemove: (g: Goal) => void }) {
  const saved = round(goals.reduce((a, g) => a + g.saved, 0));
  return (
    <>
      <header className={x.title}><h1>أهداف الادخار</h1><p>جمعت حتى الآن {money(saved)}</p></header>
      {goals.length === 0 ? (
        <Empty icon="flag" title="لا توجد أهداف" hint="حدد هدفاً ومدة، وسنحسب لك قسطه الشهري." />
      ) : (
        <ul className={x.goals}>
          {goals.map((g) => {
            const pct = Math.min(100, Math.round((g.saved / g.target) * 100));
            const rest = Math.max(0, round(g.target - g.saved));
            return (
              <li key={g.id}>
                <div className={x.jar} role="img" aria-label={`اكتمل ${pct}%`}><i style={{ transform: `scaleY(${pct / 100})` }} /><span>{pct}%</span></div>
                <div className={x.grow}>
                  <h2>{g.name}</h2>
                  <p>{money(g.saved)} من {money(g.target)}</p>
                  <small>{rest ? `${money(Math.ceil(rest / g.months))} شهرياً لتصل خلال ${arCount(g.months, 'شهر', 'شهرين', 'أشهر', 'شهراً')}` : 'اكتمل الهدف'}</small>
                  <div className={s.row}>
                    <button type="button" className={`${s.btnPrimary} ${s.sm} ${x.tall}`} disabled={!rest} onClick={() => onDeposit(g)}>أضف مبلغاً</button>
                    <button type="button" className={x.iconBtn} aria-label={`حذف هدف ${g.name}`} onClick={() => onRemove(g)}><Icon name="trash" /></button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <div className={x.pad}><button type="button" className={`${s.btn} ${x.wide}`} onClick={onNew}><Icon name="plus" />هدف جديد</button></div>
    </>
  );
}

/* ───────── app ───────── */
type Open = { kind: 'newEnv' } | { kind: 'editEnv'; id: string } | { kind: 'move'; id: string } | { kind: 'bill' } | { kind: 'goal' } | { kind: 'deposit'; id: string } | null;
interface Confirm { text: string; run: () => void; }

export default function Masroof() {
  const { page, param, go, href } = useRoute<Page>('masroof', PAGES, 'envelopes');
  const [envelopes, setEnvelopes] = usePersisted('masroof:envelopes', SEED_ENVELOPES);
  const [txs, setTxs] = usePersisted('masroof:tx', seedTx);
  const [bills, setBills] = usePersisted('masroof:bills', SEED_BILLS);
  const [goals, setGoals] = usePersisted('masroof:goals', SEED_GOALS);
  const [rolledStore, setRolled] = usePersisted<Rolled | null>('masroof:rolled', null);
  const [open, setOpen] = useState<Open>(null);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [toast, notify]: readonly [ReturnType<typeof useToast>[0], Notify] = useToast();

  const today = todayIso();
  const cur = monthOf(today);
  const rolled = rolledStore?.month === cur ? rolledStore : null;
  const month = txs.filter((t) => monthOf(t.date) === cur);
  const lastTx = txs.filter((t) => monthOf(t.date) === monthOf(prevMonthEnd(today)));
  const view: View = {
    envelopes,
    month,
    budgetOf: (e) => round(e.budget + (rolled?.carry[e.id] ?? 0)),
    spentOf: (id) => total(month.filter((t) => t.env === id)),
  };
  const detail = page === 'envelopes' && param ? envelopes.find((e) => e.id === param) : undefined;
  const titles: Record<Page, string> = { envelopes: detail?.name ?? 'الأظرف', add: 'مصروف جديد', reports: 'التقارير', bills: 'الفواتير', goals: 'الادخار' };
  useTitle(`${titles[page]} — مصروف`);

  const close = () => setOpen(null);
  const target = open && 'id' in open ? envelopes.find((e) => e.id === open.id) : undefined;
  const goalTarget = open?.kind === 'deposit' ? goals.find((g) => g.id === open.id) : undefined;

  const addTx = (t: Omit<Tx, 'id'>) => {setTxs((list) => [...list, { ...t, id: uid() }]); notify(`سُجّل ${money(t.amount)}`); go('envelopes', t.env); };
  const payBill = (b: Bill) => {
    if (!envelopes.some((e) => e.id === b.env)) return notify('ظرف هذه الفاتورة غير موجود', 'err');
    setTxs((list) => [...list, { id: uid(), env: b.env, amount: b.amount, note: b.name, date: today, bill: b.id }]);
    notify(`سُدّدت ${b.name} من الظرف`);
  };
  const unpayBill = (b: Bill) => {setTxs((list) => list.filter((t) => !(t.bill === b.id && monthOf(t.date) === cur))); notify(`أعيد مبلغ ${b.name} إلى الظرف`); };
  const applyRoll = (r: Omit<Rolled, 'month'>) => {
    setRolled({ ...r, month: cur });
    setGoals((list) => list.map((g) => ({ ...g, saved: round(g.saved + (r.toGoals[g.id] ?? 0)) })));
    notify('تم الترحيل، والأظرف محدّثة');
  };
  const undoRoll = () => {if (!rolled) return; setGoals((list) => list.map((g) => ({ ...g, saved: Math.max(0, round(g.saved - (rolled.toGoals[g.id] ?? 0))) }))); setRolled(null); notify('ألغي الترحيل'); };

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
        onDeleteTx={(t) =>
          setConfirm({text: `حذف ${t.note || 'المصروف'} بمبلغ ${money(t.amount)}؟ سيعود المبلغ إلى الظرف.`, run: () => { setTxs((list) => list.filter((i) => i.id !== t.id)); notify('حُذف المصروف'); }, })
        }
      />
    ) : (
      <>
        <h1 className={x.srOnly}>ظرف غير موجود</h1>
        <Empty icon="search" title="هذا الظرف غير موجود" action={<button type="button" className={s.btnPrimary} onClick={() => go('envelopes')}>العودة إلى الأظرف</button>} />
      </>
    );
  } else if (page === 'add') {
    screen = <Add key={param} view={view} preset={param} onSave={addTx} />;
  } else if (page === 'reports' && param && param !== 'rollover') {
    screen = (
      <>
        <h1 className={x.srOnly}>تقرير غير موجود</h1>
        <Empty icon="search" title="هذا التقرير غير موجود" action={<button type="button" className={s.btnPrimary} onClick={() => go('reports')}>العودة إلى التقارير</button>} />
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
          <Rollover envelopes={envelopes} lastTx={lastTx} goals={goals} rolled={rolled} onApply={(r, text) => setConfirm({ text, run: () => applyRoll(r) })} onUndo={() => setConfirm({ text: 'التراجع عن الترحيل يعيد الأظرف والأهداف كما كانت. متابعة؟', run: undoRoll })} />
        ) : (
          <Spending view={view} href={href} go={go} />
        )}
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
        onRemove={(b) =>
          setConfirm({text: `حذف فاتورة ${b.name} المتكررة؟ تبقى المبالغ المسددة في سجل الظرف.`, run: () => { setBills((list) => list.filter((i) => i.id !== b.id)); notify('حُذفت الفاتورة'); }, })
        }
      />
    );
  } else if (page === 'goals') {
    screen = (
      <Goals
        goals={goals}
        onNew={() => setOpen({ kind: 'goal' })}
        onDeposit={(g) => setOpen({ kind: 'deposit', id: g.id })}
        onRemove={(g) =>
          setConfirm({text: `حذف هدف ${g.name} وما جُمع له وقدره ${money(g.saved)}؟`, run: () => { setGoals((list) => list.filter((i) => i.id !== g.id)); notify('حُذف الهدف'); }, })
        }
      />
    );
  } else {
    screen = <Home view={view} href={href} go={go} rollPending={!rolled && lastTx.length > 0} onNew={() => setOpen({ kind: 'newEnv' })} />;
  }

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      aside={
        <div className={x.aside}><p className={x.brand}>مصروف</p><p>وزّع دخلك على أظرف، وشاهد كل ظرف ينقص مع كل مصروف تسجله.</p><EnvelopeArt ratio={0.55} over={false} className={x.artBig} /></div>
      }
      tabs={
        <TabBar<Page>
          current={page}
          href={(p) => href(p)}
          go={(p) => go(p)}
          items={[
            { id: 'envelopes', label: 'الأظرف', icon: 'wallet' },
            { id: 'reports', label: 'التقارير', icon: 'pie' },
            { id: 'add', label: 'إضافة', icon: 'plus' },
            { id: 'bills', label: 'الفواتير', icon: 'receipt', count: bills.filter((b) => b.day <= Number(today.slice(8, 10)) && !month.some((t) => t.bill === b.id)).length },
            { id: 'goals', label: 'الادخار', icon: 'flag' },
          ]}
        />
      }
      overlay={
        <>
          {open?.kind === 'newEnv' && (
            <Sheet title="ظرف جديد" onClose={close}>
              <EnvelopeForm
                onSave={(name, budget, icon) => {
                  setEnvelopes((list) => [...list, { id: uid(), name, budget, icon, hue: HUES[list.length % HUES.length] ?? '#283593' }]);
                  close();
                  notify('أنشئ الظرف');
                }}
              />
            </Sheet>
          )}
          {open?.kind === 'editEnv' && target && (
            <Sheet title="تعديل الظرف" onClose={close}>
              <EnvelopeForm
                initial={target}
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
                  setEnvelopes((list) => list.map((e) => (e.id === target.id ? { ...e, budget: round(e.budget - amount) } : e.id === to ? { ...e, budget: round(e.budget + amount) } : e)));
                  close();
                  notify(`نُقل ${money(amount)}`);
                }}
              />
            </Sheet>
          )}
          {open?.kind === 'bill' && (
            <Sheet title="فاتورة متكررة" onClose={close}>
              <BillForm
                envelopes={envelopes}
                onSave={(b) => {
                  setBills((list) => [...list, { ...b, id: uid() }]);
                  close();
                  notify('أضيفت الفاتورة');
                }}
              />
            </Sheet>
          )}
          {(open?.kind === 'goal' || goalTarget) && (
            <Sheet title={goalTarget ? goalTarget.name : 'هدف جديد'} onClose={close}>
              <GoalForm
                goal={goalTarget}
                onSave={(name, amount, months) => {
                  if (goalTarget) setGoals((list) => list.map((g) => (g.id === goalTarget.id ? { ...g, saved: round(g.saved + amount) } : g)));
                  else setGoals((list) => [...list, { id: uid(), name, target: amount, saved: 0, months }]);
                  close();
                  notify(goalTarget ? `أضيف ${money(amount)}` : 'أنشئ الهدف');
                }}
              />
            </Sheet>
          )}
          {confirm && (
            <Dialog title="تأكيد" onClose={() => setConfirm(null)}>
              <p>{confirm.text}</p>
              <div className={s.row}>
                <button type="button" className={s.btnDanger} onClick={() => {confirm.run(); setConfirm(null); }}>نعم، متابعة</button>
                <button type="button" className={s.btn} onClick={() => setConfirm(null)}>إلغاء</button>
              </div>
            </Dialog>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      {screen}
    </PhoneStage>
  );
}
