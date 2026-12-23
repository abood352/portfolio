import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/500.css';
import '@fontsource/tajawal/700.css';
import '@fontsource/reem-kufi/600.css';
import { useEffect, useRef, useState, type FormEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { arCount, Empty, gDate, timeLabel, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, daysBetween, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, s, Toast } from '../ui';
import x from './taqwim.module.css';

const pages = ['week', 'month', 'day', 'free', 'event'] as const;
type Page = (typeof pages)[number];

type CalId = 'work' | 'family' | 'study' | 'sport';
type Repeat = 'none' | 'daily' | 'workdays' | 'weekly' | 'monthly';

interface CalEvent {
  id: string;
  title: string;
  cal: CalId;
  date: string;
  start: number;
  end: number;
  repeat: Repeat;
  until: string;
  reminder: number;
  place: string;
  note: string;
  skip: string[];
}

interface Occurrence {
  ev: CalEvent;
  date: string;
  key: string;
}

type Draft = Omit<CalEvent, 'id' | 'skip'> & { id?: string };

const calendars: { id: CalId; name: string; icon: IconName }[] = [
  { id: 'work', name: 'العمل', icon: 'briefcase' },
  { id: 'family', name: 'العائلة', icon: 'home' },
  { id: 'study', name: 'الدراسة', icon: 'book' },
  { id: 'sport', name: 'الرياضة', icon: 'dumbbell' },
];
const calById = (id: CalId) => calendars.find((c) => c.id === id) ?? calendars[0];

const repeatLabels: Record<Repeat, string> = {
  none: 'لا يتكرر',
  daily: 'كل يوم',
  workdays: 'أيام العمل (الأحد إلى الخميس)',
  weekly: 'كل أسبوع',
  monthly: 'كل شهر',
};

/* -1 means no reminder */
const reminderOptions = [
  { v: -1, label: 'بدون تذكير' },
  { v: 10, label: 'قبل 10 دقائق' },
  { v: 30, label: 'قبل 30 دقيقة' },
  { v: 60, label: 'قبل ساعة' },
  { v: 1440, label: 'قبل يوم' },
];
const reminderLabel = (v: number) => reminderOptions.find((o) => o.v === v)?.label ?? 'بدون تذكير';

const HOUR = 52;
const weekdayNames = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const weekdayShort = ['أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];

/* ───────── dates ───────── */
const pad = (n: number) => String(n).padStart(2, '0');
const localIso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const weekday = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay();
const weekStart = (iso: string) => addDays(iso, -weekday(iso));
const dayNum = (iso: string) => Number(iso.slice(8));
const isIso = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && addDays(v, 0) === v;

const hijriFormat = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' });
function hijriParts(iso: string) {
  const parts = hijriFormat.formatToParts(new Date(`${iso}T12:00:00`));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return { day: get('day'), month: get('month'), year: get('year') };
}
const hijriFull = (iso: string) => {
  const h = hijriParts(iso);
  return `${h.day} ${h.month} ${h.year} هـ`;
};
function hijriRange(from: string, to: string) {
  const a = hijriParts(from);
  const b = hijriParts(to);
  if (a.month === b.month) return `${a.month} ${a.year} هـ`;
  return a.year === b.year ? `${a.month} إلى ${b.month} ${b.year} هـ` : `${a.month} ${a.year} إلى ${b.month} ${b.year} هـ`;
}

function shiftMonth(iso: string, by: number) {
  const [y, m] = iso.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return d.toISOString().slice(0, 10);
}

/* ───────── recurrence ───────── */
function occursOn(ev: CalEvent, date: string) {
  if (date < ev.date || ev.skip.includes(date)) return false;
  if (ev.repeat === 'none') return date === ev.date;
  if (ev.until && date > ev.until) return false;
  if (ev.repeat === 'daily') return true;
  if (ev.repeat === 'workdays') return weekday(date) <= 4;
  if (ev.repeat === 'weekly') return daysBetween(ev.date, date) % 7 === 0;
  return dayNum(date) === dayNum(ev.date);
}

const occurrencesOn = (events: CalEvent[], date: string): Occurrence[] =>
  events
    .filter((ev) => occursOn(ev, date))
    .sort((a, b) => a.start - b.start || a.end - b.end)
    .map((ev) => ({ ev, date, key: `${ev.id}@${date}` }));

/* first occurrence on or after `from`; 400 days covers every repeat rule */
function nextOccurrence(ev: CalEvent, from: string) {
  const start = from > ev.date ? from : ev.date;
  return Array.from({ length: 400 }, (_, i) => addDays(start, i)).find((day) => occursOn(ev, day));
}

/* overlapping events share the column in side-by-side lanes */
function layout(list: Occurrence[]) {
  const out: { o: Occurrence; lane: number; lanes: number }[] = [];
  let cluster: { o: Occurrence; lane: number }[] = [];
  let laneEnds: number[] = [];
  let clusterEnd = -1;
  const flush = () => {
    for (const c of cluster) out.push({ ...c, lanes: laneEnds.length });
    cluster = [];
    laneEnds = [];
  };
  for (const o of list) {
    if (o.ev.start >= clusterEnd) flush();
    let lane = laneEnds.findIndex((end) => end <= o.ev.start);
    if (lane < 0) lane = laneEnds.length;
    laneEnds[lane] = o.ev.end;
    clusterEnd = Math.max(clusterEnd, o.ev.end);
    cluster.push({ o, lane });
  }
  flush();
  return out;
}

/* ───────── seed ───────── */
function seed(): CalEvent[] {
  const now = new Date();
  const today = localIso(now);
  const sunday = weekStart(today);
  const soon = Math.min(22 * 60, Math.ceil((now.getHours() * 60 + now.getMinutes() + 20) / 15) * 15);
  const make = (id: string, title: string, cal: CalId, date: string, start: number, end: number, extra: Partial<CalEvent> = {}): CalEvent => ({ id, title, cal, date, start, end, repeat: 'none', until: '', reminder: -1, place: '', note: '', skip: [], ...extra });
  const h = (hour: number, m = 0) => hour * 60 + m;
  return [
    make('ev-standup', 'اجتماع الصباح', 'work', addDays(sunday, -14), h(9), h(9, 30), { repeat: 'workdays', reminder: 10, place: 'قاعة النخيل' }),
    make('ev-gym', 'تمرين اللياقة', 'sport', addDays(sunday, -13), h(18, 30), h(19, 45), { repeat: 'weekly', place: 'نادي الحي' }),
    make('ev-swim', 'سباحة', 'sport', addDays(sunday, -10), h(17), h(18), { repeat: 'weekly' }),
    make('ev-course', 'دورة تحليل البيانات', 'study', addDays(sunday, -12), h(20), h(21, 30), { repeat: 'weekly', reminder: 60, note: 'إحضار الحاسب وملف التمرين.' }),
    make('ev-family', 'غداء العائلة', 'family', addDays(sunday, -9), h(13), h(15), { repeat: 'weekly', place: 'بيت الوالد في الدرعية', reminder: 1440 }),
    make('ev-review', 'مراجعة تصميم المتجر', 'work', addDays(sunday, 1), h(11), h(12, 30), { reminder: 30, place: 'مكتب هند القحطاني' }),
    make('ev-client', 'مكالمة مع ماجد العتيبي', 'work', addDays(sunday, 1), h(11, 30), h(12), { note: 'تأكيد موعد التسليم.' }),
    make('ev-school', 'اجتماع أولياء الأمور', 'family', addDays(sunday, 2), h(16), h(17), { reminder: 60, place: 'مدرسة سارة' }),
    make('ev-report', 'تسليم التقرير الشهري', 'work', addDays(sunday, -25), h(14), h(15), { repeat: 'monthly', reminder: 1440 }),
    make('ev-exam', 'اختبار قصير', 'study', addDays(sunday, 8), h(10), h(11), { reminder: 1440 }),
    make('ev-trip', 'رحلة برية', 'family', addDays(sunday, 13), h(15), h(22), { place: 'روضة خريم' }),
    make('ev-soon', 'متابعة سريعة مع ريم', 'work', today, soon, soon + 30, { reminder: 30, place: 'اتصال هاتفي' }),
  ];
}

function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  return { today: localIso(now), minute: now.getHours() * 60 + now.getMinutes() };
}

/* ───────── week / day grid ───────── */
interface GridProps {
  days: string[];
  events: CalEvent[];
  today: string;
  minute: number;
  onCreate: (date: string, start: number, end: number) => void;
  eventHref: (key: string) => string;
  openEvent: (key: string) => void;
  dayHref: (date: string) => string;
  openDay: (date: string) => void;
}

function TimeGrid({ days, events, today, minute, onCreate, eventHref, openEvent, dayHref, openDay }: GridProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ date: string; from: number; to: number } | null>(null);
  const press = useRef<{ date: string; from: number; y: number; touch: boolean } | null>(null);
  const showNow = days.includes(today);

  useEffect(() => {
    const n = new Date();
    const at = showNow ? n.getHours() * 60 + n.getMinutes() - 90 : 7 * 60;
    if (scroller.current) scroller.current.scrollTop = Math.max(0, (at / 60) * HOUR);
  }, [showNow]);

  /* narrow screens show three days at a time: keep today in the middle one */
  const firstDay = days[0];
  useEffect(() => {
    const align = () => {
      const box = scroller.current;
      if (!box) return;
      box.scrollLeft = 0;
      const column = box.querySelector(`.${x.columnToday}`)?.getBoundingClientRect();
      const hours = box.querySelector(`.${x.hours}`)?.getBoundingClientRect();
      if (column && hours) box.scrollLeft = column.right - (hours.left - column.width);
    };
    align();
    window.addEventListener('resize', align);
    return () => window.removeEventListener('resize', align);
  }, [firstDay, showNow]);

  const minuteAt = (e: ReactPointerEvent<HTMLDivElement>) => {
    const top = e.currentTarget.getBoundingClientRect().top;
    return Math.max(0, Math.min(1410, Math.floor((((e.clientY - top) / HOUR) * 60) / 30) * 30));
  };

  const down = (e: ReactPointerEvent<HTMLDivElement>, date: string) => {
    press.current = null;
    if (e.button !== 0 || (e.target as HTMLElement).closest('a')) return;
    const from = minuteAt(e);
    const touch = e.pointerType !== 'mouse';
    press.current = { date, from, y: e.clientY, touch };
    if (!touch) {
      e.currentTarget.setPointerCapture(e.pointerId);
      setDrag({ date, from, to: from });
    }
  };
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    const p = press.current;
    if (!p || p.touch) return;
    const to = minuteAt(e);
    setDrag({ date: p.date, from: p.from, to });
  };
  const up = (e: ReactPointerEvent<HTMLDivElement>) => {
    const p = press.current;
    if (!p || p.touch) return;
    press.current = null;
    setDrag(null);
    const to = minuteAt(e);
    const start = Math.min(p.from, to);
    const end = to === p.from ? Math.min(1440, start + 60) : Math.max(p.from, to) + 30;
    onCreate(p.date, start, Math.min(end, 1439));
  };
  const tap = (e: ReactMouseEvent<HTMLDivElement>) => {
    const p = press.current;
    if (!p?.touch) return;
    press.current = null;
    if (Math.abs(e.clientY - p.y) <= 10) onCreate(p.date, p.from, Math.min(p.from + 60, 1439));
  };
  const cancel = () => {
    press.current = null;
    setDrag(null);
  };

  return (
    <div className={x.scroller} ref={scroller} tabIndex={0} role="region" aria-label="شبكة المواعيد بالساعات">
      <div className={`${x.grid} ${days.length === 1 ? x.gridOne : ''}`} style={{ gridTemplateColumns: `3.6rem repeat(${days.length}, minmax(0, 1fr))` }}>
        <div className={x.corner} />
        {days.map((d) => (
          <Link key={d} to={dayHref(d)} go={() => openDay(d)} className={`${x.dayHead} ${d === today ? x.dayToday : ''}`}>
            <span className={x.dayName}>{weekdayNames[weekday(d)]}</span>
            <span className={x.dayBig}>{dayNum(d)}</span>
            <span className={x.dayHijri}>
              <span className={s.num}>{hijriParts(d).day}</span> {hijriParts(d).month}
            </span>
          </Link>
        ))}
        <div className={x.hours} aria-hidden="true">
          {Array.from({ length: 24 }, (_, i) => (
            <span key={i} style={{ height: HOUR }}>
              {i > 0 && timeLabel(i * 60).replace(':00', '')}
            </span>
          ))}
          {showNow && (
            <b className={x.nowTime} style={{ top: (minute / 60) * HOUR }}>
              {timeLabel(minute)}
            </b>
          )}
        </div>
        {days.map((d) => (
          <div
            key={d}
            className={`${x.column} ${d === today ? x.columnToday : ''}`}
            style={{ height: HOUR * 24 }}
            onPointerDown={(e) => down(e, d)}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={cancel}
            onClick={tap}
          >
            {layout(occurrencesOn(events, d)).map(({ o, lane, lanes }) => {
              const cal = calById(o.ev.cal);
              const short = o.ev.end - o.ev.start <= 45;
              return (
                <Link
                  key={o.key}
                  to={eventHref(o.key)}
                  go={() => openEvent(o.key)}
                  className={`${x.block} ${x[o.ev.cal]} ${short ? x.blockShort : ''} ${lanes > 1 ? x.blockShared : ''}`}
                  style={{
                    top: (o.ev.start / 60) * HOUR,
                    height: Math.max(24, ((o.ev.end - o.ev.start) / 60) * HOUR - 2),
                    insetInlineStart: `${(lane / lanes) * 100}%`,
                    width: `calc(${100 / lanes}% - 3px)`,
                  }}
                >
                  <span className={x.blockTitle}>
                    <Icon name={cal.icon} size={12} />
                    <span>{o.ev.title}</span>
                  </span>
                  <span className={x.blockTime}>
                    {timeLabel(o.ev.start)}
                    <span className={x.hidden}>، تقويم {cal.name}</span>
                  </span>
                </Link>
              );
            })}
            {drag && drag.date === d && (
              <div
                className={x.ghost}
                style={{
                  top: (Math.min(drag.from, drag.to) / 60) * HOUR,
                  height: ((Math.abs(drag.to - drag.from) + 30) / 60) * HOUR,
                }}
              >
                {timeLabel(Math.min(drag.from, drag.to))} إلى {timeLabel(Math.max(drag.from, drag.to) + 30)}
              </div>
            )}
            {showNow && <div className={`${x.now} ${d === today ? x.nowStrong : ''}`} style={{ top: (minute / 60) * HOUR }} />}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ───────── event form ───────── */
function Pick({ label, value, list, onChange, children }: { label: string; value: string | number; list: Option[]; onChange: (v: string) => void; children?: ReactNode }) {
  return (
    <label className={s.field}>
      <span>{label}</span>
      <select className={s.input} value={value} onChange={(e) => onChange(e.target.value)}>
        {options(list)}
      </select>
      {children}
    </label>
  );
}

type Option = readonly [value: string | number, label: string];
const calOptions: Option[] = calendars.map((c) => [c.id, c.name]);
const repeatOptions: Option[] = Object.entries(repeatLabels);
const reminderChoices: Option[] = reminderOptions.map((o) => [o.v, o.label]);
const timeOptions = (list: number[]): Option[] => list.map((m) => [m, timeLabel(m)]);

const options = (list: Option[]) =>
  list.map(([value, label]) => (
    <option key={value} value={value}>
      {label}
    </option>
  ));

const halfHours = Array.from({ length: 48 }, (_, i) => i * 30);
const withValue = (v: number) => (halfHours.includes(v) ? halfHours : [...halfHours, v].sort((a, b) => a - b));

function EventForm({ initial, events, onSave, onClose }: { initial: Draft; events: CalEvent[]; onSave: (d: Draft) => void; onClose: () => void }) {
  const [d, setD] = useState<Draft>(initial);
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setD((prev) => ({ ...prev, [key]: value }));

  const errors = {
    title: d.title.trim() ? '' : 'اكتب عنوان الموعد.',
    date: isIso(d.date) ? '' : 'اختر تاريخاً.',
    end: d.end > d.start ? '' : 'وقت النهاية يجب أن يكون بعد البداية.',
    until: d.repeat !== 'none' && d.until && d.until < d.date ? 'نهاية التكرار قبل تاريخ الموعد.' : '',
  };
  const clashes = isIso(d.date)
    ? occurrencesOn(events, d.date).filter((o) => o.ev.id !== d.id && o.ev.start < d.end && o.ev.end > d.start)
    : [];

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (Object.values(errors).some(Boolean)) return;
    run(() => onSave({ ...d, title: d.title.trim(), until: d.repeat === 'none' ? '' : d.until }), 500);
  };
  const err = (key: keyof typeof errors) =>
    tried && errors[key] ? (
      <em className={x.error} role="alert">
        {errors[key]}
      </em>
    ) : null;

  return (
    <Dialog title={d.id ? 'تعديل الموعد' : 'موعد جديد'} onClose={onClose}>
      <form className={x.form} onSubmit={submit} noValidate>
        <label className={`${s.field} ${x.wide}`}>
          <span>العنوان</span>
          <input className={s.input} value={d.title} onChange={(e) => set('title', e.target.value)} aria-invalid={tried && !!errors.title} />
          {err('title')}
        </label>
        <Pick label="التقويم" value={d.cal} onChange={(v) => set('cal', v as CalId)} list={calOptions} />
        <label className={s.field}>
          <span>{d.id && d.repeat !== 'none' ? 'تاريخ بداية السلسلة' : 'التاريخ'}</span>
          <input type="date" className={s.input} value={d.date} onChange={(e) => set('date', e.target.value)} />
          {isIso(d.date) && <small className={x.hint}>يوافق {hijriFull(d.date)}</small>}
          {err('date')}
        </label>
        <Pick label="من" value={d.start} onChange={(v) => set('start', Number(v))} list={timeOptions(withValue(d.start))} />
        <Pick label="إلى" value={d.end} onChange={(v) => set('end', Number(v))} list={timeOptions(withValue(d.end))}>
          {err('end')}
        </Pick>
        <Pick label="التكرار" value={d.repeat} onChange={(v) => set('repeat', v as Repeat)} list={repeatOptions} />
        <Pick label="التذكير" value={d.reminder} onChange={(v) => set('reminder', Number(v))} list={reminderChoices} />
        {d.repeat !== 'none' && (
          <label className={`${s.field} ${x.wide}`}>
            <span>ينتهي التكرار في (اختياري)</span>
            <input type="date" className={s.input} value={d.until} onChange={(e) => set('until', e.target.value)} />
            {err('until')}
          </label>
        )}
        <label className={`${s.field} ${x.wide}`}>
          <span>المكان (اختياري)</span>
          <input className={s.input} value={d.place} onChange={(e) => set('place', e.target.value)} />
        </label>
        <label className={`${s.field} ${x.wide}`}>
          <span>ملاحظة (اختياري)</span>
          <textarea className={s.input} rows={2} value={d.note} onChange={(e) => set('note', e.target.value)} />
        </label>
        {clashes.length > 0 && (
          <p className={`${x.clash} ${x.wide}`} role="status">
            <Icon name="alert" /> يتداخل مع: {clashes.map((c) => c.ev.title).join('، ')}. يمكنك الحفظ رغم ذلك.
          </p>
        )}
        <div className={`${s.row} ${x.wide}`}>
          <button type="submit" className={s.btnPrimary} disabled={pending}>
            {pending ? 'جارٍ الحفظ' : 'حفظ الموعد'}
          </button>
          <button type="button" className={s.btn} onClick={onClose}>
            إلغاء
          </button>
        </div>
      </form>
    </Dialog>
  );
}

/* ───────── free time finder ───────── */
interface Filters {
  length: number;
  days: number;
  from: number;
  to: number;
  weekend: boolean;
  cals: CalId[];
}
const defaultFilters: Filters = { length: 60, days: 7, from: 8 * 60, to: 18 * 60, weekend: false, cals: ['work', 'family', 'study', 'sport'] };

function freeSlots(events: CalEvent[], f: Filters, today: string, minute: number) {
  const out: { date: string; slots: { start: number; end: number }[] }[] = [];
  for (let i = 0; i < f.days; i++) {
    const date = addDays(today, i);
    if (!f.weekend && weekday(date) >= 5) continue;
    let cursor = i === 0 ? Math.max(f.from, Math.ceil(minute / 30) * 30) : f.from;
    const slots: { start: number; end: number }[] = [];
    for (const { ev } of occurrencesOn(events, date)) {
      if (!f.cals.includes(ev.cal)) continue;
      const gapEnd = Math.min(ev.start, f.to);
      if (gapEnd - cursor >= f.length) slots.push({ start: cursor, end: gapEnd });
      cursor = Math.max(cursor, ev.end);
    }
    if (f.to - cursor >= f.length) slots.push({ start: cursor, end: f.to });
    if (slots.length) out.push({ date, slots });
  }
  return out;
}

function FreeTime({ events, today, minute, onBook }: { events: CalEvent[]; today: string; minute: number; onBook: (date: string, start: number, end: number) => void }) {
  const [f, setF] = useState<Filters>(defaultFilters);
  const set = (patch: Partial<Filters>) => setF((prev) => ({ ...prev, ...patch }));
  const invalid = f.to - f.from < f.length;
  const result = invalid ? [] : freeSlots(events, f, today, minute);
  const hours = timeOptions(Array.from({ length: 18 }, (_, i) => (i + 6) * 60));
  const lengthText = f.length < 60 ? `${f.length} دقيقة` : f.length === 60 ? 'ساعة' : f.length === 90 ? 'ساعة ونصف' : 'ساعتان';

  return (
    <div className={x.free}>
      <div>
        <h1 className={x.title}>ابحث عن وقت فارغ</h1>
        <p className={x.sub}>حدّد المدة وساعات يومك، واحجز من الفترات المتاحة مباشرة.</p>
      </div>
      <form className={x.finder} onSubmit={(e) => e.preventDefault()}>
        <Pick label="مدة الموعد" value={f.length} onChange={(v) => set({ length: Number(v) })} list={[[30, '30 دقيقة'], [60, 'ساعة'], [90, 'ساعة ونصف'], [120, 'ساعتان']]} />
        <Pick label="خلال" value={f.days} onChange={(v) => set({ days: Number(v) })} list={[[3, '3 أيام'], [7, '7 أيام'], [14, '14 يوماً']]} />
        <Pick label="من الساعة" value={f.from} onChange={(v) => set({ from: Number(v) })} list={hours} />
        <Pick label="إلى الساعة" value={f.to} onChange={(v) => set({ to: Number(v) })} list={hours} />
        <fieldset className={x.finderCals}>
          <legend>التقاويم التي تشغل وقتك</legend>
          {calendars.map((c) => (
            <label key={c.id} className={x.check}>
              <input
                type="checkbox"
                checked={f.cals.includes(c.id)}
                onChange={() => set({ cals: f.cals.includes(c.id) ? f.cals.filter((i) => i !== c.id) : [...f.cals, c.id] })}
              />
              {c.name}
            </label>
          ))}
          <label className={x.check}>
            <input type="checkbox" checked={f.weekend} onChange={() => set({ weekend: !f.weekend })} />
            تضمين الجمعة والسبت
          </label>
        </fieldset>
      </form>
      {invalid && (
        <p className={x.error} role="alert">
          المدى بين ساعتي البداية والنهاية أقصر من مدة الموعد.
        </p>
      )}
      {result.length === 0 ? (
        <Empty
          icon="clock"
          title="لا توجد فترة تكفي"
          hint="قلّل المدة أو وسّع ساعات البحث."
          action={
            <button type="button" className={s.btn} onClick={() => setF(defaultFilters)}>
              مسح الشروط
            </button>
          }
        />
      ) : (
        <ul className={x.freeDays}>
          {result.map((day) => (
            <li key={day.date}>
              <h2>
                {weekdayNames[weekday(day.date)]} {gDate(day.date)}
                <small>{hijriFull(day.date)}</small>
              </h2>
              <div className={x.slots}>
                {day.slots.map((slot) => (
                  <button key={slot.start} type="button" className={x.slot} onClick={() => onBook(day.date, slot.start, slot.start + f.length)}>
                    <strong>
                      {timeLabel(slot.start)} إلى {timeLabel(slot.end)}
                    </strong>
                    <span>احجز {lengthText} من بدايتها</span>
                  </button>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ───────── app ───────── */
export default function Taqwim() {
  const { page, param, go, href } = useRoute<Page>('taqwim', pages, 'week');
  const [events, setEvents] = usePersisted<CalEvent[]>('taqwim:events', seed);
  const [hidden, setHidden] = usePersisted<CalId[]>('taqwim:hidden', []);
  const [dismissed, setDismissed] = usePersisted<string[]>('taqwim:dismissed', []);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [removing, setRemoving] = useState<Occurrence | null>(null);
  const [undo, setUndo] = useState<CalEvent[] | null>(null);
  const [toast, showToast] = useToast();
  const { today, minute } = useNow();

  const titles: Record<Page, string> = { week: 'الأسبوع', month: 'الشهر', day: 'اليوم', free: 'وقت فارغ', event: 'تفاصيل الموعد' };
  useTitle(`${titles[page]} — تقويم`);

  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), 8000);
    return () => clearTimeout(t);
  }, [undo]);

  const visible = events.filter((e) => !hidden.includes(e.cal));
  const anchor = (page === 'week' || page === 'day') && isIso(param) ? param : today;
  const monthAnchor = page === 'month' && isIso(`${param}-01`) ? `${param}-01` : `${today.slice(0, 7)}-01`;
  const badParam = ((page === 'week' || page === 'day') && param !== '' && !isIso(param)) || (page === 'month' && param !== '' && !isIso(`${param}-01`));

  const newDraft = (date: string, start: number, end: number): Draft => ({
    title: '',
    cal: calendars.find((c) => !hidden.includes(c.id))?.id ?? 'work',
    date,
    start,
    end,
    repeat: 'none',
    until: '',
    reminder: 30,
    place: '',
    note: '',
  });
  const create = (date: string, start: number, end: number) => setDraft(newDraft(date, start, end));

  const save = (d: Draft) => {
    if (d.id) {
      const id = d.id;
      const old = events.find((e) => e.id === id);
      const next: CalEvent = { ...d, id, skip: old && d.date === old.date ? old.skip : [] };
      setEvents((list) => list.map((e) => (e.id === id ? next : e)));
      if (page === 'event') {
        const at = param.split('@')[1];
        const stay = at && isIso(at) && occursOn(next, at) ? at : nextOccurrence(next, today);
        go('event', stay ? `${id}@${stay}` : id);
      }
      showToast('حُفظت التعديلات');
    } else {
      const id = `ev-${uid()}`;
      setEvents((list) => [...list, { ...d, id, skip: [] }]);
      showToast(hidden.includes(d.cal) ? `أضيف الموعد، وتقويم ${calById(d.cal).name} مخفي حالياً` : 'أضيف الموعد إلى تقويمك');
    }
    setDraft(null);
  };

  const remove = (o: Occurrence, whole: boolean) => {
    setUndo(events);
    setEvents((list) =>
      whole ? list.filter((e) => e.id !== o.ev.id) : list.map((e) => (e.id === o.ev.id ? { ...e, skip: [...e.skip, o.date] } : e)),
    );
    setRemoving(null);
    go('day', o.date);
  };

  const openEvent = (key: string) => go('event', key);
  const eventHref = (key: string) => href('event', key);
  const openDay = (date: string) => go('day', date);
  const dayHref = (date: string) => href('day', date);
  const grid = { events: visible, today, minute, onCreate: create, eventHref, openEvent, dayHref, openDay };

  /* reminders due within the next two days */
  const upcoming = [0, 1, 2]
    .flatMap((offset) =>
      occurrencesOn(visible, addDays(today, offset))
        .filter((o) => o.ev.reminder >= 0)
        .map((o) => ({ o, inMinutes: offset * 1440 + o.ev.start - minute })),
    )
    .filter((r) => r.inMinutes >= 0 && r.inMinutes <= 2880);
  const due = upcoming.find((r) => r.inMinutes <= r.o.ev.reminder && r.o.ev.reminder < 1440 && !dismissed.includes(r.o.key));

  const views: { id: Page; label: string; param?: string }[] = [
    { id: 'week', label: 'أسبوع', param: anchor },
    { id: 'month', label: 'شهر', param: anchor.slice(0, 7) },
    { id: 'day', label: 'يوم', param: anchor },
    { id: 'free', label: 'وقت فارغ' },
  ];

  const toolbar = (heading: string, sub: string, target: 'week' | 'month' | 'day', prev: string, next: string, now: string, unit: string) => (
    <div className={x.toolbar}>
      <div>
        <h1 className={x.title}>{heading}</h1>
        <p className={x.sub}>{sub}</p>
      </div>
      <div className={x.stepper}>
        <Link to={href(target, prev)} go={() => go(target, prev)} className={x.step}>
          <Icon name="chevR" />
          <span className={x.hidden}>{unit} السابق</span>
        </Link>
        <Link to={href(target, now)} go={() => go(target, now)} className={x.step}>
          اليوم
        </Link>
        <Link to={href(target, next)} go={() => go(target, next)} className={x.step}>
          <Icon name="chevL" />
          <span className={x.hidden}>{unit} التالي</span>
        </Link>
      </div>
    </div>
  );

  const notFound = (
    <>
      <h1 className={x.title}>الصفحة غير موجودة</h1>
      <Empty
        icon="calendar"
        title="لم نجد ما تبحث عنه"
        hint="ربما حُذف الموعد أو كان الرابط غير صحيح."
        action={
          <Link to={href('week')} go={() => go('week')} className={s.btnPrimary}>
            العودة إلى الأسبوع
          </Link>
        }
      />
    </>
  );

  let content;
  if (badParam) content = notFound;
  else if (page === 'week') {
    const start = weekStart(anchor);
    const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
    content = (
      <>
        {toolbar(gDate(days[6], { month: 'long', year: 'numeric' }), `${gDate(start)} إلى ${gDate(days[6])}، ${hijriRange(start, days[6])}`, 'week', addDays(start, -7), addDays(start, 7), today, 'الأسبوع')}
        <TimeGrid days={days} {...grid} />
        <p className={x.tip}>اضغط على وقت فارغ لإضافة موعد، أو اسحب بالفأرة لتحديد مدته.</p>
      </>
    );
  } else if (page === 'month') {
    const first = addDays(monthAnchor, -weekday(monthAnchor));
    const nextMonth = shiftMonth(monthAnchor, 1);
    const last = addDays(nextMonth, -1);
    const count = Math.ceil((weekday(monthAnchor) + dayNum(last)) / 7) * 7;
    content = (
      <>
        {toolbar(gDate(monthAnchor, { month: 'long', year: 'numeric' }), hijriRange(monthAnchor, last), 'month', shiftMonth(monthAnchor, -1).slice(0, 7), nextMonth.slice(0, 7), today.slice(0, 7), 'الشهر')}
        <div className={x.month}>
          {weekdayNames.map((n, i) => (
            <div key={n} className={x.monthHead} aria-hidden="true">
              <span>{n}</span>
              <abbr>{weekdayShort[i]}</abbr>
            </div>
          ))}
          {Array.from({ length: count }, (_, i) => addDays(first, i)).map((d) => {
            const list = occurrencesOn(visible, d);
            const h = hijriParts(d);
            return (
              <Link
                key={d}
                to={dayHref(d)}
                go={() => openDay(d)}
                className={`${x.cell} ${d.slice(0, 7) !== monthAnchor.slice(0, 7) ? x.outside : ''} ${d === today ? x.cellToday : ''}`}
              >
                <span className={x.cellDates}>
                  <b>{dayNum(d)}</b>
                  <small>{h.day === '1' ? `1 ${h.month}` : h.day}</small>
                </span>
                <span className={x.hidden}>
                  {gDate(d)}، {hijriFull(d)}، {list.length ? arCount(list.length, 'موعد واحد', 'موعدان', 'مواعيد', 'موعداً') : 'لا مواعيد'}
                </span>
                {list.slice(0, 3).map((o) => (
                  <span key={o.key} className={`${x.chip} ${x[o.ev.cal]}`} aria-hidden="true">
                    <Icon name={calById(o.ev.cal).icon} size={11} />
                    <span>{o.ev.title}</span>
                  </span>
                ))}
                {list.length > 3 && <span className={x.more}>+{list.length - 3} أخرى</span>}
                {list.length > 0 && (
                  <span className={x.count} aria-hidden="true">
                    {list.length}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      </>
    );
  } else if (page === 'day') {
    const list = occurrencesOn(visible, anchor);
    content = (
      <>
        {toolbar(`${weekdayNames[weekday(anchor)]} ${gDate(anchor)}`, hijriFull(anchor), 'day', addDays(anchor, -1), addDays(anchor, 1), today, 'اليوم')}
        <div className={x.dayView}>
          <TimeGrid days={[anchor]} {...grid} />
          <section className={x.agenda} aria-label="جدول اليوم">
            <h2>{list.length ? arCount(list.length, 'موعد واحد', 'موعدان', 'مواعيد', 'موعداً') : 'يوم خالٍ'}</h2>
            {list.length === 0 ? (
              <Empty
                icon="sun"
                title="لا مواعيد في هذا اليوم"
                action={
                  <button type="button" className={s.btn} onClick={() => create(anchor, 9 * 60, 10 * 60)}>
                    أضف موعداً
                  </button>
                }
              />
            ) : (
              <ul>
                {list.map((o) => (
                  <li key={o.key}>
                    <Link to={eventHref(o.key)} go={() => openEvent(o.key)} className={`${x.row} ${x[o.ev.cal]}`}>
                      <strong>{o.ev.title}</strong>
                      <span>
                        {timeLabel(o.ev.start)} إلى {timeLabel(o.ev.end)}
                      </span>
                      <span>
                        {calById(o.ev.cal).name}
                        {o.ev.place && `، ${o.ev.place}`}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </>
    );
  } else if (page === 'free') {
    content = <FreeTime events={events} today={today} minute={minute} onBook={create} />;
  } else {
    const [id, at] = param.split('@');
    const ev = events.find((e) => e.id === id);
    const date = ev && (at && isIso(at) && occursOn(ev, at) ? at : (nextOccurrence(ev, today) ?? ev.date));
    if (!ev || !date || (at && date !== at)) content = notFound;
    else {
      const cal = calById(ev.cal);
      const next: string[] = [];
      if (ev.repeat !== 'none') {
        for (let i = 1; i <= 200 && next.length < 5; i++) {
          const d = addDays(date, i);
          if (occursOn(ev, d)) next.push(d);
        }
      }
      content = (
        <article className={x.detail}>
          <Link to={dayHref(date)} go={() => openDay(date)} className={x.back}>
            <Icon name="arrowR" /> العودة إلى اليوم
          </Link>
          <div className={`${x.detailHead} ${x[ev.cal]}`}>
            <span className={x.badge}>
              <Icon name={cal.icon} size={14} /> تقويم {cal.name}
            </span>
            <h1 className={x.title}>{ev.title}</h1>
            <p>
              {weekdayNames[weekday(date)]} {gDate(date, { day: 'numeric', month: 'long', year: 'numeric' })}، الموافق {hijriFull(date)}
            </p>
            <p>
              <strong>
                {timeLabel(ev.start)} إلى {timeLabel(ev.end)}
              </strong>
            </p>
          </div>
          <dl className={x.facts}>
            <dt>التكرار</dt>
            <dd>
              {repeatLabels[ev.repeat]}
              {ev.until && ev.repeat !== 'none' && ` حتى ${gDate(ev.until)}`}
            </dd>
            <dt>المكان</dt>
            <dd>{ev.place || 'لم يحدد'}</dd>
            <dt>ملاحظة</dt>
            <dd>{ev.note || 'لا توجد'}</dd>
            <dt>التذكير</dt>
            <dd>
              <select
                className={s.input}
                aria-label="التذكير"
                value={ev.reminder}
                onChange={(e) => {
                  const reminder = Number(e.target.value);
                  setEvents((list) => list.map((item) => (item.id === ev.id ? { ...item, reminder } : item)));
                  showToast(reminder < 0 ? 'أُلغي التذكير' : `سنذكّرك ${reminderLabel(reminder)}`);
                }}
              >
                {options(reminderChoices)}
              </select>
            </dd>
          </dl>
          {ev.repeat !== 'none' && (
            <section className={x.repeats}>
              <h2>المرات القادمة</h2>
              {next.length === 0 ? (
                <p className={x.sub}>هذه آخر مرة في السلسلة.</p>
              ) : (
                <ul>
                  {next.map((d) => (
                    <li key={d}>
                      <Link to={eventHref(`${ev.id}@${d}`)} go={() => openEvent(`${ev.id}@${d}`)} className={x.repeatLink}>
                        <span>
                          {weekdayNames[weekday(d)]} {gDate(d)}
                        </span>
                        <small>{hijriFull(d)}</small>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
          <div className={s.row}>
            <button type="button" className={s.btnPrimary} onClick={() => setDraft({ ...ev })}>
              <Icon name="edit" /> {ev.repeat === 'none' ? 'تعديل الموعد' : 'تعديل السلسلة'}
            </button>
            <button type="button" className={s.btnDanger} onClick={() => setRemoving({ ev, date, key: `${ev.id}@${date}` })}>
              <Icon name="trash" /> حذف
            </button>
          </div>
        </article>
      );
    }
  }

  return (
    <div className={x.theme}>
      <header className={x.top}>
        <Link to={href('week')} go={() => go('week')} className={x.brand}>
          <span className={x.mark} aria-hidden="true">
            {dayNum(today)}
          </span>
          تقويم
        </Link>
        <nav className={x.views} aria-label="طرق العرض">
          {views.map((v) => (
            <Link key={v.id} to={href(v.id, v.param)} go={() => go(v.id, v.param)} current={page === v.id} className={x.view}>
              {v.label}
            </Link>
          ))}
        </nav>
        <button type="button" className={`${s.btnPrimary} ${x.add}`} onClick={() => create(anchor, 9 * 60, 10 * 60)}>
          <Icon name="plus" /> موعد جديد
        </button>
      </header>

      {due && (
        <div className={x.alarm} role="status">
          <Icon name="bell" />
          <p>
            <strong>{due.o.ev.title}</strong>{' '}
            {due.inMinutes === 0 ? 'يبدأ الآن' : `يبدأ بعد ${arCount(due.inMinutes, 'دقيقة', 'دقيقتين', 'دقائق', 'دقيقة')}`}
          </p>
          <Link to={eventHref(due.o.key)} go={() => openEvent(due.o.key)} className={s.btn}>
            التفاصيل
          </Link>
          <button type="button" className={s.btn} onClick={() => setDismissed((list) => [...list, due.o.key])}>
            تم
          </button>
        </div>
      )}

      <div className={x.body}>
        <aside className={x.rail}>
          <fieldset className={x.calList}>
            <legend>تقاويمي</legend>
            {calendars.map((c) => (
              <label key={c.id} className={`${x.calItem} ${x[c.id]}`}>
                <input
                  type="checkbox"
                  checked={!hidden.includes(c.id)}
                  onChange={() => setHidden((list) => (list.includes(c.id) ? list.filter((i) => i !== c.id) : [...list, c.id]))}
                />
                <Icon name={c.icon} size={15} />
                <span>{c.name}</span>
              </label>
            ))}
          </fieldset>
          <section className={x.reminders} aria-label="التذكيرات القادمة">
            <h2>التذكيرات القادمة</h2>
            {upcoming.length === 0 ? (
              <p className={x.sub}>لا تذكيرات خلال اليومين القادمين.</p>
            ) : (
              <ul>
                {upcoming.slice(0, 4).map(({ o }) => (
                  <li key={o.key}>
                    <Link to={eventHref(o.key)} go={() => openEvent(o.key)} className={x.reminder}>
                      <strong>{o.ev.title}</strong>
                      <span>
                        {o.date === today ? 'اليوم' : weekdayNames[weekday(o.date)]} {timeLabel(o.ev.start)}، {reminderLabel(o.ev.reminder)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
        <main className={x.main}>{content}</main>
      </div>

      {draft && <EventForm initial={draft} events={events} onSave={save} onClose={() => setDraft(null)} />}
      {removing && (
        <Dialog title="حذف الموعد" onClose={() => setRemoving(null)}>
          <p>
            تريد حذف «{removing.ev.title}»
            {removing.ev.repeat !== 'none' && '؟ هو موعد متكرر، فاختر ما تحذفه.'}
            {removing.ev.repeat === 'none' && '؟'}
          </p>
          <div className={s.row}>
            {removing.ev.repeat !== 'none' && (
              <button type="button" className={s.btnDanger} onClick={() => remove(removing, false)}>
                هذه المرة فقط
              </button>
            )}
            <button type="button" className={s.btnDanger} onClick={() => remove(removing, true)}>
              {removing.ev.repeat === 'none' ? 'حذف الموعد' : 'السلسلة كلها'}
            </button>
            <button type="button" className={s.btn} onClick={() => setRemoving(null)}>
              إلغاء
            </button>
          </div>
        </Dialog>
      )}
      {undo && (
        <div className={x.undo} role="status">
          <span>حُذف الموعد</span>
          <button
            type="button"
            className={s.btn}
            onClick={() => {
              setEvents(undo);
              setUndo(null);
            }}
          >
            تراجع
          </button>
        </div>
      )}
      <Toast toast={toast} />
    </div>
  );
}
