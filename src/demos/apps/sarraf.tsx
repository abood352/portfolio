import '@fontsource/almarai/400.css';
import '@fontsource/almarai/700.css';
import '@fontsource/rubik/500.css';
import '@fontsource/rubik/700.css';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { addDays, daysBetween, fmt, monthName, shortDate, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Bar, Dialog, Link, Toast } from '../ui';
import { arCount } from '../gulf';
import w from './sarraf.module.css';

/* ───────── البيانات التجريبية ───────── */
type Cur = 'SYP' | 'USD';
const curLabel: Record<Cur, string> = { SYP: 'ل.س', USD: '$' };
const DEFAULT_RATE = 131;
const LARGE_SYP = 10_000;

const categories = {
  food: { label: 'طعام وتسوق' },
  bills: { label: 'فواتير' },
  transport: { label: 'مواصلات' },
  family: { label: 'عائلة وأصدقاء' },
  other: { label: 'أخرى' },
  income: { label: 'دخل' },
} as const;
type Cat = keyof typeof categories;

interface Tx {
  id: string;
  title: string;
  amount: number;
  cur: Cur;
  cat: Cat;
  at: string;
  ref: string;
  status: 'done' | 'pending' | 'failed';
  /** currency exchange between own cards: neither income nor spending */
  xch?: boolean;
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
  sub: string;
  amount: number;
  due: string;
  paidAt?: string;
}
interface Profile {
  name: string;
  openSyp: number;
  openUsd: number;
  rate: number;
}
interface CardState {
  frozen: boolean;
  online: boolean;
  limit: number;
}

const t0 = todayIso();
const makeRef = (iso: string, n = Math.floor(Math.random() * 1_000_000)) => `TRX-${iso.slice(2, 4)}${iso.slice(5, 7)}-${String(n).padStart(6, '0')}`;
const seed = (id: string, days: number, n: number, title: string, amount: number, cat: Cat, more: Partial<Tx> = {}): Tx => {
  const at = addDays(t0, -days);
  return { id, title, amount, cur: 'SYP', cat, at, ref: makeRef(at, n), status: 'done', ...more };
};
const salary = (id: string, days: number, n: number) => seed(id, days, n, `راتب ${monthName(new Date(addDays(t0, -days)).getMonth())} · شركة النسيم للصناعات الغذائية`, 41_860, 'income');
const seedTx: Tx[] = [
  seed('g', 1, 48317, 'مخبز المزة الآلي', -86.5, 'food'),
  seed('h', 2, 48102, 'صيدلية د. رنا قباني', -362.75, 'other'),
  seed('p', 2, 48066, 'حوالة إلى محمد عبد الرحمن الشيخ علي (مؤجر البيت)', -9_500, 'other', { status: 'pending' }),
  seed('f', 3, 47911, 'حوالة من خالد الحمصي', 50, 'income', { cur: 'USD' }),
  seed('e', 4, 47730, 'تكسي المزة – البرامكة', -385, 'transport'),
  seed('d', 6, 47384, 'تسديد ADSL 011-6624187', -962.4, 'bills'),
  seed('c', 8, 46950, 'أم ليلى – مصروف البيت', -4_125, 'family'),
  seed('b', 10, 46512, 'أسواق الخير – المزة', -1_284.5, 'food'),
  salary('a', 12, 46127),
  seed('i', 15, 45580, 'تعبئة رصيد الخلوي', -537.75, 'bills'),
  seed('j', 18, 45021, 'محطة وقود كفرسوسة', -1_718.3, 'transport'),
  seed('k', 21, 44388, 'تسديد الكهرباء · عداد 448-20917', -610, 'bills', { status: 'failed' }),
  seed('l', 24, 43902, 'ملحمة الشيخ سعد', -2_140, 'food'),
  seed('m', 27, 43255, 'دار الفكر · كتب', -735.25, 'other'),
  seed('n', 31, 42610, 'حوالة إلى محمد عبد الرحمن الشيخ علي (مؤجر البيت)', -9_500, 'other'),
  seed('o', 35, 41877, 'أسواق الخير – المزة', -2_036.75, 'food'),
  salary('q', 42, 40544),
  seed('r', 43, 40391, 'أم ليلى – مصروف البيت', -4_000, 'family'),
  seed('s', 46, 39812, 'سمانة أبو رامي', -895.5, 'food'),
  seed('t', 49, 39204, 'تسديد الهاتف الأرضي 011-6624187', -275, 'bills'),
];
const seedPayees: Payee[] = [
  { id: 'p1', name: 'أم ليلى (سعاد القباني)', phone: '0944 218 735', cat: 'family' },
  { id: 'p2', name: 'خالد عدنان الحمصي', phone: '0933 765 432', cat: 'family' },
  { id: 'p5', name: 'محمد عبد الرحمن الشيخ علي (مؤجر البيت)', phone: '0991 406 582', cat: 'other' },
  { id: 'p3', name: 'سمانة أبو رامي', phone: 'حساب 100-2284-7719', cat: 'food' },
  { id: 'p4', name: 'مكتب تكسي الياسمين', phone: '0988 627 193', cat: 'transport' },
  { id: 'p6', name: '0956 318 472', phone: '0956 318 472', cat: 'other' },
];
const seedBills: Bill[] = [
  { id: 'b2', name: 'المياه', provider: 'مؤسسة المياه', sub: 'اشتراك 27-104655', amount: 215, due: addDays(t0, -5) },
  { id: 'b1', name: 'الكهرباء', provider: 'الشركة العامة للكهرباء', sub: 'عداد 448-20917', amount: 640, due: addDays(t0, 2) },
  { id: 'b3', name: 'الهاتف الخلوي', provider: 'باقة شهرية', sub: 'رقم 0944 000 321', amount: 550, due: addDays(t0, 15) },
  { id: 'b4', name: 'الإنترنت', provider: 'ADSL منزلي', sub: 'رقم 011-6624187', amount: 950, due: addDays(t0, 24), paidAt: addDays(t0, -6) },
];
const seedBudget: Record<Exclude<Cat, 'income'>, number> = { food: 6_000, bills: 3_000, transport: 2_500, family: 5_000, other: 12_000 };
const seedCards: Record<Cur, CardState> = { SYP: { frozen: false, online: true, limit: 50_000 }, USD: { frozen: false, online: false, limit: 500 } };
const seedProfile: Profile = { name: 'ليلى الحسن', openSyp: 18_500, openUsd: 270, rate: DEFAULT_RATE };
const WALLET = '0944 000 321';

const pages = ['home', 'send', 'cards', 'bills', 'budget', 'activity', 'tx', 'ledger'] as const;
type Page = (typeof pages)[number];
const pageTitle: Record<Page, string> = { home: 'الرئيسية', send: 'حوالة', cards: 'بطاقاتي', bills: 'الفواتير', budget: 'الميزانية', activity: 'الحركات', tx: 'تفاصيل العملية', ledger: 'دفتري' };
const toSyp = (t: Tx, rate: number) => (t.cur === 'SYP' ? t.amount : t.amount * rate);
const money = (n: number, cur: Cur) => `${fmt(n, 2)} ${curLabel[cur]}`;
const statusLabel = { done: 'مكتملة', pending: 'قيد التنفيذ', failed: 'مرفوضة' } as const;
const statusClass = { done: w.ok, pending: w.warn, failed: w.bad } as const;
const cardLast4: Record<Cur, string> = { SYP: '4402', USD: '9017' };
const curName: Record<Cur, string> = { SYP: 'ليرة سورية', USD: 'دولار أمريكي' };
const signed = (t: Tx) => `${t.amount > 0 ? '+' : '−'}${money(Math.abs(t.amount), t.cur)}`;
const longDay = (iso: string) => new Date(iso).toLocaleDateString('ar-SY-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long' });
const dueText = (left: number) =>
  left < 0 ? `متأخرة ${arCount(-left, 'يوماً واحداً', 'يومين', 'أيام', 'يوماً')}` : left === 0 ? 'مستحقة اليوم' : `تستحق خلال ${arCount(left, 'يوم واحد', 'يومين', 'أيام', 'يوماً')}`;
// spending over the last 30 days from one card, exchanges and rejected operations excluded
const spent30 = (all: Tx[], cur: Cur) =>
  all.reduce((a, t) => (t.cur === cur && t.amount < 0 && !t.xch && t.status !== 'failed' && daysBetween(t.at, t0) < 30 ? a - t.amount : a), 0);
const limitError = (all: Tx[], cards: Record<Cur, CardState>, cur: Cur, amount: number) => {
  const left = Math.max(0, cards[cur].limit - spent30(all, cur));
  return amount > left ? `المتبقي من حد الإنفاق ${money(left, cur)}، تنقصك ${money(amount - left, cur)}. ارفع الحد من البطاقات` : null;
};
const shortBalance = (have: number, need: number, cur: Cur) => `الرصيد ${money(have, cur)}، ينقصك ${money(need - have, cur)}`;

function downloadCsv(list: Tx[]) {
  // a leading quote keeps spreadsheet apps from reading a title as a formula
  const text = (v: string) => (/^[=+@-]/.test(v) ? `'${v}` : v);
  const cell = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const rows = [['التاريخ', 'البيان', 'التصنيف', 'المبلغ', 'العملة', 'الحالة', 'رقم العملية'], ...list.map((t) => [t.at, text(t.title), categories[t.cat].label, t.amount.toFixed(2), curLabel[t.cur], statusLabel[t.status], t.ref])];
  const url = URL.createObjectURL(new Blob(['\uFEFF' + rows.map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'sarraf-statement.csv';
  a.click();
  URL.revokeObjectURL(url);
}
export default function Sarraf() {
  const { page, param, go, href } = useRoute('sarraf', pages, 'home');
  const [tx, setTx] = usePersisted<Tx[]>('sarraf:tx2', seedTx);
  const [payees, setPayees] = usePersisted<Payee[]>('sarraf:payees2', seedPayees);
  const [bills, setBills] = usePersisted<Bill[]>('sarraf:bills2', seedBills);
  const [budget, setBudget] = usePersisted('sarraf:budget2', seedBudget);
  const [cards, setCards] = usePersisted('sarraf:cards2', seedCards);
  const [profile, setProfile] = usePersisted<Profile>('sarraf:profile', seedProfile);
  const [hide, setHide] = usePersisted('sarraf:hide', false);
  const [dialog, setDialog] = useState<null | 'exchange' | 'receive' | 'entry'>(null);
  const [billForm, setBillForm] = useState<Bill | null>(null);
  const [undo, setUndo] = useState<{ text: string; run: () => void } | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [toast, show] = useToast();
  useTitle(`${pageTitle[page]} · صرّاف`);
  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => setUndo(null), 7000);
    return () => clearTimeout(timer);
  }, [undo]);

  // drop the seeded records and keep what the visitor added
  useStartBlank(() => {
    const seededTx = new Set(seedTx.map((t) => t.id));
    const seededPayees = new Set(seedPayees.map((p) => p.id));
    const seededBills = new Set(seedBills.map((b) => b.id));
    const kept = tx.filter((t) => !seededTx.has(t.id));
    // untouched opening balances are seeded too: zero them, but never leave the kept records below zero
    const floor = (cur: Cur) => Math.max(0, -Math.round(kept.filter((t) => t.cur === cur && t.status !== 'failed').reduce((a, t) => a + t.amount, 0) * 100) / 100);
    setTx(kept);
    setPayees((all) => all.filter((p) => !seededPayees.has(p.id)));
    setBills((all) => all.filter((b) => !seededBills.has(b.id)));
    setProfile((p) => (p.openSyp === seedProfile.openSyp && p.openUsd === seedProfile.openUsd ? { ...p, openSyp: floor('SYP'), openUsd: floor('USD') } : p));
    setUndo(null);
    setDraft(null);
    setDialog(null);
    setBillForm(null);
    go('home');
  });

  const rate = profile.rate;
  const balance = useMemo(() => {
    const b: Record<Cur, number> = { SYP: profile.openSyp, USD: profile.openUsd };
    for (const t of tx) if (t.status !== 'failed') b[t.cur] += t.amount;
    return { SYP: Math.round(b.SYP * 100) / 100, USD: Math.round(b.USD * 100) / 100 };
  }, [tx, profile]);
  const sorted = useMemo(() => tx.slice().sort((a, b) => b.at.localeCompare(a.at)), [tx]);
  const copy = (text: string, done: string) => {
    if (!navigator.clipboard) return show('تعذر النسخ من هذا المتصفح', 'err');
    navigator.clipboard.writeText(text).then(
      () => show(done),
      () => show('تعذر النسخ، حدد النص وانسخه يدوياً', 'err'),
    );
  };

  // rolling 30 days, so the figures are not empty at the start of a month
  const recent = tx.filter((t) => !t.xch && t.status !== 'failed' && daysBetween(t.at, t0) < 30);
  const monthSpend: Record<string, number> = {};
  for (const t of recent) if (t.amount < 0) monthSpend[t.cat] = (monthSpend[t.cat] ?? 0) - toSyp(t, rate);
  const totalSpend = Object.values(monthSpend).reduce((a, b) => a + b, 0);
  const income = recent.filter((t) => t.amount > 0).reduce((a, t) => a + toSyp(t, rate), 0);

  const payBill = (b: Bill) => {
    if (cards.SYP.frozen) return show('بطاقة الليرة مجمّدة، فعّلها من البطاقات', 'err');
    if (!cards.SYP.online) return show('الدفع عبر الإنترنت متوقف على بطاقة الليرة، فعّله من البطاقات', 'err');
    if (balance.SYP < b.amount) return show(shortBalance(balance.SYP, b.amount, 'SYP'), 'err');
    const over = limitError(tx, cards, 'SYP', b.amount);
    if (over) return show(over, 'err');
    const id = uid();
    setTx((all) => [{ id, title: `تسديد ${b.name}${b.sub ? ` · ${b.sub}` : ''}`, amount: -b.amount, cur: 'SYP', cat: 'bills', at: todayIso(), ref: makeRef(t0), status: 'done' }, ...all]);
    setBills((all) => all.map((x) => (x.id === b.id ? { ...x, paidAt: todayIso(), due: addDays(x.due, 30) } : x)));
    setUndo({
      text: `سُدّدت فاتورة ${b.name}`,
      run: () => {
        setTx((all) => all.filter((t) => t.id !== id));
        setBills((all) => all.map((x) => (x.id === b.id ? b : x)));
      },
    });
  };
  const deleteBill = (b: Bill) => {
    setBills((all) => all.filter((x) => x.id !== b.id));
    setUndo({ text: `حُذفت فاتورة ${b.name}`, run: () => setBills((all) => [...all, b]) });
  };
  const isPaid = (b: Bill) => !!b.paidAt && daysBetween(b.paidAt, t0) <= 20;
  const dueSoon = bills.filter((b) => !isPaid(b) && daysBetween(t0, b.due) <= 3);
  const mask = (v: string) => (hide ? '••••••' : v);

  // plain props and render helpers, so links and buttons are not remounted (and keep focus) on every render
  const linkTo = (to: Page, p?: string) => ({
    to: href(to, p),
    go: () => {
      if (to === 'send') setDraft(null);
      go(to, p);
    },
    current: page === to || (to === 'activity' && page === 'tx'),
  });
  const nav: { id: Page; label: string; count?: number }[] = [
    { id: 'home', label: 'الرئيسية' },
    { id: 'send', label: 'تحويل' },
    { id: 'cards', label: 'البطاقات' },
    { id: 'activity', label: 'الحركات' },
    { id: 'bills', label: 'الفواتير', count: dueSoon.length },
    { id: 'budget', label: 'الميزانية' },
  ];

  const txRow = (t: Tx) => (
    <tr key={t.id}>
      <td className={w.titleCell}>
        <Link {...linkTo('tx', t.id)} className={w.rowLink}>
          {t.title}
        </Link>
        <span className={w.phoneSub}>
          {shortDate(t.at)} · {categories[t.cat].label}
        </span>
        {t.status !== 'done' && <span className={`${w.status} ${statusClass[t.status]}`}>{statusLabel[t.status]}</span>}
      </td>
      <td className={w.wide}>{shortDate(t.at)}</td>
      <td className={w.wide}>{categories[t.cat].label}</td>
      <td className={`${w.amt} ${t.amount > 0 ? w.ok : ''}`}>
        <span className={w.num}>{mask(signed(t))}</span>
      </td>
    </tr>
  );

  const top = (title: string, back?: Page, children?: ReactNode) => (
    <div className={w.top}>
      <div className={w.row}>
        {back && (
          <Link {...linkTo(back)} className={w.textBtn}>
            رجوع
          </Link>
        )}
        <h1>{title}</h1>
      </div>
      {children}
    </div>
  );

  const unpaid = bills.filter((b) => !isPaid(b));
  const budgetTotal = Object.values(budget).reduce((a, b) => a + b, 0);

  return (
    <div className={w.theme}>
      <header className={w.header}>
        <div className={w.headRow}>
          <span className={w.brand}>صرّاف</span>
          <Link {...linkTo('ledger')} className={w.account}>
            {profile.name}
          </Link>
        </div>
        <nav aria-label="أقسام المحفظة">
          {nav.map((n) => (
            <Link key={n.id} {...linkTo(n.id)}>
              {n.label}
              {!!n.count && <em>{n.count}</em>}
            </Link>
          ))}
        </nav>
      </header>

      <main className={w.main}>
        <div className={w.inner} key={page + param}>
          {page === 'home' && (
            <>
              <h1 className={w.srOnly}>الرئيسية</h1>
              <section className={w.balanceLine} aria-label="الرصيد">
                <div>
                  <span className={w.muted}>الرصيد الكلي</span>
                  <strong className={w.balance}>
                    <span className={w.num}>{mask(money(balance.SYP + balance.USD * rate, 'SYP'))}</span>
                  </strong>
                </div>
                <p>
                  <span className={w.num}>{mask(money(balance.SYP, 'SYP'))}</span> و <span className={w.num}>{mask(money(balance.USD, 'USD'))}</span>، سعر الدولار <span className={w.num}>{fmt(rate, 2)}</span> ل.س
                  <br />
                  <span className={w.muted}>
                    رصيد افتتاحي <span className={w.num}>{mask(money(profile.openSyp, 'SYP'))}</span> و <span className={w.num}>{mask(money(profile.openUsd, 'USD'))}</span>
                  </span>
                </p>
                <button type="button" className={w.textBtn} onClick={() => setHide(!hide)}>
                  {hide ? 'إظهار المبالغ' : 'إخفاء المبالغ'}
                </button>
              </section>
              <div className={w.transferRow}>
                <TransferBar
                  payees={payees}
                  onGo={(d) => {
                    setDraft(d);
                    go('send');
                  }}
                />
                <div className={w.row}>
                  <button type="button" className={w.textBtn} onClick={() => setDialog('receive')}>
                    استلام
                  </button>
                  <button type="button" className={w.textBtn} onClick={() => setDialog('exchange')}>
                    تصريف
                  </button>
                  <button type="button" className={w.textBtn} onClick={() => setDialog('entry')}>
                    تسجيل حركة
                  </button>
                </div>
              </div>
              {dueSoon.length > 0 && (
                <p className={w.dueLine}>
                  <span>
                    <b>فواتير تستحق قريباً:</b> {dueSoon.map((b) => `${b.name} (${dueText(daysBetween(t0, b.due))})`).join('، ')}
                  </span>
                  <Link {...linkTo('bills')} className={w.textBtn}>
                    سدّد
                  </Link>
                </p>
              )}
              <section>
                <div className={w.sectionHead}>
                  <h2>آخر الحركات</h2>
                  <Link {...linkTo('activity')} className={w.textBtn}>
                    عرض الكل
                  </Link>
                </div>
                {sorted.length === 0 ? (
                  <p className={w.empty}>سجّل أول مصروف</p>
                ) : (
                  <div className={w.tableWrap}>
                    <table className={w.table}>
                      <TxHead />
                      <tbody>{sorted.slice(0, 7).map(txRow)}</tbody>
                      <tfoot>
                        <tr>
                          <td colSpan={4}>
                            <div className={w.footLine}>
                              <span>
                                دخل آخر 30 يوماً <b className={`${w.num} ${w.ok}`}>{mask(`+${money(income, 'SYP')}`)}</b>
                              </span>
                              <span>
                                إنفاق آخر 30 يوماً <b className={w.num}>{mask(`−${money(totalSpend, 'SYP')}`)}</b>
                              </span>
                            </div>
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}
              </section>
            </>
          )}

          {page === 'send' && (
            <>
              {top('حوالة', 'home')}
              <SendMoney
                key={JSON.stringify(draft)}
                draft={draft}
                payees={payees}
                balance={balance}
                cards={cards}
                tx={tx}
                rate={rate}
                onEditPayee={(p) => setPayees((all) => all.map((x) => (x.id === p.id ? p : x)))}
                onDeletePayee={(p) => {
                  setPayees((all) => all.filter((x) => x.id !== p.id));
                  setUndo({ text: `حُذف المستفيد ${p.name}`, run: () => setPayees((all) => [...all, p]) });
                }}
                onAddPayee={(p) => setPayees((all) => [p, ...all])}
                onSend={(p, amount, cur, note) => {
                  const id = uid();
                  setTx((all) => [{ id, title: note || `حوالة إلى ${p.name}`, amount: -amount, cur, cat: p.cat, at: todayIso(), ref: makeRef(t0), status: 'done' }, ...all]);
                  show(`حُوّل ${money(amount, cur)} إلى ${p.name}`);
                  setDraft(null);
                  go('tx', id);
                }}
                err={(m) => show(m, 'err')}
              />
            </>
          )}

          {page === 'cards' && (
            <>
              {top('بطاقاتي')}
              <div className={w.tableWrap}>
                <table className={`${w.table} ${w.stacked}`}>
                  <thead>
                    <tr>
                      <th>العملة</th>
                      <th>رقم البطاقة</th>
                      <th>الرصيد</th>
                      <th>تجميد</th>
                      <th>الدفع عبر الإنترنت</th>
                      <th>حد الإنفاق خلال 30 يوماً</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(['SYP', 'USD'] as Cur[]).map((c) => {
                      const st = cards[c];
                      const set = (patch: Partial<CardState>) => setCards({ ...cards, [c]: { ...st, ...patch } });
                      return (
                        <tr key={c}>
                          <td data-l="العملة">
                            <b>{curName[c]}</b>
                            {st.frozen && <span className={`${w.status} ${w.bad}`}>مجمّدة</span>}
                          </td>
                          <td data-l="رقم البطاقة">
                            <span className={w.num}>•••• {cardLast4[c]}</span>
                          </td>
                          <td data-l="الرصيد" className={w.amt}>
                            <span className={w.num}>{mask(money(balance[c], c))}</span>
                          </td>
                          <td data-l="تجميد">
                            <button type="button" className={w.toggle} role="switch" aria-checked={st.frozen} aria-label={`تجميد بطاقة ${curName[c]}`} onClick={() => (set({ frozen: !st.frozen }), show(st.frozen ? 'أُعيد تفعيل البطاقة' : 'جُمّدت البطاقة'))} />
                          </td>
                          <td data-l="الدفع عبر الإنترنت">
                            <button type="button" className={w.toggle} role="switch" aria-checked={st.online} aria-label={`الدفع عبر الإنترنت لبطاقة ${curName[c]}`} onClick={() => set({ online: !st.online })} />
                          </td>
                          <td data-l="حد الإنفاق خلال 30 يوماً">
                            <div className={w.limit}>
                              <span className={w.num}>{money(st.limit, c)}</span>
                              <input
                                type="range"
                                aria-label={`حد الإنفاق لبطاقة ${curName[c]}`}
                                min={c === 'SYP' ? 1_000 : 50}
                                max={c === 'SYP' ? 100_000 : 2000}
                                step={c === 'SYP' ? 1_000 : 50}
                                value={st.limit}
                                onChange={(e) => set({ limit: Number(e.target.value) })}
                              />
                              <span className={w.muted}>
                                المنفق <span className={w.num}>{mask(money(spent30(tx, c), c))}</span>
                              </span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className={w.note}>التجميد يمنع الحوالة والتسديد والتصريف من البطاقة. تسديد الفواتير يحتاج الدفع عبر الإنترنت على بطاقة الليرة.</p>
            </>
          )}

          {page === 'activity' && (
            <Activity
              tx={sorted}
              rate={rate}
              mask={mask}
              row={txRow}
              top={top('كشف الحساب')}
              onAdd={() => setDialog('entry')}
            />
          )}

          {page === 'tx' &&
            (() => {
              const t = tx.find((x) => x.id === param);
              if (!t) return top('العملية غير موجودة', 'activity');
              const amount = signed(t);
              const day = new Date(t.at).toLocaleDateString('ar-SY-u-nu-latn', { dateStyle: 'full' });
              return (
                <>
                  {top('تفاصيل العملية', 'activity')}
                  <article className={w.receipt}>
                    <div className={w.slip}>
                      <p className={w.payee}>{t.title}</p>
                      <strong className={`${w.balance} ${t.amount > 0 ? w.ok : ''}`}>
                        <span className={w.num}>{mask(amount)}</span>
                      </strong>
                      <span className={`${w.status} ${statusClass[t.status]}`}>{statusLabel[t.status]}</span>
                      <dl>
                        {[
                          ['التاريخ', day],
                          ['التصنيف', categories[t.cat].label],
                          ['البطاقة', `${curName[t.cur]} •••• ${cardLast4[t.cur]}`],
                          ['ما يعادله بالليرة', mask(money(Math.abs(toSyp(t, rate)), 'SYP'))],
                        ].map(([k, v]) => (
                          <div key={k}>
                            <dt>{k}</dt>
                            <dd>{v}</dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                    <div className={w.stub}>
                      <span className={w.muted}>رقم العملية</span>
                      <b className={w.num}>{t.ref}</b>
                      <span className={w.muted}>المبلغ</span>
                      <b className={w.num}>{mask(amount)}</b>
                    </div>
                  </article>
                  <button type="button" className={`${w.btn} ${w.start}`} onClick={() => copy(`إيصال صرّاف\n${t.title}\nالمبلغ: ${amount}\nالتاريخ: ${day}\nالحالة: ${statusLabel[t.status]}\nرقم العملية: ${t.ref}`, 'نُسخ الإيصال')}>
                    نسخ الإيصال
                  </button>
                </>
              );
            })()}

          {page === 'ledger' && (
            <>
              {top('دفتري', 'home')}
              <Ledger
                key={JSON.stringify(profile)}
                profile={profile}
                onSave={(p) => {
                  setProfile(p);
                  show('حُفظت البيانات');
                }}
              />
            </>
          )}

          {page === 'bills' && (
            <>
              {top(
                'الفواتير',
                undefined,
                <button type="button" className={w.btn} onClick={() => setBillForm({ id: '', name: '', provider: '', sub: '', amount: 0, due: addDays(t0, 30) })}>
                  إضافة فاتورة
                </button>,
              )}
              {bills.length === 0 ? (
                <p className={w.empty}>لا فواتير مسجلة.</p>
              ) : (
                <div className={w.tableWrap}>
                  <table className={`${w.table} ${w.stacked}`}>
                    <thead>
                      <tr>
                        <th>الفاتورة</th>
                        <th>الجهة</th>
                        <th>الاستحقاق</th>
                        <th className={w.amt}>المبلغ</th>
                        <th>
                          <span className={w.srOnly}>إجراءات</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {bills
                        .slice()
                        .sort((a, b) => a.due.localeCompare(b.due))
                        .map((b) => {
                          const paid = isPaid(b);
                          const left = daysBetween(t0, b.due);
                          return (
                            <tr key={b.id}>
                              <td data-l="الفاتورة">
                                <b>{b.name}</b>
                                <span className={w.sub}>{b.sub}</span>
                              </td>
                              <td data-l="الجهة">{b.provider || '·'}</td>
                              <td data-l="الاستحقاق">
                                {shortDate(b.due)}
                                <span className={`${w.status} ${paid ? w.ok : left <= 3 ? w.bad : w.warn}`}>{paid ? 'مسدّدة' : dueText(left)}</span>
                              </td>
                              <td data-l="المبلغ" className={w.amt}>
                                <span className={w.num}>{money(b.amount, 'SYP')}</span>
                              </td>
                              <td>
                                <div className={w.actionsCell}>
                                  <button type="button" className={w.primary} disabled={paid} onClick={() => payBill(b)}>
                                    سدّد
                                  </button>
                                  <button type="button" className={w.textBtn} onClick={() => setBillForm(b)}>
                                    تعديل
                                  </button>
                                  <button type="button" className={w.textBtn} onClick={() => deleteBill(b)}>
                                    حذف
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                    <tfoot>
                      <tr>
                        <td colSpan={5}>
                          <div className={w.footLine}>
                            <span>
                              غير المسدّد <b className={w.num}>{money(unpaid.reduce((a, b) => a + b.amount, 0), 'SYP')}</b>
                            </span>
                            <span>{unpaid.length ? arCount(unpaid.length, 'فاتورة واحدة', 'فاتورتان', 'فواتير', 'فاتورة') : 'كل الفواتير مسدّدة'}</span>
                          </div>
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </>
          )}

          {page === 'budget' && (
            <>
              {top('الميزانية')}
              <p className={w.note}>الإنفاق خلال آخر 30 يوماً مقارنة بالحد الذي تضعه لكل تصنيف.</p>
              <div className={w.tableWrap}>
                <table className={`${w.table} ${w.stacked}`}>
                  <thead>
                    <tr>
                      <th>التصنيف</th>
                      <th>المنفق</th>
                      <th>الحد (ل.س)</th>
                      <th>المتبقي</th>
                      <th>النسبة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(Object.keys(budget) as (keyof typeof budget)[]).map((c) => {
                      const spent = monthSpend[c] ?? 0;
                      const left = budget[c] - spent;
                      const pct = (spent / Math.max(1, budget[c])) * 100;
                      return (
                        <tr key={c}>
                          <td data-l="التصنيف">
                            <b>{categories[c].label}</b>
                          </td>
                          <td data-l="المنفق">
                            <span className={w.num}>{mask(money(spent, 'SYP'))}</span>
                          </td>
                          <td data-l="الحد (ل.س)">
                            <input
                              className={`${w.input} ${w.limitInput}`}
                              dir="ltr"
                              type="number"
                              min={0}
                              step={100}
                              aria-label={`حد ${categories[c].label}`}
                              value={budget[c]}
                              onChange={(e) => setBudget({ ...budget, [c]: Math.max(0, Number(e.target.value) || 0) })}
                            />
                          </td>
                          <td data-l="المتبقي" className={left < 0 ? w.bad : undefined}>
                            <span className={w.num}>{mask(money(Math.abs(left), 'SYP'))}</span>
                            {left < 0 && <span className={w.sub}>تجاوزت الحد</span>}
                          </td>
                          <td data-l="النسبة" className={w.barCell}>
                            <Bar value={pct} color={pct > 100 ? 'var(--danger)' : pct > 80 ? 'var(--warn)' : 'var(--brand-deep)'} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colSpan={5}>
                        <div className={w.footLine}>
                          <span>
                            المنفق <b className={w.num}>{mask(money(totalSpend, 'SYP'))}</b>
                          </span>
                          <span>
                            مجموع الحدود <b className={w.num}>{money(budgetTotal, 'SYP')}</b>
                          </span>
                          <span>
                            {totalSpend > budgetTotal ? 'التجاوز' : 'المتبقي'} <b className={w.num}>{mask(money(Math.abs(budgetTotal - totalSpend), 'SYP'))}</b>
                          </span>
                        </div>
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </>
          )}
        </div>
      </main>

      {dialog === 'exchange' && (
        <Exchange
          balance={balance}
          rate={rate}
          onClose={() => setDialog(null)}
          onDone={(from, amount) => {
            if (cards[from].frozen) return show(`بطاقة ${from === 'SYP' ? 'الليرة' : 'الدولار'} مجمّدة، فعّلها من البطاقات`, 'err');
            const to: Cur = from === 'SYP' ? 'USD' : 'SYP';
            const got = Math.floor((from === 'SYP' ? amount / rate : amount * rate) * 100) / 100;
            const base = { cat: 'other', at: todayIso(), status: 'done', xch: true } as const;
            setTx((all) => [
              { ...base, id: uid(), ref: makeRef(t0), title: `تصريف إلى ${to === 'USD' ? 'الدولار' : 'الليرة'}`, amount: got, cur: to },
              { ...base, id: uid(), ref: makeRef(t0), title: `تصريف من ${from === 'USD' ? 'الدولار' : 'الليرة'}`, amount: -amount, cur: from },
              ...all,
            ]);
            setDialog(null);
            show('صُرّف المبلغ');
          }}
        />
      )}
      {dialog === 'receive' && (
        <Dialog title="استلام حوالة" onClose={() => setDialog(null)}>
          <div className={w.stack}>
            <p>رقم المحفظة</p>
            <b className={`${w.num} ${w.wallet}`}>{WALLET}</b>
            <button className={w.primary} onClick={() => copy(WALLET.replace(/ /g, ''), 'نُسخ الرقم')}>
              انسخ
            </button>
            <button className={w.btn} onClick={() => setDialog(null)}>
              إغلاق
            </button>
          </div>
        </Dialog>
      )}
      {dialog === 'entry' && (
        <Entry
          onClose={() => setDialog(null)}
          onSave={(e) => {
            setTx((all) => [{ ...e, id: uid(), ref: makeRef(e.at), status: 'done' }, ...all]);
            setDialog(null);
            show('سُجّلت الحركة');
          }}
        />
      )}
      {billForm && (
        <BillForm
          bill={billForm}
          onClose={() => setBillForm(null)}
          onSave={(b) => {
            setBills((all) => (b.id ? all.map((x) => (x.id === b.id ? b : x)) : [...all, { ...b, id: uid() }]));
            setBillForm(null);
            show('حُفظت الفاتورة');
          }}
        />
      )}
      {undo && (
        <div className={w.undo} role="status">
          <span>{undo.text}</span>
          <button
            type="button"
            onClick={() => {
              undo.run();
              setUndo(null);
            }}
          >
            تراجع
          </button>
        </div>
      )}
      <div className={toast?.tone === 'err' ? w.toastErr : w.toastOk}>
        <Toast toast={toast} />
      </div>
    </div>
  );
}

interface Draft {
  to: string;
  amount: string;
  cur: Cur;
}

function TransferBar({ payees, onGo }: { payees: Payee[]; onGo: (d: Draft) => void }) {
  const [to, setTo] = useState(payees[0]?.id ?? 'new');
  const [amount, setAmount] = useState('');
  const [cur, setCur] = useState<Cur>('SYP');
  return (
    <form
      className={w.transfer}
      onSubmit={(e) => {
        e.preventDefault();
        onGo({ to, amount, cur });
      }}
    >
      <label className={w.field}>
        <span>حوالة إلى</span>
        <select className={w.input} value={to} onChange={(e) => setTo(e.target.value)}>
          {payees.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
          <option value="new">مستفيد جديد</option>
        </select>
      </label>
      <label className={w.field}>
        <span>المبلغ</span>
        <input className={w.input} dir="ltr" inputMode="decimal" placeholder="0.00" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} />
      </label>
      <label className={w.field}>
        <span>العملة</span>
        <select className={w.input} value={cur} onChange={(e) => setCur(e.target.value as Cur)}>
          <option value="SYP">ل.س</option>
          <option value="USD">$</option>
        </select>
      </label>
      <button className={w.primary}>متابعة</button>
    </form>
  );
}

function TxHead() {
  return (
    <thead>
      <tr>
        <th>البيان</th>
        <th className={w.wide}>التاريخ</th>
        <th className={w.wide}>التصنيف</th>
        <th className={w.amt}>المبلغ</th>
      </tr>
    </thead>
  );
}

function Activity({ tx, rate, mask, row, top, onAdd }: { tx: Tx[]; rate: number; mask: (v: string) => string; row: (t: Tx) => ReactNode; top: ReactNode; onAdd: () => void }) {
  const [cat, setCat] = useState<Cat | 'all'>('all');
  const [month, setMonth] = useState('all');
  const [q, setQ] = useState('');
  const months = [...new Set(tx.map((t) => t.at.slice(0, 7)))].sort().reverse();
  const list = tx.filter((t) => (cat === 'all' || t.cat === cat) && (month === 'all' || t.at.startsWith(month)) && (!q || t.title.includes(q) || t.ref.includes(q)));
  const counted = list.filter((t) => !t.xch && t.status !== 'failed');
  const inSum = counted.reduce((a, t) => (t.amount > 0 ? a + toSyp(t, rate) : a), 0);
  const outSum = counted.reduce((a, t) => (t.amount < 0 ? a - toSyp(t, rate) : a), 0);
  const groups = list.reduce<Record<string, Tx[]>>((acc, t) => ((acc[t.at] ??= []).push(t), acc), {});
  return (
    <>
      {top}
      <div className={w.tools}>
        <input className={`${w.input} ${w.search}`} type="search" aria-label="بحث في الحركات" placeholder="البيان أو رقم العملية" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className={w.input} aria-label="التصنيف" value={cat} onChange={(e) => setCat(e.target.value as Cat | 'all')}>
          <option value="all">كل التصنيفات</option>
          {(Object.keys(categories) as Cat[]).map((c) => (
            <option key={c} value={c}>
              {categories[c].label}
            </option>
          ))}
        </select>
        <select className={w.input} aria-label="الشهر" value={month} onChange={(e) => setMonth(e.target.value)}>
          <option value="all">كل الأشهر</option>
          {months.map((m) => (
            <option key={m} value={m}>
              {monthName(Number(m.slice(5)) - 1)} {m.slice(0, 4)}
            </option>
          ))}
        </select>
        <button type="button" className={w.btn} disabled={list.length === 0} onClick={() => downloadCsv(list)}>
          تصدير CSV
        </button>
        <button type="button" className={w.primary} onClick={onAdd}>
          تسجيل حركة
        </button>
      </div>
      {list.length === 0 ? (
        <div className={w.empty}>
          <p>{tx.length === 0 ? 'سجّل أول مصروف' : 'لا توجد حركات بهذا البحث'}</p>
          {tx.length > 0 && (
            <button
              type="button"
              className={w.btn}
              onClick={() => {
                setQ('');
                setCat('all');
                setMonth('all');
              }}
            >
              مسح البحث
            </button>
          )}
        </div>
      ) : (
        <div className={w.tableWrap}>
          <table className={w.table}>
            <TxHead />
            {Object.entries(groups).map(([day, items]) => (
              <tbody key={day}>
                <tr className={w.dayRow}>
                  <th colSpan={4} scope="rowgroup">
                    {longDay(day)}
                  </th>
                </tr>
                {items.map(row)}
              </tbody>
            ))}
            <tfoot>
              <tr>
                <td colSpan={4}>
                  <div className={w.footLine}>
                    <span>{arCount(list.length, 'عملية واحدة', 'عمليتان', 'عمليات', 'عملية')}</span>
                    {[
                      { k: 'وارد', v: inSum },
                      { k: 'صادر', v: outSum },
                      { k: 'الصافي', v: inSum - outSum },
                    ].map(({ k, v }) => (
                      <span key={k}>
                        {k} <b className={w.num}>{mask(money(v, 'SYP'))}</b>
                      </span>
                    ))}
                  </div>
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </>
  );
}

function Entry({ onClose, onSave }: { onClose: () => void; onSave: (e: Pick<Tx, 'title' | 'amount' | 'cur' | 'cat' | 'at'>) => void }) {
  const [kind, setKind] = useState<'out' | 'in'>('out');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [cur, setCur] = useState<Cur>('SYP');
  const [cat, setCat] = useState<Cat>('food');
  const [at, setAt] = useState(t0);
  const [error, setError] = useState('');
  return (
    <Dialog title="تسجيل حركة" onClose={onClose}>
      <form
        className={w.stack}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          const v = Math.round(Number(amount) * 100) / 100;
          if (!(v > 0)) return setError('أدخل مبلغاً أكبر من صفر');
          if (!at || at > t0) return setError('اختر تاريخاً لا يتجاوز اليوم');
          const c: Cat = kind === 'in' ? 'income' : cat;
          onSave({ title: title.trim() || categories[c].label, amount: kind === 'in' ? v : -v, cur, cat: c, at });
        }}
      >
        <div className={w.seg}>
          <button type="button" aria-pressed={kind === 'out'} onClick={() => setKind('out')}>
            مصروف
          </button>
          <button type="button" aria-pressed={kind === 'in'} onClick={() => setKind('in')}>
            دخل
          </button>
        </div>
        <label className={w.field}>
          <span>المبلغ</span>
          <input className={w.input} dir="ltr" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} />
        </label>
        <label className={w.field}>
          <span>العملة</span>
          <select className={w.input} value={cur} onChange={(e) => setCur(e.target.value as Cur)}>
            <option value="SYP">ل.س</option>
            <option value="USD">$</option>
          </select>
        </label>
        {kind === 'out' && (
          <label className={w.field}>
            <span>التصنيف</span>
            <select className={w.input} value={cat} onChange={(e) => setCat(e.target.value as Cat)}>
              {(Object.keys(categories) as Cat[])
                .filter((c) => c !== 'income')
                .map((c) => (
                  <option key={c} value={c}>
                    {categories[c].label}
                  </option>
                ))}
            </select>
          </label>
        )}
        <label className={w.field}>
          <span>البيان</span>
          <input className={w.input} value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className={w.field}>
          <span>التاريخ</span>
          <input className={w.input} type="date" max={t0} value={at} onChange={(e) => setAt(e.target.value)} />
        </label>
        {error && <p className={w.error} role="alert">{error}</p>}
        <button className={w.primary}>سجّل</button>
      </form>
    </Dialog>
  );
}

function BillForm({ bill, onClose, onSave }: { bill: Bill; onClose: () => void; onSave: (b: Bill) => void }) {
  const [name, setName] = useState(bill.name);
  const [sub, setSub] = useState(bill.sub);
  const [amount, setAmount] = useState(bill.amount ? String(bill.amount) : '');
  const [due, setDue] = useState(bill.due);
  const [error, setError] = useState('');
  return (
    <Dialog title={bill.id ? 'تعديل فاتورة' : 'إضافة فاتورة'} onClose={onClose}>
      <form
        className={w.stack}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          const v = Math.round(Number(amount) * 100) / 100;
          if (name.trim().length < 2) return setError('أدخل اسم الفاتورة');
          if (!(v > 0)) return setError('أدخل مبلغاً أكبر من صفر');
          if (!due) return setError('اختر تاريخ الاستحقاق');
          onSave({ ...bill, name: name.trim(), sub: sub.trim(), amount: v, due });
        }}
      >
        <label className={w.field}>
          <span>الاسم</span>
          <input className={w.input} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className={w.field}>
          <span>رقم المشترك أو العداد</span>
          <input className={w.input} value={sub} onChange={(e) => setSub(e.target.value)} />
        </label>
        <label className={w.field}>
          <span>المبلغ (ل.س)</span>
          <input className={w.input} dir="ltr" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} />
        </label>
        <label className={w.field}>
          <span>تاريخ الاستحقاق</span>
          <input className={w.input} type="date" value={due} onChange={(e) => setDue(e.target.value)} />
        </label>
        {error && <p className={w.error} role="alert">{error}</p>}
        <button className={w.primary}>حفظ</button>
      </form>
    </Dialog>
  );
}

function Ledger({ profile, onSave }: { profile: Profile; onSave: (p: Profile) => void }) {
  const [name, setName] = useState(profile.name);
  const [syp, setSyp] = useState(String(profile.openSyp));
  const [usd, setUsd] = useState(String(profile.openUsd));
  const [rate, setRate] = useState(String(profile.rate));
  const [error, setError] = useState('');
  const read = (): Profile | null => {
    const p = { name: name.trim(), openSyp: Number(syp), openUsd: Number(usd), rate: Number(rate) };
    const msg = !p.name ? 'أدخل الاسم' : !(p.openSyp >= 0 && p.openUsd >= 0) ? 'الأرصدة أرقام من صفر فما فوق' : !(p.rate > 0) ? 'سعر الصرف أكبر من صفر' : '';
    setError(msg);
    return msg ? null : p;
  };
  const field = (label: string, value: string, set: (v: string) => void, numeric = true) => (
    <label className={w.field}>
      <span>{label}</span>
      <input className={w.input} dir={numeric ? 'ltr' : undefined} inputMode={numeric ? 'decimal' : undefined} value={value} onChange={(e) => set(numeric ? e.target.value.replace(/[^\d.]/g, '') : e.target.value)} />
    </label>
  );
  return (
    <>
      <form
        className={`${w.ledger} ${w.stack}`}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          const p = read();
          if (p) onSave(p);
        }}
      >
        {field('الاسم', name, setName, false)}
        {field('رصيد الليرة الافتتاحي (ل.س)', syp, setSyp)}
        {field('رصيد الدولار الافتتاحي ($)', usd, setUsd)}
        {field('سعر الصرف (ل.س لكل دولار)', rate, setRate)}
        {error && <p className={w.error} role="alert">{error}</p>}
        <button className={w.primary}>حفظ</button>
      </form>
    </>
  );
}

function SendMoney({
  draft,
  payees,
  balance,
  cards,
  tx,
  rate,
  onSend,
  onAddPayee,
  onEditPayee,
  onDeletePayee,
  err,
}: {
  draft: Draft | null;
  payees: Payee[];
  balance: Record<Cur, number>;
  cards: Record<Cur, CardState>;
  tx: Tx[];
  rate: number;
  onEditPayee: (p: Payee) => void;
  onDeletePayee: (p: Payee) => void;
  onSend: (p: Payee, amount: number, cur: Cur, note: string) => void;
  onAddPayee: (p: Payee) => void;
  err: (m: string) => void;
}) {
  const [payeeId, setPayeeId] = useState(draft?.to ?? payees[0]?.id ?? 'new');
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [amount, setAmount] = useState(draft?.amount ?? '');
  const [cur, setCur] = useState<Cur>(draft?.cur ?? 'SYP');
  const [note, setNote] = useState('');
  const [confirming, setConfirming] = useState<{ code: string; typed: string } | null>(null);
  const [editing, setEditing] = useState<Payee | null>(null);
  const isNew = payeeId === 'new';
  const value = Number(amount);
  const phoneOk = /^09\d{8}$/.test(phone.replace(/\s/g, ''));
  const large = (cur === 'SYP' ? value : value * rate) >= LARGE_SYP;

  const resolvePayee = (): Payee | null => {
    if (!isNew) return payees.find((p) => p.id === payeeId) ?? null;
    if (!phoneOk || name.trim().length < 2) return null;
    return { id: uid(), name: name.trim(), phone: phone.replace(/\s/g, ''), cat: 'other' };
  };
  const finish = () => {
    const p = resolvePayee()!;
    if (isNew) onAddPayee(p);
    onSend(p, value, cur, note.trim());
  };
  const submit = () => {
    const p = resolvePayee();
    if (!p) return err(isNew ? 'أدخل الاسم ورقم خلوي من 10 خانات يبدأ بـ09' : 'اختر مستفيداً');
    if (cards[cur].frozen) return err('بطاقة هذه العملة مجمّدة، فعّلها من البطاقات');
    if (!(value > 0)) return err('أدخل مبلغاً صحيحاً');
    if (value > balance[cur]) return err(shortBalance(balance[cur], value, cur));
    const over = limitError(tx, cards, cur, value);
    if (over) return err(over);
    if (large) return setConfirming({ code: String(1000 + Math.floor(Math.random() * 9000)), typed: '' });
    finish();
  };

  return (
    <>
      <form
        className={w.sendForm}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <fieldset className={w.payees}>
          <legend>المستفيد</legend>
          {payees.map((p) => (
            <label key={p.id} className={w.payeeRow}>
              <input type="radio" name="payee" checked={payeeId === p.id} onChange={() => setPayeeId(p.id)} />
              <b>{p.name}</b>
              {p.phone !== p.name && (
                <span>
                  {p.phone.startsWith('حساب ') && 'حساب '}
                  <span className={w.num}>{p.phone.replace('حساب ', '')}</span>
                </span>
              )}
            </label>
          ))}
          <label className={w.payeeRow}>
            <input type="radio" name="payee" checked={isNew} onChange={() => setPayeeId('new')} />
            <b>مستفيد جديد</b>
          </label>
        </fieldset>
        {payees.some((p) => p.id === payeeId) && (
          <div className={w.row}>
            <button type="button" className={w.textBtn} onClick={() => setEditing(payees.find((p) => p.id === payeeId) ?? null)}>
              تعديل المستفيد
            </button>
            <button
              type="button"
              className={w.textBtn}
              onClick={() => {
                const p = payees.find((x) => x.id === payeeId);
                if (p) onDeletePayee(p);
                setPayeeId('new');
              }}
            >
              حذف
            </button>
          </div>
        )}
        {isNew && (
          <div className={w.pair}>
            <label className={w.field}>
              <span>اسم المستفيد</span>
              <input className={w.input} value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label className={w.field}>
              <span>رقم الخلوي</span>
              <input className={w.input} dir="ltr" inputMode="tel" placeholder="09XXXXXXXX" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </label>
          </div>
        )}
        <div className={w.pair}>
          <label className={w.field}>
            <span>المبلغ</span>
            <input className={`${w.input} ${w.amountInput}`} dir="ltr" inputMode="decimal" placeholder="0.00" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} />
          </label>
          <label className={w.field}>
            <span>العملة</span>
            <select className={`${w.input} ${w.amountInput}`} value={cur} onChange={(e) => setCur(e.target.value as Cur)}>
              <option value="SYP">ل.س</option>
              <option value="USD">$</option>
            </select>
          </label>
        </div>
        <p className={w.muted}>
          المتاح <span className={w.num}>{money(balance[cur], cur)}</span>
          {large && ' · سيُطلب رمز تأكيد'}
        </p>
        <label className={w.field}>
          <span>ملاحظة (اختياري)</span>
          <input className={w.input} value={note} onChange={(e) => setNote(e.target.value)} placeholder="مثلاً: إيجار الشهر" />
        </label>
        <button className={w.primary}>حوّل</button>
      </form>
      {editing && (
        <Dialog title="تعديل المستفيد" onClose={() => setEditing(null)}>
          <form
            className={w.stack}
            onSubmit={(e) => {
              e.preventDefault();
              if (editing.name.trim().length < 2 || !editing.phone.trim()) return err('أدخل الاسم ورقم الخلوي أو الحساب');
              onEditPayee({ ...editing, name: editing.name.trim(), phone: editing.phone.trim() });
              setEditing(null);
            }}
          >
            <label className={w.field}>
              <span>الاسم</span>
              <input className={w.input} value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
            </label>
            <label className={w.field}>
              <span>رقم الخلوي أو الحساب</span>
              <input className={w.input} value={editing.phone} onChange={(e) => setEditing({ ...editing, phone: e.target.value })} />
            </label>
            <button className={w.primary}>حفظ</button>
          </form>
        </Dialog>
      )}
      {confirming && (
        <Dialog title="تأكيد التحويل" onClose={() => setConfirming(null)}>
          <form
            className={w.stack}
            onSubmit={(e) => {
              e.preventDefault();
              if (confirming.typed !== confirming.code) return err('الرمز غير صحيح');
              setConfirming(null);
              finish();
            }}
          >
            <p>
              تحويل <b className={w.num}>{money(value, cur)}</b> إلى <b>{resolvePayee()?.name}</b>.
            </p>
            <p className={w.small} style={{ color: 'var(--text-muted)' }}>
              رمز التأكيد: <b className={w.num}>{confirming.code}</b>
            </p>
            <input className={w.input} dir="ltr" inputMode="numeric" maxLength={4} aria-label="رمز التأكيد" placeholder="••••" value={confirming.typed} onChange={(e) => setConfirming({ ...confirming, typed: e.target.value.replace(/\D/g, '') })} />
            <button className={w.primary} disabled={confirming.typed.length !== 4}>
              أكّد وحوّل
            </button>
          </form>
        </Dialog>
      )}
    </>
  );
}

function Exchange({ balance, rate, onClose, onDone }: { balance: Record<Cur, number>; rate: number; onClose: () => void; onDone: (from: Cur, amount: number) => void }) {
  const [from, setFrom] = useState<Cur>('USD');
  const [amount, setAmount] = useState('');
  const v = Math.round(Number(amount) * 100) / 100;
  const got = from === 'SYP' ? v / rate : v * rate;
  const ok = v > 0 && got >= 0.01 && v <= balance[from];
  return (
    <Dialog title="تصريف العملات" onClose={onClose}>
      <div className={w.stack}>
        <div className={w.seg}>
          <button aria-pressed={from === 'USD'} onClick={() => setFrom('USD')}>
            دولار ← ليرة
          </button>
          <button aria-pressed={from === 'SYP'} onClick={() => setFrom('SYP')}>
            ليرة ← دولار
          </button>
        </div>
        <label className={w.field}>
          <span>
            المبلغ ({curLabel[from]}) · المتاح <span className={w.num}>{money(balance[from], from)}</span>
          </span>
          <input className={w.input} dir="ltr" type="number" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} />
        </label>
        <p style={{ color: 'var(--text-muted)' }}>
          سعر الصرف: <span className={w.num}>1.00 $ = {money(rate, 'SYP')}</span>
        </p>
        <p>
          ستحصل على: <b className={w.num}>{v > 0 ? money(got, from === 'SYP' ? 'USD' : 'SYP') : money(0, from === 'SYP' ? 'USD' : 'SYP')}</b>
        </p>
        {v > balance[from] && <p className={w.error} role="alert">{shortBalance(balance[from], v, from)}</p>}
        <button className={w.primary} disabled={!ok} onClick={() => onDone(from, v)}>
          صرّف
        </button>
      </div>
    </Dialog>
  );
}
