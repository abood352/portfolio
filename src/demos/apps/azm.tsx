import '@fontsource/cairo/400.css';
import '@fontsource/cairo/500.css';
import '@fontsource/cairo/600.css';
import '@fontsource/noto-kufi-arabic/600.css';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { arCount, PhoneStage, Sheet, sar, gDate, timeLabel, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, daysBetween, fmt, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Link, s, Toast } from '../ui';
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
  /** logged by the visitor, not seeded */
  own?: boolean;
}
type Section = 'men' | 'women';
type Kind = 'strength' | 'cardio' | 'mobility';
type Booking = 'booked' | 'wait';
interface Membership {
  plan: PlanId;
  end: string;
  frozenUntil: string;
  balance: number;
  name: string;
  /** Empty when the member has no number */
  no: string;
}

/** Local calendar date: a UTC date is still "yesterday" after midnight in Riyadh. */
const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const t0 = localToday();
const round = (n: number) => Math.round(n / 2.5) * 2.5;

/** [days ago, working weight factor] per session, rotating push, pull, legs. */
const seedLog: [number, number][] = [
  [52, 0.9], [50, 0.9], [47, 0.9], [45, 0.93], [42, 0.92], [40, 0.93], [38, 0.93], [29, 0.92], [27, 0.93], [24, 0.93],
  [22, 0.8], [20, 0.95], [17, 0.96], [15, 0.97], [11, 0.97], [9, 0.96], [6, 0.99], [4, 1], [2, 0.96], [1, 1],
];
const benchLog: Record<number, [number, number[]]> = {
  0: [62.5, [8, 8, 8, 7]],
  3: [65, [8, 8, 7, 6]],
  6: [65, [8, 8, 8, 8]],
  9: [65, [9, 8, 8, 7]],
  12: [67.5, [8, 7, 6, 5]],
  15: [67.5, [8, 7, 6, 5]],
  18: [67.5, [8, 7, 6, 5]],
};
const deload = 10;
const abandoned = 14;
function seedSessions(): Session[] {
  return seedLog.map(([days, factor], i) => {
    const plan = plans[i % plans.length];
    const sets = plan.ex.flatMap((exId) => {
      const ex = exById(exId)!;
      const bench = exId === 'bench' ? benchLog[i] : undefined;
      const w = bench ? bench[0] : round(ex.base * factor);
      const count = i === deload ? ex.sets - 1 : ex.sets;
      return Array.from({ length: count }, (_, n) => {
        const fade = n === count - 1 ? 1 + (i % 2) : n > 0 && (i + n + exId.length) % 4 === 0 ? 1 : 0;
        return { id: `s${i}-${exId}-${n}`, ex: exId, w, r: bench ? bench[1][n] : ex.reps - (i === deload ? 0 : fade) };
      });
    });
    return { id: `w${i + 1}`, date: addDays(t0, -days), plan: plan.id, sets: i === abandoned ? sets.slice(0, 5) : sets };
  });
}
const weighOffsets = [55, 47, 44, 31, 29, 17, 9, 2];
const seedWeights: Weigh[] = weighOffsets.map((d, i) => ({ date: addDays(t0, -d), kg: [86.4, 85.7, 86.1, 84.8, 85.2, 83.6, 83.9, 82.9][i] }));
const seedMember: Membership = { plan: 'quarter', end: addDays(t0, 11), frozenUntil: '', balance: 23, name: 'فهد العتيبي', no: 'AZ-MLQ-04817' };

const memberPlans = {
  month: { label: 'شهري', days: 30, price: 349 },
  quarter: { label: 'ربع سنوي', days: 90, price: 899 },
  year: { label: 'سنوي', days: 365, price: 2899 },
} as const;
type PlanId = keyof typeof memberPlans;

const kindLabel: Record<Kind, string> = { strength: 'قوة', cardio: 'لياقة', mobility: 'مرونة' };
const sectionLabel: Record<Section, string> = { men: 'قسم الرجال', women: 'قسم النساء' };
const hours: Record<Section, string> = { men: 'يومياً من 5:00 ص إلى 12:00 ص', women: 'يومياً من 6:00 ص إلى 11:00 م' };
/** `days` are weekdays, 0 = Sunday. Friday runs a shorter timetable. */
const templates: { key: string; name: string; coach: string; section: Section; kind: Kind; at: number; mins: number; cap: number; studio: string; days: number[] }[] = [
  { key: 'hiit', name: 'HIIT صباحي', coach: 'ك. ماجد الشهري', section: 'men', kind: 'cardio', at: 6 * 60 + 30, mins: 40, cap: 14, studio: 'صالة 2', days: [0, 2, 4, 6] },
  { key: 'lift', name: 'رفعات أساسية', coach: 'ك. تركي', section: 'men', kind: 'strength', at: 17 * 60, mins: 60, cap: 10, studio: 'صالة الأوزان', days: [0, 1, 3, 4, 6] },
  { key: 'spin', name: 'سبين', coach: 'ك. مصطفى عبدالحميد', section: 'men', kind: 'cardio', at: 19 * 60 + 15, mins: 45, cap: 18, studio: 'صالة 2', days: [1, 3, 5] },
  { key: 'stretch', name: 'موبيليتي', coach: 'ك. ياسر أبا الخيل', section: 'men', kind: 'mobility', at: 21 * 60, mins: 30, cap: 12, studio: 'صالة 2', days: [0, 2, 4, 5] },
  { key: 'pilates', name: 'بيلاتس', coach: 'ك. نورة', section: 'women', kind: 'mobility', at: 9 * 60, mins: 50, cap: 12, studio: 'صالة 2', days: [0, 2, 4, 6] },
  { key: 'pump', name: 'القوة بالأوزان', coach: 'ك. ريم بن طالب', section: 'women', kind: 'strength', at: 16 * 60 + 30, mins: 45, cap: 14, studio: 'صالة الأوزان', days: [0, 1, 3, 6] },
  { key: 'burn', name: 'حرق الدهون', coach: 'ك. شيماء', section: 'women', kind: 'cardio', at: 18 * 60, mins: 40, cap: 16, studio: 'صالة 2', days: [1, 3, 5] },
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
  studio: string;
}
const hash = (text: string) => [...text].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 100003, 7);
function schedule(): GymClass[] {
  return Array.from({ length: 7 }, (_, d) => addDays(t0, d)).flatMap((date) =>
    templates.filter((x) => x.days.includes(new Date(`${date}T00:00:00`).getDay())).map(({ key, days: _days, ...t }) => {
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

const planName = (id: string) => plans.find((p) => p.id === id)?.name ?? 'التمرين';

/** Plain-text session summary for sharing in a chat. */
function shareText(session: Session) {
  const lines = [...new Set(session.sets.map((x) => x.ex))].map(
    (id) => `${exById(id)?.name} ${session.sets.filter((x) => x.ex === id).map((x) => `${x.w}×${x.r}`).join('، ')}`,
  );
  return [`${planName(session.plan)}، ${gDate(session.date, { weekday: 'long', day: 'numeric', month: 'long' })}`, ...lines, `حجم التمرين: ${fmt(volume(session.sets))} كغ`].join('\n');
}

function downloadCsv(name: string, rows: (string | number)[][]) {
  const body = rows.map((row) => row.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([`\uFEFF${body}`], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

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
  const done = left === 0;
  return (
    <section className={z.rest} aria-label="مؤقت الراحة">
      <div role="timer" aria-label={done ? 'انتهت الراحة' : `تبقى ${left} ثانية من الراحة`}>
        <b className={s.num}>{clock(left)}</b>
      </div>
      <strong role="status">{done ? 'انتهت الراحة' : rest.held !== null ? 'الراحة متوقفة' : 'استرح'}</strong>
      {!done && (
        <>
          <button type="button" className={z.square} onClick={api.toggle} aria-label={rest.held !== null ? 'متابعة المؤقت' : 'إيقاف المؤقت مؤقتاً'}>
            <Icon name={rest.held !== null ? 'play' : 'pause'} />
          </button>
          <button type="button" className={z.square} onClick={api.add} aria-label="أضف 15 ثانية">
            <span className={s.num}>+15</span>
          </button>
        </>
      )}
      <button type="button" className={z.square} onClick={api.stop} aria-label="إنهاء الراحة">
        <Icon name="x" />
      </button>
    </section>
  );
}

/* ───────── أقراص البار ───────── */
const BAR = 20;
const plateSizes: [kg: number, height: number][] = [[25, 46], [20, 42], [15, 36], [10, 30], [5, 24], [2.5, 19], [1.25, 15]];
const barLifts = ['bench', 'ohp', 'row', 'squat', 'rdl'];

/** One side of the bar, loaded largest first. Hidden below the empty bar's weight. */
function PlateLine({ weight }: { weight: number }) {
  if (weight < BAR) return null;
  let left = (weight - BAR) / 2;
  const plates: [number, number][] = [];
  for (const [kg, height] of plateSizes) {
    while (left >= kg - 0.001) {
      plates.push([kg, height]);
      left -= kg;
    }
  }
  const rest = Math.round(left * 100) / 100;
  const loaded = plates.length ? `لكل جهة: ${plates.map(([kg]) => kg).join(' + ')}` : 'البار فقط';
  return (
    <figure className={z.plates}>
      <div className={z.bar} aria-hidden="true">
        <span className={z.shaft} />
        <span className={z.collar} />
        {plates.map(([, height], i) => (
          <span key={i} className={z.plate} style={{ height }} />
        ))}
        <span className={z.sleeve} />
      </div>
      <figcaption>{rest > 0 ? `${loaded}، ويتبقى ${rest} كغ` : loaded}</figcaption>
    </figure>
  );
}

/** A ruled line for "nothing here yet" states. */
function Note({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className={z.note}>
      <p>{title}</p>
      {hint && <p className={z.hint}>{hint}</p>}
      {action}
    </div>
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
        <p className={z.hint}>لا مجموعات مسجلة.</p>
      )}
    </section>
  );
}

/* ───────── الرسم البياني ───────── */
function Chart({ points, unit, label }: { points: { date: string; v: number }[]; unit: string; label: string }) {
  if (points.length < 2) return <Note title="نحتاج قياسين على الأقل" hint="سجّل قياساً آخر." />;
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
        <polyline points={line} className={z.line} />
        {points.map((p, i) => (
          <circle key={p.date + i} cx={x(i)} cy={y(p.v)} r={i === points.length - 1 ? 3 : 2} className={z.dot} />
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
  const [text, setText] = useState<string | null>(null);
  const type = (raw: string) => {
    const next = raw.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace('٫', '.');
    setText(next);
    const n = Number(next);
    // A whole-number step means a count: half a rep is not a value
    if (next.trim() && Number.isFinite(n) && n >= min && n <= max && (!Number.isInteger(step) || Number.isInteger(n))) onChange(n);
  };
  return (
    <div className={z.stepper} role="group" aria-label={label}>
      <span>{label}</span>
      <input className={s.num} inputMode="decimal" aria-label={label} value={text ?? value} onChange={(e) => type(e.target.value)} onFocus={(e) => e.target.select()} onBlur={() => setText(null)} />
      <small>{unit}</small>
      <div>
        <button type="button" onClick={() => { setText(null); set(value - step); }} disabled={value <= min} aria-label={`أنقص ${label}`}>
          <Icon name="minus" />
        </button>
        <button type="button" onClick={() => { setText(null); set(value + step); }} disabled={value >= max} aria-label={`زد ${label}`}>
          <Icon name="plus" />
        </button>
      </div>
    </div>
  );
}

function Missing({ text, to, go }: { text: string; to: string; go: () => void }) {
  return (
    <Note
      title={text}
      action={
        <Link to={to} go={go} className={z.primary}>
          العودة
        </Link>
      }
    />
  );
}

const pages = ['today', 'workout', 'classes', 'progress', 'membership'] as const;
type Page = (typeof pages)[number];
const pageTitle: Record<Page, string> = { today: 'اليوم', workout: 'التمرين', classes: 'الحصص', progress: 'التقدم', membership: 'العضوية' };
export default function Azm() {
  const { page, param, go, href } = useRoute('azm', pages, 'today');
  const [history, setHistory] = usePersisted<Session[]>('azm:sessions-v2', seedSessions);
  const [draft, setDraft] = usePersisted<Draft | null>('azm:draft', null);
  const [weights, setWeights] = usePersisted<Weigh[]>('azm:weights-v2', seedWeights);
  const [bookings, setBookings] = usePersisted<Record<string, Booking>>('azm:bookings', {});
  const [member, setMember] = usePersisted<Membership>('azm:member-v2', seedMember);

  const [active, setActive] = useState('');
  const [entry, setEntry] = useState<Record<string, { w: number; r: number }>>({});
  const [removed, setRemoved] = useState<{ set: SetLog; index: number; plan: string } | null>(null);
  const [pick, setPick] = useState('');
  const [deleted, setDeleted] = useState<{ session: Session; index: number } | null>(null);
  const [confirm, setConfirm] = useState<null | 'finish' | 'discard' | { cancel: GymClass }>(null);
  const [sheet, setSheet] = useState<null | 'freeze' | 'renew' | 'code'>(null);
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
  useTitle(`${pageTitle[page]} | عزم`);

  const classes = schedule();
  const streak = streakOf(history);
  const nextPlan = (() => {
    const last = history[history.length - 1];
    return plans[(plans.findIndex((p) => p.id === last?.plan) + 1) % plans.length];
  })();
  const plan = plans.find((p) => p.id === (draft?.plan ?? pick)) ?? nextPlan;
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
    setRemoved({ set, index, plan: draft.plan });
    setPick(draft.plan);
    const sets = draft.sets.filter((x) => x.id !== set.id);
    setDraft(sets.length ? { ...draft, sets } : null);
    if (!sets.length) api.stop();
  };
  const undoRemove = () => {
    if (!removed) return;
    const sets = [...(draft?.sets ?? [])];
    sets.splice(removed.index, 0, removed.set);
    setDraft({ plan: removed.plan, sets });
    setRemoved(null);
  };
  const finish = () =>
    run(() => {
      if (!draft?.sets.length) return;
      const session: Session = { id: `w-${uid()}`, date: t0, plan: draft.plan, sets: draft.sets };
      setHistory((all) => [...all, session]);
      setDraft(null);
      setPick('');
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

  const deleteSession = (index: number) => {
    setDeleted({ session: history[index], index });
    setHistory((all) => all.filter((_, i) => i !== index));
    go('progress');
  };
  const undoDelete = () => {
    if (!deleted) return;
    setHistory((all) => [...all.slice(0, deleted.index), deleted.session, ...all.slice(deleted.index)]);
    setDeleted(null);
  };
  const copySummary = (session: Session) => {
    const fail = () => show('تعذر النسخ، اسمح بالوصول إلى الحافظة', 'err');
    if (!navigator.clipboard) return fail();
    navigator.clipboard.writeText(shareText(session)).then(() => show('نُسخ الملخص'), fail);
  };
  const exportSessions = () =>
    downloadCsv('azm-workouts.csv', [
      ['التاريخ', 'الخطة', 'التمرين', 'المجموعة', 'كغ', 'العدات'],
      ...history.flatMap((h) => h.sets.map((x, i) => [h.date, planName(h.plan), exById(x.ex)?.name ?? x.ex, h.sets.slice(0, i + 1).filter((y) => y.ex === x.ex).length, x.w, x.r])),
    ]);
  const exportWeights = () => downloadCsv('azm-body-weight.csv', [['التاريخ', 'كغ'], ...weights.map((w) => [w.date, w.kg])]);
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
      setWeights((all) => [...all.filter((w) => w.date !== t0), { date: t0, kg: Math.round(kg * 10) / 10, own: true }]);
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
      show('جُدد الاشتراك');
    });

  // seeded sessions have ids like "w3"; the membership is the account and stays
  useStartBlank(() => {
    setHistory((all) => all.filter((h) => !/^w\d+$/.test(h.id)));
    setWeights((all) => all.filter((w) => w.own));
    setDeleted(null);
  });

  /* ───────── الصفحات ───────── */
  const classRow = (c: GymClass, note: string) => (
    <li key={c.id}>
      <Link to={href('classes', c.id)} go={() => go('classes', c.id)} className={`${z.row} ${bookings[c.id] ? z.rowMine : ''}`}>
        <time>{timeLabel(c.at)}</time>
        <span>
          <strong>{c.name}</strong>
          <small>{note}</small>
        </span>
        <em>{statusText(c)}</em>
      </Link>
    </li>
  );

  const today = () => {
    const week = Array.from({ length: 7 }, (_, i) => addDays(t0, i - 6));
    return (
      <>
        <header className={z.head}>
          <h1>{plan.name}</h1>
          <p className={z.memberLine}>{`${gDate(t0, { weekday: 'long', day: 'numeric', month: 'long' })}، الملقا، ${member.no ? `عضو ${member.no}` : member.name}`}</p>
          <p className={z.date}>{`${draft ? 'تمرين جارٍ' : doneToday.length ? 'سُجل تمرين اليوم، وهذا التالي' : 'خطة اليوم'}: ${plan.focus}`}</p>
        </header>
        <section className={z.block} aria-label="تمارين الخطة">
          <div className={z.scroller}>
            <table className={z.table}>
              <thead>
                <tr>
                  <th scope="col">التمرين</th>
                  <th scope="col">المجموعات × العدات</th>
                  <th scope="col">آخر وزن</th>
                </tr>
              </thead>
              <tbody>
                {plan.ex.map((id) => {
                  const ex = exById(id)!;
                  const last = lastSet(id);
                  return (
                    <tr key={id}>
                      <th scope="row">{ex.name}</th>
                      <td><b className={s.num}>{`${ex.sets}×${ex.reps}`}</b></td>
                      <td>{last ? `${last.w} كغ` : 'لم يسجل'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Link to={href('workout')} go={() => go('workout')} className={z.primary}>
            {draft ? `تابع التمرين (${setsLabel(draft.sets.length)})` : 'ابدأ التمرين'}
          </Link>
        </section>
        <section className={z.block} aria-label="آخر سبعة أيام">
          <ol className={z.week}>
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
          <p className={z.hint}>
            {!history.length ? 'لم تسجل تمريناً بعد.' : !streak ? 'لا جلسات متتالية حالياً.' : streak === 2 ? 'جلستان متتاليتان' : `${sessionsLabel(streak)} متتالية`}
          </p>
        </section>
        <section className={z.block}>
          <h2>حصصك القادمة</h2>
          {upcoming.length ? (
            <ul className={z.rows}>{upcoming.map((c) => classRow(c, `${c.date === t0 ? 'اليوم' : gDate(c.date, { weekday: 'long' })}، ${c.coach}`))}</ul>
          ) : (
            <Note
              title="لا حصص محجوزة"
              action={
                <Link to={href('classes')} go={() => go('classes')} className={z.btn}>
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
    const before = history.slice(0, index).reverse().find((h) => h.plan === session.plan);
    const change = before ? volume(session.sets) - volume(before.sets) : null;
    return (
      <>
        <header className={z.head}>
          <h1>{`ملخص ${planName(session.plan)}`}</h1>
          <p className={z.date}>{gDate(session.date, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        </header>
        <div className={z.scroller}>
          <table className={z.table}>
            <thead>
              <tr>
                <th scope="col">التمرين</th>
                <th scope="col">وزن × عدات</th>
                <th scope="col">ملاحظة</th>
              </tr>
            </thead>
            <tbody>
              {session.sets.map((x) => (
                <tr key={x.id}>
                  <th scope="row">{exById(x.ex)?.name}</th>
                  <td><b className={s.num}>{`${x.w}×${x.r}`}</b></td>
                  <td>{prs.has(x.id) && <em className={z.pr}>رقم قياسي</em>}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">حجم التمرين</th>
                <td colSpan={2}>{`${fmt(volume(session.sets))} كغ`}</td>
              </tr>
              <tr>
                <th scope="row">عدد المجموعات</th>
                <td colSpan={2}>{session.sets.length}</td>
              </tr>
              <tr>
                <th scope="row">أرقام قياسية</th>
                <td colSpan={2}>{prs.size}</td>
              </tr>
              {change !== null && (
                <tr>
                  <th scope="row">الفرق عن السابق</th>
                  <td colSpan={2}><span className={s.num}>{`${change > 0 ? '+' : ''}${fmt(change)}`}</span> كغ</td>
                </tr>
              )}
            </tfoot>
          </table>
        </div>
        <MuscleMap sets={session.sets} title="العضلات" />
        <div className={z.actions}>
          <Link to={href('progress')} go={() => go('progress')} className={z.primary}>
            اعرض التقدم
          </Link>
          <Link to={href('today')} go={() => go('today')} className={z.btn}>
            العودة لليوم
          </Link>
          <button type="button" className={z.btn} onClick={() => copySummary(session)}>
            انسخ للواتساب
          </button>
          <button type="button" className={z.danger} onClick={() => deleteSession(index)}>
            احذف الجلسة
          </button>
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
          <h1>{plan.name}</h1>
          <p className={z.date}>{`${plan.focus}، ${sets.length} من ${setsLabel(target)}`}</p>
        </header>
        {!sets.length && (
          <div className={z.chips} role="group" aria-label="يوم الخطة">
            {plans.map((p) => (
              <button key={p.id} type="button" aria-pressed={plan.id === p.id} onClick={() => { setPick(p.id); setDraft(null); setActive(''); setRemoved(null); }}>
                {p.name}
              </button>
            ))}
          </div>
        )}
        <RestRing api={api} />
        {removed && (
          <div className={z.undo} role="status">
            <span>حُذفت مجموعة</span>
            <button type="button" onClick={undoRemove}>تراجع</button>
          </div>
        )}
        <div className={z.card}>
          {plan.ex.map((id) => {
            const ex = exById(id)!;
            const mine = sets.filter((x) => x.ex === id);
            const open = id === exId;
            const v = values(id);
            const slots = Math.max(ex.sets, mine.length + (open ? 1 : 0));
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
                <ol className={z.cells} aria-label={`مجموعات ${ex.name}`}>
                  {Array.from({ length: slots }, (_, i) => {
                    const x = mine[i];
                    return (
                      <li key={x?.id ?? i} className={`${z.cell} ${x ? z.done : open && i === mine.length ? z.current : ''}`}>
                        {x ? (
                          <>
                            <b className={s.num}>{`${x.w}×${x.r}`}</b>
                            {prs.has(x.id) && <em className={z.pr}>قياسي</em>}
                            {open && (
                              <button type="button" onClick={() => removeSet(x)} aria-label={`احذف المجموعة ${i + 1} من ${ex.name}`}>
                                <Icon name="trash" size={16} />
                              </button>
                            )}
                          </>
                        ) : (
                          <span className={z.srOnly}>{`المجموعة ${i + 1} لم تسجل`}</span>
                        )}
                      </li>
                    );
                  })}
                </ol>
                {open && (
                  <div className={z.logger}>
                    <div className={z.steppers}>
                      <div>
                        <Stepper label="الوزن" unit="كغ" value={v.w} step={2.5} min={0} max={400} onChange={(w) => setEntry((all) => ({ ...all, [id]: { ...v, w } }))} />
                        {barLifts.includes(id) && <PlateLine weight={v.w} />}
                      </div>
                      <Stepper label="العدات" unit="عدة" value={v.r} step={1} min={1} max={50} onChange={(r) => setEntry((all) => ({ ...all, [id]: { ...v, r } }))} />
                    </div>
                    <button type="button" className={z.primary} onClick={() => logSet(ex)}>
                      سجّل المجموعة
                    </button>
                  </div>
                )}
              </section>
            );
          })}
        </div>
        <div className={z.actions}>
          <button type="button" className={z.primary} disabled={!sets.length} onClick={() => setConfirm('finish')}>
            أنهِ التمرين
          </button>
          {sets.length > 0 && (
            <button type="button" className={z.danger} onClick={() => setConfirm('discard')}>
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
        <button type="button" className={z.danger} disabled={isOver(c)} onClick={() => setConfirm({ cancel: c })}>
          {bookings[c.id] === 'wait' ? 'اخرج من الانتظار' : 'ألغِ الحجز'}
        </button>
      );
    const blocked = isOver(c) ? 'انتهت الحصة' : c.section !== 'men' ? 'هذه الحصة لقسم النساء' : frozen ? 'عضويتك مجمدة، استأنفها لتحجز' : daysLeft < 0 ? 'انتهت عضويتك، جددها لتحجز' : '';
    return (
      <>
        <button type="button" className={z.primary} disabled={!!blocked || pending} onClick={() => book(c)}>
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
        </header>
        <dl className={z.facts}>
          {[
            ['اليوم', gDate(c.date, { weekday: 'long', day: 'numeric', month: 'long' })],
            ['الوقت', timeLabel(c.at)],
            ['المدة', `${c.mins} دقيقة`],
            ['المدرب', c.coach],
            ['الصالة', c.studio],
            ['القسم', sectionLabel[c.section]],
          ].map(([k, value]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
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
          {bookings[c.id] === 'wait' && <p className={z.hint}>{c.waiting ? `أمامك ${c.waiting} في قائمة الانتظار.` : 'أنت الأول في قائمة الانتظار.'} راجع الحصة قبل موعدها.</p>}
          {bookings[c.id] === 'booked' && <p className={z.hint}>مقعدك هو المربع المحاط بإطار.</p>}
        </section>
        <div className={z.stackActions}>{bookButton(c)}</div>
      </>
    );
  };

  const classList = () => {
    const date = addDays(t0, day);
    const list = classes.filter((c) => c.date === date && c.section === 'men' && (kind === 'all' || c.kind === kind)).sort((a, b) => a.at - b.at);
    return (
      <>
        <header className={z.head}>
          <h1>الحصص</h1>
          <p className={z.date}>{`${sectionLabel.men}، ${hours.men}`}</p>
        </header>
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
          <ul className={z.rows}>{list.map((c) => classRow(c, `${c.coach}، ${c.studio}`))}</ul>
        ) : (
          <Note
            title="لا توجد حصص من هذا النوع"
            action={
              <button type="button" className={z.btn} onClick={() => setKind('all')}>
                اعرض كل الأنواع
              </button>
            }
          />
        )}
      </>
    );
  };

  const sessionList = (list: Session[]) => (
    <div className={z.scroller}>
      <table className={z.table}>
        <thead>
          <tr>
            <th scope="col">التاريخ</th>
            <th scope="col">الخطة</th>
            <th scope="col">مجموعات</th>
            <th scope="col">الحجم</th>
          </tr>
        </thead>
        <tbody>
          {list.map((h) => (
            <tr key={h.id}>
              <th scope="row">{gDate(h.date)}</th>
              <td>
                <Link to={href('workout', h.id)} go={() => go('workout', h.id)}>
                  {planName(h.plan)}
                </Link>
              </td>
              <td>{h.sets.length}</td>
              <td>{`${fmt(volume(h.sets))} كغ`}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
  const undoBar = deleted && (
    <div className={z.undo} role="status">
      <span>حُذفت الجلسة</span>
      <button type="button" onClick={undoDelete}>تراجع</button>
    </div>
  );
  const allSessions = () => (
    <>
      <header className={z.head}>
        <Link to={href('progress')} go={() => go('progress')} className={z.back}>
          <Icon name="arrowR" size={18} />
          التقدم
        </Link>
        <h1>كل الجلسات</h1>
      </header>
      {undoBar}
      {history.length ? sessionList([...history].reverse()) : <Note title="لم تسجل تمريناً بعد" />}
    </>
  );

  const progress = () => {
    const liftPoints = history.flatMap((h) => {
      const mine = h.sets.filter((x) => x.ex === lift);
      return mine.length ? [{ date: h.date, v: Math.max(...mine.map((x) => x.w)) }] : [];
    });
    return (
      <>
        <header className={z.head}>
          <h1>التقدم</h1>
          <p className={z.date}>{`آخر 7 أيام: ${sessionsLabel(weekCount)}`}</p>
        </header>
        <section className={z.block}>
          <h2>آخر الجلسات</h2>
          {undoBar}
          {history.length ? sessionList(history.slice(-6).reverse()) : <Note title="لم تسجل تمريناً بعد" />}
          <div className={z.actions}>
            {history.length > 6 && (
              <Link to={href('progress', 'all')} go={() => go('progress', 'all')} className={z.btn}>
                كل الجلسات
              </Link>
            )}
            <button type="button" className={z.btn} disabled={!history.length} onClick={exportSessions}>
              تصدير CSV
            </button>
            <button type="button" className={z.btn} disabled={!weights.length} onClick={exportWeights}>
              تصدير وزن الجسم
            </button>
          </div>
        </section>
        <section className={z.block}>
          <h2>أعلى وزن</h2>
          <label className={z.field}>
            <span>التمرين</span>
            <select className={z.input} value={lift} onChange={(e) => setLift(e.target.value)}>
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
            <label className={z.field}>
              <span>وزن اليوم (كغ)</span>
              <input className={z.input} inputMode="decimal" value={kgText} onChange={(e) => { setKgText(e.target.value); setKgError(''); }} aria-invalid={!!kgError} aria-describedby={kgError ? 'azm-kg-error' : undefined} />
            </label>
            <button type="submit" className={z.primary} disabled={pending}>{pending ? 'جارٍ الحفظ' : 'سجّل'}</button>
          </form>
          {kgError && <p id="azm-kg-error" className={z.error} role="alert">{kgError}</p>}
        </section>
        <MuscleMap sets={weekSets} title="عضلاتك خلال 7 أيام" />
      </>
    );
  };

  const membership = () => (
    <>
      <header className={z.head}>
        <h1>العضوية</h1>
      </header>
      <dl className={`${z.facts} ${frozen ? z.passFrozen : ''}`}>
        <div>
          <dt>العضو</dt>
          <dd>{member.name}</dd>
        </div>
        {member.no && (
          <div>
            <dt>رقم العضوية</dt>
            <dd className={s.num}>{member.no}</dd>
          </div>
        )}
        <div>
          <dt>الفرع</dt>
          <dd>الملقا</dd>
        </div>
        <div>
          <dt>الخطة</dt>
          <dd>{memberPlans[member.plan].label}</dd>
        </div>
        <div>
          <dt>تاريخ الانتهاء</dt>
          <dd>{gDate(member.end, { day: 'numeric', month: 'long', year: 'numeric' })}</dd>
        </div>
        <div>
          <dt>المتبقي</dt>
          <dd>{daysLeft > 0 ? `ينتهي بعد ${arCount(daysLeft, 'يوم واحد', 'يومين', 'أيام', 'يوماً')}` : daysLeft === 0 ? 'ينتهي اليوم' : 'انتهى الاشتراك'}</dd>
        </div>
        <div>
          <dt>الحالة</dt>
          <dd className={frozen ? z.stateFrozen : daysLeft < 0 ? z.stateOff : z.state}>{frozen ? `مجمدة حتى ${gDate(member.frozenUntil)}` : daysLeft < 0 ? 'منتهية' : 'فعّالة'}</dd>
        </div>
        <div>
          <dt>رصيد التجميد</dt>
          <dd>{arCount(member.balance, 'يوم واحد', 'يومان', 'أيام', 'يوماً')}</dd>
        </div>
      </dl>
      <div className={z.stackActions}>
        <button type="button" className={z.primary} disabled={frozen || daysLeft < 0} onClick={() => setSheet('code')}>
          أظهر رمز الدخول
        </button>
        {(frozen || daysLeft < 0) && <p className={z.hint}>رمز الدخول متاح للعضوية الفعّالة فقط.</p>}
      </div>
      <section className={z.block}>
        <h2>التجميد</h2>
        <p className={z.hint}>تمتد نهاية الاشتراك بعدد أيام التجميد.</p>
        {frozen ? (
          <button type="button" className={z.btn} disabled={pending} onClick={resume}>
            {pending ? 'جارٍ الاستئناف' : 'استأنف العضوية الآن'}
          </button>
        ) : (
          <button type="button" className={z.btn} disabled={member.balance < 3 || daysLeft < 0} onClick={() => setSheet('freeze')}>
            جمّد العضوية
          </button>
        )}
      </section>
      <section className={z.block}>
        <h2>التجديد</h2>
        <p className={z.hint}>يبدأ من {gDate(daysLeft > 0 ? member.end : t0)}.</p>
        <button type="button" className={z.primary} onClick={() => setSheet('renew')}>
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
        return param === 'all' ? allSessions() : progress();
      case 'membership':
        return membership();
    }
  };

  const code = String(100000 + (hash(`${t0}-${codeSeed}`) * 9) % 900000);
  const overlay = (
    <>
      {sheet === 'code' && (
        <Sheet title="رمز الدخول" onClose={() => setSheet(null)}>
          <div className={z.codeBox}>
            <svg viewBox="0 0 21 21" role="img" aria-label={`مربع رمز الدخول للرقم ${code}`} shapeRendering="crispEdges">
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
            <p>أظهر الرمز عند بوابة الدخول.</p>
            <button type="button" className={z.btn} onClick={() => setCodeSeed((n) => n + 1)}>
              رمز جديد
            </button>
          </div>
        </Sheet>
      )}
      {sheet === 'freeze' && (
        <Sheet title="تجميد العضوية" onClose={() => setSheet(null)}>
          <form className={z.form} onSubmit={freeze} noValidate>
            <label className={z.field}>
              <span>عدد الأيام بدءاً من اليوم</span>
              <input className={z.input} inputMode="numeric" value={freezeText} onChange={(e) => setFreezeText(e.target.value)} aria-invalid={!!freezeError} aria-describedby={freezeError ? 'azm-freeze-error' : undefined} />
            </label>
            {freezeError ? (
              <p id="azm-freeze-error" className={z.error} role="alert">{freezeError}</p>
            ) : (
              <p className={z.hint}>تنتهي عضويتك الجديدة في {gDate(addDays(member.end, freezeDays))}.</p>
            )}
            <button type="submit" className={z.primary} disabled={!!freezeError || pending}>{pending ? 'جارٍ التجميد' : 'أكد التجميد'}</button>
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
            <p className={z.hint}>الإجمالي <strong>{sar(memberPlans[renewPlan].price)}</strong>، شامل الضريبة 15%</p>
            <button type="button" className={z.primary} disabled={pending} onClick={renew}>{pending ? 'جارٍ التجديد' : 'ادفع وجدّد'}</button>
          </div>
        </Sheet>
      )}
      {confirm === 'finish' && (
        <Sheet title="إنهاء التمرين؟" onClose={() => setConfirm(null)}>
          <p>المسجل في هذه الجلسة: {setsLabel(draft?.sets.length ?? 0)}.</p>
          <div className={z.actions}>
            <button type="button" className={z.primary} disabled={pending} onClick={finish}>{pending ? 'جارٍ الحفظ' : 'احفظ التمرين'}</button>
            <button type="button" className={z.btn} onClick={() => setConfirm(null)}>أكمل التمرين</button>
          </div>
        </Sheet>
      )}
      {confirm === 'discard' && (
        <Sheet title="تجاهل التمرين؟" onClose={() => setConfirm(null)}>
          <p>ستُحذف كل المجموعات المسجلة في هذه الجلسة.</p>
          <div className={z.actions}>
            <button type="button" className={z.btn} onClick={() => setConfirm(null)}>أبقها</button>
            <button type="button" className={z.danger} onClick={() => { setDraft(null); setRemoved(null); api.stop(); setConfirm(null); }}>احذف المجموعات</button>
          </div>
        </Sheet>
      )}
      {confirm !== null && typeof confirm === 'object' && (
        <Sheet title="إلغاء الحجز؟" onClose={() => setConfirm(null)}>
          <p>{`سيعود مكانك في ${confirm.cancel.name} لغيرك.`}</p>
          <div className={z.actions}>
            <button type="button" className={z.btn} onClick={() => setConfirm(null)}>احتفظ به</button>
            <button type="button" className={z.danger} onClick={() => cancelBooking(confirm.cancel)}>ألغِ الحجز</button>
          </div>
        </Sheet>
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
          <p>فرع الملقا</p>
          <p>{`اليوم: ${hours.men.replace('يومياً ', '')}`}</p>
        </div>
      }
      tabs={
        <nav className={z.tabs} aria-label="أقسام التطبيق">
          {pages.map((id) => (
            <Link key={id} to={href(id)} go={() => go(id)} current={page === id} className={z.tab}>
              {pageTitle[id]}
              {id === 'workout' && !!draft?.sets.length && <span className={z.count}>{draft.sets.length}</span>}
            </Link>
          ))}
        </nav>
      }
      overlay={overlay}
    >
      <main className={z.page}>{view()}</main>
    </PhoneStage>
  );
}
