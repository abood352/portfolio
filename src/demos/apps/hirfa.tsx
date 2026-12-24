import '@fontsource/readex-pro/400.css';
import '@fontsource/readex-pro/500.css';
import '@fontsource/readex-pro/600.css';
import '@fontsource/noto-naskh-arabic/400.css';
import '@fontsource/noto-naskh-arabic/600.css';
import { useState, type FormEvent, type ReactNode } from 'react';
import x from './hirfa.module.css';
import { addDays, daysBetween, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Dialog, Link, s, Toast } from '../ui';
import { arCount, gDate, sar, usePending } from '../gulf';
import { Icon } from '../icons';

const PAGES = ['market', 'product', 'maker', 'cart', 'studio'] as const;
type Page = (typeof PAGES)[number];
type Nav = { go: (p: Page, param?: string) => void; href: (p: Page, param?: string) => string };

const CATS = ['الكل', 'فخار', 'نسيج', 'عناية', 'مأكولات', 'خوص'] as const;
type Cat = (typeof CATS)[number];
type Art = 'jar' | 'bowl' | 'bag' | 'cushion' | 'soap' | 'candle' | 'dates' | 'cake' | 'basket' | 'mat';

interface Maker {
  id: string;
  name: string;
  shop: string;
  city: string;
  since: number;
  ship: number;
  line: string;
  story: string;
}

interface Product {
  id: string;
  maker: string;
  title: string;
  cat: Exclude<Cat, 'الكل'>;
  price: number;
  lead: number;
  art: Art;
  noteLabel: string;
  noteHint: string;
  desc: string;
  materials: string;
}

interface CartLine {
  key: string;
  pid: string;
  qty: number;
  note: string;
}

type Status = 'new' | 'accepted' | 'ready' | 'delivered' | 'declined' | 'cancelled';
type Delivery = 'courier' | 'pickup';

interface OrderLine {
  pid: string;
  qty: number;
  note: string;
  price: number;
  title?: string;
}

interface Order {
  id: string;
  maker: string;
  buyer: string;
  phone: string;
  city: string;
  date: string;
  due: string;
  status: Status;
  delivery: Delivery;
  ship: number;
  mine: boolean;
  pay?: 'transfer' | 'cod';
  sample?: boolean;
  lines: OrderLine[];
}

const MAKERS: Maker[] = [
  {
    id: 'um-nasser',
    name: 'أم ناصر الدوسري',
    shop: 'طين الوادي',
    city: 'الأحساء',
    since: 2019,
    ship: 28,
    line: 'أشكّل الفخار على العجلة وأحرقه في فرن صغير خلف البيت.',
    story: 'أشتغل على العجلة من 2019. أعجن الطين يوم السبت وأشكّل طول الأسبوع. أحرق كل خميسين. آخر موعد للحاق بالحرقة: الأحد.',
  },
  {
    id: 'noura',
    name: 'نورة العسيري',
    shop: 'خيط أبها',
    city: 'أبها',
    since: 2021,
    ship: 32,
    line: 'أطرّز بالغرزة اليدوية على القطن والكتان بألوان الجنوب.',
    story: 'أطرّز على القطن والكتان من 2021. الوسادة 45 سم تأخذ مني 12 ساعة تقريباً. أستلم الخيط يوم السبت، والمفرش أفصّله بعد أن ترسل طول الطاولة.',
  },
  {
    id: 'bait-reem',
    name: 'ريم القحطاني',
    shop: 'مطبخ ريم',
    city: 'القصيم',
    since: 2020,
    ship: 24,
    line: 'أحشو التمر وأخبز المعمول في يوم التسليم نفسه.',
    story: 'أشتغل من مطبخ البيت. لا أزيد على 20 علبة في اليوم. المعمول أخبزه صباح يوم التسليم، والتمر أحشوه قبله بيوم.',
  },
  {
    id: 'saud',
    name: 'سعود الحربي',
    shop: 'سعف وصابون',
    city: 'المدينة المنورة',
    since: 2022,
    ship: 30,
    line: 'أنسج الخوص من سعف النخل، وزوجتي تصنع الصابون والشموع.',
    story: 'أنا للخوص وزوجتي للصابون والشمع. أنقع السعف ليلة قبل النسج. الصابون يُترك ليجف قبل التغليف، ونغلف الطلبات مساء الخميس.',
  },
];

const PRODUCTS: Product[] = [
  { id: 'cups', maker: 'um-nasser', title: 'طقم فناجين فخار، ست قطع', cat: 'فخار', price: 147, lead: 10, art: 'bowl', noteLabel: 'الاسم المنقوش على قاعدة الفنجان', noteHint: 'مثال: بيت أبو فهد', desc: 'فناجين قهوة بطلاء شفاف من الداخل وملمس طين طبيعي من الخارج.', materials: 'طين محلي وطلاء خالٍ من الرصاص' },
  { id: 'jar', maker: 'um-nasser', title: 'جرة ماء فخارية', cat: 'فخار', price: 192, lead: 14, art: 'jar', noteLabel: 'رغبتك في النقشة', noteHint: 'خطوط أو مثلثات أو بدون نقش', desc: 'جرة بسعة أربعة لترات تبرّد الماء بطبيعة الطين.', materials: 'طين غير مطلي' },
  { id: 'bowl', maker: 'um-nasser', title: 'صحن تقديم مزخرف', cat: 'فخار', price: 83, lead: 7, art: 'bowl', noteLabel: 'لون الحافة', noteHint: 'بني داكن أو عسلي', desc: 'صحن واسع للتمر والمعجنات بحافة ملونة.', materials: 'طين وطلاء غذائي' },
  { id: 'tote', maker: 'noura', title: 'حقيبة كتان مطرزة', cat: 'نسيج', price: 173, lead: 9, art: 'bag', noteLabel: 'الحرف أو الاسم المطرز', noteHint: 'مثال: لمى', desc: 'حقيبة يومية بيدين متينتين وشريط غرز أمامي.', materials: 'كتان وخيط قطن' },
  { id: 'cushion', maker: 'noura', title: 'وسادة بنقشة جنوبية', cat: 'نسيج', price: 128, lead: 12, art: 'cushion', noteLabel: 'الألوان المفضلة', noteHint: 'مثال: أحمر وأخضر', desc: 'غطاء وسادة 45 سم بتطريز كامل الواجهة.', materials: 'قطن ثقيل وخيوط ملونة' },
  { id: 'runner', maker: 'noura', title: 'مفرش طاولة مطرز الأطراف', cat: 'نسيج', price: 237, lead: 18, art: 'mat', noteLabel: 'طول الطاولة بالسنتيمتر', noteHint: 'مثال: 180', desc: 'مفرش يفصّل على طول طاولتك مع أطراف مطرزة.', materials: 'كتان طبيعي' },
  { id: 'dates', maker: 'bait-reem', title: 'علبة تمر سكري محشو', cat: 'مأكولات', price: 94, lead: 3, art: 'dates', noteLabel: 'الحشوة أو ما تريد استبعاده', noteHint: 'مثال: بدون جوز', desc: 'ثلاثون حبة محشوة باللوز والفستق وقشر البرتقال.', materials: 'تمر سكري ومكسرات. يحتوي على مكسرات' },
  { id: 'maamoul', maker: 'bait-reem', title: 'معمول بيتي، كيلو', cat: 'مأكولات', price: 78, lead: 2, art: 'cake', noteLabel: 'عبارة على بطاقة الإهداء', noteHint: 'مثال: كل عام وأنتم بخير', desc: 'معمول تمر بالسمن، يخبز صباح يوم التسليم.', materials: 'دقيق وسمن وتمر. يحتوي على جلوتين' },
  { id: 'basket', maker: 'saud', title: 'سلة خوص بغطاء', cat: 'خوص', price: 117, lead: 8, art: 'basket', noteLabel: 'مقاس خاص أو شريط ملون', noteHint: 'مثال: شريط أخضر', desc: 'سلة منسوجة يدوياً لحفظ الخبز أو الهدايا.', materials: 'سعف نخل' },
  { id: 'mat', maker: 'saud', title: 'سفرة خوص دائرية', cat: 'خوص', price: 69, lead: 6, art: 'mat', noteLabel: 'القطر المطلوب بالسنتيمتر', noteHint: 'بين 60 و120', desc: 'سفرة تقليدية بحلقات نسج ملونة.', materials: 'سعف نخل وصبغة نباتية' },
  { id: 'soap', maker: 'saud', title: 'صابون زيت الزيتون، أربع قطع', cat: 'عناية', price: 58, lead: 4, art: 'soap', noteLabel: 'الرائحة', noteHint: 'لافندر أو نعناع أو بدون', desc: 'صابون يقطع يدوياً ويترك ليجف قبل التغليف.', materials: 'زيت زيتون وزيت جوز الهند' },
  { id: 'candle', maker: 'saud', title: 'شمعة شمع العسل', cat: 'عناية', price: 57.5, lead: 5, art: 'candle', noteLabel: 'اسم على الملصق', noteHint: 'مثال: هدية أم سلمان', desc: 'شمعة في كوب زجاجي بفتيل قطن.', materials: 'شمع عسل وقطن' },
];

const STATUS: Record<Status, { label: string; buyer: string }> = {
  new: { label: 'طلب جديد', buyer: 'بانتظار قبول الصانع' },
  accepted: { label: 'قيد الصنع', buyer: 'قيد الصنع الآن' },
  ready: { label: 'جاهز', buyer: 'جاهز للتسليم' },
  delivered: { label: 'سُلّم', buyer: 'تم التسليم' },
  declined: { label: 'معتذر عنه', buyer: 'اعتذر الصانع عن الطلب' },
  cancelled: { label: 'ملغى', buyer: 'ألغيت الطلب' },
};

const NOTE_MAX = 60;
const findMaker = (id: string) => MAKERS.find((m) => m.id === id);
const findProduct = (id: string) => PRODUCTS.find((p) => p.id === id);
const days = (n: number) => arCount(n, 'يوم واحد', 'يومين', 'أيام', 'يوماً');
const money = (n: number) => sar(n, Number.isInteger(n) ? 0 : 2);
const itemsTotal = (o: Order) => o.lines.reduce((a, l) => a + l.price * l.qty, 0);
const lineTitle = (l: OrderLine) => findProduct(l.pid)?.title ?? l.title ?? 'قطعة';
const lateDays = (o: Order) => (o.status === 'accepted' ? Math.max(0, daysBetween(o.due, todayIso())) : 0);
const PAY = { transfer: 'تحويل', cod: 'عند الاستلام' } as const;
// Arabic-insensitive search: unify alef, ta marbuta and alef maqsura
const norm = (v: string) => v.replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[\u064B-\u0652]/g, '').trim().toLowerCase();

// wa.me needs the international form of a local 05 number
const waLink = (phone: string, text: string) => `https://wa.me/966${phone.slice(1)}?text=${encodeURIComponent(text)}`;

function message(o: Order) {
  const head: Record<Status, string> = {
    new: 'وصلنا طلبك وسنرد عليك',
    accepted: 'قبلنا طلبك وبدأنا الشغل',
    ready: o.delivery === 'pickup' ? 'طلبك جاهز للاستلام' : 'طلبك جاهز وسنشحنه',
    delivered: 'سلّمنا طلبك، شكراً لك',
    declined: 'نعتذر عن هذا الطلب',
    cancelled: 'ألغي الطلب',
  };
  const lines = o.lines.map((l) => `- ${lineTitle(l)} × ${l.qty}${l.note ? ` (${l.note})` : ''}`);
  const tail = o.status === 'declined' || o.status === 'cancelled' ? [] : [`الإجمالي مع الشحن: ${money(itemsTotal(o) + o.ship)}`, `موعد التسليم: ${gDate(o.due)}`];
  return [`${head[o.status]}. طلب ${o.id} من ${findMaker(o.maker)?.shop}`, ...lines, ...tail].join('\n');
}

function downloadCsv(maker: Maker, list: Order[]) {
  const cell = (v: string | number) => {
    const raw = String(v);
    const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const rows = [
    ['رقم', 'تاريخ', 'المشتري', 'الجوال', 'المدينة', 'القطع', 'التخصيص', 'المبلغ', 'الشحن', 'الموعد', 'الحالة'],
    ...list.map((o) => [o.id, o.date, o.buyer, o.phone, o.city, o.lines.map((l) => `${lineTitle(l)} × ${l.qty}`).join(' + '), o.lines.map((l) => l.note).filter(Boolean).join(' + '), itemsTotal(o), o.ship, o.due, STATUS[o.status].label]),
  ];
  const url = URL.createObjectURL(new Blob(['\uFEFF' + rows.map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `hirfa-${maker.id}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
const pieces = (n: number) => arCount(n, 'قطعة واحدة', 'قطعتان', 'قطع', 'قطعة');

function seedOrders(): Order[] {
  const t = todayIso();
  const o = (id: string, buyer: string, phone: string, city: string, ago: number, dueIn: number, status: Status, items: [string, number, string][], delivery: Delivery = 'courier'): Order => {
    const maker = findProduct(items[0][0])!.maker;
    return {
      id, maker, buyer, phone, city, status, delivery,
      date: addDays(t, -ago),
      due: addDays(t, dueIn),
      ship: delivery === 'courier' ? findMaker(maker)!.ship : 0,
      pay: delivery === 'pickup' ? 'cod' : 'transfer',
      mine: false,
      sample: true,
      lines: items.map(([pid, qty, note]) => ({ pid, qty, note, price: findProduct(pid)!.price })),
    };
  };
  return [
    o('HR-4031', 'لولوة العتيبي', '0504418236', 'الرياض', 0, 10, 'new', [['cups', 1, 'بيت أم سارة']]),
    o('HR-4027', 'منيرة السبيعي', '', 'ينبع', 1, 7, 'new', [['soap', 6, 'نعناع']]),
    o('HR-4022', 'هند المطيري', '0567730914', 'جدة', 2, 7, 'new', [['tote', 1, 'لمى']]),
    o('HR-4016', 'عبدالرحمن بن محمد آل الشيخ مبارك', '0553092761', 'الدمام', 6, 4, 'accepted', [['bowl', 2, 'حافة عسلية'], ['jar', 1, '']]),
    o('HR-4005', 'فيصل الشمري', '0539186402', 'الدمام', 12, -2, 'accepted', [['cups', 2, '']]),
    o('HR-3997', 'عبدالله الزهراني', '0548821573', 'بريدة', 4, 1, 'ready', [['dates', 2, 'بدون جوز']], 'pickup'),
    o('HR-3990', 'أسماء الغامدي', '0591264087', 'أبها', 19, 0, 'ready', [['cushion', 2, 'أحمر وأخضر']]),
    o('HR-3974', 'تركي العنزي', '0506675129', 'المدينة المنورة', 27, -19, 'delivered', [['basket', 1, '']], 'pickup'),
    o('HR-3961', 'ريان الحازمي', '0582047316', 'جدة', 35, -21, 'declined', [['runner', 1, '320']]),
  ];
}

/* ───────── رسوم المنتجات ───────── */
const SHAPES: Record<Art, ReactNode> = {
  jar: <><path d="M48 22h24v10c18 8 24 22 22 36-2 18-16 30-34 30S28 86 26 68c-2-14 4-28 22-36z" /><path className={x.thread} d="M30 56l8 8 8-8 8 8 8-8 8 8 8-8 8 8 6-6" /></>,
  bowl: <><path d="M18 48h84c-2 26-20 44-42 44S20 74 18 48z" /><path className={x.thread} d="M22 58h76" /></>,
  bag: <><path d="M28 44h64l6 54H22z" /><path className={x.line} d="M44 52V34c0-20 32-20 32 0v18" /><path className={x.thread} d="M26 74h68M28 82h64" /></>,
  cushion: <><path d="M24 28q36 10 72 0-10 34 0 68-36-10-72 0 10-34 0-68z" /><path className={x.thread} d="M60 42l18 20-18 20-18-20zM60 52l9 10-9 10-9-10z" /></>,
  soap: <><rect x="24" y="66" width="72" height="28" rx="10" /><rect x="34" y="38" width="62" height="26" rx="10" /><path className={x.thread} d="M36 80h48M46 51h38" /></>,
  candle: <><rect x="36" y="48" width="48" height="50" rx="6" /><path d="M60 18c10 12 8 22 0 22s-10-10 0-22z" /><path className={x.line} d="M60 40v8" /><path className={x.thread} d="M38 72h44" /></>,
  dates: <><rect x="18" y="40" width="84" height="54" rx="6" /><path className={x.hole} d="M36 56a7 9 0 1 0 .1 0M60 56a7 9 0 1 0 .1 0M84 56a7 9 0 1 0 .1 0M48 72a7 9 0 1 0 .1 0M72 72a7 9 0 1 0 .1 0" /></>,
  cake: <><circle cx="42" cy="74" r="22" /><circle cx="80" cy="74" r="22" /><circle cx="61" cy="46" r="22" /><path className={x.thread} d="M52 46h18M61 37v18M34 74h16M72 74h16" /></>,
  basket: <><path d="M22 52h76l-10 44H32z" /><path d="M20 40h80v12H20z" /><circle cx="60" cy="33" r="7" /><path className={x.thread} d="M28 64h64M31 76h58M34 88h52" /></>,
  mat: <><circle cx="60" cy="62" r="40" /><circle className={x.thread} cx="60" cy="62" r="30" /><circle className={x.thread} cx="60" cy="62" r="18" /><circle className={x.hole} cx="60" cy="62" r="7" /></>,
};

function ProductArt({ product }: { product: Product }) {
  return (
    <svg className={x.art} viewBox="0 0 120 120" role="img" aria-label={`رسم: ${product.title}`}>
      {SHAPES[product.art]}
    </svg>
  );
}

// workshop order slip: stub with number, due date and state, separated from the body by a tear line
function Stub({ id, due, children }: { id: string; due?: string; children: ReactNode }) {
  return (
    <div className={x.stub}>
      <b className={s.num}>{id}</b>
      {due && <small>الموعد {gDate(due)}</small>}
      {children}
    </div>
  );
}

function NotFound({ nav, text }: { nav: Nav; text: string }) {
  return (
    <div className={x.wrap}>
      <h1 className={x.h1}>الصفحة غير موجودة</h1>
      <div className={x.empty}>
        <p>{text}</p>
        <Link className={x.btnPrimary} to={nav.href('market')} go={() => nav.go('market')}>العودة إلى السوق</Link>
      </div>
    </div>
  );
}

function ProductRow({ p, nav }: { p: Product; nav: Nav }) {
  const maker = findMaker(p.maker)!;
  return (
    <li>
      <Link className={x.row} to={nav.href('product', p.id)} go={() => nav.go('product', p.id)}>
        <ProductArt product={p} />
        <span className={x.rowName}>
          <b>{p.title}</b>
          <small>{p.materials}</small>
        </span>
        <span className={x.rowShop}>{maker.shop}، {maker.city}</span>
        <span className={x.rowLead}>يُصنع خلال {days(p.lead)}</span>
        <b className={x.rowPrice}>{money(p.price)}</b>
      </Link>
    </li>
  );
}

/* ───────── السوق ───────── */
function Market({ nav }: { nav: Nav }) {
  const [cat, setCat] = useState<Cat>('الكل');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<'fast' | 'cheap'>('fast');
  const list = PRODUCTS.filter((p) => (cat === 'الكل' || p.cat === cat) && norm(`${p.title} ${findMaker(p.maker)!.shop} ${findMaker(p.maker)!.name} ${findMaker(p.maker)!.city}`).includes(norm(q)));
  if (sort === 'fast') list.sort((a, b) => a.lead - b.lead);
  else if (sort === 'cheap') list.sort((a, b) => a.price - b.price);
  return (
    <div className={x.wrap}>
      <h1 className={x.h1}>القطع المعروضة</h1>
      <div className={x.filters}>
        <label className={x.field}>
          <span>ابحث باسم القطعة أو الورشة أو المدينة</span>
          <input className={x.input} type="search" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <label className={x.field}>
          <span>الصنف</span>
          <select className={x.input} value={cat} onChange={(e) => setCat(e.target.value as Cat)}>
            {CATS.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label className={x.field}>
          <span>الترتيب</span>
          <select className={x.input} value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
            <option value="fast">الأسرع صنعاً</option>
            <option value="cheap">الأقل سعراً</option>
          </select>
        </label>
      </div>

      {list.length ? (
        <ul className={x.list}>{list.map((p) => <ProductRow key={p.id} p={p} nav={nav} />)}</ul>
      ) : (
        <div className={x.empty}>
          <p>لا توجد قطع تطابق بحثك. جرّب كلمة أخرى أو صنفاً مختلفاً.</p>
          <button type="button" className={x.btn} onClick={() => { setQ(''); setCat('الكل'); }}>مسح البحث والتصفية</button>
        </div>
      )}
      <div className={x.foot}>
        <p>{pieces(list.length)} من أصل <span className={s.num}>{PRODUCTS.length}</span>. الصنع بعد الطلب. الورش:</p>
        <ul aria-label="الورش">
          {MAKERS.map((m) => (
            <li key={m.id}>
              <Link className={x.textLink} to={nav.href('maker', m.id)} go={() => nav.go('maker', m.id)}>{m.shop}</Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/* ───────── صفحة المنتج ───────── */
function ProductPage({ product, nav, onAdd }: { product: Product; nav: Nav; onAdd: (line: CartLine) => void }) {
  const maker = findMaker(product.maker)!;
  const [note, setNote] = useState('');
  const [qty, setQty] = useState(1);
  const [skip, setSkip] = useState(false);
  const [error, setError] = useState('');
  const [added, setAdded] = useState(false);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!skip && !note.trim()) return setError('اكتب رغبتك، أو اختر «بدون تخصيص».');
    onAdd({ key: uid(), pid: product.id, qty, note: skip ? '' : note.trim() });
    setError('');
    setAdded(true);
  };
  return (
    <div className={x.wrap}>
      <Link className={x.back} to={nav.href('market')} go={() => nav.go('market')}><Icon name="arrowR" /> السوق</Link>
      <div className={x.detail}>
        <div className={x.frame}>
          <ProductArt product={product} />
        </div>
        <div className={x.info}>
          <h1 className={x.h1}>{product.title}</h1>
          <p className={x.price}>{money(product.price)}</p>
          <p>{product.desc}</p>
          <dl className={x.facts}>
            <div><dt>الخامات</dt><dd>{product.materials}</dd></div>
            <div><dt>مدة الصنع</dt><dd>{days(product.lead)}</dd></div>
            <div><dt>الجاهزية المتوقعة</dt><dd>{gDate(addDays(todayIso(), product.lead), { weekday: 'long', day: 'numeric', month: 'long' })}</dd></div>
            <div><dt>شحن ورشة {maker.shop}</dt><dd>{money(maker.ship)} أو استلام مجاني من {maker.city}</dd></div>
          </dl>
          <form className={x.patch} onSubmit={submit} noValidate>
            <label className={x.field}>
              <span>{product.noteLabel}</span>
              <textarea className={x.input} rows={2} maxLength={NOTE_MAX} placeholder={product.noteHint} value={note} disabled={skip} aria-invalid={!!error} onChange={(e) => { setNote(e.target.value); setError(''); setAdded(false); }} />
            </label>
            <div className={x.spread}>
              <label className={x.check}>
                <input type="checkbox" checked={skip} onChange={(e) => { setSkip(e.target.checked); setError(''); }} /> بدون تخصيص
              </label>
              <small className={s.num}>{note.length}/{NOTE_MAX}</small>
            </div>
            {error && <p className={x.error} role="alert">{error}</p>}
            <div className={x.buy}>
              <Stepper qty={qty} label={product.title} onChange={setQty} />
              <button type="submit" className={`${x.btnPrimary} ${x.grow}`}>أضف إلى السلة</button>
            </div>
            {added && (
              <p className={x.added} role="status">
                أضيفت إلى السلة.
                <Link to={nav.href('cart')} go={() => nav.go('cart')} className={x.textLink}>إتمام الطلب</Link>
              </p>
            )}
          </form>
          <p>
            <Link className={x.textLink} to={nav.href('maker', maker.id)} go={() => nav.go('maker', maker.id)}>عن ورشة {maker.shop}</Link> {maker.line}
          </p>
        </div>
      </div>
    </div>
  );
}

function Stepper({ qty, label, onChange }: { qty: number; label: string; onChange: (n: number) => void }) {
  return (
    <div className={x.stepper}>
      <button type="button" aria-label={`إنقاص كمية ${label}`} disabled={qty <= 1} onClick={() => onChange(qty - 1)}><Icon name="minus" /></button>
      <output className={s.num}>{qty}</output>
      <button type="button" aria-label={`زيادة كمية ${label}`} disabled={qty >= 9} onClick={() => onChange(qty + 1)}><Icon name="plus" /></button>
    </div>
  );
}

/* ───────── حكاية الصانع ───────── */
function MakerPage({ maker, nav }: { maker: Maker; nav: Nav }) {
  const own = PRODUCTS.filter((p) => p.maker === maker.id);
  return (
    <div className={x.wrap}>
      <Link className={x.back} to={nav.href('market')} go={() => nav.go('market')}><Icon name="arrowR" /> السوق</Link>
      <header className={x.makerHead}>
        <h1 className={x.h1}>{maker.shop}</h1>
        <p className={x.muted}>{maker.city}، منذ <span className={s.num}>{maker.since}</span></p>
        <p>{maker.name}. {maker.line}</p>
      </header>
      <p className={x.story}>{maker.story}</p>
      <h2 className={x.h2}>قطع الورشة</h2>
      <ul className={x.list}>{own.map((p) => <ProductRow key={p.id} p={p} nav={nav} />)}</ul>
    </div>
  );
}

/* ───────── السلة والدفع ───────── */
type Form = { name: string; phone: string; city: string; pay: 'transfer' | 'cod' };
const CITIES = ['الرياض', 'جدة', 'الدمام', 'أبها', 'بريدة', 'الأحساء', 'المدينة المنورة'];

function CartPage({ nav, cart, setCart, orders, onPlace, onCancel }: {
  nav: Nav;
  cart: CartLine[];
  setCart: (fn: (c: CartLine[]) => CartLine[]) => void;
  orders: Order[];
  onPlace: (next: Order[]) => void;
  onCancel: (id: string) => void;
}) {
  const [delivery, setDelivery] = useState<Record<string, Delivery>>({});
  const [form, setForm] = useState<Form>({ name: '', phone: '', city: '', pay: 'transfer' });
  const [errors, setErrors] = useState<Partial<Record<keyof Form, string>>>({});
  const [pending, run] = usePending();
  const [removed, setRemoved] = useState<CartLine | null>(null);

  const groups = MAKERS.map((maker) => {
    const lines = cart.filter((l) => findProduct(l.pid)?.maker === maker.id);
    const way: Delivery = delivery[maker.id] ?? 'courier';
    const items = lines.reduce((a, l) => a + findProduct(l.pid)!.price * l.qty, 0);
    const ship = way === 'courier' ? maker.ship : 0;
    const lead = Math.max(0, ...lines.map((l) => findProduct(l.pid)!.lead));
    return { maker, lines, way, items, ship, lead };
  }).filter((g) => g.lines.length);
  const items = groups.reduce((a, g) => a + g.items, 0);
  const shipping = groups.reduce((a, g) => a + g.ship, 0);
  const total = items + shipping;
  const mine = orders.filter((o) => o.mine);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (form.name.trim().length < 3) next.name = 'اكتب اسمك من ثلاثة أحرف على الأقل.';
    if (!/^05\d{8}$/.test(form.phone.trim())) next.phone = 'رقم الجوال عشرة أرقام ويبدأ بـ 05.';
    if (!form.city) next.city = 'اختر المدينة.';
    setErrors(next);
    if (Object.keys(next).length) return;
    run(() => {
      const base = Math.max(4031, ...orders.map((o) => Number(o.id.slice(3)) || 0)) + 1;
      onPlace(groups.map((g, i) => ({
        id: `HR-${base + i}`,
        maker: g.maker.id,
        buyer: form.name.trim(),
        phone: form.phone.trim(),
        city: form.city,
        date: todayIso(),
        due: addDays(todayIso(), g.lead),
        status: 'new',
        delivery: g.way,
        ship: g.ship,
        mine: true,
        pay: form.pay,
        lines: g.lines.map((l) => ({ pid: l.pid, qty: l.qty, note: l.note, price: findProduct(l.pid)!.price })),
      })));
      setRemoved(null);
    }, 900);
  };

  return (
    <div className={x.wrap}>
      <h1 className={x.h1}>السلة</h1>
      {removed && (
        <div className={x.undo} role="status">
          <span>حُذفت «{findProduct(removed.pid)?.title}».</span>
          <button type="button" className={x.btn} onClick={() => { setCart((c) => [...c, removed]); setRemoved(null); }}>تراجع</button>
        </div>
      )}
      {!groups.length ? (
        <div className={x.empty}>
          <p><b>السلة فارغة.</b> أضف قطعة من السوق وستظهر هنا مقسّمة حسب الصانع.</p>
          <Link className={x.btnPrimary} to={nav.href('market')} go={() => nav.go('market')}>تصفّح السوق</Link>
        </div>
      ) : (
        <div className={x.checkout}>
          <div className={x.parcels}>
            <p>{arCount(groups.length, 'ورشة واحدة، شحنة واحدة', 'ورشتان، شحنتان', 'ورش، لكل ورشة شحنتها', 'ورشة، لكل ورشة شحنتها')}</p>
            {groups.map((g) => (
              <section key={g.maker.id} className={x.slip} aria-label={`طلبية ${g.maker.shop}`}>
                <div className={x.stub}>
                  <small>تجهز بحدود</small>
                  <b>{gDate(addDays(todayIso(), g.lead))}</b>
                </div>
                <div className={x.slipBody}>
                  <h2 className={x.h2}>{g.maker.shop}</h2>
                  <ul className={x.lines}>
                    {g.lines.map((l) => {
                      const p = findProduct(l.pid)!;
                      return (
                        <li key={l.key}>
                          <ProductArt product={p} />
                          <div className={x.lineBody}>
                            <b>{p.title}</b>
                            {l.note ? <q className={x.quote}>{l.note}</q> : <small>بدون تخصيص</small>}
                            <span className={x.value}>{money(p.price * l.qty)}</span>
                          </div>
                          <Stepper qty={l.qty} label={p.title} onChange={(n) => setCart((c) => c.map((i) => (i.key === l.key ? { ...i, qty: n } : i)))} />
                          <button type="button" className={x.iconBtn} aria-label={`حذف ${p.title}`} onClick={() => { setRemoved(l); setCart((c) => c.filter((i) => i.key !== l.key)); }}><Icon name="trash" /></button>
                        </li>
                      );
                    })}
                  </ul>
                  <fieldset className={x.ways}>
                    <legend>طريقة الاستلام</legend>
                    {(['courier', 'pickup'] as const).map((w) => (
                      <label key={w} className={x.way}>
                        <input type="radio" name={`way-${g.maker.id}`} checked={g.way === w} onChange={() => setDelivery((d) => ({ ...d, [g.maker.id]: w }))} />
                        <span>{w === 'courier' ? `توصيل، ${money(g.maker.ship)}` : `استلام من ${g.maker.city}، مجاناً`}</span>
                      </label>
                    ))}
                  </fieldset>
                </div>
              </section>
            ))}
          </div>

          <form className={x.pay} onSubmit={submit} noValidate>
            <h2 className={x.h2}>بيانات الطلب</h2>
            <label className={x.field}>
              <span>الاسم</span>
              <input className={x.input} value={form.name} autoComplete="off" aria-invalid={!!errors.name} onChange={(e) => set('name', e.target.value)} />
              {errors.name && <em className={x.error}>{errors.name}</em>}
            </label>
            <label className={x.field}>
              <span>رقم الجوال</span>
              <input className={x.input} dir="ltr" inputMode="numeric" maxLength={10} placeholder="05XXXXXXXX" value={form.phone} aria-invalid={!!errors.phone} onChange={(e) => set('phone', e.target.value)} />
              {errors.phone && <em className={x.error}>{errors.phone}</em>}
            </label>
            <label className={x.field}>
              <span>المدينة</span>
              <select className={x.input} value={form.city} aria-invalid={!!errors.city} onChange={(e) => set('city', e.target.value)}>
                <option value="">اختر المدينة</option>
                {CITIES.map((c) => <option key={c}>{c}</option>)}
              </select>
              {errors.city && <em className={x.error}>{errors.city}</em>}
            </label>
            <label className={x.field}>
              <span>الدفع (لا يُخصم مبلغ)</span>
              <select className={x.input} value={form.pay} onChange={(e) => set('pay', e.target.value as Form['pay'])}>
                <option value="transfer">تحويل بعد قبول الصانع</option>
                <option value="cod">عند الاستلام</option>
              </select>
            </label>
            <dl className={x.sum}>
              <div><dt>القطع</dt><dd>{money(items)}</dd></div>
              {groups.map((g) => <div key={g.maker.id}><dt>شحن {g.maker.shop}</dt><dd>{g.ship ? money(g.ship) : 'مجاني'}</dd></div>)}
              <div className={x.total}><dt>الإجمالي</dt><dd>{money(total)}</dd></div>
            </dl>
            <button type="submit" className={x.btnPrimary} disabled={pending}>{pending ? 'جارٍ إرسال الطلب…' : 'أرسل الطلب إلى الورش'}</button>
          </form>
        </div>
      )}

      <section className={x.mine}>
        <h2 className={x.h2}>طلباتي</h2>
        {!mine.length ? (
          <p className={x.groupEmpty}>لا توجد طلبات بعد. بعد إرسال طلبك تتابع هنا حالة كل ورشة.</p>
        ) : (
          <ul className={x.slips}>
            {mine.map((o) => (
              <li key={o.id} className={x.slip}>
                <Stub id={o.id} due={o.status === 'declined' || o.status === 'cancelled' ? undefined : o.due}>
                  <span className={o.status === 'declined' ? x.late : o.status === 'ready' || o.status === 'delivered' ? x.done : undefined}>{STATUS[o.status].buyer}</span>
                </Stub>
                <div className={x.slipBody}>
                  <b>{findMaker(o.maker)?.shop}</b>
                  <ul className={x.items}>
                    {o.lines.map((l, i) => (
                      <li key={i}>
                        <span>{lineTitle(l)} ({pieces(l.qty)})</span>
                        {l.note && <q className={x.quote}>{l.note}</q>}
                      </li>
                    ))}
                  </ul>
                  {o.status !== 'declined' && o.status !== 'cancelled' && <p className={x.value}>{money(itemsTotal(o) + o.ship)}</p>}
                  {o.status === 'new' && <button type="button" className={x.linkBtn} onClick={() => onCancel(o.id)}>ألغِ الطلب</button>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/* ───────── ورشة الصانع ───────── */
const GROUPS: { status: Status; title: string; empty: string }[] = [
  { status: 'new', title: 'بانتظار ردك', empty: 'لا توجد طلبات جديدة.' },
  { status: 'accepted', title: 'على طاولة العمل', empty: 'لا شيء قيد الصنع الآن.' },
  { status: 'ready', title: 'جاهزة للتسليم', empty: 'لم تجهز أي طلبية بعد.' },
];

function ManualOrder({ maker, onSave, onClose }: { maker: Maker; onSave: (o: Omit<Order, 'id'>) => void; onClose: () => void }) {
  const own = PRODUCTS.filter((p) => p.maker === maker.id);
  const [f, setF] = useState({ buyer: '', phone: '', pid: own[0].id, title: '', qty: '1', price: String(own[0].price), due: addDays(todayIso(), own[0].lead), note: '' });
  const [error, setError] = useState('');
  const set = (k: keyof typeof f, v: string) => {
    setF((c) => ({ ...c, [k]: v }));
    setError('');
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const qty = Number(f.qty);
    const price = Number(f.price);
    const phone = f.phone.trim();
    if (!f.buyer.trim()) return setError('اكتب اسم المشتري.');
    if (phone && !/^05\d{8}$/.test(phone)) return setError('رقم الجوال عشرة أرقام ويبدأ بـ 05.');
    if (!f.pid && !f.title.trim()) return setError('اكتب اسم القطعة.');
    if (!Number.isInteger(qty) || qty < 1) return setError('الكمية رقم صحيح من 1 فأكثر.');
    if (!f.price.trim() || !(price >= 0)) return setError('اكتب سعر القطعة.');
    if (!f.due) return setError('حدد موعد التسليم.');
    onSave({
      maker: maker.id, buyer: f.buyer.trim(), phone, city: maker.city, date: todayIso(), due: f.due,
      status: 'accepted', delivery: 'pickup', ship: 0, mine: false,
      lines: [{ pid: f.pid, qty, price, note: f.note.trim(), title: f.pid ? undefined : f.title.trim() }],
    });
  };
  const field = (label: string, k: 'buyer' | 'phone' | 'title' | 'qty' | 'price' | 'due' | 'note', type = 'text') => (
    <label className={x.field}>
      <span>{label}</span>
      <input className={x.input} type={type} value={f[k]} autoComplete="off" onChange={(e) => set(k, e.target.value)} />
    </label>
  );
  return (
    <Dialog title="طلب من واتساب" onClose={onClose}>
      <form className={x.manual} onSubmit={submit} noValidate>
        {field('المشتري', 'buyer')}
        {field('الجوال (اختياري)', 'phone', 'tel')}
        <label className={x.field}>
          <span>القطعة</span>
          <select className={x.input} value={f.pid} onChange={(e) => {
            const p = findProduct(e.target.value);
            setF((c) => ({ ...c, pid: e.target.value, price: p ? String(p.price) : '' }));
          }}>
            {own.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
            <option value="">قطعة أخرى</option>
          </select>
        </label>
        {!f.pid && field('اسم القطعة', 'title')}
        {field('الكمية', 'qty', 'number')}
        {field('سعر القطعة (ر.س)', 'price', 'number')}
        {field('موعد التسليم', 'due', 'date')}
        {field('ملاحظة', 'note')}
        {error && <p className={x.error} role="alert">{error}</p>}
        <div className={x.tools}>
          <button type="submit" className={x.btnPrimary}>احفظ</button>
          <button type="button" className={x.btn} onClick={onClose}>إغلاق</button>
        </div>
      </form>
    </Dialog>
  );
}

function Studio({ makerId, orders, nav, onStatus, onAdd, notify }: {
  makerId: string;
  orders: Order[];
  nav: Nav;
  onStatus: (id: string, status: Status) => void;
  onAdd: (o: Omit<Order, 'id'>) => void;
  notify: (text: string, tone?: 'ok' | 'err') => void;
}) {
  const maker = findMaker(makerId)!;
  const [dialog, setDialog] = useState(false);
  const [declined, setDeclined] = useState<Order | null>(null);
  const own = orders.filter((o) => o.maker === maker.id);
  const booked = own.filter((o) => o.status === 'accepted' || o.status === 'ready').reduce((a, o) => a + itemsTotal(o), 0);
  const closed = own.filter((o) => o.status === 'delivered' || o.status === 'declined' || o.status === 'cancelled');
  const copy = async (o: Order) => {
    try {
      await navigator.clipboard.writeText(message(o));
      notify('نُسخت الرسالة');
    } catch {
      notify('تعذّر النسخ من هذا المتصفح', 'err');
    }
  };
  return (
    <div className={x.wrap}>
      <header className={x.studioHead}>
        <h1 className={x.h1}>ورشة {maker.shop}</h1>
        <label className={x.field}>
          <span>عرض ورشة</span>
          <select className={x.input} value={maker.id} onChange={(e) => { setDeclined(null); nav.go('studio', e.target.value); }}>
            {MAKERS.map((m) => {
              const n = orders.filter((o) => o.maker === m.id && o.status === 'new').length;
              return <option key={m.id} value={m.id}>{m.shop}{n ? ` (${n} جديد)` : ''}</option>;
            })}
          </select>
        </label>
      </header>
      <div className={x.tools}>
        <button type="button" className={x.btn} onClick={() => setDialog(true)}>طلب من واتساب</button>
        <button type="button" className={x.linkBtn} disabled={!own.length} onClick={() => downloadCsv(maker, own)}>تصدير CSV</button>
      </div>
      {declined && orders.some((o) => o.id === declined.id) && (
        <div className={x.undo} role="status">
          <span>اعتذرت عن الطلب <bdi>{declined.id}</bdi>.</span>
          <button type="button" className={x.btn} onClick={() => { onStatus(declined.id, 'new'); setDeclined(null); }}>تراجع</button>
        </div>
      )}
      {GROUPS.map((group) => {
        const list = own.filter((o) => o.status === group.status).sort((a, b) => a.due.localeCompare(b.due));
        return (
          <section key={group.status} className={x.group} aria-label={group.title}>
            <h2 className={x.h2}>{group.title} <span className={s.num}>({list.length})</span></h2>
            {!list.length ? (
              <p className={x.groupEmpty}>{group.empty}</p>
            ) : (
              <ul className={x.slips}>
                {list.map((o) => {
                  const late = lateDays(o);
                  return (
                    <li key={o.id} className={x.slip}>
                      <Stub id={o.id} due={o.due}>
                        {late > 0 ? <b className={x.late}>متأخر {arCount(late, 'يوماً', 'يومين', 'أيام', 'يوماً')}</b> : <span>{STATUS[o.status].label}</span>}
                      </Stub>
                      <div className={x.slipBody}>
                        <div className={x.who}>
                          <b>{o.buyer}</b>
                          <small>
                            {o.city}، {o.phone ? <bdi dir="ltr">{o.phone}</bdi> : 'بدون جوال'}، {o.delivery === 'pickup' ? 'استلام من الورشة' : 'توصيل'}
                            {o.pay && `، الدفع: ${PAY[o.pay]}`}
                          </small>
                        </div>
                        <ul className={x.items}>
                          {o.lines.map((l, i) => (
                            <li key={i}>
                              <span>{lineTitle(l)} ({pieces(l.qty)})</span>
                              {l.note && <q className={x.quote}>{l.note}</q>}
                            </li>
                          ))}
                        </ul>
                        <p className={x.value}>{money(itemsTotal(o))}</p>
                        <div className={x.actions}>
                          {o.status === 'new' && (
                            <>
                              <button type="button" className={x.btnPrimary} onClick={() => onStatus(o.id, 'accepted')}>اقبل</button>
                              <button type="button" className={x.btnDanger} onClick={() => { onStatus(o.id, 'declined'); setDeclined(o); }}>اعتذر</button>
                            </>
                          )}
                          {o.status === 'accepted' && <button type="button" className={x.btnPrimary} onClick={() => onStatus(o.id, 'ready')}>جاهز</button>}
                          {o.status === 'ready' && <button type="button" className={x.btnPrimary} onClick={() => onStatus(o.id, 'delivered')}>سُلّم</button>}
                          <button type="button" className={x.linkBtn} onClick={() => copy(o)}>انسخ رسالة واتساب</button>
                          {o.phone && <a className={x.linkBtn} href={waLink(o.phone, message(o))} target="_blank" rel="noreferrer">افتح واتساب</a>}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );
      })}
      <p className={x.foot}>قيمة الطلبات المقبولة: <b>{money(booked)}</b> دون الشحن.</p>
      {closed.length > 0 && (
        <details className={x.closed}>
          <summary>الطلبات المنتهية ({closed.length})</summary>
          <ul>
            {closed.map((o) => (
              <li key={o.id}>
                <span className={s.num}>{o.id}</span> {o.buyer}: {o.lines.map(lineTitle).join('، ')} (<span className={o.status === 'declined' ? x.late : undefined}>{STATUS[o.status].label}</span>)
              </li>
            ))}
          </ul>
        </details>
      )}
      {dialog && <ManualOrder maker={maker} onClose={() => setDialog(false)} onSave={(o) => { onAdd(o); setDialog(false); }} />}
    </div>
  );
}

// without a route param, open the first shop that has a new order and stay on it
function StudioRoute({ param, ...props }: Omit<Parameters<typeof Studio>[0], 'makerId'> & { param: string }) {
  const [home] = useState(() => props.orders.find((o) => o.status === 'new')?.maker ?? MAKERS[0].id);
  const id = param || home;
  return findMaker(id) ? <Studio key={id} makerId={id} {...props} /> : <NotFound nav={props.nav} text="لم نجد هذه الورشة" />;
}

const TITLES: Record<Page, string> = { market: 'السوق', product: 'القطعة', maker: 'عن الورشة', cart: 'السلة', studio: 'ورشة الصانع' };

export default function Hirfa() {
  const { page, param, go, href } = useRoute('hirfa', PAGES, PAGES[0]);
  const nav: Nav = { go, href };
  const [cart, setCart] = usePersisted<CartLine[]>('hirfa:cart', []);
  const [orders, setOrders] = usePersisted<Order[]>('hirfa:orders2', seedOrders);
  const [toast, show] = useToast();
  useTitle(`${TITLES[page]} | حرفة`);
  // orders the visitor placed or recorded are not flagged as sample, so they stay
  useStartBlank(() => setOrders((all) => all.filter((o) => !o.sample)));
  const count = cart.reduce((a, l) => a + l.qty, 0);
  const fresh = orders.filter((o) => o.status === 'new').length;
  const product = findProduct(param);
  const maker = findMaker(param);

  const setStatus = (id: string, status: Status) => {
    setOrders((all) => all.map((o) => {
      if (o.id !== id) return o;
      // the delivery date restarts from acceptance
      const due = o.status === 'new' && status === 'accepted' ? addDays(todayIso(), Math.max(...o.lines.map((l) => findProduct(l.pid)?.lead ?? 1))) : o.due;
      return { ...o, status, due };
    }));
    const done: Record<Status, string> = { new: 'أعيد الطلب', accepted: 'قبلت الطلب', ready: 'الطلب جاهز', delivered: 'سُجل التسليم', declined: 'سجلت اعتذارك', cancelled: 'ألغي الطلب' };
    show(done[status]);
  };
  const addManual = (o: Omit<Order, 'id'>) => {
    setOrders((all) => [{ ...o, id: `HR-${Math.max(4031, ...all.map((i) => Number(i.id.slice(3)) || 0)) + 1}` }, ...all]);
    show('حُفظ الطلب');
  };
  // same piece with the same note raises the quantity instead of adding a line
  const addToCart = (line: CartLine) => {
    setCart((c) => (c.some((i) => i.pid === line.pid && i.note === line.note) ? c.map((i) => (i.pid === line.pid && i.note === line.note ? { ...i, qty: Math.min(9, i.qty + line.qty) } : i)) : [...c, line]));
  };

  const links: { id: Page; label: string; count: number }[] = [
    { id: 'market', label: 'السوق', count: 0 },
    { id: 'cart', label: 'السلة وطلباتي', count },
    { id: 'studio', label: 'ورشة الصانع', count: fresh },
  ];

  return (
    <div className={x.theme}>
      <header className={x.top}>
        <Link className={x.brand} to={href('market')} go={() => go('market')}>حرفة</Link>
        <nav aria-label="أقسام الموقع" className={x.nav}>
          {links.map((l) => (
            <Link key={l.id} to={href(l.id)} go={() => go(l.id)} current={page === l.id} className={x.navLink}>
              {l.label}
              {l.count > 0 && <span className={s.num}>({l.count})</span>}
            </Link>
          ))}
        </nav>
      </header>
      <main key={page === 'studio' ? page : `${page}/${param}`} className={x.main}>
        {page === 'market' && <Market nav={nav} />}
        {page === 'product' && (product ? <ProductPage product={product} nav={nav} onAdd={addToCart} /> : <NotFound nav={nav} text="هذه القطعة لم تعد معروضة" />)}
        {page === 'maker' && (maker ? <MakerPage maker={maker} nav={nav} /> : <NotFound nav={nav} text="لم نجد هذه الورشة" />)}
        {page === 'cart' && (
          <CartPage nav={nav} cart={cart} setCart={setCart} orders={orders} onCancel={(id) => setStatus(id, 'cancelled')} onPlace={(next) => { setOrders((all) => [...next, ...all]); setCart([]); show('وصل طلبك إلى الورش'); }} />
        )}
        {page === 'studio' && <StudioRoute param={param} orders={orders} nav={nav} onStatus={setStatus} onAdd={addManual} notify={show} />}
      </main>
      <Toast toast={toast} />
    </div>
  );
}
