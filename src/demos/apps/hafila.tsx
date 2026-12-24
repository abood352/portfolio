import '@fontsource/baloo-bhaijaan-2/700.css';
import '@fontsource/baloo-bhaijaan-2/800.css';
import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import x from './hafila.module.css';
import { PhoneStage, Sheet, arCount, gDate, timeLabel, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, uid, usePersisted, useRoute, useTitle, useToast, useStartBlank } from '../kit';
import { Link, Toast, s } from '../ui';

const PAGES = ['live', 'events', 'absence', 'trips', 'trip'] as const;
type Page = (typeof PAGES)[number];
type Run = 'am' | 'pm';
type ChildId = string;

const APP = 'حافلة';
const TRIP_MIN = 23;
/* simulated minutes per real second: one trip plays in about a minute */
const SPEED = 1 / 3;

interface Child {
  id: ChildId;
  name: string;
  grade: string;
  girl: boolean;
}
interface Family {
  kids: Child[];
  stop: string;
  bus: string;
  /* only what the visitor typed: sample numbers are never messaged */
  supPhone: string;
  own: boolean;
}

const SAMPLE_FAMILY: Family = {
  kids: [
    { id: 'layan', name: 'ليان عبدالإله الحربي', grade: 'رابع/ب', girl: true },
    { id: 'turki', name: 'تركي عبدالإله الحربي', grade: 'أول/أ', girl: false },
  ],
  stop: 'شارع الريحان',
  bus: '14',
  supPhone: '',
  own: false,
};
const SCHOOL = 'مدارس روابي المعرفة الأهلية';
const firstName = (c?: Child) => c?.name.split(' ')[0] ?? '';
const namesOf = (kids: Child[]) => kids.map(firstName).join(' و');

/* local calendar day: toISOString() would give yesterday between 00:00 and 03:00 in Riyadh */
const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const longDate = (iso: string) => gDate(iso, { weekday: 'long', day: 'numeric', month: 'long' });

const RUN_LABEL: Record<Run, string> = { am: 'رحلة الصباح', pm: 'رحلة العودة' };
const RUN_START: Record<Run, number> = { am: 6 * 60 + 23, pm: 13 * 60 + 10 };

/* ───────── route geometry (stored in the morning direction) ───────── */
type Pt = [number, number];
interface Stop {
  id: string;
  name: string;
  short: string;
  at: Pt;
  minute: number;
  label: Pt;
}

const STOPS: Stop[] = [
  { id: 'nada', name: 'بوابة حي الندى', short: 'الندى', at: [318, 44], minute: 0, label: [318, 24] },
  { id: 'narjis', name: 'حديقة النرجس', short: 'النرجس', at: [150, 44], minute: 4, label: [150, 24] },
  { id: 'home', name: 'شارع الريحان', short: 'موقفكم', at: [186, 132], minute: 11, label: [186, 108] },
  { id: 'ghadeer', name: 'دوار الغدير', short: 'الغدير', at: [316, 188], minute: 16, label: [270, 193] },
  { id: 'school', name: 'مدرسة روابي المعرفة', short: 'المدرسة', at: [56, 236], minute: TRIP_MIN, label: [56, 266] },
];
const HOME = 2;

const LEGS: Pt[][] = [
  [[318, 44], [150, 44]],
  [[150, 44], [44, 44], [44, 132], [186, 132]],
  [[186, 132], [316, 132], [316, 188]],
  [[316, 188], [316, 236], [56, 236]],
];

const ROAD = LEGS.map((leg, i) => leg.slice(i ? 1 : 0).map((p) => p.join(',')).join(' ')).join(' ');

function alongLeg(leg: Pt[], f: number): { p: Pt; angle: number } {
  const lengths = leg.slice(1).map((p, i) => Math.hypot(p[0] - leg[i][0], p[1] - leg[i][1]));
  let left = lengths.reduce((a, b) => a + b, 0) * f;
  let i = 0;
  while (i < lengths.length - 1 && left > lengths[i]) left -= lengths[i++];
  const [a, b] = [leg[i], leg[i + 1]];
  const k = lengths[i] ? left / lengths[i] : 0;
  return {
    p: [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k],
    angle: (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI,
  };
}

/** minute at which the bus reaches a stop in the given run */
const minuteAt = (stop: Stop, run: Run) => (run === 'am' ? stop.minute : TRIP_MIN - stop.minute);

/** bus position after `m` minutes, with a short dwell at every stop */
function busAt(m: number, run: Run) {
  const am = run === 'am' ? m : TRIP_MIN - m;
  let i = 0;
  while (i < LEGS.length - 1 && am > STOPS[i + 1].minute) i++;
  const span = STOPS[i + 1].minute - STOPS[i].minute;
  const dwell = 0.5;
  /* the dwell sits on the departure side of the leg for this run */
  const lo = run === 'am' ? STOPS[i].minute + dwell : STOPS[i].minute;
  const f = Math.min(1, Math.max(0, (am - lo) / (span - dwell)));
  const { p, angle } = alongLeg(LEGS[i], f);
  return { p, angle: run === 'am' ? angle : angle + 180 };
}

const clockOf = (run: Run, minute: number) => timeLabel(RUN_START[run] + Math.round(minute));
const minutes = (n: number) => arCount(n, 'دقيقة واحدة', 'دقيقتان', 'دقائق', 'دقيقة');

/* ───────── data ───────── */
type Kind = 'board' | 'drop' | 'absent' | 'cancel';
interface Event {
  id: string;
  kind: Kind;
  child: ChildId;
  date: string;
  time: string;
  text: string;
}
type Scope = 'am' | 'pm' | 'both';
interface Absence {
  id: string;
  child: ChildId;
  date: string;
  scope: Scope;
  reason: string;
  note: string;
}

const SCOPES: { id: Scope; label: string }[] = [
  { id: 'both', label: 'الرحلتان' },
  { id: 'am', label: 'الصباح فقط' },
  { id: 'pm', label: 'العودة فقط' },
];
const scopeLabel = (v: Scope) => SCOPES.find((o) => o.id === v)?.label ?? '';
const REASONS = ['وعكة صحية', 'موعد أسنان', 'موعد مراجعة', 'سفر عائلي', 'سأوصلهم بنفسي', 'سبب آخر'];
const overlaps = (a: Scope, b: Scope) => a === 'both' || b === 'both' || a === b;
const isWeekend = (iso: string) => [5, 6].includes(new Date(`${iso}T00:00:00`).getDay());

function nextSchoolDay(from: string, step = 1) {
  let d = addDays(from, step);
  while (isWeekend(d)) d = addDays(d, step);
  return d;
}

interface PastTrip {
  id: string;
  date: string;
  run: Run;
  /* arrival minus plan, in minutes */
  offset: number;
  note: string;
  missed?: ChildId;
}

const LATE_FROM = 4;
const isLate = (t: PastTrip) => t.offset >= LATE_FROM;
const SCHOOL_DAYS = 23;
const OFFSETS = [0, 1, -1, 2, 0, -2, 3, 1, 0, 1, -1, 2, 0];
/* uneven on purpose; trips 0 and 1 stay on time so they match the seeded event log */
const DELAYS: Record<number, [number, string]> = {
  5: [7, 'ازدحام عند دوار الغدير'],
  12: [1, ''],
  14: [13, 'إغلاق المسار الأيمن في طريق الملك سلمان بسبب صيانة'],
  27: [4, ''],
  38: [9, 'تحويلة مؤقتة بسبب أعمال الطريق'],
};
/* index of the one morning trip a child did not board */
const MISSED = 9;

function pastTrips(): PastTrip[] {
  const out: PastTrip[] = [];
  let day = todayIso();
  for (let i = 0; i < SCHOOL_DAYS; i++) {
    day = nextSchoolDay(day, -1);
    for (const run of ['pm', 'am'] as const) {
      const n = out.length;
      out.push({
        id: `${day}:${run}`,
        date: day,
        run,
        offset: DELAYS[n]?.[0] ?? OFFSETS[(n * 5 + 3) % OFFSETS.length],
        note: DELAYS[n]?.[1] ?? '',
        missed: n === MISSED ? 'turki' : undefined,
      });
    }
  }
  return out;
}

const offsetLabel = (n: number) => (n >= LATE_FROM ? `متأخر ${n} د` : n > 0 ? `بعد الموعد ${n} د` : n < 0 ? `قبل الموعد ${-n} د` : 'في الموعد');

const eventText = (kind: 'board' | 'drop', child: Child, place: string) => {
  if (kind === 'board') return `${child.girl ? 'صعدت' : 'صعد'} ${firstName(child)} عند ${place}`;
  return `${child.girl ? 'نزلت' : 'نزل'} ${firstName(child)} عند ${place}`;
};

const placeOf = (stop: number, home: string) => (stop === HOME ? home : STOPS[stop].name);

function seedEvents(): Event[] {
  const day = nextSchoolDay(todayIso(), -1);
  const rows: ['board' | 'drop', Run, number, number][] = [
    ['drop', 'pm', HOME, 2],
    ['board', 'pm', 4, -1],
    ['drop', 'am', 4, 3],
    ['board', 'am', HOME, 1],
  ];
  return rows.flatMap(([kind, run, stop, off]) =>
    SAMPLE_FAMILY.kids.map((c) => ({
      id: `${day}:${run}:${kind}:${c.id}`,
      kind,
      child: c.id,
      date: day,
      time: clockOf(run, minuteAt(STOPS[stop], run) + off),
      text: eventText(kind, c, placeOf(stop, SAMPLE_FAMILY.stop)),
    })),
  );
}

const seedAbsences = (): Absence[] => [{ id: 'seed-checkup', child: 'turki', date: nextSchoolDay(todayIso(), 2), scope: 'am', reason: 'موعد مراجعة', note: '' }];

const DRIVER = { role: 'السائق', name: 'عبدالرحمن محمد الشمري', phone: '0551230147', hint: 'لوحة ح ب د 4827' };
const SUPERVISOR = { role: 'المشرفة', name: 'هيفاء سالم الزهراني (أم فيصل)', phone: '0549870263', hint: 'ترد بعد 6:00 ص' };
const QUICK = ['سنتأخر دقيقتين عند الموقف', 'نسي أحد الأبناء حقيبته في الحافلة', 'سيستلم الأبناء قريب من العائلة'];

/* one message covering the absences registered together */
function absenceMessage(items: Absence[], family: Family) {
  const a = items[0];
  const kids = family.kids.filter((c) => items.some((i) => i.child === c.id));
  return [
    'إشعار غياب',
    ...kids.map((c) => `${c.girl ? 'الطالبة' : 'الطالب'}: ${c.name}، ${c.grade}`),
    `الموقف: ${family.stop}، مسار ${family.bus}`,
    `التاريخ: ${longDate(a.date)}`,
    `الرحلة: ${scopeLabel(a.scope)}`,
    `السبب: ${a.reason}`,
    ...(a.note ? [`ملاحظة: ${a.note}`] : []),
  ].join('\n');
}
const waHref = (text: string, phone: string) => `https://wa.me/${phone ? `966${phone.slice(1)}` : ''}?text=${encodeURIComponent(text)}`;

function Share({ items, family, copy }: { items: Absence[]; family: Family; copy: (text: string) => void }) {
  const text = absenceMessage(items, family);
  return (
    <span className={x.share}>
      <a className={x.btn} href={waHref(text, family.supPhone)} target="_blank" rel="noreferrer">
        واتساب
      </a>
      <button type="button" className={x.btn} onClick={() => copy(text)}>
        نسخ
      </button>
    </span>
  );
}

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ───────── small pieces ───────── */
function Empty({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className={x.empty}>
      <strong>{title}</strong>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}

interface StripStop {
  id: string;
  name: string;
  mine: boolean;
  done: boolean;
  time: string;
  /* scheduled time, only when it differs from the actual one */
  planned?: string;
  notes?: string[];
}

/** the bus line as a vertical list: solid where travelled, the family's stop as a square */
function StopStrip({ stops, skip, label }: { stops: StripStop[]; skip: boolean; label: string }) {
  return (
    <ol className={x.strip} aria-label={label}>
      {stops.map((st, i) => {
        const crossed = st.mine && skip;
        const cls = [st.mine ? x.mine : '', st.done ? x.done : '', stops[i + 1]?.done ? x.onward : '', crossed ? x.skip : ''];
        return (
          <li key={st.id} className={cls.join(' ')}>
            <span className={x.mark} aria-hidden="true" />
            <span className={x.stopName}>
              <strong>{st.name}</strong>
              {st.mine && <small>{crossed ? 'موقفكم · لن تتوقف' : 'موقفكم'}</small>}
              {st.notes?.map((n) => <small key={n}>{n}</small>)}
              <span className={x.srOnly}>{st.done ? 'مرت بها الحافلة' : 'لم تصلها بعد'}</span>
            </span>
            <span className={x.times}>
              {st.planned && (
                <s>
                  <span className={x.srOnly}>المقرر </span>
                  {st.planned}
                </s>
              )}
              {!crossed && <b>{st.time}</b>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function BusGlyph() {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="4" y="4" width="16" height="13" rx="3" />
      <path d="M4 11h16M9 4v7M15 4v7M7 17v2M17 17v2M7.5 14h.01M16.5 14h.01" />
    </svg>
  );
}

function RouteMap({ run, m, skip, busNo }: { run: Run; m: number; skip: boolean; busNo: string }) {
  const bus = busAt(m, run);
  return (
    <svg className={x.map} viewBox="0 0 360 280" role="img" aria-label={`خط سير مسار ${busNo} في ${RUN_LABEL[run]}، مضى ${Math.floor(m)} من ${TRIP_MIN} دقيقة`}>
      <polyline className={x.roadEdge} points={ROAD} />
      <polyline className={x.road} points={ROAD} />
      {STOPS.map((stop, i) => {
        const done = m >= minuteAt(stop, run);
        const mine = i === HOME;
        return (
          <g key={stop.id}>
            {mine ? (
              <rect className={`${x.dot} ${x.dotMine} ${done && !skip ? x.dotDone : ''}`} x={stop.at[0] - 8} y={stop.at[1] - 8} width="16" height="16" />
            ) : (
              <circle className={`${x.dot} ${done ? x.dotDone : ''}`} cx={stop.at[0]} cy={stop.at[1]} r="7" />
            )}
            {mine && skip && <path className={x.cross} d={`M${stop.at[0] - 5} ${stop.at[1] - 5}l10 10m0-10l-10 10`} />}
            <text className={`${x.label} ${mine ? x.labelMine : ''}`} x={stop.label[0]} y={stop.label[1]}>
              {mine && skip ? 'لن تتوقف' : stop.short}
            </text>
          </g>
        );
      })}
      <g transform={`translate(${bus.p[0]} ${bus.p[1]}) rotate(${bus.angle})`}>
        <rect className={x.busBody} x="-19" y="-11" width="38" height="22" rx="6" />
        <rect className={x.busGlass} x="10" y="-8" width="5" height="16" rx="2" />
        <path className={x.busRoof} d="M-13 -5H5M-13 0H5M-13 5H5" />
      </g>
    </svg>
  );
}

interface LiveProps {
  family: Family;
  holiday: boolean;
  openProfile: () => void;
  run: Run;
  m: number;
  playing: boolean;
  absent: ChildId[];
  alertAt: number;
  setRun: (r: Run) => void;
  toggle: () => void;
  restart: () => void;
  setAlertAt: (n: number) => void;
  openContacts: () => void;
  absenceHref: string;
  goAbsence: () => void;
}

function Live({ family, holiday, openProfile, run, m, playing, absent, alertAt, setRun, toggle, restart, setAlertAt, openContacts, absenceHref, goAbsence }: LiveProps) {
  const present = family.kids.filter((c) => !absent.includes(c.id));
  const none = present.length === 0;
  const solo = present.length === 1 ? present[0] : undefined;
  const who = solo ? firstName(solo) : 'الأبناء';
  const mineAt = minuteAt(STOPS[HOME], run);
  const toMine = Math.ceil(mineAt - m);
  const toEnd = Math.ceil(TRIP_MIN - m);
  const ended = m >= TRIP_MIN;
  const passed = m >= mineAt;
  const next = STOPS.filter((st) => minuteAt(st, run) > m).sort((a, b) => minuteAt(a, run) - minuteAt(b, run))[0];

  let big: string;
  let line: string;
  if (holiday) {
    big = 'إجازة';
    line = `الرحلة القادمة ${longDate(nextSchoolDay(todayIso()))}، ${clockOf('am', 0)}`;
  } else if (none) {
    big = 'لن تتوقف';
    line = 'غياب مسجل، لا توقف عند موقفكم.';
  } else if (ended) {
    big = 'وصلت';
    line = run === 'am' ? `انتهت الرحلة، الوصول إلى المدرسة ${clockOf(run, TRIP_MIN)}` : 'انتهت رحلة العودة.';
  } else if (!passed) {
    big = minutes(toMine);
    line = `${run === 'am' ? 'حتى تصل الحافلة إلى موقفكم' : 'حتى النزول عند موقفكم'}، الساعة ${clockOf(run, mineAt)}`;
  } else if (run === 'am') {
    big = minutes(toEnd);
    line = `في الطريق إلى المدرسة، الوصول ${clockOf(run, TRIP_MIN)}`;
  } else {
    big = solo ? (solo.girl ? 'نزلت' : 'نزل') : 'نزلا';
    line = `${solo?.girl ? 'غادرت' : 'غادر'} ${who} الحافلة عند موقفكم ${clockOf(run, mineAt)}`;
  }
  const near = !holiday && !none && !passed && toMine <= alertAt;

  return (
    <>
      <div className={x.hero}>
        <div className={x.heroTop}>
          <span className={x.plate}>
            <BusGlyph />
            <h1>
              حافلة <span className={s.num}>{family.bus}</span>
            </h1>
          </span>
          <button type="button" className={x.iconBtn} onClick={openContacts} aria-label="التواصل مع السائق والمشرفة">
            <Icon name="phone" />
          </button>
        </div>
        <p className={x.school}>
          {SCHOOL} · مسار <span className={s.num}>{family.bus}</span>
        </p>
        <strong className={x.eta}>{big}</strong>
        <p>{line}</p>
      </div>

      <div className={x.body}>
        <div className={x.seg} role="group" aria-label="اختيار الرحلة">
          {(['am', 'pm'] as const).map((r) => (
            <button key={r} type="button" aria-pressed={run === r} onClick={() => setRun(r)}>
              {RUN_LABEL[r]}
            </button>
          ))}
        </div>

        {near && (
          <div className={x.near} role="status">
            <Icon name="bell" />
            <span>الحافلة قريبة، جهزوا {namesOf(present)}.</span>
          </div>
        )}

        <div className={x.mapBlock}>
          <RouteMap run={run} m={holiday ? 0 : m} skip={none} busNo={family.bus} />
          {!holiday && <div className={x.controls}>
            <span className={x.next}>{ended || !next ? 'انتهى الخط' : `المحطة التالية: ${next.name}`}</span>
            <button type="button" className={x.iconBtn} onClick={ended ? restart : toggle} aria-label={ended ? 'إعادة الرحلة' : playing ? 'إيقاف التتبع مؤقتا' : 'متابعة التتبع'}>
              <Icon name={ended ? 'refresh' : playing ? 'pause' : 'play'} />
            </button>
            {!ended && (
              <button type="button" className={x.iconBtn} onClick={restart} aria-label="البدء من أول الخط">
                <Icon name="refresh" />
              </button>
            )}
          </div>}
          <p className={x.simNote}>الرحلة مسرّعة</p>
        </div>

        <StopStrip
          label="محطات الخط"
          skip={none}
          stops={(run === 'am' ? STOPS : [...STOPS].reverse()).map((st) => {
            const mine = st.id === STOPS[HOME].id;
            return {
              id: st.id,
              name: mine ? family.stop : st.name,
              mine,
              done: !holiday && m >= minuteAt(st, run),
              time: clockOf(run, minuteAt(st, run)),
            };
          })}
        />

        <ul className={x.kids}>
          {family.kids.map((c) => {
            const away = absent.includes(c.id);
            const onBoard = !holiday && !away && (run === 'am' ? m >= mineAt && !ended : m > 0 && !passed);
            const state = holiday
              ? 'لا رحلة'
              : away
                ? 'غياب مسجل'
                : onBoard
                  ? 'داخل الحافلة'
                  : run === 'am'
                    ? ended
                      ? 'في المدرسة'
                      : `${c.girl ? 'تنتظر' : 'ينتظر'} في الموقف`
                    : passed
                      ? 'في المنزل'
                      : 'في المدرسة';
            return (
              <li key={c.id}>
                <span>
                  <strong>{c.name}</strong>
                  <small>{c.grade}</small>
                </span>
                <span className={`${x.state} ${away ? x.stateOff : onBoard ? x.stateOn : ''}`}>{state}</span>
              </li>
            );
          })}
        </ul>
        <button type="button" className={x.profileLink} onClick={openProfile}>
          بيانات أبنائي
        </button>

        <div className={x.alertRow}>
          <span id="hf-alert">تنبيه قبل (دقيقة)</span>
          <div className={x.seg} role="group" aria-labelledby="hf-alert">
            {[3, 5, 8].map((n) => (
              <button key={n} type="button" aria-pressed={alertAt === n} onClick={() => setAlertAt(n)}>
                <span className={s.num}>{n}</span>
              </button>
            ))}
          </div>
        </div>

        <Link to={absenceHref} go={goAbsence} className={x.cta}>
          <Icon name="calendar" />
          <span>أبلغ عن غياب</span>
          <Icon name="chevL" />
        </Link>
      </div>
    </>
  );
}

function Events({ kids, events, liveHref, goLive }: { kids: Child[]; events: Event[]; liveHref: string; goLive: () => void }) {
  const [who, setWho] = useState<ChildId | 'all'>('all');
  const shown = events.filter((e) => who === 'all' || e.child === who);
  const days = [...new Set(shown.map((e) => e.date))].sort().reverse();
  return (
    <div className={x.page}>
      <h1>سجل الأحداث</h1>
      <div className={x.seg} role="group" aria-label="تصفية حسب الابن">
        <button type="button" aria-pressed={who === 'all'} onClick={() => setWho('all')}>
          الجميع
        </button>
        {kids.map((c) => (
          <button key={c.id} type="button" aria-pressed={who === c.id} onClick={() => setWho(c.id)}>
            {firstName(c)}
          </button>
        ))}
      </div>
      {!shown.length && (
        <Empty
          title="لا أحداث بعد"
          hint="تظهر هنا أوقات الصعود والنزول أثناء الرحلة."
          action={
            <Link to={liveHref} go={goLive} className={x.btn}>
              متابعة الرحلة
            </Link>
          }
        />
      )}
      {days.map((day) => (
        <section key={day}>
          <h2>{day === todayIso() ? 'اليوم' : gDate(day, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
          <ol className={x.feed}>
            {shown
              .filter((e) => e.date === day)
              .map((e) => (
                <li key={e.id} className={e.kind === 'absent' ? x.absent : ''}>
                  <time>{e.time}</time>
                  <span>{e.text}</span>
                </li>
              ))}
          </ol>
        </section>
      ))}
    </div>
  );
}

interface AbsenceProps {
  list: Absence[];
  onAdd: (items: Absence[]) => void;
  onCancel: (a: Absence) => void;
  family: Family;
  boarded: (child: ChildId, run: Run) => boolean;
  copy: (text: string) => void;
}

function AbsencePage({ list, onAdd, onCancel, family, boarded, copy }: AbsenceProps) {
  const today = todayIso();
  const [kids, setKids] = useState<ChildId[]>([]);
  const [date, setDate] = useState(() => nextSchoolDay(today));
  const [scope, setScope] = useState<Scope>('both');
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const [last, setLast] = useState<string[]>([]);
  // The native date field follows the browser locale, so Latin digits are drawn over it until the user types.
  const [typing, setTyping] = useState(false);

  const clash = kids.find((k) => list.some((a) => a.child === k && a.date === date && overlaps(a.scope, scope)));
  const gone =
    date === today ? kids.find((k) => (scope !== 'pm' && boarded(k, 'am')) || (scope !== 'am' && boarded(k, 'pm'))) : undefined;
  const nameOf = (id: ChildId) => firstName(family.kids.find((c) => c.id === id));
  const errors = {
    kids: !kids.length ? 'اختر طالبا واحدا على الأقل.' : '',
    date: !date
      ? 'حدد تاريخ الغياب.'
      : date < today
        ? 'لا يمكن تسجيل غياب ليوم مضى.'
        : isWeekend(date)
          ? 'هذا يوم إجازة أسبوعية، اختر يوما دراسيا.'
          : clash
            ? `سبق تسجيل غياب ${nameOf(clash)} في هذا اليوم.`
            : gone
              ? `سجل صعود ${nameOf(gone)} في هذه الرحلة اليوم، اختر رحلة لم تبدأ أو يوما آخر.`
              : '',
    reason: !reason ? 'اختر سبب الغياب.' : '',
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (errors.kids || errors.date || errors.reason) return;
    run(() => {
      const items = kids.map((child) => ({ id: uid(), child, date, scope, reason, note: note.trim() }));
      onAdd(items);
      setLast(items.map((a) => a.id));
      setKids([]);
      setReason('');
      setNote('');
      setTried(false);
    });
  };

  const added = list.filter((a) => last.includes(a.id));
  const upcoming = list.filter((a) => a.date >= today).sort((a, b) => a.date.localeCompare(b.date));

  return (
    <div className={x.page}>
      <h1>الإبلاغ عن غياب</h1>
      <form className={x.form} onSubmit={submit} noValidate>
        <fieldset>
          <legend>من سيغيب؟</legend>
          <div className={x.pick}>
            {family.kids.map((c) => {
              const on = kids.includes(c.id);
              return (
                <button key={c.id} type="button" aria-pressed={on} onClick={() => setKids(on ? kids.filter((k) => k !== c.id) : [...kids, c.id])}>
                  <Icon name={on ? 'check' : 'plus'} size={18} />
                  {firstName(c)}
                </button>
              );
            })}
          </div>
          {tried && errors.kids && <p className={x.error} role="alert">{errors.kids}</p>}
        </fieldset>
        <label className={s.field}>
          <span>يوم الغياب</span>
          <span className={`${x.dateBox} ${date && !typing ? x.dateMasked : ''}`}>
            <input className={s.input} type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} onKeyDown={() => setTyping(true)} onBlur={() => setTyping(false)} aria-invalid={tried && !!errors.date} />
            {date && !typing && (
              <span className={x.dateValue} aria-hidden="true">
                <bdi dir="ltr">{date.split('-').reverse().join('/')}</bdi>
              </span>
            )}
          </span>
        </label>
        {tried && errors.date && <p className={x.error} role="alert">{errors.date}</p>}
        <fieldset>
          <legend>أي رحلة؟</legend>
          <div className={x.pick}>
            {SCOPES.map((o) => (
              <button key={o.id} type="button" aria-pressed={scope === o.id} onClick={() => setScope(o.id)}>
                {o.label}
              </button>
            ))}
          </div>
        </fieldset>
        <label className={s.field}>
          <span>السبب</span>
          <select className={s.input} value={reason} onChange={(e) => setReason(e.target.value)} aria-invalid={tried && !!errors.reason}>
            <option value="">اختر السبب</option>
            {REASONS.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </label>
        {tried && errors.reason && <p className={x.error} role="alert">{errors.reason}</p>}
        <label className={s.field}>
          <span>ملاحظة للمشرفة (اختياري)</span>
          <textarea className={s.input} rows={2} maxLength={160} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <button type="submit" className={`${x.primary} ${x.wide}`} disabled={pending}>
          {pending ? 'يجري التسجيل...' : 'تسجيل الغياب'}
        </button>
      </form>

      {!!added.length && (
        <div className={x.sent} role="status">
          <Icon name="check" />
          <span>
            <strong>سجل الغياب، أبلغ المشرفة</strong>
            <Share items={added} family={family} copy={copy} />
          </span>
        </div>
      )}

      <h2>الغياب القادم</h2>
      {!upcoming.length && <Empty title="لا يوجد غياب مسجل" />}
      <ul className={x.list}>
        {upcoming.map((a) => (
          <li key={a.id}>
            <span>
              <strong>
                {nameOf(a.child)}، {longDate(a.date)}
              </strong>
              <small>
                {scopeLabel(a.scope)}، {a.reason}
                {a.note && `، ${a.note}`}
              </small>
            </span>
            <Share items={[a]} family={family} copy={copy} />
            <button type="button" className={x.danger} onClick={() => onCancel(a)}>
              إلغاء
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

type TripFilter = 'all' | 'am' | 'pm' | 'late';
const FILTERS: { id: TripFilter; label: string }[] = [
  { id: 'all', label: 'الكل' },
  { id: 'am', label: 'الصباح' },
  { id: 'pm', label: 'العودة' },
  { id: 'late', label: 'المتأخرة' },
];

function Trips({ kids, trips, notes, href, go, copy }: { kids: Child[]; copy: (text: string) => void; trips: PastTrip[]; notes: Record<string, string>; href: (id: string) => string; go: (id: string) => void }) {
  const [filter, setFilter] = useState<TripFilter>('all');
  const shown = trips.filter((t) => filter === 'all' || (filter === 'late' ? isLate(t) : t.run === filter));
  const late = trips.filter(isLate);
  const onTime = trips.length - late.length;

  if (!trips.length)
    return (
      <div className={x.page}>
        <h1>الرحلات السابقة</h1>
        <Empty title="لا رحلات مسجلة" />
      </div>
    );

  const report = () =>
    [
      `كشف تأخير الحافلة من ${longDate(trips[trips.length - 1].date)} إلى ${longDate(trips[0].date)}`,
      `في الموعد: ${onTime} من ${trips.length} رحلة`,
      `مجموع دقائق التأخير: ${late.reduce((n, t) => n + t.offset, 0)}`,
      ...late.map((t) => `${longDate(t.date)}، ${RUN_LABEL[t.run]}: ${t.offset} د${t.note && `، ${t.note}`}`),
    ].join('\n');

  const exportCsv = () => {
    const rows = [['التاريخ', 'الرحلة', 'الفرق بالدقائق', 'السبب'], ...trips.map((t) => [t.date, RUN_LABEL[t.run], String(t.offset), t.note])];
    const csv = rows.map((r) => r.map((v) => `"${v.replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'hafila-trips.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className={x.page}>
      <h1>الرحلات السابقة</h1>
      <p className={x.summary}>
        وصلت <b className={s.num}>{onTime}</b> من <b className={s.num}>{trips.length}</b> رحلة في موعدها.
      </p>
      <div className={x.share}>
        <button type="button" className={x.btn} onClick={() => copy(report())}>
          نسخ كشف التأخير
        </button>
        <button type="button" className={x.btn} onClick={exportCsv}>
          تصدير CSV
        </button>
      </div>
      <div className={x.seg} role="group" aria-label="تصفية الرحلات">
        {FILTERS.map((f) => (
          <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
            {f.label}
          </button>
        ))}
      </div>
      {!shown.length && (
        <Empty
          title="لا رحلات بهذا التصنيف"
          action={
            <button type="button" className={x.btn} onClick={() => setFilter('all')}>
              عرض الكل
            </button>
          }
        />
      )}
      <ul className={x.list}>
        {shown.map((t) => (
          <li key={t.id} className={x.rowItem}>
            <Link to={href(t.id)} go={() => go(t.id)} className={x.tripLink}>
              <span>
                <strong>{RUN_LABEL[t.run]}</strong>
                <small>
                  {gDate(t.date, { weekday: 'long', day: 'numeric', month: 'long' })}
                  {notes[t.id] ? '، عليها ملاحظة' : ''}
                  {t.missed && `، لم يصعد ${firstName(kids.find((c) => c.id === t.missed))}`}
                </small>
              </span>
              <span className={isLate(t) ? x.lateText : x.onTime}>{offsetLabel(t.offset)}</span>
              <Icon name="chevL" size={18} />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function TripDetail({ family, absences, trip, note, onNote, backHref, goBack }: { family: Family; absences: Absence[]; trip?: PastTrip; note: string; onNote: (text: string) => void; backHref: string; goBack: () => void }) {
  const [text, setText] = useState('');
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const back = (
    <Link to={backHref} go={goBack} className={x.back}>
      <Icon name="arrowR" size={18} />
      كل الرحلات
    </Link>
  );
  if (!trip)
    return (
      <div className={x.page}>
        {back}
        <h1>رحلة غير موجودة</h1>
        <Empty title="لم نجد هذه الرحلة" hint="اختر رحلة من القائمة." />
      </div>
    );

  const order = trip.run === 'am' ? STOPS : [...STOPS].reverse();
  const send = (e: FormEvent) => {
    e.preventDefault();
    if (text.trim().length < 8) {
      setError('اكتب ملاحظة من 8 أحرف على الأقل.');
      return;
    }
    setError('');
    run(() => {
      onNote(text.trim());
      setEditing(false);
    });
  };
  const missed = family.kids.find((c) => c.id === trip.missed);
  const riders = family.kids.filter((c) => c !== missed && !absences.some((a) => a.child === c.id && a.date === trip.date && overlaps(a.scope, trip.run)));

  return (
    <div className={x.page}>
      {back}
      <h1>{RUN_LABEL[trip.run]}</h1>
      <p className={x.summary}>
        {longDate(trip.date)}. وصل {clockOf(trip.run, TRIP_MIN + trip.offset)}، {offsetLabel(trip.offset)}.{trip.note && ` ${trip.note}.`}
      </p>
      <StopStrip
        label="محطات الرحلة"
        skip={!riders.length && !missed}
        stops={order.map((st, i) => {
          const planned = minuteAt(st, trip.run);
          const late = i >= 2 ? trip.offset : 0;
          const mine = st.id === STOPS[HOME].id;
          const boards = trip.run === 'am' ? mine : st.id === 'school';
          const drops = trip.run === 'am' ? st.id === 'school' : mine;
          const lines: string[] = [];
          if ((boards || drops) && riders.length) lines.push(`${boards ? 'صعود' : 'نزول'} ${namesOf(riders)}`);
          if (boards && missed) lines.push(`لم ${missed.girl ? 'تصعد' : 'يصعد'} ${firstName(missed)}`);
          return {
            id: st.id,
            name: mine ? family.stop : st.name,
            mine,
            done: true,
            time: clockOf(trip.run, planned + late),
            planned: late ? clockOf(trip.run, planned) : undefined,
            notes: lines,
          };
        })}
      />
      {note && !editing ? (
        <div className={x.sent} role="status">
          <Icon name="check" />
          <span>
            <strong>ملاحظتك على الرحلة</strong>
            <small>{note}</small>
            <span className={x.share}>
              <button
                type="button"
                className={x.btn}
                onClick={() => {
                  setText(note);
                  setEditing(true);
                }}
              >
                تعديل
              </button>
              <button
                type="button"
                className={x.danger}
                onClick={() => {
                  setText('');
                  onNote('');
                }}
              >
                حذف
              </button>
            </span>
          </span>
        </div>
      ) : (
        <form className={x.form} onSubmit={send} noValidate>
          <label className={s.field}>
            <span>ملاحظة على الرحلة</span>
            <textarea className={s.input} rows={3} maxLength={200} value={text} onChange={(e) => setText(e.target.value)} aria-invalid={!!error} />
          </label>
          {error && <p className={x.error} role="alert">{error}</p>}
          <button type="submit" className={`${x.primary} ${x.wide}`} disabled={pending}>
            {pending ? 'يجري الحفظ...' : 'حفظ الملاحظة'}
          </button>
        </form>
      )}
    </div>
  );
}

function Contacts({ family, copy }: { family: Family; copy: (text: string) => void }) {
  const people = family.own ? [{ ...SUPERVISOR, name: '', hint: '', phone: family.supPhone }] : [DRIVER, { ...SUPERVISOR, phone: family.supPhone || SUPERVISOR.phone }];
  return (
    <div className={x.contacts}>
      {people.map((p) => (
        <div key={p.role} className={x.person}>
          <span>
            <strong>
              {p.role}
              {p.name && `: ${p.name}`}
            </strong>
            {p.hint && <small>{p.hint}</small>}
            <span className={s.num}>{p.phone || 'لم يضف رقم'}</span>
          </span>
          {p.phone && (
            <button type="button" className={x.iconBtn} onClick={() => copy(p.phone)} aria-label={`نسخ رقم ${p.role}`}>
              <Icon name="copy" />
            </button>
          )}
        </div>
      ))}
      <h4>نسخ للمشرفة</h4>
      {QUICK.map((q) => (
        <button key={q} type="button" className={`${x.btn} ${x.wide}`} onClick={() => copy(q)}>
          <Icon name="copy" size={16} />
          {q}
        </button>
      ))}
    </div>
  );
}

function Profile({ family, onSave }: { family: Family; onSave: (f: Family) => void }) {
  const [draft, setDraft] = useState(family);
  const [error, setError] = useState('');
  const setKid = (id: ChildId, patch: Partial<Child>) => setDraft((d) => ({ ...d, kids: d.kids.map((c) => (c.id === id ? { ...c, ...patch } : c)) }));
  const save = () => {
    const clean: Family = {
      ...draft,
      stop: draft.stop.trim(),
      bus: draft.bus.trim(),
      supPhone: draft.supPhone.trim(),
      kids: draft.kids.map((c) => ({ ...c, name: c.name.trim(), grade: c.grade.trim() })),
    };
    if (clean.kids.some((c) => !c.name || !c.grade) || !clean.stop || !clean.bus) return setError('أكمل الاسم والصف والموقف ورقم الحافلة.');
    if (clean.supPhone && !/^05\d{8}$/.test(clean.supPhone)) return setError('رقم الجوال 10 أرقام يبدأ بـ 05.');
    setError('');
    onSave(clean);
  };
  const field = (label: string, value: string, set: (v: string) => void, mode?: 'numeric' | 'tel') => (
    <label className={s.field}>
      <span>{label}</span>
      <input className={s.input} value={value} inputMode={mode} maxLength={60} onChange={(e) => set(e.target.value)} />
    </label>
  );
  return (
    <form
      className={x.form}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      {draft.kids.map((c, i) => (
        <fieldset key={c.id}>
          <legend>{`الطالب ${i + 1}`}</legend>
          {field('الاسم', c.name, (name) => setKid(c.id, { name }))}
          {field('الصف', c.grade, (grade) => setKid(c.id, { grade }))}
          <div className={x.pick} role="group" aria-label="الجنس">
            {[true, false].map((girl) => (
              <button key={String(girl)} type="button" aria-pressed={c.girl === girl} onClick={() => setKid(c.id, { girl })}>
                {girl ? 'بنت' : 'ولد'}
              </button>
            ))}
          </div>
        </fieldset>
      ))}
      {field('اسم الموقف', draft.stop, (stop) => setDraft((d) => ({ ...d, stop })))}
      {field('رقم الحافلة', draft.bus, (bus) => setDraft((d) => ({ ...d, bus })), 'numeric')}
      {field('جوال المشرفة (اختياري)', draft.supPhone, (supPhone) => setDraft((d) => ({ ...d, supPhone })), 'tel')}
      {error && <p className={x.error} role="alert">{error}</p>}
      <button type="submit" className={`${x.primary} ${x.wide}`}>
        حفظ
      </button>
    </form>
  );
}

const TITLES: Record<Page, string> = { live: 'الرحلة', events: 'الأحداث', absence: 'الغياب', trips: 'السابقة', trip: 'تفاصيل الرحلة' };

const TABS: { id: Page; icon: IconName }[] = [
  { id: 'live', icon: 'pin' },
  { id: 'events', icon: 'bell' },
  { id: 'absence', icon: 'calendar' },
  { id: 'trips', icon: 'clock' },
];

export default function Hafila() {
  const { page, param, go, href } = useRoute<Page>('hafila', PAGES, PAGES[0]);
  useTitle(`${TITLES[page]} | ${APP}`);
  const [toast, notify] = useToast();

  const [family, setFamily] = usePersisted<Family>('hafila:family', SAMPLE_FAMILY);
  const [absences, setAbsences] = usePersisted<Absence[]>('hafila:absences-v3', seedAbsences);
  const [events, setEvents] = usePersisted<Event[]>('hafila:events-v3', seedEvents);
  const [seen, setSeen] = usePersisted<number>('hafila:seen-v3', () => seedEvents().length);
  const [alertAt, setAlertAt] = usePersisted<number>('hafila:alert', 5);
  const [notes, setNotes] = usePersisted<Record<string, string>>('hafila:notes', {});

  const [run, setRun] = useState<Run>('am');
  const [m, setM] = useState(2);
  const [playing, setPlaying] = useState(true);
  const [sheet, setSheet] = useState<'contacts' | 'profile' | null>(null);
  const [undo, setUndo] = useState<Absence | null>(null);

  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), 6000);
    return () => clearTimeout(t);
  }, [undo]);

  /* no family on file yet: every page shows the setup form until it is filled in */
  const needsSetup = !family.stop || !family.bus || family.kids.some((c) => !c.name);
  const today = todayIso();
  const holiday = isWeekend(today);
  const absentKey = family.kids
    .filter((c) => absences.some((a) => a.child === c.id && a.date === today && overlaps(a.scope, run)))
    .map((c) => c.id)
    .join(',');
  const absent = absentKey ? absentKey.split(',') : [];
  const ended = m >= TRIP_MIN;

  useEffect(() => {
    if (!playing || ended || holiday) return;
    const step = reducedMotion() ? 1000 : 120;
    const t = setInterval(() => setM((v) => Math.min(TRIP_MIN, v + (SPEED * step) / 1000)), step);
    return () => clearInterval(t);
  }, [playing, ended, holiday]);

  /* boarding and drop events are logged once per day and run, as the bus reaches each stop */
  const mineReached = m >= minuteAt(STOPS[HOME], run);
  useEffect(() => {
    if (holiday || needsSetup) return;
    const due: ['board' | 'drop', number][] = [];
    if (run === 'am') {
      if (mineReached) due.push(['board', HOME]);
      if (ended) due.push(['drop', 4]);
    } else {
      due.push(['board', 4]);
      if (mineReached) due.push(['drop', HOME]);
    }
    const away = absentKey.split(',');
    const fresh: Event[] = due.flatMap(([kind, stop]) =>
      family.kids.filter((c) => !away.includes(c.id)).map((c) => ({
        id: `${today}:${run}:${kind}:${c.id}`,
        kind,
        child: c.id,
        date: today,
        time: clockOf(run, minuteAt(STOPS[stop], run)),
        text: eventText(kind, c, placeOf(stop, family.stop)),
      })),
    );
    setEvents((list) => {
      const add = fresh.filter((e) => !list.some((o) => o.id === e.id));
      return add.length ? [...add.reverse(), ...list] : list;
    });
  }, [run, mineReached, ended, absentKey, today, holiday, needsSetup, family, setEvents]);

  useEffect(() => {
    if (page === 'events') setSeen(events.length);
  }, [page, events.length, setSeen]);

  const pickRun = (r: Run) => {
    setRun(r);
    setM(r === 'am' ? 2 : 1);
    setPlaying(true);
  };

  const stamp = () => {
    const now = new Date();
    return timeLabel(now.getHours() * 60 + now.getMinutes());
  };

  const childName = (id: ChildId) => firstName(family.kids.find((c) => c.id === id));
  const logAbsence = (kind: 'absent' | 'cancel', a: Absence): Event => ({
    id: `${kind}:${a.id}`,
    kind,
    child: a.child,
    date: today,
    time: stamp(),
    text: `${kind === 'absent' ? 'غياب' : 'ألغي غياب'} ${childName(a.child)} يوم ${gDate(a.date)} (${scopeLabel(a.scope)})`,
  });

  const addAbsence = (items: Absence[]) => {
    setAbsences((list) => [...list, ...items]);
    setEvents((list) => [...items.map((a) => logAbsence('absent', a)), ...list]);
    notify('سجل الغياب');
  };

  const cancelAbsence = (a: Absence) => {
    setAbsences((list) => list.filter((o) => o.id !== a.id));
    setEvents((list) => [logAbsence('cancel', a), ...list.filter((e) => e.id !== `cancel:${a.id}`)]);
    setUndo(a);
  };

  const restoreAbsence = (a: Absence) => {
    setAbsences((list) => [...list, a]);
    setEvents((list) => list.filter((e) => e.id !== `cancel:${a.id}`));
    setUndo(null);
  };

  const copy = (text: string) => {
    const fail = () => notify('تعذر النسخ', 'err');
    if (!navigator.clipboard) return fail();
    navigator.clipboard.writeText(text).then(() => notify('تم النسخ'), fail);
  };

  const saveFamily = (next: Family) => {
    setFamily(next);
    setSheet(null);
    notify('حفظت البيانات');
  };

  /* drop the seeded family, log and past trips; a family and absences the visitor entered stay */
  useStartBlank(() => {
    const seededAbsences = new Set(seedAbsences().map((a) => a.id));
    const untouched = family.kids.every((c) => SAMPLE_FAMILY.kids.some((o) => o.id === c.id && o.name === c.name));
    setFamily(untouched ? { kids: family.kids.map((c) => ({ ...c, name: '', grade: '' })), stop: '', bus: '', supPhone: '', own: true } : { ...family, own: true });
    setAbsences((list) => list.filter((a) => !seededAbsences.has(a.id)));
    setEvents([]);
    setSeen(0);
    setNotes({});
    setUndo(null);
    setSheet(null);
  });

  const trips = family.own ? [] : pastTrips();
  /* `t-N` links are the older positional form */
  const trip = trips.find((t, i) => t.id === param || `t-${i + 1}` === param);
  const tab: Page = page === 'trip' ? 'trips' : page;
  const unread = Math.max(0, events.length - seen);

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      aside={
        <div className={x.aside}>
          <h2>{SCHOOL}</h2>
          <dl>
            <dt>الحافلة</dt>
            <dd>{family.bus || 'لم يحدد'}</dd>
            <dt>موقفكم</dt>
            <dd>{family.stop || 'لم يحدد'}</dd>
            <dt>{RUN_LABEL.am}</dt>
            <dd>{clockOf('am', 0)}</dd>
            <dt>{RUN_LABEL.pm}</dt>
            <dd>{clockOf('pm', 0)}</dd>
          </dl>
        </div>
      }
      tabs={
        <nav className={x.tabs} aria-label="أقسام التطبيق">
          {TABS.map((t) => (
            <Link key={t.id} to={href(t.id)} go={() => go(t.id)} current={tab === t.id} className={x.tab}>
              <span className={x.tabIcon}>
                <Icon name={t.icon} size={22} />
                {t.id === 'events' && page !== 'events' && !!unread && <span className={x.badge}>{unread}</span>}
              </span>
              <span>{TITLES[t.id]}</span>
            </Link>
          ))}
        </nav>
      }
      overlay={
        <>
          {sheet === 'contacts' && (
            <Sheet title="السائق والمشرفة" onClose={() => setSheet(null)}>
              <Contacts family={family} copy={copy} />
            </Sheet>
          )}
          {sheet === 'profile' && (
            <Sheet title="بيانات أبنائي" onClose={() => setSheet(null)}>
              <Profile family={family} onSave={saveFamily} />
            </Sheet>
          )}
          {undo && (
            <div className={x.undo} role="status">
              <span>ألغي غياب {childName(undo.child)}</span>
              <button type="button" onClick={() => restoreAbsence(undo)}>
                تراجع
              </button>
            </div>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      {needsSetup && (
        <div className={x.page}>
          <section>
            <h2>أضف بيانات أبنائك</h2>
            <Profile family={family} onSave={saveFamily} />
          </section>
        </div>
      )}
      {!needsSetup && page === 'live' && (
        <Live
          family={family}
          holiday={holiday}
          run={run}
          m={m}
          playing={playing}
          absent={absent}
          alertAt={alertAt}
          setRun={pickRun}
          toggle={() => setPlaying((v) => !v)}
          restart={() => {
            setM(0);
            setPlaying(true);
          }}
          setAlertAt={setAlertAt}
          openContacts={() => setSheet('contacts')}
          openProfile={() => setSheet('profile')}
          absenceHref={href('absence')}
          goAbsence={() => go('absence')}
        />
      )}
      {!needsSetup && page === 'events' && <Events kids={family.kids} events={events} liveHref={href('live')} goLive={() => go('live')} />}
      {!needsSetup && page === 'absence' && <AbsencePage list={absences} onAdd={addAbsence} onCancel={cancelAbsence} family={family} boarded={(c, r) => events.some((e) => e.id === `${today}:${r}:board:${c}`)} copy={copy} />}
      {!needsSetup && page === 'trips' && <Trips kids={family.kids} copy={copy} trips={trips} notes={notes} href={(id) => href('trip', id)} go={(id) => go('trip', id)} />}
      {!needsSetup && page === 'trip' && (
        <TripDetail
          key={param}
          family={family}
          absences={absences}
          trip={trip}
          note={trip ? (notes[trip.id] ?? '') : ''}
          onNote={(text) => {
            if (!trip) return;
            setNotes((n) => ({ ...n, [trip.id]: text }));
            notify(text ? 'حفظت الملاحظة' : 'حذفت الملاحظة');
          }}
          backHref={href('trips')}
          goBack={() => go('trips')}
        />
      )}
    </PhoneStage>
  );
}
