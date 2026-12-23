import '@fontsource/el-messiri/400.css';
import '@fontsource/el-messiri/500.css';
import '@fontsource/el-messiri/600.css';
import '@fontsource/el-messiri/700.css';
import { useState, type FormEvent, type ReactNode } from 'react';
import x from './hirfa.module.css';
import { addDays, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, s, Toast } from '../ui';
import { arCount, Empty, gDate, sar, usePending } from '../gulf';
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
  tone: string;
  line: string;
  story: { title: string; text: string }[];
}

interface Product {
  id: string;
  maker: string;
  title: string;
  cat: Exclude<Cat, 'الكل'>;
  price: number;
  lead: number;
  art: Art;
  tone: string;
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

type Status = 'new' | 'accepted' | 'ready' | 'declined';
type Delivery = 'courier' | 'pickup';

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
  lines: { pid: string; qty: number; note: string; price: number }[];
}

const MAKERS: Maker[] = [
  {
    id: 'um-nasser',
    name: 'أم ناصر الدوسري',
    shop: 'طين الوادي',
    city: 'الأحساء',
    since: 2019,
    ship: 28,
    tone: '#a4521c',
    line: 'أشكّل الفخار على العجلة وأحرقه في فرن صغير خلف البيت.',
    story: [
      { title: 'البداية من إناء مكسور', text: 'انكسرت جرة ماء قديمة في بيتنا، فحاولت أن أصنع بديلاً لها. لم تنجح المحاولات الأولى، ثم صارت العجلة جزءاً من يومي.' },
      { title: 'كيف أعمل اليوم', text: 'أعجن الطين يوم السبت، وأشكّل خلال الأسبوع، وأحرق القطع دفعة واحدة. لهذا يأخذ الطلب أياماً ولا أستعجله.' },
      { title: 'ما أحبه في الطلبات الخاصة', text: 'حين يطلب أحدهم اسماً على الفنجان أعرف أن القطعة ستبقى في بيت سنوات.' },
    ],
  },
  {
    id: 'noura',
    name: 'نورة العسيري',
    shop: 'خيط أبها',
    city: 'أبها',
    since: 2021,
    ship: 32,
    tone: '#7c2d12',
    line: 'أطرّز بالغرزة اليدوية على القطن والكتان بألوان الجنوب.',
    story: [
      { title: 'غرزة تعلمتها من جدتي', text: 'كانت تطرّز أطراف الثياب وأنا أمسك لها بكرة الخيط. حفظت الحركة قبل أن أفهمها.' },
      { title: 'من الهدية إلى المشروع', text: 'أهديت صديقتي حقيبة مطرزة فطلبت أخرى لأختها، ثم توالت الطلبات من الجيران.' },
      { title: 'وقت كل قطعة', text: 'الوسادة الواحدة تحتاج قرابة اثنتي عشرة ساعة تطريز، أوزعها على عدة أيام حتى تبقى الغرز متساوية.' },
    ],
  },
  {
    id: 'bait-reem',
    name: 'ريم القحطاني',
    shop: 'مطبخ ريم',
    city: 'القصيم',
    since: 2020,
    ship: 24,
    tone: '#92400e',
    line: 'أحشو التمر وأخبز المعمول في يوم التسليم نفسه.',
    story: [
      { title: 'مائدة العائلة أولاً', text: 'بدأت بعلبة تمر محشو لعزيمة عائلية، وسألني الحضور عن الوصفة ثم عن الطلب.' },
      { title: 'دفعات صغيرة', text: 'لا أحضّر أكثر من عشرين علبة في اليوم حتى يصل كل طلب طازجاً.' },
    ],
  },
  {
    id: 'saud',
    name: 'سعود الحربي',
    shop: 'سعف وصابون',
    city: 'المدينة المنورة',
    since: 2022,
    ship: 30,
    tone: '#6b5416',
    line: 'أنسج الخوص من سعف النخل، وزوجتي تصنع الصابون والشموع.',
    story: [
      { title: 'ما يبقى بعد التقليم', text: 'كان السعف يُرمى بعد تقليم النخل. تعلمت من رجل كبير في الحي كيف أشقه وأنقعه وأنسجه.' },
      { title: 'ورشة لشخصين', text: 'أنا للخوص وزوجتي للصابون والشمع. نغلف الطلبات معاً مساء الخميس.' },
    ],
  },
];

const PRODUCTS: Product[] = [
  { id: 'cups', maker: 'um-nasser', title: 'طقم فناجين فخار، ستة قطع', cat: 'فخار', price: 145, lead: 10, art: 'bowl', tone: '#b45a22', noteLabel: 'الاسم المنقوش على قاعدة الفنجان', noteHint: 'مثال: بيت أبو فهد', desc: 'فناجين قهوة بطلاء شفاف من الداخل وملمس طين طبيعي من الخارج.', materials: 'طين محلي وطلاء خالٍ من الرصاص' },
  { id: 'jar', maker: 'um-nasser', title: 'جرة ماء فخارية', cat: 'فخار', price: 190, lead: 14, art: 'jar', tone: '#9a4516', noteLabel: 'رغبتك في النقشة', noteHint: 'خطوط أو مثلثات أو بدون نقش', desc: 'جرة بسعة أربعة لترات تبرّد الماء بطبيعة الطين.', materials: 'طين غير مطلي' },
  { id: 'bowl', maker: 'um-nasser', title: 'صحن تقديم مزخرف', cat: 'فخار', price: 85, lead: 7, art: 'bowl', tone: '#c2702f', noteLabel: 'لون الحافة', noteHint: 'بني داكن أو عسلي', desc: 'صحن واسع للتمر والمعجنات بحافة ملونة.', materials: 'طين وطلاء غذائي' },
  { id: 'tote', maker: 'noura', title: 'حقيبة كتان مطرزة', cat: 'نسيج', price: 165, lead: 9, art: 'bag', tone: '#b91c1c', noteLabel: 'الحرف أو الاسم المطرز', noteHint: 'مثال: لمى', desc: 'حقيبة يومية بيدين متينتين وشريط غرز أمامي.', materials: 'كتان وخيط قطن' },
  { id: 'cushion', maker: 'noura', title: 'وسادة بنقشة جنوبية', cat: 'نسيج', price: 130, lead: 12, art: 'cushion', tone: '#166534', noteLabel: 'الألوان المفضلة', noteHint: 'مثال: أحمر وأخضر', desc: 'غطاء وسادة 45 سم بتطريز كامل الواجهة.', materials: 'قطن ثقيل وخيوط ملونة' },
  { id: 'runner', maker: 'noura', title: 'مفرش طاولة مطرز الأطراف', cat: 'نسيج', price: 210, lead: 18, art: 'mat', tone: '#1d4e89', noteLabel: 'طول الطاولة بالسنتيمتر', noteHint: 'مثال: 180', desc: 'مفرش يفصّل على طول طاولتك مع أطراف مطرزة.', materials: 'كتان طبيعي' },
  { id: 'dates', maker: 'bait-reem', title: 'علبة تمر سكري محشو', cat: 'مأكولات', price: 95, lead: 3, art: 'dates', tone: '#78350f', noteLabel: 'الحشوة أو ما تريد استبعاده', noteHint: 'مثال: بدون جوز', desc: 'ثلاثون حبة محشوة باللوز والفستق وقشر البرتقال.', materials: 'تمر سكري ومكسرات. يحتوي على مكسرات' },
  { id: 'maamoul', maker: 'bait-reem', title: 'معمول بيتي، كيلو', cat: 'مأكولات', price: 80, lead: 2, art: 'cake', tone: '#c2860f', noteLabel: 'عبارة على بطاقة الإهداء', noteHint: 'مثال: كل عام وأنتم بخير', desc: 'معمول تمر بالسمن، يخبز صباح يوم التسليم.', materials: 'دقيق وسمن وتمر. يحتوي على جلوتين' },
  { id: 'basket', maker: 'saud', title: 'سلة خوص بغطاء', cat: 'خوص', price: 120, lead: 8, art: 'basket', tone: '#a16207', noteLabel: 'مقاس خاص أو شريط ملون', noteHint: 'مثال: شريط أخضر', desc: 'سلة منسوجة يدوياً لحفظ الخبز أو الهدايا.', materials: 'سعف نخل' },
  { id: 'mat', maker: 'saud', title: 'سفرة خوص دائرية', cat: 'خوص', price: 70, lead: 6, art: 'mat', tone: '#8a6a12', noteLabel: 'القطر المطلوب بالسنتيمتر', noteHint: 'بين 60 و120', desc: 'سفرة تقليدية بحلقات نسج ملونة.', materials: 'سعف نخل وصبغة نباتية' },
  { id: 'soap', maker: 'saud', title: 'صابون زيت الزيتون، أربع قطع', cat: 'عناية', price: 60, lead: 4, art: 'soap', tone: '#4d7c0f', noteLabel: 'الرائحة', noteHint: 'لافندر أو نعناع أو بدون', desc: 'صابون يقطع يدوياً ويترك ليجف قبل التغليف.', materials: 'زيت زيتون وزيت جوز الهند' },
  { id: 'candle', maker: 'saud', title: 'شمعة شمع العسل', cat: 'عناية', price: 55, lead: 5, art: 'candle', tone: '#b7791f', noteLabel: 'اسم على الملصق', noteHint: 'مثال: هدية أم سلمان', desc: 'شمعة في كوب زجاجي بفتيل قطن.', materials: 'شمع عسل وقطن' },
];

const STATUS: Record<Status, { label: string; buyer: string }> = {
  new: { label: 'طلب جديد', buyer: 'بانتظار قبول الصانع' },
  accepted: { label: 'قيد الصنع', buyer: 'قيد الصنع الآن' },
  ready: { label: 'جاهز', buyer: 'جاهز للتسليم' },
  declined: { label: 'معتذر عنه', buyer: 'اعتذر الصانع عن الطلب' },
};

const NOTE_MAX = 60;
const findMaker = (id: string) => MAKERS.find((m) => m.id === id);
const findProduct = (id: string) => PRODUCTS.find((p) => p.id === id);
const days = (n: number) => arCount(n, 'يوم واحد', 'يومان', 'أيام', 'يوماً');
const pieces = (n: number) => arCount(n, 'قطعة واحدة', 'قطعتان', 'قطع', 'قطعة');

function seedOrders(): Order[] {
  const t = todayIso();
  const o = (id: string, maker: string, buyer: string, city: string, ago: number, lead: number, status: Status, pid: string, qty: number, note: string): Order => ({
    id, maker, buyer, city, status,
    phone: '0551234567',
    date: addDays(t, -ago),
    due: addDays(t, lead - ago),
    delivery: 'courier',
    ship: findMaker(maker)?.ship ?? 0,
    mine: false,
    lines: [{ pid, qty, note, price: findProduct(pid)?.price ?? 0 }],
  });
  return [
    o('HR-4012', 'um-nasser', 'لولوة العتيبي', 'الرياض', 0, 10, 'new', 'cups', 1, 'بيت أم سارة'),
    o('HR-4009', 'um-nasser', 'فيصل الشمري', 'الدمام', 3, 7, 'accepted', 'bowl', 2, 'حافة عسلية'),
    o('HR-4011', 'noura', 'هند المطيري', 'جدة', 1, 9, 'new', 'tote', 1, 'لمى'),
    o('HR-4007', 'bait-reem', 'عبدالله الزهراني', 'بريدة', 1, 3, 'accepted', 'dates', 2, 'بدون جوز'),
    o('HR-4010', 'saud', 'منيرة السبيعي', 'ينبع', 0, 8, 'new', 'basket', 1, ''),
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
    <svg className={x.art} viewBox="0 0 120 120" role="img" aria-label={`رسم: ${product.title}`} style={{ color: product.tone }}>
      <ellipse cx="60" cy="100" rx="44" ry="6" className={x.shadowSpot} />
      {SHAPES[product.art]}
    </svg>
  );
}

function Stamp({ top, main, bottom, tone }: { top: string; main: ReactNode; bottom: string; tone?: 'ok' | 'bad' | 'ink' }) {
  return (
    <span className={`${x.stamp} ${tone ? x[`stamp_${tone}`] : ''}`}>
      <small>{top}</small>
      <b>{main}</b>
      <small>{bottom}</small>
    </span>
  );
}

function Monogram({ maker }: { maker: Maker }) {
  return (
    <span className={x.mono} style={{ background: maker.tone }} aria-hidden="true">
      {maker.shop[0]}
    </span>
  );
}

function NotFound({ nav, text }: { nav: Nav; text: string }) {
  return (
    <div className={x.wrap}>
      <h1 className={x.h1}>الصفحة غير موجودة</h1>
      <Empty icon="search" title={text} action={<Link className={s.btnPrimary} to={nav.href('market')} go={() => nav.go('market')}>العودة إلى السوق</Link>} />
    </div>
  );
}

function ProductCard({ p, nav }: { p: Product; nav: Nav }) {
  const maker = findMaker(p.maker)!;
  return (
    <li className={x.card}>
      <Link className={x.cardLink} to={nav.href('product', p.id)} go={() => nav.go('product', p.id)}>
        <ProductArt product={p} />
        <span className={x.cardTitle}>{p.title}</span>
        <span className={x.cardMeta}>{maker.shop}، {maker.city}</span>
        <span className={x.cardFoot}>
          <b><span className={s.num}>{p.price}</span> ر.س</b>
          <span className={x.lead}><Icon name="clock" size={14} /> يُصنع خلال {days(p.lead)}</span>
        </span>
      </Link>
    </li>
  );
}

/* ───────── السوق ───────── */
function Market({ nav }: { nav: Nav }) {
  const [cat, setCat] = useState<Cat>('الكل');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<'pick' | 'fast' | 'cheap'>('pick');
  const list = PRODUCTS.filter((p) => (cat === 'الكل' || p.cat === cat) && `${p.title} ${findMaker(p.maker)!.shop} ${findMaker(p.maker)!.city}`.includes(q.trim()));
  if (sort === 'fast') list.sort((a, b) => a.lead - b.lead);
  if (sort === 'cheap') list.sort((a, b) => a.price - b.price);
  return (
    <div className={x.wrap}>
      <section className={x.hero}>
        <div>
          <h1 className={x.h1}>كل قطعة تُصنع بعد أن تطلبها</h1>
          <p>سوق للأسر المنتجة: تعرّف على الصانع، اكتب ما تريده على القطعة، واعرف متى تصلك.</p>
        </div>
        <ul className={x.makers} aria-label="الصنّاع">
          {MAKERS.map((m) => (
            <li key={m.id}>
              <Link className={x.makerChip} to={nav.href('maker', m.id)} go={() => nav.go('maker', m.id)}>
                <Monogram maker={m} />
                <span><b>{m.shop}</b><small>{m.name}</small></span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <div className={x.filters}>
        <div className={x.chips} role="group" aria-label="تصفية حسب الصنف">
          {CATS.map((c) => (
            <button key={c} type="button" className={x.chip} aria-pressed={cat === c} onClick={() => setCat(c)}>{c}</button>
          ))}
        </div>
        <label className={s.field}>
          <span>ابحث باسم القطعة أو الورشة أو المدينة</span>
          <input className={s.input} type="search" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <label className={s.field}>
          <span>الترتيب</span>
          <select className={s.input} value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
            <option value="pick">المختارة</option>
            <option value="fast">الأسرع صنعاً</option>
            <option value="cheap">الأقل سعراً</option>
          </select>
        </label>
      </div>

      {list.length ? (
        <ul className={x.grid}>{list.map((p) => <ProductCard key={p.id} p={p} nav={nav} />)}</ul>
      ) : (
        <Empty icon="search" title="لا توجد قطع تطابق بحثك" hint="جرّب كلمة أخرى أو صنفاً مختلفاً." action={<button type="button" className={s.btn} onClick={() => { setQ(''); setCat('الكل'); }}>مسح البحث والتصفية</button>} />
      )}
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
          <Stamp top="يُصنع خلال" main={product.lead === 2 ? 'يومين' : <span className={s.num}>{product.lead}</span>} bottom={product.lead === 2 ? 'فقط' : product.lead <= 10 ? 'أيام' : 'يوماً'} />
        </div>
        <div className={x.info}>
          <h1 className={x.h1}>{product.title}</h1>
          <p className={x.price}><span className={s.num}>{product.price}</span> ر.س</p>
          <p>{product.desc}</p>
          <dl className={x.facts}>
            <div><dt>الخامات</dt><dd>{product.materials}</dd></div>
            <div><dt>الجاهزية المتوقعة</dt><dd>{gDate(addDays(todayIso(), product.lead), { weekday: 'long', day: 'numeric', month: 'long' })}</dd></div>
            <div><dt>شحن ورشة {maker.shop}</dt><dd>{sar(maker.ship)} أو استلام مجاني من {maker.city}</dd></div>
          </dl>
          <form className={x.patch} onSubmit={submit} noValidate>
            <label className={s.field}>
              <span>{product.noteLabel}</span>
              <textarea className={s.input} rows={2} maxLength={NOTE_MAX} placeholder={product.noteHint} value={note} disabled={skip} aria-invalid={!!error} onChange={(e) => { setNote(e.target.value); setError(''); setAdded(false); }} />
            </label>
            <div className={s.spread}>
              <label className={x.check}>
                <input type="checkbox" checked={skip} onChange={(e) => { setSkip(e.target.checked); setError(''); }} /> بدون تخصيص
              </label>
              <span className={s.small}><span className={s.num}>{note.length}/{NOTE_MAX}</span></span>
            </div>
            {error && <p className={x.error} role="alert">{error}</p>}
            <div className={x.buy}>
              <Stepper qty={qty} label={product.title} onChange={setQty} />
              <button type="submit" className={`${s.btnPrimary} ${x.tap} ${s.grow}`}><Icon name="cart" /> أضف إلى السلة</button>
            </div>
            {added && (
              <p className={x.added} role="status">
                أضيفت إلى السلة.
                <Link to={nav.href('cart')} go={() => nav.go('cart')} className={x.textLink}>إتمام الطلب <Icon name="arrowL" size={16} /></Link>
              </p>
            )}
          </form>
          <Link className={x.makerChip} to={nav.href('maker', maker.id)} go={() => nav.go('maker', maker.id)}>
            <Monogram maker={maker} />
            <span><b>اقرأ حكاية {maker.shop}</b><small>{maker.line}</small></span>
          </Link>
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
        <Stamp top="ورشة منذ" main={<span className={s.num}>{maker.since}</span>} bottom={maker.city} tone="ink" />
        <div>
          <h1 className={x.h1}>{maker.shop}</h1>
          <p>{maker.name}. {maker.line}</p>
        </div>
      </header>
      <ol className={x.story}>
        {maker.story.map((part) => (
          <li key={part.title}>
            <h2>{part.title}</h2>
            <p>{part.text}</p>
          </li>
        ))}
      </ol>
      <h2 className={x.h2}>من صنع الورشة</h2>
      <ul className={x.grid}>{own.map((p) => <ProductCard key={p.id} p={p} nav={nav} />)}</ul>
    </div>
  );
}

/* ───────── السلة والدفع ───────── */
type Form = { name: string; phone: string; city: string; pay: 'transfer' | 'cod' };
const CITIES = ['الرياض', 'جدة', 'الدمام', 'أبها', 'بريدة', 'الأحساء', 'المدينة المنورة'];

function CartPage({ nav, cart, setCart, orders, onPlace }: {
  nav: Nav;
  cart: CartLine[];
  setCart: (fn: (c: CartLine[]) => CartLine[]) => void;
  orders: Order[];
  onPlace: (next: Order[]) => void;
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
      const base = 4100 + orders.length;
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
          <button type="button" className={`${s.btn} ${x.tap}`} onClick={() => { setCart((c) => [...c, removed]); setRemoved(null); }}>تراجع</button>
        </div>
      )}
      {!groups.length ? (
        <Empty icon="cart" title="السلة فارغة" hint="أضف قطعة من السوق وستظهر هنا مقسّمة حسب الصانع." action={<Link className={s.btnPrimary} to={nav.href('market')} go={() => nav.go('market')}>تصفّح السوق</Link>} />
      ) : (
        <div className={x.checkout}>
          <div className={s.stack}>
            <p>طلبك موزّع على {arCount(groups.length, 'ورشة واحدة', 'ورشتين', 'ورش', 'ورشة')}، ولكل ورشة شحنها وموعدها.</p>
            {groups.map((g) => (
              <section key={g.maker.id} className={x.parcel} aria-label={`طلبية ${g.maker.shop}`}>
                <header className={x.parcelHead}>
                  <Monogram maker={g.maker} />
                  <div className={s.grow}>
                    <h2>{g.maker.shop}</h2>
                    <small>تجهز بحدود {gDate(addDays(todayIso(), g.lead))}</small>
                  </div>
                </header>
                <ul className={x.lines}>
                  {g.lines.map((l) => {
                    const p = findProduct(l.pid)!;
                    return (
                      <li key={l.key}>
                        <ProductArt product={p} />
                        <div className={x.lineBody}>
                          <b>{p.title}</b>
                          <small>{l.note ? `تخصيص: ${l.note}` : 'بدون تخصيص'}</small>
                          <span>{sar(p.price * l.qty)}</span>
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
                      <span>{w === 'courier' ? `توصيل، ${sar(g.maker.ship)}` : `استلام من ${g.maker.city}، مجاناً`}</span>
                    </label>
                  ))}
                </fieldset>
              </section>
            ))}
          </div>

          <form className={x.pay} onSubmit={submit} noValidate>
            <h2>بيانات الطلب</h2>
            <label className={s.field}>
              <span>الاسم</span>
              <input className={s.input} value={form.name} autoComplete="off" aria-invalid={!!errors.name} onChange={(e) => set('name', e.target.value)} />
              {errors.name && <em className={x.error}>{errors.name}</em>}
            </label>
            <label className={s.field}>
              <span>رقم الجوال</span>
              <input className={s.input} dir="ltr" inputMode="numeric" maxLength={10} placeholder="05XXXXXXXX" value={form.phone} aria-invalid={!!errors.phone} onChange={(e) => set('phone', e.target.value)} />
              {errors.phone && <em className={x.error}>{errors.phone}</em>}
            </label>
            <label className={s.field}>
              <span>المدينة</span>
              <select className={s.input} value={form.city} aria-invalid={!!errors.city} onChange={(e) => set('city', e.target.value)}>
                <option value="">اختر المدينة</option>
                {CITIES.map((c) => <option key={c}>{c}</option>)}
              </select>
              {errors.city && <em className={x.error}>{errors.city}</em>}
            </label>
            <label className={s.field}>
              <span>الدفع (تجريبي، لا يُخصم أي مبلغ)</span>
              <select className={s.input} value={form.pay} onChange={(e) => set('pay', e.target.value as Form['pay'])}>
                <option value="transfer">تحويل بعد قبول الصانع</option>
                <option value="cod">عند الاستلام</option>
              </select>
            </label>
            <dl className={x.sum}>
              <div><dt>القطع</dt><dd>{sar(items)}</dd></div>
              {groups.map((g) => <div key={g.maker.id}><dt>شحن {g.maker.shop}</dt><dd>{g.ship ? sar(g.ship) : 'مجاني'}</dd></div>)}
              <div><dt>منها ضريبة 15%</dt><dd>{sar(total - total / 1.15, 2)}</dd></div>
              <div className={x.total}><dt>الإجمالي شامل الضريبة</dt><dd>{sar(total)}</dd></div>
            </dl>
            <button type="submit" className={`${s.btnPrimary} ${x.tap}`} disabled={pending}>{pending ? 'جارٍ إرسال الطلب…' : 'أرسل الطلب إلى الورش'}</button>
          </form>
        </div>
      )}

      <section className={x.mine}>
        <h2 className={x.h2}>طلباتي</h2>
        {!mine.length ? (
          <Empty icon="inbox" title="لا توجد طلبات بعد" hint="بعد إرسال طلبك تتابع هنا حالة كل ورشة." />
        ) : (
          <ul className={x.tickets}>
            {mine.map((o) => (
              <li key={o.id} className={x.ticket}>
                <Stamp top="طلب" main={<span className={s.num}>{o.id.slice(3)}</span>} bottom={STATUS[o.status].label} tone={o.status === 'ready' ? 'ok' : o.status === 'declined' ? 'bad' : undefined} />
                <div className={s.grow}>
                  <b>{findMaker(o.maker)?.shop}</b>
                  <p>{STATUS[o.status].buyer}</p>
                  <small>{o.lines.map((l) => findProduct(l.pid)?.title).join('، ')}</small>
                  {o.status !== 'declined' && <small>الموعد: {gDate(o.due)}. الإجمالي {sar(o.lines.reduce((a, l) => a + l.price * l.qty, o.ship))}</small>}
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
const COLUMNS: { status: Status; title: string; empty: string }[] = [
  { status: 'new', title: 'بانتظار ردك', empty: 'لا توجد طلبات جديدة.' },
  { status: 'accepted', title: 'على طاولة العمل', empty: 'لا شيء قيد الصنع الآن.' },
  { status: 'ready', title: 'جاهزة للتسليم', empty: 'لم تجهز أي طلبية بعد.' },
];

function Studio({ makerId, orders, nav, onStatus }: { makerId: string; orders: Order[]; nav: Nav; onStatus: (id: string, status: Status) => void }) {
  const maker = findMaker(makerId)!;
  const [decline, setDecline] = useState<Order | null>(null);
  const own = orders.filter((o) => o.maker === maker.id);
  const value = (o: Order) => o.lines.reduce((a, l) => a + l.price * l.qty, 0);
  const booked = own.filter((o) => o.status === 'accepted' || o.status === 'ready').reduce((a, o) => a + value(o), 0);
  return (
    <div className={x.wrap}>
      <header className={x.studioHead}>
        <div>
          <h1 className={x.h1}>ورشة {maker.shop}</h1>
          <p>قيمة القطع المقبولة: <b>{sar(booked)}</b> دون الشحن.</p>
        </div>
        <label className={s.field}>
          <span>عرض ورشة</span>
          <select className={s.input} value={maker.id} onChange={(e) => nav.go('studio', e.target.value)}>
            {MAKERS.map((m) => {
              const n = orders.filter((o) => o.maker === m.id && o.status === 'new').length;
              return <option key={m.id} value={m.id}>{m.shop}{n ? ` (${n} جديد)` : ''}</option>;
            })}
          </select>
        </label>
      </header>
      <div className={x.board}>
        {COLUMNS.map((col) => {
          const list = own.filter((o) => o.status === col.status);
          return (
            <section key={col.status} className={x.column} aria-label={col.title}>
              <h2>{col.title} <span className={s.num}>{list.length}</span></h2>
              {!list.length && <p className={x.colEmpty}>{col.empty}</p>}
              <ul>
                {list.map((o) => (
                  <li key={o.id} className={`${x.job} ${s.enter}`}>
                    <div className={s.spread}>
                      <b className={s.num}>{o.id}</b>
                      <small>{o.status === 'ready' ? (o.delivery === 'pickup' ? 'استلام من الورشة' : 'توصيل') : `التسليم ${gDate(o.due)}`}</small>
                    </div>
                    <p>{o.buyer}، {o.city}</p>
                    {o.lines.map((l, i) => (
                      <div key={i} className={x.jobLine}>
                        <span>{findProduct(l.pid)?.title} ({pieces(l.qty)})</span>
                        {l.note && <span className={x.noteTag}><Icon name="edit" size={14} /> {l.note}</span>}
                      </div>
                    ))}
                    <b>{sar(value(o))}</b>
                    {o.status === 'new' && (
                      <div className={s.row}>
                        <button type="button" className={`${s.btnPrimary} ${x.tap} ${s.grow}`} onClick={() => onStatus(o.id, 'accepted')}><Icon name="check" /> اقبل الطلب</button>
                        <button type="button" className={`${s.btnDanger} ${x.tap}`} onClick={() => setDecline(o)}>اعتذر</button>
                      </div>
                    )}
                    {o.status === 'accepted' && (
                      <button type="button" className={`${s.btnPrimary} ${x.tap}`} onClick={() => onStatus(o.id, 'ready')}><Icon name="gift" /> علّمه جاهزاً</button>
                    )}
                    {o.status === 'ready' && <Stamp top="طلبية" main="جاهزة" bottom={maker.city} tone="ok" />}
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
      {decline && (
        <Dialog title="الاعتذار عن الطلب" onClose={() => setDecline(null)}>
          <p>سيظهر للمشتري أنك اعتذرت عن الطلب <span className={s.num}>{decline.id}</span>، ولا يمكن إعادته إلى القائمة.</p>
          <div className={s.row}>
            <button type="button" className={`${s.btnDanger} ${x.tap}`} onClick={() => { onStatus(decline.id, 'declined'); setDecline(null); }}>أكد الاعتذار</button>
            <button type="button" className={`${s.btn} ${x.tap}`} onClick={() => setDecline(null)}>إبقاء الطلب</button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

const TITLES: Record<Page, string> = { market: 'السوق', product: 'القطعة', maker: 'حكاية الصانع', cart: 'السلة', studio: 'ورشة الصانع' };

export default function Hirfa() {
  const { page, param, go, href } = useRoute('hirfa', PAGES, PAGES[0]);
  const nav: Nav = { go, href };
  const [cart, setCart] = usePersisted<CartLine[]>('hirfa:cart', []);
  const [orders, setOrders] = usePersisted<Order[]>('hirfa:orders', seedOrders);
  const [toast, show] = useToast();
  useTitle(`${TITLES[page]} — حرفة`);
  const count = cart.reduce((a, l) => a + l.qty, 0);
  const fresh = orders.filter((o) => o.status === 'new').length;
  const product = findProduct(param);
  const maker = findMaker(param);
  const studioId = param || MAKERS[0].id;

  const setStatus = (id: string, status: Status) => {
    setOrders((all) => all.map((o) => (o.id === id ? { ...o, status, due: status === 'accepted' ? addDays(todayIso(), Math.max(...o.lines.map((l) => findProduct(l.pid)?.lead ?? 1))) : o.due } : o)));
    show(status === 'accepted' ? 'قبلت الطلب وانتقل إلى طاولة العمل' : status === 'ready' ? 'علّمت الطلب جاهزاً' : 'أُبلغ المشتري باعتذارك');
  };

  const links: { id: Page; label: string; count: number }[] = [
    { id: 'market', label: 'السوق', count: 0 },
    { id: 'cart', label: 'السلة وطلباتي', count },
    { id: 'studio', label: 'ورشة الصانع', count: fresh },
  ];

  return (
    <div className={x.theme}>
      <header className={x.top}>
        <Link className={x.brand} to={href('market')} go={() => go('market')}>
          <span aria-hidden="true">ح</span> حرفة
        </Link>
        <nav aria-label="أقسام الموقع" className={x.nav}>
          {links.map((l) => (
            <Link key={l.id} to={href(l.id)} go={() => go(l.id)} current={page === l.id} className={x.navLink}>
              {l.label}
              {l.count > 0 && <span className={x.count}>{l.count}</span>}
            </Link>
          ))}
        </nav>
      </header>
      <main key={page === 'studio' ? page : `${page}/${param}`} className={x.main}>
        {page === 'market' && <Market nav={nav} />}
        {page === 'product' && (product ? <ProductPage product={product} nav={nav} onAdd={(line) => { setCart((c) => [...c, line]); show('أضيفت القطعة إلى السلة'); }} /> : <NotFound nav={nav} text="هذه القطعة لم تعد معروضة" />)}
        {page === 'maker' && (maker ? <MakerPage maker={maker} nav={nav} /> : <NotFound nav={nav} text="لم نجد هذه الورشة" />)}
        {page === 'cart' && (
          <CartPage nav={nav} cart={cart} setCart={setCart} orders={orders} onPlace={(next) => { setOrders((all) => [...next, ...all]); setCart([]); show('وصل طلبك إلى الورش'); }} />
        )}
        {page === 'studio' && (findMaker(studioId) ? <Studio makerId={studioId} orders={orders} nav={nav} onStatus={setStatus} /> : <NotFound nav={nav} text="لم نجد هذه الورشة" />)}
      </main>
      <footer className={x.footer}>حرفة نموذج تصوّري. الورش والأسماء والأسعار خيالية.</footer>
      <Toast toast={toast} />
    </div>
  );
}
