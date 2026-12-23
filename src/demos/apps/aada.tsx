import '@fontsource/baloo-bhaijaan-2/400.css';
import '@fontsource/baloo-bhaijaan-2/600.css';
import '@fontsource/baloo-bhaijaan-2/700.css';
import '@fontsource/baloo-bhaijaan-2/800.css';
import '@fontsource/lalezar/400.css';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import x from './aada.module.css';
import { Empty, PhoneStage, Sheet, TabBar, arCount, gDate, hijri, timeLabel, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, daysBetween, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';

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
  { id: 'body', label: 'الجسد' },
  { id: 'mind', label: 'الذهن' },
  { id: 'home', label: 'البيت والمال' },
];

const TEMPLATES: Template[] = [
  { id: 'water', name: 'شرب الماء', glyph: 'drop', target: 7, time: 480, cat: 'body', hint: 'ثمانية أكواب موزعة على اليوم' },
  { id: 'walk', name: 'المشي نصف ساعة', glyph: 'compass', target: 5, time: 1050, cat: 'body', hint: 'بعد العصر حين يبرد الجو' },
  { id: 'gym', name: 'تمرين القوة', glyph: 'dumbbell', target: 3, time: 1140, cat: 'body', hint: 'ثلاث حصص تكفي للبداية' },
  { id: 'sleep', name: 'النوم قبل 11', glyph: 'moon', target: 6, time: 1320, cat: 'body', hint: 'أطفئ الشاشة قبلها بنصف ساعة' },
  { id: 'fruit', name: 'حصتا فاكهة', glyph: 'leaf', target: 7, time: 780, cat: 'body', hint: 'واحدة صباحاً وأخرى عصراً' },
  { id: 'read', name: 'قراءة 20 صفحة', glyph: 'book', target: 7, time: 1260, cat: 'mind', hint: 'كتاب ورقي قبل النوم' },
  { id: 'journal', name: 'تدوين اليوم', glyph: 'edit', target: 5, time: 1290, cat: 'mind', hint: 'ثلاثة أسطر تكفي' },
  { id: 'calm', name: 'عشر دقائق هدوء', glyph: 'heart', target: 7, time: 360, cat: 'mind', hint: 'تنفس بطيء دون هاتف' },
  { id: 'lang', name: 'درس لغة', glyph: 'globe', target: 4, time: 960, cat: 'mind', hint: 'درس قصير أفضل من لا شيء' },
  { id: 'phone', name: 'ساعة بلا هاتف', glyph: 'phone', target: 7, time: 1200, cat: 'mind', hint: 'ضعه في غرفة أخرى' },
  { id: 'family', name: 'اتصال بالأهل', glyph: 'users', target: 2, time: 1110, cat: 'home', hint: 'مكالمة قصيرة بلا عجلة' },
  { id: 'tidy', name: 'ترتيب البيت', glyph: 'home', target: 4, time: 1020, cat: 'home', hint: 'ربع ساعة لزاوية واحدة' },
  { id: 'money', name: 'تسجيل المصروف', glyph: 'wallet', target: 7, time: 1350, cat: 'home', hint: 'دقيقة واحدة قبل النوم' },
];

const TIMES = Array.from({ length: 38 }, (_, i) => 300 + i * 30);
const WEEKDAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const WEEKDAY_INITIALS = ['ح', 'ن', 'ث', 'ر', 'خ', 'ج', 'س'];
const dayNames = (n: number) => arCount(n, 'يوم واحد', 'يومان', 'أيام', 'يوماً');
const weekNames = (n: number) => arCount(n, 'أسبوع واحد', 'أسبوعان', 'أسابيع', 'أسبوعاً');
const targetLabel = (t: number) => (t >= 7 ? 'كل يوم' : `${arCount(t, 'مرة', 'مرتان', 'مرات', 'مرة')} في الأسبوع`);

/* ───────── seed ───────── */
/** deterministic 0..1 from two integers, so the seeded history never changes between renders */
const noise = (a: number, b: number) => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

const SEEDS = [
  { id: 'water', rate: 0.86, run: 23, today: true },
  { id: 'read', rate: 0.72, run: 12, today: false },
  { id: 'walk', rate: 0.62, run: 4, today: true },
  { id: 'gym', rate: 0.4, run: 0, today: false },
  { id: 'sleep', rate: 0.66, run: 6, today: false },
];

function seedHabits(): Habit[] {
  const created = addDays(todayIso(), -364);
  return SEEDS.map(({ id }) => {
    const t = TEMPLATES.find((tp) => tp.id === id) as Template;
    return { id, name: t.name, glyph: t.glyph, target: t.target, time: t.time, remind: id !== 'gym', created };
  });
}

function seedLog(): Log {
  const today = todayIso();
  return Object.fromEntries(
    SEEDS.map((seed, h) => {
      const days: string[] = [];
      for (let back = 364; back >= 0; back--) {
        // habits build up over the year, with a clean run right before today
        const rate = seed.rate - (back / 364) * 0.25;
        const done = back === 0 ? seed.today : back <= seed.run ? true : back === seed.run + 1 ? false : noise(h + 1, back) < rate;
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

const streakText = (n: number, target: number) => (target >= 7 ? dayNames(n) : weekNames(n));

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

function Flame({ size, lit = true }: { size: number; lit?: boolean }) {
  return (
    <svg className={`${x.flame} ${lit ? '' : x.flameOff}`} width={size} height={size * 1.2} viewBox="0 0 100 120" aria-hidden="true">
      <path className={x.flameOuter} d="M52 4c4 22 40 38 40 70 0 25-19 42-42 42S8 99 8 76c0-17 9-28 19-38 1 11 6 17 12 19C35 34 42 17 52 4Z" />
      <path className={x.flameInner} d="M51 52c3 13 22 22 22 39 0 13-10 22-23 22s-22-9-22-21c0-11 7-17 12-23 1 6 3 9 7 10-2-12 0-20 4-27Z" />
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
        <rect key={iso} x={w * CELL} y={16 + d * CELL} width={11} height={11} rx={3} className={`${x.cell} ${x[`l${level(iso)}`]} ${iso === selected ? x.cellOn : ''}`} onClick={() => onSelect(iso)}>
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

/** the big satisfying check: fills, pops and throws sparks when it turns on */
function Check({ on, burst, label, onToggle }: { on: boolean; burst: boolean; label: string; onToggle: () => void }) {
  return (
    <button type="button" className={`${x.check} ${on ? x.checkOn : ''} ${burst ? x.burst : ''}`} aria-pressed={on} aria-label={label} onClick={onToggle}>
      <span className={x.checkDisc}>
        <Icon name="check" size={24} />
      </span>
      {burst && (
        <span className={x.sparks} aria-hidden="true">
          {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
            <i key={a} style={{ rotate: `${a}deg` }} />
          ))}
        </span>
      )}
    </button>
  );
}

/* ───────── habit form (template, custom and edit) ───────── */
type Draft = Pick<Habit, 'name' | 'glyph' | 'target' | 'time' | 'remind'>;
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
    if (name.length < 2) return setError('اكتب اسماً من حرفين على الأقل.');
    if (taken.includes(name)) return setError('لديك عادة بهذا الاسم. اختر اسماً مختلفاً.');
    setError('');
    run(() => onSave({ ...draft, name }), 600);
  };
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  return (
    <form className={x.form} onSubmit={send} noValidate>
      <label className={s.field}>
        <span>اسم العادة</span>
        <input className={s.input} value={draft.name} maxLength={30} aria-invalid={!!error} aria-describedby={error ? 'aada-name-err' : undefined} onChange={(e) => set({ name: e.target.value })} />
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
      <label className={s.field}>
        <span>وقت التذكير</span>
        <select className={s.input} value={draft.time} onChange={(e) => set({ time: Number(e.target.value) })}>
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
      <button type="submit" className={`${s.btnPrimary} ${x.cta}`} disabled={pending}>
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
  burst: string;
  href: Href;
  go: Go;
}

function Today({ habits, sets, toggle, burst, href, go }: Data) {
  const today = todayIso();
  const [day, setDay] = useState(today);
  const active = habits.filter((h) => h.created <= day);
  const doneCount = active.filter((h) => sets.get(h.id)?.has(day)).length;
  const any = new Set(habits.flatMap((h) => [...(sets.get(h.id) ?? [])]));
  const run = dayRun(any);
  const all = active.length > 0 && doneCount === active.length;
  const sorted = [...active].sort((a, b) => a.time - b.time);
  return (
    <>
      <header className={x.hero}>
        <div className={x.heroText}>
          <h1>{day === today ? 'عادات اليوم' : `عادات ${WEEKDAYS[weekday(day)]}`}</h1>
          <p>
            {gDate(day)}، {hijri(day)}
          </p>
          <p className={x.heroCount}>
            {all ? 'أتممت كل شيء. أحسنت.' : active.length ? `أنجزت ${doneCount} من ${active.length}` : 'لا عادات في هذا اليوم'}
          </p>
        </div>
        <Link to={href('year')} go={() => go('year')} className={x.streakBadge}>
          <Flame size={92} lit={run > 0} />
          <b className={s.num}>{run}</b>
          <span>أيام متتالية</span>
        </Link>
      </header>

      <div className={x.strip} role="group" aria-label="اختر يوماً من الأيام السبعة الأخيرة">
        {[6, 5, 4, 3, 2, 1, 0].map((back) => {
          const iso = addDays(today, -back);
          const list = habits.filter((h) => h.created <= iso);
          const share = list.length ? list.filter((h) => sets.get(h.id)?.has(iso)).length / list.length : 0;
          return (
            <button key={iso} type="button" aria-pressed={day === iso} aria-label={`${gDate(iso)}، الإنجاز ${Math.round(share * 100)} بالمئة`} onClick={() => setDay(iso)}>
              <span>{back === 0 ? 'اليوم' : WEEKDAYS[weekday(iso)].replace('ال', '')}</span>
              <i style={{ ['--share' as string]: share }} />
              <b className={s.num}>{Number(iso.slice(8))}</b>
            </button>
          );
        })}
      </div>

      {sorted.length === 0 ? (
        <Empty
          icon="plus"
          title={habits.length ? 'لم تكن لديك عادات بعد' : 'ابدأ بعادتك الأولى'}
          hint="اختر قالباً جاهزاً وعدله كما تريد."
          action={
            <Link to={href('add')} go={() => go('add')} className={s.btnPrimary}>
              أضف عادة
            </Link>
          }
        />
      ) : (
        <ul className={x.habits}>
          {sorted.map((h) => {
            const done = sets.get(h.id) ?? new Set<string>();
            const on = done.has(day);
            const count = weekCount(done, weekStart(day));
            const st = streaks(done, h.target);
            return (
              <li key={h.id} className={on ? x.rowDone : ''}>
                <Link to={href('habit', h.id)} go={() => go('habit', h.id)} className={x.habitLink}>
                  <span className={x.glyph}>
                    <Glyph name={h.glyph} />
                  </span>
                  <span className={x.habitBody}>
                    <strong>{h.name}</strong>
                    <span className={x.pips} aria-label={`${count} من ${h.target} هذا الأسبوع`} role="img">
                      {Array.from({ length: h.target }, (_, i) => (
                        <i key={i} className={i < count ? x.pipOn : ''} />
                      ))}
                    </span>
                    <small>
                      {st.now > 0 ? `سلسلة ${streakText(st.now, h.target)}` : 'ابدأ سلسلة جديدة'}
                    </small>
                  </span>
                </Link>
                <Check on={on} burst={burst === `${h.id}|${day}`} label={`${on ? 'ألغ إنجاز' : 'أنجزت'} ${h.name}`} onToggle={() => toggle(h.id, day)} />
              </li>
            );
          })}
        </ul>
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
  return (
    <>
      <header className={x.detailHead}>
        <Link to={data.href('today')} go={() => data.go('today')} className={x.back}>
          <Icon name="arrowR" />
          <span>اليوم</span>
        </Link>
        <span className={x.glyphBig}>
          <Glyph name={habit.glyph} size={30} />
        </span>
        <h1>{habit.name}</h1>
        <p>
          {targetLabel(habit.target)}، التذكير {habit.remind ? timeLabel(habit.time) : 'متوقف'}
        </p>
      </header>

      <section className={x.fire} aria-label="السلسلة">
        <Flame size={64} lit={st.now > 0} />
        <div>
          <strong>{streakText(st.now, habit.target)}</strong>
          <span>سلسلتك الحالية</span>
        </div>
        <dl>
          <div>
            <dt>الأفضل</dt>
            <dd>{streakText(st.best, habit.target)}</dd>
          </div>
          <div>
            <dt>المجموع</dt>
            <dd>{dayNames(done.size)}</dd>
          </div>
        </dl>
      </section>

      <section className={x.block}>
        <h2>هدف هذا الأسبوع</h2>
        <div className={x.meter} role="progressbar" aria-label="تقدم الأسبوع" aria-valuemin={0} aria-valuemax={habit.target} aria-valuenow={Math.min(week, habit.target)}>
          {Array.from({ length: habit.target }, (_, i) => (
            <i key={i} className={i < week ? x.pipOn : ''} />
          ))}
        </div>
        <p className={x.muted}>{week >= habit.target ? 'حققت هدف الأسبوع.' : `بقي ${arCount(habit.target - week, 'إنجاز واحد', 'إنجازان', 'إنجازات', 'إنجازاً')} لتحقيق الهدف.`}</p>
      </section>

      <section className={x.block}>
        <div className={x.calHead}>
          <h2>{gDate(monthIso, { month: 'long', year: 'numeric' })}</h2>
          <button type="button" aria-label="الشهر السابق" disabled={offset >= 11} onClick={() => setOffset(offset + 1)}>
            <Icon name="chevR" />
          </button>
          <button type="button" aria-label="الشهر التالي" disabled={offset === 0} onClick={() => setOffset(offset - 1)}>
            <Icon name="chevL" />
          </button>
        </div>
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
                <span className={s.num}>{i + 1}</span>
                {on && <Icon name="check" size={11} />}
              </button>
            );
          })}
        </div>
        <p className={x.muted}>اضغط أي يوم مضى لتسجيله أو إلغائه.</p>
      </section>

      <section className={x.block}>
        <h2>سنتك مع هذه العادة</h2>
        <Heatmap level={(iso) => (done.has(iso) ? 4 : 0)} selected={day} onSelect={setDay} label={`خريطة سنة ${habit.name}، ${dayNames(done.size)} منجزة`} />
        <p className={x.muted}>{done.has(day) ? 'أنجزت في هذا اليوم.' : 'لم تنجز في هذا اليوم.'}</p>
      </section>

      <div className={x.actions}>
        <button type="button" className={`${s.btn} ${x.tap}`} onClick={onEdit}>
          <Icon name="edit" />
          عدل العادة
        </button>
        <button type="button" className={`${s.btnDanger} ${x.tap}`} onClick={onDelete}>
          <Icon name="trash" />
          احذف
        </button>
      </div>
    </>
  );
}

/* ───────── year and stats ───────── */
function Year({ habits, sets, toggle, href, go }: Data) {
  const today = todayIso();
  const [filter, setFilter] = useState('all');
  const [day, setDay] = useState(today);
  const chosen = habits.filter((h) => filter === 'all' || h.id === filter);
  const share = (iso: string) => {
    const list = chosen.filter((h) => h.created <= iso);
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
  const listed = chosen.filter((h) => h.created <= day);

  if (!habits.length)
    return (
      <>
        <header className={x.pageHead}>
          <h1>سنتك</h1>
        </header>
        <Empty
          icon="chart"
          title="لا بيانات بعد"
          hint="أضف عادة وسجلها لتظهر خريطتك."
          action={
            <Link to={href('add')} go={() => go('add')} className={s.btnPrimary}>
              أضف عادة
            </Link>
          }
        />
      </>
    );

  return (
    <>
      <header className={x.pageHead}>
        <h1>سنتك</h1>
        <p>
          {dayNames(activeDays)} من الحركة، منها {dayNames(fullDays)} كاملة.
        </p>
      </header>

      <div className={x.chips} role="group" aria-label="اعرض عادة">
        {[{ id: 'all', name: 'كل العادات' }, ...habits].map((h) => (
          <button key={h.id} type="button" aria-pressed={filter === h.id} onClick={() => setFilter(h.id)}>
            {h.name}
          </button>
        ))}
      </div>

      <section className={x.block}>
        <h2 className={x.srOnly}>خريطة السنة</h2>
        <Heatmap level={level} selected={day} onSelect={setDay} label={`خريطة 53 أسبوعاً، ${dayNames(activeDays)} فيها إنجاز`} />
        {listed.length === 0 ? (
          <p className={x.muted}>لم تبدأ هذه العادة في ذلك اليوم.</p>
        ) : (
          <ul className={x.dayList}>
            {listed.map((h) => {
              const on = !!sets.get(h.id)?.has(day);
              return (
                <li key={h.id}>
                  <button type="button" aria-pressed={on} onClick={() => toggle(h.id, day)}>
                    <Glyph name={h.glyph} size={18} />
                    <span>{h.name}</span>
                    <em>{on ? 'منجزة' : 'لم تنجز'}</em>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className={x.block}>
        <h2>أيام الأسبوع</h2>
        <p className={x.muted}>
          أقوى أيامك {best.name} خلال آخر 13 أسبوعاً.
        </p>
        <div className={x.bars} role="img" aria-label={byWeekday.map((d) => `${d.name} ${d.value} بالمئة`).join('، ')}>
          {byWeekday.map((d) => (
            <div key={d.name} className={d.name === best.name ? x.barBest : ''}>
              <b className={s.num}>{d.value}%</b>
              <i style={{ height: `${Math.max(4, d.value)}px` }} />
              <span>{d.name.replace('ال', '')}</span>
            </div>
          ))}
        </div>
      </section>

      <section className={x.block}>
        <h2>الالتزام في آخر 30 يوماً</h2>
        <ul className={x.ranking}>
          {ranking.map(({ h, rate }) => (
            <li key={h.id}>
              <Link to={href('habit', h.id)} go={() => go('habit', h.id)}>
                <span>{h.name}</span>
                <b className={s.num}>{rate}%</b>
                <i>
                  <i style={{ transform: `scaleX(${rate / 100})` }} />
                </i>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

/* ───────── templates ───────── */
function Add({ habits, onPick }: { habits: Habit[]; onPick: (d: Draft) => void }) {
  const [cat, setCat] = useState<Cat | 'all'>('all');
  const [query, setQuery] = useState('');
  const q = query.trim();
  const list = TEMPLATES.filter((t) => (cat === 'all' || t.cat === cat) && (!q || t.name.includes(q) || t.hint.includes(q)));
  const names = new Set(habits.map((h) => h.name));
  return (
    <>
      <header className={x.pageHead}>
        <h1>عادة جديدة</h1>
        <p>ابدأ من قالب، أو اكتب عادتك بنفسك.</p>
      </header>
      <div className={x.tools}>
        <input className={s.input} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث في القوالب" aria-label="ابحث في القوالب" />
        <button type="button" className={`${s.btnPrimary} ${x.tap}`} onClick={() => onPick({ name: q, glyph: 'star', target: 7, time: 1200, remind: true })}>
          <Icon name="plus" />
          من الصفر
        </button>
      </div>
      <div className={x.chips} role="group" aria-label="تصنيف القوالب">
        {CATS.map((c) => (
          <button key={c.id} type="button" aria-pressed={cat === c.id} onClick={() => setCat(c.id)}>
            {c.label}
          </button>
        ))}
      </div>
      {list.length === 0 ? (
        <Empty
          icon="search"
          title="لا قوالب تطابق بحثك"
          hint="جرب كلمة أقصر أو أنشئها من الصفر."
          action={
            <button
              type="button"
              className={`${s.btn} ${x.tap}`}
              onClick={() => {
                setQuery('');
                setCat('all');
              }}
            >
              امسح البحث
            </button>
          }
        />
      ) : (
        <ul className={x.templates}>
          {list.map((t) => {
            const added = names.has(t.name);
            return (
              <li key={t.id}>
                <button type="button" disabled={added} onClick={() => onPick({ name: t.name, glyph: t.glyph, target: t.target, time: t.time, remind: true })}>
                  <span className={x.glyph}>
                    <Glyph name={t.glyph} />
                  </span>
                  <strong>{t.name}</strong>
                  <small>{t.hint}</small>
                  <em>{added ? 'مضافة' : targetLabel(t.target)}</em>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

/* ───────── reminders ───────── */
function Reminders({ data, update }: { data: Data; update: (id: string, patch: Partial<Habit>) => void }) {
  const [preview, setPreview] = useState<Habit | null>(null);
  useEffect(() => {
    if (!preview) return;
    const t = setTimeout(() => setPreview(null), 5000);
    return () => clearTimeout(t);
  }, [preview]);
  const list = [...data.habits].sort((a, b) => a.time - b.time);
  const on = list.filter((h) => h.remind);
  const today = todayIso();
  return (
    <>
      <header className={x.pageHead}>
        <h1>التذكيرات</h1>
        <p>{on.length ? `${arCount(on.length, 'تذكير واحد مفعل', 'تذكيران مفعلان', 'تذكيرات مفعلة', 'تذكيراً مفعلاً')}، أولها ${timeLabel(on[0].time)}.` : 'كل التذكيرات متوقفة.'}</p>
      </header>
      <div aria-live="polite">
        {preview && (
          <div className={x.notice}>
            <Flame size={30} />
            <div>
              <strong>حان وقت {preview.name}</strong>
              <small>معاينة لشكل التنبيه، {timeLabel(preview.time)}</small>
            </div>
            <button type="button" aria-label="أخف المعاينة" onClick={() => setPreview(null)}>
              <Icon name="x" />
            </button>
          </div>
        )}
      </div>
      {list.length === 0 ? (
        <Empty
          icon="bell"
          title="لا تذكيرات"
          hint="أضف عادة لتحدد وقت تذكيرها."
          action={
            <Link to={data.href('add')} go={() => data.go('add')} className={s.btnPrimary}>
              أضف عادة
            </Link>
          }
        />
      ) : (
        <ol className={x.timeline}>
          {list.map((h) => (
            <li key={h.id} className={h.remind ? '' : x.muteRow}>
              <div className={x.reminderTop}>
                <span className={x.glyph}>
                  <Glyph name={h.glyph} />
                </span>
                <span className={x.habitBody}>
                  <strong>{h.name}</strong>
                  <small>{data.sets.get(h.id)?.has(today) ? 'أنجزت اليوم' : h.remind ? 'تنتظرك اليوم' : 'بلا تذكير'}</small>
                </span>
                <button type="button" className={x.switch} role="switch" aria-checked={h.remind} aria-label={`تذكير ${h.name}`} onClick={() => update(h.id, { remind: !h.remind })}>
                  <i />
                </button>
              </div>
              <div className={x.reminderBottom}>
                <select className={s.input} aria-label={`وقت تذكير ${h.name}`} value={h.time} disabled={!h.remind} onChange={(e) => update(h.id, { time: Number(e.target.value) })}>
                  {TIMES.map((t) => (
                    <option key={t} value={t}>
                      {timeLabel(t)}
                    </option>
                  ))}
                </select>
                <button type="button" className={`${s.btn} ${x.tap}`} disabled={!h.remind} onClick={() => setPreview(h)}>
                  عاين التنبيه
                </button>
              </div>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}

/* ───────── app ───────── */
export default function Aada() {
  const { page, param, go, href } = useRoute('aada', PAGES, PAGES[0]);
  const [habits, setHabits] = usePersisted<Habit[]>('aada:habits', seedHabits);
  const [log, setLog] = usePersisted<Log>('aada:log', seedLog);
  const [toast, showToast] = useToast();
  const [sheet, setSheet] = useState<{ mode: 'new'; draft: Draft } | { mode: 'edit'; habit: Habit } | null>(null);
  const [confirm, setConfirm] = useState<Habit | null>(null);
  const [burst, setBurst] = useState('');

  useEffect(() => {
    if (!burst) return;
    const t = setTimeout(() => setBurst(''), 700);
    return () => clearTimeout(t);
  }, [burst]);

  const habit = page === 'habit' ? habits.find((h) => h.id === param) : undefined;
  const titles: Record<Page, string> = { today: 'اليوم', habit: habit?.name ?? 'عادة غير موجودة', year: 'سنتك', add: 'عادة جديدة', reminders: 'التذكيرات' };
  useTitle(`${titles[page]} — عادة`);

  const sets = new Map(habits.map((h) => [h.id, new Set(log[h.id] ?? [])]));

  const toggle = (id: string, iso: string) => {
    const done = sets.get(id);
    if (!done) return;
    const on = done.has(iso);
    setLog((l) => ({ ...l, [id]: on ? (l[id] ?? []).filter((d) => d !== iso) : [...(l[id] ?? []), iso] }));
    // backfilling before the creation date moves the habit's start with it
    if (!on) setHabits((list) => list.map((h) => (h.id === id && iso < h.created ? { ...h, created: iso } : h)));
    setBurst(on ? '' : `${id}|${iso}`);
    if (!on && iso === todayIso() && habits.every((h) => h.id === id || sets.get(h.id)?.has(iso))) showToast('اكتمل يومك. الشعلة مستمرة.');
  };
  const update = (id: string, patch: Partial<Habit>) => setHabits((list) => list.map((h) => (h.id === id ? { ...h, ...patch } : h)));

  const save = (draft: Draft) => {
    if (sheet?.mode === 'edit') {
      update(sheet.habit.id, draft);
      showToast('حفظت التعديلات');
    } else {
      setHabits((list) => [...list, { ...draft, id: uid(), created: todayIso() }]);
      showToast(`أضيفت ${draft.name}`);
      go('today');
    }
    setSheet(null);
  };

  const remove = () => {
    if (!confirm) return;
    setHabits((list) => list.filter((h) => h.id !== confirm.id));
    setLog((l) => Object.fromEntries(Object.entries(l).filter(([id]) => id !== confirm.id)));
    showToast(`حذفت ${confirm.name}`);
    setConfirm(null);
    go('today');
  };

  const data: Data = { habits, sets, toggle, burst, href, go };
  const taken = habits.filter((h) => sheet?.mode !== 'edit' || h.id !== sheet.habit.id).map((h) => h.name);
  const remaining = habits.filter((h) => !sets.get(h.id)?.has(todayIso())).length;

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      aside={
        <div className={x.brand}>
          <Flame size={120} />
          <p className={x.wordmark}>عادة</p>
          <p>خطوة صغيرة كل يوم، وسلسلة لا تريد أن تقطعها.</p>
        </div>
      }
      tabs={
        <TabBar<Page>
          current={page === 'habit' ? 'today' : page}
          href={(p) => href(p)}
          go={(p) => go(p)}
          items={[
            { id: 'today', label: 'اليوم', icon: 'check', count: remaining },
            { id: 'year', label: 'سنتك', icon: 'chart' },
            { id: 'add', label: 'أضف', icon: 'plus' },
            { id: 'reminders', label: 'التذكيرات', icon: 'bell' },
          ]}
        />
      }
      overlay={
        <>
          {sheet && (
            <Sheet title={sheet.mode === 'edit' ? 'عدل العادة' : 'عادة جديدة'} onClose={() => setSheet(null)}>
              <HabitForm initial={sheet.mode === 'edit' ? sheet.habit : sheet.draft} taken={taken} submit={sheet.mode === 'edit' ? 'احفظ التعديلات' : 'أضف العادة'} onSave={({ name, glyph, target, time, remind }) => save({ name, glyph, target, time, remind })} />
            </Sheet>
          )}
          {confirm && (
            <Dialog title={`حذف ${confirm.name}؟`} onClose={() => setConfirm(null)}>
              <p className={x.muted}>يحذف سجلها وسلسلتها ولا يمكن استرجاعهما.</p>
              <div className={s.row}>
                <button type="button" className={`${s.btn} ${x.tap}`} onClick={() => setConfirm(null)}>
                  تراجع
                </button>
                <button type="button" className={`${s.btnDanger} ${x.tap}`} onClick={remove}>
                  احذف العادة
                </button>
              </div>
            </Dialog>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      <div className={x.page}>
        {page === 'today' && <Today {...data} />}
        {page === 'habit' &&
          (habit ? (
            <Detail key={habit.id} habit={habit} data={data} onEdit={() => setSheet({ mode: 'edit', habit })} onDelete={() => setConfirm(habit)} />
          ) : (
            <>
              <header className={x.pageHead}>
                <h1>عادة غير موجودة</h1>
              </header>
              <Empty
                icon="search"
                title="لم نجد هذه العادة"
                hint="ربما حذفتها."
                action={
                  <Link to={href('today')} go={() => go('today')} className={s.btnPrimary}>
                    عد إلى اليوم
                  </Link>
                }
              />
            </>
          ))}
        {page === 'year' && <Year {...data} />}
        {page === 'add' && <Add habits={habits} onPick={(draft) => setSheet({ mode: 'new', draft })} />}
        {page === 'reminders' && <Reminders data={data} update={update} />}
      </div>
    </PhoneStage>
  );
}
