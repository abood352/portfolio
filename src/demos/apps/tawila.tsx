import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/500.css';
import '@fontsource/tajawal/700.css';
import '@fontsource/el-messiri/700.css';
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { arCount, Empty, gDate, timeLabel, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, s, Tag, Toast, type Tone } from '../ui';
import x from './tawila.module.css';

/* ───────── البيانات ───────── */
type Zone = 'hall' | 'family' | 'terrace';
interface TableDef {
  id: string;
  no: number;
  seats: number;
  round: boolean;
  zone: Zone;
  x: number;
  y: number;
}
const zoneName: Record<Zone, string> = { hall: 'الصالة', family: 'قسم العائلات', terrace: 'الجلسة الخارجية' };
const T = (no: number, seats: number, round: boolean, zone: Zone, px: number, py: number): TableDef => ({ id: `t${no}`, no, seats, round, zone, x: px, y: py });
const tables: TableDef[] = [
  T(1, 2, true, 'hall', 90, 105),
  T(2, 2, true, 'hall', 205, 105),
  T(3, 4, false, 'hall', 345, 105),
  T(4, 4, false, 'hall', 500, 105),
  T(5, 4, true, 'hall', 115, 250),
  T(6, 6, false, 'hall', 285, 250),
  T(7, 4, true, 'hall', 475, 250),
  T(8, 6, false, 'family', 115, 450),
  T(9, 8, false, 'family', 300, 450),
  T(10, 4, false, 'family', 490, 450),
  T(11, 2, true, 'terrace', 690, 105),
  T(12, 4, true, 'terrace', 815, 210),
  T(13, 2, true, 'terrace', 690, 315),
  T(14, 6, false, 'terrace', 750, 450),
];
const tableById = (id?: string) => tables.find((t) => t.id === id);

type ResStatus = 'booked' | 'arrived' | 'seated' | 'done' | 'noshow' | 'cancelled';
interface Res {
  id: string;
  name: string;
  phone: string;
  size: number;
  time: number;
  status: ResStatus;
  tableId: string;
  visits: number;
  missed: number;
  allergies: string[];
  note: string;
  occasion: string;
}
interface Wait {
  id: string;
  name: string;
  phone: string;
  size: number;
  added: number;
  quoted: number;
  notified: number | null;
  status: 'waiting' | 'seated' | 'left';
  note: string;
}
interface Sitting {
  status: 'seated' | 'dirty' | 'blocked';
  name: string;
  size: number;
  mins: number;
  limit: number;
  paused: boolean;
  resId: string;
}
interface Night {
  date: string;
  clock: number;
  res: Res[];
  wait: Wait[];
  sit: Record<string, Sitting>;
}

const OPEN = 18 * 60;
const CLOSE = 24 * 60;
const GRACE = 15;
const HOLD = 60;
const allergyList = ['المكسرات', 'الغلوتين', 'الألبان', 'المأكولات البحرية', 'البيض', 'السمسم'];
const statusName: Record<ResStatus, string> = { booked: 'مؤكد', arrived: 'وصل', seated: 'على الطاولة', done: 'غادر', noshow: 'لم يحضر', cancelled: 'ملغى' };
const statusTone: Record<ResStatus, Tone> = { booked: 'info', arrived: 'warn', seated: 'ok', done: 'info', noshow: 'bad', cancelled: 'bad' };

const limitFor = (size: number) => (size <= 2 ? 75 : size <= 4 ? 90 : 120);
const guests = (n: number) => arCount(n, 'ضيف واحد', 'ضيفان', 'ضيوف', 'ضيفاً');
const minutes = (n: number) => arCount(n, 'دقيقة', 'دقيقتان', 'دقائق', 'دقيقة');
const phoneOk = (p: string) => /^05\d{8}$/.test(p.trim());

const R = (id: string, name: string, phone: string, size: number, time: number, status: ResStatus, tableId: string, extra: Partial<Res> = {}): Res => ({
  id, name, phone, size, time, status, tableId, visits: 1, missed: 0, allergies: [], note: '', occasion: '', ...extra,
});

const seed = (): Night => ({
  date: todayIso(),
  clock: 20 * 60,
  res: [
    R('r1', 'سلطان العتيبي', '0551204478', 4, 1125, 'done', 't3', { visits: 6 }),
    R('r2', 'نورة القحطاني', '0504417732', 2, 1155, 'seated', 't1', { visits: 3, allergies: ['المكسرات'], note: 'تفضّل الجلوس قرب النافذة.' }),
    R('r3', 'فهد الدوسري', '0569903145', 6, 1170, 'seated', 't6', { visits: 11, occasion: 'ذكرى زواج', note: 'يطلب إضاءة هادئة وقهوة بعد العشاء.' }),
    R('r4', 'ريم الشهري', '0537782016', 4, 1185, 'booked', 't4', { missed: 1 }),
    R('r5', 'عبدالله المطيري', '0556610923', 2, 1200, 'arrived', 't2', { visits: 2, allergies: ['الغلوتين', 'الألبان'] }),
    R('r6', 'هند الزهراني', '0591138870', 8, 1230, 'booked', 't9', { visits: 4, occasion: 'اجتماع عائلي', note: 'معهم طفلان، يلزم كرسيان للأطفال.' }),
    R('r7', 'ماجد الحربي', '0548825501', 4, 1245, 'booked', 't12', { allergies: ['المأكولات البحرية'] }),
    R('r8', 'لمى السبيعي', '0502296614', 6, 1275, 'booked', 't14', { visits: 5, occasion: 'يوم ميلاد' }),
    R('r9', 'تركي الغامدي', '0563347789', 2, 1290, 'booked', 't11'),
    R('r10', 'أمل العنزي', '0535501268', 4, 1320, 'booked', 't7', { visits: 8, allergies: ['السمسم'] }),
  ],
  wait: [
    { id: 'w1', name: 'بدر الشمري', phone: '0557719034', size: 4, added: 1182, quoted: 25, notified: null, status: 'waiting', note: 'لا يمانع الجلسة الخارجية' },
    { id: 'w2', name: 'دانة الرشيد', phone: '0506628871', size: 2, added: 1190, quoted: 15, notified: null, status: 'waiting', note: '' },
  ],
  sit: {
    t1: { status: 'seated', name: 'نورة القحطاني', size: 2, mins: 44, limit: 75, paused: false, resId: 'r2' },
    t6: { status: 'seated', name: 'فهد الدوسري', size: 6, mins: 31, limit: 120, paused: false, resId: 'r3' },
    t5: { status: 'seated', name: 'ضيف دون حجز', size: 3, mins: 82, limit: 90, paused: false, resId: '' },
    t8: { status: 'seated', name: 'ضيف دون حجز', size: 5, mins: 58, limit: 120, paused: true, resId: '' },
    t10: { status: 'seated', name: 'ضيف دون حجز', size: 4, mins: 96, limit: 90, paused: false, resId: '' },
    t3: { status: 'dirty', name: '', size: 0, mins: 0, limit: 0, paused: false, resId: '' },
  },
});

/* ───────── اشتقاقات ───────── */
type State = 'free' | 'held' | 'seated' | 'over' | 'dirty' | 'blocked';
const stateName: Record<State, string> = { free: 'فارغة', held: 'محجوزة', seated: 'مشغولة', over: 'تجاوزت الوقت', dirty: 'تحتاج تنظيفاً', blocked: 'محجوبة' };

const isLate = (r: Res, clock: number) => r.status === 'booked' && clock >= r.time + GRACE;
const pending = (r: Res) => r.status === 'booked' || r.status === 'arrived';
const holdFor = (night: Night, tableId: string) =>
  night.res.filter((r) => r.tableId === tableId && pending(r) && r.time - night.clock <= HOLD).sort((a, b) => a.time - b.time)[0];
function stateOf(night: Night, id: string): State {
  const sit = night.sit[id];
  if (sit) return sit.status === 'seated' && sit.mins > sit.limit ? 'over' : sit.status;
  return holdFor(night, id) ? 'held' : 'free';
}
const canSeat = (night: Night, t: TableDef, size: number) => !night.sit[t.id] && t.seats >= size;
/** تقدير الانتظار: أقرب طاولة مناسبة تفرغ، مع مراعاة من سبق في القائمة. */
function quoteFor(night: Night, size: number) {
  const fitting = tables.filter((t) => t.seats >= size);
  const times = fitting
    .map((t) => {
      const st = stateOf(night, t.id);
      const sit = night.sit[t.id];
      if (st === 'free') return 0;
      if (st === 'dirty') return 5;
      if (st === 'blocked') return 120;
      if (st === 'held') return 90;
      return Math.max(10, (sit?.limit ?? 90) - (sit?.mins ?? 0));
    })
    .sort((a, b) => a - b);
  const ahead = night.wait.filter((w) => w.status === 'waiting' && w.size <= size + 2).length;
  const base = times[Math.min(ahead, times.length - 1)] ?? 60;
  return Math.max(5, Math.ceil(base / 5) * 5);
}

type Party = { kind: 'res' | 'wait' | 'move'; id: string; name: string; size: number };

const pages = ['floor', 'book', 'wait', 'guest'] as const;
type Page = (typeof pages)[number];
const nav: { id: Page; label: string; icon: IconName }[] = [
  { id: 'floor', label: 'الصالة', icon: 'map' },
  { id: 'book', label: 'الحجوزات', icon: 'calendar' },
  { id: 'wait', label: 'الانتظار', icon: 'clock' },
  { id: 'guest', label: 'الضيوف', icon: 'users' },
];
const pageTitle: Record<Page, string> = { floor: 'مخطط الصالة', book: 'حجوزات الليلة', wait: 'قائمة الانتظار', guest: 'الضيوف' };

/* ───────── مخطط الصالة ───────── */
function TableShape({ t, night, selected, target, dim, onPick }: { t: TableDef; night: Night; selected: boolean; target: boolean; dim: boolean; onPick: () => void }) {
  const state = stateOf(night, t.id);
  const sit = night.sit[t.id];
  const hold = holdFor(night, t.id);
  const wide = t.round ? 0 : t.seats >= 8 ? 62 : t.seats >= 6 ? 48 : 34;
  const half = t.round ? (t.seats <= 2 ? 30 : 37) : wide;
  const halfH = t.round ? half : 32;
  const chairs = Array.from({ length: t.seats }, (_, i) => {
    if (t.round) {
      const a = (i / t.seats) * Math.PI * 2 - Math.PI / 2 + (t.seats === 2 ? Math.PI / 2 : 0);
      return [Math.cos(a) * (half + 13), Math.sin(a) * (half + 13)];
    }
    const per = t.seats / 2;
    const col = i % per;
    return [-wide + ((col + 0.5) * wide * 2) / per, i < per ? -halfH - 13 : halfH + 13];
  });
  const sub =
    state === 'seated' || state === 'over'
      ? `${sit.paused ? '‖ ' : ''}${sit.mins} د`
      : state === 'held' && hold
        ? `${Math.floor(hold.time / 60) % 12 || 12}:${String(hold.time % 60).padStart(2, '0')}`
        : state === 'dirty'
          ? 'تنظيف'
          : state === 'blocked'
            ? 'محجوبة'
            : `${t.seats} مقاعد`;
  const ratio = sit && sit.status === 'seated' ? Math.min(1, sit.mins / sit.limit) : 0;
  const key = (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onPick();
    }
  };
  return (
    <g
      transform={`translate(${t.x} ${t.y})`}
      className={`${x.table} ${x[state]} ${selected ? x.selected : ''} ${target ? x.target : ''} ${dim ? x.dim : ''}`}
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      aria-label={`طاولة ${t.no}، ${t.seats} مقاعد، ${stateName[state]}${sit?.status === 'seated' ? `، ${sit.name}، ${minutes(sit.mins)}` : ''}${target ? '، مناسبة للإجلاس' : ''}`}
      onClick={onPick}
      onKeyDown={key}
    >
      {chairs.map(([cx, cy], i) => (
        <circle key={i} cx={cx} cy={cy} r={8} className={sit?.status === 'seated' && i < sit.size ? x.chairOn : x.chair} />
      ))}
      {t.round ? <circle r={half} className={x.top} /> : <rect x={-half} y={-halfH} width={half * 2} height={halfH * 2} rx={10} className={x.top} />}
      {state === 'dirty' && (t.round ? <circle r={half} fill="url(#tw-hatch)" /> : <rect x={-half} y={-halfH} width={half * 2} height={halfH * 2} rx={10} fill="url(#tw-hatch)" />)}
      {ratio > 0 &&
        (t.round ? (
          <circle r={half - 4} className={x.ring} pathLength={100} strokeDasharray={`${ratio * 100} 100`} transform="rotate(-90)" />
        ) : (
          <rect x={-half + 7} y={halfH - 8} width={(half * 2 - 14) * ratio} height={4} rx={2} className={x.meter} />
        ))}
      <text y={-3} className={x.tNo}>{t.no}</text>
      <text y={14} className={x.tSub}>{sub}</text>
    </g>
  );
}

function FloorPlan({ night, selected, party, onPick }: { night: Night; selected: string; party: Party | null; onPick: (id: string) => void }) {
  const scroller = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ over: false, end: false });
  const measure = () => {
    const el = scroller.current;
    if (!el) return;
    const rest = el.scrollWidth - el.clientWidth;
    const over = rest > 4;
    const end = rest - el.scrollLeft <= 4;
    setEdge((e) => (e.over === over && e.end === end ? e : { over, end }));
  };
  useEffect(() => {
    const observer = new ResizeObserver(measure);
    if (scroller.current) observer.observe(scroller.current);
    return () => observer.disconnect();
  }, []);
  return (
    <>
    <div className={x.planWrap}>
    <div className={x.planScroll} ref={scroller} onScroll={measure}>
      <svg className={x.plan} viewBox="0 0 900 550" role="group" aria-label="مخطط الصالة الحي">
        <defs><pattern id="tw-hatch" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="3" height="9" className={x.hatch} /></pattern></defs>
        <rect x={8} y={8} width={580} height={534} rx={18} className={x.floorHall} />
        <rect x={16} y={360} width={564} height={174} rx={12} className={x.floorFamily} />
        <rect x={604} y={8} width={288} height={534} rx={18} className={x.floorTerrace} />
        <path d="M16 352H250M330 352H580" className={x.partition} />
        <path d="M596 30V230M596 300V520" className={x.glass} />
        <rect x={566} y={140} width={22} height={150} rx={6} className={x.pass} />
        <text transform="translate(577 215) rotate(-90)" className={x.passText}>تمرير المطبخ</text>
        {[40, 120, 200, 420, 500].map((py) => (
          <circle key={py} cx={874} cy={py} r={11} className={x.plant} />
        ))}
        <text x={292} y={32} className={x.zoneText}>{zoneName.hall}</text>
        <text x={292} y={378} className={x.zoneText}>{zoneName.family}</text>
        <text x={748} y={32} className={x.zoneText}>{zoneName.terrace}</text>
        <rect x={250} y={537} width={90} height={10} rx={3} className={x.door} />
        <text x={295} y={530} className={x.zoneText}>المدخل</text>
        {tables.map((t) => {
          const fits = !!party && canSeat(night, t, party.size);
          return <TableShape key={t.id} t={t} night={night} selected={selected === t.id} target={fits} dim={!!party && !fits} onPick={() => onPick(t.id)} />;
        })}
      </svg>
    </div>
    {edge.over && !edge.end && <i className={x.planFade} aria-hidden="true" />}
    </div>
    {edge.over && <p className={x.planHint}>اسحب المخطط لرؤية بقية الطاولات والجلسة الخارجية</p>}
    </>
  );
}

function Stepper({ label, value, min, max, step = 1, onChange }: { label: string; value: number; min: number; max: number; step?: number; onChange: (n: number) => void }) {
  return (
    <div className={x.stepper} role="group" aria-label={label}>
      <span>{label}</span>
      <button type="button" onClick={() => onChange(Math.max(min, value - step))} disabled={value <= min} aria-label={`إنقاص ${label}`}><Icon name="minus" /></button>
      <output className={s.num}>{value}</output>
      <button type="button" onClick={() => onChange(Math.min(max, value + step))} disabled={value >= max} aria-label={`زيادة ${label}`}><Icon name="plus" /></button>
    </div>
  );
}

function Allergies({ list }: { list: string[] }) {
  if (!list.length) return null;
  return (
    <span className={x.allergy}>
      <Icon name="alert" size={15} />
      حساسية: {list.join('، ')}
    </span>
  );
}

/* ───────── نموذج حجز جديد ───────── */
function ResForm({ night, onClose, onSave }: { night: Night; onClose: () => void; onSave: (r: Res) => void }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [size, setSize] = useState(2);
  const [time, setTime] = useState(Math.min(CLOSE - 30, Math.ceil((night.clock + 30) / 15) * 15));
  const [tableId, setTableId] = useState('');
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  const [busy, run] = usePending();
  const free = tables.filter(
    (t) => t.seats >= size && !night.res.some((r) => r.tableId === t.id && (pending(r) || r.status === 'seated') && Math.abs(r.time - time) < 90),
  );
  const errors = {
    name: name.trim().length < 3 ? 'اكتب اسم الضيف (3 أحرف على الأقل).' : '',
    phone: !phoneOk(phone) ? 'رقم الجوال يبدأ بـ 05 ويتكون من 10 أرقام.' : '',
    table: !free.some((t) => t.id === tableId) ? (free.length ? 'اختر طاولة متاحة في هذا الوقت.' : 'لا توجد طاولة متاحة، غيّر الوقت أو العدد.') : '',
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (errors.name || errors.phone || errors.table) return;
    run(() => onSave(R(uid(), name.trim(), phone.trim(), size, time, 'booked', tableId, { note: note.trim() })));
  };
  const slots = Array.from({ length: (CLOSE - 30 - OPEN) / 15 + 1 }, (_, i) => OPEN + i * 15).filter((m) => m >= night.clock);
  return (
    <Dialog title="حجز جديد الليلة" onClose={onClose}>
      <form className={s.stack} onSubmit={submit} noValidate>
        <label className={s.field}>
          <span>اسم الضيف</span>
          <input className={s.input} value={name} onChange={(e) => setName(e.target.value)} aria-invalid={tried && !!errors.name} />
          {tried && errors.name && <em className={x.error}>{errors.name}</em>}
        </label>
        <label className={s.field}>
          <span>رقم الجوال</span>
          <input className={s.input} dir="ltr" inputMode="tel" placeholder="05XXXXXXXX" value={phone} onChange={(e) => setPhone(e.target.value)} aria-invalid={tried && !!errors.phone} />
          {tried && errors.phone && <em className={x.error}>{errors.phone}</em>}
        </label>
        <Stepper label="عدد الضيوف" value={size} min={1} max={8} onChange={setSize} />
        <div className={s.formGrid}>
          <label className={s.field}>
            <span>الوقت</span>
            <select className={s.input} value={time} onChange={(e) => setTime(Number(e.target.value))}>
              {slots.map((m) => (
                <option key={m} value={m}>{timeLabel(m)}</option>
              ))}
            </select>
          </label>
          <label className={s.field}>
            <span>الطاولة</span>
            <select className={s.input} value={tableId} onChange={(e) => setTableId(e.target.value)} aria-invalid={tried && !!errors.table}>
              <option value="">اختر طاولة</option>
              {free.map((t) => (
                <option key={t.id} value={t.id}>طاولة {t.no}، {zoneName[t.zone]}</option>
              ))}
            </select>
          </label>
        </div>
        {tried && errors.table && <em className={x.error}>{errors.table}</em>}
        <label className={s.field}><span>ملاحظة (اختياري)</span><input className={s.input} value={note} onChange={(e) => setNote(e.target.value)} /></label>
        <div className={s.row}>
          <button type="submit" className={s.btnPrimary} disabled={busy}>{busy ? 'جارٍ الحفظ…' : 'تأكيد الحجز'}</button>
          <button type="button" className={s.btn} onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Dialog>
  );
}

/* ───────── الخط الزمني ───────── */
function Timeline({ night, href, go }: { night: Night; href: (id: string) => string; go: (id: string) => void }) {
  const pct = (m: number) => `${((m - OPEN) / (CLOSE - OPEN)) * 100}%`;
  const scroller = useRef<HTMLDivElement>(null);
  // Open on the last hour and what comes next, not on the start of the evening.
  useLayoutEffect(() => {
    const el = scroller.current;
    const track = el?.querySelector<HTMLElement>(`.${x.track}`);
    if (!el || !track) return;
    const from = Math.max(0, Math.min(night.clock, CLOSE) - 60 - OPEN) / (CLOSE - OPEN);
    el.scrollLeft = -from * track.offsetWidth; // RTL scroll offsets are negative
  }, []);
  return (
    <div className={x.tlScroll} ref={scroller}>
      <div className={x.timeline}>
        <div className={x.hours}>
          {[18, 19, 20, 21, 22, 23].map((h) => (
            <span key={h} style={{ insetInlineStart: pct(h * 60) }}>{timeLabel(h * 60)}</span>
          ))}
        </div>
        {tables.map((t) => (
          <div key={t.id} className={x.tlRow}>
            <b>ط <span className={s.num}>{t.no}</span></b>
            <div className={x.track}>
              {night.res
                .filter((r) => r.tableId === t.id && r.status !== 'cancelled')
                .map((r) => (
                  <Link
                    key={r.id}
                    to={href(r.id)}
                    go={() => go(r.id)}
                    className={`${x.block} ${x[`b_${isLate(r, night.clock) ? 'late' : r.status}`]}`}
                    style={{ insetInlineStart: pct(r.time), width: `${(Math.min(limitFor(r.size), CLOSE - r.time) / (CLOSE - OPEN)) * 100}%` }}
                  >
                    <span>{r.name.split(' ')[0]} · {r.size}</span>
                    <span className={x.srOnly}>{timeLabel(r.time)}، {isLate(r, night.clock) ? 'متأخر' : statusName[r.status]}</span>
                  </Link>
                ))}
              {night.clock <= CLOSE && <i className={x.now} style={{ insetInlineStart: pct(night.clock) }} />}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

type Filter = 'all' | 'next' | 'late' | 'noshow';
const filters: [Filter, string][] = [
  ['all', 'الكل'],
  ['next', 'القادمة'],
  ['late', 'المتأخرة'],
  ['noshow', 'لم يحضر'],
];
type Confirm = { title: string; body: string; action: string; run: () => void };

export default function Tawila() {
  const { page, param, go, href } = useRoute('tawila', pages, 'floor');
  const [night, setNight] = usePersisted<Night>('tawila:night', seed);
  const [running, setRunning] = useState(true);
  const [toast, show] = useToast();
  const [party, setParty] = useState<Party | null>(null);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [adding, setAdding] = useState(false);
  const [walk, setWalk] = useState(2);
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [wName, setWName] = useState('');
  const [wPhone, setWPhone] = useState('');
  const [wSize, setWSize] = useState(2);
  const [wExtra, setWExtra] = useState(0);
  const [wTried, setWTried] = useState(false);
  const [adder, runAdd] = usePending();
  const [notifying, setNotifying] = useState('');
  const [sender, runSend] = usePending();

  useTitle(`${pageTitle[page]} — طاولة`);

  const open = night.clock < CLOSE + 60;
  useEffect(() => {
    if (!running || !open) return;
    const id = setInterval(() => {
      setNight((n) => ({
        ...n,
        clock: n.clock + 1,
        sit: Object.fromEntries(Object.entries(n.sit).map(([k, v]) => [k, v.status === 'seated' && !v.paused ? { ...v, mins: v.mins + 1 } : v])),
      }));
    }, 3000);
    return () => clearInterval(id);
  }, [running, open, setNight]);

  const waiting = night.wait.filter((w) => w.status === 'waiting');
  const late = night.res.filter((r) => isLate(r, night.clock));
  const seatedGuests = Object.values(night.sit).reduce((a, v) => a + (v.status === 'seated' ? v.size : 0), 0);
  const freeCount = tables.filter((t) => stateOf(night, t.id) === 'free').length;
  const patchRes = (id: string, p: Partial<Res>) => setNight((n) => ({ ...n, res: n.res.map((r) => (r.id === id ? { ...r, ...p } : r)) }));
  const patchSit = (id: string, value: Sitting | null) =>
    setNight((n) => { const sit = { ...n.sit }; if (value) sit[id] = value; else delete sit[id]; return { ...n, sit }; });

  const seat = (tableId: string, p: Party) => {
    const no = tableById(tableId)?.no;
    setNight((n) => {
      const sit = { ...n.sit };
      let res = n.res;
      if (p.kind === 'move') {
        const from = sit[p.id];
        if (!from) return n;
        delete sit[p.id];
        sit[tableId] = from;
        res = res.map((r) => (r.id === from.resId ? { ...r, tableId } : r));
      } else {
        sit[tableId] = { status: 'seated', name: p.name, size: p.size, mins: 0, limit: limitFor(p.size), paused: false, resId: p.kind === 'res' ? p.id : '' };
        if (p.kind === 'res') res = res.map((r) => (r.id === p.id ? { ...r, status: 'seated', tableId } : r));
      }
      const wait = p.kind === 'wait' ? n.wait.map((w) => (w.id === p.id ? { ...w, status: 'seated' as const } : w)) : n.wait;
      return { ...n, sit, res, wait };
    });
    setParty(null);
    go('floor', tableId);
    show(p.kind === 'move' ? `انتقل ${p.name} إلى الطاولة ${no}.` : `جلس ${p.name} على الطاولة ${no}.`);
  };

  /** يؤكّد قبل استعمال طاولة محجوزة لضيف آخر. */
  const trySeat = (tableId: string, p: Party) => {
    const hold = holdFor(night, tableId);
    if (hold && hold.id !== p.id) {
      setConfirm({
        title: 'الطاولة محجوزة',
        body: `هذه الطاولة محجوزة لـ ${hold.name} الساعة ${timeLabel(hold.time)}. إن أجلست ${p.name} عليها فستحتاج إلى طاولة أخرى للحجز.`,
        action: 'أجلس رغم ذلك',
        run: () => { patchRes(hold.id, { tableId: '' }); seat(tableId, p); },
      });
    } else seat(tableId, p);
  };

  const pick = (tableId: string) => {
    const t = tableById(tableId);
    if (!t) return;
    if (party) {
      if (canSeat(night, t, party.size)) trySeat(tableId, party);
      else show(`الطاولة ${t.no} غير مناسبة: ${night.sit[tableId] ? 'ليست فارغة' : 'مقاعدها أقل من العدد'}.`, 'err');
    } else go('floor', tableId);
  };

  const startSeating = (p: Party) => { setParty(p); go('floor'); };

  const markNoShow = (r: Res) =>
    setConfirm({
      title: 'تسجيل عدم الحضور',
      body: `تأخر ${r.name} ${minutes(Math.max(0, night.clock - r.time))}. ستتحرر الطاولة ويُضاف الغياب إلى سجل الضيف، ويمكنك التراجع من صفحته.`,
      action: 'سجّل عدم الحضور',
      run: () => { setParty(null); patchRes(r.id, { status: 'noshow', missed: r.missed + 1 }); show(`سُجل عدم حضور ${r.name}.`); },
    });

  const resActions = (r: Res) => (
    <div className={s.row}>
      {r.status === 'booked' && <button type="button" className={`${s.btn} ${x.tap}`} onClick={() => patchRes(r.id, { status: 'arrived' })}><Icon name="check" /> وصل</button>}
      {pending(r) && (
        <button
          type="button"
          className={`${s.btnPrimary} ${x.tap}`}
          onClick={() => {
            const t = tableById(r.tableId);
            const p: Party = { kind: 'res', id: r.id, name: r.name, size: r.size };
            if (t && canSeat(night, t, r.size)) trySeat(t.id, p);
            else startSeating(p);
          }}
        >
          {tableById(r.tableId) && !night.sit[r.tableId] ? `أجلس على طاولة ${tableById(r.tableId)?.no}` : 'اختر طاولة'}
        </button>
      )}
      {isLate(r, night.clock) && <button type="button" className={`${s.btnDanger} ${x.tap}`} onClick={() => markNoShow(r)}>لم يحضر</button>}
    </div>
  );

  const sel = page === 'floor' ? tableById(param) : undefined;
  const missing = (title: string, back: Page) => (
    <div className={x.sheet}>
      <Empty
        icon="search"
        title={title}
        hint="ربما أعيدت بيانات النموذج أو تغيّر الرابط."
        action={
          <Link to={href(back)} go={() => go(back)} className={s.btn}>العودة</Link>
        }
      />
    </div>
  );

  /* ── لوحة الطاولة ── */
  const panel = () => {
    if (party) {
      const options = tables.filter((t) => canSeat(night, t, party.size)).sort((a, b) => a.seats - b.seats);
      return (
        <div className={s.stack}>
          <h2>{party.kind === 'move' ? 'نقل' : 'إجلاس'} {party.name}</h2>
          <p>{guests(party.size)}. اضغط طاولة مضيئة في المخطط أو اخترها من هنا.</p>
          {options.length ? (
            <div className={x.options}>
              {options.map((t) => (
                <button type="button" key={t.id} className={s.btn} onClick={() => trySeat(t.id, party)}>
                  طاولة {t.no}
                  <small>{t.seats} مقاعد، {zoneName[t.zone]}{holdFor(night, t.id) && holdFor(night, t.id).id !== party.id ? '، محجوزة' : ''}</small>
                </button>
              ))}
            </div>
          ) : (
            <p className={s.empty}>لا توجد طاولة فارغة تتسع لهذا العدد الآن. نظّف طاولة أو أنهِ جلسة.</p>
          )}
          <button type="button" className={s.btn} onClick={() => setParty(null)}>إلغاء</button>
        </div>
      );
    }
    if (!sel) {
      const due = night.res.filter((r) => pending(r) && r.time - night.clock <= 45).sort((a, b) => a.time - b.time);
      return (
        <div className={s.stack}>
          <h2>الوصول القريب</h2>
          {!due.length && <p className={s.empty}>لا حجوزات خلال الدقائق الخمس والأربعين القادمة.</p>}
          {due.map((r) => (
            <article key={r.id} className={x.due}>
              <div className={s.spread}>
                <Link to={href('guest', r.id)} go={() => go('guest', r.id)} className={x.name}>{r.name}</Link>
                {isLate(r, night.clock) ? <Tag t="bad">متأخر</Tag> : r.status === 'arrived' ? <Tag t="warn">ينتظر عند المدخل</Tag> : null}
              </div>
              <span className={x.meta}>{timeLabel(r.time)}، {guests(r.size)}</span>
              <Allergies list={r.allergies} />
              {resActions(r)}
            </article>
          ))}
          <p className={x.meta}>اضغط أي طاولة لرؤية تفاصيلها.</p>
        </div>
      );
    }
    const sit = night.sit[sel.id];
    const state = stateOf(night, sel.id);
    const hold = holdFor(night, sel.id);
    const guest = sit?.resId ? night.res.find((r) => r.id === sit.resId) : undefined;
    const next = night.res.filter((r) => r.tableId === sel.id && pending(r)).sort((a, b) => a.time - b.time)[0];
    return (
      <div className={s.stack}>
        <div className={s.spread}>
          <h2>طاولة <span className={s.num}>{sel.no}</span></h2>
          <Link to={href('floor')} go={() => go('floor')} className={x.iconBtn}><Icon name="x" /><span className={x.srOnly}>إغلاق لوحة الطاولة</span></Link>
        </div>
        <p className={x.meta}>{zoneName[sel.zone]}، {sel.seats} مقاعد، {stateName[state]}</p>
        {sit?.status === 'seated' && (
          <>
            <div className={`${x.timer} ${state === 'over' ? x.timerOver : ''}`}>
              <strong className={s.num}>{Math.floor(sit.mins / 60)}:{String(sit.mins % 60).padStart(2, '0')}</strong>
              <span>{sit.paused ? 'المؤقت متوقف' : state === 'over' ? `تجاوزت بـ ${minutes(sit.mins - sit.limit)}` : `يتبقى ${minutes(sit.limit - sit.mins)}`}</span>
            </div>
            <p><b>{sit.name}</b>، {guests(sit.size)}</p>
            {guest && <Allergies list={guest.allergies} />}
            {guest?.note && <p className={x.note}>{guest.note}</p>}
            <div className={x.actions}>
              <button type="button" className={s.btn} aria-pressed={sit.paused} onClick={() => patchSit(sel.id, { ...sit, paused: !sit.paused })}>
                <Icon name={sit.paused ? 'play' : 'pause'} /> {sit.paused ? 'استئناف المؤقت' : 'إيقاف المؤقت'}
              </button>
              <button type="button" className={s.btn} onClick={() => patchSit(sel.id, { ...sit, limit: sit.limit + 15 })}><Icon name="plus" /> تمديد 15 دقيقة</button>
              <button type="button" className={s.btn} onClick={() => setParty({ kind: 'move', id: sel.id, name: sit.name, size: sit.size })}><Icon name="swap" /> نقل إلى طاولة أخرى</button>
              <button
                type="button"
                className={s.btnPrimary}
                onClick={() =>
                  setConfirm({
                    title: 'إنهاء الجلسة',
                    body: `هل غادر ${sit.name} الطاولة ${sel.no}؟ ستنتقل إلى التنظيف.`,
                    action: 'نعم، غادروا',
                    run: () => {
                      patchSit(sel.id, { ...sit, status: 'dirty', name: '', size: 0, mins: 0, paused: false, resId: '' });
                      if (sit.resId) patchRes(sit.resId, { status: 'done' });
                      show(`انتهت جلسة الطاولة ${sel.no}.`);
                    },
                  })
                }
              >
                إنهاء الجلسة
              </button>
              {guest && <Link to={href('guest', guest.id)} go={() => go('guest', guest.id)} className={s.btn}>ملف الضيف</Link>}
            </div>
          </>
        )}
        {(sit?.status === 'dirty' || sit?.status === 'blocked') && (
          <button type="button" className={s.btnPrimary} onClick={() => { patchSit(sel.id, null); show(`الطاولة ${sel.no} جاهزة.`); }}>
            <Icon name="check" /> {sit.status === 'dirty' ? 'نُظّفت وجاهزة' : 'رفع الحجب'}
          </button>
        )}
        {!sit && (
          <>
            {hold && (
              <article className={x.due}>
                <Link to={href('guest', hold.id)} go={() => go('guest', hold.id)} className={x.name}>{hold.name}</Link>
                <span className={x.meta}>{timeLabel(hold.time)}، {guests(hold.size)}{isLate(hold, night.clock) ? '، متأخر' : ''}</span>
                <Allergies list={hold.allergies} />
                {resActions(hold)}
              </article>
            )}
            {!hold && next && <p className={x.meta}>الحجز التالي: {next.name} الساعة {timeLabel(next.time)}.</p>}
            <Stepper label="ضيوف دون حجز" value={Math.min(walk, sel.seats)} min={1} max={sel.seats} onChange={setWalk} />
            <button type="button" className={hold ? s.btn : s.btnPrimary} onClick={() => trySeat(sel.id, { kind: 'wait', id: '', name: 'ضيف دون حجز', size: Math.min(walk, sel.seats) })}>
              أجلس الآن
            </button>
            <button type="button" className={s.btn} onClick={() => patchSit(sel.id, { status: 'blocked', name: '', size: 0, mins: 0, limit: 0, paused: false, resId: '' })}>
              <Icon name="lock" /> حجب الطاولة
            </button>
          </>
        )}
      </div>
    );
  };

  /* ── الانتظار ── */
  const suggested = quoteFor(night, wSize);
  const quoted = Math.max(5, suggested + wExtra);
  const wErr = { name: wName.trim().length < 3 ? 'اكتب اسم الضيف (3 أحرف على الأقل).' : '', phone: !phoneOk(wPhone) ? 'رقم الجوال يبدأ بـ 05 ويتكون من 10 أرقام.' : '' };
  const addWait = (e: FormEvent) => {
    e.preventDefault();
    setWTried(true);
    if (wErr.name || wErr.phone) return;
    runAdd(() => {
      setNight((n) => ({
        ...n,
        wait: [...n.wait, { id: uid(), name: wName.trim(), phone: wPhone.trim(), size: wSize, added: n.clock, quoted, notified: null, status: 'waiting', note: '' }],
      }));
      show(`أضيف ${wName.trim()} إلى الانتظار، المدة المعلنة ${minutes(quoted)}.`);
      setWName('');
      setWPhone('');
      setWExtra(0);
      setWTried(false);
    });
  };
  const notify = (w: Wait) => {
    setNotifying(w.id);
    runSend(() => { setNight((n) => ({ ...n, wait: n.wait.map((i) => (i.id === w.id ? { ...i, notified: n.clock } : i)) })); show(`محاكاة: رسالة إلى ${w.name} تفيد بأن طاولته جاهزة.`); });
  };

  const listed = night.res
    .filter((r) => filter === 'all' || (filter === 'next' && pending(r)) || (filter === 'late' && isLate(r, night.clock)) || (filter === 'noshow' && r.status === 'noshow'))
    .filter((r) => !query.trim() || r.name.includes(query.trim()) || r.phone.includes(query.trim()))
    .sort((a, b) => a.time - b.time);

  const search = (
    <label className={x.search}>
      <Icon name="search" />
      <span className={x.srOnly}>ابحث بالاسم أو الجوال</span>
      <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث بالاسم أو الجوال" />
    </label>
  );
  const noResults = (
    <Empty
      icon="search"
      title="لا نتائج مطابقة"
      action={
        <button type="button" className={s.btn} onClick={() => { setQuery(''); setFilter('all'); }}>مسح البحث</button>
      }
    />
  );

  const guest = page === 'guest' && param ? night.res.find((r) => r.id === param) : undefined;

  return (
    <div className={x.theme}>
      <header className={x.stand}>
        <div className={x.brand}>
          <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">
            <circle cx="16" cy="16" r="9" /><circle cx="16" cy="3.5" r="3" /><circle cx="16" cy="28.5" r="3" /><circle cx="3.5" cy="16" r="3" />
            <circle cx="28.5" cy="16" r="3" />
          </svg>
          طاولة
        </div>
        <nav className={x.nav} aria-label="أقسام التطبيق">
          {nav.map((n) => (
            <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={page === n.id}>
              <Icon name={n.icon} />
              <span>{n.label}</span>
              {n.id === 'wait' && waiting.length > 0 && <b className={s.num}>{waiting.length}</b>}
              {n.id === 'book' && late.length > 0 && <b className={s.num} title="حجوزات متأخرة">{late.length}</b>}
            </Link>
          ))}
        </nav>
        <div className={x.clock}>
          <div><strong>{timeLabel(night.clock)}</strong><span>{gDate(night.date, { weekday: 'long', day: 'numeric', month: 'long' })}</span></div>
          <button type="button" onClick={() => setRunning((v) => !v)} aria-pressed={!running} aria-label={running ? 'إيقاف ساعة المحاكاة' : 'تشغيل ساعة المحاكاة'}>
            <Icon name={running ? 'pause' : 'play'} />
          </button>
        </div>
      </header>

      <main key={page} className={x.main}>
        {page === 'floor' &&
          (param && !sel ? (
            missing('لا توجد طاولة بهذا الرقم', 'floor')
          ) : (
            <>
              <div className={x.head}>
                <h1>الصالة الآن</h1>
                <p>
                  على الطاولات {guests(seatedGuests)}، الطاولات الفارغة <span className={s.num}>{freeCount}</span>، <span className={s.num}>{waiting.length}</span> في الانتظار
                </p>
              </div>
              <div className={x.floor}>
                <section className={x.board}>
                  <FloorPlan night={night} selected={sel?.id ?? ''} party={party} onPick={pick} />
                  <ul className={x.legend}>
                    {(Object.keys(stateName) as State[]).map((k) => (
                      <li key={k}><i className={x[`k_${k}`]} />{stateName[k]}</li>
                    ))}
                  </ul>
                </section>
                <aside className={x.panel} aria-live="off">{panel()}</aside>
              </div>
            </>
          ))}

        {page === 'book' && (
          <>
            <div className={x.head}>
              <h1>حجوزات الليلة</h1>
              <button type="button" className={s.btnPrimary} onClick={() => setAdding(true)} disabled={night.clock > CLOSE - 30}><Icon name="plus" /> حجز جديد</button>
            </div>
            <Timeline night={night} href={(id) => href('guest', id)} go={(id) => go('guest', id)} />
            <div className={x.toolbar}>
              <div className={s.segmented} role="group" aria-label="تصفية الحجوزات">
                {filters.map(([k, label]) => (
                  <button type="button" key={k} aria-pressed={filter === k} onClick={() => setFilter(k)}>{label}</button>
                ))}
              </div>
              {search}
            </div>
            {!listed.length &&
              (query.trim() ? noResults : <Empty icon="calendar" title="لا حجوزات في هذه الفئة" action={<button type="button" className={s.btn} onClick={() => setFilter('all')}>عرض الكل</button>} />)}
            <ol className={x.list}>
              {listed.map((r) => (
                <li key={r.id}>
                  <time>{timeLabel(r.time)}</time>
                  <div className={s.grow}>
                    <Link to={href('guest', r.id)} go={() => go('guest', r.id)} className={x.name}>{r.name}</Link>
                    <span className={x.meta}>{guests(r.size)}، {tableById(r.tableId) ? `طاولة ${tableById(r.tableId)?.no}` : 'دون طاولة'}{r.occasion ? `، ${r.occasion}` : ''}</span>
                    <Allergies list={r.allergies} />
                  </div>
                  <Tag t={isLate(r, night.clock) ? 'bad' : statusTone[r.status]}>{isLate(r, night.clock) ? 'متأخر' : statusName[r.status]}</Tag>
                  {pending(r) && resActions(r)}
                </li>
              ))}
            </ol>
          </>
        )}

        {page === 'wait' && (
          <>
            <div className={x.head}><h1>قائمة الانتظار</h1><p>{waiting.length ? `بانتظار طاولة: ${guests(waiting.reduce((a, w) => a + w.size, 0))}` : 'لا أحد ينتظر الآن'}</p></div>
            <div className={x.split}>
              <form className={`${x.sheet} ${s.stack}`} onSubmit={addWait} noValidate>
                <h2>إضافة إلى الانتظار</h2>
                <label className={s.field}>
                  <span>اسم الضيف</span>
                  <input className={s.input} value={wName} onChange={(e) => setWName(e.target.value)} aria-invalid={wTried && !!wErr.name} />
                  {wTried && wErr.name && <em className={x.error}>{wErr.name}</em>}
                </label>
                <label className={s.field}>
                  <span>رقم الجوال</span>
                  <input className={s.input} dir="ltr" inputMode="tel" placeholder="05XXXXXXXX" value={wPhone} onChange={(e) => setWPhone(e.target.value)} aria-invalid={wTried && !!wErr.phone} />
                  {wTried && wErr.phone && <em className={x.error}>{wErr.phone}</em>}
                </label>
                <Stepper label="عدد الضيوف" value={wSize} min={1} max={8} onChange={setWSize} />
                <Stepper label="الانتظار المعلن (دقيقة)" value={quoted} min={5} max={180} step={5} onChange={(n) => setWExtra(n - suggested)} />
                <p className={x.meta}>التقدير حسب الطاولات الحالية: {minutes(suggested)}.</p>
                <button type="submit" className={s.btnPrimary} disabled={adder}>{adder ? 'جارٍ الإضافة…' : 'أضف إلى القائمة'}</button>
              </form>
              <div>
                {!waiting.length && <Empty icon="clock" title="القائمة فارغة" hint="أضف الضيوف الواقفين عند المدخل من النموذج." />}
                <ol className={x.queue}>
                  {waiting.map((w, i) => {
                    const spent = night.clock - w.added;
                    const ready = tables.some((t) => canSeat(night, t, w.size) && !holdFor(night, t.id));
                    return (
                      <li key={w.id} className={x.ticket}>
                        <span className={`${x.pos} ${s.num}`}>{i + 1}</span>
                        <div className={s.grow}>
                          <div className={s.spread}><b>{w.name}</b>{ready && <Tag t="ok">توجد طاولة</Tag>}</div>
                          <span className={x.meta}>
                            {guests(w.size)}، <span className={s.num}>{w.phone}</span>
                            {w.note ? `، ${w.note}` : ''}
                          </span>
                          <div className={`${x.wbar} ${spent > w.quoted ? x.wover : ''}`} aria-hidden="true"><i style={{ transform: `scaleX(${Math.min(1, spent / w.quoted)})` }} /></div>
                          <span className={x.meta}>
                            انتظر {minutes(spent)} من {minutes(w.quoted)}
                            {spent > w.quoted ? '، تجاوز المدة المعلنة' : ''}
                            {w.notified !== null ? `، نُبّه الساعة ${timeLabel(w.notified)}` : ''}
                          </span>
                          <div className={s.row}>
                            <button type="button" className={`${s.btn} ${x.tap}`} onClick={() => notify(w)} disabled={sender}>
                              <Icon name="bell" /> {sender && notifying === w.id ? 'جارٍ الإرسال…' : w.notified !== null ? 'تنبيه مجدداً' : 'نبّه'}
                            </button>
                            <button type="button" className={`${s.btnPrimary} ${x.tap}`} onClick={() => startSeating({ kind: 'wait', id: w.id, name: w.name, size: w.size })}>أجلس</button>
                            <button
                              type="button"
                              className={`${s.btn} ${x.tap}`}
                              onClick={() =>
                                setConfirm({
                                  title: 'إزالة من القائمة',
                                  body: `ستزيل ${w.name} من قائمة الانتظار.`,
                                  action: 'أزل',
                                  run: () => { setParty(null); setNight((n) => ({ ...n, wait: n.wait.map((it) => (it.id === w.id ? { ...it, status: 'left' } : it)) })); },
                                })
                              }
                            >
                              غادر
                            </button>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </div>
            </div>
          </>
        )}

        {page === 'guest' && !param && (
          <>
            <div className={x.head}><h1>ضيوف الليلة</h1>{search}</div>
            {!listed.length && noResults}
            <ul className={x.cards}>
              {listed.map((r) => (
                <li key={r.id}>
                  <Link to={href('guest', r.id)} go={() => go('guest', r.id)}>
                    <b>{r.name}</b>
                    <span className={x.meta}>{r.visits > 1 ? `ضيف متكرر، ${r.visits} زيارات` : 'زيارة أولى'}</span>
                    <Allergies list={r.allergies} />
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}

        {page === 'guest' &&
          param &&
          (!guest ? (
            missing('لا يوجد ضيف بهذا الرابط', 'guest')
          ) : (
            <>
              <Link to={href('guest')} go={() => go('guest')} className={x.back}><Icon name="arrowR" /> كل الضيوف</Link>
              <div className={x.head}>
                <h1>{guest.name}</h1>
                <Tag t={isLate(guest, night.clock) ? 'bad' : statusTone[guest.status]}>{isLate(guest, night.clock) ? 'متأخر' : statusName[guest.status]}</Tag>
              </div>
              <div className={x.profile}>
                <section className={`${x.sheet} ${s.stack}`}>
                  <h2>حجز الليلة</h2>
                  <dl className={x.facts}>
                    <dt>الوقت</dt>
                    <dd>{timeLabel(guest.time)}</dd>
                    <dt>العدد</dt>
                    <dd>{guests(guest.size)}</dd>
                    <dt>الجوال</dt>
                    <dd className={s.num}>{guest.phone}</dd>
                    <dt>المناسبة</dt>
                    <dd>{guest.occasion || 'لا توجد'}</dd>
                    <dt>الزيارات</dt>
                    <dd className={s.num}>{guest.visits}</dd>
                    <dt>مرات الغياب</dt>
                    <dd className={s.num}>{guest.missed}</dd>
                  </dl>
                  {pending(guest) && (
                    <label className={s.field}>
                      <span>الطاولة المخصصة</span>
                      <select className={s.input} value={guest.tableId} onChange={(e) => patchRes(guest.id, { tableId: e.target.value })}>
                        <option value="">دون طاولة</option>
                        {tables
                          .filter((t) => t.seats >= guest.size)
                          .map((t) => (
                            <option key={t.id} value={t.id} disabled={night.res.some((r) => r.id !== guest.id && r.tableId === t.id && pending(r) && Math.abs(r.time - guest.time) < 90)}>
                              طاولة {t.no}، {zoneName[t.zone]}
                            </option>
                          ))}
                      </select>
                    </label>
                  )}
                  {resActions(guest)}
                  {pending(guest) && (
                    <button
                      type="button"
                      className={s.btn}
                      onClick={() =>
                        setConfirm({ title: 'إلغاء الحجز', body: `سيُلغى حجز ${guest.name} وتتحرر الطاولة.`, action: 'ألغِ الحجز', run: () => { setParty(null); patchRes(guest.id, { status: 'cancelled' }); } })
                      }
                    >
                      إلغاء الحجز
                    </button>
                  )}
                  {(guest.status === 'noshow' || guest.status === 'cancelled') && (
                    <button
                      type="button"
                      className={s.btn}
                      onClick={() => { patchRes(guest.id, { status: 'booked', missed: guest.status === 'noshow' ? guest.missed - 1 : guest.missed }); show('أعيد الحجز إلى القائمة.'); }}
                    >
                      <Icon name="refresh" /> تراجع وأعد الحجز
                    </button>
                  )}
                </section>
                <section className={`${x.sheet} ${s.stack}`}>
                  <h2>الحساسية</h2>
                  <p className={x.meta}>تظهر للمضيف على المخطط وتُبلّغ للمطبخ قبل الطلب.</p>
                  <div className={x.chips} role="group" aria-label="أنواع الحساسية">
                    {allergyList.map((a) => {
                      const on = guest.allergies.includes(a);
                      return (
                        <button type="button" key={a} aria-pressed={on} onClick={() => patchRes(guest.id, { allergies: on ? guest.allergies.filter((i) => i !== a) : [...guest.allergies, a] })}>
                          {on && <Icon name="check" size={15} />}
                          {a}
                        </button>
                      );
                    })}
                  </div>
                  <label className={s.field}>
                    <span>ملاحظات الضيف (تُحفظ أثناء الكتابة)</span>
                    <textarea className={s.input} rows={4} value={guest.note} onChange={(e) => patchRes(guest.id, { note: e.target.value })} placeholder="مكان مفضل، كرسي أطفال، طلب خاص" />
                  </label>
                </section>
              </div>
            </>
          ))}
      </main>

      {adding && (
        <ResForm
          night={night}
          onClose={() => setAdding(false)}
          onSave={(r) => { setNight((n) => ({ ...n, res: [...n.res, r] })); setAdding(false); show(`تأكد حجز ${r.name} الساعة ${timeLabel(r.time)}.`); }}
        />
      )}
      {confirm && (
        <Dialog title={confirm.title} onClose={() => setConfirm(null)}>
          <div className={s.stack}>
            <p>{confirm.body}</p>
            <div className={s.row}>
              <button type="button" className={s.btnPrimary} onClick={() => { confirm.run(); setConfirm(null); }}>
                {confirm.action}
              </button>
              <button type="button" className={s.btn} onClick={() => setConfirm(null)}>تراجع</button>
            </div>
          </div>
        </Dialog>
      )}
      <Toast toast={toast} />
    </div>
  );
}
