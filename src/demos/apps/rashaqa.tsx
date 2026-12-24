import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/500.css';
import '@fontsource/tajawal/700.css';
import '@fontsource/baloo-bhaijaan-2/700.css';
import '@fontsource/baloo-bhaijaan-2/800.css';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import x from './rashaqa.module.css';
import { PhoneStage, Sheet, arCount, gDate, sar, usePending } from '../gulf';
import { Icon, type IconName } from '../icons';
import { addDays, daysBetween, fmt, todayIso, usePersisted, useRoute, useTitle, useToast } from '../kit';
import { Link, Toast } from '../ui';

const PAGES = ['today', 'menu', 'meal', 'days', 'plan'] as const;
type Page = (typeof PAGES)[number];
type Notify = (text: string, tone?: 'ok' | 'err') => void;
type Href = (p: Page, param?: string) => string;
type Go = (p: Page, param?: string) => void;

/* ───────── macros ───────── */
type Macro = 'protein' | 'carbs' | 'fat';
type Grams = Record<Macro, number>;

const MACROS: { id: Macro; label: string; kcal: number }[] = [
  { id: 'protein', label: 'بروتين', kcal: 4 },
  { id: 'carbs', label: 'كربوهيدرات', kcal: 4 },
  { id: 'fat', label: 'دهون', kcal: 9 },
];

const ZERO: Grams = { protein: 0, carbs: 0, fat: 0 };
const kcalOf = (g: Grams) => MACROS.reduce((a, m) => a + g[m.id] * m.kcal, 0);
const addGrams = (a: Grams, b: Grams): Grams => ({ protein: a.protein + b.protein, carbs: a.carbs + b.carbs, fat: a.fat + b.fat });

/* ───────── plan ───────── */
type Goal = 'lose' | 'keep' | 'build';
type Activity = 'low' | 'mid' | 'high';
type Sex = 'f' | 'm';
type Allergen = 'fish' | 'dairy' | 'egg' | 'nuts' | 'meat';
const ALLERGENS: { id: Allergen; label: string }[] = [
  { id: 'fish', label: 'سمك' },
  { id: 'dairy', label: 'ألبان' },
  { id: 'egg', label: 'بيض' },
  { id: 'nuts', label: 'مكسرات' },
  { id: 'meat', label: 'لحم' },
];
interface Plan {
  goal: Goal;
  weight: number;
  activity: Activity;
  kcal: number;
  meals: 2 | 3 | 4;
  height: number;
  age: number;
  sex: Sex;
  avoid: Allergen[];
}

const GOALS: { id: Goal; label: string; hint: string; share: Grams; shift: number }[] = [
  { id: 'lose', label: 'إنقاص الوزن', hint: '−350 سعرة، بروتين 35%', share: { protein: 0.35, carbs: 0.35, fat: 0.3 }, shift: -350 },
  { id: 'keep', label: 'المحافظة', hint: 'بدون عجز، بروتين 27%', share: { protein: 0.27, carbs: 0.45, fat: 0.28 }, shift: 0 },
  { id: 'build', label: 'بناء العضل', hint: '+250 سعرة، بروتين 32%', share: { protein: 0.32, carbs: 0.45, fat: 0.23 }, shift: 250 },
];
const ACTIVITIES: { id: Activity; label: string; factor: number }[] = [
  { id: 'low', label: 'خفيف', factor: 1.375 },
  { id: 'mid', label: 'متوسط', factor: 1.55 },
  { id: 'high', label: 'مرتفع', factor: 1.725 },
];
const TIERS = [1200, 1500, 1800, 2200, 2600];
const DURATIONS = [
  { weeks: 2, off: 0, bonus: 3 },
  { weeks: 4, off: 0.08, bonus: 7 },
  { weeks: 8, off: 0.15, bonus: 16 },
];
const PER_MEAL: Record<Plan['meals'], number> = { 2: 31.5, 3: 28.75, 4: 26.25 };

const goalOf = (id: Goal) => GOALS.find((g) => g.id === id) ?? GOALS[0];
/** Mifflin-St Jeor, times activity, shifted by the goal, rounded to the nearest tier */
const suggestKcal = (p: Pick<Plan, 'goal' | 'weight' | 'activity' | 'height' | 'age' | 'sex'>) => {
  const bmr = 10 * p.weight + 6.25 * p.height - 5 * p.age + (p.sex === 'm' ? 5 : -161);
  const raw = bmr * (ACTIVITIES.find((a) => a.id === p.activity)?.factor ?? 1.55) + goalOf(p.goal).shift;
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
const round2 = (n: number) => Math.round(n * 100) / 100;
function billOf(plan: Plan, weeks: number, credit: number) {
  const off = DURATIONS.find((d) => d.weeks === weeks)?.off ?? 0;
  const gross = round2(dayPrice(plan) * weeks * 6);
  const discount = round2(gross * off);
  const used = Math.min(credit, round2(gross - discount));
  const vat = round2((gross - discount - used) * 0.15);
  return { gross, discount, used, vat, total: round2(gross - discount - used + vat) };
}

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
  has: Allergen[];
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

const m = (id: string, slot: Slot, name: string, protein: number, carbs: number, fat: number, tags: TagId[], items: string, has: Allergen[] = []): Meal => ({
  has,
  id,
  slot,
  name,
  g: { protein, carbs, fat },
  tags,
  items: items.split('، '),
});

const MEALS: Meal[] = [
  m('shakshuka', 'breakfast', 'شكشوكة بالفلفل المشوي', 24, 28, 19, [], 'بيض، طماطم، فلفل مشوي، خبز بر، زيت زيتون', ['egg']),
  m('oats', 'breakfast', 'شوفان بالتمر واللوز', 16, 58, 13, ['veg'], 'شوفان، حليب، تمر، لوز محمص، قرفة', ['dairy', 'nuts']),
  m('omelet', 'breakfast', 'أومليت بياض بالسبانخ', 34, 18, 11, ['protein'], 'بياض بيض، سبانخ، جبن قليل الدسم، خبز بر', ['egg', 'dairy']),
  m('foul', 'breakfast', 'فول بالليمون والخضار', 19, 45, 12, ['veg', 'dairyfree'], 'فول، طماطم، بقدونس، ليمون، زيت زيتون'),
  m('kabsa', 'lunch', 'كبسة دجاج بأرز أسمر', 46, 62, 15, ['protein', 'dairyfree'], 'صدر دجاج، أرز أسمر، طماطم، بهارات كبسة، سلطة'),
  m('salmon', 'lunch', 'سلمون مشوي مع فريكة', 40, 44, 22, ['protein', 'dairyfree'], 'سلمون، فريكة، بروكلي، ليمون', ['fish']),
  m('lentil', 'lunch', 'مجدرة عدس بالسلطة', 23, 70, 14, ['veg', 'dairyfree'], 'عدس، برغل، بصل مكرمل، سلطة خيار وطماطم'),
  m('kofta', 'lunch', 'كفتة لحم بالبطاطس', 38, 48, 24, [], 'لحم قليل الدهن، بطاطس مشوية، طحينة، بقدونس', ['meat']),
  m('soup', 'dinner', 'شوربة عدس وخبز محمص', 20, 46, 9, ['veg', 'dairyfree'], 'عدس أحمر، جزر، كمون، خبز بر'),
  m('tawook', 'dinner', 'شيش طاووق مع تبولة', 42, 30, 14, ['protein'], 'دجاج متبل بالزبادي، تبولة، ثوم', ['dairy']),
  m('tuna', 'dinner', 'سلطة تونة وحمص', 36, 34, 17, ['protein', 'dairyfree'], 'تونة، حمص حب، خس، زيتون', ['fish']),
  m('halloumi', 'dinner', 'حلوم مشوي وكينوا', 26, 40, 23, ['veg'], 'حلوم، كينوا، رمان، جرجير', ['dairy']),
  m('labneh', 'snack', 'لبنة بالخيار وزعتر', 12, 11, 9, ['veg'], 'لبنة، خيار، زعتر، زيت زيتون', ['dairy']),
  m('fruit', 'snack', 'تفاح وعنب مع جوز وكاجو', 5, 28, 9, ['veg', 'dairyfree'], 'تفاح، عنب، جوز، كاجو', ['nuts']),
  m('yogurt', 'snack', 'زبادي يوناني بالتوت', 19, 20, 4, ['veg', 'protein'], 'زبادي يوناني، توت، عسل', ['dairy']),
];
const MEAL = new Map(MEALS.map((x2) => [x2.id, x2]));

/** portions scale so an average day of the plan's slots lands on its calorie tier */
const scaled = (g: Grams, plan: Plan): Grams => {
  const average = SLOTS[plan.meals].reduce((sum, slot) => {
    const pool = MEALS.filter((x2) => x2.slot === slot);
    return sum + pool.reduce((a, x2) => a + kcalOf(x2.g), 0) / pool.length;
  }, 0);
  const k = plan.kcal / average;
  return { protein: Math.round(g.protein * k), carbs: Math.round(g.carbs * k), fat: Math.round(g.fat * k) };
};

const hasLabel = (meal: Meal, avoid: Allergen[]) =>
  ALLERGENS.filter((a) => avoid.includes(a.id) && meal.has.includes(a.id)).map((a) => `يحتوي ${a.label}`).join('، ');

type Picks = Record<string, Partial<Record<Slot, string>>>;

/** the chef's default for a slot: rotates with the calendar day */
function chefPick(iso: string, slot: Slot, avoid: Allergen[]) {
  const all = MEALS.filter((x2) => x2.slot === slot);
  const safe = all.filter((x2) => !x2.has.some((a) => avoid.includes(a)));
  const pool = safe.length ? safe : all;
  const n = Math.round(new Date(`${iso}T00:00:00Z`).getTime() / 86_400_000);
  return pool[n % pool.length].id;
}
const dayMeals = (iso: string, plan: Plan, picks: Picks) =>
  SLOTS[plan.meals].map((slot) => ({ slot, meal: MEAL.get(picks[iso]?.[slot] ?? chefPick(iso, slot, plan.avoid)) ?? MEALS[0], own: !!picks[iso]?.[slot] }));
const dayGrams = (iso: string, plan: Plan, picks: Picks) => dayMeals(iso, plan, picks).reduce((a, d) => addGrams(a, scaled(d.meal.g, plan)), ZERO);

/* ───────── calendar & subscription ───────── */
type Mark = 'frozen' | 'skipped';
interface Sub {
  start: string;
  baseEnd: string;
  marks: Record<string, Mark>;
  /** price of each skipped day, fixed at the moment it was skipped */
  credits: Record<string, number>;
  freezeTotal: number;
  creditUsed: number;
  auto: boolean;
  history: { id: string; date: string; weeks: number; total: number; pay: string; credit: number }[];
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
const creditOf = (sub: Sub) => Math.max(0, round2(Object.values(sub.credits).reduce((a, v) => a + v, 0) - sub.creditUsed));
function deliveryDays(sub: Sub, from: string) {
  const days: string[] = [];
  for (let d = from > sub.start ? from : sub.start; d <= endOf(sub); d = addDays(d, 1)) if (stateOf(d, sub) === 'deliver') days.push(d);
  return days;
}
const STATE_LABEL: Record<DayState, string> = { deliver: 'توصيل', frozen: 'مجمّد', skipped: 'متخطى', rest: 'راحة', outside: 'خارج الاشتراك' };

const nextDays = (n: number) => Array.from({ length: n }, (_, i) => addDays(todayIso(), i)).filter((d) => !isFriday(d));
const weekday = (iso: string) => gDate(iso, { weekday: 'short' });
const dayNum = (iso: string) => String(Number(iso.slice(8)));

const WINDOWS = [
  { id: 'dawn', label: 'من 5 إلى 7 صباحاً', end: 7 },
  { id: 'morning', label: 'من 7 إلى 9 صباحاً', end: 9 },
  { id: 'evening', label: 'من 6 إلى 8 مساءً', end: 20 },
];
interface Delivery {
  window: string;
  district: string;
  street: string;
  phone: string;
}

const SEED_PLAN: Plan = { goal: 'lose', weight: 73.5, activity: 'mid', kcal: 1800, meals: 3, height: 165, age: 31, sex: 'f', avoid: [] };
const SEED_DELIVERY: Delivery = { window: 'morning', district: 'حي الملقا', street: 'شارع أنس بن مالك، عمارة 3718، شقة 12، المدخل الخلفي المقابل لمواقف المسجد', phone: '0553417082' };
function seedSub(): Sub {
  const t = todayIso();
  const offFriday = (n: number) => (isFriday(addDays(t, n)) ? addDays(t, n + 1) : addDays(t, n));
  const past = offFriday(-4);
  const ahead = offFriday(5);
  const frozen = offFriday(9);
  const row = (id: string, ago: number, weeks: number, pay: string, credit: number) => ({ id, date: addDays(t, -ago), weeks, pay, credit, total: billOf(SEED_PLAN, weeks, credit).total });
  const history = [row('RSH-26-04817', 10, 4, 'مدى •• 4471', 0), row('RSH-26-03962', 41, 4, 'Apple Pay', 57.5), row('RSH-26-03105', 70, 2, 'مدى •• 4471', 0)];
  return {
    start: addDays(t, -10),
    baseEnd: addDeliveryDays(addDays(t, -11), 24),
    marks: { [past]: 'skipped', [ahead]: 'skipped', [frozen]: 'frozen' },
    credits: { [past]: dayPrice(SEED_PLAN), [ahead]: dayPrice(SEED_PLAN) },
    freezeTotal: history.reduce((a, h) => a + (DURATIONS.find((d) => d.weeks === h.weeks)?.bonus ?? 0), 0),
    creditUsed: 0,
    auto: true,
    history,
  };
}

/** Arabic and Persian digits to Latin, Saudi country code to the local 05 form */
const latin = (v: string) => v.replace(/[٠-٩۰-۹]/g, (d) => String(d.charCodeAt(0) & 15)).replace('٫', '.');
const normPhone = (v: string) => latin(v).replace(/[^\d+]/g, '').replace(/^(\+|00)?966/, '0').replace(/^00(?=5)/, '0');

/* ───────── meal tray (signature) ───────── */
/** A divided meal box: each compartment is as wide as its macro's share of calories. Outline only means eaten. */
function Tray({ g, eaten, large }: { g: Grams; eaten?: boolean; large?: boolean }) {
  const label = MACROS.map((mc) => `${mc.label} ${g[mc.id]} غرام`).join('، ');
  return (
    <span className={`${x.tray} ${large ? x.trayLarge : ''} ${eaten ? x.trayEaten : ''}`} {...(large ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
      {MACROS.map((mc) => (
        <span key={mc.id} className={x[mc.id]} style={{ flexGrow: g[mc.id] * mc.kcal }}>
          {large && (
            <>
              <b className={x.num}>{g[mc.id]}</b>
              <small>غ</small>
            </>
          )}
        </span>
      ))}
    </span>
  );
}

const MacroLine = ({ g }: { g: Grams }) => (
  <span className={x.macroLine}>
    {fmt(kcalOf(g))} سعرة، {MACROS.map((mc) => `${mc.label} ${g[mc.id]}`).join('، ')}
  </span>
);

function Empty({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className={x.empty}>
      <strong>{title}</strong>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}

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
  const upcoming = deliveryDays(sub, today);
  const next = upcoming.find((d) => d > today);
  const open = upcoming.find((d) => !isLocked(d) && d <= addDays(today, 9));
  const left = upcoming.length;
  const win = WINDOWS.find((w) => w.id === delivery.window) ?? WINDOWS[1];
  const arrived = new Date().getHours() >= win.end;
  return (
    <div className={x.today}>
      <header className={x.hero}>
        <div className={x.spread}>
          <p>{gDate(today, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          <Link to={href('plan')} go={() => go('plan')} className={x.inlineLink}>{left > 0 ? `باقي ${arCount(left, 'يوم واحد', 'يومان', 'أيام', 'يوماً')}` : 'انتهى الاشتراك'}</Link>
        </div>
        <h1>وجبات اليوم</h1>
        {state === 'deliver' && (
          <>
            <p className={x.total}>
              <b className={x.num}>{fmt(kcalOf(got))}</b>
              <span>من {fmt(plan.kcal)} سعرة</span>
            </p>
            <p>{MACROS.map((mc) => `${mc.label} ${got[mc.id]} من ${targetsOf(plan)[mc.id]} غ`).join('، ')}</p>
          </>
        )}
        <p>هدف خطتك: {goalOf(plan.goal).label}</p>
      </header>

      {state === 'deliver' ? (
        <>
          <p className={x.delivery}>
            <Icon name="truck" size={18} />
            <span>{arrived ? 'وصلت' : 'في الطريق'} إلى {delivery.district}، {win.label}</span>
          </p>
          <ul className={x.list}>
            {meals.map((d) => {
              const key = `${today}|${d.slot}`;
              const done = eaten.includes(key);
              const g = scaled(d.meal.g, plan);
              return (
                <li key={d.slot} className={`${x.row} ${done ? x.rowDone : ''}`}>
                  <Link to={href('meal', d.meal.id)} go={() => go('meal', d.meal.id)} className={x.rowMain}>
                    <Tray g={g} eaten={done} />
                    <span className={x.rowName}>
                      <small>{SLOT_LABEL[d.slot]}</small>
                      <b>{d.meal.name}</b>
                    </span>
                    <span className={x.rowKcal}>
                      <b className={x.num}>{fmt(kcalOf(g))}</b>
                      <small>سعرة</small>
                    </span>
                  </Link>
                  <button type="button" className={x.check} aria-pressed={done} onClick={() => toggle(key)} aria-label={`أكلت ${d.meal.name}`}><Icon name="check" /></button>
                </li>
              );
            })}
          </ul>
          <p className={x.key}>
            {MACROS.map((mc) => (
              <span key={mc.id}>
                <i className={x[mc.id]} aria-hidden="true" />
                {mc.label}
              </span>
            ))}
            <span>العلبة المفرغة أكلتها</span>
          </p>
        </>
      ) : (
        <div className={x.page}>
          <Empty
            title={state === 'rest' ? 'الجمعة يوم راحة للمطبخ' : today < sub.start ? `يبدأ اشتراكك ${gDate(sub.start)}` : state === 'outside' ? 'انتهى اشتراكك' : `اليوم ${STATE_LABEL[state]}`}
            hint={next ? `التوصيلة القادمة ${gDate(next, { weekday: 'long', day: 'numeric', month: 'long' })}، ${win.label}` : 'لا توصيلات قادمة'}
            action={
              open ? (
                <Link to={href('menu', open)} go={() => go('menu', open)} className={x.btnPrimary}>اختر وجبات {weekday(open)} {dayNum(open)}</Link>
              ) : next ? (
                <Link to={href('days')} go={() => go('days')} className={x.btnPrimary}>افتح أيامي</Link>
              ) : (
                <Link to={href('plan')} go={() => go('plan')} className={x.btnPrimary}>جدّد الاشتراك</Link>
              )
            }
          />
        </div>
      )}
    </div>
  );
}

/* ───────── weekly menu ───────── */
function Menu({ param, plan, sub, picks, delivery, setPicks, href, go, notify, liked }: Shared & { param: string; setPicks: (p: Picks) => void; liked: string[] }) {
  const week = nextDays(10)
    .filter((d) => !isLocked(d))
    .slice(0, 6);
  const [tag, setTag] = useState<TagId | 'fav' | null>(null);
  const [undo, setUndo] = useState<Picks | null>(null);
  const day = param || week.find((d) => stateOf(d, sub) === 'deliver') || week[0];

  if (!week.includes(day))
    return (
      <div className={x.page}>
        <h1>قائمة الأسبوع</h1>
        <Empty
          title="هذا اليوم غير متاح للاختيار"
          hint="يقفل التعديل على اليوم والغد، والجمعة بلا توصيل."
          action={
            <Link to={href('menu')} go={() => go('menu')} className={x.btnPrimary}>عرض الأيام المتاحة</Link>
          }
        />
      </div>
    );

  const state = stateOf(day, sub);
  const pick = (slot: Slot, id: string) => {
    setUndo(null);
    setPicks({ ...picks, [day]: { ...picks[day], [slot]: id } });
  };
  const others = week.filter((d) => d !== day && stateOf(d, sub) === 'deliver');
  const revert = (slot: Slot) => {
    const own = { ...picks[day] };
    delete own[slot];
    setUndo(null);
    setPicks({ ...picks, [day]: own });
  };
  const share = async () => {
    const win = WINDOWS.find((w) => w.id === delivery.window)?.label ?? '';
    const text = week
      .filter((d) => stateOf(d, sub) === 'deliver')
      .map((d) => {
        const g = dayGrams(d, plan, picks);
        return [
          gDate(d, { weekday: 'long', day: 'numeric', month: 'long' }),
          ...dayMeals(d, plan, picks).map((p) => `${SLOT_LABEL[p.slot]}: ${p.meal.name}`),
          `${fmt(kcalOf(g))} سعرة، ${g.protein}غ بروتين`,
          `${win}، ${delivery.district}، ${delivery.street}`,
        ].join('\n');
      })
      .join('\n\n');
    try {
      await navigator.clipboard.writeText(text);
      notify('نُسخ جدول الأسبوع، الصقه في واتساب');
    } catch {
      notify('تعذر النسخ، اسمح للمتصفح بالوصول إلى الحافظة', 'err');
    }
  };
  const copy = () => {
    const chosen = Object.fromEntries(dayMeals(day, plan, picks).map((d) => [d.slot, d.meal.id]));
    const next = { ...picks };
    for (const d of others) next[d] = { ...chosen };
    setUndo(picks);
    setPicks(next);
    notify(`نُسخت الاختيارات إلى ${arCount(others.length, 'يوم واحد', 'يومين', 'أيام', 'يوماً')}`);
  };

  return (
    <div className={x.page}>
      <header className={x.head}>
        <h1>قائمة الأسبوع</h1>
      </header>
      <ul className={x.week}>
        {week.map((d) => {
          const st = stateOf(d, sub);
          return (
            <li key={d}>
              <Link to={href('menu', d)} go={() => go('menu', d)} current={d === day} className={x.weekDay}>
                <small>{weekday(d)}</small>
                <b className={x.num}>{dayNum(d)}</b>
                <span className={x.dayKcal}>{st === 'deliver' ? fmt(kcalOf(dayGrams(d, plan, picks))) : st === 'outside' ? 'خارج' : STATE_LABEL[st]}</span>
                <span className={x.srOnly}>{st === 'deliver' ? 'سعرة، توصيل' : STATE_LABEL[st]}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      <p className={x.note}>يقفل التعديل قبل التوصيل بيومين</p>
      {week.some((d) => stateOf(d, sub) === 'deliver') && (
        <button type="button" className={x.textBtn} onClick={share}><Icon name="copy" size={16} /> نسخ جدول الأسبوع</button>
      )}

      {state !== 'deliver' ? (
        <Empty
          title={state === 'outside' ? 'هذا اليوم خارج اشتراكك' : `هذا اليوم ${STATE_LABEL[state]}`}
          hint={state === 'outside' ? `اشتراكك من ${gDate(sub.start)} إلى ${gDate(endOf(sub))}` : 'غيّر حالة اليوم من أيامي'}
          action={
            <Link to={href('days')} go={() => go('days')} className={x.btn}>فتح التقويم</Link>
          }
        />
      ) : (
        <>
          <section className={x.daySum} aria-label="مجموع اليوم">
            <h2>{gDate(day, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
            <MacroLine g={dayGrams(day, plan, picks)} />
            <p className={x.note}>{Math.round((kcalOf(dayGrams(day, plan, picks)) / plan.kcal) * 100)}% من هدفك اليومي</p>
          </section>
          <div className={x.chips} role="group" aria-label="تصفية الوجبات">
            {TAGS.map((t) => (
              <button key={t.id} type="button" aria-pressed={tag === t.id} onClick={() => setTag(tag === t.id ? null : t.id)}>{t.label}</button>
            ))}
            <button type="button" aria-pressed={tag === 'fav'} onClick={() => setTag(tag === 'fav' ? null : 'fav')}>المفضلة</button>
          </div>
          {dayMeals(day, plan, picks).map((d) => {
            const options = MEALS.filter((o) => o.slot === d.slot && (!tag || (tag === 'fav' ? liked.includes(o.id) : o.tags.includes(tag))));
            return (
              <section key={d.slot} className={x.slot}>
                <h2>{SLOT_LABEL[d.slot]}</h2>
                <p className={x.note}>{d.own ? 'اختيارك' : 'اختيار الشيف'}: {d.meal.name}</p>
                {d.own && <button type="button" className={x.textBtn} onClick={() => revert(d.slot)}>رجّع اختيار الشيف</button>}
                {options.length === 0 ? (
                  <Empty
                    title="لا وجبة تطابق التصفية"
                    action={
                      <button type="button" className={x.btn} onClick={() => setTag(null)}>مسح التصفية</button>
                    }
                  />
                ) : (
                  <ul className={x.options}>
                    {options.map((o) => (
                      <li key={o.id} className={o.id === d.meal.id ? x.picked : ''}>
                        <button type="button" aria-pressed={o.id === d.meal.id} onClick={() => pick(d.slot, o.id)}>
                          <span className={x.radio} aria-hidden="true" />
                          <span className={x.optionText}>
                            <b>{o.name}</b>
                            <MacroLine g={scaled(o.g, plan)} />
                            {hasLabel(o, plan.avoid) && <small className={x.warn}>{hasLabel(o, plan.avoid)}</small>}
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
            <button type="button" className={x.btnPrimary} disabled={others.length === 0} onClick={copy}>انسخ اليوم لبقية الأسبوع</button>
            {undo && (
              <button
                type="button"
                className={x.btn}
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
function MealPage({ param, plan, sub, picks, setPicks, href, go, notify, liked, toggleLike, from }: Shared & { param: string; setPicks: (p: Picks) => void; liked: string[]; toggleLike: (id: string) => void; from: 'today' | 'menu' }) {
  const meal = MEAL.get(param);
  const days = nextDays(10)
    .filter((d) => !isLocked(d) && stateOf(d, sub) === 'deliver')
    .slice(0, 5);
  const back = (
    <Link to={href(from)} go={() => go(from)} className={x.back}><Icon name="chevR" size={18} /> {from === 'today' ? 'اليوم' : 'القائمة'}</Link>
  );
  if (!meal)
    return (
      <div className={x.page}>
        <h1>الوجبة غير موجودة</h1>
        <Empty title="ليست في المنيو" action={back} />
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
      {hasLabel(meal, plan.avoid) && <p className={x.warn}>{hasLabel(meal, plan.avoid)}</p>}
      <Tray g={g} large />
      <p className={x.total}>
        <b className={x.num}>{fmt(kcalOf(g))}</b>
        <span>سعرة في هذه الوجبة</span>
      </p>
      <div className={x.tableWrap}>
        <table className={x.table}>
          <thead>
            <tr>
              <th scope="col">العنصر</th>
              <th scope="col">الوجبة</th>
              <th scope="col">هدف يومك</th>
            </tr>
          </thead>
          <tbody>
            {MACROS.map((mc) => (
              <tr key={mc.id}>
                <th scope="row">
                  <i className={x[mc.id]} aria-hidden="true" />
                  {mc.label}
                </th>
                <td>{g[mc.id]} غ</td>
                <td>{targetsOf(plan)[mc.id]} غ</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={x.note}>الأرقام تقديرية لحصة خطتك ({fmt(plan.kcal)} سعرة) وليست نصيحة طبية.</p>
      <section className={x.section}>
        <h2>المكونات</h2>
        <p>{meal.items.join('، ')}.</p>
      </section>
      <section className={x.section}>
        <h2>ضعها في يوم قادم</h2>
        {!inPlan ? (
          <p>خطتك الحالية لا تشمل {SLOT_LABEL[meal.slot]}. زد عدد الوجبات من خطتي.</p>
        ) : days.length === 0 ? (
          <p>لا أيام متاحة، راجع أيامي أو جدّد الاشتراك</p>
        ) : (
          <div className={x.dayButtons}>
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
                  <small>{weekday(d)}</small>
                  <b className={x.num}>{dayNum(d)}</b>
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
  const [shift, setShift] = useState(0);
  const grid = Array.from({ length: 35 }, (_, i) => addDays(first, shift * 35 + i));
  const [form, setForm] = useState(delivery);
  const [errors, setErrors] = useState<Partial<Record<keyof Delivery, string>>>({});
  const [pending, run] = usePending();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const err: typeof errors = {};
    if (form.district.trim().length < 3) err.district = 'اكتب اسم الحي.';
    if (form.street.trim().length < 5) err.street = 'اكتب الشارع ورقم المبنى.';
    const phone = normPhone(form.phone);
    if (!/^05\d{8}$/.test(phone)) err.phone = 'رقم الجوال 10 أرقام ويبدأ بـ 05.';
    setErrors(err);
    if (Object.keys(err).length) return;
    run(() => {
      save({ ...form, phone });
      setForm({ ...form, phone });
      notify('حُفظ موعد وعنوان التوصيل');
    });
  };
  const field = (key: 'district' | 'street' | 'phone', label: string) => (
    <label className={x.field}>
      <span>{label}</span>
      <input
        className={x.input}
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
        <h1>أيامي</h1>
        <p className={x.note}>ينتهي {gDate(endOf(sub))}</p>
      </header>
      <section className={x.section}>
        <div className={x.calNav}>
          <button type="button" className={x.btn} disabled={shift <= -1} onClick={() => setShift(shift - 1)}>السابق</button>
          <b>{gDate(grid[0])} إلى {gDate(grid[34])}</b>
          <button type="button" className={x.btn} disabled={grid[34] >= endOf(sub)} onClick={() => setShift(shift + 1)}>التالي</button>
        </div>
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
                  <span className={x.num}>{dayNum(d)}</span>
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
        <p className={x.note}>اضغط يوماً لتخطيه أو تجميده، قبل التوصيل بيومين.</p>
      </section>

      <form className={x.section} onSubmit={submit} noValidate>
        <h2>نافذة التوصيل</h2>
        <fieldset className={x.windows}>
          <legend className={x.srOnly}>وقت التوصيل</legend>
          {WINDOWS.map((w) => (
            <label key={w.id}>
              <input type="radio" name="window" checked={form.window === w.id} onChange={() => setForm({ ...form, window: w.id })} />
              {w.label}
            </label>
          ))}
        </fieldset>
        {field('district', 'الحي')}
        {field('street', 'الشارع والمبنى')}
        {field('phone', 'جوال المندوب يتصل به')}
        <button className={x.btnPrimary} disabled={pending}>{pending ? 'جارٍ الحفظ' : 'احفظ'}</button>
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

  const done = (marks: Sub['marks'], text: string, credits = sub.credits) => {
    setSub({ ...sub, marks, credits });
    notify(text);
    onClose();
  };
  const clear = () => {
    const marks = { ...sub.marks };
    delete marks[iso];
    const credits = { ...sub.credits };
    delete credits[iso];
    done(marks, 'رجعت توصيلة هذا اليوم', credits);
  };
  const skip = () => done({ ...sub.marks, [iso]: 'skipped' }, `أضيف ${sar(dayPrice(plan), 2)} إلى رصيدك`, { ...sub.credits, [iso]: dayPrice(plan) });
  const freeze = () => {
    const marks = { ...sub.marks };
    for (const d of range) marks[d] = 'frozen';
    done(marks, `جُمّد ${arCount(range.length, 'يوم واحد', 'يومان', 'أيام', 'يوماً')} وامتد اشتراكك`);
  };
  const spentCredit = state === 'skipped' && Object.values(sub.credits).reduce((a, v) => a + v, 0) - (sub.credits[iso] ?? 0) < sub.creditUsed;

  return (
    <Sheet title={gDate(iso, { weekday: 'long', day: 'numeric', month: 'long' })} onClose={onClose}>
      {state === 'deliver' ? (
        <div className={x.sheetBody}>
          <section className={x.section}>
            <h2>تخطي هذا اليوم</h2>
            <p>لا توصيل، وتُضاف قيمة اليوم {sar(dayPrice(plan), 2)} إلى رصيد تجديدك.</p>
            <button type="button" className={x.btn} onClick={skip}>تخطَّ اليوم</button>
          </section>
          <section className={x.section}>
            <h2>تجميد مؤقت</h2>
            <p>تُضاف الأيام إلى نهاية اشتراكك. رصيد التجميد <span className={x.num}>{left}</span>.</p>
            <div className={x.stepper}>
              <button type="button" aria-label="أيام أقل" disabled={n <= 1} onClick={() => setN(n - 1)}><Icon name="minus" /></button>
              <output>{arCount(n, 'يوم واحد', 'يومان', 'أيام', 'يوماً')}</output>
              <button type="button" aria-label="أيام أكثر" disabled={n >= left || !more} onClick={() => setN(n + 1)}><Icon name="plus" /></button>
            </div>
            <button type="button" className={x.btnPrimary} disabled={left < 1} onClick={freeze}>{left < 1 ? 'نفد رصيد التجميد' : 'جمّد من هذا اليوم'}</button>
          </section>
        </div>
      ) : (
        <div className={x.sheetBody}>
          <p>هذا اليوم {STATE_LABEL[state]}.</p>
          {spentCredit && <p className={x.error}>استُخدمت قيمته في تجديد سابق، فلا يمكن استرجاعه.</p>}
          <button type="button" className={x.btnPrimary} disabled={spentCredit} onClick={clear}>رجّع التوصيل</button>
        </div>
      )}
    </Sheet>
  );
}

/* ───────── plan & renewal ───────── */
function PlanPage({ plan, sub, setPlan, setSub, notify, openSetup, undo }: Shared & { setPlan: (p: Plan) => void; setSub: (v: Sub) => void; openSetup: () => void; undo: (() => void) | null }) {
  const [draft, setDraft] = useState(plan);
  const [weight, setWeight] = useState(String(plan.weight));
  const [weeks, setWeeks] = useState(4);
  const [confirm, setConfirm] = useState(false);
  const [saving, save] = usePending();
  const [paying, pay] = usePending();
  const w = Number(latin(weight));
  const weightError = !Number.isFinite(w) || w < 40 || w > 200 ? 'اكتب وزناً بين 40 و200 كجم.' : '';
  const suggested = weightError ? null : suggestKcal({ ...draft, weight: w });
  const dirty = JSON.stringify({ ...draft, weight: w }) !== JSON.stringify(plan);

  const frozen = countMarks(sub, 'frozen');
  const left = sub.freezeTotal - frozen;
  const credit = creditOf(sub);
  const duration = DURATIONS.find((d) => d.weeks === weeks) ?? DURATIONS[1];
  const { gross, discount, used, vat, total } = billOf(plan, weeks, credit);
  const toggleAvoid = (id: Allergen) => {
    const avoid = plan.avoid.includes(id) ? plan.avoid.filter((a) => a !== id) : [...plan.avoid, id];
    setPlan({ ...plan, avoid });
    setDraft({ ...draft, avoid });
  };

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
        credits: sub.credits,
        freezeTotal: (lapsed ? 0 : sub.freezeTotal) + duration.bonus,
        creditUsed: round2(sub.creditUsed + used),
        history: [{ id: `RSH-26-0${4818 + sub.history.length}`, date: todayIso(), weeks, total, pay: 'مدى •• 4471', credit: used }, ...sub.history],
      });
      notify('تجدد الاشتراك');
    }, 900);
  };

  return (
    <div className={x.page}>
      <header className={x.head}>
        <h1>خطتي</h1>
        <p className={x.note}>{sar(dayPrice(plan), 2)} لليوم، {arCount(plan.meals, 'وجبة', 'وجبتان', 'وجبات', 'وجبة')} و{fmt(plan.kcal)} سعرة</p>
      </header>
      <div className={x.actions}>
        <button type="button" className={x.textBtn} onClick={openSetup}>اشتراكي أنا</button>
        {undo && <button type="button" className={x.textBtn} onClick={undo}>تراجع عن الإعداد</button>}
      </div>

      <section className={x.section}>
        <h2>ما آكله</h2>
        <div className={x.chips} role="group" aria-label="مكونات أتجنبها">
          {ALLERGENS.map((a) => (
            <button key={a.id} type="button" aria-pressed={plan.avoid.includes(a.id)} onClick={() => toggleAvoid(a.id)}>{a.label}</button>
          ))}
        </div>
      </section>

      <form className={x.section} onSubmit={submit} noValidate>
        <h2>الهدف والسعرات</h2>
        <div className={x.goals} role="group" aria-label="الهدف">
          {GOALS.map((g) => (
            <button key={g.id} type="button" aria-pressed={draft.goal === g.id} onClick={() => setDraft({ ...draft, goal: g.id })}>
              <span className={x.radio} aria-hidden="true" />
              <b>{g.label}</b>
              <small>{g.hint}</small>
            </button>
          ))}
        </div>
        <label className={x.field}>
          <span>وزنك بالكيلوغرام</span>
          <input className={x.input} inputMode="decimal" dir="ltr" value={weight} aria-invalid={!!weightError} onChange={(e) => setWeight(e.target.value)} />
          {weightError && <em className={x.error}>{weightError}</em>}
        </label>
        <div className={x.field}>
          <span>نشاطك اليومي</span>
          <div className={x.seg} role="group" aria-label="نشاطك اليومي">
            {ACTIVITIES.map((a) => (
              <button key={a.id} type="button" aria-pressed={draft.activity === a.id} onClick={() => setDraft({ ...draft, activity: a.id })}>{a.label}</button>
            ))}
          </div>
        </div>
        <div className={x.field}>
          <span>السعرات اليومية</span>
          <div className={x.chips} role="group" aria-label="السعرات اليومية">
            {TIERS.map((t) => (
              <button key={t} type="button" aria-pressed={draft.kcal === t} onClick={() => setDraft({ ...draft, kcal: t })}>
                <span className={x.num}>{fmt(t)}</span>
                {suggested === t && <small>مقترح</small>}
              </button>
            ))}
          </div>
        </div>
        <div className={x.field}>
          <span>الوجبات في اليوم</span>
          <div className={x.seg} role="group" aria-label="الوجبات في اليوم">
            {([2, 3, 4] as const).map((n) => (
              <button key={n} type="button" aria-pressed={draft.meals === n} onClick={() => setDraft({ ...draft, meals: n })}>
                {arCount(n, 'وجبة', 'وجبتان', 'وجبات', 'وجبة')}
              </button>
            ))}
          </div>
        </div>
        <p className={x.note}>المقترح تقدير حسابي للتوضيح وليس توصية طبية.</p>
        <button className={x.btnPrimary} disabled={!dirty || saving || !!weightError}>{saving ? 'جارٍ الحفظ' : dirty ? 'احفظ الخطة' : 'الخطة محفوظة'}</button>
      </form>

      <section className={x.section}>
        <h2>رصيد التجميد</h2>
        <p>المتبقي <b className={x.num}>{left}</b> من <b className={x.num}>{sub.freezeTotal}</b>، والمستخدم <b className={x.num}>{frozen}</b>.</p>
        <p>رصيد الأيام المتخطاة: <b>{sar(credit, 2)}</b> يُخصم عند التجديد.</p>
      </section>

      <section className={x.section}>
        <h2>تجديد الاشتراك</h2>
        <p>ينتهي اشتراكك الحالي {gDate(endOf(sub), { weekday: 'long', day: 'numeric', month: 'long' })}.</p>
        <div className={x.goals} role="group" aria-label="مدة التجديد">
          {DURATIONS.map((d) => (
            <button key={d.weeks} type="button" aria-pressed={weeks === d.weeks} onClick={() => setWeeks(d.weeks)}>
              <span className={x.radio} aria-hidden="true" />
              <b>{arCount(d.weeks, 'أسبوع', 'أسبوعان', 'أسابيع', 'أسبوعاً')}</b>
              <small>
                {d.off ? `خصم ${d.off * 100}%، ` : ''}
                رصيد تجميد {arCount(d.bonus, 'يوم واحد', 'يومان', 'أيام', 'يوماً')}
              </small>
            </button>
          ))}
        </div>
        <dl className={x.bill}>
          <div>
            <dt>الوجبات</dt>
            <dd>{sar(gross, 2)}</dd>
          </div>
          {discount > 0 && (
            <div>
              <dt>خصم المدة</dt>
              <dd>{sar(discount, 2)}-</dd>
            </div>
          )}
          {used > 0 && (
            <div>
              <dt>رصيد الأيام المتخطاة</dt>
              <dd>{sar(used, 2)}-</dd>
            </div>
          )}
          <div>
            <dt>ضريبة القيمة المضافة 15%</dt>
            <dd>{sar(vat, 2)}</dd>
          </div>
          <div className={x.billTotal}>
            <dt>الإجمالي</dt>
            <dd>{sar(total, 2)}</dd>
          </div>
        </dl>
        <label className={x.switch}>
          <input type="checkbox" checked={sub.auto} onChange={(e) => setSub({ ...sub, auto: e.target.checked })} />
          تجديد تلقائي: {sub.auto ? 'مفعّل' : 'متوقف'}
        </label>
        {sub.auto && <p className={x.note}>الخصم القادم {gDate(endOf(sub))}: {sar(total, 2)}</p>}
        <button type="button" className={x.btnPrimary} disabled={paying || dirty} onClick={() => setConfirm(true)}>
          {paying ? 'جارٍ التجديد' : dirty ? 'احفظ الخطة أولاً' : 'جدّد الآن'}
        </button>
      </section>

      <section className={x.section}>
        <h2>التجديدات السابقة</h2>
        {sub.history.length === 0 ? (
          <Empty title="لا فواتير بعد" />
        ) : (
          <ul className={x.bill}>
            {sub.history.map((h) => (
              <li key={h.id}>
                <span>
                  {gDate(h.date)}، {arCount(h.weeks, 'أسبوع', 'أسبوعان', 'أسابيع', 'أسبوعاً')}
                  <small className={x.billMeta}>
                    <bdi>{h.id}</bdi>، <bdi>{h.pay}</bdi>
                    {h.credit > 0 && `، رصيد ${sar(h.credit, 2)}`}
                  </small>
                </span>
                <b>{sar(h.total, 2)}</b>
              </li>
            ))}
          </ul>
        )}
      </section>
      {confirm && (
        <Sheet title="تأكيد التجديد" onClose={() => setConfirm(false)}>
          <div className={x.sheetBody}>
            <p>تجديد {arCount(weeks, 'أسبوع', 'أسبوعين', 'أسابيع', 'أسبوعاً')} بمبلغ {sar(total, 2)}. لن يُخصم أي مبلغ من بطاقتك.</p>
            <div className={x.actions}>
              <button type="button" className={x.btnPrimary} onClick={renew}>أكّد التجديد</button>
              <button type="button" className={x.btn} onClick={() => setConfirm(false)}>رجوع</button>
            </div>
          </div>
        </Sheet>
      )}
    </div>
  );
}

/* ───────── own subscription ───────── */
interface Setup {
  plan: Plan;
  start: string;
  weeks: number;
  delivery: Delivery;
}

function SetupSheet({ plan, delivery, onClose, onSave }: { plan: Plan; delivery: Delivery; onClose: () => void; onSave: (v: Setup) => void }) {
  const first = addDays(todayIso(), 2);
  const [f, setF] = useState({
    start: first,
    weeks: '4',
    meals: String(plan.meals),
    goal: plan.goal as string,
    activity: plan.activity as string,
    sex: plan.sex as string,
    height: '',
    age: '',
    weight: '',
    district: '',
    street: '',
    phone: '',
  });
  type Key = keyof typeof f;
  const [errors, setErrors] = useState<Partial<Record<Key, string>>>({});
  const set = (key: Key, value: string) => setF({ ...f, [key]: value });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const height = Number(latin(f.height));
    const age = Number(latin(f.age));
    const weight = Number(latin(f.weight));
    const phone = normPhone(f.phone);
    const err: typeof errors = {};
    if (!f.start || f.start < first || f.start > addDays(todayIso(), 14)) err.start = 'اختر تاريخاً بين بعد غد وأسبوعين من اليوم';
    if (!(height >= 130 && height <= 220)) err.height = 'اكتب طولاً بين 130 و220 سم';
    if (!(age >= 16 && age <= 80)) err.age = 'اكتب عمراً بين 16 و80 سنة';
    if (!(weight >= 40 && weight <= 200)) err.weight = 'اكتب وزناً بين 40 و200 كجم';
    if (f.district.trim().length < 3) err.district = 'اكتب اسم الحي';
    if (f.street.trim().length < 5) err.street = 'اكتب الشارع ورقم المبنى';
    if (!/^05\d{8}$/.test(phone)) err.phone = 'رقم الجوال 10 أرقام ويبدأ بـ 05';
    setErrors(err);
    if (Object.keys(err).length) return;
    const base = { ...plan, goal: f.goal as Goal, activity: f.activity as Activity, sex: f.sex as Sex, meals: Number(f.meals) as Plan['meals'], height, age, weight };
    onSave({ plan: { ...base, kcal: suggestKcal(base) }, start: f.start, weeks: Number(f.weeks), delivery: { window: delivery.window, district: f.district.trim(), street: f.street.trim(), phone } });
  };

  const input = (key: Key, label: string, mode?: 'decimal' | 'numeric' | 'tel', type = 'text') => (
    <label className={x.field}>
      <span>{label}</span>
      <input className={x.input} type={type} inputMode={mode} dir={mode || type === 'date' ? 'ltr' : undefined} value={f[key]} aria-invalid={!!errors[key]} onChange={(e) => set(key, e.target.value)} />
      {errors[key] && <em className={x.error}>{errors[key]}</em>}
    </label>
  );
  const select = (key: Key, label: string, options: [string, string][]) => (
    <label className={x.field}>
      <span>{label}</span>
      <select className={x.input} value={f[key]} onChange={(e) => set(key, e.target.value)}>
        {options.map(([value, text]) => (
          <option key={value} value={value}>{text}</option>
        ))}
      </select>
    </label>
  );

  return (
    <Sheet title="اشتراكي أنا" onClose={onClose}>
      <form className={x.setup} onSubmit={submit} noValidate>
        {input('start', 'تاريخ البداية', undefined, 'date')}
        {select('weeks', 'المدة', [['2', 'أسبوعان'], ['4', '4 أسابيع'], ['8', '8 أسابيع']])}
        {select('meals', 'الوجبات في اليوم', [['2', 'وجبتان'], ['3', '3 وجبات'], ['4', '4 وجبات']])}
        {select('goal', 'الهدف', GOALS.map((g) => [g.id, g.label]))}
        {select('activity', 'النشاط', ACTIVITIES.map((a) => [a.id, a.label]))}
        {select('sex', 'الجنس', [['f', 'أنثى'], ['m', 'ذكر']])}
        {input('height', 'الطول (سم)', 'numeric')}
        {input('age', 'العمر', 'numeric')}
        {input('weight', 'الوزن (كجم)', 'decimal')}
        {input('district', 'الحي')}
        {input('street', 'الشارع والمبنى')}
        {input('phone', 'الجوال', 'tel')}
        <button className={x.btnPrimary}>احفظ</button>
      </form>
    </Sheet>
  );
}

/* ───────── app ───────── */
const TITLES: Record<Page, string> = { today: 'وجبات اليوم', menu: 'قائمة الأسبوع', meal: 'تفاصيل الوجبة', days: 'أيامي', plan: 'خطتي' };

const TABS: { id: Page; label: string; icon: IconName }[] = [
  { id: 'today', label: 'اليوم', icon: 'leaf' },
  { id: 'menu', label: 'القائمة', icon: 'book' },
  { id: 'days', label: 'أيامي', icon: 'calendar' },
  { id: 'plan', label: 'خطتي', icon: 'user' },
];

export default function Rashaqa() {
  const { page, param, go, href } = useRoute('rashaqa', PAGES, PAGES[0]);
  const [plan, setPlan] = usePersisted<Plan>('rashaqa:plan2', SEED_PLAN);
  const [sub, setSub] = usePersisted<Sub>('rashaqa:sub2', seedSub);
  const [picks, setPicks] = usePersisted<Picks>('rashaqa:picks', {});
  const [delivery, setDelivery] = usePersisted<Delivery>('rashaqa:delivery2', SEED_DELIVERY);
  const [eaten, setEaten] = usePersisted<string[]>('rashaqa:eaten', () => [`${todayIso()}|breakfast`]);
  const [liked, setLiked] = usePersisted<string[]>('rashaqa:liked', []);
  const [sheetDay, setSheetDay] = useState<string | null>(null);
  const [toast, notify] = useToast();
  const [setup, setSetup] = useState(false);
  const [before, setBefore] = useState<{ plan: Plan; sub: Sub; picks: Picks; eaten: string[]; delivery: Delivery } | null>(null);
  const [rev, setRev] = useState(0);
  const [from, setFrom] = useState<'today' | 'menu'>('menu');
  useEffect(() => {
    if (page === 'today' || page === 'menu') setFrom(page);
  }, [page]);
  const saveSetup = (v: Setup) => {
    setBefore({ plan, sub, picks, eaten, delivery });
    setPlan(v.plan);
    setSub({
      start: v.start,
      baseEnd: addDeliveryDays(addDays(v.start, -1), v.weeks * 6),
      marks: {},
      credits: {},
      freezeTotal: DURATIONS.find((d) => d.weeks === v.weeks)?.bonus ?? 0,
      creditUsed: 0,
      auto: false,
      history: [],
    });
    setPicks({});
    setEaten([]);
    setDelivery(v.delivery);
    setSetup(false);
    setRev(rev + 1);
    notify(`حُفظ اشتراكك، ${fmt(v.plan.kcal)} سعرة في اليوم`);
  };
  const undoSetup =
    before &&
    (() => {
      setPlan(before.plan);
      setSub(before.sub);
      setPicks(before.picks);
      setEaten(before.eaten);
      setDelivery(before.delivery);
      setBefore(null);
      setRev(rev + 1);
      notify('رجع الاشتراك السابق');
    });
  useTitle(`${TITLES[page]} | رشاقة`);

  const shared: Shared = { plan, sub, picks, delivery, href, go, notify };
  const flip = (list: string[], key: string) => (list.includes(key) ? list.filter((k) => k !== key) : [...list, key]);

  return (
    <PhoneStage
      className={x.theme}
      scrollKey={`${page}`}
      aside={
        <div className={x.brand}>
          <strong>رشاقة</strong>
          <p>توصيل يومي في الرياض عدا الجمعة</p>
        </div>
      }
      tabs={
        <nav className={x.tabs} aria-label="أقسام التطبيق">
          {TABS.map((tab) => (
            <Link key={tab.id} to={href(tab.id)} go={() => go(tab.id)} current={tab.id === (page === 'meal' ? 'menu' : page)} className={x.tab}>
              <Icon name={tab.icon} size={22} />
              <span>{tab.label}</span>
            </Link>
          ))}
        </nav>
      }
      overlay={
        <>
          {sheetDay && page === 'days' && <DaySheet iso={sheetDay} plan={plan} sub={sub} setSub={setSub} onClose={() => setSheetDay(null)} notify={notify} />}
          {setup && page === 'plan' && <SetupSheet plan={plan} delivery={delivery} onClose={() => setSetup(false)} onSave={saveSetup} />}
          <Toast toast={toast} />
        </>
      }
    >
      {page === 'today' && <Today {...shared} eaten={eaten} toggle={(k) => setEaten(flip(eaten, k))} />}
      {page === 'menu' && <Menu {...shared} param={param} setPicks={setPicks} liked={liked} />}
      {page === 'meal' && <MealPage {...shared} from={from} param={param} setPicks={setPicks} liked={liked} toggleLike={(id) => setLiked(flip(liked, id))} />}
      {page === 'days' && <Days {...shared} open={setSheetDay} save={setDelivery} />}
      {page === 'plan' && <PlanPage key={rev} {...shared} setPlan={setPlan} setSub={setSub} openSetup={() => setSetup(true)} undo={undoSetup} />}
    </PhoneStage>
  );
}
