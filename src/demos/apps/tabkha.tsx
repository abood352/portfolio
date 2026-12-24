import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/500.css';
import '@fontsource/tajawal/700.css';
import '@fontsource/noto-naskh-arabic/700.css';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import x from './tabkha.module.css';
import { PhoneStage, Sheet, arCount, gDate, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, daysBetween, todayIso, uid, usePersisted, useRoute, useStartBlank, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';

const PAGES = ['home', 'recipe', 'cook', 'plan', 'shop', 'pantry'] as const;
type Page = (typeof PAGES)[number];
const APP = 'طبخة';

/* ───────── ingredients ───────── */
type Aisle = 'veg' | 'protein' | 'dairy' | 'grain' | 'spice' | 'other';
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
  { id: 'other', label: 'أغراض أخرى' },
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
  intro?: string;
  items: [string, number][];
  steps: Step[];
  /** ingredients that only exist in a visitor's own recipe */
  custom?: Record<string, Ingredient>;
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
    id: 'kabsa', name: 'كبسة دجاج', cat: 'lunch', level: 'متوسطة', minutes: 95, serves: 4,
    intro: 'القدر 5 لتر. الأرز على قد المرق: كوب ونص مرق لكل كوب أرز.',
    items: [['chicken', 900], ['rice', 2], ['onion', 2], ['tomato', 3], ['garlic', 4], ['paste', 2], ['kabsa', 1], ['oil', 3], ['salt', 2]],
    steps: [
      { text: 'شخّل الأرز وانقعه في ماء دافي.', minutes: 20 },
      { text: 'حمّر البصل في الزيت على نار متوسطة، وزد الثوم والبهارات.', minutes: 8 },
      { text: 'زد الدجاج وقلّبه على الجهتين.', minutes: 10 },
      { text: 'زد الطماطم والمعجون و4 أكواب ماء، وغطِّ القدر على التسبيك.', minutes: 25 },
      { text: 'طلّع الدجاج. خل في القدر 3 أكواب مرق، وزد الأرز المشخّل على نار هادئة.', minutes: 18 },
      { text: 'حمّر الدجاج في فرن 220°.', minutes: 10 },
      { text: 'اقلب الأرز في الصحن ورتّب الدجاج فوقه.' },
    ],
  },
  {
    id: 'shakshuka', name: 'شكشوكة', cat: 'breakfast', level: 'سهلة', minutes: 22, serves: 2,
    intro: 'مقلاة 26 سم بغطا. لا تقلّب بعد ما تنزل البيض.',
    items: [['egg', 4], ['tomato', 3], ['onion', 1], ['pepper', 1], ['garlic', 2], ['cumin', 0.5], ['oil', 2], ['salt', 0.5], ['bread', 2]],
    steps: [
      { text: 'قطّع البصل والفلفل والطماطم مكعبات 1 سم.' },
      { text: 'شوّح البصل والفلفل في الزيت على نار متوسطة.', minutes: 5 },
      { text: 'زد الثوم والطماطم والكمون وخلها على التسبيك.', minutes: 8 },
      { text: 'سو حفر واكسر البيض فيها، وغطِّ المقلاة على نار هادئة.', minutes: 4 },
      { text: 'قدّمها بالمقلاة مع الخبز.' },
    ],
  },
  {
    id: 'lentil', name: 'شوربة العدس', cat: 'dinner', level: 'سهلة', minutes: 38, serves: 4,
    intro: 'العدس الأحمر ما يحتاج نقع. تنحفظ في الثلاجة 3 أيام.',
    items: [['lentil', 1.5], ['onion', 1], ['carrot', 2], ['garlic', 2], ['cumin', 1], ['butter', 30], ['lemon', 1], ['salt', 1.5]],
    steps: [
      { text: 'اغسل العدس وقطّع البصل والجزر.' },
      { text: 'ذوّب الزبدة على نار متوسطة وقلّب البصل والثوم والجزر.', minutes: 6 },
      { text: 'زد العدس و5 أكواب ماء، وخله على نار هادئة.', minutes: 22 },
      { text: 'اضربها بالخلاط اليدوي، وزد الكمون والملح.' },
      { text: 'رجّعها على نار هادئة وقدّمها مع الليمون.', minutes: 3 },
    ],
  },
  {
    id: 'kofta', name: 'صينية كفتة بالطماطم', cat: 'dinner', level: 'متوسطة', minutes: 55, serves: 4,
    intro: 'صينية 30 سم. خل اللحم فيه دهن 20% عشان ما ينشف.',
    items: [['meat', 600], ['onion', 1], ['parsley', 1], ['tomato', 2], ['paste', 2], ['cumin', 1], ['salt', 1.5], ['oil', 1]],
    steps: [
      { text: 'افرم البصل والبقدونس واعجنهم مع اللحم المفروم والكمون والملح.' },
      { text: 'خل الخليط في الثلاجة يتماسك.', minutes: 15 },
      { text: 'شكّل أصابع ورتّبها في صينية مدهونة مع شرايح الطماطم.' },
      { text: 'خفف المعجون بنص كوب ماء وصبه فوقها. فرن 200°.', minutes: 30 },
    ],
  },
  {
    id: 'fattoush', name: 'سلطة فتوش', cat: 'lunch', level: 'سهلة', minutes: 15, serves: 4,
    items: [['cucumber', 3], ['tomato', 2], ['parsley', 2], ['lemon', 2], ['bread', 1], ['oil', 3], ['salt', 0.5]],
    steps: [
      { text: 'قطّع الخبز مربعات وحمّصه في فرن 200°.', minutes: 7 },
      { text: 'قطّع الخيار والطماطم والبقدونس.' },
      { text: 'اخلط عصير الليمون مع الزيت والملح.' },
      { text: 'اخلط الكل وقت التقديم.' },
    ],
  },
  {
    id: 'pancake', name: 'فطائر الشوفان', cat: 'breakfast', level: 'سهلة', minutes: 25, serves: 2,
    intro: 'تطلع 8 حبات صغيرة. استخدم مقلاة ما تلصق.',
    items: [['oats', 1], ['milk', 200], ['egg', 2], ['flour', 0.5], ['sugar', 1], ['butter', 20], ['honey', 2]],
    steps: [
      { text: 'اخفق الحليب مع البيض والسكر.' },
      { text: 'زد الشوفان والدقيق وخله يتشرّب.', minutes: 10 },
      { text: 'صب أقراص صغيرة على مقلاة مدهونة بالزبدة على نار متوسطة، واقلبها.', minutes: 8 },
      { text: 'رصّها وصب العسل فوقها.' },
    ],
  },
  {
    id: 'hunayni', name: 'حنيني التمر', cat: 'sweet', level: 'سهلة', minutes: 40, serves: 6,
    intro: 'التمر الخلاص أسهل في الهرس. ينحفظ مغطى يومين.',
    items: [['wheat', 2], ['dates', 300], ['butter', 80], ['cardamom', 1], ['salt', 0.25]],
    steps: [
      { text: 'اعجن دقيق البر مع الملح ونص كوب ماء وخله يرتاح.', minutes: 10 },
      { text: 'افرده رقيق واخبزه في فرن 200°.', minutes: 12 },
      { text: 'ذوّب الزبدة واهرس فيها التمر على نار هادئة.', minutes: 6 },
      { text: 'فتّت الخبز فوق التمر وزد الهيل واعجنه.' },
    ],
  },
  {
    id: 'rizbilaban', name: 'أرز بالحليب', cat: 'sweet', level: 'سهلة', minutes: 45, serves: 4,
    items: [['rice', 0.5], ['milk', 900], ['sugar', 4], ['cardamom', 0.5]],
    steps: [
      { text: 'اسلق الأرز في كوب ماء لين يتشرّبه.', minutes: 15 },
      { text: 'زد الحليب وحرّك على نار هادئة.', minutes: 20 },
      { text: 'زد السكر والهيل وصبه في أكواب.', minutes: 5 },
    ],
  },
  {
    id: 'labanchicken', name: 'دجاج بالزبادي والليمون في مقلاة وحدة', cat: 'dinner', level: 'متوسطة', minutes: 50, serves: 4,
    intro: 'أفخاذ بدون عظم أحسن. التتبيلة تنفع من الليل.',
    items: [['chicken', 800], ['yogurt', 250], ['lemon', 1], ['garlic', 3], ['cumin', 1], ['oil', 2], ['salt', 1]],
    steps: [
      { text: 'اخلط الزبادي مع الليمون والثوم والكمون والملح.' },
      { text: 'تبّل الدجاج وخله في الثلاجة.', minutes: 20 },
      { text: 'حمّر القطع في الزيت على نار متوسطة.', minutes: 12 },
      { text: 'زد باقي التتبيلة وغطِّ المقلاة على نار هادئة.', minutes: 15 },
    ],
  },
];

// built-in recipes plus the visitor's own; refreshed by the app on each render
let allRecipes: Recipe[] = RECIPES;
const recipeById = new Map(RECIPES.map((r) => [r.id, r]));
function syncRecipes(mine: Recipe[]) {
  allRecipes = [...RECIPES, ...mine];
  recipeById.clear();
  for (const r of allRecipes) {
    Object.assign(ING, r.custom);
    recipeById.set(r.id, r);
  }
}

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
    [d(-2)]: { dinner: { recipe: 'shakshuka', serves: 3 } },
    [d(0)]: { dinner: { recipe: 'lentil', serves: 3 } },
    [d(1)]: { lunch: { recipe: 'kabsa', serves: 7 }, dinner: { recipe: 'fattoush', serves: 5 } },
    [d(3)]: { dinner: { recipe: 'labanchicken', serves: 5 } },
    [d(5)]: { lunch: { recipe: 'kofta', serves: 3 } },
  };
};
/** a saved plan that has fully passed repeats in the coming week, so the week never opens blank */
function rollPlan(plan: Plan): Plan {
  const keys = Object.keys(plan).filter((k) => MEALS.some((m) => plan[k][m.id])).sort();
  const today = todayIso();
  if (!keys.length || keys[keys.length - 1] >= today) return plan;
  const last = keys[keys.length - 1];
  const weeks = Math.ceil(daysBetween(last, today) / 7);
  const next = { ...plan };
  for (const k of keys) if (daysBetween(k, last) < 7) next[addDays(k, weeks * 7)] = plan[k];
  return next;
}
const weekDays = () => Array.from({ length: 7 }, (_, i) => addDays(todayIso(), i));
const dayName = (iso: string, i: number) => (i === 0 ? 'اليوم' : i === 1 ? 'غداً' : gDate(iso, { weekday: 'long' }));

/* ───────── quantities ───────── */
const FRACTIONS: Record<string, string> = { '0.25': '¼', '0.5': '½', '0.75': '¾' };
const FORMS: Record<string, [string, string]> = {
  [PC]: ['حبتين', 'حبات'],
  [CUP]: ['كوبين', 'أكواب'],
  'فص': ['فصين', 'فصوص'],
  [TBSP]: ['ملعقتين كبيرتين', 'ملاعق كبيرة'],
  [TSP]: ['ملعقتين صغيرتين', 'ملاعق صغيرة'],
};
function qtyLabel(q: number, unit: string) {
  if (unit === G || unit === ML) return `${Math.max(5, Math.round(q / 5) * 5)} ${unit}`;
  const r = Math.max(0.25, Math.round(q * 4) / 4);
  const whole = Math.floor(r);
  const frac = FRACTIONS[String(r - whole)] ?? '';
  const [two, few] = FORMS[unit] ?? [`2 ${unit}`, unit];
  if (!frac) return arCount(whole, `1 ${unit}`, two, few, unit);
  // isolate the number so a mixed value like 1½ keeps its order inside RTL text
  return `\u2066${whole || ''}${frac}\u2069 ${whole >= 3 && whole <= 10 ? few : unit}`;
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
  const [list, setList] = usePersisted<Timer[]>('tabkha:timers', []);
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
  }, [list, now, onDone, setList]);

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
      <span className={x.num}>{state === 'idle' ? minutesLabel(minutes) : state === 'done' ? 'انتهى' : clock(left)}</span>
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
            <button type="button" className={x.trayName} onClick={() => open(t.recipe)}><strong className={x.num}>{left === 0 ? 'انتهى' : clock(left)}</strong><span>{t.label}</span></button>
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

/* ───────── shared pieces ───────── */
type Go = (page: Page, param?: string) => void;
type Href = (page: Page, param?: string) => string;
type Say = (text: string, tone?: 'ok' | 'err') => void;

function Head({ title, sub, back, backGo }: { title: string; sub?: string; back?: string; backGo?: () => void }) {
  return (
    <header className={x.head}>{back && backGo && ( <Link to={back} go={backGo} className={x.back}><Icon name="arrowR" /><span className={x.sr}>رجوع</span></Link> )}<div><h1>{title}</h1>{sub && <p>{sub}</p>}</div></header>
  );
}

function Blank({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className={x.blank}>
      <strong>{title}</strong>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}

function Tabs({ current, href, go, toBuy }: { current: Page; href: Href; go: Go; toBuy: number }) {
  const items: { id: Page; label: string; icon: IconName; count?: number }[] = [
    { id: 'home', label: 'الوصفات', icon: 'book' },
    { id: 'plan', label: 'الخطة', icon: 'calendar' },
    { id: 'shop', label: 'المشتريات', icon: 'cart', count: toBuy },
    { id: 'pantry', label: 'مطبخي', icon: 'check' },
  ];
  return (
    <nav className={x.tabs} aria-label="أقسام التطبيق">
      {items.map((v) => (
        <Link key={v.id} to={href(v.id)} go={() => go(v.id)} current={current === v.id} className={x.tab}>
          <Icon name={v.icon} size={20} />
          <span>{v.label}</span>
          {!!v.count && <b>{v.count}</b>}
        </Link>
      ))}
    </nav>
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
    <div className={x.page}><Blank title="الوصفة مو موجودة" hint="ارجع للوصفات واختر غيرها." action={ <Link to={back} go={go} className={x.primary}>كل الوصفات</Link> } /></div>
  );
}

function RecipeCard({ r, href, go, fav, note }: { r: Recipe; href: Href; go: Go; fav: boolean; note?: string }) {
  return (
    <li>
      <Link to={href('recipe', r.id)} go={() => go('recipe', r.id)} className={x.card}>
        <span className={x.margin}><b>{r.minutes}</b><small>{r.minutes % 100 >= 3 && r.minutes % 100 <= 10 ? 'دقائق' : 'دقيقة'}</small></span>
        <span className={x.cardText}><strong>{r.name}</strong><span className={x.meta}>{r.level}<span className={`${x.cat} ${x[r.cat]}`}>{CATS.find((c) => c.id === r.cat)?.label}</span></span>{note && <em>{note}</em>}</span>
        {fav && (
          <span className={x.heart}><Icon name="heart" size={18} /><span className={x.sr}>في المفضلة</span></span>
        )}
      </Link>
    </li>
  );
}

/* ───────── home ───────── */
function Home({ href, go, favs, plan, onNew }: { href: Href; go: Go; favs: string[]; plan: Plan; onNew: () => void }) {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<Cat | 'all' | 'quick'>('all');
  const [onlyFav, setOnlyFav] = useState(false);
  const today = plan[todayIso()];
  const planned = today?.dinner ?? today?.lunch;
  const pick = planned && recipeById.get(planned.recipe);
  const term = q.trim();
  const found = allRecipes.filter(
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
      <h1 className={x.title}>الوصفات</h1>
      {pick ? (
        <Link to={href('recipe', pick.id)} go={() => go('recipe', pick.id)} className={x.tonight}><span>{today?.dinner ? 'عشاء اليوم' : 'غداء اليوم'}: <strong>{pick.name}</strong></span></Link>
      ) : (
        <Link to={href('plan')} go={() => go('plan')} className={x.tonight}><span>لا وجبة في خطة اليوم</span></Link>
      )}
      <div className={x.searchRow}>
        <label className={x.search}><Icon name="search" /><span className={x.sr}>ابحث في الوصفات</span><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="اسم الطبخة أو مكوّن" /></label>
        <button type="button" className={`${x.btn} ${x.addRecipe}`} onClick={onNew}><Icon name="plus" size={16} /> أضف وصفتك</button>
      </div>
      <div className={x.chips} role="group" aria-label="تصنيف الوصفات">
        {CATS.map((c) => (
          <button key={c.id} type="button" aria-pressed={cat === c.id} onClick={() => setCat(c.id)}>{c.label}</button>
        ))}
        <button type="button" aria-pressed={onlyFav} onClick={() => setOnlyFav((v) => !v)}>المفضلة</button>
      </div>
      {found.length ? (
        <ul className={x.list}>{found.map((r) => ( <RecipeCard key={r.id} r={r} href={href} go={go} fav={favs.includes(r.id)} /> ))}</ul>
      ) : (
        <Blank title={onlyFav && !favs.length ? 'لا توجد وصفات في المفضلة بعد' : 'لا توجد وصفة مطابقة'} hint={onlyFav && !favs.length ? 'افتح وصفة واضغط «أضف للمفضلة».' : 'جرّب اسم ثاني أو امسح التصفية.'} action={ <button type="button" className={x.primary} onClick={reset}>امسح التصفية</button> } />
      )}
    </div>
  );
}

interface Cooked {
  count: number;
  last: string;
}
const timesLabel = (n: number) => arCount(n, 'مرة', 'مرتين', 'مرات', 'مرة');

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
  cooked?: Cooked;
  onPlan: (serves: number) => void;
}) {
  const [serves, setServes] = useState(r.serves);
  const factor = serves / r.serves;
  return (
    <div className={x.page}>
      <Head title={r.name} back={href('home')} backGo={() => go('home')} />
      <div className={x.intro}>
        {r.intro && <p>{r.intro}</p>}
        <p className={x.facts}>
          {minutesLabel(r.minutes)}، {r.level}
          {cooked && `، طبختها ${timesLabel(cooked.count)}، آخر مرة ${gDate(cooked.last)}`}
        </p>
        <div className={x.actions}>
          <button type="button" className={x.btn} onClick={onFav} aria-pressed={fav}><Icon name="heart" size={18} /> {fav ? 'في المفضلة' : 'أضف للمفضلة'}</button>
          <button type="button" className={x.btn} onClick={() => onPlan(serves)}><Icon name="calendar" size={18} /> أضف للخطة</button>
        </div>
      </div>
      <section className={x.panel}>
        <div className={x.panelHead}><h2>المقادير</h2><Stepper value={serves} set={setServes} label="عدد الأشخاص" /></div>
        <ul className={x.ings}>{r.items.map(([k, q]) => ( <li key={k}><span>{ING[k].name}{pantry.includes(k) && <small>متوفر في مطبخك</small>}</span><b>{qtyLabel(q * factor, ING[k].unit)}</b></li> ))}</ul>
      </section>
      <h2 className={x.sectionTitle}>الخطوات</h2>
      <ol className={x.steps}>{r.steps.map((step, i) => ( <li key={step.text} className={x.step}><span className={x.stepNo}>{i + 1}</span><p>{step.text}</p><TimerChip recipe={r} index={i} timers={timers} /></li> ))}</ol>
      <div className={x.sticky}><Link to={href('cook', r.id)} go={() => go('cook', r.id)} className={x.primary}><Icon name="play" size={18} /> ابدأ وضع الطبخ</Link></div>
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
          <li key={v.text}><button type="button" className={n <= i ? x.seen : ''} aria-current={n === i ? 'step' : undefined} aria-label={`الخطوة ${n + 1}`} onClick={() => setAt(n)}>{n + 1}</button></li>
        ))}
      </ol>
      <article className={x.bigCard} aria-live="polite">
        <span className={x.stepNo} aria-hidden="true">{i + 1}</span>
        <h2>الخطوة {i + 1} من {r.steps.length}</h2>
        <p>{step.text}</p>
        {step.minutes ? <TimerChip recipe={r} index={i} timers={timers} big /> : <span className={x.noTimer}>بدون مؤقت</span>}
      </article>
      {!last && <p className={x.next}>بعدها: {r.steps[i + 1].text}</p>}
      <div className={x.cookNav}>
        <button type="button" className={x.btn} onClick={() => setAt(i - 1)} disabled={i === 0}><Icon name="arrowR" size={18} /> السابقة</button>
        {last ? (
          <button type="button" className={x.primary} onClick={onFinish}><Icon name="check" size={18} /> خلصت الطبخة</button>
        ) : (
          <button type="button" className={x.primary} onClick={() => setAt(i + 1)}>التالية <Icon name="arrowL" size={18} /></button>
        )}
      </div>
    </div>
  );
}

/* ───────── weekly plan ───────── */
function PlanView({ plan, href, go, onAdd, onServes, onRemove }: { plan: Plan; href: Href; go: Go; onAdd: (day: string, meal: Meal) => void; onServes: (day: string, meal: Meal, n: number) => void; onRemove: (day: string, meal: Meal) => void }) {
  const days = weekDays();
  const count = days.reduce((a, d) => a + MEALS.filter((m) => plan[d]?.[m.id]).length, 0);
  const past = Array.from({ length: 7 }, (_, i) => addDays(todayIso(), -(i + 1))).flatMap((d) =>
    MEALS.flatMap((m) => {
      const r = recipeById.get(plan[d]?.[m.id]?.recipe ?? '');
      return r ? [{ d, m, r }] : [];
    }),
  );
  return (
    <div className={x.page}>
      <Head title="خطة الأسبوع" sub={count ? `${arCount(count, 'وجبة وحدة', 'وجبتين', 'وجبات', 'وجبة')} في 7 أيام` : 'ما في وجبات. اضغط «أضف» تحت أي يوم.'} />
      {past.length > 0 && (
        <details className={x.past}>
          <summary>الأيام اللي فاتت</summary>
          <ul>{past.map((v) => ( <li key={v.d + v.m.id}><Link to={href('recipe', v.r.id)} go={() => go('recipe', v.r.id)}>{gDate(v.d, { weekday: 'long' })}، {v.m.label}: {v.r.name}</Link></li> ))}</ul>
        </details>
      )}
      <ol className={x.week}>
        {days.map((d, i) => (
          <li key={d} className={i === 0 ? x.today : ''}>
            <h2>{dayName(d, i)}<small>{gDate(d)}</small></h2>
            <div>
            {MEALS.map((m) => {
              const slot = plan[d]?.[m.id];
              const r = slot && recipeById.get(slot.recipe);
              if (!slot || !r)
                return (
                  <button key={m.id} type="button" className={x.addSlot} onClick={() => onAdd(d, m.id)}><Icon name="plus" size={16} /> أضف {m.label}</button>
                );
              return (
                <div key={m.id} className={`${x.slot} ${x[r.cat]}`}>
                  <Link to={href('recipe', r.id)} go={() => go('recipe', r.id)} className={x.slotLink}><span><small>{m.label}</small><strong>{r.name}</strong></span></Link>
                  <button type="button" className={x.iconBtn} onClick={() => onRemove(d, m.id)} aria-label={`أزل ${r.name} من ${m.label}`}><Icon name="trash" size={18} /></button>
                  <Stepper value={slot.serves} set={(n) => onServes(d, m.id, n)} label={`عدد أشخاص ${m.label}`} />
                </div>
              );
            })}
            </div>
          </li>
        ))}
      </ol>
      <Link to={href('shop')} go={() => go('shop')} className={x.primary}><Icon name="cart" size={18} /> قائمة المشتريات من الخطة</Link>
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
    if (!rid) return setError('اختر الطبخة.');
    run(() => onSave(d, m, { recipe: rid, serves: n }), 500);
  };
  return (
    <form className={x.form} onSubmit={submit} noValidate>
      <label className={x.field}><span>اليوم</span><select className={x.input} value={d} onChange={(e) => setD(e.target.value)}>{weekDays().map((v, i) => ( <option key={v} value={v}>{dayName(v, i)}، {gDate(v)}</option> ))}</select></label>
      <div className={x.mealPick} role="group" aria-label="الوجبة">{MEALS.map((v) => ( <button key={v.id} type="button" aria-pressed={m === v.id} onClick={() => setM(v.id)}>{v.label}</button> ))}</div>
      <label className={x.field}>
        <span>الطبخة</span>
        <select className={x.input} value={rid} aria-invalid={!!error} onChange={(e) => { setRid(e.target.value); setError(''); }} ><option value="">اختر من الوصفات</option>{allRecipes.map((r) => ( <option key={r.id} value={r.id}>{r.name}</option> ))}</select>
      </label>
      {error && (
        <p className={x.error} role="alert">{error}</p>
      )}
      <Stepper value={n} set={setN} label="عدد الأشخاص" />
      {current && <p className={x.warnNote}>بتنشال {current.name} من هالوجبة.</p>}
      <button type="submit" className={x.primary} disabled={pending}>{pending ? 'لحظة' : 'احفظ في الخطة'}</button>
    </form>
  );
}

/* ───────── shopping list ───────── */
interface Need {
  key: string;
  name: string;
  amount?: string;
  qty: number;
  from: string;
  aisle: Aisle;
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
  const planned: Need[] = [...sums].map(([k, v]) => ({ key: k, name: ING[k].name, amount: qtyLabel(v.qty, ING[k].unit), qty: v.qty, from: [...v.from].join('، '), aisle: ING[k].aisle }));
  const manual: Need[] = extra
    .filter((e) => !e.ing || !sums.has(e.ing))
    .map((e) => ({ key: e.ing ?? e.id, name: e.name, qty: 0, from: 'إضافة يدوية', aisle: e.ing ? ING[e.ing].aisle : 'other', extra: true }));
  return [...planned, ...manual];
}

const isGot = (n: Need, got: Got) => n.key in got && n.qty <= got[n.key] + 0.001;
const itemsLabel = (n: number) => arCount(n, 'غرض واحد', 'غرضين', 'أغراض', 'غرض');

function Shop({ needs, pantry, got, href, go, onCheck, onAdd, onDrop, onStock, onNeed, say }: { needs: Need[]; pantry: string[]; got: Got; href: Href; go: Go; onCheck: (n: Need) => void; onAdd: (name: string) => void; onDrop: (key: string) => void; onStock: () => void; onNeed: (key: string) => void; say: Say }) {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [pending, run] = usePending();
  const buy = needs.filter((n) => !pantry.includes(n.key));
  const have = needs.filter((n) => pantry.includes(n.key));
  const left = buy.filter((n) => !isGot(n, got));
  const done = buy.length - left.length;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const value = name.trim();
    if (value.length < 2) return setError('اكتب اسم الغرض بحرفين أو أكثر.');
    if (buy.some((n) => n.name === value)) return setError('الغرض موجود في القائمة.');
    run(() => {
      onAdd(value);
      setName('');
    }, 400);
  };
  const copy = () => {
    const blocks = AISLES.flatMap((a) => {
      const rows = left.filter((n) => n.aisle === a.id);
      return rows.length ? [[`${a.label}:`, ...rows.map((n) => (n.amount ? `- ${n.name}: ${n.amount}` : `- ${n.name}`))].join('\n')] : [];
    });
    const text = [`مشتريات ${gDate(todayIso(), { weekday: 'long', day: 'numeric', month: 'long' })}`, ...blocks].join('\n\n');
    const failed = () => say('ما انتسخت القائمة. اسمح بالنسخ من المتصفح.', 'err');
    if (!navigator.clipboard) return failed();
    navigator.clipboard.writeText(text).then(() => say(`انتسخت ${itemsLabel(left.length)}`), failed);
  };
  return (
    <div className={x.page}>
      <Head title="المشتريات" sub={buy.length ? `أخذت ${done} من ${buy.length}` : 'القائمة فاضية'} />
      <form className={x.addRow} onSubmit={submit} noValidate>
        <label className={x.field}><span className={x.sr}>غرض إضافي</span><input className={x.input} value={name} placeholder="أضف غرض، مثل مناديل" aria-invalid={!!error} onChange={(e) => { setName(e.target.value); setError(''); }} /></label>
        <button type="submit" className={x.primary} disabled={pending}>{pending ? 'لحظة' : 'أضف'}</button>
      </form>
      {error && (
        <p className={x.error} role="alert">{error}</p>
      )}
      <button type="button" className={`${x.btn} ${x.copy}`} onClick={copy} disabled={!left.length}>انسخ للواتساب</button>
      {!buy.length && (
        <Blank title="ما في شي للشراء" hint="أضف وجبات من «الخطة»، أو علّم الناقص من «مطبخي»." action={ <Link to={href('plan')} go={() => go('plan')} className={x.primary}>افتح الخطة</Link> } />
      )}
      {AISLES.map((g) => {
        const rows = buy.filter((n) => n.aisle === g.id);
        if (!rows.length) return null;
        return (
          <section key={g.id} className={x.panel}>
            <h2>{g.label}</h2>
            <ul className={x.checks}>
              {rows.map((n) => (
                <li key={n.key}>
                  <label><input type="checkbox" checked={isGot(n, got)} onChange={() => onCheck(n)} /><span><strong>{n.name}</strong><small>{n.from}</small></span>{n.amount && <b>{n.amount}</b>}</label>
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
        <button type="button" className={x.primary} onClick={onStock}><Icon name="check" size={18} /> انقل المشترى إلى مطبخي</button>
      )}
      {have.length > 0 && (
        <section className={x.haveNote}>
          <h2>موجود في مطبخك</h2>
          <ul>{have.map((n) => ( <li key={n.key}><span>{n.name}{n.amount && `: ${n.amount}`}</span><button type="button" className={x.btn} onClick={() => onNeed(n.key)} aria-label={`أحتاج ${n.name}`}>أحتاجه</button></li> ))}</ul>
        </section>
      )}
    </div>
  );
}

/* ───────── pantry ───────── */
function Pantry({ pantry, href, go, favs, onToggle, onClear, onMissing }: { pantry: string[]; href: Href; go: Go; favs: string[]; onToggle: (k: string) => void; onClear: () => void; onMissing: (keys: string[]) => void }) {
  const [q, setQ] = useState('');
  const term = q.trim();
  const keys = Object.keys(ING).filter((k) => !term || ING[k].name.includes(term));
  const ranked = allRecipes.map((r) => ({ r, miss: missingOf(r, pantry) }))
    .filter((v) => v.miss.length <= 3)
    .sort((a, b) => a.miss.length - b.miss.length);
  return (
    <div className={x.page}>
      <Head title="ماذا أطبخ؟" />
      <section className={x.panel}>
        <label className={x.search}><Icon name="search" /><span className={x.sr}>ابحث عن مكوّن</span><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث عن مكوّن" /></label>
        {!keys.length && (
          <Blank title="ما في مكوّن بهالاسم" action={ <button type="button" className={x.btn} onClick={() => setQ('')}>امسح البحث</button> } />
        )}
        {AISLES.map((a) => {
          const list = keys.filter((k) => ING[k].aisle === a.id);
          if (!list.length) return null;
          return (
            <div key={a.id} className={x.shelf}>
              <h2>{a.label}</h2>
              <div>{list.map((k) => { const on = pantry.includes(k); return ( <button key={k} type="button" aria-pressed={on} onClick={() => onToggle(k)}><i aria-hidden="true">{on && <Icon name="check" size={14} />}</i><span>{ING[k].name}</span></button> ); })}</div>
            </div>
          );
        })}
        <button type="button" className={x.danger} onClick={onClear} disabled={!pantry.length}>أفرغ المطبخ</button>
      </section>
      <h2 className={x.sectionTitle}>تقدر تطبخ</h2>
      {!ranked.length ? (
        <Blank title="ما في طبخة قريبة" hint="علّم اللي عندك. تطلع الطبخات اللي ناقصها 3 أغراض أو أقل." />
      ) : (
        <ul className={x.list}>
          {ranked.map(({ r, miss }) => (
            <li key={r.id} className={x.match}>
              <ul><RecipeCard r={r} href={href} go={go} fav={favs.includes(r.id)} note={miss.length ? `ينقصك: ${miss.map((k) => ING[k].name).join('، ')}` : 'المقادير كلها عندك'} /></ul>
              {miss.length > 0 && (
                <button type="button" className={x.btn} onClick={() => onMissing(miss)}><Icon name="cart" size={16} /> أضف الناقص للمشتريات</button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ───────── own recipe ───────── */
const UNIT_WORDS: [string, string[]][] = [
  [TBSP, ['ملعقة كبيرة', 'ملاعق كبيرة', 'ملعقتين كبيرتين']],
  [TSP, ['ملعقة صغيرة', 'ملاعق صغيرة', 'ملعقتين صغيرتين']],
  [CUP, ['كوب', 'أكواب', 'كوبين']],
  [PC, ['حبة', 'حبات', 'حبتين']],
  ['فص', ['فص', 'فصوص', 'فصين']],
  [G, ['جم', 'جرام', 'غرام']],
  [ML, ['مل']],
];
const lines = (v: string) => v.split('\n').map((l) => l.trim()).filter(Boolean);
const latin = (v: string) => v.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));

function parseItem(line: string) {
  const m = latin(line).match(/^(\d+(?:\.\d+)?)\s+(.+)$/);
  if (!m || !Number(m[1])) return null;
  let unit = PC;
  let name = m[2].trim();
  for (const [u, words] of UNIT_WORDS) {
    const w = words.find((v) => name.startsWith(`${v} `));
    if (w) {
      unit = u;
      name = name.slice(w.length).trim();
      break;
    }
  }
  return { qty: Number(m[1]), unit, name };
}

function RecipeForm({ onSave }: { onSave: (r: Recipe) => void }) {
  const [f, setF] = useState({ name: '', serves: '4', minutes: '30', items: '', steps: '' });
  const [error, setError] = useState('');
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => {
    setF({ ...f, [k]: e.target.value });
    setError('');
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const name = f.name.trim();
    const serves = Number(latin(f.serves));
    const minutes = Number(latin(f.minutes));
    const items = lines(f.items).map(parseItem);
    const steps = lines(f.steps);
    if (name.length < 2) return setError('اكتب اسم الطبخة.');
    if (!Number.isInteger(serves) || serves < 1 || serves > 12) return setError('عدد الأشخاص من 1 إلى 12.');
    if (!Number.isInteger(minutes) || minutes < 1) return setError('اكتب الوقت بالدقايق.');
    if (!items.length || items.some((v) => !v)) return setError('كل سطر مقادير يبدأ برقم، مثل: 2 كوب أرز');
    if (!steps.length) return setError('اكتب خطوة وحدة على الأقل.');
    const custom: Record<string, Ingredient> = {};
    const list = items.flatMap((v): [string, number][] => {
      if (!v) return [];
      const known = Object.keys(ING).find((k) => ING[k].unit === v.unit && (ING[k].name === v.name || ING[k].name.startsWith(`${v.name} `)));
      const key = known ?? `c:${v.name}:${v.unit}`;
      if (key.startsWith('c:')) custom[key] = ING[key] ?? ing(v.name, v.unit, 'other');
      return [[key, v.qty]];
    });
    onSave({
      id: `my-${uid()}`, name, cat: 'lunch', level: 'وصفتك', minutes, serves,
      intro: 'وصفة من مطبخك.', custom,
      items: [...list.reduce((sum, [k, q]) => sum.set(k, (sum.get(k) ?? 0) + q), new Map<string, number>())],
      steps: [...new Set(steps)].map((text) => {
        const m = latin(text).match(/(\d+)\s*(دقيقة|دقايق|دقائق)/);
        return m ? { text, minutes: Number(m[1]) } : { text };
      }),
    });
  };
  return (
    <form className={x.form} onSubmit={submit} noValidate>
      <label className={x.field}><span>اسم الطبخة</span><input className={x.input} value={f.name} onChange={set('name')} /></label>
      <label className={x.field}><span>تكفي كم شخص</span><input className={x.input} inputMode="numeric" value={f.serves} onChange={set('serves')} /></label>
      <label className={x.field}><span>الوقت بالدقايق</span><input className={x.input} inputMode="numeric" value={f.minutes} onChange={set('minutes')} /></label>
      <label className={x.field}><span>المقادير، كل غرض بسطر</span><textarea className={x.input} rows={4} value={f.items} onChange={set('items')} placeholder={'2 كوب أرز\n1 حبة بصل'} /></label>
      <label className={x.field}><span>الخطوات، كل خطوة بسطر</span><textarea className={x.input} rows={4} value={f.steps} onChange={set('steps')} placeholder="اسلق الأرز 10 دقائق" /></label>
      {error && <p className={x.error} role="alert">{error}</p>}
      <button type="submit" className={x.primary}>احفظ الوصفة</button>
    </form>
  );
}

/* ───────── app ───────── */
type Got = Record<string, number>;
const seedExtra: Extra[] = [
  { id: 'x-towels', name: 'مناديل مطبخ' },
  { id: 'x-coal', name: 'فحم' },
  { id: 'x-laban', name: 'لبن 2 لتر (للسحور إذا بقي)' },
];
const seedCooked = (): Record<string, Cooked> => ({
  kabsa: { count: 7, last: addDays(todayIso(), -6) },
  shakshuka: { count: 3, last: addDays(todayIso(), -12) },
  lentil: { count: 1, last: addDays(todayIso(), -40) },
});
type SheetState = { day?: string; meal?: Meal; recipe?: string; serves?: number } | null;

export default function Tabkha() {
  const { page, param, go, href } = useRoute<Page>('tabkha', PAGES, PAGES[0]);
  const [mine, setMine] = usePersisted<Recipe[]>('tabkha:mine', []);
  syncRecipes(mine);
  const [plan, setPlan] = usePersisted<Plan>('tabkha:plan2', seedPlan);
  useEffect(() => setPlan(rollPlan), [setPlan]);
  const [favs, setFavs] = usePersisted<string[]>('tabkha:favs', ['kabsa', 'hunayni']);
  const [pantry, setPantry] = usePersisted<string[]>('tabkha:pantry', ['salt', 'oil', 'onion', 'tomato', 'egg', 'garlic', 'cumin', 'bread', 'pepper']);
  const [got, setGot] = usePersisted<Got>('tabkha:got', { carrot: 1.5 });
  const [extra, setExtra] = usePersisted<Extra[]>('tabkha:items', seedExtra);
  const [cooked, setCooked] = usePersisted<Record<string, Cooked>>('tabkha:history', seedCooked);
  const [force, setForce] = usePersisted<string[]>('tabkha:force', []);
  const [steps, setSteps] = usePersisted<Record<string, number>>('tabkha:step', {});
  const [sheet, setSheet] = useState<SheetState>(null);
  const [confirm, setConfirm] = useState(false);
  const [adding, setAdding] = useState(false);
  const [undo, setUndo] = useState<{ text: string; run: () => void } | null>(null);
  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), 8000);
    return () => clearTimeout(t);
  }, [undo]);
  const [toast, say] = useToast();
  const [alarm] = useState(() => (label: string) => say(`انتهى المؤقت: ${label}`));
  const timers = useTimers(alarm);

  const recipe = page === 'recipe' || page === 'cook' ? recipeById.get(param) : undefined;
  const titles: Record<Page, string> = { home: 'الوصفات', recipe: recipe?.name ?? 'وصفة', cook: 'وضع الطبخ', plan: 'خطة الأسبوع', shop: 'المشتريات', pantry: 'ماذا أطبخ' };
  useTitle(`${titles[page]} | ${APP}`);

  const needs = needsOf(plan, extra);
  const stocked = pantry.filter((k) => !force.includes(k));
  const toBuy = needs.filter((n) => !stocked.includes(n.key) && !isGot(n, got)).length;
  const flipIn = (list: string[], key: string) => (list.includes(key) ? list.filter((v) => v !== key) : [...list, key]);
  const setSlot = (day: string, meal: Meal, slot: Slot | undefined) => setPlan((p) => ({ ...p, [day]: { ...p[day], [meal]: slot } }));

  const addMissing = (keys: string[], tell: Say) => {
    const fresh = keys.filter((k) => !needs.some((n) => n.key === k));
    if (!fresh.length) return tell('الأغراض في قائمتك من قبل.');
    setExtra((list) => [...list, ...fresh.map((k) => ({ id: uid(), name: ING[k].name, ing: k }))]);
    tell(`انضافت للمشتريات: ${fresh.map((k) => ING[k].name).join('، ')}`);
  };

  const stock = () => {
    const bought = needs.filter((n) => !stocked.includes(n.key) && isGot(n, got)).map((n) => n.key);
    setPantry((list) => [...new Set([...list, ...bought.filter((k) => k in ING)])]);
    setForce((list) => list.filter((k) => !bought.includes(k)));
    setExtra((list) => list.filter((e) => !bought.includes(e.ing ?? e.id)));
    setGot({});
    say('انتقلت المشتريات إلى مطبخك.');
  };

  useStartBlank(() => {
    // the visitor's recipes, their slots and favourites, and the items they added stay
    const own = new Set(mine.map((r) => r.id));
    setPlan((p) => Object.fromEntries(Object.entries(p).map(([day, slots]) => [day, Object.fromEntries(Object.entries(slots).filter(([, s]) => own.has(s.recipe)))])));
    setFavs((list) => list.filter((id) => own.has(id)));
    setPantry([]);
    setExtra((list) => list.filter((e) => !seedExtra.some((s) => s.id === e.id)));
    setCooked((history) => Object.fromEntries(Object.entries(history).filter(([id]) => own.has(id))));
    setGot({});
    setForce([]);
    setSheet(null);
    setConfirm(false);
    setUndo(null);
    go('home');
  });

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
        pantry={stocked}
        cooked={cooked[recipe.id]}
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
          const count = (cooked[recipe.id]?.count ?? 0) + 1;
          setCooked((m) => ({ ...m, [recipe.id]: { count, last: todayIso() } }));
          setSteps((m) => ({ ...m, [recipe.id]: 0 }));
          say(`انحسبت. طبختها ${timesLabel(count)}`);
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
          setSlot(day, meal, undefined);
          setUndo({ text: 'انشالت الوجبة من الخطة.', run: () => setSlot(day, meal, slot) });
        }}
      />
    );
  else if (page === 'shop')
    body = (
      <Shop
        needs={needs}
        pantry={stocked}
        got={got}
        href={href}
        go={go}
        say={say}
        onCheck={(n) =>
          setGot((m) => {
            const next = { ...m };
            if (isGot(n, m)) delete next[n.key];
            else next[n.key] = n.qty;
            return next;
          })
        }
        onNeed={(k) => setForce((list) => [...list, k])}
        onAdd={(name) => {
          setExtra((list) => [...list, { id: `x-${uid()}`, name }]);
          say(`انضاف ${name} للقائمة.`);
        }}
        onDrop={(k) => {
          const before = extra;
          setExtra((list) => list.filter((e) => (e.ing ?? e.id) !== k));
          setUndo({ text: 'انحذف الغرض.', run: () => setExtra(before) });
        }}
        onStock={stock}
      />
    );
  else if (page === 'pantry')
    body = (
      <Pantry
        pantry={pantry}
        href={href}
        go={go}
        favs={favs}
        onToggle={(k) => {
          setPantry((list) => flipIn(list, k));
          setForce((list) => list.filter((v) => v !== k));
        }}
        onClear={() => setConfirm(true)}
        onMissing={(keys) => addMissing(keys, say)}
      />
    );
  else body = <Home href={href} go={go} favs={favs} plan={plan} onNew={() => setAdding(true)} />;

  const tab: Page = page === 'recipe' || page === 'cook' ? 'home' : page;

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}:${param}`}
      aside={
        <div className={x.brand}><p>{APP}</p><span>دفتر وصفات البيت وخطة الأسبوع</span></div>
      }
      tabs={
        <>
          <TimerTray timers={timers} open={(id) => go('cook', id)} />
          {page !== 'cook' && <Tabs current={tab} href={href} go={go} toBuy={toBuy} />}
        </>
      }
      overlay={
        <>
          {sheet && (
            <Sheet title="إضافة إلى خطة الأسبوع" onClose={() => setSheet(null)}>
              <AddSheet {...sheet} plan={plan} onSave={(day, meal, slot) => { setSlot(day, meal, slot); setSheet(null); say('انحفظت الوجبة.'); }} />
            </Sheet>
          )}
          {adding && (
            <Sheet title="أضف وصفتك" onClose={() => setAdding(false)}>
              <RecipeForm onSave={(r) => { setMine((list) => [...list, r]); setAdding(false); say('انحفظت الوصفة.'); go('recipe', r.id); }} />
            </Sheet>
          )}
          {confirm && (
            <Dialog title="تفرّغ المطبخ؟" onClose={() => setConfirm(false)}>
              <p className={x.dialogText}>تنشال علامة التوفر عن كل المكوّنات.</p>
              <div className={x.row}>
                <button
                  type="button"
                  className={x.danger}
                  onClick={() => {
                    const before = pantry;
                    setPantry([]);
                    setConfirm(false);
                    setUndo({ text: 'فرغ المطبخ.', run: () => setPantry(before) });
                  }}
                >
                  فرّغه
                </button>
                <button type="button" className={x.btn} onClick={() => setConfirm(false)}>إلغاء</button>
              </div>
            </Dialog>
          )}
          {undo && (
            <div className={x.undo} role="status"><span>{undo.text}</span><button type="button" className={x.btn} onClick={() => { undo.run(); setUndo(null); }}><Icon name="refresh" size={16} /> تراجع</button></div>
          )}
          <Toast toast={toast} />
        </>
      }
    >
      {body}
    </PhoneStage>
  );
}
