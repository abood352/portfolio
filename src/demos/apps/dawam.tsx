import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/500.css';
import '@fontsource/tajawal/700.css';
import { useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { arCount, gDate, timeLabel, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, daysBetween, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, type Tone } from '../ui';
import x from './dawam.module.css';

/* ───────── البيانات ───────── */
const pages = ['punch', 'roster', 'timesheet', 'leaves', 'employee'] as const;
type Page = (typeof pages)[number];
type Href = (p: Page, param?: string) => string;
type Go = (p: Page, param?: string) => void;
type Say = (text: string, tone?: 'ok' | 'err') => void;

type ShiftKey = 'M' | 'E' | 'N' | 'O';
const SHIFTS: Record<ShiftKey, { name: string; short: string; start: number; end: number }> = {
  M: { name: 'صباحية', short: 'صباح', start: 420, end: 900 },
  E: { name: 'مسائية', short: 'مساء', start: 900, end: 1380 },
  N: { name: 'ليلية', short: 'ليل', start: 1380, end: 1860 },
  O: { name: 'راحة', short: 'راحة', start: 0, end: 0 },
};
const shiftKeys: ShiftKey[] = ['M', 'E', 'N', 'O'];
const GRACE = 5;

interface Person {
  id: string;
  no: number;
  name: string;
  role: string;
  site: string;
  mobile: string;
  pattern: string;
}
const defaultStaff: Person[] = [
  { id: 'e1', no: 1042, name: 'ريم العتيبي', role: 'مشرفة استقبال', site: 'north', mobile: '0551284630', pattern: 'MMMMMOO' },
  { id: 'e2', no: 1057, name: 'فهد القحطاني', role: 'أمن', site: 'north', mobile: '0504417392', pattern: 'NNNOOEE' },
  { id: 'e3', no: 1103, name: 'سلمى الزهراني', role: 'خدمة عملاء', site: 'sea', mobile: '0567730158', pattern: 'EEOMMMO' },
  { id: 'e4', no: 1188, name: 'محمد أشرف خان', role: 'فني تشغيل', site: 'north', mobile: '', pattern: 'MOEEEOM' },
  { id: 'e5', no: 1214, name: 'نورة الدوسري', role: 'خدمة عملاء', site: 'north', mobile: '0539062845', pattern: 'OMMEEOE' },
  { id: 'e6', no: 1236, name: 'عبدالرحمن بن عبدالعزيز آل الشيخ', role: 'أمن', site: 'sea', mobile: '0558195027', pattern: 'EOONNNN' },
  { id: 'e7', no: 1251, name: 'هند الحربي', role: 'فني تشغيل', site: 'sea', mobile: '0542603719', pattern: 'OEMOMEM' },
];
const teamFrom = (text: string): Person[] =>
  text
    .split('\n')
    .map((line) => line.split(/[,،]/).map((v) => v.trim()))
    .filter(([name]) => name)
    .slice(0, 40)
    .map(([name, role], i) => ({ id: `u${i + 1}`, no: 1001 + i, name, role: role || 'موظف', site: 'north', mobile: '', pattern: defaultStaff[i % defaultStaff.length].pattern }));

const sites = [
  { id: 'north', name: 'فرع الملقا، الرياض', radius: 120 },
  { id: 'sea', name: 'فرع الشاطئ، جدة', radius: 85 },
];
const spots = [
  { name: 'مكتب الاستقبال', x: 18, y: -12 },
  { name: 'موقف الموظفين', x: -58, y: 46 },
  { name: 'المقهى المقابل', x: 126, y: 78 },
];

interface Punch {
  in: number;
  out?: number;
  outside?: number;
  note?: string;
  review?: 'ok' | 'no';
  absent?: boolean;
  manual?: boolean;
}
type Punches = Record<string, Punch>;
type Overrides = Record<string, ShiftKey>;
type LeaveStatus = 'pending' | 'approved' | 'rejected';
interface Leave {
  id: string;
  emp: string;
  from: string;
  to: string;
  kind: string;
  status: LeaveStatus;
  no: string;
  /** shifts the cover employee had before this leave was approved */
  covered?: Record<string, ShiftKey>;
}
type Approvals = Record<string, { state: 'approved' | 'returned' | 'resent'; note?: string }>;
interface Store {
  day: string;
  since: string;
  team: Person[] | null;
  punches: Punches;
  leaves: Leave[];
  approvals: Approvals;
  overrides: Overrides;
}

const key = (emp: string, date: string) => `${emp}|${date}`;
const weekday = (iso: string) => new Date(`${iso}T12:00:00`).getDay();
const patternShift = (p: Person | undefined, date: string) => (p?.pattern[weekday(date)] ?? 'O') as ShiftKey;
const range = (from: string, n: number) => Array.from({ length: n }, (_, i) => addDays(from, i));
// local calendar date, so it agrees with the wall clock below
const todayIso = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
const nowMinutes = () => new Date().getHours() * 60 + new Date().getMinutes();

// minutes relative to shift start and end
const IN_OFFSETS = [-8, 3, -6, 1, -3, -11, 4];
const OUT_OFFSETS = [47, 2, 6, 11, 1, 23, 4];

function seed(): Store {
  const today = todayIso();
  const now = nowMinutes();
  const punches: Punches = {};
  const works = (id: string, date: string) => SHIFTS[patternShift(defaultStaff.find((p) => p.id === id), date)].end > 0;
  const pickWorking = (back: number, ids: string[]) => ids.find((id) => works(id, addDays(today, -back))) ?? ids[0];
  const sick = pickWorking(3, ['e3', 'e5', 'e1']);
  const absent = pickWorking(2, ['e5', 'e7', 'e1']);
  const late = pickWorking(4, ['e1', 'e4', 'e7']);
  const forgot = pickWorking(2, ['e4', 'e2', 'e6']);
  range(addDays(today, -6), 7).forEach((date, d) => {
    const back = 6 - d;
    defaultStaff.forEach((p, i) => {
      const sh = SHIFTS[patternShift(p, date)];
      if (!sh.end || (p.id === sick && back === 3) || (p.id === absent && back === 2)) return;
      // minutes since the midnight that opened this date
      const elapsed = back * 1440 + now;
      const inAt = sh.start + (p.id === late && back === 4 ? 31 : IN_OFFSETS[(i + d * 3) % 7]);
      const outAt = sh.end + OUT_OFFSETS[(i * 2 + d) % 7];
      if (inAt > elapsed) return;
      punches[key(p.id, date)] = outAt > elapsed ? { in: inAt } : { in: inAt, out: outAt };
    });
  });
  delete punches[key(forgot, addDays(today, -2))]?.out;
  punches[key('e3', addDays(today, -1))] = { in: 908, out: 1384, outside: 164, note: 'استلام طلبية من المستودع المجاور' };
  const sickDay = addDays(today, -3);
  const year = today.slice(0, 4);
  return {
    day: today,
    since: addDays(today, -6),
    team: null,
    punches,
    leaves: [
      { id: 'l1', no: `إج-${year}-0318`, emp: 'e1', from: addDays(today, 19), to: addDays(today, 32), kind: 'سنوية', status: 'pending' },
      { id: 'l2', no: `إج-${year}-0322`, emp: 'e2', from: addDays(today, 1), to: addDays(today, 1), kind: 'اضطرارية', status: 'pending' },
      { id: 'l3', no: `إج-${year}-0311`, emp: sick, from: sickDay, to: sickDay, kind: 'مرضية', status: 'approved' },
    ],
    approvals: {},
    overrides: {},
  };
}
/** Seeded records are rebuilt each new day so their dates never go stale; a saved staff list is kept. */
const fresh = (v: Store) => (!v.team && v.day !== todayIso() ? seed() : v);

/* ───────── الحسابات ───────── */
function calc(p: Punch | undefined, shift: ShiftKey) {
  const sh = SHIFTS[shift];
  const none = { worked: 0, late: 0, over: 0, early: 0 };
  if (!p || p.absent || p.review === 'no') return none;
  const scheduled = sh.end > 0;
  const lateRaw = scheduled ? p.in - sh.start : 0;
  const late = lateRaw > GRACE ? lateRaw : 0;
  if (p.out === undefined) return { ...none, late };
  const worked = p.out - p.in;
  const extra = scheduled ? p.out - sh.end : worked;
  return { worked, late, over: extra >= 15 ? extra : 0, early: scheduled && p.out < sh.end ? sh.end - p.out : 0 };
}
const hm = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
const toMinutes = (v: string) => {
  const [h, m] = v.split(':').map(Number);
  return h * 60 + m;
};
const dur = (m: number) => `${hm(m)} س`;
const dayName = (iso: string) => gDate(iso, { weekday: 'long' });
const shortDay = (iso: string) => gDate(iso, { day: 'numeric', month: 'numeric' });

function onLeave(leaves: Leave[], emp: string, date: string) {
  return leaves.some((l) => l.emp === emp && l.status === 'approved' && l.from <= date && date <= l.to);
}

interface Data {
  staff: Person[];
  own: boolean;
  since: string;
  person: (id: string) => Person | undefined;
  punches: Punches;
  setPunches: (f: (p: Punches) => Punches) => void;
  leaves: Leave[];
  setLeaves: (f: (l: Leave[]) => Leave[]) => void;
  approvals: Approvals;
  setApprovals: (f: (a: Approvals) => Approvals) => void;
  shiftOf: (emp: string, date: string) => ShiftKey;
  setShifts: (changes: Overrides) => void;
  setTeam: (team: Person[]) => void;
}

/** An overnight shift that has not reached its end yet is still running, not missing. */
const stillRunning = (date: string, shift: ShiftKey) =>
  date === todayIso() || (date === addDays(todayIso(), -1) && SHIFTS[shift].end > 1440 && nowMinutes() < SHIFTS[shift].end - 1440 + 60);

function sheetFor(data: Data, emp: string) {
  const days = range(addDays(todayIso(), -6), 7).map((date) => {
    const shift = data.shiftOf(emp, date);
    const punch = data.punches[key(emp, date)];
    const leave = onLeave(data.leaves, emp, date);
    const missing = !!punch && !punch.absent && punch.out === undefined && !stillRunning(date, shift);
    const absent = !punch && !leave && SHIFTS[shift].end > 0 && date >= data.since && !stillRunning(date, shift);
    const unreviewed = !!punch?.outside && !punch.review;
    return { date, shift, punch, leave, missing, absent, unreviewed, ...calc(punch, shift) };
  });
  const sum = (f: (d: (typeof days)[number]) => number) => days.reduce((a, d) => a + f(d), 0);
  return {
    days,
    worked: sum((d) => d.worked),
    late: sum((d) => d.late),
    over: sum((d) => d.over),
    issues: sum((d) => Number(d.missing) + Number(d.unreviewed) + Number(d.absent)),
    empty: days.every((d) => !d.punch),
  };
}

const approvalKey = (emp: string) => key(emp, todayIso());

function payrollCsv(data: Data) {
  const clock = (m?: number) => (m === undefined ? '' : timeLabel(m));
  const rows = [['الرقم', 'الاسم', 'التاريخ', 'الوردية', 'الحضور', 'الانصراف', 'ساعات العمل', 'التأخير', 'الإضافي', 'الحالة']];
  data.staff.forEach((p) => {
    sheetFor(data, p.id).days.forEach((d) => {
      const punched = d.punch && !d.punch.absent ? d.punch : undefined;
      const status = d.leave ? 'إجازة' : d.absent || d.punch?.absent ? 'غياب' : d.missing ? 'بلا انصراف' : d.unreviewed ? 'بانتظار المراجعة' : punched ? 'حضور' : SHIFTS[d.shift].end ? 'بلا بصمة' : 'راحة';
      rows.push([String(p.no), p.name, d.date, SHIFTS[d.shift].name, clock(punched?.in), clock(punched?.out), hm(d.worked), hm(d.late), hm(d.over), status]);
    });
  });
  // quote every cell and neutralise spreadsheet formulas in typed names
  const cell = (v: string) => `"${(/^[=+@-]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
  const url = URL.createObjectURL(new Blob(['\uFEFF' + rows.map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `dawam-${todayIso()}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ───────── Shared pieces ───────── */
function Status({ t, children }: { t: Tone; children: ReactNode }) {
  return <span className={`${x.status} ${x[t]}`}>{children}</span>;
}

function Blank({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className={x.blank}>
      <strong>{title}</strong>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}

/* Hour-ruled punch line: 06:00 to 10:00 the next day, right to left. */
const AXIS_FROM = 360;
const AXIS_TO = 2040;
const at = (m: number) => ((Math.max(AXIS_FROM, Math.min(AXIS_TO, m)) - AXIS_FROM) / (AXIS_TO - AXIS_FROM)) * 100;
const span = (from: number, to: number) => ({ insetInlineStart: `${at(from)}%`, inlineSize: `${at(to) - at(from)}%` });
const RULES = Array.from({ length: 15 }, (_, i) => AXIS_FROM + i * 120);

function DayLine({ shift, punch, missing }: { shift: ShiftKey; punch?: Punch; missing?: boolean }) {
  const sh = SHIFTS[shift];
  const real = punch && !punch.absent ? punch : undefined;
  const open = !!real && real.out === undefined;
  const label = [
    sh.end ? `المقرر من ${timeLabel(sh.start)} إلى ${timeLabel(sh.end)}` : 'يوم راحة',
    real ? `الحضور ${timeLabel(real.in)}، ${real.out === undefined ? 'بلا انصراف' : `الانصراف ${timeLabel(real.out)}`}` : 'لا توجد بصمة',
  ].join('. ');
  return (
    <div className={x.line} role="img" aria-label={label}>
      <div className={x.track}>
        {RULES.map((m) => (
          <i key={m} className={x.rule} style={{ insetInlineStart: `${at(m)}%` }} />
        ))}
        {sh.end > 0 && <span className={`${x.plan} ${x[`s${shift}`]}`} style={span(sh.start, sh.end)} />}
        {real && <span className={`${x.actual} ${open ? x.openEnd : ''}`} style={span(real.in, real.out ?? real.in + 90)} />}
        {open && missing && <b className={x.unknown} style={{ insetInlineStart: `${at(real.in + 100)}%` }}>؟</b>}
      </div>
      <div className={x.hours} aria-hidden="true">
        {RULES.filter((_, i) => i % 2 === 0).map((m) => (
          <span key={m} style={{ insetInlineStart: `${at(m)}%`, transform: `translateX(${at(m)}%)` }}>{(m / 60) % 24}</span>
        ))}
      </div>
    </div>
  );
}

/* ───────── رادار النطاق ───────── */
function Radar({ pos, onMove, radius, inside }: { pos: { x: number; y: number }; onMove: (p: { x: number; y: number }) => void; radius: number; inside: boolean }) {
  const svg = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);
  const clamp = (n: number) => Math.max(-180, Math.min(180, Math.round(n)));
  const place = (e: ReactPointerEvent) => {
    const r = svg.current?.getBoundingClientRect();
    if (!r) return;
    onMove({ x: clamp(((e.clientX - r.left) / r.width) * 400 - 200), y: clamp(((e.clientY - r.top) / r.height) * 400 - 200) });
  };
  const distance = Math.round(Math.hypot(pos.x, pos.y));
  return (
    <div className={x.scope}>
      <svg
        ref={svg}
        viewBox="-200 -200 400 400"
        role="img"
        aria-label={`خريطة النطاق: موقعك على بعد ${distance} متر من مركز الفرع، ${inside ? 'داخل' : 'خارج'} النطاق المسموح`}
        onPointerDown={(e) => {
          dragging.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          place(e);
        }}
        onPointerMove={(e) => dragging.current && place(e)}
        onPointerUp={() => (dragging.current = false)}
        onPointerCancel={() => (dragging.current = false)}
      >
        <rect x="-200" y="-200" width="400" height="400" className={x.ground} />
        <g className={x.streets}>
          <path d="M-200 96H200M-200 -112H200M-92 -200V200M84 -200V200M-200 150 60 -200" />
          <rect x="-44" y="-36" width="88" height="66" />
        </g>
        <circle r={radius} className={inside ? x.fence : x.fenceOut} />
        <line x1="0" y1="0" x2={pos.x} y2={pos.y} className={x.tether} />
        <circle r="6" className={x.centre} />
        <g transform={`translate(${pos.x} ${pos.y})`} className={inside ? x.me : x.meOut}>
          {inside ? <circle r="8" /> : <path d="M0 -10 10 8H-10Z" />}
        </g>
      </svg>
    </div>
  );
}

/* ───────── صفحة البصمة ───────── */
function PunchPage({ data, me, setMe, say, href, go }: { data: Data; me: string; setMe: (id: string) => void; say: Say; href: Href; go: Go }) {
  const today = todayIso();
  const [chosenSite, setSiteId] = useState<string | null>(null);
  const siteId = chosenSite ?? data.person(me)?.site ?? sites[0].id;
  const [pos, setPos] = useState({ x: spots[1].x, y: spots[1].y });
  const [time, setTime] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const site = sites.find((v) => v.id === siteId) ?? sites[0];
  const distance = Math.round(Math.hypot(pos.x, pos.y));
  const inside = distance <= site.radius;
  const yesterday = addDays(today, -1);
  const last = data.punches[key(me, yesterday)];
  const carried = !!last && !last.absent && last.out === undefined && data.shiftOf(me, yesterday) === 'N' && nowMinutes() + 1440 - last.in <= 960;
  const day = carried ? yesterday : today;
  const shift = data.shiftOf(me, day);
  const sh = SHIFTS[shift];
  const punch = data.punches[key(me, day)];
  const done = punch?.out !== undefined;
  const phase = punch ? 'out' : 'in';
  const clock = time ?? hm(nowMinutes()).padStart(5, '0');
  const returned = data.approvals[approvalKey(me)];
  const leave = onLeave(data.leaves, me, today);
  const result = calc(punch, shift);
  const move = (dx: number, dy: number) => setPos((p) => ({ x: Math.max(-180, Math.min(180, p.x + dx)), y: Math.max(-180, Math.min(180, p.y + dy)) }));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!clock) return setError('حدد الوقت.');
    if (!inside && note.trim().length < 5) return setError(`خارج النطاق بـ ${distance - site.radius} م. اكتب السبب.`);
    let at = toMinutes(clock);
    if (punch) {
      if (at <= punch.in) at += 1440;
      if (at - punch.in > 960) return setError('وقت الانصراف يتجاوز 16 ساعة بعد الحضور. تحقق من الوقت.');
    }
    setError('');
    run(() => {
      data.setPunches((all) => {
        const k = key(me, day);
        const flag = inside ? {} : { outside: distance, note: note.trim(), review: undefined };
        return { ...all, [k]: punch ? { ...all[k], out: at, ...flag } : { in: at, ...flag } };
      });
      data.setApprovals((a) => {
        const next = { ...a };
        delete next[approvalKey(me)];
        return next;
      });
      setNote('');
      setTime(null);
      say(punch ? `انصراف ${timeLabel(at)}` : `حضور ${timeLabel(at)}`);
    });
  };
  const present = data.staff.flatMap((p) => {
    const open = [today, yesterday].find((d) => {
      const r = data.punches[key(p.id, d)];
      return r && !r.absent && r.out === undefined && stillRunning(d, data.shiftOf(p.id, d));
    });
    return open ? [{ p, since: data.punches[key(p.id, open)].in }] : [];
  });
  return (
    <div className={x.punch}>
      <section className={x.ticket}>
        <header>
          <h1 className={x.title}>تسجيل الحضور</h1>
          <p className={x.sub}>{dayName(today)} {gDate(today)}</p>
        </header>
        <div className={x.formGrid}>
          <label className={x.field}>
            <span>الموظف</span>
            <select className={x.input} value={me} onChange={(e) => (setMe(e.target.value), setSiteId(null), setTime(null), setError(''))}>
              {data.staff.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </label>
          <label className={x.field}>
            <span>الفرع</span>
            <select className={x.input} value={siteId} onChange={(e) => setSiteId(e.target.value)}>
              {sites.map((v) => (
                <option key={v.id} value={v.id}>{v.name}</option>
              ))}
            </select>
          </label>
        </div>
        {returned?.state === 'returned' && (
          <div className={x.notice}>
            <span>أعاد المشرف السجل: {returned.note}</span>
            <button type="button" className={`${x.btn} ${x.sm}`} onClick={() => (data.setApprovals((a) => ({ ...a, [approvalKey(me)]: { ...returned, state: 'resent' } })), say('أُرسل السجل'))}>أرسل السجل</button>
          </div>
        )}
        <div className={x.shiftCard}>
          <strong>{sh.end ? `الوردية ال${sh.name}` : 'يوم راحة'}</strong>
          <span>{sh.end ? `من ${timeLabel(sh.start)} إلى ${timeLabel(sh.end)}، مهلة التأخير ${GRACE} دقائق` : 'كل ساعات اليوم إضافي'}</span>
          {leave && <Status t="warn">لديك إجازة معتمدة اليوم</Status>}
        </div>
        <DayLine shift={shift} punch={punch} />
        {punch && (
          <dl className={x.times}>
            <div>
              <dt>الحضور</dt>
              <dd>{timeLabel(punch.in)}</dd>
            </div>
            <div>
              <dt>الانصراف</dt>
              <dd>{punch.out === undefined ? 'لم يسجل' : timeLabel(punch.out)}</dd>
            </div>
            <div>
              <dt>التأخير</dt>
              <dd className={result.late ? x.badText : undefined}>{dur(result.late)}</dd>
            </div>
            <div>
              <dt>الإضافي</dt>
              <dd className={result.over ? x.good : undefined}>{dur(result.over)}</dd>
            </div>
          </dl>
        )}
        {done ? (
          <div className={x.doneBox}>
            <strong>ساعات اليوم {dur(result.worked)}</strong>
            <Link to={href('employee', me)} go={() => go('employee', me)} className={`${x.btn} ${x.sm}`}>افتح سجلي</Link>
          </div>
        ) : (
          <form onSubmit={submit} className={x.stack} noValidate>
            <label className={x.field}>
              <span>الوقت</span>
              <input type="time" className={x.input} value={clock} onChange={(e) => setTime(e.target.value)} />
            </label>
            {!inside && (
              <label className={x.field}>
                <span>سبب البصمة من خارج النطاق</span>
                <input className={x.input} value={note} onChange={(e) => setNote(e.target.value)} placeholder="مثال: مهمة خارج الفرع" />
              </label>
            )}
            {error && <p className={x.error} role="alert">{error}</p>}
            <button type="submit" className={`${x.btn} ${x.btnPrimary} ${x.stamp}`} disabled={pending}>
              <Icon name={phase === 'in' ? 'clock' : 'logout'} />
              {pending ? 'جار التسجيل' : phase === 'in' ? 'سجّل الحضور' : 'سجّل الانصراف'}
            </button>
          </form>
        )}
        <h2 className={x.h2}>على رأس العمل الآن</h2>
        {present.length ? (
          <ul className={x.present}>
            {present.map(({ p, since }) => (
              <li key={p.id}>
                <Link to={href('employee', p.id)} go={() => go('employee', p.id)} className={x.personLink}>
                  <span>{p.name}</span>
                </Link>
                <span className={x.muted}>منذ {timeLabel(since)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className={x.muted}>لا أحد مسجل حضوره الآن.</p>
        )}
      </section>
      <section className={x.radarCol}>
        <h2 className={x.h2}>موقعك من الفرع</h2>
        <Radar pos={pos} onMove={setPos} radius={site.radius} inside={inside} />
        <p className={`${x.verdict} ${inside ? x.good : x.warnText}`} aria-live="polite">
          <span>{inside ? 'داخل النطاق' : 'خارج النطاق'}: <b className={x.num}>{distance}</b> م من المركز، المسموح <b className={x.num}>{site.radius}</b> م</span>
        </p>
        <div className={x.presets}>
          {spots.map((sp) => (
            <button key={sp.name} type="button" className={x.chip} aria-pressed={pos.x === sp.x && pos.y === sp.y} onClick={() => setPos({ x: sp.x, y: sp.y })}>{sp.name}</button>
          ))}
        </div>
        <div className={x.pad} role="group" aria-label="تحريك موقعك 20 متراً">
          <button type="button" onClick={() => move(-20, 0)} aria-label="غرباً">←</button>
          <button type="button" onClick={() => move(0, -20)} aria-label="شمالاً">↑</button>
          <button type="button" onClick={() => move(0, 20)} aria-label="جنوباً">↓</button>
          <button type="button" onClick={() => move(20, 0)} aria-label="شرقاً">→</button>
        </div>
        <p className={x.hint}>اسحب النقطة لتغيير موقعك</p>
      </section>
    </div>
  );
}

/* ───────── جدول الورديات ───────── */
function RosterPage({ data, say, href, go }: { data: Data; say: Say; href: Href; go: Go }) {
  const today = todayIso();
  const [week, setWeek] = useState(0);
  const [swap, setSwap] = useState(false);
  const [first, setFirst] = useState<{ emp: string; date: string } | null>(null);
  const [edit, setEdit] = useState<{ emp: string; date: string } | null>(null);
  const [undo, setUndo] = useState<Overrides | null>(null);
  const days = range(addDays(today, week * 7 - weekday(today)), 7);
  const [branch, setBranch] = useState('all');
  const staff = data.staff.filter((p) => branch === 'all' || p.site === branch);
  const person = data.person;
  const copyWeek = () => {
    const lines = [`ورديات ${gDate(days[0])} إلى ${gDate(days[6])}${branch === 'all' ? '' : `، ${sites.find((v) => v.id === branch)?.name}`}`];
    days.forEach((d) => {
      lines.push('', `${dayName(d)} ${shortDay(d)}`);
      (['M', 'E', 'N'] as ShiftKey[]).forEach((k) => {
        const names = staff.filter((p) => data.shiftOf(p.id, d) === k && !onLeave(data.leaves, p.id, d)).map((p) => p.name);
        lines.push(`${SHIFTS[k].name}: ${names.join('، ') || 'لا أحد'}`);
      });
      const away = staff.filter((p) => onLeave(data.leaves, p.id, d)).map((p) => p.name);
      if (away.length) lines.push(`إجازة: ${away.join('، ')}`);
    });
    const failed = () => say('تعذر النسخ. اسمح بالوصول إلى الحافظة.', 'err');
    if (!navigator.clipboard) return failed();
    navigator.clipboard.writeText(lines.join('\n')).then(() => say('نُسخ الأسبوع'), failed);
  };
  const counts = (date: string, k: ShiftKey) => staff.filter((p) => data.shiftOf(p.id, date) === k && !onLeave(data.leaves, p.id, date)).length;
  const gaps = days.flatMap((d) => (['M', 'E', 'N'] as ShiftKey[]).filter((k) => counts(d, k) === 0).map((k) => `${dayName(d)} (${SHIFTS[k].short})`));
  const shortRest = (emp: string, date: string) => {
    const a = SHIFTS[data.shiftOf(emp, addDays(date, -1))];
    const b = SHIFTS[data.shiftOf(emp, date)];
    return a.end > 0 && b.end > 0 && b.start + 1440 - a.end < 660;
  };
  const pick = (emp: string, date: string) => {
    if (!swap) return setEdit({ emp, date });
    if (!first) return setFirst({ emp, date });
    if (first.emp === emp && first.date === date) return setFirst(null);
    const a = data.shiftOf(first.emp, first.date);
    const b = data.shiftOf(emp, date);
    setUndo({ [key(first.emp, first.date)]: a, [key(emp, date)]: b });
    data.setShifts({ [key(first.emp, first.date)]: b, [key(emp, date)]: a });
    setFirst(null);
    say('بُدلت الورديتان');
  };
  const assign = (k: ShiftKey) => {
    if (!edit) return;
    const id = key(edit.emp, edit.date);
    setUndo({ [id]: data.shiftOf(edit.emp, edit.date) });
    data.setShifts({ [id]: k });
    setEdit(null);
    say('حُفظت الوردية');
  };
  return (
    <div className={x.page}>
      <div className={x.head}>
        <div>
          <h1 className={x.title}>جدول الأسبوع</h1>
          <p className={x.sub}>من {gDate(days[0])} إلى {gDate(days[6])}</p>
        </div>
        <div className={x.row}>
          <button type="button" className={`${x.btn} ${x.sm}`} onClick={() => setWeek(week - 1)} disabled={week <= -1} aria-label="الأسبوع السابق"><Icon name="chevR" /></button>
          <button type="button" className={`${x.btn} ${x.sm}`} onClick={() => setWeek(0)} disabled={week === 0}>هذا الأسبوع</button>
          <button type="button" className={`${x.btn} ${x.sm}`} onClick={() => setWeek(week + 1)} disabled={week >= 2} aria-label="الأسبوع التالي"><Icon name="chevL" /></button>
          <button type="button" className={`${x.btn} ${swap ? x.btnPrimary : ''}`} aria-pressed={swap} onClick={() => (setSwap(!swap), setFirst(null))}>
            <Icon name="swap" />
            تبديل
          </button>
          <button type="button" className={x.textBtn} onClick={copyWeek}>نسخ للواتساب</button>
        </div>
      </div>
      <div className={x.segmented} role="group" aria-label="الفرع">
        {[{ id: 'all', name: 'كل الفروع' }, ...sites].map((v) => (
          <button key={v.id} type="button" aria-pressed={branch === v.id} onClick={() => (setBranch(v.id), setFirst(null))}>{v.name}</button>
        ))}
      </div>
      <div className={x.notice} aria-live="polite">
        <span>
          {swap
            ? first
              ? `اختر الخانة الثانية للتبديل مع ${person(first.emp)?.name} يوم ${dayName(first.date)}.`
              : 'اختر الخانة الأولى للتبديل.'
            : !staff.length
              ? 'لا يوجد موظفون في هذا الفرع.'
              : gaps.length
              ? `ورديات بلا تغطية: ${gaps.slice(0, 4).join('، ')}${gaps.length > 4 ? ` و${gaps.length - 4} أخرى` : ''}.`
              : 'كل الورديات مغطاة هذا الأسبوع.'}
        </span>
        {undo && (
          <button type="button" className={`${x.btn} ${x.sm}`} onClick={() => (data.setShifts(undo), setUndo(null), say('أُلغي التغيير'))}>تراجع</button>
        )}
      </div>
      <div className={x.scroll}>
        <table className={x.grid}>
          <thead>
            <tr>
              <th scope="col">الموظف</th>
              {days.map((d) => (
                <th key={d} scope="col" className={d === today ? x.today : undefined}>
                  {dayName(d)}
                  <small>{shortDay(d)}{d === today ? ' اليوم' : ''}</small>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {staff.map((p) => (
              <tr key={p.id}>
                <th scope="row">
                  <Link to={href('employee', p.id)} go={() => go('employee', p.id)} className={x.rowName}>
                    {p.name}
                    <small>{p.role}</small>
                  </Link>
                </th>
                {days.map((d) => {
                  const k = data.shiftOf(p.id, d);
                  const away = onLeave(data.leaves, p.id, d);
                  const tight = !away && shortRest(p.id, d);
                  const picked = first?.emp === p.id && first.date === d;
                  return (
                    <td key={d} className={d === today ? x.today : undefined}>
                      <button
                        type="button"
                        className={`${x.cell} ${away ? x.sLeave : x[`s${k}`]} ${picked ? x.picked : ''}`}
                        aria-pressed={swap ? picked : undefined}
                        aria-label={`${p.name}، ${dayName(d)}: ${away ? 'إجازة' : SHIFTS[k].name}${tight ? '، أقل من 11 س راحة' : ''}`}
                        onClick={() => pick(p.id, d)}
                      >
                        {away ? 'إجازة' : SHIFTS[k].short}
                        {tight && <span className={x.tight}>أقل من 11 س راحة</span>}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
          <tfoot>
            {(['M', 'E', 'N'] as ShiftKey[]).map((k) => (
              <tr key={k}>
                <th scope="row">تغطية {SHIFTS[k].short}</th>
                {days.map((d) => (
                  <td key={d} className={counts(d, k) ? x.cover : x.gap}>{counts(d, k) || 'ناقص'}</td>
                ))}
              </tr>
            ))}
          </tfoot>
        </table>
      </div>
      {edit && (
        <Dialog title={`وردية ${person(edit.emp)?.name} يوم ${dayName(edit.date)}`} onClose={() => setEdit(null)}>
          {onLeave(data.leaves, edit.emp, edit.date) && <p className={x.error}>الموظف في إجازة معتمدة هذا اليوم.</p>}
          <div className={x.choices}>
            {shiftKeys.map((k) => (
              <button key={k} type="button" className={`${x.cell} ${x[`s${k}`]}`} aria-pressed={data.shiftOf(edit.emp, edit.date) === k} onClick={() => assign(k)}>
                {SHIFTS[k].name}
                {SHIFTS[k].end > 0 && <small>{`${timeLabel(SHIFTS[k].start)} إلى ${timeLabel(SHIFTS[k].end)}`}</small>}
              </button>
            ))}
          </div>
          <button type="button" className={x.btn} onClick={() => setEdit(null)}>إلغاء</button>
        </Dialog>
      )}
    </div>
  );
}

/* ───────── اعتماد سجلات الدوام ───────── */
function TimesheetPage({ data, say, href, go }: { data: Data; say: Say; href: Href; go: Go }) {
  const [filter, setFilter] = useState<'all' | 'issues' | 'open'>('all');
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');
  const [teamError, setTeamError] = useState('');
  const staff = data.staff;
  const saveTeam = (e: FormEvent) => {
    e.preventDefault();
    const team = teamFrom(text);
    if (!team.length) return setTeamError('لا توجد أسماء. اكتب اسماً في كل سطر.');
    data.setTeam(team);
    setEditing(false);
    setFilter('all');
    setQ('');
    say('حُفظت القائمة');
  };
  const rows = staff
    .map((p) => ({ p, sheet: sheetFor(data, p.id), state: data.approvals[approvalKey(p.id)]?.state }))
    .filter((r) => r.p.name.includes(q.trim()) && (filter === 'all' || (filter === 'issues' ? r.sheet.issues > 0 : r.state !== 'approved')));
  const ready = staff.filter((p) => {
    const sheet = sheetFor(data, p.id);
    const state = data.approvals[approvalKey(p.id)]?.state;
    return !sheet.issues && !sheet.empty && (!state || state === 'resent');
  });
  const approved = staff.filter((p) => data.approvals[approvalKey(p.id)]?.state === 'approved').length;
  return (
    <div className={x.page}>
      <div className={x.head}>
        <div>
          <h1 className={x.title}>اعتماد السجلات</h1>
          <p className={x.sub}>آخر 7 أيام. المعتمد <span className={x.num}>{approved}</span> من <span className={x.num}>{staff.length}</span></p>
        </div>
        <div className={x.row}>
          <button type="button" className={x.textBtn} onClick={() => payrollCsv(data)}>تصدير CSV</button>
          <button type="button" className={x.textBtn} onClick={() => (setEditing(true), setText(data.own ? staff.map((p) => `${p.name}، ${p.role}`).join('\n') : ''), setTeamError(''))}>موظفوك</button>
          <button
            type="button"
            className={`${x.btn} ${x.btnPrimary}`}
            disabled={!ready.length}
            onClick={() => {
              data.setApprovals((a) => ({ ...a, ...Object.fromEntries(ready.map((p) => [approvalKey(p.id), { state: 'approved' as const }])) }));
              say(`اعتُمد ${arCount(ready.length, 'سجل واحد', 'سجلان', 'سجلات', 'سجلاً')}`);
            }}
          >
            اعتمد الجاهزة ({ready.length})
          </button>
        </div>
      </div>
      {editing && (
        <Dialog title="موظفوك" onClose={() => setEditing(false)}>
          <form onSubmit={saveTeam} className={x.stack} noValidate>
            <label className={x.field}>
              <span>الاسم، المسمى (سطر لكل موظف)</span>
              <textarea className={`${x.input} ${x.teamArea}`} rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder="خالد السبيعي، أمن" />
            </label>
            <p className={x.hint}>حفظ القائمة يمسح البصمات والإجازات والاعتمادات الحالية.</p>
            {teamError && <p className={x.error} role="alert">{teamError}</p>}
            <button type="submit" className={`${x.btn} ${x.btnPrimary}`}>احفظ القائمة</button>
          </form>
        </Dialog>
      )}
      <div className={x.filters}>
        <div className={x.segmented} role="group" aria-label="تصفية السجلات">
          {([['all', 'الكل'], ['issues', 'تحتاج معالجة'], ['open', 'غير معتمدة']] as const).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}</button>
          ))}
        </div>
        <input className={x.input} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث باسم الموظف" aria-label="ابحث باسم الموظف" />
      </div>
      {rows.length ? (
        <div className={x.scroll}>
          <table className={x.register}>
            <thead>
              <tr>
                <th scope="col">الموظف</th>
                <th scope="col">
                  <span className={x.week}>
                    {range(addDays(todayIso(), -6), 7).map((d) => (
                      <span key={d}>{gDate(d, { day: 'numeric' })}</span>
                    ))}
                  </span>
                </th>
                <th scope="col">ساعات</th>
                <th scope="col">تأخير</th>
                <th scope="col">إضافي</th>
                <th scope="col">الحالة</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ p, sheet, state }) => (
                <tr key={p.id}>
                  <th scope="row">
                    <Link to={href('employee', p.id)} go={() => go('employee', p.id)} className={x.rowName}>
                      {p.name}
                      <small>{p.role}</small>
                    </Link>
                  </th>
                  <td><Strip days={sheet.days} /></td>
                  <td>{hm(sheet.worked)}</td>
                  <td className={sheet.late ? x.badText : undefined}>{hm(sheet.late)}</td>
                  <td className={sheet.over ? x.good : undefined}>{hm(sheet.over)}</td>
                  <td>
                    {state === 'approved' ? (
                      <Status t="ok">معتمد</Status>
                    ) : sheet.issues ? (
                      <Status t="bad">{arCount(sheet.issues, 'ملاحظة', 'ملاحظتان', 'ملاحظات', 'ملاحظة')}</Status>
                    ) : sheet.empty ? (
                      <Status t="info">لا بصمات بعد</Status>
                    ) : (
                      <Status t={state === 'returned' ? 'warn' : 'info'}>{state === 'returned' ? 'معاد للتصحيح' : state === 'resent' ? 'أعيد إرساله' : 'جاهز'}</Status>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">المجموع</th>
                <td />
                <td>{hm(rows.reduce((n, r) => n + r.sheet.worked, 0))}</td>
                <td>{hm(rows.reduce((n, r) => n + r.sheet.late, 0))}</td>
                <td>{hm(rows.reduce((n, r) => n + r.sheet.over, 0))}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      ) : (
        <Blank title="لا توجد سجلات مطابقة" action={<button type="button" className={`${x.btn} ${x.sm}`} onClick={() => (setQ(''), setFilter('all'))}>امسح التصفية</button>} />
      )}
    </div>
  );
}

function Strip({ days }: { days: ReturnType<typeof sheetFor>['days'] }) {
  const label = days.map((d) => `${dayName(d.date)}: ${d.punch && !d.punch.absent ? dur(d.worked) : d.leave ? 'إجازة' : d.absent || d.punch?.absent ? 'غياب' : 'بلا بصمة'}`).join('، ');
  return (
    <span className={x.week} role="img" aria-label={label}>
      {days.map((d) => (
        <span
          key={d.date}
          className={d.missing || d.unreviewed || d.absent || d.punch?.absent ? x.dayBad : d.leave ? x.sLeave : d.late ? x.dayLate : d.punch ? x.sM : x.sO}
        >
          {d.leave ? 'إ' : d.absent || d.punch?.absent ? 'غ' : d.missing ? '؟' : d.worked ? Math.round(d.worked / 60) : ''}
        </span>
      ))}
    </span>
  );
}

/* ───────── سجل الموظف ───────── */
function EmployeePage({ data, emp, say, href, go }: { data: Data; emp: Person; say: Say; href: Href; go: Go }) {
  const sheet = sheetFor(data, emp.id);
  const approval = data.approvals[approvalKey(emp.id)];
  const [start, setStart] = useState('');
  const [fix, setFix] = useState<string | null>(null);
  const [out, setOut] = useState('');
  const [error, setError] = useState('');
  const [returning, setReturning] = useState(false);
  const [note, setNote] = useState('');
  const patch = (date: string, change: Partial<Punch>) =>
    data.setPunches((all) => ({ ...all, [key(emp.id, date)]: { ...all[key(emp.id, date)], ...change } }));
  const saveFix = (e: FormEvent) => {
    e.preventDefault();
    if (!fix) return;
    const punch = data.punches[key(emp.id, fix)];
    if (!punch && !start) return setError('أدخل وقت الحضور.');
    if (!out) return setError('أدخل وقت الانصراف.');
    const from = punch ? punch.in : toMinutes(start);
    let at = toMinutes(out);
    if (at <= from) at += 1440;
    if (at - from > 960) return setError('المدة تتجاوز 16 س. صحح الوقت.');
    patch(fix, punch ? { out: at } : { in: from, out: at, manual: true });
    setFix(null);
    say(punch ? 'أُضيف الانصراف' : 'أُضيفت البصمة');
  };
  const sendBack = (e: FormEvent) => {
    e.preventDefault();
    if (note.trim().length < 5) return setError('اكتب ملاحظة لا تقل عن 5 أحرف.');
    data.setApprovals((a) => ({ ...a, [approvalKey(emp.id)]: { state: 'returned', note: note.trim() } }));
    setReturning(false);
    say('أُعيد السجل');
  };
  const leaves = data.leaves.filter((l) => l.emp === emp.id);
  return (
    <div className={x.page}>
      <Link to={href('timesheet')} go={() => go('timesheet')} className={x.back}>
        <Icon name="arrowR" size={18} />
        كل السجلات
      </Link>
      <div className={x.head}>
        <div>
          <div>
            <h1 className={x.title}>{emp.name}</h1>
            <p className={x.sub}>{emp.role}</p>
            <p className={x.empMeta}>
              رقم <span className={x.num}>{emp.no}</span>، {sites.find((v) => v.id === emp.site)?.name}، <span className={x.num}>{emp.mobile || 'لا يوجد جوال'}</span>
            </p>
          </div>
        </div>
        <div className={x.row}>
          {approval?.state === 'approved' ? (
            <>
              <Status t="ok">السجل معتمد</Status>
              <button type="button" className={`${x.btn} ${x.sm}`} onClick={() => data.setApprovals((a) => Object.fromEntries(Object.entries(a).filter(([k]) => k !== approvalKey(emp.id))))}>
                ألغِ الاعتماد
              </button>
            </>
          ) : (
            <>
              <button type="button" className={x.btn} onClick={() => (setReturning(true), setNote(''), setError(''))}>أعد للتصحيح</button>
              <button
                type="button"
                className={`${x.btn} ${x.btnPrimary}`}
                disabled={sheet.issues > 0 || sheet.empty}
                onClick={() => (data.setApprovals((a) => ({ ...a, [approvalKey(emp.id)]: { state: 'approved' } })), say('اعتُمد السجل'))}
              >
                اعتمد السجل
              </button>
            </>
          )}
        </div>
      </div>
      {approval?.state === 'returned' && <p className={x.notice}>معاد للتصحيح: {approval.note}</p>}
      {approval?.state === 'resent' && <p className={x.notice}>أعاد الموظف إرساله. ملاحظتك: {approval.note}</p>}
      {sheet.empty && <p className={x.notice}>لا بصمات بعد</p>}
      {sheet.issues > 0 && <p className={x.error}>عالج الأيام المعلَّمة أدناه قبل الاعتماد.</p>}
      <ul className={x.days}>
        {sheet.days.map((d) => (
          <li key={d.date} className={d.missing || d.unreviewed || d.absent ? x.flagged : undefined}>
            <div>
              <strong>{dayName(d.date)} {shortDay(d.date)}</strong>
              <small>{SHIFTS[d.shift].end ? SHIFTS[d.shift].name : 'راحة'}</small>
            </div>
            <div>
              {d.punch && !d.punch.absent ? `${timeLabel(d.punch.in)} إلى ${d.punch.out === undefined ? 'بلا انصراف' : timeLabel(d.punch.out)}` : d.leave ? 'إجازة' : d.absent || d.punch?.absent ? 'غياب' : 'لا توجد بصمة'}
              <small>
                {[d.late ? `تأخير ${dur(d.late)}` : '', d.over ? `إضافي ${dur(d.over)}` : '', d.early ? `انصراف مبكر ${dur(d.early)}` : '', d.punch?.manual ? 'إدخال يدوي' : '', d.punch?.review === 'no' ? 'بصمة مرفوضة' : '']
                  .filter(Boolean)
                  .join('، ')}
              </small>
              {d.punch?.outside && (
                <small className={x.outNote}>من خارج النطاق ({d.punch.outside} م): {d.punch.note}</small>
              )}
            </div>
            <div className={x.dayLine}>
              <DayLine shift={d.shift} punch={d.punch} missing={d.missing} />
            </div>
            <div className={x.row}>
              {d.missing && (
                <button type="button" className={`${x.btn} ${x.sm}`} onClick={() => (setFix(d.date), setOut(''), setError(''))}>أضف انصراف</button>
              )}
              {d.absent && (
                <>
                  <button type="button" className={`${x.btn} ${x.sm}`} onClick={() => (setFix(d.date), setStart(''), setOut(''), setError(''))}>أضف بصمة</button>
                  <button type="button" className={`${x.btn} ${x.sm}`} onClick={() => (patch(d.date, { in: 0, absent: true }), say('اعتُمد الغياب'))}>اعتمد الغياب</button>
                </>
              )}
              {d.punch?.absent && approval?.state !== 'approved' && (
                <button type="button" className={`${x.btn} ${x.sm}`} onClick={() => data.setPunches((all) => Object.fromEntries(Object.entries(all).filter(([k]) => k !== key(emp.id, d.date))))}>ألغِ الغياب</button>
              )}
              {d.unreviewed && (
                <>
                  <button type="button" className={`${x.btn} ${x.sm}`} onClick={() => (patch(d.date, { review: 'ok' }), say('قُبلت البصمة'))}>اقبل البصمة</button>
                  <button type="button" className={`${x.btn} ${x.sm} ${x.btnDanger}`} onClick={() => (patch(d.date, { review: 'no' }), say('رُفضت البصمة'))}>ارفض البصمة</button>
                </>
              )}
              {d.punch?.review && approval?.state !== 'approved' && (
                <button type="button" className={`${x.btn} ${x.sm}`} onClick={() => patch(d.date, { review: undefined })}>أعد المراجعة</button>
              )}
            </div>
          </li>
        ))}
      </ul>
      <p className={x.totals}>
        <span>ساعات العمل <b>{dur(sheet.worked)}</b></span>
        <span>التأخير <b>{dur(sheet.late)}</b></span>
        <span>الإضافي <b>{dur(sheet.over)}</b></span>
        <span>الإضافي × 1.5 <b>{dur(Math.round(sheet.over * 1.5))}</b></span>
      </p>
      <p className={x.hint}>التأخير بعد مهلة {GRACE} دقائق، والإضافي من 15 دقيقة.</p>
      <h2 className={x.h2}>الإجازات</h2>
      {leaves.length ? (
        <ul className={x.present}>
          {leaves.map((l) => (
            <li key={l.id}>
              <span>{l.no}، {l.kind}: من {gDate(l.from)} إلى {gDate(l.to)}</span>
              <Status t={statusTone[l.status]}>{statusName[l.status]}</Status>
            </li>
          ))}
        </ul>
      ) : (
        <p className={x.muted}>لا توجد إجازات مسجلة.</p>
      )}
      {fix && (
        <Dialog title={`${data.punches[key(emp.id, fix)] ? 'انصراف' : 'بصمة'} يوم ${dayName(fix)}`} onClose={() => setFix(null)}>
          <form onSubmit={saveFix} className={x.stack} noValidate>
            {!data.punches[key(emp.id, fix)] && (
              <label className={x.field}>
                <span>وقت الحضور</span>
                <input type="time" className={x.input} value={start} onChange={(e) => setStart(e.target.value)} />
              </label>
            )}
            <label className={x.field}>
              <span>وقت الانصراف</span>
              <input type="time" className={x.input} value={out} onChange={(e) => setOut(e.target.value)} />
            </label>
            {error && <p className={x.error} role="alert">{error}</p>}
            <button type="submit" className={`${x.btn} ${x.btnPrimary}`}>احفظ البصمة</button>
          </form>
        </Dialog>
      )}
      {returning && (
        <Dialog title="إعادة للتصحيح" onClose={() => setReturning(false)}>
          <form onSubmit={sendBack} className={x.stack} noValidate>
            <label className={x.field}>
              <span>ملاحظة للموظف</span>
              <textarea className={x.input} rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
            </label>
            {error && <p className={x.error} role="alert">{error}</p>}
            <button type="submit" className={`${x.btn} ${x.btnPrimary}`}>أعد السجل</button>
          </form>
        </Dialog>
      )}
    </div>
  );
}

/* ───────── الإجازات والتعارض ───────── */
const statusName: Record<LeaveStatus, string> = { pending: 'بانتظار القرار', approved: 'معتمدة', rejected: 'مرفوضة' };
const statusTone: Record<LeaveStatus, Tone> = { pending: 'warn', approved: 'ok', rejected: 'bad' };

function conflictsOf(data: Data, leave: Leave) {
  const list: string[] = [];
  const { person, staff } = data;
  const role = person(leave.emp)?.role;
  data.leaves
    .filter((o) => o.id !== leave.id && o.status !== 'rejected' && o.from <= leave.to && o.to >= leave.from)
    .forEach((o) => {
      const p = person(o.emp);
      if (o.emp === leave.emp) list.push('يتقاطع مع طلب آخر للموظف نفسه');
      else if (p?.role === role) list.push(`توجد إجازة ${o.status === 'approved' ? 'معتمدة' : 'مطلوبة'} ل${p?.name} (الدور نفسه) في الفترة نفسها`);
    });
  range(leave.from, daysBetween(leave.from, leave.to) + 1).forEach((d) => {
    const k = data.shiftOf(leave.emp, d);
    if (k === 'O') return;
    const others = staff.filter((p) => p.id !== leave.emp && data.shiftOf(p.id, d) === k && !onLeave(data.leaves, p.id, d));
    if (!others.length) list.push(`${dayName(d)} ${shortDay(d)}: الوردية ال${SHIFTS[k].name} تبقى بلا أحد`);
  });
  return [...new Set(list)];
}

function LeaveCard({ data, leave, say }: { data: Data; leave: Leave; say: Say }) {
  const [confirm, setConfirm] = useState(false);
  const [cover, setCover] = useState('');
  const { person, staff } = data;
  const p = person(leave.emp);
  const conflicts = leave.status === 'pending' ? conflictsOf(data, leave) : [];
  const dates = range(leave.from, daysBetween(leave.from, leave.to) + 1);
  const candidates = staff.filter((c) => c.id !== leave.emp && dates.every((d) => data.shiftOf(c.id, d) === 'O' || data.shiftOf(leave.emp, d) === 'O') && !dates.some((d) => onLeave(data.leaves, c.id, d)));
  const chosen = candidates.some((c) => c.id === cover) ? cover : '';
  const setStatus = (status: LeaveStatus, covered?: Leave['covered']) => data.setLeaves((all) => all.map((l) => (l.id === leave.id ? { ...l, status, covered } : l)));
  const reopen = () => {
    if (leave.covered) data.setShifts(leave.covered);
    setStatus('pending');
  };
  const approve = () => {
    const changes: Overrides = {};
    const before: Overrides = {};
    dates.forEach((d) => {
      const k = data.shiftOf(leave.emp, d);
      if (!chosen || k === 'O') return;
      changes[key(chosen, d)] = k;
      before[key(chosen, d)] = data.shiftOf(chosen, d);
    });
    data.setShifts(changes);
    setStatus('approved', before);
    say(chosen ? `اعتُمدت الإجازة وأُسندت الورديات إلى ${person(chosen)?.name}` : 'اعتُمدت الإجازة');
  };
  return (
    <li className={x.leave}>
      <div className={x.spread}>
        <strong>{p?.name}</strong>
        <small className={x.reqNo}>{leave.no}</small>
        <Status t={statusTone[leave.status]}>{statusName[leave.status]}</Status>
      </div>
      <p className={x.muted}>{leave.kind}، من {gDate(leave.from)} إلى {gDate(leave.to)} ({arCount(dates.length, 'يوم واحد', 'يومان', 'أيام', 'يوماً')})</p>
      {leave.status === 'pending' && (
        <>
          {conflicts.length ? (
            <ul className={x.conflicts}>
              {conflicts.map((c) => (
                <li key={c}><Icon name="alert" size={16} />{c}</li>
              ))}
            </ul>
          ) : (
            <p className={x.clear}><Icon name="check" size={16} />لا تعارض مع الجدول</p>
          )}
          <label className={x.field}>
            <span>بديل يغطي الورديات</span>
            <select className={x.input} value={chosen} onChange={(e) => setCover(e.target.value)} disabled={!candidates.length}>
              <option value="">{candidates.length ? 'بلا بديل' : 'لا يوجد موظف متفرغ لكل الأيام'}</option>
              {candidates.map((c) => (
                <option key={c.id} value={c.id}>{c.name} ({c.role})</option>
              ))}
            </select>
          </label>
          <div className={x.row}>
            <button type="button" className={`${x.btn} ${x.btnPrimary} ${x.sm}`} onClick={approve}>اعتمد الإجازة</button>
            <button type="button" className={`${x.btn} ${x.sm} ${x.btnDanger}`} onClick={() => setConfirm(true)}>ارفض الطلب</button>
          </div>
        </>
      )}
      {leave.status !== 'pending' && (
        <button type="button" className={`${x.btn} ${x.sm}`} onClick={reopen}>أعد فتح الطلب</button>
      )}
      {confirm && (
        <Dialog title="رفض طلب الإجازة" onClose={() => setConfirm(false)}>
          <p>طلب {p?.name} رقم {leave.no}.</p>
          <div className={x.row}>
            <button type="button" className={`${x.btn} ${x.btnDanger}`} onClick={() => (setStatus('rejected'), setConfirm(false), say('رُفض الطلب'))}>أكد الرفض</button>
            <button type="button" className={x.btn} onClick={() => setConfirm(false)}>إلغاء</button>
          </div>
        </Dialog>
      )}
    </li>
  );
}

function LeavesPage({ data, say }: { data: Data; say: Say }) {
  const today = todayIso();
  const staff = data.staff;
  const [emp, setEmp] = useState(staff[0].id);
  const [kind, setKind] = useState('سنوية');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [error, setError] = useState('');
  const [status, setStatus] = useState<LeaveStatus | 'all'>('all');
  const [pending, run] = usePending();
  const earliest = kind === 'سنوية' ? today : addDays(today, -14);
  const shown = data.leaves.filter((l) => status === 'all' || l.status === status);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!from || !to) return setError('حدد تاريخ البداية والنهاية.');
    if (from < earliest) return setError(kind === 'سنوية' ? 'السنوية لا تبدأ قبل اليوم. غيّر التاريخ.' : 'أقدم تاريخ مقبول قبل 14 يوماً. غيّر التاريخ.');
    if (to < from) return setError('تاريخ النهاية قبل تاريخ البداية.');
    if (daysBetween(from, to) > 29) return setError('الحد الأقصى للطلب الواحد 30 يوماً.');
    if (data.leaves.some((l) => l.emp === emp && l.status !== 'rejected' && l.from <= to && l.to >= from)) return setError('للموظف طلب قائم يتقاطع مع هذه الفترة.');
    setError('');
    run(() => {
      data.setLeaves((all) => {
        const next = Math.max(322, ...all.map((l) => Number(l.no.slice(-4)))) + 1;
        return [{ id: uid(), no: `إج-${today.slice(0, 4)}-${String(next).padStart(4, '0')}`, emp, kind, from, to, status: 'pending' }, ...all];
      });
      setFrom('');
      setTo('');
      setStatus('all');
      say('أُرسل طلب الإجازة');
    });
  };
  return (
    <div className={x.page}>
      <div className={x.head}>
        <div>
          <h1 className={x.title}>الإجازات</h1>
        </div>
        <div className={x.segmented} role="group" aria-label="حالة الطلبات">
          {([['all', 'الكل'], ['pending', 'معلقة'], ['approved', 'معتمدة'], ['rejected', 'مرفوضة']] as const).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={status === id} onClick={() => setStatus(id)}>{label}</button>
          ))}
        </div>
      </div>
      <div className={x.leaveLayout}>
        {shown.length ? (
          <ul className={x.leaveList}>
            {shown.map((l) => (
              <LeaveCard key={l.id} data={data} leave={l} say={say} />
            ))}
          </ul>
        ) : (
          <Blank title={data.leaves.length ? 'لا توجد طلبات بهذه الحالة' : 'لا توجد طلبات بعد'} action={data.leaves.length ? <button type="button" className={`${x.btn} ${x.sm}`} onClick={() => setStatus('all')}>اعرض الكل</button> : undefined} />
        )}
        <form className={x.newLeave} onSubmit={submit} noValidate>
          <h2 className={x.h2}>طلب جديد</h2>
          <label className={x.field}>
            <span>الموظف</span>
            <select className={x.input} value={emp} onChange={(e) => setEmp(e.target.value)}>
              {staff.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </label>
          <label className={x.field}>
            <span>النوع</span>
            <select className={x.input} value={kind} onChange={(e) => setKind(e.target.value)}>
              <option>سنوية</option>
              <option>مرضية</option>
              <option>اضطرارية</option>
            </select>
          </label>
          <label className={x.field}>
            <span>من</span>
            <input type="date" className={x.input} min={earliest} value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className={x.field}>
            <span>إلى</span>
            <input type="date" className={x.input} min={from || earliest} value={to} onChange={(e) => setTo(e.target.value)} />
          </label>
          {error && <p className={x.error} role="alert">{error}</p>}
          <button type="submit" className={`${x.btn} ${x.btnPrimary}`} disabled={pending}>{pending ? 'جار الإرسال' : 'أرسل الطلب'}</button>
        </form>
      </div>
    </div>
  );
}

/* ───────── الغلاف ───────── */
const nav: { id: Page; label: string }[] = [
  { id: 'punch', label: 'البصمة' },
  { id: 'roster', label: 'الورديات' },
  { id: 'timesheet', label: 'السجلات' },
  { id: 'leaves', label: 'الإجازات' },
];
const titles: Record<Page, string> = { punch: 'البصمة', roster: 'الورديات', timesheet: 'السجلات', leaves: 'الإجازات', employee: 'سجل الموظف' };

export default function Dawam() {
  const { page, param, go, href } = useRoute('dawam', pages, pages[0]);
  const [toast, say] = useToast();
  const [me, setMe] = usePersisted('dawam:me', 'e1');
  const [stored, setStore] = usePersisted<Store>('dawam:v2', seed);
  const store = fresh(stored);
  const { punches, leaves, approvals, overrides } = store;
  const staff = store.team ?? defaultStaff;
  const person = (id: string) => staff.find((p) => p.id === id);
  const update = (change: (v: Store) => Partial<Store>) =>
    setStore((old) => {
      const v = fresh(old);
      return { ...v, ...change(v) };
    });
  useTitle(`${titles[page]} | دوام`);
  // a saved staff list already holds only the visitor's records
  useStartBlank(() =>
    setStore((old) => (old.team ? old : { ...old, day: todayIso(), since: todayIso(), team: defaultStaff, punches: {}, leaves: [], approvals: {}, overrides: {} })),
  );
  const data: Data = {
    staff,
    own: !!store.team,
    since: store.since,
    person,
    punches,
    setPunches: (f) => update((v) => ({ punches: f(v.punches) })),
    leaves,
    setLeaves: (f) => update((v) => ({ leaves: f(v.leaves) })),
    approvals,
    setApprovals: (f) => update((v) => ({ approvals: f(v.approvals) })),
    shiftOf: (emp, date) => overrides[key(emp, date)] ?? patternShift(person(emp), date),
    setShifts: (changes) => update((v) => ({ overrides: { ...v.overrides, ...changes } })),
    setTeam: (team) => {
      setMe(team[0].id);
      setStore({ ...seed(), since: todayIso(), team, punches: {}, leaves: [], approvals: {}, overrides: {} });
    },
  };
  const waiting = leaves.filter((l) => l.status === 'pending').length;
  const selected = person(param);
  const active: Page = page === 'employee' ? 'timesheet' : page;
  return (
    <div className={x.theme}>
      <header className={x.top}>
        <Link to={href('punch')} go={() => go('punch')} className={x.brand}>
          دوام
        </Link>
        <nav className={x.nav} aria-label="أقسام دوام">
          {nav.map((n) => (
            <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={active === n.id} className={x.navLink}>
              <span>{n.label}</span>
              {n.id === 'leaves' && waiting > 0 && <b className={x.count} aria-label={`${waiting} بانتظار القرار`}>({waiting})</b>}
            </Link>
          ))}
        </nav>
      </header>
      <main className={x.main}>
        {page === 'punch' && <PunchPage data={data} me={person(me) ? me : staff[0].id} setMe={setMe} say={say} href={href} go={go} />}
        {page === 'roster' && <RosterPage data={data} say={say} href={href} go={go} />}
        {page === 'timesheet' && <TimesheetPage data={data} say={say} href={href} go={go} />}
        {page === 'leaves' && <LeavesPage key={staff[0].id} data={data} say={say} />}
        {page === 'employee' &&
          (selected ? (
            <EmployeePage key={selected.id} data={data} emp={selected} say={say} href={href} go={go} />
          ) : (
            <Blank
              title="لم نعثر على هذا الموظف"
              hint="الرابط قديم. افتح السجلات."
              action={<Link to={href('timesheet')} go={() => go('timesheet')} className={`${x.btn} ${x.btnPrimary}`}>العودة إلى السجلات</Link>}
            />
          ))}
      </main>
      <Toast toast={toast} />
    </div>
  );
}
