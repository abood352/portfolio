import { useMemo, useState, type CSSProperties } from 'react';
import { addDays, daysBetween, fmt, shortDate, todayIso, uid, usePersisted, useToast } from '../kit';
import { Avatar, Bar, Dialog, s, Tag, Toast } from '../ui';

/* ───────── البيانات التجريبية ───────── */
type Cur = 'SYP' | 'USD';
const curLabel: Record<Cur, string> = { SYP: 'ل.س', USD: '$' };
/** سعر تجريبي ثابت */
const RATE = 13_100;
const LARGE_SYP = 1_000_000;

const categories = {
  food: { label: 'طعام وتسوق', color: '#428177' },
  bills: { label: 'فواتير', color: '#988561' },
  transport: { label: 'مواصلات', color: '#6b1f2a' },
  family: { label: 'عائلة وأصدقاء', color: '#b9a779' },
  other: { label: 'أخرى', color: '#3d3a3b' },
  income: { label: 'دخل', color: '#054239' },
} as const;
type Cat = keyof typeof categories;

interface Tx {
  id: string;
  title: string;
  amount: number;
  cur: Cur;
  cat: Cat;
  at: string;
}
interface Payee {
  id: string;
  name: string;
  phone: string;
  cat: Cat;
}
interface Bill {
  id: string;
  name: string;
  provider: string;
  amount: number;
  due: string;
  paidAt?: string;
}

const t0 = todayIso();
const seedTx: Tx[] = [
  { id: 'a', title: 'راتب تشرين الثاني', amount: 3_200_000, cur: 'SYP', cat: 'income', at: addDays(t0, -12) },
  { id: 'b', title: 'سوبرماركت الشام', amount: -186_500, cur: 'SYP', cat: 'food', at: addDays(t0, -10) },
  { id: 'c', title: 'تحويل إلى ماما', amount: -400_000, cur: 'SYP', cat: 'family', at: addDays(t0, -8) },
  { id: 'd', title: 'فاتورة الإنترنت', amount: -95_000, cur: 'SYP', cat: 'bills', at: addDays(t0, -6) },
  { id: 'e', title: 'تكسي — المزة', amount: -42_000, cur: 'SYP', cat: 'transport', at: addDays(t0, -4) },
  { id: 'f', title: 'تحويل من خالد', amount: 50, cur: 'USD', cat: 'income', at: addDays(t0, -3) },
  { id: 'g', title: 'مخبز الأمين', amount: -18_000, cur: 'SYP', cat: 'food', at: addDays(t0, -1) },
];
const seedPayees: Payee[] = [
  { id: 'p1', name: 'ماما', phone: '0944123456', cat: 'family' },
  { id: 'p2', name: 'خالد الحمصي', phone: '0933765432', cat: 'family' },
  { id: 'p3', name: 'سمانة أبو رامي', phone: '0955001122', cat: 'food' },
  { id: 'p4', name: 'مكتب تكسي الياسمين', phone: '0988223344', cat: 'transport' },
];
const seedBills: Bill[] = [
  { id: 'b1', name: 'الكهرباء', provider: 'الشركة العامة للكهرباء', amount: 64_000, due: addDays(t0, 2) },
  { id: 'b2', name: 'المياه', provider: 'مؤسسة المياه', amount: 21_500, due: addDays(t0, 9) },
  { id: 'b3', name: 'الهاتف الخلوي', provider: 'باقة شهرية', amount: 55_000, due: addDays(t0, 15) },
  { id: 'b4', name: 'الإنترنت', provider: 'ADSL منزلي', amount: 95_000, due: addDays(t0, 24), paidAt: addDays(t0, -6) },
];
const seedBudget: Record<Exclude<Cat, 'income'>, number> = { food: 600_000, bills: 300_000, transport: 150_000, family: 500_000, other: 200_000 };

type Tab = 'home' | 'send' | 'bills' | 'budget';
const toSyp = (t: Tx) => (t.cur === 'SYP' ? t.amount : t.amount * RATE);
const money = (n: number, cur: Cur) => (cur === 'USD' ? `$${fmt(n, 2)}` : `${fmt(n)} ل.س`);

export default function Sarraf() {
  const [tab, setTab] = useState<Tab>('home');
  const [tx, setTx] = usePersisted<Tx[]>('sarraf:tx', seedTx);
  const [payees, setPayees] = usePersisted<Payee[]>('sarraf:payees', seedPayees);
  const [bills, setBills] = usePersisted<Bill[]>('sarraf:bills', seedBills);
  const [budget, setBudget] = usePersisted('sarraf:budget', seedBudget);
  const [hide, setHide] = usePersisted('sarraf:hide', false);
  const [dialog, setDialog] = useState<null | 'exchange' | 'receive'>(null);
  const [toast, show] = useToast();

  const balance = useMemo(() => {
    const b: Record<Cur, number> = { SYP: 1_850_000, USD: 270 };
    for (const t of tx) b[t.cur] += t.amount;
    return b;
  }, [tx]);
  const add = (t: Omit<Tx, 'id' | 'at'>) => setTx((all) => [{ ...t, id: uid(), at: todayIso() }, ...all]);

  const monthSpend = useMemo(() => {
    const m = new Date().getMonth();
    const out: Record<string, number> = {};
    for (const t of tx) if (t.amount < 0 && new Date(t.at).getMonth() === m) out[t.cat] = (out[t.cat] ?? 0) - toSyp(t);
    return out;
  }, [tx]);

  const payBill = (b: Bill) => {
    if (balance.SYP < b.amount) return show('الرصيد بالليرة غير كافٍ لدفع الفاتورة', 'err');
    add({ title: `فاتورة ${b.name}`, amount: -b.amount, cur: 'SYP', cat: 'bills' });
    // الفاتورة الدورية تُجدَّد للشهر التالي
    setBills((all) => all.map((x) => (x.id === b.id ? { ...x, paidAt: todayIso(), due: addDays(x.due, 30) } : x)));
    show(`دُفعت فاتورة ${b.name} — ${fmt(b.amount)} ل.س`);
  };

  const unpaidSoon = bills.filter((b) => !b.paidAt || daysBetween(b.paidAt, t0) > 20).filter((b) => daysBetween(t0, b.due) <= 3);
  const mask = (v: string) => (hide ? '••••••' : v);

  return (
    <div style={{ display: 'grid', placeItems: 'start center', padding: '1.25rem 1rem 6rem' }}>
      <div style={{ width: 'min(100%, 440px)' }} className={s.stack}>
        {tab === 'home' && (
          <>
            <div style={cardStyle}>
              <div className={s.spread}>
                <span style={{ opacity: 0.8 }}>رصيدك الكلي</span>
                <button className={`${s.btn} ${s.sm}`} style={{ color: '#fff', borderColor: 'rgb(255 255 255 / .4)' }} onClick={() => setHide(!hide)}>
                  {hide ? 'إظهار' : 'إخفاء'}
                </button>
              </div>
              <strong className={s.num} style={{ fontSize: '2rem', fontWeight: 800, display: 'block', margin: '6px 0 14px' }}>
                {mask(money(balance.SYP + balance.USD * RATE, 'SYP'))}
              </strong>
              <div className={s.row} style={{ gap: 10 }}>
                {(['SYP', 'USD'] as Cur[]).map((c) => (
                  <div key={c} style={{ flex: 1, padding: '10px 12px', borderRadius: 14, background: 'rgb(255 255 255 / .12)' }}>
                    <small style={{ opacity: 0.75 }}>{c === 'SYP' ? 'بطاقة الليرة' : 'بطاقة الدولار'}</small>
                    <b className={s.num} style={{ display: 'block' }}>
                      {mask(money(balance[c], c))}
                    </b>
                    <small className={s.num} style={{ opacity: 0.6 }}>
                      •••• {c === 'SYP' ? '4402' : '9017'}
                    </small>
                  </div>
                ))}
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
              <button className={s.btnPrimary} style={{ padding: '0.8rem' }} onClick={() => setTab('send')}>
                ↑ إرسال
              </button>
              <button className={s.btn} style={{ padding: '0.8rem' }} onClick={() => setDialog('receive')}>
                ↓ استلام
              </button>
              <button className={s.btn} style={{ padding: '0.8rem' }} onClick={() => setDialog('exchange')}>
                ⇄ تصريف
              </button>
            </div>
            {unpaidSoon.length > 0 && (
              <button className={s.card} style={{ textAlign: 'start', borderColor: 'var(--wheat)', cursor: 'pointer' }} onClick={() => setTab('bills')}>
                <b>تذكير:</b> {unpaidSoon.map((b) => b.name).join('، ')} تستحق خلال {Math.max(0, daysBetween(t0, unpaidSoon[0].due))} أيام ←
              </button>
            )}
            <div className={s.card}>
              <div className={s.cardHead}>
                <h3>إرسال سريع</h3>
              </div>
              <div className={s.row} style={{ gap: 14 }}>
                {payees.slice(0, 5).map((p) => (
                  <button key={p.id} onClick={() => setTab('send')} style={{ background: 'none', border: 0, display: 'grid', justifyItems: 'center', gap: 4, fontSize: '0.75rem' }}>
                    <Avatar name={p.name} />
                    {p.name.split(' ')[0]}
                  </button>
                ))}
              </div>
            </div>
            <div className={s.card}>
              <h3>آخر الحركات</h3>
              <ul className={s.list}>
                {tx.slice(0, 8).map((t) => (
                  <li key={t.id}>
                    <span className={s.avatar} style={{ background: categories[t.cat].color, borderRadius: 12 }}>
                      {categories[t.cat].label[0]}
                    </span>
                    <div className={s.grow}>
                      <b>{t.title}</b>
                      <div className={`${s.small} ${s.muted}`}>
                        {categories[t.cat].label} · {shortDate(t.at)}
                      </div>
                    </div>
                    <b className={s.num} style={{ color: t.amount > 0 ? 'var(--forest-light)' : undefined }}>
                      {t.amount > 0 ? '+' : '−'}
                      {money(Math.abs(t.amount), t.cur)}
                    </b>
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}

        {tab === 'send' && (
          <SendMoney
            payees={payees}
            balance={balance}
            onAddPayee={(p) => setPayees((all) => [p, ...all])}
            onSend={(p, amount, cur, note) => {
              add({ title: note || `تحويل إلى ${p.name}`, amount: -amount, cur, cat: p.cat });
              show(`أُرسل ${money(amount, cur)} إلى ${p.name}`);
              setTab('home');
            }}
            err={(m) => show(m, 'err')}
          />
        )}

        {tab === 'bills' && (
          <>
            <h2 style={{ fontSize: 'var(--text-lg)', color: 'var(--text-strong)' }}>الفواتير الدورية</h2>
            {bills
              .slice()
              .sort((a, b) => a.due.localeCompare(b.due))
              .map((b) => {
                const paidRecently = b.paidAt && daysBetween(b.paidAt, t0) <= 20;
                const left = daysBetween(t0, b.due);
                return (
                  <div key={b.id} className={s.card}>
                    <div className={s.spread}>
                      <div>
                        <b>{b.name}</b>
                        <div className={`${s.small} ${s.muted}`}>{b.provider}</div>
                      </div>
                      <b className={s.num}>{fmt(b.amount)} ل.س</b>
                    </div>
                    <div className={s.spread} style={{ marginTop: 10 }}>
                      {paidRecently ? (
                        <Tag t="ok">مدفوعة · التالية {shortDate(b.due)}</Tag>
                      ) : (
                        <Tag t={left <= 3 ? 'bad' : 'warn'}>{left <= 0 ? 'مستحقة اليوم' : `تستحق خلال ${left} أيام`}</Tag>
                      )}
                      <button className={`${s.btnPrimary} ${s.sm}`} disabled={!!paidRecently} onClick={() => payBill(b)}>
                        ادفع الآن
                      </button>
                    </div>
                  </div>
                );
              })}
          </>
        )}

        {tab === 'budget' && (
          <>
            <h2 style={{ fontSize: 'var(--text-lg)', color: 'var(--text-strong)' }}>ميزانية {new Date().toLocaleString('ar-SY', { month: 'long' })}</h2>
            <div className={s.card}>
              {(() => {
                const total = Object.values(monthSpend).reduce((a, b) => a + b, 0);
                const limit = Object.values(budget).reduce((a, b) => a + b, 0);
                return (
                  <>
                    <div className={s.spread}>
                      <span className={s.muted}>أنفقت هذا الشهر</span>
                      <span className={s.muted}>من {fmt(limit)}</span>
                    </div>
                    <strong className={s.num} style={{ fontSize: '1.6rem', color: 'var(--text-strong)' }}>
                      {fmt(total)} ل.س
                    </strong>
                    <div style={{ display: 'flex', height: 12, borderRadius: 99, overflow: 'hidden', marginTop: 10, background: 'var(--ornament-soft)' }}>
                      {Object.entries(monthSpend).map(([c, v]) => (
                        <i key={c} title={categories[c as Cat].label} style={{ width: `${(v / Math.max(limit, total)) * 100}%`, background: categories[c as Cat].color }} />
                      ))}
                    </div>
                  </>
                );
              })()}
            </div>
            {(Object.keys(budget) as (keyof typeof budget)[]).map((c) => {
              const spent = monthSpend[c] ?? 0;
              const pct = (spent / budget[c]) * 100;
              return (
                <div key={c} className={s.card}>
                  <div className={s.spread}>
                    <b>{categories[c].label}</b>
                    {pct > 100 ? <Tag t="bad">تجاوزت الحد</Tag> : pct > 80 ? <Tag t="warn">اقتربت من الحد</Tag> : null}
                  </div>
                  <div style={{ margin: '8px 0' }}>
                    <Bar value={pct} color={pct > 100 ? 'var(--umber-light)' : categories[c].color} />
                  </div>
                  <div className={s.spread}>
                    <span className={`${s.small} ${s.num}`}>{fmt(spent)} ل.س</span>
                    <label className={s.row} style={{ gap: 6 }}>
                      <span className={`${s.small} ${s.muted}`}>الحد</span>
                      <input
                        className={s.input}
                        style={{ width: 120, padding: '0.25rem 0.5rem' }}
                        type="number"
                        min={0}
                        step={10000}
                        value={budget[c]}
                        onChange={(e) => setBudget({ ...budget, [c]: Math.max(0, Number(e.target.value) || 0) })}
                      />
                    </label>
                  </div>
                </div>
              );
            })}
          </>
        )}
      </div>

      {/* شريط التبويب السفلي على طريقة تطبيقات الهاتف */}
      <nav
        aria-label="أقسام المحفظة"
        style={{ position: 'fixed', bottom: 0, insetInline: 0, display: 'flex', justifyContent: 'center', padding: '8px 12px calc(8px + env(safe-area-inset-bottom))', background: 'var(--surface-solid)', borderTop: '1px solid var(--border)', zIndex: 3 }}
      >
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', width: 'min(100%, 440px)', gap: 4 }}>
          {(
            [
              ['home', 'الرئيسية'],
              ['send', 'تحويل'],
              ['bills', 'الفواتير'],
              ['budget', 'الميزانية'],
            ] as [Tab, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              aria-current={tab === id ? 'page' : undefined}
              style={{ border: 0, borderRadius: 12, padding: '8px 0', background: tab === id ? 'var(--ornament-soft)' : 'transparent', color: tab === id ? 'var(--text-strong)' : 'var(--text-muted)', fontWeight: 700, fontSize: '0.8rem' }}
            >
              {label}
              {id === 'bills' && unpaidSoon.length > 0 && <span className={s.count} style={{ marginInlineStart: 4 }}>{unpaidSoon.length}</span>}
            </button>
          ))}
        </div>
      </nav>

      {dialog === 'exchange' && (
        <Exchange
          balance={balance}
          onClose={() => setDialog(null)}
          onDone={(from, amount) => {
            const to: Cur = from === 'SYP' ? 'USD' : 'SYP';
            const got = from === 'SYP' ? amount / RATE : amount * RATE;
            setTx((all) => [
              { id: uid(), title: `تصريف إلى ${to === 'USD' ? 'الدولار' : 'الليرة'}`, amount: to === 'USD' ? Math.floor(got * 100) / 100 : Math.floor(got), cur: to, cat: 'other', at: todayIso() },
              { id: uid(), title: `تصريف من ${from === 'USD' ? 'الدولار' : 'الليرة'}`, amount: -amount, cur: from, cat: 'other', at: todayIso() },
              ...all,
            ]);
            setDialog(null);
            show('تم التصريف');
          }}
        />
      )}
      {dialog === 'receive' && (
        <Dialog title="استلام المال" onClose={() => setDialog(null)}>
          <div className={s.stack} style={{ justifyItems: 'center', textAlign: 'center' }}>
            <PseudoQr seed="sarraf-wallet-0944" />
            <p>
              اعرض الرمز للمرسل، أو شارك رقمك: <b className={s.num}>0944 000 321</b>
            </p>
            <button className={s.btn} onClick={() => setDialog(null)}>
              تم
            </button>
          </div>
        </Dialog>
      )}
      <Toast toast={toast} />
    </div>
  );
}

const cardStyle: CSSProperties = {
  padding: '1.1rem 1.2rem',
  borderRadius: 22,
  color: '#fff',
  background: 'linear-gradient(135deg, #002623, #054239 55%, #428177)',
  boxShadow: 'var(--shadow-soft)',
};

function SendMoney({
  payees,
  balance,
  onSend,
  onAddPayee,
  err,
}: {
  payees: Payee[];
  balance: Record<Cur, number>;
  onSend: (p: Payee, amount: number, cur: Cur, note: string) => void;
  onAddPayee: (p: Payee) => void;
  err: (m: string) => void;
}) {
  const [payeeId, setPayeeId] = useState(payees[0]?.id ?? '');
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [cur, setCur] = useState<Cur>('SYP');
  const [note, setNote] = useState('');
  const [confirming, setConfirming] = useState<{ code: string; typed: string } | null>(null);
  const isNew = payeeId === 'new';
  const value = Number(amount);
  const phoneOk = /^09\d{8}$/.test(phone.replace(/\s/g, ''));
  const large = (cur === 'SYP' ? value : value * RATE) >= LARGE_SYP;

  const resolvePayee = (): Payee | null => {
    if (!isNew) return payees.find((p) => p.id === payeeId) ?? null;
    if (!phoneOk || name.trim().length < 2) return null;
    return { id: uid(), name: name.trim(), phone: phone.replace(/\s/g, ''), cat: 'other' };
  };

  const submit = () => {
    const p = resolvePayee();
    if (!p) return err(isNew ? 'أدخل اسماً ورقم هاتف سورياً صحيحاً يبدأ بـ09' : 'اختر مستفيداً');
    if (!(value > 0)) return err('أدخل مبلغاً صحيحاً');
    if (value > balance[cur]) return err(`الرصيد غير كافٍ: المتاح ${money(balance[cur], cur)}`);
    if (large && !confirming) return setConfirming({ code: String(1000 + Math.floor(Math.random() * 9000)), typed: '' });
    if (isNew) onAddPayee(p);
    onSend(p, value, cur, note.trim());
  };

  return (
    <>
      <h2 style={{ fontSize: 'var(--text-lg)', color: 'var(--text-strong)' }}>إرسال مال</h2>
      <form
        className={`${s.card} ${s.stack}`}
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className={s.field}>
          <span>إلى</span>
          <div className={s.row}>
            {payees.map((p) => (
              <button type="button" key={p.id} onClick={() => setPayeeId(p.id)} className={`${payeeId === p.id ? s.btnPrimary : s.btn} ${s.sm}`}>
                {p.name}
              </button>
            ))}
            <button type="button" onClick={() => setPayeeId('new')} className={`${isNew ? s.btnPrimary : s.btn} ${s.sm}`}>
              + مستفيد جديد
            </button>
          </div>
        </div>
        {isNew && (
          <div className={s.formGrid}>
            <label className={s.field}>
              <span>الاسم</span>
              <input className={s.input} value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label className={s.field}>
              <span>رقم الهاتف</span>
              <input className={s.input} dir="ltr" inputMode="tel" placeholder="09XXXXXXXX" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </label>
          </div>
        )}
        <div className={s.formGrid}>
          <label className={s.field}>
            <span>المبلغ</span>
            <input className={s.input} dir="ltr" inputMode="decimal" type="number" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} />
          </label>
          <div className={s.field}>
            <span>العملة</span>
            <div className={s.segmented}>
              {(['SYP', 'USD'] as Cur[]).map((c) => (
                <button type="button" key={c} aria-pressed={cur === c} onClick={() => setCur(c)}>
                  {curLabel[c]}
                </button>
              ))}
            </div>
          </div>
        </div>
        <p className={`${s.small} ${s.muted}`}>
          المتاح: <span className={s.num}>{money(balance[cur], cur)}</span>
          {large && ' · مبلغ كبير: سيُطلب رمز تأكيد'}
        </p>
        <label className={s.field}>
          <span>ملاحظة (اختياري)</span>
          <input className={s.input} value={note} onChange={(e) => setNote(e.target.value)} placeholder="مثلاً: إيجار الشهر" />
        </label>
        <button className={s.btnPrimary} style={{ padding: '0.75rem' }}>
          متابعة
        </button>
      </form>
      {confirming && (
        <Dialog title="تأكيد التحويل" onClose={() => setConfirming(null)}>
          <form
            className={s.stack}
            onSubmit={(e) => {
              e.preventDefault();
              if (confirming.typed !== confirming.code) return err('الرمز غير صحيح');
              setConfirming(null);
              const p = resolvePayee()!;
              if (isNew) onAddPayee(p);
              onSend(p, value, cur, note.trim());
            }}
          >
            <p>
              تحويل <b className={s.num}>{money(value, cur)}</b> إلى <b>{resolvePayee()?.name}</b>.
            </p>
            <p className={`${s.small} ${s.muted}`}>
              في التطبيق الحقيقي يصل الرمز برسالة نصية. رمز هذا النموذج: <b className={s.num}>{confirming.code}</b>
            </p>
            <input className={s.input} dir="ltr" inputMode="numeric" maxLength={4} placeholder="••••" value={confirming.typed} onChange={(e) => setConfirming({ ...confirming, typed: e.target.value.replace(/\D/g, '') })} />
            <button className={s.btnPrimary} disabled={confirming.typed.length !== 4}>
              تأكيد وإرسال
            </button>
          </form>
        </Dialog>
      )}
    </>
  );
}

function Exchange({ balance, onClose, onDone }: { balance: Record<Cur, number>; onClose: () => void; onDone: (from: Cur, amount: number) => void }) {
  const [from, setFrom] = useState<Cur>('USD');
  const [amount, setAmount] = useState('');
  const v = Number(amount);
  const got = from === 'SYP' ? v / RATE : v * RATE;
  const ok = v > 0 && v <= balance[from];
  return (
    <Dialog title="تصريف العملات" onClose={onClose}>
      <div className={s.stack}>
        <div className={s.segmented}>
          <button aria-pressed={from === 'USD'} onClick={() => setFrom('USD')}>
            دولار ← ليرة
          </button>
          <button aria-pressed={from === 'SYP'} onClick={() => setFrom('SYP')}>
            ليرة ← دولار
          </button>
        </div>
        <label className={s.field}>
          <span>المبلغ ({curLabel[from]}) — المتاح {money(balance[from], from)}</span>
          <input className={s.input} dir="ltr" type="number" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} />
        </label>
        <p className={s.muted}>
          السعر التجريبي: <span className={s.num}>1$ = {fmt(RATE)} ل.س</span>
        </p>
        <p>
          ستحصل على: <b className={s.num}>{v > 0 ? money(got, from === 'SYP' ? 'USD' : 'SYP') : '—'}</b>
        </p>
        {v > balance[from] && <Tag t="bad">الرصيد غير كافٍ</Tag>}
        <button className={s.btnPrimary} disabled={!ok} onClick={() => onDone(from, v)}>
          تصريف
        </button>
      </div>
    </Dialog>
  );
}

/** نمط مربعات حتمي يشبه رمز QR (للعرض فقط) */
function PseudoQr({ seed }: { seed: string }) {
  let h = [...seed].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  const n = 21;
  const cells: [number, number][] = [];
  const finder = (x: number, y: number) => (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      h = (h * 1103515245 + 12345) >>> 0;
      if (!finder(x, y) && h % 100 < 48) cells.push([x, y]);
    }
  const eye = (x: number, y: number) => (
    <g key={`${x}${y}`}>
      <rect x={x} y={y} width={7} height={7} fill="#002623" />
      <rect x={x + 1} y={y + 1} width={5} height={5} fill="#fff" />
      <rect x={x + 2} y={y + 2} width={3} height={3} fill="#002623" />
    </g>
  );
  return (
    <svg viewBox={`-2 -2 ${n + 4} ${n + 4}`} width={190} height={190} style={{ background: '#fff', borderRadius: 16 }} role="img" aria-label="رمز الاستلام">
      {cells.map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill="#002623" />
      ))}
      {eye(0, 0)}
      {eye(n - 7, 0)}
      {eye(0, n - 7)}
    </svg>
  );
}
