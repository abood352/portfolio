import '@fontsource/baloo-bhaijaan-2/400.css';
import '@fontsource/baloo-bhaijaan-2/600.css';
import '@fontsource/baloo-bhaijaan-2/700.css';
import '@fontsource/lalezar/400.css';
import { useEffect, useState, type FormEvent } from 'react';
import x from './tabkha.module.css';
import { Empty, PhoneStage, Sheet, TabBar, arCount, gDate, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, todayIso, uid, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';

const PAGES = ['home', 'recipe', 'cook', 'plan', 'shop', 'pantry'] as const;
type Page = (typeof PAGES)[number];
const APP = 'طبخة';

/* ───────── ingredients ───────── */
type Aisle = 'veg' | 'protein' | 'dairy' | 'grain' | 'spice';
interface Ingredient {
  name: string;
  unit: string;
  aisle: Aisle;
}

const AISLES: { id: Aisle; label: string }[] = [
  { id: 'veg', label: 'خضار وفواكه' },
  { id: 'protein', label: 'لحوم وبيض' },
  { id: 'dairy', label: 'ألبان' },
  { id: 'grain', label: 'حبوب ومخبوزات' },
  { id: 'spice', label: 'بهارات ومؤونة' },
];

const G = 'جم';
const ML = 'مل';
const PC = 'حبة';
const TBSP = 'ملعقة كبيرة';
const TSP = 'ملعقة صغيرة';
const CUP = 'كوب';

const ing = (name: string, unit: string, aisle: Aisle): Ingredient => ({ name, unit, aisle });
const ING: Record<string, Ingredient> = {
  onion: ing('بصل', PC, 'veg'),
  tomato: ing('طماطم', PC, 'veg'),
  garlic: ing('ثوم', 'فص', 'veg'),
  pepper: ing('فلفل رومي', PC, 'veg'),
  cucumber: ing('خيار', PC, 'veg'),
  carrot: ing('جزر', PC, 'veg'),
  lemon: ing('ليمون', PC, 'veg'),
  parsley: ing('بقدونس', CUP, 'veg'),
  dates: ing('تمر منزوع النوى', G, 'veg'),
  chicken: ing('دجاج', G, 'protein'),
  meat: ing('لحم غنم', G, 'protein'),
  egg: ing('بيض', PC, 'protein'),
  milk: ing('حليب', ML, 'dairy'),
  yogurt: ing('زبادي', G, 'dairy'),
  butter: ing('زبدة', G, 'dairy'),
  cheese: ing('جبن أبيض', G, 'dairy'),
  rice: ing('أرز بسمتي', CUP, 'grain'),
  lentil: ing('عدس أحمر', CUP, 'grain'),
  flour: ing('دقيق', CUP, 'grain'),
  wheat: ing('دقيق بر', CUP, 'grain'),
  bread: ing('خبز عربي', PC, 'grain'),
  oats: ing('شوفان', CUP, 'grain'),
  oil: ing('زيت', TBSP, 'spice'),
  salt: ing('ملح', TSP, 'spice'),
  cumin: ing('كمون', TSP, 'spice'),
  kabsa: ing('بهارات كبسة', TBSP, 'spice'),
  paste: ing('معجون طماطم', TBSP, 'spice'),
  sugar: ing('سكر', TBSP, 'spice'),
  cardamom: ing('هيل مطحون', TSP, 'spice'),
  honey: ing('عسل', TBSP, 'spice'),
};

/* ───────── recipes ───────── */
type Cat = 'breakfast' | 'lunch' | 'dinner' | 'sweet';
type Look = 'rice' | 'soup' | 'pan' | 'salad' | 'tray';
interface Step {
  text: string;
  minutes?: number;
}
interface Recipe {
  id: string;
  name: string;
  cat: Cat;
  level: string;
  minutes: number;
  serves: number;
  look: Look;
  tones: [string, string, string];
  intro: string;
  items: [string, number][];
  steps: Step[];
}

const CATS: { id: Cat | 'all' | 'quick'; label: string }[] = [
  { id: 'all', label: 'الكل' },
  { id: 'breakfast', label: 'فطور' },
  { id: 'lunch', label: 'غداء' },
  { id: 'dinner', label: 'عشاء' },
  { id: 'sweet', label: 'حلى' },
  { id: 'quick', label: 'حتى 30 دقيقة' },
];

const RECIPES: Recipe[] = [
  {
    id: 'kabsa', name: 'كبسة دجاج البيت', cat: 'lunch', level: 'متوسطة', minutes: 70, serves: 4, look: 'rice', tones: ['#f2b441', '#a4501c', '#3f7d3a'],
    intro: 'أرز مفلفل على مرق الدجاج، مع بهارات دافئة وطماطم مطبوخة على مهل.',
    items: [['chicken', 900], ['rice', 2], ['onion', 2], ['tomato', 3], ['garlic', 4], ['paste', 2], ['kabsa', 1], ['oil', 3], ['salt', 2]],
    steps: [
      { text: 'اغسل الأرز وانقعه في ماء دافئ.', minutes: 20 },
      { text: 'قلّب البصل في الزيت حتى يصير ذهبياً، ثم أضف الثوم والبهارات.', minutes: 8 },
      { text: 'أضف الدجاج وحمّره من الجهتين.', minutes: 10 },
      { text: 'أضف الطماطم والمعجون واغمر بالماء، ثم غطِّ القدر.', minutes: 25 },
      { text: 'أخرج الدجاج للتحمير، وأضف الأرز المصفّى إلى المرق على نار هادئة.', minutes: 18 },
      { text: 'اقلب الأرز في صحن التقديم ورتّب الدجاج فوقه.' },
    ],
  },
  {
    id: 'shakshuka', name: 'شكشوكة الصباح', cat: 'breakfast', level: 'سهلة', minutes: 20, serves: 2, look: 'pan', tones: ['#d9442a', '#fff7e0', '#f6b21b'],
    intro: 'بيض يستوي داخل صلصة طماطم وفلفل، وخبز للتغميس.',
    items: [['egg', 4], ['tomato', 3], ['onion', 1], ['pepper', 1], ['garlic', 2], ['cumin', 0.5], ['oil', 2], ['salt', 0.5], ['bread', 2]],
    steps: [
      { text: 'قطّع البصل والفلفل والطماطم مكعبات صغيرة.' },
      { text: 'شوّح البصل والفلفل في الزيت حتى يلينا.', minutes: 5 },
      { text: 'أضف الثوم والطماطم والكمون واتركها تتسبّك.', minutes: 8 },
      { text: 'اصنع حفراً صغيرة واكسر البيض فيها، ثم غطِّ المقلاة.', minutes: 4 },
      { text: 'قدّمها في المقلاة نفسها مع الخبز.' },
    ],
  },
  {
    id: 'lentil', name: 'شوربة العدس', cat: 'dinner', level: 'سهلة', minutes: 35, serves: 4, look: 'soup', tones: ['#e8912d', '#f7c466', '#4b7f35'],
    intro: 'شوربة ناعمة بالكمون وعصرة ليمون، تدفئ ليالي الشتاء.',
    items: [['lentil', 1.5], ['onion', 1], ['carrot', 2], ['garlic', 2], ['cumin', 1], ['butter', 30], ['lemon', 1], ['salt', 1.5]],
    steps: [
      { text: 'اغسل العدس جيداً وقطّع البصل والجزر.' },
      { text: 'ذوّب الزبدة وقلّب البصل والثوم والجزر.', minutes: 6 },
      { text: 'أضف العدس والماء واتركه حتى ينضج.', minutes: 22 },
      { text: 'اخلطها بالخلاط اليدوي ثم تبّلها بالكمون والملح.' },
      { text: 'أعدها إلى نار هادئة، وقدّمها مع الليمون.', minutes: 3 },
    ],
  },
  {
    id: 'kofta', name: 'صينية لحم بالطماطم', cat: 'dinner', level: 'متوسطة', minutes: 55, serves: 4, look: 'tray', tones: ['#8c3f1d', '#d9442a', '#3f7d3a'],
    intro: 'أصابع لحم مفروم مع شرائح الطماطم تُخبز حتى تتحمّر.',
    items: [['meat', 600], ['onion', 1], ['parsley', 1], ['tomato', 2], ['paste', 2], ['cumin', 1], ['salt', 1.5], ['oil', 1]],
    steps: [
      { text: 'افرم البصل والبقدونس واعجنهما مع اللحم والبهارات.' },
      { text: 'اترك الخليط في الثلاجة ليتماسك.', minutes: 15 },
      { text: 'شكّل أصابع ورتّبها في صينية مدهونة مع شرائح الطماطم.' },
      { text: 'اسكب المعجون المخفف بالماء وأدخلها الفرن على حرارة 200.', minutes: 30 },
    ],
  },
  {
    id: 'fattoush', name: 'سلطة فتوش', cat: 'lunch', level: 'سهلة', minutes: 15, serves: 4, look: 'salad', tones: ['#4f8f3a', '#d9442a', '#e6b466'],
    intro: 'خضار طازجة مقرمشة مع خبز محمّص وتتبيلة ليمون.',
    items: [['cucumber', 3], ['tomato', 2], ['parsley', 2], ['lemon', 2], ['bread', 1], ['oil', 3], ['salt', 0.5]],
    steps: [
      { text: 'قطّع الخبز مربعات وحمّصه حتى يقرمش.', minutes: 7 },
      { text: 'قطّع الخيار والطماطم والبقدونس.' },
      { text: 'اخلط عصير الليمون مع الزيت والملح.' },
      { text: 'اجمع كل شيء قبل التقديم مباشرة حتى يبقى الخبز مقرمشاً.' },
    ],
  },
  {
    id: 'pancake', name: 'فطائر الشوفان', cat: 'breakfast', level: 'سهلة', minutes: 25, serves: 2, look: 'tray', tones: ['#d99a4e', '#f2a922', '#8c3f1d'],
    intro: 'أقراص طرية بالشوفان والحليب، مع خيط عسل.',
    items: [['oats', 1], ['milk', 200], ['egg', 2], ['flour', 0.5], ['sugar', 1], ['butter', 20], ['honey', 2]],
    steps: [
      { text: 'اخفق الحليب مع البيض والسكر.' },
      { text: 'أضف الشوفان والدقيق واتركه حتى يتشرّب.', minutes: 10 },
      { text: 'اسكب أقراصاً صغيرة على مقلاة مدهونة بالزبدة واقلبها.', minutes: 8 },
      { text: 'رصّها واسكب العسل فوقها.' },
    ],
  },
  {
    id: 'hunayni', name: 'حنيني التمر', cat: 'sweet', level: 'سهلة', minutes: 40, serves: 6, look: 'soup', tones: ['#8a4513', '#c47b2b', '#f4d78a'],
    intro: 'خبز بر مفتّت مع التمر والزبدة والهيل، دافئ وغني.',
    items: [['wheat', 2], ['dates', 300], ['butter', 80], ['cardamom', 1], ['salt', 0.25]],
    steps: [
      { text: 'اعجن دقيق البر مع الملح والماء ودعه يرتاح.', minutes: 10 },
      { text: 'افرده رقيقاً واخبزه حتى ينضج.', minutes: 12 },
      { text: 'ذوّب الزبدة واهرس فيها التمر على نار هادئة.', minutes: 6 },
      { text: 'فتّت الخبز فوق التمر وأضف الهيل واعجنه حتى يتجانس.' },
    ],
  },
  {
    id: 'rizbilaban', name: 'أرز بالحليب', cat: 'sweet', level: 'سهلة', minutes: 45, serves: 4, look: 'soup', tones: ['#f3e3bd', '#fffaf0', '#b9772f'],
    intro: 'قوام كريمي ورشة هيل، يؤكل بارداً أو دافئاً.',
    items: [['rice', 0.5], ['milk', 900], ['sugar', 4], ['cardamom', 0.5]],
    steps: [
      { text: 'اسلق الأرز في قليل من الماء حتى يتشرّبه.', minutes: 15 },
      { text: 'أضف الحليب وحرّك على نار هادئة.', minutes: 20 },
      { text: 'أضف السكر والهيل واسكبه في أكواب.', minutes: 5 },
    ],
  },
  {
    id: 'labanchicken', name: 'دجاج بالزبادي', cat: 'dinner', level: 'متوسطة', minutes: 50, serves: 4, look: 'pan', tones: ['#e9a23b', '#fff4d6', '#3f7d3a'],
    intro: 'قطع دجاج متبّلة بالزبادي والليمون، تُحمّر في مقلاة واحدة.',
    items: [['chicken', 800], ['yogurt', 250], ['lemon', 1], ['garlic', 3], ['cumin', 1], ['oil', 2], ['salt', 1]],
    steps: [
      { text: 'اخلط الزبادي مع الليمون والثوم والكمون والملح.' },
      { text: 'تبّل الدجاج واتركه في الثلاجة.', minutes: 20 },
      { text: 'حمّر القطع في الزيت على نار متوسطة.', minutes: 12 },
      { text: 'أضف باقي التتبيلة وغطِّ المقلاة حتى ينضج تماماً.', minutes: 15 },
    ],
  },
];

const recipeById = new Map(RECIPES.map((r) => [r.id, r]));

/* ───────── plan ───────── */
type Meal = 'lunch' | 'dinner';
const MEALS: { id: Meal; label: string }[] = [
  { id: 'lunch', label: 'الغداء' },
  { id: 'dinner', label: 'العشاء' },
];
interface Slot {
  recipe: string;
  serves: number;
}
type Plan = Record<string, Partial<Record<Meal, Slot>>>;
interface Extra {
  id: string;
  name: string;
  ing?: string;
}

const seedPlan = (): Plan => {
  const d = (n: number) => addDays(todayIso(), n);
  return {
    [d(0)]: { dinner: { recipe: 'lentil', serves: 4 } },
    [d(1)]: { lunch: { recipe: 'kabsa', serves: 6 }, dinner: { recipe: 'fattoush', serves: 4 } },
    [d(3)]: { dinner: { recipe: 'labanchicken', serves: 4 } },
    [d(5)]: { lunch: { recipe: 'kofta', serves: 4 } },
  };
};
const weekDays = () => Array.from({ length: 7 }, (_, i) => addDays(todayIso(), i));
const dayName = (iso: string, i: number) => (i === 0 ? 'اليوم' : i === 1 ? 'غداً' : gDate(iso, { weekday: 'long' }));

/* ───────── quantities ───────── */
const FRACTIONS: Record<string, string> = { '0.25': '¼', '0.5': '½', '0.75': '¾' };
function qtyLabel(q: number, unit: string) {
  if (unit === G || unit === ML) return `${Math.max(5, Math.round(q / 5) * 5)} ${unit}`;
  const r = Math.max(0.25, Math.round(q * 4) / 4);
  const whole = Math.floor(r);
  const frac = FRACTIONS[String(r - whole)] ?? '';
  // isolate the number so a mixed value like 1½ keeps its order inside RTL text
  return `\u2066${whole || ''}${frac}\u2069 ${unit}`;
}
const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
const minutesLabel = (m: number) => arCount(m, 'دقيقة', 'دقيقتان', 'دقائق', 'دقيقة');
const servesLabel = (n: number) => arCount(n, 'شخص واحد', 'شخصان', 'أشخاص', 'شخصاً');
const missingOf = (r: Recipe, pantry: string[]) => r.items.map(([k]) => k).filter((k) => !pantry.includes(k));

/* ───────── timers ───────── */
interface Timer {
  key: string;
  label: string;
  recipe: string;
  total: number;
  /** seconds left while paused; while running it is derived from endsAt */
  left: number;
  endsAt: number | null;
}
const leftOf = (t: Timer, now: number) => (t.endsAt === null ? t.left : Math.max(0, Math.ceil((t.endsAt - now) / 1000)));

interface Timers {
  list: Timer[];
  now: number;
  toggle: (r: Recipe, i: number) => void;
  flip: (key: string) => void;
  extend: (key: string) => void;
  drop: (key: string) => void;
}

function useTimers(onDone: (label: string) => void): Timers {
  const [list, setList] = useState<Timer[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const running = list.some((t) => t.endsAt !== null);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [running]);

  useEffect(() => {
    const done = list.filter((t) => t.endsAt !== null && leftOf(t, now) === 0);
    if (!done.length) return;
    setList((all) => all.map((t) => (done.some((d) => d.key === t.key) ? { ...t, left: 0, endsAt: null } : t)));
    onDone(done[0].label);
  }, [list, now, onDone]);

  const start = (t: Timer, secs: number): Timer => ({ ...t, left: secs, endsAt: Date.now() + secs * 1000 });
  const flipTimer = (t: Timer): Timer => {
    if (t.endsAt !== null) return { ...t, left: leftOf(t, Date.now()), endsAt: null };
    return start(t, t.left || t.total);
  };
  const flip = (key: string) => {
    setNow(Date.now());
    setList((all) => all.map((t) => (t.key === key ? flipTimer(t) : t)));
  };

  return {
    list,
    now,
    flip,
    toggle: (r, i) => {
      const key = `${r.id}:${i}`;
      const minutes = r.steps[i].minutes;
      if (!minutes) return;
      if (list.some((t) => t.key === key)) return flip(key);
      setNow(Date.now());
      const base: Timer = { key, recipe: r.id, label: `${r.name}، الخطوة ${i + 1}`, total: minutes * 60, left: 0, endsAt: null };
      setList((all) => [...all, start(base, minutes * 60)]);
    },
    extend: (key) => {
      setNow(Date.now());
      setList((all) => all.map((t) => (t.key !== key ? t : t.endsAt !== null ? { ...t, endsAt: t.endsAt + 60_000 } : { ...t, left: t.left + 60 })));
    },
    drop: (key) => setList((all) => all.filter((t) => t.key !== key)),
  };
}

function TimerChip({ recipe, index, timers, big }: { recipe: Recipe; index: number; timers: Timers; big?: boolean }) {
  const minutes = recipe.steps[index].minutes;
  if (!minutes) return null;
  const t = timers.list.find((v) => v.key === `${recipe.id}:${index}`);
  const left = t ? leftOf(t, timers.now) : minutes * 60;
  const state = !t ? 'idle' : left === 0 ? 'done' : t.endsAt !== null ? 'run' : 'hold';
  const verb = { idle: 'ابدأ مؤقت', run: 'أوقف مؤقت', hold: 'استأنف مؤقت', done: 'أعد مؤقت' }[state];
  return (
    <button type="button" className={`${x.chip} ${x[state]} ${big ? x.chipBig : ''}`} onClick={() => timers.toggle(recipe, index)} aria-label={`${verb} الخطوة ${index + 1}، ${minutesLabel(minutes)}`}>
      <Icon name={state === 'run' ? 'pause' : state === 'done' ? 'check' : state === 'hold' ? 'play' : 'clock'} size={big ? 22 : 16} />
      <span className={s.num}>{state === 'idle' ? minutesLabel(minutes) : state === 'done' ? 'انتهى' : clock(left)}</span>
      {state === 'hold' && <span>متوقف</span>}
    </button>
  );
}

function TimerTray({ timers, open }: { timers: Timers; open: (recipe: string) => void }) {
  if (!timers.list.length) return null;
  return (
    <section className={x.tray} aria-label="المؤقتات الجارية">
      {timers.list.map((t) => {
        const left = leftOf(t, timers.now);
        return (
          <div key={t.key} className={`${x.trayItem} ${left === 0 ? x.trayDone : ''}`}>
            <button type="button" className={x.trayName} onClick={() => open(t.recipe)}><strong className={s.num}>{left === 0 ? 'انتهى' : clock(left)}</strong><span>{t.label}</span></button>
            {left > 0 && (
              <>
                <button type="button" className={x.trayBtn} onClick={() => timers.extend(t.key)} aria-label={`أضف دقيقة إلى ${t.label}`}><span className={s.num}>+1</span></button>
                <button type="button" className={x.trayBtn} onClick={() => timers.flip(t.key)} aria-label={`${t.endsAt !== null ? 'إيقاف مؤقت' : 'استئناف'} ${t.label}`}><Icon name={t.endsAt !== null ? 'pause' : 'play'} size={18} /></button>
              </>
            )}
            <button type="button" className={x.trayBtn} onClick={() => timers.drop(t.key)} aria-label={`احذف مؤقت ${t.label}`}><Icon name="x" size={18} /></button>
          </div>
        );
      })}
    </section>
  );
}

/* ───────── dish art (top view) ───────── */
const RING = [0, 45, 90, 135, 180, 225, 270, 315];
const spot = (angle: number, radius: number) => ({ cx: 60 + radius * Math.cos((angle * Math.PI) / 180), cy: 60 + radius * Math.sin((angle * Math.PI) / 180) });

function Dish({ r, className }: { r: Recipe; className?: string }) {
  const [main, soft, hot] = r.tones;
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
      {r.look === 'pan' && <rect x="54" y="0" width="12" height="22" rx="6" fill="#3a2418" />}
      {r.look === 'tray' ? <rect x="10" y="14" width="100" height="92" rx="20" fill="#3a2418" /> : <circle cx="60" cy="62" r="50" fill="#3a2418" />}
      {r.look === 'tray' ? <rect x="18" y="22" width="84" height="76" rx="14" fill={soft} /> : <circle cx="60" cy="62" r="42" fill={main} />}
      {r.look === 'rice' &&
        RING.map((a, i) => (
          <g key={a}><ellipse {...spot(a + 12, 28)} rx="5" ry="2" fill="#fff3cf" transform={`rotate(${a} ${spot(a + 12, 28).cx} ${spot(a + 12, 28).cy})`} /><circle {...spot(a, i % 2 ? 16 : 32)} r={i % 2 ? 9 : 3} fill={i % 2 ? soft : hot} /></g>
        ))}
      {r.look === 'soup' && (
        <><path d="M38 62c0-18 36-22 42-6s-20 30-28 16 12-18 18-8" fill="none" stroke={soft} strokeWidth="6" strokeLinecap="round" />{[20, 150, 260].map((a) => ( <ellipse key={a} {...spot(a, 28)} rx="5" ry="3" fill={hot} /> ))}</>
      )}
      {r.look === 'pan' &&
        [-60, 60, 180].map((a) => (
          <g key={a}><circle {...spot(a, 20)} r="14" fill={soft} /><circle {...spot(a, 20)} r="6" fill="#f6a40b" /></g>
        ))}
      {r.look === 'pan' && RING.map((a) => <circle key={a} {...spot(a, 36)} r="2.5" fill={hot} />)}
      {r.look === 'salad' &&
        RING.map((a, i) => (
          <g key={a}><ellipse {...spot(a, 27)} rx="12" ry="7" fill={i % 2 ? '#7fb850' : '#2f6b2a'} transform={`rotate(${a} ${spot(a, 27).cx} ${spot(a, 27).cy})`} /><circle {...spot(a + 22, 16)} r="6" fill={i % 2 ? soft : hot} /></g>
        ))}
      {r.look === 'tray' &&
        [0, 1, 2].map((i) => (
          <g key={i}><rect x="26" y={30 + i * 22} width="68" height="14" rx="7" fill={main} /><circle cx={40 + i * 14} cy={37 + i * 22} r="6" fill={hot} /></g>
        ))}
    </svg>
  );
}

/* ───────── shared pieces ───────── */
type Go = (page: Page, param?: string) => void;
type Href = (page: Page, param?: string) => string;
type Say = (text: string, tone?: 'ok' | 'err') => void;

function Head({ title, sub, back, backGo }: { title: string; sub?: string; back?: string; backGo?: () => void }) {
  return (
    <header className={x.head}>{back && backGo && ( <Link to={back} go={backGo} className={x.back}><Icon name="arrowR" /><span className={x.sr}>رجوع</span></Link> )}<div><h1>{title}</h1>{sub && <p>{sub}</p>}</div></header>
  );
}

function Stepper({ value, set, label }: { value: number; set: (n: number) => void; label: string }) {
  return (
    <div className={x.stepper} role="group" aria-label={label}>
      <button type="button" onClick={() => set(value + 1)} disabled={value >= 12} aria-label="زيادة عدد الأشخاص"><Icon name="plus" size={18} /></button>
      <output aria-live="polite">{servesLabel(value)}</output>
      <button type="button" onClick={() => set(value - 1)} disabled={value <= 1} aria-label="تقليل عدد الأشخاص"><Icon name="minus" size={18} /></button>
    </div>
  );
}

function Missing({ back, go }: { back: string; go: () => void }) {
  return (
    <div className={x.page}><Empty icon="search" title="لم نجد هذه الطبخة" hint="ربما تغيّر الرابط. ارجع إلى قائمة الوصفات واختر غيرها." action={ <Link to={back} go={go} className={s.btnPrimary}>كل الوصفات</Link> } /></div>
  );
}

function RecipeCard({ r, href, go, fav, note }: { r: Recipe; href: Href; go: Go; fav: boolean; note?: string }) {
  return (
    <li>
      <Link to={href('recipe', r.id)} go={() => go('recipe', r.id)} className={x.card}>
        <Dish r={r} className={x.thumb} />
        <span className={x.cardText}><strong>{r.name}</strong><small><span className={s.num}>{minutesLabel(r.minutes)}</span>، {r.level}</small>{note && <em>{note}</em>}</span>
        {fav && (
          <span className={x.heart}><Icon name="heart" size={18} /><span className={x.sr}>في المفضلة</span></span>
        )}
      </Link>
    </li>
  );
}

/* ───────── home ───────── */
function Home({ href, go, favs, plan }: { href: Href; go: Go; favs: string[]; plan: Plan }) {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<Cat | 'all' | 'quick'>('all');
  const [onlyFav, setOnlyFav] = useState(false);
  const today = plan[todayIso()];
  const planned = today?.dinner ?? today?.lunch;
  const pick = (planned && recipeById.get(planned.recipe)) || RECIPES[1];
  const term = q.trim();
  const found = RECIPES.filter(
    (r) =>
      (cat === 'all' || (cat === 'quick' ? r.minutes <= 30 : r.cat === cat)) &&
      (!onlyFav || favs.includes(r.id)) &&
      (!term || r.name.includes(term) || r.items.some(([k]) => ING[k].name.includes(term))),
  );
  const reset = () => {
    setQ('');
    setCat('all');
    setOnlyFav(false);
  };
  return (
    <div className={x.page}>
      <section className={x.hero}>
        <div><p>{planned ? 'على خطة اليوم' : 'اقتراح اليوم'}</p><h1>{pick.name}</h1><Link to={href('recipe', pick.id)} go={() => go('recipe', pick.id)} className={x.heroBtn}>افتح الوصفة</Link></div>
        <Dish r={pick} className={x.heroDish} />
      </section>
      <label className={x.search}><Icon name="search" /><span className={x.sr}>ابحث في الوصفات</span><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="اسم الطبخة أو مكوّن" /></label>
      <div className={x.chips} role="group" aria-label="تصنيف الوصفات">
        {CATS.map((c) => (
          <button key={c.id} type="button" aria-pressed={cat === c.id} onClick={() => setCat(c.id)}>{c.label}</button>
        ))}
        <button type="button" aria-pressed={onlyFav} onClick={() => setOnlyFav((v) => !v)}><Icon name="heart" size={15} /> المفضلة</button>
      </div>
      {found.length ? (
        <ul className={x.list}>{found.map((r) => ( <RecipeCard key={r.id} r={r} href={href} go={go} fav={favs.includes(r.id)} /> ))}</ul>
      ) : (
        <Empty icon="search" title={onlyFav && !favs.length ? 'لا توجد وصفات في المفضلة بعد' : 'لا توجد وصفة مطابقة'} hint="جرّب كلمة أخرى أو امسح التصفية." action={ <button type="button" className={s.btnPrimary} onClick={reset}>امسح البحث</button> } />
      )}
    </div>
  );
}

/* ───────── recipe ───────── */
function RecipeView({
  r,
  href,
  go,
  timers,
  fav,
  onFav,
  pantry,
  cooked,
  onPlan,
}: {
  r: Recipe;
  href: Href;
  go: Go;
  timers: Timers;
  fav: boolean;
  onFav: () => void;
  pantry: string[];
  cooked: number;
  onPlan: (serves: number) => void;
}) {
  const [serves, setServes] = useState(r.serves);
  const factor = serves / r.serves;
  return (
    <div className={x.page}>
      <Head title={r.name} back={href('home')} backGo={() => go('home')} />
      <div className={x.intro}>
        <Dish r={r} className={x.bigDish} />
        <p>{r.intro}</p>
        <p className={x.facts}>
          <span><Icon name="clock" size={16} /> {minutesLabel(r.minutes)}</span>
          <span><Icon name="flag" size={16} /> {r.level}</span>
          {cooked > 0 && (
            <span><Icon name="check" size={16} /> طبختها {arCount(cooked, 'مرة', 'مرتين', 'مرات', 'مرة')}</span>
          )}
        </p>
        <div className={x.actions}>
          <button type="button" className={`${s.btn} ${x.tap}`} onClick={onFav} aria-pressed={fav}><Icon name="heart" size={18} /> {fav ? 'في المفضلة' : 'أضف للمفضلة'}</button>
          <button type="button" className={`${s.btn} ${x.tap}`} onClick={() => onPlan(serves)}><Icon name="calendar" size={18} /> أضف للخطة</button>
        </div>
      </div>
      <section className={x.panel}>
        <div className={x.panelHead}><h2>المقادير</h2><Stepper value={serves} set={setServes} label="عدد الأشخاص" /></div>
        <ul className={x.ings}>{r.items.map(([k, q]) => ( <li key={k}><span>{ING[k].name}{pantry.includes(k) && <small>متوفر في مطبخك</small>}</span><b>{qtyLabel(q * factor, ING[k].unit)}</b></li> ))}</ul>
      </section>
      <h2 className={x.sectionTitle}>الخطوات</h2>
      <ol className={x.steps}>{r.steps.map((step, i) => ( <li key={step.text} className={x.step}><span className={x.stepNo}>{i + 1}</span><p>{step.text}</p><TimerChip recipe={r} index={i} timers={timers} /></li> ))}</ol>
      <div className={x.sticky}><Link to={href('cook', r.id)} go={() => go('cook', r.id)} className={`${s.btnPrimary} ${x.cta}`}><Icon name="play" size={18} /> ابدأ وضع الطبخ</Link></div>
    </div>
  );
}

/* ───────── cook mode ───────── */
function Cook({ r, href, go, timers, at, setAt, onFinish }: { r: Recipe; href: Href; go: Go; timers: Timers; at: number; setAt: (n: number) => void; onFinish: () => void }) {
  const i = Math.min(Math.max(0, at), r.steps.length - 1);
  const step = r.steps[i];
  const last = i === r.steps.length - 1;
  return (
    <div className={`${x.page} ${x.cook}`}>
      <Head title="وضع الطبخ" sub={r.name} back={href('recipe', r.id)} backGo={() => go('recipe', r.id)} />
      <ol className={x.progress} aria-label="تقدّم الخطوات">
        {r.steps.map((v, n) => (
          <li key={v.text}><button type="button" className={n <= i ? x.seen : ''} aria-current={n === i ? 'step' : undefined} aria-label={`الخطوة ${n + 1}`} onClick={() => setAt(n)} /></li>
        ))}
      </ol>
      <article key={i} className={x.bigCard} aria-live="polite">
        <h2>الخطوة <span className={s.num}>{i + 1}</span> من <span className={s.num}>{r.steps.length}</span></h2>
        <p>{step.text}</p>
        {step.minutes ? <TimerChip recipe={r} index={i} timers={timers} big /> : <span className={x.noTimer}>لا تحتاج إلى مؤقت</span>}
      </article>
      {!last && <p className={x.next}>بعدها: {r.steps[i + 1].text}</p>}
      <div className={x.cookNav}>
        <button type="button" className={`${s.btn} ${x.cta}`} onClick={() => setAt(i - 1)} disabled={i === 0}><Icon name="arrowR" size={18} /> السابقة</button>
        {last ? (
          <button type="button" className={`${s.btnPrimary} ${x.cta}`} onClick={onFinish}><Icon name="check" size={18} /> خلصت الطبخة</button>
        ) : (
          <button type="button" className={`${s.btnPrimary} ${x.cta}`} onClick={() => setAt(i + 1)}>التالية <Icon name="arrowL" size={18} /></button>
        )}
      </div>
    </div>
  );
}

/* ───────── weekly plan ───────── */
function PlanView({ plan, href, go, onAdd, onServes, onRemove, onUndo }: { plan: Plan; href: Href; go: Go; onAdd: (day: string, meal: Meal) => void; onServes: (day: string, meal: Meal, n: number) => void; onRemove: (day: string, meal: Meal) => void; onUndo?: () => void }) {
  const days = weekDays();
  const count = days.reduce((a, d) => a + MEALS.filter((m) => plan[d]?.[m.id]).length, 0);
  return (
    <div className={x.page}>
      <Head title="خطة الأسبوع" sub={count ? `${arCount(count, 'وجبة واحدة', 'وجبتان', 'وجبات', 'وجبة')} في الأيام السبعة القادمة` : 'لم تخطط لأي وجبة بعد'} />
      {onUndo && (
        <div className={x.undo} role="status"><span>أزيلت الوجبة من الخطة.</span><button type="button" className={`${s.btn} ${x.tap}`} onClick={onUndo}><Icon name="refresh" size={16} /> تراجع</button></div>
      )}
      <ol className={x.week}>
        {days.map((d, i) => (
          <li key={d} className={i === 0 ? x.today : ''}>
            <h2>{dayName(d, i)} <small>{gDate(d)}</small></h2>
            {MEALS.map((m) => {
              const slot = plan[d]?.[m.id];
              const r = slot && recipeById.get(slot.recipe);
              if (!slot || !r)
                return (
                  <button key={m.id} type="button" className={x.addSlot} onClick={() => onAdd(d, m.id)}><Icon name="plus" size={16} /> أضف {m.label}</button>
                );
              return (
                <div key={m.id} className={x.slot}>
                  <Link to={href('recipe', r.id)} go={() => go('recipe', r.id)} className={x.slotLink}><Dish r={r} className={x.mini} /><span><small>{m.label}</small><strong>{r.name}</strong></span></Link>
                  <button type="button" className={x.iconBtn} onClick={() => onRemove(d, m.id)} aria-label={`أزل ${r.name} من ${m.label}`}><Icon name="trash" size={18} /></button>
                  <Stepper value={slot.serves} set={(n) => onServes(d, m.id, n)} label={`عدد أشخاص ${m.label}`} />
                </div>
              );
            })}
          </li>
        ))}
      </ol>
      <Link to={href('shop')} go={() => go('shop')} className={`${s.btnPrimary} ${x.cta}`}><Icon name="cart" size={18} /> قائمة المشتريات من الخطة</Link>
    </div>
  );
}

function AddSheet({ day, meal, recipe, serves, plan, onSave }: { day?: string; meal?: Meal; recipe?: string; serves?: number; plan: Plan; onSave: (day: string, meal: Meal, slot: Slot) => void }) {
  const [d, setD] = useState(day ?? todayIso());
  const [m, setM] = useState<Meal>(meal ?? 'dinner');
  const [rid, setRid] = useState(recipe ?? '');
  const [n, setN] = useState(serves ?? 4);
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const taken = plan[d]?.[m];
  const current = taken && recipeById.get(taken.recipe);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!rid) return setError('اختر طبخة أولاً.');
    run(() => onSave(d, m, { recipe: rid, serves: n }), 500);
  };
  return (
    <form className={x.form} onSubmit={submit} noValidate>
      <label className={s.field}><span>اليوم</span><select className={s.input} value={d} onChange={(e) => setD(e.target.value)}>{weekDays().map((v, i) => ( <option key={v} value={v}>{dayName(v, i)}، {gDate(v)}</option> ))}</select></label>
      <div className={x.mealPick} role="group" aria-label="الوجبة">{MEALS.map((v) => ( <button key={v.id} type="button" aria-pressed={m === v.id} onClick={() => setM(v.id)}>{v.label}</button> ))}</div>
      <label className={s.field}>
        <span>الطبخة</span>
        <select className={s.input} value={rid} aria-invalid={!!error} onChange={(e) => { setRid(e.target.value); setError(''); }} ><option value="">اختر من الوصفات</option>{RECIPES.map((r) => ( <option key={r.id} value={r.id}>{r.name}</option> ))}</select>
      </label>
      {error && (
        <p className={x.error} role="alert">{error}</p>
      )}
      <Stepper value={n} set={setN} label="عدد الأشخاص" />
      {current && <p className={x.warnNote}>ستحلّ محل {current.name} في هذه الوجبة.</p>}
      <button type="submit" className={`${s.btnPrimary} ${x.cta}`} disabled={pending}>{pending ? 'جارٍ الحفظ' : 'احفظ في الخطة'}</button>
    </form>
  );
}

/* ───────── shopping list ───────── */
interface Need {
  key: string;
  name: string;
  amount?: string;
  from: string;
  aisle: Aisle | 'other';
  extra?: boolean;
}

function needsOf(plan: Plan, extra: Extra[]): Need[] {
  const sums = new Map<string, { qty: number; from: Set<string> }>();
  for (const d of weekDays()) {
    for (const m of MEALS) {
      const slot = plan[d]?.[m.id];
      const r = slot && recipeById.get(slot.recipe);
      if (!slot || !r) continue;
      for (const [k, q] of r.items) {
        const v = sums.get(k) ?? { qty: 0, from: new Set<string>() };
        v.qty += (q * slot.serves) / r.serves;
        v.from.add(r.name);
        sums.set(k, v);
      }
    }
  }
  const planned: Need[] = [...sums].map(([k, v]) => ({ key: k, name: ING[k].name, amount: qtyLabel(v.qty, ING[k].unit), from: [...v.from].join('، '), aisle: ING[k].aisle }));
  const manual: Need[] = extra
    .filter((e) => !e.ing || !sums.has(e.ing))
    .map((e) => ({ key: e.ing ?? e.id, name: e.name, from: 'أضفتها بنفسك', aisle: e.ing ? ING[e.ing].aisle : 'other', extra: true }));
  return [...planned, ...manual];
}

function Shop({ needs, pantry, checked, href, go, onCheck, onAdd, onDrop, onStock }: { needs: Need[]; pantry: string[]; checked: string[]; href: Href; go: Go; onCheck: (key: string) => void; onAdd: (name: string) => void; onDrop: (key: string) => void; onStock: () => void }) {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const buy = needs.filter((n) => !pantry.includes(n.key));
  const have = needs.filter((n) => pantry.includes(n.key));
  const done = buy.filter((n) => checked.includes(n.key)).length;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const value = name.trim();
    if (value.length < 2) return setError('اكتب اسم الغرض بحرفين على الأقل.');
    if (buy.some((n) => n.name === value)) return setError('هذا الغرض موجود في القائمة.');
    run(() => {
      onAdd(value);
      setName('');
    }, 400);
  };
  const groups = [...AISLES, { id: 'other' as const, label: 'أغراض أخرى' }];
  return (
    <div className={x.page}>
      <Head title="المشتريات" sub={buy.length ? `أخذت ${done} من ${buy.length}` : 'القائمة فارغة'} />
      <form className={x.addRow} onSubmit={submit} noValidate>
        <label className={s.field}><span className={x.sr}>غرض إضافي</span><input className={s.input} value={name} placeholder="أضف غرضاً، مثل مناديل" aria-invalid={!!error} onChange={(e) => { setName(e.target.value); setError(''); }} /></label>
        <button type="submit" className={`${s.btnPrimary} ${x.tap}`} disabled={pending}>{pending ? 'لحظة' : 'أضف'}</button>
      </form>
      {error && (
        <p className={x.error} role="alert">{error}</p>
      )}
      {!buy.length && (
        <Empty icon="cart" title="لا ينقصك شيء" hint="أضف وجبات إلى خطة الأسبوع لتُحسب مقاديرها هنا." action={ <Link to={href('plan')} go={() => go('plan')} className={s.btnPrimary}>افتح الخطة</Link> } />
      )}
      {groups.map((g) => {
        const rows = buy.filter((n) => n.aisle === g.id);
        if (!rows.length) return null;
        return (
          <section key={g.id} className={x.panel}>
            <h2>{g.label}</h2>
            <ul className={x.checks}>
              {rows.map((n) => (
                <li key={n.key}>
                  <label><input type="checkbox" checked={checked.includes(n.key)} onChange={() => onCheck(n.key)} /><span><strong>{n.name}</strong><small>{n.from}</small></span>{n.amount && <b>{n.amount}</b>}</label>
                  {n.extra && (
                    <button type="button" className={x.iconBtn} onClick={() => onDrop(n.key)} aria-label={`احذف ${n.name}`}><Icon name="x" size={18} /></button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {done > 0 && (
        <button type="button" className={`${s.btnPrimary} ${x.cta}`} onClick={onStock}><Icon name="check" size={18} /> انقل المشترى إلى مطبخي</button>
      )}
      {have.length > 0 && <p className={x.haveNote}>متوفر في مطبخك ولا يلزم شراؤه: {have.map((n) => n.name).join('، ')}.</p>}
    </div>
  );
}

/* ───────── pantry ───────── */
function Pantry({ pantry, href, go, favs, onToggle, onClear, onMissing }: { pantry: string[]; href: Href; go: Go; favs: string[]; onToggle: (k: string) => void; onClear: () => void; onMissing: (keys: string[]) => void }) {
  const [q, setQ] = useState('');
  const term = q.trim();
  const keys = Object.keys(ING).filter((k) => !term || ING[k].name.includes(term));
  const ranked = RECIPES.map((r) => ({ r, miss: missingOf(r, pantry) }))
    .filter((v) => v.miss.length <= 3)
    .sort((a, b) => a.miss.length - b.miss.length);
  return (
    <div className={x.page}>
      <Head title="ماذا أطبخ؟" sub="علّم ما في مطبخك لتظهر الطبخات الممكنة" />
      <section className={x.panel}>
        <label className={x.search}><Icon name="search" /><span className={x.sr}>ابحث عن مكوّن</span><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث عن مكوّن" /></label>
        {!keys.length && (
          <Empty icon="search" title="لا يوجد مكوّن بهذا الاسم" action={ <button type="button" className={`${s.btn} ${x.tap}`} onClick={() => setQ('')}>امسح البحث</button> } />
        )}
        {AISLES.map((a) => {
          const list = keys.filter((k) => ING[k].aisle === a.id);
          if (!list.length) return null;
          return (
            <div key={a.id} className={x.shelf}>
              <h2>{a.label}</h2>
              <div>{list.map((k) => { const on = pantry.includes(k); return ( <button key={k} type="button" aria-pressed={on} onClick={() => onToggle(k)}><Icon name={on ? 'check' : 'plus'} size={14} /> {ING[k].name}</button> ); })}</div>
            </div>
          );
        })}
        <button type="button" className={`${s.btnDanger} ${x.tap}`} onClick={onClear} disabled={!pantry.length}>أفرغ المطبخ</button>
      </section>
      <h2 className={x.sectionTitle}>طبخات قريبة منك</h2>
      {!ranked.length ? (
        <Empty icon="bulb" title="لا توجد طبخة قريبة بعد" hint="علّم مكوّنات أكثر، وتظهر الطبخات التي ينقصها ثلاثة أغراض أو أقل." />
      ) : (
        <ul className={x.list}>
          {ranked.map(({ r, miss }) => (
            <li key={r.id} className={x.match}>
              <ul><RecipeCard r={r} href={href} go={go} fav={favs.includes(r.id)} note={miss.length ? `ينقصك: ${miss.map((k) => ING[k].name).join('، ')}` : 'كل المقادير جاهزة'} /></ul>
              {miss.length > 0 && (
                <button type="button" className={`${s.btn} ${x.tap}`} onClick={() => onMissing(miss)}><Icon name="cart" size={16} /> أضف الناقص للمشتريات</button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ───────── app ───────── */
type SheetState = { day?: string; meal?: Meal; recipe?: string; serves?: number } | null;

export default function Tabkha() {
  const { page, param, go, href } = useRoute<Page>('tabkha', PAGES, PAGES[0]);
  const [plan, setPlan] = usePersisted<Plan>('tabkha:plan', seedPlan);
  const [favs, setFavs] = usePersisted<string[]>('tabkha:favs', ['kabsa', 'hunayni']);
  const [pantry, setPantry] = usePersisted<string[]>('tabkha:pantry', ['salt', 'oil', 'onion', 'tomato', 'egg', 'garlic', 'cumin', 'bread', 'pepper']);
  const [checked, setChecked] = usePersisted<string[]>('tabkha:checked', []);
  const [extra, setExtra] = usePersisted<Extra[]>('tabkha:extra', []);
  const [cooked, setCooked] = usePersisted<Record<string, number>>('tabkha:cooked', { shakshuka: 3 });
  const [steps, setSteps] = usePersisted<Record<string, number>>('tabkha:step', {});
  const [sheet, setSheet] = useState<SheetState>(null);
  const [confirm, setConfirm] = useState(false);
  const [removed, setRemoved] = useState<{ day: string; meal: Meal; slot: Slot } | null>(null);
  const [toast, say] = useToast();
  const [alarm] = useState(() => (label: string) => say(`انتهى المؤقت: ${label}`));
  const timers = useTimers(alarm);

  const recipe = page === 'recipe' || page === 'cook' ? recipeById.get(param) : undefined;
  const titles: Record<Page, string> = { home: 'الوصفات', recipe: recipe?.name ?? 'وصفة', cook: 'وضع الطبخ', plan: 'خطة الأسبوع', shop: 'المشتريات', pantry: 'ماذا أطبخ' };
  useTitle(`${titles[page]} — ${APP}`);

  const needs = needsOf(plan, extra);
  const toBuy = needs.filter((n) => !pantry.includes(n.key) && !checked.includes(n.key)).length;
  const flipIn = (list: string[], key: string) => (list.includes(key) ? list.filter((v) => v !== key) : [...list, key]);
  const setSlot = (day: string, meal: Meal, slot: Slot | undefined) => setPlan((p) => ({ ...p, [day]: { ...p[day], [meal]: slot } }));

  const addMissing = (keys: string[], tell: Say) => {
    const fresh = keys.filter((k) => !needs.some((n) => n.key === k));
    if (!fresh.length) return tell('هذه الأغراض في قائمتك من قبل.');
    setExtra((list) => [...list, ...fresh.map((k) => ({ id: uid(), name: ING[k].name, ing: k }))]);
    tell(`أضيفت إلى المشتريات: ${fresh.map((k) => ING[k].name).join('، ')}`);
  };

  const stock = () => {
    const bought = checked.filter((k) => needs.some((n) => n.key === k));
    setPantry((list) => [...new Set([...list, ...bought.filter((k) => k in ING)])]);
    setExtra((list) => list.filter((e) => !bought.includes(e.ing ?? e.id)));
    setChecked([]);
    say('نُقلت المشتريات إلى مطبخك.');
  };

  let body;
  if ((page === 'recipe' || page === 'cook') && !recipe) body = <Missing back={href('home')} go={() => go('home')} />;
  else if (page === 'recipe' && recipe)
    body = (
      <RecipeView
        key={recipe.id}
        r={recipe}
        href={href}
        go={go}
        timers={timers}
        fav={favs.includes(recipe.id)}
        onFav={() => setFavs((list) => flipIn(list, recipe.id))}
        pantry={pantry}
        cooked={cooked[recipe.id] ?? 0}
        onPlan={(serves) => setSheet({ recipe: recipe.id, serves })}
      />
    );
  else if (page === 'cook' && recipe)
    body = (
      <Cook
        r={recipe}
        href={href}
        go={go}
        timers={timers}
        at={steps[recipe.id] ?? 0}
        setAt={(n) => setSteps((m) => ({ ...m, [recipe.id]: n }))}
        onFinish={() => {
          setCooked((m) => ({ ...m, [recipe.id]: (m[recipe.id] ?? 0) + 1 }));
          setSteps((m) => ({ ...m, [recipe.id]: 0 }));
          say('بالعافية. سجّلنا الطبخة في وصفتك.');
          go('recipe', recipe.id);
        }}
      />
    );
  else if (page === 'plan')
    body = (
      <PlanView
        plan={plan}
        href={href}
        go={go}
        onAdd={(day, meal) => setSheet({ day, meal })}
        onServes={(day, meal, n) => {
          const slot = plan[day]?.[meal];
          if (slot) setSlot(day, meal, { ...slot, serves: n });
        }}
        onRemove={(day, meal) => {
          const slot = plan[day]?.[meal];
          if (!slot) return;
          setRemoved({ day, meal, slot });
          setSlot(day, meal, undefined);
        }}
        onUndo={
          removed
            ? () => {
                setSlot(removed.day, removed.meal, removed.slot);
                setRemoved(null);
              }
            : undefined
        }
      />
    );
  else if (page === 'shop')
    body = (
      <Shop
        needs={needs}
        pantry={pantry}
        checked={checked}
        href={href}
        go={go}
        onCheck={(k) => setChecked((list) => flipIn(list, k))}
        onAdd={(name) => {
          setExtra((list) => [...list, { id: `x-${uid()}`, name }]);
          say(`أضيف ${name} إلى القائمة.`);
        }}
        onDrop={(k) => {
          setExtra((list) => list.filter((e) => (e.ing ?? e.id) !== k));
          setChecked((list) => list.filter((v) => v !== k));
          say('حُذف الغرض من القائمة.');
        }}
        onStock={stock}
      />
    );
  else if (page === 'pantry') body = <Pantry pantry={pantry} href={href} go={go} favs={favs} onToggle={(k) => setPantry((list) => flipIn(list, k))} onClear={() => setConfirm(true)} onMissing={(keys) => addMissing(keys, say)} />;
  else body = <Home href={href} go={go} favs={favs} plan={plan} />;

  const tab: Page = page === 'recipe' || page === 'cook' ? 'home' : page;

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}:${param}`}
      aside={
        <div className={x.brand}><p>{APP}</p><span>وصفات البيت خطوة بخطوة، مع مؤقت لكل خطوة وخطة أسبوع تكتب قائمة مشترياتك.</span></div>
      }
      tabs={
        <>
          <TimerTray timers={timers} open={(id) => go('cook', id)} />
          {page !== 'cook' && (
            <TabBar
              items={[
                { id: 'home', label: 'الوصفات', icon: 'book' },
                { id: 'plan', label: 'الخطة', icon: 'calendar' },
                { id: 'shop', label: 'المشتريات', icon: 'cart', count: toBuy },
                { id: 'pantry', label: 'مطبخي', icon: 'bulb' },
              ]}
              current={tab}
              href={href}
              go={go}
            />
          )}
        </>
      }
      overlay={
        <>
          {sheet && (
            <Sheet title="إضافة إلى خطة الأسبوع" onClose={() => setSheet(null)}>
              <AddSheet {...sheet} plan={plan} onSave={(day, meal, slot) => { setSlot(day, meal, slot); setSheet(null); setRemoved(null); say('حُفظت الوجبة، وتحدّثت قائمة المشتريات.'); }} />
            </Sheet>
          )}
          {confirm && (
            <Dialog title="إفراغ المطبخ؟" onClose={() => setConfirm(false)}>
              <p className={x.dialogText}>ستُزال علامة التوفر عن كل المكوّنات.</p>
              <div className={s.row}>
                <button type="button" className={`${s.btnDanger} ${x.tap}`} onClick={() => { setPantry([]); setConfirm(false); say('أصبح المطبخ فارغاً.'); }} >أفرغه</button>
                <button type="button" className={`${s.btn} ${x.tap}`} onClick={() => setConfirm(false)}>إلغاء</button>
              </div>
            </Dialog>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      {body}
    </PhoneStage>
  );
}
