import '@fontsource/almarai/400.css';
import '@fontsource/almarai/700.css';
import '@fontsource/rubik/500.css';
import '@fontsource/rubik/700.css';
import { useState, useSyncExternalStore, type FormEvent } from 'react';
import { gDate, sar, usePending } from '../gulf';
import { Icon } from '../icons';
import { todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Link, Toast } from '../ui';
import x from './itr.module.css';

const PAGES = ['home', 'quiz', 'perfume', 'samples', 'cart', 'log'] as const;
type Page = (typeof PAGES)[number];
type Go = (p: Page, param?: string) => void;
type Href = (p: Page, param?: string) => string;

/* ───────── البيانات ───────── */
type FamilyId = 'floral' | 'woody' | 'amber' | 'citrus' | 'aqua';
const FAMILIES: Record<FamilyId, { name: string; fem: string; color: string; line: string }> = {
  floral: { name: 'زهري', fem: 'الزهرية', color: '#a8305a', line: 'ورد وياسمين وزهر البرتقال' },
  woody: { name: 'خشبي', fem: 'الخشبية', color: '#7a4a22', line: 'أرز وصندل ونجيل' },
  amber: { name: 'شرقي', fem: 'الشرقية', color: '#b4641a', line: 'عنبر وبخور وتوابل دافئة' },
  citrus: { name: 'حمضي', fem: 'الحمضية', color: '#8d8a10', line: 'برغموت ويوسفي وليمون' },
  aqua: { name: 'منعش', fem: 'المنعشة', color: '#1f7488', line: 'نسيم بحري وأعشاب خضراء' },
};
const FAMILY_IDS = Object.keys(FAMILIES) as FamilyId[];

type Occasion = 'work' | 'evening' | 'daily' | 'wedding';
type Season = 'summer' | 'winter' | 'any';
type Strength = 'soft' | 'medium' | 'strong';

interface Perfume {
  id: string;
  name: string;
  family: FamilyId;
  price50: number;
  price100: number;
  sku: string;
  /** Oil concentration, percent */
  conc: number;
  stock50: number;
  stock100: number;
  /** ISO date the listing went up */
  listed: string;
  featured?: boolean;
  top: string[];
  heart: string[];
  base: string[];
  occasions: Occasion[];
  season: Season;
  strength: Strength;
  /** null when longevity has not been measured */
  hours: number | null;
}

const PERFUMES: Perfume[] = [
  { id: 'wardat-taif', stock50: 14, stock100: 6, listed: '2026-11-03', name: 'وردة السحر', family: 'floral', price50: 289, price100: 437, sku: 'WRD-050', conc: 18, top: ['برغموت', 'توت وردي'], heart: ['ورد جوري', 'فاوانيا'], base: ['مسك أبيض', 'صندل'], occasions: ['daily', 'wedding'], season: 'any', strength: 'medium', hours: 7 },
  { id: 'yasmin-layl', stock50: 9, stock100: 3, listed: '2026-09-17', featured: true, name: 'ياسمين الليل', family: 'floral', price50: 318, price100: 492, sku: 'YSM-051', conc: 20, top: ['كمثرى', 'فلفل وردي'], heart: ['ياسمين', 'مسك الروم'], base: ['فانيلا', 'عنبر'], occasions: ['evening', 'wedding'], season: 'winter', strength: 'strong', hours: 9 },
  { id: 'arz-qadim', stock50: 7, stock100: 0, listed: '2026-08-22', name: 'ظل الأرز', family: 'woody', price50: 342, price100: 518, sku: 'ARZ-052', conc: 17, top: ['هيل', 'جريب فروت'], heart: ['أرز', 'إيريس'], base: ['نجيل الهند', 'جلد'], occasions: ['work', 'daily'], season: 'any', strength: 'medium', hours: 8 },
  { id: 'sandal-fajr', stock50: 11, stock100: 4, listed: '2026-10-08', name: 'صندل الفجر', family: 'woody', price50: 313, price100: 474, sku: 'SND-053', conc: 15, top: ['زنجبيل'], heart: ['خشب الصندل', 'بنفسج'], base: ['مسك', 'تونكا'], occasions: ['work', 'daily'], season: 'winter', strength: 'soft', hours: null },
  { id: 'anbar-majlis', stock50: 3, stock100: 2, listed: '2026-12-01', featured: true, name: 'عنبر المجلس الملكي، تركيز مضاعف', family: 'amber', price50: 424, price100: 645, sku: 'ANB-054', conc: 30, top: ['زعفران', 'قرفة'], heart: ['بخور', 'ورد داكن'], base: ['عنبر', 'عود'], occasions: ['evening', 'wedding'], season: 'winter', strength: 'strong', hours: 12 },
  { id: 'layali-najd', stock50: 8, stock100: 5, listed: '2026-07-29', name: 'ليالي الكثبان', family: 'amber', price50: 364, price100: 553, sku: 'KTH-055', conc: 22, top: ['هيل', 'تمر'], heart: ['قرنفل', 'لبان'], base: ['باتشولي', 'فانيلا'], occasions: ['evening', 'daily'], season: 'winter', strength: 'medium', hours: 9 },
  { id: 'limon-sabah', stock50: 23, stock100: 12, listed: '2026-06-14', name: 'صباح اليوسفي', family: 'citrus', price50: 228, price100: 349, sku: 'YUS-056', conc: 12, top: ['يوسفي', 'ليمون'], heart: ['زهر البرتقال', 'ريحان'], base: ['مسك خفيف'], occasions: ['work', 'daily'], season: 'summer', strength: 'soft', hours: 5 },
  { id: 'bergamot-mirage', stock50: 6, stock100: 1, listed: '2026-10-27', name: 'سراب البرغموت', family: 'citrus', price50: 273, price100: 414, sku: 'BRG-057', conc: 14, top: ['برغموت', 'نعناع'], heart: ['شاي أخضر', 'لافندر'], base: ['أرز', 'عنبر رمادي'], occasions: ['work', 'evening'], season: 'summer', strength: 'medium', hours: 7 },
  { id: 'mawj-ahmar', stock50: 17, stock100: 9, listed: '2026-05-30', name: 'موج الساحل', family: 'aqua', price50: 262, price100: 398, sku: 'SHL-058', conc: 12, top: ['نسيم بحري', 'ليمون أخضر'], heart: ['مريمية', 'إكليل الجبل'], base: ['خشب طافٍ', 'مسك'], occasions: ['daily', 'work'], season: 'summer', strength: 'soft', hours: 6 },
  { id: 'ghaym-asir', stock50: 2, stock100: 7, listed: '2026-11-19', name: 'غيم الجبال', family: 'aqua', price50: 304, price100: 463, sku: 'JBL-059', conc: 14, top: ['أوراق التين', 'خيار'], heart: ['خزامى', 'زنبق الماء'], base: ['طحلب', 'صندل'], occasions: ['daily', 'evening'], season: 'summer', strength: 'medium', hours: 7 },
];
const byId = (id: string) => PERFUMES.find((p) => p.id === id);
const SIZES = [50, 100] as const;
const priceOf = (p: Perfume, size: 50 | 100) => (size === 50 ? p.price50 : p.price100);
const stockOf = (p: Perfume, size: 50 | 100) => (size === 50 ? p.stock50 : p.stock100);
/** Arabic number agreement for hour counts */
const hoursCount = (n: number) =>
  n === 1 ? 'ساعة واحدة' : n === 2 ? 'ساعتان' : Number.isInteger(n) && n >= 3 && n <= 10 ? `${n} ساعات` : `${n} ساعة`;
const hoursText = (p: Perfume) => (p.hours === null ? 'الثبات غير محدد' : `ثبات ${hoursCount(p.hours)}`);
/** Quantity cap for a cart line: stock for bottles, 9 for sample sets */
const maxQty = (id: string, size: 50 | 100) => {
  const p = byId(id);
  return p ? Math.min(9, stockOf(p, size)) : 9;
};

interface Question<K extends string = string> {
  key: K;
  title: string;
  options: { value: string; label: string; hint: string }[];
}
type AnswerKey = 'occasion' | 'family' | 'season' | 'strength';
type Answers = Partial<Record<AnswerKey, string>>;
const QUESTIONS: Question<AnswerKey>[] = [
  { key: 'occasion', title: 'وقت الاستعمال', options: [
    { value: 'work', label: 'في العمل', hint: 'ساعات الدوام' },
    { value: 'daily', label: 'كل يوم', hint: 'استعمال يومي' },
    { value: 'evening', label: 'في المساء', hint: 'عشاء وسهرة' },
    { value: 'wedding', label: 'في المناسبات', hint: 'أعراس وأعياد' },
  ] },
  { key: 'family', title: 'العائلة العطرية', options: FAMILY_IDS.map((f) => ({ value: f, label: FAMILIES[f].name, hint: FAMILIES[f].line })) },
  { key: 'season', title: 'الموسم', options: [
    { value: 'summer', label: 'حرّ الصيف', hint: 'حر ورطوبة' },
    { value: 'winter', label: 'برد الشتاء', hint: 'جو بارد' },
    { value: 'any', label: 'طوال السنة', hint: 'بلا موسم محدد' },
  ] },
  { key: 'strength', title: 'الانتشار', options: [
    { value: 'soft', label: 'هادئ', hint: 'يُشم عن قرب' },
    { value: 'medium', label: 'متوسط', hint: 'على مسافة ذراع' },
    { value: 'strong', label: 'قوي', hint: 'على مسافة أبعد' },
  ] },
];

const OCCASION_NAMES: Record<Occasion, string> = { work: 'العمل', evening: 'المساء', daily: 'الاستعمال اليومي', wedding: 'المناسبات' };
const STRENGTH_NAMES: Record<Strength, string> = { soft: 'هادئ', medium: 'متوسط', strong: 'قوي' };

const SEASON_NAMES: Record<Season, string> = { summer: 'الصيف', winter: 'الشتاء', any: 'كل السنة' };
const OCCASION_SHORT: Record<Occasion, string> = { work: 'العمل', evening: 'المساء', daily: 'كل يوم', wedding: 'المناسبات' };
const facts = (p: Perfume) =>
  `${p.heart[0]} على ${p.base[0]}. تركيز ${p.conc}%. يناسب ${p.occasions.map((o) => OCCASION_SHORT[o]).join(' و')}.`;
const perMl = (price: number, size: number) => `${sar(price / size, 2)} / مل`;

/** Arabic-Indic and Persian digits to Latin */
const latinDigits = (v: string) => v.replace(/[٠-٩۰-۹]/g, (d) => String(d.charCodeAt(0) & 0xf));
/** Folds case, hamza, taa marbuta and diacritics so search matches common spellings */
const fold = (v: string) =>
  v.toLowerCase().replace(/[\u064B-\u065F\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').trim();

function matchPerfumes(a: Answers) {
  return PERFUMES.map((p) => {
    let score = 0;
    const reasons: string[] = [];
    const hits = [a.family === p.family, p.occasions.includes(a.occasion as Occasion), p.season === 'any' || a.season === 'any' || a.season === p.season, a.strength === p.strength].filter(Boolean).length;
    if (a.family === p.family) {
      score += 40;
      reasons.push(`العائلة: ${FAMILIES[p.family].name}. القلب: ${p.heart.join('، ')}.`);
    }
    if (a.occasion && p.occasions.includes(a.occasion as Occasion)) {
      score += 28;
      reasons.push(`يناسب ${OCCASION_NAMES[a.occasion as Occasion]}.`);
    }
    if (p.season === 'any') {
      score += a.season === 'any' ? 18 : 10;
      reasons.push('يصلح طوال السنة.');
    } else if (a.season === p.season) {
      score += 18;
      reasons.push(`موسمه ${SEASON_NAMES[p.season]}.`);
    } else if (a.season === 'any') {
      score += 6;
      reasons.push(`أنسب لموسم ${SEASON_NAMES[p.season]}.`);
    }
    if (a.strength === p.strength) {
      score += 14;
      reasons.push(`انتشار ${STRENGTH_NAMES[p.strength]}.`);
    }
    return { p, score, hits, reasons };
  })
    .sort((m, n) => n.score - m.score)
    .slice(0, 3);
}

/* ───────── السلة والطلبات ───────── */
type CartLine = { key: string; kind: 'bottle'; id: string; size: 50 | 100; qty: number } | { key: string; kind: 'set'; ids: string[]; qty: number };
interface Order {
  id: string;
  date: string;
  lines: CartLine[];
  total: number;
  name: string;
  city: string;
  mobile: string;
  street: string;
  pay: string;
  shipping: number;
}
type Delivery = Pick<Order, 'name' | 'city' | 'mobile' | 'street' | 'pay'>;
const SET_PRICE = 95;
const FREE_SHIPPING = 300;
const linePrice = (l: CartLine) => {
  if (l.kind === 'set') return SET_PRICE;
  const p = byId(l.id);
  return p ? (l.size === 50 ? p.price50 : p.price100) : 0;
};
const lineTitle = (l: CartLine) => (l.kind === 'set' ? 'طقم العينات (5 × 2 مل)' : `${byId(l.id)?.name ?? ''} (${l.size} مل)`);
const setNames = (ids: string[]) => ids.map((i) => byId(i)?.name ?? i).join('، ');
const vatOf = (total: number) => (total * 15) / 115;
const orderText = (o: Order) =>
  [
    `طلب ${o.id}، بانتظار التأكيد`,
    ...o.lines.map((l) => `${lineTitle(l)} × ${l.qty}: ${sar(linePrice(l) * l.qty)}${l.kind === 'set' ? `\n  العينات: ${setNames(l.ids)}` : ''}`),
    `التوصيل: ${o.shipping ? sar(o.shipping) : 'مجاني'}`,
    `منها ضريبة القيمة المضافة 15%: ${sar(vatOf(o.total), 2)}`,
    `الإجمالي: ${sar(o.total)}`,
    `الاسم: ${o.name}`,
    `الجوال: ${o.mobile}`,
    `العنوان: ${o.city}، ${o.street}`,
    `الدفع: ${o.pay}`,
  ].join('\n');

/** Copy button with a selectable fallback when the clipboard is blocked */
function CopyText({ text, label, primary }: { text: string; label: string; primary?: boolean }) {
  const [state, setState] = useState<'idle' | 'done' | 'failed'>('idle');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setState('done');
    } catch {
      setState('failed');
    }
  };
  return (
    <div className={x.copy}>
      <button type="button" className={primary ? x.btnPrimary : x.btn} onClick={copy}>{label}</button>
      <p role="status" className={x.note}>{state === 'done' ? 'نُسخ النص.' : state === 'failed' ? 'تعذر النسخ. حدد النص وانسخه يدوياً.' : ''}</p>
      {state === 'failed' && <textarea className={x.copyArea} readOnly rows={8} value={text} aria-label="النص المطلوب نسخه" onFocus={(e) => e.currentTarget.select()} />}
    </div>
  );
}

/* ───────── شريط الشم ───────── */
/** Perfumer's blotter: shaded length is longevity on a 12-hour scale, the dipped tip is the family colour */
function Blotter({ p, large }: { p: Perfume; large?: boolean }) {
  const len = p.hours === null ? 0 : (Math.min(12, p.hours) / 12) * 60;
  return (
    <svg className={large ? x.blotLarge : x.blot} viewBox="0 0 16 70" preserveAspectRatio="none" role="img" aria-label={`${FAMILIES[p.family].name}، ${hoursText(p)}`}>
      <rect className={x.paper} x="0.5" y="0.5" width="15" height="69" />
      {len > 0 && <rect className={x.shade} x="1" y={62 - len} width="14" height={len} />}
      {Array.from({ length: 11 }, (_, i) => <path key={i} className={x.tick} d={`M1 ${62 - (i + 1) * 5}h${i === 5 ? 8 : 4}`} />)}
      <rect x="1" y="62" width="14" height="7" fill={FAMILIES[p.family].color} />
    </svg>
  );
}

/* ───────── الرئيسية ───────── */
type AddBottle = (id: string, size: 50 | 100) => void;
function PerfumeRow({ p, href, go, onAdd, reasons, featured }: { p: Perfume; href: Href; go: Go; onAdd: AddBottle; reasons?: string[]; featured?: boolean }) {
  return (
    <li className={featured ? `${x.row} ${x.featured}` : x.row}>
      <Blotter p={p} />
      <div className={x.rowMain}>
        <Link to={href('perfume', p.id)} go={() => go('perfume', p.id)} className={x.rowName}>{p.name}</Link>
        {featured && <span className={x.flag}>مميز</span>}
        <p>{[...p.top, ...p.heart, ...p.base].join('، ')}</p>
        <p className={x.meta}>{FAMILIES[p.family].name}، {hoursText(p)} · <bdi>{p.sku}</bdi> · أُدرج {gDate(p.listed)}</p>
        {reasons?.map((r) => <p key={r} className={x.reason}>{r}</p>)}
      </div>
      <div className={x.rowPrices}>
        {SIZES.map((v) => {
          const price = priceOf(p, v);
          const out = stockOf(p, v) === 0;
          return (
            <button key={v} type="button" className={x.rowAdd} disabled={out} onClick={() => onAdd(p.id, v)} aria-label={out ? `${p.name}، ${v} مل، نفد` : `أضف ${p.name}، ${v} مل، ${sar(price)}`}>
              <strong className={x.price}>{out ? 'نفد' : sar(price)}</strong>
              <small>{v} مل{out ? '' : `، ${perMl(price, v)}`}</small>
              {!out && <Icon name="plus" size={14} />}
            </button>
          );
        })}
      </div>
    </li>
  );
}

type Sort = 'new' | 'low' | 'high' | 'hours';
type Picks = { family: string[]; occasion: string[]; strength: string[] };
const NO_PICKS: Picks = { family: [], occasion: [], strength: [] };
const GROUPS: { key: keyof Picks; title: string; options: [string, string][]; has: (p: Perfume, v: string) => boolean }[] = [
  { key: 'family', title: 'العائلة', options: FAMILY_IDS.map((f) => [f, FAMILIES[f].name]), has: (p, v) => p.family === v },
  { key: 'occasion', title: 'المناسبة', options: Object.entries(OCCASION_SHORT), has: (p, v) => p.occasions.includes(v as Occasion) },
  { key: 'strength', title: 'الانتشار', options: Object.entries(STRENGTH_NAMES), has: (p, v) => p.strength === v },
];

function useWide() {
  const [mq] = useState(() => window.matchMedia('(min-width: 901px)'));
  return useSyncExternalStore((cb) => {
    mq.addEventListener('change', cb);
    return () => mq.removeEventListener('change', cb);
  }, () => mq.matches);
}

function Home({ href, go, onAdd }: { href: Href; go: Go; onAdd: AddBottle }) {
  const [picks, setPicks] = useState<Picks>(NO_PICKS);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>('new');
  const wide = useWide();
  const q = fold(query);
  const min = toNum(from);
  const max = toNum(to);
  const list = PERFUMES.filter((p) =>
    GROUPS.every((g) => !picks[g.key].length || picks[g.key].some((v) => g.has(p, v))) &&
    (min === null || Number.isNaN(min) || p.price50 >= min) &&
    (max === null || Number.isNaN(max) || p.price50 <= max) &&
    (!q || [p.name, p.sku, ...p.top, ...p.heart, ...p.base].some((v) => fold(v).includes(q))),
  ).sort((a, b) =>
    sort === 'low' ? a.price50 - b.price50
    : sort === 'high' ? b.price50 - a.price50
    : sort === 'hours' ? (b.hours ?? -1) - (a.hours ?? -1)
    : Number(!!b.featured) - Number(!!a.featured) || b.listed.localeCompare(a.listed),
  );
  const active = picks.family.length + picks.occasion.length + picks.strength.length + (from ? 1 : 0) + (to ? 1 : 0);
  const clear = () => { setPicks(NO_PICKS); setFrom(''); setTo(''); setQuery(''); };
  const toggle = (k: keyof Picks, v: string) => setPicks({ ...picks, [k]: picks[k].includes(v) ? picks[k].filter((i) => i !== v) : [...picks[k], v] });
  return (
    <div className={x.market}>
      <details className={x.filters} key={String(wide)} open={wide}>
        <summary>تصفية النتائج{active ? ` (${active})` : ''}</summary>
        {GROUPS.map((g) => (
          <fieldset key={g.key}>
            <legend>{g.title}</legend>
            {g.options.map(([v, label]) => (
              <label key={v} className={x.check}>
                <input type="checkbox" checked={picks[g.key].includes(v)} onChange={() => toggle(g.key, v)} />
                <span>{label}</span>
                <small>{PERFUMES.filter((p) => g.has(p, v)).length}</small>
              </label>
            ))}
          </fieldset>
        ))}
        <fieldset>
          <legend>سعر 50 مل (ر.س)</legend>
          <div className={x.range}>
            <label className={x.field}><span>من</span><input className={x.input} inputMode="numeric" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
            <label className={x.field}><span>إلى</span><input className={x.input} inputMode="numeric" value={to} onChange={(e) => setTo(e.target.value)} /></label>
          </div>
        </fieldset>
        {active > 0 && <button type="button" className={x.textLink} onClick={clear}>امسح التصفية</button>}
      </details>

      <section className={x.listing}>
        <h1>العطور</h1>
        <p className={x.meta}>
          عينات 2 مل: 5 بـ <span className={x.price}>{sar(SET_PRICE)}</span> (<Link to={href('samples')} go={() => go('samples')}>طقم العينات</Link>)، والتوصيل مجاني من <span className={x.price}>{sar(FREE_SHIPPING)}</span>
        </p>
        <div className={x.toolbar}>
          <input type="search" className={`${x.input} ${x.search}`} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="اسم أو مكوّن، مثل: عنبر" aria-label="ابحث باسم العطر أو المكوّن" />
          <select className={`${x.input} ${x.sort}`} aria-label="الترتيب" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
            <option value="new">المميز ثم الأحدث</option>
            <option value="low">الأقل سعراً</option>
            <option value="high">الأعلى سعراً</option>
            <option value="hours">الأطول ثباتاً</option>
          </select>
        </div>
        <p className={x.count} aria-live="polite">عدد النتائج: {list.length}</p>
        {list.length === 0 ? (
          <div className={x.empty}>
            <p>لا يوجد عطر يطابق البحث والتصفية.</p>
            <button type="button" className={x.btn} onClick={clear}>امسح التصفية</button>
          </div>
        ) : (
          <ul className={x.rows}>
            {list.map((p) => <PerfumeRow key={p.id} p={p} href={href} go={go} onAdd={onAdd} featured={p.featured} />)}
          </ul>
        )}
      </section>
    </div>
  );
}

/* ───────── الاختبار ───────── */
function Quiz({ href, go, onAdd }: { href: Href; go: Go; onAdd: AddBottle }) {
  const [answers, setAnswers] = usePersisted<Answers>('itr:answers', {});
  const complete = QUESTIONS.every((q) => answers[q.key]);
  const [done, setDone] = useState(complete);
  const [tried, setTried] = useState(false);

  if (done && complete) {
    const results = matchPerfumes(answers);
    const summary = [
      'ترشيح عطور',
      ...QUESTIONS.map((q) => `${q.title}: ${q.options.find((o) => o.value === answers[q.key])?.label ?? ''}`),
      ...results.map(({ p }, i) => `${i + 1}. ${p.name}: ${p.heart[0]}، ${p.base[0]}. 50 مل بسعر ${sar(p.price50)}`),
    ].join('\n');
    return (
      <section className={x.section}>
        <div className={x.sectionHead}>
          <h1>الترشيحات (3)</h1>
          <button type="button" className={x.btn} onClick={() => { setAnswers({}); setDone(false); setTried(false); }}>أعد الاختبار</button>
        </div>
        <ol className={x.rows}>
          {results.map(({ p, hits, reasons }) => (
            <PerfumeRow key={p.id} p={p} href={href} go={go} onAdd={onAdd} reasons={[`يطابق ${hits} من 4 إجابات`, ...reasons]} />
          ))}
        </ol>
        <CopyText text={summary} label="انسخ الترشيح" />
        <p className={x.meta}>للتجربة قبل الشراء: <Link to={href('samples')} go={() => go('samples')}>طقم العينات</Link></p>
      </section>
    );
  }

  return (
    <form className={x.quiz} noValidate onSubmit={(e) => { e.preventDefault(); setTried(true); if (complete) setDone(true); }}>
      <h1>اختبار الرائحة</h1>
      {QUESTIONS.map((q) => (
        <fieldset key={q.key}>
          <legend>{q.title}</legend>
          {q.options.map((o) => (
            <label key={o.value} className={x.check}>
              <input type="radio" name={`itr-q-${q.key}`} checked={answers[q.key] === o.value} onChange={() => setAnswers({ ...answers, [q.key]: o.value })} />
              <span>{o.label}</span>
              <small>{o.hint}</small>
            </label>
          ))}
          {tried && !answers[q.key] && <em className={x.error}>اختر إجابة.</em>}
        </fieldset>
      ))}
      {tried && !complete && <p className={x.error} role="alert">أجب عن الأسئلة الأربعة.</p>}
      <button type="submit" className={x.btnPrimary}>اعرض الترشيحات</button>
    </form>
  );
}

/* ───────── صفحة العطر ───────── */
const LAYERS = [
  { key: 'top', name: 'القمة', when: 'عند الرش، نحو 15 دقيقة' },
  { key: 'heart', name: 'القلب', when: 'بعد القمة، عدة ساعات' },
  { key: 'base', name: 'القاعدة', when: 'آخر ما يبقى على الجلد والثياب' },
] as const;

function Product({ p, href, go, onAdd }: { p: Perfume; href: Href; go: Go; onAdd: AddBottle }) {
  const [size, setSize] = useState<50 | 100>(50);
  const stock = stockOf(p, size);
  const similar = PERFUMES.filter((o) => o.family === p.family && o.id !== p.id);
  return (
    <div className={x.section}>
      <Link to={href('home')} go={() => go('home')} className={x.textLink}>كل العطور</Link>
      <section className={x.product}>
        <Blotter p={p} large />
        <div className={x.buy}>
          <h1>{p.name}</h1>
          <p>{facts(p)}</p>
          <p className={x.meta}>{FAMILIES[p.family].name}، {hoursText(p)}</p>
          <p className={x.bigPrice}><span className={x.price}>{sar(priceOf(p, size))}</span> <small>{perMl(priceOf(p, size), size)}</small></p>
          <fieldset className={x.sizes}>
            <legend>الحجم</legend>
            {SIZES.map((v) => (
              <label key={v} className={x.check}>
                <input type="radio" name="itr-size" checked={size === v} disabled={stockOf(p, v) === 0} onChange={() => setSize(v)} />
                <span>{v} مل</span>
                <small>{stockOf(p, v) === 0 ? 'نفد' : `المتوفر ${stockOf(p, v)}`}</small>
              </label>
            ))}
          </fieldset>
          <button type="button" className={x.btnPrimary} disabled={stock === 0} onClick={() => onAdd(p.id, size)}>أضف إلى السلة</button>
        </div>
        <div className={x.tableWrap}>
          <table className={x.table}>
            <caption>المواصفات</caption>
            <tbody>
              <tr><th scope="row">الرمز</th><td><bdi>{p.sku}</bdi></td></tr>
              <tr><th scope="row">التركيز</th><td>{p.conc}%</td></tr>
              <tr><th scope="row">العائلة</th><td>{FAMILIES[p.family].name}</td></tr>
              <tr><th scope="row">الثبات</th><td>{p.hours === null ? 'غير محدد' : hoursCount(p.hours)}</td></tr>
              <tr><th scope="row">الانتشار</th><td>{STRENGTH_NAMES[p.strength]}</td></tr>
              <tr><th scope="row">تاريخ الإدراج</th><td>{gDate(p.listed)}</td></tr>
            </tbody>
          </table>
        </div>
      </section>

      <div className={x.tableWrap}>
        <table className={x.table}>
          <caption>المكونات</caption>
          <thead><tr><th scope="col">الطبقة</th><th scope="col">المكوّنات</th><th scope="col">متى تظهر</th></tr></thead>
          <tbody>
            {LAYERS.map((l) => (
              <tr key={l.key}><th scope="row">{l.name}</th><td>{p[l.key].join('، ')}</td><td>{l.when}</td></tr>
            ))}
          </tbody>
        </table>
      </div>

      {similar.length > 0 && (
        <section>
          <h2>من العائلة نفسها</h2>
          <ul className={x.rows}>
            {similar.map((o) => <PerfumeRow key={o.id} p={o} href={href} go={go} onAdd={onAdd} />)}
          </ul>
        </section>
      )}
    </div>
  );
}

/* ───────── طقم العينات ───────── */
function Samples({ onAdd }: { onAdd: (ids: string[]) => void }) {
  const [stored, setPicked] = usePersisted<string[]>('itr:samples', []);
  const picked = stored.filter((id) => byId(id));
  const full = picked.length === 5;
  const toggle = (id: string) => setPicked(picked.includes(id) ? picked.filter((i) => i !== id) : full ? picked : [...picked, id]);
  return (
    <section className={x.section}>
      <h1>طقم العينات</h1>
      <p>5 عبوات × 2 مل بسعر <span className={x.price}>{sar(SET_PRICE)}</span>. العبوة نحو 20 رشة.</p>
      <div className={x.tableWrap}>
        <table className={x.table}>
          <thead><tr><th scope="col">اختيار</th><th scope="col">العطر</th><th scope="col">العائلة والثبات</th></tr></thead>
          <tbody>
            {PERFUMES.map((p) => {
              const on = picked.includes(p.id);
              return (
                <tr key={p.id} className={on ? x.picked : undefined}>
                  <td>
                    <label className={x.pick}>
                      <input type="checkbox" checked={on} disabled={!on && full} onChange={() => toggle(p.id)} aria-label={p.name} />
                    </label>
                  </td>
                  <td><strong>{p.name}</strong><small>{p.heart.join('، ')}</small></td>
                  <td>
                    <span className={x.cellStrip}><Blotter p={p} /><span>{FAMILIES[p.family].name}<small>{hoursText(p)}</small></span></span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className={x.summary}>
        <p aria-live="polite">اخترت {picked.length} من 5{picked.length > 0 && <small>{setNames(picked)}</small>}</p>
        <button type="button" className={x.btnPrimary} disabled={!full} onClick={() => { onAdd(picked); setPicked([]); }}>أضف الطقم إلى السلة</button>
      </div>
    </section>
  );
}

/* ───────── السلة والدفع ───────── */
const CITIES = ['الرياض', 'جدة', 'الدمام', 'المدينة المنورة', 'أبها', 'تبوك'];
const PAYMENTS = ['الدفع عند الاستلام', 'بطاقة عند الاستلام', 'تحويل بعد التأكيد'];

function Checkout({ total, onPlace }: { total: number; onPlace: (d: Delivery) => void }) {
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [city, setCity] = useState('');
  const [street, setStreet] = useState('');
  const [pay, setPay] = useState(PAYMENTS[0]);
  const [tried, setTried] = useState(false);
  const [pending, run] = usePending();
  const phone = latinDigits(mobile).replace(/[\s-]/g, '');
  const errors = {
    name: name.trim().length < 3 ? 'اكتب اسمك الكامل.' : '',
    mobile: /^05\d{8}$/.test(phone) ? '' : 'رقم الجوال 10 خانات ويبدأ بـ 05.',
    city: city ? '' : 'اختر المدينة.',
    street: street.trim().length < 5 ? 'اكتب الحي والشارع.' : '',
  };
  const err = (k: keyof typeof errors) => (tried && errors[k] ? <em id={`itr-err-${k}`} className={x.error}>{errors[k]}</em> : null);
  const aria = (k: keyof typeof errors) => ({ 'aria-invalid': tried && !!errors[k], 'aria-describedby': tried && errors[k] ? `itr-err-${k}` : undefined });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (Object.values(errors).some(Boolean)) return;
    run(() => onPlace({ name: name.trim(), city, mobile: phone, street: street.trim(), pay }), 900);
  };
  return (
    <form className={x.form} onSubmit={submit} noValidate>
      <h2>التوصيل والدفع</h2>
      <label className={x.field}>
        <span>الاسم</span>
        <input className={x.input} value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" placeholder="مثال: نورة العتيبي" {...aria('name')} />
        {err('name')}
      </label>
      <label className={x.field}>
        <span>الجوال</span>
        <input className={x.input} dir="ltr" inputMode="numeric" value={mobile} onChange={(e) => setMobile(e.target.value)} autoComplete="off" placeholder="05xxxxxxxx" {...aria('mobile')} />
        {err('mobile')}
      </label>
      <label className={x.field}>
        <span>المدينة</span>
        <select className={x.input} value={city} onChange={(e) => setCity(e.target.value)} {...aria('city')}>
          <option value="">اختر</option>
          {CITIES.map((c) => <option key={c}>{c}</option>)}
        </select>
        {err('city')}
      </label>
      <label className={x.field}>
        <span>الحي والشارع</span>
        <input className={x.input} value={street} onChange={(e) => setStreet(e.target.value)} autoComplete="off" {...aria('street')} />
        {err('street')}
      </label>
      <fieldset className={x.pay}>
        <legend>طريقة الدفع</legend>
        {PAYMENTS.map((m) => (
          <label key={m}>
            <input type="radio" name="itr-pay" checked={pay === m} onChange={() => setPay(m)} />
            {m}
          </label>
        ))}
      </fieldset>
      <p className={x.note}>لا يُرسل الطلب ولا يُحصّل أي مبلغ.</p>
      <button type="submit" className={`${x.btnPrimary} ${x.wide}`} disabled={pending}>
        {pending ? 'جارٍ تأكيد الطلب' : <>أكّد الطلب بمبلغ <span className={x.price}>{sar(total)}</span></>}
      </button>
    </form>
  );
}

function CartPage({ cart, setCart, orders, order, href, go, onPlace }: {
  cart: CartLine[];
  setCart: (fn: (c: CartLine[]) => CartLine[]) => void;
  orders: Order[];
  order: string;
  href: Href;
  go: Go;
  onPlace: (d: Delivery, total: number, shipping: number) => void;
}) {
  const [removed, setRemoved] = useState<{ line: CartLine; at: number } | null>(null);
  if (order) {
    const o = orders.find((i) => i.id === order);
    return (
      <section className={x.done}>
        {o ? (
          <>
            <h1>طلب <bdi className={x.num}>{o.id}</bdi>، بانتظار التأكيد</h1>
            <p>{gDate(o.date)}. {o.name}، <bdi>{o.mobile}</bdi>. {o.city}، {o.street}. {o.pay}.</p>
            <ul>
              {o.lines.map((l) => (
                <li key={l.key}>
                  <span>
                    {lineTitle(l)} × <span className={x.num}>{l.qty}</span>
                    {l.kind === 'set' && <small className={x.setNames}>{setNames(l.ids)}</small>}
                  </span>
                  <span className={x.price}>{sar(linePrice(l) * l.qty)}</span>
                </li>
              ))}
              <li><span>التوصيل</span><span className={x.price}>{o.shipping ? sar(o.shipping) : 'مجاني'}</span></li>
              <li><span>منها ضريبة القيمة المضافة 15%</span><span className={x.price}>{sar(vatOf(o.total), 2)}</span></li>
              <li><strong>الإجمالي</strong><strong className={x.price}>{sar(o.total)}</strong></li>
            </ul>
            <p className={x.note}>لا يُرسل الطلب ولا يُحصّل أي مبلغ.</p>
            <div className={x.noPrint}>
              <CopyText text={orderText(o)} label="انسخ الطلب" primary />
              <button type="button" className={x.textLink} onClick={() => window.print()}>اطبع</button>
            </div>
          </>
        ) : (
          <>
            <h1>لم نجد هذا الطلب</h1>
            <p>قد تكون بيانات المتصفح مُسحت.</p>
          </>
        )}
        <Link to={href('home')} go={() => go('home')} className={`${x.btn} ${x.noPrint}`}>العودة إلى العطور</Link>
      </section>
    );
  }

  const subtotal = cart.reduce((a, l) => a + linePrice(l) * l.qty, 0);
  const shipping = subtotal >= FREE_SHIPPING || subtotal === 0 ? 0 : 25;
  const total = subtotal + shipping;
  const setQty = (key: string, qty: number) => setCart((c) => c.map((l) => (l.key === key ? { ...l, qty } : l)));
  const remove = (line: CartLine, at: number) => {
    setRemoved({ line, at });
    setCart((c) => c.filter((l) => l.key !== line.key));
  };
  const undo = () => {
    if (!removed) return;
    setCart((c) => (c.some((l) => l.key === removed.line.key) ? c : [...c.slice(0, removed.at), removed.line, ...c.slice(removed.at)]));
    setRemoved(null);
  };

  return (
    <section className={x.section}>
      <h1>السلة</h1>
      {removed && (
        <p className={x.undo} role="status">
          حُذف: {lineTitle(removed.line)}.
          <button type="button" className={x.btn} onClick={undo}>تراجع</button>
        </p>
      )}
      {cart.length === 0 ? (
        <div className={x.empty}>
          <p>السلة فارغة. أضف عطراً أو طقم عينات.</p>
          <div className={x.actions}>
            <Link to={href('home')} go={() => go('home')} className={x.btnPrimary}>تصفّح العطور</Link>
            <Link to={href('samples')} go={() => go('samples')} className={x.btn}>طقم العينات</Link>
          </div>
        </div>
      ) : (
        <div className={x.cart}>
          <div>
            <div className={x.tableWrap}>
              <table className={x.table}>
                <thead><tr><th scope="col">الصنف</th><th scope="col">الكمية</th><th scope="col" className={x.end}>المبلغ</th></tr></thead>
                <tbody>
                  {cart.map((l, at) => {
                    const p = l.kind === 'bottle' ? byId(l.id) : undefined;
                    const cap = l.kind === 'bottle' ? maxQty(l.id, l.size) : 9;
                    return (
                      <tr key={l.key}>
                        <td>
                          <span className={x.cellStrip}>
                            {p && <Blotter p={p} />}
                            <span>
                              <strong>{lineTitle(l)}</strong>
                              <small>{p ? `${FAMILIES[p.family].name}، ${hoursText(p)}` : l.kind === 'set' ? setNames(l.ids) : ''}</small>
                              <button type="button" className={x.textLink} onClick={() => remove(l, at)} aria-label={`احذف ${lineTitle(l)}`}>احذف</button>
                            </span>
                          </span>
                        </td>
                        <td>
                          <div className={x.qty}>
                            <button type="button" onClick={() => setQty(l.key, l.qty - 1)} disabled={l.qty <= 1} aria-label={`أنقص كمية ${lineTitle(l)}`}><Icon name="minus" size={16} /></button>
                            <span className={x.num}>{l.qty}</span>
                            <button type="button" onClick={() => setQty(l.key, l.qty + 1)} disabled={l.qty >= cap} aria-label={`زد كمية ${lineTitle(l)}`}><Icon name="plus" size={16} /></button>
                          </div>
                        </td>
                        <td className={x.end}><span className={x.price}>{sar(linePrice(l) * l.qty)}</span></td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr><th scope="row" colSpan={2}>المنتجات</th><td className={x.end}><span className={x.price}>{sar(subtotal)}</span></td></tr>
                  <tr><th scope="row" colSpan={2}>التوصيل</th><td className={x.end}>{shipping ? <span className={x.price}>{sar(shipping)}</span> : 'مجاني'}</td></tr>
                  <tr className={x.grand}><th scope="row" colSpan={2}>الإجمالي</th><td className={x.end}><span className={x.price}>{sar(total)}</span></td></tr>
                  <tr><th scope="row" colSpan={2}>منها ضريبة القيمة المضافة 15%</th><td className={x.end}><span className={x.price}>{sar(vatOf(total), 2)}</span></td></tr>
                </tfoot>
              </table>
            </div>
            {shipping > 0 && <p className={x.note}>المتبقي للتوصيل المجاني: <span className={x.price}>{sar(FREE_SHIPPING - subtotal)}</span></p>}
          </div>
          <Checkout total={total} onPlace={(d) => onPlace(d, total, shipping)} />
        </div>
      )}
      {orders.length > 0 && (
        <div className={x.history}>
          <h2>طلباتك السابقة</h2>
          <ul>
            {orders.map((o) => (
              <li key={o.id}>
                <Link to={href('cart', o.id)} go={() => go('cart', o.id)}>
                  <bdi className={x.num}>{o.id}</bdi>
                  <span>{gDate(o.date)}</span>
                  <span className={x.price}>{sar(o.total)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

/* ───────── دفتر التجربة ───────── */
interface Trial {
  id: string;
  name: string;
  hours: number | null;
  price: number | null;
  note: string;
  bought: boolean;
}
const EMPTY_TRIAL = { name: '', hours: '', price: '', note: '', bought: false };
/** null for blank, NaN for invalid input */
const toNum = (v: string) => (v.trim() ? Number(latinDigits(v).replace('٫', '.').trim()) : null);
const csvCell = (v: string | number) => {
  const text = String(v);
  // leading formula characters would be executed by spreadsheet apps
  return `"${(/^[=+\-@]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
};

function TrialLog() {
  const [trials, setTrials] = usePersisted<Trial[]>('itr:log', []);
  const [form, setForm] = useState(EMPTY_TRIAL);
  const [sort, setSort] = useState<'new' | 'hours' | 'price'>('new');
  const [removed, setRemoved] = useState<{ trial: Trial; at: number } | null>(null);
  const [tried, setTried] = useState(false);
  const hours = toNum(form.hours);
  const price = toNum(form.price);
  const errors = {
    name: form.name.trim() ? '' : 'اكتب اسم العطر.',
    hours: hours === null || (hours >= 0 && hours <= 72) ? '' : 'الثبات بين 0 و72 ساعة.',
    price: price === null || price >= 0 ? '' : 'اكتب السعر بالأرقام.',
  };
  const err = (k: keyof typeof errors) => (tried && errors[k] ? <em className={x.error} role="alert">{errors[k]}</em> : null);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (Object.values(errors).some(Boolean)) return;
    setTrials((list) => [{ id: uid(), name: form.name.trim(), hours, price, note: form.note.trim(), bought: form.bought }, ...list]);
    setForm(EMPTY_TRIAL);
    setTried(false);
  };
  const sorted = sort === 'new' ? trials : [...trials].sort((a, b) => (sort === 'hours' ? (b.hours ?? -1) - (a.hours ?? -1) : (a.price ?? Infinity) - (b.price ?? Infinity)));
  const exportCsv = () => {
    const rows = [['العطر', 'الثبات (ساعة)', 'السعر (ر.س)', 'ملاحظة', 'مشتراه'], ...sorted.map((r) => [r.name, r.hours ?? '', r.price ?? '', r.note, r.bought ? 'نعم' : 'لا'])];
    const url = URL.createObjectURL(new Blob(['\uFEFF' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `itr-log-${todayIso()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };
  const remove = (trial: Trial) => {
    setRemoved({ trial, at: trials.indexOf(trial) });
    setTrials((list) => list.filter((o) => o.id !== trial.id));
  };
  const undo = () => {
    if (!removed) return;
    setTrials((list) => [...list.slice(0, removed.at), removed.trial, ...list.slice(removed.at)]);
    setRemoved(null);
  };
  return (
    <section className={x.section}>
      <h1>دفتر التجربة</h1>
      <p className={x.lead}>دوّن العطور التي جربتها، من هذه القائمة أو غيرها. يُحفظ في هذا المتصفح.</p>
      <form className={x.logForm} onSubmit={submit} noValidate>
        <label className={x.field}>
          <span>العطر</span>
          <input className={x.input} list="itr-names" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} aria-invalid={tried && !!errors.name} />
          {err('name')}
        </label>
        <datalist id="itr-names">{PERFUMES.map((p) => <option key={p.id} value={p.name} />)}</datalist>
        <label className={x.field}>
          <span>الثبات (ساعة)</span>
          <input className={x.input} inputMode="decimal" value={form.hours} onChange={(e) => setForm({ ...form, hours: e.target.value })} aria-invalid={tried && !!errors.hours} />
          {err('hours')}
        </label>
        <label className={x.field}>
          <span>السعر (ر.س)</span>
          <input className={x.input} inputMode="decimal" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} aria-invalid={tried && !!errors.price} />
          {err('price')}
        </label>
        <label className={x.field}>
          <span>ملاحظة</span>
          <input className={x.input} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
        </label>
        <label className={x.check}>
          <input type="checkbox" checked={form.bought} onChange={(e) => setForm({ ...form, bought: e.target.checked })} />
          مشتراه
        </label>
        <button type="submit" className={x.btnPrimary}>أضف</button>
      </form>
      {removed && (
        <p className={x.undo} role="status">
          حُذف: {removed.trial.name}.
          <button type="button" className={x.btn} onClick={undo}>تراجع</button>
        </p>
      )}
      {trials.length === 0 ? (
        <div className={x.empty}><p>الدفتر فارغ.</p></div>
      ) : (
        <>
          <div className={x.tools}>
            <label className={x.check}>
              الترتيب
              <select className={x.input} value={sort} onChange={(e) => setSort(e.target.value as 'new' | 'hours' | 'price')}>
                <option value="new">الأحدث</option>
                <option value="hours">الأطول ثباتاً</option>
                <option value="price">الأقل سعراً</option>
              </select>
            </label>
            <button type="button" className={x.btn} onClick={exportCsv}>صدّر CSV</button>
          </div>
          <ul className={x.logList}>
            {sorted.map((r) => (
              <li key={r.id}>
                <div className={x.lineText}>
                  <strong>{r.name}</strong>
                  <small>{[r.hours === null ? '' : hoursCount(r.hours), r.price === null ? '' : sar(r.price), r.bought ? 'مشتراه' : 'غير مشتراه'].filter(Boolean).join(' · ')}</small>
                  {r.note && <small>{r.note}</small>}
                </div>
                <button type="button" className={x.btn} aria-label={`احذف ${r.name}`} onClick={() => remove(r)}>احذف</button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

/* ───────── التطبيق ───────── */
const TITLES: Record<Page, string> = { home: 'المتجر', quiz: 'اختبار الرائحة', perfume: 'العطر', samples: 'طقم العينات', cart: 'السلة', log: 'دفتر التجربة' };

export default function Itr() {
  const { page, param, go, href } = useRoute<Page>('itr', PAGES, 'home');
  const [savedCart, setCart] = usePersisted<CartLine[]>('itr:cart', []);
  // saved lines are re-checked against current stock
  const cart = savedCart.flatMap((l): CartLine[] => {
    if (l.kind === 'set') return [l];
    const cap = maxQty(l.id, l.size);
    return byId(l.id) && cap > 0 ? [{ ...l, qty: Math.min(l.qty, cap) }] : [];
  });
  const [orders, setOrders] = usePersisted<Order[]>('itr:orders-v2', []);
  const [toast, show] = useToast();
  const perfume = page === 'perfume' ? byId(param) : undefined;
  useTitle(`${perfume?.name ?? TITLES[page]} | عطر`);
  const count = cart.reduce((a, l) => a + l.qty, 0);

  const addBottle = (id: string, size: 50 | 100) => {
    const key = `${id}-${size}`;
    if ((cart.find((l) => l.key === key)?.qty ?? 0) >= maxQty(id, size)) {
      show('الكمية المتوفرة كلها في السلة');
      return;
    }
    setCart((c) => (c.some((l) => l.key === key) ? c.map((l) => (l.key === key ? { ...l, qty: Math.min(maxQty(id, size), l.qty + 1) } : l)) : [...c, { key, kind: 'bottle', id, size, qty: 1 }]));
    show('أُضيف العطر إلى السلة');
  };
  const addSet = (ids: string[]) => {
    setCart((c) => [...c, { key: `set-${uid()}`, kind: 'set', ids, qty: 1 }]);
    show('أُضيف طقم العينات إلى السلة');
    go('cart');
  };
  const place = (delivery: Delivery, total: number, shipping: number) => {
    const date = todayIso();
    const serial = String(parseInt(uid(), 36) % 10000).padStart(4, '0');
    const id = `ITR-${date.slice(2, 4)}${date.slice(5, 7)}-${serial}`;
    setOrders((o) => [{ id, date, lines: cart, total, shipping, ...delivery }, ...o]);
    setCart([]);
    go('cart', id);
  };

  const nav: { id: Page; label: string }[] = [
    { id: 'home', label: 'العطور' },
    { id: 'quiz', label: 'اختبار الرائحة' },
    { id: 'samples', label: 'طقم العينات' },
    { id: 'log', label: 'دفتر التجربة' },
  ];

  return (
    <div className={x.theme}>
      <header className={x.header}>
        <Link to={href('home')} go={() => go('home')} className={x.brand}>عطر</Link>
        <nav aria-label="أقسام المتجر">
          {nav.map((n) => (
            <Link key={n.id} to={href(n.id)} go={() => go(n.id)} current={page === n.id}>{n.label}</Link>
          ))}
        </nav>
        <Link to={href('cart')} go={() => go('cart')} className={x.cartLink} current={page === 'cart'}>
          السلة ({count})
        </Link>
      </header>

      <main className={x.main} key={`${page}/${param}`}>
        {page === 'home' && <Home href={href} go={go} onAdd={addBottle} />}
        {page === 'quiz' && <Quiz href={href} go={go} onAdd={addBottle} />}
        {page === 'perfume' && (perfume ? (
          <Product p={perfume} href={href} go={go} onAdd={addBottle} />
        ) : (
          <section className={x.done}>
            <h1>هذا العطر غير موجود</h1>
            <p>قد يكون الرابط ناقصاً.</p>
            <Link to={href('home')} go={() => go('home')} className={x.btnPrimary}>العودة إلى العطور</Link>
          </section>
        ))}
        {page === 'log' && <TrialLog />}
        {page === 'samples' && <Samples onAdd={addSet} />}
        {page === 'cart' && <CartPage cart={cart} setCart={setCart} orders={orders} order={param} href={href} go={go} onPlace={place} />}
      </main>

      <Toast toast={toast} />
    </div>
  );
}
