import '@fontsource/noto-naskh-arabic/600.css';
import '@fontsource/noto-naskh-arabic/700.css';
import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import x from './kaaka.module.css';
import { PhoneStage, arCount, gDate, sar, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Link, Toast } from '../ui';

const PAGES = ['design', 'boxes', 'cart', 'orders'] as const;
type Page = (typeof PAGES)[number];

/* ───────── options ───────── */
type FlavorId = 'vanilla' | 'choco' | 'pistachio' | 'saffron' | 'redvelvet' | 'lotus';
type FrostId = 'blush' | 'cream' | 'raspberry' | 'mint' | 'sky' | 'lilac' | 'cocoa';
type ToppingId = 'none' | 'berries' | 'macarons' | 'blossoms' | 'sprinkles' | 'drip';

interface Flavor {
  id: FlavorId;
  name: string;
  sponge: string;
  filling: string;
  extra: number;
}

const FLAVORS: Flavor[] = [
  { id: 'vanilla', name: 'فانيلا', sponge: '#f6dc9a', filling: '#fff8e7', extra: 0 },
  { id: 'choco', name: 'شوكولاتة', sponge: '#6b3a26', filling: '#c58a62', extra: 0 },
  { id: 'redvelvet', name: 'ريد فيلفت', sponge: '#a81c35', filling: '#fff3ef', extra: 15 },
  { id: 'lotus', name: 'لوتس', sponge: '#c98a45', filling: '#8f5522', extra: 20 },
  { id: 'saffron', name: 'زعفران وحليب', sponge: '#f2b632', filling: '#fff1c9', extra: 25 },
  { id: 'pistachio', name: 'فستق (مكسرات)', sponge: '#a9bf5c', filling: '#e8efc4', extra: 30 },
];

const FROSTS: { id: FrostId; name: string; color: string; ink: string }[] = [
  { id: 'blush', name: 'وردي هادئ', color: '#f8b8cf', ink: '#6d0f32' },
  { id: 'cream', name: 'قشطة', color: '#fdf0d5', ink: '#7a2448' },
  { id: 'raspberry', name: 'توت', color: '#d81b60', ink: '#ffffff' },
  { id: 'mint', name: 'نعناعي', color: '#bfe6d3', ink: '#145240' },
  { id: 'sky', name: 'سماوي', color: '#bcdcf5', ink: '#173f66' },
  { id: 'lilac', name: 'تيني', color: '#C9A3A8', ink: '#4A2027' },
  { id: 'cocoa', name: 'كاكاو', color: '#7a4633', ink: '#fff4ea' },
];

const TOPPINGS: { id: ToppingId; name: string; price: number }[] = [
  { id: 'none', name: 'بلا زينة', price: 0 },
  { id: 'berries', name: 'فراولة', price: 35 },
  { id: 'macarons', name: 'ماكرون (مكسرات)', price: 45 },
  { id: 'blossoms', name: 'ورود سكرية', price: 40 },
  { id: 'sprinkles', name: 'حبيبات ملونة', price: 15 },
  { id: 'drip', name: 'صوص شوكولاتة', price: 25 },
];

const SIZES = [
  { tiers: 1, label: 'طبقة واحدة', serves: 12, base: 165, lead: 2 },
  { tiers: 2, label: 'طبقتان', serves: 25, base: 285, lead: 3 },
  { tiers: 3, label: 'ثلاث طبقات', serves: 45, base: 455, lead: 5 },
] as const;

const TEXT_PRICE = 20;
const TEXT_MAX = 18;
const VAT = 0.15; // prices already include it
const MAX_BOX = 9;

interface Design {
  tiers: 1 | 2 | 3;
  /** bottom tier first */
  flavors: [FlavorId, FlavorId, FlavorId];
  frost: FrostId;
  topping: ToppingId;
  text: string;
}

interface Cake extends Design {
  id: string;
}

const START: Design = { tiers: 2, flavors: ['vanilla', 'redvelvet', 'pistachio'], frost: 'blush', topping: 'berries', text: '' };

const flavorOf = (id: FlavorId) => FLAVORS.find((f) => f.id === id) ?? FLAVORS[0];
const frostOf = (id: FrostId) => FROSTS.find((f) => f.id === id) ?? FROSTS[0];
const toppingOf = (id: ToppingId) => TOPPINGS.find((t) => t.id === id) ?? TOPPINGS[0];
const sizeOf = (tiers: number) => SIZES[tiers - 1] ?? SIZES[0];

function priceOf(d: Design) {
  const flavors = d.flavors.slice(0, d.tiers).reduce((a, f) => a + flavorOf(f).extra, 0);
  return sizeOf(d.tiers).base + flavors + toppingOf(d.topping).price + (d.text.trim() ? TEXT_PRICE : 0);
}

const describe = (d: Design) =>
  `${sizeOf(d.tiers).label}: ${d.flavors
    .slice(0, d.tiers)
    .map((f) => flavorOf(f).name)
    .join('، ')}`;

/* ───────── sweets boxes ───────── */
type Piece = 'maamoul' | 'cupcake' | 'truffle' | 'cookie' | 'baklava' | 'date';
interface Box {
  id: string;
  name: string;
  count: number;
  price: number;
  piece: Piece;
  note: string;
}

const BOXES: Box[] = [
  { id: 'maamoul', name: 'معمول التمر', count: 24, price: 75, piece: 'maamoul', note: 'معمول سمن بتمر سكري' },
  { id: 'cupcake', name: 'كب كيك مشكل', count: 12, price: 96, piece: 'cupcake', note: '4 فانيلا، 4 شوكولاتة، 4 لوتس' },
  { id: 'truffle', name: 'ترافل شوكولاتة', count: 16, price: 88, piece: 'truffle', note: 'شوكولاتة 70% مع كاكاو' },
  { id: 'cookie', name: 'كوكيز بالزبدة', count: 18, price: 68, piece: 'cookie', note: 'زبدة وقطع شوكولاتة' },
  { id: 'baklava', name: 'بقلاوة الفستق', count: 30, price: 120, piece: 'baklava', note: 'فستق حلبي، قطر خفيف، يحتوي مكسرات' },
  { id: 'date', name: 'تمر محشو', count: 20, price: 82, piece: 'date', note: 'سكري بلوز وقشر برتقال، يحتوي مكسرات' },
];

/* ───────── orders ───────── */
const SLOTS = ['10 ص إلى 1 م', '1 م إلى 5 م', '5 م إلى 9 م'];
// start and end hour of each slot, same order as SLOTS
const SLOT_HOURS = [[10, 13], [13, 17], [17, 21]];
const BRANCHES = [
  { name: 'الياسمين، شارع أنس بن مالك (10 ص - 11 م)', open: 10, close: 23 },
  { name: 'الروضة، طريق خالد بن الوليد (9 ص - 10 م)', open: 9, close: 22 },
  { name: 'الملقا، مقابل جامع الحي (4 - 11 م)', open: 16, close: 23 },
];
const slotOpen = (branch: string, slot: string) => {
  const b = BRANCHES.find((z) => z.name === branch);
  const hours = SLOT_HOURS[SLOTS.indexOf(slot)];
  return !!b && !!hours && hours[0] >= b.open && hours[1] <= b.close;
};
const STAGES = ['استلمنا الطلب', 'نزيّن الطلب', 'جاهز للاستلام', 'تم الاستلام'];

/** local calendar date: the UTC date lags after midnight in Riyadh */
function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** order status follows the pickup date */
function stageOf(pickup: string) {
  const today = todayIso();
  if (pickup < today) return 3;
  if (pickup === today) return 2;
  return pickup === addDays(today, 1) ? 1 : 0;
}

interface Order {
  id: string;
  placed: string;
  pickup: string;
  slot: string;
  branch: string;
  name: string;
  phone: string;
  cakes: Cake[];
  boxes: Record<string, number>;
  subtotal: number;
  note: string;
}

function seedOrders(): Order[] {
  return [
    {
      id: 'KK-2647',
      placed: addDays(todayIso(), -2),
      pickup: addDays(todayIso(), 1),
      slot: SLOTS[2],
      branch: BRANCHES[0].name,
      name: 'سارة العتيبي',
      phone: '0553817046',
      cakes: [{ id: 'seed-a', tiers: 2, flavors: ['choco', 'lotus', 'vanilla'], frost: 'cream', topping: 'drip', text: 'عيد سعيد ريان' }],
      boxes: {},
      subtotal: 350,
      note: 'بدون مكسرات، عندنا حساسية.',
    },
    {
      id: 'KK-2389',
      placed: addDays(todayIso(), -24),
      pickup: addDays(todayIso(), -20),
      slot: SLOTS[1],
      branch: BRANCHES[1].name,
      name: 'سارة العتيبي',
      phone: '0553817046',
      cakes: [{ id: 'seed-b', tiers: 1, flavors: ['saffron', 'vanilla', 'vanilla'], frost: 'lilac', topping: 'blossoms', text: 'أحبك يا أمي' }],
      boxes: { maamoul: 1 },
      subtotal: 325,
      note: '',
    },
    {
      id: 'KK-291',
      placed: addDays(todayIso(), -11),
      pickup: addDays(todayIso(), -9),
      slot: SLOTS[2],
      branch: BRANCHES[2].name,
      name: 'سارة العتيبي',
      phone: '0553817046',
      cakes: [],
      boxes: { maamoul: 2, date: 1 },
      subtotal: 232,
      note: '',
    },
  ];
}

const boxCount = (boxes: Record<string, number>) => Object.values(boxes).reduce((a, n) => a + n, 0);
const boxesTotal = (boxes: Record<string, number>) => BOXES.reduce((a, b) => a + (boxes[b.id] ?? 0) * b.price, 0);
const piecesLabel = (n: number) => arCount(n, 'حبة واحدة', 'حبتان', 'حبات', 'حبة');

/* ───────── the cake ───────── */
const SHAPES: Record<number, { w: number; h: number }[]> = {
  1: [{ w: 188, h: 72 }],
  2: [{ w: 204, h: 62 }, { w: 136, h: 54 }],
  3: [{ w: 212, h: 54 }, { w: 158, h: 48 }, { w: 104, h: 42 }],
};
const BASE_Y = 232;

/** wavy frosting that drips over the front edge of a tier */
function dripPath(cx: number, top: number, rx: number, ry: number, deep: number) {
  const n = Math.round(rx / 9);
  const at = (i: number) => {
    const a = Math.PI * (1 - i / n);
    return { x: cx + rx * Math.cos(a), y: top + ry * Math.sin(a) };
  };
  let d = `M ${cx - rx} ${top}`;
  for (let i = 1; i <= n; i++) {
    const p = at(i - 1);
    const q = at(i);
    const len = deep * [1, 0.45, 0.8, 0.3, 1.35, 0.55][i % 6];
    d += ` C ${p.x} ${p.y + len * 1.4} ${q.x} ${q.y + len * 1.4} ${q.x} ${q.y}`;
  }
  return `${d} A ${rx} ${ry} 0 0 0 ${cx - rx} ${top} Z`;
}

function Topping({ kind, x: px, y, i }: { kind: ToppingId; x: number; y: number; i: number }) {
  if (kind === 'berries')
    return (
      <g transform={`translate(${px} ${y})`}>
        <path d="M0 6C-7 2-9-7-4-10c2-1.5 6-1.5 8 0 5 3 3 12-4 16z" fill="#e02443" />
        <path d="M-5-10 0-7l5-3-3-2-2 1-2-1z" fill="#2f8a47" />
        <circle cx="-2" cy="-4" r="0.8" fill="#ffd9a0" />
        <circle cx="2" cy="-1" r="0.8" fill="#ffd9a0" />
      </g>
    );
  if (kind === 'macarons') {
    const c = ['#E2C08D', '#B9C48A', '#D9A05B', '#C98A6B'][i % 4];
    return (
      <g transform={`translate(${px} ${y - 4})`}>
        <rect x="-9" y="-8" width="18" height="7" rx="3.5" fill={c} />
        <rect x="-8" y="-1.5" width="16" height="3" fill="#fff6e8" />
        <rect x="-9" y="1" width="18" height="6" rx="3" fill={c} />
      </g>
    );
  }
  if (kind === 'blossoms')
    return (
      <g transform={`translate(${px} ${y - 3})`}>
        {[0, 72, 144, 216, 288].map((a) => (
          <ellipse key={a} cy="-5" rx="3.6" ry="5" transform={`rotate(${a})`} fill={i % 2 ? '#E8CFA6' : '#FDFAF2'} stroke="#8C7F69" strokeWidth="0.6" />
        ))}
        <circle r="3" fill="#f5b400" />
      </g>
    );
  return null;
}

function Sprinkles({ cx, top, w, h }: { cx: number; top: number; w: number; h: number }) {
  const colors = ['#A32A22', '#D9A05B', '#2B5C7C', '#2F6B3A', '#FDFAF2'];
  return (
    <g>
      {Array.from({ length: Math.round(w / 6) }, (_, i) => {
        const px = cx - w / 2 + 8 + ((i * 47) % (w - 16));
        const py = top + 16 + ((i * 29) % (h - 22));
        return <rect key={i} x={px} y={py} width="6" height="2.4" rx="1.2" fill={colors[i % colors.length]} transform={`rotate(${(i * 53) % 180} ${px + 3} ${py + 1})`} />;
      })}
    </g>
  );
}

function CakeArt({ design, cut, notes, label, className }: { design: Design; cut?: boolean; notes?: boolean; label: string; className?: string }) {
  const frost = frostOf(design.frost);
  const shape = SHAPES[design.tiers];
  let bottom = BASE_Y;
  const tiers = shape.map((t, i) => {
    const top = bottom - t.h;
    const tier = { ...t, i, top, bottom, rx: t.w / 2, ry: t.w * 0.085 };
    bottom = top;
    return tier;
  });
  const cx = 150;
  const last = tiers[tiers.length - 1];
  const spots = design.topping === 'berries' || design.topping === 'macarons' || design.topping === 'blossoms';
  const count = design.tiers === 3 ? 4 : 5;
  const text = design.text.trim();
  return (
    <svg viewBox={notes ? '0 0 400 268' : '0 0 300 268'} className={className} role="img" aria-label={label}>
      <ellipse cx={cx} cy={256} rx="76" ry="8" fill="#E4D9C2" />
      <path d="M138 240h24l10 16h-44z" fill="#C9B48C" />
      <ellipse cx={cx} cy={BASE_Y + 7} rx="128" ry="20" fill="#C9B48C" />
      <ellipse cx={cx} cy={BASE_Y + 2} rx="128" ry="20" fill="#fff" stroke="#C9B48C" />
      {tiers.map((t) => {
        const fl = flavorOf(design.flavors[t.i]);
        const left = cx - t.rx;
        const body = `M ${left} ${t.top} V ${t.bottom} A ${t.rx} ${t.ry} 0 0 0 ${cx + t.rx} ${t.bottom} V ${t.top} Z`;
        const cw = Math.min(58, t.w * 0.34);
        const cutX = cx + t.rx - cw - 6;
        return (
          <g key={`${design.tiers}-${t.i}`}>
            <path d={body} fill={frost.color} />
            <path d={body} fill="#3A2412" opacity="0.07" />
            <ellipse cx={cx} cy={t.top} rx={t.rx} ry={t.ry} fill={frost.color} />
            <ellipse cx={cx} cy={t.top} rx={t.rx} ry={t.ry} fill="#fff" opacity="0.24" />
            {design.topping === 'drip' ? (
              <path d={dripPath(cx, t.top, t.rx, t.ry, 13)} fill="#5a2a1a" />
            ) : (
              <path d={dripPath(cx, t.top, t.rx, t.ry, 7)} fill="#fff" opacity="0.62" />
            )}
            {Array.from({ length: Math.round(t.w / 13) }, (_, k) => {
              const a = Math.PI * (1 - (k + 0.5) / Math.round(t.w / 13));
              return <circle key={k} cx={cx + t.rx * Math.cos(a)} cy={t.bottom + t.ry * Math.sin(a) - 2} r="4" fill="#fff" opacity="0.85" />;
            })}
            {design.topping === 'sprinkles' && <Sprinkles cx={cx} top={t.top + 6} w={t.w} h={t.h} />}
            {cut && (
              <g>
                <rect x={cutX} y={t.top + t.ry * 0.9} width={cw} height={t.h - 8} rx="4" fill={fl.sponge} stroke="#fff" strokeWidth="2.5" />
                {[0.34, 0.66].map((r) => (
                  <rect key={r} x={cutX + 1} y={t.top + t.ry * 0.9 + (t.h - 8) * r - 2.5} width={cw - 2} height="5" fill={fl.filling} />
                ))}
              </g>
            )}
          </g>
        );
      })}
      {notes &&
        tiers.map((t) => {
          const y = t.top + t.h / 2;
          return (
            <g key={`note-${t.i}`} className={x.callout}>
              <line x1={cx + t.rx} y1={y} x2="290" y2={y} />
              <text x="396" y={y + 4} direction="rtl" textAnchor="start">
                {flavorOf(design.flavors[t.i]).name}
              </text>
            </g>
          );
        })}
      {text && !cut && (
        <text
          x={cx}
          y={tiers[0].top + tiers[0].h * 0.66 + tiers[0].ry * 0.6}
          textAnchor="middle"
          direction="rtl"
          className={x.piping}
          fill={frost.ink}
          fontSize={Math.min(22, (tiers[0].w * 1.45) / Math.max(text.length, 6))}
        >
          {text}
        </text>
      )}
      {spots &&
        Array.from({ length: count }, (_, k) => {
          const u = k / (count - 1) - 0.5;
          const px = cx + u * last.w * 0.72;
          const py = last.top + (k % 2 ? -last.ry * 0.45 : last.ry * 0.3);
          return <Topping key={`${design.topping}-${k}`} kind={design.topping} x={px} y={py - 2} i={k} />;
        })}
      {spots &&
        tiers.slice(0, -1).map((t) =>
          [-1, 1].map((side) => <Topping key={`${t.i}${side}`} kind={design.topping} x={cx + side * (t.rx - 14)} y={t.top - 1} i={t.i + (side + 1) / 2} />),
        )}
    </svg>
  );
}

function BoxArt({ piece }: { piece: Piece }) {
  return (
    <svg viewBox="0 0 96 72" className={x.boxArt} aria-hidden="true">
      <rect x="2" y="6" width="92" height="64" rx="4" fill="#B99B6B" />
      <rect x="8" y="12" width="80" height="52" rx="2" fill="#F7F1E3" />
      {Array.from({ length: 6 }, (_, i) => {
        const px = 22 + (i % 3) * 26;
        const py = 25 + Math.floor(i / 3) * 26;
        return (
          <g key={i} transform={`translate(${px} ${py})`}>
            {piece === 'maamoul' && (
              <>
                <circle r="10" fill="#e2ad63" />
                <path d="M-6 0h12M0-6v12M-4-4l8 8M4-4l-8 8" stroke="#a96f2c" strokeWidth="1.2" />
              </>
            )}
            {piece === 'cupcake' && (
              <>
                <path d="M-7 1h14l-2 10h-10z" fill="#a3653f" />
                <path d="M-9 2c0-8 5-9 9-13 4 4 9 5 9 13z" fill={['#EFE0B8', '#D9A05B', '#C98A6B'][i % 3]} />
              </>
            )}
            {piece === 'truffle' && (
              <>
                <circle r="9" fill="#5a2a1a" />
                <path d="M-5-3q5 4 10-1" stroke="#c58a62" strokeWidth="1.5" fill="none" />
              </>
            )}
            {piece === 'cookie' && (
              <>
                <circle r="10" fill="#d99a4e" />
                <circle cx="-3" cy="-3" r="2" fill="#5a2a1a" />
                <circle cx="4" cy="1" r="2" fill="#5a2a1a" />
                <circle cx="-2" cy="5" r="1.6" fill="#5a2a1a" />
              </>
            )}
            {piece === 'baklava' && (
              <>
                <path d="M0-11 10 0 0 11-10 0z" fill="#d18a2e" />
                <circle r="3.5" fill="#7f9c33" />
              </>
            )}
            {piece === 'date' && (
              <>
                <ellipse rx="7" ry="10" transform="rotate(30)" fill="#6d2c17" />
                <ellipse rx="2.4" ry="5" transform="rotate(30)" fill="#f1dcb4" />
              </>
            )}
          </g>
        );
      })}
    </svg>
  );
}

function Stepper({ value, max, name, onChange }: { value: number; max: number; name: string; onChange: (n: number) => void }) {
  return (
    <div className={x.stepper}>
      <button type="button" onClick={() => onChange(value + 1)} disabled={value >= max} aria-label={`زيادة ${name}`}>
        <Icon name="plus" size={18} />
      </button>
      <span className={x.num} aria-live="polite">{value}</span>
      <button type="button" onClick={() => onChange(value - 1)} disabled={value <= 0} aria-label={`إنقاص ${name}`}>
        <Icon name="minus" size={18} />
      </button>
    </div>
  );
}

function Mark({ on }: { on: boolean }) {
  return <span className={x.mark}>{on && <Icon name="check" size={18} />}</span>;
}

/* ───────── builder ───────── */
const STEPS = [
  { id: 'size', label: 'الحجم' },
  { id: 'flavor', label: 'النكهة' },
  { id: 'color', label: 'اللون' },
  { id: 'top', label: 'الزينة' },
  { id: 'text', label: 'الكتابة' },
] as const;
type Step = (typeof STEPS)[number]['id'];

/** plain text of an order, for WhatsApp */
function orderText(o: Order) {
  const lines = [
    `طلب ${o.id}`,
    `الاستلام: ${gDate(o.pickup, { weekday: 'long', day: 'numeric', month: 'long' })}، ${o.slot}`,
    `الفرع: ${o.branch}`,
    `الاسم: ${o.name}`,
    `الجوال: ${o.phone}`,
  ];
  o.cakes.forEach((c, i) => {
    lines.push(
      '',
      `كعكة ${i + 1}: ${sizeOf(c.tiers).label}`,
      ...c.flavors.slice(0, c.tiers).map((f, k) => `طبقة ${k + 1}: ${flavorOf(f).name}`),
      `اللون: ${frostOf(c.frost).name}`,
      `الزينة: ${toppingOf(c.topping).name}`,
    );
    if (c.text) lines.push(`الكتابة: ${c.text}`);
  });
  const boxes = BOXES.filter((b) => o.boxes[b.id]).map((b) => `${b.name} × ${o.boxes[b.id]}`);
  if (boxes.length) lines.push('', ...boxes);
  if (o.note) lines.push('', `ملاحظات: ${o.note}`);
  lines.push('', `الإجمالي: ${sar(o.subtotal, 2)}`);
  return lines.join('\n');
}

/** calendar file for the pickup slot (floating local time) */
function icsHref(o: Order) {
  const day = o.pickup.replace(/-/g, '');
  const [from, to] = SLOT_HOURS[SLOTS.indexOf(o.slot)] ?? [10, 13];
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//kaaka//orders//AR',
    'BEGIN:VEVENT',
    `UID:${o.id}@kaaka`,
    `DTSTAMP:${o.placed.replace(/-/g, '')}T000000Z`,
    `DTSTART:${day}T${from}0000`,
    `DTEND:${day}T${to}0000`,
    `SUMMARY:استلام طلب ${o.id}`,
    `LOCATION:${o.branch.replace(/,/g, '\\,')}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
  return `data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}`;
}

const TIER_NAMES = ['السفلية', 'الوسطى', 'العلوية'];

function Builder({ design, onChange, onAdd }: { design: Design; onChange: (d: Design) => void; onAdd: () => void }) {
  const [step, setStep] = useState<Step>('size');
  const [guests, setGuests] = useState('20');
  const [tier, setTier] = useState(0);
  const active = Math.min(tier, design.tiers - 1);
  const size = sizeOf(design.tiers);
  const price = priceOf(design);
  const n = Number(guests);
  const validGuests = Number.isInteger(n) && n > 0;
  const fit = validGuests ? SIZES.find((z) => z.serves >= n) : undefined;
  const set = (patch: Partial<Design>) => onChange({ ...design, ...patch });
  const index = STEPS.findIndex((z) => z.id === step);

  const setFlavor = (id: FlavorId) => {
    const flavors: Design['flavors'] = [...design.flavors];
    flavors[active] = id;
    set({ flavors });
  };

  return (
    <div className={x.page}>
      <header className={x.hero}>
        <div className={x.heroHead}>
          <h1>كعكة جديدة</h1>
          <span className={x.serves}>تكفي {size.serves} شخصاً</span>
        </div>
        <CakeArt
          design={design}
          cut={step === 'flavor'}
          notes
          className={x.cake}
          label={`معاينة الكعكة: ${describe(design)}، لون ${frostOf(design.frost).name}، ${toppingOf(design.topping).name}${design.text.trim() ? `، مكتوب عليها ${design.text.trim()}` : ''}`}
        />
      </header>

      <div className={x.steps} role="group" aria-label="خطوات التصميم">
        {STEPS.map((z) => (
          <button key={z.id} type="button" aria-pressed={step === z.id} onClick={() => setStep(z.id)}>
            {z.label}
          </button>
        ))}
      </div>

      <section className={x.panel} aria-label={STEPS[index].label}>
        {step === 'size' && (
          <>
            <div className={x.choices}>
              {SIZES.map((z) => (
                <button key={z.tiers} type="button" className={x.choice} aria-pressed={design.tiers === z.tiers} onClick={() => set({ tiers: z.tiers })}>
                  <Mark on={design.tiers === z.tiers} />
                  <strong>{z.label}</strong>
                  <span>تكفي {z.serves}</span>
                  <span className={x.price}>{sar(z.base)}</span>
                </button>
              ))}
            </div>
            <label className={x.field}>
              <span>عدد الأشخاص</span>
              <input className={x.input} inputMode="numeric" value={guests} onChange={(e) => setGuests(e.target.value.replace(/\D/g, '').slice(0, 3))} />
            </label>
            <p className={x.advice} role="status">
              {!validGuests
                ? 'اكتب عدد الأشخاص.'
                : fit
                  ? `${arCount(n, 'شخص واحد', 'شخصان', 'أشخاص', 'شخصاً')}: ${fit.label} (تكفي ${fit.serves})`
                  : 'أكثر من 45: أضف كعكة ثانية أو علب حلويات.'}
            </p>
            {fit && fit.tiers !== design.tiers && (
              <button type="button" className={x.btn} onClick={() => set({ tiers: fit.tiers })}>
                اختر: {fit.label}
              </button>
            )}
          </>
        )}

        {step === 'flavor' && (
          <>
            {design.tiers > 1 && (
              <div className={x.tierTabs} role="group" aria-label="اختر الطبقة">
                {Array.from({ length: design.tiers }, (_, i) => (
                  <button key={i} type="button" aria-pressed={active === i} onClick={() => setTier(i)}>
                    <strong>{design.tiers === 2 && i === 1 ? TIER_NAMES[2] : TIER_NAMES[i]}</strong>
                    <span>{flavorOf(design.flavors[i]).name}</span>
                  </button>
                ))}
              </div>
            )}
            <div className={x.flavors}>
              {FLAVORS.map((f) => (
                <button key={f.id} type="button" className={x.flavor} aria-pressed={design.flavors[active] === f.id} onClick={() => setFlavor(f.id)}>
                  <Mark on={design.flavors[active] === f.id} />
                  <i aria-hidden="true">
                    <b style={{ background: f.sponge }} />
                    <b style={{ background: f.filling }} />
                    <b style={{ background: f.sponge }} />
                  </i>
                  <strong>{f.name}</strong>
                  <span className={x.price}>{f.extra ? `+ ${sar(f.extra)}` : 'ضمن السعر'}</span>
                </button>
              ))}
            </div>
          </>
        )}

        {step === 'color' && (
          <div className={x.swatches}>
            {FROSTS.map((f) => (
              <button key={f.id} type="button" className={x.swatch} aria-pressed={design.frost === f.id} onClick={() => set({ frost: f.id })}>
                <i style={{ background: f.color, color: f.ink }}>{design.frost === f.id && <Icon name="check" size={22} />}</i>
                <span>{f.name}</span>
              </button>
            ))}
          </div>
        )}

        {step === 'top' && (
          <div className={x.toppings}>
            {TOPPINGS.map((t) => (
              <button key={t.id} type="button" className={x.choice} aria-pressed={design.topping === t.id} onClick={() => set({ topping: t.id })}>
                <Mark on={design.topping === t.id} />
                <strong>{t.name}</strong>
                <span className={x.price}>{t.price ? `+ ${sar(t.price)}` : 'بدون إضافة'}</span>
              </button>
            ))}
          </div>
        )}

        {step === 'text' && (
          <>
            <label className={x.field}>
              <span>العبارة على الكعكة (اختياري، + {sar(TEXT_PRICE)})</span>
              <input
                className={x.input}
                value={design.text}
                maxLength={TEXT_MAX}
                aria-describedby="kk-count"
                placeholder="مثلاً: ألف مبروك"
                onChange={(e) => set({ text: e.target.value })}
              />
            </label>
            <p id="kk-count" className={x.hint}>
              {design.text.length >= TEXT_MAX ? 'بلغت الحد الأقصى: ' : 'المتاح: '}
              <span className={x.num}>{design.text.length}/{TEXT_MAX}</span>
            </p>
            <div className={x.phrases}>
              {['ألف مبروك', 'عيد ميلاد سعيد', 'مبروك التخرج', 'حمدالله عالسلامة'].map((p) => (
                <button key={p} type="button" onClick={() => set({ text: p })}>{p}</button>
              ))}
              {design.text && (
                <button type="button" onClick={() => set({ text: '' })}>بلا كتابة</button>
              )}
            </div>
          </>
        )}

        {index < STEPS.length - 1 && (
          <button type="button" className={x.next} onClick={() => setStep(STEPS[index + 1].id)}>
            التالي: {STEPS[index + 1].label}
            <Icon name="chevL" size={18} />
          </button>
        )}
      </section>

      <div className={x.dock}>
        <div>
          <strong aria-live="polite">{sar(price)}</strong>
          <span>شامل الضريبة، يُطلب قبل {arCount(size.lead, 'يوم', 'يومين', 'أيام', 'يوماً')}</span>
        </div>
        <button type="button" className={x.primary} onClick={onAdd}>أضف إلى السلة</button>
      </div>
    </div>
  );
}

/* ───────── checkout ───────── */
interface Details {
  pickup: string;
  slot: string;
  branch: string;
  name: string;
  phone: string;
  note: string;
}

function Checkout({ lead, subtotal, pending, onSubmit }: { lead: number; subtotal: number; pending: boolean; onSubmit: (d: Details) => void }) {
  const min = addDays(todayIso(), lead);
  const [pickup, setPickup] = useState('');
  const [slot, setSlot] = useState('');
  const [branch, setBranch] = useState(BRANCHES[0].name);
  const [note, setNote] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [tried, setTried] = useState(false);

  const errors = {
    pickup: !pickup ? 'اختر يوم الاستلام.' : pickup < min ? `أقرب موعد لطلبك ${gDate(min, { weekday: 'long', day: 'numeric', month: 'long' })}.` : pickup > addDays(todayIso(), 60) ? 'نستقبل المواعيد خلال 60 يوماً.' : '',
    slot: !slot ? 'اختر وقت الاستلام.' : slotOpen(branch, slot) ? '' : 'الفرع مغلق في هذا الوقت.',
    name: name.trim().length >= 3 ? '' : 'اكتب الاسم، 3 أحرف على الأقل.',
    phone: /^05\d{8}$/.test(phone) ? '' : 'رقم الجوال 10 أرقام ويبدأ بـ 05.',
  };
  const err = (key: keyof typeof errors, always = false) =>
    (tried || always) && errors[key] ? (
      <p className={x.error} role="alert">
        <Icon name="alert" size={15} />
        {errors[key]}
      </p>
    ) : null;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (Object.values(errors).some(Boolean)) return;
    onSubmit({ pickup, slot, branch, name: name.trim(), phone, note: note.trim() });
  };

  return (
    <form className={x.form} onSubmit={submit} noValidate>
      <h2>موعد الاستلام</h2>
      <div className={x.days}>
        {Array.from({ length: 4 }, (_, i) => addDays(min, i)).map((d) => (
          <button key={d} type="button" aria-pressed={pickup === d} onClick={() => setPickup(d)}>
            <span>{gDate(d, { weekday: 'long' })}</span>
            <strong>{gDate(d, { day: 'numeric', month: 'short' })}</strong>
          </button>
        ))}
      </div>
      <label className={x.field}>
        <span>أو اختر تاريخاً آخر</span>
        <input className={x.input} type="date" min={min} max={addDays(todayIso(), 60)} value={pickup} onChange={(e) => setPickup(e.target.value)} />
      </label>
      {err('pickup', pickup !== '')}
      <label className={x.field}>
        <span>الفرع</span>
        <select className={x.input} value={branch} onChange={(e) => setBranch(e.target.value)}>
          {BRANCHES.map((z) => <option key={z.name}>{z.name}</option>)}
        </select>
      </label>
      <label className={x.field}>
        <span>الوقت</span>
        <select className={x.input} value={slot} onChange={(e) => setSlot(e.target.value)}>
          <option value="">اختر الوقت</option>
          {SLOTS.map((z) => <option key={z} value={z} disabled={!slotOpen(branch, z)}>{z}</option>)}
        </select>
      </label>
      {err('slot')}
      <label className={x.field}>
        <span>الاسم</span>
        <input className={x.input} value={name} autoComplete="off" onChange={(e) => setName(e.target.value)} />
      </label>
      {err('name')}
      <label className={x.field}>
        <span>رقم الجوال</span>
        <input className={x.input} inputMode="tel" dir="ltr" value={phone} placeholder="05XXXXXXXX" autoComplete="off" onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))} />
      </label>
      {err('phone')}
      <label className={x.field}>
        <span>ملاحظات وحساسية</span>
        <textarea className={`${x.input} ${x.note}`} value={note} maxLength={200} rows={3} onChange={(e) => setNote(e.target.value)} />
      </label>
      <Totals subtotal={subtotal} />
      <button type="submit" className={x.primary} disabled={pending}>
        {pending ? 'جارٍ الإرسال…' : 'أرسل الطلب (الدفع بالفرع)'}
      </button>
    </form>
  );
}

function Totals({ subtotal }: { subtotal: number }) {
  return (
    <dl className={x.totals}>
      <div className={x.grand}><dt>الإجمالي</dt><dd>{sar(subtotal, 2)}</dd></div>
      <div><dt>منها ضريبة 15%</dt><dd>{sar((subtotal * VAT) / (1 + VAT), 2)}</dd></div>
    </dl>
  );
}

/* ───────── app ───────── */
const TITLES: Record<Page, string> = { design: 'كعكة جديدة', boxes: 'علب الحلويات', cart: 'السلة', orders: 'طلباتي' };

const NAV: Record<Page, string> = { design: 'التصميم', boxes: 'العلب', cart: 'السلة', orders: 'طلباتي' };

function Blank({ title, hint, action }: { title: string; hint: string; action?: ReactNode }) {
  return (
    <div className={x.empty}>
      <strong>{title}</strong>
      <p>{hint}</p>
      {action}
    </div>
  );
}

interface Undo {
  text: string;
  restore: () => void;
}

export default function Kaaka() {
  const { page, param, go, href } = useRoute('kaaka', PAGES, PAGES[0]);
  useTitle(`كعكة | ${TITLES[page]}`);
  const [design, setDesign] = usePersisted<Design>('kaaka:draft', START);
  const [cakes, setCakes] = usePersisted<Cake[]>('kaaka:cakes', []);
  const [boxes, setBoxes] = usePersisted<Record<string, number>>('kaaka:boxes', {});
  const [orders, setOrders] = usePersisted<Order[]>('kaaka:orders-v2', seedOrders);
  const [undo, setUndo] = useState<Undo | null>(null);
  const [fallback, setFallback] = useState('');
  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), 8000);
    return () => clearTimeout(t);
  }, [undo]);
  const [toast, show] = useToast();
  const [pending, run] = usePending();

  useStartBlank(() => {
    const seeded = new Set(seedOrders().map((o) => o.id));
    setOrders((list) => list.filter((o) => !seeded.has(o.id)));
    setUndo(null);
    show('حُذف سجل الطلبات');
  });

  const subtotal = cakes.reduce((a, c) => a + priceOf(c), 0) + boxesTotal(boxes);
  const items = cakes.length + boxCount(boxes);
  const lead = cakes.reduce((a, c) => Math.max(a, sizeOf(c.tiers).lead), 1);
  const order = page === 'orders' && param ? orders.find((o) => o.id === param) : undefined;

  const addCake = () => {
    setUndo(null);
    setCakes((list) => [...list, { ...design, text: design.text.trim(), id: uid() }]);
    show('أضيفت الكعكة إلى السلة');
    go('cart');
  };

  const writeQty = (id: string, n: number) =>
    setBoxes((all) => {
      const next = { ...all, [id]: Math.max(0, Math.min(MAX_BOX, n)) };
      if (!next[id]) delete next[id];
      return next;
    });

  const setQty = (id: string, n: number) => {
    const before = boxes[id] ?? 0;
    writeQty(id, n);
    if (before && n <= 0) setUndo({ text: 'حُذفت العلبة', restore: () => writeQty(id, before) });
    else setUndo(null);
  };

  const place = (d: Details) =>
    run(() => {
      const no = orders.reduce((a, o) => Math.max(a, Number(o.id.slice(3))), 2647) + 3 + Math.floor(Math.random() * 7);
      const id = `KK-${no}`;
      setOrders((list) => [{ id, placed: todayIso(), cakes, boxes, subtotal, ...d }, ...list]);
      setCakes([]);
      setBoxes({});
      setUndo(null);
      show(`وصلنا الطلب ${id}`);
      go('orders', id);
    }, 900);

  const load = (c: Cake) => {
    const { id: _, ...rest } = c;
    void _;
    setDesign(rest);
    go('design');
  };

  const editLine = (c: Cake) => {
    setCakes((list) => list.filter((z) => z.id !== c.id));
    load(c);
  };

  const removeCake = (c: Cake) => {
    const at = cakes.indexOf(c);
    setCakes((list) => list.filter((z) => z.id !== c.id));
    setUndo({ text: 'حُذفت الكعكة', restore: () => setCakes((list) => [...list.slice(0, at), c, ...list.slice(at)]) });
  };

  const cancelOrder = (o: Order) => {
    const at = orders.indexOf(o);
    setOrders((list) => list.filter((z) => z.id !== o.id));
    setUndo({ text: `أُلغي الطلب ${o.id}`, restore: () => setOrders((list) => [...list.slice(0, at), o, ...list.slice(at)]) });
    go('orders');
  };

  const copy = async (o: Order) => {
    const text = orderText(o);
    try {
      await navigator.clipboard.writeText(text);
      setFallback('');
      setUndo(null);
      show('نُسخ الطلب');
    } catch {
      setFallback(text);
    }
  };

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      aside={
        <div className={x.aside}>
          <p>كعكة</p>
          <span>الطلب قبل يومين على الأقل للكعك، ويوم واحد للعلب.</span>
        </div>
      }
      tabs={
        <nav className={x.nav} aria-label="أقسام التطبيق">
          {PAGES.map((id) => (
            <Link key={id} to={href(id)} go={() => go(id)} current={page === id}>
              {NAV[id]}
              {id === 'cart' && items > 0 && <span className={x.num}>({items})</span>}
            </Link>
          ))}
        </nav>
      }
      overlay={
        <>
          {undo ? (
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
          ) : (
            <Toast toast={toast} />
          )}
        </>
      }
    >
      {page === 'design' && <Builder design={design} onChange={setDesign} onAdd={addCake} />}

      {page === 'boxes' && (
        <div className={x.page}>
          <header className={x.head}>
            <h1>علب الحلويات</h1>
          </header>
          <ul className={x.boxes}>
            {BOXES.map((b) => (
              <li key={b.id}>
                <BoxArt piece={b.piece} />
                <div className={x.boxInfo}>
                  <h2>{b.name}</h2>
                  <p>{b.note}</p>
                  <p>{piecesLabel(b.count)}</p>
                </div>
                <strong className={x.boxPrice}>{sar(b.price)}</strong>
                {boxes[b.id] ? (
                  <Stepper value={boxes[b.id]} max={MAX_BOX} name={b.name} onChange={(n) => setQty(b.id, n)} />
                ) : (
                  <button type="button" className={x.add} onClick={() => setQty(b.id, 1)} aria-label={`أضف ${b.name}`}>
                    <Icon name="plus" size={18} />
                    أضف
                  </button>
                )}
              </li>
            ))}
          </ul>
          {items > 0 && (
            <div className={x.dock}>
              <div>
                <strong>{sar(subtotal)}</strong>
                <span>{arCount(items, 'صنف واحد', 'صنفان', 'أصناف', 'صنفاً')} في السلة</span>
              </div>
              <Link to={href('cart')} go={() => go('cart')} className={x.primary}>إلى السلة</Link>
            </div>
          )}
        </div>
      )}

      {page === 'cart' && (
        <div className={x.page}>
          <header className={x.head}>
            <h1>السلة</h1>
          </header>
          {items === 0 ? (
            <Blank
              title="سلتك فارغة"
              hint="أضف كعكة أو علبة حلويات."
              action={<Link to={href('design')} go={() => go('design')} className={x.primary}>كعكة جديدة</Link>}
            />
          ) : (
            <>
              <ul className={x.lines}>
                {cakes.map((c) => (
                  <li key={c.id}>
                    <CakeArt design={c} className={x.thumb} label={`كعكة ${describe(c)}`} />
                    <div>
                      <h2>كعكة</h2>
                      <p>{describe(c)}</p>
                      <p>{frostOf(c.frost).name}، {toppingOf(c.topping).name}{c.text && `، «${c.text}»`}</p>
                      <strong>{sar(priceOf(c))}</strong>
                      <button type="button" className={x.edit} onClick={() => editLine(c)}>عدّل</button>
                    </div>
                    <button type="button" className={x.icon} onClick={() => removeCake(c)} aria-label="حذف الكعكة">
                      <Icon name="trash" size={20} />
                    </button>
                  </li>
                ))}
                {BOXES.filter((b) => boxes[b.id]).map((b) => (
                  <li key={b.id}>
                    <BoxArt piece={b.piece} />
                    <div>
                      <h2>{b.name}</h2>
                      <strong>{sar(b.price * boxes[b.id])}</strong>
                    </div>
                    <Stepper value={boxes[b.id]} max={MAX_BOX} name={b.name} onChange={(n) => setQty(b.id, n)} />
                  </li>
                ))}
              </ul>
              <Checkout lead={lead} subtotal={subtotal} pending={pending} onSubmit={place} />
            </>
          )}
        </div>
      )}

      {page === 'orders' && !param && (
        <div className={x.page}>
          <header className={x.head}>
            <h1>طلباتي</h1>
          </header>
          {orders.length === 0 ? (
            <Blank
              title="لا توجد طلبات بعد"
              hint="تظهر هنا الطلبات وحالتها."
              action={<Link to={href('design')} go={() => go('design')} className={x.primary}>كعكة جديدة</Link>}
            />
          ) : (
            <ul className={x.orders}>
              {orders.map((o) => (
                <li key={o.id}>
                  <Link to={href('orders', o.id)} go={() => go('orders', o.id)} className={x.order}>
                    {o.cakes[0] ? <CakeArt design={o.cakes[0]} className={x.thumb} label={`كعكة ${describe(o.cakes[0])}`} /> : <BoxArt piece={BOXES.find((b) => o.boxes[b.id])?.piece ?? 'maamoul'} />}
                    <div>
                      <strong>طلب <span className={x.num}>{o.id}</span></strong>
                      <span>الاستلام {gDate(o.pickup, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
                      <span className={x.total}>{sar(o.subtotal, 2)}</span>
                      <em className={stageOf(o.pickup) === 3 ? x.done : x.live}>
                        <Icon name={stageOf(o.pickup) >= 2 ? 'check' : 'clock'} size={14} />
                        {STAGES[stageOf(o.pickup)]}
                      </em>
                    </div>
                    <Icon name="chevL" size={18} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {page === 'orders' && param && (
        <div className={x.page}>
          <Link to={href('orders')} go={() => go('orders')} className={x.back}>
            <Icon name="arrowR" size={18} />
            كل الطلبات
          </Link>
          {!order ? (
            <>
              <h1 className={x.srTitle}>طلب غير موجود</h1>
              <Blank title="لم نجد هذا الطلب" hint="أُلغي الطلب أو الرابط قديم." />
            </>
          ) : (
            <>
              <header className={x.head}>
                <h1>طلب <span className={x.num}>{order.id}</span></h1>
              </header>
              <dl className={x.defs}>
                <div><dt>الاستلام</dt><dd>{gDate(order.pickup, { weekday: 'long', day: 'numeric', month: 'long' })}، {order.slot}</dd></div>
                <div><dt>الفرع</dt><dd>{order.branch}</dd></div>
                <div><dt>الاسم</dt><dd>{order.name}</dd></div>
                <div><dt>الجوال</dt><dd><span className={x.num}>{order.phone}</span></dd></div>
              </dl>
              {order.note && <p className={x.advice}>ملاحظات: {order.note}</p>}
              <button type="button" className={x.primary} onClick={() => copy(order)}>
                <Icon name="copy" size={16} />
                انسخ للواتساب
              </button>
              {fallback.startsWith(`طلب ${order.id}\n`) && (
                <label className={x.field}>
                  <span>تعذّر النسخ، حدّد النص وانسخه</span>
                  <textarea className={`${x.input} ${x.note}`} readOnly rows={8} value={fallback} onFocus={(e) => e.target.select()} />
                </label>
              )}
              <a className={x.ics} href={icsHref(order)} download={`${order.id}.ics`}>أضف للتقويم</a>
              <ol className={x.track} aria-label="حالة الطلب">
                {STAGES.map((label, i) => (
                  <li key={label} data-state={i < stageOf(order.pickup) ? 'past' : i === stageOf(order.pickup) ? 'now' : 'next'} aria-current={i === stageOf(order.pickup) ? 'step' : undefined}>
                    <span aria-hidden="true" />
                    {label}
                  </li>
                ))}
              </ol>
              <ul className={x.lines}>
                {order.cakes.map((c) => (
                  <li key={c.id} className={x.wide}>
                    <CakeArt design={c} cut notes className={x.cake} label={`كعكة ${describe(c)}`} />
                    <div>
                      <p>{describe(c)}</p>
                      <p>{frostOf(c.frost).name}، {toppingOf(c.topping).name}</p>
                      {c.text && <p className={x.written}>الكتابة: «{c.text}»</p>}
                    </div>
                    <button type="button" className={x.btn} onClick={() => load(c)}>
                      <Icon name="copy" size={16} />
                      كرّرها
                    </button>
                  </li>
                ))}
                {BOXES.filter((b) => order.boxes[b.id]).map((b) => (
                  <li key={b.id}>
                    <BoxArt piece={b.piece} />
                    <div>
                      <h2>{b.name}</h2>
                      <p>العدد: <span className={x.num}>{order.boxes[b.id]}</span></p>
                    </div>
                  </li>
                ))}
              </ul>
              <Totals subtotal={order.subtotal} />
              {stageOf(order.pickup) === 0 && (
                <button type="button" className={x.dangerBtn} onClick={() => cancelOrder(order)}>ألغِ الطلب</button>
              )}
            </>
          )}
        </div>
      )}
    </PhoneStage>
  );
}
