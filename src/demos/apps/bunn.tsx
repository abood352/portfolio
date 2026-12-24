import '@fontsource/almarai/400.css';
import '@fontsource/almarai/700.css';
import '@fontsource/baloo-bhaijaan-2/700.css';
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import x from './bunn.module.css';
import { PhoneStage, arCount, gDate, sar, timeLabel, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Link, Toast } from '../ui';

const PAGES = ['menu', 'drink', 'basket', 'order', 'card'] as const;
type Page = (typeof PAGES)[number];

const STAMPS_FOR_FREE = 8;
const SEED_STAMPS = 6;
const MAX_QTY = 9;
const APP = 'بُنّ';
const BRANCH = 'فرع الياسمين · شارع أنس بن مالك';
const HOURS = '6:00 ص - 12:30 ص';
const BRANCH_LINE = 'حي الياسمين، يغلق 12:30 ص';
const HISTORY_CAP = 50;

/* ───────── menu ───────── */
type Kind = 'milk' | 'black' | 'cold';
type Size = 's' | 'm' | 'l';
type Milk = 'none' | 'full' | 'skim' | 'oat' | 'almond';
type Temp = 'hot' | 'iced';

interface Drink {
  id: string;
  name: string;
  note: string;
  kind: Kind;
  price: number;
  /** shots included in the price */
  shots: number;
  milk: 'required' | 'optional' | 'never';
  temps: Temp[];
  /** share of the cup taken by foam when served hot */
  foam: number;
  sweet: number;
  syrup: { name: string; color: string };
  base?: string;
  soldOut?: boolean;
}

const SUGAR = { name: 'محلّي', color: '#c98a2e' };

const DRINKS: Drink[] = [
  { id: 'latte', name: 'لاتيه', note: 'إسبريسو، حليب مبخر', kind: 'milk', price: 16, shots: 2, milk: 'required', temps: ['hot', 'iced'], foam: 0.1, sweet: 0, syrup: SUGAR },
  { id: 'flat', name: 'فلات وايت', note: '', kind: 'milk', price: 17, shots: 2, milk: 'required', temps: ['hot'], foam: 0.05, sweet: 0, syrup: SUGAR },
  { id: 'cappuccino', name: 'كابتشينو', note: 'إسبريسو، حليب، رغوة حليب', kind: 'milk', price: 16, shots: 1, milk: 'required', temps: ['hot'], foam: 0.3, sweet: 0, syrup: SUGAR },
  { id: 'spanish', name: 'سبانش لاتيه', note: 'إسبريسو، حليب، حليب مكثف', kind: 'milk', price: 19, shots: 2, milk: 'required', temps: ['iced', 'hot'], foam: 0.07, sweet: 50, syrup: { name: 'حليب مكثف', color: '#f0d49a' } },
  { id: 'mocha', name: 'موكا', note: 'إسبريسو، حليب، شوكولاتة داكنة', kind: 'milk', price: 20, shots: 2, milk: 'required', temps: ['hot', 'iced'], foam: 0.1, sweet: 50, syrup: { name: 'شوكولاتة', color: '#3a1d14' }, soldOut: true },
  { id: 'americano', name: 'أمريكانو', note: '', kind: 'black', price: 13, shots: 2, milk: 'optional', temps: ['hot', 'iced'], foam: 0.03, sweet: 0, syrup: SUGAR },
  { id: 'saffron', name: 'لاتيه الزعفران والهيل', note: 'زعفران، هيل، حليب', kind: 'milk', price: 22, shots: 1, milk: 'required', temps: ['hot', 'iced'], foam: 0.12, sweet: 25, syrup: { name: 'شراب الزعفران', color: '#e8901c' } },
  { id: 'coldbrew', name: 'كولد برو', note: 'منقوع 18 ساعة', kind: 'cold', price: 18, shots: 2, milk: 'optional', temps: ['iced'], foam: 0, sweet: 0, syrup: SUGAR, base: 'منقوع بارد' },
];

const drinkById = new Map(DRINKS.map((d) => [d.id, d]));

const KINDS: { id: Kind | 'all'; label: string }[] = [
  { id: 'all', label: 'الكل' },
  { id: 'milk', label: 'بالحليب' },
  { id: 'black', label: 'سوداء' },
  { id: 'cold', label: 'باردة' },
];

const SIZES: { id: Size; label: string; ml: number; add: number; scale: number }[] = [
  { id: 's', label: 'صغير', ml: 240, add: 0, scale: 0.82 },
  { id: 'm', label: 'وسط', ml: 350, add: 3, scale: 0.91 },
  { id: 'l', label: 'كبير', ml: 470, add: 5, scale: 1 },
];

const MILKS: { id: Milk; label: string; add: number; color: string }[] = [
  { id: 'none', label: 'بدون حليب', add: 0, color: '#8a5a3c' },
  { id: 'full', label: 'كامل الدسم', add: 0, color: '#d9b48a' },
  { id: 'skim', label: 'قليل الدسم', add: 0, color: '#cfae8c' },
  { id: 'oat', label: 'شوفان', add: 4, color: '#c9a273' },
  { id: 'almond', label: 'لوز', add: 4, color: '#d2ab85' },
];

const SWEETS = [0, 25, 50, 75, 100];

interface Opts {
  size: Size;
  milk: Milk;
  shots: number;
  sweet: number;
  temp: Temp;
}
interface Line {
  key: string;
  drink: string;
  opts: Opts;
  qty: number;
}
interface Fav {
  id: string;
  drink: string;
  opts: Opts;
}
interface Order {
  no: string;
  lines: Line[];
  mode: 'pickup' | 'car';
  /** clock minutes after midnight when the drinks are due */
  due: number;
  total: number;
  left: number;
  full: number;
  free: boolean;
  car?: { bay: string; desc: string };
}
interface Past {
  no: string;
  date: string;
  lines: Line[];
  total: number;
  mode?: 'pickup' | 'car';
  due?: number;
  car?: { bay: string; desc: string };
}

const defaults = (d: Drink): Opts => ({
  size: 'm',
  milk: d.milk === 'required' ? 'full' : 'none',
  shots: d.shots,
  sweet: d.sweet,
  temp: d.temps[0],
});

const sizeOf = (id: Size) => SIZES.find((z) => z.id === id) ?? SIZES[1];
const milkOf = (id: Milk) => MILKS.find((m) => m.id === id) ?? MILKS[0];
const unitPrice = (d: Drink, o: Opts) => d.price + sizeOf(o.size).add + milkOf(o.milk).add + Math.max(0, o.shots - d.shots) * 4;
const priceOfLine = (l: Line) => {
  const d = drinkById.get(l.drink);
  return d ? unitPrice(d, l.opts) * l.qty : 0;
};
const cupsIn = (lines: Line[]) => lines.reduce((a, l) => a + l.qty, 0);
const sumOf = (lines: Line[]) => lines.reduce((a, l) => a + priceOfLine(l), 0);
const sameOpts = (a: Opts, b: Opts) => a.size === b.size && a.milk === b.milk && a.shots === b.shots && a.sweet === b.sweet && a.temp === b.temp;
const cupsLabel = (n: number) => n === 0 ? '0 أكواب' : arCount(n, 'كوب واحد', 'كوبان', 'أكواب', 'كوباً');
const shotsLabel = (n: number) => arCount(n, 'شوت واحد', 'شوتان', 'شوتات', 'شوتاً');
const namesOf = (lines: Line[]) => lines.map((l) => `${drinkById.get(l.drink)?.name ?? ''}${l.qty > 1 ? ` ×${l.qty}` : ''}`).join('، ');

function describe(o: Opts) {
  return [
    sizeOf(o.size).label,
    o.temp === 'iced' ? 'مثلج' : 'ساخن',
    o.milk === 'none' ? 'بدون حليب' : `حليب ${milkOf(o.milk).label}`,
    shotsLabel(o.shots),
    o.sweet ? `حلاوة ${o.sweet}%` : 'بدون سكر',
  ].join('، ');
}

function addLine(lines: Line[], drink: string, opts: Opts, qty: number): Line[] {
  const found = lines.find((l) => l.drink === drink && sameOpts(l.opts, opts));
  if (found) return lines.map((l) => (l === found ? { ...l, qty: Math.min(MAX_QTY, l.qty + qty) } : l));
  return [...lines, { key: uid(), drink, opts, qty }];
}

const isSoldOut = (id: string) => !!drinkById.get(id)?.soldOut;
const minutesLabel = (n: number) => arCount(n, 'دقيقة واحدة', 'دقيقتان', 'دقائق', 'دقيقة');
const vatOf = (total: number) => (total * 15) / 115;
/** Arabic-Indic and Persian digits to Latin */
const latinDigits = (v: string) => v.replace(/[٠-٩۰-۹]/g, (c) => String(c.charCodeAt(0) & 0xf));
const normalize = (v: string) => v.trim().replace(/[\u064B-\u0652]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');

/** plain text of an order, ready to paste into a WhatsApp chat */
function orderText(o: Past) {
  return [
    `طلب ${o.no} · ${APP}`,
    BRANCH,
    gDate(o.date, { day: 'numeric', month: 'long', year: 'numeric' }),
    '',
    ...o.lines.map((l) => `${l.qty} × ${drinkById.get(l.drink)?.name ?? ''} (${describe(l.opts)}): ${sar(priceOfLine(l))}`),
    '',
    `الإجمالي: ${sar(o.total)}`,
    `شامل ضريبة 15%: ${sar(vatOf(o.total), 2)}`,
    o.car ? `الموقف ${o.car.bay}، ${o.car.desc}` : o.due === undefined ? 'الاستلام من الكاونتر' : `الاستلام من الكاونتر ${timeLabel(o.due)}`,
  ].join('\n');
}

function exportCsv(past: Past[]) {
  const cell = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const rows = [['رقم الطلب', 'التاريخ', 'المشروبات', 'الإجمالي (ر.س)', 'الضريبة (ر.س)'], ...past.map((p) => [p.no, p.date, namesOf(p.lines), p.total.toFixed(2), vatOf(p.total).toFixed(2)])];
  const url = URL.createObjectURL(new Blob(['\uFEFF' + rows.map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'bunn-orders.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/* ───────── the layered cup ───────── */
interface Layer {
  id: string;
  label: string;
  ml: number;
  color: string;
}

/** bottom to top */
function layersOf(d: Drink, o: Opts): Layer[] {
  const cap = sizeOf(o.size).ml;
  const syrup = Math.round(((o.sweet / 100) * 36 * cap) / 350);
  const coffee = Math.min(o.shots * 32, Math.round(cap * 0.5));
  const foam = Math.round(cap * (o.temp === 'iced' ? Math.min(d.foam, 0.07) : d.foam));
  const rest = Math.max(0, Math.round(cap * 0.92) - syrup - coffee - foam);
  const milk = milkOf(o.milk);
  const liquid: Layer =
    o.milk === 'none'
      ? { id: 'liquid', label: d.base ?? (o.temp === 'iced' ? 'ماء بارد' : 'ماء ساخن'), ml: rest, color: milk.color }
      : { id: 'liquid', label: `حليب ${milk.label}`, ml: rest, color: milk.color };
  return [
    { id: 'syrup', label: d.syrup.name, ml: syrup, color: d.syrup.color },
    { id: 'coffee', label: d.id === 'coldbrew' ? 'مركّز القهوة' : 'إسبريسو', ml: coffee, color: '#5a2f1c' },
    liquid,
    { id: 'foam', label: 'رغوة', ml: foam, color: '#f6e7cf' },
  ];
}

const CUP_PATH = 'M22 20 H138 L124 196 Q123 208 111 208 H49 Q37 208 36 196 Z';
const INNER_TOP = 24;
const INNER_BOTTOM = 206;

function Cup({ drink, opts, mini }: { drink: Drink; opts: Opts; mini?: boolean }) {
  const clip = useId();
  const cap = sizeOf(opts.size).ml;
  const height = INNER_BOTTOM - INNER_TOP;
  const layers = layersOf(drink, opts);
  let floor = INNER_BOTTOM;
  const bands = layers.map((l) => {
    const h = (l.ml / cap) * height;
    floor -= h;
    return { ...l, y: floor, h };
  });
  const scale = mini ? 1 : sizeOf(opts.size).scale;
  const label = `كوب ${drink.name}: ${layers.filter((l) => l.ml > 0).map((l) => `${l.label} ${l.ml} مل`).join('، ')}`;
  return (
    <svg className={mini ? x.miniCup : x.cup} viewBox="0 0 160 220" role={mini ? undefined : 'img'} aria-label={mini ? undefined : label} aria-hidden={mini ? true : undefined}>
      <g className={x.cupScale} style={{ transform: `translate(80px, 210px) scale(${scale}) translate(-80px, -210px)` }}>
        {opts.temp === 'iced' && <path className={x.straw} d="M96 150 L118 0" />}
        <clipPath id={clip}>
          <path d={CUP_PATH} />
        </clipPath>
        <path className={x.glass} d={CUP_PATH} />
        <g clipPath={`url(#${clip})`}>
          {bands.map((b) => (
            <rect key={b.id} className={x.band} x="14" y="0" width="132" height="1" fill={b.color} style={{ transform: `translate(0px, ${b.y}px) scale(1, ${b.h})` }} />
          ))}
          {opts.temp === 'iced' && (
            <g className={x.ice}>
              <rect x="48" y="52" width="30" height="30" rx="7" transform="rotate(-14 63 67)" />
              <rect x="84" y="70" width="28" height="28" rx="7" transform="rotate(18 98 84)" />
              <rect x="56" y="98" width="27" height="27" rx="7" transform="rotate(9 70 111)" />
            </g>
          )}
        </g>
        <path className={x.rim} d={CUP_PATH} />
      </g>
    </svg>
  );
}

function Legend({ drink, opts }: { drink: Drink; opts: Opts }) {
  const layers = layersOf(drink, opts).filter((l) => l.ml > 0).reverse();
  return (
    <ul className={x.legend} aria-label="طبقات الكوب من الأعلى">
      {layers.map((l) => (
        <li key={l.id}>
          <i style={{ background: l.color }} aria-hidden="true" />
          <span>{l.label}</span>
          <small>
            <bdi className={x.num}>{l.ml}</bdi> مل
          </small>
        </li>
      ))}
    </ul>
  );
}

/* ───────── barista cup label ───────── */
const MILK_SHORT: Record<Milk, string> = { none: 'بدون', full: 'كامل', skim: 'قليل', oat: 'شوفان', almond: 'لوز' };

/** the tick-box strip printed on takeaway cups; cells that differ from the drink's defaults are filled */
function CupLabel({ drink, opts }: { drink: Drink; opts: Opts }) {
  const base = defaults(drink);
  const cells = [
    { caption: 'حجم', value: sizeOf(opts.size).label, changed: opts.size !== base.size },
    { caption: 'حرارة', value: opts.temp === 'iced' ? 'مثلج' : 'ساخن', changed: opts.temp !== base.temp },
    { caption: 'حليب', value: MILK_SHORT[opts.milk], changed: opts.milk !== base.milk },
    { caption: 'شوت', value: String(opts.shots), changed: opts.shots !== base.shots },
    { caption: 'سكر', value: opts.sweet ? `${opts.sweet}%` : 'بدون', changed: opts.sweet !== base.sweet },
  ];
  return (
    <span className={x.cupLabel} role="img" aria-label={describe(opts)}>
      {cells.map((c) => (
        <span key={c.caption} className={c.changed ? x.changed : undefined}>
          <small>{c.caption}</small>
          <b>{c.value}</b>
        </span>
      ))}
    </span>
  );
}

/* ───────── small pieces ───────── */
function Blank({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className={x.blank}>
      <p>{title}</p>
      {action}
    </div>
  );
}

/** native modal: focus stays inside and Escape closes it */
function ConfirmCancel({ onKeep, onCancel }: { onKeep: () => void; onCancel: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
  }, []);
  return (
    <dialog ref={ref} className={x.dialog} aria-labelledby="bunn-cancel" onClose={onKeep}>
      <h3 id="bunn-cancel">إلغاء الطلب</h3>
      <p>لم يبدأ التحضير بعد. تعود المشروبات إلى السلة.</p>
      <div className={x.actions}>
        <button type="button" className={x.btn} onClick={onKeep}>
          إبقاء الطلب
        </button>
        <button type="button" className={x.danger} onClick={onCancel}>
          إلغاء الطلب
        </button>
      </div>
    </dialog>
  );
}

function Tabs({ items, current, href, go }: { items: { id: Page; label: string; icon: IconName; count?: number }[]; current: Page; href: (p: Page) => string; go: (p: Page) => void }) {
  return (
    <nav className={x.tabs} aria-label="أقسام التطبيق">
      {items.map((item) => (
        <Link key={item.id} to={href(item.id)} go={() => go(item.id)} current={current === item.id} className={x.tab}>
          <span className={x.tabIcon}>
            <Icon name={item.icon} size={22} />
            {!!item.count && <span className={x.badge}>{item.count}</span>}
          </span>
          <span>{item.label}</span>
        </Link>
      ))}
    </nav>
  );
}
function Choices<T extends string | number>({ label, value, options, onPick }: { label: string; value: T; options: { id: T; label: string; sub?: string }[]; onPick: (v: T) => void }) {
  return (
    <fieldset className={x.group}>
      <legend>{label}</legend>
      <div className={x.choices}>
        {options.map((o) => (
          <button key={o.id} type="button" className={x.choice} aria-pressed={value === o.id} onClick={() => onPick(o.id)}>
            <span>{o.label}</span>
            {o.sub && <small>{o.sub}</small>}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function Stepper({ value, min, max, onChange, label, children }: { value: number; min: number; max: number; onChange: (n: number) => void; label: string; children: ReactNode }) {
  return (
    <div className={x.stepper} role="group" aria-label={label}>
      <button type="button" onClick={() => onChange(value - 1)} disabled={value <= min} aria-label={`إنقاص ${label}`}>
        <Icon name="minus" size={18} />
      </button>
      <output aria-live="polite">{children}</output>
      <button type="button" onClick={() => onChange(value + 1)} disabled={value >= max} aria-label={`زيادة ${label}`}>
        <Icon name="plus" size={18} />
      </button>
    </div>
  );
}

function Bean() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <ellipse cx="16" cy="16" rx="10" ry="13" transform="rotate(35 16 16)" fill="currentColor" />
      <path d="M22 7 C13 11 20 20 10 25" fill="none" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

function StampCard({ stamps }: { stamps: number }) {
  const rewards = Math.floor(stamps / STAMPS_FOR_FREE);
  const filled = stamps % STAMPS_FOR_FREE;
  return (
    <div className={x.punch}>
      <div className={x.spread}>
        <strong>بطاقة الأختام</strong>
        <span>{rewards > 0 ? `لديك ${arCount(rewards, 'كوب مجاني', 'كوبان مجانيان', 'أكواب مجانية', 'كوباً مجانياً')}` : `باقي ${cupsLabel(STAMPS_FOR_FREE - filled)} على المجاني`}</span>
      </div>
      <ol className={x.stamps} aria-label={`${filled} من ${STAMPS_FOR_FREE} أختام`}>
        {Array.from({ length: STAMPS_FOR_FREE }, (_, i) => (
          <li key={i} className={i < filled ? x.stamped : undefined} aria-hidden="true">
            {i < filled ? <Bean /> : <span className={x.num}>{i + 1}</span>}
          </li>
        ))}
      </ol>
    </div>
  );
}

/* ───────── screens ───────── */
function MenuScreen({ favs, order, reorder, href, go }: { favs: Fav[]; order: Order | null; reorder: (f: Fav) => void; href: (p: Page, q?: string) => string; go: (p: Page, q?: string) => void }) {
  const [kind, setKind] = useState<Kind | 'all'>('all');
  const [query, setQuery] = useState('');
  const list = DRINKS.filter((d) => (kind === 'all' || d.kind === kind) && normalize(`${d.name} ${d.note}`).includes(normalize(query)));
  const groups = KINDS.filter((k) => (kind === 'all' ? k.id !== 'all' : k.id === kind))
    .map((k) => ({ ...k, drinks: list.filter((d) => d.kind === k.id) }))
    .filter((g) => g.drinks.length > 0);
  const usual = favs[0];
  const usualDrink = usual && drinkById.get(usual.drink);
  return (
    <div className={x.page}>
      <header className={x.top}>
        <h1>القائمة</h1>
        <p className={x.muted}>{BRANCH_LINE}</p>
      </header>

      {usual && usualDrink && (
        <div className={x.usual}>
          <Cup drink={usualDrink} opts={usual.opts} mini />
          <div className={x.grow}>
            <small>طلبك المعتاد</small>
            <strong className={x.name}>{usualDrink.name}</strong>
          </div>
          <button type="button" className={x.again} onClick={() => reorder(usual)} disabled={usualDrink.soldOut}>
            {usualDrink.soldOut ? (
              'نفد اليوم'
            ) : (
              <>
                أضف <span className={x.num}>{unitPrice(usualDrink, usual.opts)}</span> ر.س
              </>
            )}
          </button>
          <CupLabel drink={usualDrink} opts={usual.opts} />
        </div>
      )}

      {order && (
        <Link to={href('order')} go={() => go('order')} className={x.live}>
          <Icon name="clock" size={20} />
          <span className={x.grow}>{order.left > 0 ? `طلبك ${order.no} قيد التحضير` : `طلبك ${order.no} جاهز للاستلام`}</span>
          <Icon name="chevL" size={18} />
        </Link>
      )}

      <div className={x.search}>
        <Icon name="search" size={18} />
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث في القائمة" aria-label="ابحث في القائمة" />
      </div>
      <div className={x.textTabs} role="group" aria-label="تصنيف القائمة">
        {KINDS.map((k) => (
          <button key={k.id} type="button" aria-pressed={kind === k.id} onClick={() => setKind(k.id)}>
            {k.label}
          </button>
        ))}
      </div>

      {groups.length === 0 ? (
        <Blank
          title="لا يوجد مشروب بهذا الاسم"
          action={
            <button type="button" className={x.btn} onClick={() => { setQuery(''); setKind('all'); }}>
              مسح البحث
            </button>
          }
        />
      ) : (
        groups.map((g) => (
          <section key={g.id}>
            {kind === 'all' && <h2>{g.label}</h2>}
            <ul className={x.menu}>
              {g.drinks.map((d) => (
                <li key={d.id}>
                  <Link to={href('drink', d.id)} go={() => go('drink', d.id)} className={x.item}>
                    <Cup drink={d} opts={defaults(d)} mini />
                    <span className={x.grow}>
                      <strong className={x.name}>{d.name}</strong>
                      {d.note && <small>{d.note}</small>}
                    </span>
                    <span className={x.price}>
                      {d.soldOut && <small className={x.soldOut}>نفد اليوم</small>}
                      <span className={x.num}>{d.price + sizeOf('m').add}</span> ر.س
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}

function DrinkScreen({ drink, favs, onFav, onAdd, back }: { drink: Drink; favs: Fav[]; onFav: (opts: Opts) => void; onAdd: (opts: Opts, qty: number) => void; back: ReactNode }) {
  const [opts, setOpts] = useState<Opts>(() => defaults(drink));
  const [qty, setQty] = useState(1);
  const set = <K extends keyof Opts>(k: K, v: Opts[K]) => setOpts((o) => ({ ...o, [k]: v }));
  const saved = favs.some((f) => f.drink === drink.id && sameOpts(f.opts, opts));
  const total = unitPrice(drink, opts) * qty;
  return (
    <div className={x.custom}>
      <div className={x.stageTop}>
        <div className={x.bar}>
          {back}
          <button type="button" className={x.fav} aria-pressed={saved} onClick={() => onFav(opts)}>
            <Icon name={saved ? 'check' : 'heart'} size={18} />
            {saved ? 'في المفضلة' : 'حفظ'}
          </button>
        </div>
        <h1>{drink.name}</h1>
        {drink.note && <p>{drink.note}</p>}
        <div className={x.show}>
          <Cup drink={drink} opts={opts} />
          <Legend drink={drink} opts={opts} />
        </div>
      </div>

      <div className={x.options}>
        <Choices label="الحجم" value={opts.size} onPick={(v) => set('size', v)} options={SIZES.map((z) => ({ id: z.id, label: z.label, sub: `${z.ml} مل${z.add ? `، +${z.add} ر.س` : ''}` }))} />
        {drink.temps.length > 1 && (
          <Choices label="الحرارة" value={opts.temp} onPick={(v) => set('temp', v)} options={[{ id: 'hot', label: 'ساخن' }, { id: 'iced', label: 'مثلج' }]} />
        )}
        {drink.milk !== 'never' && (
          <Choices
            label="الحليب"
            value={opts.milk}
            onPick={(v) => set('milk', v)}
            options={MILKS.filter((m) => drink.milk === 'optional' || m.id !== 'none').map((m) => ({ id: m.id, label: m.label, sub: m.add ? `+${m.add} ر.س` : undefined }))}
          />
        )}
        <fieldset className={x.group}>
          <legend>الشوتات</legend>
          <div className={x.spread}>
            <Stepper value={opts.shots} min={1} max={4} onChange={(n) => set('shots', n)} label="الشوتات">
              {shotsLabel(opts.shots)}
            </Stepper>
            <small className={x.muted}>يشمل السعر {arCount(drink.shots, 'شوتاً واحداً', 'شوتين', 'شوتات', 'شوتاً')}، والإضافي بـ4 ر.س</small>
          </div>
        </fieldset>
        <Choices label="الحلاوة" value={opts.sweet} onPick={(v) => set('sweet', v)} options={SWEETS.map((n) => ({ id: n, label: n ? `${n}%` : 'بدون' }))} />
      </div>

      <div className={x.buy}>
        <Stepper value={qty} min={1} max={MAX_QTY} onChange={setQty} label="الكمية">
          <span className={x.num}>{qty}</span>
        </Stepper>
        <button type="button" className={`${x.primary} ${x.grow}`} onClick={() => onAdd(opts, qty)} disabled={drink.soldOut}>
          {drink.soldOut ? (
            'نفد اليوم'
          ) : (
            <>
              أضف للسلة، <span className={x.num}>{total}</span> ر.س
            </>
          )}
        </button>
      </div>
    </div>
  );
}

const BAYS = ['1', '2', '3', '4', '5', '6'];
const WAITS = [8, 15, 30, 45];

interface Checkout {
  mode: 'pickup' | 'car';
  wait: number;
  bay: string;
  desc: string;
  phone: string;
  free: boolean;
}

function BasketScreen({
  basket,
  setQty,
  stamps,
  busy,
  now,
  place,
  menuLink,
  orderLink,
  saved,
  saveCar,
}: {
  basket: Line[];
  setQty: (key: string, qty: number) => void;
  stamps: number;
  busy: boolean;
  now: number;
  place: (c: Checkout, total: number) => void;
  menuLink: ReactNode;
  orderLink: ReactNode;
  saved: { desc: string; phone: string };
  saveCar: (car: { desc: string; phone: string }) => void;
}) {
  const [form, setForm] = useState<Checkout>(() => ({ mode: 'pickup', wait: WAITS[0], bay: '', desc: saved.desc, phone: saved.phone, free: false }));
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const set = <K extends keyof Checkout>(k: K, v: Checkout[K]) => setForm((f) => ({ ...f, [k]: v }));

  const canFree = stamps >= STAMPS_FOR_FREE;
  const cheapest = basket.reduce((a, l) => {
    const unit = priceOfLine(l) / l.qty;
    return a === 0 || unit < a ? unit : a;
  }, 0);
  const sub = sumOf(basket);
  const discount = form.free && canFree ? cheapest : 0;
  const total = sub - discount;

  const errors = {
    bay: form.mode === 'car' && !form.bay ? 'اختر رقم الموقف الذي تقف فيه.' : '',
    desc: form.mode === 'car' && form.desc.trim().length < 4 ? 'اكتب نوع السيارة ولونها، مثل: سيدان بيضاء.' : '',
    phone: form.mode === 'car' && !/^05\d{8}$/.test(latinDigits(form.phone.trim())) ? 'رقم الجوال 10 أرقام ويبدأ بـ 05.' : '',
  };
  const valid = !errors.bay && !errors.desc && !errors.phone;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!valid || busy) return;
    run(() => {
      if (form.mode === 'car') saveCar({ desc: form.desc.trim(), phone: latinDigits(form.phone.trim()) });
      place({ ...form, free: form.free && canFree }, total);
    }, 900);
  };

  if (basket.length === 0) {
    return (
      <div className={x.page}>
        <h1 className={x.title}>السلة</h1>
        <Blank title="سلتك فارغة" action={menuLink} />
      </div>
    );
  }

  return (
    <div className={x.page}>
      <h1 className={x.title}>السلة</h1>
      <ul className={x.lines}>
        {basket.map((l) => {
          const d = drinkById.get(l.drink);
          if (!d) return null;
          return (
            <li key={l.key}>
              <Cup drink={d} opts={l.opts} mini />
              <strong className={`${x.name} ${x.grow}`}>{d.name}</strong>
              <b className={x.price}>{sar(priceOfLine(l))}</b>
              <CupLabel drink={d} opts={l.opts} />
              <Stepper value={l.qty} min={0} max={MAX_QTY} onChange={(n) => setQty(l.key, n)} label={`كمية ${d.name}`}>
                <span className={x.num}>{l.qty}</span>
              </Stepper>
            </li>
          );
        })}
      </ul>

      <form className={x.form} onSubmit={submit} noValidate>
        <Choices label="طريقة الاستلام" value={form.mode} onPick={(v) => set('mode', v)} options={[{ id: 'pickup', label: 'من الكاونتر' }, { id: 'car', label: 'إلى السيارة' }]} />
        <Choices label="متى يجهز" value={form.wait} onPick={(v) => set('wait', v)} options={WAITS.map((w, i) => ({ id: w, label: i === 0 ? 'بأسرع وقت' : timeLabel(now + w), sub: minutesLabel(w) }))} />

        {form.mode === 'car' && (
          <>
            <Choices label="رقم الموقف أمام الفرع" value={form.bay} onPick={(v) => set('bay', v)} options={BAYS.map((b) => ({ id: b, label: b }))} />
            {tried && errors.bay && <p className={x.error} role="alert">{errors.bay}</p>}
            <label className={x.field}>
              <span>وصف السيارة</span>
              <input value={form.desc} onChange={(e) => set('desc', e.target.value)} aria-invalid={tried && !!errors.desc} />
              {tried && errors.desc && <span className={x.error} role="alert">{errors.desc}</span>}
            </label>
            <label className={x.field}>
              <span>رقم الجوال</span>
              <input inputMode="numeric" dir="ltr" value={form.phone} onChange={(e) => set('phone', e.target.value)} placeholder="05XXXXXXXX" aria-invalid={tried && !!errors.phone} />
              {tried && errors.phone && <span className={x.error} role="alert">{errors.phone}</span>}
            </label>
          </>
        )}

        {canFree && (
          <label className={x.freeRow}>
            <input type="checkbox" checked={form.free} onChange={(e) => set('free', e.target.checked)} />
            <span>استخدم {STAMPS_FOR_FREE} أختام: أرخص كوب مجاناً</span>
          </label>
        )}

        <dl className={x.receipt}>
          <div>
            <dt>{cupsLabel(cupsIn(basket))}</dt>
            <dd>{sar(sub)}</dd>
          </div>
          {discount > 0 && (
            <div>
              <dt>الكوب المجاني</dt>
              <dd>خصم {sar(discount)}</dd>
            </div>
          )}
          <div>
            <dt>شامل ضريبة 15%</dt>
            <dd>{sar(vatOf(total), 2)}</dd>
          </div>
          <div className={x.grand}>
            <dt>الإجمالي</dt>
            <dd>{sar(total)}</dd>
          </div>
        </dl>

        {busy && (
          <p className={x.notice}>
            لديك طلب جارٍ. استلمه أولاً ثم أرسل طلباً جديداً. {orderLink}
          </p>
        )}
        <button type="submit" className={`${x.primary} ${x.wide}`} disabled={pending || busy}>
          {pending ? 'جارٍ الإرسال…' : `أرسل الطلب، ${sar(total)}`}
        </button>
        <p className={x.muted}>الدفع عند الاستلام.</p>
      </form>
    </div>
  );
}

function OrderScreen({ order, past, collect, cancel, repeat, copy, menuLink }: { order: Order | null; past: Past[]; collect: () => void; cancel: () => void; repeat: (lines: Line[]) => void; copy: (o: Past) => void; menuLink: ReactNode }) {
  const month = past.filter((p) => p.date.startsWith(todayIso().slice(0, 7)));
  const history = (
    <section className={x.history}>
      {past.length > 0 && (
        <div className={x.month}>
          <p>
            هذا الشهر: {cupsLabel(month.reduce((a, p) => a + cupsIn(p.lines), 0))} · <bdi>{sar(month.reduce((a, p) => a + p.total, 0))}</bdi>
          </p>
          <button type="button" className={x.btn} onClick={() => exportCsv(past)}>
            تصدير CSV
          </button>
        </div>
      )}
      <h2>طلبات سابقة</h2>
      {past.length === 0 ? (
        <Blank title="لا توجد طلبات سابقة" />
      ) : (
        <ul>
          {past.map((p) => (
            <li key={p.no}>
              <div className={x.grow}>
                <strong>{namesOf(p.lines)}</strong>
                <small>
                  <bdi>{p.no}</bdi>، {gDate(p.date)}، <bdi>{sar(p.total)}</bdi>
                </small>
              </div>
              <div className={x.rowActions}>
                <button type="button" className={x.btn} onClick={() => repeat(p.lines)}>
                  أضف
                </button>
                <button type="button" className={x.btn} onClick={() => copy(p)}>
                  نسخ الطلب
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );

  if (!order) {
    return (
      <div className={x.page}>
        <h1 className={x.title}>طلبي</h1>
        <Blank title="لا يوجد طلب جارٍ" action={menuLink} />
        {history}
      </div>
    );
  }

  const ready = order.left <= 0;
  const progress = 1 - Math.max(0, order.left) / order.full;
  const step = ready ? 2 : progress > 0.35 ? 1 : 0;
  const steps = ['استلمنا الطلب', 'الباريستا يحضّره', order.car ? `جاهز، نوصله للموقف ${order.car.bay}` : 'جاهز على الكاونتر'];

  return (
    <div className={x.page}>
      <header className={x.due}>
        <h1>{ready ? 'طلبك جاهز' : `يجهز ${timeLabel(order.due)}`}</h1>
        <p role="status">
          طلب <bdi>{order.no}</bdi> · {ready ? 'جاهز' : step === 0 ? 'وصل الطلب' : 'قيد التحضير'}
        </p>
      </header>
      <p className={x.bay}>{order.car ? `الموقف ${order.car.bay}، ${order.car.desc}` : 'الاستلام من الكاونتر'}</p>

      <ol className={x.steps}>
        {steps.map((label, i) => (
          <li key={label} className={i <= step ? x.on : undefined} aria-current={i === step ? 'step' : undefined}>
            <span aria-hidden="true">{(i < step || ready) && <Icon name="check" size={16} />}</span>
            {label}
          </li>
        ))}
      </ol>

      <ul className={x.cups}>
        {order.lines.map((l) => {
          const d = drinkById.get(l.drink);
          if (!d) return null;
          return (
            <li key={l.key}>
              <strong className={x.name}>
                {d.name}
                {l.qty > 1 && ` ×${l.qty}`}
              </strong>
              <CupLabel drink={d} opts={l.opts} />
            </li>
          );
        })}
      </ul>
      <p className={x.spread}>
        <span>المطلوب عند الاستلام</span>
        <strong className={x.price}>{sar(order.total)}</strong>
      </p>

      {ready ? (
        <button type="button" className={`${x.primary} ${x.wide}`} onClick={collect}>
          استلمت طلبي
        </button>
      ) : (
        <div className={x.actions}>
          {step === 0 && (
            <button type="button" className={x.danger} onClick={cancel}>
              إلغاء الطلب
            </button>
          )}
        </div>
      )}
      <button type="button" className={`${x.btn} ${x.wide}`} onClick={() => copy({ no: order.no, date: todayIso(), lines: order.lines, total: order.total, due: order.due, car: order.car })}>
        نسخ الطلب
      </button>
      {history}
    </div>
  );
}

function CardScreen({ stamps, favs, reorder, remove, menuLink }: { stamps: number; favs: Fav[]; reorder: (f: Fav) => void; remove: (f: Fav) => void; menuLink: ReactNode }) {
  return (
    <div className={x.page}>
      <h1 className={x.title}>بطاقتي</h1>
      <StampCard stamps={stamps} />
      <p className={x.muted}>ختم لكل كوب مدفوع تستلمه. كل {STAMPS_FOR_FREE} أختام بكوب مجاني تختاره في السلة.</p>

      <section className={x.favs}>
        <h2>المفضلة</h2>
        {favs.length === 0 ? (
          <Blank title="لا توجد مشروبات محفوظة" action={menuLink} />
        ) : (
          <ul>
            {favs.map((f) => {
              const d = drinkById.get(f.drink);
              if (!d) return null;
              return (
                <li key={f.id}>
                  <Cup drink={d} opts={f.opts} mini />
                  <strong className={`${x.name} ${x.grow}`}>{d.name}</strong>
                  <button type="button" className={x.iconBtn} onClick={() => remove(f)} aria-label={`حذف ${d.name} من المفضلة`}>
                    <Icon name="trash" size={18} />
                  </button>
                  <CupLabel drink={d} opts={f.opts} />
                  <button type="button" className={x.again} onClick={() => reorder(f)} disabled={d.soldOut}>
                    {d.soldOut ? 'نفد اليوم' : `أضف، ${sar(unitPrice(d, f.opts))}`}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

/* ───────── app ───────── */
const seedFavs = (): Fav[] => [
  { id: 'f1', drink: 'spanish', opts: { size: 'm', milk: 'full', shots: 2, sweet: 50, temp: 'iced' } },
  { id: 'f2', drink: 'flat', opts: { size: 's', milk: 'oat', shots: 2, sweet: 0, temp: 'hot' } },
];

const seedPast = (): Past[] => {
  const latte: Opts = { size: 'm', milk: 'oat', shots: 2, sweet: 0, temp: 'hot' };
  return [
    { no: 'B-4127', date: addDays(todayIso(), -2), total: 44, mode: 'pickup', due: 7 * 60 + 40, lines: [{ key: 'p1', drink: 'spanish', qty: 1, opts: { size: 'm', milk: 'full', shots: 2, sweet: 50, temp: 'iced' } }, { key: 'p2', drink: 'americano', qty: 1, opts: { size: 'l', milk: 'none', shots: 3, sweet: 0, temp: 'hot' } }] },
    { no: 'B-3986', date: addDays(todayIso(), -9), total: 25, mode: 'pickup', due: 16 * 60 + 15, lines: [{ key: 'p3', drink: 'latte', qty: 1, opts: { ...latte, size: 'l' } }] },
    { no: 'B-3871', date: addDays(todayIso(), -23), total: 66, mode: 'pickup', due: 8 * 60 + 5, lines: [{ key: 'p4', drink: 'latte', qty: 2, opts: latte }, { key: 'p5', drink: 'flat', qty: 1, opts: { size: 'm', milk: 'full', shots: 2, sweet: 0, temp: 'hot' } }] },
  ];
};

const clockMinutes = () => {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
};

export default function Bunn() {
  const { page, param, go, href } = useRoute<Page>('bunn', PAGES, 'menu');
  const [basket, setBasket] = usePersisted<Line[]>('bunn:basket', []);
  const [order, setOrder] = usePersisted<Order | null>('bunn:order', null);
  const [past, setPast] = usePersisted<Past[]>('bunn:past2', seedPast);
  const [favs, setFavs] = usePersisted<Fav[]>('bunn:favs', seedFavs);
  const [stamps, setStamps] = usePersisted<number>('bunn:stamps', SEED_STAMPS);
  const [seedStampsGone, setSeedStampsGone] = usePersisted<boolean>('bunn:seed-stamps-gone', false);
  // kept here: the basket screen unmounts on submit, before it could persist
  const [car, setCar] = usePersisted('bunn:car', { desc: '', phone: '' });
  const [confirm, setConfirm] = useState(false);
  const [toast, showToast] = useToast();
  const [undo, setUndo] = useState<{ text: string; run: () => void } | null>(null);
  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), 6000);
    return () => clearTimeout(t);
  }, [undo]);
  // one message at a time: a plain toast replaces a pending undo and vice versa
  const show = (text: string, tone?: 'ok' | 'err') => {
    setUndo(null);
    showToast(text, tone);
  };
  const copy = (o: Past) => {
    const done = navigator.clipboard?.writeText(orderText(o)) ?? Promise.reject(new Error('no clipboard'));
    done.then(() => show('نُسخ'), () => show('تعذر النسخ', 'err'));
  };
  const drink = page === 'drink' ? drinkById.get(param) : undefined;

  const titles: Record<Page, string> = { menu: 'القائمة', drink: drink?.name ?? 'مشروب', basket: 'السلة', order: 'طلبي', card: 'بطاقتي' };
  useTitle(`${titles[page]} · ${APP}`);
  // removes the seeded history; the basket and any order are the visitor's own
  useStartBlank(() => {
    const orders = new Set(seedPast().map((p) => p.no));
    const drinksSaved = new Set(seedFavs().map((f) => f.id));
    setPast((list) => list.filter((p) => !orders.has(p.no)));
    setFavs((list) => list.filter((f) => !drinksSaved.has(f.id)));
    // the button can be pressed again: take the sample stamps away once, never the earned ones
    if (!seedStampsGone) {
      setStamps((n) => Math.max(0, n - SEED_STAMPS));
      setSeedStampsGone(true);
    }
    setUndo(null);
  });

  const running = !!order && order.left > 0;
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => {
      // the demo clock runs fast: every order finishes in about 40 real seconds
      setOrder((o) => (o ? { ...o, left: Math.max(0, o.left - Math.ceil(o.full / 40)) } : o));
    }, 1000);
    return () => clearInterval(t);
  }, [running, setOrder]);

  const add = (id: string, opts: Opts, qty: number) => {
    if (isSoldOut(id)) return show('نفد اليوم', 'err');
    setBasket((b) => addLine(b, id, opts, qty));
    show(`${drinkById.get(id)?.name} في السلة`);
  };
  const reorder = (f: Fav) => {
    add(f.drink, f.opts, 1);
    if (!isSoldOut(f.drink)) go('basket');
  };
  const repeat = (lines: Line[]) => {
    const available = lines.filter((l) => !isSoldOut(l.drink));
    if (available.length === 0) return show('نفد اليوم', 'err');
    setBasket((b) => available.reduce((acc, l) => addLine(acc, l.drink, l.opts, l.qty), b));
    show(available.length < lines.length ? 'أضيف المتوفر إلى السلة' : 'الطلب السابق في السلة');
    go('basket');
  };
  const toggleFav = (id: string, opts: Opts) => {
    const found = favs.find((f) => f.drink === id && sameOpts(f.opts, opts));
    setFavs((list) => (found ? list.filter((f) => f.id !== found.id) : [{ id: uid(), drink: id, opts }, ...list]));
    show(found ? 'أُزيل من المفضلة' : 'حُفظ في المفضلة');
  };
  const setQty = (key: string, qty: number) => {
    if (qty > 0) return setBasket((b) => b.map((l) => (l.key === key ? { ...l, qty } : l)));
    const at = basket.findIndex((l) => l.key === key);
    const line = basket[at];
    if (!line) return;
    setBasket((b) => b.filter((l) => l.key !== key));
    setUndo({ text: `حُذف ${drinkById.get(line.drink)?.name ?? 'المشروب'}`, run: () => setBasket((b) => [...b.slice(0, at), line, ...b.slice(at)]) });
  };
  const removeFav = (fav: Fav) => {
    const at = favs.findIndex((f) => f.id === fav.id);
    setFavs((list) => list.filter((f) => f.id !== fav.id));
    setUndo({ text: 'أُزيل من المفضلة', run: () => setFavs((list) => [...list.slice(0, at), fav, ...list.slice(at)]) });
  };
  const place = (c: Checkout, total: number) => {
    const full = c.wait * 60;
    setOrder({
      // past is capped, so number from the highest one to keep history keys unique
      no: `B-${Math.max(4127, ...past.map((p) => Number(p.no.slice(2)))) + 1}`,
      lines: basket,
      mode: c.mode,
      due: (clockMinutes() + c.wait) % 1440,
      total,
      left: full,
      full,
      free: c.free,
      car: c.mode === 'car' ? { bay: c.bay, desc: c.desc.trim() } : undefined,
    });
    if (c.free) setStamps((n) => n - STAMPS_FOR_FREE);
    setBasket([]);
    go('order');
  };
  const collect = () => {
    if (!order) return;
    const earned = cupsIn(order.lines) - (order.free ? 1 : 0);
    setStamps((n) => n + earned);
    setPast((p) => [{ no: order.no, date: todayIso(), lines: order.lines, total: order.total, mode: order.mode, due: order.due, car: order.car }, ...p].slice(0, HISTORY_CAP));
    setOrder(null);
    show(earned > 0 ? `بالعافية · ${arCount(earned, 'ختم واحد', 'ختمان', 'أختام', 'ختماً')} في بطاقتك` : 'بالعافية');
    go('card');
  };
  const cancelOrder = () => {
    if (order) {
      if (order.free) setStamps((n) => n + STAMPS_FOR_FREE);
      setBasket((b) => order.lines.reduce((acc, l) => addLine(acc, l.drink, l.opts, l.qty), b));
      setOrder(null);
      show('أُلغي الطلب، والمشروبات في السلة');
      go('basket');
    }
    setConfirm(false);
  };

  const menuLink = (
    <Link to={href('menu')} go={() => go('menu')} className={x.primary}>
      افتح القائمة
    </Link>
  );
  const backLink = (
    <Link to={href('menu')} go={() => go('menu')} className={x.back}>
      <Icon name="arrowR" size={18} />
      القائمة
    </Link>
  );
  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}/${param}`}
      aside={
        <div className={x.aside}>
          <p className={x.wordmark}>{APP}</p>
          <p>{BRANCH}</p>
          <p>
            <bdi>{HOURS}</bdi>
          </p>
        </div>
      }
      tabs={
        <Tabs
          current={page === 'drink' ? 'menu' : page}
          href={(p) => href(p)}
          go={(p) => go(p)}
          items={[
            { id: 'menu', label: 'القائمة', icon: 'home' },
            { id: 'basket', label: 'السلة', icon: 'bag', count: cupsIn(basket) },
            { id: 'order', label: 'طلبي', icon: 'clock', count: order ? 1 : 0 },
            { id: 'card', label: 'بطاقتي', icon: 'gift' },
          ]}
        />
      }
      overlay={
        <>
          {confirm && order && 1 - order.left / order.full <= 0.35 && <ConfirmCancel onKeep={() => setConfirm(false)} onCancel={cancelOrder} />}
          {undo ? (
            <div className={x.undoToast} role="status">
              <span>{undo.text}</span>
              <button
                type="button"
                onClick={() => {
                  undo.run();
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
      {page === 'menu' && <MenuScreen favs={favs} order={order} reorder={reorder} href={href} go={go} />}
      {page === 'drink' &&
        (drink ? (
          <DrinkScreen key={drink.id} drink={drink} favs={favs} onFav={(o) => toggleFav(drink.id, o)} onAdd={(o, q) => { add(drink.id, o, q); go('basket'); }} back={backLink} />
        ) : (
          <div className={x.page}>
            <h1 className={x.title}>مشروب غير موجود</h1>
            <Blank title="هذا المشروب ليس في القائمة" action={menuLink} />
          </div>
        ))}
      {page === 'basket' && (
        <BasketScreen
          basket={basket}
          setQty={setQty}
          stamps={stamps}
          busy={!!order}
          now={clockMinutes()}
          place={place}
          saved={car}
          saveCar={setCar}
          menuLink={menuLink}
          orderLink={
            <Link to={href('order')} go={() => go('order')}>
              تابع الطلب
            </Link>
          }
        />
      )}
      {page === 'order' && (
        <OrderScreen
          order={order}
          past={past}
          collect={collect}
          cancel={() => setConfirm(true)}
          repeat={repeat}
          copy={copy}
          menuLink={menuLink}
        />
      )}
      {page === 'card' && <CardScreen stamps={stamps} favs={favs} reorder={reorder} remove={removeFav} menuLink={menuLink} />}
    </PhoneStage>
  );
}
