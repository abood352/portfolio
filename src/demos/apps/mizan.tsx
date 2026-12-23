import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import { useState, type FormEvent } from 'react';
import { arCount, Empty, gDate, sar, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, daysBetween, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, s, Tag, Toast, type Tone } from '../ui';
import x from './mizan.module.css';

/* ───────── البيانات ───────── */
interface Line { id: string; desc: string; qty: string; price: string; rate: 15 | 0; ref?: string }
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
interface Client { id: string; name: string; city: string; phone: string }

const clients: Client[] = [
  { id: 'c1', name: 'مؤسسة سلطان الدوسري للمقاولات', city: 'الرياض', phone: '0551842096' },
  { id: 'c2', name: 'شركة واحة السنابل للتجارة', city: 'جدة', phone: '0504417730' },
  { id: 'c3', name: 'مكتب نورة القحطاني للتصميم', city: 'الدمام', phone: '0567203318' },
  { id: 'c4', name: 'مطاعم ركن الديرة', city: 'بريدة', phone: '0532096641' },
  { id: 'c5', name: 'عيادات فيصل الشهري', city: 'أبها', phone: '0590538274' },
  { id: 'c6', name: 'متجر ريم العتيبي', city: 'الخبر', phone: '0548871205' },
];
const seller = { name: 'مؤسسة دفتر الريم للتجهيزات المكتبية', address: 'الرياض، حي الملقا', vatNo: '300000000000003' };
const categories = ['إيجار', 'رواتب', 'مشتريات بضاعة', 'تسويق', 'نقل وشحن', 'مرافق واتصالات', 'غير مصنّف'];
const UNSORTED = 'غير مصنّف';

const line = (id: string, desc: string, qty: number, price: number, rate: 15 | 0 = 15): Line => ({ id, desc, qty: String(qty), price: String(price), rate });

function seedInvoices(): Invoice[] {
  const t = todayIso();
  const year = t.slice(0, 4);
  let n = 0;
  const inv = (num: number, clientId: string, ago: number, lines: Line[], paid: 'full' | 'half' | 'none' | 'draft', term = 30): Invoice => {
    const date = addDays(t, -ago);
    const draft = paid === 'draft';
    const base: Invoice = {
      id: `inv-${num}`, kind: 'invoice', no: draft ? null : `INV-${year}-${String(++n).padStart(4, '0')}`,
      clientId, date, due: addDays(date, term), issued: !draft, inclusive: false, lines, payments: [], note: '',
    };
    if (paid === 'full' || paid === 'half') {
      const amount = round(totals(base).gross * (paid === 'full' ? 1 : 0.5));
      base.payments = [{ id: `p-${num}`, date: addDays(date, Math.min(ago, 14)), amount }];
    }
    return base;
  };
  return [
    inv(1001, 'c1', 196, [line('a', 'تأثيث مكاتب إدارية', 4, 2350), line('b', 'تركيب وتجهيز', 1, 900)], 'full'),
    inv(1002, 'c2', 158, [line('a', 'كراسي مكتبية مريحة', 12, 620)], 'full'),
    inv(1003, 'c4', 122, [line('a', 'رفوف تخزين معدنية', 8, 410), line('b', 'خدمة توصيل', 1, 250)], 'none'),
    inv(1004, 'c3', 97, [line('a', 'طاولة اجتماعات', 1, 4800)], 'half'),
    inv(1005, 'c5', 76, [line('a', 'خزائن ملفات', 6, 780), line('b', 'كتيبات إرشادية مطبوعة', 200, 6, 0)], 'none'),
    inv(1006, 'c1', 64, [line('a', 'قواطع زجاجية', 5, 1900)], 'full'),
    inv(1007, 'c6', 47, [line('a', 'طقم استقبال', 1, 6200), line('b', 'إضاءة مكتبية', 10, 145)], 'none'),
    inv(1008, 'c2', 33, [line('a', 'أحبار وقرطاسية', 30, 85)], 'full'),
    inv(1009, 'c4', 19, [line('a', 'طاولات خدمة', 7, 540)], 'half'),
    inv(1010, 'c3', 11, [line('a', 'تصميم مساحة العمل', 1, 3500), line('b', 'مكاتب قابلة للتعديل', 3, 1650)], 'none'),
    inv(1011, 'c5', 4, [line('a', 'كراسي انتظار', 16, 295)], 'none'),
    inv(1012, 'c1', 1, [line('a', 'لوحات إعلانات حائطية', 4, 380), line('b', 'تركيب', 1, 200)], 'draft'),
  ];
}

function seedExpenses(): Expense[] {
  const rows: [number, string, string, number, boolean][] = [
    [2, 'ناقلات الوسط', 'نقل وشحن', 920, true], [5, 'شبكة الاتصال المنزلي', UNSORTED, 460, true], [9, 'رواتب الفريق', 'رواتب', 9800, false],
    [15, 'مستودع الأخشاب', 'مشتريات بضاعة', 7130, true], [24, 'مكتب العقار', 'إيجار', 5750, true], [31, 'ورشة اللافتات', UNSORTED, 1150, true],
    [39, 'رواتب الفريق', 'رواتب', 9800, false], [48, 'مستودع الأخشاب', 'مشتريات بضاعة', 4600, true], [57, 'ناقلات الوسط', 'نقل وشحن', 690, true],
    [69, 'رواتب الفريق', 'رواتب', 9800, false], [81, 'مكتب العقار', 'إيجار', 5750, true], [94, 'وكالة الترويج', 'تسويق', 2875, true],
    [108, 'مستودع الأخشاب', 'مشتريات بضاعة', 6325, true], [129, 'رواتب الفريق', 'رواتب', 9800, false], [150, 'مكتب العقار', 'إيجار', 5750, true],
    [171, 'شركة الكهرباء المحلية', 'مرافق واتصالات', 805, true],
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
  const amount = num(l.qty) * num(l.price);
  const r = l.rate / 100;
  const net = round(inclusive ? amount / (1 + r) : amount);
  const gross = round(inclusive ? amount : amount * (1 + r));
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

const nextNo = (all: Invoice[], prefix: string) => {
  const last = all.reduce((m, i) => (i.no?.startsWith(prefix) ? Math.max(m, Number(i.no.slice(-4))) : m), 0);
  return `${prefix}-${todayIso().slice(0, 4)}-${String(last + 1).padStart(4, '0')}`;
};
const clientName = (id: string) => clients.find((c) => c.id === id)?.name ?? 'بلا عميل';
const fullDate = (iso: string) => (iso ? gDate(iso, { day: 'numeric', month: 'short', year: 'numeric' }) : 'بلا تاريخ');

/* ───────── المسارات ───────── */
const pages = ['overview', 'invoices', 'invoice', 'expenses', 'vat', 'clients'] as const;
type Page = (typeof pages)[number];
type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;
type Notify = (text: string, tone?: 'ok' | 'err') => void;
type SetInvoices = (f: (all: Invoice[]) => Invoice[]) => void;
interface Nav { go: Go; href: Href }

const tabs: { id: Page; label: string; icon: IconName }[] = [
  { id: 'overview', label: 'الملخص', icon: 'chart' },
  { id: 'invoices', label: 'الفواتير', icon: 'receipt' },
  { id: 'expenses', label: 'المصروفات', icon: 'wallet' },
  { id: 'vat', label: 'الضريبة', icon: 'pie' },
  { id: 'clients', label: 'العملاء', icon: 'users' },
];
const pageTitle: Record<Page, string> = { overview: 'الملخص', invoices: 'الفواتير', invoice: 'فاتورة', expenses: 'المصروفات', vat: 'الإقرار الضريبي', clients: 'العملاء' };

function NotFound({ what, to, nav }: { what: string; to: Page; nav: Nav }) {
  return (
    <div className={x.sheet}>
      <h1>{what} غير موجود</h1>
      <Empty icon="search" title="لا يوجد سجل بهذا الرقم" hint="ربما حُذفت المسودة أو أُعيدت البيانات." action={<Link to={nav.href(to)} go={() => nav.go(to)} className={s.btnPrimary}>العودة إلى {pageTitle[to]}</Link>} />
    </div>
  );
}

/* ───────── الملخص ───────── */
function Overview({ invoices, expenses, nav }: { invoices: Invoice[]; expenses: Expense[]; nav: Nav }) {
  const today = todayIso();
  const since = addDays(today, -90);
  const payments = invoices.flatMap((i) => i.payments);
  const collected = round(payments.filter((p) => p.date > since).reduce((a, p) => a + p.amount, 0));
  const spent = round(expenses.filter((e) => e.date > since).reduce((a, e) => a + e.amount, 0));
  const billed = round(invoices.filter((i) => i.issued && i.date > since).reduce((a, i) => a + totals(i).gross * (i.kind === 'credit' ? -1 : 1), 0));
  const open = invoices
    .map((inv) => ({ inv, a: account(inv, invoices) }))
    .filter((r) => r.a.due > 0)
    .sort((a, b) => a.inv.due.localeCompare(b.inv.due));
  const receivable = round(open.reduce((a, r) => a + r.a.due, 0));
  const aged = buckets.map((b, i) => ({
    ...b,
    sum: round(open.filter((r) => {
      const age = daysBetween(r.inv.date, today);
      return age <= b.max && age > (i ? buckets[i - 1].max : -Infinity);
    }).reduce((a, r) => a + r.a.due, 0)),
  }));

  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(`${today.slice(0, 7)}-15T00:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() - (5 - i));
    const key = d.toISOString().slice(0, 7);
    const income = payments.filter((p) => p.date.startsWith(key)).reduce((a, p) => a + p.amount, 0);
    const out = expenses.filter((e) => e.date.startsWith(key)).reduce((a, e) => a + e.amount, 0);
    return { key, label: gDate(`${key}-15`, { month: 'short' }), income, out };
  });
  const peak = Math.max(1, ...months.flatMap((m) => [m.income, m.out]));

  return (
    <div className={`${x.page} ${s.enter}`}>
      <header className={x.head}>
        <h1>دفتر آخر 90 يوماً</h1>
        <p>حتى {fullDate(today)}</p>
      </header>

      <section className={x.equation} aria-label="صافي النقد">
        <div><span>المقبوضات</span><strong>{money(collected)}</strong></div>
        <i aria-hidden="true">−</i>
        <div><span>المصروفات</span><strong>{money(spent)}</strong></div>
        <i aria-hidden="true">=</i>
        <div className={x.result}>
          <span>صافي النقد {collected - spent < 0 ? '(عجز)' : '(فائض)'}</span>
          <strong>{money(round(collected - spent))}</strong>
        </div>
      </section>
      <p className={x.aside}>
        المبيعات المفوترة في الفترة <b>{money(billed)}</b>، ولك عند العملاء الآن <b>{money(receivable)}</b>.
      </p>

      <div className={x.two}>
        <section className={x.sheet}>
          <h2>التدفق النقدي الشهري</h2>
          <div
            className={x.chart}
            role="img"
            aria-label={`التدفق النقدي: ${months.map((m) => `${m.label} داخل ${sar(m.income)} وخارج ${sar(m.out)}`).join('، ')}`}
          >
            {months.map((m) => (
              <div key={m.key} className={x.month}>
                <div className={x.bars}>
                  <i className={x.in} style={{ height: `${(m.income / peak) * 100}%` }} />
                  <i className={x.out} style={{ height: `${(m.out / peak) * 100}%` }} />
                </div>
                <span>{m.label}</span>
              </div>
            ))}
          </div>
          <div className={x.legend}>
            <span><i className={x.in} />داخل (مصمت)</span>
            <span><i className={x.out} />خارج (مخطط)</span>
          </div>
        </section>

        <section className={x.sheet}>
          <h2>أعمار الذمم المدينة</h2>
          <p className={s.small}>حسب عدد الأيام منذ إصدار الفاتورة</p>
          {receivable > 0 ? (
            <>
              <div className={x.ageBar} role="img" aria-label={aged.map((b) => `${b.label}: ${sar(b.sum)}`).join('، ')}>
                {aged.map((b, i) => b.sum > 0 && <i key={b.label} className={x[`age${i}`]} style={{ flexGrow: b.sum }} />)}
              </div>
              <dl className={x.ageList}>
                {aged.map((b, i) => (
                  <div key={b.label}>
                    <dt><i className={x[`age${i}`]} />{b.label}</dt>
                    <dd>{money(b.sum)}</dd>
                  </div>
                ))}
              </dl>
            </>
          ) : (
            <Empty icon="check" title="لا توجد ذمم مفتوحة" />
          )}
        </section>
      </div>

      <section className={x.sheet}>
        <div className={s.spread}>
          <h2>فواتير تنتظر التحصيل</h2>
          <Link to={nav.href('invoices')} go={() => nav.go('invoices')} className={x.more}>كل الفواتير</Link>
        </div>
        {open.length === 0 ? (
          <Empty icon="inbox" title="كل الفواتير محصّلة" />
        ) : (
          <ul className={x.rows}>
            {open.slice(0, 6).map(({ inv, a }) => {
              const late = daysBetween(inv.due, today);
              return (
                <li key={inv.id}>
                  <Link to={nav.href('invoice', inv.id)} go={() => nav.go('invoice', inv.id)} className={x.row}>
                    <span className={x.no}>{inv.no}</span>
                    <span className={x.who}>{clientName(inv.clientId)}</span>
                    <span className={late > 0 ? x.late : x.when}>{late > 0 ? `تأخرت ${arCount(late, 'يوماً واحداً', 'يومين', 'أيام', 'يوماً')}` : late === 0 ? 'تستحق اليوم' : `تستحق خلال ${arCount(-late, 'يوم واحد', 'يومين', 'أيام', 'يوماً')}`}</span>
                    <strong className={x.amt}>{money(a.rest)}</strong>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

/* ───────── قائمة الفواتير ───────── */
type Filter = 'all' | Status;
const filters: Filter[] = ['all', 'draft', 'open', 'overdue', 'paid', 'void', 'credit'];

function Invoices({ invoices, onNew, nav }: { invoices: Invoice[]; onNew: () => void; nav: Nav }) {
  const [filter, setFilter] = useState<Filter>('all');
  const [q, setQ] = useState('');
  const rows = invoices
    .map((inv) => ({ inv, a: account(inv, invoices) }))
    .sort((a, b) => Number(a.inv.issued) - Number(b.inv.issued) || b.inv.date.localeCompare(a.inv.date));
  const shown = rows.filter((r) => (filter === 'all' || r.a.status === filter) && `${r.inv.no ?? 'مسودة'} ${clientName(r.inv.clientId)}`.toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <div className={x.page}>
      <header className={x.head}>
        <h1>الفواتير</h1>
        <button type="button" className={s.btnPrimary} onClick={onNew}><Icon name="plus" />فاتورة جديدة</button>
      </header>
      <div className={x.filters} role="group" aria-label="تصفية حسب الحالة">
        {filters.map((f) => (
          <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}>
            {f === 'all' ? 'الكل' : statusInfo[f].label}
            <span className={s.num}>{f === 'all' ? rows.length : rows.filter((r) => r.a.status === f).length}</span>
          </button>
        ))}
      </div>
      <label className={s.field}>
        <span>بحث برقم الفاتورة أو اسم العميل</span>
        <input className={s.input} type="search" value={q} onChange={(e) => setQ(e.target.value)} />
      </label>
      <section className={x.sheet}>
        {shown.length === 0 ? (
          <Empty icon="search" title="لا نتائج مطابقة" action={<button type="button" className={s.btn} onClick={() => { setQ(''); setFilter('all'); }}>مسح البحث والتصفية</button>} />
        ) : (
          <ul className={x.rows}>
            {shown.map(({ inv, a }) => (
              <li key={inv.id}>
                <Link to={nav.href('invoice', inv.id)} go={() => nav.go('invoice', inv.id)} className={x.row}>
                  <span className={x.no}>{inv.no ?? 'بلا رقم'}</span>
                  <span className={x.who}>{clientName(inv.clientId)}<small>{fullDate(inv.date)}</small></span>
                  <span><Tag t={statusInfo[a.status].tone}>{statusInfo[a.status].label}</Tag></span>
                  <strong className={x.amt}>{money(inv.kind === 'credit' ? -a.total : a.total)}</strong>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/* ───────── معاينة الورقة ───────── */
function DemoQr({ seed }: { seed: string }) {
  let h = [...seed].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  const cells: string[] = [];
  for (let r = 0; r < 17; r++)
    for (let c = 0; c < 17; c++) {
      h = (h * 1103515245 + 12345) >>> 0;
      const corner = (r < 6 && c < 6) || (r < 6 && c > 10) || (r > 10 && c < 6);
      if (!corner && (h >>> 16) % 2) cells.push(`M${c} ${r}h1v1h-1z`);
    }
  return (
    <figure className={x.qr}>
      <svg viewBox="-1 -1 19 19" role="img" aria-label="مربع زخرفي تجريبي غير قابل للمسح">
        <path d={cells.join('')} fill="currentColor" />
        {[[0, 0], [12, 0], [0, 12]].map(([cx, cy]) => (
          <path key={`${cx}-${cy}`} d={`M${cx} ${cy}h5v5h-5zM${cx + 1} ${cy + 1}v3h3v-3zM${cx + 2} ${cy + 2}h1v1h-1z`} fill="currentColor" fillRule="evenodd" />
        ))}
      </svg>
      <figcaption>تجريبي</figcaption>
    </figure>
  );
}

function Paper({ inv, original }: { inv: Invoice; original?: Invoice }) {
  const t = totals(inv);
  const client = clients.find((c) => c.id === inv.clientId);
  const title = inv.kind === 'credit' ? 'إشعار دائن' : 'فاتورة ضريبية';
  return (
    <article className={x.paper} aria-label="معاينة الفاتورة بحجم A4">
      {!inv.issued && <span className={x.watermark} aria-hidden="true">مسودة</span>}
      <header>
        <div>
          <b>{seller.name}</b>
          <span>{seller.address}</span>
          <span>الرقم الضريبي (تجريبي): <bdi>{seller.vatNo}</bdi></span>
        </div>
        <div>
          <h2>{title}</h2>
          <span><bdi>{inv.no ?? 'يُرقَّم عند الإصدار'}</bdi></span>
          {original && <span>على الفاتورة <bdi>{original.no}</bdi></span>}
        </div>
      </header>
      <div className={x.meta}>
        <div><small>العميل</small><b>{client?.name ?? 'لم يُحدَّد بعد'}</b><span>{client?.city}</span></div>
        <div><small>تاريخ الإصدار</small><b>{fullDate(inv.date)}</b></div>
        {inv.kind === 'invoice' && <div><small>تاريخ الاستحقاق</small><b>{fullDate(inv.due)}</b></div>}
      </div>
      <table>
        <thead>
          <tr><th>البيان</th><th>الكمية</th><th>السعر</th><th>الضريبة</th><th>الإجمالي</th></tr>
        </thead>
        <tbody>
          {inv.lines.map((l) => {
            const v = lineAmounts(l, inv.inclusive);
            return (
              <tr key={l.id}>
                <td>{l.desc || 'بند بلا وصف'}</td>
                <td><bdi>{num(l.qty)}</bdi></td>
                <td><bdi>{num(l.price).toLocaleString('en-US')}</bdi></td>
                <td><bdi>{v.vat.toLocaleString('en-US')}</bdi></td>
                <td><bdi>{v.gross.toLocaleString('en-US')}</bdi></td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <footer>
        <DemoQr seed={inv.id} />
        <dl>
          <div><dt>الإجمالي قبل الضريبة</dt><dd>{money(t.net)}</dd></div>
          <div><dt>ضريبة القيمة المضافة</dt><dd>{money(t.vat)}</dd></div>
          <div className={x.grand}><dt>الإجمالي المستحق</dt><dd>{money(t.gross)}</dd></div>
        </dl>
      </footer>
      <p>{inv.note && `${inv.kind === 'credit' ? 'السبب' : 'ملاحظة'}: ${inv.note}. `}أسعار البنود {inv.inclusive ? 'شاملة' : 'غير شاملة'} الضريبة. مستند تجريبي للعرض فقط.</p>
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

function Editor({ inv, onChange, errors }: { inv: Invoice; onChange: (patch: Partial<Invoice>) => void; errors: Errors }) {
  const setLine = (id: string, patch: Partial<Line>) => onChange({ lines: inv.lines.map((l) => (l.id === id ? { ...l, ...patch } : l)) });
  return (
    <div className={s.stack}>
      <div className={s.formGrid}>
        <label className={s.field}>
          <span>العميل</span>
          <select className={s.input} value={inv.clientId} aria-invalid={!!errors.clientId} onChange={(e) => onChange({ clientId: e.target.value })}>
            <option value="">اختر العميل</option>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <Err text={errors.clientId} />
        </label>
        <label className={s.field}>
          <span>تاريخ الإصدار</span>
          <input className={s.input} type="date" max={todayIso()} value={inv.date} aria-invalid={!!errors.date} onChange={(e) => onChange({ date: e.target.value })} />
          <Err text={errors.date} />
        </label>
        <label className={s.field}>
          <span>تاريخ الاستحقاق</span>
          <input className={s.input} type="date" min={inv.date} value={inv.due} aria-invalid={!!errors.due} onChange={(e) => onChange({ due: e.target.value })} />
          <Err text={errors.due} />
        </label>
      </div>

      <div className={x.mode}>
        <span>الأسعار المدخلة</span>
        <div className={s.segmented}>
          <button type="button" aria-pressed={!inv.inclusive} onClick={() => onChange({ inclusive: false })}>غير شاملة الضريبة</button>
          <button type="button" aria-pressed={inv.inclusive} onClick={() => onChange({ inclusive: true })}>شاملة الضريبة</button>
        </div>
      </div>

      <ul className={x.lines}>
        {inv.lines.map((l, i) => {
          const v = lineAmounts(l, inv.inclusive);
          return (
            <li key={l.id}>
              <label className={`${s.field} ${x.desc}`}>
                <span>وصف البند {i + 1}</span>
                <input className={s.input} value={l.desc} aria-invalid={!!errors[`${l.id}-desc`]} onChange={(e) => setLine(l.id, { desc: e.target.value })} />
                <Err text={errors[`${l.id}-desc`]} />
              </label>
              <label className={s.field}>
                <span>الكمية</span>
                <input className={s.input} type="number" min="0" inputMode="decimal" value={l.qty} aria-invalid={!!errors[`${l.id}-qty`]} onChange={(e) => setLine(l.id, { qty: e.target.value })} />
                <Err text={errors[`${l.id}-qty`]} />
              </label>
              <label className={s.field}>
                <span>سعر الوحدة</span>
                <input className={s.input} type="number" min="0" inputMode="decimal" value={l.price} aria-invalid={!!errors[`${l.id}-price`]} onChange={(e) => setLine(l.id, { price: e.target.value })} />
                <Err text={errors[`${l.id}-price`]} />
              </label>
              <label className={s.field}>
                <span>نسبة الضريبة</span>
                <select className={s.input} value={l.rate} onChange={(e) => setLine(l.id, { rate: e.target.value === '0' ? 0 : 15 })}>
                  <option value="15">15%</option>
                  <option value="0">صفرية</option>
                </select>
              </label>
              <div className={x.lineSum}>
                <span>صافي {money(v.net)}، ضريبة {money(v.vat)}</span>
                <strong>{money(v.gross)}</strong>
              </div>
              <button type="button" className={x.iconBtn} aria-label={`حذف البند ${i + 1}`} disabled={inv.lines.length === 1} onClick={() => onChange({ lines: inv.lines.filter((r) => r.id !== l.id) })}>
                <Icon name="trash" />
              </button>
            </li>
          );
        })}
      </ul>
      <Err text={errors.lines} />
      <button type="button" className={`${s.btn} ${x.addLine}`} onClick={() => onChange({ lines: [...inv.lines, line(uid(), '', 1, 0)] })}>
        <Icon name="plus" />إضافة بند
      </button>
      <label className={s.field}>
        <span>ملاحظة على الفاتورة (اختياري)</span>
        <input className={s.input} value={inv.note} onChange={(e) => onChange({ note: e.target.value })} />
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
    const lines = left.filter((r) => num(qty[r.l.id])).map((r) => ({ ...r.l, id: uid(), ref: r.l.id, qty: qty[r.l.id] }));
    if (!lines.length) return setError('حدد كمية لبند واحد على الأقل');
    if (!reason.trim()) return setError('اكتب سبب الإشعار');
    run(() => onDone(lines, reason.trim()));
  };
  return (
    <Dialog title={`إشعار دائن على ${inv.no}`} onClose={onClose}>
      <form className={s.stack} onSubmit={submit} noValidate>
        {left.map((r) => (
          <label key={r.l.id} className={s.field}>
            <span>{r.l.desc}: الكمية المرتجعة (المتاح {r.max})</span>
            <input className={s.input} type="number" min="0" max={r.max} value={qty[r.l.id]} onChange={(e) => setQty({ ...qty, [r.l.id]: e.target.value })} />
          </label>
        ))}
        <label className={s.field}>
          <span>سبب الإشعار</span>
          <input className={s.input} value={reason} onChange={(e) => setReason(e.target.value)} />
        </label>
        <Err text={error} />
        <div className={s.row}>
          <button type="submit" className={s.btnPrimary} disabled={pending}>{pending ? 'جارٍ الإصدار' : 'إصدار الإشعار'}</button>
          <button type="button" className={s.btn} onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Dialog>
  );
}

function InvoiceView({ inv, all, setInvoices, show, nav }: { inv: Invoice; all: Invoice[]; setInvoices: SetInvoices; show: Notify; nav: Nav }) {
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
      setInvoices((list) => list.map((i) => (i.id === inv.id ? { ...i, issued: true, no: nextNo(list, 'INV') } : i)));
      setDialog(null);
      show('صدرت الفاتورة وأُقفل تعديلها');
    });
  const record = (e: FormEvent) => {
    e.preventDefault();
    const amount = round(num(pay));
    if (!amount || amount > a.rest) return setPayError(`أدخل مبلغاً بين 0.01 و${a.rest.toLocaleString('en-US')}`);
    setPayError('');
    runPay(() => {
      patch({ payments: [...inv.payments, { id: uid(), date: todayIso(), amount }] });
      setPay('');
      show('سُجّلت الدفعة في كشف العميل');
    });
  };
  const credit = (lines: Line[], reason: string) => {
    const id = `crn-${uid()}`;
    setInvoices((list) => [...list, { id, kind: 'credit', no: nextNo(list, 'CRN'), clientId: inv.clientId, date: todayIso(), due: todayIso(), issued: true, inclusive: inv.inclusive, lines, payments: [], creditOf: inv.id, note: reason }]);
    setDialog(null);
    show('صدر الإشعار الدائن');
    nav.go('invoice', id);
  };
  const remove = () => {
    setDialog(null);
    nav.go('invoices');
    setInvoices((list) => list.filter((i) => i.id !== inv.id));
    show('حُذفت المسودة');
  };

  return (
    <>
      <div className={x.page}>
        <header className={x.head}>
          <div>
            <Link to={nav.href('invoices')} go={() => nav.go('invoices')} className={x.back}><Icon name="arrowR" size={16} />الفواتير</Link>
            <h1>{inv.no ?? 'مسودة فاتورة جديدة'}</h1>
          </div>
          <Tag t={statusInfo[a.status].tone}>{statusInfo[a.status].label}</Tag>
        </header>

        <div className={x.work}>
          <section className={x.sheet}>
            {!inv.issued ? (
              <>
                <Editor inv={inv} onChange={patch} errors={errors} />
                <div className={x.actions}>
                  <button type="button" className={s.btnPrimary} onClick={askIssue}><Icon name="check" />إصدار الفاتورة</button>
                  <button type="button" className={s.btnDanger} onClick={() => setDialog('delete')}>حذف المسودة</button>
                  <span className={s.small}>تُحفظ المسودة تلقائياً</span>
                </div>
              </>
            ) : (
              <div className={s.stack}>
                <p className={x.locked}>
                  <Icon name="lock" />
                  {inv.kind === 'credit' ? 'الإشعار الدائن صادر ولا يقبل التعديل.' : 'الفاتورة صادرة ومقفلة. التصحيح يكون بإشعار دائن فقط.'}
                </p>
                {original && (
                  <Link to={nav.href('invoice', original.id)} go={() => nav.go('invoice', original.id)} className={s.btn}>عرض الفاتورة الأصلية {original.no}</Link>
                )}
                {inv.kind === 'invoice' && (
                  <>
                    <dl className={x.sums}>
                      <div><dt>إجمالي الفاتورة</dt><dd>{money(a.total)}</dd></div>
                      <div><dt>المدفوع</dt><dd>{money(a.paid)}</dd></div>
                      <div><dt>إشعارات دائنة</dt><dd>{money(a.credited)}</dd></div>
                      <div><dt>{a.rest < 0 ? 'رصيد للعميل' : 'المتبقي'}</dt><dd>{money(Math.abs(a.rest))}</dd></div>
                    </dl>
                    {a.due > 0 && (
                      <form className={x.pay} onSubmit={record} noValidate>
                        <label className={`${s.field} ${s.grow}`}>
                          <span>دفعة مستلمة اليوم</span>
                          <input className={s.input} type="number" min="0" inputMode="decimal" placeholder={String(a.rest)} value={pay} aria-invalid={!!payError} onChange={(e) => setPay(e.target.value)} />
                        </label>
                        <button type="submit" className={s.btnPrimary} disabled={paying}>{paying ? 'جارٍ التسجيل' : 'تسجيل الدفعة'}</button>
                        <Err text={payError} />
                      </form>
                    )}
                    {credits.length > 0 && (
                      <ul className={x.rows}>
                        {credits.map((c) => (
                          <li key={c.id}>
                            <Link to={nav.href('invoice', c.id)} go={() => nav.go('invoice', c.id)} className={x.miniRow}>
                              <span className={x.no}>{c.no}</span><strong>{money(-totals(c).gross)}</strong>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                    <div className={s.row}>
                      <button type="button" className={s.btn} disabled={a.status === 'void'} onClick={() => setDialog('credit')}><Icon name="refresh" />إصدار إشعار دائن</button>
                      <Link to={nav.href('clients', inv.clientId)} go={() => nav.go('clients', inv.clientId)} className={s.btn}>كشف حساب العميل</Link>
                    </div>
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
          <p>ستصدر بمبلغ {money(a.total)} للعميل {clientName(inv.clientId)}. بعد الإصدار لا يمكن تعديلها أو حذفها.</p>
          <div className={x.actions}>
            <button type="button" className={s.btnPrimary} onClick={issue} disabled={issuing}>{issuing ? 'جارٍ الإصدار' : 'تأكيد الإصدار'}</button>
            <button type="button" className={s.btn} onClick={() => setDialog(null)} disabled={issuing}>متابعة التعديل</button>
          </div>
        </Dialog>
      )}
      {dialog === 'delete' && (
        <Dialog title="حذف المسودة" onClose={() => setDialog(null)}>
          <p>ستُحذف هذه المسودة وبنودها نهائياً.</p>
          <div className={x.actions}>
            <button type="button" className={s.btnDanger} onClick={remove}>حذف المسودة</button>
            <button type="button" className={s.btn} onClick={() => setDialog(null)}>إبقاؤها</button>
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
  const [removed, setRemoved] = useState<Expense | null>(null);
  const [pending, run] = usePending();
  const sorted = [...expenses].sort((a, b) => b.date.localeCompare(a.date));
  const shown = cat ? sorted.filter((e) => e.category === cat) : sorted;
  const sums = categories.map((c) => ({ c, sum: expenses.filter((e) => e.category === c).reduce((a, e) => a + e.amount, 0) })).filter((r) => r.sum > 0).sort((a, b) => b.sum - a.sum);
  const top = sums[0]?.sum ?? 1;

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
      show('أُضيف المصروف إلى الدفتر');
    }, 500);
  };
  const field = <K extends keyof typeof blank>(k: K, v: (typeof blank)[K]) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <div className={x.page}>
      <header className={x.head}><h1>المصروفات</h1></header>
      <form className={x.sheet} onSubmit={add} noValidate>
        <h2>قيد مصروف</h2>
        <div className={s.formGrid}>
          <label className={s.field}>
            <span>المورد</span>
            <input className={s.input} value={form.vendor} aria-invalid={!!errors.vendor} onChange={(e) => field('vendor', e.target.value)} />
            <Err text={errors.vendor} />
          </label>
          <label className={s.field}>
            <span>المبلغ المدفوع (ر.س)</span>
            <input className={s.input} type="number" min="0" inputMode="decimal" value={form.amount} aria-invalid={!!errors.amount} onChange={(e) => field('amount', e.target.value)} />
            <Err text={errors.amount} />
          </label>
          <label className={s.field}>
            <span>التصنيف</span>
            <select className={s.input} value={form.category} aria-invalid={!!errors.category} onChange={(e) => field('category', e.target.value)}>
              <option value="">اختر</option>
              {categories.map((c) => <option key={c}>{c}</option>)}
            </select>
            <Err text={errors.category} />
          </label>
          <label className={s.field}>
            <span>التاريخ</span>
            <input className={s.input} type="date" max={todayIso()} value={form.date} aria-invalid={!!errors.date} onChange={(e) => field('date', e.target.value)} />
            <Err text={errors.date} />
          </label>
        </div>
        <div className={x.actions}>
          <label className={x.check}>
            <input type="checkbox" checked={form.vatable} onChange={(e) => field('vatable', e.target.checked)} />
            المبلغ شامل ضريبة 15% بفاتورة ضريبية
          </label>
          <button type="submit" className={s.btnPrimary} disabled={pending}>{pending ? 'جارٍ القيد' : 'إضافة المصروف'}</button>
        </div>
      </form>

      <div className={x.twoRev}>
        <section className={x.sheet}>
          <h2>حسب التصنيف</h2>
          {sums.length === 0 && <Empty icon="pie" title="لا مصروفات بعد" />}
          <ul className={x.cats}>
            {sums.map((r) => (
              <li key={r.c}>
                <button type="button" aria-pressed={cat === r.c} onClick={() => setCat(cat === r.c ? '' : r.c)}>
                  <span>{r.c}</span>
                  <strong>{money(r.sum)}</strong>
                  <i style={{ inlineSize: `${(r.sum / top) * 100}%` }} />
                </button>
              </li>
            ))}
          </ul>
        </section>
        <section className={x.sheet}>
          <div className={s.spread}>
            <h2>{cat || 'سجل المصروفات'}</h2>
            {cat && <button type="button" className={`${s.btn} ${x.tap}`} onClick={() => setCat('')}>عرض الكل</button>}
          </div>
          {removed && (
            <p className={x.undo} role="status">
              حُذف مصروف {removed.vendor}
              <button type="button" className={`${s.btn} ${x.tap}`} onClick={() => { setExpenses((l) => [...l, removed]); setRemoved(null); }}>تراجع</button>
            </p>
          )}
          {shown.length === 0 ? (
            <Empty icon="wallet" title="لا مصروفات في هذا العرض" />
          ) : (
            <ul className={x.rows}>
              {shown.map((e) => (
                <li key={e.id} className={x.expense}>
                  <span className={x.who}>{e.vendor}<small>{fullDate(e.date)}، {e.vatable ? 'بضريبة' : 'بلا ضريبة'}</small></span>
                  <select
                    className={`${s.input} ${e.category === UNSORTED ? x.unsorted : ''}`}
                    aria-label={`تصنيف مصروف ${e.vendor}`}
                    value={e.category}
                    onChange={(ev) => setExpenses((l) => l.map((r) => (r.id === e.id ? { ...r, category: ev.target.value } : r)))}
                  >
                    {categories.map((c) => <option key={c}>{c}</option>)}
                  </select>
                  <strong className={x.amt}>{money(e.amount)}</strong>
                  <button type="button" className={x.iconBtn} aria-label={`حذف مصروف ${e.vendor}`} onClick={() => { setRemoved(e); setExpenses((l) => l.filter((r) => r.id !== e.id)); }}>
                    <Icon name="trash" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

/* ───────── الإقرار الضريبي ───────── */
function Vat({ quarter, invoices, expenses, nav }: { quarter: string; invoices: Invoice[]; expenses: Expense[]; nav: Nav }) {
  const [reviewed, setReviewed] = usePersisted<Record<string, number>>('mizan:reviewed', {});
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
        <p>حساب تقديري من بيانات الدفتر، لا يُرسل إلى أي جهة</p>
      </header>
      <nav className={x.filters} aria-label="الربع">
        {recentQuarters().map((q) => (
          <Link key={q} to={nav.href('vat', q)} go={() => nav.go('vat', q)} current={q === quarter}>{quarterName(q)}</Link>
        ))}
      </nav>
      <section className={`${x.sheet} ${x.form}`}>
        {boxes.map((b) => (
          <table key={b.title}>
            <caption>{b.title}</caption>
            <thead><tr><th scope="col">البند</th><th scope="col">المبلغ</th><th scope="col">الضريبة</th></tr></thead>
            <tbody>
              {b.rows.map(([label, base, vat]) => <tr key={label}><th scope="row">{label}</th><td>{money(base)}</td><td>{money(vat)}</td></tr>)}
            </tbody>
            <tfoot><tr><th scope="row" colSpan={2}>{b.total[0]}</th><td>{money(b.total[1])}</td></tr></tfoot>
          </table>
        ))}
        <div className={x.netBox}>
          <span>{net >= 0 ? 'صافي الضريبة المستحقة للسداد' : 'رصيد ضريبي قابل للترحيل'}</span>
          <strong>{money(Math.abs(net))}</strong>
        </div>
        <div className={x.actions}>
          <button type="button" className={s.btnPrimary} disabled={mark === net} onClick={() => setReviewed({ ...reviewed, [quarter]: net })}>
            <Icon name="check" />{mark === net ? 'تمت المراجعة' : 'تعليم كمراجَع'}
          </button>
          {mark !== undefined && mark !== net && <Tag t="warn">تغيّرت البيانات بعد آخر مراجعة</Tag>}
        </div>
      </section>
      <section className={x.sheet}>
        <h2>المستندات الداخلة في الحساب</h2>
        <p className={s.small}>المستندات: {docs.length}، المصروفات: {spend.length}</p>
        {docs.length === 0 ? (
          <Empty icon="doc" title="لا فواتير صادرة في هذا الربع" />
        ) : (
          <ul className={x.rows}>
            {docs.map((d) => (
              <li key={d.id}>
                <Link to={nav.href('invoice', d.id)} go={() => nav.go('invoice', d.id)} className={x.row}>
                  <span className={x.no}>{d.no}</span>
                  <span className={x.who}>{clientName(d.clientId)}</span>
                  <span className={x.when}>{fullDate(d.date)}</span>
                  <strong className={x.amt}>ضريبة {money(totals(d).vat * (d.kind === 'credit' ? -1 : 1))}</strong>
                </Link>
              </li>
            ))}
          </ul>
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
  const [q, setQ] = useState('');
  const client = clients.find((c) => c.id === (id || clients[0].id));
  if (!client) return <NotFound what="العميل" to="clients" nav={nav} />;
  const rows = statement(client.id, invoices);
  const balance = rows.at(-1)?.balance ?? 0;
  const list = clients.filter((c) => `${c.name} ${c.city} ${c.phone}`.includes(q.trim()));

  return (
    <div className={x.page}>
      <header className={x.head}><h1>العملاء</h1></header>
      <div className={x.twoRev}>
        <section className={x.sheet}>
          <label className={s.field}>
            <span>بحث عن عميل</span>
            <input className={s.input} type="search" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
          {list.length === 0 && <Empty icon="search" title="لا عميل مطابق" action={<button type="button" className={s.btn} onClick={() => setQ('')}>مسح البحث</button>} />}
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
        <section className={x.sheet} aria-label={`كشف حساب ${client.name}`}>
          <h2>كشف حساب {client.name}</h2>
          <p className={s.small}>{client.city}، <bdi>{client.phone}</bdi></p>
          {rows.length === 0 ? (
            <Empty icon="doc" title="لا حركات على هذا الحساب بعد" />
          ) : (
            <div className={x.scroll}>
              <table className={x.statement}>
                <thead><tr><th>التاريخ</th><th>الحركة</th><th>مدين</th><th>دائن</th><th>الرصيد</th></tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.key}>
                      <td>{fullDate(r.date)}</td>
                      <td><Link to={nav.href('invoice', r.to)} go={() => nav.go('invoice', r.to)}>{r.text}</Link></td>
                      <td>{r.debit ? money(r.debit) : ''}</td>
                      <td>{r.credit ? money(r.credit) : ''}</td>
                      <td>{money(r.balance)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className={x.netBox}>
            <span>{balance < 0 ? 'رصيد دائن للعميل' : 'الرصيد المستحق على العميل'}</span>
            <strong>{money(Math.abs(balance))}</strong>
          </div>
        </section>
      </div>
    </div>
  );
}

/* ───────── التطبيق ───────── */
export default function Mizan() {
  const { page, param, go, href } = useRoute('mizan', pages, pages[0]);
  const [invoices, setInvoices] = usePersisted<Invoice[]>('mizan:invoices', seedInvoices);
  const [expenses, setExpenses] = usePersisted<Expense[]>('mizan:expenses', seedExpenses);
  const [toast, show] = useToast();
  const nav: Nav = { go, href };
  const current = page === 'invoice' ? invoices.find((i) => i.id === param) : undefined;
  useTitle(`${current?.no ?? pageTitle[page]} — ميزان`);

  const newDraft = () => {
    const id = `inv-${uid()}`;
    const date = todayIso();
    setInvoices((all) => [...all, { id, kind: 'invoice', no: null, clientId: '', date, due: addDays(date, 30), issued: false, inclusive: false, lines: [line(uid(), '', 1, 0)], payments: [], note: '' }]);
    go('invoice', id);
  };
  const quarter = param || quarterKey(todayIso());
  const active = page === 'invoice' ? 'invoices' : page;

  return (
    <div className={x.theme}>
      <div className={x.top}>
        <div className={x.brand}>
          <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">
            <path d="M16 4v24M8 28h16M5 9h22M5 9l-3 9h6zM27 9l-3 9h6z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
          </svg>
          <b>ميزان</b>
          <span>{seller.name}</span>
        </div>
        <nav className={x.tabs} aria-label="أقسام ميزان">
          {tabs.map((t) => (
            <Link key={t.id} to={href(t.id)} go={() => go(t.id)} current={active === t.id} className={x.tab}>
              <Icon name={t.icon} size={18} />
              <span>{t.label}</span>
            </Link>
          ))}
        </nav>
      </div>

      <main className={x.main}>
        {page === 'overview' && <Overview invoices={invoices} expenses={expenses} nav={nav} />}
        {page === 'invoices' && <Invoices invoices={invoices} onNew={newDraft} nav={nav} />}
        {page === 'invoice' && (current ? <InvoiceView key={current.id} inv={current} all={invoices} setInvoices={setInvoices} show={show} nav={nav} /> : <NotFound what="المستند" to="invoices" nav={nav} />)}
        {page === 'expenses' && <Expenses expenses={expenses} setExpenses={setExpenses} show={show} />}
        {page === 'vat' && (recentQuarters().includes(quarter) ? <Vat quarter={quarter} invoices={invoices} expenses={expenses} nav={nav} /> : <NotFound what="الربع" to="vat" nav={nav} />)}
        {page === 'clients' && <Clients id={param} invoices={invoices} nav={nav} />}
      </main>

      <Toast toast={toast} />
    </div>
  );
}
