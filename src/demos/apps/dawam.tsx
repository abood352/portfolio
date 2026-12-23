import '@fontsource/cairo/400.css';
import '@fontsource/cairo/600.css';
import '@fontsource/cairo/700.css';
import '@fontsource/reem-kufi/700.css';
import { useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { arCount, Empty, gDate, timeLabel, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, daysBetween, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Avatar, Dialog, Link, s, Tag, Toast, type Tone } from '../ui';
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

const staff = [
  { id: 'e1', name: 'ريم العتيبي', role: 'مشرفة استقبال', pattern: 'MMMMMOO' },
  { id: 'e2', name: 'فهد القحطاني', role: 'أمن', pattern: 'NNNOOEE' },
  { id: 'e3', name: 'سلمى الزهراني', role: 'خدمة عملاء', pattern: 'EEOMMMO' },
  { id: 'e4', name: 'ماجد الشهري', role: 'فني تشغيل', pattern: 'MOEEEOM' },
  { id: 'e5', name: 'نورة الدوسري', role: 'خدمة عملاء', pattern: 'OMMEEOE' },
  { id: 'e6', name: 'تركي المطيري', role: 'أمن', pattern: 'EOONNNN' },
  { id: 'e7', name: 'هند الحربي', role: 'فني تشغيل', pattern: 'OEMOMEM' },
];
type Person = (typeof staff)[number];
const person = (id: string) => staff.find((p) => p.id === id);

const sites = [
  { id: 'north', name: 'فرع الملقا، الرياض', radius: 100 },
  { id: 'sea', name: 'فرع الشاطئ، جدة', radius: 70 },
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
}
type Approvals = Record<string, { state: 'approved' | 'returned'; note?: string }>;

const key = (emp: string, date: string) => `${emp}|${date}`;
const weekday = (iso: string) => new Date(`${iso}T12:00:00`).getDay();
const baseShift = (emp: string, date: string) => (person(emp)?.pattern[weekday(date)] ?? 'O') as ShiftKey;
const range = (from: string, n: number) => Array.from({ length: n }, (_, i) => addDays(from, i));

function seedPunches(): Punches {
  const today = todayIso();
  const out: Punches = {};
  range(addDays(today, -6), 6).forEach((date, d) => {
    staff.forEach((p, i) => {
      const sh = SHIFTS[baseShift(p.id, date)];
      if (!sh.end) return;
      const j = (i * 7 + d * 5) % 23;
      out[key(p.id, date)] = { in: sh.start + j - 9, out: sh.end + ((i * 11 + d * 13) % 70) - 10 };
    });
  });
  const open = (emp: string, back: number) => {
    const k = key(emp, addDays(today, -back));
    if (out[k]) delete out[k].out;
    else out[k] = { in: 424 };
  };
  open('e4', 2);
  const k = key('e3', addDays(today, -1));
  out[k] = { in: 908, out: 1384, outside: 164, note: 'استلام طلبية من المستودع المجاور' };
  staff.slice(1, 4).forEach((p, i) => {
    const sh = SHIFTS[baseShift(p.id, today)];
    if (sh.end) out[key(p.id, today)] = { in: sh.start + i * 6 - 4 };
  });
  return out;
}

const seedLeaves = (): Leave[] => {
  const t = todayIso();
  return [
    { id: 'l1', emp: 'e3', from: addDays(t, 2), to: addDays(t, 4), kind: 'سنوية', status: 'pending' },
    { id: 'l2', emp: 'e5', from: addDays(t, 3), to: addDays(t, 5), kind: 'سنوية', status: 'pending' },
    { id: 'l3', emp: 'e2', from: addDays(t, 9), to: addDays(t, 10), kind: 'اضطرارية', status: 'approved' },
  ];
};

/* ───────── الحسابات ───────── */
function calc(p: Punch | undefined, shift: ShiftKey) {
  const sh = SHIFTS[shift];
  const none = { worked: 0, late: 0, over: 0, early: 0 };
  if (!p || p.review === 'no') return none;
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
const dayName = (iso: string) => gDate(iso, { weekday: 'long' });
const shortDay = (iso: string) => gDate(iso, { day: 'numeric', month: 'numeric' });

function onLeave(leaves: Leave[], emp: string, date: string) {
  return leaves.some((l) => l.emp === emp && l.status === 'approved' && l.from <= date && date <= l.to);
}

interface Data {
  punches: Punches;
  setPunches: (f: (p: Punches) => Punches) => void;
  leaves: Leave[];
  setLeaves: (f: (l: Leave[]) => Leave[]) => void;
  approvals: Approvals;
  setApprovals: (f: (a: Approvals) => Approvals) => void;
  shiftOf: (emp: string, date: string) => ShiftKey;
  setShifts: (changes: Overrides) => void;
}

function sheetFor(data: Data, emp: string) {
  const days = range(addDays(todayIso(), -6), 7).map((date) => {
    const shift = data.shiftOf(emp, date);
    const punch = data.punches[key(emp, date)];
    const missing = !!punch && punch.out === undefined && date < todayIso();
    const unreviewed = !!punch?.outside && !punch.review;
    return { date, shift, punch, missing, unreviewed, ...calc(punch, shift) };
  });
  const sum = (f: (d: (typeof days)[number]) => number) => days.reduce((a, d) => a + f(d), 0);
  return {
    days,
    worked: sum((d) => d.worked),
    late: sum((d) => d.late),
    over: sum((d) => d.over),
    issues: sum((d) => Number(d.missing) + Number(d.unreviewed)),
  };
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
        <circle r="198" className={x.disc} />
        <g className={x.streets}>
          <path d="M-198 96H198M-198 -112H198M-92 -198V198M84 -198V198M-198 150 60 -198" />
          <rect x="-44" y="-36" width="88" height="66" rx="6" />
        </g>
        {[50, 100, 150].map((r) => (
          <circle key={r} r={r} className={x.ring} />
        ))}
        <path d="M-198 0H198M0 -198V198" className={x.ring} />
        <g className={x.sweep}>
          <path d="M0 0 0 -196A196 196 0 0 1 138.6 -138.6Z" />
          <line x1="0" y1="0" x2="138.6" y2="-138.6" />
        </g>
        <circle r={radius} className={inside ? x.fence : x.fenceOut} />
        <line x1="0" y1="0" x2={pos.x} y2={pos.y} className={x.tether} />
        <circle r="6" className={x.centre} />
        <g transform={`translate(${pos.x} ${pos.y})`} className={inside ? x.me : x.meOut}>
          <circle r="17" className={x.halo} />
          {inside ? <circle r="8" /> : <path d="M0 -10 10 8H-10Z" />}
        </g>
      </svg>
    </div>
  );
}

/* ───────── صفحة البصمة ───────── */
function PunchPage({ data, me, setMe, say, href, go }: { data: Data; me: string; setMe: (id: string) => void; say: Say; href: Href; go: Go }) {
  const today = todayIso();
  const [siteId, setSiteId] = useState(sites[0].id);
  const [pos, setPos] = useState({ x: spots[1].x, y: spots[1].y });
  const [time, setTime] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const site = sites.find((v) => v.id === siteId) ?? sites[0];
  const distance = Math.round(Math.hypot(pos.x, pos.y));
  const inside = distance <= site.radius;
  const shift = data.shiftOf(me, today);
  const sh = SHIFTS[shift];
  const punch = data.punches[key(me, today)];
  const done = punch?.out !== undefined;
  const phase = punch ? 'out' : 'in';
  const defaultTime = phase === 'in' ? (sh.end ? sh.start + 12 : 480) : sh.end ? (sh.end + 40) % 1440 : 1000;
  const clock = time ?? hm(defaultTime).padStart(5, '0');
  const leave = onLeave(data.leaves, me, today);
  const result = calc(punch, shift);
  const move = (dx: number, dy: number) => setPos((p) => ({ x: Math.max(-180, Math.min(180, p.x + dx)), y: Math.max(-180, Math.min(180, p.y + dy)) }));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!clock) return setError('حدد وقت البصمة.');
    if (!inside && note.trim().length < 5) return setError('أنت خارج النطاق. اكتب سبباً لا يقل عن 5 أحرف ليراجعه المشرف.');
    let at = toMinutes(clock);
    if (punch) {
      if (at <= punch.in) at += 1440;
      if (at - punch.in > 960) return setError('وقت الانصراف يتجاوز 16 ساعة بعد الحضور. تحقق من الوقت.');
    }
    setError('');
    run(() => {
      data.setPunches((all) => {
        const k = key(me, today);
        const flag = inside ? {} : { outside: distance, note: note.trim(), review: undefined };
        return { ...all, [k]: punch ? { ...all[k], out: at, ...flag } : { in: at, ...flag } };
      });
      data.setApprovals((a) => {
        const next = { ...a };
        delete next[me];
        return next;
      });
      setNote('');
      setTime(null);
      say(punch ? `سُجل انصرافك الساعة ${timeLabel(at)}` : `سُجل حضورك الساعة ${timeLabel(at)}`);
    });
  };
  const present = staff.filter((p) => {
    const r = data.punches[key(p.id, today)];
    return r && r.out === undefined;
  });
  return (
    <div className={x.punch}>
      <section className={x.radarCol}>
        <h1 className={x.title}>بصمة اليوم</h1>
        <p className={x.sub}>{dayName(today)} {gDate(today)}</p>
        <Radar pos={pos} onMove={setPos} radius={site.radius} inside={inside} />
        <p className={`${x.verdict} ${inside ? x.in : x.out}`} aria-live="polite">
          <Icon name={inside ? 'check' : 'alert'} size={20} />
          <span>{inside ? 'داخل النطاق' : 'خارج النطاق'}: <b className={s.num}>{distance}</b> م من المركز، المسموح <b className={s.num}>{site.radius}</b> م</span>
        </p>
        <div className={x.presets}>
          {spots.map((sp) => (
            <button key={sp.name} type="button" className={x.chip} aria-pressed={pos.x === sp.x && pos.y === sp.y} onClick={() => setPos({ x: sp.x, y: sp.y })}>{sp.name}</button>
          ))}
        </div>
        <div className={x.pad} role="group" aria-label="تحريك موقعك التجريبي 20 متراً">
          <button type="button" onClick={() => move(-20, 0)} aria-label="غرباً">←</button>
          <button type="button" onClick={() => move(0, -20)} aria-label="شمالاً">↑</button>
          <button type="button" onClick={() => move(0, 20)} aria-label="جنوباً">↓</button>
          <button type="button" onClick={() => move(20, 0)} aria-label="شرقاً">→</button>
        </div>
        <p className={x.hint}>الموقع محاكاة: اسحب النقطة على الرادار أو استخدم الأزرار.</p>
      </section>
      <section className={x.ticket}>
        <div className={s.formGrid}>
          <label className={s.field}>
            <span>الموظف</span>
            <select className={s.input} value={me} onChange={(e) => (setMe(e.target.value), setTime(null), setError(''))}>
              {staff.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </label>
          <label className={s.field}>
            <span>الفرع</span>
            <select className={s.input} value={siteId} onChange={(e) => setSiteId(e.target.value)}>
              {sites.map((v) => (
                <option key={v.id} value={v.id}>{v.name}</option>
              ))}
            </select>
          </label>
        </div>
        <div className={x.shiftCard}>
          <strong>{sh.end ? `الوردية ال${sh.name}` : 'يوم راحة'}</strong>
          <span>{sh.end ? `من ${timeLabel(sh.start)} إلى ${timeLabel(sh.end)}، مهلة التأخير ${GRACE} دقائق` : 'أي ساعات تسجلها اليوم تُحسب عملاً إضافياً'}</span>
          {leave && <Tag t="warn">لديك إجازة معتمدة اليوم</Tag>}
        </div>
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
              <dd className={result.late ? x.bad : undefined}>{hm(result.late)}</dd>
            </div>
            <div>
              <dt>الإضافي</dt>
              <dd className={result.over ? x.good : undefined}>{hm(result.over)}</dd>
            </div>
          </dl>
        )}
        {done ? (
          <div className={x.doneBox}>
            <Icon name="check" size={28} />
            <strong>اكتمل دوامك اليوم: {hm(result.worked)} ساعة</strong>
            <Link to={href('employee', me)} go={() => go('employee', me)} className={`${s.btn} ${s.sm}`}>عرض سجلي</Link>
          </div>
        ) : (
          <form onSubmit={submit} className={s.stack} noValidate>
            <label className={s.field}>
              <span>وقت البصمة (محاكاة)</span>
              <input type="time" className={s.input} value={clock} onChange={(e) => setTime(e.target.value)} />
            </label>
            {!inside && (
              <label className={s.field}>
                <span>سبب البصمة من خارج النطاق</span>
                <input className={s.input} value={note} onChange={(e) => setNote(e.target.value)} placeholder="مثال: مهمة خارج الفرع" />
              </label>
            )}
            {error && <p className={x.error} role="alert">{error}</p>}
            <button type="submit" className={`${s.btn} ${s.btnPrimary} ${x.stamp}`} disabled={pending}>
              <Icon name={phase === 'in' ? 'clock' : 'logout'} />
              {pending ? 'جار التسجيل' : phase === 'in' ? (inside ? 'تسجيل الحضور' : 'تسجيل حضور بانتظار المراجعة') : inside ? 'تسجيل الانصراف' : 'تسجيل انصراف بانتظار المراجعة'}
            </button>
          </form>
        )}
        <h2 className={x.h2}>على رأس العمل الآن</h2>
        {present.length ? (
          <ul className={x.present}>
            {present.map((p) => (
              <li key={p.id}>
                <Link to={href('employee', p.id)} go={() => go('employee', p.id)} className={x.personLink}>
                  <Avatar name={p.name} />
                  <span>{p.name}</span>
                </Link>
                <span className={x.muted}>منذ {timeLabel(data.punches[key(p.id, today)].in)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className={x.muted}>لا أحد مسجل حضوره الآن.</p>
        )}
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
    say('تم تبديل الورديتين');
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
        <div className={s.row}>
          <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => setWeek(week - 1)} disabled={week <= -1} aria-label="الأسبوع السابق"><Icon name="chevR" /></button>
          <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => setWeek(0)} disabled={week === 0}>هذا الأسبوع</button>
          <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => setWeek(week + 1)} disabled={week >= 2} aria-label="الأسبوع التالي"><Icon name="chevL" /></button>
          <button type="button" className={`${s.btn} ${swap ? s.btnPrimary : ''}`} aria-pressed={swap} onClick={() => (setSwap(!swap), setFirst(null))}>
            <Icon name="swap" />
            وضع التبديل
          </button>
        </div>
      </div>
      <div className={x.notice} aria-live="polite">
        <span>
          {swap
            ? first
              ? `اختر الخانة الثانية للتبديل مع ${person(first.emp)?.name} يوم ${dayName(first.date)}.`
              : 'اختر الخانة الأولى للتبديل.'
            : gaps.length
              ? `ورديات بلا تغطية: ${gaps.slice(0, 4).join('، ')}${gaps.length > 4 ? ` و${gaps.length - 4} أخرى` : ''}.`
              : 'كل الورديات مغطاة هذا الأسبوع.'}
        </span>
        {undo && (
          <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => (data.setShifts(undo), setUndo(null), say('تم التراجع'))}>تراجع عن آخر تغيير</button>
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
                        aria-label={`${p.name}، ${dayName(d)}: ${away ? 'إجازة' : SHIFTS[k].name}${tight ? '، راحة قصيرة' : ''}`}
                        onClick={() => pick(p.id, d)}
                      >
                        {away ? 'إجازة' : SHIFTS[k].short}
                        {tight && <span className={x.tight}>راحة قصيرة</span>}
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
          <button type="button" className={s.btn} onClick={() => setEdit(null)}>إلغاء</button>
        </Dialog>
      )}
    </div>
  );
}

/* ───────── اعتماد سجلات الدوام ───────── */
function TimesheetPage({ data, say, href, go }: { data: Data; say: Say; href: Href; go: Go }) {
  const [filter, setFilter] = useState<'all' | 'issues' | 'open'>('all');
  const [q, setQ] = useState('');
  const rows = staff
    .map((p) => ({ p, sheet: sheetFor(data, p.id), state: data.approvals[p.id]?.state }))
    .filter((r) => r.p.name.includes(q.trim()) && (filter === 'all' || (filter === 'issues' ? r.sheet.issues > 0 : r.state !== 'approved')));
  const ready = staff.filter((p) => !sheetFor(data, p.id).issues && !data.approvals[p.id]);
  const approved = staff.filter((p) => data.approvals[p.id]?.state === 'approved').length;
  return (
    <div className={x.page}>
      <div className={x.head}>
        <div>
          <h1 className={x.title}>اعتماد السجلات</h1>
          <p className={x.sub}>آخر 7 أيام. المعتمد <span className={s.num}>{approved}</span> من <span className={s.num}>{staff.length}</span></p>
        </div>
        <button
          type="button"
          className={`${s.btn} ${s.btnPrimary}`}
          disabled={!ready.length}
          onClick={() => {
            data.setApprovals((a) => ({ ...a, ...Object.fromEntries(ready.map((p) => [p.id, { state: 'approved' as const }])) }));
            say(`اعتُمد ${arCount(ready.length, 'سجل واحد', 'سجلان', 'سجلات', 'سجلاً')}`);
          }}
        >
          اعتماد السجلات السليمة ({ready.length})
        </button>
      </div>
      <div className={x.filters}>
        <div className={s.segmented} role="group" aria-label="تصفية السجلات">
          {([['all', 'الكل'], ['issues', 'تحتاج معالجة'], ['open', 'غير معتمدة']] as const).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}</button>
          ))}
        </div>
        <input className={s.input} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث باسم الموظف" aria-label="ابحث باسم الموظف" />
      </div>
      {rows.length ? (
        <ul className={x.sheets}>
          {rows.map(({ p, sheet, state }) => (
            <li key={p.id}>
              <Link to={href('employee', p.id)} go={() => go('employee', p.id)} className={x.personLink}>
                <Avatar name={p.name} />
                <span>
                  {p.name}
                  <small>{p.role}</small>
                </span>
              </Link>
              <Strip days={sheet.days} />
              <span className={x.metric}>ساعات <b>{hm(sheet.worked)}</b></span>
              <span className={x.metric}>تأخير <b className={sheet.late ? x.bad : undefined}>{hm(sheet.late)}</b></span>
              <span className={x.metric}>إضافي <b className={sheet.over ? x.good : undefined}>{hm(sheet.over)}</b></span>
              {state === 'approved' ? (
                <Tag t="ok">معتمد</Tag>
              ) : sheet.issues ? (
                <Tag t="bad">{arCount(sheet.issues, 'ملاحظة', 'ملاحظتان', 'ملاحظات', 'ملاحظة')}</Tag>
              ) : (
                <Tag t={state ? 'warn' : 'info'}>{state ? 'معاد للتصحيح' : 'جاهز'}</Tag>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <Empty icon="search" title="لا توجد سجلات مطابقة" action={<button type="button" className={`${s.btn} ${s.sm}`} onClick={() => (setQ(''), setFilter('all'))}>مسح التصفية</button>} />
      )}
    </div>
  );
}

function Strip({ days }: { days: ReturnType<typeof sheetFor>['days'] }) {
  const label = days.map((d) => `${dayName(d.date)}: ${d.punch ? hm(d.worked) : 'بلا بصمة'}`).join('، ');
  return (
    <span className={x.strip} role="img" aria-label={label}>
      {days.map((d) => (
        <i
          key={d.date}
          className={d.missing || d.unreviewed ? x.barBad : d.late ? x.barLate : undefined}
          style={{ height: `${d.punch ? Math.max(20, Math.min(100, (d.worked / 600) * 100)) : 8}%` }}
        />
      ))}
    </span>
  );
}

/* ───────── سجل الموظف ───────── */
function EmployeePage({ data, emp, say, href, go }: { data: Data; emp: Person; say: Say; href: Href; go: Go }) {
  const sheet = sheetFor(data, emp.id);
  const approval = data.approvals[emp.id];
  const [fix, setFix] = useState<string | null>(null);
  const [out, setOut] = useState('');
  const [error, setError] = useState('');
  const [returning, setReturning] = useState(false);
  const [note, setNote] = useState('');
  const patch = (date: string, change: Partial<Punch>) =>
    data.setPunches((all) => ({ ...all, [key(emp.id, date)]: { ...all[key(emp.id, date)], ...change } }));
  const saveFix = (e: FormEvent) => {
    e.preventDefault();
    const punch = fix ? data.punches[key(emp.id, fix)] : undefined;
    if (!fix || !punch) return;
    if (!out) return setError('أدخل وقت الانصراف.');
    let at = toMinutes(out);
    if (at <= punch.in) at += 1440;
    if (at - punch.in > 960) return setError('المدة تتجاوز 16 ساعة. تحقق من الوقت.');
    patch(fix, { out: at });
    setFix(null);
    say('أُضيف وقت الانصراف');
  };
  const sendBack = (e: FormEvent) => {
    e.preventDefault();
    if (note.trim().length < 5) return setError('اكتب ملاحظة لا تقل عن 5 أحرف.');
    data.setApprovals((a) => ({ ...a, [emp.id]: { state: 'returned', note: note.trim() } }));
    setReturning(false);
    say('أُعيد السجل للموظف');
  };
  const leaves = data.leaves.filter((l) => l.emp === emp.id);
  return (
    <div className={x.page}>
      <Link to={href('timesheet')} go={() => go('timesheet')} className={x.back}>
        <Icon name="arrowR" size={18} />
        كل السجلات
      </Link>
      <div className={x.head}>
        <div className={x.personLink}>
          <Avatar name={emp.name} />
          <div>
            <h1 className={x.title}>{emp.name}</h1>
            <p className={x.sub}>{emp.role}</p>
          </div>
        </div>
        <div className={s.row}>
          {approval?.state === 'approved' ? (
            <>
              <Tag t="ok">السجل معتمد</Tag>
              <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => data.setApprovals((a) => Object.fromEntries(Object.entries(a).filter(([k]) => k !== emp.id)))}>
                إلغاء الاعتماد
              </button>
            </>
          ) : (
            <>
              <button type="button" className={s.btn} onClick={() => (setReturning(true), setNote(''), setError(''))}>إعادة للتصحيح</button>
              <button
                type="button"
                className={`${s.btn} ${s.btnPrimary}`}
                disabled={sheet.issues > 0}
                onClick={() => (data.setApprovals((a) => ({ ...a, [emp.id]: { state: 'approved' } })), say('اعتُمد السجل'))}
              >
                اعتماد السجل
              </button>
            </>
          )}
        </div>
      </div>
      {approval?.state === 'returned' && <p className={x.notice}>معاد للتصحيح: {approval.note}</p>}
      {sheet.issues > 0 && <p className={x.error}>عالج الأيام المعلَّمة أدناه قبل الاعتماد.</p>}
      <dl className={x.times}>
        <div><dt>ساعات العمل</dt><dd>{hm(sheet.worked)}</dd></div>
        <div><dt>التأخير</dt><dd>{hm(sheet.late)}</dd></div>
        <div><dt>الإضافي</dt><dd>{hm(sheet.over)}</dd></div>
        <div><dt>بدل الإضافي المحسوب</dt><dd>{hm(Math.round(sheet.over * 1.5))}</dd></div>
      </dl>
      <p className={x.hint}>يُحسب التأخير بعد مهلة {GRACE} دقائق، والإضافي من 15 دقيقة فأكثر، ومعامل البدل 1.5 ساعة لكل ساعة.</p>
      <ul className={x.days}>
        {sheet.days.map((d) => (
          <li key={d.date} className={d.missing || d.unreviewed ? x.flagged : undefined}>
            <div>
              <strong>{dayName(d.date)} {shortDay(d.date)}</strong>
              <small>{SHIFTS[d.shift].end ? SHIFTS[d.shift].name : 'راحة'}</small>
            </div>
            <div>
              {d.punch ? `${timeLabel(d.punch.in)} إلى ${d.punch.out === undefined ? 'بلا انصراف' : timeLabel(d.punch.out)}` : 'لا توجد بصمة'}
              <small>
                {[d.late ? `تأخير ${hm(d.late)}` : '', d.over ? `إضافي ${hm(d.over)}` : '', d.early ? `خروج مبكر ${hm(d.early)}` : '', d.punch?.review === 'no' ? 'بصمة مرفوضة' : '']
                  .filter(Boolean)
                  .join('، ')}
              </small>
              {d.punch?.outside && (
                <small className={x.outNote}>من خارج النطاق ({d.punch.outside} م): {d.punch.note}</small>
              )}
            </div>
            <div className={s.row}>
              {d.missing && (
                <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => (setFix(d.date), setOut(''), setError(''))}>إضافة الانصراف</button>
              )}
              {d.unreviewed && (
                <>
                  <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => (patch(d.date, { review: 'ok' }), say('قُبلت البصمة'))}>قبول</button>
                  <button type="button" className={`${s.btn} ${s.sm} ${s.btnDanger}`} onClick={() => (patch(d.date, { review: 'no' }), say('رُفضت البصمة'))}>رفض</button>
                </>
              )}
              {d.punch?.review && approval?.state !== 'approved' && (
                <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => patch(d.date, { review: undefined })}>إعادة المراجعة</button>
              )}
            </div>
          </li>
        ))}
      </ul>
      <h2 className={x.h2}>الإجازات</h2>
      {leaves.length ? (
        <ul className={x.present}>
          {leaves.map((l) => (
            <li key={l.id}>
              <span>{l.kind}: من {gDate(l.from)} إلى {gDate(l.to)}</span>
              <Tag t={statusTone[l.status]}>{statusName[l.status]}</Tag>
            </li>
          ))}
        </ul>
      ) : (
        <p className={x.muted}>لا توجد إجازات مسجلة.</p>
      )}
      {fix && (
        <Dialog title={`انصراف يوم ${dayName(fix)}`} onClose={() => setFix(null)}>
          <form onSubmit={saveFix} className={s.stack} noValidate>
            <label className={s.field}>
              <span>وقت الانصراف</span>
              <input type="time" className={s.input} value={out} onChange={(e) => setOut(e.target.value)} />
            </label>
            {error && <p className={x.error} role="alert">{error}</p>}
            <button type="submit" className={`${s.btn} ${s.btnPrimary}`}>حفظ الانصراف</button>
          </form>
        </Dialog>
      )}
      {returning && (
        <Dialog title="إعادة السجل للتصحيح" onClose={() => setReturning(false)}>
          <form onSubmit={sendBack} className={s.stack} noValidate>
            <label className={s.field}>
              <span>ملاحظة للموظف</span>
              <textarea className={s.input} rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
            </label>
            {error && <p className={x.error} role="alert">{error}</p>}
            <button type="submit" className={`${s.btn} ${s.btnPrimary}`}>إعادة السجل</button>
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
  const role = person(leave.emp)?.role;
  data.leaves
    .filter((o) => o.id !== leave.id && o.status !== 'rejected' && o.from <= leave.to && o.to >= leave.from)
    .forEach((o) => {
      const p = person(o.emp);
      if (o.emp === leave.emp) list.push('يتقاطع مع طلب آخر للموظف نفسه');
      else if (p?.role === role) list.push(`${p?.name} من الدور نفسه لديه إجازة ${o.status === 'approved' ? 'معتمدة' : 'مطلوبة'} في الفترة نفسها`);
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
  const p = person(leave.emp);
  const conflicts = leave.status === 'pending' ? conflictsOf(data, leave) : [];
  const dates = range(leave.from, daysBetween(leave.from, leave.to) + 1);
  const candidates = staff.filter((c) => c.id !== leave.emp && dates.every((d) => data.shiftOf(c.id, d) === 'O' || data.shiftOf(leave.emp, d) === 'O') && !dates.some((d) => onLeave(data.leaves, c.id, d)));
  const chosen = candidates.some((c) => c.id === cover) ? cover : '';
  const setStatus = (status: LeaveStatus) => data.setLeaves((all) => all.map((l) => (l.id === leave.id ? { ...l, status } : l)));
  const approve = () => {
    const changes: Overrides = {};
    dates.forEach((d) => {
      const k = data.shiftOf(leave.emp, d);
      if (chosen && k !== 'O') changes[key(chosen, d)] = k;
    });
    data.setShifts(changes);
    setStatus('approved');
    say(chosen ? `اعتُمدت الإجازة وأُسندت الورديات إلى ${person(chosen)?.name}` : 'اعتُمدت الإجازة');
  };
  return (
    <li className={x.leave}>
      <div className={s.spread}>
        <strong>{p?.name}</strong>
        <Tag t={statusTone[leave.status]}>{statusName[leave.status]}</Tag>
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
          <label className={s.field}>
            <span>بديل يغطي الورديات</span>
            <select className={s.input} value={chosen} onChange={(e) => setCover(e.target.value)} disabled={!candidates.length}>
              <option value="">{candidates.length ? 'بلا بديل' : 'لا يوجد موظف متفرغ لكل الأيام'}</option>
              {candidates.map((c) => (
                <option key={c.id} value={c.id}>{c.name} ({c.role})</option>
              ))}
            </select>
          </label>
          <div className={s.row}>
            <button type="button" className={`${s.btn} ${s.btnPrimary} ${s.sm}`} onClick={approve}>اعتماد</button>
            <button type="button" className={`${s.btn} ${s.sm} ${s.btnDanger}`} onClick={() => setConfirm(true)}>رفض</button>
          </div>
        </>
      )}
      {leave.status !== 'pending' && (
        <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => setStatus('pending')}>إعادة فتح الطلب</button>
      )}
      {confirm && (
        <Dialog title="رفض طلب الإجازة" onClose={() => setConfirm(false)}>
          <p>سيُرفض طلب {p?.name} ويمكنك إعادة فتحه لاحقاً.</p>
          <div className={s.row}>
            <button type="button" className={`${s.btn} ${s.btnDanger}`} onClick={() => (setStatus('rejected'), setConfirm(false), say('رُفض الطلب'))}>رفض الطلب</button>
            <button type="button" className={s.btn} onClick={() => setConfirm(false)}>إلغاء</button>
          </div>
        </Dialog>
      )}
    </li>
  );
}

function LeavesPage({ data, say }: { data: Data; say: Say }) {
  const today = todayIso();
  const [emp, setEmp] = useState('e1');
  const [kind, setKind] = useState('سنوية');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [error, setError] = useState('');
  const [status, setStatus] = useState<LeaveStatus | 'all'>('all');
  const [pending, run] = usePending();
  const shown = data.leaves.filter((l) => status === 'all' || l.status === status);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!from || !to) return setError('حدد تاريخ البداية والنهاية.');
    if (from < today) return setError('لا يمكن أن تبدأ الإجازة قبل اليوم.');
    if (to < from) return setError('تاريخ النهاية قبل تاريخ البداية.');
    if (daysBetween(from, to) > 29) return setError('الحد الأقصى للطلب الواحد 30 يوماً.');
    if (data.leaves.some((l) => l.emp === emp && l.status !== 'rejected' && l.from <= to && l.to >= from)) return setError('للموظف طلب قائم يتقاطع مع هذه الفترة.');
    setError('');
    run(() => {
      data.setLeaves((all) => [{ id: uid(), emp, kind, from, to, status: 'pending' }, ...all]);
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
          <p className={x.sub}>يُفحص كل طلب مقابل جدول الورديات قبل اعتماده.</p>
        </div>
        <div className={s.segmented} role="group" aria-label="حالة الطلبات">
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
          <Empty icon="calendar" title="لا توجد طلبات بهذه الحالة" action={<button type="button" className={`${s.btn} ${s.sm}`} onClick={() => setStatus('all')}>عرض الكل</button>} />
        )}
        <form className={x.newLeave} onSubmit={submit} noValidate>
          <h2 className={x.h2}>طلب جديد</h2>
          <label className={s.field}>
            <span>الموظف</span>
            <select className={s.input} value={emp} onChange={(e) => setEmp(e.target.value)}>
              {staff.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </label>
          <label className={s.field}>
            <span>النوع</span>
            <select className={s.input} value={kind} onChange={(e) => setKind(e.target.value)}>
              <option>سنوية</option>
              <option>مرضية</option>
              <option>اضطرارية</option>
            </select>
          </label>
          <label className={s.field}>
            <span>من</span>
            <input type="date" className={s.input} min={today} value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className={s.field}>
            <span>إلى</span>
            <input type="date" className={s.input} min={from || today} value={to} onChange={(e) => setTo(e.target.value)} />
          </label>
          {error && <p className={x.error} role="alert">{error}</p>}
          <button type="submit" className={`${s.btn} ${s.btnPrimary}`} disabled={pending}>{pending ? 'جار الإرسال' : 'إرسال الطلب'}</button>
        </form>
      </div>
    </div>
  );
}

/* ───────── الغلاف ───────── */
const nav: { id: Page; label: string; icon: IconName }[] = [
  { id: 'punch', label: 'البصمة', icon: 'pin' },
  { id: 'roster', label: 'الورديات', icon: 'calendar' },
  { id: 'timesheet', label: 'السجلات', icon: 'clock' },
  { id: 'leaves', label: 'الإجازات', icon: 'plane' },
];
const titles: Record<Page, string> = { punch: 'البصمة', roster: 'الورديات', timesheet: 'السجلات', leaves: 'الإجازات', employee: 'سجل الموظف' };

export default function Dawam() {
  const { page, param, go, href } = useRoute('dawam', pages, pages[0]);
  const [toast, say] = useToast();
  const [me, setMe] = usePersisted('dawam:me', 'e1');
  const [punches, setPunches] = usePersisted<Punches>('dawam:punches', seedPunches);
  const [overrides, setOverrides] = usePersisted<Overrides>('dawam:roster', {});
  const [leaves, setLeaves] = usePersisted<Leave[]>('dawam:leaves', seedLeaves);
  const [approvals, setApprovals] = usePersisted<Approvals>('dawam:approvals', {});
  useTitle(`${titles[page]} — دوام`);
  const data: Data = {
    punches, setPunches, leaves, setLeaves, approvals, setApprovals,
    shiftOf: (emp, date) => overrides[key(emp, date)] ?? baseShift(emp, date),
    setShifts: (changes) => setOverrides((o) => ({ ...o, ...changes })),
  };
  const waiting = leaves.filter((l) => l.status === 'pending').length;
  const selected = person(param);
  const active: Page = page === 'employee' ? 'timesheet' : page;
  return (
    <div className={x.theme}>
      <header className={x.top}>
        <Link to={href('punch')} go={() => go('punch')} className={x.brand}>
          <svg viewBox="-16 -16 32 32" width="34" height="34" aria-hidden="true">
            <circle r="14" />
            <circle r="7" />
            <path d="M0 0 10-10" />
          </svg>
          دوام
        </Link>
        <nav className={x.nav} aria-label="أقسام دوام">
          {nav.map((n) => (
            <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={active === n.id} className={x.navLink}>
              <Icon name={n.icon} size={20} />
              <span>{n.label}</span>
              {n.id === 'leaves' && waiting > 0 && <b className={x.count} aria-label={`${waiting} بانتظار القرار`}>{waiting}</b>}
            </Link>
          ))}
        </nav>
      </header>
      <main className={x.main}>
        {page === 'punch' && <PunchPage data={data} me={person(me) ? me : 'e1'} setMe={setMe} say={say} href={href} go={go} />}
        {page === 'roster' && <RosterPage data={data} say={say} href={href} go={go} />}
        {page === 'timesheet' && <TimesheetPage data={data} say={say} href={href} go={go} />}
        {page === 'leaves' && <LeavesPage data={data} say={say} />}
        {page === 'employee' &&
          (selected ? (
            <EmployeePage key={selected.id} data={data} emp={selected} say={say} href={href} go={go} />
          ) : (
            <Empty
              icon="user"
              title="لم نعثر على هذا الموظف"
              hint="قد يكون الرابط قديماً."
              action={<Link to={href('timesheet')} go={() => go('timesheet')} className={`${s.btn} ${s.btnPrimary}`}>العودة إلى السجلات</Link>}
            />
          ))}
      </main>
      <Toast toast={toast} />
    </div>
  );
}
