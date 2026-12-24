import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/500.css';
import '@fontsource/tajawal/700.css';
import '@fontsource/reem-kufi/600.css';
import { useState, type FormEvent, type ReactNode } from 'react';
import { arCount, gDate, hijri, sar, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, daysBetween, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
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
  /** cm per size: chest, waist, length (waist, hip, length for bottoms) */
  measures: Record<Size, [number, number, number]>;
  colors: Color[];
  soldOut: Size[];
  fabric: string;
  note: string;
}

function grade(a: number, b: number, c: number): Record<Size, [number, number, number]> {
  return { S: [a - 6, b - 6, c - 1], M: [a, b, c], L: [a + 6, b + 6, c + 1], XL: [a + 12, b + 12, c + 2] };
}

const C = {
  ink: { id: 'ink', name: 'أسود فحمي', hex: '#232323' },
  sand: { id: 'sand', name: 'رملي', hex: '#c9a27e' },
  olive: { id: 'olive', name: 'زيتوني', hex: '#6b6b45' },
  clay: { id: 'clay', name: 'طيني', hex: '#8d4f3c' },
  sky: { id: 'sky', name: 'سماوي', hex: '#8fa9bb' },
  plum: { id: 'plum', name: 'عنابي', hex: '#6e2b2b' },
  ivory: { id: 'ivory', name: 'عاجي', hex: '#efe7d8' },
  navy: { id: 'navy', name: 'كحلي', hex: '#25324d' },
};

const PRODUCTS: Product[] = [
  { id: 'coat-sahra', name: 'معطف صحراء الطويل', shape: 'coat', cat: 'outer', price: 895, backdrop: '#dfe2c3', measures: grade(112, 104, 128), colors: [C.sand, C.ink, C.olive], soldOut: [], fabric: 'صوف 70% وبوليستر 30%، بطانة كاملة', note: 'تنظيف جاف فقط. طول 128 سم. العارضة 168 سم تلبس M. حزام من القماش نفسه وجيبان جانبيان.' },
  { id: 'abaya-najd', name: 'عباءة نجد المنسدلة', shape: 'abaya', cat: 'outer', price: 649, backdrop: '#dfe2c3', measures: grade(124, 120, 142), colors: [C.ink, C.navy, C.plum, C.olive], soldOut: ['XL'], fabric: 'كريب 100% بوليستر', note: 'غسيل بارد. طول 142 سم. العارضة 168 سم تلبس M.' },
  { id: 'dress-ward', name: 'فستان ورد المسائي', shape: 'dress', cat: 'dresses', price: 725, backdrop: '#efd5c8', measures: grade(94, 76, 138), colors: [C.plum, C.clay, C.ivory], soldOut: ['S'], fabric: 'ساتان 97% بوليستر و3% إيلاستين', note: 'غسيل يدوي بارد وكي على حرارة منخفضة. طول 138 سم. العارضة 168 سم تلبس M.' },
  { id: 'shirt-nada', name: 'قميص ندى القطني', shape: 'shirt', cat: 'tops', price: 265, backdrop: '#d3e0e2', measures: grade(104, 98, 72), colors: [C.ivory, C.sky], soldOut: [], fabric: 'قطن 100% طويل التيلة', note: 'غسيل 30 درجة. طول 72 سم. العارضة 168 سم تلبس M. أزرار مخفية.' },
  { id: 'trousers-darb', name: 'بنطال درب الواسع', shape: 'trousers', cat: 'bottoms', price: 345, backdrop: '#ecdca9', measures: grade(74, 104, 104), colors: [C.olive, C.ink, C.sand], soldOut: [], fabric: 'كتان 100% مغسول', note: 'غسيل 30 درجة. طول 104 سم. العارضة 168 سم تلبس M. خصر عال بكسرتين.' },
  { id: 'knit-dafa', name: 'كنزة دفا المحبوكة', shape: 'knit', cat: 'tops', price: 315, backdrop: '#d3e0e2', measures: grade(106, 100, 62), colors: [C.clay, C.ivory, C.navy, C.olive], soldOut: ['M'], fabric: 'قطن 60% وصوف 40%', note: 'غسيل يدوي ويجفف مفرودا. طول 62 سم. العارضة 168 سم تلبس M.' },
  { id: 'jacket-hijaz', name: 'سترة حجاز المفصلة', shape: 'jacket', cat: 'outer', price: 565, backdrop: '#dfe2c3', measures: grade(102, 92, 70), colors: [C.navy, C.sand], soldOut: [], fabric: 'قطن تويل 100%', note: 'غسيل 30 درجة. طول 70 سم. العارضة 168 سم تلبس M. زران وجيبان خارجيان.' },
  { id: 'skirt-reem', name: 'تنورة ريم الطويلة', shape: 'skirt', cat: 'bottoms', price: 289, backdrop: '#ecdca9', measures: grade(72, 108, 96), colors: [C.sky, C.plum, C.ink], soldOut: ['L'], fabric: 'فسكوز 100%', note: 'غسيل بارد بدون عصر. طول 96 سم. العارضة 168 سم تلبس M. خصر مطاطي من الخلف.' },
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

/** Arabic-insensitive matching: hamza forms, ta marbuta, alef maqsura and diacritics */
const norm = (v: string) => v.replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').trim();
const toPhone = (v: string) =>
  v
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0))
    .replace(/[^\d+]/g, '')
    .replace(/^(\+966|00966|966)0?/, '0');

/** Delivery estimate in working days, Friday excluded */
function etaDate(days: number) {
  let d = todayIso();
  for (let left = days; left > 0; ) {
    d = addDays(d, 1);
    if (new Date(d).getUTCDay() !== 5) left -= 1;
  }
  return d;
}
const HOURS = 'السبت إلى الخميس من 10 ص إلى 10 م، والجمعة من 4 م إلى 10 م';

interface Line {
  key: string;
  pid: string;
  color: string;
  size: Size;
  qty: number;
}
type Ship = 'standard' | 'express' | 'pickup';
type Pay = 'delivery' | 'store';
const SHIPS: { id: Ship; label: string; hint: string; days: number }[] = [
  { id: 'standard', label: 'توصيل عادي', hint: 'مجاني للطلبات من 600 ر.س', days: 4 },
  { id: 'express', label: 'توصيل سريع', hint: 'خلال يوم عمل', days: 1 },
  { id: 'pickup', label: 'استلام من المعرض', hint: 'حي الروضة، جدة', days: 2 },
];
const PAYS: { id: Pay; label: string; hint: string }[] = [
  { id: 'delivery', label: 'الدفع عند الاستلام', hint: 'نقدا أو بالبطاقة لدى المندوب' },
  { id: 'store', label: 'الدفع في المعرض', hint: 'نقدا أو بالبطاقة عند استلام الطلب' },
];
const shipCost = (ship: Ship, sub: number) => (ship === 'express' ? 45 : ship === 'standard' && sub < 600 ? 25 : 0);
const subtotal = (lines: Line[]) => lines.reduce((a, l) => a + (byId(l.pid)?.price ?? 0) * l.qty, 0);

interface Details {
  name: string;
  phone: string;
  city: string;
  cityName?: string;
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
  exchange?: { key?: string; pid: string; size: Size; reason: string };
}
const SEED_ORDERS = (): Order[] => {
  const ago = (n: number) => addDays(todayIso(), -n);
  const home: Details = { name: 'ريم العتيبي', phone: '0500000417', city: 'الرياض', address: 'حي الياسمين، شارع 14، فيلا 9' };
  return [
    {
      id: 'AZ-10561',
      date: ago(1),
      eta: etaDate(1),
      lines: [{ key: 's3', pid: 'abaya-najd', color: 'ink', size: 'M', qty: 1 }],
      total: 694,
      ship: 'express',
      pay: 'delivery',
      details: { ...home, name: 'نورة بنت عبدالرحمن السبيعي', address: 'حي الملقا، شارع وادي هجر، عمارة 3، شقة 12' },
    },
    { id: 'AZ-10517', date: ago(9), eta: ago(5), lines: [{ key: 's2', pid: 'dress-ward', color: 'plum', size: 'M', qty: 1 }], total: 725, ship: 'standard', pay: 'delivery', details: home, cancelled: true },
    {
      id: 'AZ-10482',
      date: ago(11),
      eta: ago(6),
      lines: [
        { key: 's1a', pid: 'trousers-darb', color: 'olive', size: 'L', qty: 1 },
        { key: 's1b', pid: 'knit-dafa', color: 'ivory', size: 'L', qty: 1 },
      ],
      total: 660,
      ship: 'standard',
      pay: 'delivery',
      details: home,
    },
  ];
};

const statusOf = (o: Order) => (o.cancelled ? 'ملغى' : o.exchange ? 'طلب استبدال' : o.eta <= todayIso() ? 'تم التسليم' : 'قيد التجهيز');
const canExchange = (o: Order) => !o.cancelled && !o.exchange && o.eta <= todayIso() && daysBetween(o.eta, todayIso()) <= 7;
const cityOf = (d: Details) => (d.city === 'مدينة أخرى' ? d.cityName ?? '' : d.city);
const addressOf = (o: Order) => (o.ship === 'pickup' ? 'استلام من المعرض، حي الروضة، جدة' : `${cityOf(o.details)}، ${o.details.address}`);
const lineText = (l: Line) => {
  const p = byId(l.pid);
  return p ? `${p.name}، ${colorOf(p, l.color).name}، مقاس ${l.size}، الكمية ${l.qty}` : '';
};
const orderText = (o: Order) =>
  [
    `طلب ${o.id} (${statusOf(o)})`,
    ...o.lines.map((l) => `- ${lineText(l)}`),
    `الإجمالي: ${sar(o.total)}`,
    `الدفع: ${PAYS.find((p) => p.id === o.pay)?.label}`,
    `${o.ship === 'pickup' ? 'موعد الاستلام' : 'تاريخ التوصيل'}: ${gDate(o.eta)}`,
    `العنوان: ${addressOf(o)}`,
    `الاسم: ${o.details.name}، الجوال: ${o.details.phone}`,
  ].join('\n');
const copyText = async (text: string) => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
};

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

function Garment({ product, color, label }: { product: Product; color: string; label?: string }) {
  const fill = colorOf(product, color).hex;
  return (
    <svg className={x.garment} viewBox="0 0 200 290" preserveAspectRatio="xMidYMid meet" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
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
        ارجع إلى القطع
      </Link>
    </div>
  );
}

function Row({ p, nav, saved, onSave }: { p: Product; nav: Nav; saved: boolean; onSave: () => void }) {
  return (
    <li className={x.row}>
      <Link to={nav.href('piece', p.id)} go={() => nav.go('piece', p.id)} className={x.rowMain}>
        <span className={x.thumb} style={{ background: p.backdrop }}>
          <Garment product={p} color={p.colors[0].id} />
        </span>
        <span className={x.lineText}>
          <strong>{p.name}</strong>
          <span className={x.hint}>{p.fabric}</span>
        </span>
      </Link>
      <span className={x.dots} role="img" aria-label={`الألوان: ${p.colors.map((c) => c.name).join('، ')}`}>
        {p.colors.map((c) => (
          <i key={c.id} style={{ background: c.hex }} />
        ))}
      </span>
      <span className={x.rowSizes} role="img" aria-label={`المقاسات المتوفرة: ${SIZES.filter((z) => !p.soldOut.includes(z)).join('، ')}`}>
        {SIZES.map((z) =>
          p.soldOut.includes(z) ? (
            <s key={z}>{z}</s>
          ) : (
            <span key={z}>{z}</span>
          ),
        )}
      </span>
      <span className={x.linePrice}>{sar(p.price)}</span>
      <Heart on={saved} name={p.name} onToggle={onSave} />
    </li>
  );
}

/* ───────── الصفحة الرئيسية ───────── */
function Home({ nav, saved, toggle }: { nav: Nav; saved: string[]; toggle: (id: string) => void }) {
  const [cat, setCat] = useState<Cat | 'all'>('all');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<'new' | 'low' | 'high'>('new');
  const list = PRODUCTS.filter((p) => (cat === 'all' || p.cat === cat) && norm(`${p.name} ${p.fabric} ${p.colors.map((c) => c.name).join(' ')}`).includes(norm(q)));
  if (sort !== 'new') list.sort((a, b) => (sort === 'low' ? a.price - b.price : b.price - a.price));
  return (
    <section className={x.page}>
      <div className={x.toolbar}>
        <h1>مجموعة الشتاء</h1>
        <label className={x.search}>
          <Icon name="search" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="قطعة أو قماش أو لون" aria-label="ابحث في القطع" />
        </label>
        <div className={x.chips} role="group" aria-label="تصفية حسب النوع">
          {CATS.map((c) => (
            <button type="button" key={c.id} data-cat={c.id} aria-pressed={cat === c.id} onClick={() => setCat(c.id)}>
              {c.label}
            </button>
          ))}
        </div>
        <label className={x.sort}>
          <span>الترتيب</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
            <option value="new">ترتيب المجموعة</option>
            <option value="low">السعر: الأقل أولا</option>
            <option value="high">السعر: الأعلى أولا</option>
          </select>
        </label>
        <span className={x.hint}>{list.length ? arCount(list.length, 'قطعة واحدة', 'قطعتان', 'قطع', 'قطعة') : 'لا قطع'}</span>
      </div>
      {list.length ? (
        CATS.map((c) => {
          const rows = list.filter((p) => p.cat === c.id);
          if (!rows.length) return null;
          return (
            <div key={c.id}>
              <h2 className={x.strip} data-cat={c.id}>{c.label}</h2>
              <ul className={x.sheetList}>
                {rows.map((p) => (
                  <Row key={p.id} p={p} nav={nav} saved={saved.includes(p.id)} onSave={() => toggle(p.id)} />
                ))}
              </ul>
            </div>
          );
        })
      ) : (
        <div className={x.blank}>
          <p>لا قطعة تطابق البحث. جرّب اسم لون أو قماش، مثل: كتان.</p>
          <button type="button" className={x.ghost} onClick={() => { setQ(''); setCat('all'); }}>
            امسح البحث
          </button>
        </div>
      )}
      <p className={x.hint}>التوصيل العادي مجاني للطلبات من 600 ر.س</p>
    </section>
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
        <p className={x.hint}>النتيجة تقدير من الطول والوزن، وتحفظ في متصفحك لكل القطع.</p>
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
          <Garment product={p} color={color} label={`${p.name} باللون ${colorOf(p, color).name}`} />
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
            <div className={x.tableWrap}>
              <table className={x.sizeTable}>
                <caption>القياسات بالسنتيمتر</caption>
                <thead>
                  <tr>
                    <th scope="col">المقاس</th>
                    <th scope="col">{p.cat === 'bottoms' ? 'الخصر' : 'الصدر'}</th>
                    <th scope="col">{p.cat === 'bottoms' ? 'الورك' : 'الخصر'}</th>
                    <th scope="col">الطول</th>
                  </tr>
                </thead>
                <tbody>
                  {SIZES.map((z) => {
                    const out = p.soldOut.includes(z);
                    return (
                      <tr key={z} className={`${rec === z ? x.sizeMine : ''} ${size === z ? x.sizeOn : ''} ${out ? x.sizeOut : ''}`}>
                        <th scope="row">
                          <label className={x.cut} data-size={z}>
                            <input type="radio" name="size" disabled={out} checked={size === z} onChange={() => { setSize(z); setError(false); }} />
                            <span>{z}</span>
                            {out ? <small>نفد</small> : rec === z && <small>يناسبك</small>}
                          </label>
                        </th>
                        {p.measures[z].map((v, i) => (
                          <td key={i}>{v}</td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className={x.hint}>قس قطعة عندك وهي مفرودة، اضرب العرض في 2، ثم قارن بالجدول.</p>
            {error && (
              <em className={x.err} role="alert">
                اختر المقاس قبل الإضافة إلى الحقيبة.
              </em>
            )}
            {rec && p.soldOut.includes(rec) && <em className={x.err}>مقاسك المقترح {rec} نفد من هذه القطعة.</em>}
            <button type="button" className={x.textBtn} onClick={() => setFinder(true)}>
              <Icon name="ruler" />
              {measure ? `مقاسك المقترح ${rec}، عدّل القياسات` : 'احسب مقاسك'}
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
      <section className={x.page}>
        <h2>ننسقها مع</h2>
        <ul className={x.sheetList}>
          {related.map((o) => (
            <Row key={o.id} p={o} nav={nav} saved={saved.includes(o.id)} onSave={() => toggle(o.id)} />
          ))}
        </ul>
      </section>
      {finder && <SizeFinder initial={measure} onDone={done} onClose={() => setFinder(false)} />}
    </>
  );
}

/* ───────── المحفوظات ───────── */
function Saved({ nav, saved, toggle }: { nav: Nav; saved: string[]; toggle: (id: string) => void }) {
  const list = PRODUCTS.filter((p) => saved.includes(p.id));
  return (
    <section className={x.page}>
      <h1>محفوظاتك</h1>
      {list.length ? (
        <>
          <p className={x.hint}>{arCount(list.length, 'قطعة واحدة', 'قطعتان', 'قطع', 'قطعة')}</p>
          <ul className={x.sheetList}>
            {list.map((p) => (
              <Row key={p.id} p={p} nav={nav} saved onSave={() => toggle(p.id)} />
            ))}
          </ul>
        </>
      ) : (
        <div className={x.blank}>
          <p>لا قطع محفوظة. اضغط القلب على القطعة لحفظها.</p>
          <Link to={nav.href('home')} go={() => nav.go('home')} className={x.solid}>
            اعرض القطع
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
      <div className={`${x.lineText} ${x.cut}`} data-size={l.size}>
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
  const [removed, setRemoved] = useState<Line[]>([]);
  const last = removed[removed.length - 1];
  const undo = () => {
    setCart((c) => {
      const same = c.find((l) => l.pid === last.pid && l.color === last.color && l.size === last.size);
      return same ? c.map((l) => (l === same ? { ...l, qty: Math.min(5, l.qty + last.qty) } : l)) : [...c, last];
    });
    setRemoved((r) => r.slice(0, -1));
  };
  const [ask, setAsk] = useState<string | null>(null);
  const sub = subtotal(cart);
  const bump = (key: string, d: number) => setCart((c) => c.map((l) => (l.key === key ? { ...l, qty: Math.max(1, Math.min(5, l.qty + d)) } : l)));
  return (
    <section className={x.page}>
      <h1>حقيبتك</h1>
      {last && (
        <p className={x.undo} role="status">
          حذفت {byId(last.pid)?.name}.
          <button type="button" className={x.textBtn} onClick={undo}>
            تراجع
          </button>
        </p>
      )}
      {cart.length ? (
        <div className={x.slip}>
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
                  <button type="button" className={x.textBtn} onClick={() => { setRemoved((r) => [...r, l]); setCart((c) => c.filter((o) => o.key !== l.key)); }}>
                    احذف
                  </button>
                </div>
              </LineRow>
            ))}
          </ul>
          <div className={x.sheetTotal}>
            <span>المجموع</span>
            <strong className={x.total}>{sar(sub)}</strong>
          </div>
          <div className={x.actions}>
            <Link to={nav.href('checkout')} go={() => nav.go('checkout')} className={x.solid}>
              إتمام الطلب
            </Link>
            <p className={x.hint}>{sub >= 600 ? 'التوصيل العادي مجاني لهذه الحقيبة.' : `أضف ${sar(600 - sub)} ليصبح التوصيل العادي مجانيا.`}</p>
          </div>
        </div>
      ) : (
        <div className={x.blank}>
          <p>الحقيبة فارغة.</p>
          <Link to={nav.href('home')} go={() => nav.go('home')} className={x.solid}>
            اعرض القطع
          </Link>
        </div>
      )}

      <h2 className={x.ordersTitle}>طلباتك السابقة</h2>
      {orders.length ? (
        <div className={x.tableWrap}>
          <table className={x.orders}>
            <thead>
              <tr>
                <th scope="col">الطلب</th>
                <th scope="col">التاريخ</th>
                <th scope="col">الإجمالي</th>
                <th scope="col">الحالة</th>
                <th scope="col" aria-label="إلغاء" />
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id}>
                  <th scope="row">
                    <Link to={nav.href('checkout', o.id)} go={() => nav.go('checkout', o.id)} className={x.orderLink}>
                      {o.id}
                    </Link>
                  </th>
                  <td>{gDate(o.date)}</td>
                  <td>{sar(o.total)}</td>
                  <td className={o.cancelled ? x.err : x.ok}>{statusOf(o)}</td>
                  <td>
                    {!o.cancelled && o.eta > todayIso() && (
                      <button type="button" className={x.textBtn} onClick={() => setAsk(o.id)}>
                        ألغ الطلب
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className={x.hint}>لا توجد طلبات بعد.</p>
      )}
      {ask && (
        <Dialog title="ألغ الطلب" onClose={() => setAsk(null)}>
          <p>سيلغى الطلب {ask} ولا يمكن استرجاعه.</p>
          <div className={x.actions}>
            <button type="button" className={x.solid} onClick={() => { cancel(ask); setAsk(null); }}>
              ألغ الطلب
            </button>
            <button type="button" className={x.ghost} onClick={() => setAsk(null)}>
              أبق الطلب
            </button>
          </div>
        </Dialog>
      )}
    </section>
  );
}

/* ───────── إتمام الطلب ───────── */
const STEPS = ['التوصيل', 'البيانات', 'الدفع والمراجعة'];
const EMPTY_DETAILS: Details = { name: '', phone: '', city: '', address: '' };

function check(d: Details, pickup: boolean): Partial<Details> {
  const e: Partial<Details> = {};
  if (d.name.trim().length < 3) e.name = 'اكتب الاسم الأول واسم العائلة';
  if (!/^05\d{8}$/.test(toPhone(d.phone))) e.phone = 'رقم الجوال 10 أرقام ويبدأ بـ 05';
  if (pickup) return e;
  if (!d.city) e.city = 'اختر المدينة من القائمة';
  if (d.city === 'مدينة أخرى' && (d.cityName ?? '').trim().length < 2) e.cityName = 'اكتب اسم المدينة';
  if (d.address.trim().length < 8) e.address = 'اكتب الحي واسم الشارع ورقم المبنى';
  return e;
}

function Checkout({ nav, cart, place }: { nav: Nav; cart: Line[]; place: (o: Omit<Order, 'id' | 'date'>) => string }) {
  const [step, setStep] = useState(0);
  const [details, setDetails] = usePersisted<Details>('azya:details', EMPTY_DETAILS);
  const [ship, setShip] = useState<Ship>('standard');
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const pickup = ship === 'pickup';
  const pay: Pay = pickup ? 'store' : 'delivery';
  const errors: Partial<Details> = tried ? check(details, pickup) : {};
  const sub = subtotal(cart);
  const cost = shipCost(ship, sub);
  const total = sub + cost;
  const eta = etaDate(SHIPS.find((o) => o.id === ship)?.days ?? 4);
  const set = (k: keyof Details, v: string) => setDetails((d) => ({ ...d, [k]: v }));

  if (!cart.length) return <Missing text="لا توجد قطع لإتمام طلبها" nav={nav} />;

  const next = (e: FormEvent) => {
    e.preventDefault();
    if (step === 1) {
      setTried(true);
      if (Object.keys(check(details, pickup)).length) return;
    }
    if (step < 2) return setStep(step + 1);
    run(() => nav.go('checkout', place({ lines: cart, total, ship, pay, details: { ...details, phone: toPhone(details.phone) }, eta })), 900);
  };

  const field = (k: 'name' | 'phone' | 'address' | 'cityName', label: string, mode: 'text' | 'tel') => (
    <label className={s.field}>
      <span>{label}</span>
      <input className={s.input} type={mode} value={details[k] ?? ''} onChange={(e) => set(k, e.target.value)} aria-invalid={!!errors[k]} />
      {errors[k] && <em className={x.err}>{errors[k]}</em>}
    </label>
  );

  return (
    <section className={x.page}>
      <h1>إتمام الطلب</h1>
      <ol className={x.steps}>
        {STEPS.map((t, i) => (
          <li key={t} aria-current={i === step ? 'step' : undefined} className={i < step ? x.stepDone : ''}>
            {i + 1}. {t}
          </li>
        ))}
      </ol>
      <div className={x.split}>
        <form onSubmit={next} className={x.form} noValidate>
          {step === 0 &&
            SHIPS.map((o) => (
              <label key={o.id} className={x.option}>
                <input type="radio" name="ship" checked={ship === o.id} onChange={() => setShip(o.id)} />
                <span>
                  <strong>{o.label}</strong>
                  <small>
                    {o.hint}، متوقع {gDate(etaDate(o.days))}
                  </small>
                </span>
                <b>{shipCost(o.id, sub) ? sar(shipCost(o.id, sub)) : 'مجاني'}</b>
              </label>
            ))}
          {step === 1 && (
            <>
              {pickup && <p className={x.hint}>المعرض في حي الروضة، جدة. {HOURS}.</p>}
              {field('name', 'الاسم الكامل', 'text')}
              {field('phone', 'رقم الجوال', 'tel')}
              {!pickup && (
                <>
                  <label className={s.field}>
                    <span>المدينة</span>
                    <select className={s.input} value={details.city} onChange={(e) => set('city', e.target.value)} aria-invalid={!!errors.city}>
                      <option value="">اختر</option>
                      {['الرياض', 'جدة', 'مكة المكرمة', 'المدينة المنورة', 'الدمام', 'أبها', 'تبوك', 'مدينة أخرى'].map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                    {errors.city && <em className={x.err}>{errors.city}</em>}
                  </label>
                  {details.city === 'مدينة أخرى' && field('cityName', 'اسم المدينة', 'text')}
                  {field('address', 'الحي والشارع', 'text')}
                </>
              )}
            </>
          )}
          {step === 2 && (
            <>
              {PAYS.filter((o) => o.id === pay).map((o) => (
                <label key={o.id} className={x.option}>
                  <input type="radio" name="pay" checked readOnly />
                  <span>
                    <strong>{o.label}</strong>
                    <small>{o.hint}</small>
                  </span>
                </label>
              ))}
              <p className={x.review}>
                {pickup ? `استلام من المعرض في حي الروضة، جدة، باسم ${details.name}.` : `التوصيل إلى ${details.name}، ${cityOf(details)}، ${details.address}.`} الجوال <span className={s.num}>{toPhone(details.phone)}</span>.
              </p>
            </>
          )}
          <div className={x.actions}>
            <button type="submit" className={x.solid} disabled={pending}>
              {step < 2 ? 'متابعة' : pending ? 'يحفظ الطلب' : `أكد الطلب ${sar(total)}`}
            </button>
            {step > 0 && (
              <button type="button" className={x.ghost} disabled={pending} onClick={() => setStep(step - 1)}>
                رجوع
              </button>
            )}
          </div>
        </form>
        <aside className={x.slip}>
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

const REASONS = ['المقاس ضيق', 'المقاس واسع', 'الطول غير مناسب', 'عيب في القطعة'];

function ExchangeForm({ order, onSend, onClose }: { order: Order; onSend: (v: NonNullable<Order['exchange']>) => void; onClose: () => void }) {
  const [key, setKey] = useState(order.lines[0].key);
  const [size, setSize] = useState<Size | null>(null);
  const [reason, setReason] = useState(REASONS[0]);
  const [tried, setTried] = useState(false);
  const line = order.lines.find((l) => l.key === key) ?? order.lines[0];
  const p = byId(line.pid);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!size) return setTried(true);
    onSend({ key: line.key, pid: line.pid, size, reason });
  };
  return (
    <Dialog title="طلب استبدال" onClose={onClose}>
      <form className={x.finder} onSubmit={submit} noValidate>
        <label className={s.field}>
          <span>القطعة</span>
          <select className={s.input} value={key} onChange={(e) => { setKey(e.target.value); setSize(null); }}>
            {order.lines.map((l) => (
              <option key={l.key} value={l.key}>
                {lineText(l)}
              </option>
            ))}
          </select>
        </label>
        <div className={x.sizes} role="group" aria-label="المقاس الجديد">
          {SIZES.map((z) => (
            <button type="button" key={z} disabled={z === line.size || !!p?.soldOut.includes(z)} aria-pressed={size === z} onClick={() => setSize(z)}>
              {z}
            </button>
          ))}
        </div>
        {tried && !size && (
          <em className={x.err} role="alert">
            اختر المقاس الجديد.
          </em>
        )}
        <label className={s.field}>
          <span>السبب</span>
          <select className={s.input} value={reason} onChange={(e) => setReason(e.target.value)}>
            {REASONS.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </label>
        <div className={x.actions}>
          <button type="submit" className={x.solid}>
            استبدل وانسخ الطلب
          </button>
          <button type="button" className={x.ghost} onClick={onClose}>
            إغلاق
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function Confirmation({ order, nav, exchange, show }: { order: Order; nav: Nav; exchange: (id: string, v: NonNullable<Order['exchange']>) => void; show: (text: string, tone?: 'ok' | 'err') => void }) {
  const [asking, setAsking] = useState(false);
  const sub = subtotal(order.lines);
  const copy = async (text: string, done: string) => {
    if (await copyText(text)) show(done);
    else show('تعذر النسخ من هذا المتصفح. استخدم الطباعة.', 'err');
  };
  const exchangeText = (o: Order, v: NonNullable<Order['exchange']>) => {
    const line = o.lines.find((l) => l.key === v.key) ?? o.lines.find((l) => l.pid === v.pid);
    return [`طلب استبدال للطلب ${o.id}`, line ? lineText(line) : '', `المقاس الجديد: ${v.size}`, `السبب: ${v.reason}`, `الجوال: ${o.details.phone}`].join('\n');
  };
  return (
    <section className={x.confirm}>
      <h1>طلب {order.id}</h1>
      <p className={x.status}>{statusOf(order)}</p>
      {!order.cancelled && (
        <p>
          {order.eta <= todayIso() ? 'سُلّم' : order.ship === 'pickup' ? 'جاهز للاستلام' : 'يصل'} يوم {gDate(order.eta)}، الموافق {hijri(order.eta)}.
        </p>
      )}
      <p className={x.hint}>
        {order.details.name}، {addressOf(order)}
      </p>
      {order.ship === 'pickup' && !order.cancelled && <p className={x.hint}>{HOURS}.</p>}
      <ul className={x.lines}>
        {order.lines.map((l) => (
          <LineRow key={l.key} l={l} />
        ))}
      </ul>
      <dl className={`${x.sums} ${x.invoice}`}>
        <div><dt>القطع</dt><dd>{sar(sub)}</dd></div>
        <div><dt>التوصيل</dt><dd>{order.total > sub ? sar(order.total - sub) : 'مجاني'}</dd></div>
        <div><dt>منها ضريبة 15%</dt><dd>{sar((order.total * 15) / 115, 2)}</dd></div>
        <div className={x.grand}><dt>الإجمالي</dt><dd>{sar(order.total)}</dd></div>
      </dl>
      <p>{PAYS.find((o) => o.id === order.pay)?.label}</p>
      <div className={`${x.actions} ${x.noPrint}`}>
        <button type="button" className={x.solid} onClick={() => copy(orderText(order), 'تم نسخ الطلب')}>
          انسخ الطلب
        </button>
        <button type="button" className={x.textBtn} onClick={() => window.print()}>
          طباعة
        </button>
        {canExchange(order) && (
          <button type="button" className={x.ghost} onClick={() => setAsking(true)}>
            طلب استبدال
          </button>
        )}
        {order.exchange && (
          <button type="button" className={x.ghost} onClick={() => copy(exchangeText(order, order.exchange!), 'تم نسخ طلب الاستبدال')}>
            انسخ طلب الاستبدال
          </button>
        )}
      </div>
      <div className={`${x.actions} ${x.noPrint}`}>
        <Link to={nav.href('bag')} go={() => nav.go('bag')} className={x.textBtn}>
          طلباتك
        </Link>
        <Link to={nav.href('home')} go={() => nav.go('home')} className={x.textBtn}>
          ارجع إلى القطع
        </Link>
      </div>
      {asking && (
        <ExchangeForm
          order={order}
          onClose={() => setAsking(false)}
          onSend={(v) => {
            exchange(order.id, v);
            setAsking(false);
            void copy(exchangeText(order, v), 'سُجل طلب الاستبدال ونُسخ نصه');
          }}
        />
      )}
    </section>
  );
}

const TITLES: Record<Page, string> = { home: 'المجموعة', piece: 'القطعة', saved: 'المحفوظات', bag: 'الحقيبة', checkout: 'إتمام الطلب' };

export default function Azya() {
  const { page, param, go, href } = useRoute('azya', pages, pages[0]);
  const nav: Nav = { go, href };
  const [saved, setSaved] = usePersisted<string[]>('azya:saved', ['abaya-najd']);
  const [cart, setCart] = usePersisted<Line[]>('azya:cart', []);
  const [orders, setOrders] = usePersisted<Order[]>('azya:orders-v2', SEED_ORDERS);
  const [measure, setMeasure] = usePersisted<Measure | null>('azya:measure', null);
  const [toast, show] = useToast();
  const product = page === 'piece' ? byId(param) : undefined;
  useTitle(`${product?.name ?? TITLES[page]} | أزياء`);

  // drop the seeded saved piece and orders; visitor orders are numbered above AZ-10561
  useStartBlank(() => {
    setSaved((v) => v.filter((i) => i !== 'abaya-najd'));
    setOrders((list) => list.filter((o) => Number(o.id.slice(3)) > 10561));
  });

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
    const top = Math.max(10561, ...orders.map((v) => Number(v.id.slice(3))));
    const id = `AZ-${top + 3 + Math.floor(Math.random() * 17)}`;
    setOrders((v) => [{ ...o, id, date: todayIso() }, ...v]);
    setCart([]);
    return id;
  };
  const cancel = (id: string) => {
    setOrders((v) => v.map((o) => (o.id === id ? { ...o, cancelled: true } : o)));
    show('ألغي الطلب');
  };

  const exchange = (id: string, v: NonNullable<Order['exchange']>) => setOrders((list) => list.map((o) => (o.id === id ? { ...o, exchange: v } : o)));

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
  else if (param) body = order ? <Confirmation key={order.id} order={order} nav={nav} exchange={exchange} show={show} /> : <Missing text="لم نجد هذا الطلب" nav={nav} />;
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
      <footer className={x.footer}>لا يتم تحصيل أي مبلغ عند إتمام الطلب</footer>
      <Toast toast={toast} />
    </div>
  );
}
