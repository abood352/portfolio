import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/500.css';
import '@fontsource/tajawal/700.css';
import '@fontsource/el-messiri/700.css';
import { useId, useRef, useState, type FormEvent, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { Empty, arCount, gDate, sar, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Tag, Toast, s } from '../ui';
import x from './athath.module.css';

/* ───────── البيانات ───────── */
type Kind = 'sofa' | 'armchair' | 'bed' | 'coffee' | 'dining' | 'wardrobe' | 'desk' | 'rug';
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
  assembly: number;
  finish: 'fabric' | 'wood';
  about: string;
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
  { id: 'rawda', name: 'كنبة الروضة الثلاثية', kind: 'sofa', zone: 'living', w: 220, d: 90, h: 82, price: 3450, assembly: 150, finish: 'fabric', about: 'هيكل خشبي صلب ووسائد ظهر منفصلة يمكن قلبها، بأغطية تنزع للتنظيف.' },
  { id: 'nakheel', name: 'كنبة النخيل الثنائية', kind: 'sofa', zone: 'living', w: 160, d: 90, h: 80, price: 2590, assembly: 120, finish: 'fabric', about: 'مقاس مناسب للمجالس الصغيرة، بمسندين عريضين وأرجل مرتفعة تسهّل التنظيف تحتها.' },
  { id: 'sakina', name: 'كرسي السكينة', kind: 'armchair', zone: 'living', w: 90, d: 80, h: 86, price: 1190, assembly: 60, finish: 'fabric', about: 'كرسي قراءة بظهر عالٍ ومقعد عميق.' },
  { id: 'ward', name: 'سرير الورد المزدوج', kind: 'bed', zone: 'bedroom', w: 180, d: 210, h: 110, price: 3980, assembly: 250, finish: 'fabric', about: 'رأس سرير منجّد وقاعدة بألواح خشبية. المقاس لا يشمل المرتبة الإضافية.' },
  { id: 'sidr', name: 'طاولة السدر للقهوة', kind: 'coffee', zone: 'living', w: 110, d: 60, h: 42, price: 890, assembly: 40, finish: 'wood', about: 'سطح بحواف دائرية ورف سفلي للصحف والصواني.' },
  { id: 'diwan', name: 'طاولة الديوان لستة أشخاص', kind: 'dining', zone: 'dining', w: 180, d: 160, h: 76, price: 2760, assembly: 180, finish: 'wood', about: 'طاولة مع ستة كراسي. المقاس المذكور يشمل مساحة الكراسي حولها.' },
  { id: 'khazana', name: 'خزانة الدار', kind: 'wardrobe', zone: 'bedroom', w: 160, d: 60, h: 210, price: 3150, assembly: 300, finish: 'wood', about: 'ثلاثة أبواب ورفوف قابلة لتغيير الارتفاع وقضيب تعليق كامل.' },
  { id: 'qalam', name: 'مكتب القلم', kind: 'desk', zone: 'work', w: 130, d: 70, h: 75, price: 1040, assembly: 80, finish: 'wood', about: 'سطح عمل بدرجين وفتحة لتمرير الأسلاك.' },
  { id: 'bisat', name: 'سجادة البساط المنسوجة', kind: 'rug', zone: 'living', w: 240, d: 170, h: 1, price: 760, assembly: 0, finish: 'fabric', about: 'سجادة مسطحة النسج توضع تحت القطع، لذلك لا تحتسب تعارضاً في المخطط.' },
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
}
interface Room {
  w: number;
  d: number;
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
  lines: Line[];
  total: number;
  cancelled: boolean;
}

const SEED_ROOM: Room = {
  w: 480,
  d: 400,
  items: [
    { uid: 'r1', pid: 'bisat', finish: 'sand', x: 120, y: 80, rot: 0 },
    { uid: 'r2', pid: 'rawda', finish: 'olive', x: 130, y: 10, rot: 0 },
    { uid: 'r3', pid: 'sidr', finish: 'walnut', x: 190, y: 140, rot: 0 },
  ],
};

const seedOrders = (): Order[] => [
  {
    id: 'AT-2041',
    date: addDays(todayIso(), -12),
    delivery: addDays(todayIso(), -5),
    slot: SLOTS[2],
    city: 'الرياض',
    name: 'نورة العتيبي',
    lines: [{ pid: 'qalam', finish: 'oak', qty: 1, assembly: true }],
    total: 1575.5,
    cancelled: false,
  },
];

const product = (id: string) => PRODUCTS.find((p) => p.id === id);
const finishOf = (p: Product, id: string) => FINISHES[p.finish].find((f) => f.id === id) ?? FINISHES[p.finish][0];

function totals(lines: Line[]) {
  let goods = 0;
  let assembly = 0;
  for (const l of lines) {
    const p = product(l.pid);
    if (!p) continue;
    goods += p.price * l.qty;
    if (l.assembly) assembly += p.assembly * l.qty;
  }
  const delivery = lines.length === 0 || goods >= 5000 ? 0 : 250;
  const vat = (goods + assembly + delivery) * 0.15;
  return { goods, assembly, delivery, vat, total: goods + assembly + delivery + vat };
}

/* ───────── هندسة الغرفة (بالسنتيمتر) ───────── */
const SNAP = 10;
const DOOR = 90;
const footprint = (p: Product, rot: number) => (rot % 180 === 0 ? { w: p.w, d: p.d } : { w: p.d, d: p.w });
const clamp = (v: number, max: number) => Math.max(0, Math.min(Math.max(0, max), Math.round(v / SNAP) * SNAP));

interface Box {
  x: number;
  y: number;
  w: number;
  d: number;
}
const hits = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.d && b.y < a.y + a.d;
const doorBox = (room: Room): Box => ({ x: room.w - DOOR - 20, y: room.d - DOOR, w: DOOR, d: DOOR });

function problemsOf(item: Placed, room: Room): string[] {
  const p = product(item.pid);
  if (!p) return [];
  const box = { x: item.x, y: item.y, ...footprint(p, item.rot) };
  const out: string[] = [];
  if (box.x + box.w > room.w || box.y + box.d > room.d) out.push('تتجاوز حدود الغرفة');
  if (p.kind === 'rug') return out;
  if (hits(box, doorBox(room))) out.push('تعيق فتح الباب');
  for (const o of room.items) {
    const q = product(o.pid);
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
        const item = { uid: uid(), pid: p.id, finish, x: px, y, rot };
        if (problemsOf(item, room).length === 0) return item;
      }
    }
  }
  return null;
}

/* ───────── الرسوم ───────── */
function Art({ p, color, label }: { p: Product; color: string; label?: string }) {
  const weave = useId();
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
      <defs><pattern id={weave} width="5" height="5" patternUnits="userSpaceOnUse"><path d="M0 1h5M1 0v5" stroke="#fff" strokeOpacity="0.07" /></pattern></defs>
      <ellipse cx="160" cy="188" rx="130" ry="7" fill="#000" opacity="0.08" />
      {body()}
      <rect width="320" height="186" fill={`url(#${weave})`} style={{ mixBlendMode: 'overlay' }} />
    </svg>
  );
}

/** مسقط علوي للقطعة بمقاسها الحقيقي، وظهرها نحو الأعلى قبل التدوير */
function TopView({ p, color }: { p: Product; color: string }) {
  const { w, d, kind } = p;
  const line = { fill: 'none', stroke: '#263022', strokeOpacity: 0.55, strokeWidth: 2 };
  const base = <rect width={w} height={d} rx={kind === 'coffee' ? 16 : 7} fill={color} stroke="#263022" strokeWidth={2.5} />;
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
            <g key={px}><rect x={px} y={2} width={40} height={38} rx={8} fill={color} stroke="#263022" strokeWidth={2} /><rect x={px} y={d - 40} width={40} height={38} rx={8} fill={color} stroke="#263022" strokeWidth={2} /></g>
          ))}
          <rect x={6} y={34} width={w - 12} height={d - 68} rx={10} fill={color} stroke="#263022" strokeWidth={2.5} />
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
          <rect x={w / 2 - 25} y={12} width={50} height={9} fill="#263022" />
          <rect x={w / 2 - 30} y={32} width={60} height={22} rx={4} {...line} />
        </>
      );
    case 'rug':
      return (
        <>
          <rect width={w} height={d} fill={color} opacity={0.55} stroke="#263022" strokeOpacity={0.5} strokeDasharray="7 5" strokeWidth={2} />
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

function Dims({ p }: { p: Product }) {
  return (
    <span className={x.dims}>العرض <b className={s.num}>{p.w}</b> × العمق <b className={s.num}>{p.d}</b> سم</span>
  );
}

function Arrow({ turn }: { turn: number }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" style={{ transform: `rotate(${turn}deg)` }}><path d="M12 20V4M5 11l7-7 7 7" /></svg>
  );
}

/* ───────── المعرض ───────── */
function Catalog({ room, href, go }: { room: Room; href: (id: string) => string; go: (id: string) => void }) {
  const [zone, setZone] = useState<Zone | 'all'>('all');
  const [q, setQ] = useState('');
  const [fitsOnly, setFitsOnly] = useState(false);
  const fits = (p: Product) => (p.w <= room.w && p.d <= room.d) || (p.d <= room.w && p.w <= room.d);
  const list = PRODUCTS.filter((p) => (zone === 'all' || p.zone === zone) && p.name.includes(q.trim()) && (!fitsOnly || freeSpot(p, '', room) !== null));
  const clear = () => {
    setQ('');
    setZone('all');
    setFitsOnly(false);
  };
  return (
    <>
      <div className={x.intro}><h1>قِس قبل أن تشتري</h1><p>كل قطعة هنا مرسومة بمقاسها الحقيقي. ضعها في مخطط غرفتك (<span className={s.num}>{room.w}</span> × <span className={s.num}>{room.d}</span> سم) وتأكد أنها تتسع ثم اطلبها.</p></div>
      <div className={x.filters}>
        <div className={x.chips} role="group" aria-label="تصفية حسب الغرفة">
          {ZONES.map((z) => (
            <button key={z.id} type="button" aria-pressed={zone === z.id} onClick={() => setZone(z.id)}>{z.label}</button>
          ))}
        </div>
        <label className={x.search}><Icon name="search" size={18} /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث باسم القطعة" aria-label="ابحث باسم القطعة" /></label>
        <label className={x.check}>
          <input type="checkbox" checked={fitsOnly} onChange={(e) => setFitsOnly(e.target.checked)} />
          ما يتسع في المساحة الخالية من غرفتي
        </label>
      </div>
      {list.length === 0 ? (
        <Empty icon="search" title="لا توجد قطع مطابقة" hint="جرّب اسماً آخر أو أزل التصفية." action={ <button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={clear}>مسح البحث والتصفية</button> } />
      ) : (
        <ul className={x.grid}>
          {list.map((p) => (
            <li key={p.id}>
              <Link to={href(p.id)} go={() => go(p.id)} className={x.card}>
                <span className={x.cardArt}><Art p={p} color={FINISHES[p.finish][0].color} /></span>
                <span className={x.cardName}>{p.name}</span>
                <Dims p={p} />
                <span className={x.cardFoot}><b>{sar(p.price)}</b>{!fits(p) && <Tag t="warn">أكبر من غرفتك</Tag>}</span>
              </Link>
            </li>
          ))}
        </ul>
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
      <div className={x.stage}><Art p={p} color={f.color} label={`رسم ${p.name} بلون ${f.name}`} /><div className={x.ruler} aria-hidden="true"><span className={s.num}>{p.w}</span> سم</div></div>
      <div className={x.info}>
        <h1>{p.name}</h1>
        <p className={x.price}>{sar(p.price)}</p>
        <p>{p.about}</p>
        <Swatches p={p} value={finish} onChange={setFinish} />
        <dl className={x.specs}>
          <div><dt>العرض</dt><dd><span className={s.num}>{p.w}</span> سم</dd></div>
          <div><dt>العمق</dt><dd><span className={s.num}>{p.d}</span> سم</dd></div>
          <div><dt>الارتفاع</dt><dd><span className={s.num}>{p.h}</span> سم</dd></div>
          <div><dt>التركيب</dt><dd>{p.assembly ? sar(p.assembly) : 'لا يحتاج'}</dd></div>
        </dl>
        <p className={spot ? x.fitOk : x.fitBad} role="status"><Icon name={spot ? 'check' : 'alert'} size={18} />{spot ? 'يوجد موضع خالٍ لها في مخطط غرفتك.' : 'لا يوجد موضع خالٍ يتسع لها في مخطط غرفتك.'}</p>
        <div className={x.actions}>
          <button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={() => onCart(finish)}><Icon name="cart" size={18} /> أضف إلى السلة</button>
          <button type="button" className={s.btn} onClick={() => onRoom(finish)}><Icon name="ruler" size={18} /> ضعها في الغرفة</button>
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
}: {
  room: Room;
  setRoom: (fn: (r: Room) => Room) => void;
  selected: string;
  select: (id: string) => void;
  onAdd: (p: Product) => void;
  onBuy: () => void;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{ id: string; dx: number; dy: number } | null>(null);
  const [removed, setRemoved] = useState<Placed | null>(null);
  const [pick, setPick] = useState(PRODUCTS[1].id);
  const hatch = useId();
  const item = room.items.find((i) => i.uid === selected);
  const itemProduct = item && product(item.pid);
  const issues = room.items.map((i) => ({ i, p: product(i.pid), list: problemsOf(i, room) })).filter((r) => r.list.length > 0);
  const door = doorBox(room);
  const used = room.items.reduce((a, i) => {
    const p = product(i.pid);
    return p && p.kind !== 'rug' ? a + p.w * p.d : a;
  }, 0);

  const patch = (id: string, fn: (i: Placed, p: Product) => Placed) =>
    setRoom((r) => ({
      ...r,
      items: r.items.map((i) => {
        const p = product(i.pid);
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

  const resize = (key: 'w' | 'd', delta: number) => setRoom((r) => ({ ...r, [key]: Math.max(260, Math.min(700, r[key] + delta)) }));
  // the rug is drawn first so it stays under everything else
  const ordered = [...room.items].sort((a, b) => Number(product(b.pid)?.kind === 'rug') - Number(product(a.pid)?.kind === 'rug'));

  return (
    <>
      <div className={x.plannerHead}>
        <h1>مخطط الغرفة</h1>
        <div className={x.sizes}>
          {(['w', 'd'] as const).map((key) => {
            const label = key === 'w' ? 'عرض الغرفة' : 'عمق الغرفة';
            return (
              <div key={key} className={x.stepper} role="group" aria-label={label}>
                <span>{label}</span>
                <button type="button" aria-label={`تصغير ${label}`} disabled={room[key] <= 260} onClick={() => resize(key, -20)}><Icon name="minus" size={16} /></button>
                <output><b className={s.num}>{room[key]}</b> سم</output>
                <button type="button" aria-label={`تكبير ${label}`} disabled={room[key] >= 700} onClick={() => resize(key, 20)}><Icon name="plus" size={16} /></button>
              </div>
            );
          })}
        </div>
      </div>

      <div className={x.planner}>
        <div className={x.board}>
          <svg ref={svg} className={x.plan} viewBox={`-50 -50 ${room.w + 70} ${room.d + 70}`} role="group" aria-label={`مسقط علوي لغرفة بعرض ${room.w} وعمق ${room.d} سم`}>
            <defs>
              <pattern id={`${hatch}g`} width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="#3e4a3d" strokeOpacity="0.14" /></pattern>
              <pattern id={`${hatch}h`} width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="14" fill="#9c2f24" /></pattern>
            </defs>
            <rect width={room.w} height={room.d} fill="#fbfbf8" />
            <rect width={room.w} height={room.d} fill={`url(#${hatch}g)`} />
            <rect x={-7} y={-7} width={room.w + 14} height={room.d + 14} fill="none" stroke="#3e4a3d" strokeWidth={14} />
            <path d={`M${door.x} ${room.d + 7}h${DOOR}`} stroke="#fbfbf8" strokeWidth={16} />
            <path d={`M${door.x} ${room.d}V${door.y}A${DOOR} ${DOOR} 0 0 1 ${door.x + DOOR} ${room.d}`} fill="none" stroke="#3e4a3d" strokeWidth={2} strokeDasharray="7 6" />
            <text x={door.x + 36} y={room.d - 20} className={x.planText}>الباب</text>
            <g className={x.dimLine}>
              <path d={`M0 -28H${room.w}M0 -37v18M${room.w} -37v18M-28 0V${room.d}M-37 0h18M-37 ${room.d}h18`} />
              <rect x={room.w / 2 - 36} y={-40} width={72} height={24} />
              <text x={room.w / 2} y={-22}>{room.w} سم</text>
              <g transform={`translate(-28 ${room.d / 2}) rotate(-90)`}><rect x={-36} y={-12} width={72} height={24} /><text y={6}>{room.d} سم</text></g>
            </g>
            {ordered.map((i) => {
              const p = product(i.pid);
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
                  <g transform={`translate(${i.x + f.w / 2} ${i.y + f.d / 2}) rotate(${i.rot}) translate(${-p.w / 2} ${-p.d / 2})`}><TopView p={p} color={finishOf(p, i.finish).color} /></g>
                  {bad.length > 0 && (
                    <>
                      <rect x={i.x} y={i.y} width={f.w} height={f.d} fill={`url(#${hatch}h)`} opacity={0.4} />
                      <rect x={i.x} y={i.y} width={f.w} height={f.d} fill="none" stroke="#9c2f24" strokeWidth={5} />
                      <circle cx={i.x + f.w / 2} cy={i.y + f.d / 2} r={17} fill="#9c2f24" />
                      <text x={i.x + f.w / 2} y={i.y + f.d / 2 + 9} className={x.bang}>!</text>
                    </>
                  )}
                  {i.uid === selected && <rect className={x.ring} x={i.x - 6} y={i.y - 6} width={f.w + 12} height={f.d + 12} />}
                </g>
              );
            })}
          </svg>
          <p className={x.hint}>اسحب القطعة لنقلها، أو استخدم الأزرار. من لوحة المفاتيح: الأسهم للتحريك، حرف R للتدوير، Delete للإزالة.</p>
        </div>

        <aside className={x.panel}>
          <div className={x.block}>
            <label className={s.field}>
              <span>القطعة المحددة</span>
              <select className={s.input} value={item?.uid ?? ''} onChange={(e) => select(e.target.value)} disabled={room.items.length === 0}>
                <option value="">اختر من المخطط</option>
                {room.items.map((i, n) => (
                  <option key={i.uid} value={i.uid}>{n + 1}. {product(i.pid)?.name}</option>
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
                <Swatches p={itemProduct} value={item.finish} onChange={(finish) => patch(item.uid, (i) => ({ ...i, finish }))} />
                <button type="button" className={`${s.btn} ${s.btnDanger} ${s.sm}`} onClick={() => remove(item.uid)}><Icon name="trash" size={16} /> إزالة من الغرفة</button>
              </>
            ) : (
              <p className={x.muted}>{room.items.length ? 'حدد قطعة لتحريكها أو تدويرها.' : 'الغرفة فارغة. أضف أول قطعة من القائمة أدناه.'}</p>
            )}
            {removed && (
              <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => { setRoom((r) => ({ ...r, items: [...r.items, removed] })); setRemoved(null); }}>تراجع عن الإزالة</button>
            )}
          </div>

          <div className={x.block} aria-live="polite">
            <h2>فحص المقاس</h2>
            {issues.length === 0 ? (
              <p className={x.fitOk}><Icon name="check" size={18} /> {room.items.length ? 'كل القطع تتسع دون تداخل.' : 'لا قطع للفحص بعد.'}</p>
            ) : (
              <ul className={x.issues}>
                {issues.map(({ i, p, list }) => (
                  <li key={i.uid}><button type="button" onClick={() => select(i.uid)}><Icon name="alert" size={18} /><span><b>{p?.name}</b>{list.join('، ')}</span></button></li>
                ))}
              </ul>
            )}
            <p className={x.muted}>المساحة المشغولة <span className={s.num}>{Math.round((used / (room.w * room.d)) * 100)}%</span> من الأرضية.</p>
          </div>

          <div className={x.block}>
            <label className={s.field}>
              <span>إضافة قطعة</span>
              <select className={s.input} value={pick} onChange={(e) => setPick(e.target.value)}>
                {PRODUCTS.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({p.w}×{p.d})</option>
                ))}
              </select>
            </label>
            <button type="button" className={s.btn} onClick={() => { const p = product(pick); if (p) onAdd(p); }}><Icon name="plus" size={18} /> أضف إلى المخطط</button>
            <button type="button" className={`${s.btn} ${s.btnPrimary}`} disabled={room.items.length === 0 || issues.length > 0} onClick={onBuy}><Icon name="cart" size={18} /> أضف قطع الغرفة إلى السلة</button>
            {issues.length > 0 && <p className={x.muted}>عالج ملاحظات المقاس أولاً لتتمكن من الإضافة.</p>}
          </div>
        </aside>
      </div>
    </>
  );
}

/* ───────── السلة وإتمام الطلب ───────── */
function CartPage({ cart, setCart, onOrder, onBrowse }: { cart: Line[]; setCart: (fn: (c: Line[]) => Line[]) => void; onOrder: (o: Order) => void; onBrowse: () => void }) {
  const [form, setForm] = useState({ name: '', phone: '', city: CITIES[0], district: '', date: '', slot: SLOTS[0] });
  const [tried, setTried] = useState(false);
  const [removed, setRemoved] = useState<Line | null>(null);
  const [pending, run] = usePending();
  const min = addDays(todayIso(), 3);
  const t = totals(cart);
  const errors = {
    name: form.name.trim().length < 3 ? 'اكتب الاسم من ثلاثة أحرف على الأقل.' : '',
    phone: /^05\d{8}$/.test(form.phone) ? '' : 'اكتب رقم جوال من 10 أرقام يبدأ بـ 05.',
    district: form.district.trim() ? '' : 'اكتب اسم الحي.',
    date: form.date >= min ? '' : `اختر موعداً ابتداءً من ${gDate(min)}.`,
  };
  const set = (key: keyof typeof form, value: string) => setForm((f) => ({ ...f, [key]: value }));
  const change = (n: number, next: Partial<Line>) => setCart((c) => c.map((l, i) => (i === n ? { ...l, ...next } : l)));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (Object.values(errors).some(Boolean)) return;
    run(() =>
      onOrder({
        id: `AT-${uid().toUpperCase().slice(0, 5)}`,
        date: todayIso(),
        delivery: form.date,
        slot: form.slot,
        city: form.city,
        name: form.name.trim(),
        lines: cart,
        total: t.total,
        cancelled: false,
      }),
    );
  };
  const undo = removed && (
    <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => { setCart((c) => [...c, removed]); setRemoved(null); }}>تراجع عن الحذف</button>
  );

  if (cart.length === 0)
    return (
      <>
        <h1>السلة</h1>
        <Empty
          icon="cart"
          title="سلتك فارغة"
          hint="أضف قطعة من المعرض أو من مخطط غرفتك."
          action={
            <div className={x.actions}><button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={onBrowse}>تصفح المعرض</button>{undo}</div>
          }
        />
      </>
    );

  const field = (key: 'name' | 'phone' | 'district' | 'date', label: string, type: string, extra?: { min?: string; inputMode?: 'tel'; placeholder?: string }) => (
    <label className={s.field}>
      <span>{label}</span>
      <input className={s.input} type={type} value={form[key]} onChange={(e) => set(key, e.target.value)} aria-invalid={tried && !!errors[key]} {...extra} />
      {tried && errors[key] && (
        <small className={x.error} role="alert">{errors[key]}</small>
      )}
    </label>
  );

  return (
    <>
      <h1>السلة</h1>
      <div className={x.checkout}>
        <section aria-label="القطع المختارة">
          <ul className={x.lines}>
            {cart.map((l, n) => {
              const p = product(l.pid);
              if (!p) return null;
              const f = finishOf(p, l.finish);
              return (
                <li key={`${l.pid}-${l.finish}`}>
                  <span className={x.thumb}><Art p={p} color={f.color} /></span>
                  <div className={x.lineInfo}>
                    <h2>{p.name}</h2>
                    <p className={x.muted}>{f.name}</p>
                    <b>{sar(p.price * l.qty)}</b>
                    {p.assembly > 0 && (
                      <label className={x.check}>
                        <input type="checkbox" checked={l.assembly} onChange={(e) => change(n, { assembly: e.target.checked })} />
                        التركيب (+{sar(p.assembly * l.qty)})
                      </label>
                    )}
                  </div>
                  <div className={x.qty}>
                    <button type="button" aria-label={`إنقاص كمية ${p.name}`} disabled={l.qty <= 1} onClick={() => change(n, { qty: l.qty - 1 })}><Icon name="minus" size={16} /></button>
                    <span className={s.num} aria-label="الكمية">{l.qty}</span>
                    <button type="button" aria-label={`زيادة كمية ${p.name}`} disabled={l.qty >= 9} onClick={() => change(n, { qty: l.qty + 1 })}><Icon name="plus" size={16} /></button>
                    <button type="button" aria-label={`حذف ${p.name}`} onClick={() => { setRemoved(l); setCart((c) => c.filter((_, i) => i !== n)); }}><Icon name="trash" size={16} /></button>
                  </div>
                </li>
              );
            })}
          </ul>
          {undo}
        </section>

        <form className={x.form} onSubmit={submit} noValidate>
          <h2>التوصيل</h2>
          {field('name', 'الاسم', 'text', { placeholder: 'سلمان الحربي' })}
          {field('phone', 'الجوال', 'tel', { inputMode: 'tel', placeholder: '05xxxxxxxx' })}
          <label className={s.field}>
            <span>المدينة</span>
            <select className={s.input} value={form.city} onChange={(e) => set('city', e.target.value)}>
              {CITIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          {field('district', 'الحي', 'text')}
          {field('date', 'يوم التوصيل', 'date', { min })}
          <label className={s.field}>
            <span>الفترة</span>
            <select className={s.input} value={form.slot} onChange={(e) => set('slot', e.target.value)}>
              {SLOTS.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <dl className={x.sum}>
            <div><dt>القطع</dt><dd>{sar(t.goods)}</dd></div>
            <div><dt>التركيب</dt><dd>{sar(t.assembly)}</dd></div>
            <div><dt>التوصيل</dt><dd>{t.delivery ? sar(t.delivery) : 'مجاني'}</dd></div>
            <div><dt>ضريبة القيمة المضافة 15%</dt><dd>{sar(t.vat, 2)}</dd></div>
            <div className={x.grand}><dt>الإجمالي</dt><dd>{sar(t.total, 2)}</dd></div>
          </dl>
          {t.delivery > 0 && <p className={x.muted}>أضف بقيمة {sar(5000 - t.goods)} ليصبح التوصيل مجانياً.</p>}
          <button type="submit" className={`${s.btn} ${s.btnPrimary}`} disabled={pending}>{pending ? 'جارٍ تأكيد الطلب…' : 'تأكيد الطلب'}</button>
          <p className={x.muted}>نموذج تجريبي: لا يتم أي دفع أو شحن.</p>
        </form>
      </div>
    </>
  );
}

/* ───────── الطلبات ───────── */
function Orders({ orders, focus, onCancel, onAll }: { orders: Order[]; focus: string; onCancel: (id: string) => void; onAll: () => void }) {
  const shown = focus ? orders.filter((o) => o.id === focus) : orders;
  return (
    <>
      <h1>{focus ? 'تفاصيل الطلب' : 'طلباتي'}</h1>
      {focus && (
        <button type="button" className={`${s.btn} ${s.sm} ${x.back}`} onClick={onAll}><Icon name="arrowR" size={16} /> كل الطلبات</button>
      )}
      {shown.length === 0 ? (
        <Empty icon="truck" title={focus ? 'لم نجد هذا الطلب' : 'لا توجد طلبات بعد'} hint={focus ? 'ارجع إلى قائمة الطلبات.' : 'عند تأكيد طلبك يظهر هنا مع موعد التوصيل.'} />
      ) : (
        <ul className={x.orders}>
          {shown.map((o) => {
            const done = o.delivery < todayIso();
            return (
              <li key={o.id} className={x.block}>
                <div className={s.spread}><h2 className={s.num}>{o.id}</h2><Tag t={o.cancelled ? 'bad' : done ? 'ok' : 'info'}>{o.cancelled ? 'ملغى' : done ? 'تم التوصيل' : 'مجدول للتوصيل'}</Tag></div>
                <p>{o.name}، {o.city}. التوصيل {gDate(o.delivery, { weekday: 'long', day: 'numeric', month: 'long' })} {o.slot}.</p>
                <ul className={x.orderLines}>
                  {o.lines.map((l) => {
                    const p = product(l.pid);
                    return p ? (
                      <li key={`${l.pid}-${l.finish}`}><span>{p.name}، {finishOf(p, l.finish).name}{l.assembly && p.assembly > 0 ? '، مع التركيب' : ''}</span><span className={s.num}>×{l.qty}</span></li>
                    ) : null;
                  })}
                </ul>
                <div className={s.spread}>
                  <b>{sar(o.total, 2)}</b>
                  {!o.cancelled && !done && (
                    <button type="button" className={`${s.btn} ${s.btnDanger} ${s.sm}`} onClick={() => onCancel(o.id)}>إلغاء الطلب</button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

/* ───────── التطبيق ───────── */
const PAGES = ['shop', 'product', 'planner', 'cart', 'orders'] as const;
const NAV = [
  { id: 'shop', label: 'المعرض', icon: 'grid' },
  { id: 'planner', label: 'مخطط الغرفة', icon: 'ruler' },
  { id: 'cart', label: 'السلة', icon: 'cart' },
  { id: 'orders', label: 'طلباتي', icon: 'truck' },
] as const;

export default function Athath() {
  const { page, param, go, href } = useRoute('athath', PAGES, PAGES[0]);
  const [room, setRoom] = usePersisted<Room>('athath:room', SEED_ROOM);
  const [cart, setCart] = usePersisted<Line[]>('athath:cart', []);
  const [orders, setOrders] = usePersisted<Order[]>('athath:orders', seedOrders);
  const [selected, setSelected] = useState('');
  const [cancelId, setCancelId] = useState('');
  const [toast, showToast] = useToast();
  const current = page === 'product' ? product(param) : undefined;
  const count = cart.reduce((a, l) => a + l.qty, 0);
  useTitle(`${current?.name ?? NAV.find((n) => n.id === page)?.label ?? 'القطعة'} — أثاث`);

  const addLines = (entries: { pid: string; finish: string }[]) =>
    setCart((c) => {
      const next = c.map((l) => ({ ...l }));
      for (const e of entries) {
        const found = next.find((l) => l.pid === e.pid && l.finish === e.finish);
        if (found) found.qty = Math.min(9, found.qty + 1);
        else next.push({ pid: e.pid, finish: e.finish, qty: 1, assembly: (product(e.pid)?.assembly ?? 0) > 0 });
      }
      return next;
    });

  const place = (p: Product, finish: string) => {
    const spot = freeSpot(p, finish, room);
    const item = spot ?? { uid: uid(), pid: p.id, finish, x: 0, y: 0, rot: 0 };
    setRoom({ ...room, items: [...room.items, item] });
    setSelected(item.uid);
    if (spot) showToast(`وُضعت ${p.name} في المخطط`);
    else showToast('لا يوجد موضع خالٍ، وُضعت في الزاوية لتراجع المقاس', 'err');
  };

  let view;
  if (page === 'product') {
    view = current ? (
      <>
        <Link to={href('shop')} go={() => go('shop')} className={x.backLink}><Icon name="arrowR" size={16} /> العودة إلى المعرض</Link>
        <ProductPage key={current.id} p={current} room={room} onCart={(finish) => { addLines([{ pid: current.id, finish }]); showToast('أضيفت القطعة إلى السلة'); }} onRoom={(finish) => { place(current, finish); go('planner'); }} />
      </>
    ) : (
      <>
        <h1>القطعة غير موجودة</h1>
        <Empty icon="search" title="لا توجد قطعة بهذا الرابط" action={ <button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={() => go('shop')}>العودة إلى المعرض</button> } />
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
          addLines(room.items);
          showToast(`أضيفت ${arCount(room.items.length, 'قطعة واحدة', 'قطعتان', 'قطع', 'قطعة')} إلى السلة`);
          go('cart');
        }}
      />
    );
  } else if (page === 'cart') {
    view = (
      <CartPage cart={cart} setCart={setCart} onBrowse={() => go('shop')} onOrder={(o) => { setOrders((list) => [o, ...list]); setCart([]); showToast('تم تأكيد طلبك'); go('orders', o.id); }} />
    );
  } else if (page === 'orders') {
    view = <Orders orders={orders} focus={param} onCancel={setCancelId} onAll={() => go('orders')} />;
  } else {
    view = <Catalog room={room} href={(id) => href('product', id)} go={(id) => go('product', id)} />;
  }

  return (
    <div className={x.theme}>
      <header className={x.top}>
        <Link to={href('shop')} go={() => go('shop')} className={x.brand}>
          <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true"><rect width="34" height="34" rx="8" fill="#3e4a3d" /><path d="M7 24V15h4v4h12v-4h4v9zM11 17v-6h12v6z" fill="#d9c6a5" /></svg>
          أثاث
        </Link>
        <nav className={x.nav} aria-label="أقسام المتجر">
          {NAV.map((n) => (
            <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={page === n.id || (n.id === 'shop' && page === 'product')}>
              <Icon name={n.icon} size={18} />
              <span>{n.label}</span>
              {n.id === 'cart' && count > 0 && (
                <b className={x.count} aria-label={`${count} في السلة`}>{count}</b>
              )}
            </Link>
          ))}
        </nav>
      </header>
      <main className={x.main}><div key={`${page}/${param}`} className={s.enter}>{view}</div></main>
      {cancelId && (
        <Dialog title="إلغاء الطلب" onClose={() => setCancelId('')}>
          <p>سيُلغى الطلب {cancelId} وموعد توصيله. لا يمكن التراجع عن الإلغاء.</p>
          <div className={x.actions}>
            <button type="button" className={s.btn} onClick={() => setCancelId('')}>إبقاء الطلب</button>
            <button type="button" className={`${s.btn} ${s.btnDanger}`} onClick={() => { setOrders((list) => list.map((o) => (o.id === cancelId ? { ...o, cancelled: true } : o))); setCancelId(''); showToast('أُلغي الطلب'); }}>
              تأكيد الإلغاء
            </button>
          </div>
        </Dialog>
      )}
      <Toast toast={toast} />
    </div>
  );
}
