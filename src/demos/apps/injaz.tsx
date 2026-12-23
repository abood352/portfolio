import '@fontsource/cairo/400.css';
import '@fontsource/cairo/600.css';
import '@fontsource/cairo/700.css';
import '@fontsource/cairo/800.css';
import { useEffect, useRef, useState, type FormEvent, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import { arCount, Empty, gDate, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, daysBetween, todayIso, uid, usePersisted, useRoute, useTitle } from '../kit';
import { Avatar, Dialog, Link, s } from '../ui';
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

const people = [
  { id: 'p1', name: 'سارة القحطاني', role: 'مديرة المنتج', capacity: 4 },
  { id: 'p2', name: 'خالد العتيبي', role: 'مطور واجهات', capacity: 4 },
  { id: 'p3', name: 'نورة الشهري', role: 'مصممة تجربة', capacity: 3 },
  { id: 'p4', name: 'فيصل الدوسري', role: 'مطور خدمات', capacity: 4 },
  { id: 'p5', name: 'ريم الحربي', role: 'فحص الجودة', capacity: 3 },
];
const ME = 'p1';
const firstName = (name: string) => name.split(' ')[0];
const personName = (id: string) => people.find((p) => p.id === id)?.name ?? 'دون مسؤول';

const columns: { id: Status; label: string }[] = [
  { id: 'todo', label: 'للتنفيذ' },
  { id: 'doing', label: 'قيد العمل' },
  { id: 'review', label: 'للمراجعة' },
  { id: 'done', label: 'منجزة' },
];
const statusLabel = (st: Status) => columns.find((c) => c.id === st)?.label ?? '';

function seed(): Task[] {
  const t = todayIso();
  const make = (id: string, title: string, status: Status, assignee: string, from: number, to: number, more: Partial<Task> = {}): Task => ({
    id,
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
  return [
    make('t1', 'مقابلات مع عملاء متجر جدة', 'done', 'p1', -9, -4, { subs: [sub('a', 'تحديد ثمانية عملاء', true), sub('b', 'تلخيص الملاحظات', true)] }),
    make('t2', 'تصميم رحلة الدفع الجديدة', 'review', 'p3', -5, 1, {
      priority: 'high',
      deps: ['t1'],
      subs: [sub('a', 'مخطط الخطوات', true), sub('b', 'حالات الخطأ', true), sub('c', 'نسخة الجوال')],
      notes: [{ id: 'n1', by: 'p1', text: 'نحتاج إظهار ضريبة 15% قبل زر التأكيد.', at: addDays(t, -1) }],
    }),
    make('t3', 'بناء صفحة السلة', 'doing', 'p2', -2, 4, { priority: 'high', deps: ['t2'], subs: [sub('a', 'قائمة المنتجات', true), sub('b', 'كوبون الخصم'), sub('c', 'حالة السلة الفارغة')] }),
    make('t4', 'ربط بوابة الدفع التجريبية', 'doing', 'p4', -1, 5, { subs: [sub('a', 'بيئة الاختبار', true), sub('b', 'إشعار فشل العملية')] }),
    make('t5', 'خطة اختبار الإصدار 2.0', 'todo', 'p5', 3, 8, { deps: ['t3', 't4'] }),
    make('t6', 'كتابة نصوص رسائل الطلب', 'todo', 'p1', 0, 0, { focus: true }),
    make('t7', 'مراجعة أداء صفحة المنتج', 'todo', 'p2', 1, 6),
    make('t8', 'اعتماد ميزانية الحملة', 'doing', 'p1', -4, -1, { priority: 'high' }),
    make('t9', 'أيقونات حالات الشحن', 'todo', 'p3', 2, 4),
    make('t10', 'تقرير الأسبوع لإدارة الرياض', 'todo', 'p1', 2, 2),
    make('t11', 'تجهيز دليل الدعم الفني', 'todo', '', 4, 9),
  ];
}

const defaultLimits: Record<Status, number> = { todo: 8, doing: 3, review: 2, done: 0 };

const clashes = (task: Task, all: Task[]) =>
  task.status === 'done' ? [] : all.filter((d) => task.deps.includes(d.id) && d.status !== 'done' && task.start < d.due);

const shortDay = (iso: string) => gDate(iso, { day: 'numeric', month: 'short' });
function dueLabel(task: Task) {
  const diff = daysBetween(todayIso(), task.due);
  if (task.status !== 'done' && diff < 0) return `متأخرة ${arCount(-diff, 'يوماً واحداً', 'يومين', 'أيام', 'يوماً')}`;
  if (diff === 0) return 'اليوم';
  if (diff === 1) return 'غداً';
  return shortDay(task.due);
}
const isLate = (task: Task) => task.status !== 'done' && task.due < todayIso();

/* ───────── قراءة الإضافة السريعة ───────── */
const fold = (w: string) => w.replace(/[\u064B-\u065F\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه');

function parseQuick(raw: string) {
  let offset: number | null = null;
  let assignee = '';
  let unknown = '';
  const words = raw.trim().split(/\s+/).filter(Boolean);
  const rest: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const w = fold(words[i]);
    if (w === 'بعد' && fold(words[i + 1] ?? '') === 'غد') {
      offset = 2;
      i++;
    } else if (w === 'غدا') offset = 1;
    else if (w === 'اليوم') offset = 0;
    else if (w.startsWith('@')) {
      const found = people.find((p) => fold(firstName(p.name)) === w.slice(1));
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
      api.add({
        id: `t-${uid()}`,
        title: parsed.title,
        status: 'todo',
        assignee: parsed.assignee || ME,
        start: today,
        due: addDays(today, parsed.offset ?? 3),
        priority: 'normal',
        focus: false,
        deps: [],
        subs: [],
        notes: [],
      });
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
          placeholder="مهمة جديدة، مثل: مراجعة العقد غداً @خالد"
          aria-label="إضافة مهمة سريعة"
          aria-invalid={!!error}
          aria-describedby="injaz-quick-hint"
        />
        <button type="submit" className={x.quickBtn} disabled={pending || !raw.trim()}>
          <Icon name="plus" size={18} />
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
            'اكتب غداً أو اليوم أو بعد غد للتاريخ، و@الاسم لتحديد المسؤول.'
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

function Board({ api, limits, setLimit }: { api: Api; limits: Record<Status, number>; setLimit: (s: Status, n: number) => void }) {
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
      if (e.type === 'pointerup' && task && to && to !== task.status) apiRef.current.patch(task.id, { status: to }, `نُقلت «${task.title}» إلى ${statusLabel(to)}`);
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

  const shown = api.tasks.filter((t) => (!who || t.assignee === who) && t.title.includes(query.trim()));
  const filtered = !!who || !!query.trim();
  const clear = () => {
    setWho('');
    setQuery('');
  };

  return (
    <>
      <div className={x.head}>
        <h1>لوحة إطلاق المتجر</h1>
        <div className={x.filters}>
          <input className={s.input} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث في العناوين" aria-label="ابحث في العناوين" />
          <select className={s.input} value={who} onChange={(e) => setWho(e.target.value)} aria-label="تصفية حسب المسؤول">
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
      {filtered && !shown.length ? (
        <Empty
          icon="search"
          title="لا توجد مهام مطابقة"
          hint="جرّب كلمة أخرى أو اعرض كل الفريق."
          action={
            <button type="button" className={s.btn} onClick={clear}>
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
                  <strong className={s.num}>{limit ? `${total}/${limit}` : total}</strong>
                </header>
                {limit > 0 && (
                  <div className={x.wip}>
                    <span className={x.slots} role="img" aria-label={`خانات العمل المشغولة: ${total} من ${limit}`}>
                      {Array.from({ length: Math.max(limit, total) }, (_, i) => (
                        <i key={i} className={i >= limit ? x.slotOver : i < total ? x.slotOn : ''} />
                      ))}
                    </span>
                    <button type="button" className={x.iconBtn} onClick={() => setLimit(c.id, Math.max(1, limit - 1))} disabled={limit <= 1} aria-label={`إنقاص حد ${c.label}`}>
                      <Icon name="minus" size={16} />
                    </button>
                    <button type="button" className={x.iconBtn} onClick={() => setLimit(c.id, Math.min(12, limit + 1))} disabled={limit >= 12} aria-label={`زيادة حد ${c.label}`}>
                      <Icon name="plus" size={16} />
                    </button>
                  </div>
                )}
                {over && (
                  <p className={x.fullNote}>
                    <Icon name="alert" size={16} /> تجاوزت حد العمل. أنهِ مهمة قبل بدء أخرى.
                  </p>
                )}
                <ul className={x.cards}>
                  {list.map((t) => {
                    const moving = drag?.id === t.id;
                    const blocked = clashes(t, api.tasks).length > 0;
                    return (
                      <li
                        key={t.id}
                        className={`${x.card} ${moving ? x.cardMoving : ''}`}
                        style={moving ? { transform: `translate(${drag.dx}px, ${drag.dy}px) rotate(2deg)` } : undefined}
                        onPointerDown={(e) => start(e, t.id)}
                      >
                        <div className={x.cardTop}>
                          <TaskLink api={api} task={t} />
                          <span className={x.grip} data-grip aria-hidden="true">
                            <i />
                          </span>
                        </div>
                        <div className={x.meta}>
                          {t.priority === 'high' && <span className={x.high}>مهمة عاجلة</span>}
                          <span className={isLate(t) ? x.late : ''}>
                            <Icon name="calendar" size={14} /> {dueLabel(t)}
                          </span>
                          {t.subs.length > 0 && (
                            <span>
                              <Icon name="check" size={14} />{' '}
                              <span className={s.num}>
                                {t.subs.filter((u) => u.done).length}/{t.subs.length}
                              </span>
                            </span>
                          )}
                          {blocked && (
                            <span className={x.late}>
                              <Icon name="alert" size={14} /> تعارض تواريخ
                            </span>
                          )}
                        </div>
                        <div className={x.cardFoot}>
                          {t.assignee ? <Avatar name={personName(t.assignee)} /> : <span className={x.nobody}>؟</span>}
                          <span className={x.ownerName}>{t.assignee ? firstName(personName(t.assignee)) : 'دون مسؤول'}</span>
                          <select
                            className={x.moveSelect}
                            value={t.status}
                            aria-label={`نقل «${t.title}» إلى عمود`}
                            onChange={(e) => api.patch(t.id, { status: e.target.value as Status }, `نُقلت «${t.title}» إلى ${statusLabel(e.target.value as Status)}`)}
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
                {!list.length && <p className={x.colEmpty}>اسحب مهمة إلى هنا أو انقلها من قائمة البطاقة.</p>}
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

  useEffect(() => {
    scroller.current?.scrollTo({ left: Math.max(0, (todayAt - 3) * DAY) });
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
    if (stretch) setStretch({ ...stretch, delta: Math.round((e.clientX - stretch.x0) / DAY) });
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
      <button type="button" className={s.btn} onClick={() => apply(task, edge, -1)} disabled={edge === 'due' && task.due <= task.start}>
        أبكر بيوم
      </button>
      <button type="button" className={s.btn} onClick={() => apply(task, edge, 1)} disabled={edge === 'start' && task.start >= task.due}>
        أخّر يوماً
      </button>
    </div>
  );

  return (
    <>
      <div className={x.head}>
        <h1>الجدول الزمني</h1>
        <p>اسحب الشريط لنقله، أو اسحب طرفه لتغيير المدة.</p>
      </div>
      {warnings.length > 0 && (
        <ul className={x.warnings}>
          {warnings.map(({ task, dep }) => (
            <li key={`${task.id}-${dep.id}`}>
              <Icon name="alert" size={18} />
              <span>
                «{task.title}» تبدأ قبل انتهاء «{dep.title}» المقرر في {shortDay(dep.due)}.
              </span>
              <button type="button" className={s.btn} onClick={() => apply(task, 'move', daysBetween(task.start, dep.due))}>
                أخّر البدء
              </button>
            </li>
          ))}
        </ul>
      )}
      {!rows.length && <Empty icon="calendar" title="لا توجد مهام على الجدول" hint="أضف مهمة من اللوحة لتظهر هنا." />}
      {selected && (
        <div className={x.editor}>
          <label className={s.field}>
            <span>المهمة المحددة</span>
            <select className={s.input} value={selected.id} onChange={(e) => setPicked(e.target.value)}>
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
            {rows.map((t) => {
              const view = stretch?.id === t.id ? shift(t, stretch.edge, stretch.delta) : t;
              const left = daysBetween(first, view.start) * DAY;
              const width = (daysBetween(view.start, view.due) + 1) * DAY;
              const clash = clashes(t, api.tasks).length > 0;
              return (
                <div key={t.id} className={`${x.gRow} ${selected?.id === t.id ? x.gPicked : ''}`}>
                  <button type="button" className={x.gName} onClick={() => setPicked(t.id)} aria-pressed={selected?.id === t.id}>
                    <span dir="rtl">
                      {clash && <Icon name="alert" size={14} />} {t.title}
                    </span>
                  </button>
                  <div className={x.track} style={{ width: days.length * DAY }}>
                    <i className={x.todayLine} style={{ left: todayAt * DAY + DAY / 2 }} />
                    <div
                      className={`${x.bar} ${t.status === 'done' ? x.barDone : ''} ${clash ? x.barClash : ''}`}
                      style={{ left, width }}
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
          </div>
        </div>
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
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (titleError || dateError) return;
    run(() => api.patch(task.id, { ...draft, title: draft.title.trim() }, 'حُفظت التعديلات'), 500);
  };
  return (
    <form className={x.panel} onSubmit={submit} noValidate>
      <label className={s.field}>
        <span>العنوان</span>
        <input className={`${s.input} ${x.titleInput}`} value={draft.title} onChange={(e) => set('title', e.target.value)} aria-invalid={tried && !!titleError} />
        {tried && titleError && <em className={x.err}>{titleError}</em>}
      </label>
      <div className={s.formGrid}>
        <label className={s.field}>
          <span>المسؤول</span>
          <select className={s.input} value={draft.assignee} onChange={(e) => set('assignee', e.target.value)}>
            <option value="">دون مسؤول</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label className={s.field}>
          <span>العمود</span>
          <select className={s.input} value={draft.status} onChange={(e) => set('status', e.target.value as Status)}>
            {columns.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
        <label className={s.field}>
          <span>الأولوية</span>
          <select className={s.input} value={draft.priority} onChange={(e) => set('priority', e.target.value as Priority)}>
            <option value="normal">عادية</option>
            <option value="high">عاجلة</option>
          </select>
        </label>
        <label className={s.field}>
          <span>البدء</span>
          <input type="date" className={s.input} value={draft.start} onChange={(e) => set('start', e.target.value)} />
        </label>
        <label className={s.field}>
          <span>الانتهاء</span>
          <input type="date" className={s.input} value={draft.due} onChange={(e) => set('due', e.target.value)} aria-invalid={!!dateError} />
        </label>
      </div>
      {dateError && <p className={x.err}>{dateError}</p>}
      <button type="submit" className={s.btnPrimary} disabled={pending || !dirty}>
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
        className={s.input}
        value={text}
        placeholder={label}
        aria-label={label}
        aria-invalid={!!error}
        onChange={(e) => {
          setText(e.target.value);
          setError('');
        }}
      />
      <button type="submit" className={s.btn} disabled={pending}>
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
      <Icon name="arrowR" size={18} /> العودة إلى اللوحة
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
          <Empty icon="inbox" title="لا توجد مهام بعد" action={back} />
        )}
      </>
    );
  if (!task)
    return (
      <>
        <h1 className={x.notFound}>المهمة غير موجودة</h1>
        <Empty icon="search" title="ربما حُذفت هذه المهمة" hint="عد إلى اللوحة واختر مهمة أخرى." action={back} />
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
        <h1>{task.title}</h1>
        <p>
          {statusLabel(task.status)}، المسؤول {personName(task.assignee)}، الاستحقاق {dueLabel(task)}
        </p>
      </div>
      {problems.map((d) => (
        <p key={d.id} className={x.clashNote} role="alert">
          <Icon name="alert" size={18} /> تبدأ في {shortDay(task.start)} قبل انتهاء «{d.title}» في {shortDay(d.due)}.
          <button type="button" className={s.btn} onClick={() => api.patch(task.id, shift(task, 'move', daysBetween(task.start, d.due)), 'أُخّر موعد البدء')}>
            أخّر البدء
          </button>
        </p>
      ))}
      <div className={x.taskGrid}>
        <div className={x.col}>
          <TaskForm key={`${task.id}|${task.title}|${task.status}|${task.assignee}|${task.priority}|${task.start}|${task.due}`} api={api} task={task} />
          <section className={x.panel}>
            <h2>
              المهام الفرعية{' '}
              {task.subs.length > 0 && (
                <span className={s.num}>
                  {done}/{task.subs.length}
                </span>
              )}
            </h2>
            {task.subs.length > 0 ? (
              <>
                <div className={x.progress} aria-hidden="true">
                  <i style={{ transform: `scaleX(${done / task.subs.length})` }} />
                </div>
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
              <p className={x.colEmpty}>قسّم المهمة إلى خطوات صغيرة لتتابع تقدمها.</p>
            )}
            <AddLine label="خطوة جديدة" button="أضف خطوة" onAdd={(title) => api.patch(task.id, (t) => ({ subs: [...t.subs, { id: uid(), title, done: false }] }))} />
          </section>
        </div>
        <div className={x.col}>
          <section className={x.panel}>
            <h2>تعتمد على</h2>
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
              <p className={x.colEmpty}>لا تنتظر هذه المهمة شيئاً قبلها.</p>
            )}
            <select
              className={s.input}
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
          <section className={x.panel}>
            <h2>التعليقات</h2>
            {task.notes.length ? (
              <ul className={x.notes}>
                {task.notes.map((n) => (
                  <li key={n.id} className={s.enter}>
                    <Avatar name={personName(n.by)} />
                    <div>
                      <strong>{personName(n.by)}</strong> <small>{shortDay(n.at)}</small>
                      <p>{n.text}</p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={x.colEmpty}>لا توجد تعليقات. اكتب أول ملاحظة للفريق.</p>
            )}
            <AddLine label="اكتب تعليقاً" button="أرسل" onAdd={(text) => api.patch(task.id, (t) => ({ notes: [...t.notes, { id: uid(), by: ME, text, at: todayIso() }] }))} />
          </section>
          <button type="button" className={s.btnDanger} onClick={() => setConfirm(true)}>
            حذف المهمة
          </button>
        </div>
      </div>
      {confirm && (
        <Dialog title="حذف المهمة" onClose={() => setConfirm(false)}>
          <p>ستُحذف «{task.title}» مع خطواتها وتعليقاتها. يمكنك التراجع من الإشعار بعد الحذف.</p>
          <div className={s.row}>
            <button
              type="button"
              className={s.btnDanger}
              onClick={() => {
                setConfirm(false);
                api.remove(task.id);
                api.go('board');
              }}
            >
              احذف
            </button>
            <button type="button" className={s.btn} onClick={() => setConfirm(false)}>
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
        <Icon name="check" size={18} />
      </button>
      <div className={s.grow}>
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
        <Icon name="star" size={20} />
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
          أهم ثلاث مهام <span className={s.num}>{focus.length}/3</span>
        </h2>
        {focus.length ? <ul>{focus.map(row)}</ul> : <p>ثبّت بالنجمة حتى ثلاث مهام تريد إنهاءها اليوم.</p>}
      </section>
      {!open.length && <Empty icon="check" title="لا مهام مفتوحة لديك" hint="أضف مهمة جديدة من الحقل أعلاه." />}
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
        <p>عدد المهام المفتوحة لكل عضو خلال الأيام العشرة القادمة.</p>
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
      <ul className={x.team}>
        {people.map((p) => {
          const list = open.filter((t) => t.assignee === p.id);
          const over = list.length > p.capacity;
          return (
            <li key={p.id} className={x.member}>
              <header>
                <Avatar name={p.name} />
                <div className={s.grow}>
                  <h2>{p.name}</h2>
                  <small>{p.role}</small>
                </div>
                <span className={over ? x.overTag : x.fitTag}>
                  {over ? 'حمل زائد' : list.length === p.capacity ? 'ممتلئ' : 'متاح'} <span className={s.num}>{list.length}/{p.capacity}</span>
                </span>
              </header>
              <div
                className={x.heat}
                role="img"
                aria-label={`حمل ${p.name}: ${days.map((d) => `${shortDay(d)} ${list.filter((t) => t.start <= d && t.due >= d).length}`).join('، ')}`}
              >
                {days.map((d) => {
                  // المتأخرة تبقى محسوبة على اليوم
                  const n = list.filter((t) => (t.start <= d && t.due >= d) || (d === today && t.due < today)).length;
                  return (
                    <span key={d} data-load={Math.min(n, 3)}>
                      <b>{n}</b>
                      <small>{Number(d.slice(8))}</small>
                    </span>
                  );
                })}
              </div>
              {list.length ? (
                <ul className={x.memberTasks}>
                  {list.map((t) => (
                    <li key={t.id}>
                      <div className={s.grow}>
                        <TaskLink api={api} task={t} />
                        <small className={isLate(t) ? x.late : ''}>{dueLabel(t)}</small>
                      </div>
                      {assign(t)}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className={x.colEmpty}>لا مهام مفتوحة. يمكن إسناد عمل جديد.</p>
              )}
            </li>
          );
        })}
      </ul>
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
    ...api.tasks.map((t) => ({ key: t.id, label: t.title, hint: statusLabel(t.status), icon: 'doc' as IconName, open: () => api.go('task', t.id) })),
  ].filter((r) => fold(r.label).includes(q));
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
          className={s.input}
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
                <span className={s.grow}>{r.label}</span>
                <small>{r.hint}</small>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className={x.noResults}>
          <p>لا شيء يطابق «{query}».</p>
          <button type="button" className={s.btn} onClick={() => setQuery('')}>
            مسح البحث
          </button>
        </div>
      )}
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
}

export default function Injaz() {
  const { page, param, go, href } = useRoute<Page>('injaz', pages, pages[0]);
  const [tasks, setTasks] = usePersisted<Task[]>('injaz:tasks', seed);
  const [limits, setLimits] = usePersisted<Record<Status, number>>('injaz:limits', defaultLimits);
  const [toast, setToast] = useState<Undo | null>(null);
  const [palette, setPalette] = useState(false);
  useTitle(`${pageTitle[page]} — إنجاز`);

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
    if (statusChanged && limit > 0 && list.filter((t) => t.status === task.status).length > limit) return `تجاوز عمود ${statusLabel(task.status)} حد العمل.`;
    const clash = list.some((t) => (t.id === task.id || t.deps.includes(task.id)) && clashes(t, list).length > 0);
    return clash ? 'يوجد تعارض مع مهمة مرتبطة، راجع الجدول الزمني.' : '';
  };

  // read by writes that fire from a delayed callback holding an older `api`
  const tasksRef = useRef(tasks);
  tasksRef.current = tasks;
  const commit = (next: Task[]) => {
    tasksRef.current = next;
    setTasks(next);
  };

  const api: Api = {
    tasks,
    href,
    go,
    patch: (id, change, message) => {
      const list = tasksRef.current;
      const prev = list.find((t) => t.id === id);
      if (!prev) return;
      const task = { ...prev, ...(typeof change === 'function' ? change(prev) : change) };
      if (task.status === 'done') task.focus = false;
      const next = list.map((t) => (t.id === id ? task : t));
      commit(next);
      if (!message) return;
      const keys = (Object.keys(task) as (keyof Task)[]).filter((k) => task[k] !== prev[k]);
      const values = Object.fromEntries(keys.map((k) => [k, prev[k]])) as Partial<Task>;
      setToast({ n: Date.now(), text: message, warn: warningFor(task, next, task.status !== prev.status), changed: { id, values } });
    },
    add: (task) => {
      const next = [...tasksRef.current, task];
      commit(next);
      setToast({ n: Date.now(), text: `أُضيفت «${task.title}» إلى ${statusLabel(task.status)}`, warn: warningFor(task, next, true), added: task.id });
    },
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
          <Icon name={n.icon} size={18} />
          <span>{n.label}</span>
        </Link>
      ))}
    </nav>
  );

  return (
    <div className={x.theme}>
      <header className={x.top}>
        <span className={x.brand}>
          <i aria-hidden="true">
            <Icon name="check" size={18} />
          </i>
          إنجاز
        </span>
        {nav(x.tabs)}
        <button type="button" className={x.search} onClick={() => setPalette(true)} aria-keyshortcuts="Control+K">
          <Icon name="search" size={18} />
          <span>انتقل إلى…</span>
          <kbd dir="ltr">Ctrl K</kbd>
        </button>
      </header>
      <main key={page} className={`${x.main} ${s.enter}`}>
        {page === 'board' && <Board api={api} limits={limits} setLimit={(st, n) => setLimits((l) => ({ ...l, [st]: n }))} />}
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
            <button type="button" onClick={undo}>
              تراجع
            </button>
          </div>
        )}
      </div>
      {nav(x.bottom)}
      {palette && <Palette api={api} onClose={() => setPalette(false)} />}
    </div>
  );
}
