import '@fontsource/almarai/400.css';
import '@fontsource/almarai/700.css';
import '@fontsource/noto-naskh-arabic/400.css';
import '@fontsource/noto-naskh-arabic/700.css';
import { createContext, useContext, useState, type FormEvent, type ReactNode } from 'react';
import { arCount, gDate, sar, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, daysBetween, uid, usePersisted, useRoute, useTitle, useToast, useStartBlank } from '../kit';
import { Dialog, Link, Toast, type Tone } from '../ui';
import x from './mizan.module.css';

/* ───────── البيانات ───────── */
interface Line { id: string; desc: string; qty: string; price: string; rate: 15 | 0; ref?: string; prior?: number }
interface Payment { id: string; date: string; amount: number }
interface Invoice {
  id: string;
  kind: 'invoice' | 'credit';
  no: string | null;
  clientId: string;
  date: string;
  due: string;
  issued: boolean;
  inclusive: boolean;
  lines: Line[];
  payments: Payment[];
  creditOf?: string;
  note: string;
}
interface Expense { id: string; date: string; vendor: string; category: string; amount: number; vatable: boolean }
interface Client { id: string; name: string; city: string; phone: string; vatNo?: string }
interface Seller { name: string; address: string; vatNo: string }

const seedClients: Client[] = [
  { id: 'c1', name: 'مؤسسة سلطان الدوسري للمقاولات', city: 'الرياض', phone: '0551842096', vatNo: '310117254800003' },
  { id: 'c2', name: 'شركة واحة السنابل للتجارة', city: 'جدة', phone: '0504417730', vatNo: '300562918400003' },
  { id: 'c3', name: 'مكتب نورة القحطاني للتصميم', city: 'الدمام', phone: '0567203318' },
  { id: 'c4', name: 'مطاعم ركن الديرة', city: 'بريدة', phone: '0532096641', vatNo: '311208467300003' },
  { id: 'c5', name: 'عيادات فيصل الشهري', city: 'أبها', phone: '0590538274', vatNo: '302874190600003' },
  { id: 'c6', name: 'متجر ريم العتيبي', city: 'الخبر', phone: '' },
  { id: 'c7', name: 'شركة عبدالرحمن بن صالح العجلان وأولاده للتجارة والمقاولات المحدودة', city: 'الرياض', phone: '0556019347', vatNo: '310905533100003' },
];
const seedSeller: Seller = { name: 'مؤسسة الريم للتجهيزات المكتبية', address: 'الرياض، حي الملقا', vatNo: '310482759600003' };
const Book = createContext<{ seller: Seller; clients: Client[] }>({ seller: seedSeller, clients: seedClients });

/** Local calendar date: the UTC date lags behind Riyadh between 00:00 and 03:00. */
const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const categories = ['إيجار', 'رواتب', 'مشتريات بضاعة', 'تسويق', 'نقل وشحن', 'مرافق واتصالات', 'غير مصنّف'];
const UNSORTED = 'غير مصنّف';

const line = (id: string, desc: string, qty: number, price: number, rate: 15 | 0 = 15): Line => ({ id, desc, qty: String(qty), price: String(price), rate });

function seedInvoices(): Invoice[] {
  const t = todayIso();
  let n = 212;
  // paid: 'full', 'none', 'draft', or a fixed partial amount
  const inv = (num: number, clientId: string, ago: number, lines: Line[], paid: 'full' | 'none' | 'draft' | number, after = 11, term = 30): Invoice => {
    const date = addDays(t, -ago);
    const draft = paid === 'draft';
    const base: Invoice = {
      id: `inv-${num}`, kind: 'invoice', no: draft ? null : `INV-${date.slice(0, 4)}-${String(++n).padStart(4, '0')}`,
      clientId, date, due: addDays(date, term), issued: !draft, inclusive: false, lines, payments: [], note: '',
    };
    if (paid === 'full' || typeof paid === 'number') {
      const amount = paid === 'full' ? totals(base).gross : paid;
      base.payments = [{ id: `p-${num}`, date: addDays(date, Math.min(ago, after)), amount }];
    }
    return base;
  };
  return [
    inv(1001, 'c1', 196, [line('a', 'مكتب إداري بأدراج جانبية', 4, 2287.5), line('b', 'تركيب وتجهيز', 1, 900)], 'full', 17, 45),
    inv(1002, 'c2', 158, [line('a', 'كرسي مكتبي ظهر شبكي', 12, 617.25)], 'full', 23),
    inv(1003, 'c4', 122, [line('a', 'رف تخزين معدني 5 طبقات', 8, 412), line('b', 'توصيل داخل بريدة', 1, 265)], 'none', 11, 45),
    inv(1004, 'c3', 97, [line('a', 'طاولة اجتماعات 10 أشخاص', 1, 4785)], 2000, 9, 15),
    inv(1005, 'c5', 76, [line('a', 'خزانة ملفات 4 أدراج', 6, 780), line('b', 'كتيبات إرشادية مطبوعة', 200, 6)], 'none'),
    inv(1006, 'c1', 64, [line('a', 'قاطع زجاجي 120 سم', 5, 1884.5)], 'full', 13),
    inv(1007, 'c6', 47, [line('a', 'كاونتر استقبال خشبي', 1, 6185), line('b', 'مصباح مكتب LED', 10, 143.5)], 'none', 11, 15),
    inv(1008, 'c7', 33, [line('a', 'حبر طابعة ليزر أسود', 30, 86.25)], 'full', 8),
    inv(1009, 'c4', 19, [line('a', 'طاولة خدمة ستانلس', 7, 537)], 1500, 6),
    inv(1010, 'c3', 11, [line('a', 'مخطط توزيع المكاتب', 1, 3450), line('b', 'مكتب بارتفاع قابل للتعديل', 3, 1648.75)], 'none', 11, 45),
    inv(1011, 'c2', 4, [line('a', 'كرسي انتظار معدني', 16, 294.5)], 'none', 11, 15),
    inv(1012, 'c1', 1, [line('a', 'لوحة إعلانات حائطية', 4, 382), line('b', 'تركيب', 1, 200)], 'draft'),
  ];
}

function seedExpenses(): Expense[] {
  const rows: [number, string, string, number, boolean][] = [
    [2, 'مؤسسة السهم السريع للنقل', 'نقل وشحن', 920, true], [5, 'فاتورة الإنترنت والهاتف', UNSORTED, 459.99, true], [6, 'قرطاسية ومياه للمكتب', UNSORTED, 187.35, true],
    [9, 'رواتب الفريق', 'رواتب', 9800, false], [15, 'مستودع الأخشاب', 'مشتريات بضاعة', 7132.3, true], [24, 'مكتب العقار', 'إيجار', 5750, true],
    [31, 'ورشة اللافتات', UNSORTED, 1150, true], [39, 'رواتب الفريق', 'رواتب', 10235, false], [48, 'مستودع الأخشاب', 'مشتريات بضاعة', 4618.4, true],
    [57, 'مؤسسة السهم السريع للنقل', 'نقل وشحن', 687.7, true], [69, 'رواتب الفريق', 'رواتب', 9800, false], [81, 'مكتب العقار', 'إيجار', 5750, true],
    [94, 'إعلانات التواصل الاجتماعي', 'تسويق', 2875, true], [99, 'رواتب الفريق', 'رواتب', 9800, false], [108, 'مستودع الأخشاب', 'مشتريات بضاعة', 6327.15, true],
    [129, 'رواتب الفريق', 'رواتب', 9800, false], [150, 'مكتب العقار', 'إيجار', 5750, true], [171, 'فاتورة الكهرباء', 'مرافق واتصالات', 804.55, true],
  ];
  const t = todayIso();
  return rows.map(([ago, vendor, category, amount, vatable], i) => ({ id: `e${i}`, date: addDays(t, -ago), vendor, category, amount, vatable }));
}

/* ───────── الحساب ───────── */
const round = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const num = (v: string) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
};
const money = (n: number) => (n < -0.004 ? `(${sar(-n, 2)})` : sar(Math.abs(n), 2));

function lineAmounts(l: Line, inclusive: boolean) {
  const r = l.rate / 100;
  const upTo = (qty: number) => {
    const amount = qty * num(l.price);
    return { net: round(inclusive ? amount / (1 + r) : amount), gross: round(inclusive ? amount : amount * (1 + r)) };
  };
  // a partial credit is the difference of two cumulative amounts, so rounding cannot drift across notes
  const before = upTo(l.prior ?? 0);
  const after = upTo((l.prior ?? 0) + num(l.qty));
  const net = round(after.net - before.net);
  const gross = round(after.gross - before.gross);
  return { net, vat: round(gross - net), gross };
}
function totals(inv: Pick<Invoice, 'lines' | 'inclusive'>) {
  return inv.lines.reduce(
    (a, l) => {
      const v = lineAmounts(l, inv.inclusive);
      return { net: round(a.net + v.net), vat: round(a.vat + v.vat), gross: round(a.gross + v.gross) };
    },
    { net: 0, vat: 0, gross: 0 },
  );
}

type Status = 'draft' | 'open' | 'overdue' | 'paid' | 'void' | 'credit';
const statusInfo: Record<Status, { label: string; tone: Tone }> = {
  draft: { label: 'مسودة', tone: 'info' },
  open: { label: 'مستحقة', tone: 'warn' },
  overdue: { label: 'متأخرة', tone: 'bad' },
  paid: { label: 'مدفوعة', tone: 'ok' },
  void: { label: 'ملغاة بإشعار', tone: 'info' },
  credit: { label: 'إشعار دائن', tone: 'info' },
};

function account(inv: Invoice, all: Invoice[]) {
  const total = totals(inv).gross;
  const credited = round(all.filter((c) => c.creditOf === inv.id).reduce((a, c) => a + totals(c).gross, 0));
  const paid = round(inv.payments.reduce((a, p) => a + p.amount, 0));
  const rest = round(total - credited - paid);
  let status: Status = 'open';
  if (inv.kind === 'credit') status = 'credit';
  else if (!inv.issued) status = 'draft';
  else if (credited >= total - 0.009) status = 'void';
  else if (rest <= 0.009) status = 'paid';
  else if (inv.due < todayIso()) status = 'overdue';
  return { total, credited, paid, rest, status, due: status === 'open' || status === 'overdue' ? rest : 0 };
}

const buckets = [
  { label: '0 إلى 30 يوماً', max: 30 },
  { label: '31 إلى 60', max: 60 },
  { label: '61 إلى 90', max: 90 },
  { label: 'أكثر من 90', max: Infinity },
];

const quarterKey = (iso: string) => `${iso.slice(0, 4)}-Q${Math.ceil(Number(iso.slice(5, 7)) / 3)}`;
function recentQuarters() {
  const now = quarterKey(todayIso());
  let y = Number(now.slice(0, 4));
  let q = Number(now.slice(-1));
  return Array.from({ length: 4 }, () => {
    const key = `${y}-Q${q}`;
    q -= 1;
    if (q === 0) {
      q = 4;
      y -= 1;
    }
    return key;
  });
}
const quarterName = (key: string) => `الربع ${['الأول', 'الثاني', 'الثالث', 'الرابع'][Number(key.slice(-1)) - 1]} ${key.slice(0, 4)}`;

const nextNo = (all: Invoice[], prefix: string, date: string) => {
  const last = all.reduce((m, i) => (i.no?.startsWith(prefix) ? Math.max(m, Number(i.no.slice(-4))) : m), 0);
  return `${prefix}-${date.slice(0, 4)}-${String(last + 1).padStart(4, '0')}`;
};
const nameOf = (clients: Client[], id: string) => clients.find((c) => c.id === id)?.name ?? 'بلا عميل';
/** Table cell amount: the unit lives in the column header. */
const amt = (n: number) => {
  const v = Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return n < -0.004 ? `(${v})` : v;
};
const State = ({ tone, children }: { tone: Tone; children: ReactNode }) => <span className={x[tone]}>{children}</span>;
function Blank({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className={x.blank}>
      <p><b>{title}</b></p>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}
const days = (n: number) => arCount(n, 'يوم', 'يومين', 'أيام', n % 100 >= 11 ? 'يوماً' : 'يوم');
const fullDate = (iso: string) => (iso ? gDate(iso, { day: 'numeric', month: 'short', year: 'numeric' }) : 'بلا تاريخ');

/* ───────── المسارات ───────── */
const pages = ['overview', 'invoices', 'invoice', 'expenses', 'vat', 'clients', 'account'] as const;
type Page = (typeof pages)[number];
type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;
type Notify = (text: string, tone?: 'ok' | 'err') => void;
type SetInvoices = (f: (all: Invoice[]) => Invoice[]) => void;
interface Nav { go: Go; href: Href }

const tabs: { id: Page; label: string }[] = [
  { id: 'overview', label: 'الملخص' },
  { id: 'invoices', label: 'الفواتير' },
  { id: 'expenses', label: 'المصروفات' },
  { id: 'vat', label: 'الضريبة' },
  { id: 'clients', label: 'العملاء' },
];
const pageTitle: Record<Page, string> = { overview: 'الملخص', invoices: 'الفواتير', invoice: 'فاتورة', expenses: 'المصروفات', vat: 'الإقرار الضريبي', clients: 'العملاء', account: 'بياناتي' };

function NotFound({ what, to, nav }: { what: string; to: Page; nav: Nav }) {
  return (
    <div className={x.sheet}>
      <h1>{what} غير موجود</h1>
      <Blank title="لا يوجد سجل بهذا الرقم" hint="ربما حُذفت المسودة أو أُعيدت البيانات." action={<Link to={nav.href(to)} go={() => nav.go(to)} className={x.primary}>العودة إلى {pageTitle[to]}</Link>} />
    </div>
  );
}

/* ───────── الملخص ───────── */
function Overview({ invoices, expenses, onNew, nav }: { invoices: Invoice[]; expenses: Expense[]; onNew: () => void; nav: Nav }) {
  const { clients } = useContext(Book);
  const today = todayIso();
  const since = addDays(today, -90);
  const payments = invoices.flatMap((i) => i.payments);
  const collected = round(payments.filter((p) => p.date > since).reduce((a, p) => a + p.amount, 0));
  const spent = round(expenses.filter((e) => e.date > since).reduce((a, e) => a + e.amount, 0));
  const open = invoices
    .map((inv) => ({ inv, a: account(inv, invoices) }))
    .filter((r) => r.a.due > 0)
    .sort((a, b) => a.inv.due.localeCompare(b.inv.due));
  const bucketOf = (date: string) => buckets.findIndex((b) => daysBetween(date, today) <= b.max);
  const sumOf = (list: typeof open) => round(list.reduce((a, r) => a + r.a.due, 0));
  const byClient = [...new Set(open.map((r) => r.inv.clientId))]
    .map((id) => {
      const own = open.filter((r) => r.inv.clientId === id);
      return { id, cells: buckets.map((_, i) => sumOf(own.filter((r) => bucketOf(r.inv.date) === i))), total: sumOf(own) };
    })
    .sort((a, b) => b.total - a.total);

  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(`${today.slice(0, 7)}-15T00:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() - i);
    const key = d.toISOString().slice(0, 7);
    const income = round(payments.filter((p) => p.date.startsWith(key)).reduce((a, p) => a + p.amount, 0));
    const out = round(expenses.filter((e) => e.date.startsWith(key)).reduce((a, e) => a + e.amount, 0));
    return { key, label: gDate(`${key}-15`, { month: 'long', year: 'numeric' }), income, out };
  });
  const net = round(collected - spent);

  return (
    <div className={x.page}>
      <header className={x.head}>
        <h1>الذمم المدينة حسب العميل</h1>
        <span className={x.small}>حتى {fullDate(today)}، الأعمار بالأيام منذ الإصدار</span>
      </header>
      <p>
        صافي النقد لآخر 90 يوماً: <b>{money(net)}</b>. المقبوض {money(collected)} والمصروف {money(spent)}.
      </p>

      {byClient.length === 0 ? (
        invoices.length === 0 ? (
          <Blank title="لا فواتير في الدفتر" action={<button type="button" className={x.primary} onClick={onNew}>أول فاتورة</button>} />
        ) : (
          <Blank title="لا ذمم مفتوحة" />
        )
      ) : (
        <div className={x.scroll}>
          <table className={x.grid}>
            <thead>
              <tr>
                <th scope="col">العميل</th>
                {buckets.map((b) => <th key={b.label} scope="col" className={x.n}>{b.label}</th>)}
                <th scope="col" className={x.n}>الإجمالي (ر.س)</th>
              </tr>
            </thead>
            <tbody>
              {byClient.map((r) => (
                <tr key={r.id}>
                  <th scope="row" className={x.wrap}><Link to={nav.href('clients', r.id)} go={() => nav.go('clients', r.id)}>{nameOf(clients, r.id)}</Link></th>
                  {r.cells.map((v, i) => <td key={i} className={x.n}>{v ? amt(v) : ''}</td>)}
                  <td className={x.n}>{amt(r.total)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">المجموع</th>
                {buckets.map((b, i) => <td key={b.label} className={x.n}>{amt(round(byClient.reduce((a, r) => a + r.cells[i], 0)))}</td>)}
                <td className={x.n}>{amt(sumOf(open))}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      <div className={x.two}>
        <section className={x.sheet}>
          <h2>التدفق النقدي الشهري</h2>
          <div className={x.scroll}>
            <table className={x.grid}>
              <thead>
                <tr>
                  <th scope="col">الشهر</th>
                  <th scope="col" className={x.n}>مقبوض (ر.س)</th>
                  <th scope="col" className={x.n}>مصروف (ر.س)</th>
                  <th scope="col" className={x.n}>الصافي (ر.س)</th>
                </tr>
              </thead>
              <tbody>
                {months.map((m) => (
                  <tr key={m.key}>
                    <th scope="row">{m.label}</th>
                    <td className={x.n}>{amt(m.income)}</td>
                    <td className={x.n}>{amt(m.out)}</td>
                    <td className={x.n}>{amt(round(m.income - m.out))}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row">ستة أشهر</th>
                  <td className={x.n}>{amt(round(months.reduce((a, m) => a + m.income, 0)))}</td>
                  <td className={x.n}>{amt(round(months.reduce((a, m) => a + m.out, 0)))}</td>
                  <td className={x.n}>{amt(round(months.reduce((a, m) => a + m.income - m.out, 0)))}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>

        <section className={x.sheet}>
          <div className={x.spread}>
            <h2>فواتير تنتظر التحصيل</h2>
            <Link to={nav.href('invoices')} go={() => nav.go('invoices')} className={x.more}>كل الفواتير</Link>
          </div>
          {open.length === 0 ? (
            <Blank title="لا فواتير تنتظر التحصيل" />
          ) : (
            <div className={x.scroll}>
              <table className={x.grid}>
                <thead>
                  <tr>
                    <th scope="col">الرقم</th>
                    <th scope="col">العميل</th>
                    <th scope="col">الموعد</th>
                    <th scope="col" className={x.n}>المتبقي (ر.س)</th>
                  </tr>
                </thead>
                <tbody>
                  {open.slice(0, 8).map(({ inv, a }) => {
                    const late = daysBetween(inv.due, today);
                    return (
                      <tr key={inv.id}>
                        <td><Link to={nav.href('invoice', inv.id)} go={() => nav.go('invoice', inv.id)} className={x.no}>{inv.no}</Link></td>
                        <td className={x.wrap}>{nameOf(clients, inv.clientId)}</td>
                        <td className={late > 0 ? x.bad : undefined}>{late > 0 ? `متأخرة ${days(late)}` : late === 0 ? 'تستحق اليوم' : `بعد ${days(-late)}`}</td>
                        <td className={x.n}>{amt(a.rest)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

/* ───────── قائمة الفواتير ───────── */
type Filter = 'all' | Status;
const filters: Filter[] = ['all', 'draft', 'open', 'overdue', 'paid', 'void', 'credit'];

function Invoices({ invoices, onNew, removed, onRestore, nav }: { invoices: Invoice[]; onNew: () => void; removed: Invoice | null; onRestore: () => void; nav: Nav }) {
  const { clients } = useContext(Book);
  const [filter, setFilter] = useState<Filter>('all');
  const [q, setQ] = useState('');
  const rows = invoices
    .map((inv) => ({ inv, a: account(inv, invoices) }))
    .sort((a, b) => Number(a.inv.issued) - Number(b.inv.issued) || b.inv.date.localeCompare(a.inv.date));
  const shown = rows.filter((r) => (filter === 'all' || r.a.status === filter) && `${r.inv.no ?? 'مسودة'} ${nameOf(clients, r.inv.clientId)}`.toLowerCase().includes(q.trim().toLowerCase()));

  const credit = (inv: Invoice, v: number) => (inv.kind === 'credit' ? -v : v);
  const hasDraft = shown.some((r) => r.a.status === 'draft');

  return (
    <div className={x.page}>
      <h1>الفواتير</h1>
      <div className={x.toolbar}>
        <button type="button" className={x.primary} onClick={onNew}><Icon name="plus" size={16} />فاتورة جديدة</button>
        <input className={`${x.input} ${x.search}`} type="search" aria-label="بحث برقم الفاتورة أو اسم العميل" placeholder="رقم الفاتورة أو العميل" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className={x.input} aria-label="تصفية حسب الحالة" value={filter} onChange={(e) => setFilter(e.target.value as Filter)}>
          {filters.map((f) => (
            <option key={f} value={f}>
              {f === 'all' ? 'كل الحالات' : statusInfo[f].label} ({f === 'all' ? rows.length : rows.filter((r) => r.a.status === f).length})
            </option>
          ))}
        </select>
      </div>
      {removed && (
        <p className={x.undo} role="status">
          حُذفت مسودة {nameOf(clients, removed.clientId)}
          <button type="button" className={x.btn} onClick={onRestore}>تراجع</button>
        </p>
      )}
      <div className={x.scroll}>
        <table className={`${x.grid} ${x.wide}`}>
          <thead>
            <tr>
              <th scope="col">الرقم</th>
              <th scope="col">العميل</th>
              <th scope="col">الإصدار</th>
              <th scope="col">الاستحقاق</th>
              <th scope="col">الحالة</th>
              <th scope="col" className={x.n}>الإجمالي (ر.س)</th>
              <th scope="col" className={x.n}>المتبقي (ر.س)</th>
            </tr>
          </thead>
          <tbody>
            {shown.map(({ inv, a }) => (
              <tr key={inv.id}>
                <td><Link to={nav.href('invoice', inv.id)} go={() => nav.go('invoice', inv.id)} className={x.no}>{inv.no ?? 'بلا رقم'}</Link></td>
                <td className={x.wrap}>{nameOf(clients, inv.clientId)}</td>
                <td>{fullDate(inv.date)}</td>
                <td>{inv.kind === 'invoice' ? fullDate(inv.due) : ''}</td>
                <td><State tone={statusInfo[a.status].tone}>{statusInfo[a.status].label}</State></td>
                <td className={x.n}>{amt(credit(inv, a.total))}</td>
                <td className={x.n}>{a.due ? amt(a.due) : ''}</td>
              </tr>
            ))}
          </tbody>
          {shown.length > 0 && (
            <tfoot className={hasDraft ? x.unclosed : undefined}>
              <tr>
                <th scope="row" colSpan={5}>مجموع المعروض</th>
                <td className={x.n}>{amt(round(shown.reduce((t, r) => t + credit(r.inv, r.a.total), 0)))}</td>
                <td className={x.n}>{amt(round(shown.reduce((t, r) => t + r.a.due, 0)))}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      {invoices.length === 0 ? (
        <Blank title="لا فواتير في الدفتر" />
      ) : shown.length === 0 ? (
        <Blank title="لا نتائج مطابقة" action={<button type="button" className={x.btn} onClick={() => { setQ(''); setFilter('all'); }}>امسح التصفية</button>} />
      ) : null}
    </div>
  );
}

/* ───────── معاينة الورقة ───────── */
function Paper({ inv, original }: { inv: Invoice; original?: Invoice }) {
  const { seller, clients } = useContext(Book);
  const t = totals(inv);
  const client = clients.find((c) => c.id === inv.clientId);
  const title = inv.kind === 'credit' ? 'إشعار دائن' : 'فاتورة ضريبية';
  return (
    <article className={`${x.paper} ${x.printArea}`} aria-label="معاينة الفاتورة بحجم A4">
      {!inv.issued && <span className={x.watermark} aria-hidden="true">مسودة</span>}
      <header>
        <div>
          <b>{seller.name}</b>
          <span>{seller.address}</span>
          {seller.vatNo && <span>الرقم الضريبي: <bdi>{seller.vatNo}</bdi></span>}
        </div>
        <div>
          <h2>{title}</h2>
          <span><bdi>{inv.no ?? 'يُرقَّم عند الإصدار'}</bdi></span>
          {original && <span>على الفاتورة <bdi>{original.no}</bdi></span>}
        </div>
      </header>
      <div className={x.meta}>
        <div><small>العميل</small><b>{client?.name ?? 'لم يُحدَّد بعد'}</b><span>{client?.city}</span>{client?.vatNo && <span>الرقم الضريبي: <bdi>{client.vatNo}</bdi></span>}</div>
        <div><small>تاريخ الإصدار</small><b>{fullDate(inv.date)}</b></div>
        {inv.kind === 'invoice' && <div><small>تاريخ الاستحقاق</small><b>{fullDate(inv.due)}</b></div>}
      </div>
      <table>
        <thead>
          <tr><th>البيان</th><th>الكمية</th><th>السعر (ر.س)</th><th>الضريبة (ر.س)</th><th>الإجمالي (ر.س)</th></tr>
        </thead>
        <tbody>
          {inv.lines.map((l) => {
            const v = lineAmounts(l, inv.inclusive);
            return (
              <tr key={l.id}>
                <td>{l.desc || 'بند بلا وصف'}</td>
                <td><bdi>{num(l.qty)}</bdi></td>
                <td><bdi>{amt(num(l.price))}</bdi></td>
                <td><bdi>{amt(v.vat)}</bdi></td>
                <td><bdi>{amt(v.gross)}</bdi></td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <footer>
        <dl>
          <div><dt>الإجمالي قبل الضريبة</dt><dd>{money(t.net)}</dd></div>
          <div><dt>ضريبة القيمة المضافة</dt><dd>{money(t.vat)}</dd></div>
          <div className={`${x.grand} ${inv.issued ? x.closed : x.unclosed}`}><dt>{inv.kind === 'credit' ? 'إجمالي الإشعار' : 'الإجمالي المستحق'}</dt><dd>{money(t.gross)}</dd></div>
        </dl>
      </footer>
      <p>{inv.note && `${inv.kind === 'credit' ? 'السبب' : 'ملاحظة'}: ${inv.note}. `}أسعار البنود {inv.inclusive ? 'شاملة' : 'غير شاملة'} الضريبة. لا يغني عن الفوترة الإلكترونية المعتمدة.</p>
    </article>
  );
}

/* ───────── محرر الفاتورة ───────── */
type Errors = Record<string, string>;
function validate(inv: Invoice): Errors {
  const e: Errors = {};
  if (!inv.clientId) e.clientId = 'اختر العميل';
  if (!inv.date) e.date = 'حدد تاريخ الإصدار';
  else if (inv.date > todayIso()) e.date = 'لا يمكن الإصدار بتاريخ مستقبلي';
  if (!inv.due || inv.due < inv.date) e.due = 'الاستحقاق لا يسبق تاريخ الإصدار';
  if (!inv.lines.length) e.lines = 'أضف بنداً واحداً على الأقل';
  for (const l of inv.lines) {
    if (!l.desc.trim()) e[`${l.id}-desc`] = 'اكتب وصف البند';
    if (!num(l.qty)) e[`${l.id}-qty`] = 'كمية أكبر من صفر';
    if (!num(l.price)) e[`${l.id}-price`] = 'سعر أكبر من صفر';
  }
  return e;
}

const Err = ({ text }: { text?: string }) => (text ? <em className={x.error} role="alert">{text}</em> : null);

function Editor({ inv, onChange, errors, nav }: { inv: Invoice; onChange: (patch: Partial<Invoice>) => void; errors: Errors; nav: Nav }) {
  const { clients } = useContext(Book);
  const setLine = (id: string, patch: Partial<Line>) => onChange({ lines: inv.lines.map((l) => (l.id === id ? { ...l, ...patch } : l)) });
  return (
    <div className={x.stack}>
      {clients.length === 0 && (
        <Link to={nav.href('account')} go={() => nav.go('account')} className={x.btn}>أضف عميلاً</Link>
      )}
      <div className={x.formGrid}>
        <label className={x.field}>
          <span>العميل</span>
          <select className={x.input} value={inv.clientId} aria-invalid={!!errors.clientId} onChange={(e) => onChange({ clientId: e.target.value })}>
            <option value="">اختر العميل</option>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <Err text={errors.clientId} />
        </label>
        <label className={x.field}>
          <span>تاريخ الإصدار</span>
          <input className={x.input} type="date" max={todayIso()} value={inv.date} aria-invalid={!!errors.date} onChange={(e) => onChange({ date: e.target.value })} />
          <Err text={errors.date} />
        </label>
        <label className={x.field}>
          <span>تاريخ الاستحقاق</span>
          <input className={x.input} type="date" min={inv.date} value={inv.due} aria-invalid={!!errors.due} onChange={(e) => onChange({ due: e.target.value })} />
          <Err text={errors.due} />
        </label>
      </div>

      <div className={x.mode}>
        <span>الأسعار المدخلة</span>
        <div className={x.seg}>
          <button type="button" aria-pressed={!inv.inclusive} onClick={() => onChange({ inclusive: false })}>غير شاملة الضريبة</button>
          <button type="button" aria-pressed={inv.inclusive} onClick={() => onChange({ inclusive: true })}>شاملة الضريبة</button>
        </div>
      </div>

      <ul className={x.lines}>
        <li className={x.linesHead} aria-hidden="true">
          <span>وصف البند</span><span>الكمية</span><span>سعر الوحدة (ر.س)</span><span>الضريبة</span><span className={x.n}>الإجمالي (ر.س)</span><span />
        </li>
        {inv.lines.map((l, i) => {
          const v = lineAmounts(l, inv.inclusive);
          return (
            <li key={l.id}>
              <label className={`${x.field} ${x.desc}`}>
                <span>وصف البند {i + 1}</span>
                <input className={x.input} value={l.desc} aria-invalid={!!errors[`${l.id}-desc`]} onChange={(e) => setLine(l.id, { desc: e.target.value })} />
                <Err text={errors[`${l.id}-desc`]} />
              </label>
              <label className={x.field}>
                <span>الكمية</span>
                <input className={x.input} type="number" min="0" inputMode="decimal" value={l.qty} aria-invalid={!!errors[`${l.id}-qty`]} onChange={(e) => setLine(l.id, { qty: e.target.value })} />
                <Err text={errors[`${l.id}-qty`]} />
              </label>
              <label className={x.field}>
                <span>سعر الوحدة</span>
                <input className={x.input} type="number" min="0" inputMode="decimal" value={l.price} aria-invalid={!!errors[`${l.id}-price`]} onChange={(e) => setLine(l.id, { price: e.target.value })} />
                <Err text={errors[`${l.id}-price`]} />
              </label>
              <label className={x.field}>
                <span>نسبة الضريبة</span>
                <select className={x.input} value={l.rate} onChange={(e) => setLine(l.id, { rate: e.target.value === '0' ? 0 : 15 })}>
                  <option value="15">15%</option>
                  <option value="0">صفرية</option>
                </select>
              </label>
              <div className={x.lineSum}>
                <strong>{amt(v.gross)}</strong>
                <span>منها ضريبة {amt(v.vat)}</span>
              </div>
              <button type="button" className={x.iconBtn} aria-label={`حذف البند ${i + 1}`} disabled={inv.lines.length === 1} onClick={() => onChange({ lines: inv.lines.filter((r) => r.id !== l.id) })}>
                <Icon name="trash" />
              </button>
            </li>
          );
        })}
      </ul>
      <Err text={errors.lines} />
      <button type="button" className={`${x.btn} ${x.addLine}`} onClick={() => onChange({ lines: [...inv.lines, line(uid(), '', 1, 0)] })}>
        <Icon name="plus" />أضف بنداً
      </button>
      <label className={x.field}>
        <span>ملاحظة على الفاتورة (اختياري)</span>
        <input className={x.input} value={inv.note} onChange={(e) => onChange({ note: e.target.value })} />
      </label>
    </div>
  );
}

function CreditDialog({ inv, all, onClose, onDone }: { inv: Invoice; all: Invoice[]; onClose: () => void; onDone: (lines: Line[], reason: string) => void }) {
  const used = (lineId: string) => all.filter((c) => c.creditOf === inv.id).flatMap((c) => c.lines).filter((l) => l.ref === lineId).reduce((a, l) => a + num(l.qty), 0);
  const left = inv.lines.map((l) => ({ l, max: round(num(l.qty) - used(l.id)) })).filter((r) => r.max > 0);
  const [qty, setQty] = useState<Record<string, string>>(() => Object.fromEntries(left.map((r) => [r.l.id, String(r.max)])));
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (left.some((r) => Number(qty[r.l.id]) < 0 || Number(qty[r.l.id]) > r.max)) return setError('الكمية يجب ألا تتجاوز المتبقي من البند');
    const lines = left.filter((r) => num(qty[r.l.id])).map((r) => ({ ...r.l, id: uid(), ref: r.l.id, prior: round(used(r.l.id)), qty: qty[r.l.id] }));
    if (!lines.length) return setError('حدد كمية لبند واحد على الأقل');
    if (!reason.trim()) return setError('اكتب سبب الإشعار');
    run(() => onDone(lines, reason.trim()));
  };
  return (
    <Dialog title={`إشعار دائن على ${inv.no}`} onClose={onClose}>
      <form className={x.stack} onSubmit={submit} noValidate>
        {left.map((r) => (
          <label key={r.l.id} className={x.field}>
            <span>{r.l.desc}: الكمية المرتجعة (المتاح {r.max})</span>
            <input className={x.input} type="number" min="0" max={r.max} value={qty[r.l.id]} onChange={(e) => setQty({ ...qty, [r.l.id]: e.target.value })} />
          </label>
        ))}
        <label className={x.field}>
          <span>سبب الإشعار</span>
          <input className={x.input} value={reason} onChange={(e) => setReason(e.target.value)} />
        </label>
        <Err text={error} />
        <div className={x.toolbar}>
          <button type="submit" className={x.primary} disabled={pending}>{pending ? 'جارٍ الإصدار' : 'أصدر'}</button>
          <button type="button" className={x.btn} onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Dialog>
  );
}

function InvoiceView({ inv, all, setInvoices, onRemoved, show, nav }: { inv: Invoice; all: Invoice[]; setInvoices: SetInvoices; onRemoved: (i: Invoice) => void; show: Notify; nav: Nav }) {
  const { seller, clients } = useContext(Book);
  const [payDate, setPayDate] = useState(todayIso);
  const [tried, setTried] = useState(false);
  const [dialog, setDialog] = useState<'issue' | 'delete' | 'credit' | null>(null);
  const [pay, setPay] = useState('');
  const [payError, setPayError] = useState('');
  const [issuing, runIssue] = usePending();
  const [paying, runPay] = usePending();
  const a = account(inv, all);
  const errors = tried && !inv.issued ? validate(inv) : {};
  const original = all.find((i) => i.id === inv.creditOf);
  const credits = all.filter((i) => i.creditOf === inv.id);
  const patch = (p: Partial<Invoice>) => setInvoices((list) => list.map((i) => (i.id === inv.id ? { ...i, ...p } : i)));

  const askIssue = () => {
    setTried(true);
    if (Object.keys(validate(inv)).length) return show('أكمل الحقول المطلوبة قبل الإصدار', 'err');
    setDialog('issue');
  };
  const issue = () =>
    runIssue(() => {
      setInvoices((list) => list.map((i) => (i.id === inv.id ? { ...i, issued: true, no: nextNo(list, 'INV', i.date) } : i)));
      setDialog(null);
      show('صدرت الفاتورة وأُقفل تعديلها');
    });
  const record = (e: FormEvent) => {
    e.preventDefault();
    const amount = round(num(pay));
    if (!amount || amount > a.rest) return setPayError(`المبلغ بين ${money(0.01)} و${money(a.rest)}`);
    if (!payDate || payDate < inv.date || payDate > todayIso()) return setPayError('تاريخ الدفعة بين تاريخ الإصدار واليوم');
    setPayError('');
    runPay(() => {
      patch({ payments: [...inv.payments, { id: uid(), date: payDate, amount }] });
      setPay('');
      show('قُيّدت الدفعة في كشف الحساب');
    });
  };
  const credit = (lines: Line[], reason: string) => {
    const id = `crn-${uid()}`;
    setInvoices((list) => [...list, { id, kind: 'credit', no: nextNo(list, 'CRN', todayIso()), clientId: inv.clientId, date: todayIso(), due: todayIso(), issued: true, inclusive: inv.inclusive, lines, payments: [], creditOf: inv.id, note: reason }]);
    setDialog(null);
    show('صدر الإشعار الدائن');
    nav.go('invoice', id);
  };
  const remove = () => {
    setDialog(null);
    nav.go('invoices');
    onRemoved(inv);
    setInvoices((list) => list.filter((i) => i.id !== inv.id));
  };
  const unpay = (p: Payment) => {
    patch({ payments: inv.payments.filter((r) => r.id !== p.id) });
    show(`أُلغي قيد دفعة ${money(p.amount)}`);
  };
  const remind = () => {
    const text = [
      `السلام عليكم، ${nameOf(clients, inv.clientId)}`,
      `تذكير بالفاتورة ${inv.no}`,
      `المتبقي: ${money(a.rest)}`,
      `تاريخ الاستحقاق: ${fullDate(inv.due)}`,
      seller.name,
    ].join('\n');
    const fail = () => show('تعذّر النسخ من هذا المتصفح', 'err');
    if (!navigator.clipboard) return fail();
    navigator.clipboard.writeText(text).then(() => show('نُسخ نص التذكير'), fail);
  };

  return (
    <>
      <div className={x.page}>
        <header className={x.head}>
          <Link to={nav.href('invoices')} go={() => nav.go('invoices')} className={x.more}><Icon name="arrowR" size={14} />الفواتير</Link>
          <h1><bdi>{inv.no ?? 'مسودة فاتورة جديدة'}</bdi></h1>
          <State tone={statusInfo[a.status].tone}>{statusInfo[a.status].label}</State>
        </header>
        <div className={x.toolbar}>
          {!inv.issued ? (
            <>
              <button type="button" className={x.primary} onClick={askIssue}>أصدر</button>
              <button type="button" className={x.danger} onClick={() => setDialog('delete')}>احذف المسودة</button>
            </>
          ) : (
            inv.kind === 'invoice' && (
              <>
                <button type="button" className={x.btn} disabled={a.status === 'void'} onClick={() => setDialog('credit')}>أصدر إشعاراً دائناً</button>
                {a.due > 0 && <button type="button" className={x.btn} onClick={remind}>نسخ تذكير</button>}
                <Link to={nav.href('clients', inv.clientId)} go={() => nav.go('clients', inv.clientId)} className={x.btn}>كشف حساب العميل</Link>
              </>
            )
          )}
          {original && (
            <Link to={nav.href('invoice', original.id)} go={() => nav.go('invoice', original.id)} className={x.btn}>الفاتورة الأصلية {original.no}</Link>
          )}
          <button type="button" className={`${x.btn} ${x.printBtn}`} onClick={() => window.print()}>طباعة / PDF</button>
          {!inv.issued && <span className={x.small}>المسودة محفوظة</span>}
        </div>

        <div className={x.work}>
          <section className={x.sheet}>
            {!inv.issued ? (
              <Editor inv={inv} onChange={patch} errors={errors} nav={nav} />
            ) : (
              <div className={x.stack}>
                <p className={x.locked}>
                  <Icon name="lock" size={16} />
                  {inv.kind === 'credit' ? 'الإشعار الدائن صادر ولا يقبل التعديل.' : 'الفاتورة صادرة ومقفلة. التصحيح يكون بإشعار دائن فقط.'}
                </p>
                {inv.kind === 'invoice' && (
                  <>
                    <dl className={x.sums}>
                      <div><dt>إجمالي الفاتورة</dt><dd>{money(a.total)}</dd></div>
                      <div><dt>المدفوع</dt><dd>{money(a.paid)}</dd></div>
                      <div><dt>إشعارات دائنة</dt><dd>{money(a.credited)}</dd></div>
                      <div className={x.closed}><dt>{a.rest < 0 ? 'رصيد للعميل' : 'المتبقي'}</dt><dd>{money(Math.abs(a.rest))}</dd></div>
                    </dl>
                    {a.due > 0 && (
                      <form className={x.pay} onSubmit={record} noValidate>
                        <label className={`${x.field} ${x.grow}`}>
                          <span>مبلغ الدفعة (ر.س)</span>
                          <input className={x.input} type="number" min="0" inputMode="decimal" placeholder={a.rest.toFixed(2)} value={pay} aria-invalid={!!payError} onChange={(e) => setPay(e.target.value)} />
                        </label>
                        <label className={x.field}>
                          <span>تاريخ الدفعة</span>
                          <input className={x.input} type="date" min={inv.date} max={todayIso()} value={payDate} onChange={(e) => setPayDate(e.target.value)} />
                        </label>
                        <button type="submit" className={x.primary} disabled={paying}>{paying ? 'جارٍ القيد' : 'سجّل دفعة'}</button>
                        <Err text={payError} />
                      </form>
                    )}
                    {inv.payments.length > 0 && (
                      <ul className={x.payments} aria-label="سندات القبض">
                        {inv.payments.map((p) => (
                          <li key={p.id}>
                            <span>{fullDate(p.date)}</span>
                            <strong>{money(p.amount)}</strong>
                            <button type="button" className={x.btn} aria-label={`تراجع عن دفعة ${money(p.amount)}`} onClick={() => unpay(p)}>تراجع</button>
                          </li>
                        ))}
                      </ul>
                    )}
                    {credits.length > 0 && (
                      <ul className={x.payments} aria-label="الإشعارات الدائنة">
                        {credits.map((c) => (
                          <li key={c.id}>
                            <Link to={nav.href('invoice', c.id)} go={() => nav.go('invoice', c.id)} className={x.no}>{c.no}</Link>
                            <strong>{money(-totals(c).gross)}</strong>
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                )}
              </div>
            )}
          </section>
          <div className={x.preview}>
            <Paper inv={inv} original={original} />
          </div>
        </div>
      </div>

      {dialog === 'issue' && (
        <Dialog title="إصدار الفاتورة" onClose={() => !issuing && setDialog(null)}>
          <p>ستصدر بمبلغ {money(a.total)} للعميل {nameOf(clients, inv.clientId)}. بعد الإصدار لا يمكن تعديلها أو حذفها.</p>
          <div className={x.actions}>
            <button type="button" className={x.primary} onClick={issue} disabled={issuing}>{issuing ? 'جارٍ الإصدار' : 'أصدر'}</button>
            <button type="button" className={x.btn} onClick={() => setDialog(null)} disabled={issuing}>متابعة التعديل</button>
          </div>
        </Dialog>
      )}
      {dialog === 'delete' && (
        <Dialog title="حذف المسودة" onClose={() => setDialog(null)}>
          <p>تُحذف المسودة وبنودها. يمكنك التراجع من قائمة الفواتير.</p>
          <div className={x.actions}>
            <button type="button" className={x.danger} onClick={remove}>احذف</button>
            <button type="button" className={x.btn} onClick={() => setDialog(null)}>أبقها</button>
          </div>
        </Dialog>
      )}
      {dialog === 'credit' && <CreditDialog inv={inv} all={all} onClose={() => setDialog(null)} onDone={credit} />}
    </>
  );
}

/* ───────── المصروفات ───────── */
function Expenses({ expenses, setExpenses, show }: { expenses: Expense[]; setExpenses: (f: (all: Expense[]) => Expense[]) => void; show: Notify }) {
  const blank = { vendor: '', amount: '', category: '', date: todayIso(), vatable: true };
  const [form, setForm] = useState(blank);
  const [errors, setErrors] = useState<Errors>({});
  const [cat, setCat] = useState('');
  const [period, setPeriod] = useState('');
  const [removed, setRemoved] = useState<Expense | null>(null);
  const [pending, run] = usePending();
  const inPeriod = expenses.filter((e) => !period || quarterKey(e.date) === period);
  const sorted = [...inPeriod].sort((a, b) => b.date.localeCompare(a.date));
  const shown = cat ? sorted.filter((e) => e.category === cat) : sorted;
  const sums = categories.map((c) => ({ c, sum: inPeriod.filter((e) => e.category === c).reduce((a, e) => a + e.amount, 0) })).filter((r) => r.sum > 0).sort((a, b) => b.sum - a.sum);

  const add = (e: FormEvent) => {
    e.preventDefault();
    const err: Errors = {};
    if (!form.vendor.trim()) err.vendor = 'اكتب اسم المورد';
    if (!num(form.amount)) err.amount = 'أدخل مبلغاً أكبر من صفر';
    if (!form.category) err.category = 'اختر التصنيف';
    if (!form.date || form.date > todayIso()) err.date = 'اختر تاريخاً لا يتجاوز اليوم';
    setErrors(err);
    if (Object.keys(err).length) return;
    run(() => {
      setExpenses((list) => [...list, { id: uid(), vendor: form.vendor.trim(), amount: round(num(form.amount)), category: form.category, date: form.date, vatable: form.vatable }]);
      setForm(blank);
      setCat('');
      setPeriod('');
      show('قُيّد المصروف');
    }, 500);
  };
  const field = <K extends keyof typeof blank>(k: K, v: (typeof blank)[K]) => setForm((f) => ({ ...f, [k]: v }));

  const total = (list: Expense[]) => amt(round(list.reduce((a, e) => a + e.amount, 0)));

  return (
    <div className={x.page}>
      <h1>المصروفات</h1>
      <form className={x.entry} onSubmit={add} noValidate aria-label="قيد مصروف">
        <label className={`${x.field} ${x.grow}`}>
          <span>المورد</span>
          <input className={x.input} value={form.vendor} aria-invalid={!!errors.vendor} onChange={(e) => field('vendor', e.target.value)} />
          <Err text={errors.vendor} />
        </label>
        <label className={x.field}>
          <span>المبلغ المدفوع (ر.س)</span>
          <input className={x.input} type="number" min="0" inputMode="decimal" value={form.amount} aria-invalid={!!errors.amount} onChange={(e) => field('amount', e.target.value)} />
          <Err text={errors.amount} />
        </label>
        <label className={x.field}>
          <span>التصنيف</span>
          <select className={x.input} value={form.category} aria-invalid={!!errors.category} onChange={(e) => field('category', e.target.value)}>
            <option value="">اختر</option>
            {categories.map((c) => <option key={c}>{c}</option>)}
          </select>
          <Err text={errors.category} />
        </label>
        <label className={x.field}>
          <span>التاريخ</span>
          <input className={x.input} type="date" max={todayIso()} value={form.date} aria-invalid={!!errors.date} onChange={(e) => field('date', e.target.value)} />
          <Err text={errors.date} />
        </label>
        <label className={x.check}>
          <input type="checkbox" checked={form.vatable} onChange={(e) => field('vatable', e.target.checked)} />
          شامل ضريبة 15% بفاتورة ضريبية
        </label>
        <button type="submit" className={x.primary} disabled={pending}>{pending ? 'جارٍ القيد' : 'قيّد'}</button>
      </form>

      <div className={x.toolbar}>
        <select className={x.input} aria-label="الفترة" value={period} onChange={(e) => setPeriod(e.target.value)}>
          <option value="">كل الفترة</option>
          {recentQuarters().map((q) => <option key={q} value={q}>{quarterName(q)}</option>)}
        </select>
        <select className={x.input} aria-label="عرض تصنيف" value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="">كل التصنيفات</option>
          {categories.map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>
      {removed && (
        <p className={x.undo} role="status">
          حُذف مصروف {removed.vendor}
          <button type="button" className={x.btn} onClick={() => { setExpenses((l) => [...l, removed]); setRemoved(null); }}>تراجع</button>
        </p>
      )}

      <div className={x.twoRev}>
        <section className={x.sheet}>
          <h2>حسب التصنيف</h2>
          {sums.length === 0 ? (
            <Blank title="لا مصروفات" />
          ) : (
            <table className={x.grid}>
              <thead><tr><th scope="col">التصنيف</th><th scope="col" className={x.n}>المبلغ (ر.س)</th></tr></thead>
              <tbody>
                {sums.map((r) => (
                  <tr key={r.c} aria-selected={cat === r.c}>
                    <th scope="row" className={x.wrap}>{r.c}</th>
                    <td className={x.n}>{amt(r.sum)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot><tr><th scope="row">المجموع</th><td className={x.n}>{total(inPeriod)}</td></tr></tfoot>
            </table>
          )}
        </section>
        <section className={x.sheet}>
          <h2>{cat || 'سجل المصروفات'}</h2>
          {shown.length === 0 ? (
            <Blank title="لا مصروفات في هذا العرض" />
          ) : (
            <div className={x.scroll}>
              <table className={`${x.grid} ${x.wide}`}>
                <thead>
                  <tr>
                    <th scope="col">التاريخ</th>
                    <th scope="col">المورد</th>
                    <th scope="col">التصنيف</th>
                    <th scope="col">الضريبة</th>
                    <th scope="col" className={x.n}>المبلغ (ر.س)</th>
                    <th scope="col"><span className={x.srOnly}>حذف</span></th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((e) => (
                    <tr key={e.id}>
                      <td>{fullDate(e.date)}</td>
                      <td className={x.wrap}>{e.vendor}</td>
                      <td>
                        <select
                          className={`${x.input} ${e.category === UNSORTED ? x.unsorted : ''}`}
                          aria-label={`تصنيف مصروف ${e.vendor}`}
                          value={e.category}
                          onChange={(ev) => setExpenses((l) => l.map((r) => (r.id === e.id ? { ...r, category: ev.target.value } : r)))}
                        >
                          {categories.map((c) => <option key={c}>{c}</option>)}
                        </select>
                      </td>
                      <td>{e.vatable ? 'شامل' : 'بلا'}</td>
                      <td className={x.n}>{amt(e.amount)}</td>
                      <td>
                        <button type="button" className={x.iconBtn} aria-label={`حذف مصروف ${e.vendor}`} onClick={() => { setRemoved(e); setExpenses((l) => l.filter((r) => r.id !== e.id)); }}>
                          <Icon name="trash" size={16} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot><tr><th scope="row" colSpan={4}>مجموع المعروض</th><td className={x.n}>{total(shown)}</td><td /></tr></tfoot>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

/* ───────── الإقرار الضريبي ───────── */
function Vat({ quarter, invoices, expenses, reviewed, setReviewed, nav }: { quarter: string; invoices: Invoice[]; expenses: Expense[]; reviewed: Record<string, number>; setReviewed: (v: Record<string, number>) => void; nav: Nav }) {
  const { clients } = useContext(Book);
  const docs = invoices.filter((i) => i.issued && quarterKey(i.date) === quarter).sort((a, b) => a.date.localeCompare(b.date));
  const sum = (kind: Invoice['kind'], rate: 15 | 0) =>
    docs.filter((d) => d.kind === kind).reduce(
      (a, d) => {
        for (const l of d.lines.filter((l) => l.rate === rate)) {
          const v = lineAmounts(l, d.inclusive);
          a = { base: round(a.base + v.net), vat: round(a.vat + v.vat) };
        }
        return a;
      },
      { base: 0, vat: 0 },
    );
  const sales = sum('invoice', 15);
  const zero = sum('invoice', 0);
  const ret = { base: round(sum('credit', 15).base + sum('credit', 0).base), vat: sum('credit', 15).vat };
  const spend = expenses.filter((e) => quarterKey(e.date) === quarter);
  const taxed = round(spend.filter((e) => e.vatable).reduce((a, e) => a + e.amount, 0));
  const inputVat = round((taxed * 15) / 115);
  const untaxed = round(spend.filter((e) => !e.vatable).reduce((a, e) => a + e.amount, 0));
  const outputVat = round(sales.vat - ret.vat);
  const net = round(outputVat - inputVat);
  const mark = reviewed[quarter];

  const boxes: { title: string; rows: [string, number, number][]; total: [string, number] }[] = [
    { title: 'المبيعات', rows: [['مبيعات خاضعة للنسبة الأساسية 15%', sales.base, sales.vat], ['مبيعات صفرية', zero.base, zero.vat], ['تعديلات الإشعارات الدائنة', -ret.base, -ret.vat]], total: ['ضريبة المخرجات', outputVat] },
    { title: 'المشتريات والمصروفات', rows: [['مصروفات خاضعة للنسبة الأساسية', round(taxed - inputVat), inputVat], ['مصروفات بلا ضريبة', untaxed, 0]], total: ['ضريبة المدخلات', inputVat] },
  ];

  return (
    <div className={x.page}>
      <header className={x.head}>
        <h1>الإقرار الضريبي الربعي</h1>
        <select className={x.input} aria-label="الربع" value={quarter} onChange={(e) => nav.go('vat', e.target.value)}>
          {recentQuarters().map((q) => <option key={q} value={q}>{quarterName(q)}</option>)}
        </select>
      </header>
      <section className={x.sheet}>
        {boxes.map((b) => (
          <div key={b.title} className={x.scroll}>
            <table className={x.grid}>
              <caption>{b.title}</caption>
              <thead><tr><th scope="col">البند</th><th scope="col" className={x.n}>المبلغ (ر.س)</th><th scope="col" className={x.n}>الضريبة (ر.س)</th></tr></thead>
              <tbody>
                {b.rows.map(([label, base, vat]) => <tr key={label}><th scope="row" className={x.wrap}>{label}</th><td className={x.n}>{amt(base)}</td><td className={x.n}>{amt(vat)}</td></tr>)}
              </tbody>
              <tfoot><tr><th scope="row" colSpan={2}>{b.total[0]}</th><td className={x.n}>{amt(b.total[1])}</td></tr></tfoot>
            </table>
          </div>
        ))}
        <div className={`${x.netBox} ${mark === net ? x.closed : x.unclosed}`}>
          <span>{net >= 0 ? 'صافي الضريبة المستحقة للسداد' : 'رصيد ضريبي قابل للترحيل'}</span>
          <strong>{money(Math.abs(net))}</strong>
        </div>
        <div className={x.toolbar}>
          <button type="button" className={x.primary} disabled={mark === net} onClick={() => setReviewed({ ...reviewed, [quarter]: net })}>
            {mark === net ? 'مراجَع' : 'اعتمد المراجعة'}
          </button>
          {mark !== undefined && mark !== net && <State tone="warn">تغيّرت البيانات بعد آخر مراجعة</State>}
        </div>
      </section>
      <section className={x.sheet}>
        <h2>المستندات الداخلة في الحساب</h2>
        <p className={x.small}>المستندات: {docs.length}، المصروفات: {spend.length}</p>
        {docs.length === 0 ? (
          <Blank title="لا فواتير صادرة في هذا الربع" />
        ) : (
          <div className={x.scroll}>
            <table className={x.grid}>
              <thead><tr><th scope="col">الرقم</th><th scope="col">العميل</th><th scope="col">التاريخ</th><th scope="col" className={x.n}>الضريبة (ر.س)</th></tr></thead>
              <tbody>
                {docs.map((d) => (
                  <tr key={d.id}>
                    <td><Link to={nav.href('invoice', d.id)} go={() => nav.go('invoice', d.id)} className={x.no}>{d.no}</Link></td>
                    <td className={x.wrap}>{nameOf(clients, d.clientId)}</td>
                    <td>{fullDate(d.date)}</td>
                    <td className={x.n}>{amt(totals(d).vat * (d.kind === 'credit' ? -1 : 1))}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot><tr><th scope="row" colSpan={3}>مجموع ضريبة المستندات</th><td className={x.n}>{amt(round(docs.reduce((a, d) => a + totals(d).vat * (d.kind === 'credit' ? -1 : 1), 0)))}</td></tr></tfoot>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

/* ───────── العملاء وكشف الحساب ───────── */
function statement(clientId: string, invoices: Invoice[]) {
  const moves = invoices
    .filter((i) => i.issued && i.clientId === clientId)
    .flatMap((i) => {
      const total = totals(i).gross;
      if (i.kind === 'credit') return [{ key: i.id, to: i.id, date: i.date, text: `إشعار دائن ${i.no}`, debit: 0, credit: total }];
      return [
        { key: i.id, to: i.id, date: i.date, text: `فاتورة ${i.no}`, debit: total, credit: 0 },
        ...i.payments.map((p) => ({ key: p.id, to: i.id, date: p.date, text: `دفعة على ${i.no}`, debit: 0, credit: p.amount })),
      ];
    })
    .sort((a, b) => a.date.localeCompare(b.date));
  let balance = 0;
  return moves.map((m) => ({ ...m, balance: (balance = round(balance + m.debit - m.credit)) }));
}

function Clients({ id, invoices, nav }: { id: string; invoices: Invoice[]; nav: Nav }) {
  const { seller, clients } = useContext(Book);
  const [q, setQ] = useState('');
  const client = clients.find((c) => c.id === (id || clients[0]?.id));
  if (!clients.length)
    return (
      <div className={x.page}>
        <header className={x.head}><h1>العملاء</h1></header>
        <div className={x.sheet}>
          <Blank title="لا عملاء في الدفتر" action={<Link to={nav.href('account')} go={() => nav.go('account')} className={x.primary}>أضف عميلاً</Link>} />
        </div>
      </div>
    );
  if (!client) return <NotFound what="العميل" to="clients" nav={nav} />;
  const rows = statement(client.id, invoices);
  const balance = rows.at(-1)?.balance ?? 0;
  const list = clients.filter((c) => `${c.name} ${c.city} ${c.phone}`.includes(q.trim()));

  return (
    <div className={x.page}>
      <header className={x.head}>
        <h1>العملاء</h1>
        <Link to={nav.href('account')} go={() => nav.go('account')} className={x.btn}>أضف عميلاً</Link>
      </header>
      <div className={x.twoRev}>
        <section className={x.sheet}>
          <label className={x.field}>
            <span>بحث عن عميل</span>
            <input className={x.input} type="search" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
          {list.length === 0 && <Blank title="لا عميل مطابق" action={<button type="button" className={x.btn} onClick={() => setQ('')}>امسح البحث</button>} />}
          <ul className={x.clients}>
            {list.map((c) => (
              <li key={c.id}>
                <Link to={nav.href('clients', c.id)} go={() => nav.go('clients', c.id)} current={c.id === client.id}>
                  <span className={x.who}>{c.name}<small>{c.city}</small></span>
                  <strong>{money(statement(c.id, invoices).at(-1)?.balance ?? 0)}</strong>
                </Link>
              </li>
            ))}
          </ul>
        </section>
        <section className={`${x.sheet} ${x.printArea}`} aria-label={`كشف حساب ${client.name}`}>
          <p className={x.printOnly}>{seller.name}، {seller.address}{seller.vatNo && <>، الرقم الضريبي <bdi>{seller.vatNo}</bdi></>}. حتى {fullDate(todayIso())}</p>
          <h2>كشف حساب {client.name}</h2>
          <p className={x.small}>{client.city}، {client.phone ? <bdi>{client.phone}</bdi> : 'بدون جوال'}</p>
          <button type="button" className={`${x.btn} ${x.printBtn}`} onClick={() => window.print()}><Icon name="doc" />اطبع</button>
          {rows.length === 0 ? (
            <Blank title="لا قيود على هذا الحساب" />
          ) : (
            <div className={x.scroll}>
              <table className={`${x.grid} ${x.statement}`}>
                <thead><tr><th>التاريخ</th><th>الحركة</th><th className={x.n}>مدين (ر.س)</th><th className={x.n}>دائن (ر.س)</th><th className={x.n}>الرصيد (ر.س)</th></tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.key}>
                      <td>{fullDate(r.date)}</td>
                      <td><Link to={nav.href('invoice', r.to)} go={() => nav.go('invoice', r.to)}>{r.text}</Link></td>
                      <td className={x.n}>{r.debit ? amt(r.debit) : ''}</td>
                      <td className={x.n}>{r.credit ? amt(r.credit) : ''}</td>
                      <td className={x.n}>{amt(r.balance)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <th scope="row" colSpan={2}>المجموع</th>
                    <td className={x.n}>{amt(round(rows.reduce((a, r) => a + r.debit, 0)))}</td>
                    <td className={x.n}>{amt(round(rows.reduce((a, r) => a + r.credit, 0)))}</td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
          <div className={`${x.netBox} ${x.closed}`}>
            <span>{balance < 0 ? 'رصيد دائن للعميل' : 'الرصيد المستحق على العميل'}</span>
            <strong>{money(Math.abs(balance))}</strong>
          </div>
        </section>
      </div>
    </div>
  );
}

/* ───────── بياناتي ───────── */
const VAT_RE = /^3\d{13}3$/;
const blankClient: Client = { id: '', name: '', city: '', phone: '', vatNo: '' };

function Account({ setSeller, setClients, show }: { setSeller: (v: Seller) => void; setClients: (f: (all: Client[]) => Client[]) => void; show: Notify }) {
  const { seller, clients } = useContext(Book);
  const [mine, setMine] = useState(seller);
  const [form, setForm] = useState(blankClient);
  const [errors, setErrors] = useState<Errors>({});

  const saveSeller = (e: FormEvent) => {
    e.preventDefault();
    const err: Errors = {};
    if (!mine.name.trim()) err.sName = 'اكتب اسم المنشأة';
    if (mine.vatNo && !VAT_RE.test(mine.vatNo)) err.sVat = '15 رقماً، أولها وآخرها 3';
    setErrors(err);
    if (Object.keys(err).length) return;
    setSeller({ name: mine.name.trim(), address: mine.address.trim(), vatNo: mine.vatNo });
    show('حُفظت بيانات المنشأة');
  };
  const saveClient = (e: FormEvent) => {
    e.preventDefault();
    const err: Errors = {};
    if (!form.name.trim()) err.cName = 'اكتب اسم العميل';
    if (form.phone && !/^05\d{8}$/.test(form.phone)) err.cPhone = 'جوال من 10 أرقام يبدأ بـ 05';
    if (form.vatNo && !VAT_RE.test(form.vatNo)) err.cVat = '15 رقماً، أولها وآخرها 3';
    setErrors(err);
    if (Object.keys(err).length) return;
    const next = { ...form, name: form.name.trim(), city: form.city.trim() };
    setClients((all) => (form.id ? all.map((c) => (c.id === form.id ? next : c)) : [...all, { ...next, id: `c-${uid()}` }]));
    setForm(blankClient);
    show(form.id ? 'حُفظ تعديل العميل' : 'أُضيف العميل');
  };

  const input = (label: string, value: string, set: (v: string) => void, error?: string, numeric?: boolean) => (
    <label className={x.field}>
      <span>{label}</span>
      <input className={x.input} value={value} inputMode={numeric ? 'numeric' : undefined} aria-invalid={!!error} onChange={(e) => set(numeric ? e.target.value.replace(/\D/g, '') : e.target.value)} />
      <Err text={error} />
    </label>
  );

  return (
    <div className={x.page}>
      <header className={x.head}><h1>بياناتي</h1></header>
      <form className={x.sheet} onSubmit={saveSeller} noValidate>
        <h2>المنشأة</h2>
        <div className={x.formGrid}>
          {input('اسم المنشأة', mine.name, (name) => setMine({ ...mine, name }), errors.sName)}
          {input('العنوان', mine.address, (address) => setMine({ ...mine, address }))}
          {input('الرقم الضريبي', mine.vatNo, (vatNo) => setMine({ ...mine, vatNo }), errors.sVat, true)}
        </div>
        <div className={x.actions}><button type="submit" className={x.primary}>احفظ</button></div>
      </form>

      <form className={x.sheet} onSubmit={saveClient} noValidate>
        <h2>{form.id ? 'تعديل عميل' : 'عميل جديد'}</h2>
        <div className={x.formGrid}>
          {input('اسم العميل', form.name, (name) => setForm({ ...form, name }), errors.cName)}
          {input('المدينة', form.city, (city) => setForm({ ...form, city }))}
          {input('الجوال (اختياري)', form.phone, (phone) => setForm({ ...form, phone }), errors.cPhone, true)}
          {input('الرقم الضريبي (اختياري)', form.vatNo ?? '', (vatNo) => setForm({ ...form, vatNo }), errors.cVat, true)}
        </div>
        <div className={x.actions}>
          <button type="submit" className={x.primary}>{form.id ? 'احفظ' : 'أضف عميلاً'}</button>
          {form.id && <button type="button" className={x.btn} onClick={() => { setForm(blankClient); setErrors({}); }}>إلغاء</button>}
        </div>
      </form>

      <section className={x.sheet}>
        <h2>العملاء ({clients.length})</h2>
        {clients.length === 0 ? (
          <Blank title="لا عملاء في الدفتر" />
        ) : (
          <ul className={x.accountList}>
            {clients.map((c) => (
              <li key={c.id}>
                <span className={x.who}>{c.name}<small>{c.city}{c.city && '، '}{c.phone ? <bdi>{c.phone}</bdi> : 'بدون جوال'}</small></span>
                <button type="button" className={x.btn} aria-label={`عدّل ${c.name}`} onClick={() => { setForm({ ...blankClient, ...c }); setErrors({}); }}>عدّل</button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/* ───────── التطبيق ───────── */
export default function Mizan() {
  const { page, param, go, href } = useRoute('mizan', pages, pages[0]);
  const [invoices, setInvoices] = usePersisted<Invoice[]>('mizan:invoices2', seedInvoices);
  const [expenses, setExpenses] = usePersisted<Expense[]>('mizan:expenses2', seedExpenses);
  const [clients, setClients] = usePersisted<Client[]>('mizan:clients', seedClients);
  const [seller, setSeller] = usePersisted<Seller>('mizan:seller', seedSeller);
  const [reviewed, setReviewed] = usePersisted<Record<string, number>>('mizan:reviewed-v2', {});
  const [removedDraft, setRemovedDraft] = useState<Invoice | null>(null);
  const [toast, show] = useToast();
  const nav: Nav = { go, href };
  const current = page === 'invoice' ? invoices.find((i) => i.id === param) : undefined;
  useTitle(`${current?.no ?? pageTitle[page]} | ميزان`);

  const newDraft = () => {
    const id = `inv-${uid()}`;
    const date = todayIso();
    setInvoices((all) => [...all, { id, kind: 'invoice', no: null, clientId: '', date, due: addDays(date, 30), issued: false, inclusive: false, lines: [line(uid(), '', 1, 0)], payments: [], note: '' }]);
    go('invoice', id);
  };
  const quarter = param || quarterKey(todayIso());
  const active = page === 'invoice' ? 'invoices' : page;

  const restoreDraft = () => {
    if (removedDraft) setInvoices((all) => [...all, removedDraft]);
    setRemovedDraft(null);
  };
  // banner action: drop the seeded book, keep the visitor's documents, expenses and clients
  useStartBlank(() => {
    const seededInvoices = new Set(seedInvoices().map((i) => i.id));
    const seededExpenses = new Set(seedExpenses().map((e) => e.id));
    const seeded = (id?: string) => !!id && seededInvoices.has(id);
    const own = invoices.filter((i) => !seeded(i.id) && !seeded(i.creditOf));
    setInvoices(() => own);
    setExpenses((all) => all.filter((e) => !seededExpenses.has(e.id)));
    setClients((all) => all.filter((c) => !seedClients.some((s) => s.id === c.id) || own.some((i) => i.clientId === c.id)));
    setReviewed({});
    setRemovedDraft(null);
  });

  return (
    <Book.Provider value={{ seller, clients }}>
    <div className={x.theme}>
      <div className={x.top}>
        <div className={x.brand}>
          <svg viewBox="0 0 32 32" width="18" height="18" aria-hidden="true">
            <path d="M16 4v24M8 28h16M5 9h22M5 9l-3 9h6zM27 9l-3 9h6z" fill="none" stroke="currentColor" strokeWidth="2.5" />
          </svg>
          <b>ميزان</b>
          <span>{seller.name}</span>
        </div>
        <nav className={x.tabs} aria-label="أقسام ميزان">
          {tabs.map((t) => (
            <Link key={t.id} to={href(t.id)} go={() => go(t.id)} current={active === t.id} className={x.tab}>{t.label}</Link>
          ))}
        </nav>
        <Link to={href('account')} go={() => go('account')} current={page === 'account'} className={`${x.tab} ${x.mine}`}>بياناتي</Link>
      </div>

      <main className={x.main}>
        {page === 'overview' && <Overview invoices={invoices} expenses={expenses} onNew={newDraft} nav={nav} />}
        {page === 'invoices' && <Invoices invoices={invoices} onNew={newDraft} removed={removedDraft} onRestore={restoreDraft} nav={nav} />}
        {page === 'invoice' && (current ? <InvoiceView key={current.id} inv={current} all={invoices} setInvoices={setInvoices} onRemoved={setRemovedDraft} show={show} nav={nav} /> : <NotFound what="المستند" to="invoices" nav={nav} />)}
        {page === 'expenses' && <Expenses expenses={expenses} setExpenses={setExpenses} show={show} />}
        {page === 'vat' && (recentQuarters().includes(quarter) ? <Vat quarter={quarter} invoices={invoices} expenses={expenses} reviewed={reviewed} setReviewed={setReviewed} nav={nav} /> : <NotFound what="الربع" to="vat" nav={nav} />)}
        {page === 'clients' && <Clients id={param} invoices={invoices} nav={nav} />}
        {page === 'account' && <Account setSeller={setSeller} setClients={setClients} show={show} />}
      </main>

      <Toast toast={toast} />
    </div>
    </Book.Provider>
  );
}
