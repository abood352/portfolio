import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/500.css';
import '@fontsource/tajawal/700.css';
import '@fontsource/reem-kufi/700.css';
import { useEffect, useState, type FormEvent } from 'react';
import x from './hafila.module.css';
import { Empty, PhoneStage, Sheet, TabBar, arCount, gDate, timeLabel, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';

const PAGES = ['live', 'events', 'absence', 'trips', 'trip'] as const;
type Page = (typeof PAGES)[number];
type Run = 'am' | 'pm';
type ChildId = 'layan' | 'turki';

const APP = 'حافلة';
const TRIP_MIN = 20;
/* simulated minutes per real second: one trip plays in about a minute */
const SPEED = 1 / 3;

const CHILDREN: { id: ChildId; name: string; grade: string; girl: boolean }[] = [
  { id: 'layan', name: 'ليان', grade: 'الصف الرابع', girl: true },
  { id: 'turki', name: 'تركي', grade: 'الصف الأول', girl: false },
];
const childOf = (id: ChildId) => CHILDREN.find((c) => c.id === id) ?? CHILDREN[0];

const RUN_LABEL: Record<Run, string> = { am: 'رحلة الصباح', pm: 'رحلة العودة' };
const RUN_START: Record<Run, number> = { am: 6 * 60 + 30, pm: 13 * 60 + 30 };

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
  { id: 'narjis', name: 'حديقة النرجس', short: 'النرجس', at: [150, 44], minute: 5, label: [150, 24] },
  { id: 'home', name: 'شارع الريحان', short: 'موقفكم', at: [186, 132], minute: 11, label: [186, 108] },
  { id: 'ghadeer', name: 'دوار الغدير', short: 'الغدير', at: [316, 188], minute: 15, label: [270, 193] },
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

/** trip ids are positional, so notes are keyed by the trip itself */
const noteKey = (t: PastTrip) => `${t.date}:${t.run}`;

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
interface Message {
  id: string;
  text: string;
  time: string;
}

const SCOPES: { id: Scope; label: string }[] = [
  { id: 'both', label: 'الرحلتان' },
  { id: 'am', label: 'الصباح فقط' },
  { id: 'pm', label: 'العودة فقط' },
];
const scopeLabel = (v: Scope) => SCOPES.find((o) => o.id === v)?.label ?? '';
const REASONS = ['وعكة صحية', 'موعد مراجعة', 'سفر عائلي', 'سأوصلهم بنفسي', 'سبب آخر'];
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
  delay: number;
  note: string;
}

const DELAYS: Record<number, [number, string]> = {
  2: [6, 'ازدحام عند دوار الغدير'],
  5: [9, 'تحويلة مؤقتة بسبب أعمال الطريق'],
  9: [4, 'تأخر صعود أحد الطلاب'],
};

function pastTrips(): PastTrip[] {
  const out: PastTrip[] = [];
  let day = todayIso();
  for (let i = 0; i < 6; i++) {
    day = nextSchoolDay(day, -1);
    for (const run of ['pm', 'am'] as const) {
      const n = out.length;
      out.push({ id: `t-${n + 1}`, date: day, run, delay: DELAYS[n]?.[0] ?? 0, note: DELAYS[n]?.[1] ?? '' });
    }
  }
  return out;
}

const eventText = (kind: Kind, child: ChildId, place: string) => {
  const { name, girl } = childOf(child);
  if (kind === 'board') return `${girl ? 'صعدت' : 'صعد'} ${name} إلى الحافلة عند ${place}`;
  if (kind === 'drop') return `${girl ? 'نزلت' : 'نزل'} ${name} من الحافلة عند ${place}`;
  return place;
};

function seedEvents(): Event[] {
  const day = nextSchoolDay(todayIso(), -1);
  const rows: [Kind, Run, number][] = [
    ['drop', 'pm', HOME],
    ['board', 'pm', 4],
    ['drop', 'am', 4],
    ['board', 'am', HOME],
  ];
  return rows.flatMap(([kind, run, stop]) =>
    CHILDREN.map((c) => ({
      id: `${day}:${run}:${kind}:${c.id}`,
      kind,
      child: c.id,
      date: day,
      time: clockOf(run, minuteAt(STOPS[stop], run)),
      text: eventText(kind, c.id, STOPS[stop].name),
    })),
  );
}

const PEOPLE = [
  { role: 'السائق', name: 'سعود المطيري', phone: '0551230147', hint: 'يقود الحافلة 14 منذ بداية العام' },
  { role: 'المشرفة', name: 'نورة القحطاني', phone: '0549870263', hint: 'ترافق الطلاب في الرحلتين' },
];
const QUICK = ['سنتأخر دقيقتين عند الموقف', 'نسي أحد الأبناء حقيبته في الحافلة', 'سيستلم الأبناء قريب من العائلة'];

const EVENT_ICON: Record<Kind, IconName> = { board: 'arrowL', drop: 'check', absent: 'calendar', cancel: 'refresh' };
const EVENT_TAG: Record<Kind, string> = { board: 'صعود', drop: 'نزول', absent: 'غياب', cancel: 'إلغاء غياب' };

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ───────── small pieces ───────── */
function BusGlyph() {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="4" y="4" width="16" height="13" rx="3" />
      <path d="M4 11h16M9 4v7M15 4v7M7 17v2M17 17v2M7.5 14h.01M16.5 14h.01" />
    </svg>
  );
}

function RouteMap({ run, m, skip }: { run: Run; m: number; skip: boolean }) {
  const bus = busAt(m, run);
  return (
    <svg className={x.map} viewBox="0 0 360 280" role="img" aria-label={`خط سير الحافلة 14 في ${RUN_LABEL[run]}، مضى ${Math.floor(m)} من ${TRIP_MIN} دقيقة`}>
      <polyline className={x.roadEdge} points={ROAD} />
      <polyline className={x.road} points={ROAD} />
      <polyline className={x.lane} points={ROAD} />
      {STOPS.map((stop, i) => {
        const done = m >= minuteAt(stop, run);
        const mine = i === HOME;
        return (
          <g key={stop.id}>
            {mine && !skip && !done && <circle className={x.pulse} cx={stop.at[0]} cy={stop.at[1]} r="15" />}
            <circle className={`${x.dot} ${done ? x.dotDone : ''} ${mine ? x.dotMine : ''}`} cx={stop.at[0]} cy={stop.at[1]} r={mine ? 10 : 7} />
            {mine && skip && <path className={x.cross} d={`M${stop.at[0] - 5} ${stop.at[1] - 5}l10 10m0-10l-10 10`} />}
            <text className={`${x.label} ${mine ? x.labelMine : ''}`} x={stop.label[0]} y={stop.label[1]}>
              {mine && skip ? 'تجاوز موقفكم' : stop.short}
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

function Live({ run, m, playing, absent, alertAt, setRun, toggle, restart, setAlertAt, openContacts, absenceHref, goAbsence }: LiveProps) {
  const present = CHILDREN.filter((c) => !absent.includes(c.id));
  const none = present.length === 0;
  const mineAt = minuteAt(STOPS[HOME], run);
  const toMine = Math.ceil(mineAt - m);
  const toEnd = Math.ceil(TRIP_MIN - m);
  const ended = m >= TRIP_MIN;
  const passed = m >= mineAt;
  const next = STOPS.filter((st) => minuteAt(st, run) > m).sort((a, b) => minuteAt(a, run) - minuteAt(b, run))[0];

  let big: string;
  let line: string;
  if (none) {
    big = 'لن تتوقف';
    line = 'سجلتم غياب الأبناء، فتمر الحافلة دون توقف عند موقفكم.';
  } else if (ended) {
    big = 'وصلت';
    line = run === 'am' ? `انتهت الرحلة ووصل الأبناء إلى المدرسة ${clockOf(run, TRIP_MIN)}` : 'انتهت رحلة العودة.';
  } else if (!passed) {
    big = minutes(toMine);
    line = `${run === 'am' ? 'حتى تصل الحافلة إلى موقفكم' : 'حتى النزول عند موقفكم'}، الساعة ${clockOf(run, mineAt)}`;
  } else if (run === 'am') {
    big = minutes(toEnd);
    line = `في الطريق إلى المدرسة، الوصول ${clockOf(run, TRIP_MIN)}`;
  } else {
    big = 'نزلوا';
    line = `غادر الأبناء الحافلة عند موقفكم ${clockOf(run, mineAt)}`;
  }
  const near = !none && !passed && toMine <= alertAt;

  return (
    <>
      <div className={x.hero}>
        <div className={x.heroTop}>
          <span className={x.plate}>
            <BusGlyph />
            <h1>
              حافلة <span className={s.num}>14</span>
            </h1>
          </span>
          <button type="button" className={x.iconBtn} onClick={openContacts} aria-label="التواصل مع السائق والمشرفة">
            <Icon name="phone" />
          </button>
        </div>
        <strong className={x.eta}>{big}</strong>
        <p>{line}</p>
      </div>

      <div className={x.body}>
        <div className={s.segmented} role="group" aria-label="اختيار الرحلة">
          {(['am', 'pm'] as const).map((r) => (
            <button key={r} type="button" aria-pressed={run === r} onClick={() => setRun(r)}>
              {RUN_LABEL[r]}
            </button>
          ))}
        </div>

        {near && (
          <div className={x.near} role="status">
            <Icon name="bell" />
            <span>الحافلة قريبة، جهزوا {present.length === 2 ? 'ليان وتركي' : present[0].name}.</span>
          </div>
        )}

        <div className={x.mapCard}>
          <RouteMap run={run} m={m} skip={none} />
          <div className={x.controls}>
            <span className={x.next}>{ended || !next ? 'انتهى الخط' : `المحطة التالية: ${next.name}`}</span>
            <button type="button" className={x.iconBtn} onClick={ended ? restart : toggle} aria-label={ended ? 'إعادة الرحلة' : playing ? 'إيقاف المحاكاة مؤقتا' : 'متابعة المحاكاة'}>
              <Icon name={ended ? 'refresh' : playing ? 'pause' : 'play'} />
            </button>
            {!ended && (
              <button type="button" className={x.iconBtn} onClick={restart} aria-label="البدء من أول الخط">
                <Icon name="refresh" />
              </button>
            )}
          </div>
          <p className={x.simNote}>محاكاة تجريبية: تمر الرحلة كاملة في دقيقة تقريبا.</p>
        </div>

        <ul className={x.kids}>
          {CHILDREN.map((c) => {
            const away = absent.includes(c.id);
            const onBoard = !away && (run === 'am' ? m >= mineAt && !ended : m > 0 && !passed);
            const state = away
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
                <span className={x.face} aria-hidden="true">{c.name[0]}</span>
                <span>
                  <strong>{c.name}</strong>
                  <small>{c.grade}</small>
                </span>
                <span className={`${x.state} ${away ? x.stateOff : onBoard ? x.stateOn : ''}`}>{state}</span>
              </li>
            );
          })}
        </ul>

        <div className={x.alertRow}>
          <span id="hf-alert">نبهني قبل الوصول بالدقائق</span>
          <div className={s.segmented} role="group" aria-labelledby="hf-alert">
            {[3, 5, 8].map((n) => (
              <button key={n} type="button" aria-pressed={alertAt === n} onClick={() => setAlertAt(n)}>
                <span className={s.num}>{n}</span>
              </button>
            ))}
          </div>
        </div>

        <Link to={absenceHref} go={goAbsence} className={x.cta}>
          <Icon name="calendar" />
          <span>أبلغ عن غياب يوم</span>
          <Icon name="chevL" />
        </Link>
      </div>
    </>
  );
}

function Events({ events, liveHref, goLive }: { events: Event[]; liveHref: string; goLive: () => void }) {
  const [who, setWho] = useState<ChildId | 'all'>('all');
  const shown = events.filter((e) => who === 'all' || e.child === who);
  const days = [...new Set(shown.map((e) => e.date))].sort().reverse();
  return (
    <div className={x.page}>
      <h1>سجل الأحداث</h1>
      <div className={s.segmented} role="group" aria-label="تصفية حسب الابن">
        <button type="button" aria-pressed={who === 'all'} onClick={() => setWho('all')}>
          الجميع
        </button>
        {CHILDREN.map((c) => (
          <button key={c.id} type="button" aria-pressed={who === c.id} onClick={() => setWho(c.id)}>
            {c.name}
          </button>
        ))}
      </div>
      {!shown.length && (
        <Empty
          icon="bell"
          title="لا أحداث بعد"
          hint="تظهر هنا أوقات الصعود والنزول أثناء الرحلة."
          action={
            <Link to={liveHref} go={goLive} className={s.btn}>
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
                <li key={e.id} className={x[e.kind]}>
                  <span className={x.feedIcon}>
                    <Icon name={EVENT_ICON[e.kind]} size={16} />
                  </span>
                  <span>
                    <strong>{e.text}</strong>
                    <small>
                      {EVENT_TAG[e.kind]}، {e.time}
                    </small>
                  </span>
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
  onAskCancel: (a: Absence) => void;
}

function AbsencePage({ list, onAdd, onAskCancel }: AbsenceProps) {
  const today = todayIso();
  const [kids, setKids] = useState<ChildId[]>([]);
  const [date, setDate] = useState(() => nextSchoolDay(today));
  const [scope, setScope] = useState<Scope>('both');
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  // The native date field follows the browser locale, so Latin digits are drawn over it until the user types.
  const [typing, setTyping] = useState(false);

  const clash = kids.find((k) => list.some((a) => a.child === k && a.date === date && overlaps(a.scope, scope)));
  const errors = {
    kids: !kids.length ? 'اختر ابنا واحدا على الأقل.' : '',
    date: !date
      ? 'حدد تاريخ الغياب.'
      : date < today
        ? 'لا يمكن تسجيل غياب ليوم مضى.'
        : isWeekend(date)
          ? 'هذا يوم إجازة أسبوعية، اختر يوما دراسيا.'
          : clash
            ? `سبق تسجيل غياب ${childOf(clash).name} في هذا اليوم.`
            : '',
    reason: !reason ? 'اختر سبب الغياب.' : '',
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (errors.kids || errors.date || errors.reason) return;
    run(() => {
      onAdd(kids.map((child) => ({ id: uid(), child, date, scope, reason, note: note.trim() })));
      setKids([]);
      setReason('');
      setNote('');
      setTried(false);
    });
  };

  const upcoming = list.filter((a) => a.date >= today).sort((a, b) => a.date.localeCompare(b.date));

  return (
    <div className={x.page}>
      <h1>الإبلاغ عن غياب</h1>
      <form className={x.form} onSubmit={submit} noValidate>
        <fieldset>
          <legend>من سيغيب؟</legend>
          <div className={x.pick}>
            {CHILDREN.map((c) => {
              const on = kids.includes(c.id);
              return (
                <button key={c.id} type="button" aria-pressed={on} onClick={() => setKids(on ? kids.filter((k) => k !== c.id) : [...kids, c.id])}>
                  <Icon name={on ? 'check' : 'plus'} size={18} />
                  {c.name}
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
        <button type="submit" className={`${s.btnPrimary} ${x.wide}`} disabled={pending}>
          {pending ? 'يجري التسجيل...' : 'تسجيل الغياب'}
        </button>
      </form>

      <h2>الغياب القادم</h2>
      {!upcoming.length && <Empty icon="calendar" title="لا يوجد غياب مسجل" hint="كل الرحلات القادمة على جدولها." />}
      <ul className={x.list}>
        {upcoming.map((a) => (
          <li key={a.id}>
            <span>
              <strong>
                {childOf(a.child).name}، {gDate(a.date, { weekday: 'long', day: 'numeric', month: 'long' })}
              </strong>
              <small>
                {scopeLabel(a.scope)}، {a.reason}
                {a.note && `، ${a.note}`}
              </small>
            </span>
            <button type="button" className={`${s.btnDanger} ${x.tall}`} onClick={() => onAskCancel(a)}>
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

function Trips({ trips, notes, href, go }: { trips: PastTrip[]; notes: Record<string, string>; href: (id: string) => string; go: (id: string) => void }) {
  const [filter, setFilter] = useState<TripFilter>('all');
  const shown = trips.filter((t) => filter === 'all' || (filter === 'late' ? t.delay > 0 : t.run === filter));
  const onTime = trips.filter((t) => !t.delay).length;
  return (
    <div className={x.page}>
      <h1>الرحلات السابقة</h1>
      <p className={x.summary}>
        وصلت <b className={s.num}>{onTime}</b> من <b className={s.num}>{trips.length}</b> رحلة في موعدها.
      </p>
      <div className={x.punct} role="img" aria-label={`تأخر ${trips.length - onTime} من آخر ${trips.length} رحلة`}>
        {[...trips].reverse().map((t) => (
          <i key={t.id} className={t.delay ? x.late : ''} style={{ height: `${14 + t.delay * 3}px` }} />
        ))}
      </div>
      <div className={s.segmented} role="group" aria-label="تصفية الرحلات">
        {FILTERS.map((f) => (
          <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
            {f.label}
          </button>
        ))}
      </div>
      {!shown.length && (
        <Empty
          icon="clock"
          title="لا رحلات بهذا التصنيف"
          action={
            <button type="button" className={s.btn} onClick={() => setFilter('all')}>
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
                  {notes[noteKey(t)] ? '، أرسلت ملاحظة' : ''}
                </small>
              </span>
              <span className={`${x.state} ${t.delay ? x.stateOff : x.stateOn}`}>{t.delay ? `تأخر ${minutes(t.delay)}` : 'في الموعد'}</span>
              <Icon name="chevL" size={18} />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function TripDetail({ trip, note, onNote, backHref, goBack }: { trip?: PastTrip; note: string; onNote: (text: string) => void; backHref: string; goBack: () => void }) {
  const [text, setText] = useState('');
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
        <Empty icon="alert" title="لم نجد هذه الرحلة" hint="ربما تغير الرابط. اختر رحلة من القائمة." />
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
    run(() => onNote(text.trim()));
  };

  return (
    <div className={x.page}>
      {back}
      <h1>{RUN_LABEL[trip.run]}</h1>
      <p className={x.summary}>
        {gDate(trip.date, { weekday: 'long', day: 'numeric', month: 'long' })}. {trip.delay ? `تأخر ${minutes(trip.delay)}: ${trip.note}.` : 'سارت الرحلة في موعدها.'}
      </p>
      <ol className={x.timeline}>
        {order.map((st, i) => {
          const planned = minuteAt(st, trip.run);
          const late = i >= 2 ? trip.delay : 0;
          const mine = st.id === STOPS[HOME].id;
          const boards = trip.run === 'am' ? mine : st.id === 'school';
          const drops = trip.run === 'am' ? st.id === 'school' : mine;
          return (
            <li key={st.id} className={mine ? x.mine : ''}>
              <span>
                <strong>{st.name}</strong>
                {(boards || drops) && <small>{boards ? 'صعود ليان وتركي' : 'نزول ليان وتركي'}</small>}
              </span>
              <span className={x.times}>
                <b>{clockOf(trip.run, planned + late)}</b>
                {!!late && <small>المقرر {clockOf(trip.run, planned)}</small>}
              </span>
            </li>
          );
        })}
      </ol>
      {note ? (
        <div className={x.sent} role="status">
          <Icon name="check" />
          <span>
            <strong>ملاحظتك محفوظة لهذه الرحلة</strong>
            <small>{note}</small>
          </span>
        </div>
      ) : (
        <form className={x.form} onSubmit={send} noValidate>
          <label className={s.field}>
            <span>ملاحظة على الرحلة</span>
            <textarea className={s.input} rows={3} maxLength={200} value={text} onChange={(e) => setText(e.target.value)} aria-invalid={!!error} />
          </label>
          {error && <p className={x.error} role="alert">{error}</p>}
          <button type="submit" className={`${s.btnPrimary} ${x.wide}`} disabled={pending}>
            {pending ? 'يجري الإرسال...' : 'إرسال الملاحظة'}
          </button>
        </form>
      )}
    </div>
  );
}

function Contacts({ messages, onSend, onCopy }: { messages: Message[]; onSend: (text: string) => void; onCopy: (phone: string) => void }) {
  const [pending, run] = usePending();
  return (
    <div className={x.contacts}>
      {PEOPLE.map((p) => (
        <div key={p.phone} className={x.person}>
          <span>
            <strong>
              {p.role}: {p.name}
            </strong>
            <small>{p.hint}</small>
            <span className={s.num}>{p.phone}</span>
          </span>
          <button type="button" className={x.iconBtn} onClick={() => onCopy(p.phone)} aria-label={`نسخ رقم ${p.role}`}>
            <Icon name="copy" />
          </button>
        </div>
      ))}
      <h4>رسالة سريعة للمشرفة</h4>
      {QUICK.map((q) => (
        <button key={q} type="button" className={`${s.btn} ${x.wide}`} disabled={pending} onClick={() => run(() => onSend(q))}>
          <Icon name="send" size={16} />
          {q}
        </button>
      ))}
      {messages.length ? (
        <ul className={x.sentList} aria-label="الرسائل المرسلة">
          {messages.map((msg) => (
            <li key={msg.id}>
              <span>{msg.text}</span>
              <small>{msg.time}</small>
            </li>
          ))}
        </ul>
      ) : (
        <p className={x.summary}>لم ترسل أي رسالة بعد.</p>
      )}
    </div>
  );
}

const TITLES: Record<Page, string> = { live: 'الرحلة الآن', events: 'الأحداث', absence: 'الغياب', trips: 'الرحلات', trip: 'تفاصيل الرحلة' };

export default function Hafila() {
  const { page, param, go, href } = useRoute<Page>('hafila', PAGES, PAGES[0]);
  useTitle(`${TITLES[page]} — ${APP}`);
  const [toast, notify] = useToast();

  const [absences, setAbsences] = usePersisted<Absence[]>('hafila:absences', []);
  const [events, setEvents] = usePersisted<Event[]>('hafila:events', seedEvents);
  const [seen, setSeen] = usePersisted<number>('hafila:seen', () => seedEvents().length);
  const [alertAt, setAlertAt] = usePersisted<number>('hafila:alert', 5);
  const [messages, setMessages] = usePersisted<Message[]>('hafila:messages', []);
  const [notes, setNotes] = usePersisted<Record<string, string>>('hafila:notes', {});

  const [run, setRun] = useState<Run>('am');
  const [m, setM] = useState(2);
  const [playing, setPlaying] = useState(true);
  const [contacts, setContacts] = useState(false);
  const [cancelling, setCancelling] = useState<Absence | null>(null);

  const today = todayIso();
  const absentKey = CHILDREN.filter((c) => absences.some((a) => a.child === c.id && a.date === today && overlaps(a.scope, run)))
    .map((c) => c.id)
    .join(',');
  const absent = (absentKey ? absentKey.split(',') : []) as ChildId[];
  const ended = m >= TRIP_MIN;

  useEffect(() => {
    if (!playing || ended) return;
    const step = reducedMotion() ? 1000 : 120;
    const t = setInterval(() => setM((v) => Math.min(TRIP_MIN, v + (SPEED * step) / 1000)), step);
    return () => clearInterval(t);
  }, [playing, ended]);

  /* boarding and drop events are logged once per day and run, as the bus reaches each stop */
  const mineReached = m >= minuteAt(STOPS[HOME], run);
  useEffect(() => {
    const due: [Kind, number][] = [];
    if (run === 'am') {
      if (mineReached) due.push(['board', HOME]);
      if (ended) due.push(['drop', 4]);
    } else {
      due.push(['board', 4]);
      if (mineReached) due.push(['drop', HOME]);
    }
    const away = absentKey.split(',');
    const fresh: Event[] = due.flatMap(([kind, stop]) =>
      CHILDREN.filter((c) => !away.includes(c.id)).map((c) => ({
        id: `${today}:${run}:${kind}:${c.id}`,
        kind,
        child: c.id,
        date: today,
        time: clockOf(run, minuteAt(STOPS[stop], run)),
        text: eventText(kind, c.id, STOPS[stop].name),
      })),
    );
    setEvents((list) => {
      const add = fresh.filter((e) => !list.some((o) => o.id === e.id));
      return add.length ? [...add.reverse(), ...list] : list;
    });
  }, [run, mineReached, ended, absentKey, today, setEvents]);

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

  const addAbsence = (items: Absence[]) => {
    setAbsences((list) => [...list, ...items]);
    const logs: Event[] = items.map((a) => ({
      id: `absent:${a.id}`,
      kind: 'absent',
      child: a.child,
      date: today,
      time: stamp(),
      text: `سجل غياب ${childOf(a.child).name} ليوم ${gDate(a.date)} (${scopeLabel(a.scope)})`,
    }));
    setEvents((list) => [...logs, ...list]);
    notify('سجل الغياب وأضيف إلى السجل');
  };

  const cancelAbsence = (a: Absence) => {
    setAbsences((list) => list.filter((o) => o.id !== a.id));
    setEvents((list) => [
      { id: `cancel:${a.id}`, kind: 'cancel', child: a.child, date: today, time: stamp(), text: `ألغي غياب ${childOf(a.child).name} ليوم ${gDate(a.date)}` },
      ...list,
    ]);
    setCancelling(null);
    notify('ألغي الغياب');
  };

  const copy = (phone: string) => {
    if (!navigator.clipboard) {
      notify('تعذر النسخ، انقل الرقم يدويا', 'err');
      return;
    }
    navigator.clipboard.writeText(phone).then(
      () => notify('نسخ الرقم'),
      () => notify('تعذر النسخ، انقل الرقم يدويا', 'err'),
    );
  };

  const trips = pastTrips();
  const trip = trips.find((t) => t.id === param);
  const tab: Page = page === 'trip' ? 'trips' : page;
  const unread = Math.max(0, events.length - seen);

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      aside={
        <div className={x.aside}>
          <span className={x.asideBus}>
            <BusGlyph />
          </span>
          <h2>حافلة</h2>
          <p>تابع حافلة أبنائك محطة بمحطة، واعرف متى تخرجون إلى الموقف.</p>
        </div>
      }
      tabs={
        <TabBar<Page>
          current={tab}
          href={(p) => href(p)}
          go={(p) => go(p)}
          items={[
            { id: 'live', label: 'الرحلة', icon: 'pin' },
            { id: 'events', label: 'الأحداث', icon: 'bell', count: page === 'events' ? 0 : unread },
            { id: 'absence', label: 'الغياب', icon: 'calendar' },
            { id: 'trips', label: 'السابقة', icon: 'clock' },
          ]}
        />
      }
      overlay={
        <>
          {contacts && (
            <Sheet title="السائق والمشرفة" onClose={() => setContacts(false)}>
              <Contacts
                messages={messages}
                onCopy={copy}
                onSend={(text) => {
                  setMessages((list) => [{ id: uid(), text, time: stamp() }, ...list].slice(0, 5));
                  notify('أرسلت الرسالة (محاكاة)');
                }}
              />
            </Sheet>
          )}
          {cancelling && (
            <Dialog title="إلغاء الغياب" onClose={() => setCancelling(null)}>
              <p>
                سيعود {childOf(cancelling.child).name} إلى قائمة رحلة {gDate(cancelling.date)}. هل تريد المتابعة؟
              </p>
              <div className={x.dialogRow}>
                <button type="button" className={`${s.btn} ${x.tall}`} onClick={() => setCancelling(null)}>
                  إبقاء الغياب
                </button>
                <button type="button" className={`${s.btnPrimary} ${x.tall}`} onClick={() => cancelAbsence(cancelling)}>
                  إلغاء الغياب
                </button>
              </div>
            </Dialog>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      {page === 'live' && (
        <Live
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
          openContacts={() => setContacts(true)}
          absenceHref={href('absence')}
          goAbsence={() => go('absence')}
        />
      )}
      {page === 'events' && <Events events={events} liveHref={href('live')} goLive={() => go('live')} />}
      {page === 'absence' && <AbsencePage list={absences} onAdd={addAbsence} onAskCancel={setCancelling} />}
      {page === 'trips' && <Trips trips={trips} notes={notes} href={(id) => href('trip', id)} go={(id) => go('trip', id)} />}
      {page === 'trip' && (
        <TripDetail
          key={param}
          trip={trip}
          note={trip ? (notes[noteKey(trip)] ?? '') : ''}
          onNote={(text) => {
            if (!trip) return;
            setNotes((n) => ({ ...n, [noteKey(trip)]: text }));
            notify('حفظت ملاحظتك');
          }}
          backHref={href('trips')}
          goBack={() => go('trips')}
        />
      )}
    </PhoneStage>
  );
}
