import '@fontsource/almarai/400.css';
import '@fontsource/almarai/700.css';
import '@fontsource/noto-naskh-arabic/700.css';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { arCount, gDate, sar, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, daysBetween, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Dialog, Link, s, Toast, type Tone } from '../ui';
import x from './mushtarayat.module.css';

/* ───────── types ───────── */
interface Line { id: string; name: string; unit: string; qty: number; est: number; }
interface Quote { supplier: string; prices: Record<string, number>; days: number; terms: number; }
interface Case {
  id: string;
  n: number;
  title: string;
  dept: string;
  requester: string;
  created: string;
  need: string;
  lines: Line[];
  approvals: { role: RoleId; date: string }[];
  rejected?: string;
  rfq?: { date: string; due: string; suppliers: string[] };
  quotes?: Quote[];
  award?: { supplier: string; reason: string; date: string };
  po?: { date: string };
  grn?: { date: string; received: Record<string, number>; rejected: Record<string, number>; note: string };
  invoice?: { no: string; date: string; qty: Record<string, number>; price: Record<string, number>; note: string; credit?: string };
  paid?: string;
}
type RoleId = 'dept' | 'proc' | 'fin' | 'ceo';
interface Limits { proc: number; fin: number; ceo: number; }

const roles: Record<RoleId, { title: string; name: string }> = {
  dept: { title: 'مدير القسم', name: 'نورة سعد العتيبي' },
  proc: { title: 'مدير المشتريات', name: 'خالد عوض الزهراني' },
  fin: { title: 'المدير المالي', name: 'ريم فهد القحطاني' },
  ceo: { title: 'الرئيس التنفيذي', name: 'أحمد سمير الحلبي' },
};
const roleOrder: RoleId[] = ['dept', 'proc', 'fin', 'ceo'];
const departments = ['تقنية المعلومات', 'المرافق', 'التشغيل', 'التسويق', 'الموارد البشرية'];
const units = ['قطعة', 'صندوق', 'متر', 'طقم', 'رخصة'];

interface Supplier { id: string; name: string; city: string; phone: string; field: string; factor: number; days: number; terms: number; quality?: number; onTime?: number; response?: number; }
const seedSuppliers: Supplier[] = [
  { id: 'rawabi', name: 'مؤسسة الروابي للتوريد', city: 'الرياض', phone: '0551204478', field: 'أثاث وتجهيزات', factor: 0.96, days: 12, terms: 30, quality: 91, onTime: 84, response: 88 },
  { id: 'sahel', name: 'شركة الساحل الشرقي للتقنية', city: 'الدمام', phone: '0509931265', field: 'أجهزة وشبكات', factor: 1.02, days: 6, terms: 45, quality: 95, onTime: 93, response: 90 },
  { id: 'najd', name: 'بيت نجد للمستلزمات', city: 'بريدة', phone: '', field: 'مستهلكات مكتبية', factor: 0.93, days: 18, terms: 15, quality: 78, onTime: 69, response: 72 },
  { id: 'hijaz', name: 'مجموعة درب الحجاز', city: 'جدة', phone: '0562240913', field: 'صيانة ومرافق', factor: 1.05, days: 8, terms: 60, quality: 88, onTime: 90, response: 81 },
  { id: 'jibal', name: 'توريدات جبال عسير', city: 'أبها', phone: '0548876031', field: 'معدات تشغيل', factor: 0.99, days: 14, terms: 30, quality: 84, onTime: 76, response: 94 },
];
const rs = (n: number) => sar(n, 2);
const nameOf = (list: Supplier[], id: string) => list.find((p) => p.id === id)?.name ?? id;
const phoneText = (p?: Supplier) => p?.phone || 'لا يوجد جوال';
const days = (n: number) => arCount(n, 'يوم واحد', 'يومان', 'أيام', 'يوما');

/* ───────── derived helpers ───────── */
const hash = (t: string) => [...t].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9973, 7);
// prices derived from the estimate, for the seed files
const sampleQuote = (c: Case, id: string): Quote => {
  const sp = seedSuppliers.find((p) => p.id === id);
  const prices: Record<string, number> = {};
  for (const l of c.lines) prices[l.id] = Math.max(1, Math.round(l.est * (sp?.factor ?? 1) * (0.94 + (hash(c.id + id + l.id) % 13) / 100) * 2) / 2);
  return { supplier: id, prices, days: sp?.days ?? 10, terms: sp?.terms ?? 30 };
};
const sumLines = (lines: Line[], price: (l: Line) => number, qty: (l: Line) => number = (l) => l.qty) => lines.reduce((a, l) => a + price(l) * qty(l), 0);
const estimate = (c: Case) => sumLines(c.lines, (l) => l.est);
const quoteTotal = (c: Case, q: Quote) => sumLines(c.lines, (l) => q.prices[l.id]);
const awardQuote = (c: Case) => c.quotes?.find((q) => q.supplier === c.award?.supplier);
const orderValue = (c: Case) => {
  const q = awardQuote(c);
  return q ? quoteTotal(c, q) : estimate(c);
};
const needed = (total: number, lim: Limits): RoleId[] => roleOrder.filter((r) => r === 'dept' || total > lim[r]);

const steps = ['طلب الشراء', 'طلب عروض الأسعار', 'مقارنة العروض', 'أمر الشراء', 'استلام البضاعة', 'المطابقة الثلاثية'];
const prefixes = ['PR', 'RFQ', 'CMP', 'PO', 'GRN', 'INV'];
const docNo = (c: Pick<Case, 'n'>, i: number) => `${prefixes[i]}-26-${String(c.n).padStart(4, '0')}`;
const accepted = (c: Case, id: string) => (c.grn ? (c.grn.received[id] ?? 0) - (c.grn.rejected[id] ?? 0) : 0);
const remaining = (c: Case, l: Line) => Math.max(0, Math.round((l.qty - accepted(c, l.id)) * 100) / 100);
const lateDays = (c: Case) => (c.rejected || c.paid || (c.grn && c.lines.every((l) => !remaining(c, l))) ? 0 : Math.max(0, daysBetween(c.need, todayIso())));
const lateText = (n: number) => `متأخر ${arCount(n, 'يوما واحدا', 'يومين', 'أيام', 'يوما')}`;
/** 0..5 = open step, 6 = closed. */
const stageOf = (c: Case, lim: Limits) => {
  if (c.rejected) return 0;
  if (!c.rfq) return c.approvals.length < needed(estimate(c), lim).length ? 0 : 1;
  if (!c.award) return 2;
  if (!c.po) return 3;
  if (!c.grn) return 4;
  return c.paid ? 6 : 5;
};
const statusOf = (c: Case, lim: Limits): { t: Tone; label: string; who: string } => {
  if (c.rejected) return { t: 'bad', label: 'مرفوض', who: '' };
  const st = stageOf(c, lim);
  if (st === 0) {
    const next = needed(estimate(c), lim)[c.approvals.length];
    return { t: 'warn', label: 'بانتظار الاعتماد', who: roles[next].title };
  }
  if (st === 6) return { t: 'ok', label: 'مكتمل', who: '' };
  const who = ['', 'قسم المشتريات', 'لجنة المقارنة', 'قسم المشتريات', 'أمين المستودع', 'المحاسبة'];
  return { t: 'info', label: steps[st], who: who[st] };
};

/** three-way match, per line */
const matchLine = (c: Case, l: Line, qty: number, price: number) => {
  const ordered = awardQuote(c)!.prices[l.id];
  const got = c.grn!.received[l.id] - c.grn!.rejected[l.id];
  const qtyBad = qty > got;
  const priceBad = price > ordered;
  return { ordered, got, qtyBad, priceBad, ok: !qtyBad && !priceBad };
};

/* ───────── seed ───────── */
const L = (id: string, name: string, unit: string, qty: number, est: number): Line => ({ id, name, unit, qty, est });
function seed(): Case[] {
  const t = todayIso();
  const d = (k: number) => addDays(t, k);
  const base = (n: number, title: string, dept: string, requester: string, age: number, lines: Line[], no = n): Case => ({
    id: `c${n}`, n: no, title, dept, requester, created: d(-age), need: d(21 - age), lines, approvals: [],
  });
  const approve = (c: Case, age: number, list: RoleId[]) => ({ ...c, approvals: list.map((role) => ({ role, date: d(-age) })) });

  const a = base(2041, 'لابتوب ThinkPad T14 (32GB) × 12، دفعة المطورين', 'تقنية المعلومات', 'سلطان ناصر الدوسري', 9, [L('a1', 'لابتوب ThinkPad T14 (32GB)', 'قطعة', 12, 4287.5), L('a2', 'شاشة 27 بوصة', 'قطعة', 12, 913), L('a3', 'حقيبة حاسب', 'قطعة', 12, 112.75)], 176);
  const aq = approve(a, 8, ['dept', 'proc', 'fin']);
  aq.rfq = { date: d(-7), due: d(-1), suppliers: ['sahel', 'jibal', 'rawabi'] };
  aq.quotes = aq.rfq.suppliers.map((id) => sampleQuote(aq, id));

  const b = base(2038, 'كراسي ومكاتب للدور الثالث', 'المرافق', 'هند محمد المطيري', 24, [L('b1', 'مكتب عمل 160 سم', 'قطعة', 8, 1137.5), L('b2', 'كرسي دوار بمسند قطني', 'قطعة', 8, 786.25)], 169);
  const bq = approve(b, 23, ['dept', 'proc']);
  bq.rfq = { date: d(-22), due: d(-18), suppliers: ['rawabi', 'najd', 'hijaz'] };
  bq.quotes = bq.rfq.suppliers.map((id) => sampleQuote(bq, id));
  bq.award = { supplier: 'rawabi', reason: 'أفضل توازن بين السعر ومدة التوريد', date: d(-17) };
  bq.po = { date: d(-16) };

  const e = base(2035, 'مستهلكات مكتبية للربع القادم', 'الموارد البشرية', 'عبدالله صالح الحربي', 33, [L('e1', 'ورق طباعة A4', 'صندوق', 60, 94.5), L('e2', 'أحبار طابعة', 'طقم', 14, 418.75)], 158);
  const eq = approve(e, 32, ['dept', 'proc']);
  eq.rfq = { date: d(-31), due: d(-28), suppliers: ['najd', 'rawabi'] };
  eq.quotes = eq.rfq.suppliers.map((id) => sampleQuote(eq, id));
  eq.award = { supplier: 'najd', reason: 'أقل سعر إجمالي', date: d(-27) };
  eq.po = { date: d(-26) };
  eq.grn = { date: d(-6), received: { e1: 40, e2: 14 }, rejected: { e1: 0, e2: 2 }, note: 'وصل 40 صندوقا من 60. طقمان متضرران أُعيدا للمورد' };
  // the one planted discrepancy: a unit price above the purchase order
  const ep = eq.quotes[0].prices;
  eq.invoice = { no: 'NJ-3318', date: d(-5), qty: { e1: 40, e2: 12 }, price: { e1: ep.e1 + 4.5, e2: ep.e2 }, note: '' };

  const f = base(2044, 'تجديد رخص برنامج التصميم', 'التسويق', 'أم كلثوم بنت عبدالعزيز آل الشيخ', 2, [L('f1', 'رخصة سنوية', 'رخصة', 9, 2087.5)], 183);
  const r = { ...base(2043, 'شاشة عرض لقاعة الاجتماعات', 'الموارد البشرية', 'لمى عادل السبيعي', 4, [L('r1', 'شاشة عرض 86 بوصة', 'قطعة', 1, 8940)], 180), rejected: 'لا يوجد بند في ميزانية Q4' };
  const g = base(2045, 'وحدات تكييف لغرفة الخوادم', 'التشغيل', 'محمد عبدالرحمن باوزير', 1, [L('g1', 'وحدة تكييف دقيقة', 'قطعة', 3, 21840), L('g2', 'مواسير نحاس معزولة 3/8', 'متر', 40, 162.5)], 187);

  const h = base(2029, 'أنظمة مراقبة للمستودع', 'التشغيل', 'تركي مساعد البقمي', 58, [L('h1', 'كاميرا IP داخلية 4MP', 'قطعة', 16, 637.5), L('h2', 'جهاز تسجيل 32 قناة', 'قطعة', 1, 3185)], 142);
  const hq = approve(h, 57, ['dept', 'proc']);
  hq.rfq = { date: d(-55), due: d(-50), suppliers: ['sahel', 'hijaz', 'jibal'] };
  hq.quotes = hq.rfq.suppliers.map((id) => sampleQuote(hq, id));
  hq.award = { supplier: 'sahel', reason: 'أسرع توريد وأعلى تقييم جودة', date: d(-48) };
  hq.po = { date: d(-47) };
  hq.grn = { date: d(-42), received: { h1: 16, h2: 1 }, rejected: { h1: 0, h2: 0 }, note: '' };
  hq.invoice = { no: 'SE-7719', date: d(-40), qty: { h1: 16, h2: 1 }, price: { ...hq.quotes[0].prices }, note: '' };
  hq.paid = d(-36);

  return [g, f, r, aq, bq, eq, hq];
}

/* ───────── shared pieces ───────── */
const pages = ['requests', 'new', 'case', 'suppliers', 'limits'] as const;
type Page = (typeof pages)[number];
const titles: Record<Page, string> = { requests: 'طلبات الشراء', new: 'طلب شراء جديد', case: 'ملف شراء', suppliers: 'الموردون', limits: 'حدود الاعتماد' };
const nav: { id: Page; label: string; icon: IconName }[] = [
  { id: 'requests', label: 'الملفات', icon: 'inbox' },
  { id: 'new', label: 'طلب جديد', icon: 'plus' },
  { id: 'suppliers', label: 'الموردون', icon: 'truck' },
  { id: 'limits', label: 'الصلاحيات', icon: 'sliders' },
];
type Update = (id: string, fn: (c: Case) => Case) => void;
type Show = (text: string, tone?: 'ok' | 'err') => void;


// Text inputs keep Latin digits; typed Arabic digits are converted.
const latin = (v: string) => v.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/٫/g, '.');
const typedNumber = (v: string) => latin(v).replace(/[^\d.]/g, '');
const typedDate = (v: string) => {
  const n = latin(v).replace(/\D/g, '').slice(0, 8);
  return [n.slice(0, 4), n.slice(4, 6), n.slice(6)].filter(Boolean).join('-');
};
const isDate = (v: string) => !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;

/** Vertical index of the file's documents; a horizontal strip on narrow screens. */
function Chain({ c, stage, view, onView }: { c: Case; stage: number; view: number; onView: (i: number) => void }) {
  const box = useRef<HTMLElement>(null);
  // Center the current step on narrow screens without scrolling the page vertically.
  useEffect(() => {
    const nav = box.current;
    const now = nav?.querySelector('[data-s="now"]');
    if (!nav || !now) return;
    const a = now.getBoundingClientRect();
    const b = nav.getBoundingClientRect();
    nav.scrollBy({ left: a.left + a.width / 2 - (b.left + b.width / 2) });
  }, [c.id, stage]);
  return (
    <nav ref={box} className={x.index} aria-label="سلسلة المستندات">
      <ol>
        {steps.map((st, i) => {
          const state = c.rejected && i === 0 ? 'bad' : i < stage ? 'done' : i === stage ? 'now' : 'todo';
          const word = { bad: 'مرفوض', done: 'مكتمل', now: 'الحالي', todo: 'لم يبدأ' }[state];
          return (
            <li key={st} data-s={state}>
              <button type="button" disabled={state === 'todo'} aria-current={view === i ? 'step' : undefined} onClick={() => onView(i)}>
                <span className={s.num}>{docNo(c, i)}</span>
                <span>{st}</span>
                <small>{word}</small>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function Status({ t, children }: { t: Tone; children: ReactNode }) {
  return <span className={x.st} data-t={t}>{children}</span>;
}

function Blank({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className={x.blank}>
      <p>{title}</p>
      {children}
    </div>
  );
}

/** A printable sheet with the company letterhead. */
function Paper({ title, no, date, prev, children }: { title: string; no: string; date?: string; prev?: string; children: ReactNode }) {
  return (
    <article className={x.paper} aria-label={title}>
      <header className={x.letterhead}>
        <strong>شركة ركن المدار للمقاولات</strong>
        <h2>{title}</h2>
        <dl>
          <div><dt>الرقم</dt><dd className={s.num}>{no}</dd></div>
          <div><dt>التاريخ</dt><dd>{date ? gDate(date) : 'لم يصدر'}</dd></div>
          {prev && <div><dt>بناء على</dt><dd className={s.num}>{prev}</dd></div>}
        </dl>
      </header>
      {children}
    </article>
  );
}

const paperOf = (c: Case, i: number) => ({
  title: steps[i],
  no: docNo(c, i),
  date: [c.created, c.rfq?.date, c.award?.date, c.po?.date, c.grn?.date, c.invoice?.date][i],
  prev: i ? docNo(c, i - 1) : undefined,
});

/** Signature strip: one ruled box per role the amount requires. */
function Signers({ chain, approvals, rejected }: { chain: RoleId[]; approvals: Case['approvals']; rejected?: boolean }) {
  return (
    <ol className={x.signs} aria-label="تواقيع الاعتماد">
      {chain.map((r, i) => {
        const done = approvals.find((a) => a.role === r);
        const refused = !done && rejected && i === approvals.length;
        return (
          <li key={r}>
            <strong>{roles[r].title}</strong>
            <span>{roles[r].name}</span>
            <span className={x.signArea}>
              {done && <em className={x.seal}>اعتُمد</em>}
              {refused && <em className={x.seal} data-bad="true">رُفض</em>}
            </span>
            <small>التاريخ: {done ? gDate(done.date) : ''}</small>
          </li>
        );
      })}
    </ol>
  );
}

function NotFound({ what, href, go }: { what: string; href: string; go: () => void }) {
  return (
    <div className={x.plainPage}>
      <h1>{what} غير موجود</h1>
      <Blank title="لا يوجد سجل بهذا الرقم. ربما أُعيدت البيانات أو تغيّر الرابط.">
        <Link to={href} go={go} className={x.btnPrimary}>العودة إلى القائمة</Link>
      </Blank>
    </div>
  );
}

/* ───────── requests ───────── */
function Requests({ cases, limits, href, go }: { cases: Case[]; limits: Limits; href: (p: Page, v?: string) => string; go: (p: Page, v?: string) => void }) {
  const [filter, setFilter] = useState<'open' | 'approval' | 'done' | 'all'>('open');
  const [q, setQ] = useState('');
  const list = cases.filter((c) => {
    const st = stageOf(c, limits);
    const okFilter =
      filter === 'all' || (filter === 'open' && st < 6 && !c.rejected) || (filter === 'approval' && st === 0 && !c.rejected) || (filter === 'done' && (st === 6 || !!c.rejected));
    return okFilter && `${c.title} ${c.dept} ${c.requester} ${prefixes.map((_, i) => docNo(c, i)).join(' ')} ${c.invoice?.no ?? ''}`.toLowerCase().includes(q.trim().toLowerCase());
  });
  const committed = cases.filter((c) => c.po && !c.paid).reduce((a, c) => a + orderValue(c), 0);
  const waiting = cases.filter((c) => !c.rejected && stageOf(c, limits) === 0).length;
  return (
    <>
      <header className={x.head}>
        <div>
          <h1>ملفات الشراء</h1>
          <p>
            بانتظار الاعتماد: <b className={s.num}>{waiting}</b>
          </p>
        </div>
        <Link to={href('new')} go={() => go('new')} className={x.btnPrimary}>طلب شراء جديد</Link>
      </header>
      <div className={x.tools}>
        <div className={x.tabs} role="group" aria-label="تصفية الملفات">
          {([['open', 'المفتوحة'], ['approval', 'تنتظر الاعتماد'], ['done', 'المغلقة'], ['all', 'الكل']] as const).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}</button>
          ))}
        </div>
        <label className={x.search}>
          <Icon name="search" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="عنوان، قسم، رقم PR أو PO أو GRN" aria-label="بحث في الطلبات" />
        </label>
      </div>
      {list.length === 0 ? (
        <Blank title={cases.length ? 'لا توجد طلبات مطابقة' : 'لا توجد طلبات. أنشئ أول طلب شراء.'}>
          {!cases.length
            ? <Link to={href('new')} go={() => go('new')} className={x.btnPrimary}>أنشئ طلب شراء</Link>
            : <button type="button" className={x.btn} onClick={() => { setQ(''); setFilter('all'); }}>مسح البحث والتصفية</button>}
        </Blank>
      ) : (
        <div className={x.scroll}>
          <table className={`${x.table} ${x.register}`}>
            <thead>
              <tr><th>الرقم</th><th>الموضوع</th><th>القسم</th><th>عند</th><th>مطلوب قبل</th><th className={x.money}>المبلغ قبل الضريبة</th><th>الحالة</th></tr>
            </thead>
            <tbody>
              {list.map((c) => {
                const st = statusOf(c, limits);
                return (
                  <tr key={c.id}>
                    <td className={s.num}>{docNo(c, 0)}</td>
                    <td><Link to={href('case', c.id)} go={() => go('case', c.id)}>{c.title}</Link></td>
                    <td>{c.dept}</td>
                    <td>{st.who}</td>
                    <td data-late={lateDays(c) > 0}>{gDate(c.need)}{lateDays(c) > 0 && <small className={x.late}>{lateText(lateDays(c))}</small>}</td>
                    <td className={x.money}>{rs(orderValue(c))}</td>
                    <td><Status t={st.t}>{st.label}</Status></td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr><th colSpan={5} scope="row">إجمالي الأوامر المفتوحة قبل الضريبة</th><td className={x.money}>{rs(committed)}</td><td /></tr>
            </tfoot>
          </table>
        </div>
      )}
    </>
  );
}

/* ───────── new requisition ───────── */
interface Draft { id: string; name: string; unit: string; qty: string; est: string; }
const blankLine = (): Draft => ({ id: uid(), name: '', unit: units[0], qty: '1', est: '' });

function NewRequest({ cases, limits, onCreate }: { cases: Case[]; limits: Limits; onCreate: (c: Case) => void }) {
  const [title, setTitle] = useState('');
  const [dept, setDept] = useState(departments[0]);
  const [requester, setRequester] = useState('');
  const [need, setNeed] = useState(() => addDays(todayIso(), 21));
  const [lines, setLines] = useState<Draft[]>(() => [blankLine()]);
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const total = lines.reduce((a, l) => a + (Number(l.qty) || 0) * (Number(l.est) || 0), 0);
  const chain = needed(total, limits);
  const badLine = (l: Draft) => !l.name.trim() || !(Number(l.qty) > 0) || !(Number(l.est) > 0);
  const errors = {
    title: title.trim().length < 4 ? 'اكتب عنوانا من 4 أحرف على الأقل' : '',
    requester: requester.trim() ? '' : 'اكتب اسم مقدم الطلب',
    need: isDate(need) && daysBetween(todayIso(), need) >= 0 ? '' : 'اختر تاريخا من اليوم فصاعدا',
    lines: lines.some(badLine) ? 'أكمل لكل بند اسمه وكميته وسعره التقديري، والقيم أكبر من صفر' : '',
  };
  const patch = (id: string, k: keyof Draft, v: string) => setLines((ls) => ls.map((l) => (l.id === id ? { ...l, [k]: v } : l)));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (Object.values(errors).some(Boolean)) return;
    run(() => {
      const n = Math.max(0, ...cases.map((c) => c.n)) + 1;
      onCreate({
        id: `c${uid()}`, n, title: title.trim(), dept, requester: requester.trim(), created: todayIso(), need, approvals: [],
        lines: lines.map((l) => ({ id: l.id, name: l.name.trim(), unit: l.unit, qty: Number(l.qty), est: Number(l.est) })),
      });
    });
  };
  const err = (m: string) => tried && m && <small className={x.error} role="alert">{m}</small>;
  const nextNo = Math.max(0, ...cases.map((c) => c.n)) + 1;
  return (
    <div className={x.sheetLayout}>
      <form id="new-request" className={x.paperForm} onSubmit={submit} noValidate>
        <Paper title="طلب شراء" no={docNo({ n: nextNo }, 0)} date={todayIso()}>
          <div className={s.formGrid}>
            <label className={s.field}>
              <span>عنوان الطلب</span>
              <input className={s.input} value={title} onChange={(e) => setTitle(e.target.value)} aria-invalid={tried && !!errors.title} />
              {err(errors.title)}
            </label>
            <label className={s.field}>
              <span>القسم</span>
              <select className={s.input} value={dept} onChange={(e) => setDept(e.target.value)}>{departments.map((d) => <option key={d}>{d}</option>)}</select>
            </label>
            <label className={s.field}>
              <span>مقدم الطلب</span>
              <input className={s.input} value={requester} onChange={(e) => setRequester(e.target.value)} aria-invalid={tried && !!errors.requester} />
              {err(errors.requester)}
            </label>
            <label className={s.field}>
              <span>مطلوب قبل</span>
              <input className={`${s.input} ${x.date}`} type="text" inputMode="numeric" dir="ltr" placeholder="YYYY-MM-DD" value={need} onChange={(e) => setNeed(typedDate(e.target.value))} aria-invalid={tried && !!errors.need} />
              {err(errors.need)}
            </label>
          </div>
          <ul className={x.drafts}>
            {lines.map((l, i) => (
              <li key={l.id}>
                <label className={s.field}>
                  <span>البند {i + 1}</span>
                  <input className={s.input} value={l.name} onChange={(e) => patch(l.id, 'name', e.target.value)} aria-invalid={tried && !l.name.trim()} />
                </label>
                <label className={s.field}>
                  <span>الوحدة</span>
                  <select className={s.input} value={l.unit} onChange={(e) => patch(l.id, 'unit', e.target.value)}>{units.map((u) => <option key={u}>{u}</option>)}</select>
                </label>
                <label className={s.field}>
                  <span>الكمية</span>
                  <input className={`${s.input} ${x.date}`} type="text" inputMode="numeric" value={l.qty} onChange={(e) => patch(l.id, 'qty', typedNumber(e.target.value))} />
                </label>
                <label className={s.field}>
                  <span>سعر تقديري للوحدة</span>
                  <input className={`${s.input} ${x.date}`} type="text" inputMode="decimal" value={l.est} onChange={(e) => patch(l.id, 'est', typedNumber(e.target.value))} />
                </label>
                <button type="button" className={x.iconBtn} aria-label={`حذف البند ${i + 1}`} disabled={lines.length === 1} onClick={() => setLines((ls) => ls.filter((o) => o.id !== l.id))}>
                  <Icon name="trash" />
                </button>
              </li>
            ))}
          </ul>
          <dl className={x.totals} aria-live="polite">
            <div><dt>الإجمالي التقديري قبل الضريبة</dt><dd>{rs(total)}</dd></div>
          </dl>
          {err(errors.lines)}
          <Signers chain={chain} approvals={[]} />
        </Paper>
      </form>
      <div className={x.controls}>
        <button type="submit" form="new-request" className={x.btnPrimary} disabled={pending}>{pending ? 'جارٍ الإرسال…' : 'أرسل للاعتماد'}</button>
        <button type="button" className={x.btn} onClick={() => setLines((ls) => [...ls, blankLine()])}>أضف بندا</button>
        {(['proc', 'fin', 'ceo'] as const).map((r) => <p key={r} className={x.hint}>{roles[r].title} يوقّع إذا زاد المبلغ على {rs(limits[r])}</p>)}
      </div>
    </div>
  );
}

/* ───────── case stages ───────── */
interface StageProps { c: Case; limits: Limits; live: boolean; update: Update; show: Show; suppliers: Supplier[]; addSupplierHref: string; }

function RequestDoc({ c, limits, live, update, show }: StageProps) {
  const [reject, setReject] = useState(false);
  const [reason, setReason] = useState('');
  const [pending, run] = usePending();
  const total = estimate(c);
  const chain = c.rfq ? c.approvals.map((a) => a.role) : needed(total, limits);
  const next = chain[c.approvals.length];
  return (
    <>
      <Paper {...paperOf(c, 0)}>
        <p>القسم: {c.dept}. مقدم الطلب: {c.requester}. مطلوب قبل {gDate(c.need)}.</p>
        <div className={x.scroll}>
          <table className={x.table}>
            <thead><tr><th>البند</th><th className={x.money}>الكمية</th><th className={x.money}>سعر تقديري</th><th className={x.money}>الإجمالي</th></tr></thead>
            <tbody>
              {c.lines.map((l) => (
                <tr key={l.id}><td>{l.name}</td><td className={x.money}><span className={s.num}>{l.qty}</span> {l.unit}</td><td className={x.money}>{rs(l.est)}</td><td className={x.money}>{rs(l.est * l.qty)}</td></tr>
              ))}
            </tbody>
            <tfoot><tr><th scope="row" colSpan={3}>التقدير قبل الضريبة</th><td className={x.money}>{rs(total)}</td></tr></tfoot>
          </table>
        </div>
        {c.rejected && <p className={x.alert}>سبب الرفض: {c.rejected}</p>}
        <Signers chain={chain} approvals={c.approvals} rejected={!!c.rejected} />
      </Paper>
      <div className={x.controls}>
        {live && !c.rejected && next && (
          <>
            <button type="button" className={x.btnPrimary} disabled={pending} onClick={() => run(() => { update(c.id, (o) => ({ ...o, approvals: [...o.approvals, { role: next, date: todayIso() }] })); show(`تم الاعتماد باسم ${roles[next].name}`); }, 500)}>
              {pending ? 'جارٍ الاعتماد…' : `اعتمد بصفة ${roles[next].title}`}
            </button>
            <button type="button" className={x.btnDanger} onClick={() => setReject(true)}>ارفض الطلب</button>
          </>
        )}
      </div>
      {reject && (
        <Dialog title="رفض طلب الشراء" onClose={() => setReject(false)}>
          <label className={s.field}><span>سبب الرفض</span><textarea className={s.input} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
          {!reason.trim() && <small className={x.hint}>السبب مطلوب ليظهر لمقدم الطلب.</small>}
          <div className={x.actions}>
            <button type="button" className={x.btnDanger} disabled={!reason.trim()} onClick={() => { update(c.id, (o) => ({ ...o, rejected: reason.trim() })); setReject(false); show('رُفض الطلب وأُغلق الملف'); }}>ارفض الطلب</button>
            <button type="button" className={x.btn} onClick={() => setReject(false)}>تراجع</button>
          </div>
        </Dialog>
      )}
    </>
  );
}

function RfqDoc({ c, limits, live, update, show, suppliers, addSupplierHref }: StageProps) {
  const minCount = estimate(c) > limits.proc ? 3 : 2;
  const minWords = minCount === 2 ? 'موردين اثنين' : '3 موردين';
  const [picked, setPicked] = useState<string[]>([]);
  const [due, setDue] = useState(() => addDays(todayIso(), 5));
  const [pending, run] = usePending();
  const items = (
    <div className={x.scroll}>
      <table className={x.table}>
        <thead><tr><th>البند المطلوب تسعيره</th><th className={x.money}>الكمية</th></tr></thead>
        <tbody>{c.lines.map((l) => <tr key={l.id}><td>{l.name}</td><td className={x.money}><span className={s.num}>{l.qty}</span> {l.unit}</td></tr>)}</tbody>
      </table>
    </div>
  );
  const invited = (ids: string[]) => (
    <>
      <h3>الموردون المدعوون</h3>
      {ids.length ? <ul className={x.plain}>{ids.map((id) => <li key={id}>{nameOf(suppliers, id)}</li>)}</ul> : <p className={x.hint}>لم يُحدد مورد بعد</p>}
    </>
  );
  if (!live && c.rfq) {
    return (
      <>
        <Paper {...paperOf(c, 1)}>
          <p>آخر موعد للعروض {gDate(c.rfq.due)}.</p>
          {items}
          {invited(c.rfq.suppliers)}
        </Paper>
        <div className={x.controls} />
      </>
    );
  }
  const dueOk = isDate(due) && daysBetween(todayIso(), due) >= 1;
  const send = () =>
    run(() => {
      update(c.id, (o) => ({ ...o, rfq: { date: todayIso(), due, suppliers: picked }, quotes: undefined }));
      show('أُرسل طلب العروض');
    }, 900);
  return (
    <>
      <Paper {...paperOf(c, 1)}>
        {items}
        {invited(picked)}
      </Paper>
      <div className={x.controls}>
        <p className={x.hint}>هذا المبلغ يتطلب <b>{minWords}</b> على الأقل.</p>
        <fieldset className={x.picks}>
          <legend>اختر الموردين</legend>
          {suppliers.map((p) => (
            <label key={p.id}>
              <input type="checkbox" checked={picked.includes(p.id)} onChange={(e) => setPicked((v) => (e.target.checked ? [...v, p.id] : v.filter((o) => o !== p.id)))} />
              <span><strong>{p.name}</strong><small>{p.field}، {p.city}. {p.onTime === undefined ? 'لا يوجد تقييم' : <>التزام بالمواعيد <span className={s.num}>{p.onTime}%</span></>}</small></span>
            </label>
          ))}
        </fieldset>
        {suppliers.length < minCount && <a href={addSupplierHref}>أضف موردا لتكمل {minWords}</a>}
        <label className={s.field}>
          <span>آخر موعد للرد</span>
          <input className={`${s.input} ${x.date}`} type="text" inputMode="numeric" dir="ltr" placeholder="YYYY-MM-DD" value={due} onChange={(e) => setDue(typedDate(e.target.value))} />
          {!dueOk && <small className={x.error}>اختر موعدا بعد اليوم</small>}
        </label>
        <button type="button" className={x.btnPrimary} disabled={pending || picked.length < minCount || !dueOk} onClick={send}>
          {pending ? 'جارٍ الإرسال…' : 'أرسل طلب العروض'}
        </button>
        <span className={x.hint}>اخترت <span className={s.num}>{picked.length}</span> من <span className={s.num}>{minCount}</span> المطلوبة</span>
      </div>
    </>
  );
}

function QuoteEntry({ c, suppliers, onSave }: { c: Case; suppliers: Supplier[]; onSave: (q: Quote[]) => void }) {
  const ids = c.rfq?.suppliers ?? [];
  const [v, setV] = useState<Record<string, string>>(() => {
    const out: Record<string, string> = {};
    for (const q of c.quotes ?? []) {
      for (const l of c.lines) out[`${q.supplier}:${l.id}`] = String(q.prices[l.id]);
      out[`${q.supplier}:days`] = String(q.days);
      out[`${q.supplier}:terms`] = String(q.terms);
    }
    return out;
  });
  const [tried, setTried] = useState(false);
  const valid = (key: string) => (key.endsWith(':terms') ? v[key] !== undefined && v[key] !== '' && Number(v[key]) >= 0 : Number(v[key]) > 0);
  const keys = ids.flatMap((id) => [...c.lines.map((l) => `${id}:${l.id}`), `${id}:days`, `${id}:terms`]);
  const bad = keys.some((k) => !valid(k));
  const input = (key: string, label: string) => (
    <label className={s.field} key={key}>
      <span>{label}</span>
      <input className={s.input} type="text" inputMode="decimal" value={v[key] ?? ''} aria-invalid={tried && !valid(key)} onChange={(e) => setV((o) => ({ ...o, [key]: typedNumber(e.target.value) }))} />
    </label>
  );
  return (
    <>
      <Paper {...paperOf(c, 2)}>
        <form
          id="quote-entry"
          className={x.entry}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            setTried(true);
            if (bad) return;
            onSave(ids.map((id) => ({ supplier: id, prices: Object.fromEntries(c.lines.map((l) => [l.id, Number(v[`${id}:${l.id}`])])), days: Number(v[`${id}:days`]), terms: Number(v[`${id}:terms`]) })));
          }}
        >
          {ids.map((id) => (
            <fieldset key={id} className={x.quote}>
              <legend>{nameOf(suppliers, id)}</legend>
              {c.lines.map((l) => input(`${id}:${l.id}`, `سعر الوحدة قبل الضريبة: ${l.name} (${l.qty} ${l.unit})`))}
              {input(`${id}:days`, 'مدة التوريد (يوم)')}
              {input(`${id}:terms`, 'مهلة السداد (يوم، 0 = نقدا)')}
            </fieldset>
          ))}
        </form>
      </Paper>
      <div className={x.controls}>
        <button type="submit" form="quote-entry" className={x.btnPrimary}>سجّل العروض</button>
        {tried && bad && <p className={x.error} role="alert">أكمل سعر كل بند ومدة التوريد ومهلة السداد لكل مورد</p>}
      </div>
    </>
  );
}

function CompareDoc({ c, live, update, show, suppliers }: StageProps) {
  const [choice, setChoice] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const quotes = c.quotes ?? [];
  const totals = quotes.map((q) => quoteTotal(c, q));
  const low = Math.min(...totals);
  const fast = Math.min(...quotes.map((q) => q.days));
  const chosen = quotes.find((q) => q.supplier === choice);
  const isLowest = chosen && quoteTotal(c, chosen) === low;
  const [editing, setEditing] = useState(false);
  const award = () => {
    if (!chosen || (!isLowest && reason.trim().length < 8)) return;
    update(c.id, (o) => ({ ...o, award: { supplier: chosen.supplier, reason: reason.trim() || 'أقل سعر إجمالي', date: todayIso() } }));
    setChoice(null);
    show('تمت الترسية');
  };
  if (live && c.rfq && (!quotes.length || editing)) {
    return <QuoteEntry c={c} suppliers={suppliers} onSave={(list) => { update(c.id, (o) => ({ ...o, quotes: list })); setEditing(false); setChoice(null); show('حُفظت العروض'); }} />;
  }
  if (!quotes.length) {
    return (
      <>
        <Paper {...paperOf(c, 2)}><Blank title="لم تُسجّل عروض بعد" /></Paper>
        <div className={x.controls} />
      </>
    );
  }
  return (
    <>
      <Paper {...paperOf(c, 2)}>
        <div className={x.scroll}>
          <table className={`${x.table} ${x.matrix}`}>
            <thead>
              <tr>
                <th scope="col">البند</th>
                {quotes.map((q) => (
                  <th scope="col" key={q.supplier}>
                    {nameOf(suppliers, q.supplier)}
                    {c.award?.supplier === q.supplier && <small>الفائز</small>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {c.lines.map((l) => {
                const best = Math.min(...quotes.map((q) => q.prices[l.id]));
                return (
                  <tr key={l.id}>
                    <th scope="row">{l.name}<small><span className={s.num}>{l.qty}</span> {l.unit}</small></th>
                    {quotes.map((q) => (
                      <td key={q.supplier} data-best={q.prices[l.id] === best}>{rs(q.prices[l.id])}{q.prices[l.id] === best && <small>الأقل</small>}</td>
                    ))}
                  </tr>
                );
              })}
              <tr>
                <th scope="row">مدة التوريد</th>
                {quotes.map((q) => <td key={q.supplier} data-best={q.days === fast}>{days(q.days)}{q.days === fast && <small>الأسرع</small>}</td>)}
              </tr>
              <tr><th scope="row">مهلة السداد</th>{quotes.map((q) => <td key={q.supplier}>{q.terms ? days(q.terms) : 'نقدا'}</td>)}</tr>
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">الإجمالي قبل الضريبة</th>
                {quotes.map((q, i) => (
                  <td key={q.supplier} data-best={totals[i] === low}>{rs(totals[i])}{totals[i] === low ? <small>الأقل</small> : <small>+{rs(totals[i] - low)}</small>}</td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
        {c.award && <p>سبب الترسية: {c.award.reason}</p>}
      </Paper>
      <div className={x.controls}>
        {live && (
          <>
            <fieldset className={x.picks}>
              <legend>الترسية على</legend>
              {quotes.map((q, i) => (
                <label key={q.supplier}>
                  <input type="radio" name="award" checked={choice === q.supplier} onChange={() => setChoice(q.supplier)} />
                  <span><strong>{nameOf(suppliers, q.supplier)}</strong><small>{rs(totals[i])}</small></span>
                </label>
              ))}
            </fieldset>
            {chosen && (
              <>
                <label className={s.field}>
                  <span>{isLowest ? 'ملاحظة الترسية (اختياري)' : 'سبب اختيار عرض ليس الأقل سعرا'}</span>
                  <textarea className={s.input} value={reason} onChange={(e) => setReason(e.target.value)} />
                  {!isLowest && reason.trim().length < 8 && <small className={x.error}>اكتب سببا من 8 أحرف على الأقل</small>}
                </label>
                <button type="button" className={x.btnPrimary} disabled={!isLowest && reason.trim().length < 8} onClick={award}>اعتمد الترسية على {nameOf(suppliers, chosen.supplier)}</button>
              </>
            )}
            <button type="button" className={x.textBtn} onClick={() => setEditing(true)}>عدّل الأسعار</button>
          </>
        )}
      </div>
    </>
  );
}

function OrderDoc({ c, limits, live, update, show, suppliers }: StageProps) {
  const [pending, run] = usePending();
  const q = awardQuote(c)!;
  const sp = suppliers.find((p) => p.id === q.supplier);
  const sub = quoteTotal(c, q);
  const extra = needed(sub, limits).filter((r) => !c.approvals.some((a) => a.role === r));
  const delivery = `التوريد خلال ${days(q.days)}${c.po ? ` من ${gDate(c.po.date)}` : ''}`;
  const copy = () => {
    const text = [
      `أمر شراء ${docNo(c, 3)}`,
      `المورد: ${nameOf(suppliers, q.supplier)}`,
      ...c.lines.map((l) => `- ${l.name}: ${l.qty} ${l.unit} × ${rs(q.prices[l.id])}`),
      `الإجمالي شامل الضريبة: ${rs(sub * 1.15)}`,
      delivery,
    ].join('\n');
    (navigator.clipboard?.writeText(text) ?? Promise.reject()).then(() => show('نُسخ أمر الشراء'), () => show('تعذر النسخ. استخدم زر الطباعة', 'err'));
  };
  const signChain = roleOrder.filter((r) => c.approvals.some((a) => a.role === r) || needed(sub, limits).includes(r));
  return (
    <>
      <Paper {...paperOf(c, 3)}>
        <div className={x.row}>
          <div><strong>المورد: {nameOf(suppliers, q.supplier)}</strong><p className={x.hint}>{sp?.city}، <span className={s.num}>{phoneText(sp)}</span></p></div>
          <Status t={c.po ? 'ok' : 'warn'}>{c.po ? 'أمر صادر' : 'مسودة'}</Status>
        </div>
        <div className={x.scroll}>
          <table className={x.table}>
            <thead><tr><th>البند</th><th className={x.money}>الكمية</th><th className={x.money}>سعر الوحدة</th><th className={x.money}>الإجمالي</th></tr></thead>
            <tbody>
              {c.lines.map((l) => (
                <tr key={l.id}><td>{l.name}</td><td className={x.money}><span className={s.num}>{l.qty}</span> {l.unit}</td><td className={x.money}>{rs(q.prices[l.id])}</td><td className={x.money}>{rs(q.prices[l.id] * l.qty)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <dl className={x.totals}>
          <div><dt>قبل الضريبة</dt><dd>{rs(sub)}</dd></div>
          <div><dt>ضريبة القيمة المضافة 15%</dt><dd>{rs(sub * 0.15)}</dd></div>
          <div><dt>الإجمالي شامل الضريبة</dt><dd>{rs(sub * 1.15)}</dd></div>
        </dl>
        <p>{delivery}، {q.terms ? `والسداد خلال ${days(q.terms)} من المطابقة` : 'والسداد نقدا'}.</p>
        <p>طلب القسم: {c.dept}</p>
        <Signers chain={signChain} approvals={c.approvals} />
        <p className={x.printOnly}>توقيع المورد: ..............</p>
      </Paper>
      <div className={x.controls}>
        {c.po && <button type="button" className={x.btn} onClick={copy}>انسخ للواتساب</button>}
        {live && !c.po && (
          <>
            {extra.length > 0 && <p className={x.alert}>قيمة الأمر تجاوزت حد الاعتماد السابق. يلزم توقيع: {extra.map((r) => roles[r].title).join(' و')}. كل توقيع على حدة</p>}
            <button
              type="button"
              className={x.btnPrimary}
              disabled={pending}
              onClick={() => run(() => {
                if (extra.length) {
                  update(c.id, (o) => ({ ...o, approvals: [...o.approvals, { role: extra[0], date: todayIso() }] }));
                  show(`تم الاعتماد باسم ${roles[extra[0]].name}`);
                  return;
                }
                update(c.id, (o) => ({ ...o, po: { date: todayIso() } }));
                show('صدر أمر الشراء');
              })}
            >
              {pending ? 'جارٍ الحفظ…' : extra.length ? `اعتمد بصفة ${roles[extra[0]].title}` : 'أصدر الأمر'}
            </button>
          </>
        )}
      </div>
    </>
  );
}

function ReceiptDoc({ c, live, update, show }: StageProps) {
  const [rec, setRec] = useState<Record<string, string>>(() => Object.fromEntries(c.lines.map((l) => [l.id, String(remaining(c, l))])));
  const [rej, setRej] = useState<Record<string, string>>(() => Object.fromEntries(c.lines.map((l) => [l.id, '0'])));
  const [note, setNote] = useState('');
  const g = c.grn;
  const open = !c.paid && (g ? c.lines.some((l) => remaining(c, l) > 0) : live);
  const lineError = (l: Line) => {
    const a = Number(rec[l.id]);
    const b = Number(rej[l.id]);
    const max = remaining(c, l);
    const whole = l.unit !== 'متر';
    if (rec[l.id] === '' || !(a >= 0)) return 'أدخل الكمية المستلمة، أو 0';
    if (a > max) return `المستلم أكبر من المطلوب (${max} ${l.unit})`;
    if (rej[l.id] === '' || !(b >= 0) || b > a) return `المرفوض لا يتجاوز المستلم (${a} ${l.unit})`;
    if (whole && (!Number.isInteger(a) || !Number.isInteger(b))) return `اكتب عددا صحيحا من وحدة ${l.unit}`;
    return '';
  };
  const bad = c.lines.some(lineError) || c.lines.every((l) => Number(rec[l.id]) === 0);
  const save = () => {
    update(c.id, (o) => ({
      ...o,
      grn: {
        date: todayIso(),
        received: Object.fromEntries(o.lines.map((l) => [l.id, (o.grn?.received[l.id] ?? 0) + Number(rec[l.id])])),
        rejected: Object.fromEntries(o.lines.map((l) => [l.id, (o.grn?.rejected[l.id] ?? 0) + Number(rej[l.id])])),
        note: [o.grn?.note, note.trim()].filter(Boolean).join('. '),
      },
    }));
    setRec(Object.fromEntries(c.lines.map((l) => [l.id, String(Math.max(0, remaining(c, l) - Number(rec[l.id]) + Number(rej[l.id])))])));
    setRej(Object.fromEntries(c.lines.map((l) => [l.id, '0'])));
    setNote('');
    show('حُفظ محضر الاستلام');
  };
  const showDone = !!g || !open;
  return (
    <>
      <Paper {...paperOf(c, 4)}>
        <div className={x.scroll}>
          <table className={x.table}>
            <thead>
              <tr>
                <th>البند</th><th className={x.money}>المطلوب</th>
                {showDone && <><th className={x.money}>استُلم</th><th className={x.money}>رُفض</th><th className={x.money}>المتبقي</th></>}
                {open && <><th>المستلم الآن</th><th>المرفوض منه</th></>}
              </tr>
            </thead>
            <tbody>
              {c.lines.map((l) => {
                const entry = open && remaining(c, l) > 0;
                return (
                  <tr key={l.id}>
                    <td className={x.wrap}>{l.name}{entry && lineError(l) && <small className={x.error}>{lineError(l)}</small>}</td>
                    <td className={x.money}><span className={s.num}>{l.qty}</span> {l.unit}</td>
                    {showDone && <><td className={x.money}>{g?.received[l.id] ?? 0}</td><td className={x.money}>{g?.rejected[l.id] ?? 0}</td><td className={x.money}>{remaining(c, l)}</td></>}
                    {open && (
                      <>
                        <td>{entry && <input className={`${s.input} ${x.cellInput}`} type="text" inputMode="decimal" aria-label={`المستلم: ${l.name}`} value={rec[l.id]} onChange={(e) => setRec((v) => ({ ...v, [l.id]: typedNumber(e.target.value) }))} />}</td>
                        <td>{entry && <input className={`${s.input} ${x.cellInput}`} type="text" inputMode="decimal" aria-label={`المرفوض من: ${l.name}`} value={rej[l.id]} onChange={(e) => setRej((v) => ({ ...v, [l.id]: typedNumber(e.target.value) }))} />}</td>
                      </>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {g?.note && <p>ملاحظة المستودع: {g.note}</p>}
      </Paper>
      <div className={x.controls}>
        {open && (
          <>
            <label className={s.field}><span>ملاحظات الفحص</span><textarea className={s.input} value={note} onChange={(e) => setNote(e.target.value)} /></label>
            <button type="button" className={x.btnPrimary} disabled={bad} onClick={save}>{g ? 'سجّل المتبقي' : 'سجّل الاستلام'}</button>
          </>
        )}
      </div>
    </>
  );
}

function MatchDoc({ c, live, update, show, suppliers }: StageProps) {
  const q = awardQuote(c)!;
  const [no, setNo] = useState(c.invoice?.no ?? '');
  const [credit, setCredit] = useState('');
  const [qty, setQty] = useState<Record<string, string>>(() => Object.fromEntries(c.lines.map((l) => [l.id, String(c.invoice?.qty[l.id] ?? accepted(c, l.id))])));
  const [price, setPrice] = useState<Record<string, string>>(() =>
    Object.fromEntries(c.lines.map((l) => [l.id, String(c.invoice?.price[l.id] ?? q.prices[l.id])])),
  );
  const [confirm, setConfirm] = useState(false);
  const locked = !!c.paid || !live;
  const rows = c.lines.map((l) => {
    const iq = Number(locked ? (c.invoice?.qty[l.id] ?? 0) : qty[l.id]);
    const ip = Number(locked ? (c.invoice?.price[l.id] ?? 0) : price[l.id]);
    return { l, iq, ip, ...matchLine(c, l, iq, ip) };
  });
  const invalid = !locked && rows.some((r) => !(r.iq >= 0) || !(r.ip > 0) || qty[r.l.id] === '');
  const mismatches = rows.filter((r) => !r.ok).length;
  const total = rows.reduce((a, r) => a + r.iq * r.ip, 0) * 1.15;
  const creditNote = () => {
    setQty(Object.fromEntries(rows.map((r) => [r.l.id, String(Math.min(r.iq, r.got))])));
    setPrice(Object.fromEntries(rows.map((r) => [r.l.id, String(Math.min(r.ip, r.ordered))])));
    show(`عُدّلت الفاتورة حسب الإشعار الدائن ${credit.trim()}`);
  };
  const pay = () => {
    update(c.id, (o) => ({
      ...o,
      invoice: {
        no: no.trim(),
        date: todayIso(),
        qty: Object.fromEntries(rows.map((r) => [r.l.id, r.iq])),
        price: Object.fromEntries(rows.map((r) => [r.l.id, r.ip])),
        note: '',
        credit: credit.trim() || undefined,
      },
      paid: todayIso(),
    }));
    setConfirm(false);
    show('اكتملت المطابقة واعتُمدت الفاتورة للدفع');
  };
  return (
    <>
      <Paper {...paperOf(c, 5)}>
        <p>المورد: {nameOf(suppliers, q.supplier)}</p>
        {c.paid && c.invoice && <p>الفاتورة <span className={s.num}>{c.invoice.no}</span>{c.invoice.credit && <> (إشعار دائن <span className={s.num}>{c.invoice.credit}</span>)</>} معتمدة للدفع في {gDate(c.paid)}.</p>}
        <div className={x.scroll}>
          <table className={x.table}>
            <thead><tr><th>البند</th><th className={x.money}>أمر الشراء</th><th className={x.money}>المقبول</th><th>الفاتورة</th><th>الفرق</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.l.id}>
                  <td className={x.wrap}>{r.l.name}</td>
                  <td className={x.money}><span className={s.num}>{r.l.qty}</span> × {rs(r.ordered)}</td>
                  <td className={x.money} data-flag={r.qtyBad}>{r.got}</td>
                  <td data-flag={!r.ok}>
                    {locked ? (
                      <span><span className={s.num}>{r.iq}</span> × {rs(r.ip)}</span>
                    ) : (
                      <div className={x.inv}>
                        <label>
                          <span>الكمية</span>
                          <input className={`${s.input} ${x.cellInput}`} type="text" inputMode="decimal" value={qty[r.l.id]} onChange={(e) => setQty((v) => ({ ...v, [r.l.id]: typedNumber(e.target.value) }))} />
                        </label>
                        <label>
                          <span>السعر</span>
                          <input className={`${s.input} ${x.cellInput}`} type="text" inputMode="decimal" value={price[r.l.id]} onChange={(e) => setPrice((v) => ({ ...v, [r.l.id]: typedNumber(e.target.value) }))} />
                        </label>
                      </div>
                    )}
                  </td>
                  <td data-flag={!r.ok}>{r.ok ? 'مطابق' : <>{r.qtyBad && <span className={x.diff}>كمية زائدة <span className={s.num}>{Math.round((r.iq - r.got) * 100) / 100}</span></span>}{r.priceBad && <span className={x.diff}>سعر أعلى {rs(r.ip - r.ordered)}</span>}</>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <dl className={x.totals}>
          <div><dt>إجمالي الفاتورة شامل الضريبة</dt><dd>{rs(total)}</dd></div>
        </dl>
        <p className={x.verdict} data-ok={mismatches === 0} role="status">{mismatches === 0 ? 'المستندات الثلاثة متطابقة.' : `يوجد فرق في ${mismatches} من البنود.`}</p>
      </Paper>
      <div className={x.controls}>
        {!locked && (
          <>
            <label className={s.field}>
              <span>رقم فاتورة المورد</span>
              <input className={s.input} value={no} onChange={(e) => setNo(e.target.value)} />
              {!no.trim() && <small className={x.error}>رقم الفاتورة مطلوب</small>}
            </label>
            {mismatches > 0 && (
              <>
                <input className={s.input} value={credit} onChange={(e) => setCredit(e.target.value)} placeholder="رقم الإشعار الدائن" aria-label="رقم الإشعار الدائن" />
                <button type="button" className={x.btn} disabled={invalid || !credit.trim()} onClick={creditNote}>تعديل حسب إشعار دائن</button>
              </>
            )}
            <button type="button" className={x.btnPrimary} disabled={invalid || mismatches > 0 || !no.trim()} onClick={() => setConfirm(true)}>اعتمد للدفع</button>
          </>
        )}
      </div>
      {confirm && (
        <Dialog title="اعتماد الفاتورة للدفع" onClose={() => setConfirm(false)}>
          <p>سيُغلق الملف بعد اعتماد {rs(total)} شامل الضريبة لصالح {nameOf(suppliers, q.supplier)}. لا يتم تحويل بنكي من هنا.</p>
          <div className={x.actions}>
            <button type="button" className={x.btnPrimary} onClick={pay}>اعتمد الفاتورة</button>
            <button type="button" className={x.btn} onClick={() => setConfirm(false)}>تراجع</button>
          </div>
        </Dialog>
      )}
    </>
  );
}

const docViews = [RequestDoc, RfqDoc, CompareDoc, OrderDoc, ReceiptDoc, MatchDoc];

function CaseView(props: { c: Case; limits: Limits; update: Update; show: Show; suppliers: Supplier[]; addSupplierHref: string }) {
  const { c, limits } = props;
  const stage = stageOf(c, limits);
  const current = Math.min(stage, 5);
  const [picked, setPicked] = useState<{ at: number; view: number } | null>(null);
  // a manual choice lasts until the chain moves forward
  const view = picked && picked.at === stage ? picked.view : current;
  const View = docViews[view];
  const st = statusOf(c, limits);
  return (
    <>
      <header className={x.head}>
        <div><h1>{c.title}</h1><p>{c.dept}، {c.requester}. مطلوب قبل {gDate(c.need)}{lateDays(c) > 0 && <b className={x.late}> {lateText(lateDays(c))}</b>}. <Status t={st.t}>{st.label}</Status></p></div>
        <div className={x.actions}>
          {view !== current && <button type="button" className={x.btn} onClick={() => setPicked(null)}>العودة للخطوة الحالية</button>}
          <button type="button" className={x.btn} onClick={() => window.print()}>اطبع المستند</button>
        </div>
      </header>
      <div className={x.case}>
        <Chain c={c} stage={stage} view={view} onView={(i) => setPicked({ at: stage, view: i })} />
        <View key={view} {...props} live={view === stage} />
      </div>
    </>
  );
}

/* ───────── suppliers ───────── */
function score(p: Supplier, cases: Case[]) {
  const rated = p.quality !== undefined;
  const orders = cases.filter((c) => c.po && c.award?.supplier === p.id);
  let quality = p.quality ?? 0;
  let onTime = p.onTime ?? 0;
  for (const c of orders) {
    if (!c.grn) continue;
    const got = Object.values(c.grn.received).reduce((a, b) => a + b, 0);
    const bad = Object.values(c.grn.rejected).reduce((a, b) => a + b, 0);
    quality = Math.round((quality * 3 + (got ? (100 * (got - bad)) / got : 0)) / 4);
    onTime = Math.round((onTime * 3 + (daysBetween(c.po!.date, c.grn.date) <= awardQuote(c)!.days ? 100 : 40)) / 4);
  }
  const overall = Math.round(quality * 0.45 + onTime * 0.35 + (p.response ?? 0) * 0.2);
  const grade = !rated ? '–' : overall >= 90 ? 'أ' : overall >= 82 ? 'ب' : overall >= 74 ? 'ج' : 'د';
  return { rated, quality, onTime, overall, grade, orders };
}

function AddSupplier({ onAdd }: { onAdd: (p: Supplier) => void }) {
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [phone, setPhone] = useState('');
  const [tried, setTried] = useState(false);
  const phoneBad = phone !== '' && !/^05\d{8}$/.test(phone);
  return (
    <form
      className={x.addSupplier}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        if (!name.trim() || !city.trim() || phoneBad) return;
        onAdd({ id: uid(), name: name.trim(), city: city.trim(), phone, field: 'مورد مضاف', factor: 1, days: 10, terms: 30 });
        setName('');
        setCity('');
        setPhone('');
        setTried(false);
      }}
    >
      <label className={s.field}><span>اسم المورد</span><input className={s.input} value={name} onChange={(e) => setName(e.target.value)} aria-invalid={tried && !name.trim()} /></label>
      <label className={s.field}><span>المدينة</span><input className={s.input} value={city} onChange={(e) => setCity(e.target.value)} aria-invalid={tried && !city.trim()} /></label>
      <label className={s.field}><span>الجوال (اختياري)</span><input className={s.input} inputMode="tel" dir="ltr" value={phone} onChange={(e) => setPhone(typedNumber(e.target.value))} aria-invalid={tried && phoneBad} /></label>
      <button type="submit" className={x.btn}>أضف موردا</button>
      {tried && (!name.trim() || !city.trim() || phoneBad) && <small className={x.error} role="alert">{phoneBad ? 'اكتب الجوال بصيغة 05xxxxxxxx أو اتركه فارغا' : 'اكتب اسم المورد والمدينة'}</small>}
    </form>
  );
}

function Suppliers({ cases, param, href, go, suppliers, onAdd }: { suppliers: Supplier[]; onAdd: (p: Supplier) => void; cases: Case[]; param: string; href: (p: Page, v?: string) => string; go: (p: Page, v?: string) => void }) {
  if (param && !suppliers.some((p) => p.id === param)) return <NotFound what="المورد" href={href('suppliers')} go={() => go('suppliers')} />;
  const ranked = suppliers.map((p) => ({ p, ...score(p, cases) })).sort((a, b) => b.overall - a.overall);
  const active = ranked.find((r) => r.p.id === param) ?? ranked[0];
  return (
    <>
      <header className={x.head}><div><h1>الموردون</h1></div></header>
      {!active && <Blank title="لا يوجد موردون. أضف أول مورد." />}
      {active && (
        <div className={x.scroll}>
          <table className={`${x.table} ${x.vendors}`}>
            <thead><tr><th>المورد</th><th>المدينة</th><th className={x.money}>الجودة (45%)</th><th className={x.money}>المواعيد (35%)</th><th className={x.money}>الرد (20%)</th><th className={x.money}>التقدير</th></tr></thead>
            <tbody>
              {ranked.map((r) => (
                <tr key={r.p.id} data-on={active.p.id === r.p.id}>
                  <td><Link to={href('suppliers', r.p.id)} go={() => go('suppliers', r.p.id)} current={active.p.id === r.p.id}>{r.p.name}</Link><small>{r.p.field}</small></td>
                  <td>{r.p.city}</td>
                  <td className={x.money}>{r.rated ? <span className={s.num}>{r.quality}%</span> : ''}</td>
                  <td className={x.money}>{r.rated ? <span className={s.num}>{r.onTime}%</span> : ''}</td>
                  <td className={x.money}>{r.rated ? <span className={s.num}>{r.p.response ?? 0}%</span> : ''}</td>
                  <td className={x.money}>{r.rated ? <>{r.grade} <span className={s.num}>{r.overall}</span></> : 'لا يوجد تقييم'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {active && (
        <section className={x.block}>
          <h2>أوامر {active.p.name}</h2>
          <p className={x.hint}>{active.p.city}، <span className={s.num}>{phoneText(active.p)}</span></p>
          {active.orders.length === 0 ? (
            <p className={x.hint}>لا توجد أوامر بعد. تظهر هنا بعد ترسية طلب على هذا المورد وإصدار الأمر.</p>
          ) : (
            <ul className={x.plain}>
              {active.orders.map((c) => (
                <li key={c.id}><Link to={href('case', c.id)} go={() => go('case', c.id)}><span className={s.num}>{docNo(c, 3)}</span> {c.title}، {rs(orderValue(c))}</Link></li>
              ))}
            </ul>
          )}
        </section>
      )}
      <section className={x.block}>
        <h2>إضافة مورد</h2>
        <AddSupplier onAdd={onAdd} />
      </section>
    </>
  );
}

/* ───────── limits ───────── */
function LimitsPage({ limits, cases, onSave }: { limits: Limits; cases: Case[]; onSave: (l: Limits) => void }) {
  const [draft, setDraft] = useState({ proc: String(limits.proc), fin: String(limits.fin), ceo: String(limits.ceo) });
  const next: Limits = { proc: Number(draft.proc), fin: Number(draft.fin), ceo: Number(draft.ceo) };
  const error = !(next.proc > 0) ? 'أدخل حدا أكبر من صفر' : !(next.fin > next.proc) ? 'حد المدير المالي يجب أن يزيد على حد المشتريات' : !(next.ceo > next.fin) ? 'حد الرئيس التنفيذي يجب أن يزيد على حد المالية' : '';
  const changed = next.proc !== limits.proc || next.fin !== limits.fin || next.ceo !== limits.ceo;
  const pendingCases = cases.filter((c) => !c.rejected && !c.rfq);
  return (
    <>
      <header className={x.head}><div><h1>حدود الاعتماد</h1></div></header>
      <form
        className={x.block}
        onSubmit={(e) => {
          e.preventDefault();
          if (!error) onSave(next);
        }}
      >
        <div className={x.scroll}>
          <table className={`${x.table} ${x.limits}`}>
            <thead><tr><th>الموقّع</th><th>يعتمد عندما يزيد المبلغ قبل الضريبة على (ر.س)</th></tr></thead>
            <tbody>
              <tr><th scope="row">{roles.dept.title}</th><td>كل الطلبات</td></tr>
              {(['proc', 'fin', 'ceo'] as const).map((k) => (
                <tr key={k}>
                  <th scope="row">{roles[k].title}</th>
                  <td><input className={`${s.input} ${x.cellInput}`} type="text" inputMode="decimal" aria-label={`حد ${roles[k].title}`} value={draft[k]} onChange={(e) => setDraft((d) => ({ ...d, [k]: typedNumber(e.target.value) }))} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {error && <p className={x.error} role="alert">{error}</p>}
        <p className={x.hint}>ما يزيد على حد المشتريات يتطلب ثلاثة عروض أسعار.</p>
        <div className={x.actions}><button type="submit" className={x.btnPrimary} disabled={!!error || !changed}>احفظ الحدود</button></div>
      </form>
      <section className={x.block}>
        <h2>طلبات قيد الاعتماد</h2>
        {pendingCases.length === 0 ? (
          <p className={x.hint}>لا توجد طلبات متأثرة</p>
        ) : (
          <ul className={x.plain}>
            {pendingCases.map((c) => (
              <li key={c.id}>
                <span><strong>{c.title}</strong><small>{rs(estimate(c))}، يوقّع: {needed(estimate(c), error ? limits : next).map((r) => roles[r].title).join('، ')}</small></span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

/* ───────── root ───────── */
export default function Mushtarayat() {
  const { page, param, go, href } = useRoute('mushtarayat', pages, 'requests');
  const [cases, setCases] = usePersisted<Case[]>('mushtarayat:cases-v2', seed);
  const [suppliers, setSuppliers] = usePersisted<Supplier[]>('mushtarayat:suppliers', seedSuppliers);
  const [limits, setLimits] = usePersisted<Limits>('mushtarayat:limits', { proc: 10000, fin: 50000, ceo: 200000 });
  const [toast, show] = useToast();
  const current = page === 'case' ? cases.find((c) => c.id === param) : undefined;
  useTitle(`${current?.title ?? titles[page]} | مشتريات`);
  const update: Update = (id, fn) => setCases((list) => list.map((c) => (c.id === id ? fn(c) : c)));
  const active = page === 'case' ? 'requests' : page;
  useStartBlank(() => {
    const seeded = new Set(seed().map((c) => c.id));
    const own = cases.filter((c) => !seeded.has(c.id));
    // seeded suppliers stay only while one of the visitor's files invites them
    const invited = new Set(own.flatMap((c) => c.rfq?.suppliers ?? []));
    setCases(own);
    setSuppliers(suppliers.filter((p) => invited.has(p.id) || !seedSuppliers.some((sp) => sp.id === p.id)));
    go('requests');
  });

  return (
    <div className={x.theme}>
      <header className={x.top}>
        <Link to={href('requests')} go={() => go('requests')} className={x.brand}>مشتريات</Link>
        <nav className={x.nav} aria-label="أقسام النظام">
          {nav.map((n) => (
            <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={active === n.id}><Icon name={n.icon} />{n.label}</Link>
          ))}
        </nav>
      </header>
      <main className={x.main} key={`${page}:${page === 'case' ? param : ''}`}>
        {page === 'requests' && <Requests cases={cases} limits={limits} href={href} go={go} />}
        {page === 'new' && (
          <NewRequest
            cases={cases}
            limits={limits}
            onCreate={(c) => {
              setCases((list) => [c, ...list]);
              show('أُنشئ الطلب وأُرسل للاعتماد');
              go('case', c.id);
            }}
          />
        )}
        {page === 'case' && (current ? <CaseView c={current} limits={limits} update={update} show={show} suppliers={suppliers} addSupplierHref={href('suppliers')} /> : <NotFound what="ملف الشراء" href={href('requests')} go={() => go('requests')} />)}
        {page === 'suppliers' && <Suppliers cases={cases} param={param} href={href} go={go} suppliers={suppliers} onAdd={(p) => { setSuppliers((l) => [...l, p]); show('أُضيف المورد'); go('suppliers', p.id); }} />}
        {page === 'limits' && (
          <LimitsPage
            limits={limits}
            cases={cases}
            onSave={(l) => {
              setLimits(l);
              show('حُفظت حدود الاعتماد');
            }}
          />
        )}
      </main>
      <Toast toast={toast} />
    </div>
  );
}
