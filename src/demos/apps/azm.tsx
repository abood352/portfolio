import '@fontsource/rubik/500.css';
import '@fontsource/rubik/600.css';
import '@fontsource/rubik/700.css';
import '@fontsource/rubik/800.css';
import '@fontsource/rubik/900.css';
import { useEffect, useState, type FormEvent } from 'react';
import { arCount, PhoneStage, TabBar, Sheet, Empty, sar, gDate, timeLabel, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, daysBetween, fmt, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, s, Toast } from '../ui';
import z from './azm.module.css';

/* ───────── البيانات التجريبية ───────── */
type Muscle = 'chest' | 'back' | 'shoulders' | 'biceps' | 'triceps' | 'core' | 'quads' | 'hamstrings' | 'glutes' | 'calves';
const muscleLabel: Record<Muscle, string> = {
  chest: 'الصدر', back: 'الظهر', shoulders: 'الأكتاف', biceps: 'العضد الأمامي', triceps: 'العضد الخلفي',
  core: 'البطن', quads: 'الفخذ الأمامي', hamstrings: 'الفخذ الخلفي', glutes: 'المؤخرة', calves: 'السمانة',
};

interface Exercise {
  id: string;
  name: string;
  muscles: Muscle[];
  base: number;
  reps: number;
  sets: number;
  rest: number;
}
const exercises: Exercise[] = [
  { id: 'bench', name: 'ضغط الصدر بالبار', muscles: ['chest', 'triceps'], base: 70, reps: 8, sets: 4, rest: 120 },
  { id: 'ohp', name: 'ضغط الأكتاف واقفاً', muscles: ['shoulders', 'triceps'], base: 40, reps: 8, sets: 3, rest: 90 },
  { id: 'pushdown', name: 'دفع الحبل للعضد الخلفي', muscles: ['triceps'], base: 25, reps: 12, sets: 3, rest: 60 },
  { id: 'row', name: 'التجديف بالبار', muscles: ['back', 'biceps'], base: 60, reps: 10, sets: 4, rest: 120 },
  { id: 'pulldown', name: 'السحب العلوي', muscles: ['back', 'biceps'], base: 55, reps: 10, sets: 3, rest: 90 },
  { id: 'curl', name: 'ثني العضد بالدمبل', muscles: ['biceps'], base: 15, reps: 12, sets: 3, rest: 60 },
  { id: 'squat', name: 'القرفصاء الخلفية', muscles: ['quads', 'glutes', 'core'], base: 90, reps: 6, sets: 4, rest: 150 },
  { id: 'rdl', name: 'الرفعة الرومانية', muscles: ['hamstrings', 'glutes', 'back'], base: 80, reps: 8, sets: 3, rest: 120 },
  { id: 'calf', name: 'رفع السمانة', muscles: ['calves'], base: 60, reps: 15, sets: 3, rest: 60 },
];
const exById = (id: string) => exercises.find((e) => e.id === id);

const plans = [
  { id: 'push', name: 'يوم الدفع', focus: 'الصدر والأكتاف', ex: ['bench', 'ohp', 'pushdown'] },
  { id: 'pull', name: 'يوم السحب', focus: 'الظهر والعضد', ex: ['row', 'pulldown', 'curl'] },
  { id: 'legs', name: 'يوم الأرجل', focus: 'الفخذان والسمانة', ex: ['squat', 'rdl', 'calf'] },
];

interface SetLog {
  id: string;
  ex: string;
  w: number;
  r: number;
}
interface Session {
  id: string;
  date: string;
  plan: string;
  sets: SetLog[];
}
interface Draft {
  plan: string;
  sets: SetLog[];
}
interface Weigh {
  date: string;
  kg: number;
}
type Section = 'men' | 'women';
type Kind = 'strength' | 'cardio' | 'mobility';
type Booking = 'booked' | 'wait';
interface Membership {
  plan: PlanId;
  end: string;
  frozenUntil: string;
  balance: number;
}

const t0 = todayIso();
const round = (n: number) => Math.round(n / 2.5) * 2.5;

function seedSessions(): Session[] {
  const ago = [48, 45, 41, 38, 34, 32, 29, 27, 24, 22, 19, 17, 13, 11, 10, 8, 6, 4, 3, 1];
  return ago.map((days, i) => {
    const plan = plans[i % plans.length];
    const sets = plan.ex.flatMap((exId) => {
      const ex = exById(exId)!;
      const w = round(ex.base * (1 - days / 320));
      return Array.from({ length: ex.sets }, (_, n) => ({ id: `s${i}-${exId}-${n}`, ex: exId, w, r: ex.reps - (n === ex.sets - 1 ? 1 : 0) }));
    });
    return { id: `w${i + 1}`, date: addDays(t0, -days), plan: plan.id, sets };
  });
}
const seedWeights: Weigh[] = [56, 49, 42, 35, 28, 21, 14, 7, 2].map((d, i) => ({ date: addDays(t0, -d), kg: [86.4, 85.9, 85.6, 84.8, 84.9, 84.1, 83.6, 83.4, 82.9][i] }));
const seedMember: Membership = { plan: 'quarter', end: addDays(t0, 24), frozenUntil: '', balance: 30 };

const memberPlans = {
  month: { label: 'شهري', days: 30, price: 349 },
  quarter: { label: 'ربع سنوي', days: 90, price: 899 },
  year: { label: 'سنوي', days: 365, price: 2899 },
} as const;
type PlanId = keyof typeof memberPlans;

const kindLabel: Record<Kind, string> = { strength: 'قوة', cardio: 'لياقة', mobility: 'مرونة' };
const sectionLabel: Record<Section, string> = { men: 'قسم الرجال', women: 'قسم النساء' };
const hours: Record<Section, string> = { men: 'يومياً من 5:00 ص إلى 12:00 ص', women: 'يومياً من 6:00 ص إلى 11:00 م' };
const templates: { key: string; name: string; coach: string; section: Section; kind: Kind; at: number; mins: number; cap: number }[] = [
  { key: 'hiit', name: 'تدريب متقطع عالي الشدة', coach: 'ماجد الشهري', section: 'men', kind: 'cardio', at: 6 * 60 + 30, mins: 40, cap: 14 },
  { key: 'lift', name: 'أساسيات رفع الأثقال', coach: 'تركي القحطاني', section: 'men', kind: 'strength', at: 17 * 60, mins: 60, cap: 10 },
  { key: 'spin', name: 'الدراجة الثابتة', coach: 'سلطان الحربي', section: 'men', kind: 'cardio', at: 19 * 60 + 15, mins: 45, cap: 18 },
  { key: 'stretch', name: 'إطالة وحركة المفاصل', coach: 'ياسر الدوسري', section: 'men', kind: 'mobility', at: 21 * 60, mins: 30, cap: 12 },
  { key: 'pilates', name: 'بيلاتس', coach: 'نورة السبيعي', section: 'women', kind: 'mobility', at: 9 * 60, mins: 50, cap: 12 },
  { key: 'pump', name: 'القوة بالأوزان', coach: 'ريم المطيري', section: 'women', kind: 'strength', at: 16 * 60 + 30, mins: 45, cap: 14 },
  { key: 'burn', name: 'حرق الدهون', coach: 'أسماء الغامدي', section: 'women', kind: 'cardio', at: 18 * 60, mins: 40, cap: 16 },
];

interface GymClass {
  id: string;
  date: string;
  name: string;
  coach: string;
  section: Section;
  kind: Kind;
  at: number;
  mins: number;
  cap: number;
  taken: number;
  waiting: number;
}
const hash = (text: string) => [...text].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 100003, 7);
function schedule(): GymClass[] {
  return Array.from({ length: 7 }, (_, d) => addDays(t0, d)).flatMap((date) =>
    templates.map(({ key, ...t }) => {
      const id = `${date}-${key}`;
      const h = hash(id);
      const taken = h % 3 === 0 ? t.cap : Math.max(3, t.cap - 1 - (h % 7));
      return { ...t, id, date, taken, waiting: taken === t.cap ? h % 4 : 0 };
    }),
  );
}
const isOver = (c: GymClass) => {
  const now = new Date();
  return c.date === t0 && c.at <= now.getHours() * 60 + now.getMinutes();
};

/* ───────── حسابات ───────── */
const e1rm = (x: SetLog) => x.w * (1 + x.r / 30);
/** معرّفات المجموعات التي حطمت أفضل أداء سابق للتمرين نفسه. */
function records(before: Session[], sets: SetLog[]) {
  const best: Record<string, number> = {};
  for (const session of before) for (const x of session.sets) best[x.ex] = Math.max(best[x.ex] ?? 0, e1rm(x));
  const out = new Set<string>();
  for (const x of sets) {
    if (best[x.ex] !== undefined && e1rm(x) > best[x.ex] + 0.01) out.add(x.id);
    if (best[x.ex] !== undefined) best[x.ex] = Math.max(best[x.ex], e1rm(x));
  }
  return out;
}
/** عدد الجلسات المتتالية: لا يفصل بين جلستين أكثر من يوم راحة واحد. */
function streakOf(history: Session[]) {
  const dates = [...new Set(history.map((h) => h.date))].sort().reverse();
  let prev = t0;
  let n = 0;
  for (const d of dates) {
    if (daysBetween(d, prev) > 2) break;
    n += 1;
    prev = d;
  }
  return n;
}
function muscleSets(sets: SetLog[]) {
  const out: Partial<Record<Muscle, number>> = {};
  for (const x of sets) for (const m of exById(x.ex)?.muscles ?? []) out[m] = (out[m] ?? 0) + 1;
  return out;
}
const volume = (sets: SetLog[]) => sets.reduce((a, x) => a + x.w * x.r, 0);
const setsLabel = (n: number) => (n === 1 ? 'مجموعة واحدة' : n === 2 ? 'مجموعتان' : n >= 3 && n <= 10 ? `${n} مجموعات` : `${n} مجموعة`);
const sessionsLabel = (n: number) => (n === 1 ? 'جلسة واحدة' : n === 2 ? 'جلستان' : n >= 3 && n <= 10 ? `${n} جلسات` : `${n} جلسة`);
const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

/* ───────── مؤقت الراحة ───────── */
interface Rest {
  total: number;
  endAt: number;
  /** الثواني المتبقية عند الإيقاف المؤقت، أو null أثناء العد */
  held: number | null;
}
function useRest() {
  const [rest, setRest] = useState<Rest | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const left = !rest ? 0 : (rest.held ?? Math.max(0, Math.ceil((rest.endAt - now) / 1000)));
  const running = !!rest && rest.held === null && left > 0;
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [running]);
  return {
    rest,
    left,
    start: (sec: number) => {
      setNow(Date.now());
      setRest({ total: sec, endAt: Date.now() + sec * 1000, held: null });
    },
    toggle: () => {
      setNow(Date.now());
      setRest((r) => (!r ? r : r.held === null ? { ...r, held: left } : { ...r, endAt: Date.now() + r.held * 1000, held: null }));
    },
    add: () => setRest((r) => (!r ? r : { ...r, total: r.total + 15, endAt: r.endAt + 15000, held: r.held === null ? null : r.held + 15 })),
    stop: () => setRest(null),
  };
}
type RestApi = ReturnType<typeof useRest>;

function RestRing({ api }: { api: RestApi }) {
  const { rest, left } = api;
  if (!rest) return null;
  const C = 2 * Math.PI * 52;
  const done = left === 0;
  return (
    <section className={z.rest} aria-label="مؤقت الراحة">
      <div className={z.ring} role="timer" aria-label={done ? 'انتهت الراحة' : `تبقى ${left} ثانية من الراحة`}>
        <svg viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="60" r="52" className={z.ringTrack} />
          <circle cx="60" cy="60" r="52" className={z.ringArc} strokeDasharray={C} strokeDashoffset={C * (1 - left / rest.total)} />
        </svg>
        <b className={s.num}>{clock(left)}</b>
      </div>
      <div className={z.restSide}>
        <strong role="status">{done ? 'انتهت الراحة، ابدأ مجموعتك' : rest.held !== null ? 'الراحة متوقفة' : 'استرح'}</strong>
        <div className={z.restBtns}>
          {!done && (
            <>
              <button type="button" className={z.round} onClick={api.toggle} aria-label={rest.held !== null ? 'متابعة المؤقت' : 'إيقاف المؤقت مؤقتاً'}>
                <Icon name={rest.held !== null ? 'play' : 'pause'} />
              </button>
              <button type="button" className={z.round} onClick={api.add} aria-label="أضف 15 ثانية">
                <span className={s.num}>+15</span>
              </button>
            </>
          )}
          <button type="button" className={z.round} onClick={api.stop} aria-label="إنهاء الراحة">
            <Icon name="x" />
          </button>
        </div>
      </div>
    </section>
  );
}

/* ───────── خريطة العضلات ───────── */
const front: [Muscle, string][] = [
  ['shoulders', 'M22 40q2-8 12-8l1 12q-7 0-13 7zM78 40q-2-8-12-8l-1 12q7 0 13 7z'],
  ['chest', 'M37 36h12v20q-10 2-14-6zM63 36H51v20q10 2 14-6z'],
  ['biceps', 'M22 53q6-8 11-4l-4 23h-9zM78 53q-6-8-11-4l4 23h9z'],
  ['core', 'M39 59h22l-3 33H42z'],
  ['quads', 'M36 101h13l-2 44H38zM64 101H51l2 44h9z'],
  ['calves', 'M38 153h9l-2 30h-5zM62 153h-9l2 30h5z'],
];
const rear: [Muscle, string][] = [
  ['shoulders', 'M22 40q2-8 12-8l1 12q-7 0-13 7zM78 40q-2-8-12-8l-1 12q7 0 13 7z'],
  ['back', 'M37 34h26l2 18-9 33H44l-9-33z'],
  ['triceps', 'M22 53q6-8 11-4l-4 23h-9zM78 53q-6-8-11-4l4 23h9z'],
  ['glutes', 'M37 90h12v20H36zM63 90H51v20h13z'],
  ['hamstrings', 'M36 113h13l-2 34H38zM64 113H51l2 34h9z'],
  ['calves', 'M37 153q5-5 11 0l-3 28h-5zM63 153q-5-5-11 0l3 28h5z'],
];
const silhouette = 'M50 4a12 12 0 0 1 8 21v5l14 3q10 4 10 16l3 34-4 14-8-1 1-13-6-22-3 30 3 22-3 37v34l5 9H52l-1-46-1-30-1 30-1 46H30l5-9v-34l-3-37 3-22-3-30-6 22 1 13-8 1-4-14 3-34q0-12 10-16l14-3v-5A12 12 0 0 1 50 4z';

function MuscleMap({ sets, title }: { sets: SetLog[]; title: string }) {
  const counts = muscleSets(sets);
  const list = (Object.keys(muscleLabel) as Muscle[]).filter((m) => counts[m]).sort((a, b) => counts[b]! - counts[a]!);
  const level = (m: Muscle) => (!counts[m] ? 0 : counts[m]! < 5 ? 1 : counts[m]! < 10 ? 2 : 3);
  const figure = (parts: [Muscle, string][], x: number) => (
    <g transform={`translate(${x} 0)`}>
      <path d={silhouette} className={z.skin} />
      {parts.map(([m, d]) => (
        <path key={m} d={d} className={`${z.muscle} ${z[`l${level(m)}`]}`} />
      ))}
    </g>
  );
  return (
    <section className={z.block}>
      <h2>{title}</h2>
      <div className={z.map}>
        <svg viewBox="0 0 220 196" role="img" aria-label={list.length ? `خريطة العضلات: ${list.map((m) => `${muscleLabel[m]} ${counts[m]}`).join('، ')}` : 'خريطة العضلات: لا مجموعات مسجلة'}>
          {figure(front, 0)}
          {figure(rear, 120)}
        </svg>
        <div className={z.mapCaps} aria-hidden="true">
          <span>أمامي</span>
          <span>خلفي</span>
        </div>
      </div>
      {list.length ? (
        <ul className={z.legend}>
          {list.map((m) => (
            <li key={m}>
              <i className={z[`k${level(m)}`]} />
              <span>{muscleLabel[m]}</span>
              <b className={s.num}>{counts[m]}</b>
            </li>
          ))}
        </ul>
      ) : (
        <p className={z.hint}>سجّل أول مجموعة وستضيء العضلة التي تعمل عليها.</p>
      )}
    </section>
  );
}

/* ───────── الرسم البياني ───────── */
function Chart({ points, unit, label }: { points: { date: string; v: number }[]; unit: string; label: string }) {
  if (points.length < 2) return <Empty icon="chart" title="نحتاج قياسين على الأقل" hint="أضف قياساً آخر ليظهر المنحنى." />;
  const vs = points.map((p) => p.v);
  const lo = Math.min(...vs);
  const span = Math.max(...vs) - lo || 1;
  const x = (i: number) => 14 + (i * 292) / (points.length - 1);
  const y = (v: number) => 112 - ((v - lo) / span) * 84;
  const line = points.map((p, i) => `${x(i)},${y(p.v)}`).join(' ');
  const last = points[points.length - 1];
  return (
    <figure className={z.chart}>
      <figcaption>
        <b className={s.num}>{last.v}</b> {unit}
        <small>
          التغير <span className={s.num}>{`${last.v >= points[0].v ? '+' : ''}${fmt(last.v - points[0].v, 1)}`}</span> {unit}
        </small>
      </figcaption>
      <svg viewBox="0 0 320 132" role="img" aria-label={`${label}: من ${points[0].v} إلى ${last.v} ${unit}`}>
        {[28, 70, 112].map((gy) => (
          <line key={gy} x1="0" x2="320" y1={gy} y2={gy} className={z.grid} />
        ))}
        <polygon points={`14,128 ${line} 306,128`} className={z.area} />
        <polyline points={line} className={z.line} />
        {points.map((p, i) => (
          <circle key={p.date + i} cx={x(i)} cy={y(p.v)} r={i === points.length - 1 ? 5 : 2.5} className={z.dot} />
        ))}
      </svg>
      <div className={z.axis}>
        <span>{gDate(points[0].date)}</span>
        <span>{gDate(last.date)}</span>
      </div>
    </figure>
  );
}

function Stepper({ label, value, step, min, max, unit, onChange }: { label: string; value: number; step: number; min: number; max: number; unit: string; onChange: (v: number) => void }) {
  const set = (v: number) => onChange(Math.min(max, Math.max(min, v)));
  return (
    <div className={z.stepper} role="group" aria-label={label}>
      <span>{label}</span>
      <output className={s.num} aria-live="polite">{value}</output>
      <small>{unit}</small>
      <div>
        <button type="button" onClick={() => set(value - step)} disabled={value <= min} aria-label={`أنقص ${label}`}>
          <Icon name="minus" />
        </button>
        <button type="button" onClick={() => set(value + step)} disabled={value >= max} aria-label={`زد ${label}`}>
          <Icon name="plus" />
        </button>
      </div>
    </div>
  );
}

function Missing({ text, to, go }: { text: string; to: string; go: () => void }) {
  return (
    <Empty
      icon="search"
      title={text}
      action={
        <Link to={to} go={go} className={`${s.btnPrimary} ${z.tall}`}>
          العودة
        </Link>
      }
    />
  );
}

const pages = ['today', 'workout', 'classes', 'progress', 'membership'] as const;
type Page = (typeof pages)[number];
const pageTitle: Record<Page, string> = { today: 'اليوم', workout: 'التمرين', classes: 'الحصص', progress: 'التقدم', membership: 'العضوية' };
const pageIcon: Record<Page, IconName> = { today: 'home', workout: 'dumbbell', classes: 'calendar', progress: 'chart', membership: 'card' };

export default function Azm() {
  const { page, param, go, href } = useRoute('azm', pages, 'today');
  const [history, setHistory] = usePersisted<Session[]>('azm:sessions', seedSessions);
  const [draft, setDraft] = usePersisted<Draft | null>('azm:draft', null);
  const [weights, setWeights] = usePersisted<Weigh[]>('azm:weights', seedWeights);
  const [bookings, setBookings] = usePersisted<Record<string, Booking>>('azm:bookings', {});
  const [member, setMember] = usePersisted<Membership>('azm:member', seedMember);

  const [active, setActive] = useState('');
  const [entry, setEntry] = useState<Record<string, { w: number; r: number }>>({});
  const [removed, setRemoved] = useState<{ set: SetLog; index: number } | null>(null);
  const [confirm, setConfirm] = useState<null | 'finish' | 'discard' | { cancel: GymClass }>(null);
  const [sheet, setSheet] = useState<null | 'freeze' | 'renew' | 'code'>(null);
  const [section, setSection] = useState<Section>('men');
  const [day, setDay] = useState(0);
  const [kind, setKind] = useState<'all' | Kind>('all');
  const [lift, setLift] = useState('bench');
  const [kgText, setKgText] = useState('');
  const [kgError, setKgError] = useState('');
  const [freezeText, setFreezeText] = useState('7');
  const [renewPlan, setRenewPlan] = useState<PlanId>('quarter');
  const [codeSeed, setCodeSeed] = useState(1);
  const [toast, show] = useToast();
  const [pending, run] = usePending();
  const api = useRest();
  useTitle(`${pageTitle[page]} — عزم`);

  const classes = schedule();
  const streak = streakOf(history);
  const nextPlan = (() => {
    const last = history[history.length - 1];
    return plans[(plans.findIndex((p) => p.id === last?.plan) + 1) % plans.length];
  })();
  const plan = plans.find((p) => p.id === draft?.plan) ?? nextPlan;
  const doneToday = history.filter((h) => h.date === t0);
  const weekSets = [...history.filter((h) => daysBetween(h.date, t0) < 7).flatMap((h) => h.sets), ...(draft?.sets ?? [])];
  const weekCount = history.filter((h) => daysBetween(h.date, t0) < 7).length;
  const upcoming = classes.filter((c) => bookings[c.id] && !isOver(c));
  const frozen = !!member.frozenUntil && daysBetween(t0, member.frozenUntil) > 0;
  const daysLeft = daysBetween(t0, member.end);

  /* ── التمرين ── */
  const exId = plan.ex.includes(active) ? active : (plan.ex.find((id) => (draft?.sets.filter((x) => x.ex === id).length ?? 0) < exById(id)!.sets) ?? plan.ex[0]);
  const lastSet = (id: string) => {
    const mine = draft?.sets.filter((x) => x.ex === id) ?? [];
    if (mine.length) return mine[mine.length - 1];
    for (let i = history.length - 1; i >= 0; i--) {
      const found = history[i].sets.find((x) => x.ex === id);
      if (found) return found;
    }
    return undefined;
  };
  const values = (id: string) => entry[id] ?? { w: lastSet(id)?.w ?? exById(id)!.base, r: lastSet(id)?.r ?? exById(id)!.reps };

  const logSet = (ex: Exercise) => {
    const v = values(ex.id);
    const set: SetLog = { id: uid(), ex: ex.id, w: v.w, r: v.r };
    const sets = [...(draft?.sets ?? []), set];
    setDraft({ plan: plan.id, sets });
    setEntry((all) => ({ ...all, [ex.id]: v }));
    setActive(sets.filter((x) => x.ex === ex.id).length >= ex.sets ? '' : ex.id);
    setRemoved(null);
    api.start(ex.rest);
    show(records(history, sets).has(set.id) ? `رقم قياسي جديد في ${ex.name}` : 'سُجلت المجموعة');
  };
  const removeSet = (set: SetLog) => {
    if (!draft) return;
    const index = draft.sets.findIndex((x) => x.id === set.id);
    setRemoved({ set, index });
    setDraft({ ...draft, sets: draft.sets.filter((x) => x.id !== set.id) });
  };
  const undoRemove = () => {
    if (!removed) return;
    const sets = [...(draft?.sets ?? [])];
    sets.splice(removed.index, 0, removed.set);
    setDraft({ plan: plan.id, sets });
    setRemoved(null);
  };
  const finish = () =>
    run(() => {
      if (!draft?.sets.length) return;
      const session: Session = { id: `w-${uid()}`, date: t0, plan: draft.plan, sets: draft.sets };
      setHistory((all) => [...all, session]);
      setDraft(null);
      setRemoved(null);
      api.stop();
      setConfirm(null);
      go('workout', session.id);
      show('حُفظ التمرين');
    });

  /* ── الحصص ── */
  const statusText = (c: GymClass) => {
    const mine = bookings[c.id];
    if (isOver(c)) return 'انتهت';
    if (mine === 'booked') return 'محجوزة لك';
    if (mine === 'wait') return `انتظارك رقم ${c.waiting + 1}`;
    return c.taken >= c.cap ? 'مكتملة' : `متبقي ${c.cap - c.taken}`;
  };
  const book = (c: GymClass) =>
    run(() => {
      const full = c.taken >= c.cap;
      setBookings((all) => ({ ...all, [c.id]: full ? 'wait' : 'booked' }));
      show(full ? `انضممت إلى قائمة الانتظار، ترتيبك ${c.waiting + 1}` : `حُجز مقعدك في ${c.name}`);
    });
  const cancelBooking = (c: GymClass) => {
    setBookings((all) => {
      const next = { ...all };
      delete next[c.id];
      return next;
    });
    setConfirm(null);
    show('أُلغي الحجز');
  };

  /* ── العضوية والوزن ── */
  const addWeight = (e: FormEvent) => {
    e.preventDefault();
    const kg = Number(kgText);
    if (!kgText.trim() || !Number.isFinite(kg) || kg < 30 || kg > 250) {
      setKgError('أدخل وزناً بين 30 و250 كغ');
      return;
    }
    setKgError('');
    run(() => {
      setWeights((all) => [...all.filter((w) => w.date !== t0), { date: t0, kg: Math.round(kg * 10) / 10 }]);
      setKgText('');
      show('سُجل وزن اليوم');
    });
  };
  const freezeDays = Number(freezeText);
  const freezeError = member.balance < 3 ? 'رصيد التجميد المتبقي أقل من الحد الأدنى' : !Number.isInteger(freezeDays) || freezeDays < 3 || freezeDays > member.balance ? `اختر من 3 إلى ${arCount(member.balance, 'يوماً واحداً', 'يومين', 'أيام', 'يوماً')}` : '';
  const freeze = (e: FormEvent) => {
    e.preventDefault();
    if (freezeError) return;
    run(() => {
      setMember((m) => ({ ...m, end: addDays(m.end, freezeDays), frozenUntil: addDays(t0, freezeDays), balance: m.balance - freezeDays }));
      setSheet(null);
      show('جُمدت العضوية ومُددت نهايتها');
    });
  };
  const resume = () =>
    run(() => {
      setMember((m) => {
        const unused = Math.max(0, daysBetween(t0, m.frozenUntil));
        return { ...m, end: addDays(m.end, -unused), frozenUntil: '', balance: m.balance + unused };
      });
      show('استأنفت عضويتك');
    });
  const renew = () =>
    run(() => {
      setMember((m) => ({ ...m, plan: renewPlan, end: addDays(daysBetween(t0, m.end) > 0 ? m.end : t0, memberPlans[renewPlan].days) }));
      setSheet(null);
      show('تم التجديد التجريبي');
    });

  /* ───────── الصفحات ───────── */
  const today = () => {
    const week = Array.from({ length: 7 }, (_, i) => addDays(t0, i - 6));
    return (
      <>
        <header className={z.head}>
          <span className={z.date}>{gDate(t0, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
          <h1>أهلاً فهد</h1>
        </header>
        <section className={z.streak} aria-label="سلسلة التمارين">
          <b className={s.num}>{streak}</b>
          <p>
            <strong>{streak === 1 ? 'جلسة متتالية' : streak === 2 ? 'جلستان متتاليتان' : streak > 10 ? 'جلسة متتالية' : 'جلسات متتالية'}</strong>
            <span>دون انقطاع يزيد على يوم راحة</span>
          </p>
        </section>
        <ol className={z.week} aria-label="آخر سبعة أيام">
          {week.map((d) => {
            const hit = history.some((h) => h.date === d);
            return (
              <li key={d} className={hit ? z.hit : ''} aria-label={`${gDate(d, { weekday: 'long' })}: ${hit ? 'تمرنت' : 'بدون تمرين'}`}>
                <span aria-hidden="true">{gDate(d, { weekday: 'narrow' })}</span>
                <i>{hit ? <Icon name="check" size={16} /> : <span className={s.num}>{Number(d.slice(8))}</span>}</i>
              </li>
            );
          })}
        </ol>
        <section className={z.planBlock}>
          <p>{draft ? 'تمرين جارٍ' : doneToday.length ? 'أنجزت تمرين اليوم، التالي' : 'خطة اليوم'}</p>
          <h2>{plan.name}</h2>
          <span>{plan.focus}</span>
          <ul>
            {plan.ex.map((id) => {
              const ex = exById(id)!;
              return (
                <li key={id}>
                  <span>{ex.name}</span>
                  <b className={s.num}>{`${ex.sets}×${ex.reps}`}</b>
                </li>
              );
            })}
          </ul>
          <Link to={href('workout')} go={() => go('workout')} className={z.dark}>
            <Icon name="zap" size={18} />
            {draft ? `تابع التمرين (${setsLabel(draft.sets.length)})` : 'ابدأ التمرين'}
          </Link>
        </section>
        <section className={z.block}>
          <h2>حصصك القادمة</h2>
          {upcoming.length ? (
            <ul className={z.rows}>
              {upcoming.map((c) => (
                <li key={c.id}>
                  <Link to={href('classes', c.id)} go={() => go('classes', c.id)} className={z.row}>
                    <time className={s.num}>{timeLabel(c.at).split(' ')[0]}</time>
                    <span>
                      <strong>{c.name}</strong>
                      <small>{`${c.date === t0 ? 'اليوم' : gDate(c.date, { weekday: 'long' })}، ${statusText(c)}`}</small>
                    </span>
                    <Icon name="chevL" size={18} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <Empty
              icon="calendar"
              title="لا حصص محجوزة"
              action={
                <Link to={href('classes')} go={() => go('classes')} className={`${s.btn} ${z.tall}`}>
                  تصفح الحصص
                </Link>
              }
            />
          )}
        </section>
        <MuscleMap sets={weekSets} title="عضلاتك خلال 7 أيام" />
      </>
    );
  };

  const summary = () => {
    const index = history.findIndex((h) => h.id === param);
    if (index < 0) return <Missing text="لم نجد هذه الجلسة" to={href('workout')} go={() => go('workout')} />;
    const session = history[index];
    const prs = records(history.slice(0, index), session.sets);
    return (
      <>
        <header className={z.head}>
          <span className={z.date}>{gDate(session.date, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
          <h1>{`ملخص ${plans.find((p) => p.id === session.plan)?.name ?? 'التمرين'}`}</h1>
        </header>
        <section className={z.hero}>
          <b className={s.num}>{fmt(volume(session.sets))}</b>
          <span>كغ مجموع ما رفعته</span>
        </section>
        <dl className={z.facts}>
          <div>
            <dt>المجموعات</dt>
            <dd className={s.num}>{session.sets.length}</dd>
          </div>
          <div>
            <dt>أرقام قياسية</dt>
            <dd className={s.num}>{prs.size}</dd>
          </div>
          <div>
            <dt>السلسلة</dt>
            <dd className={s.num}>{streak}</dd>
          </div>
        </dl>
        <section className={z.block}>
          <h2>المجموعات</h2>
          <ul className={z.sets}>
            {session.sets.map((x) => (
              <li key={x.id}>
                <span>{exById(x.ex)?.name}</span>
                {prs.has(x.id) && <em className={z.pr}><Icon name="award" size={14} />رقم قياسي</em>}
                <b className={s.num}>{`${x.w}×${x.r}`}</b>
              </li>
            ))}
          </ul>
        </section>
        <MuscleMap sets={session.sets} title="ما اشتغل في هذه الجلسة" />
        <div className={z.actions}>
          <Link to={href('progress')} go={() => go('progress')} className={`${s.btnPrimary} ${z.tall}`}>
            اعرض التقدم
          </Link>
          <Link to={href('today')} go={() => go('today')} className={`${s.btn} ${z.tall}`}>
            العودة لليوم
          </Link>
        </div>
      </>
    );
  };

  const workout = () => {
    const sets = draft?.sets ?? [];
    const prs = records(history, sets);
    const target = plan.ex.reduce((a, id) => a + exById(id)!.sets, 0);
    return (
      <>
        <header className={z.head}>
          <span className={z.date}>{plan.focus}</span>
          <h1>{plan.name}</h1>
        </header>
        <div className={z.progress}>
          <b className={s.num}>{sets.length}</b>
          <span>من {setsLabel(target)}</span>
          <i role="progressbar" aria-label="تقدم التمرين" aria-valuemin={0} aria-valuemax={target} aria-valuenow={Math.min(sets.length, target)}>
            <span style={{ transform: `scaleX(${Math.min(1, sets.length / target)})` }} />
          </i>
        </div>
        <RestRing api={api} />
        {removed && (
          <div className={z.undo} role="status">
            <span>حُذفت مجموعة</span>
            <button type="button" onClick={undoRemove}>تراجع</button>
          </div>
        )}
        {plan.ex.map((id) => {
          const ex = exById(id)!;
          const mine = sets.filter((x) => x.ex === id);
          const open = id === exId;
          const v = values(id);
          return (
            <section key={id} className={`${z.ex} ${open ? z.open : ''}`}>
              <h2>
                <button type="button" aria-expanded={open} onClick={() => setActive(id)}>
                  <span>
                    {ex.name}
                    <small>{ex.muscles.map((m) => muscleLabel[m]).join('، ')}</small>
                  </span>
                  <b className={s.num}>{`${mine.length}/${ex.sets}`}</b>
                </button>
              </h2>
              {mine.length > 0 && (
                <ul className={z.sets}>
                  {mine.map((x, i) => (
                    <li key={x.id} className={s.flash}>
                      <span>المجموعة {i + 1}</span>
                      {prs.has(x.id) && <em className={z.pr}><Icon name="award" size={14} />رقم قياسي</em>}
                      <b className={s.num}>{`${x.w}×${x.r}`}</b>
                      <button type="button" onClick={() => removeSet(x)} aria-label={`احذف المجموعة ${i + 1} من ${ex.name}`}>
                        <Icon name="trash" size={18} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {open && (
                <div className={z.logger}>
                  <div className={z.steppers}>
                    <Stepper label="الوزن" unit="كغ" value={v.w} step={2.5} min={0} max={400} onChange={(w) => setEntry((all) => ({ ...all, [id]: { ...v, w } }))} />
                    <Stepper label="التكرارات" unit="عدة" value={v.r} step={1} min={1} max={50} onChange={(r) => setEntry((all) => ({ ...all, [id]: { ...v, r } }))} />
                  </div>
                  <button type="button" className={z.volt} onClick={() => logSet(ex)}>
                    <Icon name="check" />
                    سجّل المجموعة
                  </button>
                </div>
              )}
            </section>
          );
        })}
        <div className={z.actions}>
          <button type="button" className={`${s.btnPrimary} ${z.tall}`} disabled={!sets.length} onClick={() => setConfirm('finish')}>
            أنهِ التمرين
          </button>
          {sets.length > 0 && (
            <button type="button" className={`${s.btnDanger} ${z.tall}`} onClick={() => setConfirm('discard')}>
              تجاهل
            </button>
          )}
        </div>
        {!sets.length && <p className={z.hint}>سجّل مجموعة واحدة على الأقل لإنهاء التمرين.</p>}
        <MuscleMap sets={sets} title="عضلات هذه الجلسة" />
      </>
    );
  };

  const bookButton = (c: GymClass) => {
    if (bookings[c.id])
      return (
        <button type="button" className={`${s.btnDanger} ${z.tall}`} disabled={isOver(c)} onClick={() => setConfirm({ cancel: c })}>
          {bookings[c.id] === 'wait' ? 'اخرج من الانتظار' : 'ألغِ الحجز'}
        </button>
      );
    const blocked = isOver(c) ? 'انتهت الحصة' : c.section !== 'men' ? 'عضويتك ضمن قسم الرجال، هذا الجدول للاطلاع' : frozen ? 'عضويتك مجمدة، استأنفها لتحجز' : daysLeft < 0 ? 'انتهت عضويتك، جددها لتحجز' : '';
    return (
      <>
        <button type="button" className={z.volt} disabled={!!blocked || pending} onClick={() => book(c)}>
          {pending ? 'جارٍ الحجز' : c.taken >= c.cap ? 'انضم لقائمة الانتظار' : 'احجز مقعدك'}
        </button>
        {blocked && <p className={z.hint}>{blocked}</p>}
      </>
    );
  };

  const classDetail = () => {
    const c = classes.find((x) => x.id === param);
    if (!c) return <Missing text="هذه الحصة لم تعد في الجدول" to={href('classes')} go={() => go('classes')} />;
    const taken = c.taken + (bookings[c.id] === 'booked' ? 1 : 0);
    const seats = Math.min(c.cap, taken);
    return (
      <>
        <header className={z.head}>
          <Link to={href('classes')} go={() => go('classes')} className={z.back}>
            <Icon name="arrowR" size={18} />
            الجدول
          </Link>
          <h1>{c.name}</h1>
          <span className={z.date}>{`${gDate(c.date, { weekday: 'long', day: 'numeric', month: 'long' })}، ${sectionLabel[c.section]}`}</span>
        </header>
        <section className={z.hero}>
          <b className={s.num}>{timeLabel(c.at).split(' ')[0]}</b>
          <span>{`${timeLabel(c.at).split(' ')[1] === 'ص' ? 'صباحاً' : 'مساءً'}، ${c.mins} دقيقة مع ${c.coach}`}</span>
        </section>
        <section className={z.block}>
          <h2>السعة</h2>
          <div className={z.seats} role="img" aria-label={`المقاعد المحجوزة: ${seats} من ${c.cap}`}>
            {Array.from({ length: c.cap }, (_, i) => (
              <i key={i} className={bookings[c.id] === 'booked' && i === seats - 1 ? z.mine : i < seats ? z.taken : ''} />
            ))}
          </div>
          <p className={z.capText}>
            <span className={s.num}>{`${seats}/${c.cap}`}</span> <strong>{statusText({ ...c, taken })}</strong>
          </p>
          {bookings[c.id] === 'wait' && <p className={z.hint}>أمامك {c.waiting} في قائمة الانتظار. يصلك مقعد عند إلغاء حجز.</p>}
          {bookings[c.id] === 'booked' && <p className={z.hint}>مقعدك هو المربع المحاط بإطار.</p>}
        </section>
        <div className={z.stackActions}>{bookButton(c)}</div>
      </>
    );
  };

  const classList = () => {
    const date = addDays(t0, day);
    const list = classes.filter((c) => c.date === date && c.section === section && (kind === 'all' || c.kind === kind)).sort((a, b) => a.at - b.at);
    return (
      <>
        <header className={z.head}>
          <span className={z.date}>{hours[section]}</span>
          <h1>الحصص</h1>
        </header>
        <div className={`${s.segmented} ${z.seg}`} role="group" aria-label="القسم">
          {(Object.keys(sectionLabel) as Section[]).map((k) => (
            <button key={k} type="button" aria-pressed={section === k} onClick={() => setSection(k)}>
              {sectionLabel[k]}
            </button>
          ))}
        </div>
        <div className={z.days} role="group" aria-label="اليوم">
          {Array.from({ length: 7 }, (_, i) => {
            const d = addDays(t0, i);
            return (
              <button key={d} type="button" aria-pressed={day === i} onClick={() => setDay(i)}>
                <span>{i === 0 ? 'اليوم' : gDate(d, { weekday: 'short' })}</span>
                <b className={s.num}>{Number(d.slice(8))}</b>
              </button>
            );
          })}
        </div>
        <div className={z.chips} role="group" aria-label="نوع الحصة">
          {(['all', 'strength', 'cardio', 'mobility'] as const).map((k) => (
            <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>
              {k === 'all' ? 'الكل' : kindLabel[k]}
            </button>
          ))}
        </div>
        {list.length ? (
          <ul className={z.rows}>
            {list.map((c) => (
              <li key={c.id}>
                <Link to={href('classes', c.id)} go={() => go('classes', c.id)} className={`${z.row} ${bookings[c.id] ? z.rowMine : ''}`}>
                  <time className={s.num}>{timeLabel(c.at).split(' ')[0]}</time>
                  <span>
                    <strong>{c.name}</strong>
                    <small>{`${timeLabel(c.at).split(' ')[1] === 'ص' ? 'صباحاً' : 'مساءً'}، ${c.coach}`}</small>
                    <em>{statusText(c)}</em>
                  </span>
                  <Icon name="chevL" size={18} />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <Empty
            icon="search"
            title="لا توجد حصص من هذا النوع"
            action={
              <button type="button" className={`${s.btn} ${z.tall}`} onClick={() => setKind('all')}>
                اعرض كل الأنواع
              </button>
            }
          />
        )}
      </>
    );
  };

  const progress = () => {
    const liftPoints = history.flatMap((h) => {
      const mine = h.sets.filter((x) => x.ex === lift);
      return mine.length ? [{ date: h.date, v: Math.max(...mine.map((x) => x.w)) }] : [];
    });
    return (
      <>
        <header className={z.head}>
          <span className={z.date}>{`آخر 7 أيام: ${sessionsLabel(weekCount)}`}</span>
          <h1>التقدم</h1>
        </header>
        <section className={z.block}>
          <h2>أثقل وزن في كل جلسة</h2>
          <label className={s.field}>
            <span>التمرين</span>
            <select className={`${s.input} ${z.tall}`} value={lift} onChange={(e) => setLift(e.target.value)}>
              {exercises.map((e) => (
                <option key={e.id} value={e.id}>{e.name}</option>
              ))}
            </select>
          </label>
          <Chart points={liftPoints} unit="كغ" label={exById(lift)?.name ?? ''} />
        </section>
        <section className={z.block}>
          <h2>وزن الجسم</h2>
          <Chart points={[...weights].sort((a, b) => a.date.localeCompare(b.date)).map((w) => ({ date: w.date, v: w.kg }))} unit="كغ" label="وزن الجسم" />
          <form className={z.inline} onSubmit={addWeight} noValidate>
            <label className={s.field}>
              <span>وزن اليوم (كغ)</span>
              <input className={`${s.input} ${z.tall}`} inputMode="decimal" value={kgText} onChange={(e) => { setKgText(e.target.value); setKgError(''); }} aria-invalid={!!kgError} aria-describedby={kgError ? 'azm-kg-error' : undefined} />
            </label>
            <button type="submit" className={`${s.btnPrimary} ${z.tall}`} disabled={pending}>{pending ? 'جارٍ الحفظ' : 'سجّل'}</button>
          </form>
          {kgError && <p id="azm-kg-error" className={z.error} role="alert">{kgError}</p>}
        </section>
        <MuscleMap sets={weekSets} title="عضلاتك خلال 7 أيام" />
        <section className={z.block}>
          <h2>آخر الجلسات</h2>
          {history.length ? (
            <ul className={z.rows}>
              {history.slice(-6).reverse().map((h) => (
                <li key={h.id}>
                  <Link to={href('workout', h.id)} go={() => go('workout', h.id)} className={z.row}>
                    <time className={s.num}>{Number(h.date.slice(8))}</time>
                    <span>
                      <strong>{plans.find((p) => p.id === h.plan)?.name}</strong>
                      <small>{`${gDate(h.date)}، ${fmt(volume(h.sets))} كغ`}</small>
                    </span>
                    <Icon name="chevL" size={18} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <Empty icon="dumbbell" title="لا جلسات بعد" />
          )}
        </section>
      </>
    );
  };

  const membership = () => (
    <>
      <header className={z.head}>
        <span className={z.date}>فهد العتيبي، فرع حي الملقا بالرياض</span>
        <h1>العضوية</h1>
      </header>
      <section className={`${z.pass} ${frozen ? z.passFrozen : ''}`}>
        <p>{`اشتراك ${memberPlans[member.plan].label}`}</p>
        <b className={s.num}>{Math.max(0, daysLeft)}</b>
        <span>{daysLeft === 1 ? 'يوم متبقٍ' : daysLeft === 2 ? 'يومان متبقيان' : daysLeft >= 3 && daysLeft <= 10 ? 'أيام متبقية' : 'يوماً متبقياً'}، حتى {gDate(member.end, { day: 'numeric', month: 'long', year: 'numeric' })}</span>
        <strong>
          <Icon name={frozen ? 'snow' : 'check'} size={16} />
          {frozen ? `مجمدة حتى ${gDate(member.frozenUntil)}` : daysLeft < 0 ? 'منتهية' : 'فعّالة'}
        </strong>
      </section>
      <button type="button" className={z.volt} disabled={frozen || daysLeft < 0} onClick={() => setSheet('code')}>
        <Icon name="lock" />
        أظهر رمز الدخول
      </button>
      {(frozen || daysLeft < 0) && <p className={z.hint}>رمز الدخول متاح للعضوية الفعّالة فقط.</p>}
      <section className={z.block}>
        <h2>التجميد</h2>
        <p className={z.hint}>رصيدك المتبقي {arCount(member.balance, 'يوم واحد', 'يومان', 'أيام', 'يوماً')}. تمتد نهاية الاشتراك بعدد أيام التجميد.</p>
        {frozen ? (
          <button type="button" className={`${s.btn} ${z.tall}`} disabled={pending} onClick={resume}>
            <Icon name="play" size={18} />
            {pending ? 'جارٍ الاستئناف' : 'استأنف العضوية الآن'}
          </button>
        ) : (
          <button type="button" className={`${s.btn} ${z.tall}`} disabled={member.balance < 3 || daysLeft < 0} onClick={() => setSheet('freeze')}>
            <Icon name="snow" size={18} />
            جمّد العضوية
          </button>
        )}
      </section>
      <section className={z.block}>
        <h2>التجديد</h2>
        <p className={z.hint}>تُضاف المدة الجديدة بعد نهاية اشتراكك الحالي.</p>
        <button type="button" className={`${s.btnPrimary} ${z.tall}`} onClick={() => setSheet('renew')}>
          <Icon name="refresh" size={18} />
          جدّد الاشتراك
        </button>
      </section>
    </>
  );

  const view = () => {
    switch (page) {
      case 'today':
        return today();
      case 'workout':
        return param ? summary() : workout();
      case 'classes':
        return param ? classDetail() : classList();
      case 'progress':
        return progress();
      case 'membership':
        return membership();
    }
  };

  const code = String(100000 + (hash(`${t0}-${codeSeed}`) * 9) % 900000);
  const price = memberPlans[renewPlan].price;
  const overlay = (
    <>
      {sheet === 'code' && (
        <Sheet title="رمز الدخول" onClose={() => setSheet(null)}>
          <div className={z.codeBox}>
            <svg viewBox="0 0 21 21" role="img" aria-label={`مربع رمز تجريبي للرقم ${code}`} shapeRendering="crispEdges">
              {Array.from({ length: 441 }, (_, i) => {
                const x = i % 21;
                const y = Math.floor(i / 21);
                const corner = (x < 7 || x > 13) && y < 7 ? true : x < 7 && y > 13;
                const cx = x > 13 ? x - 14 : x;
                const cy = y > 13 ? y - 14 : y;
                const on = corner ? cx === 0 || cx === 6 || cy === 0 || cy === 6 || (cx > 1 && cx < 5 && cy > 1 && cy < 5) : hash(`${code}:${i}`) % 7 < 3;
                return on ? <rect key={i} x={x} y={y} width="1" height="1" /> : null;
              })}
            </svg>
            <b className={s.num}>{code}</b>
            <p>رمز تجريبي لعرض الواجهة فقط.</p>
            <button type="button" className={`${s.btn} ${z.tall}`} onClick={() => setCodeSeed((n) => n + 1)}>
              <Icon name="refresh" size={18} />
              رمز جديد
            </button>
          </div>
        </Sheet>
      )}
      {sheet === 'freeze' && (
        <Sheet title="تجميد العضوية" onClose={() => setSheet(null)}>
          <form className={z.form} onSubmit={freeze} noValidate>
            <label className={s.field}>
              <span>عدد الأيام بدءاً من اليوم</span>
              <input className={`${s.input} ${z.tall}`} inputMode="numeric" value={freezeText} onChange={(e) => setFreezeText(e.target.value)} aria-invalid={!!freezeError} aria-describedby={freezeError ? 'azm-freeze-error' : undefined} />
            </label>
            {freezeError ? (
              <p id="azm-freeze-error" className={z.error} role="alert">{freezeError}</p>
            ) : (
              <p className={z.hint}>تنتهي عضويتك الجديدة في {gDate(addDays(member.end, freezeDays))}.</p>
            )}
            <button type="submit" className={z.volt} disabled={!!freezeError || pending}>{pending ? 'جارٍ التجميد' : 'أكد التجميد'}</button>
          </form>
        </Sheet>
      )}
      {sheet === 'renew' && (
        <Sheet title="تجديد الاشتراك" onClose={() => setSheet(null)}>
          <div className={z.form}>
            <fieldset className={z.plans}>
              <legend>اختر المدة</legend>
              {(Object.keys(memberPlans) as PlanId[]).map((id) => (
                <label key={id}>
                  <input type="radio" name="azm-plan" checked={renewPlan === id} onChange={() => setRenewPlan(id)} />
                  <span>{memberPlans[id].label}</span>
                  <b>{sar(memberPlans[id].price)}</b>
                </label>
              ))}
            </fieldset>
            <p className={z.hint}>الإجمالي مع ضريبة القيمة المضافة 15%: <strong>{sar(price * 1.15, 2)}</strong></p>
            <button type="button" className={z.volt} disabled={pending} onClick={renew}>{pending ? 'جارٍ التجديد' : 'جدّد بدفع تجريبي'}</button>
          </div>
        </Sheet>
      )}
      {confirm === 'finish' && (
        <Dialog title="إنهاء التمرين؟" onClose={() => setConfirm(null)}>
          <p>سنحفظ {setsLabel(draft?.sets.length ?? 0)} ونحدّث سلسلتك ومخططاتك.</p>
          <div className={z.actions}>
            <button type="button" className={`${s.btnPrimary} ${z.tall}`} disabled={pending} onClick={finish}>{pending ? 'جارٍ الحفظ' : 'احفظ التمرين'}</button>
            <button type="button" className={`${s.btn} ${z.tall}`} onClick={() => setConfirm(null)}>أكمل التمرين</button>
          </div>
        </Dialog>
      )}
      {confirm === 'discard' && (
        <Dialog title="تجاهل التمرين؟" onClose={() => setConfirm(null)}>
          <p>ستُحذف كل المجموعات المسجلة في هذه الجلسة.</p>
          <div className={z.actions}>
            <button type="button" className={`${s.btnDanger} ${z.tall}`} onClick={() => { setDraft(null); setRemoved(null); api.stop(); setConfirm(null); }}>احذف المجموعات</button>
            <button type="button" className={`${s.btn} ${z.tall}`} onClick={() => setConfirm(null)}>أبقها</button>
          </div>
        </Dialog>
      )}
      {confirm !== null && typeof confirm === 'object' && (
        <Dialog title="إلغاء الحجز؟" onClose={() => setConfirm(null)}>
          <p>{`سيعود مكانك في ${confirm.cancel.name} لغيرك.`}</p>
          <div className={z.actions}>
            <button type="button" className={`${s.btnDanger} ${z.tall}`} onClick={() => cancelBooking(confirm.cancel)}>ألغِ الحجز</button>
            <button type="button" className={`${s.btn} ${z.tall}`} onClick={() => setConfirm(null)}>احتفظ به</button>
          </div>
        </Dialog>
      )}
      <Toast toast={toast} />
    </>
  );

  return (
    <PhoneStage
      className={z.theme}
      scrollKey={`${page}/${param}`}
      aside={
        <div className={z.brand}>
          <p className={z.logo}>عزم</p>
          <p>سجّل مجموعاتك، احجز حصتك، وتابع اشتراكك من مكان واحد.</p>
          <p className={z.brandStat}>
            <b className={s.num}>{weekCount}</b>
            <span>جلسات التمرين في آخر 7 أيام</span>
          </p>
        </div>
      }
      tabs={<TabBar items={pages.map((id) => ({ id, label: pageTitle[id], icon: pageIcon[id], count: id === 'workout' ? draft?.sets.length : undefined }))} current={page} href={(id) => href(id)} go={(id) => go(id)} />}
      overlay={overlay}
    >
      <main className={z.page}>{view()}</main>
    </PhoneStage>
  );
}
