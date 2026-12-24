import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import '@fontsource/noto-kufi-arabic/600.css';
import '@fontsource/noto-kufi-arabic/700.css';
import { useId, useRef, useState, type FormEvent, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { gDate, sar, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Link, Toast } from '../ui';
import x from './athath.module.css';

/* ───────── البيانات ───────── */
type Kind = 'sofa' | 'armchair' | 'bed' | 'coffee' | 'dining' | 'wardrobe' | 'desk' | 'rug' | 'own';
type Zone = 'living' | 'bedroom' | 'dining' | 'work';

interface Product {
  id: string;
  name: string;
  kind: Kind;
  zone: Zone;
  w: number;
  d: number;
  h: number;
  price: number;
  /** null: quoted when the order is placed */
  assembly: number | null;
  finish: 'fabric' | 'wood';
  about: string;
  sku: string;
  /** Units in stock; undefined means made to order */
  stock?: number;
  /** Days until the earliest delivery */
  lead: number;
}

interface Finish {
  id: string;
  name: string;
  color: string;
}

const FINISHES: Record<Product['finish'], Finish[]> = {
  fabric: [
    { id: 'olive', name: 'كتان زيتوني', color: '#66755f' },
    { id: 'sand', name: 'قطن رملي', color: '#d9c6a5' },
    { id: 'clay', name: 'مخمل قرميدي', color: '#a9604a' },
    { id: 'indigo', name: 'قماش نيلي', color: '#3f5573' },
    { id: 'coal', name: 'صوف فحمي', color: '#4b4a48' },
  ],
  wood: [
    { id: 'oak', name: 'بلوط فاتح', color: '#c9a574' },
    { id: 'walnut', name: 'جوز داكن', color: '#7a5436' },
    { id: 'ash', name: 'رماد مبيّض', color: '#d8ccb8' },
  ],
};

const PRODUCTS: Product[] = [
  { id: 'rawda', name: 'كنبة الروضة الثلاثية', kind: 'sofa', zone: 'living', w: 218, d: 93, h: 82, price: 3449, assembly: 150, finish: 'fabric', about: 'هيكل زان، إسفنج كثافة 32، أغطية بسحاب', sku: 'SF-220-014', stock: 6, lead: 3 },
  { id: 'nakheel', name: 'كنبة النخيل الثنائية', kind: 'sofa', zone: 'living', w: 163, d: 88, h: 79, price: 2595, assembly: 120, finish: 'fabric', about: 'مقعدان، أرجل 15 سم', sku: 'SF-160-009', stock: 1, lead: 3 },
  { id: 'sakina', name: 'كرسي السكينة', kind: 'armchair', zone: 'living', w: 86, d: 82, h: 86, price: 1185, assembly: 60, finish: 'fabric', about: 'ظهر 86 سم، عمق مقعد عميق', sku: 'CH-090-021', stock: 4, lead: 3 },
  { id: 'ward', name: 'سرير الورد المزدوج', kind: 'bed', zone: 'bedroom', w: 187, d: 214, h: 112, price: 4120, assembly: null, finish: 'fabric', about: 'ألواح خشبية، المرتبة غير مشمولة', sku: 'BD-180-006', lead: 21 },
  { id: 'sidr', name: 'طاولة السدر للقهوة', kind: 'coffee', zone: 'living', w: 112, d: 62, h: 43, price: 875, assembly: 40, finish: 'wood', about: 'حواف دائرية، رف سفلي', sku: 'CT-110-032', stock: 6, lead: 3 },
  { id: 'diwan', name: 'طاولة الديوان لستة أشخاص', kind: 'dining', zone: 'dining', w: 180, d: 160, h: 76, price: 2780, assembly: 180, finish: 'wood', about: 'مع 6 كراسي، المقاس يشمل سحبها', sku: 'DT-180-011', lead: 21 },
  { id: 'khazana', name: 'خزانة الدار', kind: 'wardrobe', zone: 'bedroom', w: 158, d: 58, h: 212, price: 3290, assembly: 300, finish: 'wood', about: '3 أبواب، رفوف متحركة، علاّقة', sku: 'WD-160-004', stock: 2, lead: 7 },
  { id: 'qalam', name: 'مكتب القلم', kind: 'desk', zone: 'work', w: 128, d: 68, h: 75, price: 1039, assembly: 80, finish: 'wood', about: 'درجان، فتحة أسلاك', sku: 'DK-130-017', stock: 5, lead: 3 },
  { id: 'bisat', name: 'سجادة البساط المنسوجة', kind: 'rug', zone: 'living', w: 235, d: 165, h: 1, price: 765, assembly: 0, finish: 'fabric', about: 'نسج مسطح', sku: 'RG-240-025', stock: 3, lead: 3 },
];

const ZONES: { id: Zone | 'all'; label: string }[] = [
  { id: 'all', label: 'كل الغرف' },
  { id: 'living', label: 'المجلس' },
  { id: 'bedroom', label: 'النوم' },
  { id: 'dining', label: 'الطعام' },
  { id: 'work', label: 'المكتب' },
];

const CITIES = ['الرياض', 'جدة', 'الدمام', 'المدينة المنورة', 'أبها'];
const SLOTS = ['صباحاً من 9 إلى 12', 'ظهراً من 1 إلى 4', 'مساءً من 5 إلى 9'];

interface Placed {
  uid: string;
  pid: string;
  finish: string;
  x: number;
  y: number;
  rot: number;
  /** Set for a visitor's own piece (pid 'own') */
  custom?: { name: string; w: number; d: number };
}
type Wall = 'top' | 'bottom' | 'right' | 'left';
interface Door {
  wall: Wall;
  /** Distance from the left end (top and bottom walls) or the top end (side walls) */
  at: number;
  w: number;
}
interface Room {
  w: number;
  d: number;
  door: Door;
  items: Placed[];
}
interface Line {
  pid: string;
  finish: string;
  qty: number;
  assembly: boolean;
}
interface Order {
  id: string;
  date: string;
  delivery: string;
  slot: string;
  city: string;
  name: string;
  phone?: string;
  district: string;
  lines: Line[];
  total: number;
  cancelled: boolean;
}

const SEED_ROOM: Room = {
  w: 480,
  d: 400,
  door: { wall: 'bottom', at: 370, w: 90 },
  items: [
    { uid: 'r1', pid: 'bisat', finish: 'sand', x: 120, y: 80, rot: 0 },
    { uid: 'r2', pid: 'rawda', finish: 'olive', x: 130, y: 10, rot: 0 },
    { uid: 'r3', pid: 'sidr', finish: 'walnut', x: 190, y: 140, rot: 0 },
  ],
};

const seedOrder = (id: string, placed: number, due: number, slot: number, name: string, city: string, district: string, phone: string | undefined, lines: Line[], cancelled = false): Order => ({
  id,
  date: addDays(todayIso(), placed),
  delivery: addDays(todayIso(), due),
  slot: SLOTS[slot],
  city,
  district,
  name,
  phone,
  lines,
  total: totals(lines).total,
  cancelled,
});

const seedOrders = (): Order[] => [
  seedOrder('AT-2052', -2, 0, 0, 'أم فهد', 'أبها', 'المنسك', undefined, [{ pid: 'bisat', finish: 'clay', qty: 1, assembly: false }]),
  seedOrder('AT-2047', -6, 4, 1, 'عبدالرحمن بن سعود آل الشيخ', 'الدمام', 'الفيصلية', '0533816402', [
    { pid: 'nakheel', finish: 'indigo', qty: 1, assembly: true },
    { pid: 'sidr', finish: 'oak', qty: 1, assembly: false },
  ]),
  seedOrder('AT-2041', -19, -12, 2, 'ريم القحطاني', 'جدة', 'الروضة', '0556204819', [{ pid: 'sakina', finish: 'sand', qty: 1, assembly: false }], true),
  seedOrder('AT-2038', -34, -27, 2, 'نورة العتيبي', 'الرياض', 'الملقا', '0504471936', [{ pid: 'qalam', finish: 'oak', qty: 1, assembly: true }]),
];

const product = (id: string) => PRODUCTS.find((p) => p.id === id);
const ownProduct = (c: { name: string; w: number; d: number }): Product => ({ id: 'own', name: c.name, kind: 'own', zone: 'living', w: c.w, d: c.d, h: 0, price: 0, assembly: 0, finish: 'wood', about: '', sku: '', lead: 0 });
const resolve = (i: Placed) => (i.custom ? ownProduct(i.custom) : product(i.pid));
const maxQty = (p: Product) => p.stock ?? 9;
const availability = (p: Product) => (p.stock === undefined ? `تفصيل ${p.lead} يوماً` : p.stock === 1 ? 'باقي 1' : `متوفر ${p.stock}`);
const size = (p: Product) => (p.h ? `${p.w} × ${p.d} × ${p.h} سم` : `${p.w} × ${p.d} سم`);
const normalize = (t: string) => t.trim().replace(/[\u064B-\u0652]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
const finishOf = (p: Product, id: string) => FINISHES[p.finish].find((f) => f.id === id) ?? FINISHES[p.finish][0];

function totals(lines: Line[]) {
  let goods = 0;
  let assembly = 0;
  for (const l of lines) {
    const p = product(l.pid);
    if (!p) continue;
    goods += p.price * l.qty;
    if (l.assembly) assembly += (p.assembly ?? 0) * l.qty;
  }
  const delivery = lines.length === 0 || goods >= 5000 ? 0 : 250;
  // prices are VAT-inclusive: report the VAT share of the total
  const total = goods + assembly + delivery;
  return { goods, assembly, delivery, vat: (total * 15) / 115, total };
}

/* ───────── هندسة الغرفة (بالسنتيمتر) ───────── */
const SNAP = 10;
const footprint = (p: Product, rot: number) => (rot % 180 === 0 ? { w: p.w, d: p.d } : { w: p.d, d: p.w });
const clamp = (v: number, max: number) => Math.max(0, Math.min(Math.max(0, max), Math.round(v / SNAP) * SNAP));

interface Box {
  x: number;
  y: number;
  w: number;
  d: number;
}
const hits = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.d && b.y < a.y + a.d;
/** Floor area swept by the door leaf, kept inside its wall */
function doorBox({ w, d, door }: Room): Box {
  const side = door.wall === 'left' || door.wall === 'right';
  const size = Math.min(door.w, w, d);
  const at = Math.max(0, Math.min(door.at, (side ? d : w) - size));
  const x = side ? (door.wall === 'left' ? 0 : w - size) : at;
  const y = side ? at : door.wall === 'top' ? 0 : d - size;
  return { x, y, w: size, d: size };
}

/** Maps door drawing coordinates (wall on y = 0, room towards -y) onto the chosen wall */
function doorTransform(room: Room) {
  const box = doorBox(room);
  switch (room.door.wall) {
    case 'top':
      return `translate(${box.x} 0) scale(1 -1)`;
    case 'left':
      return `translate(0 ${box.y}) rotate(90)`;
    case 'right':
      return `translate(${room.w} ${box.y}) rotate(90) scale(1 -1)`;
    default:
      return `translate(${box.x} ${room.d})`;
  }
}

function problemsOf(item: Placed, room: Room): string[] {
  const p = resolve(item);
  if (!p) return [];
  const box = { x: item.x, y: item.y, ...footprint(p, item.rot) };
  const out: string[] = [];
  if (box.x + box.w > room.w || box.y + box.d > room.d) out.push('تتجاوز حدود الغرفة');
  if (p.kind === 'rug') return out;
  if (hits(box, doorBox(room))) out.push('تعيق فتح الباب');
  for (const o of room.items) {
    const q = resolve(o);
    if (o.uid === item.uid || !q || q.kind === 'rug') continue;
    if (hits(box, { x: o.x, y: o.y, ...footprint(q, o.rot) })) out.push(`تتداخل مع ${q.name}`);
  }
  return out;
}

/** أول موضع خالٍ للقطعة، أو null إن لم يوجد */
function freeSpot(p: Product, finish: string, room: Room): Placed | null {
  for (const rot of [0, 90]) {
    const f = footprint(p, rot);
    for (let y = 0; y + f.d <= room.d; y += SNAP) {
      for (let px = 0; px + f.w <= room.w; px += SNAP) {
        const item: Placed = { uid: uid(), pid: p.id, finish, x: px, y, rot, custom: p.id === 'own' ? { name: p.name, w: p.w, d: p.d } : undefined };
        if (problemsOf(item, room).length === 0) return item;
      }
    }
  }
  return null;
}

/* ───────── الرسوم ───────── */
function Art({ p, color, label }: { p: Product; color: string; label?: string }) {
  const shade = (o: number) => ({ fill: '#000', opacity: o });
  const body = () => {
    switch (p.kind) {
      case 'sofa':
      case 'armchair': {
        const wide = p.kind === 'sofa';
        const l = wide ? (p.w > 200 ? 20 : 45) : 85;
        const w = 320 - l * 2;
        const seats = wide ? (p.w > 200 ? 3 : 2) : 1;
        const sw = (w - 60) / seats;
        return (
          <>
            {[l + 16, l + w - 26].map((px) => (
              <path key={px} d={`M${px} 166h10l-3 22h-4z`} fill="#5b412c" />
            ))}
            <rect x={l + 16} y={48} width={w - 32} height={90} rx={18} fill={color} />
            {/* seat base: fills the notches between the rounded seat cushions */}
            <rect x={l + 20} y={130} width={w - 40} height={14} fill={color} />
            <rect x={l + 20} y={130} width={w - 40} height={14} {...shade(0.1)} />
            {Array.from({ length: seats }, (_, i) => (
              <g key={i}>
                <rect x={l + 31 + i * sw} y={56} width={sw - 2} height={66} rx={16} fill={color} />
                <rect x={l + 31 + i * sw} y={56} width={sw - 2} height={66} rx={16} fill="none" stroke="#000" strokeOpacity={0.22} />
                <rect x={l + 30 + i * sw} y={116} width={sw} height={28} rx={9} fill={color} />
                <rect x={l + 30 + i * sw} y={132} width={sw} height={12} rx={6} {...shade(0.1)} />
              </g>
            ))}
            <rect x={l + 6} y={142} width={w - 12} height={26} rx={7} fill={color} />
            <rect x={l + 6} y={142} width={w - 12} height={26} rx={7} {...shade(0.18)} />
            {[l, l + w - 34].map((px) => (
              <g key={px}><rect x={px} y={94} width={34} height={76} rx={15} fill={color} /><rect x={px} y={94} width={34} height={76} rx={15} {...shade(0.08)} /></g>
            ))}
          </>
        );
      }
      case 'bed':
        return (
          <>
            <rect x={50} y={34} width={220} height={110} rx={28} fill={color} />
            <path d="M105 40v80M160 36v84M215 40v80" stroke="#000" strokeOpacity={0.16} strokeWidth={2} />
            <rect x={70} y={98} width={80} height={32} rx={12} fill="#fbfaf6" stroke="#c9c5b8" />
            <rect x={170} y={98} width={80} height={32} rx={12} fill="#fbfaf6" stroke="#c9c5b8" />
            <rect x={40} y={124} width={240} height={30} rx={8} fill="#ece8dc" />
            <rect x={40} y={146} width={240} height={26} rx={6} fill={color} />
            <rect x={40} y={146} width={240} height={26} rx={6} {...shade(0.15)} />
            <path d="M52 172h12v16H52zM256 172h12v16h-12z" fill="#5b412c" />
          </>
        );
      case 'coffee':
      case 'desk':
      case 'dining': {
        const top = p.kind === 'coffee' ? 110 : 70;
        return (
          <>
            {p.kind === 'dining' && [46, 250].map((px) => <path key={px} d={`M${px} 40h24v78h-24zM${px + 2} 118h5v70h-5zM${px + 17} 118h5v70h-5z`} fill={color} opacity={0.65} />)}
            <path d={`M62 ${top + 12}h12l-4 ${176 - top}h-6zM246 ${top + 12}h12l-2 ${176 - top}h-6z`} fill={color} />
            <rect x={44} y={top} width={232} height={15} rx={7} fill={color} />
            <rect x={60} y={top + 15} width={200} height={p.kind === 'desk' ? 34 : 9} fill={color} />
            <rect x={60} y={top + 15} width={200} height={p.kind === 'desk' ? 34 : 9} {...shade(0.16)} />
            {p.kind === 'desk' && <path d="M160 85v34M105 100h22M193 100h22" stroke="#fff" strokeOpacity={0.6} strokeWidth={3} />}
            {p.kind === 'coffee' && <rect x={68} y={158} width={184} height={8} rx={4} fill={color} />}
          </>
        );
      }
      case 'wardrobe':
        return (
          <>
            <rect x={78} y={16} width={164} height={164} rx={5} fill={color} />
            <path d="M133 20v156M187 20v156" stroke="#000" strokeOpacity={0.28} strokeWidth={2} />
            <path d="M124 86v28M142 86v28M196 86v28" stroke="#fff" strokeOpacity={0.75} strokeWidth={4} strokeLinecap="round" />
            <path d="M90 180h10v8H90zM220 180h10v8h-10z" fill="#5b412c" />
          </>
        );
      case 'rug':
        return (
          <>
            <path d="M62 66h196l38 100H24z" fill={color} />
            <path d="M78 80h164l26 72H52zM100 96h120l14 40H86z" fill="none" stroke="#000" strokeOpacity={0.25} strokeWidth={4} />
            <path d="M24 166v10M58 166v10M92 166v10M126 166v10M160 166v10M194 166v10M228 166v10M262 166v10M296 166v10" stroke={color} strokeWidth={3} />
          </>
        );
    }
  };
  return (
    <svg className={x.art} viewBox="0 0 320 200" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {body()}
    </svg>
  );
}

/** مسقط علوي للقطعة بمقاسها الحقيقي، وظهرها نحو الأعلى قبل التدوير */
function TopView({ p, color }: { p: Product; color: string }) {
  const { w, d, kind } = p;
  const line = { fill: 'none', stroke: '#1a1914', strokeOpacity: 0.55, strokeWidth: 2 };
  const base = <rect width={w} height={d} rx={kind === 'coffee' ? 16 : 7} fill={color} stroke="#1a1914" strokeWidth={2.5} />;
  switch (kind) {
    case 'sofa':
    case 'armchair': {
      const seats = w > 200 ? 3 : w > 100 ? 2 : 1;
      const sw = (w - 36) / seats;
      return (
        <>
          {base}
          <path d={`M18 ${d}V22H${w - 18}V${d}`} {...line} />
          {Array.from({ length: seats - 1 }, (_, i) => (
            <path key={i} d={`M${18 + sw * (i + 1)} 22V${d}`} {...line} />
          ))}
        </>
      );
    }
    case 'bed':
      return (
        <>
          {base}
          <rect x={14} y={18} width={w / 2 - 22} height={38} rx={9} fill="#fbfaf6" />
          <rect x={w / 2 + 8} y={18} width={w / 2 - 22} height={38} rx={9} fill="#fbfaf6" />
          <path d={`M0 ${d * 0.36}H${w}M0 12H${w}`} {...line} />
        </>
      );
    case 'dining':
      return (
        <>
          {[20, 70, 120].map((px) => (
            <g key={px}><rect x={px} y={2} width={40} height={38} rx={8} fill={color} stroke="#1a1914" strokeWidth={2} /><rect x={px} y={d - 40} width={40} height={38} rx={8} fill={color} stroke="#1a1914" strokeWidth={2} /></g>
          ))}
          <rect x={6} y={34} width={w - 12} height={d - 68} rx={10} fill={color} stroke="#1a1914" strokeWidth={2.5} />
        </>
      );
    case 'wardrobe':
      return (
        <>
          {base}
          <path d={`M0 0L${w} ${d}M${w} 0L0 ${d}`} {...line} />
        </>
      );
    case 'desk':
      return (
        <>
          {base}
          <rect x={w / 2 - 25} y={12} width={50} height={9} fill="#1a1914" />
          <rect x={w / 2 - 30} y={32} width={60} height={22} rx={4} {...line} />
        </>
      );
    case 'rug':
      return (
        <>
          <rect width={w} height={d} fill={color} opacity={0.55} stroke="#1a1914" strokeOpacity={0.5} strokeDasharray="7 5" strokeWidth={2} />
          <rect x={16} y={16} width={w - 32} height={d - 32} {...line} />
        </>
      );
    default:
      return (
        <>
          {base}
          <rect x={10} y={10} width={w - 20} height={d - 20} rx={9} {...line} />
        </>
      );
  }
}

/* ───────── أجزاء مشتركة ───────── */
function Swatches({ p, value, onChange }: { p: Product; value: string; onChange: (id: string) => void }) {
  return (
    <fieldset className={x.swatches}>
      <legend>{p.finish === 'fabric' ? 'القماش' : 'لون الخشب'}: <b>{finishOf(p, value).name}</b></legend>
      {FINISHES[p.finish].map((f) => (
        <button key={f.id} type="button" className={x.swatch} aria-pressed={f.id === value} aria-label={f.name} title={f.name} onClick={() => onChange(f.id)}>
          <span style={{ background: f.color }}>{f.id === value && <Icon name="check" size={18} />}</span>
        </button>
      ))}
    </fieldset>
  );
}

/** Footprint drawn at one scale for every row: 0.4px per cm */
function PlanCell({ p }: { p: Product }) {
  return (
    <svg className={x.plan2d} width={(p.w + 4) * 0.4} height={(p.d + 36) * 0.4} viewBox={`-2 -34 ${p.w + 4} ${p.d + 36}`} aria-hidden="true">
      <g className={x.dimLine}><path d={`M0 -18H${p.w}M0 -30v24M${p.w} -30v24`} /></g>
      <TopView p={p} color={FINISHES[p.finish][0].color} />
    </svg>
  );
}

function Empty({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className={`${x.panelBox} ${x.empty}`}>
      <b>{title}</b>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}

function NumField({ label, value, min, max, onCommit }: { label: string; value: number; min: number; max: number; onCommit: (n: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const bad = draft !== null && !(Number(draft) >= min && Number(draft) <= max);
  return (
    <label className={x.num}>
      <span>{label} (سم)</span>
      <input
        className={x.input}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={draft ?? value}
        aria-invalid={bad}
        onChange={(e) => {
          setDraft(e.target.value);
          const n = Math.round(Number(e.target.value));
          if (n >= min && n <= max) onCommit(n);
        }}
        onBlur={() => setDraft(null)}
      />
      {bad && <small className={x.error} role="alert">اكتب من {min} إلى {max}</small>}
    </label>
  );
}

function Arrow({ turn }: { turn: number }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" style={{ transform: `rotate(${turn}deg)` }}><path d="M12 20V4M5 11l7-7 7 7" /></svg>
  );
}

/* ───────── المعرض ───────── */
function Catalog({ room, href, go, planHref, onPlan }: { room: Room; href: (id: string) => string; go: (id: string) => void; planHref: string; onPlan: () => void }) {
  const [zone, setZone] = useState<Zone | 'all'>('all');
  const [q, setQ] = useState('');
  const [fitsOnly, setFitsOnly] = useState(false);
  const fits = (p: Product) => (p.w <= room.w && p.d <= room.d) || (p.d <= room.w && p.w <= room.d);
  const list = PRODUCTS.filter((p) => (zone === 'all' || p.zone === zone) && normalize(p.name).includes(normalize(q)) && (!fitsOnly || freeSpot(p, '', room) !== null));
  const clear = () => {
    setQ('');
    setZone('all');
    setFitsOnly(false);
  };
  return (
    <>
      <div className={x.head}>
        <h1>قائمة القطع</h1>
        <Link to={planHref} go={onPlan} className={x.headLink}>مقاس غرفتك <bdi className={x.n}>{room.w} × {room.d}</bdi> سم</Link>
      </div>
      <div className={x.filters}>
        <div className={x.chips} role="group" aria-label="تصفية حسب الغرفة">
          {ZONES.map((z) => (
            <button key={z.id} type="button" aria-pressed={zone === z.id} onClick={() => setZone(z.id)}>{z.label} ({PRODUCTS.filter((p) => z.id === 'all' || p.zone === z.id).length})</button>
          ))}
        </div>
        <input className={`${x.input} ${x.search}`} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث باسم القطعة" aria-label="ابحث باسم القطعة" />
        <label className={x.check}>
          <input type="checkbox" checked={fitsOnly} onChange={(e) => setFitsOnly(e.target.checked)} />
          ما يتسع في المساحة الخالية من غرفتي
        </label>
      </div>
      {list.length === 0 ? (
        <Empty title="لا توجد قطع مطابقة" hint="اكتب اسم القطعة، مثل: كنبة أو طاولة." action={<button type="button" className={`${x.btn} ${x.primary}`} onClick={clear}>امسح التصفية</button>} />
      ) : (
        <>
          <div className={x.tableWrap}>
            <table className={`${x.table} ${x.stack} ${x.catalog}`}>
              <thead>
                <tr><th className={x.planCell}>المسقط</th><th>القطعة</th><th>العرض</th><th>العمق</th><th>الارتفاع</th><th>السعر</th><th>غرفتك</th></tr>
              </thead>
              <tbody>
                {list.map((p) => (
                  <tr key={p.id}>
                    <td className={x.planCell}><PlanCell p={p} /></td>
                    <th scope="row" className={x.nameCell}>
                      <Link to={href(p.id)} go={() => go(p.id)} className={x.pieceName}>{p.name}</Link>
                      <span className={x.code}><bdi className={x.n}>{p.sku}</bdi>، {availability(p)}</span>
                      <span className={x.mDims}><bdi className={x.n}>{p.w} × {p.d} × {p.h}</bdi> سم</span>
                    </th>
                    <td className={`${x.dimCell} ${x.n}`}>{p.w}</td>
                    <td className={`${x.dimCell} ${x.n}`}>{p.d}</td>
                    <td className={`${x.dimCell} ${x.n}`}>{p.h}</td>
                    <td className={x.price}>{sar(p.price)}</td>
                    <td className={fits(p) ? x.ok : x.warn}>{fits(p) ? 'تتسع' : 'لا تتسع'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className={`${x.scaleNote} ${x.muted}`}><span>المساقط بمقياس واحد، المقاسات بالسنتيمتر</span><span>عدد القطع: {list.length}، الأسعار شاملة ضريبة 15%</span></p>
        </>
      )}
    </>
  );
}

/* ───────── صفحة القطعة ───────── */
function ProductPage({ p, room, onCart, onRoom }: { p: Product; room: Room; onCart: (finish: string) => void; onRoom: (finish: string) => void }) {
  const [finish, setFinish] = useState(FINISHES[p.finish][0].id);
  const f = finishOf(p, finish);
  const spot = freeSpot(p, finish, room) !== null;
  return (
    <div className={x.product}>
      <div className={x.stage}><Art p={p} color={f.color} label={`رسم ${p.name} بلون ${f.name}`} /><div className={x.ruler} aria-hidden="true"><span className={x.n}>{p.w}</span> سم</div></div>
      <div className={x.info}>
        <h1>{p.name}</h1>
        <p className={x.price}>{sar(p.price)}</p>
        <p>{p.about}</p>
        <p className={x.stock}>{availability(p)}، رقم القطعة <bdi className={x.n}>{p.sku}</bdi></p>
        <Swatches p={p} value={finish} onChange={setFinish} />
        <div className={x.tableWrap}>
          <table className={`${x.table} ${x.specs}`}>
            <tbody>
              <tr><th scope="row">العرض</th><td><span className={x.n}>{p.w}</span> سم</td></tr>
              <tr><th scope="row">العمق</th><td><span className={x.n}>{p.d}</span> سم</td></tr>
              <tr><th scope="row">الارتفاع</th><td><span className={x.n}>{p.h}</span> سم</td></tr>
              <tr><th scope="row">التركيب</th><td>{p.assembly === null ? 'يحدد عند الطلب' : p.assembly ? sar(p.assembly) : 'لا يحتاج'}</td></tr>
            </tbody>
          </table>
        </div>
        <p className={spot ? x.fitOk : x.fitBad} role="status"><Icon name={spot ? 'check' : 'alert'} size={18} />{spot ? 'تتسع في غرفتك' : 'لا يوجد موضع خالٍ لها في غرفتك'}</p>
        <div className={x.actions}>
          <button type="button" className={`${x.btn} ${x.primary}`} onClick={() => onCart(finish)}>أضف للسلة</button>
          <button type="button" className={x.btn} onClick={() => onRoom(finish)}>ضعها بالغرفة</button>
        </div>
      </div>
    </div>
  );
}

/* ───────── مخطط الغرفة ───────── */
function Planner({
  room,
  setRoom,
  selected,
  select,
  onAdd,
  onBuy,
  onCopy,
}: {
  room: Room;
  setRoom: (fn: (r: Room) => Room) => void;
  selected: string;
  select: (id: string) => void;
  onAdd: (p: Product) => void;
  onBuy: () => void;
  onCopy: (text: string) => void;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{ id: string; dx: number; dy: number } | null>(null);
  const [removed, setRemoved] = useState<Placed | null>(null);
  const [pick, setPick] = useState(PRODUCTS[1].id);
  const hatch = useId();
  const [emptied, setEmptied] = useState<Placed[] | null>(null);
  const [own, setOwn] = useState({ name: '', w: '', d: '' });
  const [ownTried, setOwnTried] = useState(false);
  const item = room.items.find((i) => i.uid === selected);
  const itemProduct = item && resolve(item);
  const issues = room.items.map((i) => ({ i, p: resolve(i), list: problemsOf(i, room) })).filter((r) => r.list.length > 0);
  const door = doorBox(room);
  const used = room.items.reduce((a, i) => {
    const p = resolve(i);
    return p && p.kind !== 'rug' ? a + p.w * p.d : a;
  }, 0);

  const patch = (id: string, fn: (i: Placed, p: Product) => Placed) =>
    setRoom((r) => ({
      ...r,
      items: r.items.map((i) => {
        const p = resolve(i);
        return i.uid === id && p ? fn(i, p) : i;
      }),
    }));
  const moveTo = (id: string, nx: number, ny: number) =>
    patch(id, (i, p) => {
      const f = footprint(p, i.rot);
      return { ...i, x: clamp(nx, room.w - f.w), y: clamp(ny, room.d - f.d) };
    });
  const nudge = (i: Placed, dx: number, dy: number) => moveTo(i.uid, i.x + dx, i.y + dy);
  const rotate = (id: string) =>
    patch(id, (i, p) => {
      const rot = (i.rot + 90) % 360;
      const before = footprint(p, i.rot);
      const after = footprint(p, rot);
      return { ...i, rot, x: clamp(i.x + (before.w - after.w) / 2, room.w - after.w), y: clamp(i.y + (before.d - after.d) / 2, room.d - after.d) };
    });
  const remove = (id: string) => {
    setRemoved(room.items.find((i) => i.uid === id) ?? null);
    setRoom((r) => ({ ...r, items: r.items.filter((i) => i.uid !== id) }));
    select('');
  };

  const toRoom = (e: ReactPointerEvent) => {
    const m = svg.current?.getScreenCTM();
    return m ? new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse()) : null;
  };
  const onDown = (e: ReactPointerEvent<SVGGElement>, i: Placed) => {
    const at = toRoom(e);
    if (!at) return;
    select(i.uid);
    drag.current = { id: i.uid, dx: at.x - i.x, dy: at.y - i.y };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e: ReactPointerEvent) => {
    const at = drag.current && toRoom(e);
    if (at && drag.current) moveTo(drag.current.id, at.x - drag.current.dx, at.y - drag.current.dy);
  };
  const onUp = () => {
    drag.current = null;
  };
  const onKey = (e: KeyboardEvent, i: Placed) => {
    const step: Record<string, [number, number]> = { ArrowUp: [0, -SNAP], ArrowDown: [0, SNAP], ArrowLeft: [-SNAP, 0], ArrowRight: [SNAP, 0] };
    if (step[e.key]) nudge(i, ...step[e.key]);
    else if (e.key === 'r' || e.key === 'R' || e.key === 'ق') rotate(i.uid);
    else if (e.key === 'Delete') remove(i.uid);
    else if (e.key === 'Enter' || e.key === ' ') select(i.uid);
    else return;
    e.preventDefault();
  };

  const setDoor = (next: Partial<Door>) => setRoom((r) => ({ ...r, door: { ...r.door, ...next } }));
  const wallLength = room.door.wall === 'left' || room.door.wall === 'right' ? room.d : room.w;
  const ownValid = own.name.trim() !== '' && [own.w, own.d].every((v) => Number(v) >= 10 && Number(v) <= 900);
  const addOwn = (e: FormEvent) => {
    e.preventDefault();
    setOwnTried(true);
    if (!ownValid) return;
    onAdd(ownProduct({ name: own.name.trim(), w: Math.round(Number(own.w)), d: Math.round(Number(own.d)) }));
    setOwn({ name: '', w: '', d: '' });
    setOwnTried(false);
  };
  const summary = () => {
    const rows = room.items.flatMap((i, n) => {
      const p = resolve(i);
      if (!p) return [];
      const extra = i.custom ? 'من عندي' : `${finishOf(p, i.finish).name}، ${sar(p.price)}`;
      return [`${n + 1}. ${p.name}، ${size(p)}، ${extra}، ${i.x} سم من اليسار و${i.y} سم من الأعلى`];
    });
    const sum = room.items.reduce((a, i) => a + (resolve(i)?.price ?? 0), 0);
    return [`غرفة ${room.w} × ${room.d} سم`, ...rows, `مجموع القطع: ${sar(sum)} شامل الضريبة`].join('\n');
  };
  // the rug is drawn first so it stays under everything else
  const ordered = [...room.items].sort((a, b) => Number(b.pid === 'bisat') - Number(a.pid === 'bisat'));

  return (
    <>
      <div className={x.head}>
        <h1>مخطط الغرفة</h1>
      </div>
      <div className={x.sizes}>
          <NumField label="عرض الغرفة" value={room.w} min={200} max={900} onCommit={(w) => setRoom((r) => ({ ...r, w }))} />
          <NumField label="عمق الغرفة" value={room.d} min={200} max={900} onCommit={(d) => setRoom((r) => ({ ...r, d }))} />
          <label className={x.num}>
            <span>حائط الباب</span>
            <select className={x.input} value={room.door.wall} onChange={(e) => setDoor({ wall: e.target.value as Wall })}>
              <option value="top">الأعلى</option>
              <option value="bottom">الأسفل</option>
              <option value="right">اليمين</option>
              <option value="left">اليسار</option>
            </select>
          </label>
          <NumField label="بُعد الباب عن الزاوية" value={room.door.at} min={0} max={Math.max(0, wallLength - room.door.w)} onCommit={(at) => setDoor({ at })} />
          <NumField label="عرض الباب" value={room.door.w} min={60} max={150} onCommit={(w) => setDoor({ w })} />
          <button type="button" className={x.textLink} disabled={room.items.length === 0} onClick={() => { setEmptied(room.items); setRemoved(null); setRoom((r) => ({ ...r, items: [] })); select(''); }}>تفريغ الغرفة</button>
          {emptied && (
            <button type="button" className={x.textLink} onClick={() => { setRoom((r) => ({ ...r, items: [...emptied, ...r.items] })); setEmptied(null); }}>تراجع عن التفريغ</button>
          )}
      </div>

      <div className={x.planner}>
        <div className={`${x.panelBox} ${x.board}`}>
          <h2 className={x.bar}>المسقط</h2>
          <svg ref={svg} className={x.plan} viewBox={`-50 -50 ${room.w + 70} ${room.d + 70}`} role="group" aria-label={`مسقط علوي لغرفة بعرض ${room.w} وعمق ${room.d} سم`}>
            <defs>
              <pattern id={`${hatch}g`} width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="#2e2c25" strokeOpacity="0.14" /></pattern>
              <pattern id={`${hatch}h`} width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="14" fill="#9c2b20" /></pattern>
            </defs>
            <rect width={room.w} height={room.d} fill="#fffdf8" />
            <rect width={room.w} height={room.d} fill={`url(#${hatch}g)`} />
            <rect x={-7} y={-7} width={room.w + 14} height={room.d + 14} fill="none" stroke="#2e2c25" strokeWidth={14} />
            <g transform={doorTransform(room)}>
              <path d={`M0 7h${door.w}`} stroke="#fffdf8" strokeWidth={16} />
              <path d={`M0 0V${-door.w}A${door.w} ${door.w} 0 0 1 ${door.w} 0`} fill="none" stroke="#2e2c25" strokeWidth={2} strokeDasharray="7 6" />
            </g>
            <text x={door.x + door.w / 2} y={door.y + door.d / 2 + 6} className={x.planText}>الباب</text>
            <g className={x.dimLine}>
              <path d={`M0 -28H${room.w}M0 -37v18M${room.w} -37v18M-28 0V${room.d}M-37 0h18M-37 ${room.d}h18`} />
              <rect x={room.w / 2 - 36} y={-40} width={72} height={24} />
              <text x={room.w / 2} y={-22}>{room.w} سم</text>
              <g transform={`translate(-28 ${room.d / 2}) rotate(-90)`}><rect x={-36} y={-12} width={72} height={24} /><text y={6}>{room.d} سم</text></g>
            </g>
            {ordered.map((i) => {
              const p = resolve(i);
              if (!p) return null;
              const f = footprint(p, i.rot);
              const bad = problemsOf(i, room);
              return (
                <g
                  key={i.uid}
                  className={x.piece}
                  role="button"
                  tabIndex={0}
                  aria-pressed={i.uid === selected}
                  aria-label={`${p.name}، على بعد ${i.x} سم من اليسار و${i.y} سم من الأعلى${bad.length ? `، ${bad.join('، ')}` : ''}`}
                  onPointerDown={(e) => onDown(e, i)}
                  onPointerMove={onMove}
                  onPointerUp={onUp}
                  onPointerCancel={onUp}
                  onKeyDown={(e) => onKey(e, i)}
                  onFocus={() => select(i.uid)}
                >
                  <g transform={`translate(${i.x + f.w / 2} ${i.y + f.d / 2}) rotate(${i.rot}) translate(${-p.w / 2} ${-p.d / 2})`}><TopView p={p} color={i.custom ? '#ece6d6' : finishOf(p, i.finish).color} /></g>
                  {i.custom && <text x={i.x + f.w / 2} y={i.y + f.d / 2 + 6} className={x.planText}>{p.name}</text>}
                  {bad.length > 0 && (
                    <>
                      <rect x={i.x} y={i.y} width={f.w} height={f.d} fill={`url(#${hatch}h)`} opacity={0.4} />
                      <rect x={i.x} y={i.y} width={f.w} height={f.d} fill="none" stroke="#9c2b20" strokeWidth={5} />
                      <circle cx={i.x + f.w / 2} cy={i.y + f.d / 2} r={17} fill="#9c2b20" />
                      <text x={i.x + f.w / 2} y={i.y + f.d / 2 + 9} className={x.bang}>!</text>
                    </>
                  )}
                  {i.uid === selected && <rect className={x.ring} x={i.x - 6} y={i.y - 6} width={f.w + 12} height={f.d + 12} />}
                </g>
              );
            })}
          </svg>
          <p className={x.hint}>الأسهم تحرّك، R تدوير، Delete إزالة</p>
        </div>

        <aside className={x.side}>
          <div className={x.panelBox}>
            <h2 className={x.bar}>القطعة المحددة</h2>
            <div className={x.body}>
            <label className={x.field}>
              <span className={x.srOnly}>القطعة المحددة</span>
              <select className={x.input} value={item?.uid ?? ''} onChange={(e) => select(e.target.value)} disabled={room.items.length === 0}>
                <option value="">اختر من المخطط</option>
                {room.items.map((i, n) => (
                  <option key={i.uid} value={i.uid}>{n + 1}. {resolve(i)?.name}</option>
                ))}
              </select>
            </label>
            {item && itemProduct ? (
              <>
                <div className={x.pad} role="group" aria-label="تحريك القطعة 10 سم">
                  <button type="button" className={x.up} aria-label="حرّك نحو الأعلى" onClick={() => nudge(item, 0, -SNAP)}><Arrow turn={0} /></button>
                  <button type="button" className={x.left} aria-label="حرّك نحو اليسار" onClick={() => nudge(item, -SNAP, 0)}><Arrow turn={-90} /></button>
                  <button type="button" className={x.turn} aria-label="تدوير ربع دورة" onClick={() => rotate(item.uid)}><Icon name="refresh" size={20} /></button>
                  <button type="button" className={x.right} aria-label="حرّك نحو اليمين" onClick={() => nudge(item, SNAP, 0)}><Arrow turn={90} /></button>
                  <button type="button" className={x.down} aria-label="حرّك نحو الأسفل" onClick={() => nudge(item, 0, SNAP)}><Arrow turn={180} /></button>
                </div>
                {!item.custom && <Swatches p={itemProduct} value={item.finish} onChange={(finish) => patch(item.uid, (i) => ({ ...i, finish }))} />}
                <button type="button" className={`${x.btn} ${x.danger}`} onClick={() => remove(item.uid)}><Icon name="trash" size={16} /> إزالة من الغرفة</button>
              </>
            ) : (
              <p className={x.muted}>{room.items.length ? 'حدد قطعة لتحريكها أو تدويرها.' : 'الغرفة فارغة'}</p>
            )}
            {removed && (
              <button type="button" className={x.btn} onClick={() => { setRoom((r) => ({ ...r, items: [...r.items, removed] })); setRemoved(null); }}>تراجع عن الإزالة</button>
            )}
            </div>
          </div>

          <div className={x.panelBox} aria-live="polite">
            <h2 className={x.bar}>فحص المقاس</h2>
            <div className={x.body}>
            {issues.length === 0 ? (
              <p className={x.fitOk}><Icon name="check" size={18} /> {room.items.length ? 'لا تداخل بين القطع' : 'لا قطع في الغرفة'}</p>
            ) : (
              <ul className={x.issues}>
                {issues.map(({ i, p, list }) => (
                  <li key={i.uid}><button type="button" onClick={() => select(i.uid)}><Icon name="alert" size={18} /><span><b>{p?.name}</b>{list.join('، ')}</span></button></li>
                ))}
              </ul>
            )}
            <p className={x.muted}>المساحة المشغولة <span className={x.n}>{Math.round((used / (room.w * room.d)) * 100)}%</span> من الأرضية.</p>
            </div>
          </div>

          <div className={x.panelBox}>
            <h2 className={x.bar}>إضافة قطعة</h2>
            <div className={x.body}>
            <label className={x.field}>
              <span className={x.srOnly}>إضافة قطعة</span>
              <select className={x.input} value={pick} onChange={(e) => setPick(e.target.value)}>
                {PRODUCTS.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({p.w}×{p.d})</option>
                ))}
              </select>
            </label>
            <button type="button" className={x.btn} onClick={() => { const p = product(pick); if (p) onAdd(p); }}>ضعها بالغرفة</button>
            <form className={x.own} onSubmit={addOwn} noValidate>
              <h2>قطعة من عندي</h2>
              <label><span>الاسم</span><input className={x.input} value={own.name} maxLength={30} onChange={(e) => setOwn({ ...own, name: e.target.value })} /></label>
              <label><span>العرض (سم)</span><input className={x.input} type="number" inputMode="numeric" value={own.w} onChange={(e) => setOwn({ ...own, w: e.target.value })} /></label>
              <label><span>العمق (سم)</span><input className={x.input} type="number" inputMode="numeric" value={own.d} onChange={(e) => setOwn({ ...own, d: e.target.value })} /></label>
              {ownTried && !ownValid && <small className={x.error} role="alert">اكتب الاسم، والعرض والعمق من 10 إلى 900 سم</small>}
              <button type="submit" className={x.btn}>أضف قطعتي</button>
            </form>
            <button type="button" className={`${x.btn} ${x.primary}`} disabled={!room.items.some((i) => !i.custom) || issues.length > 0} onClick={onBuy}>أضف قطع الغرفة للسلة</button>
            {issues.length > 0 && <p className={x.muted}>أصلح ملاحظات المقاس ثم أضف للسلة</p>}
            <button type="button" className={x.btn} disabled={room.items.length === 0} onClick={() => onCopy(summary())}>انسخ للواتساب</button>
            </div>
          </div>
        </aside>
      </div>
    </>
  );
}

/* ───────── السلة وإتمام الطلب ───────── */
function CartPage({ cart, setCart, onOrder, onBrowse }: { cart: Line[]; setCart: (fn: (c: Line[]) => Line[]) => void; onOrder: (o: Omit<Order, 'id'>) => void; onBrowse: () => void }) {
  const [form, setForm] = usePersisted('athath:checkout', { name: '', phone: '', city: CITIES[0], district: '', date: '', slot: SLOTS[0] });
  const [tried, setTried] = useState(false);
  const [removed, setRemoved] = useState<{ line: Line; at: number } | null>(null);
  const [pending, run] = usePending();
  const min = addDays(todayIso(), Math.max(3, ...cart.map((l) => product(l.pid)?.lead ?? 0)));
  const t = totals(cart);
  const errors = {
    name: form.name.trim().length < 3 ? 'اكتب الاسم من 3 أحرف على الأقل' : '',
    phone: /^05\d{8}$/.test(form.phone) ? '' : 'رقم الجوال 10 أرقام يبدأ بـ05',
    district: form.district.trim() ? '' : 'اكتب اسم الحي',
    date: form.date >= min ? '' : `اختر تاريخاً من ${gDate(min)}`,
  };
  const set = (key: keyof typeof form, value: string) => setForm((f) => ({ ...f, [key]: value }));
  const change = (n: number, next: Partial<Line>) => setCart((c) => c.map((l, i) => (i === n ? { ...l, ...next } : l)));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (Object.values(errors).some(Boolean)) return;
    run(() =>
      onOrder({
        date: todayIso(),
        delivery: form.date,
        slot: form.slot,
        city: form.city,
        name: form.name.trim(),
        phone: form.phone,
        district: form.district.trim(),
        lines: cart,
        total: t.total,
        cancelled: false,
      }),
    );
  };
  const restore = (c: Line[], line: Line, at: number) => {
    const same = (l: Line) => l.pid === line.pid && l.finish === line.finish;
    const p = product(line.pid);
    if (c.some(same)) return c.map((l) => (same(l) ? { ...l, qty: Math.min(p ? maxQty(p) : 9, l.qty + line.qty) } : l));
    return [...c.slice(0, at), line, ...c.slice(at)];
  };
  const undo = removed && (
    <button type="button" className={x.btn} onClick={() => { setCart((c) => restore(c, removed.line, removed.at)); setRemoved(null); }}>تراجع عن الحذف</button>
  );

  if (cart.length === 0)
    return (
      <>
        <div className={x.head}><h1>السلة</h1></div>
        <Empty
          title="سلتك فارغة"
          hint="أضف قطعة من المعرض أو من مخطط الغرفة"
          action={
            <div className={x.actions}><button type="button" className={`${x.btn} ${x.primary}`} onClick={onBrowse}>المعرض</button>{undo}</div>
          }
        />
      </>
    );

  const field = (key: 'name' | 'phone' | 'district' | 'date', label: string, type: string, extra?: { min?: string; inputMode?: 'tel'; placeholder?: string }) => (
    <label className={x.field}>
      <span>{label}</span>
      <input className={x.input} type={type} value={form[key]} onChange={(e) => set(key, e.target.value)} aria-invalid={tried && !!errors[key]} {...extra} />
      {tried && errors[key] && (
        <small className={x.error} role="alert">{errors[key]}</small>
      )}
    </label>
  );

  return (
    <>
      <div className={x.head}><h1>السلة</h1></div>
      <div className={x.checkout}>
        <section aria-label="القطع المختارة">
          <div className={x.tableWrap}>
            <table className={`${x.table} ${x.stack} ${x.lines}`}>
              <thead>
                <tr><th>القطعة</th><th>الكمية</th><th>المبلغ</th></tr>
              </thead>
              <tbody>
                {cart.map((l, n) => {
                  const p = product(l.pid);
                  if (!p) return null;
                  const f = finishOf(p, l.finish);
                  return (
                    <tr key={`${l.pid}-${l.finish}`}>
                      <td>
                        <div className={x.lineCell}>
                          <span className={x.thumb}><Art p={p} color={f.color} /></span>
                          <div>
                            <h2>{p.name}</h2>
                            <p className={x.muted}>{f.name}، {availability(p)}</p>
                            {p.assembly === null && <p className={x.muted}>سعر التركيب يحدد عند الطلب</p>}
                            {(p.assembly ?? 0) > 0 && (
                              <label className={x.check}>
                                <input type="checkbox" checked={l.assembly} onChange={(e) => change(n, { assembly: e.target.checked })} />
                                التركيب (+{sar((p.assembly ?? 0) * l.qty)})
                              </label>
                            )}
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className={x.qty}>
                          <button type="button" aria-label={`إنقاص كمية ${p.name}`} disabled={l.qty <= 1} onClick={() => change(n, { qty: l.qty - 1 })}><Icon name="minus" size={16} /></button>
                          <span className={x.n} aria-label="الكمية">{l.qty}</span>
                          <button type="button" aria-label={`زيادة كمية ${p.name}`} disabled={l.qty >= maxQty(p)} onClick={() => change(n, { qty: l.qty + 1 })}><Icon name="plus" size={16} /></button>
                          <button type="button" aria-label={`حذف ${p.name}`} onClick={() => { setRemoved({ line: l, at: n }); setCart((c) => c.filter((_, i) => i !== n)); }}><Icon name="trash" size={16} /></button>
                        </div>
                      </td>
                      <td><b>{sar(p.price * l.qty)}</b></td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr><th scope="row" colSpan={2}>القطع</th><td>{sar(t.goods)}</td></tr>
                <tr><th scope="row" colSpan={2}>التركيب</th><td>{sar(t.assembly)}</td></tr>
                <tr><th scope="row" colSpan={2}>التوصيل</th><td>{t.delivery ? sar(t.delivery) : 'مجاني'}</td></tr>
                <tr className={x.grand}><th scope="row" colSpan={2}>الإجمالي</th><td>{sar(t.total, 2)}</td></tr>
                <tr><th scope="row" colSpan={2}>منها ضريبة 15%</th><td>{sar(t.vat, 2)}</td></tr>
              </tfoot>
            </table>
          </div>
          {undo}
        </section>

        <form className={x.panelBox} onSubmit={submit} noValidate>
          <h2 className={x.bar}>التوصيل</h2>
          <div className={x.body}>
          {field('name', 'الاسم', 'text', { placeholder: 'الاسم كما في الهوية' })}
          {field('phone', 'الجوال', 'tel', { inputMode: 'tel', placeholder: '05xxxxxxxx' })}
          <label className={x.field}>
            <span>المدينة</span>
            <select className={x.input} value={form.city} onChange={(e) => set('city', e.target.value)}>
              {CITIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          {field('district', 'الحي', 'text')}
          {field('date', 'يوم التوصيل', 'date', { min })}
          <label className={x.field}>
            <span>الفترة</span>
            <select className={x.input} value={form.slot} onChange={(e) => set('slot', e.target.value)}>
              {SLOTS.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          {t.delivery > 0 && <p className={x.muted}>باقي {sar(5000 - t.goods)} على التوصيل المجاني</p>}
          <button type="submit" className={`${x.btn} ${x.primary}`} disabled={pending}>{pending ? 'جارٍ التأكيد…' : 'أكّد الطلب'}</button>
          <p className={x.muted}>تأكيد الطلب لا يتضمن أي دفع أو شحن.</p>
          </div>
        </form>
      </div>
    </>
  );
}

/* ───────── الطلبات ───────── */
const orderText = (o: Order) =>
  [
    `رقم الطلب: ${o.id}`,
    `تاريخ الطلب: ${gDate(o.date)}`,
    `موعد التسليم: ${gDate(o.delivery, { weekday: 'long', day: 'numeric', month: 'long' })} ${o.slot}`,
    `المدينة: ${o.city}، ${o.district}`,
    ...o.lines.map((l) => {
      const p = product(l.pid);
      return p ? `${p.name}، ${size(p)}، ${finishOf(p, l.finish).name} ×${l.qty}` : '';
    }),
    `الإجمالي: ${sar(o.total, 2)}`,
  ].join('\n');

function Orders({ orders, focus, href, onOpen, confirmId, onCancel, onKeep, onConfirm, onAll, onBrowse, onCopy }: { confirmId: string; onKeep: () => void; onConfirm: (id: string) => void; orders: Order[]; focus: string; href: (id: string) => string; onOpen: (id: string) => void; onCancel: (id: string) => void; onAll: () => void; onBrowse: () => void; onCopy: (text: string) => void }) {
  const shown = focus ? orders.filter((o) => o.id === focus) : orders;
  const status = (o: Order) => {
    const today = o.delivery === todayIso();
    const done = o.delivery < todayIso();
    if (o.cancelled) return { text: 'ملغى', cls: x.bad, open: false };
    if (done) return { text: 'تم التسليم', cls: x.ok, open: false };
    if (today) return { text: 'يصل اليوم', cls: x.warn, open: false };
    return { text: 'مجدول', cls: x.info2, open: true };
  };
  return (
    <>
      <div className={x.head}>
        <h1>{focus ? 'تفاصيل الطلب' : 'طلباتي'}</h1>
        {focus && (
          <button type="button" className={x.textLink} onClick={onAll}>كل الطلبات</button>
        )}
      </div>
      {shown.length === 0 ? (
        <Empty title={focus ? 'لم نجد هذا الطلب' : 'لا توجد طلبات بعد'} action={focus ? undefined : <button type="button" className={`${x.btn} ${x.primary}`} onClick={onBrowse}>المعرض</button>} />
      ) : !focus ? (
        <div className={x.tableWrap}>
          <table className={`${x.table} ${x.stack} ${x.orders}`}>
            <thead>
              <tr><th>رقم الطلب</th><th>تاريخ الطلب</th><th>التوصيل</th><th>الحالة</th><th>الإجمالي</th></tr>
            </thead>
            <tbody>
              {shown.map((o) => (
                <tr key={o.id}>
                  <th scope="row"><Link to={href(o.id)} go={() => onOpen(o.id)} className={x.idLink}><bdi className={x.n}>{o.id}</bdi></Link></th>
                  <td data-label="طُلب">{gDate(o.date)}</td>
                  <td data-label="التوصيل">{gDate(o.delivery)}</td>
                  <td className={status(o).cls}>{status(o).text}</td>
                  <td data-label="الإجمالي"><b>{sar(o.total, 2)}</b></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        shown.map((o) => (
          <section key={o.id} className={`${x.panelBox} ${x.order}`}>
            <h2 className={x.bar}><bdi className={x.n}>{o.id}</bdi></h2>
            <div className={x.body}>
              <p className={status(o).cls}>{status(o).text}</p>
              <p>{o.name}، {o.city}، حي {o.district}</p>
              {o.phone && <p><bdi className={x.n}>{o.phone}</bdi></p>}
              <p>موعد التسليم: {gDate(o.delivery, { weekday: 'long', day: 'numeric', month: 'long' })} {o.slot}</p>
              <ul className={x.orderLines}>
                {o.lines.map((l) => {
                  const p = product(l.pid);
                  return p ? (
                    <li key={`${l.pid}-${l.finish}`}><span>{p.name}، {finishOf(p, l.finish).name}{l.assembly && (p.assembly ?? 0) > 0 ? '، مع التركيب' : ''}</span><span className={x.n}>×{l.qty}</span></li>
                  ) : null;
                })}
              </ul>
              <div className={x.spread}>
                <b>{sar(o.total, 2)}</b>
                <button type="button" className={x.btn} onClick={() => onCopy(orderText(o))}>انسخ للواتساب</button>
                {status(o).open && confirmId !== o.id && (
                  <button type="button" className={`${x.btn} ${x.danger}`} onClick={() => onCancel(o.id)}>ألغِ الطلب</button>
                )}
              </div>
              {status(o).open && confirmId === o.id && (
                <div className={x.confirm} role="alertdialog" aria-label="إلغاء الطلب">
                  <p>سيُلغى الطلب {o.id} وموعد تسليمه. لا يمكن التراجع.</p>
                  <div className={x.actions}>
                    <button type="button" className={x.btn} autoFocus onClick={onKeep}>أبقِ الطلب</button>
                    <button type="button" className={`${x.btn} ${x.danger}`} onClick={() => onConfirm(o.id)}>أكّد الإلغاء</button>
                  </div>
                </div>
              )}
            </div>
          </section>
        ))
      )}
    </>
  );
}

/* ───────── التطبيق ───────── */
const PAGES = ['shop', 'product', 'planner', 'cart', 'orders'] as const;
const NAV = [
  { id: 'shop', label: 'المعرض' },
  { id: 'planner', label: 'مخطط الغرفة' },
  { id: 'cart', label: 'السلة' },
  { id: 'orders', label: 'طلباتي' },
] as const;

export default function Athath() {
  const { page, param, go, href } = useRoute('athath', PAGES, PAGES[0]);
  const [room, setRoom] = usePersisted<Room>('athath:room:v2', SEED_ROOM);
  const [cart, setCart] = usePersisted<Line[]>('athath:cart:v2', []);
  const [orders, setOrders] = usePersisted<Order[]>('athath:orders:v2', seedOrders);
  const [selected, setSelected] = useState('');
  const [cancelId, setCancelId] = useState('');
  const [toast, showToast] = useToast();
  const current = page === 'product' ? product(param) : undefined;
  const count = cart.reduce((a, l) => a + l.qty, 0);
  useTitle(`${current?.name ?? NAV.find((n) => n.id === page)?.label ?? 'القطعة'} | أثاث`);

  // keep what the visitor added: their own pieces, cart and orders
  useStartBlank(() => {
    setRoom((r) => ({ ...r, items: r.items.filter((i) => !SEED_ROOM.items.some((seed) => seed.uid === i.uid)) }));
    setOrders((list) => list.filter((o) => Number(o.id.slice(3)) > 2052));
    setSelected('');
    setCancelId('');
  });

  const addLines = (entries: { pid: string; finish: string }[]) =>
    setCart((c) => {
      const next = c.map((l) => ({ ...l }));
      for (const e of entries) {
        const found = next.find((l) => l.pid === e.pid && l.finish === e.finish);
        const p = product(e.pid);
        if (found) found.qty = Math.min(p ? maxQty(p) : 9, found.qty + 1);
        else next.push({ pid: e.pid, finish: e.finish, qty: 1, assembly: (product(e.pid)?.assembly ?? 0) > 0 });
      }
      return next;
    });

  const place = (p: Product, finish: string) => {
    const spot = freeSpot(p, finish, room);
    const item: Placed = spot ?? { uid: uid(), pid: p.id, finish, x: 0, y: 0, rot: 0, custom: p.id === 'own' ? { name: p.name, w: p.w, d: p.d } : undefined };
    setRoom({ ...room, items: [...room.items, item] });
    setSelected(item.uid);
    if (spot) showToast(`وُضعت ${p.name} في المخطط`);
    else showToast('لا يوجد موضع خالٍ، وُضعت في الزاوية', 'err');
  };

  const copy = (text: string) => {
    const failed = () => showToast('تعذّر النسخ من هذا المتصفح', 'err');
    if (!navigator.clipboard) return failed();
    navigator.clipboard.writeText(text).then(() => showToast('نُسخ النص'), failed);
  };

  // match cart quantities to the room without adding the same pieces twice
  const syncRoom = () => {
    const wanted = new Map<string, Line>();
    for (const i of room.items) {
      const p = product(i.pid);
      if (!p) continue;
      const key = `${i.pid}-${i.finish}`;
      const qty = Math.min(maxQty(p), (wanted.get(key)?.qty ?? 0) + 1);
      wanted.set(key, { pid: i.pid, finish: i.finish, qty, assembly: (p.assembly ?? 0) > 0 });
    }
    setCart((c) => [
      ...c.map((l) => ({ ...l, qty: Math.max(l.qty, wanted.get(`${l.pid}-${l.finish}`)?.qty ?? 0) })),
      ...[...wanted.values()].filter((w) => !c.some((l) => l.pid === w.pid && l.finish === w.finish)),
    ]);
  };

  let view;
  if (page === 'product') {
    view = current ? (
      <>
        <nav className={x.crumb} aria-label="مسار الصفحة"><Link to={href('shop')} go={() => go('shop')}>قائمة القطع</Link><span aria-hidden="true">/</span><span>{current.name}</span></nav>
        <ProductPage key={current.id} p={current} room={room} onCart={(finish) => { addLines([{ pid: current.id, finish }]); showToast('أضيفت للسلة'); }} onRoom={(finish) => { place(current, finish); go('planner'); }} />
      </>
    ) : (
      <>
        <div className={x.head}><h1>القطعة غير موجودة</h1></div>
        <Empty title="لا توجد قطعة بهذا الرابط" action={ <button type="button" className={`${x.btn} ${x.primary}`} onClick={() => go('shop')}>المعرض</button> } />
      </>
    );
  } else if (page === 'planner') {
    view = (
      <Planner
        room={room}
        setRoom={setRoom}
        selected={selected}
        select={setSelected}
        onAdd={(p) => place(p, FINISHES[p.finish][0].id)}
        onBuy={() => {
          syncRoom();
          showToast('السلة تطابق قطع الغرفة');
          go('cart');
        }}
        onCopy={copy}
      />
    );
  } else if (page === 'cart') {
    view = (
      <CartPage cart={cart} setCart={setCart} onBrowse={() => go('shop')} onOrder={(o) => { const id = `AT-${Math.max(2052, ...orders.map((n) => Number(n.id.slice(3)) || 0)) + 1}`; setOrders((list) => [{ ...o, id }, ...list]); setCart([]); showToast(`أُكّد الطلب ${id}`); go('orders', id); }} />
    );
  } else if (page === 'orders') {
    view = <Orders orders={orders} focus={param} href={(id) => href('orders', id)} onOpen={(id) => go('orders', id)} confirmId={cancelId} onCancel={setCancelId} onKeep={() => setCancelId('')} onConfirm={(id) => { setOrders((list) => list.map((o) => (o.id === id ? { ...o, cancelled: true } : o))); setCancelId(''); showToast('أُلغي الطلب'); }} onAll={() => go('orders')} onBrowse={() => go('shop')} onCopy={copy} />;
  } else {
    view = <Catalog room={room} href={(id) => href('product', id)} go={(id) => go('product', id)} planHref={href('planner')} onPlan={() => go('planner')} />;
  }

  return (
    <div className={x.theme}>
      <header className={x.top}>
        <Link to={href('shop')} go={() => go('shop')} className={x.brand}>أثاث</Link>
        <nav className={x.nav} aria-label="أقسام المتجر">
          {NAV.map((n) => (
            <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={page === n.id || (n.id === 'shop' && page === 'product')}>
              {n.label}
              {n.id === 'cart' && count > 0 ? ` (${count})` : ''}
            </Link>
          ))}
        </nav>
      </header>
      <main className={x.main}><div key={`${page}/${param}`}>{view}</div></main>
      <Toast toast={toast} />
    </div>
  );
}
