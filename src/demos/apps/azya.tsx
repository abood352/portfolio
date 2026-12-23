import '@fontsource/readex-pro/300.css';
import '@fontsource/readex-pro/400.css';
import '@fontsource/readex-pro/600.css';
import '@fontsource/el-messiri/700.css';
import { useState, type FormEvent, type ReactNode } from 'react';
import { arCount, gDate, hijri, sar, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, s, Toast } from '../ui';
import x from './azya.module.css';

const pages = ['home', 'piece', 'saved', 'bag', 'checkout'] as const;
type Page = (typeof pages)[number];
type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;
interface Nav {
  go: Go;
  href: Href;
}

type Shape = 'coat' | 'dress' | 'shirt' | 'trousers' | 'abaya' | 'knit' | 'jacket' | 'skirt';
type Size = 'S' | 'M' | 'L' | 'XL';
type Cat = 'outer' | 'dresses' | 'tops' | 'bottoms';
const SIZES: Size[] = ['S', 'M', 'L', 'XL'];

interface Color {
  id: string;
  name: string;
  hex: string;
}
interface Product {
  id: string;
  name: string;
  shape: Shape;
  cat: Cat;
  price: number;
  backdrop: string;
  colors: Color[];
  soldOut: Size[];
  fabric: string;
  note: string;
}

const C = {
  ink: { id: 'ink', name: 'أسود فحمي', hex: '#232323' },
  sand: { id: 'sand', name: 'رملي', hex: '#c9a27e' },
  olive: { id: 'olive', name: 'زيتوني', hex: '#6b6b45' },
  clay: { id: 'clay', name: 'طيني', hex: '#8d4f3c' },
  sky: { id: 'sky', name: 'سماوي هادئ', hex: '#8fa9bb' },
  plum: { id: 'plum', name: 'برقوقي', hex: '#56304a' },
  ivory: { id: 'ivory', name: 'عاجي', hex: '#efe7d8' },
  navy: { id: 'navy', name: 'كحلي', hex: '#25324d' },
};

const PRODUCTS: Product[] = [
  { id: 'coat-sahra', name: 'معطف صحراء الطويل', shape: 'coat', cat: 'outer', price: 890, backdrop: '#d9d4cc', colors: [C.sand, C.ink, C.olive], soldOut: [], fabric: 'صوف مخلوط بوزن متوسط، مبطن بالكامل', note: 'كتف منسدل وحزام يربط من الأمام، يلبس مفتوحا فوق أي طبقة.' },
  { id: 'abaya-najd', name: 'عباءة نجد المنسدلة', shape: 'abaya', cat: 'outer', price: 640, backdrop: '#c8b8a6', colors: [C.ink, C.navy, C.plum], soldOut: ['XL'], fabric: 'كريب ناعم مقاوم للتجعد', note: 'قصة واسعة بأكمام تنفتح عند المعصم وخط طولي واحد.' },
  { id: 'dress-ward', name: 'فستان ورد المسائي', shape: 'dress', cat: 'dresses', price: 720, backdrop: '#e4dedb', colors: [C.plum, C.clay, C.ivory], soldOut: ['S'], fabric: 'ساتان مطفي', note: 'خصر مرتفع وتنورة تتسع تدريجيا حتى الكاحل.' },
  { id: 'shirt-nada', name: 'قميص ندى القطني', shape: 'shirt', cat: 'tops', price: 260, backdrop: '#cdd3d6', colors: [C.ivory, C.sky, C.ink], soldOut: [], fabric: 'قطن طويل التيلة', note: 'ياقة صغيرة وأزرار مخفية، يدخل في البنطال أو يترك حرا.' },
  { id: 'trousers-darb', name: 'بنطال درب الواسع', shape: 'trousers', cat: 'bottoms', price: 340, backdrop: '#d6cfc2', colors: [C.olive, C.ink, C.sand], soldOut: [], fabric: 'كتان مغسول', note: 'خصر عال بكسرتين أماميتين وساق مستقيمة واسعة.' },
  { id: 'knit-dafa', name: 'كنزة دفا المحبوكة', shape: 'knit', cat: 'tops', price: 310, backdrop: '#dcc9b6', colors: [C.clay, C.ivory, C.navy], soldOut: ['M'], fabric: 'قطن وصوف بحياكة عريضة', note: 'ياقة دائرية وأطراف مضلعة تحفظ شكلها.' },
  { id: 'jacket-hijaz', name: 'سترة حجاز المفصلة', shape: 'jacket', cat: 'outer', price: 560, backdrop: '#bfc4bb', colors: [C.navy, C.sand, C.ink], soldOut: [], fabric: 'قطن تويل متين', note: 'صدر بزرين وجيوب خارجية، بطول يقف عند الورك.' },
  { id: 'skirt-reem', name: 'تنورة ريم الطويلة', shape: 'skirt', cat: 'bottoms', price: 290, backdrop: '#e1d6d3', colors: [C.sky, C.plum, C.ink], soldOut: ['L'], fabric: 'فسكوز انسيابي', note: 'طيات دقيقة تتحرك مع المشي وخصر مرن من الخلف.' },
];
const byId = (id: string) => PRODUCTS.find((p) => p.id === id);
const colorOf = (p: Product, id: string) => p.colors.find((c) => c.id === id) ?? p.colors[0];
const CATS: { id: Cat | 'all'; label: string }[] = [
  { id: 'all', label: 'كل القطع' },
  { id: 'outer', label: 'طبقات خارجية' },
  { id: 'dresses', label: 'فساتين' },
  { id: 'tops', label: 'قمصان وكنزات' },
  { id: 'bottoms', label: 'بناطيل وتنانير' },
];

type Fit = 'snug' | 'regular' | 'loose';
const FITS: { id: Fit; label: string }[] = [
  { id: 'snug', label: 'محددة' },
  { id: 'regular', label: 'معتدلة' },
  { id: 'loose', label: 'واسعة' },
];
interface Measure {
  height: number;
  weight: number;
  fit: Fit;
}
/** تقدير مبسط للمقاس من الطول والوزن وتفضيل القصة */
function recommend(m: Measure): Size {
  const score = (m.weight - 56) / 13 + (m.height - 164) / 28 + (m.fit === 'snug' ? -0.45 : m.fit === 'loose' ? 0.55 : 0);
  return SIZES[Math.max(0, Math.min(3, Math.round(score)))];
}

interface Line {
  key: string;
  pid: string;
  color: string;
  size: Size;
  qty: number;
}
type Ship = 'standard' | 'express' | 'pickup';
type Pay = 'delivery' | 'transfer' | 'store';
const SHIPS: { id: Ship; label: string; hint: string; days: number }[] = [
  { id: 'standard', label: 'توصيل عادي', hint: 'مجاني للطلبات من 600 ر.س', days: 4 },
  { id: 'express', label: 'توصيل سريع', hint: 'خلال يوم عمل', days: 1 },
  { id: 'pickup', label: 'استلام من المعرض', hint: 'حي الروضة، جدة', days: 2 },
];
const PAYS: { id: Pay; label: string; hint: string }[] = [
  { id: 'delivery', label: 'الدفع عند الاستلام', hint: 'نقدا أو بالبطاقة لدى المندوب' },
  { id: 'transfer', label: 'تحويل بنكي', hint: 'تظهر تفاصيل تجريبية بعد التأكيد' },
  { id: 'store', label: 'الدفع في المعرض', hint: 'متاح مع الاستلام من المعرض فقط' },
];
const shipCost = (ship: Ship, sub: number) => (ship === 'express' ? 45 : ship === 'standard' && sub < 600 ? 25 : 0);
const subtotal = (lines: Line[]) => lines.reduce((a, l) => a + (byId(l.pid)?.price ?? 0) * l.qty, 0);

interface Details {
  name: string;
  phone: string;
  city: string;
  address: string;
}
interface Order {
  id: string;
  date: string;
  eta: string;
  lines: Line[];
  total: number;
  ship: Ship;
  pay: Pay;
  details: Details;
  cancelled?: boolean;
}
const SEED_ORDERS = (): Order[] => [
  {
    id: 'AZ-4172',
    date: addDays(todayIso(), -12),
    eta: addDays(todayIso(), -8),
    lines: [{ key: 'seed', pid: 'shirt-nada', color: 'sky', size: 'M', qty: 1 }],
    total: 285,
    ship: 'standard',
    pay: 'delivery',
    details: { name: 'ريم العتيبي', phone: '0551234567', city: 'الرياض', address: 'حي الياسمين، شارع 14' },
  },
];

/* ───────── رسم القطع ───────── */
const BODY: Record<Shape, string[]> = {
  coat: ['M72 52 L88 44 Q100 58 112 44 L128 52 L152 66 L170 162 L150 168 L138 106 L148 250 L52 250 L62 106 L50 168 L30 162 L48 66 Z'],
  abaya: ['M76 48 Q100 62 124 48 L146 62 L188 160 L152 174 L134 110 L160 264 L40 264 L66 110 L48 174 L12 160 L54 62 Z'],
  dress: ['M80 50 Q100 72 120 50 L134 58 L142 92 L130 98 L122 82 L120 124 L162 260 Q100 274 38 260 L80 124 L78 82 L70 98 L58 92 L66 58 Z'],
  shirt: ['M74 56 L90 48 L100 62 L110 48 L126 56 L150 68 L168 150 L148 156 L134 102 L136 200 Q100 210 64 200 L66 102 L52 156 L32 150 L50 68 Z'],
  trousers: ['M70 52 L130 52 L150 262 L112 262 L100 116 L88 262 L50 262 Z'],
  knit: ['M76 58 Q100 76 124 58 L152 68 L176 176 L154 182 L136 114 L136 196 L64 196 L64 114 L46 182 L24 176 L48 68 Z'],
  jacket: ['M76 52 L90 46 L100 112 L110 46 L124 52 L150 66 L166 182 L146 186 L134 108 L138 204 L62 204 L66 108 L54 186 L34 182 L50 66 Z'],
  skirt: ['M76 62 L124 62 L160 256 Q100 272 40 256 Z'],
};
const DETAIL: Record<Shape, string> = {
  coat: 'M88 44 L100 118 L112 44 M100 118 L100 250 M62 136 L138 136 M100 136 L92 166 M100 136 L108 166',
  abaya: 'M100 58 L100 264 M54 62 L66 110 M146 62 L134 110',
  dress: 'M80 124 Q100 132 120 124 M90 132 L74 262 M110 132 L126 262 M100 132 L100 268',
  shirt: 'M100 62 L100 206 M100 84 h0.1 M100 108 h0.1 M100 132 h0.1 M100 156 h0.1 M112 96 h16',
  trousers: 'M70 64 L130 64 M100 64 L100 116 M84 66 L70 260 M116 66 L130 260',
  knit: 'M76 58 Q100 86 124 58 M64 184 L136 184 M76 184 v12 M88 184 v12 M100 184 v12 M112 184 v12 M124 184 v12',
  jacket: 'M100 112 L100 204 M100 126 h0.1 M100 150 h0.1 M72 164 h22 M106 164 h22',
  skirt: 'M76 74 L124 74 M88 74 L68 260 M100 74 L100 264 M112 74 L132 260',
};

function Garment({ product, color, label, crop }: { product: Product; color: string; label?: string; crop?: boolean }) {
  const fill = colorOf(product, color).hex;
  return (
    <svg className={x.garment} viewBox={crop ? '40 30 120 150' : '0 0 200 290'} preserveAspectRatio="xMidYMid meet" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <ellipse cx="100" cy="274" rx="66" ry="5" fill="#000" opacity="0.12" />
      <path d="M100 30 q0-10 8-10 q8 2 3 9 l-11 8 M100 37 L68 52 M100 37 L132 52" fill="none" stroke="#1c1c1c" strokeWidth="1.4" />
      {BODY[product.shape].map((d) => (
        <path key={d} className={x.cloth} d={d} style={{ fill }} stroke="#000" strokeOpacity="0.3" strokeWidth="1" strokeLinejoin="round" />
      ))}
      <path d={DETAIL[product.shape]} fill="none" stroke={color === 'ink' || color === 'navy' || color === 'plum' ? '#fff' : '#000'} strokeOpacity="0.38" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

/* ───────── مكونات مشتركة ───────── */
function Heart({ on, name, onToggle }: { on: boolean; name: string; onToggle: () => void }) {
  return (
    <button type="button" className={`${x.heart} ${on ? x.heartOn : ''}`} aria-pressed={on} aria-label={on ? `إزالة ${name} من المحفوظات` : `حفظ ${name}`} onClick={onToggle}>
      <Icon name="heart" size={20} />
    </button>
  );
}

function Missing({ text, nav }: { text: string; nav: Nav }) {
  return (
    <div className={x.blank}>
      <h1>{text}</h1>
      <Link to={nav.href('home')} go={() => nav.go('home')} className={x.solid}>
        العودة إلى المجموعة
      </Link>
    </div>
  );
}

function Piece({ p, nav, saved, onSave, className }: { p: Product; nav: Nav; saved: boolean; onSave: () => void; className?: string }) {
  return (
    <article className={`${x.piece} ${className ?? ''}`}>
      <div className={x.plate} style={{ background: p.backdrop }}>
        <Link to={nav.href('piece', p.id)} go={() => nav.go('piece', p.id)} className={x.plateLink}>
          <Garment product={p} color={p.colors[0].id} label={`${p.name}، عرض التفاصيل`} />
        </Link>
        <Heart on={saved} name={p.name} onToggle={onSave} />
      </div>
      <h3>{p.name}</h3>
      <div className={x.meta}>
        <span>{sar(p.price)}</span>
        <span className={x.dots} role="img" aria-label={`الألوان: ${p.colors.map((c) => c.name).join('، ')}`}>
          {p.colors.map((c) => (
            <i key={c.id} style={{ background: c.hex }} />
          ))}
        </span>
      </div>
    </article>
  );
}

/* ───────── الصفحة الرئيسية ───────── */
function Home({ nav, saved, toggle }: { nav: Nav; saved: string[]; toggle: (id: string) => void }) {
  const [cat, setCat] = useState<Cat | 'all'>('all');
  const [q, setQ] = useState('');
  const list = PRODUCTS.filter((p) => (cat === 'all' || p.cat === cat) && `${p.name} ${p.fabric}`.includes(q.trim()));
  const [lead, second] = [PRODUCTS[0], PRODUCTS[2]];
  return (
    <>
      <section className={x.spread}>
        <Link to={nav.href('piece', lead.id)} go={() => nav.go('piece', lead.id)} className={x.leadPlate}>
          <Garment product={lead} color="sand" label={`${lead.name}، عرض التفاصيل`} />
        </Link>
        <div className={x.headline}>
          <h1>طبقات لشتاء لا يستعجل</h1>
          <p>مجموعة قصيرة من ثماني قطع، تُلبس معا أو وحدها. قصات هادئة وأقمشة تتحمل يوما طويلا بين المكتب والمساء.</p>
          <a className={x.solid} href="#azya-collection" onClick={(e) => { e.preventDefault(); document.getElementById('azya-collection')?.scrollIntoView(); }}>
            تصفح المجموعة
          </a>
        </div>
        <figure className={x.sidePlate}>
          <Link to={nav.href('piece', second.id)} go={() => nav.go('piece', second.id)} className={x.sideLink}>
            <Garment product={second} color="plum" label={`${second.name}، عرض التفاصيل`} />
          </Link>
          <figcaption>
            <strong>{second.name}</strong>
            <span>{sar(second.price)}</span>
          </figcaption>
        </figure>
        <span className={x.masthead} aria-hidden="true">
          أزياء
        </span>
      </section>

      <section id="azya-collection" className={x.collection}>
        <div className={x.collHead}>
          <h2>المجموعة كاملة</h2>
          <label className={x.search}>
            <Icon name="search" />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث بالاسم أو القماش" aria-label="ابحث في المجموعة" />
          </label>
        </div>
        <div className={x.chips} role="group" aria-label="تصفية حسب النوع">
          {CATS.map((c) => (
            <button type="button" key={c.id} aria-pressed={cat === c.id} onClick={() => setCat(c.id)}>
              {c.label}
            </button>
          ))}
        </div>
        {list.length ? (
          <div className={x.mosaic}>
            {list.map((p) => (
              <Piece key={p.id} p={p} nav={nav} saved={saved.includes(p.id)} onSave={() => toggle(p.id)} />
            ))}
          </div>
        ) : (
          <div className={x.blank}>
            <p>لا توجد قطعة تطابق بحثك في هذا القسم.</p>
            <button type="button" className={x.ghost} onClick={() => { setQ(''); setCat('all'); }}>
              مسح البحث
            </button>
          </div>
        )}
      </section>
    </>
  );
}

/* ───────── حاسبة المقاس ───────── */
function SizeFinder({ initial, onDone, onClose }: { initial: Measure | null; onDone: (m: Measure) => void; onClose: () => void }) {
  const [height, setHeight] = useState(initial ? String(initial.height) : '');
  const [weight, setWeight] = useState(initial ? String(initial.weight) : '');
  const [fit, setFit] = useState<Fit>(initial?.fit ?? 'regular');
  const [tried, setTried] = useState(false);
  const h = Number(height);
  const w = Number(weight);
  const hErr = h >= 140 && h <= 210 ? '' : 'أدخل طولا بين 140 و210 سم';
  const wErr = w >= 40 && w <= 150 ? '' : 'أدخل وزنا بين 40 و150 كجم';
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!hErr && !wErr) onDone({ height: h, weight: w, fit });
  };
  return (
    <Dialog title="اعرف مقاسك" onClose={onClose}>
      <form onSubmit={submit} className={x.finder} noValidate>
        <label className={s.field}>
          <span>الطول بالسنتيمتر</span>
          <input className={s.input} inputMode="numeric" value={height} onChange={(e) => setHeight(e.target.value)} aria-invalid={tried && !!hErr} />
          {tried && hErr && <em className={x.err}>{hErr}</em>}
        </label>
        <label className={s.field}>
          <span>الوزن بالكيلوغرام</span>
          <input className={s.input} inputMode="numeric" value={weight} onChange={(e) => setWeight(e.target.value)} aria-invalid={tried && !!wErr} />
          {tried && wErr && <em className={x.err}>{wErr}</em>}
        </label>
        <div className={x.chips} role="group" aria-label="القصة المفضلة">
          {FITS.map((f) => (
            <button type="button" key={f.id} aria-pressed={fit === f.id} onClick={() => setFit(f.id)}>
              {f.label}
            </button>
          ))}
        </div>
        <p className={x.hint}>النتيجة تقدير إرشادي يحفظ في متصفحك ويطبق على كل القطع.</p>
        <div className={x.actions}>
          <button type="submit" className={x.solid}>
            احسب مقاسي
          </button>
          <button type="button" className={x.ghost} onClick={onClose}>
            إلغاء
          </button>
        </div>
      </form>
    </Dialog>
  );
}

/* ───────── صفحة القطعة ───────── */
function ProductPage({ p, nav, saved, toggle, measure, setMeasure, add }: { p: Product; nav: Nav; saved: string[]; toggle: (id: string) => void; measure: Measure | null; setMeasure: (m: Measure) => void; add: (pid: string, color: string, size: Size) => void }) {
  const [color, setColor] = useState(p.colors[0].id);
  const rec = measure ? recommend(measure) : null;
  const [size, setSize] = useState<Size | null>(rec && !p.soldOut.includes(rec) ? rec : null);
  const [error, setError] = useState(false);
  const [finder, setFinder] = useState(false);
  const [close, setClose] = useState(false);
  const related = PRODUCTS.filter((o) => o.id !== p.id && o.cat !== p.cat).slice(0, 3);

  const done = (m: Measure) => {
    setMeasure(m);
    const r = recommend(m);
    setSize(p.soldOut.includes(r) ? null : r);
    setError(false);
    setFinder(false);
  };

  return (
    <>
      <div className={x.product}>
        <div className={x.stage} style={{ background: p.backdrop }}>
          <div key={`${color}-${close}`} className={x.swap}>
            <Garment product={p} color={color} crop={close} label={`${p.name} باللون ${colorOf(p, color).name}`} />
          </div>
          <button type="button" className={x.zoom} aria-pressed={close} onClick={() => setClose(!close)}>
            <Icon name="search" />
            تقريب التفاصيل
          </button>
        </div>
        <div className={x.info}>
          <h1>{p.name}</h1>
          <p className={x.price}>
            {sar(p.price)} <small>شامل ضريبة القيمة المضافة 15%</small>
          </p>
          <p>{p.note}</p>
          <p className={x.hint}>{p.fabric}</p>

          <fieldset className={x.group}>
            <legend>اللون: {colorOf(p, color).name}</legend>
            <div className={x.swatches}>
              {p.colors.map((c) => (
                <button type="button" key={c.id} aria-pressed={color === c.id} aria-label={c.name} onClick={() => setColor(c.id)}>
                  <i style={{ background: c.hex }} />
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className={x.group}>
            <legend>المقاس</legend>
            <div className={x.sizes}>
              {SIZES.map((z) => (
                <button type="button" key={z} disabled={p.soldOut.includes(z)} aria-pressed={size === z} aria-label={`${z}${p.soldOut.includes(z) ? ' غير متوفر' : ''}${rec === z ? ' المقترح لك' : ''}`} onClick={() => { setSize(z); setError(false); }}>
                  {z}
                  {rec === z && <small>يناسبك</small>}
                </button>
              ))}
            </div>
            {error && (
              <em className={x.err} role="alert">
                اختر المقاس قبل الإضافة إلى الحقيبة.
              </em>
            )}
            {rec && p.soldOut.includes(rec) && <em className={x.err}>مقاسك المقترح {rec} نفد من هذه القطعة.</em>}
            <button type="button" className={x.textBtn} onClick={() => setFinder(true)}>
              <Icon name="ruler" />
              {measure ? `مقاسك المقترح ${rec}، تعديل القياسات` : 'لا تعرف مقاسك؟ احسبه'}
            </button>
          </fieldset>

          <div className={x.actions}>
            <button type="button" className={x.solid} onClick={() => (size ? add(p.id, color, size) : setError(true))}>
              <Icon name="bag" />
              أضف إلى الحقيبة
            </button>
            <Heart on={saved.includes(p.id)} name={p.name} onToggle={() => toggle(p.id)} />
          </div>
        </div>
      </div>
      <section className={x.collection}>
        <h2>تُلبس معها</h2>
        <div className={x.row3}>
          {related.map((o) => (
            <Piece key={o.id} p={o} nav={nav} saved={saved.includes(o.id)} onSave={() => toggle(o.id)} />
          ))}
        </div>
      </section>
      {finder && <SizeFinder initial={measure} onDone={done} onClose={() => setFinder(false)} />}
    </>
  );
}

/* ───────── المحفوظات ───────── */
function Saved({ nav, saved, toggle }: { nav: Nav; saved: string[]; toggle: (id: string) => void }) {
  const list = PRODUCTS.filter((p) => saved.includes(p.id));
  return (
    <section className={x.collection}>
      <h1>محفوظاتك</h1>
      {list.length ? (
        <>
          <p className={x.hint}>{arCount(list.length, 'قطعة واحدة', 'قطعتان', 'قطع', 'قطعة')} بانتظار قرارك.</p>
          <div className={x.row3}>
            {list.map((p) => (
              <Piece key={p.id} p={p} nav={nav} saved onSave={() => toggle(p.id)} />
            ))}
          </div>
        </>
      ) : (
        <div className={x.blank}>
          <p>لم تحفظ أي قطعة بعد. اضغط علامة القلب على ما يعجبك.</p>
          <Link to={nav.href('home')} go={() => nav.go('home')} className={x.solid}>
            تصفح المجموعة
          </Link>
        </div>
      )}
    </section>
  );
}

/* ───────── الحقيبة ───────── */
function LineRow({ l, children }: { l: Line; children?: ReactNode }) {
  const p = byId(l.pid);
  if (!p) return null;
  return (
    <li className={x.line}>
      <div className={x.thumb} style={{ background: p.backdrop }}>
        <Garment product={p} color={l.color} />
      </div>
      <div className={x.lineText}>
        <strong>{p.name}</strong>
        <span className={x.hint}>
          {colorOf(p, l.color).name}، مقاس {l.size}
          {!children && `، الكمية ${l.qty}`}
        </span>
        {children}
      </div>
      <span className={x.linePrice}>{sar(p.price * l.qty)}</span>
    </li>
  );
}

function Bag({ nav, cart, setCart, orders, cancel }: { nav: Nav; cart: Line[]; setCart: (f: (c: Line[]) => Line[]) => void; orders: Order[]; cancel: (id: string) => void }) {
  const [removed, setRemoved] = useState<Line | null>(null);
  const [ask, setAsk] = useState<string | null>(null);
  const sub = subtotal(cart);
  const bump = (key: string, d: number) => setCart((c) => c.map((l) => (l.key === key ? { ...l, qty: Math.max(1, Math.min(5, l.qty + d)) } : l)));
  return (
    <section className={x.collection}>
      <h1>حقيبتك</h1>
      {removed && (
        <p className={x.undo} role="status">
          أزيلت {byId(removed.pid)?.name}.
          <button type="button" className={x.textBtn} onClick={() => { setCart((c) => [...c, removed]); setRemoved(null); }}>
            تراجع
          </button>
        </p>
      )}
      {cart.length ? (
        <div className={x.split}>
          <ul className={x.lines}>
            {cart.map((l) => (
              <LineRow key={l.key} l={l}>
                <div className={x.qty}>
                  <button type="button" aria-label="إنقاص الكمية" disabled={l.qty <= 1} onClick={() => bump(l.key, -1)}>
                    <Icon name="minus" />
                  </button>
                  <span className={s.num}>{l.qty}</span>
                  <button type="button" aria-label="زيادة الكمية" disabled={l.qty >= 5} onClick={() => bump(l.key, 1)}>
                    <Icon name="plus" />
                  </button>
                  <button type="button" className={x.textBtn} onClick={() => { setRemoved(l); setCart((c) => c.filter((o) => o.key !== l.key)); }}>
                    إزالة
                  </button>
                </div>
              </LineRow>
            ))}
          </ul>
          <aside className={x.summary}>
            <h2>المجموع</h2>
            <p className={x.total}>{sar(sub)}</p>
            <p className={x.hint}>{sub >= 600 ? 'طلبك يستحق التوصيل العادي المجاني.' : `أضف بقيمة ${sar(600 - sub)} للحصول على توصيل مجاني.`}</p>
            <Link to={nav.href('checkout')} go={() => nav.go('checkout')} className={x.solid}>
              إتمام الطلب
            </Link>
          </aside>
        </div>
      ) : (
        <div className={x.blank}>
          <p>الحقيبة فارغة.</p>
          <Link to={nav.href('home')} go={() => nav.go('home')} className={x.solid}>
            تصفح المجموعة
          </Link>
        </div>
      )}

      <h2 className={x.ordersTitle}>طلباتك السابقة</h2>
      {orders.length ? (
        <ul className={x.orders}>
          {orders.map((o) => (
            <li key={o.id}>
              <Link to={nav.href('checkout', o.id)} go={() => nav.go('checkout', o.id)} className={x.orderLink}>
                <strong>طلب {o.id}</strong>
                <span>{gDate(o.date)}</span>
                <span>{sar(o.total)}</span>
                <span className={o.cancelled ? x.err : x.ok}>{o.cancelled ? 'ملغى' : o.eta <= todayIso() ? 'تم التسليم' : 'قيد التجهيز'}</span>
              </Link>
              {!o.cancelled && o.eta > todayIso() && (
                <button type="button" className={x.textBtn} onClick={() => setAsk(o.id)}>
                  إلغاء الطلب
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className={x.hint}>لا توجد طلبات بعد.</p>
      )}
      {ask && (
        <Dialog title="إلغاء الطلب" onClose={() => setAsk(null)}>
          <p>سيلغى الطلب {ask} ولا يمكن استعادته.</p>
          <div className={x.actions}>
            <button type="button" className={x.solid} onClick={() => { cancel(ask); setAsk(null); }}>
              تأكيد الإلغاء
            </button>
            <button type="button" className={x.ghost} onClick={() => setAsk(null)}>
              الإبقاء على الطلب
            </button>
          </div>
        </Dialog>
      )}
    </section>
  );
}

/* ───────── إتمام الطلب ───────── */
const STEPS = ['العنوان', 'التوصيل', 'الدفع والمراجعة'];
const EMPTY_DETAILS: Details = { name: '', phone: '', city: '', address: '' };

function check(d: Details): Partial<Details> {
  const e: Partial<Details> = {};
  if (d.name.trim().length < 3) e.name = 'اكتب الاسم الكامل';
  if (!/^05\d{8}$/.test(d.phone.trim())) e.phone = 'رقم الجوال يبدأ بـ 05 ويتكون من 10 أرقام';
  if (!d.city) e.city = 'اختر المدينة';
  if (d.address.trim().length < 8) e.address = 'اكتب الحي والشارع';
  return e;
}

function Checkout({ nav, cart, place }: { nav: Nav; cart: Line[]; place: (o: Omit<Order, 'id' | 'date'>) => string }) {
  const [step, setStep] = useState(0);
  const [details, setDetails] = usePersisted<Details>('azya:details', EMPTY_DETAILS);
  const [ship, setShip] = useState<Ship>('standard');
  const [pay, setPay] = useState<Pay>('delivery');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const errors: Partial<Details> = tried ? check(details) : {};
  const sub = subtotal(cart);
  const cost = shipCost(ship, sub);
  const total = sub + cost;
  const eta = addDays(todayIso(), SHIPS.find((o) => o.id === ship)?.days ?? 4);
  const set = (k: keyof Details, v: string) => setDetails((d) => ({ ...d, [k]: v }));

  if (!cart.length) return <Missing text="لا توجد قطع لإتمام طلبها" nav={nav} />;

  const next = (e: FormEvent) => {
    e.preventDefault();
    if (step === 0) {
      setTried(true);
      if (Object.keys(check(details)).length) return;
    }
    if (step < 2) return setStep(step + 1);
    run(() => nav.go('checkout', place({ lines: cart, total, ship, pay, details, eta })), 900);
  };

  const field = (k: 'name' | 'phone' | 'address', label: string, mode: 'text' | 'tel') => (
    <label className={s.field}>
      <span>{label}</span>
      <input className={s.input} type={mode} value={details[k]} onChange={(e) => set(k, e.target.value)} aria-invalid={!!errors[k]} />
      {errors[k] && <em className={x.err}>{errors[k]}</em>}
    </label>
  );

  return (
    <section className={x.collection}>
      <h1>إتمام الطلب</h1>
      <ol className={x.steps}>
        {STEPS.map((t, i) => (
          <li key={t} aria-current={i === step ? 'step' : undefined} className={i < step ? x.stepDone : ''}>
            <span>{i < step ? <Icon name="check" /> : i + 1}</span>
            {t}
          </li>
        ))}
      </ol>
      <div className={x.split}>
        <form onSubmit={next} className={x.form} noValidate>
          {step === 0 && (
            <>
              {field('name', 'الاسم الكامل', 'text')}
              {field('phone', 'رقم الجوال', 'tel')}
              <label className={s.field}>
                <span>المدينة</span>
                <select className={s.input} value={details.city} onChange={(e) => set('city', e.target.value)} aria-invalid={!!errors.city}>
                  <option value="">اختر</option>
                  {['الرياض', 'جدة', 'الدمام', 'أبها', 'تبوك'].map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
                {errors.city && <em className={x.err}>{errors.city}</em>}
              </label>
              {field('address', 'الحي والشارع', 'text')}
            </>
          )}
          {step === 1 &&
            SHIPS.map((o) => (
              <label key={o.id} className={x.option}>
                <input type="radio" name="ship" checked={ship === o.id} onChange={() => { setShip(o.id); if (o.id !== 'pickup' && pay === 'store') setPay('delivery'); }} />
                <span>
                  <strong>{o.label}</strong>
                  <small>{o.hint}، متوقع {gDate(addDays(todayIso(), o.days))}</small>
                </span>
                <b>{shipCost(o.id, sub) ? sar(shipCost(o.id, sub)) : 'مجاني'}</b>
              </label>
            ))}
          {step === 2 && (
            <>
              {PAYS.map((o) => (
                <label key={o.id} className={x.option}>
                  <input type="radio" name="pay" checked={pay === o.id} disabled={o.id === 'store' && ship !== 'pickup'} onChange={() => setPay(o.id)} />
                  <span>
                    <strong>{o.label}</strong>
                    <small>{o.hint}</small>
                  </span>
                </label>
              ))}
              <p className={x.review}>
                إلى {details.name}، {details.city}، {details.address}. الجوال <span className={s.num}>{details.phone}</span>.
              </p>
              <p className={x.hint}>هذا متجر تجريبي، لا يحصّل أي مبلغ ولا يطلب بيانات بطاقة.</p>
            </>
          )}
          <div className={x.actions}>
            <button type="submit" className={x.solid} disabled={pending}>
              {step < 2 ? 'متابعة' : pending ? 'جار تأكيد الطلب' : `تأكيد الطلب ${sar(total)}`}
            </button>
            {step > 0 && (
              <button type="button" className={x.ghost} disabled={pending} onClick={() => setStep(step - 1)}>
                رجوع
              </button>
            )}
          </div>
        </form>
        <aside className={x.summary}>
          <h2>طلبك</h2>
          <ul className={x.lines}>
            {cart.map((l) => (
              <LineRow key={l.key} l={l} />
            ))}
          </ul>
          <dl className={x.sums}>
            <div><dt>القطع</dt><dd>{sar(sub)}</dd></div>
            <div><dt>التوصيل</dt><dd>{cost ? sar(cost) : 'مجاني'}</dd></div>
            <div><dt>منها ضريبة 15%</dt><dd>{sar((total * 15) / 115, 2)}</dd></div>
            <div className={x.grand}><dt>الإجمالي</dt><dd>{sar(total)}</dd></div>
          </dl>
        </aside>
      </div>
    </section>
  );
}

function Confirmation({ order, nav }: { order: Order; nav: Nav }) {
  return (
    <section className={x.confirm}>
      <span className={x.stamp}>
        <Icon name={order.cancelled ? 'x' : 'check'} size={34} />
      </span>
      <h1>{order.cancelled ? `الطلب ${order.id} ملغى` : `تم تأكيد طلبك ${order.id}`}</h1>
      {!order.cancelled && (
        <p>
          شكرا {order.details.name}. {order.eta <= todayIso() ? 'تم تسليمه' : order.ship === 'pickup' ? 'يجهز للاستلام' : 'يصلك'} يوم {gDate(order.eta)}، الموافق {hijri(order.eta)}.
        </p>
      )}
      <ul className={x.lines}>
        {order.lines.map((l) => (
          <LineRow key={l.key} l={l} />
        ))}
      </ul>
      <p>
        {PAYS.find((o) => o.id === order.pay)?.label}: <strong>{sar(order.total)}</strong>
      </p>
      {order.pay === 'transfer' && !order.cancelled && <p className={x.hint}>حساب تجريبي للعرض فقط. اذكر رقم الطلب {order.id} في التحويل.</p>}
      <div className={x.actions}>
        <Link to={nav.href('bag')} go={() => nav.go('bag')} className={x.solid}>
          متابعة طلباتك
        </Link>
        <Link to={nav.href('home')} go={() => nav.go('home')} className={x.ghost}>
          العودة إلى المجموعة
        </Link>
      </div>
    </section>
  );
}

const TITLES: Record<Page, string> = { home: 'المجموعة', piece: 'القطعة', saved: 'المحفوظات', bag: 'الحقيبة', checkout: 'إتمام الطلب' };

export default function Azya() {
  const { page, param, go, href } = useRoute('azya', pages, pages[0]);
  const nav: Nav = { go, href };
  const [saved, setSaved] = usePersisted<string[]>('azya:saved', ['abaya-najd']);
  const [cart, setCart] = usePersisted<Line[]>('azya:cart', []);
  const [orders, setOrders] = usePersisted<Order[]>('azya:orders', SEED_ORDERS);
  const [measure, setMeasure] = usePersisted<Measure | null>('azya:measure', null);
  const [toast, show] = useToast();
  const product = page === 'piece' ? byId(param) : undefined;
  useTitle(`${product?.name ?? TITLES[page]} — أزياء`);

  const toggle = (id: string) => {
    const on = saved.includes(id);
    setSaved((v) => (on ? v.filter((i) => i !== id) : [...v, id]));
    show(on ? 'أزيلت من المحفوظات' : 'حفظت القطعة');
  };
  const add = (pid: string, color: string, size: Size) => {
    const found = cart.find((l) => l.pid === pid && l.color === color && l.size === size);
    if (found && found.qty >= 5) return show('الحد الأقصى 5 من القطعة نفسها', 'err');
    setCart((c) => (found ? c.map((l) => (l.key === found.key ? { ...l, qty: l.qty + 1 } : l)) : [...c, { key: uid(), pid, color, size, qty: 1 }]));
    show('أضيفت إلى الحقيبة');
  };
  const place = (o: Omit<Order, 'id' | 'date'>) => {
    const id = `AZ-${4173 + orders.length * 7}`;
    setOrders((v) => [{ ...o, id, date: todayIso() }, ...v]);
    setCart([]);
    return id;
  };
  const cancel = (id: string) => {
    setOrders((v) => v.map((o) => (o.id === id ? { ...o, cancelled: true } : o)));
    show('ألغي الطلب');
  };

  const count = cart.reduce((a, l) => a + l.qty, 0);
  const links: { id: Page; label: string; n?: number }[] = [
    { id: 'home', label: 'المجموعة' },
    { id: 'saved', label: 'المحفوظات', n: saved.length },
    { id: 'bag', label: 'الحقيبة', n: count },
  ];
  const order = page === 'checkout' && param ? orders.find((o) => o.id === param) : undefined;

  let body;
  if (page === 'home') body = <Home nav={nav} saved={saved} toggle={toggle} />;
  else if (page === 'piece')
    body = product ? <ProductPage key={product.id} p={product} nav={nav} saved={saved} toggle={toggle} measure={measure} setMeasure={setMeasure} add={add} /> : <Missing text="هذه القطعة غير موجودة" nav={nav} />;
  else if (page === 'saved') body = <Saved nav={nav} saved={saved} toggle={toggle} />;
  else if (page === 'bag') body = <Bag nav={nav} cart={cart} setCart={setCart} orders={orders} cancel={cancel} />;
  else if (param) body = order ? <Confirmation order={order} nav={nav} /> : <Missing text="لم نجد هذا الطلب" nav={nav} />;
  else body = <Checkout nav={nav} cart={cart} place={place} />;

  return (
    <div className={x.theme}>
      <header className={x.header}>
        <Link to={href('home')} go={() => go('home')} className={x.brand}>
          أزياء
        </Link>
        <nav aria-label="أقسام المتجر">
          {links.map((l) => (
            <Link key={l.id} to={href(l.id)} go={() => go(l.id)} current={page === l.id} className={x.navLink}>
              {l.label}
              {!!l.n && <span className={x.count}>{l.n}</span>}
            </Link>
          ))}
        </nav>
      </header>
      <main className={x.main} key={`${page}-${param}`}>
        {body}
      </main>
      <footer className={x.footer}>متجر أزياء تجريبي بقطع وأسعار متخيلة.</footer>
      <Toast toast={toast} />
    </div>
  );
}
