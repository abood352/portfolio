import '@fontsource/readex-pro/300.css';
import '@fontsource/readex-pro/400.css';
import '@fontsource/readex-pro/500.css';
import '@fontsource/readex-pro/700.css';
import { useEffect, useState, type CSSProperties, type FormEvent } from 'react';
import x from './jura.module.css';
import { Empty, PhoneStage, Sheet, TabBar, arCount, gDate, timeLabel, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, daysBetween, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';

const PAGES = ['today', 'box', 'meds', 'med', 'add', 'log'] as const;
type Page = (typeof PAGES)[number];

/* ───────── types and seed ───────── */
type Shape = 'round' | 'capsule' | 'oval' | 'square';
type Color = 'blue' | 'amber' | 'coral' | 'mint' | 'violet' | 'white';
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
}
interface Entry {
  status: 'taken' | 'skipped' | 'snoozed';
  at: number;
  until?: number;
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
}

const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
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
  { id: 'violet', label: 'بنفسجي', hex: '#8a6fd1' },
  { id: 'white', label: 'أبيض', hex: '#f4f6fa' },
];
const UNITS = ['حبة', 'كبسولة', 'قرص مضغ'];
const hexOf = (c: Color) => COLORS.find((k) => k.id === c)?.hex ?? '#1565c0';
const STATE_LABEL: Record<State, string> = {
  taken: 'تم أخذها',
  skipped: 'تم تخطيها',
  snoozed: 'مؤجلة',
  due: 'حان وقتها',
  late: 'متأخرة',
  missed: 'فاتت',
  upcoming: 'لاحقاً',
};

const SEED_PROFILES: Profile[] = [
  { id: 'me', name: 'سلمان', relation: 'أنا' },
  { id: 'mom', name: 'أم سلمان', relation: 'والدتي' },
  { id: 'kid', name: 'ريم', relation: 'ابنتي' },
];

function seedMeds(): Med[] {
  const start = addDays(todayIso(), -34);
  return [
    { id: 'm-press', pid: 'me', name: 'دواء الضغط', per: 1, unit: 'حبة', times: [480], days: ALL_DAYS, shape: 'round', color: 'blue', stock: 9, note: 'بعد الفطور', start },
    { id: 'm-vitd', pid: 'me', name: 'فيتامين د', per: 1, unit: 'كبسولة', times: [780], days: [0, 2, 4], shape: 'capsule', color: 'amber', stock: 22, note: 'مع وجبة الغداء', start },
    { id: 'm-mag', pid: 'me', name: 'مغنيسيوم', per: 2, unit: 'حبة', times: [1290], days: ALL_DAYS, shape: 'oval', color: 'violet', stock: 46, note: '', start },
    { id: 'm-iron', pid: 'mom', name: 'مكمل الحديد', per: 1, unit: 'حبة', times: [600], days: ALL_DAYS, shape: 'oval', color: 'coral', stock: 6, note: 'بعيداً عن القهوة', start },
    { id: 'm-calc', pid: 'mom', name: 'الكالسيوم', per: 1, unit: 'قرص مضغ', times: [540, 1140], days: ALL_DAYS, shape: 'square', color: 'white', stock: 38, note: '', start },
    { id: 'm-kids', pid: 'kid', name: 'فيتامينات الأطفال', per: 1, unit: 'قرص مضغ', times: [435], days: [0, 1, 2, 3, 4], shape: 'round', color: 'mint', stock: 27, note: 'قبل المدرسة', start },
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
  seedMeds().forEach((m, mi) => {
    for (let back = 34; back >= 0; back--) {
      const iso = addDays(today, -back);
      if (!m.days.includes(weekday(iso))) continue;
      m.times.forEach((t, ti) => {
        if (back === 0 && t > now - 180) return;
        const roll = (back * 7 + mi * 13 + ti * 5) % 23;
        if (roll === 4 && back > 2) return;
        logs[keyOf(m, iso, t)] = { status: roll === 11 && back > 3 ? 'skipped' : 'taken', at: t + (roll % 9) };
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
      med.times.map((time): Dose => {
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
        return { key, med, iso, time, state, until: e?.until };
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
const daysText = (n: number) => (n === 0 ? 'أقل من يوم' : arCount(n, 'يوم واحد', 'يومان', 'أيام', 'يوماً'));
/** noun that follows a number shown on its own */
const dayWord = (n: number) => (n === 2 ? 'يومان' : n % 100 >= 3 && n % 100 <= 10 ? 'أيام' : n % 100 >= 11 ? 'يوماً' : 'يوم');
const UNIT_FORMS: Record<string, [string, string, string, string]> = {
  حبة: ['حبة واحدة', 'حبتان', 'حبات', 'حبة'],
  كبسولة: ['كبسولة واحدة', 'كبسولتان', 'كبسولات', 'كبسولة'],
  'قرص مضغ': ['قرص مضغ واحد', 'قرصا مضغ', 'أقراص مضغ', 'قرص مضغ'],
};
const unitCount = (n: number, unit: string) => arCount(n, ...(UNIT_FORMS[unit] ?? UNIT_FORMS['حبة']));
const doseText = (m: Med) => unitCount(m.per, m.unit);
const scheduleText = (days: number[]) => (days.length === 7 ? 'كل يوم' : days.map((d) => DAYS[d]).join('، '));

/** share of past-due doses that were taken; null when nothing was due */
function score(doses: Dose[]) {
  const counted = doses.filter((d) => d.state === 'taken' || d.state === 'skipped' || d.state === 'missed' || d.state === 'late');
  if (!counted.length) return null;
  return Math.round((counted.filter((d) => d.state === 'taken').length / counted.length) * 100);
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
      <path d="M12 15c2-3 5-4.500 8-4.500" fill="none" stroke="#fff" strokeOpacity="0.7" strokeWidth="2.5" strokeLinecap="round" />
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
  const future = d.iso > todayIso();
  const short = d.med.stock < d.med.per;
  return (
    <div className={`${x.dose} ${x[d.state]}`}>
      <div className={x.doseTop}>
        <Pill shape={d.med.shape} color={d.med.color} />
        <div className={s.grow}>
          <Link to={href} go={open} className={x.doseName}>{d.med.name}</Link>
          <small>
            {doseText(d.med)}
            {d.med.note && `، ${d.med.note}`}
          </small>
        </div>
        <span className={x.badge}>
          {d.state === 'taken' && <Icon name="check" size={14} />}
          {(d.state === 'missed' || d.state === 'late') && <Icon name="alert" size={14} />}
          {d.state === 'snoozed' && d.until !== undefined ? `مؤجلة إلى ${timeLabel(d.until)}` : STATE_LABEL[d.state]}
        </span>
      </div>
      {!future && (
        <div className={x.doseActions}>
          {done ? (
            <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => act.undo(d)}>تراجع</button>
          ) : (
            <>
              <button type="button" className={`${s.btn} ${s.btnPrimary} ${x.takeBtn}`} onClick={() => act.take(d)} disabled={short}>{short ? 'المخزون لا يكفي' : 'أخذتها'}</button>
              {d.iso === todayIso() && (
                <button type="button" className={s.btn} onClick={() => act.snooze(d)}>تأجيل</button>
              )}
              <button type="button" className={s.btn} onClick={() => act.skip(d)}>تخطي</button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function ProfileBar({ profiles, pid, onPick }: { profiles: Profile[]; pid: string; onPick: (id: string) => void }) {
  return (
    <div className={x.profiles} role="group" aria-label="ملف فرد العائلة">
      {profiles.map((p) => (
        <button key={p.id} type="button" className={x.profile} aria-pressed={p.id === pid} onClick={() => onPick(p.id)}>
          <span aria-hidden="true">{p.name.trim()[0]}</span>
          {p.name}
        </button>
      ))}
    </div>
  );
}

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
        <Pill shape={d.shape} color={d.color} size={72} />
        <strong>{d.name.trim() || 'دواء جديد'}</strong>
        <small>في ملف {owner}</small>
      </div>
      <label className={s.field}>
        <span>اسم الدواء</span>
        <input className={s.input} value={d.name} onChange={(e) => set({ name: e.target.value })} maxLength={40} aria-invalid={tried && !!errors.name} />
        {err(errors.name)}
      </label>
      <div className={x.two}>
        <label className={s.field}>
          <span>الجرعة في المرة</span>
          <input className={s.input} type="text" inputMode="numeric" maxLength={2} value={d.per} onChange={(e) => set({ per: latinDigits(e.target.value) })} aria-invalid={tried && !!errors.per} />
          {err(errors.per)}
        </label>
        <label className={s.field}>
          <span>الوحدة</span>
          <select className={s.input} value={d.unit} onChange={(e) => set({ unit: e.target.value })}>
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
          <select className={s.input} value={time} onChange={(e) => setTime(Number(e.target.value))} aria-label="وقت جديد">
            {TIME_OPTIONS.map((t) => (
              <option key={t} value={t}>{timeLabel(t)}</option>
            ))}
          </select>
          <button type="button" className={s.btn} onClick={addTime}>أضف الوقت</button>
        </div>
        {err(errors.times)}
      </fieldset>
      <fieldset className={x.set}>
        <legend>الأيام</legend>
        <div className={x.chips}>
          {DAYS.map((name, i) => (
            <button key={name} type="button" className={x.chip} aria-pressed={d.days.includes(i)} onClick={() => set({ days: d.days.includes(i) ? d.days.filter((n) => n !== i) : [...d.days, i].sort() })}>
              {d.days.includes(i) && <Icon name="check" size={14} />}
              {name}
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
      <label className={s.field}>
        <span>المخزون الحالي (عدد الحبات)</span>
        <input className={s.input} type="text" inputMode="numeric" maxLength={3} value={d.stock} onChange={(e) => set({ stock: latinDigits(e.target.value) })} aria-invalid={tried && !!errors.stock} />
        {err(errors.stock)}
      </label>
      <label className={s.field}>
        <span>ملاحظة (اختياري)</span>
        <input className={s.input} value={d.note} onChange={(e) => set({ note: e.target.value })} maxLength={60} placeholder="مثال: بعد الأكل" />
      </label>
      <button type="submit" className={`${s.btn} ${s.btnPrimary} ${x.big}`} disabled={pending}>{pending ? 'جارٍ الحفظ' : editing ? 'حفظ التعديلات' : 'أضف الدواء'}</button>
    </form>
  );
}

/* ───────── app ───────── */
type Overlay =
  | { kind: 'snooze'; dose: Dose }
  | { kind: 'cell'; iso: string; period: number }
  | { kind: 'refill'; id: string }
  | { kind: 'delete'; id: string }
  | { kind: 'profile' }
  | null;

export default function Jura() {
  const { page, param, go, href } = useRoute<Page>('jura', PAGES, 'today');
  const [profiles, setProfiles] = usePersisted<Profile[]>('jura:profiles', SEED_PROFILES);
  const [meds, setMeds] = usePersisted<Med[]>('jura:meds', seedMeds);
  const [logs, setLogs] = usePersisted<Logs>('jura:logs', seedLogs);
  const [pid, setPid] = usePersisted<string>('jura:pid', 'me');
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [week, setWeek] = useState(0);
  const [day, setDay] = useState(todayIso);
  const [query, setQuery] = useState('');
  const [now, setNow] = useState(nowMinutes);
  const [toast, show] = useToast();

  useEffect(() => {
    const t = setInterval(() => setNow(nowMinutes()), 30_000);
    return () => clearInterval(t);
  }, []);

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
  useTitle(`${titles[page]} — جرعة`);

  const adjust = (id: string, by: number) => setMeds((all) => all.map((m) => (m.id === id ? { ...m, stock: Math.max(0, m.stock + by) } : m)));
  const act: DoseActions = {
    take: (d) => {
      const med = meds.find((m) => m.id === d.med.id);
      if (!med || med.stock < med.per || logs[d.key]?.status === 'taken') return;
      setLogs((l) => ({ ...l, [d.key]: { status: 'taken', at: now } }));
      adjust(med.id, -med.per);
      show(`سُجلت جرعة ${med.name}`);
    },
    skip: (d) => {
      setLogs((l) => ({ ...l, [d.key]: { status: 'skipped', at: now } }));
      show(`تم تخطي جرعة ${d.med.name}`);
    },
    snooze: (d) => setOverlay({ kind: 'snooze', dose: d }),
    undo: (d) => {
      if (logs[d.key]?.status === 'taken') adjust(d.med.id, d.med.per);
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
    show(`سنذكرك الساعة ${timeLabel(until)}`);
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
      setMeds((all) => [...all, { ...data, id, pid: profile.id, start: today }]);
      show('أُضيف الدواء إلى جدولك');
      go('med', id);
    }
  };
  const remove = (id: string) => {
    setMeds((all) => all.filter((m) => m.id !== id));
    setOverlay(null);
    show('حُذف الدواء');
    go('meds');
  };

  const row = (d: Dose) => <DoseRow key={d.key} d={d} act={act} href={href('med', d.med.id)} open={() => { setOverlay(null); go('med', d.med.id); }} />;
  const addLink = (
    <Link to={href('add')} go={() => go('add')} className={`${s.btn} ${s.btnPrimary}`}>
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
      <Empty icon="search" title="هذا الدواء لم يعد في القائمة" action={back('meds', 'العودة إلى أدويتي')} />
    </div>
  );

  /* ── today ── */
  const renderToday = () => (
    <div className={x.page}>
      <header className={x.head}>
        <div>
          <h1 className={x.h1}>جرعات اليوم</h1>
          <p>{gDate(today, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        </div>
        <span className={x.tally} aria-label={`أُخذت ${takenCount} من ${todays.length}`}>
          <b className={s.num}>{takenCount}/{todays.length}</b>
        </span>
      </header>
      <ProfileBar profiles={profiles} pid={profile.id} onPick={pick} />
      {next ? (
        <section className={x.next} aria-label="الجرعة التالية">
          <div className={x.nextPill}><Pill shape={next.med.shape} color={next.med.color} size={64} /></div>
          <div>
            <small>{next.state === 'late' ? 'فات وقتها، ما زال بإمكانك تسجيلها' : next.state === 'due' ? 'حان وقتها الآن' : 'الجرعة التالية'}</small>
            <strong>{next.med.name}</strong>
            <span>{timeLabel(next.state === 'snoozed' && next.until !== undefined ? next.until : next.time)}، {doseText(next.med)}</span>
          </div>
          <button type="button" className={x.nextBtn} onClick={() => act.take(next)} disabled={next.med.stock < next.med.per}>
            {next.med.stock < next.med.per ? 'المخزون لا يكفي' : 'أخذتها'}
          </button>
        </section>
      ) : todays.length ? (
        <section className={x.allDone}>
          <Icon name="check" size={28} />
          <strong>اكتملت جرعات اليوم</strong>
        </section>
      ) : null}
      {lowMeds.map((m) => (
        <Link key={m.id} to={href('med', m.id)} go={() => go('med', m.id)} className={x.refillNote}>
          <Icon name="alert" size={18} />
          <span>{m.name}: يكفي {daysText(daysLeft(m))}</span>
          <Icon name="chevL" size={16} />
        </Link>
      ))}
      {todays.length === 0 ? (
        <Empty icon="calendar" title="لا جرعات اليوم" hint={mine.length ? 'جدول هذا الملف لا يتضمن اليوم.' : 'أضف أول دواء ليظهر هنا.'} action={addLink} />
      ) : (
        <ol className={x.timeline}>
          {[...new Set(todays.map((d) => d.time))].map((t) => (
            <li key={t}>
              <h2 className={x.time}>{timeLabel(t)}</h2>
              {todays.filter((d) => d.time === t).map(row)}
            </li>
          ))}
        </ol>
      )}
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
        <button type="button" className={s.btn} onClick={() => setWeek(week - 1)} disabled={week <= -4} aria-label="الأسبوع السابق"><Icon name="chevR" size={18} /></button>
        <button type="button" className={s.btn} onClick={() => setWeek(0)} disabled={week === 0}>هذا الأسبوع</button>
        <button type="button" className={s.btn} onClick={() => setWeek(week + 1)} disabled={week >= 1} aria-label="الأسبوع التالي"><Icon name="chevL" size={18} /></button>
      </div>
      {mine.length === 0 ? (
        <Empty icon="grid" title="العلبة فارغة" hint="أضف دواءً لتمتلئ الخانات." action={addLink} />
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
                    <small className={s.num}>{Number(iso.slice(8))}</small>
                  </span>
                  {PERIODS.map((p, pi) => {
                    const cell = doses.filter((d) => periodOf(d.time) === pi);
                    const label = `${DAYS[weekday(iso)]} ${p.label}`;
                    if (!cell.length) return <span key={p.label} className={x.hole} role="img" aria-label={`${label}: خانة فارغة`} />;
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
          <p className={x.hint}>المس أي خانة لفتح غطائها وتسجيل ما فيها.</p>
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
          <p>{arCount(mine.length, 'دواء واحد', 'دواءان', 'أدوية', 'دواءً')} في ملف {profile.name}</p>
        </div>
      </header>
      <ProfileBar profiles={profiles} pid={profile.id} onPick={pick} />
      {addLink}
      {mine.length > 0 && <input className={s.input} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث باسم الدواء" aria-label="ابحث باسم الدواء" />}
      {mine.length === 0 ? (
        <Empty icon="heart" title="لا أدوية في هذا الملف" hint="أضف دواءً مع أوقاته ومخزونه." />
      ) : found.length === 0 ? (
        <Empty icon="search" title="لا نتائج مطابقة" action={<button type="button" className={s.btn} onClick={() => setQuery('')}>مسح البحث</button>} />
      ) : (
        <ul className={x.medList}>
          {found.map((m) => (
            <li key={m.id}>
              <Link to={href('med', m.id)} go={() => go('med', m.id)} className={x.medCard}>
                <Pill shape={m.shape} color={m.color} size={48} />
                <span className={s.grow}>
                  <strong>{m.name}</strong>
                  <small>{doseText(m)}، {m.times.map(timeLabel).join(' و ')}</small>
                  <small>{scheduleText(m.days)}</small>
                </span>
                <span className={`${x.count} ${isLow(m) ? x.countLow : ''}`}>
                  <b className={s.num}>{daysLeft(m)}</b>
                  <small>{isLow(m) ? `${dayWord(daysLeft(m))}، أعد الشراء` : dayWord(daysLeft(m))}</small>
                </span>
              </Link>
            </li>
          ))}
        </ul>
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
        <section className={x.hero}>
          <Pill shape={current.shape} color={current.color} size={88} />
          <h1 className={x.h1}>{current.name}</h1>
          <p>ملف {owner?.name}</p>
        </section>
        <section className={x.panel}>
          <h2>العد التنازلي لإعادة الشراء</h2>
          <p className={x.bigNum}>{current.stock === 1 || current.stock === 2 ? (
            <b>{current.stock === 1 ? 'حبة واحدة متبقية' : 'حبتان متبقيتان'}</b>
          ) : (
            <>
              <b className={s.num}>{current.stock}</b> {current.stock % 100 >= 3 && current.stock % 100 <= 10 ? 'حبات' : 'حبة'} متبقية
            </>
          )}، تكفي {daysText(left)}</p>
          <div className={x.meter} role="img" aria-label={`المخزون يكفي ${daysText(left)} من أصل 30`} dir="ltr">
            {Array.from({ length: 30 }, (_, i) => (
              <i key={i} className={i < left ? (isLow(current) ? x.segLow : x.segOn) : ''} />
            ))}
          </div>
          <p className={x.muted}>{left > 0 ? `ينفد تقريباً ${gDate(addDays(today, left + 1))}` : 'أعد الشراء اليوم'}</p>
          <button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={() => setOverlay({ kind: 'refill', id: current.id })}>
            <Icon name="plus" size={18} />
            أضف إلى المخزون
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
          <Link to={href('add', current.id)} go={() => go('add', current.id)} className={s.btn}>
            <Icon name="edit" size={18} />
            تعديل
          </Link>
          <button type="button" className={`${s.btn} ${s.btnDanger}`} onClick={() => setOverlay({ kind: 'delete', id: current.id })}>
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
              {streak > 0 && `، و${daysText(streak)} متتالية بلا نقص`}
            </p>
          </div>
        </header>
        <ProfileBar profiles={profiles} pid={profile.id} onPick={pick} />
        <div className={x.calendar}>
          {DAYS.map((d) => (
            <span key={d} className={x.calHead} aria-hidden="true">{d === 'الاثنين' ? 'ن' : d === 'الأربعاء' ? 'ر' : d[2]}</span>
          ))}
          {cells.map((c) => {
            const level = c.value === null ? '' : c.value === 100 ? x.full : c.value >= 50 ? x.part : x.low;
            return (
              <button
                key={c.iso}
                type="button"
                className={`${x.calDay} ${level}`}
                aria-pressed={c.iso === day}
                disabled={c.iso > today}
                onClick={() => setDay(c.iso)}
                aria-label={`${gDate(c.iso)}: ${c.value === null ? 'لا جرعات' : `${c.value}%`}`}
              >
                <b>{Number(c.iso.slice(8))}</b>
                <i aria-hidden="true">{c.value === null ? '' : c.value === 100 ? '●' : c.value >= 50 ? '◐' : '○'}</i>
              </button>
            );
          })}
        </div>
        <p className={x.legend}>
          <span>● كاملة</span>
          <span>◐ ناقصة</span>
          <span>○ أقل من النصف</span>
        </p>
        <h2 className={x.sub}>{day === today ? 'اليوم' : gDate(day, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
        {selected.length ? selected.map(row) : <Empty icon="calendar" title="لا جرعات في هذا اليوم" />}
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
              </li>
            );
          })}
        </ul>
        <button type="button" className={s.btn} onClick={() => setOverlay({ kind: 'profile' })}>
          <Icon name="users" size={18} />
          أضف فرداً من العائلة
        </button>
      </div>
    );
  };

  const views: Record<Page, () => React.ReactNode> = { today: renderToday, box: renderBox, meds: renderMeds, med: renderMed, add: renderAdd, log: renderLog };

  const refillMed = overlay?.kind === 'refill' ? meds.find((m) => m.id === overlay.id) : undefined;
  const deleteMed = overlay?.kind === 'delete' ? meds.find((m) => m.id === overlay.id) : undefined;
  const close = () => setOverlay(null);

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      aside={
        <div className={x.aside}>
          <b>جرعة</b>
          <p>منبّه أدوية لكل العائلة. علبة أسبوعية رقمية تعرف ما أُخذ وما بقي.</p>
          <div className={x.asidePills}>
            <Pill shape="capsule" color="amber" size={64} />
            <Pill shape="round" color="blue" size={52} />
            <Pill shape="oval" color="coral" size={58} />
          </div>
        </div>
      }
      tabs={
        <TabBar<Page>
          current={page === 'med' || page === 'add' ? 'meds' : page}
          href={(p) => href(p)}
          go={(p) => go(p)}
          items={[
            { id: 'today', label: 'اليوم', icon: 'clock', count: todays.filter((d) => d.state === 'due' || d.state === 'late').length },
            { id: 'box', label: 'العلبة', icon: 'grid' },
            { id: 'meds', label: 'أدويتي', icon: 'heart', count: lowMeds.length },
            { id: 'log', label: 'السجل', icon: 'calendar' },
          ]}
        />
      }
      overlay={
        <>
          {overlay?.kind === 'snooze' && (
            <Sheet title={`تأجيل ${overlay.dose.med.name}`} onClose={close}>
              <div className={x.sheetList}>
                {[10, 30, 60].map((m) => (
                  <button key={m} type="button" className={`${s.btn} ${x.big}`} onClick={() => snoozeBy(overlay.dose, m)}>بعد {m} دقيقة</button>
                ))}
              </div>
            </Sheet>
          )}
          {overlay?.kind === 'cell' && (
            <Sheet title={`${DAYS[weekday(overlay.iso)]}، ${PERIODS[overlay.period].label}`} onClose={close}>
              <div className={x.sheetList}>
                {overlay.iso > today && <p className={x.muted}>لا يمكن تسجيل جرعة قبل يومها.</p>}
                {dosesOn(mine, logs, overlay.iso, now)
                  .filter((d) => periodOf(d.time) === overlay.period)
                  .map((d) => (
                    <div key={d.key}>
                      <p className={x.muted}>{timeLabel(d.time)}</p>
                      {row(d)}
                    </div>
                  ))}
              </div>
            </Sheet>
          )}
          {refillMed && (
            <Sheet title={`مخزون ${refillMed.name}`} onClose={close}>
              <RefillForm
                onAdd={(n) => {
                  adjust(refillMed.id, n);
                  close();
                  show(`أضيف إلى المخزون: ${unitCount(n, 'حبة')}`);
                }}
              />
            </Sheet>
          )}
          {overlay?.kind === 'profile' && (
            <Sheet title="فرد جديد" onClose={close}>
              <ProfileForm
                onAdd={(name, relation) => {
                  const id = uid();
                  setProfiles((all) => [...all, { id, name, relation }]);
                  pick(id);
                  show(`أُنشئ ملف ${name}`);
                }}
              />
            </Sheet>
          )}
          {deleteMed && (
            <Dialog title={`حذف ${deleteMed.name}؟`} onClose={close}>
              <p>سيختفي الدواء من الجدول والعلبة والسجل.</p>
              <div className={s.row}>
                <button type="button" className={`${s.btn} ${s.btnDanger}`} onClick={() => remove(deleteMed.id)}>حذف الدواء</button>
                <button type="button" className={s.btn} onClick={close}>إبقاؤه</button>
              </div>
            </Dialog>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      {views[page]()}
    </PhoneStage>
  );
}

function RefillForm({ onAdd }: { onAdd: (n: number) => void }) {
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
      <label className={s.field}>
        <span>عدد الحبات الجديدة</span>
        <input className={s.input} type="text" inputMode="numeric" maxLength={3} value={value} onChange={(e) => setValue(latinDigits(e.target.value))} aria-invalid={tried && bad} />
        {tried && bad && (
          <small className={x.error} role="alert">أدخل عدداً من 1 إلى 500</small>
        )}
      </label>
      <button type="submit" className={`${s.btn} ${s.btnPrimary} ${x.big}`} disabled={pending}>{pending ? 'جارٍ الإضافة' : 'أضف إلى المخزون'}</button>
    </form>
  );
}

function ProfileForm({ onAdd }: { onAdd: (name: string, relation: string) => void }) {
  const [name, setName] = useState('');
  const [relation, setRelation] = useState('والدي');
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
      <label className={s.field}>
        <span>الاسم</span>
        <input className={s.input} value={name} onChange={(e) => setName(e.target.value)} maxLength={20} aria-invalid={tried && bad} />
        {tried && bad && (
          <small className={x.error} role="alert">اكتب اسماً من حرفين على الأقل</small>
        )}
      </label>
      <label className={s.field}>
        <span>صلة القرابة</span>
        <select className={s.input} value={relation} onChange={(e) => setRelation(e.target.value)}>
          {['والدي', 'والدتي', 'زوجتي', 'زوجي', 'ابني', 'ابنتي'].map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
      </label>
      <button type="submit" className={`${s.btn} ${s.btnPrimary} ${x.big}`} disabled={pending}>{pending ? 'جارٍ الإنشاء' : 'أنشئ الملف'}</button>
    </form>
  );
}
