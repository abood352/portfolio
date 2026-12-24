import '@fontsource/noto-kufi-arabic/700.css';
import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/500.css';
import '@fontsource/tajawal/700.css';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import x from './aada.module.css';
import { PhoneStage, Sheet, arCount, gDate, timeLabel, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, daysBetween, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Link, Toast } from '../ui';

const PAGES = ['today', 'habit', 'year', 'add', 'reminders'] as const;
type Page = (typeof PAGES)[number];
type Href = (p: Page, param?: string) => string;
type Go = (p: Page, param?: string) => void;

/* ───────── model ───────── */
type GlyphName = IconName | 'drop';

interface Habit {
  id: string;
  name: string;
  glyph: GlyphName;
  /** days per week; 7 means daily */
  target: number;
  created: string;
  /** minutes after midnight */
  time: number;
  remind: boolean;
  /** id of the template it came from */
  tpl?: string;
}

/** habit id → sorted-or-not list of done dates */
type Log = Record<string, string[]>;

type Cat = 'body' | 'mind' | 'home';

interface Template {
  id: string;
  name: string;
  glyph: GlyphName;
  target: number;
  time: number;
  cat: Cat;
  hint: string;
}

const CATS: { id: Cat | 'all'; label: string }[] = [
  { id: 'all', label: 'الكل' },
  { id: 'body', label: 'الصحة' },
  { id: 'mind', label: 'التعلم' },
  { id: 'home', label: 'البيت والمال' },
];

const TEMPLATES: Template[] = [
  { id: 'water', name: 'شرب الماء', glyph: 'drop', target: 7, time: 480, cat: 'body', hint: '8 أكواب × 250 مل' },
  { id: 'walk', name: 'المشي نصف ساعة', glyph: 'compass', target: 5, time: 1050, cat: 'body', hint: '30 دقيقة بعد العصر' },
  { id: 'gym', name: 'تمرين القوة', glyph: 'dumbbell', target: 3, time: 1140, cat: 'body', hint: '3 حصص، 45 دقيقة' },
  { id: 'sleep', name: 'النوم قبل 11', glyph: 'moon', target: 6, time: 1320, cat: 'body', hint: 'الشاشة تنطفي 10:30' },
  { id: 'fruit', name: 'حصتا فاكهة', glyph: 'leaf', target: 7, time: 780, cat: 'body', hint: 'حبة الصبح وحبة العصر' },
  { id: 'read', name: 'قراءة 20 صفحة', glyph: 'book', target: 7, time: 1260, cat: 'mind', hint: '20 صفحة قبل النوم' },
  { id: 'journal', name: 'تدوين اليوم', glyph: 'edit', target: 5, time: 1290, cat: 'mind', hint: '3 أسطر قبل النوم' },
  { id: 'calm', name: 'عشر دقائق هدوء', glyph: 'heart', target: 7, time: 360, cat: 'mind', hint: 'تنفس بطيء بدون جوال' },
  { id: 'lang', name: 'درس لغة', glyph: 'globe', target: 4, time: 960, cat: 'mind', hint: 'درس 15 دقيقة' },
  { id: 'phone', name: 'ساعة بلا هاتف', glyph: 'phone', target: 7, time: 1200, cat: 'mind', hint: 'الجوال في غرفة ثانية' },
  { id: 'family', name: 'اتصال بالأهل', glyph: 'users', target: 2, time: 1110, cat: 'home', hint: 'مكالمة 10 دقائق' },
  { id: 'tidy', name: 'ترتيب البيت', glyph: 'home', target: 4, time: 1020, cat: 'home', hint: '15 دقيقة لزاوية وحدة' },
  { id: 'money', name: 'تسجيل المصروف', glyph: 'wallet', target: 7, time: 1350, cat: 'home', hint: 'مصروف اليوم قبل النوم' },
];

const TIMES = Array.from({ length: 76 }, (_, i) => 300 + i * 15);
const WEEKDAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const WEEKDAY_INITIALS = ['ح', 'ن', 'ث', 'ر', 'خ', 'ج', 'س'];
const dayNames = (n: number) => arCount(n, 'يوم واحد', 'يومان', 'أيام', 'يوم');
const weekNames = (n: number) => arCount(n, 'أسبوع واحد', 'أسبوعان', 'أسابيع', 'أسبوع');
const targetLabel = (t: number) => (t >= 7 ? 'كل يوم' : `${arCount(t, 'مرة', 'مرتان', 'مرات', 'مرة')} في الأسبوع`);

/* ───────── seed ───────── */
/** deterministic 0..1 from two integers, so the seeded history never changes between renders */
const noise = (a: number, b: number) => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

const SEEDS = [
  { id: 'water', name: 'لترين ماء (القارورة الكبيرة)', since: 212, time: 465, rate: 0.86, run: 9, today: true },
  { id: 'read', name: 'ورد القرآن صفحتين', since: 143, time: 315, rate: 0.74, run: 31, today: false },
  { id: 'walk', name: 'مشي الممشى 40 دقيقة', since: 96, time: 1020, rate: 0.6, run: 2, today: true },
  { id: 'gym', name: 'النادي: ظهر وأرجل', since: 51, time: 1230, rate: 0.42, run: 0, today: false },
  { id: 'sleep', name: 'الجوال برا الغرفة 11:15', since: 18, time: 1380, rate: 0.66, run: 5, today: false },
];

function seedHabits(): Habit[] {
  return SEEDS.map(({ id, name, since, time }) => {
    const tp = TEMPLATES.find((item) => item.id === id) as Template;
    return { id, tpl: id, name, glyph: tp.glyph, target: tp.target, time, remind: id !== 'gym', created: addDays(todayIso(), -since) };
  });
}

function seedLog(): Log {
  const today = todayIso();
  return Object.fromEntries(
    SEEDS.map((seed, h) => {
      const days: string[] = [];
      const first = seed.today ? 0 : 1;
      for (let back = seed.since; back >= 0; back--) {
        const inRun = back >= first && back < first + seed.run;
        // a six-day trip leaves the same gap in every habit
        const away = back >= 38 && back <= 43;
        const done = inRun || (back >= first && back !== first + seed.run && !away && noise(h + 1, back) < seed.rate);
        if (done) days.push(addDays(today, -back));
      }
      return [seed.id, days];
    }),
  );
}

/* ───────── derived numbers ───────── */
const weekday = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay();
const weekStart = (iso: string) => addDays(iso, -weekday(iso));

function weekCount(done: Set<string>, start: string) {
  let n = 0;
  for (let i = 0; i < 7; i++) if (done.has(addDays(start, i))) n++;
  return n;
}

/** consecutive days ending today; an unfinished today does not break the run */
function dayRun(done: Set<string>) {
  let cursor = todayIso();
  if (!done.has(cursor)) cursor = addDays(cursor, -1);
  let n = 0;
  while (done.has(cursor)) {
    n++;
    cursor = addDays(cursor, -1);
  }
  return n;
}

/** current and best streak: days for daily habits, weeks meeting the target otherwise */
function streaks(done: Set<string>, target: number) {
  const sorted = [...done].sort();
  if (!sorted.length) return { now: 0, best: 0 };
  let best = 0;
  let run = 0;
  if (target >= 7) {
    let prev = '';
    for (const d of sorted) {
      run = prev && daysBetween(prev, d) === 1 ? run + 1 : 1;
      best = Math.max(best, run);
      prev = d;
    }
    return { now: dayRun(done), best };
  }
  const thisWeek = weekStart(todayIso());
  for (let w = weekStart(sorted[0]); w < thisWeek; w = addDays(w, 7)) {
    run = weekCount(done, w) >= target ? run + 1 : 0;
    best = Math.max(best, run);
  }
  const now = run + (weekCount(done, thisWeek) >= target ? 1 : 0);
  return { now, best: Math.max(best, now) };
}

const streakText = (n: number, target: number) => (n === 0 ? 'ما بدأت' : target >= 7 ? dayNames(n) : weekNames(n));

/** a weekly habit whose target was already met earlier in the week of `iso` */
function metBefore(done: Set<string>, target: number, iso: string) {
  if (target >= 7) return false;
  let n = 0;
  for (let d = weekStart(iso); d < iso; d = addDays(d, 1)) if (done.has(d)) n++;
  return n >= target;
}

/** still counts for that day: either logged, or the week is not covered yet */
const isDue = (h: Habit, done: Set<string>, iso: string) => done.has(iso) || !metBefore(done, h.target, iso);

/** calendar file with one daily event and alarm per enabled reminder (floating local time) */
function buildIcs(habits: Habit[]) {
  const day = todayIso().replaceAll('-', '');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const esc = (v: string) => v.replace(/[\\;,]/g, (c) => `\\${c}`);
  const events = habits.flatMap((h) => {
    const at = `${String(Math.floor(h.time / 60)).padStart(2, '0')}${String(h.time % 60).padStart(2, '0')}00`;
    const title = esc(`${h.name} (${targetLabel(h.target)})`);
    return [
      'BEGIN:VEVENT',
      `UID:aada-${h.id}@aada.demo`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${day}T${at}`,
      'DURATION:PT10M',
      'RRULE:FREQ=DAILY',
      `SUMMARY:${title}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${title}`,
      'TRIGGER:PT0M',
      'END:VALARM',
      'END:VEVENT',
    ];
  });
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//aada//ar', ...events, 'END:VCALENDAR', ''].join('\r\n');
}

function downloadIcs(habits: Habit[]) {
  const url = URL.createObjectURL(new Blob([buildIcs(habits)], { type: 'text/calendar;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'aada-reminders.ics';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** share of the last 30 days (or since creation) that met the habit's weekly pace */
function rate30(h: Habit, done: Set<string>) {
  const today = todayIso();
  const span = Math.max(1, Math.min(30, daysBetween(h.created, today) + 1));
  let n = 0;
  for (let i = 0; i < span; i++) if (done.has(addDays(today, -i))) n++;
  return Math.min(100, Math.round((n / Math.max(1, (span * h.target) / 7)) * 100));
}

/* ───────── drawings ───────── */
function Glyph({ name, size = 22 }: { name: GlyphName; size?: number }) {
  if (name !== 'drop') return <Icon name={name} size={size} />;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3c3.5 4.4 6 7.6 6 11a6 6 0 0 1-12 0c0-3.4 2.5-6.6 6-11Z" />
      <path d="M9 14.5a3 3 0 0 0 3 3" />
    </svg>
  );
}

const WEEKS = 53;
const CELL = 14;

/** One year, a column per week (Sunday on top), newest week on the right. */
function Heatmap({ level, selected, onSelect, label }: { level: (iso: string) => number; selected: string; onSelect: (iso: string) => void; label: string }) {
  const today = todayIso();
  const first = addDays(weekStart(today), -(WEEKS - 1) * 7);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (box.current) box.current.scrollLeft = box.current.scrollWidth;
  }, []);
  const cells = [];
  const months = [];
  let lastMonth = '';
  for (let w = 0; w < WEEKS; w++) {
    const month = addDays(first, w * 7).slice(0, 7);
    if (month !== lastMonth) {
      if (w > 0 && w < WEEKS - 2)
        months.push(
          <text key={month} x={w * CELL} y={10} className={x.hmMonth}>
            {gDate(`${month}-01`, { month: 'short' })}
          </text>,
        );
      lastMonth = month;
    }
    for (let d = 0; d < 7; d++) {
      const iso = addDays(first, w * 7 + d);
      if (iso > today) break;
      cells.push(
        <rect key={iso} x={w * CELL} y={16 + d * CELL} width={11} height={11} className={`${x.cell} ${x[`l${level(iso)}`]} ${iso === selected ? x.cellOn : ''}`} onClick={() => onSelect(iso)}>
          <title>{gDate(iso)}</title>
        </rect>,
      );
    }
  }
  return (
    <div className={x.heatWrap}>
      <div className={x.heatScroll} ref={box} tabIndex={0} role="group" aria-label="خريطة السنة، مرر أفقياً">
        <svg width={WEEKS * CELL} height={16 + 7 * CELL} role="img" aria-label={label}>
          {months}
          {cells}
        </svg>
      </div>
      <div className={x.legend}>
        <span>أقل</span>
        {[0, 1, 2, 3, 4].map((l) => (
          <i key={l} className={x[`l${l}`]} />
        ))}
        <span>أكثر</span>
      </div>
      <div className={x.stepper}>
        <button type="button" aria-label="اليوم السابق" disabled={selected <= first} onClick={() => onSelect(addDays(selected, -1))}>
          <Icon name="chevR" />
        </button>
        <strong aria-live="polite">{gDate(selected, { weekday: 'long', day: 'numeric', month: 'long' })}</strong>
        <button type="button" aria-label="اليوم التالي" disabled={selected >= today} onClick={() => onSelect(addDays(selected, 1))}>
          <Icon name="chevL" />
        </button>
      </div>
    </div>
  );
}

/* ───────── boxed panel with a title bar ───────── */
function Panel({ title, tools, children }: { title: string; tools?: ReactNode; children: ReactNode }) {
  return (
    <section className={x.panel}>
      <div className={x.titleBar}>
        <h2>{title}</h2>
        {tools}
      </div>
      {children}
    </section>
  );
}

function Blank({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <Panel title={title}>
      <div className={x.blank}>
        <p>{text}</p>
        {children}
      </div>
    </Panel>
  );
}

/* ───────── habit form (template, custom and edit) ───────── */
type Draft = Pick<Habit, 'name' | 'glyph' | 'target' | 'time' | 'remind' | 'tpl'>;
const GLYPHS: { id: GlyphName; label: string }[] = [
  { id: 'star', label: 'نجمة' },
  { id: 'drop', label: 'قطرة' },
  { id: 'book', label: 'كتاب' },
  { id: 'dumbbell', label: 'أثقال' },
  { id: 'leaf', label: 'ورقة' },
  { id: 'moon', label: 'قمر' },
  { id: 'heart', label: 'قلب' },
  { id: 'bulb', label: 'مصباح' },
];

function HabitForm({ initial, taken, submit, onSave }: { initial: Draft; taken: string[]; submit: string; onSave: (d: Draft) => void }) {
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const send = (e: FormEvent) => {
    e.preventDefault();
    const name = draft.name.trim();
    if (name.length < 2) return setError('اكتب اسم من حرفين على الأقل');
    if (taken.includes(name)) return setError('عندك عادة بنفس الاسم');
    setError('');
    run(() => onSave({ ...draft, name }), 600);
  };
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  return (
    <form className={x.form} onSubmit={send} noValidate>
      <label className={x.field}>
        <span>اسم العادة</span>
        <input className={x.input} value={draft.name} maxLength={30} aria-invalid={!!error} aria-describedby={error ? 'aada-name-err' : undefined} onChange={(e) => set({ name: e.target.value })} />
        {error && (
          <em id="aada-name-err" className={x.error} role="alert">
            {error}
          </em>
        )}
      </label>
      <fieldset className={x.fieldset}>
        <legend>الهدف الأسبوعي</legend>
        <div className={x.targets}>
          {[1, 2, 3, 4, 5, 6, 7].map((n) => (
            <button key={n} type="button" aria-pressed={draft.target === n} onClick={() => set({ target: n })}>
              {n}
            </button>
          ))}
        </div>
        <small>{targetLabel(draft.target)}</small>
      </fieldset>
      <fieldset className={x.fieldset}>
        <legend>الرمز</legend>
        <div className={x.glyphs}>
          {(GLYPHS.some((g) => g.id === initial.glyph) ? GLYPHS : [{ id: initial.glyph, label: 'رمز القالب' }, ...GLYPHS]).map((g) => (
            <button key={g.id} type="button" aria-label={g.label} aria-pressed={draft.glyph === g.id} onClick={() => set({ glyph: g.id })}>
              <Glyph name={g.id} />
            </button>
          ))}
        </div>
      </fieldset>
      <label className={x.field}>
        <span>وقت التذكير</span>
        <select className={x.input} value={draft.time} onChange={(e) => set({ time: Number(e.target.value) })}>
          {TIMES.map((t) => (
            <option key={t} value={t}>
              {timeLabel(t)}
            </option>
          ))}
        </select>
      </label>
      <label className={x.checkLine}>
        <input type="checkbox" checked={draft.remind} onChange={(e) => set({ remind: e.target.checked })} />
        <span>ذكرني بها</span>
      </label>
      <button type="submit" className={`${x.btnPrimary} ${x.cta}`} disabled={pending}>
        {pending ? 'لحظة واحدة' : submit}
      </button>
    </form>
  );
}

/* ───────── today ───────── */
interface Data {
  habits: Habit[];
  sets: Map<string, Set<string>>;
  toggle: (id: string, iso: string) => void;
  href: Href;
  go: Go;
}

const hijriPart = (iso: string, opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-latn', opts).format(new Date(`${iso}T00:00:00`));

function Today({ habits, sets, toggle, href, go }: Data) {
  const today = todayIso();
  const days = [6, 5, 4, 3, 2, 1, 0].map((back) => addDays(today, -back));
  const due = habits.filter((h) => isDue(h, sets.get(h.id) ?? new Set(), today));
  const left = due.filter((h) => !sets.get(h.id)?.has(today)).length;
  const sorted = [...habits].sort((a, b) => a.time - b.time);
  const tally = (iso: string) => {
    const list = habits.filter((h) => h.created <= iso && isDue(h, sets.get(h.id) ?? new Set(), iso));
    return list.length ? `${list.filter((h) => sets.get(h.id)?.has(iso)).length}/${list.length}` : '-';
  };
  return (
    <>
      <header className={x.leaf}>
        <h1 className={x.srOnly}>عادات اليوم</h1>
        <p className={x.leafBand}>{gDate(today, { weekday: 'long' })}</p>
        <div className={x.leafDates}>
          <p>
            <b>{hijriPart(today, { day: 'numeric' })}</b>
            <span>{hijriPart(today, { month: 'long' })}</span>
          </p>
          <p>
            <b>{gDate(today, { day: 'numeric' })}</b>
            <span>{gDate(today, { month: 'long' })}</span>
          </p>
        </div>
        {habits.length > 0 && <p className={x.leafTear}>{left === 0 ? 'اكتمل اليوم' : `بقي ${left} من ${due.length}`}</p>}
      </header>

      {sorted.length === 0 ? (
        <Blank title="جدول العادات" text="ما عندك عادات">
          <Link to={href('add')} go={() => go('add')} className={x.btnPrimary}>
            أضف عادة
          </Link>
        </Blank>
      ) : (
        <Panel title="آخر سبعة أيام">
          <div className={x.tableWrap}>
            <table className={`${x.table} ${x.chart}`}>
              <thead>
                <tr>
                  <th scope="col">العادة</th>
                  {days.map((iso) => (
                    <th key={iso} scope="col" className={iso === today ? x.todayCol : x.dayCol} aria-label={gDate(iso)}>
                      <span>{iso === today ? 'اليوم' : WEEKDAY_INITIALS[weekday(iso)]}</span>
                      <span className={x.num}>{Number(iso.slice(8))}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sorted.map((h) => {
                  const done = sets.get(h.id) ?? new Set<string>();
                  return (
                    <tr key={h.id}>
                      <th scope="row">
                        <Link to={href('habit', h.id)} go={() => go('habit', h.id)} className={x.habitLink}>
                          {h.name}
                        </Link>
                        <small>{!isDue(h, done, today) ? 'استوفت الأسبوع' : `${weekCount(done, weekStart(today))} من ${h.target} هذا الأسبوع`}</small>
                      </th>
                      {days.map((iso) => {
                        const on = done.has(iso);
                        const before = iso < h.created;
                        return (
                          <td key={iso} className={iso === today ? x.todayCol : ''}>
                            <button type="button" className={x.logCell} disabled={before} aria-pressed={on} aria-label={`${h.name}، ${gDate(iso)}`} onClick={() => toggle(h.id, iso)}>
                              {before ? '-' : on && <Icon name="check" size={16} />}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row">المنجز</th>
                  {days.map((iso) => (
                    <td key={iso} className={iso === today ? x.todayCol : ''}>
                      <span className={x.num}>{tally(iso)}</span>
                    </td>
                  ))}
                </tr>
              </tfoot>
            </table>
          </div>
        </Panel>
      )}
    </>
  );
}

/* ───────── habit detail ───────── */
function Detail({ habit, data, onEdit, onDelete }: { habit: Habit; data: Data; onEdit: () => void; onDelete: () => void }) {
  const today = todayIso();
  const done = data.sets.get(habit.id) ?? new Set<string>();
  const [day, setDay] = useState(today);
  const [offset, setOffset] = useState(0);
  const st = streaks(done, habit.target);
  const week = weekCount(done, weekStart(today));
  const base = new Date(`${today.slice(0, 7)}-01T00:00:00Z`);
  base.setUTCMonth(base.getUTCMonth() - offset);
  const monthIso = base.toISOString().slice(0, 10);
  const lead = weekday(monthIso);
  const length = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + 1, 0)).getUTCDate();
  const facts: [string, string][] = [
    ['الهدف', targetLabel(habit.target)],
    ['التذكير', habit.remind ? timeLabel(habit.time) : 'متوقف'],
    ['السلسلة الحالية', streakText(st.now, habit.target)],
    ['أطول سلسلة', streakText(st.best, habit.target)],
    ['المجموع', done.size ? dayNames(done.size) : 'ما بدأت'],
    ['هذا الأسبوع', week >= habit.target ? 'استوفت الأسبوع' : `${week} من ${habit.target}`],
  ];
  return (
    <>
      <nav className={x.crumbs} aria-label="مسار الصفحة">
        <Link to={data.href('today')} go={() => data.go('today')}>
          اليوم
        </Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{habit.name}</span>
      </nav>
      <h1 className={x.title}>
        <Glyph name={habit.glyph} size={18} />
        <span>{habit.name}</span>
      </h1>

      <div className={x.split}>
        <Panel title="بيانات العادة">
          <table className={`${x.table} ${x.facts}`}>
            <tbody>
              {facts.map(([label, value]) => (
                <tr key={label}>
                  <th scope="row">{label}</th>
                  <td>{value}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className={x.actions}>
            <button type="button" className={x.btn} onClick={onEdit}>
              عدّل
            </button>
            <button type="button" className={x.btnDanger} onClick={onDelete}>
              احذف
            </button>
          </div>
        </Panel>

        <Panel
          title={gDate(monthIso, { month: 'long', year: 'numeric' })}
          tools={
            <div className={x.monthNav}>
              <button type="button" aria-label="الشهر السابق" disabled={offset >= 11} onClick={() => setOffset(offset + 1)}>
                <Icon name="chevR" />
              </button>
              <button type="button" aria-label="الشهر التالي" disabled={offset === 0} onClick={() => setOffset(offset - 1)}>
                <Icon name="chevL" />
              </button>
            </div>
          }
        >
          <div className={x.body}>
            <div className={x.cal}>
              {WEEKDAYS.map((w, i) => (
                <span key={w} aria-hidden="true">
                  {WEEKDAY_INITIALS[i]}
                </span>
              ))}
              {Array.from({ length: lead }, (_, i) => (
                <span key={`lead-${i}`} />
              ))}
              {Array.from({ length }, (_, i) => {
                const iso = addDays(monthIso, i);
                const on = done.has(iso);
                return (
                  <button key={iso} type="button" className={iso === today ? x.calToday : ''} disabled={iso > today} aria-pressed={on} aria-label={gDate(iso)} onClick={() => data.toggle(habit.id, iso)}>
                    <span className={x.num}>{i + 1}</span>
                    {on && <Icon name="check" size={11} />}
                  </button>
                );
              })}
            </div>
            <p className={x.note}>اضغط على اليوم لتسجيله أو إلغائه</p>
          </div>
        </Panel>
      </div>

      <Panel title="آخر 53 أسبوع">
        <div className={x.body}>
          <Heatmap level={(iso) => (done.has(iso) ? 4 : 0)} selected={day} onSelect={setDay} label={`خريطة سنة ${habit.name}، أيام الإنجاز: ${done.size}`} />
          <p className={x.note}>{done.has(day) ? 'مسجلة في هذا اليوم' : 'ما تسجلت في هذا اليوم'}</p>
        </div>
      </Panel>
    </>
  );
}

/* ───────── year and stats ───────── */
function Year({ habits, sets, toggle, href, go, onCopy }: Data & { onCopy: (text: string) => void }) {
  const today = todayIso();
  const [filter, setFilter] = useState('all');
  const [day, setDay] = useState(today);
  const chosen = habits.filter((h) => filter === 'all' || h.id === filter);
  const share = (iso: string) => {
    const list = chosen.filter((h) => h.created <= iso && isDue(h, sets.get(h.id) ?? new Set(), iso));
    return list.length ? list.filter((h) => sets.get(h.id)?.has(iso)).length / list.length : 0;
  };
  const level = (iso: string) => {
    const v = share(iso);
    return v === 0 ? 0 : v <= 0.25 ? 1 : v <= 0.5 ? 2 : v <= 0.75 ? 3 : 4;
  };
  const year = Array.from({ length: 365 }, (_, i) => addDays(today, -i));
  const activeDays = year.filter((iso) => share(iso) > 0).length;
  const fullDays = year.filter((iso) => share(iso) === 1).length;
  const byWeekday = WEEKDAYS.map((name, i) => {
    const days = year.slice(0, 91).filter((iso) => weekday(iso) === i);
    return { name, value: Math.round((days.reduce((a, iso) => a + share(iso), 0) / days.length) * 100) };
  });
  const best = byWeekday.reduce((a, b) => (b.value > a.value ? b : a));
  const ranking = habits.map((h) => ({ h, rate: rate30(h, sets.get(h.id) ?? new Set()) })).sort((a, b) => b.rate - a.rate);
  const summary = () => {
    const start = weekStart(today);
    let total = 0;
    let goal = 0;
    const lines = habits.map((h) => {
      const done = sets.get(h.id) ?? new Set<string>();
      const n = Math.min(weekCount(done, start), h.target);
      const st = streaks(done, h.target).now;
      total += n;
      goal += h.target;
      return `${h.name}: ${n}/${h.target}، ${st ? `سلسلة ${streakText(st, h.target)}` : 'ما بدأت'}`;
    });
    return [`ملخص الأسبوع: ${gDate(start)} إلى ${gDate(addDays(start, 6))}`, ...lines, `المجموع: ${total} من ${goal}`].join('\n');
  };

  if (!habits.length)
    return (
      <>
        <h1 className={x.title}>السجل</h1>
        <Blank title="خريطة السنة" text="ما فيه تسجيل">
          <Link to={href('add')} go={() => go('add')} className={x.btnPrimary}>
            أضف عادة
          </Link>
        </Blank>
      </>
    );

  return (
    <>
      <div className={x.head}>
        <h1 className={x.title}>السجل</h1>
        <label className={x.inline}>
          <span>العادة</span>
          <select className={x.input} value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="all">كل العادات</option>
            {habits.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <Panel title="خريطة السنة">
        <div className={x.body}>
          <Heatmap level={level} selected={day} onSelect={setDay} label={`خريطة 53 أسبوع، أيام الإنجاز: ${dayNames(activeDays)}`} />
          <ul className={x.dayList}>
            {chosen.map((h) => {
              const on = !!sets.get(h.id)?.has(day);
              return (
                <li key={h.id}>
                  <button type="button" aria-pressed={on} onClick={() => toggle(h.id, day)}>
                    <Glyph name={h.glyph} size={16} />
                    <span>{h.name}</span>
                    <em>{on ? 'مسجلة' : 'ما تسجلت'}</em>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
        <div className={x.panelFoot}>
          <p>
            أيام فيها تسجيل: <span className={x.num}>{activeDays}</span>، كاملة: <span className={x.num}>{fullDays}</span>
          </p>
          <button type="button" className={x.btn} onClick={() => onCopy(summary())}>
            انسخ ملخص الأسبوع
          </button>
        </div>
      </Panel>

      <div className={x.pair}>
        {best.value > 0 && (
          <Panel title="أيام الأسبوع، آخر 13 أسبوع">
            <table className={x.table}>
              <thead>
                <tr>
                  <th scope="col">اليوم</th>
                  <th scope="col" className={x.end}>
                    نسبة الإنجاز
                  </th>
                </tr>
              </thead>
              <tbody>
                {byWeekday.map((d) => (
                  <tr key={d.name} className={d.name === best.name ? x.best : ''}>
                    <th scope="row">{d.name}</th>
                    <td className={x.end}>
                      <span className={x.num}>{d.value}%</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
        )}
        <Panel title="الالتزام في آخر 30 يوم">
          <table className={x.table}>
            <thead>
              <tr>
                <th scope="col">العادة</th>
                <th scope="col" className={x.end}>
                  النسبة
                </th>
              </tr>
            </thead>
            <tbody>
              {ranking.map(({ h, rate }) => (
                <tr key={h.id}>
                  <th scope="row">
                    <Link to={href('habit', h.id)} go={() => go('habit', h.id)} className={x.habitLink}>
                      {h.name}
                    </Link>
                  </th>
                  <td className={x.end}>
                    <span className={x.num}>{rate}%</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      </div>
    </>
  );
}

/* ───────── templates ───────── */
function Add({ habits, onPick, go }: { habits: Habit[]; onPick: (d: Draft) => void; go: Go }) {
  const [cat, setCat] = useState<Cat | 'all'>('all');
  const [query, setQuery] = useState('');
  const q = query.trim();
  const list = TEMPLATES.filter((t) => (cat === 'all' || t.cat === cat) && (!q || t.name.includes(q) || t.hint.includes(q)));
  return (
    <>
      <h1 className={x.title}>عادة جديدة</h1>
      <Panel title="القوالب">
        <div className={x.toolbar}>
          <label className={x.inline}>
            <span>بحث</span>
            <input className={x.input} type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <button type="button" className={x.btnPrimary} onClick={() => onPick({ name: q, glyph: 'star', target: 7, time: 1200, remind: true })}>
            من الصفر
          </button>
        </div>
        <div className={x.tabs} role="group" aria-label="تصنيف القوالب">
          {CATS.map((c) => (
            <button key={c.id} type="button" aria-pressed={cat === c.id} onClick={() => setCat(c.id)}>
              {c.label}
            </button>
          ))}
        </div>
        {list.length === 0 ? (
          <div className={x.blank}>
            <p>ما فيه قالب بهذا الاسم</p>
            <button
              type="button"
              className={x.btn}
              onClick={() => {
                setQuery('');
                setCat('all');
              }}
            >
              امسح البحث
            </button>
          </div>
        ) : (
          <div className={x.tableWrap}>
            <table className={x.table}>
              <thead>
                <tr>
                  <th scope="col">العادة</th>
                  <th scope="col">الهدف</th>
                  <th scope="col">
                    <span className={x.srOnly}>إجراء</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {list.map((t) => {
                  const added = habits.find((h) => h.tpl === t.id);
                  return (
                    <tr key={t.id}>
                      <th scope="row">
                        {t.name}
                        <small>{t.hint}</small>
                      </th>
                      <td>{targetLabel(t.target)}</td>
                      <td className={x.end}>
                        <button type="button" className={x.textBtn} aria-label={added ? `افتح ${added.name}` : `أضف ${t.name}`} onClick={() => (added ? go('habit', added.id) : onPick({ tpl: t.id, name: t.name, glyph: t.glyph, target: t.target, time: t.time, remind: true }))}>
                          {added ? 'افتح' : 'أضف'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  );
}

/* ───────── reminders ───────── */
function Reminders({ data, update }: { data: Data; update: (id: string, patch: Partial<Habit>) => void }) {
  const list = [...data.habits].sort((a, b) => a.time - b.time);
  const on = list.filter((h) => h.remind);
  const today = todayIso();
  const [previewId, setPreviewId] = useState('');
  const preview = list.find((h) => h.id === previewId);
  return (
    <>
      <h1 className={x.title}>التذكيرات</h1>
      {preview && (
        <p className={x.notice} role="status">
          <b>عادة · {timeLabel(preview.time)}</b>
          <span>وقت {preview.name}</span>
        </p>
      )}
      {list.length === 0 ? (
        <Blank title="مواعيد التذكير" text="ما فيه تذكيرات">
          <Link to={data.href('add')} go={() => data.go('add')} className={x.btnPrimary}>
            أضف عادة
          </Link>
        </Blank>
      ) : (
        <Panel title="مواعيد التذكير">
          <div className={x.tableWrap}>
            <table className={`${x.table} ${x.times}`}>
              <thead>
                <tr>
                  <th scope="col">الوقت</th>
                  <th scope="col">العادة</th>
                  <th scope="col">تذكير</th>
                  <th scope="col">
                    <span className={x.srOnly}>معاينة</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {list.map((h) => (
                  <tr key={h.id}>
                    <td>
                      <select className={x.input} aria-label={`وقت تذكير ${h.name}`} value={h.time} disabled={!h.remind} onChange={(e) => update(h.id, { time: Number(e.target.value) })}>
                        {TIMES.map((t) => (
                          <option key={t} value={t}>
                            {timeLabel(t)}
                          </option>
                        ))}
                      </select>
                    </td>
                    <th scope="row">
                      {h.name}
                      <small>{data.sets.get(h.id)?.has(today) ? 'مسجلة اليوم' : !isDue(h, data.sets.get(h.id) ?? new Set(), today) ? 'استوفت الأسبوع' : 'ما تسجلت'}</small>
                    </th>
                    <td>
                      <label className={x.check}>
                        <input type="checkbox" checked={h.remind} aria-label={`تذكير ${h.name}`} onChange={() => update(h.id, { remind: !h.remind })} />
                      </label>
                    </td>
                    <td className={x.end}>
                      <button type="button" className={x.textBtn} aria-label={`عاين تذكير ${h.name}`} onClick={() => setPreviewId(h.id)}>
                        عاين
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className={x.panelFoot}>
            <p>{on.length ? `${arCount(on.length, 'تذكير واحد مفعل', 'تذكيران مفعلان', 'تذكيرات مفعلة', 'تذكير مفعل')}، أولها ${timeLabel(on[0].time)}` : 'كل التذكيرات متوقفة'}</p>
            {on.length > 0 && (
              <button type="button" className={x.btnPrimary} onClick={() => downloadIcs(on)}>
                أضف التذكيرات لتقويم الجوال
              </button>
            )}
          </div>
        </Panel>
      )}
    </>
  );
}

/* ───────── app ───────── */
const NAV: { id: Page; label: string }[] = [
  { id: 'today', label: 'اليوم' },
  { id: 'year', label: 'السجل' },
  { id: 'add', label: 'أضف' },
  { id: 'reminders', label: 'التذكيرات' },
];

export default function Aada() {
  const { page, param, go, href } = useRoute('aada', PAGES, PAGES[0]);
  const [habits, setHabits] = usePersisted<Habit[]>('aada:habits:v2', seedHabits);
  const [log, setLog] = usePersisted<Log>('aada:log:v2', seedLog);
  const [toast, showToast] = useToast();
  const [sheet, setSheet] = useState<{ mode: 'new'; draft: Draft } | { mode: 'edit'; habit: Habit } | null>(null);
  const [undo, setUndo] = useState<{ text: string; restore: () => void } | null>(null);

  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), 7000);
    return () => clearTimeout(t);
  }, [undo]);

  useStartBlank(() => {
    const seeded = new Set(SEEDS.map((s) => s.id));
    setHabits((list) => list.filter((h) => !seeded.has(h.id)));
    setLog((l) => Object.fromEntries(Object.entries(l).filter(([id]) => !seeded.has(id))));
    setUndo(null);
    setSheet(null);
    showToast('انمسحت العادات');
  });

  const habit = page === 'habit' ? habits.find((h) => h.id === param) : undefined;
  const titles: Record<Page, string> = { today: 'اليوم', habit: habit?.name ?? 'عادة غير موجودة', year: 'السجل', add: 'عادة جديدة', reminders: 'التذكيرات' };
  useTitle(`${titles[page]} | عادة`);

  const sets = new Map(habits.map((h) => [h.id, new Set(log[h.id] ?? [])]));

  const toggle = (id: string, iso: string) => {
    const done = sets.get(id);
    if (!done) return;
    const on = done.has(iso);
    setLog((l) => ({ ...l, [id]: on ? (l[id] ?? []).filter((d) => d !== iso) : [...(l[id] ?? []), iso] }));
    // backfilling before the creation date moves the habit's start with it
    if (!on) setHabits((list) => list.map((h) => (h.id === id && iso < h.created ? { ...h, created: iso } : h)));
    if (!on && iso === todayIso() && habits.every((h) => h.id === id || sets.get(h.id)?.has(iso) || metBefore(sets.get(h.id) ?? new Set(), h.target, iso))) showToast('تسجلت كل عادات اليوم');
  };
  const update = (id: string, patch: Partial<Habit>) => setHabits((list) => list.map((h) => (h.id === id ? { ...h, ...patch } : h)));

  const save = (draft: Draft) => {
    if (sheet?.mode === 'edit') {
      update(sheet.habit.id, draft);
      showToast('حفظت التعديلات');
    } else {
      setHabits((list) => [...list, { ...draft, tpl: sheet?.mode === 'new' ? sheet.draft.tpl : undefined, id: uid(), created: todayIso() }]);
      showToast(`أضيفت ${draft.name}`);
      go('today');
    }
    setSheet(null);
  };

  const remove = (target: Habit) => {
    const at = habits.findIndex((h) => h.id === target.id);
    const days = log[target.id] ?? [];
    setHabits((list) => list.filter((h) => h.id !== target.id));
    setLog((l) => Object.fromEntries(Object.entries(l).filter(([id]) => id !== target.id)));
    setUndo({
      text: `انحذفت ${target.name}`,
      restore: () => {
        setHabits((list) => [...list.slice(0, at), target, ...list.slice(at)]);
        setLog((l) => ({ ...l, [target.id]: days }));
      },
    });
    go('today');
  };

  const copy = (text: string) => {
    const failed = () => showToast('ما قدرنا ننسخ الملخص', 'err');
    if (!navigator.clipboard) return failed();
    navigator.clipboard.writeText(text).then(() => showToast('انتسخ الملخص، الصقه في واتساب'), failed);
  };

  const data: Data = { habits, sets, toggle, href, go };
  const taken = habits.filter((h) => sheet?.mode !== 'edit' || h.id !== sheet.habit.id).map((h) => h.name);
  const remaining = habits.filter((h) => !sets.get(h.id)?.has(todayIso()) && !metBefore(sets.get(h.id) ?? new Set(), h.target, todayIso())).length;

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      tabs={
        <nav className={x.nav} aria-label="أقسام التطبيق">
          {NAV.map((item) => {
            const current = (page === 'habit' ? 'today' : page) === item.id;
            return (
              <Link key={item.id} to={href(item.id)} go={() => go(item.id)} current={current}>
                {item.label}
                {item.id === 'today' && remaining > 0 && <span className={x.num}> ({remaining})</span>}
              </Link>
            );
          })}
        </nav>
      }
      overlay={
        <>
          {sheet && (
            <Sheet title={sheet.mode === 'edit' ? 'تعديل العادة' : 'عادة جديدة'} onClose={() => setSheet(null)}>
              <HabitForm initial={sheet.mode === 'edit' ? sheet.habit : sheet.draft} taken={taken} submit={sheet.mode === 'edit' ? 'احفظ التعديلات' : 'أضف العادة'} onSave={({ name, glyph, target, time, remind }) => save({ name, glyph, target, time, remind })} />
            </Sheet>
          )}
          {undo && (
            <div className={x.undo} role="status">
              <span>{undo.text}</span>
              <button
                type="button"
                onClick={() => {
                  undo.restore();
                  setUndo(null);
                }}
              >
                تراجع
              </button>
            </div>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      <div className={x.page}>
        <p className={x.brandStrip}>عادة</p>
        {page === 'today' && <Today {...data} />}
        {page === 'habit' &&
          (habit ? (
            <Detail key={habit.id} habit={habit} data={data} onEdit={() => setSheet({ mode: 'edit', habit })} onDelete={() => remove(habit)} />
          ) : (
            <>
              <h1 className={x.title}>عادة غير موجودة</h1>
              <Blank title="تفاصيل العادة" text="ما لقينا هذي العادة، يمكن انحذفت">
                <Link to={href('today')} go={() => go('today')} className={x.btnPrimary}>
                  ارجع لليوم
                </Link>
              </Blank>
            </>
          ))}
        {page === 'year' && <Year {...data} onCopy={copy} />}
        {page === 'add' && <Add habits={habits} go={go} onPick={(draft) => setSheet({ mode: 'new', draft })} />}
        {page === 'reminders' && <Reminders data={data} update={update} />}
      </div>
    </PhoneStage>
  );
}
