import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import '@fontsource/lalezar/400.css';
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { PhoneStage, Sheet, arCount, gDate, sar, timeLabel, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, uid, usePersisted, useRoute, useTitle, useToast, useStartBlank } from '../kit';
import { Link, s, Toast } from '../ui';
import x from './mishwar.module.css';

/* ───────── seed data ───────── */
interface Pt {
  x: number;
  y: number;
}
interface Spot extends Pt {
  id: string;
  name: string;
  area: string;
}

/* كل المواقع على تقاطعات شبكة الخريطة */
const spots: Spot[] = [
  { id: 'olaya', name: 'طريق العليا، مقابل برج المملكة', area: 'حي العليا', x: 200, y: 290 },
  { id: 'malqa', name: 'شارع وادي هجر', area: 'حي الملقا', x: 40, y: 50 },
  { id: 'sahafa', name: 'الرياض بارك، بوابة 3', area: 'حي العقيق', x: 120, y: 130 },
  { id: 'yasmin', name: 'شارع القادسية', area: 'حي الياسمين', x: 280, y: 50 },
  { id: 'airport', name: 'مطار الملك خالد، الصالة 5', area: 'طريق المطار', x: 360, y: 50 },
  { id: 'garden', name: 'حديقة الورود', area: 'حي الورود', x: 200, y: 130 },
  { id: 'nakheel', name: 'ممشى النخيل', area: 'حي النخيل', x: 120, y: 210 },
  { id: 'rawdah', name: 'شارع خالد بن الوليد', area: 'حي الروضة', x: 360, y: 210 },
  { id: 'sulaimania', name: 'شارع الأمير ممدوح', area: 'حي السليمانية', x: 280, y: 290 },
  { id: 'hospital', name: 'مستشفى الملك خالد للعيون', area: 'حي أم الحمام', x: 40, y: 290 },
  { id: 'station', name: 'محطة القطار', area: 'حي الملز', x: 360, y: 370 },
  { id: 'souq', name: 'سوق الزل', area: 'وسط المدينة', x: 120, y: 450 },
  { id: 'diplomatic', name: 'ساحة الكندي', area: 'الحي الدبلوماسي', x: 40, y: 450 },
];
const spotById = (id: string) => spots.find((p) => p.id === id) ?? spots[0];
const suggested = ['airport', 'station', 'souq', 'sahafa', 'hospital', 'garden'];

const classes = [
  { id: 'eco', name: 'اقتصادي', note: 'يارس، أكسنت', base: 8, perKm: 1.9, eta: 4 },
  { id: 'comfort', name: 'مريح', note: 'كامري، سوناتا', base: 12, perKm: 2.6, eta: 6 },
  { id: 'family', name: 'عائلي', note: 'حتى 6 ركاب وحقائب', base: 16, perKm: 3.2, eta: 8 },
  { id: 'premium', name: 'فاخر', note: 'سيدان كبيرة، 4 مقاعد', base: 24, perKm: 4.4, eta: 9 },
] as const;
type ClassId = (typeof classes)[number]['id'];
const classById = (id: ClassId) => classes.find((c) => c.id === id) ?? classes[0];

const drivers = [
  { name: 'سلطان العتيبي', car: 'تويوتا كامري 2022، أبيض لؤلؤي', plate: 'ح ك ل 4821', score: '4.87', rides: 3417, mobile: '0551234870' },
  { name: 'ماجد القحطاني', car: 'هيونداي إلنترا 2021، رمادي', plate: 'ن ق ر 1936', score: '4.62', rides: 1286, mobile: '0509871244' },
  { name: 'عبدالرحمن بن محمد آل مطرف الشهراني', car: 'جي إم سي يوكن 2020، أسود', plate: 'د س ط 7205', score: '4.71', rides: 5092, mobile: '0563340918' },
];

type Pay = 'wallet' | 'card' | 'cash';
const payments: { id: Pay; label: string; note: string; icon: IconName }[] = [
  { id: 'wallet', label: 'المحفظة', note: 'يُخصم من رصيدك عند الوصول', icon: 'wallet' },
  { id: 'card', label: 'مدى •••• 3318', note: 'تُخصم الأجرة من البطاقة', icon: 'card' },
  { id: 'cash', label: 'نقداً', note: 'تُدفع للسائق', icon: 'money' },
];
const payLabel = (p: Pay) => payments.find((m) => m.id === p)?.label ?? '';

type Phase = 'searching' | 'coming' | 'arrived' | 'trip' | 'rating';
interface Ride {
  id: string;
  from: string;
  to: string;
  classId: ClassId;
  fare: number;
  pay: Pay;
  driver: number;
  pin: string;
  phase: Phase;
  p: number;
}
interface Trip {
  id: string;
  date: string;
  minutes: number;
  from: string;
  to: string;
  classId: ClassId;
  fare: number;
  pay: Pay;
  driver: number;
  status: 'done' | 'cancelled';
  fee: number;
  rating: number;
  tip: number;
  tags: string[];
}
interface Money {
  id: string;
  title: string;
  amount: number;
  date: string;
}
interface Saved {
  id: string;
  kind: 'home' | 'work' | 'other';
  name: string;
  spot: string;
}

const kindIcon: Record<Saved['kind'], IconName> = { home: 'home', work: 'briefcase', other: 'pin' };

/* ───────── هندسة الطريق ───────── */
function route(a: Pt, b: Pt): Pt[] {
  const mid = 40 + 80 * Math.round(((a.x + b.x) / 2 - 40) / 80);
  const pts = [a, { x: mid, y: a.y }, { x: mid, y: b.y }, b];
  return pts.filter((p, i) => i === 0 || p.x !== pts[i - 1].x || p.y !== pts[i - 1].y);
}
const span = (a: Pt, b: Pt) => Math.abs(b.x - a.x) + Math.abs(b.y - a.y);
const pathLength = (pts: Pt[]) => pts.slice(1).reduce((sum, p, i) => sum + span(pts[i], p), 0);
const kmOf = (from: string, to: string) => Math.max(1, pathLength(route(spotById(from), spotById(to))) * 0.028);
const fareOf = (classId: ClassId, from: string, to: string) => {
  const c = classById(classId);
  return Math.max(12, Math.round((c.base + c.perKm * kmOf(from, to)) * 100) / 100);
};
const tripMinutes = (from: string, to: string) => Math.round(kmOf(from, to) * 1.6 + 3);
/* Local calendar date (toISOString would give yesterday between 00:00 and 03:00 in Riyadh) */
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const money2 = (n: number) => sar(n, 2);
const vatOf = (n: number) => (n * 15) / 115;

const t0 = today();
const seedTrip = (no: number, ago: number, minutes: number, from: string, to: string, classId: ClassId, pay: Pay, driver: number, rating: number, tip = 0, tags: string[] = []): Trip => ({
  id: `MS-${no}`,
  date: addDays(t0, -ago),
  minutes,
  from,
  to,
  classId,
  fare: fareOf(classId, from, to),
  pay,
  driver,
  status: 'done',
  fee: 0,
  rating,
  tip,
  tags,
});
const cancelled = (trip: Trip, fee: number): Trip => ({ ...trip, status: 'cancelled', fee });
const seedTrips: Trip[] = [
  seedTrip(584213, 1, 1097, 'sulaimania', 'malqa', 'comfort', 'wallet', 0, 5, 5, ['قيادة هادئة']),
  seedTrip(584106, 3, 452, 'malqa', 'sulaimania', 'eco', 'wallet', 1, 0),
  cancelled(seedTrip(583981, 6, 1273, 'sahafa', 'olaya', 'eco', 'card', 2, 0), 5),
  seedTrip(583907, 9, 838, 'olaya', 'hospital', 'eco', 'wallet', 1, 4),
  seedTrip(583744, 13, 338, 'malqa', 'airport', 'family', 'cash', 2, 4, 0, ['سيارة نظيفة']),
  cancelled(seedTrip(583612, 18, 1001, 'olaya', 'garden', 'eco', 'card', 0, 0), 0),
  seedTrip(583390, 24, 1345, 'diplomatic', 'yasmin', 'premium', 'card', 0, 5, 10, ['تعامل محترم']),
  seedTrip(583151, 30, 517, 'malqa', 'sulaimania', 'comfort', 'card', 1, 5),
  seedTrip(582876, 37, 1159, 'station', 'sahafa', 'eco', 'card', 2, 3),
  seedTrip(582540, 46, 724, 'rawdah', 'souq', 'eco', 'wallet', 0, 5),
  seedTrip(582217, 52, 1014, 'yasmin', 'garden', 'eco', 'cash', 1, 4),
  seedTrip(581964, 61, 397, 'station', 'sulaimania', 'comfort', 'card', 2, 5),
];
/* wallet rows are derived from the trips, plus two top-ups and one fare refund */
const seedMoney: Money[] = [
  ...seedTrips.flatMap((v) => [
    ...(v.tip && v.pay === 'wallet' ? [{ id: `tip-${v.id}`, title: `إكرامية ${v.id}`, amount: -v.tip, date: v.date }] : []),
    ...(v.status === 'done' && v.pay === 'wallet' ? [{ id: `pay-${v.id}`, title: `أجرة الرحلة ${v.id}`, amount: -v.fare, date: v.date }] : []),
    ...(v.fee ? [{ id: `fee-${v.id}`, title: `رسوم إلغاء ${v.id}`, amount: -v.fee, date: v.date }] : []),
  ]),
  { id: 'refund-MS-583907', title: 'فرق أجرة MS-583907', amount: 6.5, date: addDays(t0, -8) },
  { id: 'top-2', title: 'شحن المحفظة', amount: 75, date: addDays(t0, -16) },
  { id: 'top-1', title: 'شحن المحفظة', amount: 150, date: addDays(t0, -47) },
].sort((a, b) => b.date.localeCompare(a.date));

const seedSaved: Saved[] = [
  { id: 'home', kind: 'home', name: 'المنزل', spot: 'malqa' },
  { id: 'work', kind: 'work', name: 'العمل', spot: 'sulaimania' },
  { id: 'parents', kind: 'other', name: 'بيت الوالدين', spot: 'rawdah' },
  { id: 'dentist', kind: 'other', name: 'عيادة أسنان د. هند', spot: 'garden' },
  { id: 'rest', kind: 'other', name: 'استراحة أبو فهد', spot: 'nakheel' },
];

/** A count with its noun in the right Arabic form; 1 and 2 are words, so they carry no digit. */
const counted = (n: number, one: string, two: string, few: string, many: string) =>
  n === 1 || n === 2 ? arCount(n, one, two, few, many) : <><span className={s.num}>{n}</span> {n % 100 >= 3 && n % 100 <= 10 ? few : many}</>;
const approachStart = (p: Pt): Pt => ({ x: p.x > 200 ? p.x - 160 : p.x + 160, y: p.y > 250 ? p.y - 80 : p.y + 80 });

function pointAt(pts: Pt[], t: number) {
  let left = pathLength(pts) * Math.min(1, Math.max(0, t));
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const len = span(a, b);
    if (left <= len || i === pts.length - 1) {
      const k = len ? left / len : 0;
      return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, angle: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI };
    }
    left -= len;
  }
  return { ...pts[0], angle: 0 };
}

const durations: Partial<Record<Phase, number>> = { searching: 3500, coming: 14000, trip: 20000 };
const cancelFee = (r: Ride) => (r.phase === 'arrived' ? 10 : r.phase === 'coming' && r.p >= 0.35 ? 5 : 0);
const hashOf = (v: string) => [...v].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 100_003, 7);
const nowMinutes = () => {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
};

const copyText = (text: string, report: (message: string) => void) => {
  const fail = () => report('تعذر النسخ، حدّد النص وانسخه يدوياً');
  if (!navigator.clipboard) return fail();
  navigator.clipboard.writeText(text).then(() => report('نُسخ النص'), fail);
};

/* ───────── كشف المصاريف ───────── */
const billed = (v: Trip) => (v.status === 'done' ? v.fare : v.fee);
const monthLabel = (m: string) => gDate(`${m}-01`, { month: 'long', year: 'numeric' });

function downloadCsv(month: string, rows: Trip[]) {
  const cell = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const lines = [
    ['التاريخ', 'رقم الرحلة', 'من', 'إلى', 'كم', 'الأجرة (ر.س)', 'ضريبة القيمة المضافة (ر.س)', 'الدفع'],
    ...rows.map((v) => [v.date, v.id, spotById(v.from).name, spotById(v.to).name, v.status === 'done' ? kmOf(v.from, v.to).toFixed(1) : '0', billed(v).toFixed(2), vatOf(billed(v)).toFixed(2), v.status === 'done' ? payLabel(v.pay) : 'المحفظة (رسوم إلغاء)']),
  ];
  const url = URL.createObjectURL(new Blob(['\uFEFF' + lines.map((l) => l.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `mishwar-${month}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Statement({ trips }: { trips: Trip[] }) {
  const months = [...new Set(trips.filter(billed).map((v) => v.date.slice(0, 7)))].sort().reverse();
  const [picked, setPicked] = useState('');
  const month = months.includes(picked) ? picked : months[0];
  if (!month) return null;
  const rows = trips.filter((v) => v.date.startsWith(month) && billed(v));
  const total = rows.reduce((a, v) => a + billed(v), 0);
  return (
    <section className={x.statement} aria-label="كشف المصاريف">
      <h2 className={x.label}>كشف المصاريف</h2>
      <div className={x.chips} role="group" aria-label="الشهر">
        {months.map((m) => (
          <button key={m} type="button" className={x.chip} aria-pressed={m === month} onClick={() => setPicked(m)}>
            {monthLabel(m)}
          </button>
        ))}
      </div>
      <dl className={x.receipt}>
        <div className={x.total}>
          <dt>الأجرة ورسوم الإلغاء</dt>
          <dd>{money2(total)}</dd>
        </div>
        <div className={x.fine}>
          <dt>منها ضريبة القيمة المضافة 15%</dt>
          <dd>{money2(vatOf(total))}</dd>
        </div>
      </dl>
      <button type="button" className={`${x.btn} ${x.tap}`} onClick={() => downloadCsv(month, rows)}>
        <Icon name="receipt" />
        صدّر CSV
      </button>
    </section>
  );
}

/* ───────── الخريطة ───────── */
const gridIndex = Array.from({ length: 17 }, (_, i) => i - 6);
const city = (
  <g aria-hidden="true">
    <rect x={-700} y={-700} width={1800} height={1900} className={x.road} />
    {gridIndex.flatMap((i) =>
      gridIndex.map((j) => {
        const left = 49 + i * 80;
        const top = 59 + j * 80;
        const kind = Math.abs(i * 7 + j * 13 + i * j) % 11;
        const key = `${i}:${j}`;
        if (kind === 0)
          return (
            <g key={key}>
              <rect x={left} y={top} width={62} height={62} rx={10} className={x.park} />
              <circle cx={left + 18} cy={top + 20} r={8} className={x.tree} />
              <circle cx={left + 42} cy={top + 40} r={11} className={x.tree} />
            </g>
          );
        if (kind % 3 === 1)
          return (
            <g key={key} className={x.block}>
              <rect x={left} y={top} width={28} height={62} rx={5} />
              <rect x={left + 34} y={top} width={28} height={28} rx={5} />
              <rect x={left + 34} y={top + 34} width={28} height={28} rx={5} />
            </g>
          );
        return <rect key={key} x={left} y={top} width={62} height={62} rx={7} className={x.block} />;
      }),
    )}
    <path d="M-500 640 C -180 560 -40 420 70 400 S 260 330 330 240 S 500 60 900 -40" className={x.wadi} />
    <path d="M-700 210 H1100 M200 -700 V1200" className={x.avenue} />
  </g>
);

function Car({ at }: { at: { x: number; y: number; angle: number } }) {
  return (
    <g transform={`translate(${at.x} ${at.y}) rotate(${at.angle})`}>
      <rect x={-13} y={-8} width={26} height={16} rx={5} className={x.carBody} />
      <rect x={1} y={-6} width={6} height={12} rx={2} className={x.carGlass} />
      <rect x={-9} y={-6} width={4} height={12} rx={1.5} className={x.carGlass} />
    </g>
  );
}

function CityMap({ from, to, path, car, label }: { from: Spot; to?: Spot; path?: Pt[]; car?: { x: number; y: number; angle: number }; label: string }) {
  const shown: Pt[] = [from, ...(to ? [to] : []), ...(path ?? [])];
  const xs = shown.map((p) => p.x);
  const ys = shown.map((p) => p.y);
  const w = Math.max(240, Math.max(...xs) - Math.min(...xs) + 100);
  const h = Math.max(220, Math.max(...ys) - Math.min(...ys) + 120);
  const cx = (Math.max(...xs) + Math.min(...xs)) / 2;
  const cy = (Math.max(...ys) + Math.min(...ys)) / 2 - 10;
  return (
    <svg className={x.map} viewBox={`${cx - w / 2} ${cy - h / 2} ${w} ${h}`} role="img" aria-label={label}>
      {city}
      {path && <polyline points={path.map((p) => `${p.x},${p.y}`).join(' ')} className={x.route} />}
      <g transform={`translate(${from.x} ${from.y})`}>
        <circle r={6} className={x.fromDot} />
      </g>
      {to && (
        <g transform={`translate(${to.x} ${to.y})`}>
          <path d="M0 0 -10 -16 A12 12 0 1 1 10 -16 Z" className={x.toPin} />
          <circle cy={-22} r={4.5} className={x.toHole} />
        </g>
      )}
      {car && <Car at={car} />}
    </svg>
  );
}

/* ───────── أجزاء مشتركة ───────── */
function Blank({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className={x.blank}>
      <b>{title}</b>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}

type Cell = [label: string, value: string, unit?: string];

/* Taximeter strip; with `progress` it doubles as the trip progress bar */
function Meter({ cells, progress }: { cells: Cell[]; progress?: number }) {
  return (
    <dl
      className={x.meter}
      {...(progress === undefined
        ? {}
        : { role: 'progressbar', 'aria-label': 'تقدم الرحلة', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(progress * 100), 'aria-valuetext': cells.map((c) => c.join(' ')).join('، ') })}
    >
      {cells.map(([label, value, unit]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>
            <strong>{value}</strong>
            {unit && <span>{unit}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

const quoteCells = (classId: ClassId, from: string, to: string, fare: number): Cell[] => [
  ['أجرة البداية', Math.min(classById(classId).base, fare).toFixed(2), 'ر.س'],
  ['المسافة', kmOf(from, to).toFixed(1), 'كم'],
  ['الأجرة', fare.toFixed(2), 'ر.س'],
];

function PayKeys({ value, onChange }: { value: Pay; onChange: (p: Pay) => void }) {
  return (
    <div>
      <div className={x.keys3} role="group" aria-label="طريقة الدفع">
        {payments.map((m) => (
          <button key={m.id} type="button" className={x.key} aria-pressed={value === m.id} onClick={() => onChange(m.id)}>
            <Icon name={m.icon} size={18} />
            <span>{m.label}</span>
          </button>
        ))}
      </div>
      <p className={x.muted}>{payments.find((m) => m.id === value)?.note}</p>
    </div>
  );
}

function Stops({ from, to }: { from: string; to: string }) {
  return (
    <ul className={x.stops}>
      <li>
        <span className={x.hidden}>من </span>
        <b>{spotById(from).name}</b>
        <small>{spotById(from).area}</small>
      </li>
      <li>
        <span className={x.hidden}>إلى </span>
        <b>{spotById(to).name}</b>
        <small>{spotById(to).area}</small>
      </li>
    </ul>
  );
}

const rateTags = ['قيادة هادئة', 'سيارة نظيفة', 'التزام بالموعد', 'تعامل محترم'];
const tips = [0, 5, 10, 15];

function RatingForm({ driver, balance, onSubmit }: { driver: string; balance: number; onSubmit: (rating: number, tags: string[], tip: number) => void }) {
  const [stars, setStars] = useState(0);
  const [tags, setTags] = useState<string[]>([]);
  const [tip, setTip] = useState(0);
  const [error, setError] = useState(false);
  const [pending, run] = usePending();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!stars) return setError(true);
    run(() => onSubmit(stars, tags, tip));
  };
  return (
    <form className={s.stack} onSubmit={submit} noValidate>
      <div className={x.stars} role="group" aria-label={`تقييم ${driver}`}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            className={n <= stars ? x.starOn : x.star}
            aria-pressed={stars === n}
            aria-label={`${n} من 5`}
            onClick={() => {
              setStars(n);
              setError(false);
            }}
          >
            <Icon name="star" size={30} />
          </button>
        ))}
      </div>
      <p className={x.muted} aria-live="polite">
        {stars ? `تقييمك ${stars} من 5` : 'اختر عدد النجوم'}
      </p>
      {error && (
        <p className={x.error} role="alert">
          اختر تقييماً بالنجوم قبل الإرسال
        </p>
      )}
      <div className={x.chips} role="group" aria-label="ما الذي أعجبك؟">
        {rateTags.map((t) => (
          <button key={t} type="button" className={x.chip} aria-pressed={tags.includes(t)} onClick={() => setTags((all) => (all.includes(t) ? all.filter((v) => v !== t) : [...all, t]))}>
            {t}
          </button>
        ))}
      </div>
      <div>
        <p className={x.label}>إكرامية من المحفظة</p>
        <div className={x.chips} role="group" aria-label="إكرامية من المحفظة">
          {tips.map((t) => (
            <button key={t} type="button" className={x.chip} aria-pressed={tip === t} disabled={t > 0 && t > balance} onClick={() => setTip(t)}>
              {t ? money2(t) : 'بدون'}
            </button>
          ))}
        </div>
      </div>
      <button type="submit" className={`${x.btnPrimary} ${x.cta}`} disabled={pending}>
        {pending ? 'جارٍ الإرسال…' : 'أرسل التقييم'}
      </button>
    </form>
  );
}

function SpotPicker({ title, saved, exclude, onPick, onClose }: { title: string; saved: Saved[]; exclude: string | null; onPick: (spot: string) => void; onClose: () => void }) {
  const [q, setQ] = useState('');
  const term = q.trim();
  const found = spots.filter((p) => p.id !== exclude && (!term || `${p.name} ${p.area}`.includes(term)));
  const mine = term ? [] : saved.filter((v) => v.spot !== exclude);
  const ordered = term ? found : [...found].sort((a, b) => Number(suggested.includes(b.id)) - Number(suggested.includes(a.id)));
  return (
    <Sheet title={title} onClose={onClose}>
      <label className={s.field}>
        <span>ابحث عن حي أو معلم</span>
        <input className={`${s.input} ${x.input}`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="مثال: المطار" type="search" enterKeyHint="search" />
      </label>
      <ul className={x.list}>
        {mine.map((v) => (
          <li key={v.id}>
            <button type="button" className={x.rowBtn} onClick={() => onPick(v.spot)}>
              <span className={s.grow}>
                <b>{v.name}</b>
                <small>{spotById(v.spot).area}</small>
              </span>
              <Icon name={kindIcon[v.kind]} />
            </button>
          </li>
        ))}
        {ordered.map((p) => (
          <li key={p.id}>
            <button type="button" className={x.rowBtn} onClick={() => onPick(p.id)}>
              <span className={s.grow}>
                <b>{p.name}</b>
                <small>{p.area}</small>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {!found.length && (
        <Blank
          title="لا توجد نتائج"
          hint="ابحث باسم حي آخر"
          action={
            <button type="button" className={`${x.btn} ${x.tap}`} onClick={() => setQ('')}>
              مسح البحث
            </button>
          }
        />
      )}
    </Sheet>
  );
}

function PlaceForm({ slot, saved, onSave, onClose }: { slot: Saved['kind']; saved: Saved[]; onSave: (v: Omit<Saved, 'id'>) => void; onClose: () => void }) {
  const current = slot === 'other' ? undefined : saved.find((v) => v.kind === slot);
  const fixed = slot === 'home' ? 'المنزل' : slot === 'work' ? 'العمل' : null;
  const [name, setName] = useState(fixed ?? '');
  const [spot, setSpot] = useState(current?.spot ?? '');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const nameError = !name.trim() ? 'اكتب اسماً للمكان' : slot === 'other' && saved.some((v) => v.name === name.trim()) ? 'لديك مكان بهذا الاسم' : '';
  const spotError = spot ? '' : 'اختر موقع المكان';
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!nameError && !spotError) run(() => onSave({ kind: slot, name: name.trim(), spot }));
  };
  return (
    <Sheet title={fixed ? `عنوان ${fixed}` : 'إضافة مكان'} onClose={onClose}>
      <form className={s.stack} onSubmit={submit} noValidate>
        {!fixed && (
          <label className={s.field}>
            <span>اسم المكان</span>
            <input className={`${s.input} ${x.input}`} value={name} maxLength={30} onChange={(e) => setName(e.target.value)} aria-invalid={tried && !!nameError} placeholder="مثال: النادي" />
            {tried && nameError && <em className={x.error}>{nameError}</em>}
          </label>
        )}
        <label className={s.field}>
          <span>الموقع</span>
          <select className={`${s.input} ${x.input}`} value={spot} onChange={(e) => setSpot(e.target.value)} aria-invalid={tried && !!spotError}>
            <option value="">اختر من القائمة</option>
            {spots.map((p) => (
              <option key={p.id} value={p.id}>
                {p.area}، {p.name}
              </option>
            ))}
          </select>
          {tried && spotError && <em className={x.error}>{spotError}</em>}
        </label>
        {spot && (
          <div className={x.miniMap}>
            <CityMap from={spotById(spot)} label={`موقع ${spotById(spot).name} على الخريطة`} />
          </div>
        )}
        <button type="submit" className={`${x.btnPrimary} ${x.cta}`} disabled={pending}>
          {pending ? 'جارٍ الحفظ…' : 'حفظ المكان'}
        </button>
      </form>
    </Sheet>
  );
}

const tripText = (ride: Ride) => {
  const d = drivers[ride.driver];
  const left = ride.phase === 'trip' ? (1 - ride.p) * tripMinutes(ride.from, ride.to) : tripMinutes(ride.from, ride.to) + (ride.phase === 'coming' ? (1 - ride.p) * classById(ride.classId).eta : 0);
  return `رحلة مشوار ${ride.id}
السائق: ${d.name}
السيارة: ${d.car}، اللوحة ${d.plate}
من: ${spotById(ride.from).name}، ${spotById(ride.from).area}
إلى: ${spotById(ride.to).name}، ${spotById(ride.to).area}
الوصول المتوقع: ${timeLabel(nowMinutes() + Math.ceil(left))}`;
};

function ShareSheet({ title, text: initial, onClose }: { title: string; text: string; onClose: () => void }) {
  const [text] = useState(initial);
  const [copied, setCopied] = useState('');
  const copy = () => copyText(text, setCopied);
  return (
    <Sheet title={title} onClose={onClose}>
      <p className={x.shareText}>{text}</p>
      <div className={x.actions}>
        <a className={`${x.btnPrimary} ${x.tap}`} href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">
          <Icon name="share" />
          إرسال واتساب
        </a>
        <button type="button" className={`${x.btn} ${x.tap}`} onClick={copy}>
          <Icon name="copy" />
          نسخ
        </button>
      </div>
      <p className={x.muted} role="status">
        {copied}
      </p>
    </Sheet>
  );
}

function Screen({ title, sub, children }: { title: string; sub?: ReactNode; children: ReactNode }) {
  return (
    <div className={x.screen}>
      <header className={x.head}>
        <h1>{title}</h1>
        {sub && <p className={x.muted}>{sub}</p>}
      </header>
      {children}
    </div>
  );
}

const pages = ['home', 'ride', 'trips', 'places', 'wallet'] as const;
type Page = (typeof pages)[number];
const pageTitle: Record<Page, string> = { home: 'الخريطة', ride: 'رحلتك', trips: 'رحلاتي', places: 'أماكني', wallet: 'المحفظة' };
type Overlay = null | { k: 'pick'; end: 'from' | 'to' } | { k: 'place'; slot: Saved['kind'] } | { k: 'cancel' } | { k: 'share'; title: string; text: string };

export default function Mishwar() {
  const { page, param, go, href } = useRoute('mishwar', pages, 'home');
  const [draft, setDraft] = usePersisted<{ from: string; to: string }>('mishwar:draft:v2', { from: 'olaya', to: '' });
  const [ride, setRide] = usePersisted<Ride | null>('mishwar:ride:v2', null);
  const [trips, setTrips] = usePersisted<Trip[]>('mishwar:trips:v3', seedTrips);
  const [money, setMoney] = usePersisted<Money[]>('mishwar:money:v3', seedMoney);
  const [saved, setSaved] = usePersisted<Saved[]>('mishwar:saved:v2', seedSaved);
  const [pay, setPay] = usePersisted<Pay>('mishwar:pay:v2', 'wallet');
  const [classId, setClassId] = useState<ClassId>('eco');
  const [filter, setFilter] = useState<'all' | Trip['status']>('all');
  const [amount, setAmount] = useState('100');
  const [amountError, setAmountError] = useState('');
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [paused, setPaused] = useState(false);
  const [requesting, runRequest] = usePending();
  const [topping, runTopup] = usePending();
  const [toast, show] = useToast();
  const [undo, setUndo] = useState<{ text: string; restore: () => void } | null>(null);
  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), 7000);
    return () => clearTimeout(t);
  }, [undo]);
  useTitle(`${pageTitle[page]} | مشوار`);

  const balance = Math.round(money.reduce((a, m) => a + m.amount, 0) * 100) / 100;
  const phase = ride?.phase;
  const canCancel = phase === 'searching' || phase === 'coming' || phase === 'arrived';
  const close = () => setOverlay(null);

  /* المحاكاة: تتوقف أثناء نافذة الإلغاء كي تبقى الرسوم المعروضة هي المطبقة */
  const running = !!phase && !!durations[phase] && !paused && overlay?.k !== 'cancel';
  useEffect(() => {
    if (!running) return;
    const tick = matchMedia('(prefers-reduced-motion: reduce)').matches ? 2000 : 100;
    const timer = setInterval(() => {
      setRide((r) => {
        const total = r && durations[r.phase];
        return r && total ? { ...r, p: Math.min(1, r.p + tick / total) } : r;
      });
    }, tick);
    return () => clearInterval(timer);
  }, [running, setRide]);

  /* انتقالات الحالة. معرفات السجلات ثابتة فلا يتكرر الخصم */
  useEffect(() => {
    if (!ride || ride.p < 1) return;
    if (ride.phase === 'searching') setRide({ ...ride, phase: 'coming', p: 0 });
    else if (ride.phase === 'coming') setRide({ ...ride, phase: 'arrived', p: 0 });
    else if (ride.phase === 'trip') {
      const { id, from, to, classId: cls, fare, driver } = ride;
      const trip: Trip = { id, date: today(), minutes: nowMinutes(), from, to, classId: cls, fare, pay: ride.pay, driver, status: 'done', fee: 0, rating: 0, tip: 0, tags: [] };
      setTrips((all) => (all.some((v) => v.id === id) ? all : [trip, ...all]));
      if (ride.pay === 'wallet') {
        const entry = { id: `pay-${id}`, title: `أجرة الرحلة ${id}`, amount: -fare, date: today() };
        setMoney((all) => (all.some((v) => v.id === entry.id) ? all : [entry, ...all]));
      }
      setRide({ ...ride, phase: 'rating', p: 0 });
    }
  }, [ride, setRide, setTrips, setMoney]);

  const pickSpot = (end: 'from' | 'to', spot: string) => {
    setDraft((d) => (end === 'from' ? { from: spot, to: d.to === spot ? '' : d.to } : { ...d, to: spot }));
    close();
    if (end === 'to') go('ride');
  };
  const quickTo = (spot: string) => {
    setDraft((d) => ({ from: d.from !== spot ? d.from : spot === 'olaya' ? 'malqa' : 'olaya', to: spot }));
    go('ride');
  };

  const request = () => {
    if (!draft.to) return;
    runRequest(() => {
      const id = `MS-${Math.floor(600_000 + Math.random() * 400_000)}`;
      const h = hashOf(id);
      setPaused(false);
      setRide({ id, from: draft.from, to: draft.to, classId, fare: fareOf(classId, draft.from, draft.to), pay, driver: h % drivers.length, pin: String(1000 + (h % 9000)), phase: 'searching', p: 0 });
    }, 500);
  };

  const cancel = () => {
    if (!ride) return;
    const fee = cancelFee(ride);
    if (ride.phase !== 'searching') {
      const { id, from, to, classId: cls, fare, driver } = ride;
      setTrips((all) => [{ id, date: today(), minutes: nowMinutes(), from, to, classId: cls, fare, pay: ride.pay, driver, status: 'cancelled', fee, rating: 0, tip: 0, tags: [] }, ...all]);
    }
    if (fee) setMoney((all) => [{ id: `fee-${ride.id}`, title: `رسوم إلغاء ${ride.id}`, amount: -fee, date: today() }, ...all]);
    setRide(null);
    close();
    go('home');
    show(fee ? `أُلغيت الرحلة وخُصم ${money2(fee)} من المحفظة` : 'أُلغيت الرحلة دون رسوم');
  };

  const rate = (id: string, rating: number, tags: string[], tip: number) => {
    setTrips((all) => all.map((v) => (v.id === id ? { ...v, rating, tags, tip } : v)));
    if (tip) setMoney((all) => [{ id: `tip-${id}`, title: `إكرامية ${id}`, amount: -tip, date: today() }, ...all]);
    show('حُفظ التقييم');
  };
  const finish = () => {
    if (!ride) return;
    setRide(null);
    setDraft({ from: ride.to, to: '' });
    go('trips', ride.id);
  };

  const topup = (e: FormEvent) => {
    e.preventDefault();
    const value = Number(amount);
    if (!Number.isInteger(value) || value < 10 || value > 500) return setAmountError('أدخل مبلغاً صحيحاً بين 10 و500 ريال');
    setAmountError('');
    runTopup(() => {
      setMoney((all) => [{ id: uid(), title: 'شحن المحفظة', amount: value, date: today() }, ...all]);
      show(`أُضيف ${money2(value)} إلى رصيدك`);
    }, 900);
  };

  const savePlace = (v: Omit<Saved, 'id'>) => {
    setSaved((all) => (v.kind === 'other' ? [...all, { ...v, id: uid() }] : [...all.filter((o) => o.kind !== v.kind), { ...v, id: v.kind }]));
    close();
    show(`حُفظ ${v.name}`);
  };

  const removePlace = (place: Saved) => {
    setSaved((all) => all.filter((v) => v.id !== place.id));
    setUndo({ text: `حُذف ${place.name}`, restore: () => setSaved((all) => (all.some((v) => v.id === place.id) ? all : [...all, place])) });
  };
  // banner action: drop the seeded history, keep what the visitor recorded
  useStartBlank(() => {
    const seededTrips = new Set(seedTrips.map((v) => v.id));
    const seededMoney = new Set(seedMoney.map((v) => v.id));
    setTrips((all) => all.filter((v) => !seededTrips.has(v.id)));
    setMoney((all) => {
      const own = all.filter((v) => !seededMoney.has(v.id) && !seededTrips.has(v.id.replace(/^(pay|tip|fee)-/, '')));
      // without the seeded top-ups the visitor's own charges must not leave a debt
      return own.reduce((a, v) => a + v.amount, 0) < 0 ? own.filter((v) => v.amount > 0) : own;
    });
    setSaved((all) => all.filter((v) => !seedSaved.some((o) => o.id === v.id && o.name === v.name && o.spot === v.spot)));
    setUndo(null);
  });

  /* ───── خريطة الرحلة الحالية ───── */
  const pickup = spotById(ride?.from ?? draft.from);
  const dest = ride?.to || draft.to ? spotById(ride?.to ?? draft.to) : undefined;
  const approach = useMemo(() => route(approachStart(pickup), pickup), [pickup]);
  const main = dest ? route(pickup, dest) : undefined;
  const mapPath = phase === 'coming' || phase === 'arrived' ? approach : phase === 'searching' ? undefined : main;
  const carT = phase === 'arrived' || phase === 'rating' ? 1 : (ride?.p ?? 0);
  const car = mapPath && ride ? pointAt(mapPath, carT) : undefined;

  const driver = ride ? drivers[ride.driver] : drivers[0];
  const minutesLeft = !ride ? 0 : ride.phase === 'coming' ? Math.max(1, Math.ceil((1 - ride.p) * classById(ride.classId).eta)) : Math.max(1, Math.ceil((1 - ride.p) * tripMinutes(ride.from, ride.to)));
  const statusText: Record<Phase, string> = {
    searching: 'نبحث عن أقرب سائق',
    coming: 'السائق في الطريق إليك',
    arrived: 'وصل السائق إلى نقطة الالتقاط',
    trip: `في الطريق إلى ${dest?.area ?? ''}`,
    rating: 'وصلت إلى وجهتك',
  };
  const short = pay === 'wallet' && !!draft.to && balance < fareOf(classId, draft.from, draft.to);

  const pauseButton = (
    <button type="button" className={x.floating} aria-pressed={paused} onClick={() => setPaused((v) => !v)}>
      <Icon name={paused ? 'play' : 'pause'} size={16} />
      {paused ? 'استئناف المحاكاة' : 'إيقاف مؤقت'}
    </button>
  );

  /* ───── الصفحات ───── */
  let body: ReactNode;

  if (page === 'home') {
    const quick = saved.filter((v) => v.kind !== 'other').sort((a) => (a.kind === 'home' ? -1 : 1));
    body = (
      <div className={x.mapScreen}>
        <header className={x.bar}>
          <span className={x.brand}>مشوار</span>
          <Link to={href('wallet')} go={() => go('wallet')} className={x.barLink}>
            <span>الرصيد</span>
            <b>{money2(balance)}</b>
          </Link>
        </header>
        <div className={x.mapWrap}>
          <CityMap from={pickup} label={`خريطة المدينة، موقعك في ${pickup.area}`} />
        </div>
        <section className={x.panel}>
          <h1>إلى أين؟</h1>
          {ride ? (
            <>
              <p className={x.muted}>{statusText[ride.phase]}</p>
              <Link to={href('ride')} go={() => go('ride')} className={`${x.btnPrimary} ${x.cta}`}>
                متابعة رحلتك الجارية
              </Link>
            </>
          ) : (
            <>
              <div className={x.fields}>
              <button type="button" className={x.field} onClick={() => setOverlay({ k: 'pick', end: 'from' })}>
                <span className={x.dotFrom} />
                <span className={s.grow}>
                  <small>نقطة الالتقاط</small>
                  <b>{pickup.name}</b>
                </span>
                <Icon name="chevL" />
              </button>
              <button type="button" className={x.field} onClick={() => setOverlay({ k: 'pick', end: 'to' })}>
                <span className={x.dotTo} />
                <span className={s.grow}>
                  <small>الوجهة</small>
                  <b>{draft.to ? spotById(draft.to).name : 'اختر وجهتك'}</b>
                </span>
                <Icon name="search" />
              </button>
              </div>
              <div className={x.quick}>
                {quick.map((v) => (
                  <button key={v.id} type="button" className={x.key} onClick={() => quickTo(v.spot)}>
                    <Icon name={kindIcon[v.kind]} size={16} />
                    {v.name}
                  </button>
                ))}
                {draft.to && (
                  <Link to={href('ride')} go={() => go('ride')} className={x.key}>
                    عرض الأسعار
                  </Link>
                )}
              </div>
              <h2 className={x.label}>وجهات مقترحة</h2>
              <ul className={x.list}>
                {suggested
                  .filter((id) => id !== draft.from)
                  .slice(0, 3)
                  .map((id) => (
                    <li key={id}>
                      <button type="button" className={x.rowBtn} onClick={() => quickTo(id)}>
                        <span className={s.grow}>
                          <b>{spotById(id).name}</b>
                          <small>{spotById(id).area}</small>
                        </span>
                        <strong>{money2(fareOf('eco', draft.from, id))}</strong>
                      </button>
                    </li>
                  ))}
              </ul>
            </>
          )}
        </section>
      </div>
    );
  } else if (page === 'ride' && !ride && !draft.to) {
    body = (
      <Screen title="رحلتك">
        <Blank
          title="لا توجد رحلة جارية"
          hint="اختر وجهتك من الخريطة لتظهر الأسعار"
          action={
            <Link to={href('home')} go={() => go('home')} className={`${x.btnPrimary} ${x.cta}`}>
              اختيار وجهة
            </Link>
          }
        />
      </Screen>
    );
  } else if (page === 'ride') {
    body = (
      <div className={x.mapScreen}>
        <div className={x.mapWrap}>
          <CityMap from={pickup} to={phase === 'searching' ? undefined : dest} path={mapPath} car={car} label={ride ? statusText[ride.phase] : `الطريق من ${pickup.area} إلى ${dest?.area}`} />
          <Link to={href('home')} go={() => go('home')} className={x.back}>
            <Icon name="arrowR" />
            <span className={x.hidden}>العودة إلى الخريطة</span>
          </Link>
          {ride && durations[ride.phase] && pauseButton}
        </div>
        <section className={x.panel}>
          {!ride ? (
            <>
              <h1>اختر فئة الرحلة</h1>
              <Stops from={draft.from} to={draft.to} />
              <div className={x.classList} role="group" aria-label="فئة الرحلة">
                {classes.map((c) => (
                  <button key={c.id} type="button" className={x.classKey} aria-pressed={classId === c.id} onClick={() => setClassId(c.id)}>
                    <b>{c.name}</b>
                    <strong>{money2(fareOf(c.id, draft.from, draft.to))}</strong>
                    <small>يصل خلال {counted(c.eta, 'دقيقة واحدة', 'دقيقتين', 'دقائق', 'دقيقة')}</small>
                  </button>
                ))}
              </div>
              <p className={x.muted}>
                {classById(classId).note}. مدة الطريق حوالي {counted(tripMinutes(draft.from, draft.to), 'دقيقة واحدة', 'دقيقتين', 'دقائق', 'دقيقة')}
              </p>
              <Meter cells={quoteCells(classId, draft.from, draft.to, fareOf(classId, draft.from, draft.to))} />
              <PayKeys value={pay} onChange={setPay} />
              {pay === 'wallet' && <p className={x.muted}>رصيد المحفظة {money2(balance)}</p>}
              {short && (
                <p className={x.error} role="alert">
                  رصيد المحفظة لا يكفي. اشحنها أو اختر طريقة دفع أخرى.{' '}
                  <Link to={href('wallet')} go={() => go('wallet')} className={x.textLink}>
                    شحن المحفظة
                  </Link>
                </p>
              )}
              <button type="button" className={`${x.btnPrimary} ${x.cta}`} disabled={short || requesting} onClick={request}>
                {requesting ? 'جارٍ إرسال الطلب…' : `اطلب ${classById(classId).name}، ${money2(fareOf(classId, draft.from, draft.to))}`}
              </button>
              <p className={x.fine}>الأجرة تشمل ضريبة القيمة المضافة 15%</p>
              <button
                type="button"
                className={`${x.btn} ${x.tap}`}
                onClick={() => setOverlay({ k: 'share', title: 'إرسال السعر', text: `مشوار، أجرة ${classById(classId).name}: ${money2(fareOf(classId, draft.from, draft.to))}\nمن: ${spotById(draft.from).name}، ${spotById(draft.from).area}\nإلى: ${spotById(draft.to).name}، ${spotById(draft.to).area}\nالمسافة: ${kmOf(draft.from, draft.to).toFixed(1)} كم` })}
              >
                <Icon name="share" />
                أرسل السعر
              </button>
            </>
          ) : (
            <>
              <h1 aria-live="polite">{statusText[ride.phase]}</h1>
              {ride.phase === 'trip' ? (
                <Meter
                  progress={ride.p}
                  cells={[
                    ['قُطع', (kmOf(ride.from, ride.to) * ride.p).toFixed(1), 'كم'],
                    ['بقي', (kmOf(ride.from, ride.to) * (1 - ride.p)).toFixed(1), 'كم'],
                    ['الأجرة', ride.fare.toFixed(2), 'ر.س'],
                  ]}
                />
              ) : ride.phase === 'rating' ? (
                <Meter cells={quoteCells(ride.classId, ride.from, ride.to, ride.fare)} />
              ) : (
                <Meter
                  progress={ride.phase === 'arrived' ? undefined : ride.p}
                  cells={[
                    ride.phase === 'arrived' ? ['السائق', 'وصل'] : ['يصل خلال', String(ride.phase === 'coming' ? minutesLeft : classById(ride.classId).eta), 'د'],
                    ['الفئة', classById(ride.classId).name],
                    ['الأجرة', ride.fare.toFixed(2), 'ر.س'],
                  ]}
                />
              )}
              {ride.phase === 'searching' && <p className={x.muted}>نرسل طلبك إلى السائقين القريبين من {pickup.area}.</p>}
              {ride.phase !== 'searching' && (
                <div className={x.driver}>
                  <span className={x.avatar} aria-hidden="true">{driver.name[0]}</span>
                  <span className={s.grow}>
                    <b>{driver.name}</b>
                    <small>
                      {driver.car}، تقييم <span className={s.num}>{driver.score}</span>، <span className={s.num}>{driver.rides.toLocaleString('en-US')}</span> رحلة
                    </small>
                  </span>
                  <span className={x.plate}>{driver.plate}</span>
                </div>
              )}
              {(ride.phase === 'coming' || ride.phase === 'arrived') && (
                <div className={x.pin}>
                  <span>
                    <b>رمز الرحلة</b>
                    <small>أعطه للسائق عند الركوب</small>
                  </span>
                  <span className={x.digits} dir="ltr">
                    {ride.pin}
                  </span>
                </div>
              )}
              {ride.phase === 'arrived' && (
                <button type="button" className={`${x.btnPrimary} ${x.cta}`} onClick={() => setRide({ ...ride, phase: 'trip', p: 0 })}>
                  ركبت السيارة، ابدأ الرحلة
                </button>
              )}
              {ride.phase !== 'searching' && ride.phase !== 'rating' && (
                <div className={x.actions}>
                  <button type="button" className={`${x.btn} ${x.tap}`} onClick={() => setOverlay({ k: 'share', title: 'إرسال تفاصيل الرحلة', text: tripText(ride) })}>
                    <Icon name="share" />
                    أرسل تفاصيل الرحلة
                  </button>
                  <a className={`${x.btn} ${x.tap}`} href={`tel:${driver.mobile}`}>
                    <Icon name="phone" />
                    اتصل <span className={s.num} dir="ltr">{driver.mobile}</span>
                  </a>
                </div>
              )}
              {canCancel && (
                <button type="button" className={`${x.btnDanger} ${x.tap}`} onClick={() => setOverlay({ k: 'cancel' })}>
                  ألغِ الرحلة
                </button>
              )}
              {ride.phase === 'rating' && (
                <>
                  <p className={x.muted}>{ride.pay === 'cash' ? 'ادفع للسائق نقداً' : `دُفع عبر ${payLabel(ride.pay)}`}</p>
                  <h2 className={x.label}>كيف كانت رحلتك مع {driver.name}؟</h2>
                  <RatingForm
                    driver={driver.name}
                    balance={balance}
                    onSubmit={(r, tags, tip) => {
                      rate(ride.id, r, tags, tip);
                      finish();
                    }}
                  />
                  <button type="button" className={`${x.btn} ${x.tap}`} onClick={finish}>
                    تخطي التقييم
                  </button>
                </>
              )}
            </>
          )}
        </section>
      </div>
    );
  } else if (page === 'trips' && param) {
    const trip = trips.find((v) => v.id === param);
    if (!trip) {
      body = (
        <Screen title="الإيصال">
          <Blank
            title="لم نجد هذه الرحلة"
            hint="رقم الرحلة غير موجود في سجلك"
            action={
              <Link to={href('trips')} go={() => go('trips')} className={`${x.btn} ${x.tap}`}>
                العودة إلى رحلاتي
              </Link>
            }
          />
        </Screen>
      );
    } else {
      const d = drivers[trip.driver];
      const done = trip.status === 'done';
      const base = Math.min(classById(trip.classId).base, trip.fare);
      const total = done ? trip.fare + trip.tip : trip.fee;
      const lines: [string, number][] = done
        ? [
            ['فتح العداد', base],
            [`المسافة ${kmOf(trip.from, trip.to).toFixed(1)} كم`, trip.fare - base],
            ...(trip.tip ? ([['إكرامية', trip.tip]] as [string, number][]) : []),
          ]
        : [['رسوم الإلغاء', trip.fee]];
      body = (
        <Screen title="إيصال الرحلة" sub={`${gDate(trip.date, { weekday: 'long', day: 'numeric', month: 'long' })}، ${timeLabel(trip.minutes)}`}>
          <Link to={href('trips')} go={() => go('trips')} className={x.textLink}>
            <Icon name="arrowR" size={16} />
            كل الرحلات
          </Link>
          <div className={x.printArea}>
          <h2 className={x.printOnly}>إيصال مشوار، {gDate(trip.date, { day: 'numeric', month: 'long', year: 'numeric' })}، {timeLabel(trip.minutes)}</h2>
          <div className={x.miniMap}>
            <CityMap from={spotById(trip.from)} to={spotById(trip.to)} path={route(spotById(trip.from), spotById(trip.to))} label={`مسار الرحلة من ${spotById(trip.from).area} إلى ${spotById(trip.to).area}`} />
          </div>
          <Stops from={trip.from} to={trip.to} />
          {done && <Meter cells={quoteCells(trip.classId, trip.from, trip.to, trip.fare)} />}
          <dl className={x.receipt}>
            {lines.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{money2(v)}</dd>
              </div>
            ))}
            <div className={x.total}>
              <dt>الإجمالي</dt>
              <dd>{money2(total)}</dd>
            </div>
            <div className={x.fine}>
              <dt>منها ضريبة القيمة المضافة 15%</dt>
              <dd>{money2(vatOf(billed(trip)))}</dd>
            </div>
            <div>
              <dt>الدفع</dt>
              <dd>{!done ? (trip.fee ? 'المحفظة' : 'لا يوجد') : payLabel(trip.pay)}</dd>
            </div>
            <div>
              <dt>الفئة</dt>
              <dd>{classById(trip.classId).name}</dd>
            </div>
            <div>
              <dt>رقم الرحلة</dt>
              <dd className={s.num}>{trip.id}</dd>
            </div>
          </dl>
          <div className={x.driver}>
            <span className={x.avatar} aria-hidden="true">{d.name[0]}</span>
            <span className={s.grow}>
              <b>{d.name}</b>
              <small>{d.car}</small>
            </span>
            <span className={x.plate}>{d.plate}</span>
          </div>
          </div>
          <div className={x.actions}>
            <button type="button" className={`${x.btn} ${x.tap}`} onClick={() => window.print()}>
              <Icon name="receipt" />
              طباعة
            </button>
            <button
              type="button"
              className={`${x.btn} ${x.tap}`}
              onClick={() =>
                copyText(
                  [`إيصال مشوار ${trip.id}`, `${trip.date}، ${timeLabel(trip.minutes)}`, `من: ${spotById(trip.from).name}`, `إلى: ${spotById(trip.to).name}`, ...lines.map(([k, v]) => `${k}: ${money2(v)}`), `الإجمالي: ${money2(total)}`, `منها ضريبة القيمة المضافة 15%: ${money2(vatOf(billed(trip)))}`, `السائق: ${d.name}، اللوحة ${d.plate}`].join('\n'),
                  show,
                )
              }
            >
              <Icon name="copy" />
              نسخ الإيصال
            </button>
          </div>
          {done && trip.rating > 0 && (
            <p className={x.muted}>
              قيّمت الرحلة <span className={s.num}>{trip.rating}</span> من 5{trip.tags.length ? `: ${trip.tags.join('، ')}` : ''}
            </p>
          )}
          {done && !trip.rating && (
            <section>
              <h2 className={x.label}>قيّم هذه الرحلة</h2>
              <RatingForm
                driver={d.name}
                balance={balance}
                onSubmit={(r, tags, tip) => {
                  rate(trip.id, r, tags, tip);
                  if (ride?.id !== trip.id) return;
                  setRide(null);
                  setDraft({ from: trip.to, to: '' });
                }}
              />
            </section>
          )}
          <button type="button" className={`${x.btn} ${x.cta}`} disabled={!!ride} onClick={() => quickTo(trip.to)}>
            <Icon name="refresh" />
            {ride ? 'أنهِ رحلتك الحالية أولاً' : 'اطلب إلى الوجهة نفسها'}
          </button>
        </Screen>
      );
    }
  } else if (page === 'trips') {
    const list = trips.filter((v) => filter === 'all' || v.status === filter);
    body = (
      <Screen title="رحلاتي">
        <Statement trips={trips} />
        <div className={x.keys3} role="group" aria-label="تصفية الرحلات">
          {(
            [
              ['all', 'الكل'],
              ['done', 'مكتملة'],
              ['cancelled', 'ملغاة'],
            ] as const
          ).map(([id, label]) => (
            <button key={id} type="button" className={x.key} aria-pressed={filter === id} onClick={() => setFilter(id)}>
              {label}
            </button>
          ))}
        </div>
        {!list.length && <Blank title="لا توجد رحلات هنا" hint="رحلاتك تظهر بعد إنهائها أو إلغائها" />}
        {list.length > 0 && (
          <div>
            <ul className={x.rows}>
              {list.map((v) => (
                <li key={v.id}>
                  <Link to={href('trips', v.id)} go={() => go('trips', v.id)} className={x.tripRow}>
                    <span className={s.grow}>
                      <b>{spotById(v.to).name}</b>
                      <small>
                        من {spotById(v.from).area}، {gDate(v.date)}، {timeLabel(v.minutes)}
                      </small>
                      {v.status === 'cancelled' && <em className={x.tagBad}>ملغاة</em>}
                      {v.status === 'done' && !v.rating && <em className={x.tagWarn}>بانتظار تقييمك</em>}
                    </span>
                    <strong>{money2(v.status === 'done' ? v.fare + v.tip : v.fee)}</strong>
                  </Link>
                </li>
              ))}
            </ul>
            <p className={x.sum}>
              <span>{counted(list.length, 'رحلة واحدة', 'رحلتان', 'رحلات', 'رحلة')}</span>
              <span>المدفوع {money2(list.reduce((a, v) => a + (v.status === 'done' ? v.fare + v.tip : v.fee), 0))}</span>
            </p>
          </div>
        )}
      </Screen>
    );
  } else if (page === 'places') {
    const others = saved.filter((v) => v.kind === 'other');
    body = (
      <Screen title="أماكني">
        <ul className={x.rows}>
          {(['home', 'work'] as const).map((kind) => {
            const v = saved.find((o) => o.kind === kind);
            const label = kind === 'home' ? 'المنزل' : 'العمل';
            return (
              <li key={kind} className={x.placeRow}>
                <span className={s.grow}>
                  <b>{label}</b>
                  <small>{v ? `${spotById(v.spot).area}، ${spotById(v.spot).name}` : 'لم يُحدد بعد'}</small>
                </span>
                {v && (
                  <button type="button" className={x.iconBtn} disabled={!!ride} onClick={() => quickTo(v.spot)} aria-label={`اطلب رحلة إلى ${label}`}>
                    <Icon name="car" />
                  </button>
                )}
                <button type="button" className={x.iconBtn} onClick={() => setOverlay({ k: 'place', slot: kind })} aria-label={v ? `تعديل عنوان ${label}` : `تحديد عنوان ${label}`}>
                  <Icon name={v ? 'edit' : 'plus'} />
                </button>
                {v && (
                  <button type="button" className={x.iconBtn} onClick={() => removePlace(v)} aria-label={`حذف عنوان ${label}`}>
                    <Icon name="trash" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        <h2 className={x.label}>أماكن أخرى</h2>
        {!others.length && <Blank title="لا توجد أماكن إضافية" hint="احفظ النادي أو بيت صديق لتصل إليه أسرع" />}
        <ul className={x.rows}>
          {others.map((v) => (
            <li key={v.id} className={x.placeRow}>
              <span className={s.grow}>
                <b>{v.name}</b>
                <small>
                  {spotById(v.spot).area}، {spotById(v.spot).name}
                </small>
              </span>
              <button type="button" className={x.iconBtn} disabled={!!ride} onClick={() => quickTo(v.spot)} aria-label={`اطلب رحلة إلى ${v.name}`}>
                <Icon name="car" />
              </button>
              <button type="button" className={x.iconBtn} onClick={() => removePlace(v)} aria-label={`حذف ${v.name}`}>
                <Icon name="trash" />
              </button>
            </li>
          ))}
        </ul>
        <button type="button" className={`${x.btnPrimary} ${x.cta}`} onClick={() => setOverlay({ k: 'place', slot: 'other' })}>
          <Icon name="plus" />
          إضافة مكان
        </button>
      </Screen>
    );
  } else {
    body = (
      <Screen title="المحفظة">
        <div>
          <p className={x.balance}>
            <span>رصيدك الحالي</span>
            <strong>{money2(balance)}</strong>
          </p>
          {balance < 0 && <p className={x.error}>عليك مبلغ مستحق، اشحن المحفظة لتسديده</p>}
        </div>
        <form className={s.stack} onSubmit={topup} noValidate>
          <h2 className={x.label}>شحن الرصيد</h2>
          <div className={x.keys3} role="group" aria-label="مبالغ جاهزة">
            {[50, 100, 200].map((n) => (
              <button
                key={n}
                type="button"
                className={x.key}
                aria-pressed={amount === String(n)}
                onClick={() => {
                  setAmount(String(n));
                  setAmountError('');
                }}
              >
                {sar(n)}
              </button>
            ))}
          </div>
          <label className={s.field}>
            <span>المبلغ بالريال</span>
            <input className={`${s.input} ${x.input}`} inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.trim())} aria-invalid={!!amountError} />
            {amountError && (
              <em className={x.error} role="alert">
                {amountError}
              </em>
            )}
          </label>
          <button type="submit" className={`${x.btnPrimary} ${x.cta}`} disabled={topping}>
            {topping ? 'جارٍ الشحن…' : 'شحن المحفظة'}
          </button>
          <p className={x.fine}>الدفع محاكى: لا يُسحب أي مبلغ.</p>
        </form>
        <h2 className={x.label}>طريقة الدفع الافتراضية</h2>
        <PayKeys value={pay} onChange={setPay} />
        <h2 className={x.label}>سجل العمليات</h2>
        {!money.length && <Blank title="لا توجد عمليات بعد" />}
        <ul className={x.list}>
          {money.map((m) => (
            <li key={m.id} className={x.line}>
              <span className={s.grow}>
                <b>{m.title}</b>
                <small>{gDate(m.date)}</small>
              </span>
              <strong className={m.amount > 0 ? x.plus : undefined}>
                <span className={x.hidden}>{m.amount > 0 ? 'إضافة ' : 'خصم '}</span>
                <span className={s.num}>
                  {m.amount > 0 ? '+' : '−'}
                  {Math.abs(m.amount).toFixed(2)}
                </span>{' '}
                ر.س
              </strong>
            </li>
          ))}
        </ul>
      </Screen>
    );
  }

  const tab: Page = page === 'ride' ? 'home' : page;
  const fee = ride ? cancelFee(ride) : 0;

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      aside={
        <div className={x.aside}>
          <p className={x.wordmark}>مشوار</p>
          {ride && <p className={x.muted}>رحلتك الآن: {statusText[ride.phase]}</p>}
        </div>
      }
      tabs={
        <nav className={x.tabs} aria-label="أقسام التطبيق">
          {(
            [
              ['home', 'الخريطة', 'map'],
              ['trips', 'رحلاتي', 'receipt'],
              ['places', 'أماكني', 'pin'],
              ['wallet', 'المحفظة', 'wallet'],
            ] as const
          ).map(([id, label, icon]) => (
            <Link key={id} to={href(id)} go={() => go(id)} current={tab === id} className={x.tab}>
              <Icon name={icon} size={20} />
              <span>{label}</span>
              {id === 'home' && ride && <span className={x.live}>رحلة جارية</span>}
            </Link>
          ))}
        </nav>
      }
      overlay={
        <>
          {overlay?.k === 'pick' && (
            <SpotPicker title={overlay.end === 'to' ? 'اختر الوجهة' : 'اختر نقطة الالتقاط'} saved={saved} exclude={overlay.end === 'to' ? draft.from : null} onPick={(spot) => pickSpot(overlay.end, spot)} onClose={close} />
          )}
          {overlay?.k === 'place' && <PlaceForm slot={overlay.slot} saved={saved} onSave={savePlace} onClose={close} />}
          {overlay?.k === 'share' && <ShareSheet title={overlay.title} text={overlay.text} onClose={close} />}
          {overlay?.k === 'cancel' && ride && canCancel && (
            <Sheet title="إلغاء الرحلة؟" onClose={close}>
              <div className={s.stack}>
              <p>{fee ? 'تحرك السائق نحوك، لذلك تُطبق رسوم إلغاء تُخصم من المحفظة.' : 'يمكنك الإلغاء الآن دون أي رسوم.'}</p>
              <p className={x.fare}>
                <span>رسوم الإلغاء</span>
                <strong>{money2(fee)}</strong>
              </p>
              {fee > balance && <p className={x.error}>رصيدك {money2(balance)}، ويبقى {money2(fee - balance)} مستحقاً على المحفظة.</p>}
              <div className={x.actions}>
                <button type="button" className={`${x.btn} ${x.tap}`} onClick={close}>
                  أكمل الرحلة
                </button>
                <button type="button" className={`${x.btnDanger} ${x.tap}`} onClick={cancel}>
                  ألغِ الرحلة
                </button>
              </div>
              </div>
            </Sheet>
          )}
          {undo && (
            <div className={x.undo} role="status">
              <span>{undo.text}</span>
              <button
                type="button"
                onClick={() => {
                  undo.restore();
                  setUndo(null);
                }}
              >
                تراجع
              </button>
            </div>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      {body}
    </PhoneStage>
  );
}
