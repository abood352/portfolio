import '@fontsource/almarai/400.css';
import '@fontsource/almarai/700.css';
import '@fontsource/noto-kufi-arabic/600.css';
import '@fontsource/noto-kufi-arabic/700.css';
import { useEffect, useRef, useState, type FormEvent, type ReactNode, type PointerEvent as ReactPointerEvent } from 'react';
import { arCount, gDate, hijri, sar, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, daysBetween, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Link, s, Toast, type Tone } from '../ui';
import x from './mawqi.module.css';

interface Project {
  name: string;
  district: string;
  unit: string;
}
const seedProject = (): Project => ({ name: 'عمارة 16 شقة، قطعة 1187 مخطط 3114', district: 'حي النرجس، الرياض', unit: 'المبنى ب، الدور الثاني، شقة 204' });

const pages = ['today', 'activities', 'snags', 'materials', 'safety'] as const;
type Page = (typeof pages)[number];
const nav: { id: Page; label: string; icon: IconName }[] = [
  { id: 'today', label: 'اليومية', icon: 'doc' },
  { id: 'activities', label: 'الأعمال', icon: 'chart' },
  { id: 'snags', label: 'الملاحظات', icon: 'pin' },
  { id: 'materials', label: 'المواد', icon: 'truck' },
  { id: 'safety', label: 'السلامة', icon: 'shield' },
];

/* ───────── البيانات ───────── */
type Weather = 'clear' | 'dust' | 'cloud' | 'rain';
const weatherLabel: Record<Weather, string> = { clear: 'صحو', dust: 'غبار', cloud: 'غائم', rain: 'ممطر' };

type EquipState = 'working' | 'idle' | 'down';
const equipLabel: Record<EquipState, string> = { working: 'تعمل', idle: 'متوقفة', down: 'معطلة' };

interface Labor {
  id: string;
  trade: string;
  sub: string;
  count: number;
}

interface Draft {
  date: string;
  weather: Weather;
  temp: string;
  wind: string;
  labor: Labor[];
  equipment: { id: string; name: string; state: EquipState; hours: number }[];
  notes: string;
}

const seedLabor = (): Labor[] => [
  { id: 'l1', trade: 'نجار مسلح', sub: 'أبو ياسر', count: 11 },
  { id: 'l2', trade: 'حداد مسلح', sub: 'أبو ياسر', count: 8 },
  { id: 'l3', trade: 'مليّس وبنّاء', sub: 'سالم القحطاني', count: 13 },
  { id: 'l4', trade: 'كهربائي', sub: 'م. وليد حسن', count: 4 },
  { id: 'l5', trade: 'سبّاك', sub: 'أبو محمود', count: 2 },
  { id: 'l6', trade: 'عامل عادي', sub: '', count: 9 },
];

const seedDraft = (): Draft => ({
  date: todayIso(),
  weather: 'clear',
  temp: '24',
  wind: '14',
  labor: seedLabor(),
  equipment: [
    { id: 'e1', name: 'رافعة برجية TC-1', state: 'working', hours: 7 },
    { id: 'e2', name: 'مضخة خرسانة', state: 'idle', hours: 0 },
    { id: 'e3', name: 'رافعة شوكية', state: 'working', hours: 5 },
    { id: 'e4', name: 'مولد 100 KVA (خلل بادئ الحركة)', state: 'down', hours: 0 },
  ],
  notes: '',
});

interface Report {
  id: string;
  date: string;
  weather: Weather;
  temp: number;
  labor: { trade: string; count: number }[];
  machines: number;
  openSnags: number;
  safetyFails: number;
  notes: string;
}

const dayCount = (n: number) => arCount(n, 'يوم واحد', 'يومين', 'أيام', 'يوم');
const hourCount = (n: number) => arCount(n, 'ساعة واحدة', 'ساعتان', 'ساعات', 'ساعة');
const headcount = (labor: { count: number }[]) => labor.reduce((n, l) => n + l.count, 0);
// daybook pages are numbered from the first day of the earliest activity
const dayNumber = (activities: Activity[], date: string) => {
  const first = activities.reduce((min, a) => (a.start < min ? a.start : min), todayIso());
  return Math.max(1, daysBetween(first, date) + 1);
};

// last nine calendar days without Fridays; each row adjusts today's crew per trade
const seedReports = (): Report[] => {
  const days: [Weather, number, number[], number, number, string][] = [
    ['clear', 25, [1, 0, -1, 0, 0, 1], 3, 6, 'صب أعمدة الثالث المحور A-D، 18.5 م³ C35، أخذت 6 مكعبات.'],
    ['dust', 23, [-2, -1, -3, 0, 0, -2], 1, 5, 'غبار من 11:00، توقفت TC-1 مدة ساعتين.'],
    ['cloud', 22, [0, 1, -2, 0, 1, 0], 2, 4, 'وصل حديد 16 مم، 6.4 طن. استلم وفحصت الشهادة.'],
    ['clear', 24, [2, 2, 0, -1, 0, 0], 3, 4, 'تسليح أعمدة الثالث المحور A-D، استلام الاستشاري 2:30 م.'],
    ['clear', 26, [1, 0, 1, 0, 0, -1], 3, 3, 'بلوك الدور الثاني 140 م². تأخر مقاول الكهرباء ساعة واحدة.'],
    ['clear', 25, [-1, -2, 2, 1, 0, 0], 2, 5, 'فك شدة سقف الثاني. لياسة شقة 201.'],
    ['cloud', 21, [3, 1, -1, 0, -1, 1], 4, 4, 'صبّة سقف الثالث 62 م³ C30، مضخة 7 ساعات.'],
    ['clear', 23, [3, 2, -2, 0, 0, 0], 2, 3, 'تقفيل شدة سقف الثالث المحور C-F.'],
  ];
  const t = todayIso();
  const dates: string[] = [];
  for (let back = 1; back <= 9; back++) {
    const date = addDays(t, -back);
    if (new Date(`${date}T00:00:00`).getDay() !== 5) dates.push(date);
  }
  return dates.slice(0, days.length).map((date, i) => {
    const [weather, temp, delta, machines, openSnags, notes] = days[i];
    return { id: `r${i}`, date, weather, temp, labor: seedLabor().map((l, k) => ({ trade: l.trade, count: l.count + delta[k] })), machines, openSnags, safetyFails: i === 1 ? 2 : 0, notes };
  });
};

interface Activity {
  id: string;
  name: string;
  zone: string;
  start: string;
  end: string;
  actual: number;
}

const seedActivities = (): Activity[] => {
  const t = todayIso();
  const a = (id: string, name: string, zone: string, from: number, to: number, actual: number): Activity => ({ id, name, zone, start: addDays(t, from), end: addDays(t, to), actual });
  return [
    a('a1', 'الهيكل الخرساني', 'الأدوار 3 و4', -40, 20, 68),
    a('a2', 'أعمال البلوك', 'الدور الثاني', -18, 6, 52),
    a('a3', 'تمديدات الكهرباء', 'الدور الثاني', -12, 12, 47),
    a('a4', 'السباكة والصرف', 'الدور الأول', -25, -2, 83),
    a('a5', 'اللياسة الداخلية', 'الدور الأول', -10, 15, 41),
    a('a6', 'عزل السطح', 'السطح', 8, 24, 0),
    a('a7', 'الحفر والردم', 'الموقع العام', -90, -60, 100),
  ];
};

const planned = (a: Activity) => {
  const span = Math.max(1, daysBetween(a.start, a.end));
  return Math.round(Math.max(0, Math.min(1, daysBetween(a.start, todayIso()) / span)) * 100);
};

function activityState(a: Activity): { key: 'late' | 'ontrack' | 'done' | 'next'; label: string; t: Tone } {
  const left = daysBetween(todayIso(), a.end);
  const toStart = daysBetween(todayIso(), a.start);
  if (a.actual >= 100) return { key: 'done', label: 'مكتمل 100%', t: 'ok' };
  if (left < 0) return { key: 'late', label: `متأخر ${dayCount(-left)}`, t: 'bad' };
  if (a.actual < planned(a) - 5) return { key: 'late', label: `خلف الخطة ${planned(a) - a.actual}%`, t: 'bad' };
  if (a.actual === 0 && toStart > 0) return { key: 'next', label: `يبدأ بعد ${dayCount(toStart)}`, t: 'info' };
  return { key: 'ontrack', label: left === 0 ? 'ينتهي اليوم' : `باقي ${dayCount(left)}`, t: 'ok' };
}

// Text inputs keep Latin digits; type="number" localizes them under lang="ar".
const latinDigits = (v: string) => v.replace(/[٠-٩۰-۹]/g, (d) => String(d.charCodeAt(0) & 0xf)).replace('٫', '.');

const rooms = [
  { id: 'hall', name: 'الصالة', x: 20, y: 20, w: 340, h: 260 },
  { id: 'kitchen', name: 'المطبخ', x: 360, y: 20, w: 220, h: 170 },
  { id: 'bath', name: 'دورة المياه', x: 580, y: 20, w: 200, h: 170 },
  { id: 'corridor', name: 'الممر', x: 360, y: 190, w: 420, h: 90 },
  { id: 'master', name: 'غرفة النوم الرئيسية', x: 20, y: 280, w: 300, h: 200 },
  { id: 'bed', name: 'غرفة النوم الثانية', x: 320, y: 280, w: 240, h: 200 },
  { id: 'balcony', name: 'الشرفة', x: 560, y: 280, w: 220, h: 200 },
];
const roomName = (id: string) => rooms.find((r) => r.id === id)?.name ?? 'خارج المخطط';
const roomAt = (px: number, py: number) => rooms.find((r) => px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h);

type SnagStatus = 'open' | 'doing' | 'closed';
const statusLabel: Record<SnagStatus, string> = { open: 'مفتوحة', doing: 'قيد المعالجة', closed: 'مغلقة' };
const statusTone: Record<SnagStatus, Tone> = { open: 'bad', doing: 'warn', closed: 'ok' };
const trades = ['لياسة', 'دهان', 'بلاط', 'كهرباء', 'سباكة', 'نجارة', 'سلامة'];

interface Snag {
  id: string;
  n: number;
  title: string;
  room: string;
  x: number;
  y: number;
  trade: string;
  high: boolean;
  status: SnagStatus;
  due: string;
  who: string;
  check?: string;
  log: { id: string; date: string; text: string }[];
}

const seedSnags = (): Snag[] => {
  const t = todayIso();
  const mk = (n: number, title: string, room: string, px: number, py: number, trade: string, high: boolean, status: SnagStatus, due: number, who: string, entries: [number, string][]): Snag => ({
    id: `s${n}`,
    n,
    title,
    room,
    x: px,
    y: py,
    trade,
    high,
    status,
    due: addDays(t, due),
    who,
    log: entries.map(([back, text], i) => ({ id: `s${n}-${i}`, date: addDays(t, -back), text })),
  });
  return [
    mk(1, 'تشقق شعري في لياسة الجدار الشمالي', 'hall', 150, 75, 'لياسة', false, 'open', 3, 'سالم القحطاني', [[2, 'شرخ بطول 60 سم فوق مفتاح الإنارة. صورته للمقاول.']]),
    mk(2, 'علبة كهرباء غير مستوية مع الجدار', 'hall', 270, 200, 'كهرباء', false, 'doing', 1, 'م. وليد حسن', [[6, 'العلبة بارزة 1 سم.'], [3, 'المقاول وعد بإعادة تثبيتها قبل الدهان.']]),
    mk(3, 'تسريب عند وصلة الصرف', 'bath', 690, 82, 'سباكة', true, 'open', -1, 'أبو محمود', [[5, 'رطوبة تحت الوصلة بعد اختبار 24 ساعة.'], [2, 'أبلغ السبّاك هاتفياً، يحضر الأحد.']]),
    mk(4, 'بلاطتان مكسورتان قرب العتبة', 'kitchen', 395, 185, 'بلاط', false, 'closed', -2, 'مؤسسة البلاط', [[9, 'كسر في بلاطتين 60×60.'], [1, 'استبدلت البلاطتان واستلمت.']]),
    mk(5, 'درابزين الشرفة غير مثبت', 'balcony', 700, 475, 'سلامة', true, 'open', 0, '', [[1, 'القاعدة الثالثة من اليمين بلا براغي.']]),
    mk(6, 'إطار الباب مخدوش', 'master', 250, 320, 'نجارة', false, 'doing', 5, 'ورشة النجارة', [[8, 'خدش في الحلق من نقل البلوك.'], [4, 'معجون ودهان بعد انتهاء اللياسة.']]),
  ];
};

type MatStatus = 'pending' | 'approved' | 'rejected' | 'delivered';
const matLabel: Record<MatStatus, string> = { pending: 'بانتظار الاعتماد', approved: 'معتمد', rejected: 'مرفوض', delivered: 'تم التوريد' };
const matTone: Record<MatStatus, Tone> = { pending: 'warn', approved: 'info', rejected: 'bad', delivered: 'ok' };
const units = ['كيس', 'طن', 'م³', 'م²', 'متر طولي', 'لفة', 'قطعة'];

interface Material {
  id: string;
  code: string;
  item: string;
  qty: number;
  unit: string;
  price: number;
  activity: string;
  needBy: string;
  status: MatStatus;
  reason?: string;
  supplier: string;
  deliveredOn?: string;
}

const seedMaterials = (): Material[] => {
  const t = todayIso();
  return [
    { id: 'm1', code: 'MR-NR-0231', item: 'أسمنت مقاوم للكبريتات', qty: 180, unit: 'كيس', price: 18.75, activity: 'a5', needBy: addDays(t, 2), status: 'pending', supplier: '' },
    { id: 'm2', code: 'MR-NR-0229', item: 'حديد تسليح وطني 16 مم درجة 60، أطوال 12 م', qty: 6.4, unit: 'طن', price: 2847.5, activity: 'a1', needBy: addDays(t, 5), status: 'pending', supplier: 'مستودع حديد السلي' },
    { id: 'm3', code: 'MR-NR-0226', item: 'بلوك إسمنتي 20 سم', qty: 2850, unit: 'قطعة', price: 3.15, activity: 'a2', needBy: addDays(t, -2), status: 'approved', supplier: 'معمل بلوك الخرج' },
    { id: 'm4', code: 'MR-NR-0222', item: 'أنابيب كهرباء مرنة', qty: 40, unit: 'لفة', price: 55, activity: 'a3', needBy: addDays(t, -3), status: 'rejected', reason: 'القطر 20 مم والمخطط يطلب 25 مم', supplier: 'مؤسسة مواد البناء الشرقية' },
    { id: 'm5', code: 'MR-NR-0219', item: 'لفائف عزل مائي 4 مم', qty: 24, unit: 'لفة', price: 118, activity: 'a6', needBy: addDays(t, -6), status: 'delivered', deliveredOn: addDays(t, -7), supplier: 'مؤسسة مواد البناء الشرقية' },
  ];
};

const checklist = [
  { group: 'معدات الوقاية', items: [['p1', 'جميع العمال يرتدون الخوذ وأحذية السلامة'], ['p2', 'أحزمة الأمان مستخدمة في الأعمال المرتفعة']] },
  { group: 'العمل على ارتفاع', items: [['h1', 'السقالات مثبتة وعليها بطاقة فحص'], ['h2', 'فتحات الأرضيات ومناور المصاعد مغطاة'], ['h3', 'حواف الأسقف محمية بحواجز']] },
  { group: 'الكهرباء والحريق', items: [['f1', 'لوحات الكهرباء المؤقتة مغلقة ومؤرضة'], ['f2', 'طفايات الحريق في أماكنها']] },
  { group: 'الموقع', items: [['g1', 'ممرات الخروج خالية من المخلفات'], ['g2', 'حقيبة الإسعافات الأولية مكتملة']] },
];
const checkCount = checklist.reduce((n, g) => n + g.items.length, 0);

interface Safety {
  date: string;
  answers: Record<string, 'ok' | 'fail'>;
  inspector: string;
  signed: boolean;
}
const seedSafety = (): Safety => ({ date: todayIso(), answers: { p1: 'ok', p2: 'ok', h1: 'ok' }, inspector: '', signed: false });

/* ───────── قطع مشتركة ───────── */
// filled square = final, hollow = still pending
function Status({ t, final, children }: { t: Tone; final?: boolean; children: ReactNode }) {
  return <span className={`${x.status} ${x[t]} ${final ? x.final : ''}`}>{children}</span>;
}

function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={x.dialog}
      aria-label={title}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onKeyDown={(e) => { if (e.key === 'Escape') e.stopPropagation(); }}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div>
        <h2>{title}</h2>
        {children}
      </div>
    </dialog>
  );
}

function Stepper({ label, value, onChange, max = 99 }: { label: string; value: number; onChange: (n: number) => void; max?: number }) {
  return (
    <div className={x.stepper}>
      <button type="button" aria-label={`إنقاص ${label}`} disabled={value <= 0} onClick={() => onChange(value - 1)}><Icon name="minus" size={16} /></button>
      <output className={s.num} aria-label={label}>{value}</output>
      <button type="button" aria-label={`زيادة ${label}`} disabled={value >= max} onClick={() => onChange(value + 1)}><Icon name="plus" size={16} /></button>
    </div>
  );
}

function Pin({ snag }: { snag: Snag }) {
  return (
    <svg viewBox="0 0 32 42" width="32" height="42" aria-hidden="true" className={x[`pin_${snag.status}`]}>
      <path d="M16 41C9 30 2 23 2 15a14 14 0 1 1 28 0c0 8-7 15-14 26Z" />
      <circle cx="16" cy="15" r="9" />
      <text x="16" y="19" textAnchor="middle">{snag.status === 'closed' ? '✓' : snag.n}</text>
    </svg>
  );
}

function SnagForm({ initialRoom, initialTitle = '', initialTrade = trades[0], onSave, onClose }: { initialRoom: string; initialTitle?: string; initialTrade?: string; onSave: (v: NewSnag) => void; onClose: () => void }) {
  const [title, setTitle] = useState(initialTitle);
  const [room, setRoom] = useState(initialRoom);
  const [trade, setTrade] = useState(initialTrade);
  const [high, setHigh] = useState(false);
  const [who, setWho] = useState('');
  const [error, setError] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 6) return setError('اكتب العيب ومكانه.');
    if (!room) return setError('اختر المكان.');
    onSave({ title: title.trim(), room, trade, high, who: who.trim() });
  };
  return (
    <Dialog title="ملاحظة جديدة على المخطط" onClose={onClose}>
      <form onSubmit={submit} className={s.stack} noValidate>
        <label className={s.field}>
          <span>العيب ومكانه</span>
          <input className={s.input} value={title} onChange={(e) => setTitle(e.target.value)} aria-invalid={!!error} />
          {error && <em className={x.error} role="alert">{error}</em>}
        </label>
        <div className={s.formGrid}>
          <label className={s.field}>
            <span>المكان</span>
            <select className={s.input} value={room} onChange={(e) => setRoom(e.target.value)}>
              {!initialRoom && <option value="">اختر المكان</option>}
              {rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          </label>
          <label className={s.field}>
            <span>التخصص</span>
            <select className={s.input} value={trade} onChange={(e) => setTrade(e.target.value)}>
              {trades.map((t) => <option key={t}>{t}</option>)}
            </select>
          </label>
        </div>
        <label className={s.field}>
          <span>المكلّف (اختياري)</span>
          <input className={s.input} value={who} onChange={(e) => setWho(e.target.value)} />
        </label>
        <label className={x.check}>
          <input type="checkbox" checked={high} onChange={(e) => setHigh(e.target.checked)} />
          <span>أولوية عاجلة</span>
        </label>
        <div className={s.row}>
          <button type="submit" className={x.primary}>سجّل الملاحظة</button>
          <button type="button" className={x.btn} onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Dialog>
  );
}

type NewSnag = { title: string; room: string; trade: string; high: boolean; who: string; check?: string };
const buildSnag = (list: Snag[], v: NewSnag, at?: { x: number; y: number }): Snag => {
  const n = list.reduce((m, q) => Math.max(m, q.n), 0) + 1;
  const r = rooms.find((q) => q.id === v.room) ?? rooms[0];
  return {
    ...v,
    id: `s-${uid()}`,
    n,
    x: at?.x ?? r.x + 45 + ((n * 67) % Math.max(1, r.w - 90)),
    y: at?.y ?? r.y + 55 + ((n * 41) % Math.max(1, r.h - 70)),
    status: 'open',
    due: addDays(todayIso(), v.high ? 1 : 5),
    log: [{ id: uid(), date: todayIso(), text: 'سُجلت الملاحظة.' }],
  };
};

function AddRow({ label, fields, onAdd }: { label: string; fields: { label: string; type?: string; optional?: boolean; value?: string }[]; onAdd: (values: string[]) => void }) {
  const [values, setValues] = useState<string[] | null>(null);
  const [error, setError] = useState('');
  if (!values) return <button type="button" className={x.textBtn} onClick={() => setValues(fields.map((f) => f.value ?? ''))}>{label}</button>;
  const close = () => {
    setValues(null);
    setError('');
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (fields.some((f, i) => !f.optional && !values[i].trim())) return setError('أكمل الحقول.');
    onAdd(values.map((v) => v.trim()));
    close();
  };
  return (
    <form className={x.addRow} onSubmit={submit} noValidate>
      {fields.map((f, i) => (
        <label key={f.label} className={s.field}>
          <span>{f.label}</span>
          <input className={s.input} type={f.type ?? 'text'} value={values[i]} onChange={(e) => setValues(values.map((v, k) => (k === i ? e.target.value : v)))} />
        </label>
      ))}
      <button type="submit" className={x.btn}>أضف</button>
      <button type="button" className={x.textBtn} onClick={close}>إلغاء</button>
      {error && <em className={x.error} role="alert">{error}</em>}
    </form>
  );
}

function ProjectDialog({ onClose, onStart }: { onClose: () => void; onStart: (p: Project) => void }) {
  const [f, setF] = useState({ name: '', district: '', unit: '' });
  const [error, setError] = useState('');
  const field = (key: keyof Project, title: string) => (
    <label className={s.field}>
      <span>{title}</span>
      <input className={s.input} value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })} />
    </label>
  );
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!f.name.trim() || !f.district.trim() || !f.unit.trim()) return setError('أكمل الحقول الثلاثة.');
    onStart({ name: f.name.trim(), district: f.district.trim(), unit: f.unit.trim() });
  };
  return (
    <Dialog title="بيانات المشروع" onClose={onClose}>
      <form className={s.stack} noValidate onSubmit={submit}>
        {field('name', 'اسم المشروع')}
        {field('district', 'الحي والمدينة')}
        {field('unit', 'الوحدة (مبنى، دور، شقة)')}
        {error && <em className={x.error} role="alert">{error}</em>}
        <div className={s.row}>
          <button type="submit" className={x.primary}>احفظ</button>
          <button type="button" className={x.btn} onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Dialog>
  );
}

/* ───────── التطبيق ───────── */
export default function Mawqi() {
  const { page, param, go, href } = useRoute('mawqi', pages, 'today');
  const [project, setProject] = usePersisted<Project>('mawqi:project', seedProject);
  const [storedDraft, setStoredDraft] = usePersisted<Draft>('mawqi:draft2', seedDraft);
  const [reports, setReports] = usePersisted<Report[]>('mawqi:reports2', seedReports);
  const [activities, setActivities] = usePersisted<Activity[]>('mawqi:activities2', seedActivities);
  const [snags, setSnags] = usePersisted<Snag[]>('mawqi:snags2', seedSnags);
  const [materials, setMaterials] = usePersisted<Material[]>('mawqi:materials2', seedMaterials);
  const [storedSafety, setSafety] = usePersisted<Safety>('mawqi:safety', seedSafety);
  const [starting, setStarting] = useState(false);
  // crew and plant carry over to a new day; weather, hours and notes do not
  const forToday = (d: Draft): Draft => (d.date === todayIso() ? d : { ...d, date: todayIso(), weather: 'clear', temp: '', wind: '', notes: '', equipment: d.equipment.map((e) => ({ ...e, hours: 0 })) });
  const draft = forToday(storedDraft);
  const setDraft: Setter<Draft> = (v) => setStoredDraft((d) => (typeof v === 'function' ? v(forToday(d)) : v));
  const [toast, show] = useToast();
  const saveProject = (p: Project) => {
    setProject(p);
    setStarting(false);
    show('المشروع جاهز. سجّل العمالة.');
  };
  // seeded records have short fixed ids; the visitor's records and own project stay
  useStartBlank(() => {
    const fresh = project.name === seedProject().name;
    setReports((list) => list.filter((r) => !/^r\d+$/.test(r.id)));
    setActivities((list) => list.filter((a) => !/^a\d$/.test(a.id)));
    setSnags((list) => list.filter((q) => !/^s\d+$/.test(q.id)));
    setMaterials((list) => list.filter((m) => !/^m\d$/.test(m.id)));
    if (fresh) {
      setProject({ name: '', district: '', unit: '' });
      setDraft((d) => ({ ...d, temp: '', wind: '', notes: '', labor: d.labor.map((l) => (/^l\d$/.test(l.id) ? { ...l, sub: '', count: 0 } : l)), equipment: d.equipment.filter((e) => !/^e\d$/.test(e.id)) }));
      setSafety({ date: todayIso(), answers: {}, inspector: '', signed: false });
      setStarting(true);
    }
    go('today');
  });
  // yesterday's checklist never carries over
  const safety: Safety = storedSafety.date === todayIso() ? storedSafety : { date: todayIso(), answers: {}, inspector: storedSafety.inspector, signed: false };

  const openSnags = snags.filter((q) => q.status !== 'closed').length;
  const pendingMats = materials.filter((m) => m.status === 'pending').length;
  const selected = page === 'snags' && param ? snags.find((q) => q.id === param) : undefined;
  const label = nav.find((n) => n.id === page)?.label ?? '';
  useTitle(`${selected ? `ملاحظة ${selected.n}` : label} | موقع`);
  const counts: Partial<Record<Page, number>> = { snags: openSnags, materials: pendingMats };

  return (
    <div className={x.theme}>
      <header className={x.top}>
        <div className={x.project}>
          <div>
            {project.name ? (
              <>
                <strong>{project.name}</strong>
                <span>{project.district}</span>
              </>
            ) : (
              <button type="button" className={x.textBtn} onClick={() => setStarting(true)}>أضف بيانات المشروع</button>
            )}
          </div>
          <div>
            <span>{gDate(todayIso(), { weekday: 'long', day: 'numeric', month: 'long' })}</span>
            <span>{hijri(todayIso())}</span>
          </div>
        </div>
        <nav aria-label="أقسام التطبيق" className={x.tabs}>
          {nav.map((n) => (
            <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={page === n.id}>
              <Icon name={n.icon} size={20} />
              <span>{n.label}</span>
              {!!counts[n.id] && <b className={s.num}>{counts[n.id]}</b>}
            </Link>
          ))}
        </nav>
      </header>

      <main key={page} className={x.main}>
          {page === 'today' && <Today project={project} draft={draft} setDraft={setDraft} reports={reports} setReports={setReports} snags={snags} materials={materials} activities={activities} safety={safety} show={show} go={go} href={href} />}
          {page === 'activities' && <Activities activities={activities} setActivities={setActivities} show={show} />}
          {page === 'snags' && <Snags unit={project.unit} snags={snags} setSnags={setSnags} param={param} go={go} href={href} show={show} />}
          {page === 'materials' && <Materials materials={materials} setMaterials={setMaterials} activities={activities} show={show} />}
          {page === 'safety' && <SafetyPage safety={safety} setSafety={setSafety} snags={snags} setSnags={setSnags} go={go} show={show} />}
      </main>
      {starting && <ProjectDialog onClose={() => setStarting(false)} onStart={saveProject} />}
      <Toast toast={toast} />
    </div>
  );
}

type Show = (text: string, tone?: 'ok' | 'err') => void;
type Setter<T> = (v: T | ((prev: T) => T)) => void;
type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;

/* ───────── تقرير اليوم ───────── */
function Today({ project, draft, setDraft, reports, setReports, snags, materials, activities, safety, show, go, href }: { project: Project; draft: Draft; setDraft: Setter<Draft>; reports: Report[]; setReports: Setter<Report[]>; snags: Snag[]; materials: Material[]; activities: Activity[]; safety: Safety; show: Show; go: Go; href: Href }) {
  const [tried, setTried] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [manual, setManual] = useState('');
  const workers = headcount(draft.labor);
  const machines = draft.equipment.filter((e) => e.state === 'working').length;
  const openList = snags.filter((q) => q.status !== 'closed');
  const openSnags = openList.length;
  const lateList = activities.filter((a) => activityState(a).key === 'late');
  const late = lateList.length;
  const waiting = materials.filter((m) => m.status === 'pending').length;
  const answered = Object.keys(safety.answers).length;
  const fails = Object.values(safety.answers).filter((v) => v === 'fail').length;
  const temp = Number(draft.temp);
  const wind = Number(draft.wind);
  const errors = {
    temp: draft.temp.trim() === '' || !(temp >= -5 && temp <= 60) ? 'أدخل حرارة بين -5 و60.' : '',
    wind: draft.wind.trim() === '' || !(wind >= 0 && wind <= 150) ? 'أدخل سرعة رياح بين 0 و150 كم/س.' : '',
    workers: workers === 0 ? 'سجّل عاملاً واحداً على الأقل.' : '',
  };
  const blocked = Object.values(errors).some(Boolean);
  const saved = reports.find((r) => r.date === todayIso());
  const no = dayNumber(activities, todayIso());
  const patch = (p: Partial<Draft>) => setDraft((d) => ({ ...d, ...p }));

  const list = (title: string, rows: string[]) => (rows.length ? ['', `${title}:`, ...rows.map((row) => `- ${row}`)] : []);
  const text = [
    `يومية رقم ${no}`,
    ...(project.name ? [`${project.name}، ${project.district}`] : []),
    `${gDate(todayIso(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} / ${hijri(todayIso())}`,
    `الطقس: ${weatherLabel[draft.weather]}، ${draft.temp}°م، رياح ${draft.wind} كم/س`,
    ...list(`العمالة (${workers})`, draft.labor.filter((l) => l.count > 0).map((l) => `${l.trade}: ${l.count}${l.sub ? ` (${l.sub})` : ''}`)),
    ...list('المعدات', draft.equipment.map((e) => `${e.name}: ${e.state === 'working' ? hourCount(e.hours) : equipLabel[e.state]}`)),
    ...list('أعمال متأخرة', lateList.map((a) => `${a.name}، ${activityState(a).label}، المنجز ${a.actual}%`)),
    ...list('ملاحظات عاجلة مفتوحة', openList.filter((q) => q.high).map((q) => `${q.n}. ${q.title}، ${roomName(q.room)}، موعدها ${gDate(q.due)}`)),
    ...list('السلامة', [safety.signed ? `موقّع باسم ${safety.inspector}، المخالفات ${fails}` : `غير موقّع، ${answered} من ${checkCount}`]),
    ...list('أعمال اليوم والمعوقات', draft.notes.trim() ? [draft.notes.trim()] : []),
  ].join('\n');

  const save = () => {
    setTried(true);
    if (blocked) {
      show('أكمل الحقول المطلوبة.', 'err');
      return false;
    }
    const report: Report = { id: saved?.id ?? uid(), date: todayIso(), weather: draft.weather, temp, labor: draft.labor.map(({ trade, count }) => ({ trade, count })), machines, openSnags, safetyFails: fails, notes: draft.notes.trim() };
    setReports((all) => [report, ...all.filter((r) => r.date !== report.date)]);
    return true;
  };
  const copy = () => {
    if (!save()) return;
    setManual('');
    const fail = () => {
      setManual(text);
      show('تعذر النسخ. انسخ النص يدوياً.', 'err');
    };
    if (!navigator.clipboard) return fail();
    navigator.clipboard.writeText(text).then(() => show(`نسخت يومية رقم ${no}. الصقها في الواتساب.`), fail);
  };
  const print = () => {
    if (save()) window.print();
  };

  return (
    <>
      <div className={x.sheet}>
        <header className={`${x.block} ${x.head}`}>
          <h1>يومية رقم <span className={s.num}>{no}</span></h1>
          <Status t={saved ? 'ok' : 'warn'} final={!!saved}>{saved ? `حفظت ${gDate(saved.date)}` : `مسودة ${gDate(todayIso())}`}</Status>
        </header>

        <section className={x.block}>
          <h2>الطقس</h2>
          <div className={x.weather}>
            <div className={x.filters} role="group" aria-label="حالة الطقس">
              {(Object.keys(weatherLabel) as Weather[]).map((w) => (
                <button key={w} type="button" aria-pressed={draft.weather === w} onClick={() => patch({ weather: w })}>{weatherLabel[w]}</button>
              ))}
            </div>
            <label className={s.field}>
              <span>الحرارة (°م)</span>
              <input className={s.input} type="text" inputMode="numeric" value={draft.temp} onChange={(e) => patch({ temp: latinDigits(e.target.value) })} aria-invalid={(tried || !!draft.temp) && !!errors.temp} />
              {(tried || !!draft.temp) && errors.temp && <em className={x.error}>{errors.temp}</em>}
            </label>
            <label className={s.field}>
              <span>الرياح (كم/س)</span>
              <input className={s.input} type="text" inputMode="numeric" value={draft.wind} onChange={(e) => patch({ wind: latinDigits(e.target.value) })} aria-invalid={(tried || !!draft.wind) && !!errors.wind} />
              {(tried || !!draft.wind) && errors.wind && <em className={x.error}>{errors.wind}</em>}
            </label>
          </div>
          {wind >= 35 && <p className={x.warnNote} role="status">رياح {wind} كم/س. أوقف الرفع بالرافعة البرجية.</p>}
        </section>

        <section className={x.block}>
          <h2>العمالة حسب الحرفة</h2>
          <div className={x.scroll}>
            <table className={x.table}>
              <thead>
                <tr><th scope="col">الحرفة</th><th scope="col">مقاول الباطن</th><th scope="col">العدد</th></tr>
              </thead>
              <tbody>
                {draft.labor.map((l) => (
                  <tr key={l.id}>
                    <th scope="row">{l.trade}</th>
                    <td data-label="مقاول الباطن">{l.sub || 'على المقاول الرئيسي'}</td>
                    <td data-label="العدد"><Stepper label={l.trade} value={l.count} onChange={(count) => patch({ labor: draft.labor.map((q) => (q.id === l.id ? { ...q, count } : q)) })} /></td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr><th scope="row">مجموع العمالة</th><td /><td className={s.num}>{workers}</td></tr>
              </tfoot>
            </table>
          </div>
          <AddRow label="أضف حرفة" fields={[{ label: 'الحرفة' }, { label: 'مقاول الباطن', optional: true }]} onAdd={([trade, sub]) => patch({ labor: [...draft.labor, { id: uid(), trade, sub, count: 0 }] })} />
          {tried && errors.workers && <em className={x.error}>{errors.workers}</em>}
        </section>

        <section className={x.block}>
          <h2>المعدات</h2>
          <div className={x.scroll}>
            <table className={x.table}>
              <thead>
                <tr><th scope="col">المعدة</th><th scope="col">الحالة</th><th scope="col">ساعات التشغيل</th></tr>
              </thead>
              <tbody>
                {draft.equipment.map((e) => {
                  const set = (p: Partial<typeof e>) => patch({ equipment: draft.equipment.map((q) => (q.id === e.id ? { ...q, ...p } : q)) });
                  return (
                    <tr key={e.id}>
                      <th scope="row">{e.name}</th>
                      <td data-label="الحالة">
                        <select className={`${s.input} ${x.equip}`} aria-label={`حالة ${e.name}`} value={e.state} onChange={(ev) => { const state = ev.target.value as EquipState; set({ state, hours: state === 'working' ? e.hours || 8 : 0 }); }}>
                          {(Object.keys(equipLabel) as EquipState[]).map((k) => <option key={k} value={k}>{equipLabel[k]}</option>)}
                        </select>
                      </td>
                      <td data-label="ساعات التشغيل">{e.state === 'working' ? <Stepper label={`ساعات تشغيل ${e.name}`} value={e.hours} max={24} onChange={(hours) => set({ hours })} /> : 'لا ساعات'}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr><th scope="row">معدات تعمل</th><td /><td><span className={s.num}>{machines}</span> من <span className={s.num}>{draft.equipment.length}</span></td></tr>
              </tfoot>
            </table>
          </div>
          <AddRow label="أضف معدة" fields={[{ label: 'المعدة' }]} onAdd={([name]) => patch({ equipment: [...draft.equipment, { id: uid(), name, state: 'idle', hours: 0 }] })} />
        </section>

        <section className={x.block}>
          <h2>سجل المشرف</h2>
          <label className={s.field}>
            <span>أعمال اليوم والمعوقات</span>
            <textarea className={s.input} rows={3} maxLength={400} value={draft.notes} onChange={(e) => patch({ notes: e.target.value })} />
          </label>
        </section>

        <ul className={`${x.block} ${x.summary}`}>
          <li><Link to={href('activities')} go={() => go('activities')}>أعمال متأخرة</Link><b className={s.num}>{late}</b></li>
          <li><Link to={href('snags')} go={() => go('snags')}>ملاحظات مفتوحة</Link><b className={s.num}>{openSnags}</b></li>
          <li><Link to={href('materials')} go={() => go('materials')}>طلبات تنتظر الاعتماد</Link><b className={s.num}>{waiting}</b></li>
          <li><Link to={href('safety')} go={() => go('safety')}>فحص السلامة</Link><b>{safety.signed ? (fails ? `موقّع مع ${arCount(fails, 'مخالفة واحدة', 'مخالفتين', 'مخالفات', 'مخالفة')}` : 'موقّع بلا مخالفات') : `${answered} من ${checkCount}`}</b></li>
        </ul>

        <dl className={x.signatures}>
          <div>
            <dt>مشرف الموقع</dt>
            <dd>{saved ? `حفظت ${gDate(saved.date)}` : 'مسودة'}</dd>
          </div>
          <div>
            <dt>مسؤول السلامة</dt>
            <dd>{safety.signed ? safety.inspector : <Link to={href('safety')} go={() => go('safety')}>لم يوقّع الفحص</Link>}</dd>
          </div>
          <div>
            <dt>مدير المشروع</dt>
            <dd>بانتظار المراجعة</dd>
          </div>
        </dl>

        <div className={`${x.block} ${x.submit}`}>
          {tried && blocked && <p className={x.error} role="alert">{errors.workers || errors.temp || errors.wind}</p>}
          <button type="button" className={x.primary} onClick={copy}><Icon name="send" size={18} />انسخ للواتساب</button>
          <button type="button" className={x.btn} onClick={print}>اطبع / PDF</button>
          {manual && <textarea className={s.input} rows={8} readOnly aria-label="نص اليومية" value={manual} onFocus={(e) => e.target.select()} />}
        </div>
      </div>

      <section className={x.sheet}>
        <div className={x.block}>
          <h2>اليوميات السابقة</h2>
          {reports.length === 0 ? (
            <p className={x.empty}>لا يوميات محفوظة. انسخ يومية اليوم لتحفظ هنا.</p>
          ) : (
            <ul className={x.history}>
              {reports.map((r) => (
                <li key={r.id}>
                  <button type="button" aria-expanded={open === r.id} onClick={() => setOpen(open === r.id ? null : r.id)}>
                    <strong>رقم <span className={s.num}>{dayNumber(activities, r.date)}</span></strong>
                    <span>{gDate(r.date, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
                    <span>{arCount(headcount(r.labor), 'عامل واحد', 'عاملان', 'عمال', 'عاملاً')}، {weatherLabel[r.weather]}</span>
                    <Icon name="chevD" size={16} />
                  </button>
                  {open === r.id && (
                    <p>
                      الحرارة <span className={s.num}>{r.temp}</span>°م، المعدات العاملة <span className={s.num}>{r.machines}</span>، الملاحظات المفتوحة <span className={s.num}>{r.openSnags}</span>، مخالفات السلامة <span className={s.num}>{r.safetyFails}</span>.
                      <br />
                      {r.labor.filter((l) => l.count > 0).map((l) => `${l.trade} ${l.count}`).join('، ')}
                      <br />
                      {r.notes || 'بلا ملاحظات من المشرف.'}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
      <pre className={x.printDoc}>{text}</pre>
    </>
  );
}

/* ───────── الأعمال مقابل الخطة ───────── */
function Activities({ activities, setActivities, show }: { activities: Activity[]; setActivities: Setter<Activity[]>; show: Show }) {
  const [filter, setFilter] = useState<'all' | 'late' | 'ontrack' | 'done' | 'next'>('all');
  const list = activities.filter((a) => filter === 'all' || activityState(a).key === filter);
  // running work only, weighted by duration
  const running = activities.filter((a) => a.actual < 100);
  const span = (a: Activity) => Math.max(1, daysBetween(a.start, a.end));
  const days = running.reduce((n, a) => n + span(a), 0);
  const avg = (fn: (a: Activity) => number) => (days ? Math.round(running.reduce((n, a) => n + fn(a) * span(a), 0) / days) : 0);
  const actual = avg((a) => a.actual);
  const plan = avg(planned);
  const add = ([name, zone, start, end]: string[]) => {
    if (end < start) return show('النهاية قبل البداية.', 'err');
    setActivities((q) => [...q, { id: uid(), name, zone, start, end, actual: 0 }]);
    setFilter('all');
  };
  return (
    <>
      <header className={x.head}>
        <h1>الأعمال مقابل الخطة</h1>
      </header>
      <div className={x.sheet}>
        <div className={x.block}>
          <div className={x.filters} role="group" aria-label="تصفية الأعمال">
            {([['all', 'الكل'], ['late', 'متأخر'], ['ontrack', 'على المسار'], ['done', 'مكتمل'], ['next', 'لم يبدأ']] as const).map(([k, t]) => (
              <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}>{t}</button>
            ))}
          </div>
          {list.length === 0 ? (
            <div className={x.empty}>
              <p>{activities.length ? 'لا أعمال بهذه الحالة.' : 'لا أعمال بعد. أضف أول نشاط.'}</p>
              {activities.length > 0 && <button type="button" className={x.btn} onClick={() => setFilter('all')}>اعرض كل الأعمال</button>}
            </div>
          ) : (
            <div className={x.scroll}>
              <table className={x.table}>
                <thead>
                  <tr><th scope="col">العمل والموقع</th><th scope="col">المدة</th><th scope="col">المخطط</th><th scope="col">الفعلي</th><th scope="col">الفرق</th><th scope="col">الحالة</th></tr>
                </thead>
                <tbody>
                  {list.map((a) => {
                    const state = activityState(a);
                    const p = planned(a);
                    const diff = a.actual - p;
                    return (
                      <tr key={a.id}>
                        <th scope="row">{a.name}<small>{a.zone}</small></th>
                        <td data-label="المدة">{gDate(a.start)} إلى {gDate(a.end)}</td>
                        <td data-label="المخطط" className={s.num}>{p}%</td>
                        <td data-label="الفعلي" className={x.progress}>
                          <div className={x.track} role="img" aria-label={`الفعلي ${a.actual} بالمئة والمخطط ${p} بالمئة`}>
                            <i className={state.key === 'late' ? x.fillLate : x.fill} style={{ width: `${a.actual}%` }} />
                            <em style={{ insetInlineStart: `${p}%` }} />
                          </div>
                          <label className={x.actions}>
                            <b className={s.num}>{a.actual}%</b>
                            <span className={x.hidden}>سجّل إنجاز {a.name}</span>
                            <input type="range" min={0} max={100} step={1} value={a.actual} onChange={(e) => { const v = Number(e.target.value); setActivities((q) => q.map((i) => (i.id === a.id ? { ...i, actual: v } : i))); if (v === 100) show(`${a.name}: 100%.`); }} />
                          </label>
                        </td>
                        <td data-label="الفرق" className={`${s.num} ${diff < 0 && a.actual < 100 ? x.bad : ''}`}>{diff > 0 ? `+${diff}` : diff}%</td>
                        <td data-label="الحالة"><Status t={state.t} final={state.key === 'done'}>{state.label}</Status></td>
                      </tr>
                    );
                  })}
                </tbody>
                {running.length > 0 && (
                  <tfoot>
                    <tr><th scope="row">كل الأعمال الجارية</th><td /><td data-label="المخطط" className={s.num}>{plan}%</td><td data-label="الفعلي" className={s.num}>{actual}%</td><td data-label="الفرق" className={s.num}>{actual - plan}%</td><td /></tr>
                  </tfoot>
                )}
              </table>
            </div>
          )}
          <AddRow label="أضف نشاط" fields={[{ label: 'النشاط' }, { label: 'الموقع' }, { label: 'البداية', type: 'date', value: todayIso() }, { label: 'النهاية', type: 'date', value: addDays(todayIso(), 14) }]} onAdd={add} />
        </div>
      </div>
    </>
  );
}

/* ───────── الملاحظات على المخطط ───────── */
function Snags({ unit, snags, setSnags, param, go, href, show }: { unit: string; snags: Snag[]; setSnags: Setter<Snag[]>; param: string; go: Go; href: Href; show: Show }) {
  const [filter, setFilter] = useState<SnagStatus | 'all'>('all');
  const [query, setQuery] = useState('');
  const [placing, setPlacing] = useState(false);
  const [form, setForm] = useState<{ room: string; at?: { x: number; y: number } } | null>(null);
  const [trade, setTrade] = useState('');
  const [removed, setRemoved] = useState<Snag | null>(null);
  const selected = snags.find((q) => q.id === param);
  const byTrade = snags.filter((q) => !trade || q.trade === trade);
  const list = byTrade.filter((q) => (filter === 'all' || q.status === filter) && `${q.title} ${roomName(q.room)} ${q.trade}`.includes(query.trim()));

  const place = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!placing) return;
    const box = e.currentTarget.getBoundingClientRect();
    const px = Math.round(((e.clientX - box.left) / box.width) * 800);
    const py = Math.round(((e.clientY - box.top) / box.height) * 500);
    const room = roomAt(px, py);
    if (!room) return show('اضغط داخل إحدى الغرف.', 'err');
    setPlacing(false);
    setForm({ room: room.id, at: { x: px, y: py } });
  };

  const copyOpen = () => {
    const rows = byTrade.filter((q) => q.status !== 'closed');
    if (!rows.length) return show('لا ملاحظات مفتوحة لهذا التخصص.', 'err');
    const text = [[`ملاحظات ${trade || 'كل التخصصات'}`, unit].filter(Boolean).join('، '), ...rows.map((q) => `${q.n}. ${roomName(q.room)}: ${q.title}، مطلوب ${gDate(q.due)}`)].join('\n');
    const fail = () => show('تعذر النسخ من هذا المتصفح.', 'err');
    if (!navigator.clipboard) return fail();
    navigator.clipboard.writeText(text).then(() => show(`نسخت ${arCount(rows.length, 'ملاحظة واحدة', 'ملاحظتين', 'ملاحظات', 'ملاحظة')}.`), fail);
  };
  const exportCsv = () => {
    // leading =+-@ is prefixed so spreadsheets never read a cell as a formula
    const cell = (v: string) => `"${(/^[=+\-@]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
    const rows = [['رقم', 'الملاحظة', 'المكان', 'التخصص', 'المكلّف', 'الحالة', 'الموعد'], ...byTrade.map((q) => [String(q.n), q.title, roomName(q.room), q.trade, q.who, statusLabel[q.status], q.due])];
    const url = URL.createObjectURL(new Blob(['\ufeff' + rows.map((row) => row.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `snags-${todayIso()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const save = (v: NewSnag) => {
    const at = form?.at && v.room === form.room ? form.at : undefined;
    const snag = buildSnag(snags, v, at);
    setSnags((q) => [...q, snag]);
    setForm(null);
    setFilter('all');
    setQuery('');
    show(`ثُبتت الملاحظة ${snag.n} على المخطط.`);
    go('snags', snag.id);
  };

  return (
    <>
      <header className={x.head}>
        <div>
          <h1>ملاحظات الاستلام</h1>
          <p>{unit}</p>
        </div>
        <div className={s.row}>
          <button type="button" className={x.btn} aria-pressed={placing} onClick={() => setPlacing((v) => !v)}><Icon name={placing ? 'x' : 'pin'} size={18} />{placing ? 'ألغ التثبيت' : 'ثبّت على المخطط'}</button>
          <button type="button" className={x.primary} onClick={() => setForm({ room: rooms[0].id })}><Icon name="plus" size={18} />ملاحظة جديدة</button>
        </div>
      </header>

      <div className={x.tools}>
        <label className={s.field}>
          <span>التخصص</span>
          <select className={s.input} value={trade} onChange={(e) => setTrade(e.target.value)}>
            <option value="">كل التخصصات</option>
            {trades.map((t) => <option key={t}>{t}</option>)}
          </select>
        </label>
        <button type="button" className={x.textBtn} onClick={copyOpen}>انسخ للمقاول</button>
        <button type="button" className={x.textBtn} disabled={!byTrade.length} onClick={exportCsv}>تصدير CSV</button>
      </div>
      {removed && (
        <div className={x.undo} role="status">
          <span>حذفت الملاحظة <span className={s.num}>{removed.n}</span></span>
          <button type="button" className={x.textBtn} onClick={() => { setSnags((q) => [...q, removed].sort((a, b) => a.n - b.n)); setRemoved(null); }}>تراجع</button>
        </div>
      )}

      <div className={x.filters} role="group" aria-label="تصفية الملاحظات">
        {(['all', 'open', 'doing', 'closed'] as const).map((k) => (
          <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}>
            {k === 'all' ? 'الكل' : statusLabel[k]} <span className={s.num}>{k === 'all' ? byTrade.length : byTrade.filter((q) => q.status === k).length}</span>
          </button>
        ))}
      </div>

      <div className={x.planLayout}>
        <div>
          {placing && <p className={x.warnNote} role="status">اضغط على موضع العيب داخل المخطط.</p>}
          <div className={`${x.plan} ${placing ? x.placing : ''}`}>
            <svg viewBox="0 0 800 500" role="img" aria-label="مخطط الشقة مع مواقع الملاحظات" onPointerUp={place}>
              <rect x="0" y="0" width="800" height="500" className={x.paper} />
              {rooms.map((r) => (
                <g key={r.id}>
                  <rect x={r.x} y={r.y} width={r.w} height={r.h} className={x.room} />
                  <text x={r.x + r.w / 2} y={r.y + r.h / 2 + 6} textAnchor="middle" className={x.roomName}>{r.name}</text>
                </g>
              ))}
              <path className={x.door} d="M360 215v45M180 280h60M400 280h60M440 190h60M640 190h50M620 280h80" />
              <path className={x.window} d="M80 20h120M420 20h90M20 340v80M780 320v110" />
            </svg>
            {list.map((q) => (
              <Link key={q.id} to={href('snags', q.id)} go={() => go('snags', q.id)} current={q.id === param} className={x.pinLink} style={{ insetInlineStart: `${q.x / 8}%`, insetBlockStart: `${q.y / 5}%` }}>
                <Pin snag={q} />
                <span className={x.hidden}>ملاحظة {q.n}: {q.title}، {statusLabel[q.status]}</span>
              </Link>
            ))}
          </div>
        </div>

        <div className={x.side}>
          {param ? (
            selected ? (
              <SnagDetail key={selected.id} snag={selected} setSnags={setSnags} go={go} href={href} show={show} onDelete={() => { setRemoved(selected); setSnags((q) => q.filter((i) => i.id !== selected.id)); go('snags'); }} />
            ) : (
              <div className={x.empty}>
                <p>الملاحظة غير موجودة.</p>
                <Link to={href('snags')} go={() => go('snags')} className={x.btn}>عد إلى القائمة</Link>
              </div>
            )
          ) : (
            <>
              <label className={s.field}>
                <span>ابحث بالوصف أو المكان أو التخصص</span>
                <input className={s.input} type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
              </label>
              {list.length === 0 ? (
                <div className={x.empty}>
                  <p>{snags.length ? 'لا ملاحظات مطابقة.' : 'لا ملاحظات بعد. سجّل أول ملاحظة.'}</p>
                  {snags.length > 0 ? (
                    <button type="button" className={x.btn} onClick={() => { setQuery(''); setFilter('all'); setTrade(''); }}>امسح البحث والتصفية</button>
                  ) : (
                    <button type="button" className={x.btn} onClick={() => setForm({ room: rooms[0].id })}>ملاحظة جديدة</button>
                  )}
                </div>
              ) : (
                <ul className={x.snagList}>
                  {list.map((q) => (
                    <li key={q.id}>
                      <Link to={href('snags', q.id)} go={() => go('snags', q.id)}>
                        <Pin snag={q} />
                        <span>
                          <strong>{q.title}</strong>
                          <small>{roomName(q.room)}، {q.trade}{q.high ? '، عاجلة' : ''}</small>
                        </span>
                        <Status t={statusTone[q.status]} final={q.status === 'closed'}>{snagTag(q)}</Status>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      </div>
      {form && <SnagForm initialRoom={form.room} onSave={save} onClose={() => setForm(null)} />}
    </>
  );
}

const snagTag = (q: Snag) => {
  const left = daysBetween(todayIso(), q.due);
  if (q.status === 'closed') return `مغلقة ${gDate(q.log[q.log.length - 1]?.date ?? q.due)}`;
  return left < 0 ? `متأخرة ${dayCount(-left)}` : `${statusLabel[q.status]}، ${gDate(q.due)}`;
};

function SnagDetail({ snag, setSnags, go, href, show, onDelete }: { snag: Snag; setSnags: Setter<Snag[]>; go: Go; href: Href; show: Show; onDelete: () => void }) {
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');
  const overdue = snag.status !== 'closed' && daysBetween(todayIso(), snag.due) < 0;
  const update = (p: Partial<Snag>, entry: string) => setSnags((list) => list.map((q) => (q.id === snag.id ? { ...q, ...p, log: [...q.log, { id: uid(), date: todayIso(), text: entry }] } : q)));
  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!comment.trim()) return setError('اكتب التعليق أولاً.');
    update({}, comment.trim());
    setComment('');
    setError('');
  };
  return (
    <article className={x.detail}>
      <Link to={href('snags')} go={() => go('snags')} className={x.back}><Icon name="arrowR" size={16} />كل الملاحظات</Link>
      <h2>ملاحظة <span className={s.num}>{snag.n}</span>: {snag.title}</h2>
      <div className={s.row}>
        <Status t={statusTone[snag.status]} final={snag.status === 'closed'}>{statusLabel[snag.status]}</Status>
        {snag.high && <Status t="bad">عاجلة</Status>}
        {overdue && <Status t="warn">متأخرة {dayCount(-daysBetween(todayIso(), snag.due))}</Status>}
      </div>
      <p>{roomName(snag.room)}، {snag.trade}، {snag.who || 'بلا مكلّف'}، مطلوب {gDate(snag.due)}</p>
      <div className={x.filters} role="group" aria-label="حالة الملاحظة">
        {(Object.keys(statusLabel) as SnagStatus[]).map((k) => (
          <button key={k} type="button" aria-pressed={snag.status === k} onClick={() => { if (k === snag.status) return; update({ status: k }, `تغيرت الحالة إلى ${statusLabel[k]}.`); show(`الحالة الآن: ${statusLabel[k]}.`); }}>{statusLabel[k]}</button>
        ))}
      </div>
      <ol className={x.log}>
        {snag.log.map((l) => (
          <li key={l.id}>
            <time dateTime={l.date}>{gDate(l.date)}</time>
            <span>{l.text}</span>
          </li>
        ))}
      </ol>
      <form onSubmit={add} className={s.stack} noValidate>
        <label className={s.field}>
          <span>أضف تعليقاً</span>
          <input className={s.input} value={comment} onChange={(e) => setComment(e.target.value)} aria-invalid={!!error} />
          {error && <em className={x.error} role="alert">{error}</em>}
        </label>
        <div className={s.spread}>
          <button type="submit" className={x.btn}>أضف التعليق</button>
          <button type="button" className={x.danger} onClick={onDelete}><Icon name="trash" size={16} />احذف</button>
        </div>
      </form>
    </article>
  );
}

/* ───────── طلبات المواد ───────── */
function Materials({ materials, setMaterials, activities, show }: { materials: Material[]; setMaterials: Setter<Material[]>; activities: Activity[]; show: Show }) {
  const [filter, setFilter] = useState<MatStatus | 'all'>('all');
  const [adding, setAdding] = useState(false);
  const [rejecting, setRejecting] = useState<Material | null>(null);
  const list = materials.filter((m) => filter === 'all' || m.status === filter);
  const committed = materials.filter((m) => m.status === 'approved' || m.status === 'delivered').reduce((n, m) => n + m.qty * m.price, 0);
  const set = (id: string, status: MatStatus, message: string, reason?: string) => {
    setMaterials((q) => q.map((m) => (m.id === id ? { ...m, status, reason, deliveredOn: status === 'delivered' ? todayIso() : undefined } : m)));
    show(message);
  };
  return (
    <>
      <header className={x.head}>
        <div>
          <h1>طلبات المواد</h1>
        </div>
        <button type="button" className={x.primary} onClick={() => setAdding(true)}><Icon name="plus" size={18} />طلب جديد</button>
      </header>
      <div className={x.sheet}>
        <div className={x.block}>
          <div className={x.filters} role="group" aria-label="تصفية الطلبات">
            {(['all', 'pending', 'approved', 'delivered', 'rejected'] as const).map((k) => (
              <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}>{k === 'all' ? 'الكل' : matLabel[k]}</button>
            ))}
          </div>
          {list.length === 0 ? (
            <div className={x.empty}>
              <p>{materials.length ? 'لا طلبات بهذه الحالة.' : 'لا طلبات توريد بعد.'}</p>
              {materials.length > 0 ? (
                <button type="button" className={x.btn} onClick={() => setFilter('all')}>اعرض كل الطلبات</button>
              ) : (
                <button type="button" className={x.btn} onClick={() => setAdding(true)}>طلب جديد</button>
              )}
            </div>
          ) : (
            <div className={x.scroll}>
              <table className={x.table}>
                <thead>
                  <tr><th scope="col">المادة</th><th scope="col">رقم الطلب</th><th scope="col">الكمية</th><th scope="col">القيمة</th><th scope="col">الحالة</th><th scope="col">الإجراء</th></tr>
                </thead>
                <tbody>
                  {list.map((m) => (
                    <tr key={m.id}>
                      <th scope="row">
                        {m.item}
                        <small>{activities.find((a) => a.id === m.activity)?.name ?? 'بلا نشاط'}، المورد: {m.supplier || 'لم يحدد'}</small>
                        <small>{m.deliveredOn ? `ورّد ${gDate(m.deliveredOn)}` : `مطلوب ${gDate(m.needBy)}`}</small>
                        {(m.status === 'pending' || m.status === 'approved') && m.needBy < todayIso() && <small className={x.bad}>متأخر {dayCount(daysBetween(m.needBy, todayIso()))}</small>}
                        {m.reason && <small className={x.bad}>سبب الرفض: {m.reason}</small>}
                      </th>
                      <td data-label="رقم الطلب"><span className={x.code}>{m.code}</span></td>
                      <td data-label="الكمية"><span><span className={s.num}>{m.qty.toLocaleString('en-US')}</span> {m.unit}</span></td>
                      <td data-label="القيمة" className={x.nowrap}>{sar(m.qty * m.price, 2)}</td>
                      <td data-label="الحالة"><Status t={matTone[m.status]} final={m.status !== 'pending'}>{matLabel[m.status]}</Status></td>
                      <td>
                        <div className={x.actions}>
                          {m.status === 'pending' && (
                            <>
                              <button type="button" className={x.primary} onClick={() => set(m.id, 'approved', `اعتُمد الطلب ${m.code}.`)}>اعتمد</button>
                              <button type="button" className={x.btn} onClick={() => setRejecting(m)}>ارفض</button>
                            </>
                          )}
                          {m.status === 'approved' && <button type="button" className={x.btn} onClick={() => set(m.id, 'delivered', `سُجّل توريد ${m.code}.`)}>سجّل التوريد</button>}
                          {m.status === 'approved' && <button type="button" className={x.textBtn} onClick={() => set(m.id, 'pending', `أُلغي اعتماد ${m.code}.`)}>تراجع عن الاعتماد</button>}
                          {m.status === 'delivered' && <button type="button" className={x.textBtn} onClick={() => set(m.id, 'approved', `أُلغي توريد ${m.code}.`)}>تراجع عن التوريد</button>}
                          {m.status === 'rejected' && <button type="button" className={x.btn} onClick={() => set(m.id, 'pending', `أعيد رفع الطلب ${m.code}.`)}>أعد رفعه</button>}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr><th scope="row" colSpan={3}>قيمة المعتمد</th><td colSpan={3} className={x.nowrap}>{sar(committed, 2)}</td></tr>
                  <tr><th scope="row" colSpan={3}>ضريبة القيمة المضافة 15%</th><td colSpan={3} className={x.nowrap}>{sar(committed * 0.15, 2)}</td></tr>
                  <tr><th scope="row" colSpan={3}>الإجمالي</th><td colSpan={3} className={x.nowrap}>{sar(committed * 1.15, 2)}</td></tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      </div>
      {adding && (
        <MaterialForm
          activities={activities}
          onClose={() => setAdding(false)}
          onSave={(v) => {
            const next = materials.reduce((n, m) => Math.max(n, Number(m.code.split('-').pop()) || 0), 0) + 1;
            setMaterials((q) => [{ ...v, id: uid(), code: `MR-NR-${String(next).padStart(4, '0')}`, status: 'pending' }, ...q]);
            setAdding(false);
            setFilter('all');
            show('رُفع الطلب للاعتماد.');
          }}
        />
      )}
      {rejecting && <RejectDialog material={rejecting} onClose={() => setRejecting(null)} onReject={(reason) => { set(rejecting.id, 'rejected', `رُفض الطلب ${rejecting.code}.`, reason); setRejecting(null); }} />}
    </>
  );
}

function RejectDialog({ material, onClose, onReject }: { material: Material; onClose: () => void; onReject: (reason: string) => void }) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  return (
    <Dialog title={`رفض الطلب ${material.code}`} onClose={onClose}>
      <form className={s.stack} noValidate onSubmit={(e) => { e.preventDefault(); if (reason.trim().length < 4) return setError('اذكر سبب الرفض ليصحح الطلب.'); onReject(reason.trim()); }}>
        <label className={s.field}>
          <span>سبب الرفض</span>
          <input className={s.input} value={reason} onChange={(e) => setReason(e.target.value)} aria-invalid={!!error} />
          {error && <em className={x.error} role="alert">{error}</em>}
        </label>
        <div className={s.row}>
          <button type="submit" className={x.danger}>ارفض الطلب</button>
          <button type="button" className={x.btn} onClick={onClose}>تراجع</button>
        </div>
      </form>
    </Dialog>
  );
}

function MaterialForm({ activities, onClose, onSave }: { activities: Activity[]; onClose: () => void; onSave: (v: Omit<Material, 'id' | 'code' | 'status' | 'reason' | 'deliveredOn'>) => void }) {
  const [f, setF] = useState({ item: '', supplier: '', qty: '', unit: units[0], price: '', activity: activities[0]?.id ?? '', needBy: addDays(todayIso(), 3) });
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const errors = {
    item: f.item.trim().length < 3 ? 'اكتب اسم المادة.' : '',
    qty: !(Number(f.qty) > 0) ? 'أدخل كمية أكبر من صفر.' : '',
    price: !(Number(f.price) > 0) ? 'أدخل سعر الوحدة.' : '',
    needBy: !f.needBy || f.needBy < todayIso() ? 'اختر تاريخاً من اليوم فصاعداً.' : '',
  };
  const field = (key: 'item' | 'supplier' | 'qty' | 'price' | 'needBy', title: string, type: string) => (
    <label className={s.field}>
      <span>{title}</span>
      <input className={s.input} type={type === 'decimal' ? 'text' : type} inputMode={type === 'decimal' ? 'decimal' : undefined} value={f[key]} onChange={(e) => setF({ ...f, [key]: type === 'decimal' ? latinDigits(e.target.value) : e.target.value })} aria-invalid={tried && key !== 'supplier' && !!errors[key]} />
      {tried && key !== 'supplier' && errors[key] && <em className={x.error}>{errors[key]}</em>}
    </label>
  );
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (Object.values(errors).some(Boolean)) return;
    run(() => onSave({ item: f.item.trim(), qty: Number(f.qty), unit: f.unit, price: Number(f.price), supplier: f.supplier.trim(), activity: f.activity, needBy: f.needBy }));
  };
  return (
    <Dialog title="طلب مواد جديد" onClose={onClose}>
      <form onSubmit={submit} className={s.stack} noValidate>
        {field('item', 'المادة', 'text')}
        {field('supplier', 'المورد (اختياري)', 'text')}
        <div className={s.formGrid}>
          {field('qty', 'الكمية', 'decimal')}
          <label className={s.field}>
            <span>الوحدة</span>
            <select className={s.input} value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })}>
              {units.map((u) => <option key={u}>{u}</option>)}
            </select>
          </label>
          {field('price', 'سعر الوحدة (ر.س)', 'decimal')}
          {field('needBy', 'مطلوب في', 'date')}
        </div>
        <label className={s.field}>
          <span>النشاط</span>
          <select className={s.input} value={f.activity} onChange={(e) => setF({ ...f, activity: e.target.value })}>
            {activities.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </label>
        <div className={s.row}>
          <button type="submit" className={x.primary} disabled={pending}>{pending ? 'جارٍ الرفع...' : 'ارفع الطلب'}</button>
          <button type="button" className={x.btn} onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Dialog>
  );
}

/* ───────── السلامة ───────── */
function SafetyPage({ safety, setSafety, snags, setSnags, go, show }: { safety: Safety; setSafety: Setter<Safety>; snags: Snag[]; setSnags: Setter<Snag[]>; go: Go; show: Show }) {
  const [error, setError] = useState('');
  const [report, setReport] = useState<{ id: string; text: string } | null>(null);
  const [resetting, setResetting] = useState(false);
  const answered = Object.keys(safety.answers).length;
  const answer = (id: string, v: 'ok' | 'fail') => setSafety({ ...safety, answers: { ...safety.answers, [id]: v }, signed: false });
  const sign = (e: FormEvent) => {
    e.preventDefault();
    if (answered < checkCount) return setError('أجب عن كل البنود قبل التوقيع.');
    if (safety.inspector.trim().length < 3) return setError('اكتب اسم مسؤول السلامة.');
    setError('');
    setSafety({ ...safety, signed: true });
    show(`وُقّع فحص ${gDate(todayIso())}.`);
  };
  return (
    <>
      <header className={x.head}>
        <div>
          <h1>فحص السلامة اليومي</h1>
          <p>أجيب عن <span className={s.num}>{answered}</span> من <span className={s.num}>{checkCount}</span> بنود</p>
        </div>
        <button type="button" className={x.btn} disabled={answered === 0} onClick={() => setResetting(true)}>ابدأ الفحص من جديد</button>
      </header>
      <div className={x.sheet}>
      {checklist.map((g) => (
        <section key={g.group} className={x.block}>
          <h2>{g.group}</h2>
          <ul className={x.checks}>
            {g.items.map(([id, text]) => (
              <li key={id} className={safety.answers[id] === 'fail' ? x.failed : undefined}>
                <span>{text}</span>
                <div className={x.answer} role="group" aria-label={text}>
                  <button type="button" aria-pressed={safety.answers[id] === 'ok'} onClick={() => answer(id, 'ok')}><Icon name="check" size={16} />سليم</button>
                  <button type="button" aria-pressed={safety.answers[id] === 'fail'} onClick={() => answer(id, 'fail')}><Icon name="alert" size={16} />مخالف</button>
                </div>
                {safety.answers[id] === 'fail' && (
                  snags.some((q) => q.check === id && q.status !== 'closed') ? (
                    <button type="button" className={x.linkBtn} onClick={() => go('snags', snags.find((q) => q.check === id && q.status !== 'closed')?.id)}>اعرض الملاحظة المفتوحة</button>
                  ) : (
                    <button type="button" className={x.linkBtn} onClick={() => setReport({ id, text })}>سجّلها ملاحظة</button>
                  )
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
      <form onSubmit={sign} className={x.sign} noValidate>
        {safety.signed ? (
          <p role="status"><Icon name="shield" size={20} /> وُقّع {gDate(safety.date)} باسم {safety.inspector}. التعديل يلغي التوقيع.</p>
        ) : (
          <>
            <label className={s.field}>
              <span>اسم مسؤول السلامة</span>
              <input className={s.input} value={safety.inspector} placeholder="الاسم الثلاثي" onChange={(e) => setSafety({ ...safety, inspector: e.target.value })} />
            </label>
            <button type="submit" className={x.primary}>وقّع الفحص</button>
            {error && <em className={x.error} role="alert">{error}</em>}
          </>
        )}
      </form>
      </div>
      {report !== null && (
        <SnagForm
          initialRoom=""
          initialTitle={report.text}
          initialTrade="سلامة"
          onClose={() => setReport(null)}
          onSave={(v) => {
            const snag = buildSnag(snags, { ...v, check: report.id });
            setSnags((q) => [...q, snag]);
            setReport(null);
            show(`أضيفت الملاحظة ${snag.n} على المخطط.`);
          }}
        />
      )}
      {resetting && (
        <Dialog title="بدء فحص جديد" onClose={() => setResetting(false)}>
          <p>تمسح {arCount(answered, 'إجابة واحدة', 'إجابتين', 'إجابات', 'إجابة')} وتوقيع اليوم.</p>
          <div className={s.row}>
            <button type="button" className={x.danger} onClick={() => { setSafety({ ...safety, answers: {}, signed: false }); setResetting(false); setError(''); }}>امسح الإجابات</button>
            <button type="button" className={x.btn} onClick={() => setResetting(false)}>تراجع</button>
          </div>
        </Dialog>
      )}
    </>
  );
}
