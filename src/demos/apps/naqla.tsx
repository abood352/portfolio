import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/noto-kufi-arabic/600.css';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import x from './naqla.module.css';
import { PhoneStage, arCount, gDate, sar, timeLabel, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, fmt, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast } from '../ui';

const PAGES = ['inventory', 'quote', 'schedule', 'moves', 'move'] as const;
type Page = (typeof PAGES)[number];
type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;

/* ───────── catalog ───────── */
type RoomId = 'living' | 'bed' | 'kitchen' | 'office' | 'other';

interface Thing {
  id: string;
  room: RoomId;
  name: string;
  /** cubic metres per piece */
  vol: number;
  /** needs a technician to take apart and rebuild */
  apart?: boolean;
}

const ROOMS: { id: RoomId; label: string }[] = [
  { id: 'living', label: 'المجلس' },
  { id: 'bed', label: 'النوم' },
  { id: 'kitchen', label: 'المطبخ' },
  { id: 'office', label: 'المكتب' },
  { id: 'other', label: 'متفرقات' },
];

const THINGS: Thing[] = [
  { id: 'sofa3', room: 'living', name: 'كنب ثلاثي', vol: 1.8 },
  { id: 'sofa1', room: 'living', name: 'كرسي كنب مفرد', vol: 0.8 },
  { id: 'majlis', room: 'living', name: 'جلسة أرضية', vol: 1.2 },
  { id: 'tv', room: 'living', name: 'شاشة تلفاز', vol: 0.3 },
  { id: 'tvunit', room: 'living', name: 'طاولة تلفاز', vol: 0.7, apart: true },
  { id: 'coffee', room: 'living', name: 'طاولة قهوة', vol: 0.4 },
  { id: 'carpet', room: 'living', name: 'سجادة ملفوفة', vol: 0.3 },
  { id: 'kingbed', room: 'bed', name: 'سرير مزدوج مع مرتبة', vol: 2.4, apart: true },
  { id: 'kidbed', room: 'bed', name: 'سرير مفرد', vol: 1.3, apart: true },
  { id: 'wardrobe', room: 'bed', name: 'دولاب ملابس', vol: 2.2, apart: true },
  { id: 'dresser', room: 'bed', name: 'تسريحة', vol: 0.8 },
  { id: 'night', room: 'bed', name: 'كومدينة', vol: 0.2 },
  { id: 'fridge', room: 'kitchen', name: 'ثلاجة', vol: 1.3 },
  { id: 'oven', room: 'kitchen', name: 'فرن وموقد', vol: 0.7 },
  { id: 'washer', room: 'kitchen', name: 'غسالة', vol: 0.6 },
  { id: 'dining', room: 'kitchen', name: 'طاولة طعام', vol: 1.1, apart: true },
  { id: 'chair', room: 'kitchen', name: 'كرسي طعام', vol: 0.25 },
  { id: 'desk', room: 'office', name: 'مكتب', vol: 0.9, apart: true },
  { id: 'ochair', room: 'office', name: 'كرسي مكتب', vol: 0.4 },
  { id: 'shelf', room: 'office', name: 'مكتبة كتب', vol: 1.0, apart: true },
  { id: 'box', room: 'other', name: 'كرتون متوسط', vol: 0.1 },
  { id: 'bag', room: 'other', name: 'حقيبة كبيرة', vol: 0.15 },
  { id: 'bike', room: 'other', name: 'دراجة', vol: 0.5 },
  { id: 'ac', room: 'other', name: 'مكيف منفصل', vol: 0.4, apart: true },
];

type Inventory = Record<string, number>;
const SEED_INV: Inventory = { sofa3: 1, sofa1: 3, coffee: 1, carpet: 2, kingbed: 1, night: 2, wardrobe: 1, fridge: 1, washer: 1, box: 17, bag: 3 };

/** a piece the customer measured because the catalog lacks it */
interface Custom {
  id: string;
  name: string;
  vol: number;
  qty: number;
}
const MAX_PIECES = 60;

const TRUCKS = [
  { name: 'دينا صغيرة', cap: 14, base: 268, crew: 2 },
  { name: 'دينا كبيرة', cap: 24, base: 435, crew: 3 },
  { name: 'شاحنة مغلقة', cap: 40, base: 670, crew: 4 },
];

const DISTRICTS = ['الملقا', 'الياسمين', 'النرجس', 'العليا', 'السليمانية', 'الروضة', 'النسيم', 'الشفا'];
const SLOTS = ['8:00 ص', '11:00 ص', '2:00 م', '5:00 م'];

/** approximate district centres (lat, lon) */
const COORDS: Record<string, [number, number]> = {
  الملقا: [24.805, 46.605],
  الياسمين: [24.825, 46.64],
  النرجس: [24.845, 46.68],
  العليا: [24.695, 46.68],
  السليمانية: [24.705, 46.705],
  الروضة: [24.735, 46.775],
  النسيم: [24.73, 46.835],
  الشفا: [24.56, 46.7],
};

/** straight-line distance plus a road detour factor */
function kmBetween(a: string, b: string) {
  const [la, oa] = COORDS[a] ?? COORDS[DISTRICTS[0]];
  const [lb, ob] = COORDS[b] ?? COORDS[DISTRICTS[0]];
  return Math.max(4, Math.round(Math.hypot((la - lb) * 111, (oa - ob) * 101) * 1.3));
}

type Packing = 'self' | 'fragile' | 'full';
const PACKING: { id: Packing; label: string; hint: string }[] = [
  { id: 'self', label: 'أغلّف بنفسي', hint: 'يحمل الفريق ما جهزته' },
  { id: 'fragile', label: 'القابل للكسر فقط', hint: 'زجاج وشاشات وتحف' },
  { id: 'full', label: 'تغليف كامل', hint: 'كل قطعة وكل كرتون' },
];

interface Place {
  district: string;
  floor: number;
  lift: boolean;
}
interface Plan {
  from: Place;
  to: Place;
  packing: Packing;
  apart: boolean;
}
const SEED_PLAN: Plan = {
  from: { district: 'النرجس', floor: 2, lift: false },
  to: { district: 'العليا', floor: 4, lift: true },
  packing: 'fragile',
  apart: true,
};

interface Order {
  id: string;
  date: string;
  slot: string;
  name: string;
  phone: string;
  note: string;
  plan: Plan;
  items: Inventory;
  custom: Custom[];
  /** set on seeded bookings, which starting blank removes */
  sample?: boolean;
  total: number;
  /** progress of the move-day simulation, see STAGES */
  tick: number;
  rating: number;
  cancelled: boolean;
}

function seedOrders(): Order[] {
  const past: Inventory = { desk: 1, ochair: 1, shelf: 2, box: 18 };
  const live: Inventory = { sofa3: 1, majlis: 2, tv: 1, carpet: 2, kingbed: 1, kidbed: 2, wardrobe: 2, fridge: 1, oven: 1, washer: 1, box: 24 };
  const small: Inventory = { fridge: 1, washer: 1, oven: 1, dining: 1, chair: 5, box: 9 };
  const plan: Plan = { ...SEED_PLAN, from: { district: 'الروضة', floor: 1, lift: false }, to: { district: 'الملقا', floor: 0, lift: false } };
  const north: Plan = { ...SEED_PLAN, from: { district: 'الياسمين', floor: 3, lift: true }, to: { district: 'النرجس', floor: 1, lift: false }, packing: 'self' };
  const make = (id: string, days: number, slot: number, name: string, phone: string, note: string, p: Plan, items: Inventory, extra: Partial<Order> = {}): Order => ({
    id,
    date: addDays(todayIso(), days),
    slot: SLOTS[slot],
    name,
    phone,
    note,
    plan: p,
    items,
    custom: [],
    sample: true,
    total: quote(items, p).total,
    tick: 0,
    rating: 0,
    cancelled: false,
    ...extra,
  });
  const a = ['عبدالرحمن بن سعد آل مقرن', '0504718362'] as const;
  const h = ['هند الشمري', '0562093847'] as const;
  return [
    make('NQ-26-04311', 6, 1, ...a, '', north, small),
    make('NQ-26-04187', 0, 0, ...a, 'الدخول من الباب الجانبي، والمواقف خلف العمارة', plan, live, { tick: 7 }),
    make('NQ-26-04052', -9, 3, ...h, 'أجلنا النقلة لين يخلص الدهان', north, small, { cancelled: true }),
    make('NQ-26-03906', -24, 2, ...h, 'المكتبة زجاجها يحتاج لف زيادة', SEED_PLAN, past, { rating: 4 }),
  ];
}

/** ids used by older links */
const LEGACY_IDS: Record<string, string> = { 'nq-4182': 'NQ-26-04187', 'nq-3906': 'NQ-26-03906' };
const newOrderId = () => `NQ-${todayIso().slice(2, 4)}-${String(4400 + Math.floor(Math.random() * 5500)).padStart(5, '0')}`;

/* ───────── estimate ───────── */
const volumeOf = (items: Inventory, custom: Custom[] = []) =>
  Math.round((THINGS.reduce((a, t) => a + t.vol * (items[t.id] ?? 0), 0) + custom.reduce((a, c) => a + c.vol * c.qty, 0)) * 10) / 10;
const piecesOf = (items: Inventory, custom: Custom[] = []) =>
  THINGS.reduce((a, t) => a + (items[t.id] ?? 0), 0) + custom.reduce((a, c) => a + c.qty, 0);
const money = (n: number) => sar(n, 2);

/** smallest truck that keeps 10% room to stack; beyond that, several of the largest */
function truckFor(vol: number) {
  const need = vol * 1.1;
  const big = TRUCKS[TRUCKS.length - 1];
  const one = TRUCKS.find((t) => t.cap >= need);
  const count = one ? 1 : Math.ceil(need / big.cap);
  const t = one ?? big;
  return { ...t, count, fill: vol / (t.cap * count) };
}

function quote(items: Inventory, plan: Plan, custom: Custom[] = []) {
  const vol = volumeOf(items, custom);
  const truck = truckFor(vol);
  const km = kmBetween(plan.from.district, plan.to.district);
  const apartCount = plan.apart ? THINGS.reduce((a, t) => a + (t.apart ? (items[t.id] ?? 0) : 0), 0) : 0;
  const stairs = (p: Place) => (p.floor === 0 ? 0 : p.lift ? 30 : p.floor * 45);
  const lines = [
    { label: `${truck.name}${truck.count > 1 ? ` (${truck.count})` : ''} وفريق من ${truck.crew * truck.count}`, amount: truck.base * truck.count },
    { label: `تحميل ${fmt(vol, 1)} م³`, amount: Math.round(vol * 9) },
    { label: `المسافة ${km} كم`, amount: km * 4 },
    { label: 'التغليف', amount: plan.packing === 'full' ? Math.round(vol * 16) : plan.packing === 'fragile' ? 150 : 0 },
    { label: `فك وتركيب ${arCount(apartCount, 'قطعة', 'قطعتين', 'قطع', 'قطعة')}`, amount: apartCount * 35 },
    { label: 'الأدوار والمصعد', amount: stairs(plan.from) + stairs(plan.to) },
  ].filter((l) => l.amount > 0);
  const sub = lines.reduce((a, l) => a + l.amount, 0);
  const vat = Math.round(sub * 15) / 100;
  return { vol, truck, lines, sub, vat, total: sub + vat };
}

/* ───────── move day ───────── */
const STAGES = [
  { label: 'تم تأكيد الحجز', hint: 'الفريق يراجع الجرد', ticks: 2 },
  { label: 'الفريق في الطريق', hint: 'اتصلوا بحارس العمارة وجهزوا المدخل', ticks: 3 },
  { label: 'الفك والتغليف', hint: 'تغليف القطع وترقيم الكراتين', ticks: 3 },
  { label: 'التحميل', hint: 'القطع الكبيرة أولاً ثم الكراتين', ticks: 8 },
  { label: 'الشاحنة على الطريق', hint: 'الحمولة مربوطة ومؤمنة بالأحزمة', ticks: 5 },
  { label: 'التنزيل والتركيب', hint: 'توزيع القطع على غرفها', ticks: 6 },
];
const DONE_AT = STAGES.reduce((a, st) => a + st.ticks, 0);
const LOADING = 3;
const DRIVING = 4;

/** a move whose day has passed counts as finished */
const tickOf = (o: Order) => (o.date < todayIso() ? DONE_AT : o.tick);
const isOpen = (o: Order) => !o.cancelled && !progressOf(tickOf(o)).done;

// FNV-1a over day and slot, so booked slots follow no visible pattern
function busy(date: string, slot: string) {
  let h = 2166136261;
  for (const ch of date + slot) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return ((h >>> 0) >>> 7) % 100 < 22;
}
const slotTaken = (orders: Order[], d: string, t: string, skip?: string) =>
  busy(d, t) || orders.some((o) => o.id !== skip && !o.cancelled && o.date === d && o.slot === t);

const latinDigits = (v: string) => v.replace(/[٠-٩۰-۹]/g, (d) => String(d.charCodeAt(0) & 0xf));

/** accepts Arabic digits, spaces and the +966 prefix */
const normalizePhone = (v: string) =>
  latinDigits(v)
    .replace(/[\s\-()]/g, '')
    .replace(/^(\+|00)?966/, '0')
    .replace(/^00/, '0');

/** plain-text summary of the quote for sharing in a chat */
function quoteText(items: Inventory, custom: Custom[], plan: Plan) {
  const q = quote(items, plan, custom);
  const rooms = ROOMS.flatMap((r) => {
    const rows = [
      ...THINGS.filter((t) => t.room === r.id && items[t.id]).map((t) => `- ${t.name} ×${items[t.id]}`),
      ...(r.id === 'other' ? custom.map((c) => `- ${c.name} ×${c.qty} (${c.vol} م³)`) : []),
    ];
    return rows.length ? [r.label + ':', ...rows] : [];
  });
  const place = (p: Place) => `${p.district}، ${p.floor === 0 ? 'الدور الأرضي' : `الدور ${p.floor}`}، ${p.lift ? 'يوجد مصعد' : 'بدون مصعد'}`;
  return [
    'عرض سعر نقلة',
    `من: ${place(plan.from)}`,
    `إلى: ${place(plan.to)}`,
    '',
    ...rooms,
    '',
    `الحجم: ${fmt(q.vol, 1)} م³`,
    `الشاحنة: ${q.truck.name}${q.truck.count > 1 ? ` ×${q.truck.count}` : ''}`,
    `التغليف: ${PACKING.find((p) => p.id === plan.packing)?.label}`,
    '',
    ...q.lines.map((l) => `${l.label}: ${money(l.amount)}`),
    `ضريبة القيمة المضافة 15%: ${money(q.vat)}`,
    `الإجمالي: ${money(q.total)}`,
  ].join('\n');
}

function progressOf(tick: number) {
  let start = 0;
  for (let i = 0; i < STAGES.length; i++) {
    const end = start + STAGES[i].ticks;
    if (tick < end) {
      const part = (tick - start) / STAGES[i].ticks;
      const loaded = i < LOADING ? 0 : i === LOADING ? part : i === DRIVING ? 1 : 1 - part;
      return { stage: i, loaded, done: false };
    }
    start = end;
  }
  return { stage: STAGES.length, loaded: 0, done: true };
}

const CREW = [
  { name: 'سلمان الحربي', role: 'قائد الفريق' },
  { name: 'ياسر الشهري', role: 'سائق الشاحنة' },
  { name: 'ماجد القحطاني', role: 'فني فك وتركيب' },
  { name: 'بدر الدوسري', role: 'تغليف وتحميل' },
];

/* ───────── signature: the load plan ───────── */
const ROOM_TONE: Record<RoomId, string> = { living: x.toneLiving, bed: x.toneBed, kitchen: x.toneKitchen, office: x.toneOffice, other: x.toneOther };

const roomVolume = (room: RoomId, items: Inventory, custom: Custom[]) =>
  THINGS.reduce((a, t) => a + (t.room === room ? t.vol * (items[t.id] ?? 0) : 0), room === 'other' ? custom.reduce((a, c) => a + c.vol * c.qty, 0) : 0);

/** Flat cargo bay: cab at inline-start, rooms stacked behind it by real volume, m³ ruler beneath. */
function LoadPlan({ items, custom, loaded = 1, label }: { items: Inventory; custom: Custom[]; loaded?: number; label: string }) {
  const truck = truckFor(volumeOf(items, custom));
  const cap = truck.cap * truck.count;
  const rooms = ROOMS.map((r) => ({ ...r, vol: roomVolume(r.id, items, custom) })).filter((r) => r.vol > 0);
  let room = volumeOf(items, custom) * loaded;
  const parts = rooms.map((r) => {
    const inside = Math.max(0, Math.min(r.vol, room));
    room -= inside;
    return { ...r, inside };
  });
  const step = cap <= 14 ? 2 : cap <= 24 ? 4 : cap <= 40 ? 5 : cap <= 80 ? 10 : 20;
  const marks = Array.from({ length: Math.ceil(cap / step) }, (_, i) => i * step).filter((m) => cap - m >= step / 2);
  const pct = (v: number) => `${(v / cap) * 100}%`;
  const trucks = Array.from({ length: truck.count }, (_, i) => i);

  return (
    <div className={x.plan} role="img" aria-label={label}>
      <span className={x.cab} />
      <div className={x.bay}>
        {parts.map((r) => (
          <span key={r.id} className={`${x.seg} ${ROOM_TONE[r.id]}`} style={{ width: pct(r.inside) }}>
            {r.inside / cap >= 0.16 && <span>{r.label}</span>}
          </span>
        ))}
        {trucks.map((i) => (
          <i key={i} className={x.limit} style={{ insetInlineStart: `${((i + 1 / 1.1) / truck.count) * 100}%` }} />
        ))}
        {trucks.slice(1).map((i) => (
          <i key={i} className={x.divider} style={{ insetInlineStart: `${(i / truck.count) * 100}%` }} />
        ))}
      </div>
      <div className={x.ruler}>
        {marks.map((m) => (
          <span key={m} style={{ insetInlineStart: pct(m) }}>
            {m}
          </span>
        ))}
        <span className={x.rulerEnd}>{cap} م³</span>
      </div>
      <ul className={x.legend}>
        {rooms.map((r) => (
          <li key={r.id}>
            <i className={ROOM_TONE[r.id]} />
            {r.label} <span className={x.num}>{Math.round(r.vol * 10) / 10}</span>
          </li>
        ))}
        <li>
          <i className={x.limitKey} />
          حد التحميل 90%
        </li>
      </ul>
    </div>
  );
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

function Stepper({ label, value, min = 0, max, set }: { label: string; value: number; min?: number; max: number; set: (n: number) => void }) {
  return (
    <div className={x.stepper}>
      <button type="button" onClick={() => set(value - 1)} disabled={value <= min} aria-label={`أنقص ${label}`}>
        <Icon name="minus" size={18} />
      </button>
      <output className={x.num} aria-live="polite" aria-label={label}>
        {value}
      </output>
      <button type="button" onClick={() => set(value + 1)} disabled={value >= max} aria-label={`زد ${label}`}>
        <Icon name="plus" size={18} />
      </button>
    </div>
  );
}

/* ───────── inventory ───────── */
function CustomForm({ add }: { add: (c: Custom) => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [dims, setDims] = useState(['', '', '']);
  const [error, setError] = useState('');
  const cm = dims.map((d) => Number(latinDigits(d).replace('٫', '.')));
  const valid = cm.every((n) => n > 0 && n <= 600);
  const vol = valid ? Math.max(0.01, Math.round((cm[0] * cm[1] * cm[2]) / 10000) / 100) : 0;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) return setError('اكتب اسم القطعة');
    if (!valid) return setError('اكتب المقاسات بالسنتيمتر، من 1 إلى 600');
    add({ id: uid(), name: name.trim(), vol, qty: 1 });
    setName('');
    setDims(['', '', '']);
    setError('');
    setOpen(false);
  };

  if (!open)
    return (
      <button type="button" className={`${x.btn} ${x.customAdd}`} onClick={() => setOpen(true)}>
        + قطعة غير موجودة
      </button>
    );
  return (
    <form className={x.customForm} onSubmit={submit} noValidate>
      <label className={x.fld}>
        <span>اسم القطعة</span>
        <input className={x.input} value={name} maxLength={40} onChange={(e) => setName(e.target.value)} autoFocus />
      </label>
      <div className={x.dims}>
        {['الطول', 'العرض', 'الارتفاع'].map((label, i) => (
          <label key={label} className={x.fld}>
            <span>{label} (سم)</span>
            <input className={x.input} inputMode="numeric" value={dims[i]} onChange={(e) => setDims(dims.map((d, j) => (j === i ? e.target.value : d)))} />
          </label>
        ))}
      </div>
      {valid && (
        <p aria-live="polite">
          الحجم <span className={x.num}>{vol}</span> م³
        </p>
      )}
      {error && (
        <p className={x.error} role="alert">
          {error}
        </p>
      )}
      <div className={x.row}>
        <button type="submit" className={x.primary}>
          أضف
        </button>
        <button type="button" className={x.btn} onClick={() => setOpen(false)}>
          أغلق
        </button>
      </div>
    </form>
  );
}

interface InventoryProps {
  inv: Inventory;
  setInv: (i: Inventory) => void;
  custom: Custom[];
  setCustom: (c: Custom[]) => void;
  reset: () => void;
  undo: (() => void) | null;
  go: Go;
  href: Href;
}

function InventoryPage({ inv, setInv, custom, setCustom, reset, undo, go, href }: InventoryProps) {
  const [room, setRoom] = useState<RoomId>('living');
  const [query, setQuery] = useState('');
  const vol = volumeOf(inv, custom);
  const pieces = piecesOf(inv, custom);
  const truck = truckFor(vol);
  const q = query.trim();
  const list = THINGS.filter((t) => (q ? t.name.includes(q) : t.room === room));
  const mine = custom.filter((c) => (q ? c.name.includes(q) : room === 'other'));

  const row = (key: string, name: string, each: number, note: string, qty: number, stepper: ReactNode) => (
    <tr key={key} className={qty ? x.counted : undefined}>
      <th scope="row">
        {name}
        {note && <small>{note}</small>}
      </th>
      <td className={x.num}>{each}</td>
      <td>{stepper}</td>
      <td className={x.num}>{qty ? Math.round(each * qty * 100) / 100 : 0}</td>
    </tr>
  );

  return (
    <div className={x.page}>
      <header className={x.summary}>
        <h1>نقلة</h1>
        {pieces === 0 ? (
          <p>الشاحنة فارغة، ابدأ من أي غرفة</p>
        ) : (
          <p>
            <strong className={x.num}>{fmt(vol, 1)} م³</strong>
            <span>{truck.count > 1 ? `${truck.count} × ${truck.name}` : truck.name}</span>
            <span>
              سعة <span className={x.num}>{truck.cap * truck.count}</span> م³، ممتلئة <span className={x.num}>{Math.round(truck.fill * 100)}%</span>
            </span>
          </p>
        )}
      </header>
      <LoadPlan items={inv} custom={custom} label={`حمولة الشاحنة ممتلئة بنسبة ${Math.round(truck.fill * 100)} بالمئة`} />

      <label className={x.search}>
        <Icon name="search" size={18} />
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث عن قطعة" aria-label="ابحث عن قطعة أثاث" />
      </label>
      {!q && (
        <div className={x.rooms} role="group" aria-label="الغرف">
          {ROOMS.map((r) => {
            const n = THINGS.reduce((a, t) => a + (t.room === r.id ? (inv[t.id] ?? 0) : 0), r.id === 'other' ? custom.reduce((a, c) => a + c.qty, 0) : 0);
            return (
              <button key={r.id} type="button" aria-pressed={room === r.id} onClick={() => setRoom(r.id)}>
                {r.label}
                <span className={x.num}>{n}</span>
              </button>
            );
          })}
        </div>
      )}
      {list.length + mine.length === 0 ? (
        <Blank
          title="لا توجد قطعة بهذا الاسم"
          hint="قسها وأضفها من «قطعة غير موجودة»."
          action={
            <button type="button" className={x.btn} onClick={() => setQuery('')}>
              امسح البحث
            </button>
          }
        />
      ) : (
        <div className={x.tableWrap}>
          <table className={x.table}>
            <thead>
              <tr>
                <th scope="col">القطعة</th>
                <th scope="col">م³</th>
                <th scope="col">العدد</th>
                <th scope="col">المجموع</th>
              </tr>
            </thead>
            <tbody>
              {list.map((t) =>
                row(t.id, t.name, t.vol, t.apart ? 'تحتاج فكاً' : '', inv[t.id] ?? 0, <Stepper label={t.name} value={inv[t.id] ?? 0} max={MAX_PIECES} set={(n) => setInv({ ...inv, [t.id]: n })} />),
              )}
              {mine.map((c) =>
                row(
                  c.id,
                  c.name,
                  c.vol,
                  'مقاسك',
                  c.qty,
                  <Stepper
                    label={c.name}
                    value={c.qty}
                    max={MAX_PIECES}
                    set={(qty) => setCustom(qty ? custom.map((o) => (o.id === c.id ? { ...o, qty } : o)) : custom.filter((o) => o.id !== c.id))}
                  />,
                ),
              )}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" colSpan={2}>
                  كل الغرف
                </th>
                <td className={x.num}>{pieces}</td>
                <td className={x.num}>{vol}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      <CustomForm
        add={(c) => {
          setCustom([...custom, c]);
          setQuery('');
          setRoom('other');
        }}
      />
      {undo && (
        <p className={x.sample} role="status">
          صُفّر الجرد ·{' '}
          <button type="button" className={x.textBtn} onClick={undo}>
            تراجع
          </button>
        </p>
      )}
      {pieces > 0 ? (
        <div className={x.dock}>
          <button type="button" className={x.textBtn} onClick={reset}>
            صفّر الجرد
          </button>
          <Link to={href('quote')} go={() => go('quote')} className={x.primary}>
            عرض السعر ({arCount(pieces, 'قطعة واحدة', 'قطعتان', 'قطع', 'قطعة')})
            <Icon name="arrowL" size={18} />
          </Link>
        </div>
      ) : (
        <p className={x.sample}>أضف قطعة واحدة على الأقل ليظهر السعر.</p>
      )}
    </div>
  );
}

/* ───────── quote ───────── */
function PlaceFields({ title, place, set }: { title: string; place: Place; set: (p: Place) => void }) {
  return (
    <fieldset className={x.section}>
      <legend>{title}</legend>
      <label className={x.fld}>
        <span>الحي (الرياض)</span>
        <select className={x.input} value={place.district} onChange={(e) => set({ ...place, district: e.target.value })}>
          {DISTRICTS.map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
      </label>
      <div className={x.line}>
        <span>{place.floor === 0 ? 'الدور الأرضي' : 'رقم الدور'}</span>
        <Stepper label={`دور ${title}`} value={place.floor} max={12} set={(floor) => set({ ...place, floor })} />
      </div>
      <label className={x.check}>
        <input type="checkbox" checked={place.lift} onChange={(e) => set({ ...place, lift: e.target.checked })} />
        <span>يوجد مصعد يتسع للأثاث</span>
      </label>
    </fieldset>
  );
}

function Receipt({ q }: { q: ReturnType<typeof quote> }) {
  return (
    <dl className={x.receipt}>
      {q.lines.map((l) => (
        <div key={l.label}>
          <dt>{l.label}</dt>
          <dd>{money(l.amount)}</dd>
        </div>
      ))}
      <div>
        <dt>ضريبة القيمة المضافة 15%</dt>
        <dd>{money(q.vat)}</dd>
      </div>
      <div className={x.sum} aria-live="polite">
        <dt>الإجمالي شامل الضريبة</dt>
        <dd>{money(q.total)}</dd>
      </div>
    </dl>
  );
}

function NothingCounted({ go, href }: { go: Go; href: Href }) {
  return (
    <Blank
      title="لم تضف أي قطعة بعد"
      hint="السعر يعتمد على ما في جردك."
      action={
        <Link to={href('inventory')} go={() => go('inventory')} className={x.primary}>
          ابدأ الجرد
        </Link>
      }
    />
  );
}

function QuotePage({ inv, custom, plan, setPlan, notify, go, href }: { inv: Inventory; custom: Custom[]; plan: Plan; setPlan: (p: Plan) => void; notify: (text: string) => void; go: Go; href: Href }) {
  const q = quote(inv, plan, custom);
  const [manual, setManual] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(quoteText(inv, custom, plan));
      setManual(false);
      notify('نُسخ');
    } catch {
      setManual(true);
    }
  };
  return (
    <div className={x.page}>
      <h1 className={x.title}>عرض السعر</h1>
      {piecesOf(inv, custom) === 0 ? (
        <NothingCounted go={go} href={href} />
      ) : (
        <>
          <div className={x.quote}>
            <div className={x.stack}>
              <div className={x.places}>
                <PlaceFields title="من" place={plan.from} set={(from) => setPlan({ ...plan, from })} />
                <PlaceFields title="إلى" place={plan.to} set={(to) => setPlan({ ...plan, to })} />
              </div>
              <fieldset className={x.section}>
                <legend>التغليف</legend>
                {PACKING.map((p) => (
                  <label key={p.id} className={x.check}>
                    <input type="radio" name="packing" checked={plan.packing === p.id} onChange={() => setPlan({ ...plan, packing: p.id })} />
                    <span>
                      {p.label}
                      <small>{p.hint}</small>
                    </span>
                  </label>
                ))}
              </fieldset>
              <label className={x.check}>
                <input type="checkbox" checked={plan.apart} onChange={(e) => setPlan({ ...plan, apart: e.target.checked })} />
                <span>فك وتركيب الأسرّة والدواليب وما يحتاج فنياً</span>
              </label>
            </div>
            <aside className={x.side}>
              <h2 className={x.sub}>تفاصيل السعر</h2>
              <Receipt q={q} />
              <p className={x.note}>يثبت السعر بعد المعاينة.</p>
              <button type="button" className={x.btn} onClick={copy}>
                انسخ للواتساب
              </button>
              {manual && (
                <label className={x.fld}>
                  <span>تعذر النسخ. حدد النص وانسخه</span>
                  <textarea className={x.input} rows={8} readOnly value={quoteText(inv, custom, plan)} onFocus={(e) => e.target.select()} autoFocus />
                </label>
              )}
            </aside>
          </div>
          <div className={x.dock}>
            <strong className={x.dockTotal}>{money(q.total)}</strong>
            <Link to={href('schedule')} go={() => go('schedule')} className={x.primary}>
              اختر الموعد
              <Icon name="arrowL" size={18} />
            </Link>
          </div>
        </>
      )}
    </div>
  );
}

/* ───────── schedule ───────── */
type Errors = Partial<Record<'slot' | 'name' | 'phone', string>>;

interface SlotProps {
  date: string;
  slot: string;
  taken: (d: string, t: string) => boolean;
  setDate: (d: string) => void;
  setSlot: (t: string) => void;
  error?: string;
}

function SlotPicker({ date, slot, taken, setDate, setSlot, error }: SlotProps) {
  return (
    <fieldset className={x.field}>
      <legend>اليوم ووقت وصول الفريق</legend>
      <div className={x.tableWrap}>
        <table className={x.slots}>
          <thead>
            <tr>
              <th scope="col">اليوم</th>
              {SLOTS.map((t) => (
                <th key={t} scope="col">
                  {t}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: 10 }, (_, i) => addDays(todayIso(), i + 1)).map((d) => (
              <tr key={d}>
                <th scope="row">
                  {gDate(d, { weekday: 'short' })}
                  <small>{gDate(d, { day: 'numeric', month: 'short' })}</small>
                </th>
                {SLOTS.map((t) => {
                  const booked = taken(d, t);
                  const on = date === d && slot === t;
                  return (
                    <td key={t}>
                      <button
                        type="button"
                        aria-pressed={on}
                        aria-label={`${gDate(d, { weekday: 'long', day: 'numeric', month: 'long' })}، ${t}${booked ? '، محجوز' : ''}`}
                        disabled={booked}
                        onClick={() => {
                          setDate(d);
                          setSlot(t);
                        }}
                      >
                        {booked ? 'محجوز' : on ? <Icon name="check" size={16} /> : ''}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {error && (
        <p className={x.error} role="alert">
          {error}
        </p>
      )}
    </fieldset>
  );
}

type Contact = { name: string; phone: string };

function SchedulePage({ inv, custom, plan, orders, book, go, href }: { inv: Inventory; custom: Custom[]; plan: Plan; orders: Order[]; book: (o: Order) => void; go: Go; href: Href }) {
  const [date, setDate] = useState(() => addDays(todayIso(), 1));
  const [slot, setSlot] = useState('');
  const [contact, setContact] = usePersisted<Contact>('naqla:contact', { name: '', phone: '' });
  const { name, phone } = contact;
  const setName = (v: string) => setContact((c) => ({ ...c, name: v }));
  const setPhone = (v: string) => setContact((c) => ({ ...c, phone: v }));
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [pending, run] = usePending();
  const q = quote(inv, plan, custom);
  const taken = (d: string, t: string) => slotTaken(orders, d, t);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next: Errors = {};
    if (!slot || taken(date, slot)) next.slot = 'اختر وقتاً متاحاً لهذا اليوم';
    if (name.trim().length < 3) next.name = 'اكتب اسمك (ثلاثة أحرف على الأقل)';
    if (!/^05\d{8}$/.test(normalizePhone(phone))) next.phone = 'رقم الجوال يبدأ بـ 05 ويتكون من 10 أرقام';
    setErrors(next);
    if (Object.keys(next).length) return;
    run(() => book({ id: newOrderId(), date, slot, name: name.trim(), phone: normalizePhone(phone), note: note.trim(), plan, items: inv, custom, total: q.total, tick: 0, rating: 0, cancelled: false }), 900);
  };

  return (
    <div className={x.page}>
      <h1 className={x.title}>موعد النقل</h1>
      {piecesOf(inv, custom) === 0 ? (
        <NothingCounted go={go} href={href} />
      ) : (
        <form onSubmit={submit} noValidate className={x.form}>
          <p className={x.route}>
            <Icon name="pin" size={18} />
            من {plan.from.district} إلى {plan.to.district}، <span className={x.num}>{fmt(q.vol, 1)}</span> م³
          </p>
          <SlotPicker date={date} slot={slot} taken={taken} setDate={setDate} setSlot={setSlot} error={errors.slot} />
          <label className={x.fld}>
            <span>الاسم</span>
            <input className={x.input} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" aria-invalid={!!errors.name} />
            {errors.name && <em className={x.error}>{errors.name}</em>}
          </label>
          <label className={x.fld}>
            <span>رقم الجوال</span>
            <input className={`${x.input} ${x.mono}`} dir="ltr" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="05XXXXXXXX" autoComplete="tel" aria-invalid={!!errors.phone} />
            {errors.phone && <em className={x.error}>{errors.phone}</em>}
          </label>
          <label className={x.fld}>
            <span>ملاحظة للفريق (اختياري)</span>
            <textarea className={x.input} rows={2} maxLength={160} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <button type="submit" className={`${x.primary} ${x.submit}`} disabled={pending}>
            {pending ? 'جارٍ تأكيد الحجز' : `احجز بمبلغ ${money(q.total)}`}
          </button>
          <p className={x.note}>لا يُطلب أي دفع عند الحجز.</p>
        </form>
      )}
    </div>
  );
}

/* ───────── moves ───────── */
const statusOf = (o: Order) => {
  if (o.cancelled) return 'ملغي';
  const p = progressOf(tickOf(o));
  return p.done ? 'اكتمل' : STAGES[p.stage].label;
};

const statusClass = (o: Order) => (o.cancelled ? x.off : progressOf(tickOf(o)).done ? x.ok : x.live);

function Status({ order }: { order: Order }) {
  return <span className={`${x.status} ${statusClass(order)}`}>{statusOf(order)}</span>;
}

function MovesPage({ orders, go, href }: { orders: Order[]; go: Go; href: Href }) {
  return (
    <div className={x.page}>
      <h1 className={x.title}>نقلاتي</h1>
      {orders.length === 0 ? (
        <Blank
          title="لا توجد نقلات بعد"
          action={
            <Link to={href('inventory')} go={() => go('inventory')} className={x.primary}>
              ابدأ أول جرد
            </Link>
          }
        />
      ) : (
        <div>
          <p className={x.moveHead} aria-hidden="true">
            <span>الحجز</span>
            <span>الموعد</span>
            <span>المسار</span>
            <span>القطع</span>
            <span>الإجمالي</span>
            <span>الحالة</span>
          </p>
          <ul className={x.moves}>
            {[...orders]
              .sort((a, b) => b.date.localeCompare(a.date))
              .map((o) => (
              <li key={o.id}>
                <Link to={href('move', o.id)} go={() => go('move', o.id)} className={x.move}>
                  <span className={x.mId} dir="ltr">
                    {o.id}
                  </span>
                  <span className={x.mDate}>
                    {gDate(o.date, { weekday: 'short', day: 'numeric', month: 'short' })}، {o.slot}
                  </span>
                  <span className={x.mRoute}>
                    {o.plan.from.district} إلى {o.plan.to.district}
                  </span>
                  <span className={x.mPieces}>{arCount(piecesOf(o.items, o.custom), 'قطعة واحدة', 'قطعتان', 'قطع', 'قطعة')}</span>
                  <span className={x.mTotal}>{money(o.total)}</span>
                  <span className={x.mStatus}>
                    <Status order={o} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** arrival is the booked slot; the other stages are planned around it, 12 minutes per simulation tick */
const SLOT_MINUTES = [480, 660, 840, 1020];
const ARRIVAL_STAGE = 2;
function plannedTime(slot: string, stage: number) {
  if (stage === 0) return 'عند الحجز';
  const ticksTo = (n: number) => STAGES.slice(0, n).reduce((a, st) => a + st.ticks, 0);
  return timeLabel(SLOT_MINUTES[Math.max(0, SLOTS.indexOf(slot))] + (ticksTo(stage) - ticksTo(ARRIVAL_STAGE)) * 12);
}

interface MoveProps {
  order: Order;
  orders: Order[];
  update: (patch: (o: Order) => Order) => void;
  askCancel: () => void;
  rebook: () => void;
  notify: (text: string) => void;
  go: Go;
  href: Href;
}

function MovePage({ order, orders, update, askCancel, rebook, notify, go, href }: MoveProps) {
  const [playing, setPlaying] = useState(false);
  const [moving, setMoving] = useState<{ date: string; slot: string } | null>(null);
  const p = progressOf(tickOf(order));
  const truck = truckFor(volumeOf(order.items, order.custom));
  const total = piecesOf(order.items, order.custom);
  const today = order.date === todayIso();
  const running = playing && today && !p.done && !order.cancelled;
  const people = truck.crew * truck.count;
  const taken = (d: string, t: string) => slotTaken(orders, d, t, order.id);

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => update((o) => ({ ...o, tick: Math.min(DONE_AT, o.tick + 1) })), 900);
    return () => clearInterval(t);
  }, [running, update]);

  const loadedPieces = Math.round(p.loaded * total);

  return (
    <div className={x.page}>
      <header className={x.moveTitle}>
        <Link to={href('moves')} go={() => go('moves')} className={x.back}>
          <Icon name="arrowR" size={16} />
          نقلاتي
        </Link>
        <h1 className={x.title}>
          {order.plan.from.district} إلى {order.plan.to.district}
        </h1>
        <p>
          <span className={x.mono} dir="ltr">
            {order.id}
          </span>
          <Status order={order} />
        </p>
      </header>

      <LoadPlan items={order.items} custom={order.custom} loaded={p.loaded} label={`في الشاحنة ${loadedPieces} من ${total} قطعة`} />
      <p>
        في الشاحنة <span className={x.num}>{loadedPieces}</span> من <span className={x.num}>{total}</span> قطعة
      </p>

      {today && !order.cancelled && !p.done && (
        <div className={x.row}>
          <button type="button" className={x.small} onClick={() => setPlaying(!playing)} aria-pressed={playing}>
            <Icon name={playing ? 'pause' : 'play'} size={14} />
            {playing ? 'أوقف التتبّع' : 'شغّل التتبّع'}
          </button>
          <button type="button" className={x.small} onClick={() => update((o) => ({ ...o, tick: Math.min(DONE_AT, o.tick + 1) }))}>
            خطوة
          </button>
        </div>
      )}

      {p.done && !order.cancelled && (
        <section className={x.block}>
          <h2 className={x.sub}>{order.rating ? 'تقييمك' : 'قيّم الفريق'}</h2>
          <div className={x.stars} role="group" aria-label="تقييم الفريق">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" aria-pressed={order.rating >= n} aria-label={`${n} من 5`} onClick={() => update((o) => ({ ...o, rating: n }))}>
                <Icon name="star" size={24} />
              </button>
            ))}
            {order.rating > 0 && <span className={x.num}>{order.rating}/5</span>}
          </div>
        </section>
      )}

      {!order.cancelled && (
        <>
          <div className={x.tableWrap}>
            <table className={x.log}>
              <thead>
                <tr>
                  <th scope="col">المرحلة</th>
                  <th scope="col">الوقت المخطط</th>
                  <th scope="col">الحالة</th>
                </tr>
              </thead>
              <tbody>
                {STAGES.map((st, i) => {
                  const state = i < p.stage ? 'done' : i === p.stage ? 'now' : 'next';
                  return (
                    <tr key={st.label} className={x[state]} aria-current={state === 'now' ? 'step' : undefined}>
                      <th scope="row">
                        {st.label}
                        {state === 'now' && <small>{st.hint}</small>}
                      </th>
                      <td>{plannedTime(order.slot, i)}</td>
                      <td>{state === 'done' ? 'انتهت' : state === 'now' ? 'جارية' : 'لم تبدأ'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <section className={x.block}>
            <h2 className={x.sub}>فريقك</h2>
            <ul className={x.lines}>
              {CREW.slice(0, Math.min(CREW.length, people)).map((c) => (
                <li key={c.name}>
                  <span>{c.name}</span>
                  <span>{c.role}</span>
                </li>
              ))}
              {people > CREW.length && (
                <li>
                  <span>عمال تحميل</span>
                  <span className={x.num}>+{people - CREW.length}</span>
                </li>
              )}
            </ul>
          </section>
        </>
      )}

      <section className={x.block}>
        <h2 className={x.sub}>الحجز</h2>
        <p>
          {gDate(order.date, { weekday: 'long', day: 'numeric', month: 'long' })}، {order.slot}
        </p>
        <p>
          {order.name}،{' '}
          <span className={x.mono} dir="ltr">
            {order.phone}
          </span>
        </p>
        {order.note && <p className={x.note}>{order.note}</p>}
        <ul className={x.lines}>
          {THINGS.filter((t) => order.items[t.id]).map((t) => (
            <li key={t.id}>
              <span>{t.name}</span>
              <span className={x.num}>×{order.items[t.id]}</span>
            </li>
          ))}
          {order.custom.map((c) => (
            <li key={c.id}>
              <span>{c.name}</span>
              <span className={x.num}>×{c.qty}</span>
            </li>
          ))}
        </ul>
        <p className={x.line}>
          <span>الإجمالي شامل الضريبة</span>
          <strong className={x.big}>{money(order.total)}</strong>
        </p>
      </section>
      {!order.cancelled && p.stage < LOADING && (
        <>
          {moving ? (
            <div className={x.stack}>
              <SlotPicker date={moving.date} slot={moving.slot} taken={taken} setDate={(date) => setMoving({ date, slot: '' })} setSlot={(slot) => setMoving((m) => m && { ...m, slot })} />
              <div className={x.row}>
                <button
                  type="button"
                  className={x.primary}
                  disabled={!moving.slot || taken(moving.date, moving.slot)}
                  onClick={() => {
                    update((o) => ({ ...o, date: moving.date, slot: moving.slot, tick: 0 }));
                    setPlaying(false);
                    setMoving(null);
                    notify('تغيّر الموعد');
                  }}
                >
                  ثبّت الموعد
                </button>
                <button type="button" className={x.btn} onClick={() => setMoving(null)}>
                  أغلق
                </button>
              </div>
            </div>
          ) : null}
          <div className={x.row}>
            {!moving && (
              <button type="button" className={x.btn} onClick={() => setMoving({ date: addDays(todayIso(), 1), slot: '' })}>
                غيّر الموعد
              </button>
            )}
            <button
              type="button"
              className={x.danger}
              onClick={() => {
                setPlaying(false);
                askCancel();
              }}
            >
              ألغِ الحجز
            </button>
          </div>
        </>
      )}
      {(order.cancelled || p.done) && (
        <div className={x.row}>
          <button type="button" className={x.primary} onClick={rebook}>
            احجز بنفس الجرد
          </button>
        </div>
      )}
    </div>
  );
}

/* ───────── app ───────── */
const TITLES: Record<Page, string> = { inventory: 'جرد الأثاث', quote: 'عرض السعر', schedule: 'الموعد', moves: 'نقلاتي', move: 'يوم النقل' };

export default function Naqla() {
  const { page, param, go, href } = useRoute('naqla', PAGES, PAGES[0]);
  useTitle(`${TITLES[page]} | نقلة`);
  const [inv, setInv] = usePersisted<Inventory>('naqla:inventory-v2', SEED_INV);
  const [plan, setPlan] = usePersisted<Plan>('naqla:plan', SEED_PLAN);
  const [orders, setOrders] = usePersisted<Order[]>('naqla:orders-v2', seedOrders);
  const [toast, show] = useToast();
  const [custom, setCustom] = usePersisted<Custom[]>('naqla:custom', []);
  const [ask, setAsk] = useState(false);
  const [before, setBefore] = useState<{ inv: Inventory; custom: Custom[] } | null>(null);
  const orderId = LEGACY_IDS[param] ?? param;
  const order = orders.find((o) => o.id === orderId);

  // Custom pieces and the visitor's own bookings stay
  useStartBlank(() => {
    setInv({});
    setBefore(null);
    setAsk(false);
    setOrders((all) => all.filter((o) => !o.sample));
    go('inventory');
  });
  const reset = () => {
    setBefore({ inv, custom });
    setInv({});
    setCustom([]);
  };
  const undo = () => {
    if (!before) return;
    setInv(before.inv);
    setCustom(before.custom);
    setBefore(null);
  };
  const rebook = (o: Order) => {
    setBefore(null);
    setInv(o.items);
    setCustom(o.custom);
    setPlan(o.plan);
    go('schedule');
  };

  // stable per order so the simulation interval is not restarted on every tick
  const [updateOrder] = useState(() => (id: string) => (patch: (o: Order) => Order) => setOrders((all) => all.map((o) => (o.id === id ? patch(o) : o))));
  const [updaters] = useState(() => new Map<string, ReturnType<typeof updateOrder>>());
  const updaterFor = (id: string) => {
    let fn = updaters.get(id);
    if (!fn) {
      fn = updateOrder(id);
      updaters.set(id, fn);
    }
    return fn;
  };

  const book = (o: Order) => {
    setOrders((all) => [o, ...all]);
    show('تأكد الحجز');
    go('move', o.id);
  };

  const confirm = () => {
    if (order) {
      updaterFor(order.id)((o) => ({ ...o, cancelled: true }));
      show('أُلغي الحجز');
    }
    setAsk(false);
  };

  const current = page === 'move' ? 'moves' : page;
  const open = orders.filter(isOpen).length;
  const tabs = (
    <nav className={x.nav} aria-label="أقسام التطبيق">
      <span className={x.brand}>نقلة</span>
      {(
        [
          ['inventory', 'الجرد', 'layers'],
          ['quote', 'السعر', 'receipt'],
          ['schedule', 'الموعد', 'calendar'],
          ['moves', 'نقلاتي', 'truck'],
        ] as const
      ).map(([id, label, icon]) => (
        <Link key={id} to={href(id)} go={() => go(id)} current={current === id} className={x.navLink}>
          <Icon name={icon} size={20} />
          <span>{label}</span>
          {id === 'moves' && open > 0 && <b className={x.num}>{open}</b>}
        </Link>
      ))}
    </nav>
  );

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      tabs={tabs}
      overlay={
        <>
          {ask && (
            <Dialog title="إلغاء هذا الحجز؟" onClose={() => setAsk(false)}>
              <p>سيُلغى الموعد ولن يصل الفريق.</p>
              <div className={x.row}>
                <button type="button" className={x.btn} onClick={() => setAsk(false)}>
                  تراجع
                </button>
                <button type="button" className={x.danger} onClick={confirm}>
                  ألغِ الحجز
                </button>
              </div>
            </Dialog>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      {page === 'inventory' && (
        <InventoryPage
          inv={inv}
          setInv={(i) => {
            setBefore(null);
            setInv(i);
          }}
          custom={custom}
          setCustom={(c) => {
            setBefore(null);
            setCustom(c);
          }}
          reset={reset}
          undo={before ? undo : null}
          go={go}
          href={href}
        />
      )}
      {page === 'quote' && <QuotePage inv={inv} custom={custom} notify={show} plan={plan} setPlan={setPlan} go={go} href={href} />}
      {page === 'schedule' && <SchedulePage inv={inv} custom={custom} plan={plan} orders={orders} book={book} go={go} href={href} />}
      {page === 'moves' && <MovesPage orders={orders} go={go} href={href} />}
      {page === 'move' &&
        (order ? (
          <MovePage key={order.id} order={order} orders={orders} update={updaterFor(order.id)} askCancel={() => setAsk(true)} rebook={() => rebook(order)} notify={show} go={go} href={href} />
        ) : (
          <div className={x.page}>
            <h1 className={x.title}>الحجز غير موجود</h1>
            <Blank
              title="لم نعثر على هذه النقلة"
              action={
                <Link to={href('moves')} go={() => go('moves')} className={x.primary}>
                  العودة إلى نقلاتي
                </Link>
              }
            />
          </div>
        ))}
    </PhoneStage>
  );
}
