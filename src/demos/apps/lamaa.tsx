import '@fontsource/noto-kufi-arabic/700.css';
import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import { useEffect, useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent } from 'react';
import x from './lamaa.module.css';
import { PhoneStage, arCount, gDate, sar, timeLabel, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast } from '../ui';

const PAGES = ['home', 'book', 'track', 'washes', 'plan'] as const;
type Page = (typeof PAGES)[number];

type CarType = 'sedan' | 'suv' | 'pickup';
type PackId = 'quick' | 'full' | 'shine';
type PlanId = 'calm' | 'weekly' | 'family';
type Status = 'active' | 'done' | 'cancelled';

const CARS: { id: CarType; name: string; hint: string; extra: number }[] = [
  { id: 'sedan', name: 'سيدان', hint: 'سيارة صالون', extra: 0 },
  { id: 'suv', name: 'دفع رباعي', hint: 'عائلية مرتفعة', extra: 14 },
  { id: 'pickup', name: 'بيك أب', hint: 'بحوض خلفي', extra: 22 },
];

const PACKS: { id: PackId; name: string; price: number; minutes: number; tier: number; includes: string }[] = [
  { id: 'quick', name: 'غسلة سريعة', price: 37, minutes: 25, tier: 1, includes: 'هيكل خارجي وجنوط وتجفيف' },
  { id: 'full', name: 'داخلي وخارجي', price: 64, minutes: 45, tier: 2, includes: 'الغسلة السريعة مع المقاعد والأرضيات والزجاج' },
  { id: 'shine', name: 'لمعة كاملة', price: 118, minutes: 90, tier: 3, includes: 'داخلي وخارجي مع تلميع الطلاء وحماية مؤقتة' },
];

const ADDONS = [
  { id: 'seats', name: 'تنظيف المقاعد بالبخار', price: 38, minutes: 25 },
  { id: 'engine', name: 'تنظيف غرفة المحرك', price: 29, minutes: 15 },
  { id: 'scent', name: 'تعطير المقصورة', price: 9, minutes: 5 },
  { id: 'glass', name: 'طارد المطر للزجاج', price: 24, minutes: 10 },
];

const PLANS: { id: PlanId; name: string; washes: number; price: number; tier: number; note: string }[] = [
  { id: 'calm', name: 'الهادئة', washes: 4, price: 127, tier: 1, note: 'غسلة سريعة كل أسبوع' },
  { id: 'weekly', name: 'الأسبوعية', washes: 4, price: 209, tier: 2, note: 'داخلي وخارجي كل أسبوع' },
  { id: 'family', name: 'العائلية', washes: 8, price: 374, tier: 2, note: 'لسيارتين في البيت نفسه' },
];

const PLACES = [
  { id: 'home', label: 'البيت', district: 'حي النرجس', detail: 'موقف الفيلا، البوابة الرمادية' },
  { id: 'work', label: 'العمل', district: 'حي العليا', detail: 'القبو الثاني، موقف 214' },
  { id: 'other', label: 'مكان آخر', district: '', detail: '' },
];
const DISTRICTS = ['حي النرجس', 'حي العليا', 'حي الياسمين', 'حي الملقا', 'حي الصحافة', 'حي الروضة'];
const SLOTS = [8 * 60, 10 * 60, 12 * 60, 14 * 60, 16 * 60, 18 * 60, 20 * 60, 22 * 60];
const VAT = 0.15;

/* simulation clock in seconds: each stage starts at `at` */
const STAGES = [
  { at: 0, name: 'تأكد الحجز', note: 'بانتظار الموعد' },
  { at: 4, name: 'في الطريق', note: 'العربة تتجه إلى موقفك' },
  { at: 24, name: 'وصل المغسّل', note: 'فحص السيارة قبل البدء' },
  { at: 28, name: 'الغسيل', note: '' },
  { at: 48, name: 'اكتملت', note: 'السيارة جاهزة' },
];
const DONE_AT = 48;

interface Booking {
  id: string;
  car: CarType;
  pack: PackId;
  addons: string[];
  district: string;
  detail: string;
  date: string;
  slot: number;
  total: number;
  usedBalance: boolean;
  status: Status;
  tick: number;
  /** tracking preview has been started */
  live: boolean;
  rating: number;
  plate: string;
  color: string;
  phone: string;
}

interface Sub {
  plan: PlanId | null;
  balance: number;
  renews: string;
}

interface Draft {
  car: CarType;
  pack: PackId;
  addons: string[];
  place: string;
  district: string;
  detail: string;
  day: number;
  slot: number | null;
  phone: string;
  plate: string;
  color: string;
  useBalance: boolean;
}

const packOf = (id: PackId) => PACKS.find((p) => p.id === id) ?? PACKS[0];
const carOf = (id: CarType) => CARS.find((c) => c.id === id) ?? CARS[0];
const stageOf = (tick: number) => STAGES.reduce((i, st, n) => (tick >= st.at ? n : i), 0);
const washes = (n: number) => (n === 0 ? 'لا يوجد رصيد' : arCount(n, 'غسلة واحدة', 'غسلتان', 'غسلات', 'غسلة'));
const lossText = (n: number) =>
  n === 0 ? 'لا يوجد رصيد متبقٍ.' : `ستفقد ${arCount(n, 'غسلة واحدة متبقية', 'غسلتين متبقيتين', 'غسلات متبقية', 'غسلة متبقية')} في رصيدك.`;
const money = (n: number) => sar(n, 2);
const minutesText = (n: number) => `${n} ${n >= 3 && n <= 10 ? 'دقائق' : 'دقيقة'}`;

/** local calendar day: the UTC date is still yesterday between 00:00 and 03:00 in Riyadh */
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
/** Arabic and Persian digits to Latin */
const latinDigits = (v: string) => v.replace(/[٠-٩۰-۹]/g, (c) => String(c.charCodeAt(0) & 15));

const WASHERS = ['ريان خ.، عربة 3', 'عبدالمجيد ع.، عربة 11', 'فارس م.، عربة 7', 'تركي ش.، عربة 5'];
const washerOf = (id: string) => WASHERS[[...id].reduce((n, c) => n + c.charCodeAt(0), 0) % WASHERS.length];
const COLORS = ['أبيض', 'أسود', 'فضي', 'رمادي', 'أزرق', 'أحمر', 'بني'];

const minutesOf = (pack: PackId, addons: string[]) => packOf(pack).minutes + ADDONS.filter((a) => addons.includes(a.id)).reduce((n, a) => n + a.minutes, 0);
/** net, VAT and itemized lines of a stored booking */
function invoiceOf(b: Booking) {
  const lines: [string, number][] = [[b.usedBalance ? `${packOf(b.pack).name} (من الرصيد)` : packOf(b.pack).name, b.usedBalance ? 0 : packOf(b.pack).price]];
  if (carOf(b.car).extra) lines.push([`فرق حجم ${carOf(b.car).name}`, carOf(b.car).extra]);
  ADDONS.filter((a) => b.addons.includes(a.id)).forEach((a) => lines.push([a.name, a.price]));
  const net = b.total / (1 + VAT);
  return { lines, net, vat: b.total - net };
}

function messageOf(b: Booking) {
  const inv = invoiceOf(b);
  return [
    `حجز لمعة ${b.id}`,
    `التاريخ: ${gDate(b.date, { weekday: 'long', day: 'numeric', month: 'long' })}`,
    `الوقت: ${timeLabel(b.slot)}`,
    `السيارة: ${carOf(b.car).name}، ${b.color}`,
    `اللوحة: ${b.plate}`,
    `الحي: ${b.district}`,
    `الملاحظة: ${b.detail || 'لا توجد'}`,
    ...inv.lines.map(([name, v]) => `${name}: ${money(v)}`),
    `ضريبة القيمة المضافة 15%: ${money(inv.vat)}`,
    `الإجمالي: ${money(b.total)}`,
  ].join('\n');
}

function download(name: string, type: string, body: string) {
  const url = URL.createObjectURL(new Blob([body], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function icsOf(b: Booking) {
  const stamp = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, '');
  const start = new Date(new Date(`${b.date}T00:00:00+03:00`).getTime() + b.slot * 60_000);
  const end = new Date(start.getTime() + minutesOf(b.pack, b.addons) * 60_000);
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//lamaa//booking//AR',
    'BEGIN:VEVENT',
    `UID:${b.id}@lamaa`,
    `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(end)}`,
    `SUMMARY:غسيل السيارة ${b.id}`,
    `LOCATION:${b.district}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}

function csvOf(list: Booking[]) {
  const cell = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const rows = list.map((b) => {
    const inv = invoiceOf(b);
    const addons = ADDONS.filter((a) => b.addons.includes(a.id)).map((a) => a.name).join('، ');
    return [b.id, b.date, packOf(b.pack).name, addons, inv.net.toFixed(2), inv.vat.toFixed(2), b.total.toFixed(2), statusLabel(b)];
  });
  return '\uFEFF' + [['رقم الحجز', 'التاريخ', 'الباقة', 'الإضافات', 'الصافي', 'الضريبة', 'الإجمالي', 'الحالة'], ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
}

function priceOf(d: Draft, sub: Sub) {
  const pack = packOf(d.pack);
  const plan = PLANS.find((p) => p.id === sub.plan);
  const canUse = !!plan && sub.balance > 0 && plan.tier >= pack.tier;
  const covered = canUse && d.useBalance;
  const base = covered ? 0 : pack.price;
  const size = carOf(d.car).extra;
  const chosen = ADDONS.filter((a) => d.addons.includes(a.id));
  const extras = chosen.reduce((n, a) => n + a.price, 0);
  const net = base + size + extras;
  const vat = net * VAT;
  const minutes = pack.minutes + chosen.reduce((n, a) => n + a.minutes, 0);
  return { canUse, covered, base, size, chosen, vat, total: net + vat, minutes };
}

/** deterministic "already taken" slots, so the list differs by day without randomness */
function slotState(day: number, slot: number): 'open' | 'taken' | 'past' {
  const now = new Date();
  if (day === 0 && slot < now.getHours() * 60 + now.getMinutes() + 60) return 'past';
  return (slot / 120 + day * 3) % 5 === 0 ? 'taken' : 'open';
}

type SeedRow = [number, number, number, CarType, PackId, string[], boolean, Status, number, string, string, string?];
// id, days ago, hour, car, package, add-ons, from balance, status, rating, district, note, cancel reason
const SEEDS: SeedRow[] = [
  [24817, 4, 16, 'sedan', 'full', ['scent'], true, 'done', 5, 'حي النرجس', 'موقف الفيلا، البوابة الرمادية'],
  [24790, 11, 10, 'suv', 'shine', ['seats'], false, 'done', 4, 'حي الملقا', 'أمام المسجد'],
  [24752, 18, 8, 'suv', 'full', ['glass'], false, 'done', 0, 'حي العليا', 'مواقف الزوار خلف برج المكاتب، البوابة الشرقية، بجانب غرفة الحارس'],
  [24718, 25, 18, 'pickup', 'quick', ['engine'], false, 'done', 3, 'حي الياسمين', 'أمام البيت'],
  [24690, 32, 12, 'sedan', 'quick', [], false, 'cancelled', 0, 'حي العليا', 'القبو الثاني، موقف 214', 'العميل غير متواجد'],
  [24655, 40, 20, 'sedan', 'full', [], false, 'done', 5, 'حي النرجس', ''],
  [24648, 44, 12, 'pickup', 'full', [], false, 'done', 0, 'حي الروضة', 'جنب بقالة الركن'],
  [24633, 53, 14, 'suv', 'full', ['scent'], true, 'done', 4, 'حي الصحافة', 'المدخل الجانبي'],
  [24601, 61, 16, 'sedan', 'full', [], false, 'done', 5, 'حي النرجس', 'موقف الفيلا، البوابة الرمادية'],
  [24589, 63, 18, 'sedan', 'quick', ['glass'], false, 'done', 4, 'حي الياسمين', 'اتصل عند الوصول'],
];
type Stored = Booking & { reason?: string };
const seedBookings = (): Stored[] =>
  SEEDS.map(([no, ago, hour, car, pack, addons, usedBalance, status, rating, district, detail, reason]) => {
    const net = (usedBalance ? 0 : packOf(pack).price) + carOf(car).extra + ADDONS.filter((a) => addons.includes(a.id)).reduce((n, a) => n + a.price, 0);
    return { id: `LM-${no}`, car, pack, addons, district, detail, reason, usedBalance, status, rating, date: addDays(today(), -ago), slot: hour * 60, total: Math.round(net * (1 + VAT) * 100) / 100, live: false, tick: DONE_AT, plate: 'ر ح ن 4821', color: 'أبيض', phone: '' };
  });
const seedSub = (): Sub => ({ plan: 'weekly', balance: 2, renews: addDays(today(), 21) });

/* ───────── car art ───────── */
const BODY: Record<CarType, { body: string; glass: string[] }> = {
  sedan: {
    body: 'M24 138 L24 112 Q28 96 58 92 L104 86 Q132 56 168 54 L218 54 Q246 58 272 88 L318 96 Q338 101 338 120 L338 138 Z',
    glass: ['M118 86 Q140 64 168 63 L184 63 L184 86 Z', 'M194 63 L217 63 Q238 66 256 86 L194 86 Z'],
  },
  suv: {
    body: 'M24 138 L24 108 Q28 92 58 88 L92 84 Q108 46 140 42 L280 42 Q304 44 312 70 L332 92 Q338 100 338 116 L338 138 Z',
    glass: ['M106 82 Q118 53 142 52 L174 52 L174 82 Z', 'M184 52 L232 52 L232 82 L184 82 Z', 'M242 52 L278 52 Q294 54 300 82 L242 82 Z'],
  },
  pickup: {
    body: 'M24 138 L24 110 Q28 94 56 90 L94 86 Q108 50 136 46 L204 46 Q214 48 214 60 L214 90 L334 90 Q340 92 340 100 L340 138 Z',
    glass: ['M108 84 Q118 56 138 55 L156 55 L156 84 Z', 'M166 55 L202 55 L204 84 L166 84 Z'],
  },
};

const SPLATS = [
  [52, 122, 17, 9], [96, 108, 9, 6], [148, 126, 26, 10], [203, 112, 11, 8], [236, 130, 24, 9], [305, 114, 15, 10],
  [128, 98, 5, 4], [262, 100, 7, 5], [176, 74, 8, 5], [320, 132, 12, 7], [70, 100, 5, 3], [222, 72, 5, 4],
];

function Wheel({ cx }: { cx: number }) {
  return (
    <g>
      <circle cx={cx} cy={138} r={28} fill="#0d0d0d" stroke="#707070" strokeWidth="2" />
      <circle cx={cx} cy={138} r={13} fill="#a8a8a8" />
      {[0, 60, 120].map((a) => (
        <rect key={a} x={cx - 1.5} y={126} width={3} height={24} fill="#383838" transform={`rotate(${a} ${cx} 138)`} />
      ))}
    </g>
  );
}

function CarArt({ type, dirty }: { type: CarType; dirty: boolean }) {
  const shape = BODY[type];
  return (
    <svg viewBox="0 0 360 190" className={x.carArt} aria-hidden="true" focusable="false">
      <rect width="360" height="190" fill="#1f1f1f" />
      <rect y="166" width="360" height="24" fill="#0d0d0d" />
      <path d={shape.body} fill={dirty ? '#7a6248' : '#c4c4c4'} />
      {shape.glass.map((d) => (
        <path key={d} d={d} fill={dirty ? '#584836' : '#4a4a4a'} />
      ))}
      <rect x="28" y="106" width="16" height="10" fill="#f5f5f5" />
      <rect x="322" y="106" width="14" height="10" fill="#707070" />
      <path d="M126 122 H236" stroke={dirty ? '#584836' : '#707070'} strokeWidth="3" />
      <Wheel cx={90} />
      <Wheel cx={272} />
      {dirty && (
        <g fill="#a07c50">
          {SPLATS.map(([cx, cy, rx, ry]) => (
            <ellipse key={`${cx}-${cy}`} cx={cx} cy={cy} rx={rx} ry={ry} />
          ))}
        </g>
      )}
    </svg>
  );
}

/** Signature: drag the squeegee to compare the same car before and after washing. */
function Compare({ type }: { type: CarType }) {
  const [pos, setPos] = useState(52);
  const stage = useRef<HTMLDivElement>(null);
  const move = (e: ReactPointerEvent) => {
    const box = stage.current?.getBoundingClientRect();
    if (!box) return;
    setPos(Math.round(Math.max(0, Math.min(100, ((e.clientX - box.left) / box.width) * 100))));
  };
  return (
    <figure className={x.compare}>
      <div
        ref={stage}
        className={x.stage}
        role="img"
        aria-label={`مقارنة ${carOf(type).name} قبل الغسيل وبعده، الجزء النظيف ${pos} بالمئة`}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          move(e);
        }}
        onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && move(e)}
      >
        <CarArt type={type} dirty={false} />
        <div className={x.dirtyLayer} style={{ clipPath: `inset(0 0 0 ${pos}%)` }}>
          <CarArt type={type} dirty />
        </div>
        <span className={x.after}>بعد</span>
        <span className={x.before}>قبل</span>
        <span className={x.handle} style={{ left: `${pos}%` }} aria-hidden="true">
          <b>
            <Icon name="swap" size={20} />
          </b>
        </span>
      </div>
      <figcaption className={x.compareCtl}>
        <button type="button" onClick={() => setPos(100)} aria-pressed={pos === 100}>
          بعد
        </button>
        <input type="range" min={0} max={100} value={pos} onChange={(e) => setPos(Number(e.target.value))} aria-label="مقدار ما يظهر بعد الغسيل" />
        <button type="button" onClick={() => setPos(0)} aria-pressed={pos === 0}>
          قبل
        </button>
      </figcaption>
    </figure>
  );
}

/** wash punch card: a punched cell is a spent wash, the rest keep their number */
function PunchCard({ balance, of }: { balance: number; of: number }) {
  const cells = Math.max(of, balance);
  return (
    <div className={x.punches} role="img" aria-label={balance > of ? `المتبقي ${washes(balance)}` : `المتبقي ${balance} من ${of} غسلات`}>
      {Array.from({ length: cells }, (_, i) => (
        <span key={i}>{i < cells - balance ? <i /> : i + 1}</span>
      ))}
    </div>
  );
}

function CarPicker({ value, onChange }: { value: CarType; onChange: (c: CarType) => void }) {
  return (
    <div className={x.cars} role="group" aria-label="نوع السيارة">
      {CARS.map((c) => (
        <button key={c.id} type="button" aria-pressed={value === c.id} onClick={() => onChange(c.id)}>
          <svg viewBox="0 36 360 140" aria-hidden="true">
            <path d={BODY[c.id].body} />
            <circle cx="90" cy="138" r="28" />
            <circle cx="272" cy="138" r="28" />
          </svg>
          <strong>{c.name}</strong>
          <small>{c.extra ? `+${c.extra} ر.س` : 'السعر الأساسي'}</small>
        </button>
      ))}
    </div>
  );
}

/* van route on the schematic map */
const ROUTE: [number, number][] = [[320, 36], [236, 36], [236, 96], [128, 96], [128, 140], [46, 140]];

function along(t: number): [number, number] {
  const legs = ROUTE.slice(1).map((p, i) => Math.hypot(p[0] - ROUTE[i][0], p[1] - ROUTE[i][1]));
  let left = legs.reduce((a, b) => a + b, 0) * Math.max(0, Math.min(1, t));
  for (let i = 0; i < legs.length; i++) {
    if (left <= legs[i]) {
      const k = left / legs[i];
      return [ROUTE[i][0] + (ROUTE[i + 1][0] - ROUTE[i][0]) * k, ROUTE[i][1] + (ROUTE[i + 1][1] - ROUTE[i][1]) * k];
    }
    left -= legs[i];
  }
  return ROUTE[ROUTE.length - 1];
}

function RouteMap({ tick, district }: { tick: number; district: string }) {
  const t = (tick - STAGES[1].at) / (STAGES[2].at - STAGES[1].at);
  const [vx, vy] = along(t);
  const path = ROUTE.map((p) => p.join(',')).join(' ');
  return (
    <svg viewBox="0 0 360 180" className={x.map} role="img" aria-label={`خريطة توضيحية لمسار العربة إلى ${district}`}>
      <rect width="360" height="180" fill="#1f1f1f" />
      {[[20, 14, 90, 60], [140, 14, 70, 56], [262, 62, 80, 62], [150, 118, 96, 46], [18, 96, 74, 26], [266, 138, 76, 30]].map(([bx, by, w, h]) => (
        <rect key={`${bx}-${by}`} x={bx} y={by} width={w} height={h} fill="#2a2a2a" />
      ))}
      <polyline points={path} fill="none" stroke="#383838" strokeWidth="16" strokeLinejoin="round" strokeLinecap="round" />
      <polyline points={path} fill="none" stroke="#c08a55" strokeWidth="3" strokeDasharray="7 8" strokeLinecap="round" />
      <g transform="translate(46 140)">
        <path d="M0 0 C-12 -16 -12 -30 0 -30 C12 -30 12 -16 0 0Z" fill="#f5f5f5" />
        <circle cy="-20" r="4" fill="#141414" />
      </g>
      <g style={{ transform: `translate(${vx}px, ${vy}px)` }}>
        <circle r="17" fill="#c08a55" />
        <path d="M-9 4 V-6 H3 V-2 H7 L10 2 V4 Z" fill="#141414" />
        <circle cx="-5" cy="5" r="2.6" fill="#141414" />
        <circle cx="5" cy="5" r="2.6" fill="#141414" />
      </g>
    </svg>
  );
}

const STATUS_LABEL: Record<Status, string> = { active: 'مؤكد', done: 'مكتملة', cancelled: 'ملغاة' };
const statusLabel = (b: Booking) => (b.status === 'active' && b.live ? 'جارية' : STATUS_LABEL[b.status]);
const TITLES: Record<Page, string> = { home: 'الرئيسية', book: 'حجز غسلة', track: 'تتبع العربة', washes: 'غسلاتي', plan: 'الاشتراك' };
const NAV = [
  { id: 'home', label: 'الرئيسية', icon: 'home' },
  { id: 'book', label: 'احجز', icon: 'calendar' },
  { id: 'track', label: 'التتبع', icon: 'truck' },
  { id: 'washes', label: 'غسلاتي', icon: 'receipt' },
  { id: 'plan', label: 'الاشتراك', icon: 'wallet' },
] as const;
const newDraft = (): Draft => ({ car: 'sedan', pack: 'full', addons: [], place: 'home', district: PLACES[0].district, detail: PLACES[0].detail, day: 1, slot: null, phone: '', plate: '', color: COLORS[0], useBalance: true });

const firstOpen = () => {
  for (let day = 0; day < 5; day++) {
    const slot = SLOTS.find((t) => slotState(day, t) === 'open');
    if (slot !== undefined) return { day, slot };
  }
  return { day: 1, slot: SLOTS[0] };
};
const dayName = (day: number) => (day === 0 ? 'اليوم' : day === 1 ? 'غداً' : gDate(addDays(today(), day), { weekday: 'long' }));

export default function Lamaa() {
  const { page, param, go, href } = useRoute<Page>('lamaa', PAGES, 'home');
  const [bookings, setBookings] = usePersisted<Stored[]>('lamaa:visits', seedBookings);
  const [sub, setSub] = usePersisted<Sub>('lamaa:wallet', seedSub);
  const [draft, setDraft] = usePersisted<Draft>('lamaa:form', newDraft);
  const [errors, setErrors] = useState<{ district?: string; detail?: string; slot?: string; phone?: string; plate?: string }>({});
  const [filter, setFilter] = useState<'all' | Status>('all');
  const [query, setQuery] = useState('');
  const [confirm, setConfirm] = useState<{ kind: 'cancel'; id: string } | { kind: 'stop' } | { kind: 'plan'; id: PlanId } | null>(null);
  const [toast, notify] = useToast();
  const [pending, run] = usePending();

  const active = bookings.find((b) => b.status === 'active');
  const detail = page === 'washes' && param ? bookings.find((b) => b.id === param) : undefined;
  const plan = PLANS.find((p) => p.id === sub.plan);
  const price = priceOf(draft, sub);
  useTitle(`${detail ? `الغسلة ${detail.id}` : TITLES[page]} | لمعة`);

  const running = !!active && active.live;

  // a booking whose day has passed is complete and must not block new ones
  useEffect(() => {
    setBookings((list) => list.map((b) => (b.status === 'active' && b.date < today() ? { ...b, status: 'done', tick: DONE_AT } : b)));
  }, [setBookings]);

  // roll an expired subscription forward and refill its balance
  useEffect(() => {
    setSub((v) => {
      const current = PLANS.find((p) => p.id === v.plan);
      if (!current || v.renews >= today()) return v;
      let renews = v.renews;
      while (renews < today()) renews = addDays(renews, 30);
      return { ...v, renews, balance: current.washes };
    });
  }, [setSub]);
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => {
      setBookings((list) =>
        list.map((b) => {
          if (b.status !== 'active' || !b.live) return b;
          const tick = b.tick + 1;
          return { ...b, tick, status: tick >= DONE_AT ? 'done' : 'active' };
        }),
      );
    }, 1000);
    return () => clearInterval(t);
  }, [running, setBookings]);

  const patch = (p: Partial<Draft>) => {
    setDraft((d) => ({ ...d, ...p }));
    setErrors({});
  };
  const patchBooking = (id: string, p: Partial<Booking>) => setBookings((list) => list.map((b) => (b.id === id ? { ...b, ...p } : b)));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (!draft.district) next.district = 'اختر الحي';
    if (draft.detail.trim().length < 6) next.detail = 'صف مكان السيارة بستة أحرف على الأقل';
    if (draft.slot === null || slotState(draft.day, draft.slot) !== 'open') {
      const free = SLOTS.find((t) => slotState(draft.day, t) === 'open');
      next.slot = free === undefined ? 'لا مواعيد في هذا اليوم، اختر يوماً آخر' : `${draft.slot === null ? 'لم يحدد موعد' : 'الموعد محجوز'}، اختر ${timeLabel(free)}`;
    }
    const phone = latinDigits(draft.phone).replace(/\s/g, '');
    if (!/\d/.test(latinDigits(draft.plate))) next.plate = 'اكتب حروف اللوحة وأرقامها، مثل: ر ح ن 4821';
    if (!/^05\d{8}$/.test(phone)) next.phone = 'اكتب رقم جوال من 10 أرقام يبدأ بـ 05';
    setErrors(next);
    const slot = draft.slot;
    if (Object.keys(next).length || slot === null || active) return;
    run(() => {
      const booking: Booking = {
        id: `LM-${Math.max(24817, ...bookings.map((b) => Number(b.id.slice(3)) || 0)) + 1}`,
        plate: latinDigits(draft.plate).trim(),
        color: draft.color,
        phone,
        car: draft.car,
        pack: draft.pack,
        addons: draft.addons,
        district: draft.district,
        detail: draft.detail.trim(),
        date: addDays(today(), draft.day),
        slot,
        total: price.total,
        usedBalance: price.covered,
        status: 'active',
        tick: 0,
        live: false,
        rating: 0,
      };
      setBookings((list) => [booking, ...list]);
      if (price.covered) setSub((v) => ({ ...v, balance: Math.max(0, v.balance - 1) }));
      patch({ slot: null, addons: [] });
      notify('تأكد الحجز');
      go('track');
    }, 900);
  };

  const rebook = (b: Booking) => {
    patch({ car: b.car, pack: b.pack, addons: b.addons, place: 'other', district: b.district, detail: b.detail, plate: b.plate, color: b.color, slot: null });
    go('book');
  };

  const confirmAction = () => {
    if (!confirm) return;
    if (confirm.kind === 'cancel') {
      const b = bookings.find((i) => i.id === confirm.id);
      if (b?.status === 'active' && b.tick < STAGES[3].at) {
        patchBooking(b.id, { status: 'cancelled' });
        const refund = b.usedBalance && !!plan;
        if (refund) setSub((v) => ({ ...v, balance: Math.min(plan.washes, v.balance + 1) }));
        notify(refund ? 'ألغي الحجز وعادت الغسلة إلى رصيدك' : 'ألغي الحجز');
      } else {
        notify('بدأ الغسيل ولم يعد الإلغاء ممكناً', 'err');
      }
    } else if (confirm.kind === 'stop') {
      setSub({ plan: null, balance: 0, renews: '' });
      notify('توقف الاشتراك');
    } else {
      const chosen = PLANS.find((p) => p.id === confirm.id);
      if (chosen) {
        setSub(() => ({ plan: chosen.id, balance: chosen.washes, renews: addDays(today(), 30) }));
        notify(`اشتركت في الباقة ${chosen.name}`);
      }
    }
    setConfirm(null);
  };

  // seeded washes are recognised by their ids, the visitor's own bookings stay
  useStartBlank(() => {
    const seeded = new Set(seedBookings().map((b) => b.id));
    setBookings((list) => list.filter((b) => !seeded.has(b.id)));
    setSub({ plan: null, balance: 0, renews: '' });
    setDraft({ ...newDraft(), place: 'other', district: '', detail: '' });
    setErrors({});
    setQuery('');
    setFilter('all');
    setConfirm(null);
  });

  const rate = (b: Booking) => (
    <div className={x.rating} role="group" aria-label="تقييم الغسلة">
      <span>{b.rating ? `قيّمت هذه الغسلة ${b.rating} من 5` : 'قيّم الغسلة'}</span>
      <div>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            className={n <= b.rating ? x.starOn : ''}
            aria-pressed={b.rating === n}
            aria-label={`${n} من 5`}
            onClick={() => {
              patchBooking(b.id, { rating: n });
              notify('حُفظ التقييم');
            }}
          >
            <Icon name="star" size={22} />
          </button>
        ))}
      </div>
    </div>
  );

  const share = (b: Booking) => (
    <div className={x.share}>
      <button
        type="button"
        className={x.btn}
        onClick={() =>
          void (navigator.clipboard?.writeText(messageOf(b)) ?? Promise.reject()).then(
            () => notify('نُسخ الحجز'),
            () => notify('تعذر النسخ، اسمح للمتصفح بالوصول إلى الحافظة', 'err'),
          )
        }
      >
        انسخ للواتساب
      </button>
      {b.status === 'active' && (
        <button type="button" className={x.btn} onClick={() => download(`${b.id}.ics`, 'text/calendar;charset=utf-8', icsOf(b))}>
          أضف للتقويم
        </button>
      )}
    </div>
  );

  const soon = firstOpen();
  const homePage = (
    <>
      <header className={x.top}>
        <h1>لمعة</h1>
        <span className={x.where}>
          <Icon name="pin" size={16} />
          {draft.district || PLACES[0].district}، الرياض
        </span>
      </header>
      <div className={x.body}>
        {active ? (
          <Link to={href('track')} go={() => go('track')} className={x.live}>
            <Icon name="truck" />
            <span>
              <strong>{active.live ? STAGES[stageOf(active.tick)].name : 'موعدك القادم'}</strong>
              <small>
                {gDate(active.date, { weekday: 'long', day: 'numeric', month: 'long' })}، {timeLabel(active.slot)}، {packOf(active.pack).name}
              </small>
            </span>
            <Icon name="chevL" />
          </Link>
        ) : (
          <div className={x.next}>
            <p>
              أقرب موعد: {dayName(soon.day)} {timeLabel(soon.slot)}
            </p>
            <Link
              to={href('book')}
              go={() => {
                patch(soon);
                go('book');
              }}
              className={x.primary}
            >
              احجز غسلة
            </Link>
          </div>
        )}
        <CarPicker value={draft.car} onChange={(car) => patch({ car })} />
        <section>
          <h2>أسعار {carOf(draft.car).name}</h2>
          <ul className={x.priceList}>
            {PACKS.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => {
                    patch({ pack: p.id });
                    go('book');
                  }}
                >
                  <span>
                    <strong>{p.name}</strong>
                    <small>
                      {p.includes}، {p.minutes} دقيقة
                    </small>
                  </span>
                  <b>{money(p.price + carOf(draft.car).extra)}</b>
                </button>
              </li>
            ))}
          </ul>
          <p className={x.fine}>الأسعار قبل ضريبة القيمة المضافة 15%.</p>
        </section>
        <Link to={href('plan')} go={() => go('plan')} className={x.textLink}>
          {plan ? `${sub.balance ? `رصيدك ${washes(sub.balance)}` : 'انتهى رصيدك'}، الباقة ${plan.name}` : 'لا يوجد اشتراك، عرض الباقات'}
        </Link>
      </div>
    </>
  );

  const bookPage = (
    <div className={x.body}>
      <h1>حجز غسلة</h1>
      {active && (
        <p className={x.notice}>
          لديك حجز قائم. أكمله أو ألغه قبل تأكيد حجز جديد.{' '}
          <Link to={href('track')} go={() => go('track')} className={x.textLink}>
            عرض الحجز
          </Link>
        </p>
      )}
      <form className={x.form} onSubmit={submit} noValidate>
        <fieldset>
          <legend>السيارة</legend>
          <CarPicker value={draft.car} onChange={(car) => patch({ car })} />
        </fieldset>

        <div className={x.plateRow}>
          <label className={x.field}>
            اللوحة
            <input className={x.input} value={draft.plate} maxLength={12} onChange={(e) => patch({ plate: e.target.value })} aria-invalid={!!errors.plate} placeholder="ر ح ن 4821" />
            {errors.plate && <span className={x.error}>{errors.plate}</span>}
          </label>
          <label className={x.field}>
            لون السيارة
            <select className={x.input} value={draft.color} onChange={(e) => patch({ color: e.target.value })}>
              {COLORS.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
        </div>

        <fieldset>
          <legend>الباقة</legend>
          {PACKS.map((p) => (
            <label key={p.id} className={`${x.choice} ${draft.pack === p.id ? x.chosen : ''}`}>
              <input type="radio" name="pack" checked={draft.pack === p.id} onChange={() => patch({ pack: p.id })} />
              <span>
                <strong>{p.name}</strong>
                <small>
                  {p.includes}، نحو {p.minutes} دقيقة
                </small>
              </span>
              <b>{money(p.price + carOf(draft.car).extra)}</b>
            </label>
          ))}
        </fieldset>

        <fieldset>
          <legend>إضافات</legend>
          <div className={x.extras}>
          {ADDONS.map((a) => {
            const on = draft.addons.includes(a.id);
            return (
              <label key={a.id} className={`${x.choice} ${on ? x.chosen : ''}`}>
                <input type="checkbox" checked={on} onChange={() => patch({ addons: on ? draft.addons.filter((i) => i !== a.id) : [...draft.addons, a.id] })} />
                <span>
                  <strong>{a.name}</strong>
                  <small>تضيف {minutesText(a.minutes)}</small>
                </span>
                <b>{money(a.price)}</b>
              </label>
            );
          })}
          </div>
        </fieldset>

        <fieldset>
          <legend>الموقع</legend>
          <div className={x.chips}>
            {PLACES.map((p) => (
              <button key={p.id} type="button" aria-pressed={draft.place === p.id} onClick={() => patch({ place: p.id, district: p.district, detail: p.detail })}>
                <Icon name="pin" size={16} />
                {p.label}
              </button>
            ))}
          </div>
          <label className={x.field}>
            الحي
            <select className={x.input} value={draft.district} onChange={(e) => patch({ district: e.target.value })} aria-invalid={!!errors.district}>
              <option value="">اختر الحي</option>
              {DISTRICTS.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
            {errors.district && <span className={x.error}>{errors.district}</span>}
          </label>
          <label className={x.field}>
            الموقف
            <input className={x.input} value={draft.detail} onChange={(e) => patch({ detail: e.target.value })} aria-invalid={!!errors.detail} placeholder="رقم الموقف أو علامة قريبة" />
            {errors.detail && <span className={x.error}>{errors.detail}</span>}
          </label>
        </fieldset>

        <fieldset>
          <legend>الموعد</legend>
          <div className={x.days}>
            {[0, 1, 2, 3, 4].map((day) => (
              <button key={day} type="button" aria-pressed={draft.day === day} onClick={() => patch({ day, slot: null })}>
                <small>{dayName(day)}</small>
                <strong>{gDate(addDays(today(), day), { day: 'numeric', month: 'short' })}</strong>
              </button>
            ))}
          </div>
          {SLOTS.every((t) => slotState(draft.day, t) !== 'open') ? (
            <p className={x.notice}>لا مواعيد متاحة اليوم، اختر يوماً آخر.</p>
          ) : (
            <div className={x.slots}>
              {SLOTS.map((t) => {
                const state = slotState(draft.day, t);
                return (
                  <button key={t} type="button" disabled={state !== 'open'} aria-pressed={draft.slot === t && state === 'open'} onClick={() => patch({ slot: t })}>
                    {timeLabel(t)}
                    {state !== 'open' && <small>{state === 'taken' ? 'محجوز' : 'مضى'}</small>}
                  </button>
                );
              })}
            </div>
          )}
          {errors.slot && <span className={x.error}>{errors.slot}</span>}
        </fieldset>

        <label className={x.field}>
          رقم الجوال
          <input className={`${x.input} ${x.phone}`} inputMode="tel" autoComplete="off" maxLength={14} value={draft.phone} onChange={(e) => patch({ phone: e.target.value })} aria-invalid={!!errors.phone} placeholder="05xxxxxxxx" />
          {errors.phone && <span className={x.error}>{errors.phone}</span>}
        </label>

        <section className={x.receipt} aria-label="ملخص السعر">
          {price.canUse && (
            <label className={x.useBalance}>
              <input type="checkbox" checked={draft.useBalance} onChange={(e) => patch({ useBalance: e.target.checked })} />
              خصم غسلة من رصيدي ({washes(sub.balance)})
            </label>
          )}
          <dl>
            <div>
              <dt>{packOf(draft.pack).name}</dt>
              <dd>{price.covered ? 'من الرصيد' : money(price.base)}</dd>
            </div>
            {price.size > 0 && (
              <div>
                <dt>فرق حجم {carOf(draft.car).name}</dt>
                <dd>{money(price.size)}</dd>
              </div>
            )}
            {price.chosen.map((a) => (
              <div key={a.id}>
                <dt>{a.name}</dt>
                <dd>{money(a.price)}</dd>
              </div>
            ))}
            <div>
              <dt>ضريبة القيمة المضافة 15%</dt>
              <dd>{money(price.vat)}</dd>
            </div>
            <div className={x.total}>
              <dt>الإجمالي، {price.minutes} دقيقة</dt>
              <dd>{money(price.total)}</dd>
            </div>
          </dl>
          <button type="submit" className={`${x.primary} ${x.wide}`} disabled={pending || !!active}>
            {pending ? 'جارٍ التأكيد…' : 'أكّد الحجز'}
          </button>
        </section>
      </form>
    </div>
  );

  const shown = active ?? (bookings[0]?.status === 'done' && bookings[0].live && bookings[0].date >= today() ? bookings[0] : undefined);
  const stage = shown ? stageOf(shown.tick) : 0;
  const washPct = shown ? Math.round(Math.max(0, Math.min(1, (shown.tick - STAGES[3].at) / (DONE_AT - STAGES[3].at))) * 100) : 0;
  const trackPage = (
    <div className={x.body}>
      <h1>تتبع العربة</h1>
      {!shown ? (
        <div className={x.blank}>
          <strong>لا يوجد حجز للتتبع</strong>
          <p>احجز موعداً لتظهر مراحله هنا.</p>
          <Link to={href('book')} go={() => go('book')} className={x.primary}>
            احجز غسلة
          </Link>
        </div>
      ) : (
        <>
          <p className={x.headline} role="status">
            <strong>
              {STAGES[stage].name}
              {stage === 3 && ` ${washPct}%`}
            </strong>
            <span>{stage === 3 ? `${packOf(shown.pack).name}، نحو ${minutesOf(shown.pack, shown.addons)} دقيقة` : STAGES[stage].note}</span>
          </p>
          {stage === 3 ? (
            <div className={x.washing}>
              <CarArt type={shown.car} dirty={false} />
              <div className={x.dirtyLayer} style={{ clipPath: `inset(0 0 0 ${washPct}%)` }}>
                <CarArt type={shown.car} dirty />
              </div>
            </div>
          ) : stage === 4 ? (
            <div className={x.washing}>
              <CarArt type={shown.car} dirty={false} />
            </div>
          ) : (
            <RouteMap tick={shown.tick} district={shown.district} />
          )}
          <p className={x.washer}>
            <strong>{stage > 0 ? washerOf(shown.id) : 'يحدد المغسّل قبل الموعد'}</strong>
            <small>
              {shown.id}، {shown.district}، {gDate(shown.date)}، {timeLabel(shown.slot)}
            </small>
          </p>
          {shown.status === 'active' && (
            <>
              <div className={x.actions}>
                {!shown.live && (
                  <button type="button" className={x.primary} onClick={() => patchBooking(shown.id, { live: true })}>
                    <Icon name="play" size={18} />
                    معاينة التتبع
                  </button>
                )}
                <button type="button" className={x.danger} disabled={stage >= 3} onClick={() => setConfirm({ kind: 'cancel', id: shown.id })}>
                  ألغ الحجز
                </button>
              </div>
              <p className={x.fine}>{stage >= 3 ? 'لا يمكن الإلغاء بعد بدء الغسيل.' : 'يمكنك الإلغاء قبل بدء الغسيل.'}</p>
              {share(shown)}
            </>
          )}
          <ol className={x.steps}>
            {STAGES.map((st, i) => (
              <li key={st.name} className={i < stage || stage === 4 ? x.past : i === stage ? x.now : ''} aria-current={i === stage ? 'step' : undefined}>
                <span aria-hidden="true">{i < stage || stage === 4 ? <Icon name="check" size={16} /> : i + 1}</span>
                <p>
                  <strong>{st.name}</strong>
                  <small>{i < stage || stage === 4 ? 'تمت' : i === stage ? 'الآن' : 'لاحقاً'}</small>
                </p>
              </li>
            ))}
          </ol>
          {shown.status === 'done' && (
            <>
              {rate(shown)}
              <Link to={href('washes', shown.id)} go={() => go('washes', shown.id)} className={`${x.btn} ${x.wide}`}>
                عرض الإيصال
              </Link>
            </>
          )}
        </>
      )}
    </div>
  );

  const q = query.trim();
  const list = bookings.filter((b) => (filter === 'all' || b.status === filter) && (!q || `${b.district} ${packOf(b.pack).name} ${b.id}`.toLowerCase().includes(latinDigits(q).toLowerCase())));
  const counted = list.filter((b) => b.status !== 'cancelled');
  const washesPage = param ? (
    <div className={x.body}>
      <Link to={href('washes')} go={() => go('washes')} className={x.back}>
        <Icon name="arrowR" size={18} />
        كل الغسلات
      </Link>
      {!detail ? (
        <>
          <h1>غسلة غير موجودة</h1>
          <p className={x.blank}>تحقق من رقم الحجز في قائمة غسلاتي.</p>
        </>
      ) : (
        <>
          <h1>{packOf(detail.pack).name}</h1>
          <section className={x.receipt}>
            <dl>
              {[
                ['رقم الحجز', detail.id],
                ['الحالة', statusLabel(detail)],
                ...(detail.reason ? [['سبب الإلغاء', detail.reason]] : []),
                ['الموعد', `${gDate(detail.date)}، ${timeLabel(detail.slot)}`],
                ['السيارة', `${carOf(detail.car).name}، ${detail.color}`],
                ['اللوحة', detail.plate],
                ...(detail.phone ? [['الجوال', detail.phone]] : []),
                ['الموقع', detail.detail ? `${detail.district}، ${detail.detail}` : detail.district],
                ...(detail.status === 'cancelled' ? [] : [['المغسّل', detail.status === 'done' || detail.tick >= STAGES[1].at ? washerOf(detail.id) : 'يحدد قبل الموعد']]),
                ['المدة', `${minutesOf(detail.pack, detail.addons)} دقيقة`],
                ...invoiceOf(detail).lines.map(([k, v]) => [k, money(v)]),
                ['الصافي', money(invoiceOf(detail).net)],
                ['ضريبة القيمة المضافة 15%', money(invoiceOf(detail).vat)],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
              <div className={x.total}>
                <dt>الإجمالي</dt>
                <dd>{money(detail.total)}</dd>
              </div>
            </dl>
          </section>
          {share(detail)}
          {detail.status === 'done' && rate(detail)}
          {detail.status === 'active' ? (
            <Link to={href('track')} go={() => go('track')} className={`${x.primary} ${x.wide}`}>
              تتبع العربة
            </Link>
          ) : (
            <button type="button" className={`${x.primary} ${x.wide}`} onClick={() => rebook(detail)}>
              احجز مثلها
            </button>
          )}
          {detail.status === 'done' && <Compare type={detail.car} />}
        </>
      )}
    </div>
  ) : (
    <div className={x.body}>
      <div className={x.listHead}>
        <h1>غسلاتي</h1>
        <button type="button" className={x.textBtn} disabled={!list.length} onClick={() => download('lamaa-washes.csv', 'text/csv;charset=utf-8', csvOf(list))}>
          تصدير CSV
        </button>
      </div>
      <input className={x.input} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث بالحي أو الباقة أو الرقم" aria-label="بحث في الغسلات" />
      <div className={x.chips} role="group" aria-label="تصفية حسب الحالة">
        {(['all', 'active', 'done', 'cancelled'] as const).map((f) => (
          <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}>
            {f === 'all' ? 'الكل' : f === 'active' ? 'القادمة' : STATUS_LABEL[f]}
          </button>
        ))}
      </div>
      {list.length ? (
        <>
        <ul className={x.history}>
          {list.map((b) => (
            <li key={b.id}>
              <Link to={href('washes', b.id)} go={() => go('washes', b.id)} className={x.ticket}>
                <span>
                  <strong>{packOf(b.pack).name}</strong>
                  <small>
                    {gDate(b.date)}، {b.district}
                  </small>
                </span>
                <span>
                  <b>{money(b.total)}</b>
                  <em className={x[b.status]}>{statusLabel(b)}</em>
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <p className={x.sum}>
          <span>{counted.length ? arCount(counted.length, 'غسلة واحدة', 'غسلتان', 'غسلات', 'غسلة') : 'لا غسلات محتسبة'}</span>
          <span>المجموع {money(counted.reduce((n, b) => n + b.total, 0))}</span>
        </p>
        </>
      ) : bookings.length ? (
        <div className={x.blank}>
          <strong>لا نتائج مطابقة</strong>
          <button
            type="button"
            className={x.btn}
            onClick={() => {
              setQuery('');
              setFilter('all');
            }}
          >
            امسح البحث
          </button>
        </div>
      ) : (
        <p className={x.blank}>لا غسلات بعد. أول حجز لك سيظهر هنا.</p>
      )}
    </div>
  );

  const spent = bookings.filter((b) => b.usedBalance && b.status !== 'cancelled');
  const planPage = (
    <div className={x.body}>
      <h1>الاشتراك الشهري</h1>
      {plan ? (
        <section className={x.wallet}>
          <p>الباقة {plan.name}</p>
          <strong>{sub.balance ? `${washes(sub.balance)} في رصيدك` : 'انتهى رصيدك'}</strong>
          <PunchCard balance={sub.balance} of={plan.washes} />
          <small>تتجدد في {gDate(sub.renews)}</small>
          <button type="button" className={x.textBtn} onClick={() => setConfirm({ kind: 'stop' })}>
            أوقف الاشتراك
          </button>
        </section>
      ) : (
        <p className={x.blank}>لا يوجد اشتراك. اختر باقة لإضافة رصيد غسلات.</p>
      )}
      <ul className={x.plans}>
        {PLANS.map((p) => (
          <li key={p.id} className={p.id === sub.plan ? x.chosen : ''}>
            <div>
              <h2>{p.name}</h2>
              <p>
                {washes(p.washes)} شهرياً، {p.note}
              </p>
            </div>
            <b>{money(p.price)}</b>
            <button type="button" className={p.id === sub.plan ? x.btn : x.primary} disabled={p.id === sub.plan} onClick={() => setConfirm({ kind: 'plan', id: p.id })}>
              {p.id === sub.plan ? 'باقتك الحالية' : 'اشترك'}
            </button>
          </li>
        ))}
      </ul>
      <section>
        <h2>استخدامات الرصيد</h2>
        {spent.length ? (
          <ul className={x.usage}>
            {spent.map((b) => (
              <li key={b.id}>
                <Link to={href('washes', b.id)} go={() => go('washes', b.id)}>
                  <span>{packOf(b.pack).name}</span>
                  <small>{gDate(b.date)}</small>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className={x.fine}>لم تستخدم أي غسلة من رصيدك بعد.</p>
        )}
      </section>
    </div>
  );

  const views: Record<Page, typeof homePage> = { home: homePage, book: bookPage, track: trackPage, washes: washesPage, plan: planPage };
  const planTarget = confirm?.kind === 'plan' ? PLANS.find((p) => p.id === confirm.id) : undefined;

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      aside={
        <div className={x.aside}>
          <p className={x.asideBrand}>لمعة</p>
          <p>المواعيد من 8 ص إلى 10 م</p>
          <ul>
            {DISTRICTS.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
        </div>
      }
      tabs={
        <nav className={x.nav} aria-label="أقسام التطبيق">
          {NAV.map((n) => (
            <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={page === n.id}>
              <Icon name={n.icon} size={20} />
              <span>
                {n.label}
                {n.id === 'track' && active ? ' (1)' : ''}
              </span>
            </Link>
          ))}
        </nav>
      }
      overlay={
        <>
          {confirm && (
            <Dialog
              title={confirm.kind === 'cancel' ? 'إلغاء الحجز؟' : confirm.kind === 'stop' ? 'إيقاف الاشتراك؟' : `الاشتراك في الباقة ${planTarget?.name ?? ''}`}
              onClose={() => setConfirm(null)}
            >
              <p>
                {confirm.kind === 'cancel'
                  ? 'يُلغى الموعد ويصبح متاحاً لغيرك.'
                  : confirm.kind === 'stop'
                    ? lossText(sub.balance)
                    : `${money(planTarget?.price ?? 0)} شهرياً قبل الضريبة. يحل رصيد الباقة محل رصيدك الحالي.`}
              </p>
              <div className={x.actions}>
                <button type="button" className={confirm.kind === 'plan' ? x.primary : x.danger} onClick={confirmAction}>
                  {confirm.kind === 'cancel' ? 'ألغ الحجز' : confirm.kind === 'stop' ? 'أوقف الاشتراك' : 'اشترك'}
                </button>
                <button type="button" className={x.btn} onClick={() => setConfirm(null)}>
                  تراجع
                </button>
              </div>
            </Dialog>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      {views[page]}
    </PhoneStage>
  );
}
