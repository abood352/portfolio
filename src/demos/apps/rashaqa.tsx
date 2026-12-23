import '@fontsource/cairo/400.css';
import '@fontsource/cairo/600.css';
import '@fontsource/cairo/700.css';
import '@fontsource/el-messiri/700.css';
import { useState, type FormEvent } from 'react';
import x from './rashaqa.module.css';
import { Empty, PhoneStage, Sheet, TabBar, arCount, gDate, sar, usePending } from '../gulf';
import { Icon } from '../icons';
import { addDays, daysBetween, fmt, todayIso, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Dialog, Link, Toast, s } from '../ui';

const PAGES = ['today', 'menu', 'meal', 'days', 'plan'] as const;
type Page = (typeof PAGES)[number];
type Notify = (text: string, tone?: 'ok' | 'err') => void;
type Href = (p: Page, param?: string) => string;
type Go = (p: Page, param?: string) => void;

/* ───────── macros ───────── */
type Macro = 'protein' | 'carbs' | 'fat';
type Grams = Record<Macro, number>;

const MACROS: { id: Macro; label: string; color: string; kcal: number }[] = [
  { id: 'protein', label: 'بروتين', color: '#ff7043', kcal: 4 },
  { id: 'carbs', label: 'كربوهيدرات', color: '#f2b134', kcal: 4 },
  { id: 'fat', label: 'دهون', color: '#558b2f', kcal: 9 },
];

const ZERO: Grams = { protein: 0, carbs: 0, fat: 0 };
const kcalOf = (g: Grams) => MACROS.reduce((a, m) => a + g[m.id] * m.kcal, 0);
const addGrams = (a: Grams, b: Grams): Grams => ({ protein: a.protein + b.protein, carbs: a.carbs + b.carbs, fat: a.fat + b.fat });

/* ───────── plan ───────── */
type Goal = 'lose' | 'keep' | 'build';
type Activity = 'low' | 'mid' | 'high';
interface Plan {
  goal: Goal;
  weight: number;
  activity: Activity;
  kcal: number;
  meals: 2 | 3 | 4;
}

const GOALS: { id: Goal; label: string; hint: string; share: Grams; shift: number }[] = [
  { id: 'lose', label: 'إنقاص الوزن', hint: 'سعرات أقل وبروتين أعلى', share: { protein: 0.35, carbs: 0.35, fat: 0.3 }, shift: -350 },
  { id: 'keep', label: 'المحافظة', hint: 'توزيع متوازن', share: { protein: 0.27, carbs: 0.45, fat: 0.28 }, shift: 0 },
  { id: 'build', label: 'بناء العضل', hint: 'طاقة إضافية للتمرين', share: { protein: 0.32, carbs: 0.45, fat: 0.23 }, shift: 250 },
];
const ACTIVITIES: { id: Activity; label: string; factor: number }[] = [
  { id: 'low', label: 'خفيف', factor: 26 },
  { id: 'mid', label: 'متوسط', factor: 30 },
  { id: 'high', label: 'مرتفع', factor: 34 },
];
const TIERS = [1200, 1500, 1800, 2200, 2600];
const DURATIONS = [
  { weeks: 2, off: 0, bonus: 3 },
  { weeks: 4, off: 0.08, bonus: 7 },
  { weeks: 8, off: 0.15, bonus: 16 },
];
const PER_MEAL: Record<Plan['meals'], number> = { 2: 29, 3: 27, 4: 24 };

const goalOf = (id: Goal) => GOALS.find((g) => g.id === id) ?? GOALS[0];
const suggestKcal = (p: Pick<Plan, 'goal' | 'weight' | 'activity'>) => {
  const raw = p.weight * (ACTIVITIES.find((a) => a.id === p.activity)?.factor ?? 30) + goalOf(p.goal).shift;
  return TIERS.reduce((best, t) => (Math.abs(t - raw) < Math.abs(best - raw) ? t : best), TIERS[0]);
};
const targetsOf = (p: Plan): Grams => {
  const share = goalOf(p.goal).share;
  return {
    protein: Math.round((p.kcal * share.protein) / 4),
    carbs: Math.round((p.kcal * share.carbs) / 4),
    fat: Math.round((p.kcal * share.fat) / 9),
  };
};
const dayPrice = (p: Plan) => PER_MEAL[p.meals] * p.meals + (p.kcal >= 2200 ? 8 : 0);

/* ───────── menu ───────── */
type Slot = 'breakfast' | 'lunch' | 'dinner' | 'snack';
type TagId = 'veg' | 'protein' | 'dairyfree';
interface Meal {
  id: string;
  slot: Slot;
  name: string;
  items: string[];
  g: Grams;
  tags: TagId[];
}

const SLOT_LABEL: Record<Slot, string> = { breakfast: 'الفطور', lunch: 'الغداء', dinner: 'العشاء', snack: 'وجبة خفيفة' };
const SLOTS: Record<Plan['meals'], Slot[]> = {
  2: ['lunch', 'dinner'],
  3: ['breakfast', 'lunch', 'dinner'],
  4: ['breakfast', 'lunch', 'snack', 'dinner'],
};
const TAGS: { id: TagId; label: string }[] = [
  { id: 'protein', label: 'عالي البروتين' },
  { id: 'veg', label: 'نباتي' },
  { id: 'dairyfree', label: 'بلا ألبان' },
];

const m = (id: string, slot: Slot, name: string, protein: number, carbs: number, fat: number, tags: TagId[], items: string): Meal => ({
  id,
  slot,
  name,
  g: { protein, carbs, fat },
  tags,
  items: items.split('، '),
});

const MEALS: Meal[] = [
  m('shakshuka', 'breakfast', 'شكشوكة بالفلفل المشوي', 24, 28, 19, [], 'بيض، طماطم، فلفل مشوي، خبز بر، زيت زيتون'),
  m('oats', 'breakfast', 'شوفان بالتمر واللوز', 16, 58, 13, ['veg'], 'شوفان، حليب، تمر، لوز محمص، قرفة'),
  m('omelet', 'breakfast', 'أومليت بياض بالسبانخ', 34, 18, 11, ['protein'], 'بياض بيض، سبانخ، جبن قليل الدسم، خبز بر'),
  m('foul', 'breakfast', 'فول بالليمون والخضار', 19, 45, 12, ['veg', 'dairyfree'], 'فول، طماطم، بقدونس، ليمون، زيت زيتون'),
  m('kabsa', 'lunch', 'كبسة دجاج بأرز أسمر', 46, 62, 15, ['protein', 'dairyfree'], 'صدر دجاج، أرز أسمر، طماطم، بهارات كبسة، سلطة'),
  m('salmon', 'lunch', 'سلمون مشوي مع فريكة', 40, 44, 22, ['protein', 'dairyfree'], 'سلمون، فريكة، بروكلي، ليمون'),
  m('lentil', 'lunch', 'مجدرة عدس بالسلطة', 23, 70, 14, ['veg', 'dairyfree'], 'عدس، برغل، بصل مكرمل، سلطة خيار وطماطم'),
  m('kofta', 'lunch', 'كفتة لحم بالبطاطس', 38, 48, 24, [], 'لحم قليل الدهن، بطاطس مشوية، طحينة، بقدونس'),
  m('soup', 'dinner', 'شوربة عدس وخبز محمص', 20, 46, 9, ['veg', 'dairyfree'], 'عدس أحمر، جزر، كمون، خبز بر'),
  m('tawook', 'dinner', 'شيش طاووق مع تبولة', 42, 30, 14, ['protein'], 'دجاج متبل بالزبادي، تبولة، ثوم'),
  m('tuna', 'dinner', 'سلطة تونة وحمص', 36, 34, 17, ['protein', 'dairyfree'], 'تونة، حمص حب، خس، زيتون'),
  m('halloumi', 'dinner', 'حلوم مشوي وكينوا', 26, 40, 23, ['veg'], 'حلوم، كينوا، رمان، جرجير'),
  m('labneh', 'snack', 'لبنة بالخيار وزعتر', 12, 11, 9, ['veg'], 'لبنة، خيار، زعتر، زيت زيتون'),
  m('fruit', 'snack', 'فواكه الموسم ومكسرات', 5, 28, 9, ['veg', 'dairyfree'], 'تفاح، عنب، جوز، كاجو'),
  m('yogurt', 'snack', 'زبادي يوناني بالتوت', 19, 20, 4, ['veg', 'protein'], 'زبادي يوناني، توت، عسل'),
];
const MEAL = new Map(MEALS.map((x2) => [x2.id, x2]));

/** portions scale with the calorie tier (recipes are written for 1800) */
const scaled = (g: Grams, plan: Plan): Grams => {
  const k = (plan.kcal / 1800) * (plan.meals === 2 ? 1.3 : plan.meals === 4 ? 0.88 : 1.02);
  return { protein: Math.round(g.protein * k), carbs: Math.round(g.carbs * k), fat: Math.round(g.fat * k) };
};

type Picks = Record<string, Partial<Record<Slot, string>>>;

/** the chef's default for a slot: rotates with the calendar day */
function chefPick(iso: string, slot: Slot) {
  const pool = MEALS.filter((x2) => x2.slot === slot);
  const n = Math.round(new Date(`${iso}T00:00:00Z`).getTime() / 86_400_000);
  return pool[n % pool.length].id;
}
const dayMeals = (iso: string, plan: Plan, picks: Picks) =>
  SLOTS[plan.meals].map((slot) => ({ slot, meal: MEAL.get(picks[iso]?.[slot] ?? chefPick(iso, slot)) ?? MEALS[0], own: !!picks[iso]?.[slot] }));
const dayGrams = (iso: string, plan: Plan, picks: Picks) => dayMeals(iso, plan, picks).reduce((a, d) => addGrams(a, scaled(d.meal.g, plan)), ZERO);

/* ───────── calendar & subscription ───────── */
type Mark = 'frozen' | 'skipped';
interface Sub {
  start: string;
  baseEnd: string;
  marks: Record<string, Mark>;
  freezeTotal: number;
  creditUsed: number;
  auto: boolean;
  history: { id: string; date: string; weeks: number; total: number }[];
}

const isFriday = (iso: string) => new Date(`${iso}T00:00:00`).getDay() === 5;
function addDeliveryDays(iso: string, n: number) {
  let d = iso;
  for (let left = n; left > 0; ) {
    d = addDays(d, 1);
    if (!isFriday(d)) left--;
  }
  return d;
}
const countMarks = (sub: Sub, mark: Mark) => Object.values(sub.marks).filter((v) => v === mark).length;
const endOf = (sub: Sub) => addDeliveryDays(sub.baseEnd, countMarks(sub, 'frozen'));
/** kitchen cut-off: today and tomorrow are already being prepared */
const isLocked = (iso: string) => daysBetween(todayIso(), iso) < 2;
type DayState = 'deliver' | 'frozen' | 'skipped' | 'rest' | 'outside';
function stateOf(iso: string, sub: Sub): DayState {
  if (iso < sub.start || iso > endOf(sub)) return 'outside';
  if (isFriday(iso)) return 'rest';
  return sub.marks[iso] ?? 'deliver';
}
const STATE_LABEL: Record<DayState, string> = { deliver: 'توصيل', frozen: 'مجمّد', skipped: 'متخطى', rest: 'راحة', outside: 'خارج الاشتراك' };

const nextDays = (n: number) => Array.from({ length: n }, (_, i) => addDays(todayIso(), i)).filter((d) => !isFriday(d));
const weekday = (iso: string) => gDate(iso, { weekday: 'short' });
const dayNum = (iso: string) => String(Number(iso.slice(8)));

const WINDOWS = [
  { id: 'dawn', label: 'من 5 إلى 7 صباحاً' },
  { id: 'morning', label: 'من 7 إلى 9 صباحاً' },
  { id: 'evening', label: 'من 6 إلى 8 مساءً' },
];
interface Delivery {
  window: string;
  district: string;
  street: string;
  phone: string;
}

const SEED_PLAN: Plan = { goal: 'lose', weight: 72, activity: 'mid', kcal: 1800, meals: 3 };
const SEED_DELIVERY: Delivery = { window: 'morning', district: 'حي الياسمين', street: 'شارع 14، مبنى 7، الدور الثاني', phone: '0551234890' };
function seedSub(): Sub {
  const t = todayIso();
  let marked = addDays(t, 5);
  if (isFriday(marked)) marked = addDays(marked, 1);
  return {
    start: addDays(t, -10),
    baseEnd: addDays(t, 19),
    marks: { [marked]: 'skipped' },
    freezeTotal: 10,
    creditUsed: 0,
    auto: true,
    history: [{ id: 'r1', date: addDays(t, -10), weeks: 4, total: 2058 }],
  };
}

/* ───────── plate (signature) ───────── */
const polar = (a: number, r: number) => {
  const rad = ((a - 90) * Math.PI) / 180;
  return `${(100 + r * Math.cos(rad)).toFixed(2)} ${(100 + r * Math.sin(rad)).toFixed(2)}`;
};
const sector = (a0: number, a1: number, r: number) => `M100 100 L${polar(a0, r)} A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${polar(a1, r)} Z`;

/** A plate seen from above: each sector is sized by the macro's share of calories and fills as food lands on it. */
function Plate({ got, target, kcal, caption }: { got: Grams; target: Grams; kcal: number; caption: string }) {
  const total = kcalOf(target) || 1;
  let angle = 0;
  const parts = MACROS.map((mc) => {
    const a0 = angle;
    angle += ((target[mc.id] * mc.kcal) / total) * 360;
    return { ...mc, a0, a1: angle, k: Math.min(1, Math.sqrt(got[mc.id] / (target[mc.id] || 1))) };
  });
  const gotKcal = kcalOf(got);
  const ratio = Math.min(1, gotKcal / (kcal || 1));
  const rim = 2 * Math.PI * 89;
  const label = `${caption}: ${fmt(gotKcal)} من ${fmt(kcal)} سعرة. ${MACROS.map((mc) => `${mc.label} ${got[mc.id]} من ${target[mc.id]} غرام`).join('، ')}`;
  return (
    <figure className={x.plate}>
      <svg viewBox="0 0 200 200" role="img" aria-label={label}>
        <circle cx="100" cy="100" r="98" className={x.plateRim} />
        <circle cx="100" cy="100" r="89" className={x.rimTrack} />
        <circle cx="100" cy="100" r="89" className={x.rimFill} strokeDasharray={`${rim * ratio} ${rim}`} transform="rotate(-90 100 100)" />
        {parts.map((p) => (
          <g key={p.id}>
            <path d={sector(p.a0, p.a1, 78)} fill={p.color} opacity="0.14" />
            <path d={sector(p.a0, p.a1, 78)} fill={p.color} className={x.food} style={{ transform: `scale(${p.k})` }} />
          </g>
        ))}
        {parts.map((p) => (
          <line key={p.id} x1="100" y1="100" x2={polar(p.a0, 79).split(' ')[0]} y2={polar(p.a0, 79).split(' ')[1]} className={x.divider} />
        ))}
        <circle cx="100" cy="100" r="34" className={x.plateHub} />
        <text x="100" y="98" className={x.hubNum}>{fmt(gotKcal)}</text>
        <text x="100" y="111" className={x.hubSub} direction="rtl">من {fmt(kcal)}</text>
        <text x="100" y="122" className={x.hubSub} direction="rtl">سعرة</text>
      </svg>
      <figcaption>
        {MACROS.map((mc) => (
          <span key={mc.id}>
            <i style={{ background: mc.color }} aria-hidden="true" />
            <b>{mc.label}</b>
            <span><span className={s.num}>{got[mc.id]}</span> / <span className={s.num}>{target[mc.id]}</span> غ</span>
          </span>
        ))}
      </figcaption>
    </figure>
  );
}

/** three concentric rings: protein outside, carbs, fat inside */
function Rings({ got, target }: { got: Grams; target: Grams }) {
  return (
    <svg viewBox="0 0 40 40" className={x.rings} aria-hidden="true">
      {MACROS.map((mc, i) => {
        const r = 17 - i * 5;
        const c = 2 * Math.PI * r;
        return (
          <g key={mc.id} transform="rotate(-90 20 20)">
            <circle cx="20" cy="20" r={r} stroke={mc.color} strokeOpacity="0.2" />
            <circle cx="20" cy="20" r={r} stroke={mc.color} strokeDasharray={`${c * Math.min(1, got[mc.id] / (target[mc.id] || 1))} ${c}`} />
          </g>
        );
      })}
    </svg>
  );
}

const MacroLine = ({ g }: { g: Grams }) => (
  <span className={x.macroLine}>
    <span><span className={s.num}>{fmt(kcalOf(g))}</span> سعرة</span>
    {MACROS.map((mc) => (
      <span key={mc.id}>
        <i style={{ background: mc.color }} aria-hidden="true" />
        {mc.label} <span className={s.num}>{g[mc.id]}</span>
      </span>
    ))}
  </span>
);

interface Shared {
  plan: Plan;
  sub: Sub;
  picks: Picks;
  delivery: Delivery;
  href: Href;
  go: Go;
  notify: Notify;
}

/* ───────── today ───────── */
function Today({ plan, sub, picks, delivery, href, go, eaten, toggle }: Shared & { eaten: string[]; toggle: (key: string) => void }) {
  const today = todayIso();
  const state = stateOf(today, sub);
  const meals = dayMeals(today, plan, picks);
  const got = meals.reduce((a, d) => (eaten.includes(`${today}|${d.slot}`) ? addGrams(a, scaled(d.meal.g, plan)) : a), ZERO);
  const next = nextDays(20).find((d) => d > today && stateOf(d, sub) === 'deliver');
  const left = nextDays(90).filter((d) => d >= today && stateOf(d, sub) === 'deliver').length;
  const win = WINDOWS.find((w) => w.id === delivery.window)?.label;
  return (
    <div className={x.page}>
      <header className={x.head}>
        <div>
          <h1>طبقك اليوم</h1>
          <p>{gDate(today, { weekday: 'long', day: 'numeric', month: 'long' })}، هدفك {goalOf(plan.goal).label}</p>
        </div>
        <Link to={href('plan')} go={() => go('plan')} className={x.pill}>{arCount(left, 'يوم واحد', 'يومان', 'أيام', 'يوماً')} متبقية</Link>
      </header>

      {state === 'deliver' ? (
        <>
          <Plate got={got} target={targetsOf(plan)} kcal={plan.kcal} caption="ما أكلته اليوم" />
          <p className={x.hint}>علّم الوجبة بعد أكلها فيمتلئ الطبق.</p>
          <ul className={x.list}>
            {meals.map((d) => {
              const key = `${today}|${d.slot}`;
              const done = eaten.includes(key);
              return (
                <li key={d.slot} className={`${x.row} ${done ? x.rowDone : ''}`}>
                  <Link to={href('meal', d.meal.id)} go={() => go('meal', d.meal.id)} className={x.rowMain}>
                    <small>{SLOT_LABEL[d.slot]}</small>
                    <b>{d.meal.name}</b>
                    <MacroLine g={scaled(d.meal.g, plan)} />
                  </Link>
                  <button type="button" className={x.check} aria-pressed={done} onClick={() => toggle(key)} aria-label={`أكلت ${d.meal.name}`}><Icon name="check" /></button>
                </li>
              );
            })}
          </ul>
          <section className={x.card}>
            <h2>التوصيل</h2>
            <p><Icon name="truck" size={18} /> وصلت وجباتك إلى {delivery.district} ضمن النافذة {win}.</p>
          </section>
        </>
      ) : (
        <Empty
          icon={state === 'frozen' ? 'pause' : 'leaf'}
          title={state === 'rest' ? 'الجمعة يوم راحة للمطبخ' : state === 'outside' ? 'انتهى اشتراكك' : `اليوم ${STATE_LABEL[state]}`}
          hint={next ? `التوصيلة القادمة ${gDate(next, { weekday: 'long', day: 'numeric', month: 'long' })}، ${win}.` : 'جدّد اشتراكك لتعود الوجبات.'}
          action={
            next ? (
              <Link to={href('menu', next)} go={() => go('menu', next)} className={`${s.btn} ${s.btnPrimary}`}>اختر وجبات ذلك اليوم</Link>
            ) : (
              <Link to={href('plan')} go={() => go('plan')} className={`${s.btn} ${s.btnPrimary}`}>جدّد الاشتراك</Link>
            )
          }
        />
      )}
    </div>
  );
}

/* ───────── weekly menu ───────── */
function Menu({ param, plan, sub, picks, setPicks, href, go, notify }: Shared & { param: string; setPicks: (p: Picks) => void }) {
  const week = nextDays(10)
    .filter((d) => !isLocked(d))
    .slice(0, 6);
  const [tag, setTag] = useState<TagId | null>(null);
  const [undo, setUndo] = useState<Picks | null>(null);
  const day = param || week.find((d) => stateOf(d, sub) === 'deliver') || week[0];
  const targets = targetsOf(plan);

  if (!week.includes(day))
    return (
      <div className={x.page}>
        <h1>قائمة الأسبوع</h1>
        <Empty
          icon="calendar"
          title="هذا اليوم غير متاح للاختيار"
          hint="يغلق المطبخ اختيارات اليوم والغد، والجمعة بلا توصيل."
          action={
            <Link to={href('menu')} go={() => go('menu')} className={`${s.btn} ${s.btnPrimary}`}>عرض الأيام المتاحة</Link>
          }
        />
      </div>
    );

  const state = stateOf(day, sub);
  const pick = (slot: Slot, id: string) => {
    setUndo(null);
    setPicks({ ...picks, [day]: { ...picks[day], [slot]: id } });
  };
  const copy = () => {
    const chosen = Object.fromEntries(dayMeals(day, plan, picks).map((d) => [d.slot, d.meal.id]));
    const next = { ...picks };
    const targetsDays = week.filter((d) => d !== day && stateOf(d, sub) === 'deliver');
    for (const d of targetsDays) next[d] = { ...chosen };
    setUndo(picks);
    setPicks(next);
    notify(`نُسخت الاختيارات إلى ${arCount(targetsDays.length, 'يوم واحد', 'يومين', 'أيام', 'يوماً')}`);
  };

  return (
    <div className={x.page}>
      <header className={x.head}>
        <div>
          <h1>قائمة الأسبوع</h1>
          <p>اختر وجباتك قبل يومين من التوصيل. ما لا تختاره يختاره الشيف.</p>
        </div>
      </header>
      <ul className={x.week}>
        {week.map((d) => {
          const st = stateOf(d, sub);
          return (
            <li key={d}>
              <Link to={href('menu', d)} go={() => go('menu', d)} current={d === day} className={x.weekDay}>
                <small>{weekday(d)}</small>
                <Rings got={st === 'deliver' ? dayGrams(d, plan, picks) : ZERO} target={targets} />
                <b className={s.num}>{dayNum(d)}</b>
                <span className={x.srOnly}>{STATE_LABEL[st]}</span>
              </Link>
            </li>
          );
        })}
      </ul>

      {state !== 'deliver' ? (
        <Empty
          icon="pause"
          title={state === 'outside' ? 'هذا اليوم خارج اشتراكك' : `هذا اليوم ${STATE_LABEL[state]}`}
          hint="لا وجبات للاختيار. يمكنك تغيير حالته من التقويم."
          action={
            <Link to={href('days')} go={() => go('days')} className={s.btn}>فتح التقويم</Link>
          }
        />
      ) : (
        <>
          <section className={x.card} aria-label="مجموع اليوم">
            <div className={s.spread}>
              <h2>{gDate(day, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
              <span className={x.pill}><span className={s.num}>{Math.round((kcalOf(dayGrams(day, plan, picks)) / plan.kcal) * 100)}%</span> من هدفك</span>
            </div>
            <MacroLine g={dayGrams(day, plan, picks)} />
          </section>
          <div className={x.chips} role="group" aria-label="تصفية الوجبات">
            {TAGS.map((t) => (
              <button key={t.id} type="button" aria-pressed={tag === t.id} onClick={() => setTag(tag === t.id ? null : t.id)}>{t.label}</button>
            ))}
          </div>
          {dayMeals(day, plan, picks).map((d) => {
            const options = MEALS.filter((o) => o.slot === d.slot && (!tag || o.tags.includes(tag)));
            return (
              <section key={d.slot} className={x.slot}>
                <h2>{SLOT_LABEL[d.slot]}</h2>
                <p className={x.hint}>{d.own ? 'اختيارك' : 'اختيار الشيف'}: {d.meal.name}</p>
                {options.length === 0 ? (
                  <Empty
                    icon="search"
                    title="لا وجبة تطابق التصفية"
                    action={
                      <button type="button" className={s.btn} onClick={() => setTag(null)}>مسح التصفية</button>
                    }
                  />
                ) : (
                  <ul className={x.options}>
                    {options.map((o) => (
                      <li key={o.id} className={o.id === d.meal.id ? x.picked : ''}>
                        <button type="button" aria-pressed={o.id === d.meal.id} onClick={() => pick(d.slot, o.id)}>
                          <b>{o.name}</b>
                          <MacroLine g={scaled(o.g, plan)} />
                          <span className={x.pickState}>
                            {o.id === d.meal.id && <Icon name="check" size={16} />}
                            {o.id === d.meal.id ? 'في طبقك' : 'أضف'}
                          </span>
                        </button>
                        <Link to={href('meal', o.id)} go={() => go('meal', o.id)} className={x.more}>المكونات</Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
          <div className={x.actions}>
            <button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={copy}>انسخ اختيارات اليوم لبقية الأسبوع</button>
            {undo && (
              <button
                type="button"
                className={s.btn}
                onClick={() => {
                  setPicks(undo);
                  setUndo(null);
                  notify('أعيدت الاختيارات السابقة');
                }}
              >
                تراجع عن النسخ
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/* ───────── meal detail ───────── */
function MealPage({ param, plan, sub, picks, setPicks, href, go, notify, liked, toggleLike }: Shared & { param: string; setPicks: (p: Picks) => void; liked: string[]; toggleLike: (id: string) => void }) {
  const meal = MEAL.get(param);
  const days = nextDays(10)
    .filter((d) => !isLocked(d) && stateOf(d, sub) === 'deliver')
    .slice(0, 5);
  const back = (
    <Link to={href('menu')} go={() => go('menu')} className={x.back}><Icon name="chevR" size={18} /> القائمة</Link>
  );
  if (!meal)
    return (
      <div className={x.page}>
        <h1>الوجبة غير موجودة</h1>
        <Empty icon="search" title="ربما أزيلت من قائمة هذا الموسم" action={back} />
      </div>
    );
  const g = scaled(meal.g, plan);
  const inPlan = SLOTS[plan.meals].includes(meal.slot);
  const fav = liked.includes(meal.id);
  return (
    <div className={x.page}>
      {back}
      <header className={x.head}>
        <div>
          <h1>{meal.name}</h1>
          <p>
            {SLOT_LABEL[meal.slot]}
            {meal.tags.length > 0 && `، ${TAGS.filter((t) => meal.tags.includes(t.id)).map((t) => t.label).join('، ')}`}
          </p>
        </div>
        <button type="button" className={x.check} aria-pressed={fav} aria-label="أضف للمفضلة" onClick={() => toggleLike(meal.id)}><Icon name="heart" /></button>
      </header>
      <Plate got={g} target={targetsOf(plan)} kcal={plan.kcal} caption="حصة هذه الوجبة من يومك" />
      <p className={x.hint}>الأرقام تقديرية لحصة خطتك ({fmt(plan.kcal)} سعرة) وليست نصيحة طبية.</p>
      <section className={x.card}>
        <h2>المكونات</h2>
        <ul className={x.ingredients}>
          {meal.items.map((i) => (
            <li key={i}>{i}</li>
          ))}
        </ul>
      </section>
      <section className={x.card}>
        <h2>ضعها في يوم قادم</h2>
        {!inPlan ? (
          <p>خطتك الحالية لا تشمل {SLOT_LABEL[meal.slot]}. زد عدد الوجبات من صفحة خطتي.</p>
        ) : days.length === 0 ? (
          <p>لا أيام متاحة للاختيار. راجع التقويم أو جدّد الاشتراك.</p>
        ) : (
          <div className={x.chips}>
            {days.map((d) => {
              const on = dayMeals(d, plan, picks).some((p) => p.meal.id === meal.id);
              return (
                <button
                  key={d}
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    setPicks({ ...picks, [d]: { ...picks[d], [meal.slot]: meal.id } });
                    notify(`أضيفت إلى ${weekday(d)} ${dayNum(d)}`);
                  }}
                >
                  {on && <Icon name="check" size={14} />}
                  {weekday(d)} <span className={s.num}>{dayNum(d)}</span>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

/* ───────── calendar ───────── */
const GLYPH: Partial<Record<DayState, 'check' | 'pause' | 'minus'>> = { deliver: 'check', frozen: 'pause', skipped: 'minus' };

function Days({ sub, delivery, open, save, notify }: Shared & { open: (iso: string) => void; save: (d: Delivery) => void }) {
  const today = todayIso();
  const first = addDays(today, -new Date(`${today}T00:00:00`).getDay());
  const grid = Array.from({ length: 35 }, (_, i) => addDays(first, i));
  const [form, setForm] = useState(delivery);
  const [errors, setErrors] = useState<Partial<Record<keyof Delivery, string>>>({});
  const [pending, run] = usePending();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const err: typeof errors = {};
    if (form.district.trim().length < 3) err.district = 'اكتب اسم الحي.';
    if (form.street.trim().length < 5) err.street = 'اكتب الشارع ورقم المبنى.';
    if (!/^05\d{8}$/.test(form.phone)) err.phone = 'رقم الجوال 10 أرقام ويبدأ بـ 05.';
    setErrors(err);
    if (Object.keys(err).length) return;
    run(() => {
      save(form);
      notify('حُفظ موعد وعنوان التوصيل');
    });
  };
  const field = (key: 'district' | 'street' | 'phone', label: string) => (
    <label className={s.field}>
      <span>{label}</span>
      <input
        className={`${s.input} ${x.input}`}
        value={form[key]}
        inputMode={key === 'phone' ? 'tel' : undefined}
        dir={key === 'phone' ? 'ltr' : undefined}
        aria-invalid={!!errors[key]}
        onChange={(e) => setForm({ ...form, [key]: e.target.value })}
      />
      {errors[key] && <em className={x.error}>{errors[key]}</em>}
    </label>
  );

  return (
    <div className={x.page}>
      <header className={x.head}>
        <div>
          <h1>أيامي</h1>
          <p>اضغط يوماً لتتخطاه أو تجمّد الاشتراك من عنده.</p>
        </div>
        <span className={x.pill}>ينتهي {gDate(endOf(sub))}</span>
      </header>
      <section className={x.card}>
        <ul className={x.calendar}>
          {grid.slice(0, 7).map((d) => (
            <li key={`h${d}`} className={x.calHead} aria-hidden="true">{gDate(d, { weekday: 'narrow' })}</li>
          ))}
          {grid.map((d) => {
            const st = stateOf(d, sub);
            const glyph = GLYPH[st];
            return (
              <li key={d}>
                <button
                  type="button"
                  className={`${x.cell} ${x[st]} ${d === today ? x.now : ''}`}
                  disabled={isLocked(d) || st === 'rest' || st === 'outside'}
                  onClick={() => open(d)}
                  aria-label={`${gDate(d, { weekday: 'long', day: 'numeric', month: 'long' })}: ${STATE_LABEL[st]}`}
                >
                  <span className={s.num}>{dayNum(d)}</span>
                  {glyph && <Icon name={glyph} size={12} />}
                </button>
              </li>
            );
          })}
        </ul>
        <ul className={x.legend}>
          {(['deliver', 'skipped', 'frozen'] as const).map((st) => (
            <li key={st}>
              <span className={`${x.swatch} ${x[st]}`}><Icon name={GLYPH[st] ?? 'check'} size={12} /></span>
              {STATE_LABEL[st]}
            </li>
          ))}
        </ul>
      </section>

      <form className={x.card} onSubmit={submit} noValidate>
        <h2>نافذة التوصيل</h2>
        <fieldset className={x.windows}>
          <legend className={x.srOnly}>وقت التوصيل</legend>
          {WINDOWS.map((w) => (
            <label key={w.id}>
              <input type="radio" name="window" checked={form.window === w.id} onChange={() => setForm({ ...form, window: w.id })} />
              <Icon name="clock" size={18} />
              {w.label}
            </label>
          ))}
        </fieldset>
        {field('district', 'الحي')}
        {field('street', 'الشارع والمبنى')}
        {field('phone', 'جوال المندوب يتصل به')}
        <button className={`${s.btn} ${s.btnPrimary}`} disabled={pending}>{pending ? 'جارٍ الحفظ' : 'حفظ التوصيل'}</button>
      </form>
    </div>
  );
}

/** actions for one calendar day */
function DaySheet({ iso, plan, sub, setSub, onClose, notify }: { iso: string; plan: Plan; sub: Sub; setSub: (v: Sub) => void; onClose: () => void; notify: Notify }) {
  const state = stateOf(iso, sub);
  const left = sub.freezeTotal - countMarks(sub, 'frozen');
  const [n, setN] = useState(1);
  const range: string[] = [];
  for (let d = iso; range.length <= n && d <= endOf(sub); d = addDays(d, 1)) if (stateOf(d, sub) === 'deliver') range.push(d);
  const more = range.length > n;
  if (more) range.pop();

  const done = (marks: Sub['marks'], text: string) => {
    setSub({ ...sub, marks });
    notify(text);
    onClose();
  };
  const clear = () => {
    const marks = { ...sub.marks };
    delete marks[iso];
    done(marks, 'عاد التوصيل لهذا اليوم');
  };
  const skip = () => done({ ...sub.marks, [iso]: 'skipped' }, `أضيف ${sar(dayPrice(plan))} إلى رصيد تجديدك`);
  const freeze = () => {
    const marks = { ...sub.marks };
    for (const d of range) marks[d] = 'frozen';
    done(marks, `جُمّد ${arCount(range.length, 'يوم واحد', 'يومان', 'أيام', 'يوماً')} وامتد اشتراكك`);
  };
  const spentCredit = state === 'skipped' && countMarks(sub, 'skipped') * dayPrice(plan) - dayPrice(plan) < sub.creditUsed;

  return (
    <Sheet title={gDate(iso, { weekday: 'long', day: 'numeric', month: 'long' })} onClose={onClose}>
      {state === 'deliver' ? (
        <div className={x.sheetBody}>
          <section className={x.card}>
            <h2>تخطي هذا اليوم</h2>
            <p>لا توصيل، وتُضاف قيمة اليوم {sar(dayPrice(plan))} إلى رصيد تجديدك.</p>
            <button type="button" className={s.btn} onClick={skip}>تخطَّ اليوم</button>
          </section>
          <section className={x.card}>
            <h2>تجميد مؤقت</h2>
            <p>تُضاف الأيام إلى نهاية اشتراكك. رصيد التجميد <span className={s.num}>{left}</span>.</p>
            <div className={x.stepper}>
              <button type="button" aria-label="أيام أقل" disabled={n <= 1} onClick={() => setN(n - 1)}><Icon name="minus" /></button>
              <output>{arCount(n, 'يوم واحد', 'يومان', 'أيام', 'يوماً')}</output>
              <button type="button" aria-label="أيام أكثر" disabled={n >= left || !more} onClick={() => setN(n + 1)}><Icon name="plus" /></button>
            </div>
            <button type="button" className={`${s.btn} ${s.btnPrimary}`} disabled={left < 1} onClick={freeze}>{left < 1 ? 'نفد رصيد التجميد' : 'جمّد من هذا اليوم'}</button>
          </section>
        </div>
      ) : (
        <div className={x.sheetBody}>
          <p>هذا اليوم {STATE_LABEL[state]}.</p>
          {spentCredit && <p className={x.error}>استُخدمت قيمته في تجديد سابق، فلا يمكن استرجاعه.</p>}
          <button type="button" className={`${s.btn} ${s.btnPrimary}`} disabled={spentCredit} onClick={clear}>أعد التوصيل</button>
        </div>
      )}
    </Sheet>
  );
}

/* ───────── plan & renewal ───────── */
function PlanPage({ plan, sub, setPlan, setSub, notify }: Shared & { setPlan: (p: Plan) => void; setSub: (v: Sub) => void }) {
  const [draft, setDraft] = useState(plan);
  const [weight, setWeight] = useState(String(plan.weight));
  const [weeks, setWeeks] = useState(4);
  const [confirm, setConfirm] = useState(false);
  const [saving, save] = usePending();
  const [paying, pay] = usePending();
  const w = Number(weight);
  const weightError = !Number.isFinite(w) || w < 40 || w > 200 ? 'اكتب وزناً بين 40 و200 كجم.' : '';
  const suggested = weightError ? null : suggestKcal({ ...draft, weight: w });
  const dirty = JSON.stringify({ ...draft, weight: w }) !== JSON.stringify(plan);

  const frozen = countMarks(sub, 'frozen');
  const left = sub.freezeTotal - frozen;
  const credit = Math.max(0, countMarks(sub, 'skipped') * dayPrice(plan) - sub.creditUsed);
  const duration = DURATIONS.find((d) => d.weeks === weeks) ?? DURATIONS[1];
  const gross = dayPrice(plan) * weeks * 6;
  const discount = Math.round(gross * duration.off);
  const used = Math.min(credit, gross - discount);
  const vat = Math.round((gross - discount - used) * 0.15);
  const total = gross - discount - used + vat;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (weightError) return;
    save(() => {
      setPlan({ ...draft, weight: w });
      notify('حُدّثت خطتك وحصص الوجبات');
    });
  };
  const renew = () => {
    setConfirm(false);
    pay(() => {
      // an expired subscription restarts from today
      const lapsed = endOf(sub) < todayIso();
      setSub({
        ...sub,
        start: lapsed ? todayIso() : sub.start,
        baseEnd: addDeliveryDays(lapsed ? todayIso() : sub.baseEnd, weeks * 6),
        marks: lapsed ? {} : sub.marks,
        freezeTotal: (lapsed ? 0 : sub.freezeTotal) + duration.bonus,
        creditUsed: lapsed ? 0 : sub.creditUsed + used,
        history: [{ id: `r${sub.history.length + 1}`, date: todayIso(), weeks, total }, ...sub.history],
      });
      notify('تم التجديد (دفع تجريبي)');
    }, 900);
  };

  return (
    <div className={x.page}>
      <header className={x.head}>
        <div>
          <h1>خطتي</h1>
          <p>{sar(dayPrice(plan))} لليوم، {arCount(plan.meals, 'وجبة', 'وجبتان', 'وجبات', 'وجبة')} و<span className={s.num}>{fmt(plan.kcal)}</span> سعرة</p>
        </div>
      </header>

      <form className={x.card} onSubmit={submit} noValidate>
        <h2>الهدف والسعرات</h2>
        <div className={x.goals} role="group" aria-label="الهدف">
          {GOALS.map((g) => (
            <button key={g.id} type="button" aria-pressed={draft.goal === g.id} onClick={() => setDraft({ ...draft, goal: g.id })}>
              <b>{g.label}</b>
              <small>{g.hint}</small>
            </button>
          ))}
        </div>
        <label className={s.field}>
          <span>وزنك بالكيلوغرام</span>
          <input className={`${s.input} ${x.input}`} inputMode="numeric" dir="ltr" value={weight} aria-invalid={!!weightError} onChange={(e) => setWeight(e.target.value)} />
          {weightError && <em className={x.error}>{weightError}</em>}
        </label>
        <div className={s.field}>
          <span>نشاطك اليومي</span>
          <div className={`${s.segmented} ${x.seg}`}>
            {ACTIVITIES.map((a) => (
              <button key={a.id} type="button" aria-pressed={draft.activity === a.id} onClick={() => setDraft({ ...draft, activity: a.id })}>{a.label}</button>
            ))}
          </div>
        </div>
        <div className={s.field}>
          <span>السعرات اليومية</span>
          <div className={x.chips}>
            {TIERS.map((t) => (
              <button key={t} type="button" aria-pressed={draft.kcal === t} onClick={() => setDraft({ ...draft, kcal: t })}>
                <span className={s.num}>{fmt(t)}</span>
                {suggested === t && <small>مقترح</small>}
              </button>
            ))}
          </div>
        </div>
        <div className={s.field}>
          <span>الوجبات في اليوم</span>
          <div className={`${s.segmented} ${x.seg}`}>
            {([2, 3, 4] as const).map((n) => (
              <button key={n} type="button" aria-pressed={draft.meals === n} onClick={() => setDraft({ ...draft, meals: n })}>
                {arCount(n, 'وجبة', 'وجبتان', 'وجبات', 'وجبة')}
              </button>
            ))}
          </div>
        </div>
        <p className={x.hint}>المقترح تقدير حسابي للتوضيح وليس توصية طبية.</p>
        <button className={`${s.btn} ${s.btnPrimary}`} disabled={!dirty || saving || !!weightError}>{saving ? 'جارٍ الحفظ' : dirty ? 'احفظ الخطة' : 'الخطة محفوظة'}</button>
      </form>

      <section className={x.card}>
        <div className={s.spread}>
          <h2>رصيد التجميد</h2>
          <b><span className={s.num}>{left}</span> من <span className={s.num}>{sub.freezeTotal}</span></b>
        </div>
        <div className={x.jar} role="img" aria-label={`استخدمت ${frozen} من ${sub.freezeTotal} يوم تجميد`}>
          {Array.from({ length: sub.freezeTotal }, (_, i) => (
            <i key={i} className={i < left ? x.full : ''} />
          ))}
        </div>
        <p>رصيد الأيام المتخطاة: <b>{sar(credit)}</b> يُخصم عند التجديد.</p>
      </section>

      <section className={x.card}>
        <h2>تجديد الاشتراك</h2>
        <p>ينتهي اشتراكك الحالي {gDate(endOf(sub), { weekday: 'long', day: 'numeric', month: 'long' })}.</p>
        <div className={x.goals} role="group" aria-label="مدة التجديد">
          {DURATIONS.map((d) => (
            <button key={d.weeks} type="button" aria-pressed={weeks === d.weeks} onClick={() => setWeeks(d.weeks)}>
              <b>{arCount(d.weeks, 'أسبوع', 'أسبوعان', 'أسابيع', 'أسبوعاً')}</b>
              <small>
                {d.off ? `خصم ${d.off * 100}%، ` : ''}
                {arCount(d.bonus, 'يوم', 'يومان', 'أيام', 'يوماً')} تجميد
              </small>
            </button>
          ))}
        </div>
        <dl className={x.bill}>
          <div>
            <dt>الوجبات</dt>
            <dd>{sar(gross)}</dd>
          </div>
          {discount > 0 && (
            <div>
              <dt>خصم المدة</dt>
              <dd>{sar(discount)}-</dd>
            </div>
          )}
          {used > 0 && (
            <div>
              <dt>رصيد الأيام المتخطاة</dt>
              <dd>{sar(used)}-</dd>
            </div>
          )}
          <div>
            <dt>ضريبة القيمة المضافة 15%</dt>
            <dd>{sar(vat)}</dd>
          </div>
          <div className={x.total}>
            <dt>الإجمالي</dt>
            <dd>{sar(total)}</dd>
          </div>
        </dl>
        <label className={x.switch}>
          <input type="checkbox" checked={sub.auto} onChange={(e) => setSub({ ...sub, auto: e.target.checked })} />
          تجديد تلقائي: {sub.auto ? 'مفعّل' : 'متوقف'}
        </label>
        <button type="button" className={`${s.btn} ${s.btnPrimary}`} disabled={paying || dirty} onClick={() => setConfirm(true)}>
          {paying ? 'جارٍ التجديد' : dirty ? 'احفظ الخطة أولاً' : 'جدّد الآن'}
        </button>
      </section>

      <section className={x.card}>
        <h2>التجديدات السابقة</h2>
        {sub.history.length === 0 ? (
          <Empty icon="receipt" title="لا تجديدات بعد" />
        ) : (
          <ul className={x.bill}>
            {sub.history.map((h) => (
              <li key={h.id}>
                <span>{gDate(h.date)}، {arCount(h.weeks, 'أسبوع', 'أسبوعان', 'أسابيع', 'أسبوعاً')}</span>
                <b>{sar(h.total)}</b>
              </li>
            ))}
          </ul>
        )}
      </section>
      {confirm && (
        <Dialog title="تأكيد التجديد" onClose={() => setConfirm(false)}>
          <p>تجديد {arCount(weeks, 'أسبوع', 'أسبوعين', 'أسابيع', 'أسبوعاً')} بمبلغ {sar(total)}. الدفع تجريبي ولا يُخصم شيء.</p>
          <div className={x.actions}>
            <button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={renew}>أكّد التجديد</button>
            <button type="button" className={s.btn} onClick={() => setConfirm(false)}>رجوع</button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

/* ───────── app ───────── */
const TITLES: Record<Page, string> = { today: 'طبق اليوم', menu: 'قائمة الأسبوع', meal: 'تفاصيل الوجبة', days: 'أيامي', plan: 'خطتي' };

export default function Rashaqa() {
  const { page, param, go, href } = useRoute('rashaqa', PAGES, PAGES[0]);
  const [plan, setPlan] = usePersisted<Plan>('rashaqa:plan', SEED_PLAN);
  const [sub, setSub] = usePersisted<Sub>('rashaqa:sub', seedSub);
  const [picks, setPicks] = usePersisted<Picks>('rashaqa:picks', {});
  const [delivery, setDelivery] = usePersisted<Delivery>('rashaqa:delivery', SEED_DELIVERY);
  const [eaten, setEaten] = usePersisted<string[]>('rashaqa:eaten', () => [`${todayIso()}|breakfast`]);
  const [liked, setLiked] = usePersisted<string[]>('rashaqa:liked', []);
  const [sheetDay, setSheetDay] = useState<string | null>(null);
  const [toast, notify] = useToast();
  useTitle(`${TITLES[page]} — رشاقة`);

  const shared: Shared = { plan, sub, picks, delivery, href, go, notify };
  const flip = (list: string[], key: string) => (list.includes(key) ? list.filter((k) => k !== key) : [...list, key]);

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}`}
      aside={
        <div className={x.brand}>
          <strong>رشاقة</strong>
          <p>اشتراك وجبات يصلك مقسّماً على طبقك: تختار أسبوعك، وتوقف أيام السفر، ولا يضيع رصيدك.</p>
        </div>
      }
      tabs={
        <TabBar<Page>
          current={page === 'meal' ? 'menu' : page}
          href={(p) => href(p)}
          go={(p) => go(p)}
          items={[
            { id: 'today', label: 'اليوم', icon: 'leaf' },
            { id: 'menu', label: 'القائمة', icon: 'book' },
            { id: 'days', label: 'أيامي', icon: 'calendar' },
            { id: 'plan', label: 'خطتي', icon: 'user' },
          ]}
        />
      }
      overlay={
        <>
          {sheetDay && page === 'days' && <DaySheet iso={sheetDay} plan={plan} sub={sub} setSub={setSub} onClose={() => setSheetDay(null)} notify={notify} />}
          <Toast toast={toast} />
        </>
      }
    >
      {page === 'today' && <Today {...shared} eaten={eaten} toggle={(k) => setEaten(flip(eaten, k))} />}
      {page === 'menu' && <Menu {...shared} param={param} setPicks={setPicks} />}
      {page === 'meal' && <MealPage {...shared} param={param} setPicks={setPicks} liked={liked} toggleLike={(id) => setLiked(flip(liked, id))} />}
      {page === 'days' && <Days {...shared} open={setSheetDay} save={setDelivery} />}
      {page === 'plan' && <PlanPage {...shared} setPlan={setPlan} setSub={setSub} />}
    </PhoneStage>
  );
}
