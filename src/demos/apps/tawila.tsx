import '@fontsource/noto-naskh-arabic/700.css';
import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, Fragment, type KeyboardEvent, type ReactNode } from 'react';
import { arCount, gDate, timeLabel } from '../gulf';
import { Icon } from '../icons';
import { uid, usePersisted, useRoute, useTitle, useToast, useStartBlank } from '../kit';
import { Dialog, Link, Toast } from '../ui';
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
  /** The visitor's own night: starts empty and follows the device clock. */
  own?: boolean;
}

const OPEN = 18 * 60;
const CLOSE = 24 * 60;
const GRACE = 15;
const HOLD = 60;
const allergyList = ['المكسرات', 'الغلوتين', 'الألبان', 'المأكولات البحرية', 'البيض', 'السمسم'];
const statusName: Record<ResStatus, string> = { booked: 'مؤكد', arrived: 'وصل', seated: 'على الطاولة', done: 'غادر', noshow: 'ما حضر', cancelled: 'ملغى' };
type Tone = 'ok' | 'warn' | 'bad' | 'info';
const statusTone: Record<ResStatus, Tone> = { booked: 'info', arrived: 'warn', seated: 'ok', done: 'info', noshow: 'bad', cancelled: 'bad' };

const limitFor = (size: number) => (size <= 2 ? 75 : size <= 4 ? 90 : 120);
const guests = (n: number) => arCount(n, 'شخص واحد', 'شخصين', 'أشخاص', 'شخص');
const minutes = (n: number) => arCount(n, 'دقيقة', 'دقيقتين', 'دقائق', 'دقيقة');
const latin = (v: string) => v.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
const cleanPhone = (p: string) => latin(p).replace(/[\s()-]/g, '').replace(/^(\+|00)?966/, '0').replace(/^5/, '05');
const phoneOk = (p: string) => /^05\d{8}$/.test(cleanPhone(p));
const norm = (v: string) => latin(v).trim().toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
const nameError = (v: string) => (v.trim().length < 2 ? 'اكتب الاسم' : '');
const phoneError = (v: string) => (!phoneOk(v) ? 'الجوال 10 أرقام يبدأ 05' : '');
/** Keeps kunya and title prefixes with the name on narrow timeline blocks. */
const shortName = (n: string) => n.split(' ').slice(0, /^(أبو|أم|م\.|د\.) /.test(n) ? 2 : 1).join(' ');
/** A service night runs past midnight, so the date only rolls at 5 am. */
const nightDate = () => {
  const d = new Date(Date.now() - 5 * 3600_000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const deviceClock = () => {
  const d = new Date();
  const m = d.getHours() * 60 + d.getMinutes();
  return d.getHours() < 5 ? m + 24 * 60 : m;
};
const emptyNight = (): Night => ({ date: nightDate(), clock: deviceClock(), res: [], wait: [], sit: {}, own: true });
const advance = (n: Night, by: number): Night => ({
  ...n,
  clock: n.clock + by,
  sit: Object.fromEntries(Object.entries(n.sit).map(([k, v]) => [k, v.status === 'seated' && !v.paused ? { ...v, mins: v.mins + by } : v])),
});
/** Seeded rows carry made-up numbers, so their messages are copied rather than sent. */
const isSample = (id: string) => /^[rw]\d{1,2}$/.test(id);
/** True when another booking already needs that table around the same time. */
const clashes = (night: Night, r: Res, tableId: string) =>
  night.res.some((o) => o.id !== r.id && o.tableId === tableId && (pending(o) || o.status === 'seated') && Math.abs(o.time - r.time) < 90);

const R = (id: string, name: string, phone: string, size: number, time: number, status: ResStatus, tableId: string, extra: Partial<Res> = {}): Res => ({
  id, name, phone, size, time, status, tableId, visits: 1, missed: 0, allergies: [], note: '', occasion: '', ...extra,
});

const seed = (): Night => ({
  date: nightDate(),
  clock: 20 * 60 + 12,
  res: [
    R('r1', 'العتيبي (طرف أبو فيصل)', '0551204478', 4, 1125, 'done', 't3', { visits: 6 }),
    R('r2', 'أم تركي', '0504417732', 2, 1155, 'seated', 't1', { visits: 3, allergies: ['المكسرات'], note: 'تبي جنب الشباك' }),
    R('r3', 'أبو ريان', '0569903145', 6, 1170, 'seated', 't6', { visits: 11, occasion: 'ذكرى زواج', note: 'قهوة سعودي بعد العشا، يخفف الإضاءة' }),
    R('r4', 'Sarah K.', '0537782016', 4, 1185, 'booked', 't4', { missed: 1 }),
    R('r5', 'عبدالله المطيري', '0556610923', 2, 1200, 'arrived', 't2', { visits: 2, allergies: ['الغلوتين', 'الألبان'] }),
    R('r6', 'د. هيفاء باعشن', '0591138870', 8, 1230, 'booked', 't9', { visits: 4, occasion: 'اجتماع عائلي', note: 'كرسيين أطفال' }),
    R('r7', 'م. عبدالرحمن بن سعود آل الشيخ', '0548825501', 4, 1245, 'booked', 't12', { allergies: ['المأكولات البحرية'] }),
    R('r8', 'لمى السبيعي', '0502296614', 6, 1275, 'booked', 't14', { visits: 5, occasion: 'يوم ميلاد' }),
    R('r9', 'أبو نواف', '', 2, 1290, 'booked', 't11'),
    R('r10', 'أمل العنزي', '0535501268', 4, 1320, 'booked', 't7', { visits: 8, allergies: ['السمسم'] }),
  ],
  wait: [
    { id: 'w1', name: 'بدر الشمري', phone: '0557719034', size: 4, added: 1182, quoted: 25, notified: null, status: 'waiting', note: 'عادي برا' },
    { id: 'w2', name: 'دانة الرشيد', phone: '0506628871', size: 2, added: 1190, quoted: 15, notified: null, status: 'waiting', note: '' },
  ],
  sit: {
    t1: { status: 'seated', name: 'أم تركي', size: 2, mins: 44, limit: 75, paused: false, resId: 'r2' },
    t6: { status: 'seated', name: 'أبو ريان', size: 6, mins: 31, limit: 120, paused: false, resId: 'r3' },
    t5: { status: 'seated', name: 'بدون حجز', size: 3, mins: 82, limit: 90, paused: false, resId: '' },
    t8: { status: 'seated', name: 'عائلة أبو سلمان', size: 5, mins: 58, limit: 120, paused: true, resId: '' },
    t10: { status: 'seated', name: 'شباب ×4', size: 4, mins: 96, limit: 90, paused: false, resId: '' },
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
const nav: { id: Page; label: string }[] = [
  { id: 'book', label: 'الحجوزات' },
  { id: 'floor', label: 'الصالة' },
  { id: 'wait', label: 'الانتظار' },
  { id: 'guest', label: 'الضيوف' },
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
      {t.round ? <circle r={half} className={x.top} /> : <rect x={-half} y={-halfH} width={half * 2} height={halfH * 2} rx={3} className={x.top} />}
      {state === 'dirty' && (t.round ? <circle r={half} fill="url(#tw-hatch)" /> : <rect x={-half} y={-halfH} width={half * 2} height={halfH * 2} rx={3} fill="url(#tw-hatch)" />)}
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
  const [over, setOver] = useState(false);
  const measure = () => {
    const el = scroller.current;
    if (!el) return;
    setOver(el.scrollWidth - el.clientWidth > 4);
  };
  useEffect(() => {
    const observer = new ResizeObserver(measure);
    if (scroller.current) observer.observe(scroller.current);
    return () => observer.disconnect();
  }, []);
  return (
    <>
    <div className={x.planWrap}>
    <div className={x.planScroll} ref={scroller}>
      <svg className={x.plan} viewBox="0 0 900 550" role="group" aria-label="مخطط الصالة الحي">
        <defs><pattern id="tw-hatch" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="3" height="9" className={x.hatch} /></pattern></defs>
        <rect x={8} y={8} width={580} height={534} rx={0} className={x.floorHall} />
        <rect x={16} y={360} width={564} height={174} rx={0} className={x.floorFamily} />
        <rect x={604} y={8} width={288} height={534} rx={0} className={x.floorTerrace} />
        <path d="M16 352H250M330 352H580" className={x.partition} />
        <path d="M596 30V230M596 300V520" className={x.glass} />
        <rect x={566} y={140} width={22} height={150} rx={0} className={x.pass} />
        <text transform="translate(577 215) rotate(-90)" className={x.passText}>شباك المطبخ</text>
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
    </div>
    {over && <p className={x.planHint}>اسحب للجلسة الخارجية</p>}
    </>
  );
}

function Stepper({ label, value, min, max, step = 1, onChange }: { label: string; value: number; min: number; max: number; step?: number; onChange: (n: number) => void }) {
  return (
    <div className={x.stepper} role="group" aria-label={label}>
      <span>{label}</span>
      <button type="button" onClick={() => onChange(Math.max(min, value - step))} disabled={value <= min} aria-label={`إنقاص ${label}`}><Icon name="minus" /></button>
      <output className={x.num}>{value}</output>
      <button type="button" onClick={() => onChange(Math.min(max, value + step))} disabled={value >= max} aria-label={`زيادة ${label}`}><Icon name="plus" /></button>
    </div>
  );
}

function Status({ t, children }: { t: Tone; children: string }) {
  return <span className={`${x.status} ${x[`s_${t}`]}`}>{children}</span>;
}

function Empty({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className={x.empty}>
      <p>{title}</p>
      {action}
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
  const [time, setTime] = useState(Math.max(OPEN, Math.min(CLOSE - 30, Math.ceil((night.clock + 30) / 15) * 15)));
  const [tableId, setTableId] = useState('');
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  const free = tables.filter(
    (t) => t.seats >= size && !night.res.some((r) => r.tableId === t.id && (pending(r) || r.status === 'seated') && Math.abs(r.time - time) < 90),
  );
  const errors = {
    name: nameError(name),
    phone: phoneError(phone),
    table: !free.some((t) => t.id === tableId) ? (free.length ? 'اختر طاولة' : 'ما فيه طاولة، غيّر الوقت أو العدد') : '',
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (errors.name || errors.phone || errors.table) return;
    onSave(R(uid(), name.trim(), cleanPhone(phone), size, time, 'booked', tableId, { note: note.trim() }));
  };
  const slots = Array.from({ length: (CLOSE - 30 - OPEN) / 15 + 1 }, (_, i) => OPEN + i * 15).filter((m) => m >= night.clock);
  return (
    <Dialog title="حجز جديد" onClose={onClose}>
      <form className={x.stack} onSubmit={submit} noValidate>
        <label className={x.field}>
          <span>الاسم</span>
          <input className={x.input} value={name} onChange={(e) => setName(e.target.value)} aria-invalid={tried && !!errors.name} />
          {tried && errors.name && <em className={x.error}>{errors.name}</em>}
        </label>
        <label className={x.field}>
          <span>رقم الجوال</span>
          <input className={x.input} dir="ltr" inputMode="tel" placeholder="05XXXXXXXX" value={phone} onChange={(e) => setPhone(e.target.value)} aria-invalid={tried && !!errors.phone} />
          {tried && errors.phone && <em className={x.error}>{errors.phone}</em>}
        </label>
        <Stepper label="عدد الأشخاص" value={size} min={1} max={8} onChange={setSize} />
        <div className={x.formGrid}>
          <label className={x.field}>
            <span>الوقت</span>
            <select className={x.input} value={time} onChange={(e) => setTime(Number(e.target.value))}>
              {slots.map((m) => (
                <option key={m} value={m}>{timeLabel(m)}</option>
              ))}
            </select>
          </label>
          <label className={x.field}>
            <span>الطاولة</span>
            <select className={x.input} value={tableId} onChange={(e) => setTableId(e.target.value)} aria-invalid={tried && !!errors.table}>
              <option value="">اختر طاولة</option>
              {free.map((t) => (
                <option key={t.id} value={t.id}>طاولة {t.no}، {zoneName[t.zone]}</option>
              ))}
            </select>
          </label>
        </div>
        {tried && errors.table && <em className={x.error}>{errors.table}</em>}
        <label className={x.field}><span>ملاحظة (اختياري)</span><input className={x.input} value={note} onChange={(e) => setNote(e.target.value)} /></label>
        <div className={x.row}>
          <button type="submit" className={x.primary}>احجز</button>
          <button type="button" className={x.btn} onClick={onClose}>رجوع</button>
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
        {[...tables, ...(night.res.some((r) => !tableById(r.tableId) && r.status !== 'cancelled') ? [null] : [])].map((t) => (
          <div key={t?.id ?? 'none'} className={x.tlRow}>
            {t ? <b>ط <span className={x.num}>{t.no}</span></b> : <b className={x.noTable}>بدون طاولة</b>}
            <div className={x.track}>
              {night.res
                .filter((r) => (t ? r.tableId === t.id : !tableById(r.tableId)) && r.status !== 'cancelled')
                .map((r) => (
                  <Link
                    key={r.id}
                    to={href(r.id)}
                    go={() => go(r.id)}
                    className={`${x.block} ${x[`b_${isLate(r, night.clock) ? 'late' : r.status}`]}`}
                    style={{ insetInlineStart: pct(r.time), width: `${(Math.min(limitFor(r.size), CLOSE - r.time) / (CLOSE - OPEN)) * 100}%` }}
                  >
                    <span>{shortName(r.name)} · {r.size}</span>
                    <span className={x.srOnly}>{timeLabel(r.time)}، {isLate(r, night.clock) ? 'متأخر' : statusName[r.status]}</span>
                  </Link>
                ))}
              {night.clock >= OPEN && night.clock <= CLOSE && <i className={x.now} style={{ insetInlineStart: pct(night.clock) }} />}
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
  ['noshow', 'ما حضر'],
];
type Confirm = { title: string; body: string; action: string; run: () => void };

export default function Tawila() {
  const { page, param, go, href } = useRoute('tawila', pages, 'book');
  const [night, setNight] = usePersisted<Night>('tawila:night-v2', seed);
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

  useTitle(`${pageTitle[page]} | طاولة`);

  // A night saved on an earlier day starts over.
  useEffect(() => {
    setNight((n) => (n.date === nightDate() ? n : n.own ? emptyNight() : seed()));
  }, [setNight]);

  const own = !!night.own;
  const open = night.clock < CLOSE + 60;
  useEffect(() => {
    if (own) {
      // Real nights follow the device clock, including time the tab was asleep.
      const sync = () =>
        setNight((n) => {
          if (n.date !== nightDate()) return emptyNight();
          const by = deviceClock() - n.clock;
          return by > 0 ? advance(n, by) : n;
        });
      sync();
      const id = setInterval(sync, 5000);
      return () => clearInterval(id);
    }
    if (!running || !open) return;
    const id = setInterval(() => setNight((n) => advance(n, 1)), 3000);
    return () => clearInterval(id);
  }, [own, running, open, setNight]);

  // keeps what the visitor added and switches to their own night on the device clock
  useStartBlank(() => {
    setNight((n) => {
      if (n.own) return n;
      const seeded = seed().sit;
      const sit = Object.entries(n.sit).filter(([id, v]) => (v.resId ? !isSample(v.resId) : v.status === 'seated' && seeded[id]?.name !== v.name));
      return { ...emptyNight(), res: n.res.filter((r) => !isSample(r.id)), wait: n.wait.filter((w) => !isSample(w.id)), sit: Object.fromEntries(sit) };
    });
    setParty(null);
    setConfirm(null);
    setFilter('all');
    setQuery('');
  });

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
        const queued = p.kind === 'wait' ? n.wait.find((w) => w.id === p.id) : undefined;
        const record = queued ? R(uid(), queued.name, queued.phone, queued.size, n.clock, 'seated', tableId, { note: queued.note }) : undefined;
        if (record) res = [...res, record];
        sit[tableId] = { status: 'seated', name: p.name, size: p.size, mins: 0, limit: limitFor(p.size), paused: false, resId: p.kind === 'res' ? p.id : (record?.id ?? '') };
        if (p.kind === 'res') res = res.map((r) => (r.id === p.id ? { ...r, status: 'seated', tableId } : r));
      }
      const wait = p.kind === 'wait' ? n.wait.map((w) => (w.id === p.id ? { ...w, status: 'seated' as const } : w)) : n.wait;
      return { ...n, sit, res, wait };
    });
    setParty(null);
    go('floor', tableId);
    show(`${p.name} · ط ${no}`);
  };

  /** يؤكّد قبل استعمال طاولة محجوزة لضيف آخر. */
  const trySeat = (tableId: string, p: Party) => {
    const hold = holdFor(night, tableId);
    if (hold && hold.id !== p.id) {
      setConfirm({
        title: 'الطاولة محجوزة',
        body: `محجوزة لـ ${hold.name} الساعة ${timeLabel(hold.time)}، وبيصير حجزه بدون طاولة`,
        action: 'أجلس',
        run: () => { patchRes(hold.id, { tableId: '' }); seat(tableId, p); },
      });
    } else seat(tableId, p);
  };

  const pick = (tableId: string) => {
    const t = tableById(tableId);
    if (!t) return;
    if (party) {
      if (canSeat(night, t, party.size)) trySeat(tableId, party);
      else show(`ط ${t.no} ${night.sit[tableId] ? 'مشغولة' : 'ما تكفي العدد'}`, 'err');
    } else go('floor', tableId);
  };

  const startSeating = (p: Party) => { setParty(p); go('floor'); };

  const markNoShow = (r: Res) =>
    setConfirm({
      title: 'ما حضر',
      body: `${r.name} متأخر ${minutes(Math.max(0, night.clock - r.time))}، وتفضى الطاولة`,
      action: 'سجّل',
      run: () => { setParty(null); patchRes(r.id, { status: 'noshow', missed: r.missed + 1 }); show(`${r.name} · ما حضر`); },
    });

  const send = (id: string, phone: string, text: string) => {
    if (phone && !isSample(id)) {
      window.open(`https://wa.me/966${cleanPhone(phone).slice(1)}?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
      return;
    }
    copy(text, 'انتسخت الرسالة');
  };
  const copy = (text: string, done: string) => {
    const fail = () => show('ما انتسخ، اسمح للمتصفح بالنسخ', 'err');
    if (!navigator.clipboard) return fail();
    navigator.clipboard.writeText(text).then(() => show(done), fail);
  };
  const confirmText = (r: Res) => {
    const no = tableById(r.tableId)?.no;
    return `هلا ${r.name}، حجزك الليلة الساعة ${timeLabel(r.time)}، ${guests(r.size)}${no ? `، طاولة ${no}` : ''}`;
  };

  const sheetRows = () =>
    night.res
      .filter((r) => r.status !== 'cancelled')
      .sort((a, b) => a.time - b.time)
      .map((r) => [timeLabel(r.time), r.name, String(r.size), String(tableById(r.tableId)?.no ?? '-'), r.allergies.join(' + '), statusName[r.status]]);
  const sheetTotals = () => {
    const came = night.res.filter((r) => r.status !== 'cancelled' && r.status !== 'noshow');
    return { covers: came.reduce((sum, r) => sum + r.size, 0), noshow: night.res.filter((r) => r.status === 'noshow').length };
  };
  const copySheet = () => {
    const { covers, noshow } = sheetTotals();
    const lines = sheetRows().map(([time, name, size, table, allergy, status]) =>
      [time, name, guests(Number(size)), `ط ${table}`, allergy && `حساسية ${allergy}`, status === statusName.noshow && status].filter(Boolean).join(' · '),
    );
    copy([`كشف ${gDate(night.date)}`, ...lines, `الأشخاص ${covers} · ما حضر ${noshow}`].join('\n'), 'انتسخ الكشف');
  };
  const downloadCsv = () => {
    const { covers, noshow } = sheetTotals();
    // A leading = + - @ would run as a formula in spreadsheet apps.
    const cell = (v: string) => `"${(/^[=+@]|^-./.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
    const rows = [['الوقت', 'الاسم', 'الأشخاص', 'الطاولة', 'الحساسية', 'الحالة'], ...sheetRows(), ['مجموع الأشخاص', String(covers)], ['ما حضر', String(noshow)]];
    const url = URL.createObjectURL(new Blob(['\uFEFF' + rows.map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `tawila-${night.date}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };


  const restore = (r: Res) => {
    const taken = !!r.tableId && (clashes(night, r, r.tableId) || (!!night.sit[r.tableId] && r.time - night.clock <= HOLD));
    patchRes(r.id, { status: 'booked', tableId: taken ? '' : r.tableId, missed: r.status === 'noshow' ? r.missed - 1 : r.missed });
    show(taken ? 'رجع الحجز بدون طاولة، اختر طاولة' : 'رجع الحجز');
  };

  const resActions = (r: Res) => (
    <div className={x.row}>
      {r.status === 'booked' && <button type="button" className={x.btn} onClick={() => patchRes(r.id, { status: 'arrived' })}><Icon name="check" /> وصل</button>}
      {pending(r) && <button type="button" className={x.btn} onClick={() => send(r.id, r.phone, confirmText(r))}>تأكيد</button>}
      {pending(r) && (
        <button
          type="button"
          className={x.primary}
          onClick={() => {
            const t = tableById(r.tableId);
            const p: Party = { kind: 'res', id: r.id, name: r.name, size: r.size };
            if (t && canSeat(night, t, r.size)) trySeat(t.id, p);
            else startSeating(p);
          }}
        >
          {tableById(r.tableId) && !night.sit[r.tableId] ? `أجلس · ط ${tableById(r.tableId)?.no}` : 'اختر طاولة'}
        </button>
      )}
      {isLate(r, night.clock) && <button type="button" className={x.danger} onClick={() => markNoShow(r)}>ما حضر</button>}
    </div>
  );

  const sel = page === 'floor' ? tableById(param) : undefined;
  const missing = (title: string, back: Page) => (
    <div className={x.sheet}>
      <Empty
        title={title}
        action={
          <Link to={href(back)} go={() => go(back)} className={x.btn}>رجوع</Link>
        }
      />
    </div>
  );

  /* ── لوحة الطاولة ── */
  const panel = () => {
    if (party) {
      const options = tables.filter((t) => canSeat(night, t, party.size)).sort((a, b) => a.seats - b.seats);
      return (
        <div className={x.stack}>
          <h2>{party.kind === 'move' ? 'نقل' : 'إجلاس'} {party.name}</h2>
          <p>{guests(party.size)}</p>
          {options.length ? (
            <div className={x.options}>
              {options.map((t) => (
                <button type="button" key={t.id} className={x.btn} onClick={() => trySeat(t.id, party)}>
                  طاولة {t.no}
                  <small>{t.seats} مقاعد، {zoneName[t.zone]}{holdFor(night, t.id) && holdFor(night, t.id).id !== party.id ? '، محجوزة' : ''}</small>
                </button>
              ))}
            </div>
          ) : (
            <p className={x.empty}>ما فيه طاولة تكفي. نظّف طاولة أو أنهِ جلسة</p>
          )}
          <button type="button" className={x.btn} onClick={() => setParty(null)}>رجوع</button>
        </div>
      );
    }
    if (!sel) {
      const due = night.res.filter((r) => pending(r) && r.time - night.clock <= 45).sort((a, b) => a.time - b.time);
      return (
        <div className={x.stack}>
          <h2>الوصول القريب</h2>
          {!due.length && <p className={x.empty}>{night.res.length ? 'ما فيه وصول خلال 45 دقيقة' : 'ما فيه حجوزات. أضف أول حجز'}</p>}
          {!night.res.length && <button type="button" className={x.primary} onClick={() => setAdding(true)} disabled={night.clock > CLOSE - 30}>حجز جديد</button>}
          {due.map((r) => (
            <article key={r.id} className={x.due}>
              <div className={x.spread}>
                <Link to={href('guest', r.id)} go={() => go('guest', r.id)} className={x.name}>{r.name}</Link>
                {isLate(r, night.clock) ? <Status t="bad">متأخر</Status> : r.status === 'arrived' ? <Status t="warn">ينتظر عند المدخل</Status> : null}
              </div>
              <span className={x.meta}>{timeLabel(r.time)}، {guests(r.size)}</span>
              <Allergies list={r.allergies} />
              {resActions(r)}
            </article>
          ))}
        </div>
      );
    }
    const sit = night.sit[sel.id];
    const state = stateOf(night, sel.id);
    const hold = holdFor(night, sel.id);
    const guest = sit?.resId ? night.res.find((r) => r.id === sit.resId) : undefined;
    const next = night.res.filter((r) => r.tableId === sel.id && pending(r)).sort((a, b) => a.time - b.time)[0];
    return (
      <div className={x.stack}>
        <div className={x.spread}>
          <h2>طاولة <span className={x.num}>{sel.no}</span></h2>
          <Link to={href('floor')} go={() => go('floor')} className={x.iconBtn}><Icon name="x" /><span className={x.srOnly}>إغلاق لوحة الطاولة</span></Link>
        </div>
        <p className={x.meta}>{zoneName[sel.zone]}، {sel.seats} مقاعد، {stateName[state]}</p>
        {sit?.status === 'seated' && (
          <>
            <div className={`${x.timer} ${state === 'over' ? x.timerOver : ''}`}>
              <strong className={x.num}>{Math.floor(Math.abs(sit.limit - sit.mins) / 60)}:{String(Math.abs(sit.limit - sit.mins) % 60).padStart(2, '0')}</strong>
              <span>{state === 'over' ? 'زيادة عن الوقت' : 'باقي'}، جالسين من {minutes(sit.mins)}{sit.paused ? '، المؤقت متوقف' : ''}</span>
            </div>
            <p><b>{sit.name}</b>، {guests(sit.size)}</p>
            {guest && <Allergies list={guest.allergies} />}
            {guest?.note && <p className={x.note}>{guest.note}</p>}
            <div className={x.actions}>
              <button type="button" className={x.btn} aria-pressed={sit.paused} onClick={() => patchSit(sel.id, { ...sit, paused: !sit.paused })}>
                <Icon name={sit.paused ? 'play' : 'pause'} /> {sit.paused ? 'استئناف المؤقت' : 'إيقاف المؤقت'}
              </button>
              <button type="button" className={x.btn} onClick={() => patchSit(sel.id, { ...sit, limit: sit.limit + 15 })}><Icon name="plus" /> تمديد 15 دقيقة</button>
              <button type="button" className={x.btn} onClick={() => setParty({ kind: 'move', id: sel.id, name: sit.name, size: sit.size })}><Icon name="swap" /> نقل إلى طاولة أخرى</button>
              <button
                type="button"
                className={x.primary}
                onClick={() =>
                  setConfirm({
                    title: 'إنهاء الجلسة',
                    body: `${sit.name} طلعوا من ط ${sel.no}؟`,
                    action: 'طلعوا',
                    run: () => {
                      patchSit(sel.id, { ...sit, status: 'dirty', name: '', size: 0, mins: 0, paused: false, resId: '' });
                      if (sit.resId) patchRes(sit.resId, { status: 'done' });
                      show(`ط ${sel.no} · تنظيف`);
                    },
                  })
                }
              >
                إنهاء الجلسة
              </button>
              {guest && <Link to={href('guest', guest.id)} go={() => go('guest', guest.id)} className={x.btn}>ملف الضيف</Link>}
            </div>
          </>
        )}
        {(sit?.status === 'dirty' || sit?.status === 'blocked') && (
          <button type="button" className={x.primary} onClick={() => { patchSit(sel.id, null); show(`ط ${sel.no} جاهزة`); }}>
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
            {!hold && next && <p className={x.meta}>بعده: {next.name} · {timeLabel(next.time)}</p>}
            <Stepper label="بدون حجز" value={Math.min(walk, sel.seats)} min={1} max={sel.seats} onChange={setWalk} />
            <button type="button" className={hold ? x.btn : x.primary} onClick={() => trySeat(sel.id, { kind: 'wait', id: '', name: 'بدون حجز', size: Math.min(walk, sel.seats) })}>
              أجلس الآن
            </button>
            <button type="button" className={x.btn} onClick={() => patchSit(sel.id, { status: 'blocked', name: '', size: 0, mins: 0, limit: 0, paused: false, resId: '' })}>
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
  const wErr = { name: nameError(wName), phone: phoneError(wPhone) };
  const addWait = (e: FormEvent) => {
    e.preventDefault();
    setWTried(true);
    if (wErr.name || wErr.phone) return;
    setNight((n) => ({
      ...n,
      wait: [...n.wait, { id: uid(), name: wName.trim(), phone: cleanPhone(wPhone), size: wSize, added: n.clock, quoted, notified: null, status: 'waiting', note: '' }],
    }));
    show(`${wName.trim()} · ${minutes(quoted)}`);
    setWName('');
    setWPhone('');
    setWExtra(0);
    setWTried(false);
  };
  const notify = (w: Wait) => {
    const free = tables.filter((t) => canSeat(night, t, w.size) && !holdFor(night, t.id)).sort((a, b) => a.seats - b.seats)[0];
    setNight((n) => ({ ...n, wait: n.wait.map((i) => (i.id === w.id ? { ...i, notified: n.clock } : i)) }));
    send(w.id, w.phone, `هلا ${w.name}، طاولتكم جاهزة الحين، ${guests(w.size)}${free ? `، طاولة ${free.no}` : ''}، الساعة ${timeLabel(night.clock)}`);
  };
  const gone = night.wait.filter((w) => w.status === 'left');

  const matches = (r: Res) => !norm(query) || norm(r.name).includes(norm(query)) || r.phone.includes(latin(query).replace(/\s/g, '')) || r.phone.includes(cleanPhone(query));
  const listed = night.res
    .filter((r) => filter === 'all' || (filter === 'next' && pending(r)) || (filter === 'late' && isLate(r, night.clock)) || (filter === 'noshow' && r.status === 'noshow'))
    .filter(matches)
    .sort((a, b) => a.time - b.time);
  const guestList = night.res.filter(matches).sort((a, b) => a.time - b.time);

  const search = (
    <label className={x.search}>
      <Icon name="search" />
      <span className={x.srOnly}>ابحث بالاسم أو الجوال</span>
      <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث بالاسم أو الجوال" />
    </label>
  );
  const noResults = (
    <Empty
      title="ما فيه نتيجة"
      action={
        <button type="button" className={x.btn} onClick={() => { setQuery(''); setFilter('all'); }}>امسح البحث</button>
      }
    />
  );

  /** The book page: each hour is written once, quiet hours keep a ruled line, and a rule marks the current time. */
  const ledger = () => {
    const full = filter === 'all' && !query.trim();
    const hourOf = (m: number) => Math.floor(m / 60);
    const items: { time: number; r?: Res }[] = listed.map((r) => ({ time: r.time, r }));
    if (full && night.res.length)
      for (let h = OPEN / 60; h < CLOSE / 60; h++) if (!listed.some((r) => hourOf(r.time) === h)) items.push({ time: h * 60 });
    items.sort((a, b) => a.time - b.time);
    if (!items.length || (!full && !listed.length)) return null;
    const nowAt = night.clock >= OPEN && night.clock <= CLOSE ? items.findIndex((i) => i.time > night.clock) : -1;
    const counted = listed.filter((r) => r.status !== 'cancelled' && r.status !== 'noshow');
    return (
      <table className={x.ledger}>
        <thead>
          <tr>
            <th scope="col">الوقت</th>
            <th scope="col">الضيف</th>
            <th scope="col">العدد</th>
            <th scope="col">الطاولة</th>
            <th scope="col">الحساسية والملاحظات</th>
            <th scope="col">الحالة</th>
            <th scope="col"><span className={x.srOnly}>إجراءات</span></th>
          </tr>
        </thead>
        <tbody>
          {items.map(({ time, r }, i) => {
            const first = !i || hourOf(items[i - 1].time) !== hourOf(time);
            const table = r && tableById(r.tableId);
            const gone = r && (r.status === 'done' || r.status === 'noshow' || r.status === 'cancelled');
            const cell = (
              <td className={x.time}>
                <span className={x.num} aria-hidden="true">
                  <span className={first ? undefined : x.sameHour}>{hourOf(time) % 12 || 12}</span>:{String(time % 60).padStart(2, '0')}
                </span>
                <span className={x.srOnly}>{timeLabel(time)}</span>
              </td>
            );
            return (
              <Fragment key={r?.id ?? `h${time}`}>
                {i === nowAt && (
                  <tr className={x.nowRow}>
                    <td colSpan={7}><div className={x.nowLine}>الآن {timeLabel(night.clock)}</div></td>
                  </tr>
                )}
                {r ? (
                  <tr>
                    {cell}
                    <td className={x.cName}>
                      <Link to={href('guest', r.id)} go={() => go('guest', r.id)} className={`${x.name} ${gone ? x.struck : ''}`}>{r.name}</Link>
                    </td>
                    <td><span className={x.phoneOnly}>العدد </span><span className={x.num}>{r.size}</span></td>
                    <td><span className={x.phoneOnly}>{table ? 'ط ' : ''}</span>{table ? <span className={x.num}>{table.no}</span> : 'بدون طاولة'}</td>
                    <td className={x.cNotes}>{(r.allergies.length > 0 || r.occasion || r.note) ? (
                      <>
                        <Allergies list={r.allergies} />
                        {(r.occasion || r.note) && <span className={x.meta}>{[r.occasion, r.note].filter(Boolean).join('، ')}</span>}
                      </>
                    ) : null}</td>
                    <td><Status t={isLate(r, night.clock) ? 'bad' : statusTone[r.status]}>{isLate(r, night.clock) ? 'متأخر' : statusName[r.status]}</Status></td>
                    <td className={x.cActions}>{pending(r) ? resActions(r) : null}</td>
                  </tr>
                ) : (
                  <tr className={x.blank}>
                    {cell}
                    <td className={x.cName} colSpan={6}><span className={x.srOnly}>لا حجوزات</span></td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={7}>الحجوزات <span className={x.num}>{counted.length}</span>، الأشخاص <span className={x.num}>{counted.reduce((a, r) => a + r.size, 0)}</span></td>
          </tr>
        </tfoot>
      </table>
    );
  };

  const guest = page === 'guest' && param ? night.res.find((r) => r.id === param) : undefined;

  return (
    <div className={x.theme}>
      <header className={x.stand}>
        <div className={x.brand}>طاولة</div>
        <nav className={x.nav} aria-label="أقسام التطبيق">
          {nav.map((n) => (
            <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={page === n.id}>
              <span>{n.label}</span>
              {n.id === 'wait' && waiting.length > 0 && <span className={x.num}>({waiting.length})</span>}
              {n.id === 'book' && late.length > 0 && <span className={x.num} title="حجوزات متأخرة">({late.length})</span>}
            </Link>
          ))}
        </nav>
        <div className={x.clock}>
          <div><strong>{timeLabel(night.clock)}</strong><span>{gDate(night.date, { weekday: 'long', day: 'numeric', month: 'long' })}</span></div>
          {!own && (
            <button type="button" onClick={() => setRunning((v) => !v)} aria-pressed={!running} aria-label={running ? 'إيقاف الساعة' : 'تشغيل الساعة'}>
              <Icon name={running ? 'pause' : 'play'} />
            </button>
          )}
        </div>
      </header>

      <main key={page} className={x.main}>
        {page === 'floor' &&
          (param && !sel ? (
            missing('ما فيه طاولة بهذا الرقم', 'floor')
          ) : (
            <>
              <div className={x.head}>
                <h1>الصالة الآن</h1>
                <p>
                  على الطاولات {guests(seatedGuests)}، الطاولات الفارغة <span className={x.num}>{freeCount}</span>، <span className={x.num}>{waiting.length}</span> في الانتظار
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
            <div className={x.book}>
              <section className={`${x.sheet} ${x.printable}`}>
                <div className={x.sheetHead}>
                  <h1>كشف حجوزات الليلة</h1>
                  <span>{gDate(night.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span>
                </div>
                {!night.res.length && <Empty title="ما فيه حجوزات. أضف أول حجز" />}
                {!!night.res.length && !listed.length &&
                  (query.trim() ? noResults : <Empty title="ما فيه شي هنا" action={<button type="button" className={x.btn} onClick={() => setFilter('all')}>الكل</button>} />)}
                <div className={x.scroll}>{ledger()}</div>
              </section>
              <aside className={x.rail}>
                <button type="button" className={x.primary} onClick={() => setAdding(true)} disabled={night.clock > CLOSE - 30}><Icon name="plus" /> حجز جديد</button>
                {night.res.length > 0 && (
                  <>
                    <button type="button" className={x.btn} onClick={() => window.print()}>طباعة الكشف</button>
                    <div className={x.nightSheet} role="group" aria-label="كشف الليلة">
                      <button type="button" className={x.btn} onClick={copySheet}>نسخ</button>
                      <button type="button" className={x.btn} onClick={downloadCsv}>CSV</button>
                    </div>
                  </>
                )}
                {search}
                <div className={x.filters} role="group" aria-label="تصفية الحجوزات">
                  {filters.map(([k, label]) => (
                    <button type="button" key={k} aria-pressed={filter === k} onClick={() => setFilter(k)}>{label}</button>
                  ))}
                </div>
              </aside>
            </div>
            <section className={x.sheet}>
              <div className={x.sheetHead}><h2>خط الليلة حسب الطاولة</h2></div>
              <Timeline night={night} href={(id) => href('guest', id)} go={(id) => go('guest', id)} />
            </section>
          </>
        )}

        {page === 'wait' && (
          <>
            <div className={x.head}><h1>قائمة الانتظار</h1><p>{waiting.length ? `ينتظرون: ${guests(waiting.reduce((a, w) => a + w.size, 0))}` : 'ما فيه أحد ينتظر'}</p></div>
            <div className={x.split}>
              <form className={x.stack} onSubmit={addWait} noValidate>
                <h2>إضافة إلى الانتظار</h2>
                <label className={x.field}>
                  <span>الاسم</span>
                  <input className={x.input} value={wName} onChange={(e) => setWName(e.target.value)} aria-invalid={wTried && !!wErr.name} />
                  {wTried && wErr.name && <em className={x.error}>{wErr.name}</em>}
                </label>
                <label className={x.field}>
                  <span>رقم الجوال</span>
                  <input className={x.input} dir="ltr" inputMode="tel" placeholder="05XXXXXXXX" value={wPhone} onChange={(e) => setWPhone(e.target.value)} aria-invalid={wTried && !!wErr.phone} />
                  {wTried && wErr.phone && <em className={x.error}>{wErr.phone}</em>}
                </label>
                <Stepper label="عدد الأشخاص" value={wSize} min={1} max={8} onChange={setWSize} />
                <Stepper label="قلنا له (دقيقة)" value={quoted} min={5} max={180} step={5} onChange={(n) => setWExtra(n - suggested)} />
                <p className={x.meta}>التقدير {minutes(suggested)}</p>
                <button type="submit" className={x.primary}>أضف</button>
              </form>
              <div>
                {!waiting.length && <Empty title="ما فيه أحد ينتظر" />}
                <ol className={x.queue}>
                  {waiting.map((w, i) => {
                    const spent = night.clock - w.added;
                    const ready = tables.some((t) => canSeat(night, t, w.size) && !holdFor(night, t.id));
                    return (
                      <li key={w.id} className={x.ticket}>
                        <span className={`${x.pos} ${x.num}`}>{i + 1}</span>
                        <div>
                          <div className={x.spread}><b>{w.name}</b>{ready && <Status t="ok">توجد طاولة</Status>}</div>
                          <span className={x.meta}>
                            {guests(w.size)}، <span className={x.num}>{w.phone || 'دون رقم'}</span>
                            {w.note ? `، ${w.note}` : ''}
                          </span>
                          <span className={`${x.meta} ${spent > w.quoted ? x.over_wait : ''}`}>
                            انتظر {minutes(spent)} من {minutes(w.quoted)}
                            {spent > w.quoted ? '، طوّل' : ''}
                            {w.notified !== null ? `، نُبّه الساعة ${timeLabel(w.notified)}` : ''}
                          </span>
                          <div className={x.row}>
                            <button type="button" className={x.btn} onClick={() => notify(w)}>
                              <Icon name="bell" /> {w.notified !== null ? 'نبّه مرة ثانية' : 'نبّه'}
                            </button>
                            <button type="button" className={x.primary} onClick={() => startSeating({ kind: 'wait', id: w.id, name: w.name, size: w.size })}>أجلس</button>
                            <button
                              type="button"
                              className={x.btn}
                              onClick={() =>
                                setConfirm({
                                  title: 'غادر',
                                  body: `تشيل ${w.name} من الانتظار؟`,
                                  action: 'شيله',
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
                {gone.length > 0 && (
                  <ul className={x.left} aria-label="غادروا">
                    {gone.map((w) => (
                      <li key={w.id}>
                        <span>{w.name} · {guests(w.size)} · غادر</span>
                        <button type="button" className={x.btn} onClick={() => setNight((n) => ({ ...n, wait: n.wait.map((i) => (i.id === w.id ? { ...i, status: 'waiting' } : i)) }))}>رجّع</button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </>
        )}

        {page === 'guest' && !param && (
          <>
            <div className={x.head}><h1>ضيوف الليلة</h1>{search}</div>
            {!night.res.length && <Empty title="ما فيه حجوزات. أضف أول حجز" />}
            {!!night.res.length && !guestList.length && noResults}
            {guestList.length > 0 && (
              <section className={x.sheet}>
                <div className={x.scroll}>
                  <table className={x.guestTable}>
                    <thead>
                      <tr><th scope="col">الاسم</th><th scope="col">الجوال</th><th scope="col">الزيارات</th><th scope="col">الغياب</th><th scope="col">الحساسية</th></tr>
                    </thead>
                    <tbody>
                      {guestList.map((r) => (
                        <tr key={r.id}>
                          <td><Link to={href('guest', r.id)} go={() => go('guest', r.id)} className={x.name}>{r.name}</Link></td>
                          <td>{r.phone ? <span className={x.num}>{r.phone}</span> : 'دون رقم'}</td>
                          <td className={x.num}>{r.visits}</td>
                          <td className={x.num}>{r.missed}</td>
                          <td><Allergies list={r.allergies} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </>
        )}

        {page === 'guest' &&
          param &&
          (!guest ? (
            missing('ما فيه ملف بهذا الرابط', 'guest')
          ) : (
            <>
              <Link to={href('guest')} go={() => go('guest')} className={x.back}><Icon name="arrowR" /> كل الضيوف</Link>
              <div className={x.head}>
                <h1>{guest.name}</h1>
                <Status t={isLate(guest, night.clock) ? 'bad' : statusTone[guest.status]}>{isLate(guest, night.clock) ? 'متأخر' : statusName[guest.status]}</Status>
              </div>
              <div className={`${x.sheet} ${x.profile}`}>
                <section className={x.section}>
                  <h2>حجز الليلة</h2>
                  <dl className={x.facts}>
                    <dt>الوقت</dt>
                    <dd>{timeLabel(guest.time)}</dd>
                    <dt>العدد</dt>
                    <dd>{guests(guest.size)}</dd>
                    <dt>الجوال</dt>
                    <dd className={x.num}>{guest.phone || 'دون رقم'}</dd>
                    <dt>المناسبة</dt>
                    <dd>{guest.occasion || '-'}</dd>
                    <dt>الزيارات</dt>
                    <dd className={x.num}>{guest.visits}</dd>
                    <dt>ما حضر</dt>
                    <dd className={x.num}>{guest.missed}</dd>
                  </dl>
                  {pending(guest) && (
                    <label className={x.field}>
                      <span>الطاولة المخصصة</span>
                      <select className={x.input} value={guest.tableId} onChange={(e) => patchRes(guest.id, { tableId: e.target.value })}>
                        <option value="">بدون طاولة</option>
                        {tables
                          .filter((t) => t.seats >= guest.size)
                          .map((t) => (
                            <option key={t.id} value={t.id} disabled={clashes(night, guest, t.id)}>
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
                      className={x.btn}
                      onClick={() =>
                        setConfirm({ title: 'إلغاء الحجز', body: `حجز ${guest.name} ينلغي وتفضى الطاولة`, action: 'ألغِ الحجز', run: () => { setParty(null); patchRes(guest.id, { status: 'cancelled' }); } })
                      }
                    >
                      إلغاء الحجز
                    </button>
                  )}
                  {(guest.status === 'noshow' || guest.status === 'cancelled') && (
                    <button
                      type="button"
                      className={x.btn}
                      onClick={() => restore(guest)}
                    >
                      <Icon name="refresh" /> رجّع الحجز
                    </button>
                  )}
                </section>
                <section className={x.section}>
                  <h2>الحساسية</h2>
                  <fieldset className={x.checks}>
                    <legend className={x.srOnly}>أنواع الحساسية</legend>
                    {allergyList.map((a) => {
                      const on = guest.allergies.includes(a);
                      return (
                        <label key={a}>
                          <input type="checkbox" checked={on} onChange={() => patchRes(guest.id, { allergies: on ? guest.allergies.filter((i) => i !== a) : [...guest.allergies, a] })} />
                          {a}
                        </label>
                      );
                    })}
                  </fieldset>
                  <label className={x.field}>
                    <span>ملاحظات</span>
                    <textarea className={x.input} rows={4} value={guest.note} onChange={(e) => patchRes(guest.id, { note: e.target.value })} placeholder="جنب الشباك، كرسي أطفال" />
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
          onSave={(r) => { setNight((n) => ({ ...n, res: [...n.res, r] })); setAdding(false); show(`${r.name} · ${timeLabel(r.time)}`); }}
        />
      )}
      {confirm && (
        <Dialog title={confirm.title} onClose={() => setConfirm(null)}>
          <div className={x.stack}>
            <p>{confirm.body}</p>
            <div className={x.row}>
              <button type="button" className={x.primary} onClick={() => { confirm.run(); setConfirm(null); }}>
                {confirm.action}
              </button>
              <button type="button" className={x.btn} onClick={() => setConfirm(null)}>رجوع</button>
            </div>
          </div>
        </Dialog>
      )}
      <Toast toast={toast} />
    </div>
  );
}
