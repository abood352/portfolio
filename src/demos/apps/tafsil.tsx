import '@fontsource/noto-kufi-arabic/400.css';
import '@fontsource/noto-kufi-arabic/500.css';
import '@fontsource/noto-kufi-arabic/700.css';
import '@fontsource/noto-kufi-arabic/800.css';
import { useId, useState, type FormEvent } from 'react';
import x from './tafsil.module.css';
import { Empty, PhoneStage, Sheet, TabBar, arCount, gDate, sar, timeLabel, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';

const PAGES = ['design', 'fabrics', 'measures', 'orders', 'order'] as const;
type Page = (typeof PAGES)[number];
type Tab = 'design' | 'fabrics' | 'measures' | 'orders';
type Route = ReturnType<typeof useRoute<Page>>;

/* ───────── garment options ───────── */
type Collar = 'band' | 'fold' | 'round';
type Cuff = 'plain' | 'button' | 'french';
type Pocket = 'square' | 'curve' | 'pen' | 'none';
type Placket = 'hidden' | 'buttons' | 'zip';
type Part = 'collar' | 'cuff' | 'pocket' | 'placket';
interface Cut {
  collar: Collar;
  cuff: Cuff;
  pocket: Pocket;
  placket: Placket;
  gold: boolean;
}
interface Design extends Cut {
  fabric: string;
  color: number;
}
interface Option<T extends string = string> {
  id: T;
  label: string;
  extra: number;
}
const PARTS: { id: Part; label: string; options: Option[] }[] = [
  {
    id: 'collar',
    label: 'الياقة',
    options: [
      { id: 'band', label: 'سادة واقفة', extra: 0 },
      { id: 'fold', label: 'قلاب', extra: 20 },
      { id: 'round', label: 'دائرية', extra: 0 },
    ],
  },
  {
    id: 'cuff',
    label: 'الكم',
    options: [
      { id: 'plain', label: 'سادة', extra: 0 },
      { id: 'button', label: 'بزرار', extra: 15 },
      { id: 'french', label: 'كبك', extra: 35 },
    ],
  },
  {
    id: 'pocket',
    label: 'الجيب',
    options: [
      { id: 'square', label: 'مربع', extra: 0 },
      { id: 'curve', label: 'مقوّس', extra: 0 },
      { id: 'pen', label: 'بفتحة قلم', extra: 10 },
      { id: 'none', label: 'بلا جيب', extra: 0 },
    ],
  },
  {
    id: 'placket',
    label: 'الجبزور',
    options: [
      { id: 'hidden', label: 'مخفي', extra: 0 },
      { id: 'buttons', label: 'أزرار ظاهرة', extra: 0 },
      { id: 'zip', label: 'سحّاب', extra: 15 },
    ],
  },
];
const optionOf = (part: Part, id: string) => PARTS.find((p) => p.id === part)?.options.find((o) => o.id === id);

/* ───────── fabrics ───────── */
type Season = 'summer' | 'winter';
type Weave = 'plain' | 'twill' | 'stripe' | 'herring';
interface Fabric {
  id: string;
  name: string;
  kind: string;
  season: Season;
  weight: number;
  price: number;
  weave: Weave;
  colors: { name: string; hex: string }[];
  stock: number;
}
const FABRICS: Fabric[] = [
  { id: 'ghaim', name: 'غيم', kind: 'قطن ممزوج خفيف', season: 'summer', weight: 120, price: 38, weave: 'plain', stock: 60, colors: [{ name: 'أبيض ناصع', hex: '#fbfbf8' }, { name: 'أبيض سكري', hex: '#f1ead9' }, { name: 'سماوي هادئ', hex: '#d5e3ee' }] },
  { id: 'nasim', name: 'نسيم', kind: 'كتان مغسول', season: 'summer', weight: 145, price: 52, weave: 'stripe', stock: 24, colors: [{ name: 'رملي', hex: '#dccfb4' }, { name: 'حجري', hex: '#c9c8c0' }, { name: 'أبيض', hex: '#f7f6f1' }] },
  { id: 'sadu', name: 'رواق', kind: 'قطن طويل التيلة', season: 'summer', weight: 135, price: 68, weave: 'twill', stock: 41, colors: [{ name: 'أبيض لؤلؤي', hex: '#f6f4ef' }, { name: 'رمادي فاتح', hex: '#d3d6da' }] },
  { id: 'daffa', name: 'دفء', kind: 'صوف ممزوج', season: 'winter', weight: 240, price: 84, weave: 'herring', stock: 33, colors: [{ name: 'كحلي', hex: '#2b3a55' }, { name: 'بني قهوة', hex: '#5b4334' }, { name: 'رصاصي', hex: '#5d646e' }] },
  { id: 'shita', name: 'سهر', kind: 'فسكوز ثقيل', season: 'winter', weight: 210, price: 61, weave: 'twill', stock: 18, colors: [{ name: 'زيتي', hex: '#5c6148' }, { name: 'فحمي', hex: '#363b43' }, { name: 'بيج', hex: '#c8b08c' }] },
  { id: 'harir', name: 'بريق', kind: 'قطن بلمعة', season: 'winter', weight: 190, price: 95, weave: 'plain', stock: 0, colors: [{ name: 'عاجي', hex: '#efe6cf' }, { name: 'أسود', hex: '#23262c' }] },
];
const fabricById = (id: string) => FABRICS.find((f) => f.id === id) ?? FABRICS[0];
const SEASONS: { id: Season | 'all'; label: string }[] = [
  { id: 'all', label: 'الكل' },
  { id: 'summer', label: 'صيفي' },
  { id: 'winter', label: 'شتوي' },
];

/* ───────── measurements ───────── */
type Key = 'length' | 'shoulder' | 'sleeve' | 'chest' | 'waist' | 'neck' | 'wrist';
type Measures = Record<Key, number>;
const FIELDS: { id: Key; label: string; min: number; max: number; how: string }[] = [
  { id: 'length', label: 'الطول', min: 60, max: 175, how: 'من أعلى الكتف عند الرقبة حتى الكاحل.' },
  { id: 'shoulder', label: 'الكتف', min: 24, max: 60, how: 'من طرف الكتف إلى الطرف الآخر من الخلف.' },
  { id: 'sleeve', label: 'طول الكم', min: 28, max: 75, how: 'من طرف الكتف حتى عظمة الرسغ والذراع مرتخية.' },
  { id: 'chest', label: 'الصدر', min: 52, max: 160, how: 'محيط أعرض جزء من الصدر، مع إصبعين للراحة.' },
  { id: 'waist', label: 'الوسط', min: 46, max: 160, how: 'محيط الوسط فوق السرة دون شد الشريط.' },
  { id: 'neck', label: 'الرقبة', min: 24, max: 50, how: 'محيط قاعدة الرقبة.' },
  { id: 'wrist', label: 'الرسغ', min: 11, max: 24, how: 'محيط الرسغ فوق العظمة.' },
];
interface Profile {
  id: string;
  name: string;
  relation: string;
  m: Measures;
  updated: string;
}
const RELATIONS = ['ابن', 'والد', 'أخ', 'قريب'];
const seedProfiles = (): Profile[] => [
  { id: 'fahad', name: 'فهد', relation: 'أنا', updated: addDays(todayIso(), -34), m: { length: 148, shoulder: 47, sleeve: 63, chest: 108, waist: 98, neck: 40, wrist: 18 } },
  { id: 'salman', name: 'سلمان', relation: 'ابن', updated: addDays(todayIso(), -190), m: { length: 96, shoulder: 32, sleeve: 41, chest: 72, waist: 66, neck: 29, wrist: 14 } },
  { id: 'nasser', name: 'أبو فهد', relation: 'والد', updated: addDays(todayIso(), -61), m: { length: 143, shoulder: 46, sleeve: 61, chest: 112, waist: 106, neck: 42, wrist: 19 } },
];

/* ───────── orders ───────── */
interface Fitting {
  date: string;
  time: number;
}
interface Order {
  id: string;
  who: string;
  measures: Measures;
  design: Design;
  qty: number;
  total: number;
  stage: number;
  created: string;
  due: string;
  fitting: Fitting | null;
  note: string;
}
const STAGES = [
  { label: 'استلمنا الطلب', hint: 'يراجع المعلم التفاصيل والمقاسات.' },
  { label: 'القص', hint: 'يقص القماش على مقاسك.' },
  { label: 'الخياطة', hint: 'تركيب الياقة والأكمام والجبزور.' },
  { label: 'البروفة', hint: 'تجربة الثوب في المحل قبل اللمسات الأخيرة.' },
  { label: 'جاهز للاستلام', hint: 'مكوي ومغلف وينتظرك.' },
  { label: 'تم التسليم', hint: 'نتمنى أن يعجبك.' },
];
const FIT_STAGE = 3;
const DONE = 5;
const TIMES = [600, 660, 990, 1050, 1140, 1230];
const SHOP = 'مشغل تفصيل، حي الياسمين، الرياض';

const seedOrders = (): Order[] => {
  const [me, son, dad] = seedProfiles();
  return [
    { id: 'TF-3107', who: me.name, measures: me.m, design: { collar: 'fold', cuff: 'french', pocket: 'pen', placket: 'hidden', gold: false, fabric: 'daffa', color: 0 }, qty: 1, total: 615, stage: 3, created: addDays(todayIso(), -9), due: addDays(todayIso(), 6), fitting: null, note: '' },
    { id: 'TF-3098', who: son.name, measures: son.m, design: { collar: 'band', cuff: 'plain', pocket: 'square', placket: 'buttons', gold: false, fabric: 'ghaim', color: 0 }, qty: 2, total: 530, stage: 2, created: addDays(todayIso(), -5), due: addDays(todayIso(), 8), fitting: { date: addDays(todayIso(), new Date(`${addDays(todayIso(), 3)}T00:00:00`).getDay() === 5 ? 4 : 3), time: 1050 }, note: 'يفضل الأكمام أوسع قليلاً.' },
    { id: 'TF-2961', who: dad.name, measures: dad.m, design: { collar: 'round', cuff: 'button', pocket: 'curve', placket: 'zip', gold: true, fabric: 'nasim', color: 1 }, qty: 1, total: 410, stage: 5, created: addDays(todayIso(), -52), due: addDays(todayIso(), -38), fitting: null, note: '' },
  ];
};

const SEED_DESIGN: Design = { collar: 'band', cuff: 'button', pocket: 'square', placket: 'hidden', gold: true, fabric: 'ghaim', color: 0 };

const metresFor = (m: Measures) => Math.ceil(((m.length * 2 + m.sleeve + 30) / 100) * 4) / 4;
const TAILORING = 140;
function priceOf(design: Design, m: Measures, qty: number) {
  const cloth = fabricById(design.fabric).price * metresFor(m) * qty;
  const extras = PARTS.reduce((a, p) => a + (optionOf(p.id, design[p.id])?.extra ?? 0), 0) * qty;
  const work = TAILORING * qty;
  const vat = (cloth + extras + work) * 0.15;
  return { cloth, extras, work, vat, total: Math.round((cloth + extras + work + vat) * 100) / 100 };
}
const money = (n: number) => sar(n, Number.isInteger(n) ? 0 : 2);
const thobes = (n: number) => arCount(n, 'ثوب واحد', 'ثوبان', 'أثواب', 'ثوباً');

/* ───────── the live garment ───────── */
const VIEWS: Record<Part | 'full', { s: number; x: number; y: number }> = {
  full: { s: 1, x: 0, y: 0 },
  collar: { s: 3, x: 120, y: 60 },
  cuff: { s: 3.2, x: 48, y: 222 },
  pocket: { s: 2.8, x: 146, y: 118 },
  placket: { s: 2.3, x: 120, y: 100 },
};

function Weaving({ id, weave, hex }: { id: string; weave: Weave; hex: string }) {
  return (
    <pattern id={id} width="6" height="6" patternUnits="userSpaceOnUse">
      <rect width="6" height="6" fill={hex} />
      <g stroke="#7d7f86" strokeOpacity="0.28" strokeWidth="0.7" fill="none">
        {weave === 'twill' && <path d="M0 6 6 0" />}
        {weave === 'stripe' && <path d="M1.5 0V6" />}
        {weave === 'herring' && <path d="M0 4 3 1 6 4" />}
        {weave === 'plain' && <path d="M0 3H1.5M3 0V1.5" />}
      </g>
    </pattern>
  );
}
const isDark = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) < 128;
};
const CUFF_END = 'M34 214 58 220 54 236 30 230Z';
const CUFF_WIDE = 'M37 202 61 208 54 237 29 231Z';

function Sleeve({ cuff, fill }: { cuff: Cuff; fill: string }) {
  return (
    <>
      <path d="M70 54 56 82 30 230 54 236 82 122 84 76Z" fill={fill} />
      {cuff === 'plain' && <path d="M32 222 56 228" fill="none" className={x.seam} />}
      {cuff === 'button' && (
        <g><path d={CUFF_END} fill={fill} /><circle cx="49" cy="227" r="2.3" className={x.knob} /></g>
      )}
      {cuff === 'french' && (
        <g><path d={CUFF_WIDE} fill={fill} /><path d="M35 214 59 220" fill="none" className={x.seam} /><rect x="45" y="222" width="7" height="7" rx="1.5" className={x.link} /></g>
      )}
    </>
  );
}
function Garment({ cut, fabric, color, view = 'full', length = 148, label }: { cut: Cut; fabric: string; color: number; view?: Part | 'full'; length?: number; label?: string }) {
  const id = `w${useId().replace(/:/g, '')}`;
  const f = fabricById(fabric);
  const hex = (f.colors[color] ?? f.colors[0]).hex;
  const fill = `url(#${id})`;
  const hem = Math.round(250 + (Math.min(175, Math.max(60, length)) - 60) * 1.06);
  const v = VIEWS[view];
  const transform = view === 'full' ? 'translate(0px, 0px) scale(1)' : `translate(${120 - v.x * v.s}px, ${200 - v.y * v.s}px) scale(${v.s})`;
  return (
    <svg viewBox="0 0 240 400" className={x.garment} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <defs><Weaving id={id} weave={f.weave} hex={hex} /></defs>
      <g className={`${x.zoom} ${cut.gold ? x.goldStitch : ''}`} style={{ transform }}>
        <g className={`${x.cloth} ${isDark(hex) ? x.darkCloth : ''}`}>
          <Sleeve cuff={cut.cuff} fill={fill} />
          <g transform="translate(240 0) scale(-1 1)"><Sleeve cuff={cut.cuff} fill={fill} /></g>
          <path d={`M70 54 104 42Q120 50 136 42L170 54 160 120 ${184} ${hem}Q120 ${hem + 12} 56 ${hem}L80 120Z`} fill={fill} />
          <path d={`M59 ${hem - 7}Q120 ${hem + 5} 181 ${hem - 7}M70 54Q84 78 80 120M170 54Q156 78 160 120`} fill="none" className={x.seam} />

          <g key={cut.placket}>
            <g className={x.swap}>
              {cut.placket === 'zip' ? (
                <>
                  <path d="M120 52V140" fill="none" className={x.teeth} />
                  <path d="M117 140h6l-1 9h-4Z" className={x.link} />
                </>
              ) : (
                <>
                  <path d="M114 50V142L120 149 126 142V50" fill="none" />
                  <path d="M116.5 54V139M123.5 54V139" fill="none" className={x.seam} />
                  {cut.placket === 'buttons' && [66, 90, 114, 136].map((y) => <circle key={y} cx="120" cy={y} r="2.6" className={x.knob} />)}
                </>
              )}
            </g>
          </g>

          <g key={cut.pocket}>
            <g className={x.swap}>
              {cut.pocket === 'square' && <path d="M134 98H158V128H134Z" fill={fill} />}
              {cut.pocket === 'curve' && <path d="M134 98H158V118Q158 132 146 132T134 118Z" fill={fill} />}
              {cut.pocket === 'pen' && (
                <>
                  <path d="M134 98H158V128L146 133 134 128Z" fill={fill} />
                  <path d="M151 98V112" fill="none" />
                  <path d="M154 88V100" fill="none" className={x.pen} />
                </>
              )}
              {cut.pocket !== 'none' && <path d="M136 102H156" fill="none" className={x.seam} />}
            </g>
          </g>

          <g key={cut.collar}>
            <g className={x.swap}>
              {cut.collar === 'band' && (
                <>
                  <path d="M103 30Q120 36 137 30L139 44Q120 54 101 44Z" fill={fill} />
                  <path d="M120 36V49" fill="none" />
                  <path d="M104 41Q120 49 136 41" fill="none" className={x.seam} />
                </>
              )}
              {cut.collar === 'fold' && (
                <>
                  <path d="M104 31Q120 36 136 31L137 40Q120 46 103 40Z" fill={fill} />
                  <path d="M103 38 120 49 108 63 96 47ZM137 38 120 49 132 63 144 47Z" fill={fill} />
                </>
              )}
              {cut.collar === 'round' && (
                <>
                  <path d="M104 42Q120 68 136 42" fill="none" />
                  <path d="M100 43Q120 75 140 43" fill="none" className={x.seam} />
                </>
              )}
            </g>
          </g>
        </g>
      </g>
    </svg>
  );
}

/* ───────── measurement guide figure ───────── */
const LINES: Record<Key, string> = {
  length: 'M150 62 150 286',
  shoulder: 'M62 68H138',
  sleeve: 'M138 68 165 176',
  chest: 'M68 98Q100 108 132 98',
  waist: 'M73 140Q100 149 127 140',
  neck: 'M87 52Q100 62 113 52',
  wrist: 'M29 172 45 178',
};

function Figure({ active }: { active: Key }) {
  const name = FIELDS.find((f) => f.id === active)?.label;
  return (
    <svg viewBox="0 0 200 300" className={x.figure} role="img" aria-label={`رسم توضيحي لموضع قياس ${name}`}>
      <g className={x.body}><circle cx="100" cy="28" r="19" /><path d="M90 45v9L62 66 48 100 30 182l13 4 25-70 5 30-7 60 9 82h18l7-74 7 74h18l9-82-7-60 5-30 25 70 13-4-18-82-14-34-28-12v-9" /></g>
      {(Object.keys(LINES) as Key[]).map((k) => (
        <path key={k} d={LINES[k]} className={k === active ? x.tapeOn : x.tapeOff} />
      ))}
    </svg>
  );
}

/* ───────── design page ───────── */
function DesignPage({ design, setDesign, profiles, who, setWho, qty, setQty, route, onReview }: {
  design: Design;
  setDesign: (d: Design) => void;
  profiles: Profile[];
  who: Profile;
  setWho: (id: string) => void;
  qty: number;
  setQty: (n: number) => void;
  route: Route;
  onReview: () => void;
}) {
  const [part, setPart] = useState<Part>('collar');
  const [close, setClose] = useState(false);
  const fabric = fabricById(design.fabric);
  const price = priceOf(design, who.m, qty);
  const current = PARTS.find((p) => p.id === part) ?? PARTS[0];
  const need = metresFor(who.m) * qty;
  const short = fabric.stock < need;
  const summary = PARTS.map((p) => `${p.label} ${optionOf(p.id, design[p.id])?.label}`).join('، ');

  return (
    <>
      <header className={x.head}><p className={x.brand}>تفصيل</p><h1>فصّل ثوب {who.name}</h1></header>

      <section className={x.table} aria-label="معاينة الثوب">
        <Garment cut={design} fabric={design.fabric} color={design.color} view={close ? part : 'full'} length={who.m.length} label={`ثوب ${fabric.name}: ${summary}`} />
        <button type="button" className={x.lens} aria-pressed={close} onClick={() => setClose((v) => !v)}><Icon name="search" size={16} />{close ? 'تقريب مفعّل' : 'قرّب الجزء'}</button>
        <p className={x.chip}>طول <span className={s.num}>{who.m.length}</span> سم</p>
      </section>

      <div className={x.parts} role="group" aria-label="أجزاء الثوب">
        {PARTS.map((p) => (
          <button key={p.id} type="button" aria-pressed={p.id === part} onClick={() => setPart(p.id)}>{p.label}</button>
        ))}
      </div>

      <div className={x.options} role="group" aria-label={`خيارات ${current.label}`}>
        {current.options.map((o) => {
          const on = design[part] === o.id;
          return (
            <button key={o.id} type="button" className={x.option} aria-pressed={on} onClick={() => setDesign({ ...design, [part]: o.id } as Design)}>
              <span className={x.thumb}><Garment cut={{ ...design, [part]: o.id } as Design} fabric={design.fabric} color={design.color} view={part} /></span>
              <strong>{on && <Icon name="check" size={13} />}{o.label}</strong>
              <small>{o.extra ? <>+<span className={s.num}>{o.extra}</span> ر.س</> : 'ضمن السعر'}</small>
            </button>
          );
        })}
      </div>

      <section className={x.block}>
        <div className={s.spread}>
          <div><h2>{fabric.name}</h2><small>{fabric.kind}، {fabric.colors[design.color]?.name}</small></div>
          <Link to={route.href('fabrics')} go={() => route.go('fabrics')} className={`${s.btn} ${s.sm}`}>غيّر القماش</Link>
        </div>
        <div className={x.swatches} role="group" aria-label="لون القماش">
          {fabric.colors.map((c, i) => (
            <button key={c.hex} type="button" className={x.swatch} aria-pressed={design.color === i} aria-label={c.name} title={c.name} onClick={() => setDesign({ ...design, color: i })}>
              <span style={{ background: c.hex }}>{design.color === i && <Icon name="check" size={14} />}</span>
            </button>
          ))}
        </div>
        <label className={x.check}><input type="checkbox" checked={design.gold} onChange={(e) => setDesign({ ...design, gold: e.target.checked })} />تطريز خياطة بخيط ذهبي</label>
      </section>

      <section className={x.block}>
        <h2>لمن هذا الثوب؟</h2>
        <div className={x.people} role="group" aria-label="صاحب المقاسات">
          {profiles.map((p) => (
            <button key={p.id} type="button" aria-pressed={p.id === who.id} onClick={() => setWho(p.id)}>{p.name}<small>{p.relation}</small></button>
          ))}
        </div>
        <Link to={route.href('measures', who.id)} go={() => route.go('measures', who.id)} className={x.textLink}>راجع مقاسات {who.name}<Icon name="chevL" size={14} /></Link>
        <div className={s.spread}>
          <span>عدد الأثواب</span>
          <div className={x.stepper}>
            <button type="button" aria-label="أنقص العدد" disabled={qty <= 1} onClick={() => setQty(qty - 1)}><Icon name="minus" /></button>
            <output className={s.num}>{qty}</output>
            <button type="button" aria-label="زد العدد" disabled={qty >= 6} onClick={() => setQty(qty + 1)}><Icon name="plus" /></button>
          </div>
        </div>
      </section>

      <div className={x.cta}>
        {short && <p className={x.error} role="alert">{fabric.stock === 0 ? `قماش ${fabric.name} نفد من المشغل.` : `المتوفر من ${fabric.name} ${fabric.stock} متراً ولا يكفي.`} اختر قماشاً آخر أو قلل العدد.</p>}
        <button type="button" className={`${s.btn} ${s.btnPrimary} ${x.wide}`} disabled={short} onClick={onReview}>راجع الطلب، {money(price.total)}</button>
      </div>
    </>
  );
}

/* ───────── review sheet ───────── */
function Review({ design, who, qty, onSubmit, onClose }: { design: Design; who: Profile; qty: number; onSubmit: (note: string) => void; onClose: () => void }) {
  const [note, setNote] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const price = priceOf(design, who.m, qty);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!agreed) return setError(`أكّد أن مقاسات ${who.name} حديثة قبل الإرسال.`);
    if (note.length > 120) return setError('اختصر الملاحظة إلى 120 حرفاً.');
    setError('');
    run(() => onSubmit(note.trim()), 900);
  };
  return (
    <Sheet title="مراجعة الطلب" onClose={onClose}>
      <form className={s.stack} onSubmit={submit} noValidate>
        <dl className={x.bill}>
          <div><dt>القماش، <span className={s.num}>{metresFor(who.m) * qty}</span> متر</dt><dd>{money(price.cloth)}</dd></div>
          <div><dt>أجرة خياطة {thobes(qty)}</dt><dd>{money(price.work)}</dd></div>
          <div><dt>إضافات التصميم</dt><dd>{money(price.extras)}</dd></div>
          <div><dt>ضريبة القيمة المضافة <span className={s.num}>15%</span></dt><dd>{money(Math.round(price.vat * 100) / 100)}</dd></div>
          <div className={x.sum}><dt>الإجمالي، يدفع عند الاستلام</dt><dd>{money(price.total)}</dd></div>
        </dl>
        <label className={s.field}>
          <span>ملاحظة للمعلم (اختياري)</span>
          <textarea className={s.input} rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="مثال: أوسع قليلاً عند الأكمام" />
        </label>
        <label className={x.check}><input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />مقاسات {who.name} حديثة (آخر تحديث {gDate(who.updated)})</label>
        {error && <p className={x.error} role="alert">{error}</p>}
        <button type="submit" className={`${s.btn} ${s.btnPrimary} ${x.wide}`} disabled={pending}>{pending ? 'جار الإرسال…' : 'أرسل الطلب للمشغل'}</button>
      </form>
    </Sheet>
  );
}

/* ───────── fabrics page ───────── */
function FabricsPage({ design, pick }: { design: Design; pick: (fabric: string, color: number) => void }) {
  const [season, setSeason] = useState<Season | 'all'>('all');
  const [q, setQ] = useState('');
  const list = FABRICS.filter((f) => (season === 'all' || f.season === season) && `${f.name} ${f.kind} ${f.colors.map((c) => c.name).join(' ')}`.includes(q.trim()));
  return (
    <>
      <header className={x.head}><p className={x.brand}>تفصيل</p><h1>رف الأقمشة</h1></header>
      <div className={x.filters}>
        <input type="search" className={s.input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث بالاسم أو الخامة أو اللون" aria-label="ابحث في الأقمشة" />
        <div className={s.segmented} role="group" aria-label="الموسم">
          {SEASONS.map((o) => (
            <button key={o.id} type="button" aria-pressed={season === o.id} onClick={() => setSeason(o.id)}>{o.label}</button>
          ))}
        </div>
      </div>
      {list.length === 0 ? (
        <Empty
          icon="search"
          title="لا يوجد قماش بهذا الوصف"
          hint="جرّب اسم لون أو خامة أخرى."
          action={<button type="button" className={s.btn} onClick={() => { setQ(''); setSeason('all'); }}>امسح البحث</button>}
        />
      ) : (
        <ul className={x.bolts}>
          {list.map((f) => {
            const chosen = design.fabric === f.id;
            return (
              <li key={f.id} className={chosen ? x.boltOn : x.bolt}>
                <div className={s.spread}>
                  <div><h2>{f.name}</h2><small>{f.kind}، <span className={s.num}>{f.weight}</span> جم</small></div>
                  <p className={x.price}><b>{money(f.price)}</b><small>للمتر</small></p>
                </div>
                <div className={x.rolls} role="group" aria-label={`ألوان ${f.name}`}>
                  {f.colors.map((c, i) => (
                    <button key={c.hex} type="button" className={x.roll} disabled={f.stock === 0} aria-pressed={chosen && design.color === i} onClick={() => pick(f.id, i)}>
                      <svg viewBox="0 0 80 56" aria-hidden="true">
                        <defs><Weaving id={`r-${f.id}-${i}`} weave={f.weave} hex={c.hex} /></defs>
                        <path d="M2 6Q20 0 40 6T78 6V50Q60 56 40 50T2 50Z" fill={`url(#r-${f.id}-${i})`} stroke="#1f2937" strokeOpacity="0.35" />
                      </svg>
                      <span>{chosen && design.color === i && <Icon name="check" size={12} />}{c.name}</span>
                    </button>
                  ))}
                </div>
                <p className={f.stock === 0 ? x.out : f.stock < 20 ? x.low : x.stock}>{f.stock === 0 ? 'نفد حالياً' : f.stock < 20 ? `كمية محدودة: ${f.stock} متراً` : `متوفر: ${f.stock} متراً`}</p>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

/* ───────── measurements page ───────── */
type Draft = Record<Key, string>;
const toDraft = (m: Measures) => Object.fromEntries(FIELDS.map((f) => [f.id, String(m[f.id])])) as Draft;

function MeasureForm({ profile, save }: { profile: Profile; save: (m: Measures) => void }) {
  const [draft, setDraft] = useState<Draft>(() => toDraft(profile.m));
  const [active, setActive] = useState<Key>('length');
  const [errors, setErrors] = useState<Partial<Draft>>({});
  const [pending, run] = usePending();
  const dirty = FIELDS.some((f) => Number(draft[f.id]) !== profile.m[f.id]);
  const field = FIELDS.find((f) => f.id === active) ?? FIELDS[0];
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next: Partial<Draft> = {};
    for (const f of FIELDS) {
      const n = Number(draft[f.id]);
      if (!draft[f.id].trim() || !Number.isFinite(n) || n < f.min || n > f.max) next[f.id] = `بين ${f.min} و${f.max} سم`;
    }
    setErrors(next);
    const bad = FIELDS.find((f) => next[f.id]);
    if (bad) return setActive(bad.id);
    run(() => save(Object.fromEntries(FIELDS.map((f) => [f.id, Number(draft[f.id])])) as Measures));
  };
  return (
    <form onSubmit={submit} noValidate>
      <div className={x.guide}>
        <Figure active={active} />
        <div aria-live="polite"><h2>{field.label}</h2><p>{field.how}</p><p className={x.big}><span className={s.num}>{draft[active] || '؟'}</span> سم</p></div>
      </div>
      <div className={x.fields}>
        {FIELDS.map((f) => (
          <label key={f.id} className={f.id === active ? x.fieldOn : x.field}>
            <span>{f.label}</span>
            <input
              className={s.input}
              inputMode="decimal"
              dir="ltr"
              value={draft[f.id]}
              aria-invalid={!!errors[f.id]}
              onFocus={() => setActive(f.id)}
              onChange={(e) => setDraft({ ...draft, [f.id]: e.target.value })}
            />
            {errors[f.id] && <em role="alert">{errors[f.id]}</em>}
          </label>
        ))}
      </div>
      <div className={x.cta}>
        <button type="submit" className={`${s.btn} ${s.btnPrimary} ${x.wide}`} disabled={!dirty || pending}>{pending ? 'جار الحفظ…' : dirty ? 'احفظ المقاسات' : 'المقاسات محفوظة'}</button>
      </div>
    </form>
  );
}
function MeasuresPage({ profiles, current, route, save, onAdd, onRemove, onUse }: {
  profiles: Profile[];
  current: Profile | undefined;
  route: Route;
  save: (id: string, m: Measures) => void;
  onAdd: () => void;
  onRemove: (p: Profile) => void;
  onUse: (p: Profile) => void;
}) {
  return (
    <>
      <header className={x.head}><p className={x.brand}>تفصيل</p><h1>مقاسات العائلة</h1></header>
      <nav className={x.family} aria-label="أفراد العائلة">
        {profiles.map((p) => (
          <Link key={p.id} to={route.href('measures', p.id)} go={() => route.go('measures', p.id)} current={p.id === current?.id} className={x.member}>{p.name}<small>{p.relation}</small></Link>
        ))}
        <button type="button" className={x.member} onClick={onAdd}><Icon name="plus" /><small>أضف فرداً</small></button>
      </nav>
      {!current ? (
        <Empty
          icon="users"
          title="هذا الملف غير موجود"
          hint="ربما حذف من قائمة العائلة."
          action={<Link to={route.href('measures')} go={() => route.go('measures')} className={s.btn}>العودة إلى المقاسات</Link>}
        />
      ) : (
        <>
          <div className={x.meta}>
            <small>آخر تحديث {gDate(current.updated, { day: 'numeric', month: 'long', year: 'numeric' })}</small>
            <div className={s.row}>
              <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => onUse(current)}>فصّل له</button>
              {current.relation !== 'أنا' && (
                <button type="button" className={`${s.btn} ${s.sm}`} aria-label={`احذف ملف ${current.name}`} onClick={() => onRemove(current)}><Icon name="trash" size={15} /></button>
              )}
            </div>
          </div>
          <MeasureForm key={current.id} profile={current} save={(m) => save(current.id, m)} />
        </>
      )}
    </>
  );
}
function AddMember({ profiles, onAdd, onClose }: { profiles: Profile[]; onAdd: (name: string, relation: string, base: Measures) => void; onClose: () => void }) {
  const [name, setName] = useState('');
  const [relation, setRelation] = useState(RELATIONS[0]);
  const [base, setBase] = useState(profiles[0].id);
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const clean = name.trim();
    if (clean.length < 2) return setError('اكتب اسماً من حرفين على الأقل.');
    if (profiles.some((p) => p.name === clean)) return setError('يوجد ملف بهذا الاسم.');
    setError('');
    run(() => onAdd(clean, relation, (profiles.find((p) => p.id === base) ?? profiles[0]).m), 500);
  };
  return (
    <Sheet title="فرد جديد" onClose={onClose}>
      <form className={s.stack} onSubmit={submit} noValidate>
        <label className={s.field}><span>الاسم</span><input className={s.input} value={name} maxLength={20} onChange={(e) => setName(e.target.value)} aria-invalid={!!error} /></label>
        <label className={s.field}>
          <span>صلة القرابة</span>
          <select className={s.input} value={relation} onChange={(e) => setRelation(e.target.value)}>
            {RELATIONS.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </label>
        <label className={s.field}>
          <span>ابدأ من مقاسات</span>
          <select className={s.input} value={base} onChange={(e) => setBase(e.target.value)}>
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </label>
        {error && <p className={x.error} role="alert">{error}</p>}
        <button type="submit" className={`${s.btn} ${s.btnPrimary} ${x.wide}`} disabled={pending}>{pending ? 'جار الإضافة…' : 'أضف وعدّل المقاسات'}</button>
      </form>
    </Sheet>
  );
}

/* ───────── orders ───────── */
function OrdersPage({ orders, route }: { orders: Order[]; route: Route }) {
  const [done, setDone] = useState(false);
  const list = orders.filter((o) => (o.stage === DONE) === done);
  return (
    <>
      <header className={x.head}><p className={x.brand}>تفصيل</p><h1>طلباتي</h1></header>
      <div className={x.filters}>
        <div className={s.segmented} role="group" aria-label="حالة الطلبات">
          <button type="button" aria-pressed={!done} onClick={() => setDone(false)}>في المشغل</button>
          <button type="button" aria-pressed={done} onClick={() => setDone(true)}>المسلّمة</button>
        </div>
      </div>
      {list.length === 0 ? (
        <Empty
          icon="layers"
          title={done ? 'لم تستلم طلباً بعد' : 'لا يوجد ثوب تحت الخياطة'}
          hint="صمّم ثوباً وأرسله للمشغل ليظهر هنا."
          action={<Link to={route.href('design')} go={() => route.go('design')} className={`${s.btn} ${s.btnPrimary}`}>ابدأ التصميم</Link>}
        />
      ) : (
        <ul className={x.tickets}>
          {list.map((o) => (
            <li key={o.id}>
              <Link to={route.href('order', o.id)} go={() => route.go('order', o.id)} className={x.ticket}>
                <span className={x.mini}><Garment cut={o.design} fabric={o.design.fabric} color={o.design.color} length={o.measures.length} /></span>
                <span className={x.ticketText}>
                  <strong>{thobes(o.qty)} لـ{o.who}</strong>
                  <small><span className={s.num}>{o.id}</span>، {fabricById(o.design.fabric).name}</small>
                  <span className={x.stitches} aria-hidden="true">
                    {STAGES.slice(0, DONE).map((st, i) => (
                      <i key={st.label} className={i <= o.stage ? x.sewn : undefined} />
                    ))}
                  </span>
                  <b>{STAGES[o.stage].label}</b>
                  {o.stage === FIT_STAGE && !o.fitting && <em>احجز موعد البروفة</em>}
                </span>
                <Icon name="chevL" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
function OrderPage({ order, route, onBook, onAdvance, onCancel, onUnbook, onRepeat }: {
  order: Order | undefined;
  route: Route;
  onBook: () => void;
  onAdvance: (o: Order) => void;
  onCancel: (o: Order) => void;
  onUnbook: (o: Order) => void;
  onRepeat: (o: Order) => void;
}) {
  const back = (
    <Link to={route.href('orders')} go={() => route.go('orders')} className={x.textLink}><Icon name="arrowR" size={16} />كل الطلبات</Link>
  );
  if (!order)
    return (
      <>
        <header className={x.head}><h1>الطلب غير موجود</h1></header>
        <Empty icon="search" title="لا يوجد طلب بهذا الرقم" hint="ربما ألغي الطلب." action={back} />
      </>
    );
  const blocked = order.stage === FIT_STAGE && !order.fitting;
  return (
    <>
      <header className={x.head}>{back}<h1>طلب <span className={s.num}>{order.id}</span></h1></header>
      <section className={x.table}>
        <Garment cut={order.design} fabric={order.design.fabric} color={order.design.color} length={order.measures.length} label={`ثوب ${order.who} من قماش ${fabricById(order.design.fabric).name}`} />
      </section>
      <section className={x.block}>
        <p>{thobes(order.qty)} لـ{order.who} بإجمالي <b>{money(order.total)}</b></p>
        <small>{PARTS.map((p) => `${p.label}: ${optionOf(p.id, order.design[p.id])?.label}`).join('، ')}</small>
        {order.note && <p className={x.note}>ملاحظتك: {order.note}</p>}
        <small>{order.stage === DONE ? 'طلب بتاريخ' : 'التسليم المتوقع'} {gDate(order.stage === DONE ? order.created : order.due)}</small>
      </section>

      <section className={x.block}>
        <h2>مراحل الطلب</h2>
        <ol className={x.stages}>
          {STAGES.map((st, i) => (
            <li key={st.label} className={i < order.stage || order.stage === DONE ? x.past : i === order.stage ? x.now : undefined} aria-current={i === order.stage ? 'step' : undefined}>
              <span>{i < order.stage || order.stage === DONE ? <Icon name="check" size={13} /> : <span className={s.num}>{i + 1}</span>}</span>
              <div><strong>{st.label}</strong>{i === order.stage && <small>{st.hint}</small>}</div>
            </li>
          ))}
        </ol>
      </section>

      {order.stage <= FIT_STAGE && (
        <section className={x.appoint}>
          <h2>موعد البروفة</h2>
          {order.fitting ? (
            <>
              <p className={x.big}>{gDate(order.fitting.date, { weekday: 'long', day: 'numeric', month: 'long' })}، {timeLabel(order.fitting.time)}</p>
              <small>{SHOP}</small>
              <div className={s.row}>
                <button type="button" className={`${s.btn} ${s.sm}`} onClick={onBook}>غيّر الموعد</button>
                <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => onUnbook(order)}>ألغِ الموعد</button>
              </div>
            </>
          ) : (
            <>
              <p>{blocked ? 'الثوب جاهز للتجربة. احجز موعدك ليكمل المشغل عمله.' : 'لم تحجز موعداً بعد. يمكنك حجزه من الآن.'}</p>
              <button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={onBook}><Icon name="calendar" size={16} />احجز البروفة</button>
            </>
          )}
        </section>
      )}

      <div className={x.actions}>
        {order.stage < DONE && (
          <button type="button" className={s.btn} disabled={blocked} onClick={() => onAdvance(order)}>
            <Icon name="play" size={15} />
            {order.stage === DONE - 1 ? 'أكّد الاستلام' : 'محاكاة المرحلة التالية'}
          </button>
        )}
        <button type="button" className={s.btn} onClick={() => onRepeat(order)}><Icon name="refresh" size={15} />كرّر هذا التصميم</button>
        {order.stage === 0 && (
          <button type="button" className={`${s.btn} ${s.btnDanger}`} onClick={() => onCancel(order)}>ألغِ الطلب</button>
        )}
      </div>
    </>
  );
}
function Booking({ order, taken, onBook, onClose }: { order: Order; taken: Fitting[]; onBook: (f: Fitting) => void; onClose: () => void }) {
  const days = Array.from({ length: 9 }, (_, i) => addDays(todayIso(), i + 1))
    .filter((d) => new Date(`${d}T00:00:00`).getDay() !== 5)
    .slice(0, 6);
  const [date, setDate] = useState(order.fitting?.date && days.includes(order.fitting.date) ? order.fitting.date : days[0]);
  const [time, setTime] = useState<number | null>(order.fitting?.time ?? null);
  const [pending, run] = usePending();
  // some slots are already busy in the fictional shop, plus the ones this family booked
  const busy = (t: number) => (Number(date.slice(-2)) + t / 30) % 4 === 0 || taken.some((f) => f.date === date && f.time === t);
  const ready = time !== null && !busy(time);
  return (
    <Sheet title="موعد البروفة" onClose={onClose}>
      <div className={s.stack}>
        <div className={x.days} role="group" aria-label="اليوم">
          {days.map((d) => (
            <button key={d} type="button" aria-pressed={d === date} onClick={() => setDate(d)}>
              <small>{gDate(d, { weekday: 'long' })}</small>
              <b className={s.num}>{Number(d.slice(-2))}</b>
              <small>{gDate(d, { month: 'short' })}</small>
            </button>
          ))}
        </div>
        <div className={x.slots} role="group" aria-label="الوقت">
          {TIMES.map((t) => (
            <button key={t} type="button" disabled={busy(t)} aria-pressed={t === time && !busy(t)} onClick={() => setTime(t)}>{timeLabel(t)}{busy(t) && <small>محجوز</small>}</button>
          ))}
        </div>
        <button type="button" className={`${s.btn} ${s.btnPrimary} ${x.wide}`} disabled={!ready || pending} onClick={() => time !== null && run(() => onBook({ date, time }))}>
          {pending ? 'جار الحجز…' : ready ? 'أكّد الموعد' : 'اختر وقتاً متاحاً'}
        </button>
      </div>
    </Sheet>
  );
}

/* ───────── app ───────── */
type Overlay = { kind: 'review' } | { kind: 'member' } | { kind: 'book' } | { kind: 'cancel'; id: string } | { kind: 'unbook'; id: string } | { kind: 'remove'; id: string } | null;

export default function Tafsil() {
  const route = useRoute<Page>('tafsil', PAGES, 'design');
  const { page, param, go, href } = route;
  const [design, setDesign] = usePersisted<Design>('tafsil:draft', SEED_DESIGN);
  const [profiles, setProfiles] = usePersisted<Profile[]>('tafsil:profiles', seedProfiles);
  const [orders, setOrders] = usePersisted<Order[]>('tafsil:orders', seedOrders);
  const [whoId, setWhoId] = usePersisted<string>('tafsil:who', 'fahad');
  const [qty, setQty] = useState(1);
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [toast, show] = useToast();

  const who = profiles.find((p) => p.id === whoId) ?? profiles[0];
  const shown = param ? profiles.find((p) => p.id === param) : who;
  const order = orders.find((o) => o.id === param);
  const close = () => setOverlay(null);
  const patch = (id: string, p: Partial<Order>) => setOrders((list) => list.map((o) => (o.id === id ? { ...o, ...p } : o)));

  const titles: Record<Page, string> = { design: 'صمّم ثوبك', fabrics: 'الأقمشة', measures: 'المقاسات', orders: 'طلباتي', order: 'تفاصيل الطلب' };
  useTitle(`${titles[page]} — تفصيل`);

  const submit = (note: string) => {
    const next = orders.reduce((a, o) => Math.max(a, Number(o.id.slice(3))), 3100) + 1;
    const id = `TF-${next}`;
    setOrders((list) => [
      { id, who: who.name, measures: who.m, design, qty, total: priceOf(design, who.m, qty).total, stage: 0, created: todayIso(), due: addDays(todayIso(), 12), fitting: null, note },
      ...list,
    ]);
    close();
    setQty(1);
    go('order', id);
    show('أرسل طلبك إلى المشغل');
  };

  const cancelled = overlay?.kind === 'cancel' ? orders.find((o) => o.id === overlay.id) : undefined;
  const unbooked = overlay?.kind === 'unbook' ? orders.find((o) => o.id === overlay.id) : undefined;
  const removed = overlay?.kind === 'remove' ? profiles.find((p) => p.id === overlay.id) : undefined;

  const tab: Tab = page === 'order' ? 'orders' : page;
  const open = orders.filter((o) => o.stage < DONE).length;

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={page === 'measures' ? page : `${page}/${param}`}
      aside={
        <div className={x.aside}>
          <p>تفصيل</p>
          <span>ثوبك يتشكل أمامك: ياقة وكم وجيب وقماش، على مقاسات كل فرد في العائلة.</span>
          <Garment cut={design} fabric={design.fabric} color={design.color} length={who.m.length} />
        </div>
      }
      tabs={
        <TabBar<Tab>
          current={tab} href={(t) => href(t)} go={(t) => go(t)}
          items={[
            { id: 'design', label: 'التصميم', icon: 'edit' },
            { id: 'fabrics', label: 'الأقمشة', icon: 'layers' },
            { id: 'measures', label: 'المقاسات', icon: 'ruler' },
            { id: 'orders', label: 'طلباتي', icon: 'bag', count: open },
          ]}
        />
      }
      overlay={
        <>
          {overlay?.kind === 'review' && <Review design={design} who={who} qty={qty} onSubmit={submit} onClose={close} />}
          {overlay?.kind === 'member' && (
            <AddMember
              profiles={profiles}
              onClose={close}
              onAdd={(name, relation, m) => {
                const id = `m-${uid()}`;
                setProfiles((list) => [...list, { id, name, relation, m, updated: todayIso() }]);
                close();
                go('measures', id);
                show(`أضيف ${name}، عدّل مقاساته الآن`);
              }}
            />
          )}
          {overlay?.kind === 'book' && order && (
            <Booking
              order={order}
              taken={orders.filter((o) => o.id !== order.id).flatMap((o) => (o.fitting ? [o.fitting] : []))}
              onClose={close}
              onBook={(fitting) => {
                patch(order.id, { fitting });
                close();
                show('حجزنا موعد البروفة');
              }}
            />
          )}
          {(cancelled || unbooked || removed) && (
            <Dialog title={cancelled ? `إلغاء الطلب ${cancelled.id}؟` : unbooked ? 'إلغاء موعد البروفة؟' : `حذف ملف ${removed?.name}؟`} onClose={close}>
              <p>
                {cancelled
                  ? 'سيحذف الطلب ولن يبدأ المشغل بقص القماش.'
                  : unbooked
                    ? 'سيتاح الوقت لغيرك، ويمكنك الحجز من جديد لاحقاً.'
                    : 'تحذف مقاساته. طلباته السابقة تبقى كما هي.'}
              </p>
              <div className={s.row}>
                <button type="button" className={s.btn} onClick={close}>تراجع</button>
                <button
                  type="button"
                  className={`${s.btn} ${s.btnDanger}`}
                  onClick={() => {
                    if (cancelled) {
                      setOrders((list) => list.filter((o) => o.id !== cancelled.id));
                      go('orders');
                      show('ألغي الطلب');
                    } else if (unbooked) {
                      patch(unbooked.id, { fitting: null });
                      show('ألغي موعد البروفة');
                    } else if (removed) {
                      setProfiles((list) => list.filter((p) => p.id !== removed.id));
                      go('measures');
                      show('حذف الملف');
                    }
                    close();
                  }}
                >
                  {removed ? 'احذف الملف' : 'نعم، ألغِ'}
                </button>
              </div>
            </Dialog>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      <div className={x.page}>
        {page === 'design' && (
          <DesignPage design={design} setDesign={setDesign} profiles={profiles} who={who} setWho={setWhoId} qty={qty} setQty={setQty} route={route} onReview={() => setOverlay({ kind: 'review' })} />
        )}
        {page === 'fabrics' && (
          <FabricsPage
            design={design}
            pick={(fabric, color) => {
              setDesign({ ...design, fabric, color });
              go('design');
              show(`اخترت قماش ${fabricById(fabric).name}`);
            }}
          />
        )}
        {page === 'measures' && (
          <MeasuresPage
            profiles={profiles}
            current={shown}
            route={route}
            save={(id, m) => {
              setProfiles((list) => list.map((p) => (p.id === id ? { ...p, m, updated: todayIso() } : p)));
              show('حفظنا المقاسات');
            }}
            onAdd={() => setOverlay({ kind: 'member' })}
            onRemove={(p) => setOverlay({ kind: 'remove', id: p.id })}
            onUse={(p) => {
              setWhoId(p.id);
              go('design');
            }}
          />
        )}
        {page === 'orders' && <OrdersPage orders={orders} route={route} />}
        {page === 'order' && (
          <OrderPage
            order={order}
            route={route}
            onBook={() => setOverlay({ kind: 'book' })}
            onAdvance={(o) => {
              patch(o.id, { stage: o.stage + 1 });
              show(STAGES[o.stage + 1].label);
            }}
            onCancel={(o) => setOverlay({ kind: 'cancel', id: o.id })}
            onUnbook={(o) => setOverlay({ kind: 'unbook', id: o.id })}
            onRepeat={(o) => {
              setDesign(o.design);
              setQty(o.qty);
              const match = profiles.find((p) => p.name === o.who);
              if (match) setWhoId(match.id);
              go('design');
              show('نسخنا التصميم، راجعه ثم أرسله');
            }}
          />
        )}
      </div>
    </PhoneStage>
  );
}
