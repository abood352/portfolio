import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import '@fontsource/reem-kufi/600.css';
import { useState, type FormEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { arCount, gDate, hijri, sar, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, daysBetween, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Bar, Dialog, Link, s, Tag, Toast, type Tone } from '../ui';
import x from './mawqi.module.css';

const PROJECT = 'مجمع واحة الندى السكني';
const BLOCK = 'المبنى ب، الدور الثاني، شقة 204';

const pages = ['today', 'activities', 'snags', 'materials', 'safety'] as const;
type Page = (typeof pages)[number];
const nav: { id: Page; label: string; icon: IconName }[] = [
  { id: 'today', label: 'تقرير اليوم', icon: 'doc' },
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

interface Draft {
  weather: Weather;
  temp: string;
  wind: string;
  labor: { id: string; trade: string; count: number }[];
  equipment: { id: string; name: string; state: EquipState; hours: number }[];
  notes: string;
}

const seedDraft = (): Draft => ({
  weather: 'clear',
  temp: '24',
  wind: '14',
  labor: [
    { id: 'l1', trade: 'نجارو قوالب', count: 12 },
    { id: 'l2', trade: 'حدادو تسليح', count: 9 },
    { id: 'l3', trade: 'بناؤون ولياسة', count: 14 },
    { id: 'l4', trade: 'كهرباء وسباكة', count: 7 },
    { id: 'l5', trade: 'عمال مساندة', count: 11 },
  ],
  equipment: [
    { id: 'e1', name: 'رافعة برجية', state: 'working', hours: 7 },
    { id: 'e2', name: 'مضخة خرسانة', state: 'idle', hours: 0 },
    { id: 'e3', name: 'رافعة شوكية', state: 'working', hours: 5 },
    { id: 'e4', name: 'مولد احتياطي', state: 'down', hours: 0 },
  ],
  notes: '',
});

interface Report {
  id: string;
  date: string;
  weather: Weather;
  temp: number;
  workers: number;
  machines: number;
  openSnags: number;
  safetyFails: number;
  notes: string;
}

const seedReports = (): Report[] => {
  const t = todayIso();
  return [
    { id: 'r1', date: addDays(t, -1), weather: 'clear', temp: 25, workers: 56, machines: 3, openSnags: 6, safetyFails: 0, notes: 'اكتمل صب أعمدة الدور الثالث.' },
    { id: 'r2', date: addDays(t, -2), weather: 'dust', temp: 23, workers: 41, machines: 1, openSnags: 5, safetyFails: 2, notes: 'توقفت الرافعة البرجية ساعتين بسبب الغبار.' },
    { id: 'r3', date: addDays(t, -3), weather: 'cloud', temp: 22, workers: 52, machines: 2, openSnags: 4, safetyFails: 1, notes: 'استلام دفعة حديد التسليح.' },
  ];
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
    a('a1', 'الهيكل الخرساني', 'الأدوار 3 و4', -40, 20, 70),
    a('a2', 'أعمال البلوك', 'الدور الثاني', -18, 6, 55),
    a('a3', 'تمديدات الكهرباء', 'الدور الثاني', -12, 12, 50),
    a('a4', 'السباكة والصرف', 'الدور الأول', -25, -2, 85),
    a('a5', 'اللياسة الداخلية', 'الدور الأول', -10, 15, 45),
    a('a6', 'عزل السطح', 'السطح', 8, 24, 0),
    a('a7', 'الحفر والردم', 'الموقع العام', -90, -60, 100),
  ];
};

const planned = (a: Activity) => {
  const span = Math.max(1, daysBetween(a.start, a.end));
  return Math.round(Math.max(0, Math.min(1, daysBetween(a.start, todayIso()) / span)) * 100);
};

function activityState(a: Activity): { key: 'late' | 'ontrack' | 'done' | 'next'; label: string; t: Tone } {
  if (a.actual >= 100) return { key: 'done', label: 'مكتمل', t: 'ok' };
  if (a.actual < planned(a) - 5) return { key: 'late', label: 'متأخر عن الخطة', t: 'bad' };
  if (a.actual === 0 && planned(a) === 0) return { key: 'next', label: 'لم يبدأ', t: 'info' };
  return { key: 'ontrack', label: 'على المسار', t: 'ok' };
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
  log: { id: string; date: string; text: string }[];
}

const seedSnags = (): Snag[] => {
  const t = todayIso();
  const mk = (n: number, title: string, room: string, px: number, py: number, trade: string, high: boolean, status: SnagStatus, due: number): Snag => ({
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
    log: [{ id: `s${n}-0`, date: addDays(t, -4), text: 'سجلت الملاحظة أثناء الجولة الصباحية.' }],
  });
  return [
    mk(1, 'تشقق شعري في لياسة الجدار الشمالي', 'hall', 150, 75, 'لياسة', false, 'open', 3),
    mk(2, 'علبة كهرباء غير مستوية مع الجدار', 'hall', 270, 200, 'كهرباء', false, 'doing', 1),
    mk(3, 'تسريب عند وصلة الصرف', 'bath', 690, 82, 'سباكة', true, 'open', -1),
    mk(4, 'بلاطتان مكسورتان قرب العتبة', 'kitchen', 395, 185, 'بلاط', false, 'closed', -2),
    mk(5, 'درابزين الشرفة غير مثبت', 'balcony', 700, 475, 'سلامة', true, 'open', 0),
    mk(6, 'إطار الباب مخدوش', 'master', 250, 320, 'نجارة', false, 'doing', 5),
  ];
};

type MatStatus = 'pending' | 'approved' | 'rejected' | 'delivered';
const matLabel: Record<MatStatus, string> = { pending: 'بانتظار الاعتماد', approved: 'معتمد', rejected: 'مرفوض', delivered: 'تم التوريد' };
const matTone: Record<MatStatus, Tone> = { pending: 'warn', approved: 'info', rejected: 'bad', delivered: 'ok' };
const units = ['كيس', 'طن', 'متر مربع', 'متر طولي', 'لفة', 'قطعة'];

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
}

const seedMaterials = (): Material[] => {
  const t = todayIso();
  return [
    { id: 'm1', code: 'ط-118', item: 'أسمنت مقاوم', qty: 200, unit: 'كيس', price: 18, activity: 'a5', needBy: addDays(t, 2), status: 'pending' },
    { id: 'm2', code: 'ط-117', item: 'حديد تسليح 16 مم', qty: 6, unit: 'طن', price: 2650, activity: 'a1', needBy: addDays(t, 5), status: 'pending' },
    { id: 'm3', code: 'ط-116', item: 'بلوك إسمنتي 20 سم', qty: 3000, unit: 'قطعة', price: 3, activity: 'a2', needBy: addDays(t, 1), status: 'approved' },
    { id: 'm4', code: 'ط-115', item: 'أنابيب كهرباء مرنة', qty: 40, unit: 'لفة', price: 55, activity: 'a3', needBy: addDays(t, -3), status: 'delivered' },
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

function SnagForm({ initialRoom, initialTitle = '', initialTrade = trades[0], onSave, onClose }: { initialRoom: string; initialTitle?: string; initialTrade?: string; onSave: (v: { title: string; room: string; trade: string; high: boolean }) => void; onClose: () => void }) {
  const [title, setTitle] = useState(initialTitle);
  const [room, setRoom] = useState(initialRoom);
  const [trade, setTrade] = useState(initialTrade);
  const [high, setHigh] = useState(false);
  const [error, setError] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 6) return setError('صف الملاحظة بستة أحرف على الأقل.');
    onSave({ title: title.trim(), room, trade, high });
  };
  return (
    <Dialog title="ملاحظة جديدة على المخطط" onClose={onClose}>
      <form onSubmit={submit} className={s.stack} noValidate>
        <label className={s.field}>
          <span>وصف الملاحظة</span>
          <input className={s.input} value={title} onChange={(e) => setTitle(e.target.value)} aria-invalid={!!error} />
          {error && <em className={x.error} role="alert">{error}</em>}
        </label>
        <div className={s.formGrid}>
          <label className={s.field}>
            <span>المكان</span>
            <select className={s.input} value={room} onChange={(e) => setRoom(e.target.value)}>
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
        <label className={x.check}>
          <input type="checkbox" checked={high} onChange={(e) => setHigh(e.target.checked)} />
          <span>أولوية عاجلة</span>
        </label>
        <div className={s.row}>
          <button type="submit" className={`${s.btn} ${s.btnPrimary}`}>ثبت الدبوس</button>
          <button type="button" className={s.btn} onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Dialog>
  );
}

type NewSnag = { title: string; room: string; trade: string; high: boolean };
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
    log: [{ id: uid(), date: todayIso(), text: 'سجلت الملاحظة.' }],
  };
};

/* ───────── التطبيق ───────── */
export default function Mawqi() {
  const { page, param, go, href } = useRoute('mawqi', pages, 'today');
  const [draft, setDraft] = usePersisted<Draft>('mawqi:draft', seedDraft);
  const [reports, setReports] = usePersisted<Report[]>('mawqi:reports', seedReports);
  const [activities, setActivities] = usePersisted<Activity[]>('mawqi:activities', seedActivities);
  const [snags, setSnags] = usePersisted<Snag[]>('mawqi:snags', seedSnags);
  const [materials, setMaterials] = usePersisted<Material[]>('mawqi:materials', seedMaterials);
  const [storedSafety, setSafety] = usePersisted<Safety>('mawqi:safety', seedSafety);
  const [toast, show] = useToast();
  // yesterday's checklist never carries over
  const safety: Safety = storedSafety.date === todayIso() ? storedSafety : { date: todayIso(), answers: {}, inspector: storedSafety.inspector, signed: false };

  const openSnags = snags.filter((q) => q.status !== 'closed').length;
  const pendingMats = materials.filter((m) => m.status === 'pending').length;
  const selected = page === 'snags' && param ? snags.find((q) => q.id === param) : undefined;
  const label = nav.find((n) => n.id === page)?.label ?? '';
  useTitle(`${selected ? `ملاحظة ${selected.n}` : label} — موقع`);
  const counts: Partial<Record<Page, number>> = { snags: openSnags, materials: pendingMats };

  return (
    <div className={x.theme}>
      <aside className={x.rail}>
        <div className={x.brand}>
          <span className={x.logo} aria-hidden="true"><Icon name="pin" size={20} /></span>
          <strong>موقع</strong>
        </div>
        <nav aria-label="أقسام التطبيق" className={x.nav}>
          {nav.map((n) => (
            <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={page === n.id}>
              <Icon name={n.icon} size={20} />
              <span>{n.label}</span>
              {!!counts[n.id] && <b className={s.num}>{counts[n.id]}</b>}
            </Link>
          ))}
        </nav>
      </aside>

      <div className={x.body}>
        <div className={x.hazard} aria-hidden="true" />
        <div className={x.project}>
          <div>
            <strong>{PROJECT}</strong>
            <span>حي النرجس، الرياض</span>
          </div>
          <div className={x.dates}>
            <span>{gDate(todayIso(), { weekday: 'long', day: 'numeric', month: 'long' })}</span>
            <span>{hijri(todayIso())}</span>
          </div>
        </div>

        <main key={page} className={x.main}>
          {page === 'today' && <Today draft={draft} setDraft={setDraft} reports={reports} setReports={setReports} snags={snags} materials={materials} activities={activities} safety={safety} show={show} go={go} href={href} />}
          {page === 'activities' && <Activities activities={activities} setActivities={setActivities} show={show} />}
          {page === 'snags' && <Snags snags={snags} setSnags={setSnags} param={param} go={go} href={href} show={show} />}
          {page === 'materials' && <Materials materials={materials} setMaterials={setMaterials} activities={activities} show={show} />}
          {page === 'safety' && <SafetyPage safety={safety} setSafety={setSafety} snags={snags} setSnags={setSnags} go={go} show={show} />}
        </main>
      </div>
      <Toast toast={toast} />
    </div>
  );
}

type Show = (text: string, tone?: 'ok' | 'err') => void;
type Setter<T> = (v: T | ((prev: T) => T)) => void;
type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;

/* ───────── تقرير اليوم ───────── */
function Today({ draft, setDraft, reports, setReports, snags, materials, activities, safety, show, go, href }: { draft: Draft; setDraft: Setter<Draft>; reports: Report[]; setReports: Setter<Report[]>; snags: Snag[]; materials: Material[]; activities: Activity[]; safety: Safety; show: Show; go: Go; href: Href }) {
  const [pending, run] = usePending();
  const [tried, setTried] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const workers = draft.labor.reduce((n, l) => n + l.count, 0);
  const machines = draft.equipment.filter((e) => e.state === 'working').length;
  const openSnags = snags.filter((q) => q.status !== 'closed').length;
  const late = activities.filter((a) => activityState(a).key === 'late').length;
  const waiting = materials.filter((m) => m.status === 'pending').length;
  const answered = Object.keys(safety.answers).length;
  const fails = Object.values(safety.answers).filter((v) => v === 'fail').length;
  const temp = Number(draft.temp);
  const wind = Number(draft.wind);
  const errors = {
    temp: draft.temp.trim() === '' || !(temp >= -5 && temp <= 60) ? 'أدخل درجة بين 5 تحت الصفر و60.' : '',
    wind: draft.wind.trim() === '' || !(wind >= 0 && wind <= 150) ? 'أدخل سرعة بين 0 و150.' : '',
    workers: workers === 0 ? 'سجل عاملاً واحداً على الأقل.' : '',
    safety: !safety.signed ? 'وقع قائمة السلامة قبل إرسال التقرير.' : '',
  };
  const blocked = Object.values(errors).some(Boolean);
  const sent = reports.some((r) => r.date === todayIso());
  const patch = (p: Partial<Draft>) => setDraft((d) => ({ ...d, ...p }));

  const submit = () => {
    setTried(true);
    if (blocked) return show('أكمل الحقول المطلوبة أولاً.', 'err');
    run(() => {
      const report: Report = { id: uid(), date: todayIso(), weather: draft.weather, temp, workers, machines, openSnags, safetyFails: fails, notes: draft.notes.trim() };
      setReports((list) => [report, ...list.filter((r) => r.date !== report.date)]);
      show('أرسل تقرير اليوم إلى مدير المشروع.');
    });
  };

  return (
    <>
      <header className={x.head}>
        <h1>تقرير الموقع اليومي</h1>
        <Tag t={sent ? 'ok' : 'warn'}>{sent ? 'أرسل اليوم' : 'مسودة'}</Tag>
      </header>
      <div className={x.split}>
        <div className={x.sheet}>
          <section className={x.block}>
            <h2>الطقس</h2>
            <div className={s.segmented} role="group" aria-label="حالة الطقس">
              {(Object.keys(weatherLabel) as Weather[]).map((w) => (
                <button key={w} type="button" aria-pressed={draft.weather === w} onClick={() => patch({ weather: w })}>{weatherLabel[w]}</button>
              ))}
            </div>
            <div className={s.formGrid}>
              <label className={s.field}>
                <span>الحرارة (مئوية)</span>
                <input className={s.input} type="text" inputMode="numeric" value={draft.temp} onChange={(e) => patch({ temp: latinDigits(e.target.value) })} aria-invalid={!!errors.temp} />
                {errors.temp && <em className={x.error}>{errors.temp}</em>}
              </label>
              <label className={s.field}>
                <span>سرعة الرياح (كم في الساعة)</span>
                <input className={s.input} type="text" inputMode="numeric" value={draft.wind} onChange={(e) => patch({ wind: latinDigits(e.target.value) })} aria-invalid={!!errors.wind} />
                {errors.wind && <em className={x.error}>{errors.wind}</em>}
              </label>
            </div>
            {wind >= 35 && <p className={x.warnNote} role="status">الرياح قوية: أوقف أعمال الرفع بالرافعة البرجية.</p>}
          </section>

          <section className={x.block}>
            <h2>العمالة حسب الحرفة</h2>
            <ul className={x.lines}>
              {draft.labor.map((l) => (
                <li key={l.id}>
                  <span>{l.trade}</span>
                  <Stepper label={l.trade} value={l.count} onChange={(count) => patch({ labor: draft.labor.map((q) => (q.id === l.id ? { ...q, count } : q)) })} />
                </li>
              ))}
            </ul>
            {tried && errors.workers && <em className={x.error}>{errors.workers}</em>}
          </section>

          <section className={x.block}>
            <h2>المعدات</h2>
            <ul className={x.lines}>
              {draft.equipment.map((e) => {
                const set = (p: Partial<typeof e>) => patch({ equipment: draft.equipment.map((q) => (q.id === e.id ? { ...q, ...p } : q)) });
                return (
                  <li key={e.id}>
                    <span>{e.name}</span>
                    <div className={x.equip}>
                      <select className={s.input} aria-label={`حالة ${e.name}`} value={e.state} onChange={(ev) => { const state = ev.target.value as EquipState; set({ state, hours: state === 'working' ? e.hours || 8 : 0 }); }}>
                        {(Object.keys(equipLabel) as EquipState[]).map((k) => <option key={k} value={k}>{equipLabel[k]}</option>)}
                      </select>
                      {e.state === 'working' && <Stepper label={`ساعات تشغيل ${e.name}`} value={e.hours} max={24} onChange={(hours) => set({ hours })} />}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className={x.block}>
            <h2>ملاحظات المشرف</h2>
            <label className={s.field}>
              <span>ما الذي أنجز أو تعطل اليوم؟</span>
              <textarea className={s.input} rows={3} maxLength={400} value={draft.notes} onChange={(e) => patch({ notes: e.target.value })} />
            </label>
          </section>
        </div>

        <aside className={x.ticket} aria-label="ملخص التقرير">
          <div className={x.hazard} aria-hidden="true" />
          <h2>ملخص اليوم</h2>
          <p className={x.big}><strong className={s.num}>{workers}</strong> عاملاً في الموقع</p>
          <dl>
            <div><dt>معدات تعمل</dt><dd><span className={s.num}>{machines}</span> من <span className={s.num}>{draft.equipment.length}</span></dd></div>
            <div><dt><Link to={href('activities')} go={() => go('activities')}>أعمال متأخرة</Link></dt><dd className={s.num}>{late}</dd></div>
            <div><dt><Link to={href('snags')} go={() => go('snags')}>ملاحظات مفتوحة</Link></dt><dd className={s.num}>{openSnags}</dd></div>
            <div><dt><Link to={href('materials')} go={() => go('materials')}>طلبات تنتظر الاعتماد</Link></dt><dd className={s.num}>{waiting}</dd></div>
            <div><dt><Link to={href('safety')} go={() => go('safety')}>فحص السلامة</Link></dt><dd>{safety.signed ? (fails ? `موقع مع ${arCount(fails, 'مخالفة واحدة', 'مخالفتين', 'مخالفات', 'مخالفة')}` : 'موقع بلا مخالفات') : <><span className={s.num}>{answered}</span> من <span className={s.num}>{checkCount}</span></>}</dd></div>
          </dl>
          {tried && blocked && <p className={x.error} role="alert">{errors.safety || errors.workers || errors.temp || errors.wind}</p>}
          <button type="button" className={`${s.btn} ${s.btnPrimary} ${x.wide}`} disabled={pending} onClick={submit}><Icon name="send" size={18} />{pending ? 'جارٍ الإرسال...' : sent ? 'حدث تقرير اليوم' : 'أرسل التقرير'}</button>
        </aside>
      </div>

      <section className={x.block}>
        <h2>التقارير السابقة</h2>
        {reports.length === 0 ? (
          <p className={s.empty}>لا توجد تقارير مرسلة بعد.</p>
        ) : (
          <ul className={x.history}>
            {reports.map((r) => (
              <li key={r.id}>
                <button type="button" aria-expanded={open === r.id} onClick={() => setOpen(open === r.id ? null : r.id)}>
                  <strong>{gDate(r.date, { weekday: 'long', day: 'numeric', month: 'long' })}</strong>
                  <span><span className={s.num}>{r.workers}</span> عاملاً، {weatherLabel[r.weather]}</span>
                  <Icon name="chevD" size={16} />
                </button>
                {open === r.id && (
                  <p>
                    الحرارة <span className={s.num}>{r.temp}</span> مئوية، المعدات العاملة <span className={s.num}>{r.machines}</span>، الملاحظات المفتوحة <span className={s.num}>{r.openSnags}</span>، مخالفات السلامة <span className={s.num}>{r.safetyFails}</span>.
                    <br />
                    {r.notes || 'بلا ملاحظات من المشرف.'}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

/* ───────── الأعمال مقابل الخطة ───────── */
function Activities({ activities, setActivities, show }: { activities: Activity[]; setActivities: Setter<Activity[]>; show: Show }) {
  const [filter, setFilter] = useState<'all' | 'late' | 'ontrack' | 'done' | 'next'>('all');
  const list = activities.filter((a) => filter === 'all' || activityState(a).key === filter);
  const avg = (fn: (a: Activity) => number) => Math.round(activities.reduce((n, a) => n + fn(a), 0) / activities.length);
  const actual = avg((a) => a.actual);
  const plan = avg(planned);
  return (
    <>
      <header className={x.head}>
        <h1>الأعمال مقابل الخطة</h1>
        <p>الإنجاز العام <span className={s.num}>{actual}%</span> والمخطط حتى اليوم <span className={s.num}>{plan}%</span></p>
      </header>
      <div className={s.segmented} role="group" aria-label="تصفية الأعمال">
        {([['all', 'الكل'], ['late', 'متأخر'], ['ontrack', 'على المسار'], ['done', 'مكتمل'], ['next', 'لم يبدأ']] as const).map(([k, t]) => (
          <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}>{t}</button>
        ))}
      </div>
      {list.length === 0 ? (
        <div className={s.empty}>
          <p>لا توجد أعمال بهذه الحالة.</p>
          <button type="button" className={s.btn} onClick={() => setFilter('all')}>اعرض كل الأعمال</button>
        </div>
      ) : (
        <ul className={x.acts}>
          {list.map((a) => {
            const state = activityState(a);
            const p = planned(a);
            const left = daysBetween(todayIso(), a.end);
            return (
              <li key={a.id}>
                <div className={x.actHead}>
                  <div>
                    <h2>{a.name}</h2>
                    <p>{a.zone}، من {gDate(a.start)} إلى {gDate(a.end)}</p>
                  </div>
                  <Tag t={state.t}>{state.label}</Tag>
                </div>
                <div className={x.track} role="img" aria-label={`الفعلي ${a.actual} بالمئة والمخطط ${p} بالمئة`}>
                  <i className={state.key === 'late' ? x.fillLate : x.fill} style={{ width: `${a.actual}%` }} />
                  <em style={{ insetInlineStart: `${p}%` }} />
                </div>
                <div className={x.actFoot}>
                  <span>الفعلي <b className={s.num}>{a.actual}%</b> المخطط <b className={s.num}>{p}%</b></span>
                  <span>{a.actual >= 100 ? 'انتهى العمل' : left < 0 ? <>تجاوز الموعد بعدد أيام <b className={s.num}>{-left}</b></> : <>الأيام المتبقية <b className={s.num}>{left}</b></>}</span>
                </div>
                <label className={x.slider}>
                  <span>حدث نسبة الإنجاز</span>
                  <input type="range" min={0} max={100} step={5} value={a.actual} onChange={(e) => { const v = Number(e.target.value); setActivities((q) => q.map((i) => (i.id === a.id ? { ...i, actual: v } : i))); if (v === 100) show(`اكتمل ${a.name}.`); }} />
                </label>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

/* ───────── الملاحظات على المخطط ───────── */
function Snags({ snags, setSnags, param, go, href, show }: { snags: Snag[]; setSnags: Setter<Snag[]>; param: string; go: Go; href: Href; show: Show }) {
  const [filter, setFilter] = useState<SnagStatus | 'all'>('all');
  const [query, setQuery] = useState('');
  const [placing, setPlacing] = useState(false);
  const [form, setForm] = useState<{ room: string; at?: { x: number; y: number } } | null>(null);
  const selected = snags.find((q) => q.id === param);
  const list = snags.filter((q) => (filter === 'all' || q.status === filter) && `${q.title} ${roomName(q.room)} ${q.trade}`.includes(query.trim()));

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

  const save = (v: NewSnag) => {
    const at = form?.at && v.room === form.room ? form.at : undefined;
    const snag = buildSnag(snags, v, at);
    setSnags((q) => [...q, snag]);
    setForm(null);
    setFilter('all');
    setQuery('');
    show(`ثبتت الملاحظة ${snag.n} على المخطط.`);
    go('snags', snag.id);
  };

  return (
    <>
      <header className={x.head}>
        <div>
          <h1>ملاحظات الاستلام</h1>
          <p>{BLOCK}</p>
        </div>
        <div className={s.row}>
          <button type="button" className={s.btn} aria-pressed={placing} onClick={() => setPlacing((v) => !v)}><Icon name={placing ? 'x' : 'pin'} size={18} />{placing ? 'ألغ التثبيت' : 'ثبت على المخطط'}</button>
          <button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={() => setForm({ room: rooms[0].id })}><Icon name="plus" size={18} />ملاحظة جديدة</button>
        </div>
      </header>

      <div className={s.segmented} role="group" aria-label="تصفية الملاحظات">
        {(['all', 'open', 'doing', 'closed'] as const).map((k) => (
          <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}>
            {k === 'all' ? 'الكل' : statusLabel[k]} <span className={s.num}>{k === 'all' ? snags.length : snags.filter((q) => q.status === k).length}</span>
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
              <SnagDetail key={selected.id} snag={selected} setSnags={setSnags} go={go} href={href} show={show} />
            ) : (
              <div className={s.empty}>
                <p>لم نعثر على هذه الملاحظة، ربما حذفت.</p>
                <Link to={href('snags')} go={() => go('snags')} className={s.btn}>عد إلى القائمة</Link>
              </div>
            )
          ) : (
            <>
              <label className={s.field}>
                <span>ابحث بالوصف أو المكان أو التخصص</span>
                <input className={s.input} type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
              </label>
              {list.length === 0 ? (
                <div className={s.empty}>
                  <p>لا توجد ملاحظات مطابقة.</p>
                  <button type="button" className={s.btn} onClick={() => { setQuery(''); setFilter('all'); }}>امسح البحث والتصفية</button>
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
                        <Tag t={statusTone[q.status]}>{statusLabel[q.status]}</Tag>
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

function SnagDetail({ snag, setSnags, go, href, show }: { snag: Snag; setSnags: Setter<Snag[]>; go: Go; href: Href; show: Show }) {
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState(false);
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
        <Tag t={statusTone[snag.status]}>{statusLabel[snag.status]}</Tag>
        {snag.high && <Tag t="bad">عاجلة</Tag>}
        {overdue && <Tag t="warn">تجاوزت الموعد</Tag>}
      </div>
      <p>{roomName(snag.room)}، {snag.trade}، مطلوب إغلاقها في {gDate(snag.due)}</p>
      <div className={s.segmented} role="group" aria-label="حالة الملاحظة">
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
          <button type="submit" className={s.btn}>أضف التعليق</button>
          <button type="button" className={`${s.btn} ${s.btnDanger}`} onClick={() => setConfirming(true)}><Icon name="trash" size={16} />احذف</button>
        </div>
      </form>
      {confirming && (
        <Dialog title="حذف الملاحظة" onClose={() => setConfirming(false)}>
          <p>ستزال الملاحظة <span className={s.num}>{snag.n}</span> ودبوسها من المخطط. لا يمكن التراجع.</p>
          <div className={s.row}>
            <button type="button" className={`${s.btn} ${s.btnDanger}`} onClick={() => { setSnags((q) => q.filter((i) => i.id !== snag.id)); show('حذفت الملاحظة.'); go('snags'); }}>احذف الملاحظة</button>
            <button type="button" className={s.btn} onClick={() => setConfirming(false)}>تراجع</button>
          </div>
        </Dialog>
      )}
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
    setMaterials((q) => q.map((m) => (m.id === id ? { ...m, status, reason } : m)));
    show(message);
  };
  return (
    <>
      <header className={x.head}>
        <div>
          <h1>طلبات المواد</h1>
          <p>قيمة المعتمد قبل الضريبة <span className={s.num}>{sar(committed)}</span>، ومع ضريبة 15% <span className={s.num}>{sar(committed * 1.15)}</span></p>
        </div>
        <button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={() => setAdding(true)}><Icon name="plus" size={18} />طلب جديد</button>
      </header>
      <div className={s.segmented} role="group" aria-label="تصفية الطلبات">
        {(['all', 'pending', 'approved', 'delivered', 'rejected'] as const).map((k) => (
          <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}>{k === 'all' ? 'الكل' : matLabel[k]}</button>
        ))}
      </div>
      {list.length === 0 ? (
        <div className={s.empty}>
          <p>لا توجد طلبات في هذه الحالة.</p>
          <button type="button" className={s.btn} onClick={() => setFilter('all')}>اعرض كل الطلبات</button>
        </div>
      ) : (
        <ul className={x.mats}>
          {list.map((m) => (
            <li key={m.id}>
              <span className={x.code}>{m.code}</span>
              <div className={x.matMain}>
                <h2>{m.item}</h2>
                <p><span className={s.num}>{m.qty.toLocaleString('en-US')}</span> {m.unit}، لأعمال {activities.find((a) => a.id === m.activity)?.name}</p>
                <p>مطلوب في {gDate(m.needBy)}، القيمة <span className={s.num}>{sar(m.qty * m.price)}</span></p>
                {m.reason && <p className={x.error}>سبب الرفض: {m.reason}</p>}
              </div>
              <div className={x.matSide}>
                <Tag t={matTone[m.status]}>{matLabel[m.status]}</Tag>
                <div className={s.row}>
                  {m.status === 'pending' && (
                    <>
                      <button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={() => set(m.id, 'approved', `اعتمد الطلب ${m.code}.`)}>اعتمد</button>
                      <button type="button" className={s.btn} onClick={() => setRejecting(m)}>ارفض</button>
                    </>
                  )}
                  {m.status === 'approved' && <button type="button" className={s.btn} onClick={() => set(m.id, 'delivered', `سجل توريد الطلب ${m.code}.`)}>سجل التوريد</button>}
                  {m.status === 'rejected' && <button type="button" className={s.btn} onClick={() => set(m.id, 'pending', `أعيد رفع الطلب ${m.code}.`)}>أعد رفعه</button>}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      {adding && (
        <MaterialForm
          activities={activities}
          onClose={() => setAdding(false)}
          onSave={(v) => {
            const next = materials.reduce((n, m) => Math.max(n, Number(m.code.split('-')[1]) || 0), 0) + 1;
            setMaterials((q) => [{ ...v, id: uid(), code: `ط-${next}`, status: 'pending' }, ...q]);
            setAdding(false);
            setFilter('all');
            show('رفع الطلب للاعتماد.');
          }}
        />
      )}
      {rejecting && <RejectDialog material={rejecting} onClose={() => setRejecting(null)} onReject={(reason) => { set(rejecting.id, 'rejected', `رفض الطلب ${rejecting.code}.`, reason); setRejecting(null); }} />}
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
          <button type="submit" className={`${s.btn} ${s.btnDanger}`}>ارفض الطلب</button>
          <button type="button" className={s.btn} onClick={onClose}>تراجع</button>
        </div>
      </form>
    </Dialog>
  );
}

function MaterialForm({ activities, onClose, onSave }: { activities: Activity[]; onClose: () => void; onSave: (v: Omit<Material, 'id' | 'code' | 'status' | 'reason'>) => void }) {
  const [f, setF] = useState({ item: '', qty: '', unit: units[0], price: '', activity: activities[0]?.id ?? '', needBy: addDays(todayIso(), 3) });
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const errors = {
    item: f.item.trim().length < 3 ? 'اكتب اسم المادة.' : '',
    qty: !(Number(f.qty) > 0) ? 'أدخل كمية أكبر من صفر.' : '',
    price: !(Number(f.price) > 0) ? 'أدخل سعر الوحدة.' : '',
    needBy: !f.needBy || f.needBy < todayIso() ? 'اختر تاريخاً من اليوم فصاعداً.' : '',
  };
  const field = (key: 'item' | 'qty' | 'price' | 'needBy', title: string, type: string) => (
    <label className={s.field}>
      <span>{title}</span>
      <input className={s.input} type={type} min={type === 'number' ? 0 : undefined} value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })} aria-invalid={tried && !!errors[key]} />
      {tried && errors[key] && <em className={x.error}>{errors[key]}</em>}
    </label>
  );
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (Object.values(errors).some(Boolean)) return;
    run(() => onSave({ item: f.item.trim(), qty: Number(f.qty), unit: f.unit, price: Number(f.price), activity: f.activity, needBy: f.needBy }));
  };
  return (
    <Dialog title="طلب مواد جديد" onClose={onClose}>
      <form onSubmit={submit} className={s.stack} noValidate>
        {field('item', 'المادة', 'text')}
        <div className={s.formGrid}>
          {field('qty', 'الكمية', 'number')}
          <label className={s.field}>
            <span>الوحدة</span>
            <select className={s.input} value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })}>
              {units.map((u) => <option key={u}>{u}</option>)}
            </select>
          </label>
          {field('price', 'سعر الوحدة (ر.س)', 'number')}
          {field('needBy', 'مطلوب في', 'date')}
        </div>
        <label className={s.field}>
          <span>النشاط</span>
          <select className={s.input} value={f.activity} onChange={(e) => setF({ ...f, activity: e.target.value })}>
            {activities.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </label>
        <div className={s.row}>
          <button type="submit" className={`${s.btn} ${s.btnPrimary}`} disabled={pending}>{pending ? 'جارٍ الرفع...' : 'ارفع الطلب'}</button>
          <button type="button" className={s.btn} onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Dialog>
  );
}

/* ───────── السلامة ───────── */
function SafetyPage({ safety, setSafety, snags, setSnags, go, show }: { safety: Safety; setSafety: Setter<Safety>; snags: Snag[]; setSnags: Setter<Snag[]>; go: Go; show: Show }) {
  const [error, setError] = useState('');
  const [report, setReport] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);
  const answered = Object.keys(safety.answers).length;
  const answer = (id: string, v: 'ok' | 'fail') => setSafety({ ...safety, answers: { ...safety.answers, [id]: v }, signed: false });
  const sign = (e: FormEvent) => {
    e.preventDefault();
    if (answered < checkCount) return setError('أجب عن كل البنود قبل التوقيع.');
    if (safety.inspector.trim().length < 3) return setError('اكتب اسم مسؤول السلامة.');
    setError('');
    setSafety({ ...safety, signed: true });
    show('وقعت قائمة السلامة لليوم.');
  };
  return (
    <>
      <header className={x.head}>
        <div>
          <h1>فحص السلامة اليومي</h1>
          <p>أجيب عن <span className={s.num}>{answered}</span> من <span className={s.num}>{checkCount}</span> بنود</p>
        </div>
        <button type="button" className={s.btn} disabled={answered === 0} onClick={() => setResetting(true)}>ابدأ الفحص من جديد</button>
      </header>
      <Bar value={(answered / checkCount) * 100} color="#ffb300" />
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
                  snags.some((q) => q.title === text && q.status !== 'closed') ? (
                    <button type="button" className={x.linkBtn} onClick={() => go('snags', snags.find((q) => q.title === text && q.status !== 'closed')?.id)}>لهذه المخالفة ملاحظة مفتوحة، اعرضها</button>
                  ) : (
                    <button type="button" className={x.linkBtn} onClick={() => setReport(text)}>سجلها ملاحظة على المخطط</button>
                  )
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
      <form onSubmit={sign} className={x.sign} noValidate>
        {safety.signed ? (
          <p role="status"><Icon name="shield" size={20} /> وقع الفحص باسم {safety.inspector}. أي تعديل يلغي التوقيع.</p>
        ) : (
          <>
            <label className={s.field}>
              <span>اسم مسؤول السلامة</span>
              <input className={s.input} value={safety.inspector} placeholder="مثال: فهد العتيبي" onChange={(e) => setSafety({ ...safety, inspector: e.target.value })} />
            </label>
            <button type="submit" className={`${s.btn} ${s.btnPrimary}`}>وقع الفحص</button>
            {error && <em className={x.error} role="alert">{error}</em>}
          </>
        )}
      </form>
      {report !== null && (
        <SnagForm
          initialRoom="balcony"
          initialTitle={report}
          initialTrade="سلامة"
          onClose={() => setReport(null)}
          onSave={(v) => {
            const snag = buildSnag(snags, v);
            setSnags((q) => [...q, snag]);
            setReport(null);
            show(`أضيفت الملاحظة ${snag.n} على المخطط.`);
          }}
        />
      )}
      {resetting && (
        <Dialog title="بدء فحص جديد" onClose={() => setResetting(false)}>
          <p>ستمسح إجابات اليوم وتوقيعها.</p>
          <div className={s.row}>
            <button type="button" className={`${s.btn} ${s.btnDanger}`} onClick={() => { setSafety({ ...safety, answers: {}, signed: false }); setResetting(false); setError(''); }}>امسح الإجابات</button>
            <button type="button" className={s.btn} onClick={() => setResetting(false)}>تراجع</button>
          </div>
        </Dialog>
      )}
    </>
  );
}
