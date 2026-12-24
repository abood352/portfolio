import '@fontsource/rubik/500.css';
import '@fontsource/rubik/700.css';
import '@fontsource/almarai/400.css';
import '@fontsource/almarai/700.css';
import { useEffect, useState, type CSSProperties, type FormEvent } from 'react';
import x from './jura.module.css';
import { PhoneStage, Sheet, arCount, gDate, timeLabel, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, daysBetween, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Link, Toast } from '../ui';

const PAGES = ['today', 'box', 'meds', 'med', 'add', 'log'] as const;
type Page = (typeof PAGES)[number];

/* ───────── types and seed ───────── */
type Shape = 'round' | 'capsule' | 'oval' | 'square';
type Color = 'blue' | 'amber' | 'coral' | 'mint' | 'rose' | 'white';
interface Profile {
  id: string;
  name: string;
  relation: string;
}
interface Med {
  id: string;
  pid: string;
  name: string;
  per: number;
  unit: string;
  times: number[];
  days: number[];
  shape: Shape;
  color: Color;
  stock: number;
  note: string;
  start: string;
  /** minute of the start day the medicine was added; earlier times that day do not count */
  from?: number;
}
interface Entry {
  status: 'taken' | 'skipped' | 'snoozed';
  /** minute of day it was recorded; unknown when a past day is filled in later */
  at?: number;
  until?: number;
  /** quantity deducted from stock, so undo restores exactly that */
  qty?: number;
}
type Logs = Record<string, Entry>;
type State = 'taken' | 'skipped' | 'snoozed' | 'due' | 'late' | 'missed' | 'upcoming';
interface Dose {
  key: string;
  med: Med;
  iso: string;
  time: number;
  state: State;
  until?: number;
  at?: number;
}

const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
const DAY_SHORT = ['أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];
const PERIODS = [
  { label: 'صباح', from: 0 },
  { label: 'ظهر', from: 11 * 60 },
  { label: 'مساء', from: 15 * 60 },
  { label: 'ليل', from: 20 * 60 },
];
const SHAPES: { id: Shape; label: string }[] = [
  { id: 'round', label: 'دائرية' },
  { id: 'capsule', label: 'كبسولة' },
  { id: 'oval', label: 'بيضاوية' },
  { id: 'square', label: 'مربعة' },
];
const COLORS: { id: Color; label: string; hex: string }[] = [
  { id: 'blue', label: 'أزرق', hex: '#1565c0' },
  { id: 'amber', label: 'أصفر', hex: '#ffca28' },
  { id: 'coral', label: 'مرجاني', hex: '#ef6a5b' },
  { id: 'mint', label: 'أخضر', hex: '#39b58a' },
  { id: 'rose', label: 'وردي', hex: '#d98a9b' },
  { id: 'white', label: 'أبيض', hex: '#f4f6fa' },
];
const UNITS = ['حبة', 'كبسولة', 'قرص مضغ'];
const hexOf = (c: Color) => COLORS.find((k) => k.id === c)?.hex ?? '#1565c0';
const STATE_LABEL: Record<State, string> = {
  taken: 'أُخذت',
  skipped: 'تخطي',
  snoozed: 'مؤجلة',
  due: 'حان وقتها',
  late: 'متأخرة',
  missed: 'فاتت',
  upcoming: 'لاحقاً',
};

const SEED_PROFILES: Profile[] = [
  { id: 'me', name: 'عبدالعزيز الشهري', relation: 'أنا' },
  { id: 'mom', name: 'نورة القحطاني', relation: 'والدتي' },
  { id: 'kid', name: 'جود', relation: 'ابنتي' },
];

function seedMeds(): Med[] {
  const older = addDays(todayIso(), -34);
  const recent = addDays(todayIso(), -19);
  const newest = addDays(todayIso(), -6);
  return [
    { id: 'm-press', pid: 'me', name: 'أملوديبين 5 ملغ', per: 1, unit: 'حبة', times: [480], days: ALL_DAYS, shape: 'round', color: 'blue', stock: 9, note: 'بعد الفطور', start: older },
    { id: 'm-vitd', pid: 'me', name: 'فيتامين د3 50,000 وحدة', per: 1, unit: 'كبسولة', times: [780], days: [4], shape: 'capsule', color: 'amber', stock: 3, note: '', start: older },
    { id: 'm-mag', pid: 'me', name: 'ميتفورمين 500 ملغ', per: 1, unit: 'حبة', times: [450, 1170], days: ALL_DAYS, shape: 'oval', color: 'white', stock: 47, note: 'مع الأكل', start: recent },
    { id: 'm-levo', pid: 'mom', name: 'ليفوثيروكسين 50 مكغ', per: 1, unit: 'حبة', times: [360], days: ALL_DAYS, shape: 'round', color: 'rose', stock: 71, note: 'على الريق', start: older },
    { id: 'm-iron', pid: 'mom', name: 'فومارات الحديدوز 200 ملغ', per: 1, unit: 'حبة', times: [600], days: ALL_DAYS, shape: 'oval', color: 'coral', stock: 6, note: 'بعيداً عن القهوة', start: newest },
    { id: 'm-calc', pid: 'mom', name: 'كربونات الكالسيوم 600 ملغ + د3', per: 1, unit: 'حبة', times: [780, 1260], days: ALL_DAYS, shape: 'square', color: 'white', stock: 33, note: '', start: recent },
    { id: 'm-kids', pid: 'kid', name: 'فيتامين متعدد للأطفال (جيلي)', per: 1, unit: 'قرص مضغ', times: [435], days: [0, 1, 2, 3, 4], shape: 'round', color: 'mint', stock: 27, note: 'قبل المدرسة', start: recent },
  ];
}

const nowMinutes = () => {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
};
const weekday = (iso: string) => new Date(`${iso}T00:00:00`).getDay();
const keyOf = (m: Med, iso: string, t: number) => `${m.id}|${iso}|${t}`;
const periodOf = (t: number) => PERIODS.reduce((a, p, i) => (t >= p.from ? i : a), 0);
/** quarter-hour choices for the time picker, so its digits don't follow the browser locale */
const TIME_OPTIONS = Array.from({ length: 96 }, (_, i) => i * 15);
/** Arabic keyboards type Eastern digits; keep fields and parsing in Latin ones */
const latinDigits = (v: string) => v.replace(/[٠-٩۰-۹]/g, (c) => String(c.charCodeAt(0) & 0xf));

function seedLogs(): Logs {
  const logs: Logs = {};
  const today = todayIso();
  const now = nowMinutes();
  // days back to the most recent Friday, so gaps fall on weekends
  const fri = (weekday(today) + 2) % 7 || 7;
  const missed = new Set([
    `m-mag|${fri}|1170`,
    `m-mag|${fri + 6}|1170`,
    `m-calc|${fri - 1}|1260`,
    `m-calc|${fri + 7}|1260`,
    `m-press|${fri + 13}|480`,
    `m-press|${fri + 27}|480`,
    'm-calc|3|1260',
    'm-iron|2|600',
  ]);
  const skipped = `m-calc|${fri + 6}|780`;
  const delays = [3, 11, -6, 24, 2, 9, 17, -4, 38, 7, 5, 13, -2, 29, 8, 4, 21];
  let n = 0;
  seedMeds().forEach((m) => {
    for (let back = 34; back >= 0; back--) {
      const iso = addDays(today, -back);
      if (iso < m.start || !m.days.includes(weekday(iso))) continue;
      m.times.forEach((t) => {
        if (back === 0 && t > now - 180) return;
        const id = `${m.id}|${back}|${t}`;
        if (missed.has(id)) return;
        const skip = id === skipped;
        logs[keyOf(m, iso, t)] = { status: skip ? 'skipped' : 'taken', at: t + delays[n++ % delays.length], qty: skip ? undefined : m.per };
      });
    }
  });
  return logs;
}

function dosesOn(meds: Med[], logs: Logs, iso: string, now: number): Dose[] {
  const today = todayIso();
  return meds
    .filter((m) => iso >= m.start && m.days.includes(weekday(iso)))
    .flatMap((med) =>
      med.times.filter((time) => iso > med.start || time >= (med.from ?? 0)).map((time): Dose => {
        const key = keyOf(med, iso, time);
        const e = logs[key];
        let state: State;
        if (e && e.status !== 'snoozed') state = e.status;
        else if (iso < today) state = 'missed';
        else if (iso > today) state = 'upcoming';
        else if (e?.until !== undefined && e.until > now) state = 'snoozed';
        else if (now >= time + 60) state = 'late';
        else if (now >= time - 15) state = 'due';
        else state = 'upcoming';
        return { key, med, iso, time, state, until: e?.until, at: e?.at };
      }),
    )
    .sort((a, b) => a.time - b.time);
}

/** days of supply left, walking the weekly schedule */
function daysLeft(m: Med) {
  const daily = m.per * m.times.length;
  if (!daily || !m.days.length) return 0;
  let stock = m.stock;
  for (let d = 1; d <= 730; d++) {
    if (!m.days.includes(weekday(addDays(todayIso(), d)))) continue;
    stock -= daily;
    if (stock < 0) return d - 1;
  }
  return 730;
}
const isLow = (m: Med) => daysLeft(m) <= 10;
const daysText = (n: number) => arCount(n, 'يوم واحد', 'يومان', 'أيام', 'يوماً');
/** how long the stock lasts, as the object of the verb */
const lasts = (n: number) => (n === 0 ? 'أقل من يوم' : n === 2 ? 'يومين' : daysText(n));
const UNIT_FORMS: Record<string, [string, string, string, string]> = {
  حبة: ['حبة واحدة', 'حبتان', 'حبات', 'حبة'],
  كبسولة: ['كبسولة واحدة', 'كبسولتان', 'كبسولات', 'كبسولة'],
  'قرص مضغ': ['قرص مضغ واحد', 'قرصا مضغ', 'أقراص مضغ', 'قرص مضغ'],
};
const unitCount = (n: number, unit: string) => arCount(n, ...(UNIT_FORMS[unit] ?? UNIT_FORMS['حبة']));
const doseText = (m: Med) => unitCount(m.per, m.unit);
const PLURAL: Record<string, string> = { حبة: 'الحبات', كبسولة: 'الكبسولات', 'قرص مضغ': 'الأقراص' };
const stockText = (m: Med) => (m.stock === 0 ? 'نفد' : unitCount(m.stock, m.unit));
/** first day the remaining stock cannot cover */
const runOut = (m: Med) => gDate(addDays(todayIso(), daysLeft(m) + 1), { weekday: 'long', day: 'numeric', month: 'long' });
const scheduleText = (days: number[]) => (days.length === 7 ? 'كل يوم' : days.map((d) => DAYS[d]).join('، '));

/** share of past-due doses that were taken; null when nothing was due */
function score(doses: Dose[]) {
  const counted = doses.filter((d) => d.state === 'taken' || d.state === 'skipped' || d.state === 'missed' || d.state === 'late');
  if (!counted.length) return null;
  return Math.round((counted.filter((d) => d.state === 'taken').length / counted.length) * 100);
}

/* ───────── calendar file and shareable list ───────── */
const ICS_DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const icsEscape = (v: string) => v.replace(/[\\;,]/g, (c) => `\\${c}`);
/** RFC 5545 lines are limited to 75 octets */
function fold(line: string) {
  const bytes = new TextEncoder();
  let out = '';
  let size = 0;
  for (const ch of line) {
    const len = bytes.encode(ch).length;
    if (size + len > 74) {
      out += '\r\n ';
      size = 1;
    }
    out += ch;
    size += len;
  }
  return out;
}

function calendarFile(owner: Profile, meds: Med[]) {
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`;
  const events = meds.flatMap((m) =>
    m.times.flatMap((t) => {
      let iso = todayIso();
      while (m.days.length && !m.days.includes(weekday(iso))) iso = addDays(iso, 1);
      const title = icsEscape(`${owner.name.split(' ')[0]}: ${m.name}، ${m.per === 1 ? m.unit : doseText(m)}`);
      return [
        'BEGIN:VEVENT',
        `UID:${m.id}-${t}@jura`,
        `DTSTAMP:${stamp}`,
        `DTSTART:${iso.replace(/-/g, '')}T${pad(Math.floor(t / 60))}${pad(t % 60)}00`,
        'DURATION:PT5M',
        `RRULE:FREQ=WEEKLY;BYDAY=${m.days.map((d) => ICS_DAYS[d]).join(',')}`,
        `SUMMARY:${title}`,
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        `DESCRIPTION:${title}`,
        'TRIGGER:PT0S',
        'END:VALARM',
        'END:VEVENT',
      ];
    }),
  );
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//jura//medicines//AR', ...events, 'END:VCALENDAR'].map(fold).join('\r\n');
}

function listText(owner: Profile, meds: Med[], logs: Logs, now: number) {
  const today = todayIso();
  const lines = [`قائمة أدوية ${owner.name}`, gDate(today, { day: 'numeric', month: 'long', year: 'numeric' }), ''];
  meds.forEach((m) => {
    lines.push(`- ${m.name}`, `  ${doseText(m)}، ${m.times.map(timeLabel).join(' و ')}، ${scheduleText(m.days)}`);
    lines.push(m.stock === 0 ? '  المخزون: نفد' : `  المخزون: ${stockText(m)}، ينفد ${runOut(m)}`);
  });
  const missed = Array.from({ length: 14 }, (_, i) => addDays(today, -i))
    .flatMap((iso) => dosesOn(meds, logs, iso, now))
    .filter((d) => d.state === 'missed' || d.state === 'late');
  lines.push('', 'جرعات فائتة خلال آخر 14 يوماً:');
  if (!missed.length) lines.push('لا يوجد');
  missed.forEach((d) => lines.push(`- ${gDate(d.iso)}، ${timeLabel(d.time)}: ${d.med.name}`));
  return lines.join('\n');
}

/* ───────── pieces ───────── */
function Pill({ shape, color, size = 36 }: { shape: Shape; color: Color; size?: number }) {
  const fill = hexOf(color);
  const line = 'rgb(9 30 66 / 0.45)';
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" className={x.pill}>
      {shape === 'round' && (
        <>
          <circle cx="20" cy="20" r="15" fill={fill} stroke={line} strokeWidth="1.5" />
          <path d="M10 26 30 14" stroke={line} strokeWidth="1.5" />
        </>
      )}
      {shape === 'capsule' && (
        <g transform="rotate(-38 20 20)">
          <rect x="3" y="12" width="34" height="16" rx="8" fill={fill} stroke={line} strokeWidth="1.5" />
          <path d="M20 12h9a8 8 0 0 1 0 16h-9z" fill="#fff" stroke={line} strokeWidth="1.5" />
        </g>
      )}
      {shape === 'oval' && <ellipse cx="20" cy="20" rx="17" ry="11" transform="rotate(-25 20 20)" fill={fill} stroke={line} strokeWidth="1.5" />}
      {shape === 'square' && <rect x="7" y="7" width="26" height="26" rx="8" transform="rotate(10 20 20)" fill={fill} stroke={line} strokeWidth="1.5" />}
    </svg>
  );
}

interface DoseActions {
  take: (d: Dose) => void;
  skip: (d: Dose) => void;
  snooze: (d: Dose) => void;
  undo: (d: Dose) => void;
}

function DoseRow({ d, act, href, open }: { d: Dose; act: DoseActions; href: string; open: () => void }) {
  const done = d.state === 'taken' || d.state === 'skipped';
  const actionable = d.iso <= todayIso() && (d.state === 'due' || d.state === 'late' || d.state === 'snoozed' || d.state === 'missed');
  const short = d.med.stock < d.med.per;
  return (
    <li className={`${x.dose} ${x[d.state]}`}>
      <span className={x.time}>{timeLabel(d.time)}</span>
      <Pill shape={d.med.shape} color={d.med.color} size={32} />
      <div className={x.grow}>
        <Link to={href} go={open} className={x.doseName}>{d.med.name}</Link>
        <small>
          {doseText(d.med)}
          {d.med.note && `، ${d.med.note}`}
        </small>
      </div>
      <span className={x.status}>
        {d.state === 'taken' && <Icon name="check" size={14} />}
        {(d.state === 'missed' || d.state === 'late') && <Icon name="alert" size={14} />}
        {d.state === 'snoozed' && d.until !== undefined ? `مؤجلة إلى ${timeLabel(d.until)}` : d.state === 'taken' && d.at !== undefined ? `أُخذت ${timeLabel(d.at)}` : STATE_LABEL[d.state]}
        {done && (
          <button type="button" className={x.undo} onClick={() => act.undo(d)}>تراجع</button>
        )}
      </span>
      {actionable && (
        <div className={x.doseActions}>
          <button type="button" className={`${x.btn} ${d.state === 'missed' ? '' : x.urgent}`} onClick={() => act.take(d)} disabled={short}>{short ? 'المخزون لا يكفي' : 'أخذتها'}</button>
          {(d.state === 'due' || d.state === 'late') && (
            <button type="button" className={x.btn} onClick={() => act.snooze(d)}>تأجيل</button>
          )}
          <button type="button" className={x.btn} onClick={() => act.skip(d)}>تخطي</button>
        </div>
      )}
    </li>
  );
}

function ProfileBar({ profiles, pid, onPick }: { profiles: Profile[]; pid: string; onPick: (id: string) => void }) {
  return (
    <div className={x.profiles} role="group" aria-label="ملف فرد العائلة">
      {profiles.map((p) => (
        <button key={p.id} type="button" className={x.profile} aria-pressed={p.id === pid} onClick={() => onPick(p.id)}>
          {p.name}
        </button>
      ))}
    </div>
  );
}

/** the open ten-pocket blister strip; used pockets stay as torn outlines */
function Blister({ med }: { med: Med }) {
  const rest = med.stock % 10;
  const full = Math.floor(med.stock / 10);
  const open = rest || (med.stock ? 10 : 0);
  const caption = med.stock === 0
    ? 'الشريط فارغ'
    : [full && arCount(full, 'شريط كامل', 'شريطان كاملان', 'أشرطة كاملة', 'شريطاً كاملاً'), rest && unitCount(rest, med.unit)].filter(Boolean).join(' و');
  return (
    <figure className={x.blister}>
      <div className={x.foil} role="img" aria-label={`الشريط المفتوح: ${open} من 10 خانات ممتلئة، المخزون ${stockText(med)}`}>
        {Array.from({ length: 10 }, (_, i) =>
          i >= 10 - open ? (
            <span key={i} className={x.pocket}>
              <Pill shape={med.shape} color={med.color} size={34} />
            </span>
          ) : (
            <span key={i} className={`${x.pocket} ${x.used}`} />
          ),
        )}
      </div>
      <figcaption>{caption}</figcaption>
    </figure>
  );
}

function Blank({ title, hint, action }: { title: string; hint?: string; action?: React.ReactNode }) {
  return (
    <div className={x.blank}>
      <strong>{title}</strong>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}

const TABS: { id: Page; label: string; icon: IconName }[] = [
  { id: 'today', label: 'اليوم', icon: 'clock' },
  { id: 'box', label: 'العلبة', icon: 'grid' },
  { id: 'meds', label: 'أدويتي', icon: 'heart' },
  { id: 'log', label: 'السجل', icon: 'calendar' },
];

/* ───────── add / edit form ───────── */
type Draft = Omit<Med, 'id' | 'pid' | 'start' | 'per' | 'stock'> & { per: string; stock: string };

function MedForm({ initial, owner, onSave, editing }: { initial?: Med; owner: string; editing: boolean; onSave: (d: Draft) => void }) {
  const [d, setD] = useState<Draft>(() =>
    initial
      ? { ...initial, per: String(initial.per), stock: String(initial.stock) }
      : { name: '', per: '1', unit: UNITS[0], times: [480], days: ALL_DAYS, shape: 'round', color: 'blue', stock: '30', note: '' },
  );
  const [time, setTime] = useState(20 * 60);
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const per = Number(d.per);
  const stock = Number(d.stock);
  const errors = {
    name: d.name.trim().length < 2 ? 'اكتب اسم الدواء بحرفين على الأقل' : '',
    per: !Number.isInteger(per) || per < 1 || per > 10 ? 'أدخل عدداً صحيحاً من 1 إلى 10' : '',
    times: d.times.length ? '' : 'أضف وقتاً واحداً على الأقل',
    days: d.days.length ? '' : 'اختر يوماً واحداً على الأقل',
    stock: d.stock === '' || !Number.isInteger(stock) || stock < 0 || stock > 999 ? 'أدخل عدداً من 0 إلى 999' : '',
  };
  const set = (patch: Partial<Draft>) => setD((old) => ({ ...old, ...patch }));
  const addTime = () => {
    if (!d.times.includes(time)) set({ times: [...d.times, time].sort((a, b) => a - b) });
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (Object.values(errors).some(Boolean)) return;
    run(() => onSave(d));
  };
  const err = (m: string) => (tried && m ? <small className={x.error} role="alert">{m}</small> : null);

  return (
    <form className={x.form} onSubmit={submit} noValidate>
      <div className={x.preview}>
        <Pill shape={d.shape} color={d.color} size={44} />
        <div className={x.grow}>
          <strong>{d.name.trim() || 'دواء جديد'}</strong>
          <small>في ملف {owner}</small>
        </div>
      </div>
      <label className={x.field}>
        <span>اسم الدواء</span>
        <input className={x.input} value={d.name} onChange={(e) => set({ name: e.target.value })} maxLength={40} aria-invalid={tried && !!errors.name} />
        {err(errors.name)}
      </label>
      <div className={x.two}>
        <label className={x.field}>
          <span>الجرعة في المرة</span>
          <input className={x.input} type="text" inputMode="numeric" maxLength={2} value={d.per} onChange={(e) => set({ per: latinDigits(e.target.value) })} aria-invalid={tried && !!errors.per} />
          {err(errors.per)}
        </label>
        <label className={x.field}>
          <span>الوحدة</span>
          <select className={x.input} value={d.unit} onChange={(e) => set({ unit: e.target.value })}>
            {UNITS.map((u) => (
              <option key={u}>{u}</option>
            ))}
          </select>
        </label>
      </div>
      <fieldset className={x.set}>
        <legend>أوقات الجرعة</legend>
        <div className={x.chips}>
          {d.times.map((t) => (
            <button key={t} type="button" className={x.chip} onClick={() => set({ times: d.times.filter((n) => n !== t) })} aria-label={`حذف وقت ${timeLabel(t)}`}>
              {timeLabel(t)}
              <Icon name="x" size={14} />
            </button>
          ))}
        </div>
        <div className={x.addTime}>
          <select className={x.input} value={time} onChange={(e) => setTime(Number(e.target.value))} aria-label="وقت جديد">
            {TIME_OPTIONS.map((t) => (
              <option key={t} value={t}>{timeLabel(t)}</option>
            ))}
          </select>
          <button type="button" className={x.btn} onClick={addTime}>أضف الوقت</button>
        </div>
        {err(errors.times)}
      </fieldset>
      <fieldset className={x.set}>
        <legend>الأيام</legend>
        <div className={x.days}>
          {DAYS.map((name, i) => (
            <button key={name} type="button" className={x.day} aria-pressed={d.days.includes(i)} aria-label={name} onClick={() => set({ days: d.days.includes(i) ? d.days.filter((n) => n !== i) : [...d.days, i].sort() })}>
              {DAY_SHORT[i]}
            </button>
          ))}
        </div>
        {err(errors.days)}
      </fieldset>
      <fieldset className={x.set}>
        <legend>شكل الحبة</legend>
        <div className={x.picks}>
          {SHAPES.map((sh) => (
            <button key={sh.id} type="button" className={x.pick} aria-pressed={d.shape === sh.id} onClick={() => set({ shape: sh.id })}>
              <Pill shape={sh.id} color={d.color} />
              {sh.label}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset className={x.set}>
        <legend>لون الحبة</legend>
        <div className={x.picks}>
          {COLORS.map((c) => (
            <button key={c.id} type="button" className={x.pick} aria-pressed={d.color === c.id} onClick={() => set({ color: c.id })}>
              <i className={x.swatch} style={{ '--c': c.hex } as CSSProperties} />
              {c.label}
            </button>
          ))}
        </div>
      </fieldset>
      <label className={x.field}>
        <span>المخزون الحالي (عدد {PLURAL[d.unit] ?? 'الحبات'})</span>
        <input className={x.input} type="text" inputMode="numeric" maxLength={3} value={d.stock} onChange={(e) => set({ stock: latinDigits(e.target.value) })} aria-invalid={tried && !!errors.stock} />
        {err(errors.stock)}
      </label>
      <label className={x.field}>
        <span>ملاحظة (اختياري)</span>
        <input className={x.input} value={d.note} onChange={(e) => set({ note: e.target.value })} maxLength={60} placeholder="مثال: بعد الأكل" />
      </label>
      <button type="submit" className={`${x.btn} ${x.primary} ${x.big}`} disabled={pending}>{pending ? 'جارٍ الحفظ' : editing ? 'حفظ التعديلات' : 'أضف الدواء'}</button>
    </form>
  );
}

/* ───────── app ───────── */
type Overlay =
  | { kind: 'snooze'; dose: Dose }
  | { kind: 'cell'; iso: string; period: number }
  | { kind: 'refill'; id: string }
  | { kind: 'delete'; id: string }
  | { kind: 'profile'; id?: string }
  | { kind: 'drop-profile'; id: string }
  | null;

export default function Jura() {
  const { page, param, go, href } = useRoute<Page>('jura', PAGES, 'today');
  const [profiles, setProfiles] = usePersisted<Profile[]>('jura:profiles:v2', SEED_PROFILES);
  const [meds, setMeds] = usePersisted<Med[]>('jura:meds:v2', seedMeds);
  const [logs, setLogs] = usePersisted<Logs>('jura:logs:v2', seedLogs);
  const [pid, setPid] = usePersisted<string>('jura:pid:v2', 'me');
  const [removed, setRemoved] = useState<{ label: string; meds: Med[]; logs: Logs; profile?: Profile } | null>(null);
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [week, setWeek] = useState(0);
  const [day, setDay] = useState(todayIso);
  const [query, setQuery] = useState('');
  const [now, setNow] = useState(nowMinutes);
  const [toast, show] = useToast();

  useStartBlank(() => {
    const seededMeds = new Set(seedMeds().map((m) => m.id));
    const seededNames = new Map(SEED_PROFILES.map((p) => [p.id, p.name]));
    const keptMeds = meds.filter((m) => !seededMeds.has(m.id));
    const owners = new Set(keptMeds.map((m) => m.pid));
    // Keep profiles the visitor added or renamed, and any profile that holds their medicines.
    const kept = profiles
      .filter((p) => p.id === 'me' || owners.has(p.id) || seededNames.get(p.id) !== p.name)
      .map((p) => (p.id === 'me' && p.name === seededNames.get('me') ? { ...p, name: 'أنا' } : p));
    const next = kept.length ? kept : [{ id: 'me', name: 'أنا', relation: 'أنا' }];
    setProfiles(next);
    setMeds(keptMeds);
    setLogs((all) => Object.fromEntries(Object.entries(all).filter(([key]) => !seededMeds.has(key.split('|')[0]))));
    setPid(next[0].id);
    setRemoved(null);
    setOverlay(null);
  });

  useEffect(() => {
    const t = setInterval(() => setNow(nowMinutes()), 30_000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!removed) return;
    const t = setTimeout(() => setRemoved(null), 8000);
    return () => clearTimeout(t);
  }, [removed]);

  const today = todayIso();
  const profile = profiles.find((p) => p.id === pid) ?? profiles[0];
  const mine = meds.filter((m) => m.pid === profile.id);
  const todays = dosesOn(mine, logs, today, now);
  const open = todays.filter((d) => d.state !== 'taken' && d.state !== 'skipped');
  const next = open.find((d) => d.state === 'late' || d.state === 'due') ?? open[0];
  const takenCount = todays.filter((d) => d.state === 'taken').length;
  const lowMeds = mine.filter(isLow);
  const current = meds.find((m) => m.id === param);

  const titles: Record<Page, string> = { today: 'اليوم', box: 'علبة الأسبوع', meds: 'أدويتي', med: 'تفاصيل الدواء', add: param ? 'تعديل دواء' : 'دواء جديد', log: 'سجل الالتزام' };
  useTitle(`${titles[page]} | جرعة`);

  const adjust = (id: string, by: number) => setMeds((all) => all.map((m) => (m.id === id ? { ...m, stock: Math.max(0, m.stock + by) } : m)));
  const act: DoseActions = {
    take: (d) => {
      const med = meds.find((m) => m.id === d.med.id);
      if (!med || med.stock < med.per || logs[d.key]?.status === 'taken') return;
      setLogs((l) => ({ ...l, [d.key]: { status: 'taken', at: d.iso === today ? now : undefined, qty: med.per } }));
      adjust(med.id, -med.per);
      show(`سُجلت جرعة ${med.name}`);
    },
    skip: (d) => {
      setLogs((l) => ({ ...l, [d.key]: { status: 'skipped', at: now } }));
      show(`تخطي: ${d.med.name}`);
    },
    snooze: (d) => setOverlay({ kind: 'snooze', dose: d }),
    undo: (d) => {
      const entry = logs[d.key];
      if (entry?.status === 'taken') adjust(d.med.id, entry.qty ?? d.med.per);
      setLogs((l) => {
        const copy = { ...l };
        delete copy[d.key];
        return copy;
      });
      show('أُلغي التسجيل');
    },
  };
  const snoozeBy = (d: Dose, mins: number) => {
    const until = Math.min(1439, now + mins);
    setLogs((l) => ({ ...l, [d.key]: { status: 'snoozed', at: now, until } }));
    setOverlay(null);
    show(`مؤجلة إلى ${timeLabel(until)}`);
  };
  const pick = (id: string) => {
    setPid(id);
    setOverlay(null);
  };
  const save = (d: Draft) => {
    const data = { ...d, name: d.name.trim(), note: d.note.trim(), per: Number(d.per), stock: Number(d.stock) };
    if (param && current) {
      setMeds((all) => all.map((m) => (m.id === current.id ? { ...m, ...data } : m)));
      show('حُفظت التعديلات');
      go('med', current.id);
    } else {
      const id = uid();
      setMeds((all) => [...all, { ...data, id, pid: profile.id, start: today, from: now }]);
      show('أُضيف الدواء');
      go('med', id);
    }
  };
  /** delete medicines with their log entries, keeping a copy for the undo bar */
  const drop = (ids: string[], label: string, gone?: Profile) => {
    const owns = (key: string) => ids.includes(key.split('|')[0]);
    setRemoved({ label, meds: meds.filter((m) => ids.includes(m.id)), logs: Object.fromEntries(Object.entries(logs).filter(([k]) => owns(k))), profile: gone });
    setMeds((all) => all.filter((m) => !ids.includes(m.id)));
    setLogs((l) => Object.fromEntries(Object.entries(l).filter(([k]) => !owns(k))));
    setOverlay(null);
  };
  const restore = () => {
    if (!removed) return;
    const gone = removed.profile;
    if (gone) setProfiles((all) => [...all, gone]);
    setMeds((all) => [...all, ...removed.meds]);
    setLogs((l) => ({ ...l, ...removed.logs }));
    setRemoved(null);
  };
  const remove = (med: Med) => {
    drop([med.id], `حُذف ${med.name}`);
    go('meds');
  };
  const removeProfile = (p: Profile) => {
    drop(meds.filter((m) => m.pid === p.id).map((m) => m.id), `حُذف ملف ${p.name}`, p);
    setProfiles((all) => all.filter((a) => a.id !== p.id));
    if (pid === p.id) setPid(profiles.find((a) => a.id !== p.id)?.id ?? 'me');
  };
  const exportCalendar = () => {
    const url = URL.createObjectURL(new Blob([calendarFile(profile, mine)], { type: 'text/calendar;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `jura-${profile.id}.ics`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    show('نزل ملف التقويم، افتحه لإضافة المواعيد');
  };
  const copyList = async () => {
    try {
      await navigator.clipboard.writeText(listText(profile, mine, logs, now));
      show('نُسخت القائمة');
    } catch {
      show('تعذر النسخ من هذا المتصفح', 'err');
    }
  };

  const row = (d: Dose) => <DoseRow key={d.key} d={d} act={act} href={href('med', d.med.id)} open={() => { setOverlay(null); go('med', d.med.id); }} />;
  const addLink = (
    <Link to={href('add')} go={() => go('add')} className={`${x.btn} ${x.primary}`}>
      <Icon name="plus" size={18} />
      أضف دواء
    </Link>
  );
  const back = (to: Page, label: string, p?: string) => (
    <Link to={href(to, p)} go={() => go(to, p)} className={x.back}>
      <Icon name="arrowR" size={18} />
      {label}
    </Link>
  );
  const notFound = (
    <div className={x.page}>
      <h1 className={x.h1}>غير موجود</h1>
      <Blank title="هذا الدواء لم يعد في القائمة" action={back('meds', 'العودة إلى أدويتي')} />
    </div>
  );

  /* ── today ── */
  const nextNow = next?.state === 'due' || next?.state === 'late';
  const rest = todays.filter((d) => d !== next);
  const renderToday = () => (
    <div className={x.page}>
      <header>
        <h1 className={x.h1}>جرعات اليوم</h1>
        <p className={x.dateLine}>
          <span>{gDate(today, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
          {todays.length > 0 && <strong>أخذت {takenCount} من {todays.length}</strong>}
        </p>
      </header>
      <ProfileBar profiles={profiles} pid={profile.id} onPick={pick} />
      {next ? (
        <section className={`${x.next} ${nextNow ? x.nextNow : ''}`} aria-label="الجرعة التالية">
          <p>{next.state === 'late' ? 'فات وقتها، ما زال بإمكانك تسجيلها' : next.state === 'due' ? 'حان وقتها الآن' : next.state === 'snoozed' ? 'مؤجلة' : 'الجرعة التالية'}</p>
          <Link to={href('med', next.med.id)} go={() => go('med', next.med.id)} className={x.nextName}>{next.med.name}</Link>
          <p>
            {timeLabel(next.state === 'snoozed' && next.until !== undefined ? next.until : next.time)}، {doseText(next.med)}
            {next.med.note && `، ${next.med.note}`}
          </p>
          <button type="button" className={x.take} onClick={() => act.take(next)} disabled={next.med.stock < next.med.per}>
            {next.med.stock < next.med.per ? 'المخزون لا يكفي' : 'أخذتها'}
          </button>
          <div className={x.nextMore}>
            {nextNow && <button type="button" className={x.btn} onClick={() => act.snooze(next)}>تأجيل</button>}
            <button type="button" className={x.btn} onClick={() => act.skip(next)}>تخطي</button>
          </div>
        </section>
      ) : todays.length ? (
        <p className={x.allDone}>
          <Icon name="check" size={20} />
          لا جرعات متبقية اليوم
        </p>
      ) : null}
      {todays.length === 0 ? (
        <Blank title="لا جرعات اليوم" hint={mine.length ? 'جدول هذا الملف لا يتضمن اليوم.' : 'أضف أول دواء ليظهر هنا.'} action={addLink} />
      ) : rest.length > 0 ? (
        <ul className={x.list}>{rest.map(row)}</ul>
      ) : null}
      {lowMeds.map((m) => (
        <Link key={m.id} to={href('med', m.id)} go={() => go('med', m.id)} className={x.refillNote}>
          <Icon name="alert" size={18} />
          <span>{m.name}: {m.stock === 0 ? 'نفد' : `ينفد ${runOut(m)}`}</span>
          <Icon name="chevL" size={16} />
        </Link>
      ))}
    </div>
  );

  /* ── weekly organizer ── */
  const weekStart = addDays(today, -weekday(today) + week * 7);
  const weekDays = ALL_DAYS.map((i) => addDays(weekStart, i));
  const renderBox = () => (
    <div className={x.page}>
      <header className={x.head}>
        <div>
          <h1 className={x.h1}>علبة الأسبوع</h1>
          <p>{gDate(weekDays[0])} إلى {gDate(weekDays[6])}</p>
        </div>
      </header>
      <ProfileBar profiles={profiles} pid={profile.id} onPick={pick} />
      <div className={x.weekNav}>
        <button type="button" className={x.btn} onClick={() => setWeek(week - 1)} disabled={week <= -4} aria-label="الأسبوع السابق"><Icon name="chevR" size={18} /></button>
        <button type="button" className={x.btn} onClick={() => setWeek(0)} disabled={week === 0}>هذا الأسبوع</button>
        <button type="button" className={x.btn} onClick={() => setWeek(week + 1)} disabled={week >= 1} aria-label="الأسبوع التالي"><Icon name="chevL" size={18} /></button>
      </div>
      {mine.length === 0 ? (
        <Blank title="العلبة فارغة" hint="أضف دواءً لتمتلئ الخانات." action={addLink} />
      ) : (
        <>
          <div className={x.organizer}>
            <div className={x.orgRow} aria-hidden="true">
              <span />
              {PERIODS.map((p) => (
                <span key={p.label} className={x.orgHead}>{p.label}</span>
              ))}
            </div>
            {weekDays.map((iso) => {
              const doses = dosesOn(mine, logs, iso, now);
              return (
                <div key={iso} className={`${x.orgRow} ${iso === today ? x.orgToday : ''}`}>
                  <span className={x.orgDay}>
                    <b>{DAYS[weekday(iso)]}</b>
                    <small className={x.num}>{Number(iso.slice(8))}</small>
                  </span>
                  {PERIODS.map((p, pi) => {
                    const cell = doses.filter((d) => periodOf(d.time) === pi);
                    const label = `${DAYS[weekday(iso)]} ${p.label}`;
                    if (!cell.length) return <span key={p.label} className={x.hole} role="img" aria-label={`${label}: خانة فارغة`}>-</span>;
                    const taken = cell.every((d) => d.state === 'taken');
                    const bad = cell.some((d) => d.state === 'missed' || d.state === 'late');
                    const skipped = !bad && cell.every((d) => d.state === 'taken' || d.state === 'skipped') && !taken;
                    const status = taken ? 'أُخذت' : bad ? 'فاتت' : skipped ? 'تخطي' : arCount(cell.length, 'جرعة', 'جرعتان', 'جرعات', 'جرعة');
                    return (
                      <button
                        key={p.label}
                        type="button"
                        className={`${x.cell} ${taken ? x.cellTaken : bad ? x.cellBad : skipped ? x.cellSkip : ''}`}
                        onClick={() => setOverlay({ kind: 'cell', iso, period: pi })}
                        aria-label={`${label}: ${status}`}
                      >
                        <span className={x.cellPills}>
                          {taken ? (
                            <Icon name="check" size={20} />
                          ) : (
                            cell.slice(0, 3).map((d) => <Pill key={d.key} shape={d.med.shape} color={d.med.color} size={cell.length > 1 ? 18 : 28} />)
                          )}
                        </span>
                        <small>{status}</small>
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );

  /* ── medicines list ── */
  const found = mine.filter((m) => m.name.includes(query.trim()));
  const renderMeds = () => (
    <div className={x.page}>
      <header className={x.head}>
        <div>
          <h1 className={x.h1}>أدويتي</h1>
          <p>{mine.length ? arCount(mine.length, 'دواء واحد', 'دواءان', 'أدوية', 'دواءً') : 'لا أدوية'} في ملف {profile.name}</p>
        </div>
        {addLink}
      </header>
      <ProfileBar profiles={profiles} pid={profile.id} onPick={pick} />
      {mine.length > 0 && <input className={x.input} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث باسم الدواء" aria-label="ابحث باسم الدواء" />}
      {mine.length === 0 ? (
        <Blank title="لا أدوية في هذا الملف" hint="أضف دواءً مع أوقاته ومخزونه." />
      ) : found.length === 0 ? (
        <Blank title="لا نتائج مطابقة" action={<button type="button" className={x.btn} onClick={() => setQuery('')}>مسح البحث</button>} />
      ) : (
        <ul className={x.list}>
          {found.map((m) => (
            <li key={m.id}>
              <Link to={href('med', m.id)} go={() => go('med', m.id)} className={x.medRow}>
                <Pill shape={m.shape} color={m.color} size={36} />
                <span className={x.grow}>
                  <strong>{m.name}</strong>
                  <small>{doseText(m)}، {m.times.map(timeLabel).join(' و ')}</small>
                  <small>{scheduleText(m.days)}</small>
                </span>
                <span className={`${x.count} ${m.stock === 0 ? x.countOut : isLow(m) ? x.countLow : ''}`}>
                  {m.stock === 0 ? 'نفد' : `يكفي ${lasts(daysLeft(m))}`}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {mine.length > 0 && (
        <div className={x.tools}>
          <button type="button" className={x.btn} onClick={exportCalendar}>
            <Icon name="calendar" size={18} />
            أضف إلى تقويم الجوال
          </button>
          <button type="button" className={x.btn} onClick={copyList}>نسخ القائمة</button>
        </div>
      )}
    </div>
  );

  /* ── one medicine ── */
  const renderMed = () => {
    if (!current) return notFound;
    const owner = profiles.find((p) => p.id === current.pid);
    const left = daysLeft(current);
    return (
      <div className={x.page}>
        {back('meds', 'أدويتي')}
        <header className={x.hero}>
          <Pill shape={current.shape} color={current.color} size={52} />
          <div className={x.grow}>
            <h1 className={x.h1}>{current.name}</h1>
            <p>ملف {owner?.name}</p>
          </div>
        </header>
        <section className={x.panel}>
          <h2>المخزون</h2>
          <p className={x.bigNum}>{stockText(current)}</p>
          <Blister med={current} />
          <p className={x.muted}>{current.stock === 0 ? 'يلزم صرف جديد' : `يكفي ${lasts(left)}، وينفد ${runOut(current)}`}</p>
          <button type="button" className={`${x.btn} ${x.primary}`} onClick={() => setOverlay({ kind: 'refill', id: current.id })}>
            <Icon name="plus" size={18} />
            أضف للمخزون
          </button>
        </section>
        <section className={x.panel}>
          <h2>الجدول</h2>
          <dl className={x.facts}>
            <dt>الجرعة</dt>
            <dd>{doseText(current)}</dd>
            <dt>الأوقات</dt>
            <dd>{current.times.map(timeLabel).join('، ')}</dd>
            <dt>الأيام</dt>
            <dd>{scheduleText(current.days)}</dd>
            <dt>بدأ في</dt>
            <dd>{gDate(current.start)}</dd>
            {current.note && (
              <>
                <dt>ملاحظة</dt>
                <dd>{current.note}</dd>
              </>
            )}
          </dl>
        </section>
        <div className={x.two}>
          <Link to={href('add', current.id)} go={() => go('add', current.id)} className={x.btn}>
            <Icon name="edit" size={18} />
            تعديل
          </Link>
          <button type="button" className={`${x.btn} ${x.danger}`} onClick={() => setOverlay({ kind: 'delete', id: current.id })}>
            <Icon name="trash" size={18} />
            حذف
          </button>
        </div>
      </div>
    );
  };

  const renderAdd = () => {
    if (param && !current) return notFound;
    const owner = profiles.find((p) => p.id === (current?.pid ?? profile.id)) ?? profile;
    return (
      <div className={x.page}>
        {current ? back('med', current.name, current.id) : back('meds', 'أدويتي')}
        <h1 className={x.h1}>{current ? 'تعديل الدواء' : 'دواء جديد'}</h1>
        <MedForm key={param || profile.id} initial={param ? current : undefined} editing={!!param} owner={owner.name} onSave={save} />
      </div>
    );
  };

  /* ── adherence ── */
  const renderLog = () => {
    const gridStart = addDays(today, -weekday(today) - 28);
    const cells = Array.from({ length: 35 }, (_, i) => {
      const iso = addDays(gridStart, i);
      return { iso, value: iso <= today ? score(dosesOn(mine, logs, iso, now)) : null };
    });
    let streak = 0;
    for (let i = 1; i <= daysBetween(gridStart, today); i++) {
      const v = score(dosesOn(mine, logs, addDays(today, -i), now));
      if (v === 100) streak++;
      else if (v !== null) break;
    }
    const month = score(cells.flatMap((c) => (c.iso <= today ? dosesOn(mine, logs, c.iso, now) : [])));
    const selected = dosesOn(mine, logs, day, now);
    return (
      <div className={x.page}>
        <header className={x.head}>
          <div>
            <h1 className={x.h1}>سجل الالتزام</h1>
            <p>
              {month === null ? 'لا توجد جرعات مسجلة بعد' : `التزام ${month}% خلال آخر خمسة أسابيع`}
              {streak > 0 && `، و${arCount(streak, 'يوم واحد', 'يومان متتاليان', 'أيام متتالية', 'يوماً متتالياً')} دون جرعة فائتة`}
            </p>
          </div>
        </header>
        <ProfileBar profiles={profiles} pid={profile.id} onPick={pick} />
        <div className={x.calendar}>
          {DAYS.map((d) => (
            <span key={d} className={x.calHead} aria-hidden="true">{d === 'الاثنين' ? 'ن' : d === 'الأربعاء' ? 'ر' : d[2]}</span>
          ))}
          {cells.map((c) => {
            const mark = c.value === null ? '' : c.value === 100 ? x.full : c.value >= 50 ? x.part : x.low;
            return (
              <button
                key={c.iso}
                type="button"
                className={x.calDay}
                aria-pressed={c.iso === day}
                disabled={c.iso > today}
                onClick={() => setDay(c.iso)}
                aria-label={`${gDate(c.iso)}: ${c.value === null ? 'لا جرعات' : `${c.value}%`}`}
              >
                <b>{Number(c.iso.slice(8))}</b>
                <i className={`${x.mark} ${mark}`} aria-hidden="true" />
              </button>
            );
          })}
        </div>
        <p className={x.legend}>
          <span><i className={`${x.mark} ${x.full}`} />كاملة</span>
          <span><i className={`${x.mark} ${x.part}`} />ناقصة</span>
          <span><i className={`${x.mark} ${x.low}`} />أقل من النصف</span>
        </p>
        <h2 className={x.sub}>{day === today ? 'اليوم' : gDate(day, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
        {selected.length ? <ul className={x.list}>{selected.map(row)}</ul> : <Blank title="لا جرعات في هذا اليوم" />}
        <h2 className={x.sub}>العائلة</h2>
        <ul className={x.family}>
          {profiles.map((p) => {
            const list = dosesOn(meds.filter((m) => m.pid === p.id), logs, today, now);
            const got = list.filter((d) => d.state === 'taken').length;
            return (
              <li key={p.id}>
                <button type="button" onClick={() => pick(p.id)} aria-pressed={p.id === profile.id}>
                  <span>
                    <strong>{p.name}</strong>
                    <small>{p.relation}</small>
                  </span>
                  <span>{list.length ? `${got} من ${list.length} اليوم` : 'لا جرعات اليوم'}</span>
                </button>
                <button type="button" className={x.editProfile} onClick={() => setOverlay({ kind: 'profile', id: p.id })} aria-label={`تعديل ملف ${p.name}`}>
                  <Icon name="edit" size={18} />
                </button>
              </li>
            );
          })}
        </ul>
        <button type="button" className={x.btn} onClick={() => setOverlay({ kind: 'profile' })}>
          <Icon name="users" size={18} />
          أضف فرداً من العائلة
        </button>
      </div>
    );
  };

  const views: Record<Page, () => React.ReactNode> = { today: renderToday, box: renderBox, meds: renderMeds, med: renderMed, add: renderAdd, log: renderLog };

  const refillMed = overlay?.kind === 'refill' ? meds.find((m) => m.id === overlay.id) : undefined;
  const deleteMed = overlay?.kind === 'delete' ? meds.find((m) => m.id === overlay.id) : undefined;
  const editProfile = overlay?.kind === 'profile' ? profiles.find((p) => p.id === overlay.id) : undefined;
  const dropProfile = overlay?.kind === 'drop-profile' ? profiles.find((p) => p.id === overlay.id) : undefined;
  const close = () => setOverlay(null);

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      aside={
        <div className={x.aside}>
          <b>جرعة</b>
          <p>تذكير بمواعيد الأدوية ومخزونها لأفراد العائلة</p>
        </div>
      }
      tabs={
        <nav className={x.tabs} aria-label="أقسام التطبيق">
          {TABS.map((tab) => {
            const active = tab.id === (page === 'med' || page === 'add' ? 'meds' : page);
            const count = tab.id === 'today' ? todays.filter((d) => d.state === 'due' || d.state === 'late').length : tab.id === 'meds' ? lowMeds.length : 0;
            return (
              <Link key={tab.id} to={href(tab.id)} go={() => go(tab.id)} current={active} className={x.tab}>
                <Icon name={tab.icon} size={22} />
                <span>
                  {tab.label}
                  {count > 0 && <b className={x.tabCount}>{count}</b>}
                </span>
              </Link>
            );
          })}
        </nav>
      }
      overlay={
        <>
          {overlay?.kind === 'snooze' && (
            <Sheet title={`تأجيل ${overlay.dose.med.name}`} onClose={close}>
              <div className={x.sheetList}>
                {[10, 30, 60].map((m) => (
                  <button key={m} type="button" className={`${x.btn} ${x.big}`} onClick={() => snoozeBy(overlay.dose, m)}>بعد {arCount(m, 'دقيقة', 'دقيقتين', 'دقائق', 'دقيقة')}</button>
                ))}
              </div>
            </Sheet>
          )}
          {overlay?.kind === 'cell' && (
            <Sheet title={`${DAYS[weekday(overlay.iso)]}، ${PERIODS[overlay.period].label}`} onClose={close}>
              <div className={x.sheetList}>
                {overlay.iso > today && <p className={x.muted}>لا يمكن تسجيل جرعة قبل يومها.</p>}
                <ul className={x.list}>
                  {dosesOn(mine, logs, overlay.iso, now)
                    .filter((d) => periodOf(d.time) === overlay.period)
                    .map(row)}
                </ul>
              </div>
            </Sheet>
          )}
          {refillMed && (
            <Sheet title={`مخزون ${refillMed.name}`} onClose={close}>
              <RefillForm
                unit={refillMed.unit}
                onAdd={(n) => {
                  adjust(refillMed.id, n);
                  close();
                  show(`أضيف إلى المخزون: ${unitCount(n, refillMed.unit)}`);
                }}
              />
            </Sheet>
          )}
          {overlay?.kind === 'profile' && (
            <Sheet title={editProfile ? 'تعديل الملف' : 'فرد جديد'} onClose={close}>
              <ProfileForm
                initial={editProfile}
                onAdd={(name, relation) => {
                  if (editProfile) {
                    setProfiles((all) => all.map((p) => (p.id === editProfile.id ? { ...p, name, relation } : p)));
                    close();
                    show('حُفظت التعديلات');
                    return;
                  }
                  const id = uid();
                  setProfiles((all) => [...all, { id, name, relation }]);
                  pick(id);
                  show(`أُنشئ ملف ${name}`);
                }}
              />
              {editProfile && profiles.length > 1 && (
                <button type="button" className={`${x.btn} ${x.danger} ${x.big}`} onClick={() => setOverlay({ kind: 'drop-profile', id: editProfile.id })}>
                  حذف الملف
                </button>
              )}
            </Sheet>
          )}
          {dropProfile && (
            <Sheet title={`حذف ملف ${dropProfile.name}؟`} onClose={close}>
              <div className={x.sheetList}>
                <p>تُحذف أدوية هذا الملف وسجله.</p>
                <button type="button" className={x.btn} onClick={close}>إبقاؤه</button>
                <button type="button" className={`${x.btn} ${x.danger}`} onClick={() => removeProfile(dropProfile)}>حذف الملف</button>
              </div>
            </Sheet>
          )}
          {deleteMed && (
            <Sheet title={`حذف ${deleteMed.name}؟`} onClose={close}>
              <div className={x.sheetList}>
                <p>يُحذف الدواء من الجدول والعلبة والسجل.</p>
                <button type="button" className={x.btn} onClick={close}>إبقاؤه</button>
                <button type="button" className={`${x.btn} ${x.danger}`} onClick={() => remove(deleteMed)}>حذف الدواء</button>
              </div>
            </Sheet>
          )}
          {removed && (
            <div className={x.undoBar} role="status">
              <span>{removed.label}</span>
              <button type="button" onClick={restore}>تراجع</button>
            </div>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      {views[page]()}
    </PhoneStage>
  );
}

function RefillForm({ unit, onAdd }: { unit: string; onAdd: (n: number) => void }) {
  const [value, setValue] = useState('30');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const n = Number(value);
  const bad = !Number.isInteger(n) || n < 1 || n > 500;
  return (
    <form
      className={x.form}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        if (!bad) run(() => onAdd(n), 500);
      }}
    >
      <label className={x.field}>
        <span>عدد {PLURAL[unit] ?? 'الحبات'} المصروفة</span>
        <input className={x.input} type="text" inputMode="numeric" maxLength={3} value={value} onChange={(e) => setValue(latinDigits(e.target.value))} aria-invalid={tried && bad} />
        {tried && bad && (
          <small className={x.error} role="alert">أدخل عدداً من 1 إلى 500</small>
        )}
      </label>
      <button type="submit" className={`${x.btn} ${x.primary} ${x.big}`} disabled={pending}>{pending ? 'جارٍ الإضافة' : 'أضف للمخزون'}</button>
    </form>
  );
}

function ProfileForm({ initial, onAdd }: { initial?: Profile; onAdd: (name: string, relation: string) => void }) {
  const [name, setName] = useState(initial?.name ?? '');
  const [relation, setRelation] = useState(initial?.relation ?? 'والدي');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const bad = name.trim().length < 2;
  return (
    <form
      className={x.form}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        if (!bad) run(() => onAdd(name.trim(), relation), 500);
      }}
    >
      <label className={x.field}>
        <span>الاسم</span>
        <input className={x.input} value={name} onChange={(e) => setName(e.target.value)} maxLength={30} aria-invalid={tried && bad} />
        {tried && bad && (
          <small className={x.error} role="alert">اكتب اسماً من حرفين على الأقل</small>
        )}
      </label>
      {relation !== 'أنا' && <label className={x.field}>
        <span>صلة القرابة</span>
        <select className={x.input} value={relation} onChange={(e) => setRelation(e.target.value)}>
          {['والدي', 'والدتي', 'زوجتي', 'زوجي', 'ابني', 'ابنتي'].map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
      </label>}
      <button type="submit" className={`${x.btn} ${x.primary} ${x.big}`} disabled={pending}>{pending ? 'جارٍ الحفظ' : initial ? 'حفظ' : 'أنشئ الملف'}</button>
    </form>
  );
}
