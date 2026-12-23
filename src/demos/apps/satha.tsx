import '@fontsource/cairo/400.css';
import '@fontsource/cairo/600.css';
import '@fontsource/cairo/700.css';
import '@fontsource/cairo/900.css';
import '@fontsource/lalezar/400.css';
import { useEffect, useState, type FormEvent } from 'react';
import x from './satha.module.css';
import { Empty, PhoneStage, Sheet, TabBar, arCount, gDate, sar, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';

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
    hint: 'السيارة لا تتحرك أو تعرضت لصدمة',
    base: 120,
    work: ['فحص السيارة وتصويرها', 'تحميلها على السطحة وتثبيتها'],
    optionLabel: 'حالة العجلات',
    options: [{ id: 'rolls', label: 'العجلات تدور', extra: 0 }, { id: 'stuck', label: 'عجلة مقفلة أو مكسورة', extra: 40 }],
  },
  {
    id: 'battery',
    name: 'بطارية فارغة',
    hint: 'المحرك لا يشتغل والأنوار ضعيفة',
    base: 70,
    work: ['قياس جهد البطارية', 'تشغيل المحرك بالكابلات', 'التأكد من شحن الدينمو'],
    optionLabel: 'المطلوب',
    options: [{ id: 'jump', label: 'تشغيل فقط', extra: 0 }, { id: 'swap', label: 'تبديل ببطارية جديدة', extra: 280 }],
  },
  {
    id: 'tire',
    name: 'إطار مثقوب',
    hint: 'تغيير الإطار أو إصلاحه في مكانك',
    base: 60,
    work: ['رفع السيارة بأمان', 'تبديل الإطار أو رقعه', 'ضبط ضغط الهواء'],
    optionLabel: 'الإطار الاحتياطي',
    options: [{ id: 'spare', label: 'عندي احتياطي', extra: 0 }, { id: 'patch', label: 'لا يوجد، أصلحوا المثقوب', extra: 35 }],
  },
  {
    id: 'fuel',
    name: 'نفد الوقود',
    hint: 'نوصل لك ما يكفي للمحطة القادمة',
    base: 45,
    work: ['التأكد من نوع الوقود', 'تعبئة السيارة وتشغيلها'],
    optionLabel: 'الكمية (بنزين 91)',
    options: [{ id: '10', label: '10 لترات', extra: 22 }, { id: '20', label: '20 لتراً', extra: 44 }],
  },
  {
    id: 'lockout',
    name: 'المفتاح داخل السيارة',
    hint: 'فتح الباب دون خدش',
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
  { id: 'shop-road', name: 'ورشة المسار الهادئ', detail: 'المنطقة الصناعية الثانية', x: 310, y: 192 },
  { id: 'shop-axle', name: 'مركز محور العجلة', detail: 'ميكانيكا وكهرباء', x: 60, y: 192 },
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
}

const SEED_VEHICLES: Vehicle[] = [
  { id: 'v1', make: 'سيدان عائلية', year: 2021, color: 'أبيض', plate: 'ر ح ل 4821', main: true },
  { id: 'v2', make: 'دفع رباعي', year: 2018, color: 'رمادي', plate: 'ن ص ق 1175', main: false },
];

const seedHistory = (): Record_[] => [
  { id: 'ST-3108', date: addDays(todayIso(), -12), problem: 'battery', vehicle: 'سيدان عائلية، ر ح ل 4821', from: 'حي الياسمين', to: '', provider: 'ماجد العتيبي', total: 80.5, status: 'done', stars: 5, tags: ['وصل بسرعة'] },
  { id: 'ST-2954', date: addDays(todayIso(), -47), problem: 'tow', vehicle: 'دفع رباعي، ن ص ق 1175', from: 'الطريق الدائري الشمالي', to: 'ورشة المسار الهادئ', provider: 'فهد الشمري', total: 207, status: 'done', stars: 4, tags: ['تعامل محترم'] },
  { id: 'ST-2790', date: addDays(todayIso(), -90), problem: 'tire', vehicle: 'سيدان عائلية، ر ح ل 4821', from: 'حي النخيل', to: '', provider: 'سالم الدوسري', total: 0, status: 'cancelled', stars: 0, tags: [] },
];

const PROVIDERS: Record<ProblemId, { name: string; truck: string; rating: string; jobs: number; phone: string }> = {
  tow: { name: 'فهد الشمري', truck: 'سطحة هيدروليك، ب د ن 3302', rating: '4.9', jobs: 812, phone: '0550001234' },
  battery: { name: 'ماجد العتيبي', truck: 'فان خدمة، س ك م 7741', rating: '4.8', jobs: 640, phone: '0550005678' },
  tire: { name: 'سالم الدوسري', truck: 'ورشة متنقلة، ل و ط 2216', rating: '4.7', jobs: 455, phone: '0550009012' },
  fuel: { name: 'ناصر القحطاني', truck: 'مركبة إمداد، ه م ر 9054', rating: '4.8', jobs: 301, phone: '0550003456' },
  lockout: { name: 'تركي الحربي', truck: 'فان خدمة، ع ي د 6120', rating: '4.9', jobs: 529, phone: '0550007890' },
};

const RATE_TAGS = ['وصل بسرعة', 'تعامل محترم', 'شرح لي المشكلة', 'السيارة سليمة', 'السعر كما ظهر'];

const PER_KM = 6;
function priceOf(p: Problem, option: string, from: Spot, to: Spot | undefined): Price {
  const extra = p.options.find((o) => o.id === option)?.extra ?? 0;
  const distance = p.id === 'tow' && to ? kmOf(from, to) * PER_KM : 0;
  const sub = p.base + extra + distance;
  const vat = Math.round(sub * 15) / 100;
  return { base: p.base, extra, distance, vat, total: sub + vat };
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
  const labels = ['تأكيد الطلب', 'المزود في الطريق إليك', ...p.work, ...(job.problem === 'tow' ? ['النقل إلى الوجهة'] : []), 'اكتملت الخدمة'];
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
const minutes = (n: number) => arCount(n, 'دقيقة واحدة', 'دقيقتان', 'دقائق', 'دقيقة');

/* ───────── artwork ───────── */
function ProblemArt({ id }: { id: ProblemId }) {
  return (
    <svg viewBox="0 0 48 48" width="48" height="48" aria-hidden="true" className={x.sign}>
      <rect x="9" y="9" width="30" height="30" rx="4" transform="rotate(45 24 24)" className={x.signFace} />
      <g className={x.signGlyph}>
        {id === 'tow' && <path d="M12 29h22M14 29l3-6h9l3 6M31 29V18l6 5M18 32.5a1.8 1.8 0 1 0 .1 0M30 32.5a1.8 1.8 0 1 0 .1 0" />}
        {id === 'battery' && <path d="M14 19h20v13H14zM18 19v-3h3v3M28 19v-3h3v3M18 25h4M27 25h4M29 23v4" />}
        {id === 'tire' && <path d="M24 14a10 10 0 1 0 .1 0M24 20a4 4 0 1 0 .1 0M24 14v6M24 28v6M14 24h6M28 24h6" />}
        {id === 'fuel' && <path d="M17 34V15h11v19M15 34h15M20 19h5M28 22h3v8a2 2 0 0 0 4 0V19l-3-3" />}
        {id === 'lockout' && <path d="M19 18a5 5 0 1 0 .1 10a5 5 0 1 0-.1-10M24 23h12M32 23v5M36 23v4" />}
      </g>
    </svg>
  );
}

function RoadMap({ from, to, truck, hauling }: { from: Spot; to?: Spot; truck?: Pt; hauling?: boolean }) {
  const approach = truck && !hauling ? routeOf(depotFor(from), from) : null;
  const tow = to ? routeOf(from, to) : null;
  return (
    <div className={x.map}>
      <svg viewBox="0 0 360 240" role="img" aria-label={`خريطة توضيحية: موقعك ${from.name}${to ? `، الوجهة ${to.name}` : ''}`}>
        <rect width="360" height="240" className={x.ground} />
        {[18, 92, 166, 250].map((bx, i) =>
          [14, 76, 146].map((by, j) => <rect key={`${bx}-${by}`} x={bx + 10} y={by + 8} width={(i + j) % 2 ? 40 : 28} height="22" rx="4" className={x.block} />),
        )}
        {[56, 124, 192].map((y) => (
          <g key={y}><line x1="0" x2="360" y1={y} y2={y} className={x.road} /><line x1="0" x2="360" y1={y} y2={y} className={x.lane} /></g>
        ))}
        {[60, 140, 230, 310].map((vx) => (
          <g key={vx}><line y1="0" y2="240" x1={vx} x2={vx} className={x.road} /><line y1="0" y2="240" x1={vx} x2={vx} className={x.lane} /></g>
        ))}
        {tow && <polyline points={lineOf(tow)} className={x.towRoute} />}
        {approach && <polyline points={lineOf(approach)} className={x.route} />}
        {to && (
          <g transform={`translate(${to.x} ${to.y})`}><rect x="-8" y="-8" width="16" height="16" rx="3" className={x.destPin} /><path d="M-3 0l2.5 2.5L4-3" className={x.pinMark} /></g>
        )}
        <g transform={`translate(${from.x} ${from.y})`}><circle r="15" className={x.halo} /><path d="M0 -13L12 8H-12Z" className={x.hazard} /><path d="M0 -5v6M0 4.5v.5" className={x.pinMark} /></g>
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
        <button key={n} type="button" aria-pressed={value >= n} aria-label={`${n} من 5`} onClick={() => onPick(n)}><Icon name="star" size={30} /></button>
      ))}
    </div>
  );
}

function Head({ title, back }: { title: string; back?: { to: string; go: () => void; label: string } }) {
  return <header className={x.head}>{back && (<Link to={back.to} go={back.go} className={x.back}><Icon name="arrowR" size={18} />{back.label}</Link>)}<h1>{title}</h1></header>;
}

function Missing({ what, to, go, label }: { what: string; to: string; go: () => void; label: string }) {
  return (
    <div className={x.pad}>
      <h1 className={x.srOnly}>{what}</h1>
      <Empty
        icon="alert"
        title={what}
        hint="ربما حُذف أو أن الرابط غير صحيح."
        action={
          <Link to={to} go={go} className={`${s.btn} ${s.btnPrimary}`}>{label}</Link>
        }
      />
    </div>
  );
}

/* ───────── home ───────── */
function Home({ job, vehicle, href, go }: { job: Job | null; vehicle?: Vehicle; href: Href; go: Go }) {
  const live = job ? progressOf(job) : null;
  return (
    <>
      <section className={x.hero}>
        <div className={x.lamps} aria-hidden="true"><i /><span>سطحة</span><i /></div>
        <h1>وين وقفت سيارتك؟</h1>
        <p>اختر المشكلة، واعرف السعر قبل أن يتحرك أحد.</p>
        <p className={x.safety}><Icon name="alert" size={18} />شغّل أنوار التحذير وابتعد عن مسار السيارات.</p>
      </section>
      <div className={x.tape} aria-hidden="true" />
      <div className={x.pad}>
        {job && live && (
          <Link to={href('trip')} go={() => go('trip')} className={x.activeCard}>
            <Icon name="truck" size={24} />
            <span><strong>طلبك الحالي: {problemBy(job.problem)?.name}</strong><small>{live.phase === 'done' ? 'اكتملت الخدمة، بانتظار تقييمك' : live.labels[live.step]}</small></span>
            <Icon name="chevL" size={20} />
          </Link>
        )}
        <h2 className={x.h2}>ما المشكلة؟</h2>
        <ul className={x.problems}>
          {PROBLEMS.map((p) => (
            <li key={p.id}>
              <Link to={href('request', p.id)} go={() => go('request', p.id)} className={x.problem}>
                <ProblemArt id={p.id} />
                <span><strong>{p.name}</strong><small>{p.hint}</small></span>
                <em>من <b className={s.num}>{sar(p.base)}</b></em>
              </Link>
            </li>
          ))}
        </ul>
        {vehicle ? (
          <Link to={href('vehicles')} go={() => go('vehicles')} className={x.plateRow}>
            <span><small>سيارتك الأساسية</small><strong>{vehicle.make}</strong></span>
            <span className={x.plate}>{vehicle.plate}</span>
          </Link>
        ) : (
          <Link to={href('vehicles')} go={() => go('vehicles')} className={x.plateRow}><span><strong>أضف سيارتك قبل الطلب</strong></span><Icon name="plus" /></Link>
        )}
      </div>
    </>
  );
}

/* ───────── request ───────── */
function Request({ problem, vehicles, busy, onConfirm, href, go }: { problem: Problem; vehicles: Vehicle[]; busy: boolean; onConfirm: (job: Job) => void; href: Href; go: Go; }) {
  const [vehicleId, setVehicleId] = useState((vehicles.find((v) => v.main) ?? vehicles[0])?.id ?? '');
  const [from, setFrom] = useState(SPOTS[0].id);
  const [to, setTo] = useState('');
  const [option, setOption] = useState(problem.options[0].id);
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();

  const needsDest = problem.id === 'tow';
  const origin = spotBy(from);
  const dest = needsDest ? destBy(to) : undefined;
  const price = priceOf(problem, option, origin, dest);
  const vehicle = vehicles.find((v) => v.id === vehicleId);
  const missingDest = needsDest && !dest;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!vehicle || missingDest || busy) return;
    run(() =>
      onConfirm({
        id: `ST-${uid().slice(0, 4).toUpperCase()}`,
        problem: problem.id,
        option,
        vehicle: `${vehicle.make}، ${vehicle.plate}`,
        from: origin.id,
        to: dest?.id ?? '',
        note: note.trim(),
        price,
        tick: 0,
        paused: false,
      }),
    );
  };

  return (
    <form onSubmit={submit} noValidate>
      <Head title={problem.name} back={{ to: href('home'), go: () => go('home'), label: 'الرئيسية' }} />
      <RoadMap from={origin} to={dest} />
      <div className={x.pad}>
        {busy && (
          <p className={x.warnBox} role="status">لديك طلب جارٍ. أكمله أو ألغه قبل طلب جديد.{' '}<Link to={href('trip')} go={() => go('trip')} className={x.inline}>عرض الطلب الجاري</Link></p>
        )}
        <label className={s.field}>
          <span>أين السيارة الآن؟</span>
          <select className={s.input} value={from} onChange={(e) => setFrom(e.target.value)}>{SPOTS.map((p) => (<option key={p.id} value={p.id}>{p.name}</option>))}</select>
          <small className={x.help}>{origin.detail}</small>
        </label>

        {needsDest && (
          <fieldset className={x.group} aria-describedby={tried && missingDest ? 'satha-dest-err' : undefined}>
            <legend>إلى أين ننقلها؟</legend>
            {DESTS.map((d) => (
              <label key={d.id} className={x.choice}>
                <input type="radio" name="dest" checked={to === d.id} onChange={() => setTo(d.id)} />
                <span><strong>{d.name}</strong><small>{d.detail}</small></span>
                <em className={s.num}>{kmOf(origin, d)} كم</em>
              </label>
            ))}
            {tried && missingDest && (
              <p className={x.error} id="satha-dest-err" role="alert">اختر وجهة النقل لنحسب السعر.</p>
            )}
          </fieldset>
        )}

        <fieldset className={x.group}>
          <legend>{problem.optionLabel}</legend>
          {problem.options.map((o) => (
            <label key={o.id} className={x.choice}>
              <input type="radio" name="option" checked={option === o.id} onChange={() => setOption(o.id)} />
              <span><strong>{o.label}</strong></span>
              {o.extra > 0 && <em className={s.num}>+{sar(o.extra)}</em>}
            </label>
          ))}
        </fieldset>

        {vehicles.length ? (
          <label className={s.field}>
            <span>السيارة</span>
            <select className={s.input} value={vehicleId} onChange={(e) => setVehicleId(e.target.value)}>{vehicles.map((v) => (<option key={v.id} value={v.id}>{v.make} {v.year}، {v.plate}</option>))}</select>
          </label>
        ) : (
          <p className={x.warnBox} role="alert">لا توجد سيارة مسجلة.{' '}<Link to={href('vehicles')} go={() => go('vehicles')} className={x.inline}>أضف سيارتك</Link></p>
        )}

        <label className={s.field}>
          <span>ملاحظة للمزود (اختياري)</span>
          <textarea className={s.input} rows={2} maxLength={140} value={note} onChange={(e) => setNote(e.target.value)} placeholder="مثال: السيارة في القبو" />
        </label>

        <section className={x.receipt} aria-label="السعر المقدم">
          <h2 className={x.h2}>السعر قبل التأكيد</h2>
          <dl>
            <div><dt>أجرة الخدمة</dt><dd className={s.num}>{sar(price.base, 2)}</dd></div>
            {price.extra > 0 && (
              <div><dt>إضافات</dt><dd className={s.num}>{sar(price.extra, 2)}</dd></div>
            )}
            {needsDest && (
              <div><dt>مسافة النقل</dt><dd className={s.num}>{dest ? sar(price.distance, 2) : 'بعد اختيار الوجهة'}</dd></div>
            )}
            <div><dt>ضريبة القيمة المضافة 15%</dt><dd className={s.num}>{sar(price.vat, 2)}</dd></div>
            <div className={x.total}><dt>{missingDest ? 'الإجمالي قبل المسافة' : 'الإجمالي'}</dt><dd className={s.num}>{sar(price.total, 2)}</dd></div>
          </dl>
          <p className={x.help}>الدفع للمزود بعد انتهاء الخدمة.</p>
        </section>

        <button type="submit" className={`${s.btn} ${s.btnPrimary} ${x.cta}`} disabled={pending || busy || !vehicle}>{pending ? 'جارٍ إرسال الطلب' : 'اطلب المساعدة'}</button>
      </div>
    </form>
  );
}

/* ───────── trip ───────── */
function Trip({ job, onPause, onCancel, onRate, onCall, href, go }: { job: Job | null; onPause: () => void; onCancel: () => void; onRate: (stars: number, tags: string[]) => void; onCall: () => void; href: Href; go: Go; }) {
  const [stars, setStars] = useState(0);
  const [tags, setTags] = useState<string[]>([]);
  const [error, setError] = useState(false);

  if (!job) {
    return (
      <div className={x.pad}>
        <h1 className={x.srOnly}>الطلب الحالي</h1>
        <Empty
          icon="truck"
          title="لا يوجد طلب جارٍ"
          hint="عند تأكيد طلب ستتابع المزود هنا على الخريطة."
          action={
            <Link to={href('home')} go={() => go('home')} className={`${s.btn} ${s.btnPrimary}`}>اطلب مساعدة</Link>
          }
        />
      </div>
    );
  }

  const live = progressOf(job);
  const from = spotBy(job.from);
  const to = destBy(job.to);
  const provider = PROVIDERS[job.problem];
  const truck =
    live.phase === 'search' || live.phase === 'done' ? undefined : live.phase === 'haul' && to ? pointAt(routeOf(from, to), live.haul) : pointAt(routeOf(depotFor(from), from), live.approach);

  const headline = { search: 'نبحث عن أقرب مزود', coming: `يصلك خلال ${minutes(live.eta)}`, work: live.labels[live.step], haul: `تصل الوجهة خلال ${minutes(live.eta)}`, done: 'اكتملت الخدمة' }[live.phase];

  return (
    <>
      <Head title="متابعة الطلب" />
      <RoadMap from={from} to={to} truck={truck} hauling={live.phase === 'haul'} />
      <div className={x.tape} aria-hidden="true" />
      <div className={x.pad}>
        <section className={x.status}>
          <p role="status">{headline}</p>
          <small>طلب <span dir="ltr">{job.id}</span>، {problemBy(job.problem)?.name}{job.paused && live.phase !== 'done' ? '، المحاكاة متوقفة' : ''}</small>
          {live.phase !== 'done' && (
            <button type="button" className={`${s.btn} ${s.sm}`} onClick={onPause} aria-pressed={job.paused}>
              <Icon name={job.paused ? 'play' : 'pause'} size={16} />
              {job.paused ? 'استئناف' : 'إيقاف مؤقت'}
            </button>
          )}
        </section>

        {live.phase !== 'search' && (
          <section className={x.provider} aria-label="المزود">
            <span className={x.face} aria-hidden="true">{provider.name[0]}</span>
            <span>
              <strong>{provider.name}</strong>
              <small>{provider.truck}</small>
              <small>تقييم <span className={s.num}>{provider.rating}</span> من <span className={s.num}>{provider.jobs}</span> طلباً</small>
            </span>
            <button type="button" className={x.round} onClick={onCall} aria-label={`اتصال بالمزود ${provider.name}`}><Icon name="phone" /></button>
          </section>
        )}

        {live.phase === 'done' && (
          <form className={x.rate} onSubmit={(e) => { e.preventDefault(); if (!stars) setError(true); else onRate(stars, tags); }} >
            <h2 className={x.h2}>كيف كانت الخدمة؟</h2>
            <Stars value={stars} onPick={(n) => { setStars(n); setError(false); }} />
            {error && (
              <p className={x.error} role="alert">اختر عدد النجوم أولاً.</p>
            )}
            <div className={x.chips}>
              {RATE_TAGS.map((t) => (
                <button key={t} type="button" aria-pressed={tags.includes(t)} onClick={() => setTags((l) => (l.includes(t) ? l.filter((v) => v !== t) : [...l, t]))} >
                  {tags.includes(t) && <Icon name="check" size={14} />}
                  {t}
                </button>
              ))}
            </div>
            <p className={x.payRow}>المبلغ المستحق <b className={s.num}>{sar(job.price.total, 2)}</b></p>
            <button type="submit" className={`${s.btn} ${s.btnPrimary} ${x.cta}`}>أرسل التقييم وأغلق الطلب</button>
            <button type="button" className={`${s.btn} ${x.cta}`} onClick={() => onRate(0, [])}>أغلق دون تقييم</button>
          </form>
        )}

        <h2 className={x.h2}>خطوات العمل</h2>
        <ol className={x.steps}>
          {live.labels.map((label, i) => {
            const state = i < live.step ? 'done' : i === live.step ? 'now' : 'next';
            return (
              <li key={label} className={state === 'done' ? x.stepDone : state === 'now' ? x.stepNow : undefined}>
                <i aria-hidden="true">{state === 'done' ? <Icon name="check" size={14} /> : i + 1}</i>
                <span>{label}</span>
                <small>{state === 'done' ? 'تم' : state === 'now' ? 'الآن' : 'لاحقاً'}</small>
              </li>
            );
          })}
        </ol>

        {job.note && <p className={x.help}>ملاحظتك: {job.note}</p>}
        {(live.phase === 'search' || live.phase === 'coming' || live.phase === 'work') && (
          <button type="button" className={`${s.btn} ${s.btnDanger} ${x.cta}`} onClick={onCancel}>إلغاء الطلب</button>
        )}
      </div>
    </>
  );
}

/* ───────── history ───────── */
type Filter = 'all' | 'done' | 'cancelled';
const FILTERS: { id: Filter; label: string }[] = [{ id: 'all', label: 'الكل' }, { id: 'done', label: 'مكتملة' }, { id: 'cancelled', label: 'ملغاة' }];

const statusLabel = (r: Record_) => (r.status === 'done' ? 'مكتمل' : 'ملغى');

function History({ list, href, go }: { list: Record_[]; href: Href; go: Go }) {
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const shown = list.filter((r) => (filter === 'all' || r.status === filter) && `${r.id} ${r.from} ${r.to} ${problemBy(r.problem)?.name} ${r.vehicle}`.toLowerCase().includes(query.trim().toLowerCase()));
  const spent = list.reduce((n, r) => n + r.total, 0);
  return (
    <>
      <Head title="طلباتي السابقة" />
      <div className={x.pad}>
        <p className={x.help}>دفعت حتى الآن <b className={s.num}>{sar(spent, 2)}</b></p>
        <label className={s.field}><span>ابحث بالموقع أو الخدمة أو رقم الطلب</span><input type="search" className={s.input} value={query} onChange={(e) => setQuery(e.target.value)} /></label>
        <div className={x.chips} role="group" aria-label="تصفية الطلبات">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>{f.label}</button>
          ))}
        </div>
        {!list.length ? (
          <Empty icon="clock" title="لا توجد طلبات بعد" hint="تظهر هنا طلباتك بعد إغلاقها." />
        ) : !shown.length ? (
          <Empty icon="search" title="لا نتائج مطابقة" action={ <button type="button" className={s.btn} onClick={() => { setQuery(''); setFilter('all'); }} > مسح البحث </button> } />
        ) : (
          <ul className={x.records}>
            {shown.map((r) => (
              <li key={r.id}>
                <Link to={href('history', r.id)} go={() => go('history', r.id)} className={x.record}>
                  <ProblemArt id={r.problem} />
                  <span><strong>{problemBy(r.problem)?.name}</strong><small>{gDate(r.date)}، {r.from}</small></span>
                  <span className={x.recordEnd}><b className={s.num}>{sar(r.total, 2)}</b><small className={r.status === 'done' ? x.okText : x.badText}>{statusLabel(r)}</small></span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

function Detail({ record, onRate, href, go }: { record: Record_; onRate: (stars: number) => void; href: Href; go: Go }) {
  const rows: [string, string][] = [
    ['التاريخ', gDate(record.date, { day: 'numeric', month: 'long', year: 'numeric' })],
    ['من', record.from],
    ...(record.to ? ([['إلى', record.to]] as [string, string][]) : []),
    ['السيارة', record.vehicle],
    ['المزود', record.provider],
    ['الحالة', statusLabel(record)],
    [record.status === 'done' ? 'المدفوع شامل الضريبة' : 'رسوم الإلغاء', sar(record.total, 2)],
  ];
  return (
    <>
      <Head title={problemBy(record.problem)?.name ?? 'طلب'} back={{ to: href('history'), go: () => go('history'), label: 'طلباتي' }} />
      <div className={x.tape} aria-hidden="true" />
      <div className={x.pad}>
        <section className={x.receipt} aria-label="تفاصيل الطلب">
          <h2 className={x.h2}>طلب <span dir="ltr">{record.id}</span></h2>
          <dl>{rows.map(([k, v]) => (<div key={k}><dt>{k}</dt><dd>{v}</dd></div>))}</dl>
        </section>
        {record.status === 'done' && (
          <section className={x.rate}>
            <h2 className={x.h2}>{record.stars ? `تقييمك ${record.stars} من 5` : 'لم تقيّم هذه الخدمة'}</h2>
            <Stars value={record.stars} onPick={onRate} />
            {!!record.tags.length && <p className={x.help}>{record.tags.join('، ')}</p>}
          </section>
        )}
        <Link to={href('request', record.problem)} go={() => go('request', record.problem)} className={`${s.btn} ${s.btnPrimary} ${x.cta}`}>اطلب الخدمة نفسها</Link>
      </div>
    </>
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
    year: !/^\d{4}$/.test(year) || Number(year) < 1980 || Number(year) > thisYear + 1 ? `سنة بين 1980 و ${thisYear + 1}.` : '',
    plate: !/^[\u0621-\u064A](\s?[\u0621-\u064A]){2}\s?\d{1,4}$/.test(plate.trim()) ? 'ثلاثة أحرف عربية ثم حتى أربعة أرقام.' : plates.some((p) => p.replace(/\s/g, '') === plate.replace(/\s/g, '')) ? 'هذه اللوحة مسجلة مسبقاً.' : '',
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (errors.make || errors.year || errors.plate) return;
    run(() => onSave({ id: uid(), make: make.trim(), year: Number(year), color, plate: plate.trim(), main: false }), 500);
  };
  return (
    <form onSubmit={submit} noValidate className={x.form}>
      <label className={s.field}>
        <span>نوع السيارة</span>
        <input className={s.input} value={make} onChange={(e) => setMake(e.target.value)} placeholder="مثال: بيك أب" aria-invalid={tried && !!errors.make} />
        {tried && errors.make && <small className={x.error}>{errors.make}</small>}
      </label>
      <label className={s.field}>
        <span>سنة الصنع</span>
        <input className={s.input} inputMode="numeric" dir="ltr" maxLength={4} value={year} onChange={(e) => setYear(e.target.value)} aria-invalid={tried && !!errors.year} />
        {tried && errors.year && <small className={x.error}>{errors.year}</small>}
      </label>
      <label className={s.field}>
        <span>اللون</span>
        <select className={s.input} value={color} onChange={(e) => setColor(e.target.value)}>{['أبيض', 'أسود', 'رمادي', 'فضي', 'أحمر', 'أزرق'].map((c) => (<option key={c}>{c}</option>))}</select>
      </label>
      <label className={s.field}>
        <span>رقم اللوحة</span>
        <input className={s.input} value={plate} onChange={(e) => setPlate(e.target.value)} placeholder="ب ح ر 1234" aria-invalid={tried && !!errors.plate} />
        {tried && errors.plate && <small className={x.error}>{errors.plate}</small>}
      </label>
      <button type="submit" className={`${s.btn} ${s.btnPrimary} ${x.cta}`} disabled={pending}>{pending ? 'جارٍ الحفظ' : 'احفظ السيارة'}</button>
    </form>
  );
}

function Vehicles({ list, onMain, onRemove, onAdd }: { list: Vehicle[]; onMain: (id: string) => void; onRemove: (v: Vehicle) => void; onAdd: () => void }) {
  return (
    <>
      <Head title="سياراتي" />
      <div className={x.pad}>
        {!list.length ? (
          <Empty icon="truck" title="لم تضف سيارة بعد" hint="نحتاج اللوحة والنوع ليتعرف المزود على سيارتك." />
        ) : (
          <ul className={x.cars}>
            {list.map((v) => (
              <li key={v.id} className={v.main ? x.carMain : undefined}>
                <div><strong>{v.make} <span className={s.num}>{v.year}</span></strong><small>{v.color}{v.main ? '، الأساسية' : ''}</small></div>
                <span className={x.plate}>{v.plate}</span>
                <div className={x.carActions}>
                  <button type="button" className={`${s.btn} ${s.sm}`} disabled={v.main} onClick={() => onMain(v.id)}>{v.main ? 'أساسية' : 'اجعلها الأساسية'}</button>
                  <button type="button" className={x.round} onClick={() => onRemove(v)} aria-label={`حذف ${v.make} ${v.plate}`}><Icon name="trash" /></button>
                </div>
              </li>
            ))}
          </ul>
        )}
        <button type="button" className={`${s.btn} ${s.btnPrimary} ${x.cta}`} onClick={onAdd}><Icon name="plus" size={18} />أضف سيارة</button>
      </div>
    </>
  );
}

/* ───────── app ───────── */
type Overlay = { kind: 'add' } | { kind: 'call' } | { kind: 'cancel' } | { kind: 'remove'; vehicle: Vehicle } | null;

const TITLES: Record<Page, string> = { home: 'الرئيسية', request: 'طلب خدمة', trip: 'متابعة الطلب', history: 'طلباتي', vehicles: 'سياراتي' };

export default function Satha() {
  const { page, param, go, href } = useRoute<Page>('satha', PAGES, 'home');
  const [vehicles, setVehicles] = usePersisted<Vehicle[]>('satha:vehicles', SEED_VEHICLES);
  const [job, setJob] = usePersisted<Job | null>('satha:job', null);
  const [history, setHistory] = usePersisted<Record_[]>('satha:history', seedHistory);
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [toast, notify]: readonly [ReturnType<typeof useToast>[0], Notify] = useToast();
  useTitle(`${TITLES[page]} — سطحة`);

  const running = !!job && !job.paused && job.tick < progressOf(job).end;
  useEffect(() => { if (!running) return; const t = setInterval(() => setJob((j) => (j ? { ...j, tick: j.tick + 1 } : j)), 1000); return () => clearInterval(t); }, [running, setJob]);

  const close = () => setOverlay(null);
  const live = job ? progressOf(job) : null;

  const record = (j: Job, patch: Pick<Record_, 'status' | 'total' | 'stars' | 'tags'>): Record_ => ({
    id: j.id,
    date: todayIso(),
    problem: j.problem,
    vehicle: j.vehicle,
    from: spotBy(j.from).name,
    to: destBy(j.to)?.name ?? '',
    provider: progressOf(j).phase === 'search' ? 'لم يُعيّن' : PROVIDERS[j.problem].name,
    ...patch,
  });

  const rate = (stars: number, tags: string[]) => {
    if (!job) return;
    setHistory((l) => [record(job, { status: 'done', total: job.price.total, stars, tags }), ...l]);
    setJob(null);
    notify(stars ? 'شكراً، حُفظ تقييمك' : 'أُغلق الطلب');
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
      <Request key={problem.id} problem={problem} vehicles={vehicles} busy={!!job} href={href} go={go} onConfirm={(j) => { setJob(j); notify('استلمنا طلبك'); go('trip'); }} />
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
      />
    );
  } else if (page === 'history') {
    const found = history.find((r) => r.id === param);
    view = !param ? (
      <History list={history} href={href} go={go} />
    ) : found ? (
      <Detail record={found} href={href} go={go} onRate={(stars) => { setHistory((l) => l.map((r) => (r.id === found.id ? { ...r, stars } : r))); notify('حُفظ تقييمك'); }} />
    ) : (
      <Missing what="الطلب غير موجود" to={href('history')} go={() => go('history')} label="كل طلباتي" />
    );
  } else if (page === 'vehicles') {
    view = (
      <Vehicles
        list={vehicles}
        onAdd={() => setOverlay({ kind: 'add' })}
        onRemove={(vehicle) => setOverlay({ kind: 'remove', vehicle })}
        onMain={(id) => { setVehicles((l) => l.map((v) => ({ ...v, main: v.id === id }))); notify('تغيّرت السيارة الأساسية'); }}
      />
    );
  } else {
    view = <Home job={job} vehicle={vehicles.find((v) => v.main) ?? vehicles[0]} href={href} go={go} />;
  }

  const tabs: { id: Page; label: string; icon: IconName; count?: number }[] = [
    { id: 'home', label: 'المساعدة', icon: 'alert' },
    { id: 'trip', label: 'الطلب الحالي', icon: 'truck', count: job ? 1 : 0 },
    { id: 'history', label: 'طلباتي', icon: 'clock' },
    { id: 'vehicles', label: 'سياراتي', icon: 'settings' },
  ];

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      aside={
        <div className={x.aside}><strong>سطحة</strong><div className={x.tape} aria-hidden="true" /><p>مساعدة على الطريق بسعر تعرفه قبل التأكيد. كل الأسماء والأرقام في هذا النموذج خيالية.</p></div>
      }
      tabs={<TabBar items={tabs} current={page === 'request' ? 'home' : page} href={(p) => href(p)} go={(p) => go(p)} />}
      overlay={
        <>
          {overlay?.kind === 'add' && (
            <Sheet title="سيارة جديدة" onClose={close}>
              <VehicleForm plates={vehicles.map((v) => v.plate)} onSave={(v) => { setVehicles((l) => [...l, { ...v, main: !l.length }]); close(); notify('أُضيفت السيارة'); }} />
            </Sheet>
          )}
          {overlay?.kind === 'call' && job && (
            <Sheet title={`الاتصال بـ ${PROVIDERS[job.problem].name}`} onClose={close}>
              <p className={x.number} dir="ltr">{PROVIDERS[job.problem].phone}</p>
              <p className={x.help}>رقم خيالي للعرض، لا يتم إجراء أي اتصال.</p>
            </Sheet>
          )}
          {overlay?.kind === 'cancel' && live && (
            <Dialog title="إلغاء الطلب؟" onClose={close}>
              <p>{feeFor(live.phase) ? `تحرك المزود، لذلك تُحتسب رسوم إلغاء ${sar(feeFor(live.phase))}.` : 'لم يتحرك أحد بعد، الإلغاء مجاني.'}</p>
              <div className={s.row}>
                <button type="button" className={s.btn} onClick={close}>تراجع</button>
                <button type="button" className={`${s.btn} ${s.btnDanger}`} onClick={cancel}>نعم، ألغِ الطلب</button>
              </div>
            </Dialog>
          )}
          {overlay?.kind === 'remove' && (
            <Dialog title="حذف السيارة؟" onClose={close}>
              <p>ستُحذف {overlay.vehicle.make} ({overlay.vehicle.plate}) من قائمتك.</p>
              <div className={s.row}>
                <button type="button" className={s.btn} onClick={close}>تراجع</button>
                <button
                  type="button"
                  className={`${s.btn} ${s.btnDanger}`}
                  onClick={() => {
                    const gone = overlay.vehicle.id;
                    setVehicles((l) => { const rest = l.filter((v) => v.id !== gone); return rest.some((v) => v.main) ? rest : rest.map((v, i) => ({ ...v, main: i === 0 })); });
                    close();
                    notify('حُذفت السيارة');
                  }}
                >
                  احذف
                </button>
              </div>
            </Dialog>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      {view}
    </PhoneStage>
  );
}
