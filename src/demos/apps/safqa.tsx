import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/noto-kufi-arabic/600.css';
import { useEffect, useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { arCount, gDate, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, daysBetween, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast } from '../ui';
import x from './safqa.module.css';

/* ───────── النموذج ───────── */
const STAGES = [
  { id: 'lead', label: 'فرصة جديدة', prob: 0.1 },
  { id: 'qualify', label: 'تأهيل', prob: 0.3 },
  { id: 'proposal', label: 'عرض سعر', prob: 0.55 },
  { id: 'negotiate', label: 'تفاوض', prob: 0.75 },
  { id: 'won', label: 'رابحة', prob: 1 },
  { id: 'lost', label: 'خاسرة', prob: 0 },
] as const;
type StageId = (typeof STAGES)[number]['id'];
const stageOf = (id: StageId) => STAGES.find((st) => st.id === id) ?? STAGES[0];
const isOpen = (id: StageId) => id !== 'won' && id !== 'lost';
const STALE_DAYS = 14;
const LOST_REASONS = ['أخذوا عرض أرخص بـ18 ألف', 'اختار العميل مورداً آخر', 'تأجل المشروع', 'انقطع التواصل', 'المتطلبات لا تناسب خدماتنا'];

interface Deal {
  id: string;
  title: string;
  /** Quotation number, empty until a quote is issued. */
  ref: string;
  company: string;
  contactId: string;
  value: number;
  stage: StageId;
  closeDate: string | null;
  lastActivity: string;
  next: { text: string; date: string } | null;
  lostReason?: string;
}
type ActKind = 'note' | 'call' | 'meeting' | 'stage' | 'task';
interface Activity {
  id: string;
  dealId: string;
  kind: ActKind;
  text: string;
  at: string;
}
interface Task {
  id: string;
  dealId: string;
  title: string;
  due: string;
  done: boolean;
}
type Segment = 'key' | 'active' | 'new' | 'dormant';
interface Contact {
  id: string;
  name: string;
  role: string;
  company: string;
  city: string;
  phone: string;
  segment: Segment;
}

const SEGMENTS: Record<Segment, string> = { key: 'كبار العملاء', active: 'نشط', new: 'جديد', dormant: 'خامل' };
const ACT_META: Record<ActKind, string> = { note: 'ملاحظة', call: 'مكالمة', meeting: 'اجتماع', stage: 'تغيير المرحلة', task: 'مهمة' };

const seedContacts = (): Contact[] => [
  { id: 'c1', name: 'سلمان العتيبي', role: 'مدير المشتريات', company: 'شركة عبدالله بن ناصر الهويمل وإخوانه للتجارة والمقاولات المحدودة', city: 'الرياض', phone: '0551842076', segment: 'key' },
  { id: 'c2', name: 'د. سهى الحازمي', role: 'المالكة', company: 'مجمع د. سهى الطبي', city: 'جدة', phone: '0504419230', segment: 'active' },
  { id: 'c3', name: 'فهد الدوسري', role: 'مدير العمليات', company: 'مطاعم المندي الشرقي', city: 'الدمام', phone: '0567702318', segment: 'active' },
  { id: 'c4', name: 'ريم الشهري', role: 'مديرة التقنية', company: 'معهد الشهري للتدريب', city: 'أبها', phone: '0539016654', segment: 'new' },
  { id: 'c5', name: 'ماجد الحربي', role: 'المدير المالي', company: 'مؤسسة حمود الحربي للمقاولات', city: 'المدينة المنورة', phone: '0138835521', segment: 'key' },
  { id: 'c6', name: 'هيفاء الزهراني', role: 'مديرة التسويق', company: 'أسواق أبو راكان', city: 'الرياض', phone: '0592270943', segment: 'new' },
  { id: 'c7', name: 'أبو سعد المطيري', role: 'مشرف الأسطول', company: 'نقليات المطيري', city: 'بريدة', phone: '0556318807', segment: 'active' },
  { id: 'c8', name: 'عبير الغامدي', role: 'مديرة الموارد البشرية', company: 'شقق الربوة الفندقية', city: 'خميس مشيط', phone: '0507754162', segment: 'dormant' },
  { id: 'c9', name: 'م. خالد السبيعي', role: 'مدير المصنع', company: 'مصنع الساحل للأنابيب البلاستيكية', city: 'الجبيل', phone: '0563390728', segment: 'key' },
  { id: 'c10', name: 'لمى العنزي', role: '', company: 'مؤسسة لمى العنزي التجارية', city: 'تبوك', phone: '', segment: 'dormant' },
];

// [id, title, quote no, contact, value, stage, days to close, days since activity, next step, next step offset]
type Seed = [string, string, string, string, number, StageId, number | null, number, string, number];
const seedRows: Seed[] = [
  ['d-101', 'كاشير لـ6 فروع', '', 'c3', 86480, 'lead', 70, 2, 'زيارة فرع الخبر', 3],
  ['d-102', 'تسجيل المتدربين أونلاين', '', 'c4', 53750, 'lead', 85, 19, '', 0],
  ['d-103', 'تتبع 23 سيارة توصيل', '', 'c7', 127600, 'lead', null, 5, '', 0],
  ['d-104', 'نقاط ولاء للعملاء', '', 'c6', 46900, 'qualify', 52, 3, 'استلام قائمة الأصناف', 6],
  ['d-105', 'حجز المواعيد والتذكير برسائل', '', 'c2', 96350, 'qualify', 40, 16, 'اتصال على د. سهى بعد العيادة', 1],
  ['d-106', 'شاشة متابعة خطوط الإنتاج', '0147', 'c9', 214900, 'proposal', 33, 1, 'مراجعة العرض مع المالية', 4],
  ['d-107', 'دورة طلبات الشراء والاعتمادات', '0152', 'c1', 163875, 'proposal', 21, 22, 'رد لجنة المشتريات', -2],
  ['d-108', 'ربط الفواتير مع فاتورة (زاتكا)', '0161', 'c5', 311265.5, 'negotiate', 12, 4, 'تثبيت جدول الدفعات', 2],
  ['d-109', 'نظام حجز الشقق', '0163', 'c8', 138400, 'negotiate', 18, 15, 'إرسال العقد المعدل', 5],
  ['d-110', 'متجر إلكتروني مع الشحن', '0158', 'c10', 38750, 'won', -3, 3, '', 0],
  ['d-111', 'تجديد دعم سنوي 1447', '0166', 'c1', 72450, 'won', -8, 8, '', 0],
  ['d-112', 'أرشفة المستخلصات', '0149', 'c5', 57900, 'lost', -10, 10, '', 0],
];
const quoteRef = (no: string) => (no ? `ع.س-${todayIso().slice(2, 4)}-${no}` : '');
const seedDeals = (): Deal[] => {
  const people = seedContacts();
  return seedRows.map(([id, title, no, contactId, value, stage, close, idle, next, offset]) => ({
    id,
    title,
    ref: quoteRef(no),
    company: people.find((c) => c.id === contactId)?.company ?? '',
    contactId,
    value,
    stage,
    closeDate: close === null ? null : addDays(todayIso(), close),
    lastActivity: addDays(todayIso(), -idle),
    next: next ? { text: next, date: addDays(todayIso(), offset) } : null,
    lostReason: stage === 'lost' ? LOST_REASONS[0] : undefined,
  }));
};
// [deal, kind, days ago, text]
const seedActs = (): Activity[] =>
  (
    [
      ['d-101', 'call', 2, 'كلمت فهد. عندهم 6 فروع، 2 منها في الخبر. الكاشير الحالي يعلق وقت الغداء'],
      ['d-102', 'note', 19, 'ما رد. أرسلت واتساب'],
      ['d-104', 'meeting', 3, 'هيفاء تبي النقاط على رقم الجوال بدون تطبيق'],
      ['d-104', 'call', 9, 'اتصال أول، 10 دقايق'],
      ['d-105', 'call', 16, 'المواعيد الفائتة قرابة 30 بالأسبوع'],
      ['d-106', 'meeting', 1, 'عرض تجريبي في المصنع. حضر م. خالد ومشرفين 2'],
      ['d-106', 'note', 8, 'طلب خصم 7% على التراخيص'],
      ['d-106', 'call', 12, 'يبون الشاشة في الصالة وعلى الجوال'],
      ['d-106', 'note', 20, 'أرسلنا ع.س 0147'],
      ['d-106', 'call', 27, 'استفسار من الموقع'],
      ['d-107', 'note', 22, 'اللجنة تجتمع آخر الشهر. سلمان يقول السعر مقبول مبدئياً'],
      ['d-107', 'call', 29, 'ما رد. أرسلت واتساب'],
      ['d-108', 'meeting', 4, 'المدير المالي يبي الدفعات 40/30/30'],
      ['d-108', 'note', 11, 'عندهم 340 فاتورة بالشهر تقريباً، لازم الربط قبل موجتهم في زاتكا'],
      ['d-108', 'call', 18, 'ماجد طلب العرض شامل الضريبة 15%'],
      ['d-109', 'note', 15, 'العقد عند الشؤون القانونية'],
      ['d-110', 'note', 3, 'وصل أمر الشراء. التحويل 50% مقدم'],
      ['d-111', 'call', 8, 'تجديد بنفس السعر، بدون نقاش'],
      ['d-111', 'note', 14, 'ذكرتهم بانتهاء العقد'],
      ['d-112', 'call', 10, 'أخذوا عرض أرخص بـ18 ألف'],
    ] as const
  ).map(([dealId, kind, ago, text], i) => ({ id: `a${i}`, dealId, kind, text, at: addDays(todayIso(), -ago) }));
const seedTasks = (): Task[] =>
  (
    [
      ['t1', 'd-107', 'الاتصال بسلمان على رد اللجنة', -4, false],
      ['t2', 'd-105', 'تأكيد عدد العيادات', -1, false],
      ['t3', 'd-108', 'جدول دفعات 40/30/30', 0, false],
      ['t4', 'd-106', 'تعديل ع.س 0147 بعد الخصم', 0, false],
      ['t5', 'd-101', 'حجز موعد زيارة الخبر', 3, false],
      ['t6', 'd-104', 'طلب ملف الأصناف Excel', 6, false],
      ['t7', 'd-110', 'تسليم بيانات الدخول', -3, true],
    ] as const
  ).map(([id, dealId, title, offset, done]) => ({ id, dealId, title, done, due: addDays(todayIso(), offset) }));

const staleDays = (d: Deal) => (isOpen(d.stage) ? daysBetween(d.lastActivity, todayIso()) : 0);
const isStale = (d: Deal) => staleDays(d) >= STALE_DAYS;
const sum = (list: Deal[]) => list.reduce((a, d) => a + d.value, 0);
// rounded per deal so that cells, rows and totals always add up
const expected = (d: Deal) => Math.round(d.value * stageOf(d.stage).prob);
const weighted = (list: Deal[]) => list.reduce((a, d) => a + expected(d), 0);
// halalas are shown only when the amount has them
const num = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
const money = (n: number) => `${num(n)} ر.س`;
const whole = (n: number) => money(Math.round(n));
const monthKey = (iso: string) => iso.slice(0, 7);
// open deals and this month's wins onward; lost deals and older wins are not forecast
const inForecast = (d: Deal) => isOpen(d.stage) || (d.stage === 'won' && monthKey(d.closeDate ?? '') >= monthKey(todayIso()));
const forecastOf = (deals: Deal[]) => weighted(deals.filter(inForecast));
// deals without a close date sort last
const byClose = (a: Deal, b: Deal) => (a.closeDate ?? '9999').localeCompare(b.closeDate ?? '9999');
const norm = (text: string) =>
  text
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .trim();
const isMobile = (phone: string) => /^05\d{8}$/.test(phone);

function downloadCsv(deals: Deal[], contacts: Contact[]) {
  // a leading apostrophe stops spreadsheets from running typed text as a formula
  const cell = (v: string | number) => `"${String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  const head = ['الصفقة', 'رقم العرض', 'الشركة', 'جهة الاتصال', 'الجوال', 'القيمة ر.س', 'المرحلة', 'الاحتمال', 'تاريخ الإغلاق', 'الخطوة القادمة'];
  const rows = deals.map((d) => {
    const c = contacts.find((p) => p.id === d.contactId);
    return [d.title, d.ref, d.company, c?.name ?? '', c?.phone ?? '', d.value, stageOf(d.stage).label, `${Math.round(stageOf(d.stage).prob * 100)}%`, d.closeDate ?? '', d.next ? `${d.next.text} ${d.next.date}` : ''];
  });
  const url = URL.createObjectURL(new Blob(['\uFEFF' + [head, ...rows].map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `safqa-deals-${todayIso()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

const PAGES = ['pipeline', 'deal', 'contacts', 'tasks', 'forecast'] as const;
type Page = (typeof PAGES)[number];
const NAV: { id: Exclude<Page, 'deal'>; label: string; icon: IconName }[] = [
  { id: 'pipeline', label: 'المسار', icon: 'layers' },
  { id: 'contacts', label: 'جهات الاتصال', icon: 'users' },
  { id: 'tasks', label: 'المهام', icon: 'check' },
  { id: 'forecast', label: 'التوقعات', icon: 'chart' },
];
type Route = { href: (p: Page, param?: string) => string; go: (p: Page, param?: string) => void };

interface Store {
  contacts: Contact[];
  deals: Deal[];
  tasks: Task[];
  acts: Activity[];
  move: (id: string, to: StageId) => void;
  patch: (id: string, change: Partial<Pick<Deal, 'value' | 'closeDate' | 'next'>>) => void;
  log: (dealId: string, kind: ActKind, text: string) => void;
  addTask: (dealId: string, title: string, due: string) => void;
  toggleTask: (id: string) => void;
  setNext: (dealId: string, next: Deal['next']) => void;
  removeDeal: (id: string) => void;
  saveContact: (contact: Contact) => void;
  removeContact: (id: string) => void;
}
interface DealForm {
  title: string;
  company: string;
  name: string;
  phone: string;
  value: number;
  closeDate: string | null;
}

/* ───────── عناصر مشتركة ───────── */
function StageSelect({ deal, move }: { deal: Deal; move: Store['move'] }) {
  return (
    <select className={x.cellInput} value={deal.stage} onChange={(e) => move(deal.id, e.target.value as StageId)} aria-label={`مرحلة صفقة ${deal.title}`}>
      {STAGES.map((st) => (
        <option key={st.id} value={st.id}>
          {st.label}
        </option>
      ))}
    </select>
  );
}

/** Spreadsheet cell: Enter or leaving saves, Escape reverts, `parse` returns undefined for bad input. */
function EditCell<T>({ text, label, type = 'text', parse, save }: { text: string; label: string; type?: 'text' | 'date'; parse: (raw: string) => T | undefined; save: (v: T) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const bad = draft !== null && parse(draft) === undefined;
  const commit = () => {
    if (draft === null || draft === text) return setDraft(null);
    const v = parse(draft);
    if (v === undefined) return;
    save(v);
    setDraft(null);
  };
  return (
    <input
      className={`${x.cellInput} ${x.num}`}
      type={type}
      inputMode={type === 'text' ? 'decimal' : undefined}
      value={draft ?? text}
      aria-label={label}
      aria-invalid={bad}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => (bad ? setDraft(null) : commit())}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit();
        if (e.key === 'Escape') setDraft(null);
      }}
    />
  );
}
const parseValue = (raw: string) => {
  const n = Math.round(Number(raw.replace(/[,\s]/g, '')) * 100) / 100;
  return n > 0 ? n : undefined;
};
const parseDate = (raw: string) => (/^20\d\d-\d\d-\d\d$/.test(raw) ? raw : undefined);
const parseClose = (raw: string) => (raw === '' ? null : parseDate(raw));

/** Silence tally: one tick per day without contact, all of them flagged at STALE_DAYS. */
function Tally({ deal }: { deal: Deal }) {
  if (!isOpen(deal.stage)) return null;
  const days = staleDays(deal);
  return (
    <span className={`${x.tally} ${isStale(deal) ? x.tallyStale : ''}`}>
      <span className={x.ticks} aria-hidden="true">
        {Array.from({ length: STALE_DAYS }, (_, i) => (
          <i key={i} className={i < days ? x.on : undefined} />
        ))}
      </span>
      <span>{days === 0 ? 'اليوم' : arCount(days, 'يوم واحد', 'يومان', 'أيام', 'يوماً')}</span>
    </span>
  );
}

function TaskRow({ task, deal, toggle, route }: { task: Task; deal?: Deal; toggle: Store['toggleTask']; route: Route }) {
  const late = !task.done && task.due < todayIso();
  return (
    <tr className={task.done ? x.taskDone : undefined}>
      <td>
        <label className={x.check}>
          <input type="checkbox" checked={task.done} onChange={() => toggle(task.id)} />
          <span>{task.title}</span>
        </label>
      </td>
      {deal !== undefined && (
        <td className={x.wrapCell}>
          <Link to={route.href('deal', deal.id)} go={() => route.go('deal', deal.id)} className={x.textLink}>
            {deal.company}
          </Link>
        </td>
      )}
      <td className={late ? x.late : x.muted}>{task.due === todayIso() ? 'اليوم' : gDate(task.due)}</td>
    </tr>
  );
}

/* ───────── المسار ───────── */
interface Drag {
  id: string;
  startX: number;
  startY: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
  width: number;
  moved: boolean;
  over: StageId | null;
}

function Pipeline({ store, route, onNew }: { store: Store; route: Route; onNew: () => void }) {
  const { deals, move, contacts } = store;
  const [query, setQuery] = useState('');
  const [staleOnly, setStaleOnly] = useState(false);
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const [selected, setSelected] = useState('');
  const board = useRef<HTMLDivElement>(null);
  const moveRef = useRef(move);
  useEffect(() => {
    moveRef.current = move;
  }, [move]);

  const dragId = drag?.id;
  useEffect(() => {
    if (!dragId) return;
    let raf = 0;
    const finish = (commit: boolean) => {
      const d = dragRef.current;
      dragRef.current = null;
      setDrag(null);
      if (commit && d?.moved && d.over) moveRef.current(d.id, d.over);
    };
    const hit = (px: number, py: number) => (document.elementFromPoint(px, py)?.closest<HTMLElement>('[data-stage]')?.dataset.stage ?? null) as StageId | null;
    const onMove = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const moved = d.moved || Math.hypot(e.clientX - d.startX, e.clientY - d.startY) > 6;
      dragRef.current = { ...d, x: e.clientX, y: e.clientY, moved, over: moved ? hit(e.clientX, e.clientY) : null };
      setDrag(dragRef.current);
    };
    // scroll the sheet and the page when a dragged row nears an edge
    const autoScroll = () => {
      const d = dragRef.current;
      const el = board.current;
      if (d?.moved && el) {
        const r = el.getBoundingClientRect();
        if (d.y > r.top && d.y < r.bottom) {
          if (d.x < r.left + 48) el.scrollBy({ left: -12 });
          else if (d.x > r.right - 48) el.scrollBy({ left: 12 });
        }
        const shell = el.closest('[data-demo-scroll]');
        if (d.y > window.innerHeight - 90) shell?.scrollBy({ top: 10 });
        else if (d.y < 110) shell?.scrollBy({ top: -10 });
      }
      raf = requestAnimationFrame(autoScroll);
    };
    const onUp = () => finish(true);
    const onCancel = () => finish(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && finish(false);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('keydown', onKey);
    raf = requestAnimationFrame(autoScroll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('keydown', onKey);
    };
  }, [dragId]);

  const grab = (e: ReactPointerEvent<HTMLElement>, deal: Deal) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    const onHandle = !!target.closest('[data-handle]');
    if (!onHandle) return;
    e.preventDefault();
    const r = e.currentTarget.getBoundingClientRect();
    const next: Drag = { id: deal.id, startX: e.clientX, startY: e.clientY, x: e.clientX, y: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top, width: r.width, moved: false, over: null };
    dragRef.current = next;
    setDrag(next);
  };

  // totals are computed as if the row were already dropped on the hovered group
  const preview = drag?.over ? deals.map((d) => (d.id === drag.id ? { ...d, stage: drag.over as StageId } : d)) : deals;
  const q = norm(query);
  const matches = (d: Deal) => (!q || norm(`${d.title} ${d.company} ${d.ref}`).includes(q)) && (!staleOnly || isStale(d));
  const visible = deals.filter(matches).sort(byClose);
  // filtered like the cards, but with the dragged card already in its target column
  const shown = preview.filter((d) => visible.some((v) => v.id === d.id));
  const staleCount = deals.filter(isStale).length;
  const picked = visible.find((d) => d.id === selected) ?? visible.find((d) => isOpen(d.stage)) ?? visible[0];
  const dragged = drag?.moved ? deals.find((d) => d.id === drag.id) : undefined;

  return (
    <>
      <div className={x.head}>
        <h1>مسار المبيعات</h1>
        <div className={x.filters}>
          <button type="button" className={x.primary} onClick={onNew}>
            صفقة جديدة
          </button>
          <label className={x.search}>
            <Icon name="search" size={16} />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث بالصفقة أو الشركة" aria-label="البحث في الصفقات" />
          </label>
          <button type="button" className={x.toggle} aria-pressed={staleOnly} onClick={() => setStaleOnly((v) => !v)}>
            الراكدة فقط (<span className={x.num}>{staleCount}</span>)
          </button>
          <button type="button" className={x.btn} disabled={visible.length === 0} onClick={() => downloadCsv(visible, contacts)}>
            تصدير CSV
          </button>
        </div>
      </div>

      {deals.length === 0 && (
        <div className={x.empty}>
          <p>لا صفقات بعد</p>
          <button type="button" className={x.primary} onClick={onNew}>
            أضف أول صفقة
          </button>
        </div>
      )}

      {deals.length > 0 && visible.length === 0 && (
        <div className={x.empty}>
          <p>لا توجد صفقات مطابقة</p>
          <button type="button" className={x.btn} onClick={() => (setQuery(''), setStaleOnly(false))}>
            امسح التصفية
          </button>
        </div>
      )}

      {picked && (
        <p className={x.formula}>
          <span>{picked.title}</span>
          <span className={x.num}>
            {num(picked.value)} × {Math.round(stageOf(picked.stage).prob * 100)}% = {num(Math.round(picked.value * stageOf(picked.stage).prob * 100) / 100)}
          </span>
        </p>
      )}

      <div className={`${x.sheetWrap} ${drag?.moved ? x.dragging : ''}`} ref={board} hidden={visible.length === 0}>
        <table className={`${x.sheet} ${x.pipe}`}>
          <thead>
            <tr>
              <th className={x.rowNo} aria-label="رقم الصف" />
              <th className={x.stick}>الصفقة</th>
              <th>الشركة</th>
              <th>المرحلة</th>
              <th className={x.end}>القيمة</th>
              <th>الإغلاق</th>
              <th>الخطوة القادمة</th>
              <th>آخر تواصل</th>
            </tr>
          </thead>
          {STAGES.map((st, si) => {
            const rows = visible.filter((d) => d.stage === st.id);
            const all = shown.filter((d) => d.stage === st.id);
            const diff = sum(all) - sum(rows);
            const before = visible.filter((d) => STAGES.findIndex((o) => o.id === d.stage) < si).length;
            return (
              <tbody key={st.id} data-stage={st.id} className={drag?.over === st.id ? x.over : undefined}>
                <tr className={x.group}>
                  <th className={x.rowNo} />
                  <th className={x.stick} scope="rowgroup">
                    {st.label}
                  </th>
                  <td colSpan={2} className={x.muted}>
                    {arCount(all.length, 'صفقة واحدة', 'صفقتان', 'صفقات', 'صفقة')}
                  </td>
                  <td className={`${x.end} ${x.num} ${x.total}`}>{num(sum(all))}</td>
                  <td colSpan={3}>{diff !== 0 && <span className={x.num}>{`${diff > 0 ? '+' : '−'}${num(Math.abs(diff))}`}</span>}</td>
                </tr>
                {rows.map((d, i) => (
                  <tr
                    key={d.id}
                    className={`${picked?.id === d.id ? x.selected : ''} ${drag?.moved && drag.id === d.id ? x.lifted : ''}`}
                    onPointerDown={(e) => (setSelected(d.id), grab(e, d))}
                    onFocus={() => setSelected(d.id)}
                  >
                    <td className={`${x.rowNo} ${x.handle}`} data-handle title="اسحب لنقل الصف">
                      <span className={x.num}>{before + i + 1}</span>
                    </td>
                    <td className={x.stick}>
                      <Link to={route.href('deal', d.id)} go={() => route.go('deal', d.id)} className={x.dealLink}>
                        {d.title}
                      </Link>
                    </td>
                    <td className={x.clip} title={d.company}>
                      {d.company}
                    </td>
                    <td>
                      <StageSelect deal={d} move={move} />
                    </td>
                    <td className={x.end}>
                      <EditCell text={num(d.value)} label={`قيمة ${d.title}`} parse={parseValue} save={(value) => store.patch(d.id, { value })} />
                    </td>
                    <td>
                      <EditCell type="date" text={d.closeDate ?? ''} label={`تاريخ إغلاق ${d.title}`} parse={parseClose} save={(closeDate) => store.patch(d.id, { closeDate })} />
                    </td>
                    <td>
                      {d.next ? (
                        <span className={x.nextCell}>
                          <span className={x.clip} title={d.next.text}>
                            {d.next.text}
                          </span>
                          <span className={d.next.date < todayIso() ? x.late : undefined}>
                            <EditCell type="date" text={d.next.date} label={`موعد الخطوة القادمة في ${d.title}`} parse={parseDate} save={(date) => store.patch(d.id, { next: { text: d.next?.text ?? '', date } })} />
                          </span>
                        </span>
                      ) : (
                        <span className={x.muted}>{d.lostReason ?? ''}</span>
                      )}
                    </td>
                    <td>
                      <Tally deal={d} />
                    </td>
                  </tr>
                ))}
              </tbody>
            );
          })}
          <tfoot>
            <tr>
              <td className={x.rowNo} />
              <th className={x.stick}>الإجمالي</th>
              <td colSpan={2}>{arCount(visible.length, 'صفقة واحدة', 'صفقتان', 'صفقات', 'صفقة')}</td>
              <td className={`${x.end} ${x.num} ${x.total}`}>{num(sum(visible))}</td>
              <td colSpan={3}>
                المرجح للمفتوحة <span className={x.num}>{num(weighted(visible.filter((d) => isOpen(d.stage))))}</span>
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {dragged && drag && (
        <div className={x.ghost} style={{ left: drag.x - drag.dx, top: drag.y - drag.dy }} aria-hidden="true">
          {dragged.title} <span className={x.num}>{num(dragged.value)}</span>
        </div>
      )}
    </>
  );
}

/* ───────── صفحة الصفقة ───────── */
function DealPage({ deal, store, route, notify, onEdit }: { deal: Deal; store: Store; route: Route; notify: (text: string, tone?: 'ok' | 'err') => void; onEdit: () => void }) {
  const contact = store.contacts.find((c) => c.id === deal.contactId);
  const [removing, setRemoving] = useState(false);
  const [kind, setKind] = useState<'note' | 'call' | 'meeting'>('note');
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState('');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDue, setTaskDue] = useState(() => addDays(todayIso(), 2));
  const [taskError, setTaskError] = useState('');
  const [nextText, setNextText] = useState(deal.next?.text ?? '');
  const [nextDate, setNextDate] = useState(deal.next?.date ?? addDays(todayIso(), 3));
  const [nextError, setNextError] = useState('');
  const [notePending, runNote] = usePending();
  const [taskPending, runTask] = usePending();
  const [nextPending, runNext] = usePending();

  const acts = store.acts.filter((a) => a.dealId === deal.id).sort((a, b) => b.at.localeCompare(a.at));
  const tasks = store.tasks.filter((t) => t.dealId === deal.id).sort((a, b) => Number(a.done) - Number(b.done) || a.due.localeCompare(b.due));
  const message = contact
    ? [`السلام عليكم ${contact.name}`, deal.ref ? `بخصوص عرض السعر ${deal.ref}` : `بخصوص ${deal.title}`, deal.next && isOpen(deal.stage) ? `${deal.next.text}، ${gDate(deal.next.date)}` : ''].filter(Boolean).join('\n')
    : '';
  const copy = () =>
    Promise.resolve(navigator.clipboard?.writeText(message) ?? Promise.reject()).then(
      () => notify('نُسخت الرسالة'),
      () => notify('تعذر النسخ', 'err'),
    );

  const addNote = (e: FormEvent) => {
    e.preventDefault();
    if (note.trim().length < 3) return setNoteError('اكتب ثلاثة أحرف على الأقل.');
    runNote(() => {
      store.log(deal.id, kind, note.trim());
      setNote('');
      notify('أضيفت للسجل');
    }, 500);
  };
  const addTask = (e: FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return setTaskError('اكتب عنوان المهمة.');
    if (!taskDue || taskDue < todayIso()) return setTaskError('اختر تاريخاً من اليوم فصاعداً.');
    runTask(() => {
      store.addTask(deal.id, taskTitle.trim(), taskDue);
      setTaskTitle('');
      notify('أضيفت المهمة');
    }, 500);
  };
  const saveNext = (e: FormEvent) => {
    e.preventDefault();
    if (!nextText.trim()) return setNextError('اكتب الخطوة القادمة.');
    if (!nextDate || nextDate < todayIso()) return setNextError('اختر تاريخاً من اليوم فصاعداً.');
    runNext(() => {
      store.setNext(deal.id, { text: nextText.trim(), date: nextDate });
      notify('حُفظت الخطوة القادمة');
    }, 500);
  };

  return (
    <>
      <Link to={route.href('pipeline')} go={() => route.go('pipeline')} className={x.back}>
        <Icon name="arrowR" size={16} />
        المسار
      </Link>
      <div className={x.head}>
        <h1>{deal.title}</h1>
        <div className={x.filters}>
          <button type="button" className={x.btn} onClick={onEdit}>
            تعديل
          </button>
          <button type="button" className={x.btn} onClick={() => setRemoving(true)}>
            احذف
          </button>
        </div>
      </div>

      <div className={x.dealGrid}>
        <div className={x.col}>
          <dl className={x.props}>
            <div>
              <dt>المرحلة</dt>
              <dd>
                <StageSelect deal={deal} move={store.move} />
              </dd>
            </div>
            <div>
              <dt>القيمة</dt>
              <dd className={x.num}>{num(deal.value)}</dd>
            </div>
            <div>
              <dt>الاحتمال</dt>
              <dd className={x.num}>{Math.round(stageOf(deal.stage).prob * 100)}%</dd>
            </div>
            <div>
              <dt>{isOpen(deal.stage) ? 'الإغلاق المتوقع' : 'أُغلقت في'}</dt>
              <dd>{deal.closeDate ? gDate(deal.closeDate) : <span className={x.muted}>لم يحدد</span>}</dd>
            </div>
            <div>
              <dt>الشركة</dt>
              <dd>{deal.company}</dd>
            </div>
            <div>
              <dt>رقم العرض</dt>
              <dd>{deal.ref || <span className={x.muted}>لم يصدر</span>}</dd>
            </div>
            {isOpen(deal.stage) && (
              <div>
                <dt>آخر تواصل</dt>
                <dd>
                  <Tally deal={deal} />
                </dd>
              </div>
            )}
            {deal.stage === 'lost' && (
              <div>
                <dt>سبب الخسارة</dt>
                <dd>{deal.lostReason}</dd>
              </div>
            )}
          </dl>

          {isOpen(deal.stage) && (
            <form className={x.section} onSubmit={saveNext} noValidate>
              <h2>الخطوة القادمة</h2>
              <p>{deal.next ? `${deal.next.text}، ${gDate(deal.next.date)}` : 'بدون خطوة قادمة'}</p>
              <div className={x.inline}>
                <label className={x.field}>
                  <span>الخطوة</span>
                  <input className={x.input} value={nextText} onChange={(e) => (setNextText(e.target.value), setNextError(''))} aria-invalid={!!nextError} />
                </label>
                <label className={x.field}>
                  <span>التاريخ</span>
                  <input className={x.input} type="date" min={todayIso()} value={nextDate} onChange={(e) => (setNextDate(e.target.value), setNextError(''))} />
                </label>
                <button className={x.primary} disabled={nextPending}>
                  {nextPending ? 'جارٍ الحفظ' : 'احفظ'}
                </button>
              </div>
              {nextError && (
                <p className={x.error} role="alert">
                  {nextError}
                </p>
              )}
            </form>
          )}

          <section className={x.section}>
            <h2>سجل النشاط</h2>
            <form onSubmit={addNote} noValidate className={x.stack}>
              <div className={x.kinds} role="group" aria-label="نوع النشاط">
                {(['note', 'call', 'meeting'] as const).map((k) => (
                  <button key={k} type="button" className={x.toggle} aria-pressed={kind === k} onClick={() => setKind(k)}>
                    {ACT_META[k]}
                  </button>
                ))}
              </div>
              <textarea className={x.input} rows={3} value={note} onChange={(e) => (setNote(e.target.value), setNoteError(''))} placeholder="مثال: طلب تعديل الدفعات" aria-label="نص النشاط" aria-invalid={!!noteError} />
              {noteError && (
                <p className={x.error} role="alert">
                  {noteError}
                </p>
              )}
              <button className={`${x.primary} ${x.selfStart}`} disabled={notePending}>
                {notePending ? 'جارٍ التسجيل' : 'سجّل'}
              </button>
            </form>
            {acts.length === 0 ? (
              <p className={x.muted}>السجل فارغ</p>
            ) : (
              <table className={`${x.sheet} ${x.log}`}>
                <thead>
                  <tr>
                    <th>التاريخ</th>
                    <th>النوع</th>
                    <th>النص</th>
                  </tr>
                </thead>
                <tbody>
                  {acts.map((a) => (
                    <tr key={a.id}>
                      <td>
                        <time dateTime={a.at}>{a.at === todayIso() ? 'اليوم' : gDate(a.at)}</time>
                      </td>
                      <td className={x.muted}>{ACT_META[a.kind]}</td>
                      <td className={x.wrapCell}>{a.text}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </div>

        <div className={x.side}>
          <section className={x.section}>
            <h2>مهام الصفقة</h2>
            {tasks.length === 0 ? (
              <p className={x.muted}>لا مهام لهذه الصفقة</p>
            ) : (
              <table className={`${x.sheet} ${x.log}`}>
                <tbody>
                  {tasks.map((t) => (
                    <TaskRow key={t.id} task={t} toggle={store.toggleTask} route={route} />
                  ))}
                </tbody>
              </table>
            )}
            <form onSubmit={addTask} noValidate className={x.stack}>
              <label className={x.field}>
                <span>مهمة جديدة</span>
                <input className={x.input} value={taskTitle} onChange={(e) => (setTaskTitle(e.target.value), setTaskError(''))} placeholder="مثال: إرسال عرض السعر المعدل" />
              </label>
              <label className={x.field}>
                <span>تاريخ الاستحقاق</span>
                <input className={x.input} type="date" min={todayIso()} value={taskDue} onChange={(e) => (setTaskDue(e.target.value), setTaskError(''))} />
              </label>
              {taskError && (
                <p className={x.error} role="alert">
                  {taskError}
                </p>
              )}
              <button className={`${x.btn} ${x.selfStart}`} disabled={taskPending}>
                {taskPending ? 'جارٍ الإضافة' : 'أضف'}
              </button>
            </form>
          </section>

          {contact && (
            <section className={x.section}>
              <h2>جهة الاتصال</h2>
              <p>{contact.name}</p>
              <p className={x.muted}>{[contact.role, contact.city].filter(Boolean).join('، ')}</p>
              {contact.phone ? (
                <>
                  <a className={`${x.textLink} ${x.num}`} href={`tel:${contact.phone}`}>
                    {contact.phone}
                  </a>
                  <div className={x.filters}>
                    {isMobile(contact.phone) && (
                      <a className={x.btn} href={`https://wa.me/966${contact.phone.slice(1)}?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer">
                        واتساب
                      </a>
                    )}
                    <button type="button" className={x.btn} onClick={copy}>
                      نسخ
                    </button>
                  </div>
                </>
              ) : (
                <p className={x.muted}>بدون رقم</p>
              )}
            </section>
          )}
        </div>
      </div>
      {removing && (
        <ConfirmDialog
          title="حذف الصفقة"
          text={`تُحذف «${deal.title}» مع مهامها وسجلها. لا يمكن التراجع.`}
          action="احذف"
          onClose={() => setRemoving(false)}
          onConfirm={() => {
            route.go('pipeline');
            store.removeDeal(deal.id);
            notify('حُذفت الصفقة');
          }}
        />
      )}
    </>
  );
}

/* ───────── جهات الاتصال ───────── */
function Contacts({ store, route }: { store: Store; route: Route }) {
  const { deals, contacts } = store;
  const [query, setQuery] = useState('');
  const [segment, setSegment] = useState<Segment | 'all'>('all');
  const [editing, setEditing] = useState<Contact | null>(null);
  const [removing, setRemoving] = useState<Contact | null>(null);
  const q = norm(query);
  const list = contacts.filter((c) => (segment === 'all' || c.segment === segment) && (!q || norm(`${c.name} ${c.company} ${c.city} ${c.phone}`).includes(q)));
  return (
    <>
      <div className={x.head}>
        <h1>جهات الاتصال</h1>
        <div className={x.filters}>
          <label className={x.search}>
            <Icon name="search" size={16} />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="اسم أو شركة أو مدينة أو جوال" aria-label="البحث في جهات الاتصال" />
          </label>
          <button type="button" className={x.primary} onClick={() => setEditing({ id: uid(), name: '', role: '', company: '', city: '', phone: '', segment: 'new' })}>
            أضف جهة
          </button>
        </div>
      </div>
      <div className={x.sheetWrap}>
        <table className={`${x.sheet} ${x.people}`}>
          <thead>
            <tr>
              <th className={x.stick}>الاسم</th>
              <th>الشركة</th>
              <th>المدينة</th>
              <th>الجوال</th>
              <th>
                <select className={x.cellInput} value={segment} onChange={(e) => setSegment(e.target.value as Segment | 'all')} aria-label="تصفية حسب الشريحة">
                  <option value="all">كل الشرائح</option>
                  {(Object.keys(SEGMENTS) as Segment[]).map((k) => (
                    <option key={k} value={k}>
                      {SEGMENTS[k]}
                    </option>
                  ))}
                </select>
              </th>
              <th className={x.end}>قيمة الجارية</th>
              <th>الصفقات</th>
              <th aria-label="إجراءات" />
            </tr>
          </thead>
          <tbody>
            {list.map((c) => {
              const own = deals.filter((d) => d.contactId === c.id);
              return (
                <tr key={c.id}>
                  <td className={x.stick}>
                    {c.name}
                    {c.role && <small className={x.muted}>{c.role}</small>}
                  </td>
                  <td className={x.wrapCell}>{c.company}</td>
                  <td>{c.city}</td>
                  <td>
                    {c.phone ? (
                      <a className={`${x.textLink} ${x.num}`} href={`tel:${c.phone}`}>
                        {c.phone}
                      </a>
                    ) : (
                      <span className={x.muted}>بدون رقم</span>
                    )}
                  </td>
                  <td>{SEGMENTS[c.segment]}</td>
                  <td className={`${x.end} ${x.num}`}>{num(sum(own.filter((d) => isOpen(d.stage))))}</td>
                  <td className={x.wrapCell}>
                    {own.map((d) => (
                      <Link key={d.id} to={route.href('deal', d.id)} go={() => route.go('deal', d.id)} className={x.textLink}>
                        {d.title} ({stageOf(d.stage).label})
                      </Link>
                    ))}
                  </td>
                  <td>
                    <button type="button" className={x.linkBtn} onClick={() => setEditing(c)}>
                      تعديل
                    </button>
                    {own.length === 0 && (
                      <button type="button" className={x.linkBtn} onClick={() => setRemoving(c)}>
                        احذف
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {list.length === 0 && (
        <div className={x.empty}>
          <p>{contacts.length ? 'لا نتائج مطابقة' : 'لا جهات اتصال'}</p>
          {contacts.length > 0 && (
            <button type="button" className={x.btn} onClick={() => (setQuery(''), setSegment('all'))}>
              امسح البحث
            </button>
          )}
        </div>
      )}
      {removing && (
        <ConfirmDialog
          title="حذف جهة الاتصال"
          text={`تُحذف «${removing.name}» من جهات الاتصال. لا يمكن التراجع.`}
          action="احذف"
          onClose={() => setRemoving(null)}
          onConfirm={() => {
            store.removeContact(removing.id);
            setRemoving(null);
          }}
        />
      )}
      {editing && (
        <ContactDialog
          contact={editing}
          onClose={() => setEditing(null)}
          onSave={(c) => {
            store.saveContact(c);
            setEditing(null);
          }}
        />
      )}
    </>
  );
}

/* ───────── المهام ───────── */
function Tasks({ store, route }: { store: Store; route: Route }) {
  const today = todayIso();
  const sorted = [...store.tasks].sort((a, b) => a.due.localeCompare(b.due));
  const groups = [
    { id: 'late', title: 'متأخرة', empty: 'لا متأخرات', list: sorted.filter((t) => !t.done && t.due < today) },
    { id: 'today', title: 'اليوم', empty: 'لا مهام اليوم', list: sorted.filter((t) => !t.done && t.due === today) },
    { id: 'next', title: 'القادمة', empty: 'لا مهام قادمة', list: sorted.filter((t) => !t.done && t.due > today) },
    { id: 'done', title: 'المنجزة', empty: 'لا مهام منجزة', list: sorted.filter((t) => t.done) },
  ];
  const due = sorted.filter((t) => t.due <= today);
  const done = due.filter((t) => t.done).length;
  return (
    <>
      <div className={x.head}>
        <h1>المهام</h1>
        <p className={x.muted}>
          المستحق حتى اليوم: أُنجز <span className={x.num}>{done}</span> من <span className={x.num}>{due.length}</span>
        </p>
      </div>
      <div className={x.sheetWrap}>
        <table className={`${x.sheet} ${x.todo}`}>
          <thead>
            <tr>
              <th>المهمة</th>
              <th>الشركة</th>
              <th>الاستحقاق</th>
            </tr>
          </thead>
          {groups.map((g) => (
            <tbody key={g.id}>
              <tr className={x.group}>
                <th colSpan={3} scope="rowgroup">
                  {g.title} <span className={x.num}>{g.list.length}</span>
                </th>
              </tr>
              {g.list.length === 0 ? (
                <tr>
                  <td colSpan={3} className={x.muted}>
                    {g.empty}
                  </td>
                </tr>
              ) : (
                g.list.map((t) => <TaskRow key={t.id} task={t} deal={store.deals.find((d) => d.id === t.dealId)} toggle={store.toggleTask} route={route} />)
              )}
            </tbody>
          ))}
        </table>
      </div>
    </>
  );
}

/* ───────── التوقعات ───────── */
function monthStarts() {
  const now = new Date();
  return [0, 1, 2, 3].map((i) => {
    const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
  });
}

function Forecast({ deals, route }: { deals: Deal[]; route: Route }) {
  const [month, setMonth] = useState(0);
  const months = monthStarts();
  const live = deals.filter(inForecast);
  // overdue open deals count in the current month; anything past the window goes in the last month
  const bucket = (d: Deal) => (d.closeDate === null ? months.length : Math.max(0, months.filter((m) => monthKey(m) <= monthKey(d.closeDate ?? '')).length - 1));
  const names = months.map((m, i) => `${gDate(m, { month: 'long' })}${i === months.length - 1 ? ' وما بعده' : ''}`);
  const columns = live.some((d) => d.closeDate === null) ? [...names, 'بدون تاريخ'] : names;
  const col = Math.min(month, columns.length - 1);
  const stages = STAGES.filter((st) => st.id !== 'lost');
  const cell = (list: Deal[]) => (list.length ? num(weighted(list)) : '');
  const picked = live.filter((d) => bucket(d) === col).sort(byClose);
  const lost = deals.filter((d) => d.stage === 'lost');
  const open = deals.filter((d) => isOpen(d.stage));

  return (
    <>
      <div className={x.head}>
        <h1>التوقعات</h1>
      </div>
      <p className={x.summaryLine}>
        التوقع المرجح <b className={x.num}>{whole(forecastOf(deals))}</b>، المسار المفتوح <span className={x.num}>{money(sum(open))}</span>، قيمة الخاسرة (<span className={x.num}>{lost.length}</span>){' '}
        <span className={x.num}>{money(sum(lost))}</span>
      </p>
      <div className={x.sheetWrap}>
        <table className={`${x.sheet} ${x.matrix}`}>
          <thead>
            <tr>
              <th className={x.stick}>المرحلة</th>
              {columns.map((name, i) => (
                <th key={name} className={`${x.end} ${i === col ? x.picked : ''}`}>
                  <button type="button" aria-pressed={i === col} onClick={() => setMonth(i)}>
                    {name}
                  </button>
                </th>
              ))}
              <th className={x.end}>الإجمالي</th>
            </tr>
          </thead>
          <tbody>
            {stages.map((st) => {
              const row = live.filter((d) => d.stage === st.id);
              return (
                <tr key={st.id}>
                  <th className={x.stick} scope="row">
                    {st.label} <span className={`${x.muted} ${x.num}`}>{Math.round(st.prob * 100)}%</span>
                  </th>
                  {columns.map((name, i) => (
                    <td key={name} className={`${x.end} ${x.num} ${i === col ? x.picked : ''}`}>
                      {cell(row.filter((d) => bucket(d) === i))}
                    </td>
                  ))}
                  <td className={`${x.end} ${x.num} ${x.total}`}>{cell(row)}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <th className={x.stick}>الإجمالي</th>
              {columns.map((name, i) => (
                <td key={name} className={`${x.end} ${x.num} ${x.total}`}>
                  {cell(live.filter((d) => bucket(d) === i))}
                </td>
              ))}
              <td className={`${x.end} ${x.num} ${x.total}`}>{cell(live)}</td>
            </tr>
          </tfoot>
        </table>
      </div>

      <h2>صفقات {columns[col]}</h2>
      {picked.length === 0 ? (
        <p className={x.muted}>لا صفقات متوقعة في {columns[col]}</p>
      ) : (
        <div className={x.sheetWrap}>
          <table className={`${x.sheet} ${x.todo}`}>
            <thead>
              <tr>
                <th>الصفقة</th>
                <th>المرحلة</th>
                <th className={x.end}>المرجح</th>
              </tr>
            </thead>
            <tbody>
              {picked.map((d) => (
                <tr key={d.id}>
                  <td className={x.wrapCell}>
                    <Link to={route.href('deal', d.id)} go={() => route.go('deal', d.id)} className={x.textLink}>
                      {d.title}
                    </Link>
                  </td>
                  <td className={x.muted}>{stageOf(d.stage).label}</td>
                  <td className={`${x.end} ${x.num}`}>{num(expected(d))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

/* ───────── الحوارات ───────── */
function LostDialog({ deal, onClose, onConfirm }: { deal: Deal; onClose: () => void; onConfirm: (reason: string) => void }) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  return (
    <Dialog title="تسجيل الصفقة خاسرة" onClose={onClose}>
      <form
        className={x.stack}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (!reason) return setError('اختر سبب الخسارة.');
          run(() => onConfirm(reason), 500);
        }}
      >
        <p className={x.muted}>
          {deal.title}، {money(deal.value)}. تخرج من التوقعات.
        </p>
        <fieldset className={x.reasons}>
          <legend>سبب الخسارة</legend>
          {LOST_REASONS.map((r) => (
            <label key={r}>
              <input type="radio" name="reason" checked={reason === r} onChange={() => (setReason(r), setError(''))} />
              {r}
            </label>
          ))}
        </fieldset>
        {error && (
          <p className={x.error} role="alert">
            {error}
          </p>
        )}
        <div className={x.filters}>
          <button className={x.danger} disabled={pending}>
            {pending ? 'جارٍ التسجيل' : 'سجّلها خاسرة'}
          </button>
          <button type="button" className={x.btn} onClick={onClose}>
            إلغاء
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function ConfirmDialog({ title, text, action, onClose, onConfirm }: { title: string; text: string; action: string; onClose: () => void; onConfirm: () => void }) {
  return (
    <Dialog title={title} onClose={onClose}>
      <div className={x.stack}>
        <p className={x.muted}>{text}</p>
        <div className={x.filters}>
          <button type="button" className={x.danger} onClick={onConfirm}>
            {action}
          </button>
          <button type="button" className={x.btn} onClick={onClose}>
            إلغاء
          </button>
        </div>
      </div>
    </Dialog>
  );
}

// accepts Arabic digits and +966, stores the local 0… form
const cleanPhone = (raw: string) =>
  raw
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/[\s-]/g, '')
    .replace(/^(\+|00)?966/, '0');
const validPhone = (phone: string) => !phone || /^0\d{9}$/.test(phone);

function Field({ label, value, onChange, type = 'text', inputMode }: { label: string; value: string; onChange: (v: string) => void; type?: string; inputMode?: 'tel' | 'decimal' }) {
  return (
    <label className={x.field}>
      <span>{label}</span>
      <input className={x.input} type={type} inputMode={inputMode} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

function DealDialog({ deal, contact, onClose, onSave }: { deal?: Deal; contact?: Contact; onClose: () => void; onSave: (form: DealForm) => void }) {
  const [title, setTitle] = useState(deal?.title ?? '');
  const [company, setCompany] = useState(deal?.company ?? '');
  const [name, setName] = useState(contact?.name ?? '');
  const [phone, setPhone] = useState(contact?.phone ?? '');
  const [value, setValue] = useState(deal ? String(deal.value) : '');
  const [closeDate, setCloseDate] = useState(deal ? (deal.closeDate ?? '') : addDays(todayIso(), 30));
  const [error, setError] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const tel = cleanPhone(phone);
    const amount = Math.round(Number(value.replace(/[,\s]/g, '')) * 100) / 100;
    if (!title.trim() || !company.trim() || !name.trim()) return setError('العنوان والشركة وجهة الاتصال مطلوبة.');
    if (!validPhone(tel)) return setError('الرقم 10 خانات يبدأ بـ0.');
    if (!(amount > 0)) return setError('اكتب القيمة بالريال.');
    onSave({ title: title.trim(), company: company.trim(), name: name.trim(), phone: tel, value: amount, closeDate: closeDate || null });
  };
  return (
    <Dialog title={deal ? 'تعديل الصفقة' : 'صفقة جديدة'} onClose={onClose}>
      <form className={`${x.stack} ${x.dealForm}`} onSubmit={submit} noValidate>
        <Field label="عنوان الصفقة" value={title} onChange={setTitle} />
        <Field label="الشركة" value={company} onChange={setCompany} />
        <Field label="جهة الاتصال" value={name} onChange={setName} />
        <Field label="الجوال (اختياري)" value={phone} onChange={setPhone} type="tel" inputMode="tel" />
        <Field label="القيمة ر.س شاملة الضريبة 15%" value={value} onChange={setValue} inputMode="decimal" />
        <Field label={deal && !isOpen(deal.stage) ? 'تاريخ الإغلاق' : 'الإغلاق المتوقع'} value={closeDate} onChange={setCloseDate} type="date" />
        {error && (
          <p className={x.error} role="alert">
            {error}
          </p>
        )}
        <div className={x.filters}>
          <button className={x.primary}>{deal ? 'احفظ' : 'أضف'}</button>
          <button type="button" className={x.btn} onClick={onClose}>
            إلغاء
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function ContactDialog({ contact, onClose, onSave }: { contact: Contact; onClose: () => void; onSave: (c: Contact) => void }) {
  const [form, setForm] = useState(contact);
  const [error, setError] = useState('');
  const set = (key: 'name' | 'role' | 'company' | 'city' | 'phone') => (v: string) => setForm((f) => ({ ...f, [key]: v }));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const phone = cleanPhone(form.phone);
    if (!form.name.trim() || !form.company.trim()) return setError('الاسم والشركة مطلوبان.');
    if (!validPhone(phone)) return setError('الرقم 10 خانات يبدأ بـ0.');
    onSave({ ...form, name: form.name.trim(), company: form.company.trim(), phone });
  };
  return (
    <Dialog title="جهة الاتصال" onClose={onClose}>
      <form className={`${x.stack} ${x.dealForm}`} onSubmit={submit} noValidate>
        <Field label="الاسم" value={form.name} onChange={set('name')} />
        <Field label="الشركة" value={form.company} onChange={set('company')} />
        <Field label="المسمى" value={form.role} onChange={set('role')} />
        <Field label="المدينة" value={form.city} onChange={set('city')} />
        <Field label="الجوال (اختياري)" value={form.phone} onChange={set('phone')} type="tel" inputMode="tel" />
        {error && (
          <p className={x.error} role="alert">
            {error}
          </p>
        )}
        <div className={x.filters}>
          <button className={x.primary}>احفظ</button>
          <button type="button" className={x.btn} onClick={onClose}>
            إلغاء
          </button>
        </div>
      </form>
    </Dialog>
  );
}

interface Undo {
  text: string;
  before: Deal;
  actId: string;
}

function UndoBar({ undo, onUndo, onClose }: { undo: Undo; onUndo: () => void; onClose: () => void }) {
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  }, [onClose]);
  useEffect(() => {
    const t = setTimeout(() => close.current(), 7000);
    return () => clearTimeout(t);
  }, [undo.actId]);
  return (
    <div className={x.undo} role="status">
      <span>{undo.text}</span>
      <button type="button" onClick={onUndo}>
        تراجع
      </button>
    </div>
  );
}

/* ───────── التطبيق ───────── */
export default function Safqa() {
  const { page, param, go, href } = useRoute('safqa', PAGES, 'pipeline');
  const route: Route = { go, href };
  const [deals, setDeals] = usePersisted<Deal[]>('safqa:deals:v2', seedDeals);
  const [acts, setActs] = usePersisted<Activity[]>('safqa:acts:v2', seedActs);
  const [tasks, setTasks] = usePersisted<Task[]>('safqa:tasks:v2', seedTasks);
  const [contacts, setContacts] = usePersisted<Contact[]>('safqa:contacts:v2', seedContacts);
  const [toast, notify] = useToast();
  const [losing, setLosing] = useState<string | null>(null);
  const [undo, setUndo] = useState<Undo | null>(null);
  const [editing, setEditing] = useState<Deal | 'new' | null>(null);

  // drop the seeded records and keep what the visitor added
  useStartBlank(() => {
    const seededDeals = new Set(seedRows.map(([id]) => id));
    const seededContacts = new Set(seedContacts().map((c) => c.id));
    const seededActs = new Set(seedActs().map((a) => a.id));
    const seededTasks = new Set(seedTasks().map((t) => t.id));
    const kept = deals.filter((d) => !seededDeals.has(d.id));
    const keptIds = new Set(kept.map((d) => d.id));
    setDeals(kept);
    setContacts((list) => list.filter((c) => !seededContacts.has(c.id) || kept.some((d) => d.contactId === c.id)));
    setActs((list) => list.filter((a) => keptIds.has(a.dealId) && !seededActs.has(a.id)));
    setTasks((list) => list.filter((t) => keptIds.has(t.dealId) && !seededTasks.has(t.id)));
    setUndo(null);
    setLosing(null);
    setEditing(null);
    go('pipeline');
  });

  const current = page === 'deal' ? deals.find((d) => d.id === param) : undefined;
  const pageTitle = page === 'deal' ? (current?.title ?? 'صفقة غير موجودة') : (NAV.find((n) => n.id === page)?.label ?? '');
  useTitle(`${pageTitle} | صفقة`);

  const log = (dealId: string, kind: ActKind, text: string) => {
    const id = uid();
    setActs((a) => [{ id, dealId, kind, text, at: todayIso() }, ...a]);
    setDeals((list) => list.map((d) => (d.id === dealId ? { ...d, lastActivity: todayIso() } : d)));
    return id;
  };
  const apply = (deal: Deal, to: StageId, reason?: string) => {
    // إغلاق الصفقة يثبّت تاريخها اليوم، وإعادة فتحها تمنحها موعداً جديداً
    const closeDate = !isOpen(to) ? todayIso() : isOpen(deal.stage) ? deal.closeDate : addDays(todayIso(), 30);
    // a quote number is issued the first time a deal reaches the quote stage
    const last = Math.max(0, ...deals.map((d) => Number(d.ref.split('-').pop()) || 0));
    const ref = deal.ref || (to === 'proposal' ? quoteRef(String(last + 1).padStart(4, '0')) : '');
    setDeals((list) => list.map((d) => (d.id === deal.id ? { ...d, ref, stage: to, closeDate, lostReason: reason, next: isOpen(to) ? d.next : null } : d)));
    const actId = log(deal.id, 'stage', `انتقلت من «${stageOf(deal.stage).label}» إلى «${stageOf(to).label}»${reason ? `. السبب: ${reason}` : ''}`);
    const after = deals.map((d) => (d.id === deal.id ? { ...d, stage: to, closeDate } : d));
    const text = to === 'won' ? `رُسّيت: ${deal.title}. التوقع المرجح من ${whole(forecastOf(deals))} إلى ${whole(forecastOf(after))}` : `نُقلت «${deal.title}» إلى «${stageOf(to).label}»`;
    setUndo({ text, before: deal, actId });
  };
  const move = (id: string, to: StageId) => {
    const deal = deals.find((d) => d.id === id);
    if (!deal || deal.stage === to) return;
    if (to === 'lost') return setLosing(id);
    apply(deal, to);
  };

  const saveDeal = (form: DealForm, deal?: Deal) => {
    const same = (c: Contact) => norm(c.name) === norm(form.name) && norm(c.company) === norm(form.company);
    const current = contacts.find((c) => c.id === deal?.contactId);
    // renaming the contact of their only deal edits that person instead of adding a duplicate
    const soleOwner = current && !deals.some((d) => d.id !== deal?.id && d.contactId === current.id);
    const found = contacts.find(same) ?? (soleOwner ? current : undefined);
    // keep the matched person's own number unless the visitor typed a different one
    const untouched = !form.phone || (found?.id !== current?.id && form.phone === current?.phone);
    const contact: Contact = found
      ? { ...found, name: form.name, company: form.company, phone: deal && found.id === current?.id ? form.phone : untouched ? found.phone : form.phone }
      : { id: uid(), name: form.name, role: '', company: form.company, city: '', phone: form.phone, segment: 'new' };
    setContacts((list) => (found ? list.map((c) => (c.id === contact.id ? contact : c)) : [...list, contact]));
    const fields = { title: form.title, company: form.company, contactId: contact.id, value: form.value, closeDate: form.closeDate };
    setUndo(null);
    if (deal) {
      setDeals((list) => list.map((d) => (d.id === deal.id ? { ...d, ...fields } : d)));
      return deal.id;
    }
    const id = `d-${uid()}`;
    setDeals((list) => [...list, { id, ref: '', stage: 'lead', lastActivity: todayIso(), next: null, ...fields }]);
    return id;
  };

  const store: Store = {
    contacts,
    removeDeal: (id) => {
      setDeals((list) => list.filter((d) => d.id !== id));
      setActs((list) => list.filter((a) => a.dealId !== id));
      setTasks((list) => list.filter((t) => t.dealId !== id));
      setUndo(null);
    },
    saveContact: (contact) => {
      setContacts((list) => (list.some((c) => c.id === contact.id) ? list.map((c) => (c.id === contact.id ? contact : c)) : [...list, contact]));
      setDeals((list) => list.map((d) => (d.contactId === contact.id ? { ...d, company: contact.company } : d)));
      notify('حُفظت جهة الاتصال');
    },
    removeContact: (id) => {
      setContacts((list) => list.filter((c) => c.id !== id));
      notify('حُذفت جهة الاتصال');
    },
    deals,
    tasks,
    acts,
    move,
    log,
    patch: (id, change) => {
      setUndo(null);
      setDeals((list) => list.map((d) => (d.id === id ? { ...d, ...change } : d)));
    },
    addTask: (dealId, title, due) => {
      setTasks((t) => [...t, { id: uid(), dealId, title, due, done: false }]);
      log(dealId, 'task', `مهمة جديدة: ${title}`);
    },
    toggleTask: (id) => {
      const task = tasks.find((t) => t.id === id);
      if (!task) return;
      setTasks((t) => t.map((item) => (item.id === id ? { ...item, done: !item.done } : item)));
      if (!task.done) {
        log(task.dealId, 'task', `أنجزت المهمة: ${task.title}`);
        notify('أنجزت المهمة');
      }
    },
    setNext: (dealId, next) => {
      setDeals((list) => list.map((d) => (d.id === dealId ? { ...d, next } : d)));
      if (next) log(dealId, 'task', `الخطوة القادمة: ${next.text} (${gDate(next.date)})`);
    },
  };

  const dueCount = tasks.filter((t) => !t.done && t.due <= todayIso()).length;
  const losingDeal = deals.find((d) => d.id === losing);
  const nav = (className: string) => (
    <nav className={className} aria-label="أقسام صفقة">
      {NAV.map((n) => (
        <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={page === n.id || (page === 'deal' && n.id === 'pipeline')} className={x.navLink}>
          <Icon name={n.icon} size={18} />
          <span>{n.label}</span>
          {n.id === 'tasks' && dueCount > 0 && (
            <b className={x.badge} aria-label={arCount(dueCount, 'مهمة مستحقة', 'مهمتان مستحقتان', 'مهام مستحقة', 'مهمة مستحقة')}>
              {dueCount}
            </b>
          )}
        </Link>
      ))}
    </nav>
  );

  return (
    <div className={x.theme}>
      <header className={x.top}>
        <Link to={href('pipeline')} go={() => go('pipeline')} className={x.brand}>
          صفقة
        </Link>
        {nav(x.topNav)}
      </header>

      <main className={x.main} key={`${page}-${param}`}>
        {page === 'pipeline' && <Pipeline store={store} route={route} onNew={() => setEditing('new')} />}
        {page === 'deal' &&
          (current ? (
            <DealPage deal={current} store={store} route={route} notify={notify} onEdit={() => setEditing(current)} />
          ) : (
            <>
              <h1>صفقة غير موجودة</h1>
              <div className={x.empty}>
                <p>الصفقة محذوفة أو الرابط غير صحيح</p>
                <Link to={href('pipeline')} go={() => go('pipeline')} className={x.primary}>
                  المسار
                </Link>
              </div>
            </>
          ))}
        {page === 'contacts' && <Contacts store={store} route={route} />}
        {page === 'tasks' && <Tasks store={store} route={route} />}
        {page === 'forecast' && <Forecast deals={deals} route={route} />}
      </main>

      {nav(x.bottomNav)}

      {losingDeal && (
        <LostDialog
          deal={losingDeal}
          onClose={() => setLosing(null)}
          onConfirm={(reason) => {
            apply(losingDeal, 'lost', reason);
            setLosing(null);
          }}
        />
      )}
      {editing && (
        <DealDialog
          deal={editing === 'new' ? undefined : editing}
          contact={editing === 'new' ? undefined : contacts.find((c) => c.id === editing.contactId)}
          onClose={() => setEditing(null)}
          onSave={(form) => {
            const id = saveDeal(form, editing === 'new' ? undefined : editing);
            setEditing(null);
            notify(editing === 'new' ? 'أضيفت الصفقة' : 'حُفظ التعديل');
            if (editing === 'new') go('deal', id);
          }}
        />
      )}
      {undo && (
        <UndoBar
          undo={undo}
          onClose={() => setUndo(null)}
          onUndo={() => {
            // only what the stage move touched, so later edits survive
            const { stage, closeDate, lostReason, next, ref, lastActivity } = undo.before;
            setDeals((list) => list.map((d) => (d.id === undo.before.id ? { ...d, stage, closeDate, lostReason, next, ref, lastActivity } : d)));
            setActs((list) => list.filter((a) => a.id !== undo.actId));
            setUndo(null);
          }}
        />
      )}
      <Toast toast={toast} />
    </div>
  );
}
