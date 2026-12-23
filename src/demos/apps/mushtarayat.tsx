import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import '@fontsource/reem-kufi/600.css';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Empty, gDate, sar, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, daysBetween, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Bar, Dialog, Link, s, Tag, Toast, type Tone } from '../ui';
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
  invoice?: { no: string; date: string; qty: Record<string, number>; price: Record<string, number>; note: string };
  paid?: string;
}
type RoleId = 'dept' | 'proc' | 'fin' | 'ceo';
interface Limits { proc: number; fin: number; ceo: number; }

const roles: Record<RoleId, { title: string; name: string }> = {
  dept: { title: 'مدير القسم', name: 'نورة العتيبي' },
  proc: { title: 'مدير المشتريات', name: 'خالد الزهراني' },
  fin: { title: 'المدير المالي', name: 'ريم القحطاني' },
  ceo: { title: 'الرئيس التنفيذي', name: 'فيصل الشمري' },
};
const roleOrder: RoleId[] = ['dept', 'proc', 'fin', 'ceo'];
const departments = ['تقنية المعلومات', 'المرافق', 'التشغيل', 'التسويق', 'الموارد البشرية'];
const units = ['قطعة', 'صندوق', 'متر', 'طقم', 'رخصة'];

interface Supplier { id: string; name: string; city: string; phone: string; field: string; factor: number; days: number; terms: number; quality: number; onTime: number; response: number; }
const suppliers: Supplier[] = [
  { id: 'rawabi', name: 'مؤسسة الروابي للتوريد', city: 'الرياض', phone: '0551204478', field: 'أثاث وتجهيزات', factor: 0.96, days: 12, terms: 30, quality: 91, onTime: 84, response: 88 },
  { id: 'sahel', name: 'شركة الساحل الشرقي للتقنية', city: 'الدمام', phone: '0509931265', field: 'أجهزة وشبكات', factor: 1.02, days: 6, terms: 45, quality: 95, onTime: 93, response: 90 },
  { id: 'najd', name: 'بيت نجد للمستلزمات', city: 'بريدة', phone: '0533817720', field: 'مستهلكات مكتبية', factor: 0.93, days: 18, terms: 15, quality: 78, onTime: 69, response: 72 },
  { id: 'hijaz', name: 'مجموعة درب الحجاز', city: 'جدة', phone: '0562240913', field: 'صيانة ومرافق', factor: 1.05, days: 8, terms: 60, quality: 88, onTime: 90, response: 81 },
  { id: 'jibal', name: 'توريدات جبال عسير', city: 'أبها', phone: '0548876031', field: 'معدات تشغيل', factor: 0.99, days: 14, terms: 30, quality: 84, onTime: 76, response: 94 },
];
const supplierOf = (id: string) => suppliers.find((p) => p.id === id);
const supplierName = (id: string) => supplierOf(id)?.name ?? id;

/* ───────── derived helpers ───────── */
const hash = (t: string) => [...t].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9973, 7);
const makeQuote = (c: Case, id: string): Quote => {
  const sp = supplierOf(id)!;
  const prices: Record<string, number> = {};
  for (const l of c.lines) prices[l.id] = Math.max(1, Math.round(l.est * sp.factor * (0.94 + (hash(c.id + id + l.id) % 13) / 100)));
  return { supplier: id, prices, days: sp.days, terms: sp.terms };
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
const docNo = (c: Case, i: number) => `${prefixes[i]}-${c.n}`;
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
  if (c.rejected) return { t: 'bad', label: 'مرفوض', who: 'أُغلق الملف' };
  const st = stageOf(c, lim);
  if (st === 0) {
    const next = needed(estimate(c), lim)[c.approvals.length];
    return { t: 'warn', label: 'بانتظار الاعتماد', who: roles[next].title };
  }
  if (st === 6) return { t: 'ok', label: 'مكتمل', who: 'معتمد للدفع' };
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
  const base = (n: number, title: string, dept: string, requester: string, age: number, lines: Line[]): Case => ({
    id: `c${n}`, n, title, dept, requester, created: d(-age), need: d(21 - age), lines, approvals: [],
  });
  const approve = (c: Case, age: number, list: RoleId[]) => ({ ...c, approvals: list.map((role) => ({ role, date: d(-age) })) });

  const a = base(2041, 'حواسيب محمولة لفريق التطوير', 'تقنية المعلومات', 'سلطان الدوسري', 9, [L('a1', 'حاسب محمول 14 بوصة', 'قطعة', 12, 4300), L('a2', 'شاشة 27 بوصة', 'قطعة', 12, 950), L('a3', 'حقيبة حاسب', 'قطعة', 12, 110)]);
  const aq = approve(a, 8, ['dept', 'proc', 'fin']);
  aq.rfq = { date: d(-7), due: d(-1), suppliers: ['sahel', 'jibal', 'rawabi'] };
  aq.quotes = aq.rfq.suppliers.map((id) => makeQuote(aq, id));

  const b = base(2038, 'كراسي ومكاتب للدور الثالث', 'المرافق', 'هند المطيري', 24, [L('b1', 'مكتب عمل 160 سم', 'قطعة', 8, 1150), L('b2', 'كرسي دوار مريح', 'قطعة', 8, 780)]);
  const bq = approve(b, 23, ['dept', 'proc']);
  bq.rfq = { date: d(-22), due: d(-18), suppliers: ['rawabi', 'najd', 'hijaz'] };
  bq.quotes = bq.rfq.suppliers.map((id) => makeQuote(bq, id));
  bq.award = { supplier: 'rawabi', reason: 'أفضل توازن بين السعر ومدة التوريد', date: d(-17) };
  bq.po = { date: d(-16) };

  const e = base(2035, 'مستهلكات مكتبية للربع القادم', 'الموارد البشرية', 'عبدالله الحربي', 33, [L('e1', 'ورق طباعة A4', 'صندوق', 60, 95), L('e2', 'أحبار طابعة', 'طقم', 14, 420)]);
  const eq = approve(e, 32, ['dept', 'proc']);
  eq.rfq = { date: d(-31), due: d(-28), suppliers: ['najd', 'rawabi'] };
  eq.quotes = eq.rfq.suppliers.map((id) => makeQuote(eq, id));
  eq.award = { supplier: 'najd', reason: 'أقل سعر إجمالي', date: d(-27) };
  eq.po = { date: d(-26) };
  eq.grn = { date: d(-6), received: { e1: 60, e2: 14 }, rejected: { e1: 0, e2: 2 }, note: 'طقمان متضرران أُعيدا للمورد' };

  const f = base(2044, 'تجديد رخص برنامج التصميم', 'التسويق', 'لمى السبيعي', 2, [L('f1', 'رخصة سنوية', 'رخصة', 9, 2100)]);
  const g = base(2045, 'وحدات تكييف لغرفة الخوادم', 'التشغيل', 'ماجد العنزي', 1, [L('g1', 'وحدة تكييف دقيقة', 'قطعة', 3, 21500), L('g2', 'تمديدات وتركيب', 'متر', 40, 160)]);

  const h = base(2029, 'أنظمة مراقبة للمستودع', 'التشغيل', 'تركي البقمي', 58, [L('h1', 'كاميرا داخلية', 'قطعة', 16, 640), L('h2', 'جهاز تسجيل', 'قطعة', 1, 3200)]);
  const hq = approve(h, 57, ['dept', 'proc']);
  hq.rfq = { date: d(-55), due: d(-50), suppliers: ['sahel', 'hijaz', 'jibal'] };
  hq.quotes = hq.rfq.suppliers.map((id) => makeQuote(hq, id));
  hq.award = { supplier: 'sahel', reason: 'أسرع توريد وأعلى تقييم جودة', date: d(-48) };
  hq.po = { date: d(-47) };
  hq.grn = { date: d(-42), received: { h1: 16, h2: 1 }, rejected: { h1: 0, h2: 0 }, note: '' };
  hq.invoice = { no: 'SE-7719', date: d(-40), qty: { h1: 16, h2: 1 }, price: { ...hq.quotes[0].prices }, note: '' };
  hq.paid = d(-36);

  return [g, f, aq, bq, eq, hq];
}

/* ───────── shared pieces ───────── */
const pages = ['requests', 'new', 'case', 'suppliers', 'limits'] as const;
type Page = (typeof pages)[number];
const titles: Record<Page, string> = { requests: 'ملفات الشراء', new: 'طلب شراء جديد', case: 'ملف شراء', suppliers: 'الموردون', limits: 'حدود الاعتماد' };
const nav: { id: Page; label: string; icon: IconName }[] = [
  { id: 'requests', label: 'الملفات', icon: 'inbox' },
  { id: 'new', label: 'طلب جديد', icon: 'plus' },
  { id: 'suppliers', label: 'الموردون', icon: 'truck' },
  { id: 'limits', label: 'الصلاحيات', icon: 'sliders' },
];
type Update = (id: string, fn: (c: Case) => Case) => void;
type Show = (text: string, tone?: 'ok' | 'err') => void;

// Arabic number agreement: 3-10 take the plural, 11-99 the accusative singular.
const dayWord = (n: number) => (n % 100 >= 3 && n % 100 <= 10 ? 'أيام' : n % 100 >= 11 ? 'يوما' : 'يوم');

// Text inputs keep Latin digits; typed Arabic digits are converted.
const latin = (v: string) => v.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/٫/g, '.');
const typedNumber = (v: string) => latin(v).replace(/[^\d.]/g, '');
const typedDate = (v: string) => {
  const n = latin(v).replace(/\D/g, '').slice(0, 8);
  return [n.slice(0, 4), n.slice(4, 6), n.slice(6)].filter(Boolean).join('-');
};
const isDate = (v: string) => !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;

function MiniChain({ stage, dead }: { stage: number; dead: boolean }) {
  return (
    <span className={x.mini} role="img" aria-label={dead ? 'السلسلة متوقفة بسبب الرفض' : `اكتملت ${stage} من 6 مستندات`}>
      {steps.map((st, i) => (
        <i key={st} data-s={dead && i === 0 ? 'bad' : i < stage ? 'done' : i === stage ? 'now' : 'todo'} />
      ))}
    </span>
  );
}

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
    <nav ref={box} className={x.chain} aria-label="سلسلة المستندات">
      <ol>
        {steps.map((st, i) => {
          const state = c.rejected && i === 0 ? 'bad' : i < stage ? 'done' : i === stage ? 'now' : 'todo';
          const word = { bad: 'مرفوض', done: 'مكتمل', now: 'الحالي', todo: 'لم يبدأ' }[state];
          return (
            <li key={st} data-s={state}>
              <button type="button" className={x.doc} disabled={state === 'todo'} aria-current={view === i ? 'step' : undefined} onClick={() => onView(i)}>
                <span className={`${s.num} ${x.docNo}`}>{docNo(c, i)}</span>
                <strong>{st}</strong>
                <em>{state === 'done' && <Icon name="check" size={13} />}{state === 'bad' && <Icon name="x" size={13} />}{word}</em>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function NotFound({ what, href, go }: { what: string; href: string; go: () => void }) {
  return (
    <div className={x.sheet}>
      <h1>{what} غير موجود</h1>
      <Empty icon="search" title="لا يوجد سجل بهذا الرقم" hint="ربما أُعيدت البيانات أو تغيّر الرابط." action={<Link to={href} go={go} className={s.btnPrimary}>العودة إلى القائمة</Link>} />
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
    return okFilter && `${c.title} ${c.dept} ${c.requester} ${docNo(c, 0)}`.toLowerCase().includes(q.trim().toLowerCase());
  });
  const committed = cases.filter((c) => c.po && !c.paid).reduce((a, c) => a + orderValue(c), 0);
  const waiting = cases.filter((c) => !c.rejected && stageOf(c, limits) === 0).length;
  return (
    <>
      <header className={x.head}>
        <div>
          <h1>ملفات الشراء</h1>
          <p>
            {waiting ? <>يوجد <b className={s.num}>{waiting}</b> من الملفات ينتظر الاعتماد، </> : 'لا توجد طلبات تنتظر الاعتماد، '}
            وقيمة أوامر الشراء المفتوحة <b>{sar(committed)}</b>
          </p>
        </div>
        <Link to={href('new')} go={() => go('new')} className={s.btnPrimary}><Icon name="plus" /> طلب شراء جديد</Link>
      </header>
      <div className={x.tools}>
        <div className={s.segmented} role="group" aria-label="تصفية الملفات">
          {([['open', 'المفتوحة'], ['approval', 'تنتظر الاعتماد'], ['done', 'المغلقة'], ['all', 'الكل']] as const).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}</button>
          ))}
        </div>
        <label className={x.search}>
          <Icon name="search" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث بالعنوان أو القسم أو الرقم" aria-label="بحث في الملفات" />
        </label>
      </div>
      {list.length === 0 ? (
        <div className={x.sheet}>
          <Empty
            icon="doc"
            title="لا توجد ملفات مطابقة"
            hint={q ? 'جرّب كلمة أخرى.' : 'غيّر التصفية أو أنشئ طلبا جديدا.'}
            action={
              <button type="button" className={s.btn} onClick={() => { setQ(''); setFilter('all'); }}>مسح البحث والتصفية</button>
            }
          />
        </div>
      ) : (
        <ul className={x.cases}>
          {list.map((c) => {
            const st = statusOf(c, limits);
            return (
              <li key={c.id}>
                <Link to={href('case', c.id)} go={() => go('case', c.id)} className={x.caseRow}>
                  <span className={x.caseMain}><strong>{c.title}</strong><small><span className={s.num}>{docNo(c, 0)}</span> {c.dept}، {c.requester}</small></span>
                  <span className={x.caseChain}><MiniChain stage={stageOf(c, limits)} dead={!!c.rejected} /><small>عند: {st.who}</small></span>
                  <span className={x.caseEnd}><strong className={x.money}>{sar(orderValue(c))}</strong><Tag t={st.t}>{st.label}</Tag></span>
                </Link>
              </li>
            );
          })}
        </ul>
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
    lines: lines.some(badLine) ? 'أكمل اسم كل بند وكمية وسعر تقديري أكبر من صفر' : '',
  };
  const patch = (id: string, k: keyof Draft, v: string) => setLines((ls) => ls.map((l) => (l.id === id ? { ...l, [k]: v } : l)));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (Object.values(errors).some(Boolean)) return;
    run(() => {
      const n = Math.max(...cases.map((c) => c.n), 2000) + 1;
      onCreate({
        id: `c${n}`, n, title: title.trim(), dept, requester: requester.trim(), created: todayIso(), need, approvals: [],
        lines: lines.map((l) => ({ id: l.id, name: l.name.trim(), unit: l.unit, qty: Number(l.qty), est: Number(l.est) })),
      });
    });
  };
  const err = (m: string) => tried && m && <small className={x.error} role="alert">{m}</small>;
  return (
    <>
      <header className={x.head}><div><h1>طلب شراء جديد</h1><p>هذا أول مستند في السلسلة. تتحدد جهات الاعتماد تلقائيا حسب المبلغ.</p></div></header>
      <div className={x.split}>
        <form className={x.sheet} onSubmit={submit} noValidate>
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
          <h2>البنود</h2>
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
                  <input className={s.input} type="text" inputMode="numeric" value={l.qty} onChange={(e) => patch(l.id, 'qty', typedNumber(e.target.value))} />
                </label>
                <label className={s.field}>
                  <span>سعر تقديري للوحدة</span>
                  <input className={s.input} type="text" inputMode="decimal" value={l.est} onChange={(e) => patch(l.id, 'est', typedNumber(e.target.value))} />
                </label>
                <button type="button" className={x.iconBtn} aria-label={`حذف البند ${i + 1}`} disabled={lines.length === 1} onClick={() => setLines((ls) => ls.filter((o) => o.id !== l.id))}>
                  <Icon name="trash" />
                </button>
              </li>
            ))}
          </ul>
          {err(errors.lines)}
          <div className={s.spread}>
            <button type="button" className={s.btn} onClick={() => setLines((ls) => [...ls, blankLine()])}><Icon name="plus" /> إضافة بند</button>
            <button type="submit" className={s.btnPrimary} disabled={pending}>{pending ? 'جار الإرسال…' : 'إرسال للاعتماد'}</button>
          </div>
        </form>
        <aside className={x.sheet} aria-live="polite">
          <h2>من سيعتمد؟</h2>
          <p className={x.big}>{sar(total)}</p>
          <ol className={x.signers}>
            {roleOrder.map((r) => (
              <li key={r} data-on={chain.includes(r)}>
                <span><strong>{roles[r].title}</strong><small>{r === 'dept' ? 'لكل الطلبات' : `للمبالغ الأعلى من ${sar(limits[r])}`}</small></span>
                <em>{chain.includes(r) ? 'مطلوب' : 'غير مطلوب'}</em>
              </li>
            ))}
          </ol>
        </aside>
      </div>
    </>
  );
}

/* ───────── case stages ───────── */
interface StageProps { c: Case; limits: Limits; live: boolean; update: Update; show: Show; }

function RequestDoc({ c, limits, live, update, show }: StageProps) {
  const [reject, setReject] = useState(false);
  const [reason, setReason] = useState('');
  const [pending, run] = usePending();
  const total = estimate(c);
  const chain = c.rfq ? c.approvals.map((a) => a.role) : needed(total, limits);
  const next = chain[c.approvals.length];
  return (
    <>
      <div className={x.scroll}>
        <table className={s.table}>
          <thead><tr><th>البند</th><th>الكمية</th><th>سعر تقديري</th><th>الإجمالي</th></tr></thead>
          <tbody>
            {c.lines.map((l) => (
              <tr key={l.id}><td>{l.name}</td><td><span className={s.num}>{l.qty}</span> {l.unit}</td><td>{sar(l.est)}</td><td>{sar(l.est * l.qty)}</td></tr>
            ))}
          </tbody>
          <tfoot><tr><td colSpan={3}>التقدير قبل الضريبة</td><td>{sar(total)}</td></tr></tfoot>
        </table>
      </div>
      <h3>تواقيع الاعتماد</h3>
      <ol className={x.signers}>
        {chain.map((r, i) => {
          const done = c.approvals[i];
          return (
            <li key={r} data-on={!!done || i === c.approvals.length}>
              <span><strong>{roles[r].title}</strong><small>{roles[r].name}</small></span>
              <em>{done ? `اعتمد في ${gDate(done.date)}` : c.rejected && i === c.approvals.length ? 'رفض' : i === c.approvals.length ? 'بانتظاره' : 'لاحقا'}</em>
            </li>
          );
        })}
      </ol>
      {c.rejected && <p className={x.alert}>سبب الرفض: {c.rejected}</p>}
      {live && !c.rejected && next && (
        <div className={x.actions}>
          <button type="button" className={s.btnPrimary} disabled={pending} onClick={() => run(() => { update(c.id, (o) => ({ ...o, approvals: [...o.approvals, { role: next, date: todayIso() }] })); show(`تم الاعتماد باسم ${roles[next].name}`); }, 500)}>
            <Icon name="check" /> {pending ? 'جار الاعتماد…' : `اعتماد بصفة ${roles[next].title}`}
          </button>
          <button type="button" className={s.btnDanger} onClick={() => setReject(true)}>رفض الطلب</button>
        </div>
      )}
      {reject && (
        <Dialog title="رفض طلب الشراء" onClose={() => setReject(false)}>
          <label className={s.field}><span>سبب الرفض</span><textarea className={s.input} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
          {!reason.trim() && <small className={x.hint}>السبب مطلوب ليظهر لمقدم الطلب.</small>}
          <div className={x.actions}>
            <button type="button" className={s.btnDanger} disabled={!reason.trim()} onClick={() => { update(c.id, (o) => ({ ...o, rejected: reason.trim() })); setReject(false); show('رُفض الطلب وأُغلق الملف'); }}>تأكيد الرفض</button>
            <button type="button" className={s.btn} onClick={() => setReject(false)}>تراجع</button>
          </div>
        </Dialog>
      )}
    </>
  );
}

function RfqDoc({ c, limits, live, update, show }: StageProps) {
  const minCount = estimate(c) > limits.proc ? 3 : 2;
  const [picked, setPicked] = useState<string[]>([]);
  const [due, setDue] = useState(() => addDays(todayIso(), 5));
  const [pending, run] = usePending();
  if (!live && c.rfq) {
    return (
      <>
        <p>أُرسل الطلب في {gDate(c.rfq.date)}، وآخر موعد للعروض {gDate(c.rfq.due)}.</p>
        <ul className={x.plain}>{c.rfq.suppliers.map((id) => <li key={id}><Icon name="send" /> {supplierName(id)}</li>)}</ul>
      </>
    );
  }
  const dueOk = isDate(due) && daysBetween(todayIso(), due) >= 1;
  const send = () =>
    run(() => {
      update(c.id, (o) => ({ ...o, rfq: { date: todayIso(), due, suppliers: picked }, quotes: picked.map((id) => makeQuote(o, id)) }));
      show('أُرسل الطلب ووصلت العروض التجريبية');
    }, 900);
  return (
    <>
      <p className={x.hint}>هذا المبلغ يتطلب <b className={s.num}>{minCount}</b> موردين على الأقل.</p>
      <fieldset className={x.picks}>
        <legend>اختر الموردين</legend>
        {suppliers.map((p) => (
          <label key={p.id}>
            <input type="checkbox" checked={picked.includes(p.id)} onChange={(e) => setPicked((v) => (e.target.checked ? [...v, p.id] : v.filter((o) => o !== p.id)))} />
            <span><strong>{p.name}</strong><small>{p.field}، {p.city}. التزام بالمواعيد <span className={s.num}>{p.onTime}%</span></small></span>
          </label>
        ))}
      </fieldset>
      <label className={`${s.field} ${x.narrow}`}>
        <span>آخر موعد للرد</span>
        <input className={`${s.input} ${x.date}`} type="text" inputMode="numeric" dir="ltr" placeholder="YYYY-MM-DD" value={due} onChange={(e) => setDue(typedDate(e.target.value))} />
        {!dueOk && <small className={x.error}>اختر موعدا بعد اليوم</small>}
      </label>
      <div className={x.actions}>
        <button type="button" className={s.btnPrimary} disabled={pending || picked.length < minCount || !dueOk} onClick={send}>
          <Icon name="send" /> {pending ? 'جار الإرسال…' : 'إرسال طلب العروض'}
        </button>
        <span className={x.hint}>اخترت <span className={s.num}>{picked.length}</span> من <span className={s.num}>{minCount}</span> المطلوبة</span>
      </div>
    </>
  );
}

function CompareDoc({ c, live, update, show }: StageProps) {
  const [choice, setChoice] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const quotes = c.quotes ?? [];
  const totals = quotes.map((q) => quoteTotal(c, q));
  const low = Math.min(...totals);
  const fast = Math.min(...quotes.map((q) => q.days));
  const chosen = quotes.find((q) => q.supplier === choice);
  const isLowest = chosen && quoteTotal(c, chosen) === low;
  const award = () => {
    if (!chosen || (!isLowest && reason.trim().length < 8)) return;
    update(c.id, (o) => ({ ...o, award: { supplier: chosen.supplier, reason: reason.trim() || 'أقل سعر إجمالي', date: todayIso() } }));
    setChoice(null);
    show('تمت الترسية. الخطوة التالية: أمر الشراء');
  };
  return (
    <>
      <p className={x.hint}>أقل سعر في كل صف مميز باللون الذهبي وعلامة «الأقل».</p>
      <div className={x.scroll}>
        <table className={x.matrix}>
          <thead>
            <tr>
              <th scope="col">البند</th>
              {quotes.map((q) => (
                <th scope="col" key={q.supplier} data-win={c.award?.supplier === q.supplier}>
                  {supplierName(q.supplier)}
                  {c.award?.supplier === q.supplier && <small><Icon name="award" size={13} /> الفائز</small>}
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
                    <td key={q.supplier} data-best={q.prices[l.id] === best}>{sar(q.prices[l.id])}{q.prices[l.id] === best && <small>الأقل</small>}</td>
                  ))}
                </tr>
              );
            })}
            <tr>
              <th scope="row">مدة التوريد</th>
              {quotes.map((q) => <td key={q.supplier} data-best={q.days === fast}><span className={s.num}>{q.days}</span> {dayWord(q.days)}{q.days === fast && <small>الأسرع</small>}</td>)}
            </tr>
            <tr><th scope="row">مهلة السداد</th>{quotes.map((q) => <td key={q.supplier}><span className={s.num}>{q.terms}</span> {dayWord(q.terms)}</td>)}</tr>
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">الإجمالي</th>
              {quotes.map((q, i) => (
                <td key={q.supplier} data-best={totals[i] === low}><b>{sar(totals[i])}</b>{totals[i] === low ? <small>الأقل</small> : <small>+{sar(totals[i] - low)}</small>}</td>
              ))}
            </tr>
            {live && (
              <tr>
                <th scope="row">القرار</th>
                {quotes.map((q) => (
                  <td key={q.supplier}>
                    <button type="button" className={`${s.btn} ${s.sm}`} aria-pressed={choice === q.supplier} onClick={() => setChoice(q.supplier)} aria-label={`ترسية على ${supplierName(q.supplier)}`}>
                      {choice === q.supplier ? 'محدد' : 'اختيار'}
                    </button>
                  </td>
                ))}
              </tr>
            )}
          </tfoot>
        </table>
      </div>
      {c.award && <p className={x.note}>سبب الترسية: {c.award.reason}</p>}
      {live && chosen && (
        <div className={x.decide}>
          <label className={s.field}>
            <span>{isLowest ? 'ملاحظة الترسية (اختياري)' : 'سبب اختيار عرض ليس الأقل سعرا'}</span>
            <input className={s.input} value={reason} onChange={(e) => setReason(e.target.value)} />
            {!isLowest && reason.trim().length < 8 && <small className={x.error}>اكتب سببا من 8 أحرف على الأقل</small>}
          </label>
          <button type="button" className={s.btnPrimary} disabled={!isLowest && reason.trim().length < 8} onClick={award}>ترسية على {supplierName(chosen.supplier)}</button>
        </div>
      )}
    </>
  );
}

function OrderDoc({ c, limits, live, update, show }: StageProps) {
  const [pending, run] = usePending();
  const q = awardQuote(c)!;
  const sp = supplierOf(q.supplier)!;
  const sub = quoteTotal(c, q);
  const extra = needed(sub, limits).filter((r) => !c.approvals.some((a) => a.role === r));
  return (
    <div className={x.paper}>
      <div className={s.spread}>
        <div><strong>{sp.name}</strong><p className={x.hint}>{sp.city}، <span className={s.num}>{sp.phone}</span></p></div>
        <span className={`${x.stamp} ${c.po ? '' : x.stampDraft}`}>{c.po ? 'صادر' : 'مسودة'}</span>
      </div>
      <div className={x.scroll}>
        <table className={s.table}>
          <thead><tr><th>البند</th><th>الكمية</th><th>سعر الوحدة</th><th>الإجمالي</th></tr></thead>
          <tbody>
            {c.lines.map((l) => (
              <tr key={l.id}><td>{l.name}</td><td><span className={s.num}>{l.qty}</span> {l.unit}</td><td>{sar(q.prices[l.id])}</td><td>{sar(q.prices[l.id] * l.qty)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      <dl className={x.totals}>
        <div><dt>قبل الضريبة</dt><dd>{sar(sub, 2)}</dd></div>
        <div><dt>ضريبة القيمة المضافة 15%</dt><dd>{sar(sub * 0.15, 2)}</dd></div>
        <div><dt>الإجمالي</dt><dd>{sar(sub * 1.15, 2)}</dd></div>
      </dl>
      <p className={x.hint}>التوريد خلال <span className={s.num}>{q.days}</span> {dayWord(q.days)}{c.po ? ` من ${gDate(c.po.date)}` : ''}، والسداد خلال <span className={s.num}>{q.terms}</span> {dayWord(q.terms)} من المطابقة.</p>
      {live && !c.po && (
        <>
          {extra.length > 0 && <p className={x.alert}>قيمة الأمر تجاوزت حد الاعتماد السابق. يلزم توقيع: {extra.map((r) => roles[r].title).join(' و')}</p>}
          <div className={x.actions}>
            <button
              type="button"
              className={s.btnPrimary}
              disabled={pending}
              onClick={() => run(() => {
                update(c.id, (o) => ({ ...o, approvals: [...o.approvals, ...extra.map((role) => ({ role, date: todayIso() }))], po: { date: todayIso() } }));
                show('صدر أمر الشراء وسُلّم لأمين المستودع');
              })}
            >
              {pending ? 'جار الإصدار…' : extra.length ? 'توقيع وإصدار الأمر' : 'إصدار أمر الشراء'}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function ReceiptDoc({ c, live, update, show }: StageProps) {
  const [rec, setRec] = useState<Record<string, string>>(() => Object.fromEntries(c.lines.map((l) => [l.id, String(l.qty)])));
  const [rej, setRej] = useState<Record<string, string>>(() => Object.fromEntries(c.lines.map((l) => [l.id, '0'])));
  const [note, setNote] = useState('');
  const g = c.grn;
  const lineError = (l: Line) => {
    const a = Number(rec[l.id]);
    const b = Number(rej[l.id]);
    if (rec[l.id] === '' || !Number.isInteger(a) || a < 0 || a > l.qty) return `المستلم بين 0 و${l.qty}`;
    if (rej[l.id] === '' || !Number.isInteger(b) || b < 0 || b > a) return 'المرفوض لا يتجاوز المستلم';
    return '';
  };
  const bad = c.lines.some(lineError) || c.lines.every((l) => Number(rec[l.id]) === 0);
  const save = () => {
    update(c.id, (o) => ({
      ...o,
      grn: {
        date: todayIso(),
        received: Object.fromEntries(o.lines.map((l) => [l.id, Number(rec[l.id])])),
        rejected: Object.fromEntries(o.lines.map((l) => [l.id, Number(rej[l.id])])),
        note: note.trim(),
      },
    }));
    show('حُفظ محضر الاستلام');
  };
  return (
    <>
      <ul className={x.receive}>
        {c.lines.map((l) => (
          <li key={l.id}>
            <div><strong>{l.name}</strong><small>المطلوب <span className={s.num}>{l.qty}</span> {l.unit}</small></div>
            {g || !live ? (
              <p>استُلم <b className={s.num}>{g?.received[l.id] ?? 0}</b>، رُفض <b className={s.num}>{g?.rejected[l.id] ?? 0}</b></p>
            ) : (
              <>
                <label className={s.field}>
                  <span>المستلم</span>
                  <input className={s.input} type="text" inputMode="decimal" value={rec[l.id]} onChange={(e) => setRec((v) => ({ ...v, [l.id]: typedNumber(e.target.value) }))} />
                </label>
                <label className={s.field}>
                  <span>المرفوض منه</span>
                  <input className={s.input} type="text" inputMode="decimal" value={rej[l.id]} onChange={(e) => setRej((v) => ({ ...v, [l.id]: typedNumber(e.target.value) }))} />
                </label>
                {lineError(l) && <small className={x.error}>{lineError(l)}</small>}
              </>
            )}
          </li>
        ))}
      </ul>
      {g?.note && <p className={x.note}>ملاحظة المستودع: {g.note}</p>}
      {live && !g && (
        <>
          <label className={s.field}><span>ملاحظات الفحص</span><textarea className={s.input} value={note} onChange={(e) => setNote(e.target.value)} /></label>
          <div className={x.actions}><button type="button" className={s.btnPrimary} disabled={bad} onClick={save}>تأكيد الاستلام</button></div>
        </>
      )}
    </>
  );
}

function MatchDoc({ c, live, update, show }: StageProps) {
  const q = awardQuote(c)!;
  // the demo supplier bills the full ordered quantity and rounds one unit price upwards
  const [no, setNo] = useState(`INV-S-${c.n}`);
  const [qty, setQty] = useState<Record<string, string>>(() => Object.fromEntries(c.lines.map((l) => [l.id, String(c.invoice?.qty[l.id] ?? l.qty)])));
  const [price, setPrice] = useState<Record<string, string>>(() =>
    Object.fromEntries(c.lines.map((l, i) => [l.id, String(c.invoice?.price[l.id] ?? q.prices[l.id] + (i === 0 ? Math.ceil(q.prices[l.id] * 0.03) : 0))])),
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
    show('طُبّق الإشعار الدائن على الفاتورة');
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
      },
      paid: todayIso(),
    }));
    setConfirm(false);
    show('اكتملت المطابقة واعتُمدت الفاتورة للدفع');
  };
  return (
    <>
      {!locked && (
        <label className={`${s.field} ${x.narrow}`}>
          <span>رقم فاتورة المورد</span>
          <input className={s.input} value={no} onChange={(e) => setNo(e.target.value)} />
          {!no.trim() && <small className={x.error}>رقم الفاتورة مطلوب</small>}
        </label>
      )}
      {c.paid && c.invoice && <p className={x.note}>الفاتورة <span className={s.num}>{c.invoice.no}</span> معتمدة للدفع في {gDate(c.paid)}.</p>}
      <ul className={x.match}>
        {rows.map((r) => (
          <li key={r.l.id} data-ok={r.ok}>
            <header>
              <strong>{r.l.name}</strong>
              <Tag t={r.ok ? 'ok' : 'bad'}>{r.ok ? 'مطابق' : [r.qtyBad && 'كمية زائدة', r.priceBad && 'سعر أعلى'].filter(Boolean).join(' و')}</Tag>
            </header>
            <div className={x.three}>
              <div><small>أمر الشراء</small><p><span className={s.num}>{r.l.qty}</span> × {sar(r.ordered)}</p></div>
              <div data-flag={r.qtyBad}><small>محضر الاستلام</small><p>مقبول <span className={s.num}>{r.got}</span></p></div>
              <div data-flag={!r.ok}>
                <small>الفاتورة</small>
                {locked ? (
                  <p><span className={s.num}>{r.iq}</span> × {sar(r.ip)}</p>
                ) : (
                  <div className={x.inv}>
                    <label>
                      <span>الكمية</span>
                      <input className={s.input} type="text" inputMode="decimal" value={qty[r.l.id]} onChange={(e) => setQty((v) => ({ ...v, [r.l.id]: typedNumber(e.target.value) }))} />
                    </label>
                    <label>
                      <span>السعر</span>
                      <input className={s.input} type="text" inputMode="decimal" value={price[r.l.id]} onChange={(e) => setPrice((v) => ({ ...v, [r.l.id]: typedNumber(e.target.value) }))} />
                    </label>
                  </div>
                )}
              </div>
            </div>
          </li>
        ))}
      </ul>
      <div className={x.verdict} data-ok={mismatches === 0} role="status">
        <div><strong>{mismatches === 0 ? 'المستندات الثلاثة متطابقة' : `يوجد فرق في ${mismatches} من البنود`}</strong><p>إجمالي الفاتورة مع الضريبة {sar(total, 2)}</p></div>
        {!locked && (
          <div className={s.row}>
            {mismatches > 0 && <button type="button" className={s.btn} disabled={invalid} onClick={creditNote}>طلب إشعار دائن</button>}
            <button type="button" className={s.btnPrimary} disabled={invalid || mismatches > 0 || !no.trim()} onClick={() => setConfirm(true)}>اعتماد للدفع</button>
          </div>
        )}
      </div>
      {confirm && (
        <Dialog title="اعتماد الفاتورة للدفع" onClose={() => setConfirm(false)}>
          <p>سيُغلق الملف بعد اعتماد مبلغ {sar(total, 2)} لصالح {supplierName(q.supplier)}. هذا نموذج تجريبي ولا يجري أي تحويل.</p>
          <div className={x.actions}>
            <button type="button" className={s.btnPrimary} onClick={pay}>تأكيد الاعتماد</button>
            <button type="button" className={s.btn} onClick={() => setConfirm(false)}>تراجع</button>
          </div>
        </Dialog>
      )}
    </>
  );
}

const docViews = [RequestDoc, RfqDoc, CompareDoc, OrderDoc, ReceiptDoc, MatchDoc];

function CaseView(props: { c: Case; limits: Limits; update: Update; show: Show }) {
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
      <header className={x.head}><div><h1>{c.title}</h1><p>{c.dept}، {c.requester}. أُنشئ {gDate(c.created)} ومطلوب قبل {gDate(c.need)}</p></div><Tag t={st.t}>{st.label}</Tag></header>
      <Chain c={c} stage={stage} view={view} onView={(i) => setPicked({ at: stage, view: i })} />
      <section className={x.sheet} key={view} aria-label={steps[view]}>
        <div className={s.spread}>
          <h2>{steps[view]} <span className={s.num}>{docNo(c, view)}</span></h2>
          {view !== current && (
            <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => setPicked(null)}>العودة للخطوة الحالية</button>
          )}
        </div>
        <View {...props} live={view === stage} />
      </section>
    </>
  );
}

/* ───────── suppliers ───────── */
function score(p: Supplier, cases: Case[]) {
  const orders = cases.filter((c) => c.po && c.award?.supplier === p.id);
  let quality = p.quality;
  let onTime = p.onTime;
  for (const c of orders) {
    if (!c.grn) continue;
    const got = Object.values(c.grn.received).reduce((a, b) => a + b, 0);
    const bad = Object.values(c.grn.rejected).reduce((a, b) => a + b, 0);
    quality = Math.round((quality * 3 + (got ? (100 * (got - bad)) / got : 0)) / 4);
    onTime = Math.round((onTime * 3 + (daysBetween(c.po!.date, c.grn.date) <= awardQuote(c)!.days ? 100 : 40)) / 4);
  }
  const overall = Math.round(quality * 0.45 + onTime * 0.35 + p.response * 0.2);
  const grade = overall >= 90 ? 'أ' : overall >= 82 ? 'ب' : overall >= 74 ? 'ج' : 'د';
  return { quality, onTime, overall, grade, orders };
}

function Suppliers({ cases, param, href, go }: { cases: Case[]; param: string; href: (p: Page, v?: string) => string; go: (p: Page, v?: string) => void }) {
  if (param && !supplierOf(param)) return <NotFound what="المورد" href={href('suppliers')} go={() => go('suppliers')} />;
  const ranked = suppliers.map((p) => ({ p, ...score(p, cases) })).sort((a, b) => b.overall - a.overall);
  const active = ranked.find((r) => r.p.id === param) ?? ranked[0];
  return (
    <>
      <header className={x.head}><div><h1>بطاقات تقييم الموردين</h1><p>تتحدث الجودة والالتزام بالمواعيد مع كل محضر استلام.</p></div></header>
      <div className={x.split}>
        <ul className={x.ranks}>
          {ranked.map((r) => (
            <li key={r.p.id}>
              <Link to={href('suppliers', r.p.id)} go={() => go('suppliers', r.p.id)} current={active.p.id === r.p.id} className={x.rank}>
                <b data-g={r.grade}>{r.grade}</b>
                <span><strong>{r.p.name}</strong><small>{r.p.field}</small></span>
                <span className={s.num}>{r.overall}</span>
              </Link>
            </li>
          ))}
        </ul>
        <article className={x.sheet}>
          <h2>{active.p.name}</h2>
          <p className={x.hint}>{active.p.city}، <span className={s.num}>{active.p.phone}</span></p>
          <p className={x.big}>التقدير {active.grade}، <span className={s.num}>{active.overall}</span> من 100</p>
          {([['جودة المستلم', active.quality, '45%'], ['الالتزام بالمواعيد', active.onTime, '35%'], ['سرعة الرد على العروض', active.p.response, '20%']] as const).map(([label, v, w]) => (
            <div key={label} className={x.metric}>
              <div className={s.spread}><span>{label} (الوزن <span className={s.num}>{w}</span>)</span><b className={s.num}>{v}%</b></div>
              <Bar value={v} />
            </div>
          ))}
          <h3>أوامر الشراء</h3>
          {active.orders.length === 0 ? (
            <Empty icon="doc" title="لا توجد أوامر بعد" hint="تظهر هنا بعد ترسية طلب على هذا المورد وإصدار الأمر." />
          ) : (
            <ul className={x.plain}>
              {active.orders.map((c) => (
                <li key={c.id}><Link to={href('case', c.id)} go={() => go('case', c.id)}><span className={s.num}>{docNo(c, 3)}</span> {c.title}، {sar(orderValue(c))}</Link></li>
              ))}
            </ul>
          )}
        </article>
      </div>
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
      <header className={x.head}><div><h1>حدود الاعتماد</h1><p>من يوقّع على ماذا. التغيير يؤثر على الطلبات التي لم تُرسل للعروض بعد.</p></div></header>
      <div className={x.split}>
        <form
          className={x.sheet}
          onSubmit={(e) => {
            e.preventDefault();
            if (!error) onSave(next);
          }}
        >
          <ol className={x.ladder}>
            <li><strong>{roles.dept.title}</strong><span>يعتمد كل الطلبات</span></li>
            {(['proc', 'fin', 'ceo'] as const).map((k) => (
              <li key={k}>
                <strong>{roles[k].title}</strong>
                <label className={s.field}>
                  <span>عندما يزيد المبلغ على (ر.س)</span>
                  <input className={s.input} type="text" inputMode="decimal" value={draft[k]} onChange={(e) => setDraft((d) => ({ ...d, [k]: typedNumber(e.target.value) }))} />
                </label>
              </li>
            ))}
          </ol>
          {error && <p className={x.error} role="alert">{error}</p>}
          <p className={x.hint}>تنبيه: ما يزيد على حد المشتريات يتطلب أيضا ثلاثة عروض أسعار.</p>
          <div className={x.actions}><button type="submit" className={s.btnPrimary} disabled={!!error || !changed}>حفظ الحدود</button></div>
        </form>
        <aside className={x.sheet}>
          <h2>أثر التغيير</h2>
          {pendingCases.length === 0 ? (
            <Empty icon="check" title="لا توجد طلبات متأثرة" />
          ) : (
            <ul className={x.plain}>
              {pendingCases.map((c) => (
                <li key={c.id}>
                  <span><strong>{c.title}</strong><small>{sar(estimate(c))}، يوقّع: {needed(estimate(c), error ? limits : next).map((r) => roles[r].title).join('، ')}</small></span>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </>
  );
}

/* ───────── root ───────── */
export default function Mushtarayat() {
  const { page, param, go, href } = useRoute('mushtarayat', pages, 'requests');
  const [cases, setCases] = usePersisted<Case[]>('mushtarayat:cases', seed);
  const [limits, setLimits] = usePersisted<Limits>('mushtarayat:limits', { proc: 10000, fin: 50000, ceo: 200000 });
  const [toast, show] = useToast();
  const current = page === 'case' ? cases.find((c) => c.id === param) : undefined;
  useTitle(`${current?.title ?? titles[page]} — مشتريات`);
  const update: Update = (id, fn) => setCases((list) => list.map((c) => (c.id === id ? fn(c) : c)));
  const active = page === 'case' ? 'requests' : page;

  return (
    <div className={x.theme}>
      <header className={x.top}>
        <Link to={href('requests')} go={() => go('requests')} className={x.brand}><span aria-hidden="true" />مشتريات</Link>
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
        {page === 'case' && (current ? <CaseView c={current} limits={limits} update={update} show={show} /> : <NotFound what="ملف الشراء" href={href('requests')} go={() => go('requests')} />)}
        {page === 'suppliers' && <Suppliers cases={cases} param={param} href={href} go={go} />}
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
