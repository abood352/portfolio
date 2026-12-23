import '@fontsource/readex-pro/400.css';
import '@fontsource/readex-pro/500.css';
import '@fontsource/readex-pro/600.css';
import '@fontsource/readex-pro/700.css';
import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { arCount, Empty, gDate, sar, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, daysBetween, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Avatar, CountUp, Dialog, Link, s, Tag, Toast } from '../ui';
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
const LOST_REASONS = ['السعر أعلى من الميزانية', 'اختار العميل مورداً آخر', 'تأجل المشروع', 'انقطع التواصل', 'المتطلبات لا تناسب خدماتنا'];

interface Deal {
  id: string;
  title: string;
  company: string;
  contactId: string;
  value: number;
  stage: StageId;
  closeDate: string;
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
const ACT_META: Record<ActKind, { label: string; icon: IconName }> = {
  note: { label: 'ملاحظة', icon: 'edit' },
  call: { label: 'مكالمة', icon: 'phone' },
  meeting: { label: 'اجتماع', icon: 'users' },
  stage: { label: 'تغيير المرحلة', icon: 'swap' },
  task: { label: 'مهمة', icon: 'check' },
};

const contacts: Contact[] = [
  { id: 'c1', name: 'سلمان العتيبي', role: 'مدير المشتريات', company: 'مجموعة رواسي التجارية', city: 'الرياض', phone: '0551842076', segment: 'key' },
  { id: 'c2', name: 'نورة القحطاني', role: 'المديرة التنفيذية', company: 'عيادات بسمة الربيع', city: 'جدة', phone: '0504419230', segment: 'active' },
  { id: 'c3', name: 'فهد الدوسري', role: 'مدير العمليات', company: 'مطاعم طبق الديرة', city: 'الدمام', phone: '0567702318', segment: 'active' },
  { id: 'c4', name: 'ريم الشهري', role: 'مديرة التقنية', company: 'أكاديمية منارة الحرف', city: 'أبها', phone: '0539016654', segment: 'new' },
  { id: 'c5', name: 'ماجد الحربي', role: 'المدير المالي', company: 'شركة رمال للمقاولات', city: 'المدينة المنورة', phone: '0548835521', segment: 'key' },
  { id: 'c6', name: 'هيفاء الزهراني', role: 'مديرة التسويق', company: 'متاجر سلة الجود', city: 'الرياض', phone: '0592270943', segment: 'new' },
  { id: 'c7', name: 'تركي المطيري', role: 'مدير الأسطول', company: 'شركة دروب الصحراء للنقل', city: 'بريدة', phone: '0556318807', segment: 'active' },
  { id: 'c8', name: 'عبير الغامدي', role: 'مديرة الموارد البشرية', company: 'فنادق ليالي عسير', city: 'خميس مشيط', phone: '0507754162', segment: 'dormant' },
  { id: 'c9', name: 'خالد السبيعي', role: 'مدير المصنع', company: 'مصنع صفوة الشرقية', city: 'الجبيل', phone: '0563390728', segment: 'key' },
  { id: 'c10', name: 'لمى العنزي', role: 'صاحبة المنشأة', company: 'مؤسسة سنا الواحة', city: 'تبوك', phone: '0535528196', segment: 'dormant' },
];
const contactOf = (id: string) => contacts.find((c) => c.id === id) ?? contacts[0];

// [id, title, contact, value, stage, days to close, days since activity, next step]
type Seed = [string, string, string, number, StageId, number, number, string];
const seedRows: Seed[] = [
  ['d-101', 'نظام نقاط البيع للفروع', 'c3', 86000, 'lead', 70, 2, 'تحديد موعد زيارة أولى'],
  ['d-102', 'منصة التسجيل الإلكتروني', 'c4', 54000, 'lead', 85, 19, 'إرسال تعريف بالخدمة'],
  ['d-103', 'تتبع مركبات التوصيل', 'c7', 128000, 'lead', 90, 5, ''],
  ['d-104', 'برنامج ولاء العملاء', 'c6', 47000, 'qualify', 52, 3, 'جمع متطلبات فريق التسويق'],
  ['d-105', 'إدارة مواعيد العيادات', 'c2', 96000, 'qualify', 40, 16, 'مكالمة متابعة مع المديرة'],
  ['d-106', 'لوحة متابعة الإنتاج', 'c9', 215000, 'proposal', 33, 1, 'مراجعة العرض مع المدير المالي'],
  ['d-107', 'أتمتة طلبات الشراء', 'c1', 164000, 'proposal', 21, 22, 'انتظار رد لجنة المشتريات'],
  ['d-108', 'نظام المستخلصات والمشاريع', 'c5', 312000, 'negotiate', 12, 4, 'الاتفاق على دفعات السداد'],
  ['d-109', 'تطبيق حجز الغرف', 'c8', 138000, 'negotiate', 18, 15, 'إرسال النسخة المعدلة من العقد'],
  ['d-110', 'متجر إلكتروني متكامل', 'c10', 39000, 'won', -3, 3, ''],
  ['d-111', 'دعم فني سنوي', 'c1', 72000, 'won', -8, 8, ''],
  ['d-112', 'أرشفة المستندات', 'c5', 58000, 'lost', -10, 10, ''],
];
const seedDeals = (): Deal[] =>
  seedRows.map(([id, title, contactId, value, stage, close, idle, next]) => ({
    id,
    title,
    company: contactOf(contactId).company,
    contactId,
    value,
    stage,
    closeDate: addDays(todayIso(), close),
    lastActivity: addDays(todayIso(), -idle),
    next: next ? { text: next, date: addDays(todayIso(), (value % 6) + 1) } : null,
    lostReason: stage === 'lost' ? LOST_REASONS[0] : undefined,
  }));
const seedActs = (): Activity[] =>
  seedRows.flatMap(([id, title, contactId, , stage, , idle]) => [
    { id: `${id}-a`, dealId: id, kind: 'call' as const, text: `مكالمة مع ${contactOf(contactId).name} حول ${title}.`, at: addDays(todayIso(), -idle) },
    { id: `${id}-b`, dealId: id, kind: 'stage' as const, text: `المرحلة الحالية: ${stageOf(stage).label}.`, at: addDays(todayIso(), -idle - 6) },
    { id: `${id}-c`, dealId: id, kind: 'note' as const, text: 'وصلنا الطلب عبر نموذج التواصل في الموقع.', at: addDays(todayIso(), -idle - 14) },
  ]);
const seedTasks = (): Task[] =>
  (
    [
      ['t1', 'd-107', 'متابعة رد لجنة المشتريات', -4, false],
      ['t2', 'd-105', 'الاتصال بنورة لتأكيد الاحتياج', -1, false],
      ['t3', 'd-108', 'تجهيز جدول دفعات السداد', 0, false],
      ['t4', 'd-106', 'إعداد عرض توضيحي للوحة', 0, false],
      ['t5', 'd-101', 'حجز موعد الزيارة', 3, false],
      ['t6', 'd-104', 'إرسال استبيان المتطلبات', 6, false],
      ['t7', 'd-110', 'تسليم بيانات الدخول', -3, true],
    ] as const
  ).map(([id, dealId, title, offset, done]) => ({ id, dealId, title, done, due: addDays(todayIso(), offset) }));

const staleDays = (d: Deal) => (isOpen(d.stage) ? daysBetween(d.lastActivity, todayIso()) : 0);
const isStale = (d: Deal) => staleDays(d) >= STALE_DAYS;
const sum = (list: Deal[]) => list.reduce((a, d) => a + d.value, 0);
const weighted = (list: Deal[]) => list.reduce((a, d) => a + d.value * stageOf(d.stage).prob, 0);
const money = (n: number) => sar(Math.round(n));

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
  deals: Deal[];
  tasks: Task[];
  acts: Activity[];
  move: (id: string, to: StageId) => void;
  log: (dealId: string, kind: ActKind, text: string) => void;
  addTask: (dealId: string, title: string, due: string) => void;
  toggleTask: (id: string) => void;
  setNext: (dealId: string, next: Deal['next']) => void;
}

/* ───────── عناصر مشتركة ───────── */
function StageSelect({ deal, move }: { deal: Deal; move: Store['move'] }) {
  return (
    <label className={x.moveTo}>
      <span>انقل إلى</span>
      <select className={s.input} value={deal.stage} onChange={(e) => move(deal.id, e.target.value as StageId)} aria-label={`نقل صفقة ${deal.title} إلى مرحلة`}>
        {STAGES.map((st) => (
          <option key={st.id} value={st.id}>
            {st.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function StaleFlag({ deal }: { deal: Deal }) {
  if (!isStale(deal)) return null;
  return (
    <span className={x.stale}>
      <Icon name="alert" size={14} />
      راكدة منذ {arCount(staleDays(deal), 'يوم واحد', 'يومين', 'أيام', 'يوماً')}
    </span>
  );
}

function TaskRow({ task, deal, toggle, route }: { task: Task; deal?: Deal; toggle: Store['toggleTask']; route: Route }) {
  const late = !task.done && task.due < todayIso();
  return (
    <li className={`${x.task} ${task.done ? x.taskDone : ''}`}>
      <label className={x.check}>
        <input type="checkbox" checked={task.done} onChange={() => toggle(task.id)} />
        <span>{task.title}</span>
      </label>
      <div className={x.taskMeta}>
        {deal && (
          <Link to={route.href('deal', deal.id)} go={() => route.go('deal', deal.id)} className={x.textLink}>
            {deal.company}
          </Link>
        )}
        {late ? <Tag t="bad">متأخرة، {gDate(task.due)}</Tag> : <span className={x.muted}>{task.due === todayIso() ? 'اليوم' : gDate(task.due)}</span>}
      </div>
    </li>
  );
}

/* ───────── المسار (كانبان) ───────── */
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

function Pipeline({ store, route }: { store: Store; route: Route }) {
  const { deals, move } = store;
  const [query, setQuery] = useState('');
  const [staleOnly, setStaleOnly] = useState(false);
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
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
    // يمرّر اللوحة والصفحة عند اقتراب البطاقة من الحواف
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
    if (!onHandle && (e.pointerType !== 'mouse' || target.closest('a, select, button'))) return;
    e.preventDefault();
    const r = e.currentTarget.getBoundingClientRect();
    const next: Drag = { id: deal.id, startX: e.clientX, startY: e.clientY, x: e.clientX, y: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top, width: r.width, moved: false, over: null };
    dragRef.current = next;
    setDrag(next);
  };

  // المجاميع تُحسب كأن البطاقة أُفلتت فعلاً فوق العمود الحالي
  const preview = drag?.over ? deals.map((d) => (d.id === drag.id ? { ...d, stage: drag.over as StageId } : d)) : deals;
  const q = query.trim();
  const visible = deals.filter((d) => (!q || `${d.title} ${d.company}`.includes(q)) && (!staleOnly || isStale(d)));
  const staleCount = deals.filter(isStale).length;
  const tallest = Math.max(1, ...STAGES.map((st) => sum(preview.filter((d) => d.stage === st.id))));
  const dragged = drag?.moved ? deals.find((d) => d.id === drag.id) : undefined;

  return (
    <>
      <div className={x.head}>
        <div>
          <h1>مسار المبيعات</h1>
          <p className={x.muted}>اسحب البطاقة من مقبضها أو استخدم «انقل إلى» لتغيير مرحلتها.</p>
        </div>
        <div className={x.filters}>
          <label className={x.search}>
            <Icon name="search" />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث بالصفقة أو الشركة" aria-label="البحث في الصفقات" />
          </label>
          <button type="button" className={x.toggle} aria-pressed={staleOnly} onClick={() => setStaleOnly((v) => !v)}>
            <Icon name="alert" size={16} />
            الراكدة فقط (<span className={s.num}>{staleCount}</span>)
          </button>
        </div>
      </div>

      <div className={x.tanks} role="group" aria-label="قيمة كل مرحلة">
        {STAGES.map((st) => {
          const total = sum(preview.filter((d) => d.stage === st.id));
          const diff = total - sum(deals.filter((d) => d.stage === st.id));
          return (
            <button
              key={st.id}
              type="button"
              data-stage={st.id}
              className={`${x.tank} ${x[`s_${st.id}`]} ${drag?.over === st.id ? x.tankOver : ''}`}
              onClick={() => board.current?.querySelector(`[data-column="${st.id}"]`)?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' })}
            >
              <i style={{ transform: `scaleY(${total / tallest})` }} aria-hidden="true" />
              <span>{st.label}</span>
              <strong className={s.num}>{total.toLocaleString('en-US')}</strong>
              <small>{diff ? <b className={s.num}>{`${diff > 0 ? '+' : '−'}${Math.abs(diff).toLocaleString('en-US')}`}</b> : 'ر.س'}</small>
            </button>
          );
        })}
      </div>

      {visible.length === 0 && (
        <Empty
          icon="search"
          title="لا توجد صفقات مطابقة"
          hint="جرّب اسماً آخر أو أزل التصفية."
          action={
            <button type="button" className={s.btn} onClick={() => (setQuery(''), setStaleOnly(false))}>
              مسح البحث والتصفية
            </button>
          }
        />
      )}

      <div className={`${x.board} ${drag?.moved ? x.boardDragging : ''}`} ref={board} hidden={visible.length === 0}>
        {STAGES.map((st) => {
          const cards = visible.filter((d) => d.stage === st.id);
          const all = preview.filter((d) => d.stage === st.id);
          return (
            <section key={st.id} data-stage={st.id} data-column={st.id} className={`${x.column} ${x[`s_${st.id}`]} ${drag?.over === st.id ? x.columnOver : ''}`} aria-label={st.label}>
              <header>
                <h2>{st.label}</h2>
                <span className={x.count}>{all.length}</span>
                <p>
                  <strong className={s.num}>{sum(all).toLocaleString('en-US')}</strong> ر.س
                </p>
              </header>
              {drag?.over === st.id && <div className={x.dropHint}>أفلت البطاقة هنا</div>}
              <ul>
                {cards.map((d) => (
                  <li key={d.id} className={`${x.deal} ${drag?.moved && drag.id === d.id ? x.lifted : ''}`} onPointerDown={(e) => grab(e, d)}>
                    <div className={x.dealTop}>
                      <span className={x.company}>{d.company}</span>
                      <span className={x.handle} data-handle aria-hidden="true" title="اسحب لنقل البطاقة">
                        <Icon name="grid" size={16} />
                      </span>
                    </div>
                    <Link to={route.href('deal', d.id)} go={() => route.go('deal', d.id)} className={x.dealTitle}>
                      {d.title}
                    </Link>
                    <p className={x.value}>{sar(d.value)}</p>
                    {d.stage === 'lost' && d.lostReason ? <p className={x.reason}>السبب: {d.lostReason}</p> : <StaleFlag deal={d} />}
                    <StageSelect deal={d} move={move} />
                  </li>
                ))}
              </ul>
              {cards.length === 0 && <p className={x.columnEmpty}>لا صفقات في هذه المرحلة</p>}
            </section>
          );
        })}
      </div>

      {dragged && drag && (
        <div className={x.ghost} style={{ left: drag.x - drag.dx, top: drag.y - drag.dy, width: drag.width }} aria-hidden="true">
          <span className={x.company}>{dragged.company}</span>
          <strong>{dragged.title}</strong>
          <p className={x.value}>{sar(dragged.value)}</p>
        </div>
      )}
    </>
  );
}

/* ───────── صفحة الصفقة ───────── */
function DealPage({ deal, store, route, notify }: { deal: Deal; store: Store; route: Route; notify: (text: string) => void }) {
  const contact = contactOf(deal.contactId);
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
  const reached = STAGES.findIndex((st) => st.id === deal.stage);

  const addNote = (e: FormEvent) => {
    e.preventDefault();
    if (note.trim().length < 3) return setNoteError('اكتب ثلاثة أحرف على الأقل.');
    runNote(() => {
      store.log(deal.id, kind, note.trim());
      setNote('');
      notify('أضيفت إلى سجل الصفقة');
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
        العودة إلى المسار
      </Link>
      <div className={x.head}>
        <div>
          <h1>{deal.title}</h1>
          <p className={x.muted}>
            {deal.company}، الإغلاق المتوقع {gDate(deal.closeDate)}
          </p>
          <StaleFlag deal={deal} />
        </div>
        <div className={x.bigValue}>
          <strong>{sar(deal.value)}</strong>
          <span>
            احتمال <span className={s.num}>{Math.round(stageOf(deal.stage).prob * 100)}%</span>
          </span>
        </div>
      </div>

      <ol className={x.rail} aria-label="مراحل الصفقة">
        {STAGES.map((st, i) => {
          const passed = isOpen(deal.stage) ? i < reached : deal.stage === 'won' && i < 4;
          return (
            <li key={st.id} className={`${x[`s_${st.id}`]} ${passed ? x.passed : ''} ${st.id === deal.stage ? x.current : ''}`}>
              <button type="button" aria-pressed={st.id === deal.stage} onClick={() => store.move(deal.id, st.id)}>
                {(passed || st.id === deal.stage) && <Icon name={st.id === 'lost' ? 'x' : 'check'} size={14} />}
                {st.label}
              </button>
            </li>
          );
        })}
      </ol>
      {deal.stage === 'lost' && <p className={x.lostNote}>خسرنا الصفقة. السبب: {deal.lostReason}</p>}

      <div className={x.dealGrid}>
        <div className={s.stack}>
          <form className={`${x.panel} ${x.nextPanel}`} onSubmit={saveNext} noValidate>
            <h2>الخطوة القادمة</h2>
            <p>{deal.next ? `${deal.next.text}، ${gDate(deal.next.date)}` : 'لم تحدد خطوة بعد. حددها حتى لا تركد الصفقة.'}</p>
            <div className={x.inline}>
              <label className={s.field}>
                <span>ما الذي ستفعله</span>
                <input className={s.input} value={nextText} onChange={(e) => (setNextText(e.target.value), setNextError(''))} aria-invalid={!!nextError} />
              </label>
              <label className={s.field}>
                <span>التاريخ</span>
                <input className={s.input} type="date" min={todayIso()} value={nextDate} onChange={(e) => (setNextDate(e.target.value), setNextError(''))} />
              </label>
              <button className={s.btnPrimary} disabled={nextPending}>
                {nextPending ? 'جارٍ الحفظ' : 'حفظ الخطوة'}
              </button>
            </div>
            {nextError && (
              <p className={x.error} role="alert">
                {nextError}
              </p>
            )}
          </form>

          <section className={x.panel}>
            <h2>سجل النشاط</h2>
            <form onSubmit={addNote} noValidate className={s.stack}>
              <div className={s.segmented} role="group" aria-label="نوع النشاط">
                {(['note', 'call', 'meeting'] as const).map((k) => (
                  <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>
                    {ACT_META[k].label}
                  </button>
                ))}
              </div>
              <textarea className={s.input} rows={3} value={note} onChange={(e) => (setNote(e.target.value), setNoteError(''))} placeholder="ماذا حدث مع العميل؟" aria-label="نص النشاط" aria-invalid={!!noteError} />
              {noteError && (
                <p className={x.error} role="alert">
                  {noteError}
                </p>
              )}
              <button className={`${s.btnPrimary} ${x.selfStart}`} disabled={notePending}>
                {notePending ? 'جارٍ الإضافة' : 'إضافة إلى السجل'}
              </button>
            </form>
            {acts.length === 0 ? (
              <Empty icon="activity" title="لا نشاط بعد" hint="سجّل أول مكالمة أو ملاحظة." />
            ) : (
              <ol className={x.timeline}>
                {acts.map((a) => (
                  <li key={a.id}>
                    <span className={x.dot}>
                      <Icon name={ACT_META[a.kind].icon} size={15} />
                    </span>
                    <div>
                      <strong>{ACT_META[a.kind].label}</strong>
                      <time dateTime={a.at}>{a.at === todayIso() ? 'اليوم' : gDate(a.at)}</time>
                      <p>{a.text}</p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>

        <div className={s.stack}>
          <section className={x.panel}>
            <h2>مهام الصفقة</h2>
            {tasks.length === 0 ? (
              <Empty icon="check" title="لا مهام لهذه الصفقة" />
            ) : (
              <ul className={x.taskList}>
                {tasks.map((t) => (
                  <TaskRow key={t.id} task={t} toggle={store.toggleTask} route={route} />
                ))}
              </ul>
            )}
            <form onSubmit={addTask} noValidate className={s.stack}>
              <label className={s.field}>
                <span>مهمة جديدة</span>
                <input className={s.input} value={taskTitle} onChange={(e) => (setTaskTitle(e.target.value), setTaskError(''))} placeholder="مثال: إرسال العرض المعدل" />
              </label>
              <label className={s.field}>
                <span>تاريخ الاستحقاق</span>
                <input className={s.input} type="date" min={todayIso()} value={taskDue} onChange={(e) => (setTaskDue(e.target.value), setTaskError(''))} />
              </label>
              {taskError && (
                <p className={x.error} role="alert">
                  {taskError}
                </p>
              )}
              <button className={s.btn} disabled={taskPending}>
                {taskPending ? 'جارٍ الإضافة' : 'إضافة المهمة'}
              </button>
            </form>
          </section>

          <section className={x.panel}>
            <h2>جهة الاتصال</h2>
            <div className={x.person}>
              <Avatar name={contact.name} />
              <div>
                <strong>{contact.name}</strong>
                <p className={x.muted}>
                  {contact.role}، {contact.city}
                </p>
                <a className={x.textLink} href={`tel:${contact.phone}`}>
                  <span className={s.num}>{contact.phone}</span>
                </a>
              </div>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}

/* ───────── جهات الاتصال ───────── */
function Contacts({ deals, route }: { deals: Deal[]; route: Route }) {
  const [query, setQuery] = useState('');
  const [segment, setSegment] = useState<Segment | 'all'>('all');
  const q = query.trim();
  const list = contacts.filter((c) => (segment === 'all' || c.segment === segment) && (!q || `${c.name} ${c.company} ${c.city} ${c.phone}`.includes(q)));
  return (
    <>
      <div className={x.head}>
        <div>
          <h1>جهات الاتصال</h1>
          <p className={x.muted}>الأشخاص الذين تتعامل معهم وصفقاتهم الجارية.</p>
        </div>
        <label className={x.search}>
          <Icon name="search" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="اسم أو شركة أو مدينة أو جوال" aria-label="البحث في جهات الاتصال" />
        </label>
      </div>
      <div className={x.segments} role="group" aria-label="تصفية حسب الشريحة">
        {(['all', ...Object.keys(SEGMENTS)] as (Segment | 'all')[]).map((k) => (
          <button key={k} type="button" className={x.toggle} aria-pressed={segment === k} onClick={() => setSegment(k)}>
            {k === 'all' ? 'الكل' : SEGMENTS[k]}
            <span className={x.count}>{k === 'all' ? contacts.length : contacts.filter((c) => c.segment === k).length}</span>
          </button>
        ))}
      </div>
      {list.length === 0 ? (
        <Empty
          icon="users"
          title="لا نتائج مطابقة"
          hint="تحقق من الإملاء أو اختر شريحة أخرى."
          action={
            <button type="button" className={s.btn} onClick={() => (setQuery(''), setSegment('all'))}>
              مسح البحث
            </button>
          }
        />
      ) : (
        <ul className={x.contacts}>
          {list.map((c) => {
            const own = deals.filter((d) => d.contactId === c.id);
            const open = own.filter((d) => isOpen(d.stage));
            return (
              <li key={c.id}>
                <div className={x.person}>
                  <Avatar name={c.name} />
                  <div>
                    <strong>{c.name}</strong>
                    <p className={x.muted}>
                      {c.role}، {c.company}
                    </p>
                    <p className={x.muted}>
                      {c.city}،{' '}
                      <a className={x.textLink} href={`tel:${c.phone}`}>
                        <span className={s.num}>{c.phone}</span>
                      </a>
                    </p>
                  </div>
                  <span className={`${x.segTag} ${x[`g_${c.segment}`]}`}>{SEGMENTS[c.segment]}</span>
                </div>
                <div className={x.contactDeals}>
                  <p>
                    صفقات جارية <strong>{sar(sum(open))}</strong>
                  </p>
                  {own.map((d) => (
                    <Link key={d.id} to={route.href('deal', d.id)} go={() => route.go('deal', d.id)} className={x.chip}>
                      {d.title} ({stageOf(d.stage).label})
                    </Link>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

/* ───────── المهام ───────── */
function Tasks({ store, route }: { store: Store; route: Route }) {
  const today = todayIso();
  const sorted = [...store.tasks].sort((a, b) => a.due.localeCompare(b.due));
  const groups = [
    { id: 'late', title: 'متأخرة', empty: 'لا مهام متأخرة. استمر هكذا.', list: sorted.filter((t) => !t.done && t.due < today) },
    { id: 'today', title: 'اليوم', empty: 'لا مهام لهذا اليوم.', list: sorted.filter((t) => !t.done && t.due === today) },
    { id: 'next', title: 'القادمة', empty: 'لا مهام قادمة. أضف مهمة من صفحة أي صفقة.', list: sorted.filter((t) => !t.done && t.due > today) },
    { id: 'done', title: 'المنجزة', empty: 'لم تنجز مهمة بعد.', list: sorted.filter((t) => t.done) },
  ];
  const due = sorted.filter((t) => t.due <= today);
  const done = due.filter((t) => t.done).length;
  return (
    <>
      <div className={x.head}>
        <div>
          <h1>المهام</h1>
          <p className={x.muted}>
            أنجزت <span className={s.num}>{done}</span> من <span className={s.num}>{due.length}</span> من المستحق حتى اليوم.
          </p>
        </div>
        <div className={x.meter} role="img" aria-label={`نسبة الإنجاز ${due.length ? Math.round((done / due.length) * 100) : 100} بالمئة`}>
          <i style={{ transform: `scaleX(${due.length ? done / due.length : 1})` }} />
        </div>
      </div>
      <div className={x.taskGroups}>
        {groups.map((g) => (
          <section key={g.id} className={`${x.panel} ${g.id === 'late' && g.list.length ? x.latePanel : ''}`}>
            <h2>
              {g.id === 'late' && <Icon name="alert" size={17} />}
              {g.title}
              <span className={x.count}>{g.list.length}</span>
            </h2>
            {g.list.length === 0 ? (
              <p className={x.muted}>{g.empty}</p>
            ) : (
              <ul className={x.taskList}>
                {g.list.map((t) => (
                  <TaskRow key={t.id} task={t} deal={store.deals.find((d) => d.id === t.dealId)} toggle={store.toggleTask} route={route} />
                ))}
              </ul>
            )}
          </section>
        ))}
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
  // ما فات موعده يُحتسب في الشهر الحالي، وما تجاوز النافذة في آخر شهر
  const bucket = (d: Deal) => {
    const i = months.filter((m) => m.slice(0, 7) <= d.closeDate.slice(0, 7)).length - 1;
    return Math.max(0, i);
  };
  const live = deals.filter((d) => d.stage !== 'lost');
  const data = months.map((m, i) => {
    const list = live.filter((d) => bucket(d) === i);
    const won = sum(list.filter((d) => d.stage === 'won'));
    const open = weighted(list.filter((d) => isOpen(d.stage)));
    return { iso: m, name: gDate(m, { month: 'long' }), list, won, open };
  });
  const top = Math.max(1, ...data.map((d) => d.won + d.open));
  const openDeals = live.filter((d) => isOpen(d.stage));
  const lost = deals.filter((d) => d.stage === 'lost');
  const maxStage = Math.max(1, ...STAGES.map((st) => sum(deals.filter((d) => d.stage === st.id))));
  const picked = data[month];
  const H = 190;

  return (
    <>
      <div className={x.head}>
        <div>
          <h1>التوقعات</h1>
          <p className={x.muted}>كل صفقة تُحتسب بقيمتها مضروبة في احتمال مرحلتها.</p>
        </div>
      </div>
      <dl className={x.summary}>
        <div className={x.summaryMain}>
          <dt>الإيراد المتوقع</dt>
          <dd>
            <CountUp value={weighted(live)} format={money} />
          </dd>
        </div>
        <div>
          <dt>مغلق فعلاً</dt>
          <dd>
            <CountUp value={sum(deals.filter((d) => d.stage === 'won'))} format={money} />
          </dd>
        </div>
        <div>
          <dt>قيمة المسار المفتوح</dt>
          <dd>
            <CountUp value={sum(openDeals)} format={money} />
          </dd>
        </div>
        <div>
          <dt>صفقات خاسرة</dt>
          <dd>
            <CountUp value={sum(lost)} format={money} />
          </dd>
        </div>
      </dl>

      <div className={x.dealGrid}>
        <section className={x.panel}>
          <h2>حسب شهر الإغلاق</h2>
          <p className={x.legend}>
            <span className={x.keyWon}>مغلق</span>
            <span className={x.keyOpen}>متوقع مرجح</span>
          </p>
          <svg className={x.chart} viewBox={`0 0 420 ${H + 46}`} role="img" aria-label={`الإيراد المتوقع: ${data.map((d) => `${d.name} ${money(d.won + d.open)}`).join('، ')}`}>
            {data.map((d, i) => {
              const bx = 22 + i * 102;
              const won = (d.won / top) * (H - 24);
              const open = (d.open / top) * (H - 24);
              return (
                <g key={d.iso} className={i === month ? undefined : x.dim} onClick={() => setMonth(i)}>
                  <rect x={bx - 8} y={0} width={84} height={H + 46} fill="transparent" />
                  <rect className={x.barWon} x={bx} y={H - won} width={68} height={won} rx={4} />
                  <rect className={x.barOpen} x={bx} y={H - won - open} width={68} height={open} rx={4} />
                  <text x={bx + 34} y={H - won - open - 7} className={x.barValue}>
                    {Math.round((d.won + d.open) / 1000)}k
                  </text>
                  <text x={bx + 34} y={H + 22} className={x.barLabel}>
                    {d.name}
                  </text>
                </g>
              );
            })}
            <line x1={8} x2={412} y1={H} y2={H} className={x.axis} />
          </svg>
          <div className={s.segmented} role="group" aria-label="اختر الشهر">
            {data.map((d, i) => (
              <button key={d.iso} type="button" aria-pressed={i === month} onClick={() => setMonth(i)}>
                {d.name}
              </button>
            ))}
          </div>
          {picked.list.length === 0 ? (
            <Empty icon="calendar" title={`لا صفقات متوقعة في ${picked.name}`} />
          ) : (
            <ul className={x.monthList}>
              {picked.list.map((d) => (
                <li key={d.id}>
                  <Link to={route.href('deal', d.id)} go={() => route.go('deal', d.id)} className={x.textLink}>
                    {d.title}
                  </Link>
                  <span className={x.muted}>{stageOf(d.stage).label}</span>
                  <strong>{money(d.value * stageOf(d.stage).prob)}</strong>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={x.panel}>
          <h2>حسب المرحلة</h2>
          <ul className={x.stageBars}>
            {STAGES.filter((st) => st.id !== 'lost').map((st) => {
              const list = deals.filter((d) => d.stage === st.id);
              return (
                <li key={st.id} className={x[`s_${st.id}`]}>
                  <div className={s.spread}>
                    <strong>
                      {st.label} <span className={x.muted}>({Math.round(st.prob * 100)}%)</span>
                    </strong>
                    <span>{money(weighted(list))}</span>
                  </div>
                  <div className={x.track} role="img" aria-label={`المرجح ${money(weighted(list))} من ${money(sum(list))}`}>
                    <i className={x.trackAll} style={{ transform: `scaleX(${sum(list) / maxStage})` }} />
                    <i style={{ transform: `scaleX(${weighted(list) / maxStage})` }} />
                  </div>
                  <small className={x.muted}>
                    {arCount(list.length, 'صفقة واحدة', 'صفقتان', 'صفقات', 'صفقة')} بقيمة {sar(sum(list))}
                  </small>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </>
  );
}

/* ───────── الحوار والاحتفال ───────── */
function LostDialog({ deal, onClose, onConfirm }: { deal: Deal; onClose: () => void; onConfirm: (reason: string) => void }) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  return (
    <Dialog title="تسجيل الصفقة خاسرة" onClose={onClose}>
      <form
        className={s.stack}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (!reason) return setError('اختر سبب الخسارة للمتابعة.');
          run(() => onConfirm(reason), 500);
        }}
      >
        <p className={x.muted}>
          {deal.title}، {sar(deal.value)}. ستخرج قيمتها من التوقعات.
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
        <div className={s.row}>
          <button className={s.btnDanger} disabled={pending}>
            {pending ? 'جارٍ التسجيل' : 'تسجيلها خاسرة'}
          </button>
          <button type="button" className={s.btn} onClick={onClose}>
            تراجع
          </button>
        </div>
      </form>
    </Dialog>
  );
}

interface Win {
  title: string;
  value: number;
  before: number;
  after: number;
}

function WinBurst({ win, onClose }: { win: Win; onClose: () => void }) {
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  }, [onClose]);
  useEffect(() => {
    const t = setTimeout(() => close.current(), 4200);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className={x.win}>
      <div className={x.sparks} aria-hidden="true">
        {Array.from({ length: 28 }, (_, i) => (
          <i key={i} style={{ '--a': `${i * (360 / 28)}deg`, '--r': `${110 + ((i * 47) % 90)}px`, '--d': `${(i % 5) * 40}ms` } as CSSProperties} />
        ))}
      </div>
      <div className={x.winCard} role="status">
        <Icon name="award" size={34} />
        <h2>صفقة رابحة</h2>
        <p>{win.title}</p>
        <strong>
          <CountUp value={win.value} format={money} />
        </strong>
        <p className={x.shift}>
          ارتفع التوقع من {money(win.before)} إلى <b>{money(win.after)}</b>
        </p>
        <button type="button" className={s.btn} onClick={onClose}>
          متابعة
        </button>
      </div>
    </div>
  );
}

/* ───────── التطبيق ───────── */
export default function Safqa() {
  const { page, param, go, href } = useRoute('safqa', PAGES, 'pipeline');
  const route: Route = { go, href };
  const [deals, setDeals] = usePersisted<Deal[]>('safqa:deals', seedDeals);
  const [acts, setActs] = usePersisted<Activity[]>('safqa:acts', seedActs);
  const [tasks, setTasks] = usePersisted<Task[]>('safqa:tasks', seedTasks);
  const [toast, notify] = useToast();
  const [losing, setLosing] = useState<string | null>(null);
  const [win, setWin] = useState<Win | null>(null);

  const current = page === 'deal' ? deals.find((d) => d.id === param) : undefined;
  const pageTitle = page === 'deal' ? (current?.title ?? 'صفقة غير موجودة') : (NAV.find((n) => n.id === page)?.label ?? '');
  useTitle(`${pageTitle} — صفقة`);

  const log = (dealId: string, kind: ActKind, text: string) => {
    setActs((a) => [{ id: uid(), dealId, kind, text, at: todayIso() }, ...a]);
    setDeals((list) => list.map((d) => (d.id === dealId ? { ...d, lastActivity: todayIso() } : d)));
  };
  const apply = (deal: Deal, to: StageId, reason?: string) => {
    // إغلاق الصفقة يثبّت تاريخها اليوم، وإعادة فتحها تمنحها موعداً جديداً
    const closeDate = !isOpen(to) ? todayIso() : isOpen(deal.stage) ? deal.closeDate : addDays(todayIso(), 30);
    setDeals((list) => list.map((d) => (d.id === deal.id ? { ...d, stage: to, closeDate, lostReason: reason, next: isOpen(to) ? d.next : null } : d)));
    log(deal.id, 'stage', `انتقلت من «${stageOf(deal.stage).label}» إلى «${stageOf(to).label}»${reason ? `. السبب: ${reason}` : ''}`);
  };
  const move = (id: string, to: StageId) => {
    const deal = deals.find((d) => d.id === id);
    if (!deal || deal.stage === to) return;
    if (to === 'lost') return setLosing(id);
    apply(deal, to);
    if (to === 'won') {
      const live = deals.filter((d) => d.stage !== 'lost' && d.id !== id);
      const before = weighted(deals.filter((d) => d.stage !== 'lost'));
      setWin({ title: `${deal.title}، ${deal.company}`, value: deal.value, before, after: weighted(live) + deal.value });
    } else notify(`نُقلت الصفقة إلى «${stageOf(to).label}»`);
  };

  const store: Store = {
    deals,
    tasks,
    acts,
    move,
    log,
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
          <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">
            <path d="M3 6h26l-6 8H9z" fill="#ff7a59" />
            <path d="M10 16h12l-4 6h-4z" fill="#ffb09a" />
            <circle cx="16" cy="27" r="3" fill="#fff" />
          </svg>
          صفقة
        </Link>
        {nav(x.topNav)}
        <Link to={href('forecast')} go={() => go('forecast')} className={x.ticker}>
          <span>التوقع المرجح</span>
          <strong>
            <CountUp value={weighted(deals.filter((d) => d.stage !== 'lost'))} format={money} />
          </strong>
        </Link>
      </header>

      <main className={x.main} key={`${page}-${param}`}>
        {page === 'pipeline' && <Pipeline store={store} route={route} />}
        {page === 'deal' &&
          (current ? (
            <DealPage deal={current} store={store} route={route} notify={notify} />
          ) : (
            <>
              <h1>صفقة غير موجودة</h1>
              <Empty
                icon="search"
                title="لم نجد هذه الصفقة"
                hint="ربما تغير الرابط أو أعيدت البيانات."
                action={
                  <Link to={href('pipeline')} go={() => go('pipeline')} className={s.btnPrimary}>
                    العودة إلى المسار
                  </Link>
                }
              />
            </>
          ))}
        {page === 'contacts' && <Contacts deals={deals} route={route} />}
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
            notify('سُجلت الصفقة خاسرة');
          }}
        />
      )}
      {win && <WinBurst win={win} onClose={() => setWin(null)} />}
      <Toast toast={toast} />
    </div>
  );
}
