import '@fontsource/cairo/400.css';
import '@fontsource/cairo/500.css';
import '@fontsource/cairo/600.css';
import { Fragment, useEffect, useRef, useState, type FormEvent, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import { arCount, gDate, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, daysBetween, uid, usePersisted, useRoute, useStartBlank, useTitle } from '../kit';
import { trapTab } from '../../lib/focusTrap';
import { Link } from '../ui';
import x from './injaz.module.css';

/* ───────── البيانات ───────── */
type Status = 'todo' | 'doing' | 'review' | 'done';
type Priority = 'high' | 'normal';
interface Sub {
  id: string;
  title: string;
  done: boolean;
}
interface Note {
  id: string;
  by: string;
  text: string;
  at: string;
}
interface Task {
  id: string;
  ref: string;
  /** untouched sample row: its dates follow today */
  sample?: boolean;
  title: string;
  status: Status;
  assignee: string;
  start: string;
  due: string;
  priority: Priority;
  focus: boolean;
  deps: string[];
  subs: Sub[];
  notes: Note[];
}

interface Person {
  id: string;
  name: string;
  role: string;
  capacity: number;
}
interface Team {
  project: string;
  members: Person[];
  me: string;
}
const defaultTeam: Team = {
  project: 'متجر دار البن · إصدار 2.4',
  me: 'p1',
  members: [
    { id: 'p1', name: 'سارة القحطاني', role: 'مديرة المنتج', capacity: 5 },
    { id: 'p2', name: 'خالد', role: 'مطور واجهات', capacity: 3 },
    { id: 'p3', name: 'نورة بنت عبدالعزيز آل الشيخ', role: 'مصممة', capacity: 2 },
    { id: 'p4', name: 'Joseph Mathew', role: 'مطور خدمات', capacity: 4 },
    { id: 'p5', name: 'ريم (متعاقدة)', role: 'فحص الجودة', capacity: 2 },
  ],
};
// current team, assigned by the root component on every render so helpers can read it
let people = defaultTeam.members;
let ME = defaultTeam.me;
const firstName = (name: string) => {
  const w = name.trim().split(/\s+/);
  return ['عبد', 'أبو', 'أم'].includes(w[0]) && w[1] ? `${w[0]} ${w[1]}` : w[0];
};
const personName = (id: string) => people.find((p) => p.id === id)?.name ?? 'دون مسؤول';

/** local calendar date; the UTC date is a day behind between 00:00 and 03:00 in Riyadh */
function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const columns: { id: Status; label: string }[] = [
  { id: 'todo', label: 'للتنفيذ' },
  { id: 'doing', label: 'قيد العمل' },
  { id: 'review', label: 'للمراجعة' },
  { id: 'done', label: 'منجزة' },
];
const statusLabel = (st: Status) => columns.find((c) => c.id === st)?.label ?? '';

function seed(): Task[] {
  const t = todayIso();
  const make = (n: number, id: string, title: string, status: Status, assignee: string, from: number, to: number, more: Partial<Task> = {}): Task => ({
    id,
    ref: `DB-${n}`,
    sample: true,
    title,
    status,
    assignee,
    start: addDays(t, from),
    due: addDays(t, to),
    priority: 'normal',
    focus: false,
    deps: [],
    subs: [],
    notes: [],
    ...more,
  });
  const sub = (id: string, title: string, done = false): Sub => ({ id, title, done });
  const note = (id: string, by: string, ago: number, text: string): Note => ({ id, by, text, at: addDays(t, -ago) });
  return [
    make(97, 't1', 'مكالمات مع 7 عملاء تركوا السلة', 'done', 'p1', -23, -16, { subs: [sub('a', 'سحب أرقامهم من طلبات سلة', true), sub('b', 'تلخيص المكالمات', true)] }),
    make(104, 't2', 'تصميم رحلة الدفع الجديدة', 'review', 'p3', -12, 1, {
      priority: 'high',
      deps: ['t1'],
      subs: [sub('a', 'مخطط الخطوات', true), sub('b', 'حالات الخطأ', true), sub('c', 'نسخة الجوال')],
      notes: [note('n1', 'p1', 3, 'ضريبة 15% لازم تظهر قبل زر التأكيد'), note('n2', 'p3', 2, 'عدلتها. باقي شاشة الجوال، أرفعها بكرة')],
    }),
    make(105, 't3', 'السلة: الكوبون لا ينقص من الإجمالي 1,284.50 ر.س', 'doing', 'p2', -9, -6, {
      priority: 'high',
      deps: ['t2'],
      subs: [sub('a', 'إعادة إنتاج الخطأ', true), sub('b', 'حساب الخصم قبل الضريبة'), sub('c', 'اختبار كوبونين')],
      notes: [note('n3', 'p5', 4, 'يصير مع WELCOME10 فقط، جربت غيره وتمام')],
    }),
    make(109, 't4', 'ربط مدى وApple Pay على بيئة الاختبار', 'doing', 'p4', -5, 3, {
      subs: [sub('a', 'مفاتيح الاختبار', true), sub('b', 'إشعار فشل العملية')],
      notes: [note('n4', 'p4', 1, 'mada ok. Apple Pay needs the domain file on staging.')],
    }),
    make(112, 't5', 'اختبار 2.4 على iPhone SE وجوالات أندرويد', 'todo', 'p5', 4, 9, { deps: ['t3', 't4'] }),
    make(113, 't6', 'رسالة واتساب عند شحن الطلب', 'todo', 'p1', 0, 0, { focus: true }),
    make(115, 't7', 'صفحة المنتج تفتح في 4.8 ثانية على 4G', 'todo', 'p2', 1, 7),
    make(118, 't8', 'اعتماد 18,750 ر.س لإعلانات سناب', 'doing', 'p1', -4, 2, { priority: 'high' }),
    make(121, 't9', '6 أيقونات لحالات الشحن', 'todo', 'p3', 2, 5),
    make(122, 't12', 'صور 14 منتج بخلفية موحدة', 'todo', 'p3', 5, 12),
    make(124, 't13', 'شاشة تتبع الطلب على الجوال', 'todo', 'p3', 6, 17),
    make(126, 't10', 'أرقام مبيعات الأسبوع لإدارة الرياض', 'todo', 'p1', 3, 3),
    make(131, 't11', 'رد جاهز للعميل: خصم المبلغ ولم يظهر الطلب (أم فهد، الطلب #30917)', 'todo', '', 4, 10, {
      notes: [note('n5', 'p1', 0, 'اتصلت مرتين اليوم')],
    }),
  ];
}

interface Plan {
  seededOn: string;
  release: string;
  tasks: Task[];
}
const newPlan = (): Plan => ({ seededOn: todayIso(), release: addDays(todayIso(), 11), tasks: seed() });
/** move sample dates forward so an old visit does not freeze them */
function rollPlan(plan: Plan): Plan {
  const today = todayIso();
  const n = daysBetween(plan.seededOn, today);
  if (!n) return plan;
  const tasks = plan.tasks.map((t) => (t.sample ? { ...t, start: addDays(t.start, n), due: addDays(t.due, n), notes: t.notes.map((o) => ({ ...o, at: addDays(o.at, n) })) } : t));
  return { seededOn: today, release: tasks.some((t) => t.sample) ? addDays(plan.release, n) : plan.release, tasks };
}
const nextRef = (list: Task[]) => `DB-${list.reduce((m, t) => Math.max(m, Number(t.ref.slice(3)) || 0), 130) + 1}`;
const blank = (title: string, assignee: string, due: string, ref: string): Task => ({
  id: `t-${uid()}`,
  ref,
  title,
  status: 'todo',
  assignee,
  start: todayIso(),
  due,
  priority: 'normal',
  focus: false,
  deps: [],
  subs: [],
  notes: [],
});

const defaultLimits: Record<Status, number> = { todo: 8, doing: 3, review: 2, done: 0 };

const clashes = (task: Task, all: Task[]) =>
  task.status === 'done' ? [] : all.filter((d) => task.deps.includes(d.id) && d.status !== 'done' && task.start < d.due);

const shortDay = (iso: string) => gDate(iso, { day: 'numeric', month: 'short' });
function dueLabel(task: Task) {
  const diff = daysBetween(todayIso(), task.due);
  if (task.status !== 'done' && diff < 0) return `متأخرة ${arCount(-diff, 'يوماً', 'يومين', 'أيام', 'يوماً')}`;
  if (diff === 0) return 'اليوم';
  if (diff === 1) return 'غداً';
  return shortDay(task.due);
}
const isLate = (task: Task) => task.status !== 'done' && task.due < todayIso();

/* ───────── قراءة الإضافة السريعة ───────── */
const fold = (w: string) => w.replace(/[\u064B-\u065F\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه');
const weekdays = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'].map(fold);

function parseQuick(raw: string) {
  let offset: number | null = null;
  let assignee = '';
  let unknown = '';
  const words = raw.trim().split(/\s+/).filter(Boolean);
  const rest: string[] = [];
  const key = (name: string) => fold(name).replace(/\s+/g, '');
  for (let i = 0; i < words.length; i++) {
    const w = fold(words[i]);
    const day = weekdays.indexOf(w);
    if (w === 'بعد' && fold(words[i + 1] ?? '') === 'غد') {
      offset = 2;
      i++;
    } else if (w === 'غدا') offset = 1;
    else if (w === 'اليوم') offset = 0;
    else if (day >= 0) {
      offset = (day - new Date().getDay() + 7) % 7 || 7;
      if (rest[rest.length - 1] === 'يوم') rest.pop();
    } else if (w.startsWith('@')) {
      const two = key(w.slice(1) + (words[i + 1] ?? ''));
      const pair = people.find((p) => key(firstName(p.name)) === two);
      const found = pair ?? people.find((p) => key(firstName(p.name)) === w.slice(1));
      if (pair && key(w.slice(1)) !== two) i++;
      if (found) assignee = found.id;
      else unknown = words[i];
    } else rest.push(words[i]);
  }
  return { title: rest.join(' '), offset, assignee, unknown };
}

/* ───────── عقد الصفحات ───────── */
const pages = ['board', 'timeline', 'task', 'my', 'team'] as const;
type Page = (typeof pages)[number];
const navItems: { id: Page; label: string; icon: IconName }[] = [
  { id: 'board', label: 'اللوحة', icon: 'grid' },
  { id: 'timeline', label: 'الجدول الزمني', icon: 'sliders' },
  { id: 'my', label: 'تركيزي', icon: 'star' },
  { id: 'team', label: 'الفريق', icon: 'users' },
];
const pageTitle: Record<Page, string> = { board: 'اللوحة', timeline: 'الجدول الزمني', task: 'المهمة', my: 'تركيزي', team: 'الفريق' };

interface Api {
  tasks: Task[];
  /** `change` may be a function of the latest task, for writes made after a delay */
  patch: (id: string, change: Partial<Task> | ((task: Task) => Partial<Task>), message?: string) => void;
  add: (task: Task) => void;
  notify: (text: string) => void;
  remove: (id: string) => void;
  href: (p: Page, param?: string) => string;
  go: (p: Page, param?: string) => void;
}

function TaskLink({ api, task, className, children }: { api: Api; task: Task; className?: string; children?: ReactNode }) {
  return (
    <Link to={api.href('task', task.id)} go={() => api.go('task', task.id)} className={className ?? x.taskLink}>
      {children ?? task.title}
    </Link>
  );
}

/** empty and not-found states: a plain ruled line with an optional way out */
function Blank({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className={x.blank}>
      <p>{title}</p>
      {action}
    </div>
  );
}

/** local dialog: flat scrim, scrolls when the form is taller than the screen */
function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>('input, select, textarea, button')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close.current();
      } else if (ref.current) trapTab(e, ref.current);
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      previous?.focus?.();
    };
  }, []);
  return (
    <div className={x.scrim} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={x.dialog} role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        <h3>{title}</h3>
        {children}
      </div>
    </div>
  );
}

function QuickAdd({ api }: { api: Api }) {
  const [raw, setRaw] = useState('');
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const parsed = parseQuick(raw);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (parsed.unknown) return setError(`لا يوجد عضو باسم ${parsed.unknown.slice(1) || 'فارغ'}. الأسماء المتاحة: ${people.map((p) => firstName(p.name)).join('، ')}.`);
    if (parsed.title.length < 3) return setError('اكتب عنواناً من ثلاثة أحرف على الأقل.');
    run(() => {
      const today = todayIso();
      api.add(blank(parsed.title, parsed.assignee || ME, addDays(today, parsed.offset ?? 3), nextRef(api.tasks)));
      setRaw('');
    }, 350);
  };
  return (
    <form className={x.quick} onSubmit={submit} noValidate>
      <div className={x.quickRow}>
        <input
          className={x.quickInput}
          value={raw}
          onChange={(e) => {
            setRaw(e.target.value);
            setError('');
          }}
          placeholder="مثل: تعديل زر الدفع الخميس @خالد"
          aria-label="إضافة مهمة سريعة"
          aria-invalid={!!error}
          aria-describedby="injaz-quick-hint"
        />
        <button type="submit" className={x.quickBtn} disabled={pending || !raw.trim()}>
          {pending ? 'جارٍ الإضافة' : 'أضف'}
        </button>
      </div>
      <p id="injaz-quick-hint" className={error ? x.err : x.hint} aria-live="polite">
        {error ||
          (raw.trim() ? (
            <>
              <span>الاستحقاق: {shortDay(addDays(todayIso(), parsed.offset ?? 3))}</span>
              <span>المسؤول: {parsed.unknown ? 'غير معروف' : personName(parsed.assignee || ME)}</span>
            </>
          ) : (
            'غداً أو الخميس للموعد، @الاسم للإسناد'
          ))}
      </p>
    </form>
  );
}

/* ───────── اللوحة ───────── */
interface Drag {
  id: string;
  x0: number;
  y0: number;
  dx: number;
  dy: number;
  over: Status | null;
}

function Board({ api, title, limits, setLimit, addMany }: { api: Api; title: string; limits: Record<Status, number>; setLimit: (s: Status, n: number) => void; addMany: (lines: string) => void }) {
  const [bulk, setBulk] = useState('');
  const [who, setWho] = useState('');
  const [query, setQuery] = useState('');
  const [drag, setDrag] = useState<Drag | null>(null);
  const cols = useRef<Partial<Record<Status, HTMLElement | null>>>({});
  const live = useRef<Drag | null>(null);
  const apiRef = useRef(api);
  apiRef.current = api;
  const dragging = !!drag;

  useEffect(() => {
    if (!dragging) return;
    const at = (px: number, py: number) =>
      columns.find((c) => {
        const r = cols.current[c.id]?.getBoundingClientRect();
        return r && px >= r.left && px <= r.right && py >= r.top && py <= r.bottom;
      })?.id ?? null;
    const move = (e: globalThis.PointerEvent) => {
      const d = live.current;
      if (!d) return;
      live.current = { ...d, dx: e.clientX - d.x0, dy: e.clientY - d.y0, over: at(e.clientX, e.clientY) };
      setDrag(live.current);
    };
    const end = (e: globalThis.PointerEvent) => {
      const d = live.current;
      live.current = null;
      setDrag(null);
      const to = at(e.clientX, e.clientY);
      const task = apiRef.current.tasks.find((t) => t.id === d?.id);
      if (e.type === 'pointerup' && task && to && to !== task.status) apiRef.current.patch(task.id, { status: to }, `نُقلت «${task.title}» إلى عمود «${statusLabel(to)}»`);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
    };
  }, [dragging]);

  const start = (e: RPointerEvent<HTMLElement>, id: string) => {
    const target = e.target as HTMLElement;
    if (e.button !== 0 || target.closest('a, select, button')) return;
    if (e.pointerType !== 'mouse' && !target.closest('[data-grip]')) return;
    e.preventDefault();
    live.current = { id, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0, over: null };
    setDrag(live.current);
  };

  const shown = api.tasks.filter((t) => (!who || t.assignee === who) && fold(`${t.ref} ${t.title}`.toLowerCase()).includes(fold(query.trim().toLowerCase())));
  const filtered = !!who || !!query.trim();
  const clear = () => {
    setWho('');
    setQuery('');
  };

  const copyReport = () => {
    const today = todayIso();
    const block = (label: string, list: Task[]) => (list.length ? [`*${label}*`, ...list.map((t) => `${t.ref} ${t.title} · ${personName(t.assignee)} · ${shortDay(t.due)}`), ''] : []);
    const open = (st: Status) => api.tasks.filter((t) => t.status === st && !isLate(t));
    const text = [
      title,
      shortDay(today),
      '',
      ...block('المتأخر', api.tasks.filter(isLate)),
      ...block('قيد العمل', open('doing')),
      ...block('للمراجعة', open('review')),
      ...block('أُنجز', api.tasks.filter((t) => t.status === 'done')),
    ].join('\n');
    navigator.clipboard?.writeText(text).then(
      () => api.notify('نُسخ'),
      () => api.notify('تعذر النسخ من هذا المتصفح'),
    );
  };
  const exportCsv = () => {
    // a leading quote stops spreadsheets from reading a title as a formula
    const cell = (v: string) => `"${v.replace(/^([=+@-])/, "'$1").replace(/"/g, '""')}"`;
    const rows = [
      ['المرجع', 'العنوان', 'العمود', 'المسؤول', 'البدء', 'الاستحقاق', 'الأولوية', 'الخطوات', 'معلّقة على'],
      ...api.tasks.map((t) => [
        t.ref,
        t.title,
        statusLabel(t.status),
        personName(t.assignee),
        t.start,
        t.due,
        t.priority === 'high' ? 'عاجلة' : 'عادية',
        `${t.subs.filter((u) => u.done).length}/${t.subs.length}`,
        api.tasks.filter((d) => t.deps.includes(d.id)).map((d) => d.ref).join(' '),
      ]),
    ];
    const url = URL.createObjectURL(new Blob(['\uFEFF' + rows.map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `injaz-${todayIso()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <div className={x.head}>
        <h1>{title}</h1>
        <div className={x.exports}>
          <button type="button" className={x.btn} onClick={copyReport}>
            انسخ تقرير الأسبوع
          </button>
          <button type="button" className={x.textLink} onClick={exportCsv}>
            تصدير CSV
          </button>
        </div>
        <div className={x.filters}>
          <input className={x.input} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="عنوان أو DB-104" aria-label="ابحث بالعنوان أو المرجع" />
          <select className={x.input} value={who} onChange={(e) => setWho(e.target.value)} aria-label="تصفية حسب المسؤول">
            <option value="">كل الفريق</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      </div>
      <QuickAdd api={api} />
      {!api.tasks.length && (
        <form
          className={x.bulk}
          onSubmit={(e) => {
            e.preventDefault();
            addMany(bulk);
          }}
        >
          <label className={x.field}>
            <span>مهمة في كل سطر</span>
            <textarea className={x.input} rows={5} value={bulk} onChange={(e) => setBulk(e.target.value)} placeholder={'تعديل صفحة الدفع الخميس\nالرد على طلبات الإرجاع غداً'} />
          </label>
          <button type="submit" className={x.btnPrimary} disabled={!bulk.trim()}>
            أضف الكل
          </button>
        </form>
      )}
      {filtered && !shown.length ? (
        <Blank
          title="لا مهام مطابقة"
          action={
            <button type="button" className={x.btn} onClick={clear}>
              مسح التصفية
            </button>
          }
        />
      ) : (
        <div className={x.board}>
          {columns.map((c) => {
            const list = shown.filter((t) => t.status === c.id);
            const total = api.tasks.filter((t) => t.status === c.id).length;
            const limit = limits[c.id];
            const over = limit > 0 && total > limit;
            return (
              <section
                key={c.id}
                ref={(el) => {
                  cols.current[c.id] = el;
                }}
                className={`${x.column} ${drag?.over === c.id ? x.columnOver : ''} ${over ? x.columnFull : ''}`}
                aria-label={c.label}
              >
                <header className={x.colHead}>
                  <h2>{c.label}</h2>
                  <strong className={`${x.count} ${over ? x.over : ''}`} aria-label={limit ? `${total} من ${limit} في العمل` : undefined}>
                    <bdi>{filtered ? `${list.length} من ${total}` : limit ? `${total}/${limit}` : total}</bdi>
                  </strong>
                  {limit > 0 && (
                    <span className={x.wip}>
                      <button type="button" className={x.iconBtn} onClick={() => setLimit(c.id, Math.max(1, limit - 1))} disabled={limit <= 1} aria-label={`إنقاص حد ${c.label}`}>
                        <Icon name="minus" size={14} />
                      </button>
                      <button type="button" className={x.iconBtn} onClick={() => setLimit(c.id, Math.min(12, limit + 1))} disabled={limit >= 12} aria-label={`زيادة حد ${c.label}`}>
                        <Icon name="plus" size={14} />
                      </button>
                    </span>
                  )}
                </header>
                {over && <p className={x.fullNote}>فوق حد العمل</p>}
                <ul className={x.cards}>
                  {list.map((t) => {
                    const moving = drag?.id === t.id;
                    const blocked = clashes(t, api.tasks).length > 0;
                    return (
                      <li
                        key={t.id}
                        className={`${x.card} ${moving ? x.cardMoving : ''}`}
                        style={moving ? { transform: `translate(${drag.dx}px, ${drag.dy}px)` } : undefined}
                        onPointerDown={(e) => start(e, t.id)}
                      >
                        <div className={x.cardTop}>
                          <span className={x.ref} dir="ltr">{t.ref}</span>
                          <TaskLink api={api} task={t} />
                          <span className={x.grip} data-grip aria-hidden="true">
                            <i />
                          </span>
                        </div>
                        <div className={x.meta}>
                          {t.priority === 'high' && <span className={x.high}>عاجل</span>}
                          <span className={isLate(t) ? x.late : ''}>{dueLabel(t)}</span>
                          {t.subs.length > 0 && (
                            <bdi className={x.mono}>
                              {t.subs.filter((u) => u.done).length}/{t.subs.length}
                            </bdi>
                          )}
                          {blocked && <span className={x.late}>تعارض تواريخ</span>}
                        </div>
                        <div className={x.cardFoot}>
                          <span className={x.ownerName}>{t.assignee ? firstName(personName(t.assignee)) : 'دون مسؤول'}</span>
                          <select
                            className={x.moveSelect}
                            value={t.status}
                            aria-label={`نقل «${t.title}» إلى عمود`}
                            onChange={(e) => api.patch(t.id, { status: e.target.value as Status }, `نُقلت «${t.title}» إلى عمود «${statusLabel(e.target.value as Status)}»`)}
                          >
                            {columns.map((o) => (
                              <option key={o.id} value={o.id}>
                                {o.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </li>
                    );
                  })}
                </ul>
                {!list.length && <p className={x.colEmpty}>فارغ</p>}
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}

/* ───────── الجدول الزمني ───────── */
const DAY = 36;
/** nominal row height of the link layer; CSS stretches it to the real --row */
const ROW = 36;
const ELBOW = 7;
type Edge = 'move' | 'start' | 'due';
interface Stretch {
  id: string;
  edge: Edge;
  x0: number;
  delta: number;
}

function shift(task: Task, edge: Edge, delta: number): Pick<Task, 'start' | 'due'> {
  let start = edge === 'due' ? task.start : addDays(task.start, delta);
  let due = edge === 'start' ? task.due : addDays(task.due, delta);
  if (start > due) {
    if (edge === 'start') start = due;
    else due = start;
  }
  return { start, due };
}

function Timeline({ api }: { api: Api }) {
  const [picked, setPicked] = useState('');
  const [stretch, setStretch] = useState<Stretch | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const today = todayIso();
  const rows = [...api.tasks].sort((a, b) => a.start.localeCompare(b.start));
  const first = addDays(rows.reduce((m, t) => (t.start < m ? t.start : m), today), -2);
  const last = addDays(rows.reduce((m, t) => (t.due > m ? t.due : m), today), 4);
  const days = Array.from({ length: daysBetween(first, last) + 1 }, (_, i) => addDays(first, i));
  const todayAt = daysBetween(first, today);
  const selected = api.tasks.find((t) => t.id === picked) ?? rows.find((t) => t.status !== 'done');
  const warnings = rows.flatMap((t) => clashes(t, api.tasks).map((dep) => ({ task: t, dep })));
  const viewOf = (t: Task) => (stretch?.id === t.id ? shift(t, stretch.edge, stretch.delta) : t);
  const width = days.length * DAY;
  // precedence links: distances are measured from the inline start (the right edge)
  const links = rows.flatMap((task, to) =>
    task.deps.flatMap((id) => {
      const from = rows.findIndex((o) => o.id === id);
      if (from < 0) return [];
      const end = (daysBetween(first, viewOf(rows[from]).due) + 1) * DAY;
      const begin = daysBetween(first, viewOf(task).start) * DAY;
      const y1 = from * ROW + ROW / 2;
      const y2 = to * ROW + ROW / 2;
      const px = (v: number) => width - v;
      const path =
        begin >= end + ELBOW * 2
          ? `M${px(end)} ${y1}H${px(end + ELBOW)}V${y2}H${px(begin)}`
          : `M${px(end)} ${y1}H${px(end + ELBOW)}V${to > from ? to * ROW : (to + 1) * ROW}H${px(begin - ELBOW * 2)}V${y2}H${px(begin)}`;
      const clash = clashes(task, api.tasks).some((d) => d.id === id);
      return [{ key: `${id}-${task.id}`, path, begin, to, clash }];
    }),
  );

  useEffect(() => {
    scroller.current?.scrollTo({ left: -Math.max(0, (todayAt - 3) * DAY) });
    // يُضبط الموضع مرة واحدة عند فتح الصفحة
  }, []);

  const apply = (task: Task, edge: Edge, delta: number) => {
    const next = shift(task, edge, delta);
    if (next.start === task.start && next.due === task.due) return;
    api.patch(task.id, next, `تغيرت تواريخ «${task.title}»`);
  };
  const down = (e: RPointerEvent<HTMLElement>, id: string, edge: Edge) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setPicked(id);
    setStretch({ id, edge, x0: e.clientX, delta: 0 });
  };
  const move = (e: RPointerEvent) => {
    if (stretch) setStretch({ ...stretch, delta: Math.round((stretch.x0 - e.clientX) / DAY) });
  };
  const up = () => {
    const task = api.tasks.find((t) => t.id === stretch?.id);
    if (task && stretch?.delta) apply(task, stretch.edge, stretch.delta);
    setStretch(null);
  };

  const stepper = (task: Task, edge: 'start' | 'due', label: string) => (
    <div className={x.stepper} role="group" aria-label={label}>
      <span>
        {label}: <b>{shortDay(task[edge])}</b>
      </span>
      <button type="button" className={x.btn} onClick={() => apply(task, edge, -1)} disabled={edge === 'due' && task.due <= task.start}>
        قدّم يوماً
      </button>
      <button type="button" className={x.btn} onClick={() => apply(task, edge, 1)} disabled={edge === 'start' && task.start >= task.due}>
        أخّر يوماً
      </button>
    </div>
  );

  return (
    <>
      <div className={x.head}>
        <h1>الجدول الزمني</h1>
      </div>
      {!rows.length && <Blank title="لا مهام على الجدول" />}
      {selected && (
        <div className={x.editor}>
          <label className={x.field}>
            <span>المهمة المحددة</span>
            <select className={x.input} value={selected.id} onChange={(e) => setPicked(e.target.value)}>
              {rows.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
          </label>
          {stepper(selected, 'start', 'البدء')}
          {stepper(selected, 'due', 'الانتهاء')}
          <TaskLink api={api} task={selected} className={x.open}>
            فتح التفاصيل
          </TaskLink>
        </div>
      )}
      {rows.length > 0 && (
        <div className={x.gantt} ref={scroller}>
          <div className={x.ganttInner}>
            <div className={x.gRow}>
              <div className={`${x.gName} ${x.gCorner}`}>المهمة</div>
              <div className={x.scale} style={{ width: days.length * DAY }}>
                {days.map((d) => (
                  <span key={d} className={d === today ? x.scaleToday : ''}>
                    <b>{Number(d.slice(8))}</b>
                    <small>{gDate(d, { weekday: 'narrow' })}</small>
                  </span>
                ))}
              </div>
            </div>
            <div className={x.gBody}>
            {rows.map((t) => {
              const view = viewOf(t);
              const left = daysBetween(first, view.start) * DAY;
              const span = (daysBetween(view.start, view.due) + 1) * DAY;
              const clash = clashes(t, api.tasks).length > 0;
              return (
                <div key={t.id} className={`${x.gRow} ${selected?.id === t.id ? x.gPicked : ''}`}>
                  <button type="button" className={x.gName} onClick={() => setPicked(t.id)} aria-pressed={selected?.id === t.id}>
                    <span dir="rtl">
                      {clash && <Icon name="alert" size={14} />} {t.title}
                    </span>
                  </button>
                  <div className={x.track} style={{ width }}>
                    <i className={x.todayLine} style={{ insetInlineStart: todayAt * DAY + DAY / 2 }} />
                    <div
                      className={`${x.bar} ${t.status === 'done' ? x.barDone : ''} ${clash ? x.barClash : ''}`}
                      style={{ insetInlineStart: left, width: span }}
                      role="img"
                      aria-label={`${t.title}: من ${shortDay(view.start)} إلى ${shortDay(view.due)}، ${statusLabel(t.status)}${clash ? '، يوجد تعارض' : ''}`}
                      onPointerDown={(e) => down(e, t.id, 'move')}
                      onPointerMove={move}
                      onPointerUp={up}
                      onPointerCancel={() => setStretch(null)}
                    >
                      <span className={x.handle} onPointerDown={(e) => down(e, t.id, 'start')} />
                      <span className={x.barText} dir="rtl">
                        {t.status === 'done' ? 'منجزة' : t.assignee ? firstName(personName(t.assignee)) : 'دون مسؤول'}
                      </span>
                      <span className={`${x.handle} ${x.handleEnd}`} onPointerDown={(e) => down(e, t.id, 'due')} />
                    </div>
                  </div>
                </div>
              );
            })}
              <div className={x.links} style={{ width, height: `calc(var(--row) * ${rows.length})` }} aria-hidden="true">
                <svg viewBox={`0 0 ${width} ${rows.length * ROW}`} preserveAspectRatio="none">
                  {links.map((l) => (
                    <path key={l.key} d={l.path} className={l.clash ? x.linkBad : ''} />
                  ))}
                </svg>
                {links.map((l) => (
                  <i key={l.key} className={`${x.arrow} ${l.clash ? x.arrowBad : ''}`} style={{ insetInlineStart: l.begin - 5, top: `calc(var(--row) * ${l.to + 0.5})` }} />
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
      {warnings.length > 0 && (
        <ul className={x.warnings}>
          {warnings.map(({ task, dep }) => (
            <li key={`${task.id}-${dep.id}`}>
              <span>
                «{task.title}» تبدأ قبل انتهاء «{dep.title}» المقرر في {shortDay(dep.due)}.
              </span>
              <button type="button" className={x.btn} onClick={() => apply(task, 'move', daysBetween(task.start, dep.due))}>
                أخّر البدء
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/* ───────── صفحة المهمة ───────── */
function TaskForm({ api, task }: { api: Api; task: Task }) {
  const [draft, setDraft] = useState({ title: task.title, status: task.status, assignee: task.assignee, priority: task.priority, start: task.start, due: task.due });
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const set = <K extends keyof typeof draft>(key: K, value: (typeof draft)[K]) => setDraft((d) => ({ ...d, [key]: value }));
  const titleError = draft.title.trim().length < 3 ? 'العنوان ثلاثة أحرف على الأقل.' : '';
  const dateError = !draft.start || !draft.due ? 'حدّد تاريخ البدء والانتهاء.' : draft.due < draft.start ? 'تاريخ الانتهاء قبل تاريخ البدء.' : '';
  const dirty = (Object.keys(draft) as (keyof typeof draft)[]).some((k) => draft[k] !== task[k]);
  const leaving = useRef({ api, draft, valid: !titleError && !dateError });
  leaving.current = { api, draft, valid: !titleError && !dateError };
  const initial = useRef(draft);
  useEffect(
    () => () => {
      const { api: latest, draft: d, valid } = leaving.current;
      if (!valid) return;
      const next = { ...d, title: d.title.trim() };
      const edited = (Object.keys(d) as (keyof typeof d)[]).filter((k) => d[k] !== initial.current[k]);
      if (edited.length) latest.patch(task.id, (now) => Object.fromEntries(edited.filter((k) => now[k] !== next[k]).map((k) => [k, next[k]])), 'حُفظت التعديلات');
    },
    [task.id],
  );
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (titleError || dateError) return;
    run(() => api.patch(task.id, { ...draft, title: draft.title.trim() }, 'حُفظت التعديلات'), 500);
  };
  return (
    <form className={x.sheet} onSubmit={submit} noValidate>
      <label className={x.field}>
        <span>العنوان</span>
        <input className={`${x.input} ${x.titleInput}`} value={draft.title} onChange={(e) => set('title', e.target.value)} aria-invalid={tried && !!titleError} />
        {tried && titleError && <em className={x.err}>{titleError}</em>}
      </label>
      <div className={x.sheetGrid}>
        <label className={x.field}>
          <span>المسؤول</span>
          <select className={x.input} value={draft.assignee} onChange={(e) => set('assignee', e.target.value)}>
            <option value="">دون مسؤول</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label className={x.field}>
          <span>العمود</span>
          <select className={x.input} value={draft.status} onChange={(e) => set('status', e.target.value as Status)}>
            {columns.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
        <label className={x.field}>
          <span>الأولوية</span>
          <select className={x.input} value={draft.priority} onChange={(e) => set('priority', e.target.value as Priority)}>
            <option value="normal">عادية</option>
            <option value="high">عاجلة</option>
          </select>
        </label>
        <label className={x.field}>
          <span>البدء</span>
          <input type="date" className={x.input} value={draft.start} onChange={(e) => set('start', e.target.value)} />
        </label>
        <label className={x.field}>
          <span>الانتهاء</span>
          <input type="date" className={x.input} value={draft.due} onChange={(e) => set('due', e.target.value)} aria-invalid={!!dateError} />
        </label>
      </div>
      {dateError && <p className={x.err}>{dateError}</p>}
      <button type="submit" className={x.btnPrimary} disabled={pending || !dirty}>
        {pending ? 'جارٍ الحفظ' : 'حفظ التعديلات'}
      </button>
    </form>
  );
}

/** حقل بزر إضافة، للمهام الفرعية والتعليقات */
function AddLine({ label, button, onAdd }: { label: string; button: string; onAdd: (text: string) => void }) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  return (
    <form
      className={x.addLine}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim().length < 2) return setError('اكتب حرفين على الأقل.');
        run(() => {
          onAdd(text.trim());
          setText('');
        }, 350);
      }}
    >
      <input
        className={x.input}
        value={text}
        placeholder={label}
        aria-label={label}
        aria-invalid={!!error}
        onChange={(e) => {
          setText(e.target.value);
          setError('');
        }}
      />
      <button type="submit" className={x.btn} disabled={pending}>
        {pending ? 'لحظة' : button}
      </button>
      {error && <em className={x.err}>{error}</em>}
    </form>
  );
}

function TaskPage({ api, id }: { api: Api; id: string }) {
  const [confirm, setConfirm] = useState(false);
  const task = api.tasks.find((t) => t.id === id);
  const back = (
    <Link to={api.href('board')} go={() => api.go('board')} className={x.back}>
      <Icon name="arrowR" size={16} /> العودة إلى اللوحة
    </Link>
  );
  if (!id)
    return (
      <>
        <div className={x.head}>
          <h1>اختر مهمة</h1>
        </div>
        {api.tasks.length ? (
          <ul className={x.picker}>
            {api.tasks.map((t) => (
              <li key={t.id}>
                <TaskLink api={api} task={t} />
                <span>{statusLabel(t.status)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <Blank title="لا مهام" action={back} />
        )}
      </>
    );
  if (!task)
    return (
      <>
        <h1 className={x.notFound}>المهمة غير موجودة</h1>
        <Blank title="قد تكون حُذفت" action={back} />
      </>
    );

  const done = task.subs.filter((u) => u.done).length;
  const deps = api.tasks.filter((t) => task.deps.includes(t.id));
  // يُستبعد ما يصنع حلقة: كل مهمة تعتمد على هذه المهمة بشكل مباشر أو غير مباشر
  const reaches = (t: Task, seen: string[] = []): boolean =>
    t.deps.includes(task.id) || t.deps.some((d) => !seen.includes(d) && api.tasks.some((o) => o.id === d && reaches(o, [...seen, d])));
  const options = api.tasks.filter((t) => t.id !== task.id && !task.deps.includes(t.id) && !reaches(t));
  const problems = clashes(task, api.tasks);

  return (
    <>
      {back}
      <div className={x.head}>
        <span className={x.ref} dir="ltr">{task.ref}</span>
        <h1>{task.title}</h1>
        <p>
          {statusLabel(task.status)} · {personName(task.assignee)} · {dueLabel(task)}
        </p>
      </div>
      {problems.map((d) => (
        <p key={d.id} className={x.clashNote} role="alert">
          <Icon name="alert" size={16} /> تبدأ في {shortDay(task.start)} قبل انتهاء «{d.title}» في {shortDay(d.due)}.
          <button type="button" className={x.btn} onClick={() => api.patch(task.id, shift(task, 'move', daysBetween(task.start, d.due)), 'أُخّر موعد البدء')}>
            أخّر البدء
          </button>
        </p>
      ))}
      <div className={x.taskGrid}>
        <div className={x.col}>
          <TaskForm key={`${task.id}|${task.title}|${task.status}|${task.assignee}|${task.priority}|${task.start}|${task.due}`} api={api} task={task} />
          <section className={x.section}>
            <h2>
              المهام الفرعية{' '}
              {task.subs.length > 0 && (
                <span className={x.mono}>
                  {done}/{task.subs.length}
                </span>
              )}
            </h2>
            {task.subs.length > 0 ? (
              <>
                <ul className={x.subs}>
                  {task.subs.map((u) => (
                    <li key={u.id}>
                      <label>
                        <input type="checkbox" checked={u.done} onChange={() => api.patch(task.id, { subs: task.subs.map((o) => (o.id === u.id ? { ...o, done: !o.done } : o)) })} />
                        <span className={u.done ? x.struck : ''}>{u.title}</span>
                      </label>
                      <button type="button" className={x.iconBtn} aria-label={`حذف ${u.title}`} onClick={() => api.patch(task.id, { subs: task.subs.filter((o) => o.id !== u.id) }, 'حُذفت المهمة الفرعية')}>
                        <Icon name="trash" size={16} />
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className={x.colEmpty}>لا خطوات</p>
            )}
            <AddLine label="خطوة جديدة" button="أضف خطوة" onAdd={(title) => api.patch(task.id, (t) => ({ subs: [...t.subs, { id: uid(), title, done: false }] }))} />
          </section>
        </div>
        <div className={x.col}>
          <section className={x.section}>
            <h2>معلّقة على</h2>
            {deps.length ? (
              <ul className={x.deps}>
                {deps.map((d) => (
                  <li key={d.id}>
                    <TaskLink api={api} task={d} />
                    <small>تنتهي {shortDay(d.due)}</small>
                    <button type="button" className={x.iconBtn} aria-label={`إزالة الاعتماد على ${d.title}`} onClick={() => api.patch(task.id, { deps: task.deps.filter((o) => o !== d.id) }, 'أُزيل الاعتماد')}>
                      <Icon name="x" size={16} />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={x.colEmpty}>لا شيء</p>
            )}
            <select
              className={x.input}
              value=""
              aria-label="إضافة اعتماد"
              disabled={!options.length}
              onChange={(e) => api.patch(task.id, { deps: [...task.deps, e.target.value] }, 'أُضيف الاعتماد')}
            >
              <option value="" disabled>
                أضف اعتماداً على مهمة
              </option>
              {options.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.title}
                </option>
              ))}
            </select>
          </section>
          <section className={x.section}>
            <h2>التعليقات</h2>
            {task.notes.length ? (
              <ul className={x.notes}>
                {task.notes.map((n) => (
                  <li key={n.id}>
                    <div>
                      <strong>{people.find((p) => p.id === n.by)?.name ?? 'عضو سابق'}</strong> <small>{shortDay(n.at)}</small>
                      <p>{n.text}</p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={x.colEmpty}>لا تعليقات</p>
            )}
            <AddLine label="اكتب تعليقاً" button="أرسل" onAdd={(text) => api.patch(task.id, (t) => ({ notes: [...t.notes, { id: uid(), by: ME, text, at: todayIso() }] }))} />
          </section>
          <button type="button" className={x.btnDanger} onClick={() => setConfirm(true)}>
            حذف المهمة
          </button>
        </div>
      </div>
      {confirm && (
        <Dialog title="حذف المهمة" onClose={() => setConfirm(false)}>
          <p>ستُحذف «{task.title}» مع خطواتها وتعليقاتها.</p>
          <div className={x.row}>
            <button
              type="button"
              className={x.btnDanger}
              onClick={() => {
                setConfirm(false);
                api.remove(task.id);
                api.go('board');
              }}
            >
              احذف
            </button>
            <button type="button" className={x.btn} onClick={() => setConfirm(false)}>
              إلغاء
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}

/* ───────── تركيزي ───────── */
function MyDay({ api }: { api: Api }) {
  const today = todayIso();
  const mine = api.tasks.filter((t) => t.assignee === ME);
  const open = mine.filter((t) => t.status !== 'done').sort((a, b) => a.due.localeCompare(b.due));
  const focus = open.filter((t) => t.focus);
  const rest = open.filter((t) => !t.focus);
  const groups = [
    { label: 'متأخرة', list: rest.filter((t) => t.due < today) },
    { label: 'تستحق اليوم', list: rest.filter((t) => t.due === today) },
    { label: 'لاحقاً', list: rest.filter((t) => t.due > today) },
  ].filter((g) => g.list.length);
  const finished = mine.filter((t) => t.status === 'done');

  const row = (t: Task) => (
    <li key={t.id} className={x.myRow}>
      <button type="button" className={x.tick} onClick={() => api.patch(t.id, { status: 'done', focus: false }, `أنجزت «${t.title}»`)} aria-label={`إنهاء ${t.title}`}>
        <span>
          <Icon name="check" size={14} />
        </span>
      </button>
      <div className={x.grow}>
        <TaskLink api={api} task={t} />
        <small className={isLate(t) ? x.late : ''}>
          {dueLabel(t)}، {statusLabel(t.status)}
        </small>
      </div>
      <button
        type="button"
        className={`${x.star} ${t.focus ? x.starOn : ''}`}
        aria-pressed={t.focus}
        aria-label={`تثبيت ${t.title} في تركيز اليوم`}
        disabled={!t.focus && focus.length >= 3}
        onClick={() => api.patch(t.id, { focus: !t.focus })}
      >
        <Icon name="star" size={18} />
      </button>
    </li>
  );

  return (
    <div className={x.narrow}>
      <div className={x.head}>
        <h1>تركيز اليوم</h1>
        <p>{gDate(today, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
      </div>
      <QuickAdd api={api} />
      <section className={x.focusBox} aria-label="أهم ثلاث مهام">
        <h2>
          أهم ثلاث مهام <bdi className={x.mono}>{focus.length}/3</bdi>
        </h2>
        {focus.length ? <ul>{focus.map(row)}</ul> : <p>ثبّت حتى 3 مهام بالنجمة</p>}
      </section>
      {!open.length && <Blank title="لا مهام مفتوحة لديك" />}
      {groups.map((g) => (
        <section key={g.label}>
          <h2 className={x.groupTitle}>{g.label}</h2>
          <ul className={x.myList}>{g.list.map(row)}</ul>
        </section>
      ))}
      {finished.length > 0 && (
        <details className={x.finished}>
          <summary>أنجزتها ({finished.length})</summary>
          <ul>
            {finished.map((t) => (
              <li key={t.id}>
                <TaskLink api={api} task={t} />
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

/* ───────── الفريق ───────── */
function Team({ api }: { api: Api }) {
  const today = todayIso();
  const days = Array.from({ length: 10 }, (_, i) => addDays(today, i));
  const open = api.tasks.filter((t) => t.status !== 'done');
  const loose = open.filter((t) => !t.assignee);
  const [expanded, setExpanded] = useState<string[]>(() => [ME]);
  const toggle = (id: string) => setExpanded((list) => (list.includes(id) ? list.filter((o) => o !== id) : [...list, id]));

  const assign = (t: Task) => (
    <select
      className={x.moveSelect}
      value={t.assignee}
      aria-label={`مسؤول «${t.title}»`}
      onChange={(e) => api.patch(t.id, { assignee: e.target.value }, `أُسندت «${t.title}» إلى ${personName(e.target.value)}`)}
    >
      <option value="">دون مسؤول</option>
      {people.map((p) => (
        <option key={p.id} value={p.id}>
          {firstName(p.name)}
        </option>
      ))}
    </select>
  );

  return (
    <>
      <div className={x.head}>
        <h1>حمل الفريق</h1>
      </div>
      {loose.length > 0 && (
        <section className={x.loose}>
          <h2>تنتظر مسؤولاً</h2>
          <ul>
            {loose.map((t) => (
              <li key={t.id}>
                <TaskLink api={api} task={t} />
                {assign(t)}
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className={x.tableWrap} tabIndex={0} role="region" aria-label="جدول حمل الفريق">
        <table className={x.team}>
          <thead>
            <tr>
              <th scope="col">العضو</th>
              <th scope="col">الدور</th>
              <th scope="col">الحمل / السعة</th>
              {days.map((d) => (
                <th key={d} scope="col" className={`${x.day} ${d === today ? x.dayToday : ''}`}>
                  <small>{gDate(d, { weekday: 'narrow' })}</small>
                  {Number(d.slice(8))}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {people.map((p) => {
              const list = open.filter((t) => t.assignee === p.id && t.start <= days[days.length - 1]);
              const over = list.length > p.capacity;
              const isOpen = expanded.includes(p.id);
              return (
                <Fragment key={p.id}>
                  <tr>
                    <th scope="row">
                      <button type="button" className={x.expand} aria-expanded={isOpen} onClick={() => toggle(p.id)}>
                        <Icon name={isOpen ? 'minus' : 'plus'} size={14} />
                        <span>{p.name}</span>
                      </button>
                    </th>
                    <td>{p.role}</td>
                    <td className={over ? x.over : ''}>
                      <bdi className={x.mono}>
                        {list.length}/{p.capacity}
                      </bdi>{' '}
                      {over ? 'حمل زائد' : list.length === p.capacity ? 'ممتلئ' : 'متاح'}
                    </td>
                    {days.map((d) => {
                      // المتأخرة تبقى محسوبة على اليوم
                      const n = list.filter((t) => (t.start <= d && t.due >= d) || (d === today && t.due < today)).length;
                      return (
                        <td key={d} className={x.heat} data-load={Math.min(n, 3)}>
                          {n}
                        </td>
                      );
                    })}
                  </tr>
                  {isOpen && (
                    <tr className={x.taskRow}>
                      <td colSpan={days.length + 3}>
                        {list.length ? (
                          <ul>
                            {list.map((t) => (
                              <li key={t.id}>
                                <TaskLink api={api} task={t} />
                                <small className={isLate(t) ? x.late : ''}>{dueLabel(t)}</small>
                                {assign(t)}
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className={x.colEmpty}>لا مهام</p>
                        )}
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

/* ───────── لوحة الأوامر ───────── */
function Palette({ api, onClose }: { api: Api; onClose: () => void }) {
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const list = useRef<HTMLUListElement>(null);
  const q = fold(query.trim());
  const results: { key: string; label: string; hint: string; icon: IconName; open: () => void }[] = [
    ...navItems.map((n) => ({ key: n.id, label: n.label, hint: 'صفحة', icon: n.icon, open: () => api.go(n.id) })),
    ...api.tasks.map((t) => ({ key: t.id, label: `${t.ref} ${t.title}`, hint: statusLabel(t.status), icon: 'doc' as IconName, open: () => api.go('task', t.id) })),
  ].filter((r) => fold(r.label.toLowerCase()).includes(q.toLowerCase()));
  const active = Math.min(index, results.length - 1);

  useEffect(() => {
    list.current?.children[active]?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const pick = (i: number) => {
    results[i]?.open();
    onClose();
  };
  return (
    <Dialog title="الانتقال السريع" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          pick(active);
        }}
      >
        <input
          className={x.input}
          value={query}
          placeholder="اسم صفحة أو مهمة"
          aria-label="ابحث عن صفحة أو مهمة"
          onChange={(e) => {
            setQuery(e.target.value);
            setIndex(0);
          }}
          onKeyDown={(e) => {
            if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
            e.preventDefault();
            const step = e.key === 'ArrowDown' ? 1 : -1;
            setIndex((active + step + results.length) % Math.max(1, results.length));
          }}
        />
      </form>
      {results.length ? (
        <ul className={x.results} ref={list}>
          {results.map((r, i) => (
            <li key={r.key}>
              <button type="button" className={i === active ? x.resultOn : ''} aria-current={i === active || undefined} onClick={() => pick(i)}>
                <Icon name={r.icon} size={18} />
                <span className={x.grow}>{r.label}</span>
                <small>{r.hint}</small>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className={x.noResults}>
          <p>لا شيء يطابق «{query}».</p>
          <button type="button" className={x.btn} onClick={() => setQuery('')}>
            مسح البحث
          </button>
        </div>
      )}
    </Dialog>
  );
}

/* ───────── فريقي ومشروعي ───────── */
function Setup({ team, release, onSave, onClose }: { team: Team; release: string; onSave: (team: Team, release: string) => void; onClose: () => void }) {
  const [draft, setDraft] = useState(team);
  const [date, setDate] = useState(release);
  const [error, setError] = useState('');
  const member = (id: string, change: Partial<Person>) => setDraft((d) => ({ ...d, members: d.members.map((m) => (m.id === id ? { ...m, ...change } : m)) }));
  return (
    <Dialog title="فريقي ومشروعي" onClose={onClose}>
      <form
        className={x.setup}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (!draft.project.trim() || !date || draft.members.some((m) => !m.name.trim())) return setError('اكتب اسم المشروع والموعد وأسماء الأعضاء');
          onSave({ ...draft, project: draft.project.trim(), members: draft.members.map((m) => ({ ...m, name: m.name.trim() })) }, date);
        }}
      >
        <label className={x.field}>
          <span>المشروع</span>
          <input className={x.input} value={draft.project} onChange={(e) => setDraft({ ...draft, project: e.target.value })} />
        </label>
        <label className={x.field}>
          <span>موعد الإطلاق</span>
          <input type="date" className={x.input} value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        {draft.members.map((m, i) => (
          <fieldset key={m.id} className={x.memberEdit}>
            <legend>عضو {i + 1}</legend>
            <input className={x.input} value={m.name} aria-label="الاسم" placeholder="الاسم" onChange={(e) => member(m.id, { name: e.target.value })} />
            <input className={x.input} value={m.role} aria-label="الدور" placeholder="الدور" onChange={(e) => member(m.id, { role: e.target.value })} />
            <input type="number" min={1} max={12} className={x.input} value={m.capacity} aria-label="السعة بالمهام" onChange={(e) => member(m.id, { capacity: Math.min(12, Math.max(1, Number(e.target.value) || 1)) })} />
            <label>
              <input type="radio" name="injaz-me" checked={draft.me === m.id} onChange={() => setDraft({ ...draft, me: m.id })} /> أنا
            </label>
            <button type="button" className={x.textLink} disabled={draft.members.length === 1 || draft.me === m.id} onClick={() => setDraft({ ...draft, members: draft.members.filter((o) => o.id !== m.id) })}>
              حذف
            </button>
          </fieldset>
        ))}
        <button type="button" className={x.btn} onClick={() => setDraft({ ...draft, members: [...draft.members, { id: uid(), name: '', role: '', capacity: 3 }] })}>
          أضف عضواً
        </button>
        {error && <p className={x.err} role="alert">{error}</p>}
        <button type="submit" className={x.btnPrimary}>
          احفظ
        </button>
      </form>
    </Dialog>
  );
}

/* ───────── التطبيق ───────── */
interface Undo {
  n: number;
  text: string;
  warn: string;
  added?: string;
  /** previous values of only the fields a patch changed */
  changed?: { id: string; values: Partial<Task> };
  removed?: { task: Task; index: number };
  noUndo?: boolean;
}

export default function Injaz() {
  const { page, param, go, href } = useRoute<Page>('injaz', pages, pages[0]);
  const [stored, setPlan] = usePersisted<Plan>('injaz:tasks:v2', newPlan);
  const plan = rollPlan(stored);
  const tasks = plan.tasks;
  const [team, setTeam] = usePersisted<Team>('injaz:team', defaultTeam);
  const [setup, setSetup] = useState(false);
  people = team.members;
  ME = team.me;
  const title = `${team.project} · الإطلاق ${shortDay(plan.release)}`;
  const [limits, setLimits] = usePersisted<Record<Status, number>>('injaz:limits', defaultLimits);
  const [toast, setToast] = useState<Undo | null>(null);
  const [palette, setPalette] = useState(false);
  useTitle(`${pageTitle[page]} · إنجاز`);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyK') {
        e.preventDefault();
        setPalette((open) => !open);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  /** تنبيه حد العمل أو تعارض التواريخ الناتج عن هذا التغيير */
  const warningFor = (task: Task, list: Task[], statusChanged: boolean) => {
    const limit = limits[task.status];
    if (statusChanged && limit > 0 && list.filter((t) => t.status === task.status).length > limit) return `تجاوز عمود «${statusLabel(task.status)}» حد العمل.`;
    const clash = list.some((t) => (t.id === task.id || t.deps.includes(task.id)) && clashes(t, list).length > 0);
    return clash ? 'يوجد تعارض مع مهمة مرتبطة، راجع الجدول الزمني.' : '';
  };

  // read by writes that fire from a delayed callback holding an older `api`
  const tasksRef = useRef(tasks);
  tasksRef.current = tasks;
  const commit = (next: Task[]) => {
    tasksRef.current = next;
    setPlan((p) => ({ ...rollPlan(p), tasks: next }));
  };

  useStartBlank(() => {
    const own = tasksRef.current.filter((t) => !t.sample);
    const ids = new Set(own.map((t) => t.id));
    commit(own.map((t) => ({ ...t, deps: t.deps.filter((id) => ids.has(id)) })));
    setToast(null);
    go('board');
  });

  const api: Api = {
    tasks,
    href,
    go,
    patch: (id, change, message) => {
      const list = tasksRef.current;
      const prev = list.find((t) => t.id === id);
      if (!prev) return;
      const values0 = typeof change === 'function' ? change(prev) : change;
      if (!Object.keys(values0).length) return;
      const task = { ...prev, ...values0, sample: false };
      if (task.status === 'done') task.focus = false;
      const next = list.map((t) => (t.id === id ? task : t));
      commit(next);
      if (!message) return;
      const keys = (Object.keys(task) as (keyof Task)[]).filter((k) => k !== 'sample' && task[k] !== prev[k]);
      const values = Object.fromEntries(keys.map((k) => [k, prev[k]])) as Partial<Task>;
      setToast({ n: Date.now(), text: message, warn: warningFor(task, next, task.status !== prev.status), changed: { id, values } });
    },
    add: (task) => {
      const next = [...tasksRef.current, task];
      commit(next);
      setToast({ n: Date.now(), text: `أُضيفت «${task.title}» إلى عمود «${statusLabel(task.status)}»`, warn: warningFor(task, next, true), added: task.id });
    },
    notify: (text) => setToast({ n: Date.now(), text, warn: '', noUndo: true }),
    remove: (id) => {
      const list = tasksRef.current;
      const index = list.findIndex((t) => t.id === id);
      const task = list[index];
      if (!task) return;
      commit(list.filter((t) => t.id !== id));
      setToast({ n: Date.now(), text: `حُذفت «${task.title}»`, warn: '', removed: { task, index } });
    },
  };

  const undo = () => {
    if (!toast) return;
    const { added, changed, removed } = toast;
    const list = tasksRef.current;
    if (added) commit(list.filter((t) => t.id !== added));
    else if (changed) commit(list.map((t) => (t.id === changed.id ? { ...t, ...changed.values } : t)));
    else if (removed && !list.some((t) => t.id === removed.task.id)) commit([...list.slice(0, removed.index), removed.task, ...list.slice(removed.index)]);
    setToast(null);
  };

  const nav = (className: string) => (
    <nav className={className} aria-label="أقسام إنجاز">
      {navItems.map((n) => (
        <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={page === n.id}>
          {n.label}
        </Link>
      ))}
    </nav>
  );

  return (
    <div className={x.theme}>
      <header className={x.top}>
        <span className={x.brand}>
          إنجاز
        </span>
        {nav(x.tabs)}
        <button type="button" className={x.setupBtn} onClick={() => setSetup(true)} aria-label="فريقي ومشروعي">
          <Icon name="users" size={18} />
          <span>فريقي ومشروعي</span>
        </button>
        <button type="button" className={x.search} onClick={() => setPalette(true)} aria-keyshortcuts="Control+K">
          <Icon name="search" size={18} />
          <span>انتقل إلى…</span>
          <kbd dir="ltr">Ctrl K</kbd>
        </button>
      </header>
      <main key={page} className={x.main}>
        {page === 'board' && <Board
            api={api}
            title={title}
            addMany={(text) => {
              const next = [...tasksRef.current];
              for (const line of text.split('\n')) {
                const p = parseQuick(line);
                if (p.title) next.push(blank(p.title, p.assignee || ME, addDays(todayIso(), p.offset ?? 3), nextRef(next)));
              }
              commit(next);
            }}
            limits={limits} setLimit={(st, n) => setLimits((l) => ({ ...l, [st]: n }))} />}
        {page === 'timeline' && <Timeline api={api} />}
        {page === 'task' && <TaskPage key={param} api={api} id={param} />}
        {page === 'my' && <MyDay api={api} />}
        {page === 'team' && <Team api={api} />}
      </main>
      <div className={x.toastZone} role="status">
        {toast && (
          <div key={toast.n} className={x.toast}>
            <div>
              <span>{toast.text}</span>
              {toast.warn && (
                <em>
                  <Icon name="alert" size={14} /> {toast.warn}
                </em>
              )}
            </div>
            {!toast.noUndo && (
              <button type="button" onClick={undo}>
                تراجع
              </button>
            )}
          </div>
        )}
      </div>
      {nav(x.bottom)}
      {setup && (
        <Setup
          team={team}
          release={plan.release}
          onClose={() => setSetup(false)}
          onSave={(next, release) => {
            setTeam(next);
            const ids = next.members.map((m) => m.id);
            setPlan((p) => ({ ...rollPlan(p), release, tasks: tasksRef.current.map((t) => (!t.assignee || ids.includes(t.assignee) ? t : { ...t, assignee: '' })) }));
            setSetup(false);
          }}
        />
      )}
      {palette && <Palette api={api} onClose={() => setPalette(false)} />}
    </div>
  );
}
