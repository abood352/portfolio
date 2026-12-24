import '@fontsource/noto-kufi-arabic/600.css';
import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import { useEffect, useState, type FormEvent } from 'react';
import x from './satha.module.css';
import { arCount, gDate, sar, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast } from '../ui';

const PAGES = ['home', 'request', 'trip', 'history', 'vehicles'] as const;
type Page = (typeof PAGES)[number];
type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;
type Notify = (text: string, tone?: 'ok' | 'err') => void;

/* ───────── services ───────── */
type ProblemId = 'tow' | 'battery' | 'tire' | 'fuel' | 'lockout';

interface Problem {
  id: ProblemId;
  name: string;
  hint: string;
  base: number;
  /** labels of the on-site job steps, in order */
  work: string[];
  optionLabel: string;
  options: { id: string; label: string; extra: number }[];
}

const PROBLEMS: Problem[] = [
  {
    id: 'tow',
    name: 'سحب بالسطحة',
    hint: 'ما تتحرك / حادث',
    base: 120,
    work: ['فحص السيارة وتصويرها', 'تحميلها على السطحة وتثبيتها'],
    optionLabel: 'حالة العجلات',
    options: [{ id: 'rolls', label: 'العجلات تدور', extra: 0 }, { id: 'stuck', label: 'عجلة مقفلة أو مكسورة', extra: 40 }],
  },
  {
    id: 'battery',
    name: 'بطارية فارغة',
    hint: 'ما تشتغل',
    base: 70,
    work: ['قياس جهد البطارية', 'تشغيل المحرك بالكابلات', 'التأكد من شحن الدينمو'],
    optionLabel: 'المطلوب',
    options: [{ id: 'jump', label: 'تشغيل فقط', extra: 0 }, { id: 'swap', label: 'تبديل ببطارية جديدة', extra: 280 }],
  },
  {
    id: 'tire',
    name: 'إطار مثقوب',
    hint: 'بنشر',
    base: 60,
    work: ['رفع السيارة بأمان', 'تبديل الإطار أو رقعه', 'ضبط ضغط الهواء'],
    optionLabel: 'الإطار الاحتياطي',
    options: [{ id: 'spare', label: 'عندي احتياطي', extra: 0 }, { id: 'patch', label: 'ما عندي، أصلح المثقوب', extra: 35 }],
  },
  {
    id: 'fuel',
    name: 'نفد الوقود',
    hint: 'خلص البنزين',
    base: 45,
    work: ['التأكد من نوع الوقود', 'تعبئة السيارة وتشغيلها'],
    optionLabel: 'الكمية (بنزين 91)',
    options: [{ id: '10', label: '10 لترات', extra: 22 }, { id: '20', label: '20 لتراً', extra: 44 }],
  },
  {
    id: 'lockout',
    name: 'المفتاح داخل السيارة',
    hint: 'المفتاح جوّا',
    base: 90,
    work: ['التحقق من ملكية السيارة', 'فتح الباب بأدوات مخصصة'],
    optionLabel: 'هل بالداخل طفل أو حيوان؟',
    options: [{ id: 'no', label: 'لا', extra: 0 }, { id: 'yes', label: 'نعم، الأمر عاجل', extra: 0 }],
  },
];

const problemBy = (id: string) => PROBLEMS.find((p) => p.id === id);

/* ───────── map ───────── */
interface Spot {
  id: string;
  name: string;
  detail: string;
  x: number;
  y: number;
}

const SPOTS: Spot[] = [
  { id: 'yasmin', name: 'حي الياسمين', detail: 'أمام مسجد الحي، بجانب الرصيف الأيمن', x: 140, y: 56 },
  { id: 'nakheel', name: 'حي النخيل', detail: 'مواقف المركز التجاري', x: 60, y: 124 },
  { id: 'ring', name: 'الطريق الدائري الشمالي', detail: 'كتف الطريق بعد المخرج 6', x: 230, y: 56 },
  { id: 'malqa', name: 'حي الملقا', detail: 'شارع فرعي خلف المدرسة', x: 140, y: 192 },
  { id: 'rawda', name: 'حي الروضة', detail: 'مواقف الحديقة', x: 310, y: 124 },
];

const DESTS: Spot[] = [
  { id: 'shop-road', name: 'ورشة أبو فيصل للميكانيكا', detail: 'المنطقة الصناعية الثانية', x: 310, y: 192 },
  { id: 'shop-axle', name: 'مركز الفحيص لكهرباء السيارات، الصناعية الثانية، بوابة 3', detail: 'كهرباء وبطاريات', x: 60, y: 192 },
  { id: 'home', name: 'منزلي', detail: 'حي الورود، شارع 12', x: 230, y: 124 },
];

const spotBy = (id: string) => SPOTS.find((p) => p.id === id) ?? SPOTS[0];
const destBy = (id: string) => DESTS.find((p) => p.id === id);

type Pt = { x: number; y: number };

/** streets form a grid, so a route is one turn: along the road first, then across */
const routeOf = (a: Pt, b: Pt): Pt[] => [a, { x: b.x, y: a.y }, b];
const depotFor = (to: Pt): Pt => (to.x > 180 ? { x: 60, y: 192 } : { x: 310, y: 56 });
const lengthOf = (pts: Pt[]) => pts.slice(1).reduce((n, p, i) => n + Math.abs(p.x - pts[i].x) + Math.abs(p.y - pts[i].y), 0);
const kmOf = (a: Pt, b: Pt) => Math.max(2, Math.round(lengthOf(routeOf(a, b)) / 18));

function pointAt(pts: Pt[], t: number): Pt {
  let left = lengthOf(pts) * Math.min(1, Math.max(0, t));
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const len = Math.abs(b.x - a.x) + Math.abs(b.y - a.y);
    if (left <= len && len > 0) return { x: a.x + ((b.x - a.x) * left) / len, y: a.y + ((b.y - a.y) * left) / len };
    left -= len;
  }
  return pts[pts.length - 1];
}

const lineOf = (pts: Pt[]) => pts.map((p) => `${p.x},${p.y}`).join(' ');

/* ───────── data ───────── */
interface Vehicle {
  id: string;
  make: string;
  year: number;
  color: string;
  plate: string;
  main: boolean;
}

interface Price {
  base: number;
  extra: number;
  distance: number;
  vat: number;
  total: number;
}

interface Job {
  id: string;
  problem: ProblemId;
  option: string;
  vehicle: string;
  from: string;
  to: string;
  note: string;
  price: Price;
  pay: Pay;
  /** shared map link or free-text location */
  loc: string;
  tick: number;
  paused: boolean;
}

interface Record_ {
  id: string;
  date: string;
  problem: ProblemId;
  vehicle: string;
  from: string;
  to: string;
  provider: string;
  total: number;
  status: 'done' | 'cancelled';
  stars: number;
  tags: string[];
  option: string;
  note: string;
  loc: string;
  pay: Pay;
  /** absent on cancelled requests: only the fee in `total` applies */
  price?: Price;
}

type Pay = 'mada' | 'cash';
const PAY_LABEL: Record<Pay, string> = { mada: 'مدى', cash: 'نقداً' };

const SEED_VEHICLES: Vehicle[] = [
  { id: 'v1', make: 'كامري', year: 2019, color: 'أبيض', plate: 'ر ح ل 4821', main: true },
  { id: 'v2', make: 'باترول', year: 2014, color: 'رمادي', plate: 'ن ص ق 1175', main: false },
];

/** request number: ST-yymmdd-nnn */
const orderId = (date: string, n: number) => `ST-${date.slice(2).replace(/-/g, '')}-${n}`;

const CAMRY = 'كامري، ر ح ل 4821';
const PATROL = 'باترول، ن ص ق 1175';

type SeedRow = [days: number, n: number, problem: ProblemId, option: string, km: number, vehicle: string, from: string, to: string, provider: string, fee: number | null, stars: number, pay: Pay, note: string];

const SEED_ROWS: SeedRow[] = [
  [3, 417, 'battery', 'jump', 0, CAMRY, 'yasmin', '', 'ماجد العتيبي', null, 5, 'mada', 'السيارة في القبو'],
  [19, 283, 'tow', 'rolls', 12, PATROL, 'ring', 'shop-road', 'عبدالرحمن بن سليمان المطيري', null, 4, 'cash', ''],
  [26, 952, 'tire', 'spare', 0, CAMRY, 'nakheel', '', 'سالم الدوسري', 25, 0, 'mada', ''],
  [58, 136, 'battery', 'swap', 0, PATROL, 'malqa', '', 'ماجد العتيبي', null, 5, 'mada', ''],
  [71, 604, 'fuel', '10', 0, CAMRY, 'rawda', '', 'ناصر القحطاني', null, 0, 'cash', ''],
  [133, 748, 'lockout', 'no', 0, CAMRY, 'nakheel', '', '', 0, 0, 'mada', ''],
  [204, 371, 'tire', 'patch', 0, PATROL, 'rawda', '', 'سالم الدوسري', null, 4, 'cash', 'الكفر الخلفي اليمين'],
  [236, 519, 'fuel', '20', 0, PATROL, 'ring', '', 'ناصر القحطاني', null, 0, 'mada', ''],
  [287, 862, 'lockout', 'no', 0, CAMRY, 'malqa', '', 'تركي الحربي', 25, 0, 'cash', ''],
];

const seedHistory = (): Record_[] =>
  SEED_ROWS.map(([days, n, problem, option, km, vehicle, from, to, provider, fee, stars, pay, note]) => {
    const date = addDays(todayIso(), -days);
    const price = fee === null ? priceKm(problemBy(problem)!, option, km) : undefined;
    return { id: orderId(date, n), date, problem, option, vehicle, from: spotBy(from).name, to: destBy(to)?.name ?? '', provider, total: price?.total ?? fee ?? 0, price, status: price ? 'done' : 'cancelled', stars, tags: [], pay, note, loc: '' };
  });

const isSeededRecord = (r: Record_) =>
  SEED_ROWS.some(([, n, problem, , , , from]) => r.id.endsWith(`-${n}`) && r.problem === problem && r.from === spotBy(from).name);

const PROVIDERS: Record<ProblemId, { name: string; truck: string; rating: string; jobs: number; phone: string }> = {
  tow: { name: 'عبدالرحمن بن سليمان المطيري', truck: 'سطحة هيدروليك، ب د ن 3302', rating: '4.6', jobs: 1143, phone: '055 ••• 4182' },
  battery: { name: 'ماجد العتيبي', truck: 'فان خدمة، س ك م 7741', rating: '4.3', jobs: 638, phone: '055 ••• 7306' },
  tire: { name: 'سالم الدوسري', truck: 'ورشة متنقلة، ل و ط 2216', rating: '4.7', jobs: 87, phone: '055 ••• 2951' },
  fuel: { name: 'ناصر القحطاني', truck: 'مركبة إمداد، ه م ر 9054', rating: '4.4', jobs: 296, phone: '055 ••• 6048' },
  lockout: { name: 'تركي الحربي', truck: 'فان خدمة، ع ى د 6120', rating: '', jobs: 9, phone: '055 ••• 8813' },
};

const RATE_TAGS = ['وصل بسرعة', 'تعامل محترم', 'شرح لي المشكلة', 'السيارة سليمة', 'السعر كما ظهر'];

const PER_KM = 6;
function priceKm(p: Problem, option: string, km: number): Price {
  const extra = p.options.find((o) => o.id === option)?.extra ?? 0;
  const distance = p.id === 'tow' ? km * PER_KM : 0;
  const sub = p.base + extra + distance;
  const vat = Math.round(sub * 15) / 100;
  return { base: p.base, extra, distance, vat, total: sub + vat };
}
const priceOf = (p: Problem, option: string, from: Spot, to: Spot | undefined) => priceKm(p, option, to ? kmOf(from, to) : 0);

const money = (n: number) => sar(n, 2);
/** Arabic-Indic and Persian digits to Latin */
const latin = (v: string) => v.replace(/[٠-٩۰-۹]/g, (d) => String(d.charCodeAt(0) & 0xf));

function copyText(text: string, notify: Notify) {
  const fail = () => notify('تعذّر النسخ', 'err');
  if (!navigator.clipboard) return fail();
  navigator.clipboard.writeText(text).then(() => notify('تم النسخ'), fail);
}

interface ShareInfo {
  problem: ProblemId;
  option: string;
  vehicle: string;
  from: string;
  loc: string;
  to: string;
  note: string;
  total: number;
}

function shareText(i: ShareInfo) {
  const p = problemBy(i.problem) ?? PROBLEMS[0];
  return [
    `المشكلة: ${p.name} (${p.options.find((o) => o.id === i.option)?.label ?? ''})`,
    i.vehicle && `السيارة: ${i.vehicle}`,
    `الموقع: ${i.from}`,
    i.loc && `موقعي: ${i.loc}`,
    i.to && `الوجهة: ${i.to}`,
    i.note && `ملاحظة: ${i.note}`,
    `السعر التقديري: ${money(i.total)}`,
  ].filter(Boolean).join('\n');
}

function Share({ text, notify }: { text: string; notify: Notify }) {
  return (
    <div className={x.share}>
      <a className={x.btn} href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">أرسل الموقع واتساب</a>
      <button type="button" className={x.linkBtn} onClick={() => copyText(text, notify)}>انسخ الرسالة</button>
    </div>
  );
}

/* ───────── simulation: one tick per second ───────── */
const SEARCH = 4;
const APPROACH = 20;
const PER_STEP = 5;
const HAUL = 16;

type Phase = 'search' | 'coming' | 'work' | 'haul' | 'done';

function progressOf(job: Job) {
  const p = problemBy(job.problem) ?? PROBLEMS[0];
  const workStart = SEARCH + APPROACH;
  const workEnd = workStart + p.work.length * PER_STEP;
  const end = workEnd + (job.problem === 'tow' ? HAUL : 0);
  const phase: Phase = job.tick >= end ? 'done' : job.tick >= workEnd ? 'haul' : job.tick >= workStart ? 'work' : job.tick >= SEARCH ? 'coming' : 'search';
  const labels = ['تأكيد الطلب', 'الفني في الطريق', ...p.work, ...(job.problem === 'tow' ? ['النقل إلى الوجهة'] : []), 'اكتملت الخدمة'];
  let step = 0;
  if (phase === 'coming') step = 1;
  else if (phase === 'work') step = 2 + Math.floor((job.tick - workStart) / PER_STEP);
  else if (phase === 'haul') step = 2 + p.work.length;
  else if (phase === 'done') step = labels.length;
  /* one simulated second of driving reads as half a minute on the road */
  const secondsLeft = phase === 'coming' || phase === 'search' ? workStart - Math.max(SEARCH, job.tick) : phase === 'haul' ? end - job.tick : 0;
  return { phase, labels, step, end, eta: Math.ceil(secondsLeft / 2), approach: (job.tick - SEARCH) / APPROACH, haul: (job.tick - workEnd) / HAUL };
}

const feeFor = (phase: Phase) => (phase === 'search' ? 0 : phase === 'coming' ? 25 : 40);
const minutes = (n: number) => arCount(n, 'دقيقة واحدة', 'دقيقتين', 'دقائق', 'دقيقة');

/* ───────── number plate ───────── */
const PLATE_LATIN: Record<string, string> = { 'أ': 'A', 'ا': 'A', 'ب': 'B', 'ح': 'J', 'د': 'D', 'ر': 'R', 'س': 'S', 'ص': 'X', 'ط': 'T', 'ع': 'E', 'ق': 'G', 'ك': 'K', 'ل': 'L', 'م': 'Z', 'ن': 'N', 'ه': 'H', 'و': 'U', 'ى': 'V', 'ي': 'V' };
const arabicDigits = (v: string) => v.replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);

function Plate({ value }: { value: string }) {
  const digits = value.replace(/\D/g, '');
  const letters = [...value.replace(/[\d\s]/g, '')];
  return (
    <span className={x.plate} role="img" aria-label={`لوحة ${value}`}>
      <span className={x.plateCell}><b>{arabicDigits(digits)}</b><b>{digits}</b></span>
      <span className={x.plateLetters}>
        {letters.map((l, i) => (<span key={i} className={x.plateCell}><b>{l}</b><b>{PLATE_LATIN[l] ?? ''}</b></span>))}
      </span>
      <span className={x.plateKsa}>KSA</span>
    </span>
  );
}

/** stored vehicle text is "model، plate" */
function CarRef({ value }: { value: string }) {
  const cut = value.lastIndexOf('، ');
  const name = cut < 0 ? value : value.slice(0, cut);
  const plate = cut < 0 ? '' : value.slice(cut + 2);
  return <span className={x.carRef}><span>{name}</span>{plate && <Plate value={plate} />}</span>;
}

/* ───────── artwork ───────── */
function RoadMap({ from, to, truck, hauling }: { from: Spot; to?: Spot; truck?: Pt; hauling?: boolean }) {
  const approach = truck && !hauling ? routeOf(depotFor(from), from) : null;
  const tow = to ? routeOf(from, to) : null;
  return (
    <div className={x.map}>
      <svg viewBox="0 0 360 240" role="img" aria-label={`خريطة توضيحية: موقعك ${from.name}${to ? `، الوجهة ${to.name}` : ''}`}>
        <rect width="360" height="240" className={x.ground} />
        {[56, 124, 192].map((y) => (<line key={y} x1="0" x2="360" y1={y} y2={y} className={x.road} />))}
        {[60, 140, 230, 310].map((vx) => (<line key={vx} y1="0" y2="240" x1={vx} x2={vx} className={x.road} />))}
        {tow && <polyline points={lineOf(tow)} className={x.towRoute} />}
        {approach && <polyline points={lineOf(approach)} className={x.route} />}
        {to && <rect x={to.x - 7} y={to.y - 7} width="14" height="14" className={x.destPin} />}
        <g transform={`translate(${from.x} ${from.y})`}><path d="M0 -13L12 8H-12Z" className={x.carPin} /></g>
        {truck && (
          <g className={x.truck} style={{ transform: `translate(${truck.x}px, ${truck.y}px)` }}>
            <circle r="13" className={x.truckBack} />
            <path d="M-9 3h11v-8h-11zM2 -2h4l3 3v2H2zM-6 5.5a1.6 1.6 0 1 0 .1 0M5 5.5a1.6 1.6 0 1 0 .1 0" className={x.truckLine} />
          </g>
        )}
      </svg>
    </div>
  );
}

function Stars({ value, onPick }: { value: number; onPick: (n: number) => void }) {
  return (
    <div className={x.stars} role="group" aria-label="التقييم من 5">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" aria-pressed={value >= n} aria-label={`${n} من 5`} onClick={() => onPick(n)}><Icon name="star" size={28} /></button>
      ))}
    </div>
  );
}

function Crumbs({ to, go, label, here }: { to: string; go: () => void; label: string; here: string }) {
  return (
    <nav className={x.crumbs} aria-label="مسار الصفحة">
      <Link to={to} go={go} className={x.textLink}>{label}</Link>
      <span aria-hidden="true">/</span>
      <bdi aria-current="page">{here}</bdi>
    </nav>
  );
}

function Missing({ what, to, go, label }: { what: string; to: string; go: () => void; label: string }) {
  return (
    <div className={x.page}>
      <h1>{what}</h1>
      <p className={x.help}>ربما حُذف أو أن الرابط غير صحيح.</p>
      <Link to={to} go={go} className={x.textLink}>{label}</Link>
    </div>
  );
}

/* ───────── home ───────── */
function Home({ job, vehicle, href, go }: { job: Job | null; vehicle?: Vehicle; href: Href; go: Go }) {
  const live = job ? progressOf(job) : null;
  return (
    <div className={x.page}>
      {job && live && (
        <p className={x.notice}>
          طلبك الحالي: {problemBy(job.problem)?.name}، {live.phase === 'done' ? 'انتهت الخدمة وبانتظار إغلاقك' : live.labels[live.step]}.{' '}
          <Link to={href('trip')} go={() => go('trip')} className={x.inline}>متابعة الطلب</Link>
        </p>
      )}
      <h1>طلب مساعدة على الطريق</h1>
      <p className={x.safety}>شغّل الفلشر وابتعد عن خط السير.</p>
      <div className={x.scrollX}>
        <table className={x.table}>
          <thead><tr><th scope="col">الخدمة</th><th scope="col">متى تطلبها</th><th scope="col" className={x.end}>يبدأ من</th></tr></thead>
          <tbody>
            {PROBLEMS.map((p) => (
              <tr key={p.id}>
                <td><Link to={href('request', p.id)} go={() => go('request', p.id)} className={x.textLink}>{p.name}</Link></td>
                <td>{p.hint}</td>
                <td className={x.end}><span className={x.num}>{money(priceKm(p, p.options[0].id, 0).total)}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={x.help}>الأسعار شاملة ضريبة القيمة المضافة 15%. السحب تضاف إليه أجرة المسافة.</p>
      <p>
        {vehicle ? `سيارتك الأساسية: ${vehicle.make} ${vehicle.year}. ` : 'لا توجد سيارة مسجلة. '}
        <Link to={href('vehicles')} go={() => go('vehicles')} className={x.inline}>{vehicle ? 'تغييرها' : 'أضف سيارتك قبل الطلب'}</Link>
      </p>
    </div>
  );
}

/* ───────── request ───────── */
function Request({ problem, vehicles, busy, prefill, onConfirm, notify, href, go }: { problem: Problem; vehicles: Vehicle[]; busy: boolean; prefill: Record_ | null; onConfirm: (job: Job) => void; notify: Notify; href: Href; go: Go; }) {
  const [vehicleId, setVehicleId] = useState((vehicles.find((v) => `${v.make}، ${v.plate}` === prefill?.vehicle) ?? vehicles.find((v) => v.main) ?? vehicles[0])?.id ?? '');
  const [from, setFrom] = useState(SPOTS.find((p) => p.name === prefill?.from)?.id ?? SPOTS[0].id);
  const [to, setTo] = useState(DESTS.find((d) => d.name === prefill?.to)?.id ?? '');
  const [option, setOption] = useState(prefill?.option ?? problem.options[0].id);
  const [note, setNote] = useState(prefill?.note ?? '');
  const [pay, setPay] = useState<Pay>(prefill?.pay ?? 'mada');
  const [loc, setLoc] = useState('');
  const [geo, setGeo] = useState<'idle' | 'busy' | 'denied'>('idle');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();

  const needsDest = problem.id === 'tow';
  const origin = spotBy(from);
  const dest = needsDest ? destBy(to) : undefined;
  const price = priceOf(problem, option, origin, dest);
  const vehicle = vehicles.find((v) => v.id === vehicleId);
  const missingDest = needsDest && !dest;

  const locate = () => {
    if (!navigator.geolocation) return setGeo('denied');
    setGeo('busy');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => { setLoc(`https://maps.google.com/?q=${coords.latitude.toFixed(5)},${coords.longitude.toFixed(5)}`); setGeo('idle'); },
      () => setGeo('denied'),
      { timeout: 8000 },
    );
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!vehicle || missingDest || busy) return;
    run(() =>
      onConfirm({
        id: orderId(todayIso(), 100 + Math.floor(Math.random() * 900)),
        problem: problem.id,
        option,
        vehicle: `${vehicle.make}، ${vehicle.plate}`,
        from: origin.id,
        to: dest?.id ?? '',
        note: note.trim(),
        price,
        pay,
        loc: loc.trim(),
        tick: 0,
        paused: false,
      }),
    );
  };

  return (
    <form onSubmit={submit} noValidate className={x.page}>
      <Crumbs to={href('home')} go={() => go('home')} label="الرئيسية" here={problem.name} />
      <h1>{problem.name}</h1>
      <div className={x.columns}>
        <div className={x.fields}>
          {busy && (
            <p className={x.warnBox} role="status">لديك طلب جارٍ. أكمله أو ألغه قبل طلب جديد.{' '}<Link to={href('trip')} go={() => go('trip')} className={x.inline}>عرض الطلب الجاري</Link></p>
          )}
          <fieldset className={x.group}>
            <legend>الموقع</legend>
            <label className={x.field}>
              <span>أين السيارة الآن؟</span>
              <select className={x.input} value={from} onChange={(e) => setFrom(e.target.value)}>{SPOTS.map((p) => (<option key={p.id} value={p.id}>{p.name}</option>))}</select>
              <small className={x.help}>{origin.detail}</small>
            </label>
            <button type="button" className={x.btn} onClick={locate} disabled={geo === 'busy'}>{geo === 'busy' ? 'جارٍ تحديد الموقع' : 'موقعي الحالي'}</button>
            {geo === 'denied' && <p className={x.help} role="alert">تعذّر تحديد الموقع. اكتب وصف المكان.</p>}
            {(loc || geo === 'denied') && (
              <label className={x.field}>
                <span>وصف الموقع أو رابطه</span>
                <input className={x.input} value={loc} onChange={(e) => setLoc(e.target.value)} />
              </label>
            )}
          </fieldset>

          {needsDest && (
            <fieldset className={x.group} aria-describedby={tried && missingDest ? 'satha-dest-err' : undefined}>
              <legend>الوجهة</legend>
              {DESTS.map((d) => (
                <label key={d.id} className={x.choice}>
                  <input type="radio" name="dest" checked={to === d.id} onChange={() => setTo(d.id)} />
                  <span><strong>{d.name}</strong><small>{d.detail}</small></span>
                  <em className={x.num}>{kmOf(origin, d)} كم</em>
                </label>
              ))}
              {tried && missingDest && (
                <p className={x.error} id="satha-dest-err" role="alert">اختر وجهة النقل لنحسب السعر.</p>
              )}
            </fieldset>
          )}

          <fieldset className={x.group}>
            <legend>الحالة</legend>
            <p className={x.help}>{problem.optionLabel}</p>
            {problem.options.map((o) => (
              <label key={o.id} className={x.choice}>
                <input type="radio" name="option" checked={option === o.id} onChange={() => setOption(o.id)} />
                <span><strong>{o.label}</strong></span>
                {o.extra > 0 && <em className={x.num}>زيادة {money(o.extra)}</em>}
              </label>
            ))}
          </fieldset>

          <fieldset className={x.group}>
            <legend>السيارة</legend>
            {vehicles.length ? (
              <label className={x.field}>
                <span>سيارتك المسجلة</span>
                <select className={x.input} value={vehicleId} onChange={(e) => setVehicleId(e.target.value)}>{vehicles.map((v) => (<option key={v.id} value={v.id}>{v.make} {v.year}، {v.plate}</option>))}</select>
              </label>
            ) : (
              <p className={x.warnBox} role="alert">لا توجد سيارة مسجلة.{' '}<Link to={href('vehicles')} go={() => go('vehicles')} className={x.inline}>أضف سيارتك</Link></p>
            )}
            {vehicle && <Plate value={vehicle.plate} />}

            <label className={x.field}>
              <span>ملاحظة للفني (اختياري)</span>
              <textarea className={x.input} rows={2} maxLength={140} value={note} onChange={(e) => setNote(e.target.value)} placeholder="مثال: السيارة في القبو" />
            </label>
          </fieldset>

          <fieldset className={x.group}>
            <legend>الدفع</legend>
            {(['mada', 'cash'] as const).map((m) => (
              <label key={m} className={x.choice}>
                <input type="radio" name="pay" checked={pay === m} onChange={() => setPay(m)} />
                <span><strong>{PAY_LABEL[m]}</strong></span>
              </label>
            ))}
          </fieldset>

        </div>

        <div className={x.side}>
          <RoadMap from={origin} to={dest} />
          <section className={x.receipt} aria-label="السعر المقدم">
            <h2>السعر قبل التأكيد</h2>
            <dl>
              <div><dt>أجرة الخدمة</dt><dd className={x.num}>{sar(price.base, 2)}</dd></div>
              {price.extra > 0 && (
                <div><dt>إضافات</dt><dd className={x.num}>{sar(price.extra, 2)}</dd></div>
              )}
              {needsDest && (
                <div><dt>مسافة النقل</dt><dd className={x.num}>{dest ? sar(price.distance, 2) : 'بعد اختيار الوجهة'}</dd></div>
              )}
              <div><dt>ضريبة القيمة المضافة 15%</dt><dd className={x.num}>{sar(price.vat, 2)}</dd></div>
              <div className={x.total}><dt>{missingDest ? 'الإجمالي قبل المسافة' : 'الإجمالي'}</dt><dd className={x.num}>{sar(price.total, 2)}</dd></div>
            </dl>
            <p className={x.help}>الدفع للفني بعد انتهاء الخدمة.</p>
          </section>
        </div>

        <div className={x.submit}>
          <p className={x.help}>رسوم الإلغاء: مجاناً قبل تحرك الفني، {money(25)} بعد تحركه، {money(40)} بعد وصوله.</p>
          <button type="submit" className={x.primary} disabled={pending || busy || !vehicle}>{pending ? 'جارٍ إرسال الطلب' : 'اطلب المساعدة'}</button>
          <Share notify={notify} text={shareText({ problem: problem.id, option, vehicle: vehicle ? `${vehicle.make}، ${vehicle.plate}` : '', from: origin.name, loc: loc.trim(), to: dest?.name ?? '', note: note.trim(), total: price.total })} />
        </div>
      </div>
    </form>
  );
}

/* ───────── trip ───────── */
function Trip({ job, onPause, onCancel, onRate, onCall, notify, href, go }: { notify: Notify; job: Job | null; onPause: () => void; onCancel: () => void; onRate: (stars: number, tags: string[]) => void; onCall: () => void; href: Href; go: Go; }) {
  const [stars, setStars] = useState(0);
  const [tags, setTags] = useState<string[]>([]);
  const [error, setError] = useState(false);

  if (!job) {
    return (
      <div className={x.page}>
        <h1>الطلب الحالي</h1>
        <p className={x.help}>لا يوجد طلب جارٍ. بعد تأكيد الطلب يظهر الفني هنا على الخريطة.</p>
        <Link to={href('home')} go={() => go('home')} className={x.textLink}>اختر خدمة</Link>
      </div>
    );
  }

  const live = progressOf(job);
  const from = spotBy(job.from);
  const to = destBy(job.to);
  const provider = PROVIDERS[job.problem];
  const truck =
    live.phase === 'search' || live.phase === 'done' ? undefined : live.phase === 'haul' && to ? pointAt(routeOf(from, to), live.haul) : pointAt(routeOf(depotFor(from), from), live.approach);

  const headline = { search: job.problem === 'tow' ? 'نبحث عن أقرب سطحة' : 'نبحث عن أقرب فني', coming: `يصلك خلال ${minutes(live.eta)}`, work: live.labels[live.step], haul: `تصل الوجهة خلال ${minutes(live.eta)}`, done: 'انتهت الخدمة' }[live.phase];

  return (
    <div className={x.page}>
      <h1>الطلب <bdi dir="ltr">{job.id}</bdi></h1>
      <div className={x.statusLine}>
        <p role="status"><strong>{headline}</strong>، {problemBy(job.problem)?.name}</p>
        {live.phase !== 'done' && (
          <button type="button" className={x.linkBtn} onClick={onPause}>{job.paused ? 'استئناف المتابعة' : 'إيقاف المتابعة'}</button>
        )}
      </div>

      <div className={x.columns}>
        <div className={x.fields}>
          {live.phase !== 'search' && (
            <section className={x.provider} aria-label="الفني">
              <dl className={x.rows}>
                <div><dt>الفني</dt><dd>{provider.name}</dd></div>
                <div><dt>المركبة</dt><dd>{provider.truck}</dd></div>
                <div><dt>التقييم</dt><dd>{provider.rating || 'بلا تقييم'}</dd></div>
                <div><dt>طلبات منفذة</dt><dd>{provider.jobs.toLocaleString('en-US')}</dd></div>
              </dl>
              <button type="button" className={x.btn} onClick={onCall}>اتصال</button>
            </section>
          )}

          {live.phase === 'done' && (
            <form className={x.rate} onSubmit={(e) => { e.preventDefault(); if (!stars) setError(true); else onRate(stars, tags); }} >
              <h2>{job.problem === 'tow' ? 'قيّم السطحة' : 'قيّم الفني'}</h2>
              <Stars value={stars} onPick={(n) => { setStars(n); setError(false); }} />
              {error && <p className={x.error} role="alert">اختر عدد النجوم أولاً.</p>}
              <fieldset className={x.checks}>
                <legend className={x.srOnly}>ملاحظات على الخدمة</legend>
                {RATE_TAGS.map((t) => (
                  <label key={t} className={x.check}>
                    <input type="checkbox" checked={tags.includes(t)} onChange={() => setTags((l) => (l.includes(t) ? l.filter((v) => v !== t) : [...l, t]))} />
                    {t}
                  </label>
                ))}
              </fieldset>
              <p className={x.payRow}>المبلغ المستحق ({PAY_LABEL[job.pay]}) <b className={x.num}>{money(job.price.total)}</b></p>
              <button type="submit" className={x.primary}>أرسل التقييم وأغلق الطلب</button>
              <button type="button" className={x.btn} onClick={() => onRate(0, [])}>أغلق دون تقييم</button>
            </form>
          )}

          <h2>خطوات العمل</h2>
          <table className={`${x.table} ${x.steps}`}>
            <thead><tr><th scope="col">الخطوة</th><th scope="col" className={x.end}>الحالة</th></tr></thead>
            <tbody>
              {live.labels.map((label, i) => {
                const state = i < live.step ? 'done' : i === live.step ? 'now' : 'next';
                return (
                  <tr key={label} className={state === 'now' ? x.stepNow : state === 'next' ? x.stepNext : undefined} aria-current={state === 'now' ? 'step' : undefined}>
                    <td>{i + 1}. {label}</td>
                    <td className={state === 'done' ? `${x.end} ${x.okText}` : x.end}>{state === 'done' ? 'تم' : state === 'now' ? 'الآن' : 'لاحقاً'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className={x.side}>
          <RoadMap from={from} to={to} truck={truck} hauling={live.phase === 'haul'} />
          <CarRef value={job.vehicle} />
          {job.note && <p className={x.help}>ملاحظتك: {job.note}</p>}
        </div>

        <div className={x.submit}>
          {live.phase !== 'done' && <Share notify={notify} text={shareText({ problem: job.problem, option: job.option, vehicle: job.vehicle, from: from.name, loc: job.loc, to: to?.name ?? '', note: job.note, total: job.price.total })} />}
          {(live.phase === 'search' || live.phase === 'coming' || live.phase === 'work') && (
            <button type="button" className={x.danger} onClick={onCancel}>ألغِ الطلب</button>
          )}
        </div>
      </div>
    </div>
  );
}

/* ───────── history ───────── */
type Filter = 'all' | 'done' | 'cancelled';
const FILTERS: { id: Filter; label: string }[] = [{ id: 'all', label: 'الكل' }, { id: 'done', label: 'مكتملة' }, { id: 'cancelled', label: 'ملغاة' }];

const statusLabel = (r: Record_) => (r.status === 'done' ? 'مكتمل' : 'ملغى');

function History({ list, href, go }: { list: Record_[]; href: Href; go: Go }) {
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const shown = list.filter((r) => (filter === 'all' || r.status === filter) && `${r.id} ${r.from} ${r.to} ${problemBy(r.problem)?.name} ${r.vehicle} ${r.provider}`.toLowerCase().includes(query.trim().toLowerCase()));
  const spent = shown.reduce((n, r) => n + r.total, 0);
  return (
    <div className={x.page}>
      <h1>طلباتي السابقة</h1>
      <div className={x.filters}>
        <label className={x.field}><span>ابحث بالموقع أو الخدمة أو الفني أو رقم الطلب</span><input type="search" className={x.input} value={query} onChange={(e) => setQuery(e.target.value)} /></label>
        <label className={x.field}>
          <span>الحالة</span>
          <select className={x.input} value={filter} onChange={(e) => setFilter(e.target.value as Filter)}>{FILTERS.map((f) => (<option key={f.id} value={f.id}>{f.label}</option>))}</select>
        </label>
      </div>
      {!list.length ? (
        <p className={x.help}>لا توجد طلبات بعد. يظهر الطلب هنا بعد إغلاقه.</p>
      ) : !shown.length ? (
        <p>لا نتائج مطابقة. <button type="button" className={x.linkBtn} onClick={() => { setQuery(''); setFilter('all'); }}>امسح البحث</button></p>
      ) : (
        <div className={x.scrollX}>
          <table className={`${x.table} ${x.history}`}>
            <thead>
              <tr><th scope="col">رقم الطلب</th><th scope="col">التاريخ</th><th scope="col">الخدمة</th><th scope="col" className={x.wide}>الموقع</th><th scope="col" className={x.end}>المبلغ</th><th scope="col">الحالة</th></tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id}>
                  <td><Link to={href('history', r.id)} go={() => go('history', r.id)} className={x.textLink}><bdi dir="ltr">{r.id}</bdi></Link></td>
                  <td>{gDate(r.date)}</td>
                  <td>{problemBy(r.problem)?.name}</td>
                  <td className={x.wide}>{r.from}</td>
                  <td className={x.end}><span className={x.num}>{money(r.total)}</span></td>
                  <td className={r.status === 'done' ? x.okText : x.badText}>{statusLabel(r)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr><th scope="row" colSpan={3}>مجموع المدفوع</th><td className={x.wide} /><td className={`${x.end} ${x.sum}`}><span className={x.num}>{money(spent)}</span></td><td /></tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
}

function Detail({ record, busy, onRate, onAgain, notify, href, go }: { record: Record_; busy: boolean; onRate: (stars: number) => void; onAgain: () => void; notify: Notify; href: Href; go: Go }) {
  const problem = problemBy(record.problem);
  const info: [string, string][] = [
    ['التاريخ', gDate(record.date, { day: 'numeric', month: 'long', year: 'numeric' })],
    ['من', record.from],
    ...(record.to ? ([['إلى', record.to]] as [string, string][]) : []),
    ['السيارة', record.vehicle],
    [problem?.optionLabel ?? 'الخيار', problem?.options.find((o) => o.id === record.option)?.label ?? ''],
    ['الفني', record.provider || 'لم يُعيّن'],
    ...(record.note ? ([['ملاحظة', record.note]] as [string, string][]) : []),
    ['الحالة', statusLabel(record)],
  ];
  const p = record.price;
  const bill: [string, string][] = p
    ? [
        ['أجرة الخدمة', money(p.base)],
        ['إضافات', money(p.extra)],
        ...(p.distance ? ([[`المسافة ${p.distance / PER_KM} كم × ${PER_KM}`, money(p.distance)]] as [string, string][]) : []),
        ['ضريبة القيمة المضافة 15%', money(p.vat)],
        ['الإجمالي', money(p.total)],
        ['طريقة الدفع', PAY_LABEL[record.pay]],
      ]
    : [['رسوم الإلغاء', money(record.total)]];
  const receipt = [`إيصال طلب ${record.id}`, problem?.name ?? '', ...[...info, ...bill].map(([k, v]) => `${k}: ${v}`)].join('\n');
  return (
    <div className={`${x.page} ${x.narrow}`}>
      <Crumbs to={href('history')} go={() => go('history')} label="طلباتي" here={record.id} />
      <section className={`${x.receipt} ${x.invoice}`} aria-label="الإيصال">
        <h1>إيصال طلب <bdi dir="ltr">{record.id}</bdi></h1>
        <p>{problem?.name}</p>
        <CarRef value={record.vehicle} />
        <dl>{info.map(([k, v]) => (<div key={k}><dt>{k}</dt><dd>{v}</dd></div>))}</dl>
        <dl className={x.bill}>{bill.map(([k, v]) => (<div key={k} className={k === 'الإجمالي' ? x.total : undefined}><dt>{k}</dt><dd className={x.num}>{v}</dd></div>))}</dl>
      </section>
      <div className={x.actions}>
        <button type="button" className={x.btn} onClick={() => copyText(receipt, notify)}>انسخ الإيصال</button>
        <button type="button" className={x.btn} onClick={() => window.print()}>طباعة</button>
      </div>
      {record.status === 'done' && (
        <section className={x.rate}>
          <h2>{record.stars ? `تقييمك ${record.stars} من 5` : record.problem === 'tow' ? 'قيّم السطحة' : 'قيّم الفني'}</h2>
          <Stars value={record.stars} onPick={onRate} />
          {!!record.tags.length && <p className={x.help}>{record.tags.join('، ')}</p>}
        </section>
      )}
      {busy ? (
        <Link to={href('trip')} go={() => go('trip')} className={x.textLink}>عندك طلب جارٍ، تابعه أولاً</Link>
      ) : (
        <Link to={href('request', record.problem)} go={onAgain} className={x.primary}>اطلب الخدمة نفسها</Link>
      )}
    </div>
  );
}

/* ───────── vehicles ───────── */
function VehicleForm({ plates, onSave }: { plates: string[]; onSave: (v: Vehicle) => void }) {
  const [make, setMake] = useState('');
  const [year, setYear] = useState('');
  const [color, setColor] = useState('أبيض');
  const [plate, setPlate] = useState('');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const thisYear = Number(todayIso().slice(0, 4));
  const errors = {
    make: make.trim().length < 2 ? 'اكتب نوع السيارة.' : '',
    year: !/^\d{4}$/.test(latin(year)) || Number(latin(year)) < 1980 || Number(latin(year)) > thisYear + 1 ? `سنة بين 1980 و ${thisYear + 1}.` : '',
    plate: !/^[أابحدرسصطعقكلمنهوىي](\s?[أابحدرسصطعقكلمنهوىي]){2}\s?\d{1,4}$/.test(latin(plate.trim())) ? 'ثلاثة من حروف اللوحات (أ ب ح د ر س ص ط ع ق ك ل م ن ه و ى) ثم حتى أربعة أرقام.' : plates.some((p) => p.replace(/\s/g, '') === latin(plate).replace(/\s/g, '')) ? 'هذه اللوحة مسجلة مسبقاً.' : '',
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (errors.make || errors.year || errors.plate) return;
    run(() => onSave({ id: uid(), make: make.trim(), year: Number(latin(year)), color, plate: latin(plate.trim()), main: false }), 500);
  };
  return (
    <form onSubmit={submit} noValidate className={x.form}>
      <label className={x.field}>
        <span>نوع السيارة</span>
        <input className={x.input} value={make} onChange={(e) => setMake(e.target.value)} placeholder="مثال: ونيت غمارتين" aria-invalid={tried && !!errors.make} />
        {tried && errors.make && <small className={x.error}>{errors.make}</small>}
      </label>
      <label className={x.field}>
        <span>سنة الصنع</span>
        <input className={x.input} inputMode="numeric" dir="ltr" maxLength={4} value={year} onChange={(e) => setYear(e.target.value)} aria-invalid={tried && !!errors.year} />
        {tried && errors.year && <small className={x.error}>{errors.year}</small>}
      </label>
      <label className={x.field}>
        <span>اللون</span>
        <select className={x.input} value={color} onChange={(e) => setColor(e.target.value)}>{['أبيض', 'أسود', 'رمادي', 'فضي', 'أحمر', 'أزرق'].map((c) => (<option key={c}>{c}</option>))}</select>
      </label>
      <label className={x.field}>
        <span>رقم اللوحة</span>
        <input className={x.input} value={plate} onChange={(e) => setPlate(e.target.value)} placeholder="ب ح ر 1234" aria-invalid={tried && !!errors.plate} />
        {tried && errors.plate && <small className={x.error}>{errors.plate}</small>}
      </label>
      <button type="submit" className={x.primary} disabled={pending}>{pending ? 'جارٍ الحفظ' : 'احفظ السيارة'}</button>
    </form>
  );
}

function Vehicles({ list, onMain, onRemove, onAdd }: { list: Vehicle[]; onMain: (id: string) => void; onRemove: (v: Vehicle) => void; onAdd: () => void }) {
  return (
    <div className={x.page}>
      <h1>سياراتي</h1>
      {!list.length ? (
        <p className={x.help}>لم تضف سيارة بعد. أضف النوع واللوحة ليعرف الفني سيارتك.</p>
      ) : (
        <div className={x.scrollX}>
          <table className={x.table}>
            <thead><tr><th scope="col">اللوحة</th><th scope="col">السيارة</th><th scope="col">إجراءات</th></tr></thead>
            <tbody>
              {list.map((v) => (
                <tr key={v.id}>
                  <td><Plate value={v.plate} /></td>
                  <td>{v.make} <span className={x.num}>{v.year}</span><small>{v.color}{v.main ? '، الأساسية' : ''}</small></td>
                  <td>
                    <div className={x.rowActions}>
                      {!v.main && <button type="button" className={x.linkBtn} onClick={() => onMain(v.id)}>اجعلها الأساسية</button>}
                      <button type="button" className={x.linkBtn} onClick={() => onRemove(v)} aria-label={`حذف ${v.make} ${v.plate}`}>حذف</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className={x.actions}>
        <button type="button" className={x.primary} onClick={onAdd}>أضف سيارة</button>
      </div>
    </div>
  );
}

/* ───────── app ───────── */
type Overlay = { kind: 'add' } | { kind: 'call' } | { kind: 'cancel' } | null;

const TITLES: Record<Page, string> = { home: 'الرئيسية', request: 'طلب خدمة', trip: 'متابعة الطلب', history: 'طلباتي', vehicles: 'سياراتي' };

export default function Satha() {
  const { page, param, go, href } = useRoute<Page>('satha', PAGES, 'home');
  const [vehicles, setVehicles] = usePersisted<Vehicle[]>('satha:vehicles3', SEED_VEHICLES);
  const [job, setJob] = usePersisted<Job | null>('satha:job3', null);
  const [history, setHistory] = usePersisted<Record_[]>('satha:history3', seedHistory);
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [toast, notify]: readonly [ReturnType<typeof useToast>[0], Notify] = useToast();
  useTitle(`${TITLES[page]} | سطحة`);
  const [prefill, setPrefill] = useState<Record_ | null>(null);
  useEffect(() => { if (page !== 'request') setPrefill(null); }, [page]);
  const [removed, setRemoved] = useState<Vehicle | null>(null);
  useEffect(() => { if (!removed) return; const t = setTimeout(() => setRemoved(null), 8000); return () => clearTimeout(t); }, [removed]);

  const remove = (v: Vehicle) => {
    setVehicles((l) => { const rest = l.filter((c) => c.id !== v.id); return rest.some((c) => c.main) ? rest : rest.map((c, i) => ({ ...c, main: i === 0 })); });
    setRemoved(v);
  };
  const restore = () => {
    if (!removed) return;
    setVehicles((l) => [...l.map((c) => (removed.main ? { ...c, main: false } : c)), { ...removed, main: removed.main || !l.length }]);
    setRemoved(null);
  };

  // the running request and anything the visitor added stay
  useStartBlank(() => {
    setVehicles((l) => {
      const own = l.filter((v) => !SEED_VEHICLES.some((seeded) => seeded.id === v.id));
      return own.some((v) => v.main) ? own : own.map((v, i) => ({ ...v, main: i === 0 }));
    });
    setHistory((l) => l.filter((r) => !isSeededRecord(r)));
    setRemoved(null);
    setPrefill(null);
    setOverlay(null);
  });

  const running = !!job && !job.paused && job.tick < progressOf(job).end;
  useEffect(() => { if (!running) return; const t = setInterval(() => setJob((j) => (j ? { ...j, tick: j.tick + 1 } : j)), 1000); return () => clearInterval(t); }, [running, setJob]);

  const close = () => setOverlay(null);
  const live = job ? progressOf(job) : null;

  const record = (j: Job, patch: Pick<Record_, 'status' | 'total' | 'stars' | 'tags' | 'price'>): Record_ => ({
    id: j.id,
    date: todayIso(),
    problem: j.problem,
    vehicle: j.vehicle,
    from: spotBy(j.from).name,
    to: destBy(j.to)?.name ?? '',
    provider: progressOf(j).phase === 'search' ? '' : PROVIDERS[j.problem].name,
    option: j.option,
    note: j.note,
    loc: j.loc,
    pay: j.pay,
    ...patch,
  });

  const rate = (stars: number, tags: string[]) => {
    if (!job) return;
    setHistory((l) => [record(job, { status: 'done', total: job.price.total, price: job.price, stars, tags }), ...l]);
    setJob(null);
    notify(stars ? 'حُفظ التقييم' : 'أُغلق الطلب');
    go('history', job.id);
  };

  const cancel = () => {
    close();
    if (!job || !live || live.phase === 'haul' || live.phase === 'done') {
      notify('لم يعد الإلغاء ممكناً في هذه المرحلة', 'err');
      return;
    }
    setHistory((l) => [record(job, { status: 'cancelled', total: feeFor(live.phase), stars: 0, tags: [] }), ...l]);
    setJob(null);
    notify('أُلغي الطلب');
    go('history', job.id);
  };

  let view;
  if (page === 'request') {
    const problem = problemBy(param);
    view = problem ? (
      <Request key={problem.id} problem={problem} vehicles={vehicles} busy={!!job} prefill={prefill?.problem === problem.id ? prefill : null} notify={notify} href={href} go={go} onConfirm={(j) => { setJob(j); notify('سُجّل الطلب'); go('trip'); }} />
    ) : (
      <Missing what="الخدمة غير موجودة" to={href('home')} go={() => go('home')} label="اختر خدمة" />
    );
  } else if (page === 'trip') {
    view = (
      <Trip
        key={job?.id ?? 'none'}
        job={job}
        href={href}
        go={go}
        onPause={() => setJob((j) => (j ? { ...j, paused: !j.paused } : j))}
        onCancel={() => setOverlay({ kind: 'cancel' })}
        onCall={() => setOverlay({ kind: 'call' })}
        onRate={rate}
        notify={notify}
      />
    );
  } else if (page === 'history') {
    const found = history.find((r) => r.id === param);
    view = !param ? (
      <History list={history} href={href} go={go} />
    ) : found ? (
      <Detail record={found} busy={!!job} notify={notify} onAgain={() => { setPrefill(found); go('request', found.problem); }} href={href} go={go} onRate={(stars) => { setHistory((l) => l.map((r) => (r.id === found.id ? { ...r, stars } : r))); notify('حُفظ التقييم'); }} />
    ) : (
      <Missing what="الطلب غير موجود" to={href('history')} go={() => go('history')} label="كل طلباتي" />
    );
  } else if (page === 'vehicles') {
    view = (
      <Vehicles
        list={vehicles}
        onAdd={() => setOverlay({ kind: 'add' })}
        onRemove={remove}
        onMain={(id) => { setVehicles((l) => l.map((v) => ({ ...v, main: v.id === id }))); notify('تغيّرت السيارة الأساسية'); }}
      />
    );
  } else {
    view = <Home job={job} vehicle={vehicles.find((v) => v.main) ?? vehicles[0]} href={href} go={go} />;
  }

  const links: { id: Page; label: string }[] = [
    { id: 'home', label: 'المساعدة' },
    { id: 'trip', label: job ? 'الطلب الحالي (1)' : 'الطلب الحالي' },
    { id: 'history', label: 'طلباتي' },
    { id: 'vehicles', label: 'سياراتي' },
  ];
  const current: Page = page === 'request' ? 'home' : page;

  return (
    <div className={x.theme}>
      <header className={x.header}>
        <span className={x.brand}>سطحة</span>
        <nav aria-label="أقسام التطبيق">
          {links.map((l) => (<Link key={l.id} to={href(l.id)} go={() => go(l.id)} current={current === l.id} className={x.navLink}>{l.label}</Link>))}
        </nav>
      </header>
      <div key={`${page}/${param}`} className={x.scroller} data-demo-scroll>
        <main>{view}</main>
      </div>

      <div className={x.overlay}>
        {overlay?.kind === 'add' && (
          <Dialog title="سيارة جديدة" onClose={close}>
            <VehicleForm plates={vehicles.map((v) => v.plate)} onSave={(v) => { setVehicles((l) => [...l, { ...v, main: !l.length }]); close(); notify('أُضيفت السيارة'); }} />
            <button type="button" className={x.linkBtn} onClick={close}>إغلاق</button>
          </Dialog>
        )}
        {overlay?.kind === 'call' && job && (
          <Dialog title={`الاتصال بـ ${PROVIDERS[job.problem].name}`} onClose={close}>
            <p className={x.number} dir="ltr">{PROVIDERS[job.problem].phone}</p>
            <div className={x.actions}>
              <button type="button" className={x.btn} onClick={() => copyText(PROVIDERS[job.problem].phone, notify)}>انسخ</button>
              <button type="button" className={x.btn} onClick={close}>إغلاق</button>
            </div>
          </Dialog>
        )}
        {overlay?.kind === 'cancel' && live && (
          <Dialog title="إلغاء الطلب؟" onClose={close}>
            <p>{feeFor(live.phase) ? `${live.phase === 'coming' ? 'تحرك' : 'وصل'} الفني، رسوم الإلغاء ${money(feeFor(live.phase))}.` : 'لم يتحرك أحد بعد، الإلغاء مجاني.'}</p>
            <div className={x.actions}>
              <button type="button" className={x.btn} onClick={close}>تراجع</button>
              <button type="button" className={x.danger} onClick={cancel}>نعم، ألغِ الطلب</button>
            </div>
          </Dialog>
        )}
      </div>
      {removed && (
        <div className={x.undo} role="status">
          <span>حُذفت {removed.make}</span>
          <button type="button" className={x.linkBtn} onClick={restore}>تراجع</button>
        </div>
      )}
      <div className={x.toastHost}><Toast toast={toast} /></div>
    </div>
  );
}
